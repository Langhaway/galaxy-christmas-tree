import { THEMES, QUALITY_PRESETS, QUALITY_ORDER } from '../config/themes.js';
import { TRACKS } from '../config/tracks.js';

/**
 * v3 统一控制栏与弹窗（融合双幕场景、定制送礼导出单文件 HTML、海报二维码、画质与乐曲）：
 * - 快捷键：1~4 主题 / Space 星云 / F 照片烟花 / P 圣诞客厅 / T 切换爱心与五角星 / R 重播电影开场 / H 纯净模式 / M 音乐 / G 手势 / Esc 返回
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
    this.pureBtn = document.getElementById('btn-pure-view');
    this.skipCineBtn = document.getElementById('btn-skip-cine');
    this.qualityBadge = document.getElementById('quality-badge');
    this.gestureHud = document.getElementById('gesture-hud');
    this.gestureText = document.getElementById('gesture-text');
    this.gestureProgressWrap = document.getElementById('gesture-progress-wrap');
    this.gestureProgressBar = document.getElementById('gesture-progress-bar');
    this.gestureVideo = document.getElementById('gesture-video');

    this.photoFocusBar = document.getElementById('photo-focus-bar');
    this.photoFocusCaption = document.getElementById('photo-focus-caption');
    this.btnClosePhoto = document.getElementById('btn-close-photo');

    this.pureMode = false;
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
        <button class="dock-btn dock-btn-primary" data-action="parlor" title="推门进入温暖圣诞壁炉客厅 (P)">
          <span class="dock-ico">🏡</span><span>客厅</span>
        </button>
        <button class="dock-btn dock-btn-primary" data-action="fireworks" title="照片粒子烟花秀 (F)">
          <span class="dock-ico">✦</span><span>烟花秀</span>
        </button>
        <button class="dock-btn" data-action="topper" title="切换树顶：粒子爱心 / 五角星 (T)">
          <span class="dock-ico" id="ico-topper">♥</span><span id="label-topper">爱心顶</span>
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
        <button class="dock-btn" data-action="share" title="海报二维码 / 导出送礼 HTML">
          <span class="dock-ico">🎁</span><span>送礼</span>
        </button>
        <button class="dock-btn" data-action="settings" title="重播开场、画质、曲目与定制">
          <span class="dock-ico">⚙</span><span>设置</span>
        </button>
      </div>
    `;

    this.dockEl.querySelectorAll('.theme-dot').forEach((btn) => {
      btn.addEventListener('click', () => this.handlers.onThemeSelect?.(Number(btn.dataset.theme)));
    });
    this.dockEl.querySelectorAll('.dock-btn').forEach((btn) => {
      const action = btn.dataset.action;
      this._buttons[action] = btn;
      btn.addEventListener('click', () => this._handleAction(action));
    });
  }

  _bindGlobalEvents() {
    this.musicBtn?.addEventListener('click', () => this.handlers.onToggleMusic?.());
    this.pureBtn?.addEventListener('click', () => this.togglePureMode());
    this.skipCineBtn?.addEventListener('click', () => this.handlers.onSkipCinematic?.());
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
        this.handlers.onSkipCinematic?.();
      } else if (e.key >= '1' && e.key <= '4') {
        this.handlers.onThemeSelect?.(Number(e.key) - 1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        this.handlers.onToggleMorph?.();
      } else if (e.key === 'f' || e.key === 'F') {
        this.handlers.onStartFireworks?.();
      } else if (e.key === 'p' || e.key === 'P') {
        this.handlers.onOpenParlor?.();
      } else if (e.key === 't' || e.key === 'T') {
        this.handlers.onToggleTopper?.();
      } else if (e.key === 'r' || e.key === 'R') {
        this.handlers.onReplayCinematic?.();
      } else if (e.key === 'h' || e.key === 'H') {
        this.togglePureMode();
      } else if (e.key === 'm' || e.key === 'M') {
        this.handlers.onToggleMusic?.();
      } else if (e.key === 'g' || e.key === 'G') {
        this.handlers.onToggleGesture?.();
      }
    };
    window.addEventListener('keydown', this._onKeyDown);
  }

  _handleAction(action) {
    if (action === 'parlor') this.handlers.onOpenParlor?.();
    else if (action === 'fireworks') this.handlers.onStartFireworks?.();
    else if (action === 'topper') this.handlers.onToggleTopper?.();
    else if (action === 'morph') this.handlers.onToggleMorph?.();
    else if (action === 'gesture') this.handlers.onToggleGesture?.();
    else if (action === 'photos') this.openPhotosModal();
    else if (action === 'share') this.openGiftShareModal();
    else if (action === 'settings') this.openSettingsModal();
  }

  togglePureMode() {
    this.pureMode = !this.pureMode;
    document.body.classList.toggle('pure-cinema', this.pureMode);
    this.pureBtn?.classList.toggle('is-active', this.pureMode);
    const lbl = this.pureBtn?.querySelector('.pill-label');
    if (lbl) lbl.textContent = this.pureMode ? '还原' : '纯净';
    if (this.pureMode) this.toast('已切换纯净电影视角（方便录屏，点右上角还原）', 2200);
  }

  syncTheme(index) {
    this.dockEl.querySelectorAll('.theme-dot').forEach((el, i) => el.classList.toggle('is-active', i === index));
  }

  syncTopper(mode) {
    const ico = document.getElementById('ico-topper');
    const lbl = document.getElementById('label-topper');
    if (ico) ico.textContent = mode === 'heart' ? '♥' : '★';
    if (lbl) lbl.textContent = mode === 'heart' ? '爱心顶' : '星芒顶';
  }

  syncMorph(isNebula) {
    const lbl = document.getElementById('label-morph');
    if (lbl) lbl.textContent = isNebula ? '聚成树' : '星云态';
    this._buttons.morph?.classList.toggle('is-active', isNebula);
  }

  syncMusic(playing, track) {
    this.musicBtn?.classList.toggle('is-active', playing);
    if (this.musicLabel) this.musicLabel.textContent = playing ? (track?.name || '播放中') : '音乐';
  }

  syncQuality(preset) {
    if (this.qualityBadge) this.qualityBadge.textContent = preset.label;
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
    this.modalPanel.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });
  }

  openPhotosModal() {
    const state = this.handlers.getPhotoState?.();
    if (!state) return;
    const { photos, hasUserPhotos, ringVisible } = state;

    this._openModal(`
      <div class="modal-head">
        <h3>星河 & 客厅拍立得照片（${hasUserPhotos ? photos.length : 0} / 25）</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>
      <p class="modal-desc">上传照片后会同步展示在「星河环绕画廊」「600 粒子照片烟花」与「圣诞客厅树枝拍立得」三处。</p>
      <div class="modal-actions-row">
        <button class="btn-solid" id="m-upload-btn">+ 上传照片</button>
        <button class="btn-ghost" id="m-toggle-ring">${ringVisible ? '隐藏树周画廊' : '开启树周画廊'}</button>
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

    document.getElementById('m-upload-btn')?.addEventListener('click', () => this.fileInput.click());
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

  /**
   * 定制送礼中心（视频 2 同款「写一封信 · 打包送给 TA」+ 1080×1440 二维码海报）
   */
  async openGiftShareModal() {
    this._openModal(`
      <div class="modal-head">
        <h3>🎁 专属圣诞礼卡 · 海报 & 打包送给 TA</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>
      <div class="poster-loading">正在合成 1080×1440 高清星河海报与专属二维码…</div>
    `);

    try {
      const result = await this.handlers.onComposePoster?.();
      if (!result) return;
      this._openModal(`
        <div class="modal-head">
          <h3>🎁 专属圣诞礼卡 · 海报 & 单文件送礼</h3>
          <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
        </div>
        <div class="poster-preview-wrap">
          <img src="${result.dataUrl}" alt="星河圣诞树海报" class="poster-img" />
        </div>
        <div class="modal-actions-row">
          <button class="btn-solid" id="m-save-poster">保存 1080×1440 海报</button>
          <button class="btn-solid" id="m-export-html">🎁 导出单文件 HTML 礼物</button>
          <button class="btn-ghost" id="m-native-share">系统分享</button>
          <button class="btn-ghost" id="m-copy-link">复制专属链接</button>
          <button class="btn-ghost" id="m-edit-gift">✏️ 修改信件与祝福</button>
        </div>
      `);

      document.getElementById('m-save-poster')?.addEventListener('click', () => this.handlers.onDownloadPoster?.(result.dataUrl));
      document.getElementById('m-export-html')?.addEventListener('click', () => this.handlers.onExportSingleHtml?.());
      document.getElementById('m-native-share')?.addEventListener('click', () => this.handlers.onNativeShare?.(result));
      document.getElementById('m-edit-gift')?.addEventListener('click', () => this.openSettingsModal());
      document.getElementById('m-copy-link')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(result.shareUrl);
          this.toast('已复制带参专属链接，发给 TA 打开即见你的祝福');
        } catch {
          this.toast('请直接保存海报或导出 HTML 礼物发送');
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
    const { qualityKey, trackIndex, musicPlaying, codeVisible, ornamentsEnabled, gift } = state;

    this._openModal(`
      <div class="modal-head">
        <h3>⚙ 演出导演 · 定制信件 · 画质乐曲</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>

      <div class="setting-group">
        <label class="setting-label">电影开场与视觉开关</label>
        <div class="modal-actions-row" style="margin-bottom:0">
          <button class="btn-ghost" id="m-replay-cine">↻ 重播 15 秒礼盒开场</button>
          <button class="btn-ghost" id="m-toggle-code">${codeVisible ? '隐藏 noel.js 代码' : '显示 noel.js 代码'}</button>
          <button class="btn-ghost" id="m-toggle-orn">${ornamentsEnabled ? '隐藏 3D 挂件（纯粉树）' : '显示 3D 彩球礼盒'}</button>
        </div>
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
        <label class="setting-label">定制专属圣诞信件（同步至开场信封、情书、客厅与海报）</label>
        <div class="form-grid">
          <input id="inp-to" class="text-input" maxlength="16" placeholder="收件人昵称" value="${(gift.to || '').replace(/"/g, '&quot;')}" />
          <input id="inp-from" class="text-input" maxlength="16" placeholder="你的落款" value="${(gift.from || '').replace(/"/g, '&quot;')}" />
        </div>
        <input id="inp-wish" class="text-input" maxlength="28" placeholder="主祝福语" value="${(gift.wish || '').replace(/"/g, '&quot;')}" />
        <input id="inp-sub" class="text-input" maxlength="60" placeholder="情书寄语正文" value="${(gift.sub || '').replace(/"/g, '&quot;')}" />
        <div class="form-grid">
          <input id="inp-fw-line" class="text-input" maxlength="32" placeholder="客厅烟花表白语" value="${(gift.fireworkLine || '').replace(/"/g, '&quot;')}" />
          <input id="inp-date" class="text-input" type="date" value="${gift.countdownDate || '2026-12-25'}" />
        </div>
        <button class="btn-solid full-w" id="m-save-wish">保存定制并刷新全场景</button>
      </div>
    `);

    document.getElementById('m-replay-cine')?.addEventListener('click', () => {
      this.closeModal();
      this.handlers.onReplayCinematic?.();
    });
    document.getElementById('m-toggle-code')?.addEventListener('click', () => {
      this.handlers.onToggleCodeOverlay?.();
      this.openSettingsModal();
    });
    document.getElementById('m-toggle-orn')?.addEventListener('click', () => {
      this.handlers.onToggleOrnaments?.();
      this.openSettingsModal();
    });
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
      this.handlers.onUpdateBlessing?.({
        to: document.getElementById('inp-to').value,
        from: document.getElementById('inp-from').value,
        wish: document.getElementById('inp-wish').value,
        sub: document.getElementById('inp-sub').value,
        fireworkLine: document.getElementById('inp-fw-line').value,
        countdownDate: document.getElementById('inp-date').value,
      });
      this.closeModal();
      this.toast('专属圣诞信件与客厅定制已生效');
    });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
  }
}
