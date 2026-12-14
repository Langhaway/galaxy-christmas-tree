import { THEMES, QUALITY_PRESETS, QUALITY_ORDER } from '../config/themes.js';
import { TRACKS } from '../config/tracks.js';

/**
 * 底部工具栏、弹窗面板与键盘快捷键：
 * - 主题切换（4 套 HDR 整场景插值）、星云形态切换、照片烟花秀
 * - 照片上传/管理（最多 25 张）、手势识别开关、贺卡海报分享、设置（画质三档/3首曲目/自定义祝福）
 * - 快捷键：1~4 主题 / Space 树与星云 / F 照片烟花 / M 音乐 / G 手势 / Esc 关闭弹窗
 */

export class Controls {
  constructor(handlers) {
    this.handlers = handlers;
    this.dockEl = document.getElementById('control-dock');
    this.modalBackdrop = document.getElementById('modal-backdrop');
    this.modalPanel = document.getElementById('modal-panel');
    this.toastWrap = document.getElementById('toast-container');
    this.fileInput = document.getElementById('photo-file-input');

    this.musicBtn = document.getElementById('btn-music');
    this.musicLabel = document.getElementById('music-label');
    this.qualityBadge = document.getElementById('quality-badge');
    this.gestureHud = document.getElementById('gesture-hud');
    this.gestureText = document.getElementById('gesture-text');
    this.gestureProgressWrap = document.getElementById('gesture-progress-wrap');
    this.gestureProgressBar = document.getElementById('gesture-progress-bar');
    this.gestureVideo = document.getElementById('gesture-video');

    this.photoFocusBar = document.getElementById('photo-focus-bar');
    this.photoFocusCaption = document.getElementById('photo-focus-caption');
    this.btnClosePhoto = document.getElementById('btn-close-photo');

    this._buttons = {};
    this._renderDock();
    this._bindGlobalEvents();
  }

