import { Capacitor } from '@capacitor/core';

/**
 * PWA 安装引导与 Service Worker 注册：
 * - 仅在非 Capacitor 原生 App 环境下注册 ./sw.js（避免与安卓原生 WebView 冲突）
 * - Android Chrome / Edge：捕获 beforeinstallprompt，一键弹出原生安装弹窗
 * - iPhone / iPad Safari：展示「加桌面」入口与清晰两步添加主屏幕指引
 * - 已以独立 App 模式（standalone）运行时自动隐藏按钮
 */

export class PwaInstaller {
  constructor(buttonEl, controls) {
    this.buttonEl = buttonEl;
    this.controls = controls;
    this.deferredPrompt = null;

    this.isNative = Capacitor.isNativePlatform();
    this.isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    this.isIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    this.isWeChat = /MicroMessenger/i.test(navigator.userAgent);

    if (this.isNative) return;

    this._registerServiceWorker();
    if (this.isStandalone || !this.buttonEl) return;

    this._onClick = () => this._handleClick();
    this.buttonEl.addEventListener('click', this._onClick);

    // iOS 浏览器不会触发 beforeinstallprompt，直接显示「加桌面」引导按钮
    if (this.isIOS) {
      this._showButton('加桌面');
    }

    // Android / 桌面 Chromium 捕获原生安装事件
    this._onBeforeInstall = (e) => {
      e.preventDefault();
      this.deferredPrompt = e;
      this._showButton('装桌面');
    };
    this._onInstalled = () => {
      this.deferredPrompt = null;
      this.buttonEl.classList.add('hidden');
      this.controls.toast('已添加到主屏幕，随时可像 App 一样全屏打开');
    };

    window.addEventListener('beforeinstallprompt', this._onBeforeInstall);
    window.addEventListener('appinstalled', this._onInstalled);
  }

  _registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const isSecure = window.isSecureContext || location.hostname === 'localhost';
    if (!isSecure) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    });
  }

  _showButton(labelText) {
    const lbl = this.buttonEl.querySelector('.pill-label');
    if (lbl) lbl.textContent = labelText;
    this.buttonEl.classList.remove('hidden');
  }

  async _handleClick() {
    if (this.deferredPrompt) {
      this.deferredPrompt.prompt();
      try {
        await this.deferredPrompt.userChoice;
      } catch {
        // ignore
      }
      this.deferredPrompt = null;
      return;
    }

    // iOS Safari / 微信指引弹窗
    const wechatTip = this.isWeChat
      ? `<div class="pwa-step"><strong>第 0 步（微信内）：</strong>点右上角 <b>「⋯」</b> → 选择 <b>「在默认浏览器打开（Safari）」</b>。</div>`
      : '';

    this.controls._openModal(`
      <div class="modal-head">
        <h3>添加到 iPhone 桌面（全屏 App 体验）</h3>
        <button class="modal-close" data-close-modal aria-label="关闭">✕</button>
      </div>
      <div class="pwa-guide">
        <div class="pwa-icon-row">
          <img src="./icons/apple-touch-icon.png" alt="星河圣诞树图标" class="pwa-app-icon" />
          <div>
            <strong>星河粒子圣诞树</strong>
            <p class="modal-desc" style="margin:4px 0 0;">免下载商店、全屏无地址栏、支持离线打开与手势模型缓存。</p>
          </div>
        </div>
        ${wechatTip}
        <div class="pwa-step"><strong>第 1 步：</strong>点击 Safari 底部工具栏的 <b>「分享 ⇪」</b> 按钮。</div>
        <div class="pwa-step"><strong>第 2 步：</strong>向上滑动菜单，点击 <b>「添加到主屏幕」</b> → 右上角点 <b>「添加」</b> 即可。</div>
        <button class="btn-solid full-w" data-close-modal>我知道了</button>
      </div>
    `);
  }

  dispose() {
    if (this._onClick) this.buttonEl?.removeEventListener('click', this._onClick);
    if (this._onBeforeInstall) window.removeEventListener('beforeinstallprompt', this._onBeforeInstall);
    if (this._onInstalled) window.removeEventListener('appinstalled', this._onInstalled);
  }
}
