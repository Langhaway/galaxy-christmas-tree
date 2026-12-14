import { Capacitor } from '@capacitor/core';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * 移动端横屏全屏 + 微信内置浏览器 + Capacitor 原生横屏/状态栏适配：
 * - 在 Capacitor 安卓/iOS 原生 App 内使用 ScreenOrientation + StatusBar 真正锁定沉浸横屏
 * - 在浏览器内尝试 requestFullscreen + screen.orientation.lock('landscape')
 * - 浏览器不支持方向锁时平滑退化为 CSS 横屏旋转模式并给轻提示
 */

export class MobileLandscape {
  constructor(buttonEl, onNotify) {
    this.buttonEl = buttonEl;
    this.onNotify = onNotify;
    this.isLandscapeSim = false;
    this.isNativeLandscape = false;
    this.isNative = Capacitor.isNativePlatform();
    this.isWeChat = /MicroMessenger/i.test(navigator.userAgent);
    this.isMobile = this.isNative || /Android|iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent);

    this._onClick = () => this.toggle();
    this._onFsChange = () => this._syncButtonLabel();

    if (this.buttonEl) {
      this.buttonEl.addEventListener('click', this._onClick);
    }
    document.addEventListener('fullscreenchange', this._onFsChange);

    if (this.isNative) {
      this._initNativeStatusBar();
    }
  }

  async _initNativeStatusBar() {
    try {
      await StatusBar.setOverlaysWebView({ overlay: true });
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#040714' });
    } catch {
      // ignore on unsupported devices
    }
  }

  async toggle() {
    // 1. Capacitor 原生 App 模式
    if (this.isNative) {
      try {
        if (this.isNativeLandscape) {
          await ScreenOrientation.lock({ orientation: 'portrait' });
          await ScreenOrientation.unlock();
          await StatusBar.show();
          this.isNativeLandscape = false;
          this._syncButtonLabel();
          this.onNotify?.('已恢复竖屏模式');
        } else {
          await ScreenOrientation.lock({ orientation: 'landscape' });
          await StatusBar.hide();
          this.isNativeLandscape = true;
          this._syncButtonLabel();
          this.onNotify?.('已切换原生沉浸横屏');
        }
        window.dispatchEvent(new Event('resize'));
        return;
      } catch {
        // 降级到 CSS 旋转
      }
    }

    // 2. 退出 CSS 模拟横屏
    if (this.isLandscapeSim) {
      this._setCssLandscape(false);
      this.onNotify?.('已退出模拟横屏模式');
      return;
    }

    // 3. 退出浏览器全屏
    if (document.fullscreenElement) {
      try {
        screen.orientation?.unlock?.();
        await document.exitFullscreen();
      } catch {
        // ignore
      }
      this._syncButtonLabel();
      return;
    }

    // 4. 尝试浏览器原生全屏 + 方向锁定
    let nativeLocked = false;
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      if (this.isMobile && screen.orientation?.lock) {
        await screen.orientation.lock('landscape');
        nativeLocked = true;
      } else if (!this.isMobile && document.fullscreenElement) {
        nativeLocked = true;
      }
    } catch {
      nativeLocked = false;
    }

    if (nativeLocked) {
      this._syncButtonLabel();
      this.onNotify?.(this.isMobile ? '已切换沉浸横屏全屏' : '已进入全屏模式');
      return;
    }

    // 5. 移动端方向锁失败：退化为 CSS 旋转横屏
    if (this.isMobile && window.innerHeight > window.innerWidth) {
      this._setCssLandscape(true);
      this.onNotify?.('已切换 CSS 宽屏视图（亦可解锁手机自动旋转横向观赏）');
    } else if (!document.fullscreenElement) {
      this.onNotify?.('请横向旋转设备以获得更震撼的星河全景');
    }
  }

  _setCssLandscape(enable) {
    this.isLandscapeSim = enable;
    document.body.classList.toggle('css-landscape', enable);
    this._syncButtonLabel();
    window.dispatchEvent(new Event('resize'));
  }

  _syncButtonLabel() {
    if (!this.buttonEl) return;
    const active = this.isNativeLandscape || this.isLandscapeSim || Boolean(document.fullscreenElement);
    const label = this.buttonEl.querySelector('.pill-label');
    if (label) label.textContent = active ? '还原' : (this.isMobile ? '横屏' : '全屏');
    this.buttonEl.classList.toggle('is-active', active);
  }

  dispose() {
    this.buttonEl?.removeEventListener('click', this._onClick);
    document.removeEventListener('fullscreenchange', this._onFsChange);
  }
}
