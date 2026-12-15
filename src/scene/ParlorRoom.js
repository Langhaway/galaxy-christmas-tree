/**
 * 第 3 幕 · 温暖复古圣诞壁炉客厅（PINE SHADOW PARLOUR · 复刻视频 2 互动客厅）：
 * - 4 种复古墙色（森绿 / 炭灰 / 奶油 / 绯粉）
 * - 拱形红帘飘雪窗景 + 流动翡翠极光 + 窗外烟花与表白语 + 圣诞雪橇彩蛋
 * - 暖光摇曳壁炉 + 圣诞袜 + 壁炉上方鎏金定制画框
 * - 繁茂绿松圣诞树 + 暖金灯串 + 8 芒星树顶（点击放烟花！）+ 树枝挂满可点击拍立得相册
 * - 复古立牌（黑板 / 羊皮画框 / 圣诞绛红）+ 实时倒计时 + 墙角小老鼠洞彩蛋
 */

const WALL_THEMES = [
  { id: 'pine', name: '森绿', top: '#132a22', bot: '#0a1813', trim: '#1f4034', dot: '#1c4d3b' },
  { id: 'charcoal', name: '炭灰', top: '#1c2028', bot: '#0e1117', trim: '#2c3240', dot: '#394052' },
  { id: 'cream', name: '奶油', top: '#3b3127', bot: '#211a14', trim: '#564738', dot: '#d9c3a3' },
  { id: 'blush', name: '绯粉', top: '#361b29', bot: '#1a0c14', trim: '#542a40', dot: '#c9769d' },
];

const BOARD_STYLES = [
  { id: 'chalk', name: '复古黑板', bg: '#161c1a', border: '#a37b4b', text: '#f6f2e8', accent: '#ffd384' },
  { id: 'parchment', name: '羊皮画框', bg: '#f4ead7', border: '#c49652', text: '#3a2718', accent: '#a83440' },
  { id: 'crimson', name: '圣诞绛红', bg: '#5a1622', border: '#e5bc6e', text: '#fff4df', accent: '#ffd98e' },
];

export class ParlorRoom {
  constructor(containerEl, callbacks = {}) {
    this.container = containerEl;
    this.callbacks = callbacks;
    this.active = false;
    this.rafId = 0;
    this.elapsed = 0;

    this.wallIndex = 0;
    this.boardIndex = 0;
    this.warmth = 0.72;
    this.showAurora = true;
    this.showSleigh = true;
    this.photos = [];
    this.photoImgs = new Map();
    this.viewerIndex = -1;

    this.customData = {
      to: '亲爱的你',
      from: '星河寄语',
      wish: '圣诞快乐 · 岁岁常欢愉',
      fireworkLine: '往后的每一场雪，都想和你一起看。',
      frameTitle: '2026 · 我们的平安夜',
      countdownDate: '2026-12-25',
    };

    // 窗外雪花、窗外烟花与树顶交互热区
    this._snow = Array.from({ length: 65 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.2,
      vy: 0.08 + Math.random() * 0.14,
      phase: Math.random() * Math.PI * 2,
    }));
    this._fireworks = [];
    this._skyMsgAlpha = 0;
    this._sleighX = -0.2;
    this._hotspots = { star: null, mouseHole: null, photos: [] };

