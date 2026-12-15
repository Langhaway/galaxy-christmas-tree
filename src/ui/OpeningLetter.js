/**
 * 第 1 幕 · 羊皮纸开场圣诞信封（复刻视频 2 仪式感开场，兼任 iOS/微信 音频解锁首击点）
 */

export class OpeningLetter {
  constructor(containerEl, handlers = {}) {
    this.container = containerEl;
    this.handlers = handlers;
    this.dismissed = false;
  }

  show({ to, from, wish, letter }) {
    if (!this.container) return;
    this.dismissed = false;
    this.container.innerHTML = `
      <div class="letter-envelope">
        <div class="letter-seal">✦</div>
        <div class="letter-kicker">MERRY CHRISTMAS LETTER</div>
        <h2 class="letter-heading">写给你的圣诞夜</h2>
        <div class="letter-salutation">亲爱的 <span>${this._esc(to || '特别的你')}</span>：</div>
        <p class="letter-copy">${this._esc(letter || `${wish || '圣诞快乐！'} 世上本没有圣诞老人，所有的礼物和惊喜都来自于爱你的人。今晚我用代码为你点亮一棵会下雪的星河圣诞树，也备好了暖炉与极光窗景。`)}</p>
        <div class="letter-sign">—— ${this._esc(from || '星河寄语')}</div>
        <div class="letter-actions">
          <button class="letter-cta-primary" id="btn-open-galaxy">✨ 开启礼盒 · 点亮星河圣诞树</button>
          <button class="letter-cta-secondary" id="btn-open-parlor">🏡 直接推门进入圣诞客厅</button>
        </div>
      </div>
    `;
    this.container.classList.remove('hidden');
    requestAnimationFrame(() => this.container.classList.add('is-visible'));

    this.container.querySelector('#btn-open-galaxy')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onEnterGalaxy?.();
    });
    this.container.querySelector('#btn-open-parlor')?.addEventListener('click', () => {
      this.hide();
      this.handlers.onEnterParlor?.();
    });
  }

  hide() {
    if (this.dismissed) return;
    this.dismissed = true;
    this.container?.classList.remove('is-visible');
    window.setTimeout(() => this.container?.classList.add('hidden'), 420);
  }

  _esc(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
