import QRCode from 'qrcode';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/**
 * 分享海报与二维码合成模块：
 * - 将当前 3D 星河圣诞树画面 + 祝福语 + 落款合成 1080×1440 高清竖版贺卡海报
 * - 纯前端生成真实可扫描二维码（含 ?to=名字&wish=祝福 参数）贴在海报右下角
 * - 支持保存 PNG、调用系统 Web Share API 分享与复制专属链接（不编造假短链接口）
 */

export function buildShareUrl({ to = '', wish = '', from = '', themeId = '' }) {
  const url = new URL(window.location.href);
  url.search = '';
  if (to.trim()) url.searchParams.set('to', to.trim());
  if (wish.trim()) url.searchParams.set('wish', wish.trim());
  if (from.trim()) url.searchParams.set('from', from.trim());
  if (themeId) url.searchParams.set('theme', themeId);
  return url.toString();
}

function wrapLines(ctx, text, maxWidth, maxLines = 3) {
  const chars = Array.from(text || '');
  const lines = [];
  let line = '';
  for (const ch of chars) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
      if (lines.length >= maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export class TreeShare {
  /**
   * 合成 1080×1440 竖版星河贺卡海报
   */
  async composePoster({
    sceneCanvas,
    to = '最珍贵的你',
    wish = '圣诞快乐 · 岁岁常欢愉',
    sub = '愿这一夜的星河与初雪，都落在你温柔的梦里',
    from = '星河寄语',
    theme,
  }) {
    const W = 1080;
    const H = 1440;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { colorSpace: 'srgb' }) || canvas.getContext('2d');

    // 1. 深空背景底色
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#070b1a');
    bgGrad.addColorStop(0.65, '#0b1228');
    bgGrad.addColorStop(1, '#040610');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. 居中裁切绘制当前 3D 星河圣诞树画面，顶部留出抬头安全距避免标题压住树顶星
    const sw = sceneCanvas.width;
    const sh = sceneCanvas.height;
    const targetH = 1040;
    const scale = Math.max(W / sw, targetH / sh);
    const drawW = sw * scale;
    const drawH = sh * scale;
    const dx = (W - drawW) / 2;
    const dy = 72 + Math.min(0, (targetH - drawH) * 0.45);
    ctx.drawImage(sceneCanvas, dx, dy, drawW, drawH);

    // 3. 顶部与底部电影级渐隐暗角，保证文字区域极高可读性
    const topFade = ctx.createLinearGradient(0, 0, 0, 210);
    topFade.addColorStop(0, 'rgba(4, 7, 18, 0.72)');
    topFade.addColorStop(1, 'rgba(4, 7, 18, 0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, W, 210);

    const botFade = ctx.createLinearGradient(0, 880, 0, H);
    botFade.addColorStop(0, 'rgba(5, 8, 20, 0)');
    botFade.addColorStop(0.45, 'rgba(5, 8, 20, 0.78)');
    botFade.addColorStop(1, 'rgba(4, 6, 15, 0.98)');
    ctx.fillStyle = botFade;
    ctx.fillRect(0, 880, W, H - 880);

    // 4. 精致纤细金边画框
    const accent = theme?.accentCss || '#f3c16f';
    const textCol = theme?.textColor || '#ffe7bc';
    ctx.strokeStyle = 'rgba(255, 232, 185, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(38, 38, W - 76, H - 76);

    // 顶部星河标题水印
    ctx.fillStyle = 'rgba(255, 240, 214, 0.75)';
    ctx.font = '500 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦  GALAXY CHRISTMAS TREE · 星河圣诞树  ✦', W / 2, 92);

    // 5. 祝福文案排版（左下侧留给文稿，右下角留给二维码）
    const leftX = 82;
    const textMaxW = 680;
    ctx.textAlign = 'left';

    ctx.fillStyle = accent;
    ctx.font = '600 30px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`TO · ${to || '远方的你'}`, leftX, 1082);

    ctx.fillStyle = textCol;
    ctx.font = '700 56px "PingFang SC", "Microsoft YaHei", Georgia, serif';
    const wishLines = wrapLines(ctx, wish || '圣诞快乐 · 万事胜意', textMaxW, 2);
    wishLines.forEach((ln, i) => {
      ctx.fillText(ln, leftX, 1158 + i * 70);
    });

    const subStartY = 1158 + wishLines.length * 70 + 14;
    ctx.fillStyle = 'rgba(236, 242, 255, 0.80)';
    ctx.font = '400 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    const subLines = wrapLines(ctx, sub || theme?.defaultSub || '', textMaxW, 2);
    subLines.forEach((ln, i) => {
      ctx.fillText(ln, leftX, subStartY + i * 38);
    });

    // 落款与日期
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(255, 232, 188, 0.62)';
    ctx.font = '400 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`—— ${from || '星河寄语'}  ·  ${dateStr}`, leftX, 1364);

    // 6. 右下角真实可扫码二维码卡片
    const shareUrl = buildShareUrl({
      to,
      wish,
      from,
      themeId: theme?.id || '',
    });

    const qrSize = 188;
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, shareUrl, {
      width: qrSize,
      margin: 2,
      color: {
        dark: '#091024',
        light: '#fffaf0',
      },
      errorCorrectionLevel: 'M',
    });

    const cardX = W - 82 - (qrSize + 24);
    const cardY = H - 86 - (qrSize + 52);
    ctx.fillStyle = 'rgba(255, 250, 240, 0.96)';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, qrSize + 24, qrSize + 54, 18);
    ctx.fill();

    ctx.drawImage(qrCanvas, cardX + 12, cardY + 12, qrSize, qrSize);

    ctx.fillStyle = '#25314d';
    ctx.font = '600 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('扫码点亮专属星河', cardX + (qrSize + 24) / 2, cardY + qrSize + 38);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const dataUrl = canvas.toDataURL('image/png');
    return { canvas, blob, dataUrl, shareUrl };
  }

  async downloadPoster(dataUrl, filename = '星河圣诞树-专属海报.png') {
    if (Capacitor.isNativePlatform()) {
      try {
        const base64Data = dataUrl.split(',')[1];
        const safeName = `galaxy-tree-${Date.now()}.png`;
        await Filesystem.writeFile({
          path: safeName,
          data: base64Data,
          directory: Directory.Documents,
        });
        return { saved: true, location: `Documents/${safeName}` };
      } catch {
        // 若权限受限则回退到系统分享保存
        await this.nativeShare({ dataUrl, title: '星河粒子圣诞树', text: '保存专属星河贺卡海报' });
        return { saved: true, location: '系统分享面板' };
      }
    }

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return { saved: true, location: filename };
  }

  async nativeShare({ blob, dataUrl, title, text, url }) {
    if (Capacitor.isNativePlatform() && dataUrl) {
      try {
        const base64Data = dataUrl.split(',')[1];
        const fileName = `share-poster-${Date.now()}.png`;
        const written = await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory: Directory.Cache,
        });
        await Share.share({
          title: title || '星河粒子圣诞树',
          text: text || '送你一棵专属星河圣诞树',
          files: [written.uri],
          dialogTitle: '分享星河圣诞树海报',
        });
        return true;
      } catch {
        return false;
      }
    }

    if (!navigator.share) return false;
    try {
      const file = new File([blob], 'galaxy-christmas-tree.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ title, text, files: [file] });
        return true;
      }
      await navigator.share({ title, text, url });
      return true;
    } catch {
      return false;
    }
  }
}
