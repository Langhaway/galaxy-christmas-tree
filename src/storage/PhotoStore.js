import { TREE_CONFIG } from '../config/themes.js';

/**
 * 照片规范化 + IndexedDB 持久化存储：
 * - 上传即规范化：最长边压到 <= 1024，JPEG quality 0.88
 * - 超字节预算（320KB）时迭代降尺寸（下限 64px）
 * - 强制经由 sRGB Canvas 转换，避免苹果 Display-P3 广色域偏色
 * - 空库时提供 6 张零外链 Canvas 手绘冬夜记忆卡，保证开箱即体验画廊与照片粒子烟花
 */

const DB_NAME = 'galaxy-christmas-tree-photos-v2';
const STORE_NAME = 'photos';
const MAX_EDGE = 1024;
const MIN_EDGE = 64;
const JPEG_QUALITY = 0.88;
const BYTE_BUDGET = 320 * 1024; // 单张字节预算 320KB

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Canvas encode failed'))),
      type,
      quality
    );
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

/**
 * 将用户上传的任意图片规范化为 sRGB JPEG（<=1024px, quality 0.88, 超预算迭代降尺至 64px 下限）
 */
async function normalizeImageFile(file) {
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  const scale0 = Math.min(1, MAX_EDGE / Math.max(srcW, srcH));
  let targetW = Math.max(MIN_EDGE, Math.round(srcW * scale0));
  let targetH = Math.max(MIN_EDGE, Math.round(srcH * scale0));

  const canvas = document.createElement('canvas');
  let blob = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    canvas.width = targetW;
    canvas.height = targetH;
    // 明确指定 sRGB 色彩空间，消除 P3 广色域偏色
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb' }) || canvas.getContext('2d');
    ctx.fillStyle = '#080b18';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
    if (blob.size <= BYTE_BUDGET || Math.max(targetW, targetH) <= MIN_EDGE) {
      break;
    }
    // 迭代降尺寸（0.78x）直到满足字节预算或触达 64px 下限
    targetW = Math.max(MIN_EDGE, Math.round(targetW * 0.78));
    targetH = Math.max(MIN_EDGE, Math.round(targetH * 0.78));
  }

  const dataUrl = await blobToDataUrl(blob);
  const nameClean = (file.name || '冬夜留影').replace(/\.[^.]+$/, '').slice(0, 22);
  return {
    id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: nameClean || '星河瞬间',
    dataUrl,
    width: targetW,
    height: targetH,
    bytes: blob.size,
    createdAt: Date.now(),
    isDefault: false,
  };
}

/**
 * 零外部图片：用 Canvas 程序绘制 6 张高质感冬日浪漫记忆卡作为默认示例
 */