    this._buildDom();
  }

  _buildDom() {
    this.container.innerHTML = `
      <canvas id="parlor-canvas" class="parlor-canvas"></canvas>
      <div class="parlor-topbar">
        <div class="parlor-brand">
          <span class="parlor-tag">PINE SHADOW PARLOUR</span>
          <span id="parlor-clock" class="parlor-clock">20:26</span>
        </div>
        <div class="parlor-wall-pills">
          ${WALL_THEMES.map(
            (w, i) => `<button class="p-wall-dot ${i === 0 ? 'is-active' : ''}" data-wall="${i}" title="墙色：${w.name}" style="background:${w.dot}"></button>`
          ).join('')}
        </div>
        <button class="icon-pill" id="btn-back-galaxy">🌌 返回星河树</button>
      </div>

      <div class="parlor-dock">
        <button class="dock-btn dock-btn-primary" id="p-btn-star-fw">✨ 点亮树顶星烟花</button>
        <button class="dock-btn" id="p-btn-board">🖼 换立牌风格</button>
        <button class="dock-btn is-active" id="p-btn-aurora">🌌 窗外极光</button>
        <button class="dock-btn is-active" id="p-btn-sleigh">🛷 圣诞雪橇</button>
        <label class="p-warm-slider" title="调节壁炉与灯串暖度">
          <span>🔥</span>
          <input id="p-warm-range" type="range" min="30" max="100" value="72" />
        </label>
        <button class="dock-btn" id="p-btn-customize">🎁 定制送礼</button>
      </div>

      <!-- 拍立得放大查看器 -->
      <div id="polaroid-viewer" class="polaroid-viewer hidden">
        <div class="polaroid-card">
          <img id="polaroid-img" alt="圣诞拍立得" />
          <p id="polaroid-cap"></p>
          <div class="polaroid-nav">
            <button class="btn-ghost" id="p-prev-photo">‹ 上一张</button>
            <button class="btn-solid" id="p-close-photo">收起</button>
            <button class="btn-ghost" id="p-next-photo">下一张 ›</button>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.container.querySelector('#parlor-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.clockEl = this.container.querySelector('#parlor-clock');
    this.viewerEl = this.container.querySelector('#polaroid-viewer');
    this.viewerImg = this.container.querySelector('#polaroid-img');
    this.viewerCap = this.container.querySelector('#polaroid-cap');

    this.container.querySelector('#btn-back-galaxy')?.addEventListener('click', () => {
      this.callbacks.onBackToGalaxy?.();
    });

    this.container.querySelectorAll('[data-wall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wallIndex = Number(btn.dataset.wall);
        this.container.querySelectorAll('[data-wall]').forEach((b, i) => b.classList.toggle('is-active', i === this.wallIndex));
        this.callbacks.onNotify?.(`客厅墙色 · ${WALL_THEMES[this.wallIndex].name}`);
      });
    });

    this.container.querySelector('#p-btn-star-fw')?.addEventListener('click', () => this.triggerWindowFireworks());
    this.container.querySelector('#p-btn-board')?.addEventListener('click', () => {
      this.boardIndex = (this.boardIndex + 1) % BOARD_STYLES.length;
      this.callbacks.onNotify?.(`立牌风格 · ${BOARD_STYLES[this.boardIndex].name}`);
    });
    this.container.querySelector('#p-btn-aurora')?.addEventListener('click', (e) => {
      this.showAurora = !this.showAurora;
      e.currentTarget.classList.toggle('is-active', this.showAurora);
    });
    this.container.querySelector('#p-btn-sleigh')?.addEventListener('click', (e) => {
      this.showSleigh = !this.showSleigh;
      e.currentTarget.classList.toggle('is-active', this.showSleigh);
    });
    this.container.querySelector('#p-warm-range')?.addEventListener('input', (e) => {
      this.warmth = Number(e.target.value) / 100;
    });
    this.container.querySelector('#p-btn-customize')?.addEventListener('click', () => {
      this.callbacks.onOpenGiftBuilder?.();
    });

    this.container.querySelector('#p-prev-photo')?.addEventListener('click', () => this._stepViewer(-1));
    this.container.querySelector('#p-next-photo')?.addEventListener('click', () => this._stepViewer(1));
    this.container.querySelector('#p-close-photo')?.addEventListener('click', () => this._closeViewer());
    this.viewerEl?.addEventListener('click', (e) => {
      if (e.target === this.viewerEl) this._closeViewer();
    });

    this.canvas.addEventListener('click', (e) => this._handleCanvasClick(e));
    this._onResize = () => { if (this.active) this._resize(); };
    window.addEventListener('resize', this._onResize);
  }

  setCustomData(data) {
    Object.assign(this.customData, data);
  }

  setPhotos(photoList) {
    this.photos = (photoList || []).slice(0, 12);
    this.photoImgs.clear();
    for (const p of this.photos) {
      const img = new Image();
      img.src = p.dataUrl;
      this.photoImgs.set(p.id, img);
    }
  }

  show() {
    if (this.active) return;
    this.active = true;
    this.container.classList.remove('hidden');
    requestAnimationFrame(() => this.container.classList.add('is-visible'));
    this._resize();
    this._lastTime = performance.now();
    this._tick();
  }

  hide() {
    this.active = false;
    this.container.classList.remove('is-visible');
    this.container.classList.add('hidden');
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this._closeViewer();
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  triggerWindowFireworks() {
    this._skyMsgAlpha = 1.0;
    this.callbacks.onFireworkSound?.();
    const palette = ['#ffffff', '#ff9ad0', '#8ef7ff', '#ffe299'];
    for (let burst = 0; burst < 3; burst++) {
      const cx = 0.22 + burst * 0.28 + (Math.random() - 0.5) * 0.08;
      const cy = 0.24 + (Math.random() - 0.5) * 0.12;
      const col = palette[burst % palette.length];
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2 + Math.random() * 0.15;
        const spd = 0.08 + Math.random() * 0.16;
        this._fireworks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 1.0 + Math.random() * 0.5,
          age: 0,
          col,
        });
      }
    }
  }

  _openViewer(idx) {
    if (!this.photos.length) return;
    this.viewerIndex = ((idx % this.photos.length) + this.photos.length) % this.photos.length;
    const rec = this.photos[this.viewerIndex];
    this.viewerImg.src = rec.dataUrl;
    this.viewerCap.textContent = `${rec.name || '圣诞留影'} · (${this.viewerIndex + 1}/${this.photos.length})`;
    this.viewerEl.classList.remove('hidden');
  }

  _stepViewer(dir) {
    if (this.viewerIndex < 0) return;
    this._openViewer(this.viewerIndex + dir);
  }

  _closeViewer() {
    this.viewerIndex = -1;
    this.viewerEl?.classList.add('hidden');
  }

  _handleCanvasClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // 1. 点击树枝上的拍立得
    for (const ph of this._hotspots.photos) {
      if (x >= ph.x && x <= ph.x + ph.w && y >= ph.y && y <= ph.y + ph.h) {
        this._openViewer(ph.idx);
        return;
      }
    }

    // 2. 点击树顶 8 芒星 → 触发窗外极光烟花与定制情话
    const st = this._hotspots.star;
    if (st && Math.hypot(x - st.x, y - st.y) <= st.r) {
      this.triggerWindowFireworks();
      this.callbacks.onNotify?.(`✨ ${this.customData.fireworkLine}`);
      return;
    }

    // 3. 点击墙角小老鼠洞彩蛋
    const mh = this._hotspots.mouseHole;
    if (mh && Math.hypot(x - mh.x, y - mh.y) <= mh.r) {
      this.callbacks.onSparkSound?.();
      this.callbacks.onNotify?.('🐱🐭 发现猫和老鼠圣诞彩蛋！愿你的每个冬夜都暖呼呼、无忧无虑～', 3600);
    }
  }

  _getCountdownText() {
    const target = new Date(`${this.customData.countdownDate || '2026-12-25'}T00:00:00`);
    const now = new Date();
    const diffDays = Math.ceil((target.getTime() - now.getTime()) / 86400000);
    if (Number.isNaN(diffDays)) return 'MERRY CHRISTMAS';
    if (diffDays > 0) return `距离圣诞还有 ${diffDays} 天`;
    if (diffDays === 0) return '今天就是圣诞节 ✨';
    return `已共度圣诞第 ${Math.abs(diffDays) + 1} 天`;
  }

  _tick() {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(() => this._tick());
    const now = performance.now();
    const dt = Math.min((now - this._lastTime) / 1000, 0.05);
    this._lastTime = now;
    this.elapsed += dt;

    const d = new Date();
    if (this.clockEl) {
      this.clockEl.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }

    this._render(dt);
  }

  _render(dt) {
    const ctx = this.ctx;
    const W = this.w;
    const H = this.h;
    const isNarrow = W < 760;
    const wall = WALL_THEMES[this.wallIndex];

    // 1. 复古客厅墙面 + 护墙板 + 木地板
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, wall.top);
    bgGrad.addColorStop(0.76, wall.bot);
    bgGrad.addColorStop(1, '#120b07');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 护墙板装饰线条
    const floorY = H * 0.80;
    ctx.strokeStyle = 'rgba(255, 224, 170, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(W, floorY);
    ctx.moveTo(0, floorY - H * 0.16);
    ctx.lineTo(W, floorY - H * 0.16);
    ctx.stroke();

    // 温暖木地板反光
    const flGrad = ctx.createLinearGradient(0, floorY, 0, H);
    flGrad.addColorStop(0, '#27170e');
    flGrad.addColorStop(1, '#100906');
    ctx.fillStyle = flGrad;
    ctx.fillRect(0, floorY, W, H - floorY);

    // 2. 拱形红帘飘雪极光窗（左侧）
    const winW = isNarrow ? W * 0.42 : Math.min(310, W * 0.24);
    const winH = isNarrow ? H * 0.36 : H * 0.48;
    const winX = isNarrow ? W * 0.05 : W * 0.07;
    const winY = H * 0.13;
    this._drawArchedWindow(ctx, winX, winY, winW, winH, dt);

    // 3. 右侧壁炉 + 鎏金定制画框 + 圣诞袜
    const fpW = isNarrow ? W * 0.38 : Math.min(320, W * 0.25);
    const fpH = isNarrow ? H * 0.28 : H * 0.33;
    const fpX = W - fpW - (isNarrow ? W * 0.04 : W * 0.06);
    const fpY = floorY - fpH;
    this._drawFireplaceAndFrame(ctx, fpX, fpY, fpW, fpH);

    // 4. 墙角隐藏彩蛋：小老鼠洞
    const mhX = W - (isNarrow ? 28 : 44);
    const mhY = floorY - 2;
    ctx.fillStyle = '#090605';
    ctx.beginPath();
    ctx.arc(mhX, mhY, 13, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 145, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    this._hotspots.mouseHole = { x: mhX, y: mhY - 5, r: 22 };

    // 5. 中央繁茂绿松圣诞树 + 暖金灯串 + 拍立得照片 + 8 芒星树顶
    const treeCx = W * 0.50;
    const treeBaseY = floorY + 14;
    const treeH = isNarrow ? H * 0.56 : H * 0.64;
    const treeW = isNarrow ? W * 0.54 : Math.min(390, W * 0.32);
    this._drawParlorTree(ctx, treeCx, treeBaseY, treeW, treeH);

    // 6. 树旁复古立牌（黑板 / 羊皮画框 / 绛红）+ 实时倒计时（紧靠左窗下方，与松树保留清晰呼吸间距）
    const bdW = isNarrow ? 128 : 176;
    const bdH = isNarrow ? 94 : 116;
    const bdX = isNarrow ? W * 0.04 : Math.max(24, winX + 12);
    const bdY = floorY - bdH + 10;
    this._drawSignboard(ctx, bdX, bdY, bdW, bdH);

    // 7. 整体暖光氛围罩层（随暖度滑块联动）
    const warmGlow = ctx.createRadialGradient(treeCx, treeBaseY - treeH * 0.45, 20, treeCx, treeBaseY - treeH * 0.3, Math.max(W, H) * 0.65);
    warmGlow.addColorStop(0, `rgba(255, 205, 130, ${0.14 * this.warmth})`);
    warmGlow.addColorStop(0.55, `rgba(255, 160, 88, ${0.06 * this.warmth})`);
    warmGlow.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    ctx.fillStyle = warmGlow;
    ctx.fillRect(0, 0, W, H);
  }

  _drawArchedWindow(ctx, x, y, w, h, dt) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w * 0.5);
    ctx.arc(x + w * 0.5, y + w * 0.5, w * 0.5, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.clip();

    // 窗外深蓝夜空
    const sky = ctx.createLinearGradient(x, y, x, y + h);
    sky.addColorStop(0, '#040a1c');
    sky.addColorStop(0.65, '#0b1e3a');
    sky.addColorStop(1, '#122b48');
    ctx.fillStyle = sky;
    ctx.fillRect(x, y, w, h);

    // 流动翡翠极光
    if (this.showAurora) {
      for (let k = 0; k < 3; k++) {
        const ay = y + h * (0.24 + k * 0.12);
        const ag = ctx.createLinearGradient(x, ay - 30, x + w, ay + 40);
        ag.addColorStop(0, 'rgba(60, 255, 195, 0)');
        ag.addColorStop(0.5, k === 1 ? 'rgba(95, 255, 215, 0.34)' : 'rgba(110, 195, 255, 0.24)');
        ag.addColorStop(1, 'rgba(170, 120, 255, 0)');
        ctx.strokeStyle = ag;
        ctx.lineWidth = 26 - k * 5;
        ctx.beginPath();
        const wave = Math.sin(this.elapsed * 0.8 + k * 1.6) * 18;
        ctx.moveTo(x - 10, ay + wave);
        ctx.bezierCurveTo(x + w * 0.33, ay - 26 - wave, x + w * 0.66, ay + 28 + wave, x + w + 10, ay - wave);
        ctx.stroke();
      }
    }

    // 圣诞雪橇剪影飞过夜空
    if (this.showSleigh) {
      this._sleighX += dt * 0.08;
      if (this._sleighX > 1.25) this._sleighX = -0.25;
      const sx = x + this._sleighX * w;
      const sy = y + h * 0.30 + Math.sin(this.elapsed * 2.4) * 5;
      ctx.fillStyle = 'rgba(255, 240, 200, 0.82)';
      ctx.font = '16px sans-serif';
      ctx.fillText('🦌🛷✨', sx, sy);
    }

    // 窗外烟花粒子
    for (let i = this._fireworks.length - 1; i >= 0; i--) {
      const f = this._fireworks[i];
      f.age += dt;
      if (f.age >= f.life) {
        this._fireworks.splice(i, 1);
        continue;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += 0.14 * dt;
      const a = 1 - f.age / f.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = f.col;
      ctx.beginPath();
      ctx.arc(x + f.x * w, y + f.y * h, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 窗外飘雪
    ctx.fillStyle = 'rgba(240, 248, 255, 0.82)';
    for (const s of this._snow) {
      s.y = (s.y + s.vy * dt) % 1;
      const px = x + ((s.x + Math.sin(this.elapsed + s.phase) * 0.025 + 1) % 1) * w;
      const py = y + s.y * h;
      ctx.beginPath();
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 点亮树顶星后的窗外浪漫浮字
    if (this._skyMsgAlpha > 0.01) {
      this._skyMsgAlpha = Math.max(0, this._skyMsgAlpha - dt * 0.16);
      ctx.save();
      ctx.globalAlpha = Math.min(1, this._skyMsgAlpha * 1.4);
      ctx.fillStyle = '#fff5e4';
      ctx.font = '600 13px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#ff9ad0';
      ctx.shadowBlur = 12;
      ctx.fillText(this.customData.fireworkLine, x + w * 0.5, y + h * 0.62, w - 20);
      ctx.restore();
    }

    // 窗格木棂
    ctx.strokeStyle = 'rgba(22, 16, 12, 0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y);
    ctx.lineTo(x + w * 0.5, y + h);
    ctx.moveTo(x, y + h * 0.52);
    ctx.lineTo(x + w, y + h * 0.52);
    ctx.stroke();

    // 丝绒红窗帘
    ctx.fillStyle = '#6b1625';
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w * 0.22, y);
    ctx.quadraticCurveTo(x + w * 0.14, y + h * 0.55, x + w * 0.04, y + h);
    ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + w, y); ctx.lineTo(x + w * 0.78, y);
    ctx.quadraticCurveTo(x + w * 0.86, y + h * 0.55, x + w * 0.96, y + h);
    ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    ctx.restore();

    // 窗框外缘描边
    ctx.strokeStyle = '#6e4e34';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + w * 0.5);
    ctx.arc(x + w * 0.5, y + w * 0.5, w * 0.5, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.stroke();
  }

  _drawFireplaceAndFrame(ctx, x, y, w, h) {
    // 壁炉上方鎏金画框
    const frW = w * 0.74;
    const frH = h * 0.54;
    const frX = x + (w - frW) * 0.5;
    const frY = y - frH - 22;

    ctx.fillStyle = '#18131a';
    ctx.fillRect(frX, frY, frW, frH);
    const firstPhoto = this.photos[0];
    const firstImg = firstPhoto ? this.photoImgs.get(firstPhoto.id) : null;
    if (firstImg && firstImg.complete && firstImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(frX + 5, frY + 5, frW - 10, frH - 24);
      ctx.clip();
      ctx.drawImage(firstImg, frX + 5, frY + 5, frW - 10, frH - 24);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(14, 10, 14, 0.82)';
    ctx.fillRect(frX + 4, frY + frH - 22, frW - 8, 18);
    ctx.strokeStyle = '#d4a75a';
    ctx.lineWidth = 4;
    ctx.strokeRect(frX, frY, frW, frH);
    ctx.fillStyle = '#ffe9be';
    ctx.font = '600 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.customData.frameTitle || '2026 · 我们的平安夜', frX + frW * 0.5, frY + frH - 9, frW - 14);

    // 复古壁炉体
    ctx.fillStyle = '#33221a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#4a3124';
    ctx.fillRect(x - 10, y - 10, w + 20, 14); // 壁炉台面

    // 圣诞袜
    for (let i = 0; i < 2; i++) {
      const sx = x + w * (0.24 + i * 0.52);
      ctx.fillStyle = '#b72339';
      ctx.fillRect(sx - 7, y + 6, 14, 22);
      ctx.beginPath();
      ctx.arc(sx + 2, y + 28, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8f2e8';
      ctx.fillRect(sx - 8, y + 4, 16, 6);
    }

    // 炉膛 + 动态摇曳火焰
    const holeW = w * 0.56;
    const holeH = h * 0.58;
    const holeX = x + (w - holeW) * 0.5;
    const holeY = y + h - holeH;
    ctx.fillStyle = '#120907';
    ctx.beginPath();
    ctx.roundRect(holeX, holeY, holeW, holeH, [18, 18, 0, 0]);
    ctx.fill();

    // 摇曳火光
    const flicker = 0.85 + 0.15 * Math.sin(this.elapsed * 11.0) + 0.08 * Math.sin(this.elapsed * 19.0);
    const fx = holeX + holeW * 0.5;
    const fy = holeY + holeH - 6;
    const fg = ctx.createRadialGradient(fx, fy - 18, 4, fx, fy - 14, holeW * 0.85 * this.warmth);
    fg.addColorStop(0, `rgba(255, 240, 175, ${0.9 * flicker})`);
    fg.addColorStop(0.35, `rgba(255, 136, 48, ${0.58 * flicker})`);
    fg.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(holeX - 30, holeY - 25, holeW + 60, holeH + 35);

    for (let f = -1; f <= 1; f++) {
      const fh = (26 + (f === 0 ? 14 : 0)) * flicker;
      const sway = Math.sin(this.elapsed * 8 + f * 2) * 4;
      ctx.fillStyle = f === 0 ? '#ffd773' : '#ff7b33';
      ctx.beginPath();
      ctx.moveTo(fx + f * 14 - 10, fy);
      ctx.quadraticCurveTo(fx + f * 14 + sway, fy - fh, fx + f * 14 + 10, fy);
      ctx.fill();
    }
  }

  _drawParlorTree(ctx, cx, baseY, maxW, height) {
    const topY = baseY - height;
    const tiers = 7;

    // 树干
    ctx.fillStyle = '#3d2415';
    ctx.fillRect(cx - 12, baseY - 26, 24, 32);

    // 7 层丰茂深绿松枝（带羽状下缘与柔和阴影）
    for (let i = tiers - 1; i >= 0; i--) {
      const t = i / tiers;
      const yTop = topY + t * height * 0.82;
      const yBot = topY + (t + 0.30) * height * 0.90;
      const halfW = maxW * (0.14 + t * 0.44);

      const g = ctx.createLinearGradient(cx, yTop, cx, yBot);
      g.addColorStop(0, '#1e543a');
      g.addColorStop(0.65, '#133a27');
      g.addColorStop(1, '#0c271a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx + halfW, yBot);
      ctx.quadraticCurveTo(cx + halfW * 0.5, yBot + 10, cx, yBot + 4);
      ctx.quadraticCurveTo(cx - halfW * 0.5, yBot + 10, cx - halfW, yBot);
      ctx.closePath();
      ctx.fill();
    }

    // 暖金串灯（柔和呼吸发光）
    for (let i = 0; i < 42; i++) {
      const u = (i + 0.5) / 42;
      const y = topY + 24 + u * (height - 55);
      const rSpan = (maxW * 0.46) * u;
      const x = cx + Math.sin(i * 2.15 + u * 8.0) * rSpan;
      const tw = 0.55 + 0.45 * Math.sin(this.elapsed * 2.6 + i * 1.3);

      const lg = ctx.createRadialGradient(x, y, 0.5, x, y, 10 * this.warmth);
      lg.addColorStop(0, `rgba(255, 250, 224, ${0.95 * tw})`);
      lg.addColorStop(0.4, `rgba(255, 206, 118, ${0.48 * tw})`);
      lg.addColorStop(1, 'rgba(255, 180, 80, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(x, y, 10 * this.warmth, 0, Math.PI * 2);
      ctx.fill();
    }

    // 金属彩球与红蝴蝶结
    for (let i = 0; i < 16; i++) {
      const u = 0.18 + (i / 16) * 0.74;
      const y = topY + u * (height - 30);
      const x = cx + Math.cos(i * 2.4) * (maxW * 0.40 * u);
      ctx.fillStyle = i % 3 === 0 ? '#d83a56' : i % 3 === 1 ? '#f2c46d' : '#ff9bc4';
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 挂在树枝上的可点击拍立得相片（最多 6 张）
    this._hotspots.photos = [];
    const showPhotos = this.photos.slice(0, 6);
    const cardW = maxW < 240 ? 36 : 48;
    const cardH = cardW * 1.22;
    showPhotos.forEach((rec, i) => {
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const u = 0.34 + row * 0.22;
      const px = cx + side * (maxW * (0.14 + row * 0.085)) - cardW * 0.5;
      const py = topY + u * (height - 20) - cardH * 0.5;

      ctx.save();
      ctx.translate(px + cardW * 0.5, py + cardH * 0.5);
      ctx.rotate(side * 0.12 + Math.sin(this.elapsed * 1.2 + i) * 0.03);
      ctx.fillStyle = '#fff9f0';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 8;
      ctx.fillRect(-cardW * 0.5, -cardH * 0.5, cardW, cardH);

      const img = this.photoImgs.get(rec.id);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -cardW * 0.5 + 3, -cardH * 0.5 + 3, cardW - 6, cardH - 13);
      } else {
        ctx.fillStyle = '#233252';
        ctx.fillRect(-cardW * 0.5 + 3, -cardH * 0.5 + 3, cardW - 6, cardH - 13);
      }
      ctx.restore();

      this._hotspots.photos.push({ x: px, y: py, w: cardW, h: cardH, idx: i });
    });

    // 树顶 8 芒金白星爆（点击放烟花！）
    const starY = topY + 2;
    const pulse = 1 + 0.14 * Math.sin(this.elapsed * 2.4);
    const sg = ctx.createRadialGradient(cx, starY, 2, cx, starY, 44 * pulse);
    sg.addColorStop(0, 'rgba(255, 255, 245, 1)');
    sg.addColorStop(0.28, 'rgba(255, 224, 145, 0.72)');
    sg.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(cx, starY, 44 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(cx, starY);
    ctx.strokeStyle = '#fff8dc';
    for (let r = 0; r < 4; r++) {
      ctx.rotate(Math.PI / 4);
      const len = r % 2 === 0 ? 22 * pulse : 13 * pulse;
      ctx.lineWidth = r % 2 === 0 ? 2.4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(-len, 0); ctx.lineTo(len, 0);
      ctx.stroke();
    }
    ctx.restore();
    this._hotspots.star = { x: cx, y: starY, r: 34 };

    // 树下包装礼盒
    const gifts = [
      { dx: -52, w: 34, h: 28, c: '#b82946', r: '#ffd884' },
      { dx: -12, w: 42, h: 32, c: '#1f5e42', r: '#ffcf78' },
      { dx: 36, w: 32, h: 26, c: '#c48f3b', r: '#fff2d6' },
    ];
    for (const g of gifts) {
      ctx.fillStyle = g.c;
      ctx.fillRect(cx + g.dx - g.w / 2, baseY - g.h + 8, g.w, g.h);
      ctx.fillStyle = g.r;
      ctx.fillRect(cx + g.dx - 3, baseY - g.h + 8, 6, g.h);
      ctx.fillRect(cx + g.dx - g.w / 2, baseY - g.h / 2 + 5, g.w, 5);
    }
  }

  _drawSignboard(ctx, x, y, w, h) {
    const st = BOARD_STYLES[this.boardIndex];
    ctx.save();
    ctx.fillStyle = st.bg;
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = st.accent;
    ctx.font = '700 13px Georgia, serif';
    ctx.fillText('Merry Christmas', x + w * 0.5, y + 25, w - 16);

    ctx.fillStyle = st.text;
    ctx.font = '600 12px "PingFang SC", sans-serif';
    ctx.fillText(`TO · ${this.customData.to || '亲爱的你'}`, x + w * 0.5, y + 48, w - 16);

    ctx.font = '400 11px "PingFang SC", sans-serif';
    ctx.fillText(this.customData.wish || '圣诞快乐', x + w * 0.5, y + 70, w - 16);

    ctx.fillStyle = st.accent;
    ctx.font = '600 11px "PingFang SC", sans-serif';
    ctx.fillText(this._getCountdownText(), x + w * 0.5, y + h - 14, w - 16);
    ctx.restore();
  }

  dispose() {
    this.hide();
    window.removeEventListener('resize', this._onResize);
  }
}