  _renderDock() {
    this.dockEl.innerHTML = `
      <div class="dock-inner">
        <div class="theme-pills" role="group" aria-label="主题切换">
          ${THEMES.map(
            (t, idx) => `
            <button class="theme-dot ${idx === 0 ? 'is-active' : ''}" data-theme="${idx}" title="${t.name} (按键 ${idx + 1})" aria-label="${t.name}">
              <span class="dot-fill" style="background:${t.swatch}"></span>
            </button>`
          ).join('')}
        </div>
        <span class="dock-sep"></span>
        <button class="dock-btn dock-btn-primary" data-action="fireworks" title="照片粒子烟花秀 (F)">
          <span class="dock-ico">✦</span><span>烟花秀</span>
        </button>
        <button class="dock-btn" data-action="morph" title="圣诞树 / 星云切换 (Space)">
          <span class="dock-ico">◎</span><span id="label-morph">星云态</span>
        </button>
        <button class="dock-btn" data-action="photos" title="照片画廊与上传">
          <span class="dock-ico">▣</span><span>照片</span>
        </button>
        <button class="dock-btn" data-action="gesture" title="手势控制与 3→2→1 倒计时 (G)">
          <span class="dock-ico">✋</span><span>手势</span>
        </button>
        <button class="dock-btn" data-action="share" title="生成 1080×1440 海报与二维码">
          <span class="dock-ico">⇪</span><span>海报</span>
        </button>
        <button class="dock-btn" data-action="settings" title="画质、曲目与祝福语设置">
          <span class="dock-ico">⚙</span><span>设置</span>
        </button>
      </div>
    `;

    this.dockEl.querySelectorAll('.theme-dot').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.theme);
        this.handlers.onThemeSelect?.(idx);
      });
    });

    this.dockEl.querySelectorAll('.dock-btn').forEach((btn) => {
      const action = btn.dataset.action;
      this._buttons[action] = btn;
      btn.addEventListener('click', () => this._handleAction(action));
    });
  }

  _bindGlobalEvents() {
    this.musicBtn?.addEventListener('click', () => this.handlers.onToggleMusic?.());
    this.btnClosePhoto?.addEventListener('click', () => this.handlers.onClosePhotoFocus?.());

    this.modalBackdrop?.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop) this.closeModal();
    });

    this.fileInput?.addEventListener('change', async (e) => {
      const files = e.target.files;
      if (files && files.length) {
        await this.handlers.onUploadPhotos?.(files);
        e.target.value = '';
      }
    });

    this._onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        this.closeModal();
        this.handlers.onClosePhotoFocus?.();
      } else if (e.key >= '1' && e.key <= '4') {
        this.handlers.onThemeSelect?.(Number(e.key) - 1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.handlers.onToggleMorph?.();
      } else if (e.key === 'f' || e.key === 'F') {
        this.handlers.onStartFireworks?.();
      } else if (e.key === 'm' || e.key === 'M') {
        this.handlers.onToggleMusic?.();
      } else if (e.key === 'g' || e.key === 'G') {
        this.handlers.onToggleGesture?.();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _handleAction(action) {
    if (action === 'fireworks') this.handlers.onStartFireworks?.();
    else if (action === 'morph') this.handlers.onToggleMorph?.();
    else if (action === 'gesture') this.handlers.onToggleGesture?.();
    else if (action === 'photos') this.openPhotosModal();
    else if (action === 'share') this.openShareModal();
    else if (action === 'settings') this.openSettingsModal();
  }

  syncTheme(index) {
    this.dockEl.querySelectorAll('.theme-dot').forEach((el, i) => {
      el.classList.toggle('is-active', i === index);
    });
  }

  syncMorph(isNebula) {
    const lbl = document.getElementById('label-morph');
    if (lbl) lbl.textContent = isNebula ? '聚成树' : '星云态';
    this._buttons.morph?.classList.toggle('is-active', isNebula);
  }

  syncMusic(playing, track) {
    this.musicBtn?.classList.toggle('is-active', playing);
    if (this.musicLabel) {
      this.musicLabel.textContent = playing ? (track?.name || '播放中') : '音乐';
    }
  }

  syncQuality(preset) {
    if (this.qualityBadge) {
      this.qualityBadge.textContent = preset.label;
    }
  }

  syncPhotoFocus(record) {
    if (record) {
      this.photoFocusCaption.textContent = record.name || '星河回忆';
      this.photoFocusBar.classList.remove('hidden');
    } else {
      this.photoFocusBar.classList.add('hidden');
    }
  }

  syncGestureUI({ visible, text, progress = null, showVideo = false, active = false }) {
    this._buttons.gesture?.classList.toggle('is-active', active);
    this.gestureHud.classList.toggle('hidden', !visible);
    if (text) this.gestureText.textContent = text;

    if (typeof progress === 'number' && progress < 1) {
      this.gestureProgressWrap.classList.remove('hidden');
      this.gestureProgressBar.style.width = `${Math.round(progress * 100)}%`;
    } else {
      this.gestureProgressWrap.classList.add('hidden');
    }
    this.gestureVideo.classList.toggle('hidden', !showVideo);
  }

  toast(message, duration = 2600) {
    const item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = message;
    this.toastWrap.appendChild(item);
    requestAnimationFrame(() => item.classList.add('show'));
    window.setTimeout(() => {
      item.classList.remove('show');
      window.setTimeout(() => item.remove(), 300);
    }, duration);
  }

  closeModal() {
    this.modalBackdrop.classList.add('hidden');
    this.modalPanel.innerHTML = '';
  }

  _openModal(html) {
    this.modalPanel.innerHTML = html;
    this.modalBackdrop.classList.remove('hidden');
    this.modalPanel.querySelector('[data-close-modal]')?.addEventListener('click', () => this.closeModal());
  }

  openPhotosModal() {
    const state = this.handlers.getPhotoState?.();
    if (!state) return;
    const { photos, hasUserPhotos, ringVisible } = state;

    this._openModal(`
      <div class="modal-head">
        <h3>星河照片画廊（${hasUserPhotos ? photos.length : 0} / 25）</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>
      <p class="modal-desc">
        ${hasUserPhotos
          ? '已保存至本地浏览器，点击画廊照片可拉近细看，点击「烟花秀」将化作 600 颗粒子绽放夜空。'
          : '当前展示 6 张内置冬夜记忆卡，上传你的照片后将自动规范化（≤1024px · sRGB 防偏色）并本地持久保存。'}
      </p>
      <div class="modal-actions-row">
        <button class="btn-solid" id="m-upload-btn">+ 上传照片</button>
        <button class="btn-ghost" id="m-toggle-ring">${ringVisible ? '隐藏环绕画廊' : '显示环绕画廊'}</button>
        ${hasUserPhotos ? '<button class="btn-danger" id="m-clear-photos">恢复默认</button>' : ''}
      </div>
      <div class="photo-grid">
        ${photos
          .map(
            (p) => `
          <div class="photo-thumb">
            <img src="${p.dataUrl}" alt="${p.name}" loading="lazy" />
            <span class="thumb-name">${p.name}</span>
            ${!p.isDefault ? `<button class="thumb-del" data-del-id="${p.id}" title="删除">✕</button>` : ''}
          </div>`
          )
          .join('')}
      </div>
    `);

    document.getElementById('m-upload-btn')?.addEventListener('click', () => {
      this.fileInput.click();
    });
    document.getElementById('m-toggle-ring')?.addEventListener('click', () => {
      this.handlers.onTogglePhotoRing?.();
      this.openPhotosModal();
    });
    document.getElementById('m-clear-photos')?.addEventListener('click', async () => {
      await this.handlers.onClearPhotos?.();
      this.openPhotosModal();
    });
    this.modalPanel.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.handlers.onDeletePhoto?.(btn.dataset.delId);
        this.openPhotosModal();
      });
    });
  }

  async openShareModal() {
    this._openModal(`
      <div class="modal-head">
        <h3>专属星河贺卡海报</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>
      <div class="poster-loading">正在合成 1080×1440 高清海报与专属二维码…</div>
    `);

    try {
      const result = await this.handlers.onComposePoster?.();
      if (!result) return;
      this._openModal(`
        <div class="modal-head">
          <h3>专属星河贺卡海报（1080×1440）</h3>
          <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
        </div>
        <div class="poster-preview-wrap">
          <img src="${result.dataUrl}" alt="星河圣诞树海报" class="poster-img" />
        </div>
        <div class="modal-actions-row">
          <button class="btn-solid" id="m-save-poster">保存海报图片</button>
          <button class="btn-ghost" id="m-native-share">系统分享</button>
          <button class="btn-ghost" id="m-copy-link">复制带参链接</button>
        </div>
      `);

      document.getElementById('m-save-poster')?.addEventListener('click', () => {
        this.handlers.onDownloadPoster?.(result.dataUrl);
      });
      document.getElementById('m-native-share')?.addEventListener('click', () => {
        this.handlers.onNativeShare?.(result);
      });
      document.getElementById('m-copy-link')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(result.shareUrl);
          this.toast('已复制专属祝福链接，发给好友即可直达祝福');
        } catch {
          this.toast('当前环境不支持自动复制，请直接保存海报扫码分享');
        }
      });
    } catch {
      this.toast('海报合成失败，请稍后重试');
      this.closeModal();
    }
  }

  openSettingsModal() {
    const state = this.handlers.getSettingsState?.();
    if (!state) return;
    const { qualityKey, trackIndex, musicPlaying, blessing } = state;

    this._openModal(`
      <div class="modal-head">
        <h3>画质 · 音乐 · 定制祝福</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>

      <div class="setting-group">
        <label class="setting-label">渲染画质预设（粒子密度 + 分辨率上限）</label>
        <div class="seg-row">
          ${QUALITY_ORDER.map((k) => {
            const q = QUALITY_PRESETS[k];
            return `<button class="seg-btn ${k === qualityKey ? 'is-active' : ''}" data-quality="${k}">
              <strong>${q.label}</strong>
              <small>${Math.round(q.particleRatio * 100)}% 粒子 · ${q.maxDim}p</small>
            </button>`;
          }).join('')}
        </div>
      </div>

      <div class="setting-group">
        <label class="setting-label">背景乐曲（3 首零外链原声合成）</label>
        <div class="track-list">
          ${TRACKS.map(
            (tr, idx) => `
            <button class="track-item ${idx === trackIndex && musicPlaying ? 'is-active' : ''}" data-track="${idx}">
              <span>${tr.name}</span>
              <small>${tr.subtitle}</small>
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="setting-group">
        <label class="setting-label">定制专属祝福（同步写入分享二维码与海报）</label>
        <div class="form-grid">
          <input id="inp-to" class="text-input" maxlength="16" placeholder="收件人昵称（如：给最爱的你）" value="${blessing.to.replace(/"/g, '&quot;')}" />
          <input id="inp-from" class="text-input" maxlength="16" placeholder="你的落款" value="${blessing.from.replace(/"/g, '&quot;')}" />
        </div>
        <input id="inp-wish" class="text-input" maxlength="28" placeholder="主祝福语（如：圣诞快乐 · 岁岁常欢愉）" value="${blessing.wish.replace(/"/g, '&quot;')}" />
        <input id="inp-sub" class="text-input" maxlength="44" placeholder="副标题寄语" value="${(blessing.sub || '').replace(/"/g, '&quot;')}" />
        <button class="btn-solid full-w" id="m-save-wish">保存并刷新祝福语</button>
      </div>
    `);

    this.modalPanel.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onQualitySelect?.(btn.dataset.quality);
        this.openSettingsModal();
      });
    });

    this.modalPanel.querySelectorAll('[data-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.handlers.onTrackSelect?.(Number(btn.dataset.track));
        this.openSettingsModal();
      });
    });

    document.getElementById('m-save-wish')?.addEventListener('click', () => {
      const to = document.getElementById('inp-to').value;
      const from = document.getElementById('inp-from').value;
      const wish = document.getElementById('inp-wish').value;
      const sub = document.getElementById('inp-sub').value;
      this.handlers.onUpdateBlessing?.({ to, from, wish, sub });
      this.closeModal();
      this.toast('专属祝福已更新');
    });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