function createDefaultMemories() {
  const presets = [
    { id: 'def_1', name: '雪夜木屋', sky: ['#0c1738', '#22386c'], accent: '#ffd384', kind: 'cabin' },
    { id: 'def_2', name: '极光雪山', sky: ['#071e2c', '#186a6d'], accent: '#7affda', kind: 'aurora' },
    { id: 'def_3', name: '星月湖畔', sky: ['#141236', '#3d2466'], accent: '#ffbfd9', kind: 'moon' },
    { id: 'def_4', name: '冬日摩天轮', sky: ['#0a1936', '#1c4478'], accent: '#9ae2ff', kind: 'wheel' },
    { id: 'def_5', name: '平安夜礼盒', sky: ['#260d1f', '#5e1d3b'], accent: '#ffcf7d', kind: 'gift' },
    { id: 'def_6', name: '银河初雪', sky: ['#0a1026', '#1e2f63'], accent: '#ffe7b3', kind: 'galaxy' },
  ];

  return presets.map((p) => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 600;
    const ctx = c.getContext('2d', { colorSpace: 'srgb' }) || c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, 600);
    grad.addColorStop(0, p.sky[0]);
    grad.addColorStop(1, p.sky[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 600);

    // 星空点缀
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 97 + p.id.charCodeAt(4) * 31) % 460) + 10;
      const sy = ((i * 53 + p.id.charCodeAt(4) * 19) % 340) + 14;
      const sr = (i % 3) * 0.9 + 0.9;
      ctx.fillStyle = `rgba(255, 250, 232, ${0.35 + (i % 5) * 0.14})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    if (p.kind === 'cabin') {
      // 柔和月亮 + 雪坡 + 暖光木屋
      const glow = ctx.createRadialGradient(350, 120, 8, 350, 120, 95);
      glow.addColorStop(0, '#fff7d6');
      glow.addColorStop(0.4, 'rgba(255,215,140,0.4)');
      glow.addColorStop(1, 'rgba(255,215,140,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(240, 20, 220, 220);

      ctx.fillStyle = '#dce8ff';
      ctx.beginPath();
      ctx.moveTo(0, 460);
      ctx.quadraticCurveTo(240, 390, 480, 450);
      ctx.lineTo(480, 600);
      ctx.lineTo(0, 600);
      ctx.fill();

      ctx.fillStyle = '#4a2b20';
      ctx.fillRect(150, 330, 180, 120);
      ctx.fillStyle = '#f2f6ff';
      ctx.beginPath();
      ctx.moveTo(125, 338);
      ctx.lineTo(240, 248);
      ctx.lineTo(355, 338);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd573';
      ctx.fillRect(185, 365, 42, 42);
      ctx.fillRect(255, 365, 42, 42);
    } else if (p.kind === 'aurora') {
      // 极光缎带 + 雪峰
      for (let k = 0; k < 3; k++) {
        const ag = ctx.createLinearGradient(0, 80 + k * 45, 480, 260 + k * 30);
        ag.addColorStop(0, 'rgba(90,255,210,0)');
        ag.addColorStop(0.5, k === 1 ? 'rgba(130,255,220,0.62)' : 'rgba(95,215,255,0.45)');
        ag.addColorStop(1, 'rgba(180,140,255,0)');
        ctx.strokeStyle = ag;
        ctx.lineWidth = 42 - k * 8;
        ctx.beginPath();
        ctx.moveTo(-20, 190 + k * 35);
        ctx.bezierCurveTo(140, 90 + k * 25, 320, 270 - k * 20, 500, 140 + k * 30);
        ctx.stroke();
      }
      ctx.fillStyle = '#10243d';
      ctx.beginPath();
      ctx.moveTo(0, 510); ctx.lineTo(135, 310); ctx.lineTo(260, 440);
      ctx.lineTo(365, 285); ctx.lineTo(480, 480); ctx.lineTo(480, 600); ctx.lineTo(0, 600);
      ctx.fill();
      ctx.fillStyle = '#c8f8ff';
      ctx.beginPath();
      ctx.moveTo(135, 310); ctx.lineTo(100, 365); ctx.lineTo(140, 355); ctx.lineTo(165, 368); ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(365, 285); ctx.lineTo(328, 345); ctx.lineTo(368, 336); ctx.lineTo(395, 348); ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'moon') {
      // 弯月 + 湖面倒影
      ctx.fillStyle = '#ffe9f3';
      ctx.beginPath();
      ctx.arc(240, 185, 68, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241848';
      ctx.beginPath();
      ctx.arc(266, 168, 60, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 195, 224, 0.25)';
      for (let i = 0; i < 14; i++) {
        const y = 390 + i * 13;
        const w = 140 - i * 7;
        ctx.fillRect(240 - w / 2, y, w, 4);
      }
    } else if (p.kind === 'wheel') {
      // 光轮摩天轮
      ctx.strokeStyle = '#a8e6ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(240, 265, 130, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = 240 + Math.cos(a) * 130;
        const y = 265 + Math.sin(a) * 130;
        ctx.beginPath();
        ctx.moveTo(240, 265);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? '#ffd77a' : '#ff8fb8';
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#7cb7e8';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(240, 265); ctx.lineTo(155, 515);
      ctx.moveTo(240, 265); ctx.lineTo(325, 515);
      ctx.stroke();
    } else if (p.kind === 'gift') {
      // 璀璨丝带礼盒
      ctx.fillStyle = '#c92e54';
      ctx.fillRect(130, 240, 220, 200);
      ctx.fillStyle = '#e03c64';
      ctx.fillRect(115, 210, 250, 48);
      ctx.fillStyle = '#ffd47a';
      ctx.fillRect(222, 210, 36, 230);
      ctx.fillRect(130, 322, 220, 34);
      ctx.strokeStyle = '#ffe5a8';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.ellipse(205, 185, 42, 24, -0.35, 0, Math.PI * 2);
      ctx.ellipse(275, 185, 42, 24, 0.35, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // 银河螺旋
      const rg = ctx.createRadialGradient(240, 280, 12, 240, 280, 180);
      rg.addColorStop(0, '#fff7dc');
      rg.addColorStop(0.35, '#ffca78');
      rg.addColorStop(0.7, 'rgba(110,165,255,0.45)');
      rg.addColorStop(1, 'rgba(10,16,38,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(240, 280, 180, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 120; i++) {
        const t = i / 120;
        const a = t * Math.PI * 5;
        const r = 18 + t * 155;
        ctx.fillStyle = i % 2 === 0 ? '#ffe5a8' : '#a8d5ff';
        ctx.beginPath();
        ctx.arc(240 + Math.cos(a) * r, 280 + Math.sin(a) * r * 0.56, 3.2 - t * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 柔和底部标题条
    ctx.fillStyle = 'rgba(6, 10, 22, 0.45)';
    ctx.fillRect(0, 520, 480, 80);
    ctx.fillStyle = p.accent;
    ctx.font = '600 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.name, 240, 568);

    return {
      id: p.id,
      name: p.name,
      dataUrl: c.toDataURL('image/jpeg', 0.88),
      width: 480,
      height: 600,
      bytes: 0,
      createdAt: Date.now(),
      isDefault: true,
    };
  });
}

export class PhotoStore {
  constructor() {
    this.userPhotos = [];
    this.defaultPhotos = [];
    this._db = null;
  }

  async init() {
    this.defaultPhotos = createDefaultMemories();
    try {
      this._db = await openDB();
      this.userPhotos = await this._getAllFromDB();
    } catch {
      this.userPhotos = [];
    }
    return this.getPhotos();
  }

  getPhotos() {
    return this.userPhotos.length > 0 ? this.userPhotos : this.defaultPhotos;
  }

  hasUserPhotos() {
    return this.userPhotos.length > 0;
  }

  async addFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return { added: [], skipped: 0 };

    const remain = Math.max(0, TREE_CONFIG.maxPhotos - this.userPhotos.length);
    const toProcess = files.slice(0, remain);
    const skipped = Math.max(0, files.length - toProcess.length);
    const added = [];

    for (const file of toProcess) {
      try {
        const record = await normalizeImageFile(file);
        this.userPhotos.push(record);
        await this._putToDB(record);
        added.push(record);
      } catch (err) {
        console.warn('[PhotoStore] 跳过无法解析的图片:', file.name, err);
      }
    }
    return { added, skipped };
  }

  async removePhoto(id) {
    const idx = this.userPhotos.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    this.userPhotos.splice(idx, 1);
    await this._deleteFromDB(id);
    return true;
  }

  async clearAllUserPhotos() {
    this.userPhotos = [];
    if (!this._db) return;
    return new Promise((resolve) => {
      const tx = this._db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  _getAllFromDB() {
    if (!this._db) return Promise.resolve([]);
    return new Promise((resolve) => {
      const tx = this._db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        resolve(items.slice(0, TREE_CONFIG.maxPhotos));
      };
      req.onerror = () => resolve([]);
    });
  }

  _putToDB(record) {
    if (!this._db) return Promise.resolve();
    return new Promise((resolve) => {
      const tx = this._db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }

  _deleteFromDB(id) {
    if (!this._db) return Promise.resolve();
    return new Promise((resolve) => {
      const tx = this._db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  }
}
