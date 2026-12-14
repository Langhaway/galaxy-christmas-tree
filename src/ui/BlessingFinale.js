/**
 * 底部祝福语逐字淡入动画（入场第 4.4 秒触发，绝不压树）：
 * - 支持读取 URL 参数 ?to=名字&wish=祝福&from=落款
 * - 支持随主题切换实时更新 textColor
 * - 遵守 prefers-reduced-motion（直接显现）
 */

export class BlessingFinale {
  constructor() {
    this.stageEl = document.getElementById('blessing-stage');
    this.toEl = document.getElementById('blessing-to');
    this.wishEl = document.getElementById('blessing-wish');
    this.subEl = document.getElementById('blessing-sub');

    const params = new URLSearchParams(window.location.search);
    this.to = (params.get('to') || '').trim() || '给特别的你';
    this.wish = (params.get('wish') || '').trim() || '圣诞快乐 · 星河长明';
    this.from = (params.get('from') || '').trim() || '星河寄语';
    this.sub = '';
    this.revealed = false;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  }

  getData() {
    return {
      to: this.to,
      wish: this.wish,
      from: this.from,
      sub: this.sub,
    };
  }

  setTheme(theme) {
    if (!theme) return;
    if (!this.sub) this.sub = theme.defaultSub;
    document.documentElement.style.setProperty('--theme-text', theme.textColor);
    document.documentElement.style.setProperty('--theme-accent', theme.accentCss);
    if (this.revealed) {
      this.subEl.textContent = this.sub || theme.defaultSub;
    }
  }

  updateContent({ to, wish, from, sub }, theme) {
    if (typeof to === 'string') this.to = to.trim() || '给特别的你';
    if (typeof wish === 'string') this.wish = wish.trim() || '圣诞快乐 · 星河长明';
    if (typeof from === 'string') this.from = from.trim() || '星河寄语';
    if (typeof sub === 'string') this.sub = sub.trim() || theme?.defaultSub || '';
    this.reveal(theme, true);
  }

  reveal(theme, instant = false) {
    this.revealed = true;
    if (theme) {
      this.setTheme(theme);
    }

    this.toEl.textContent = this.to ? `TO · ${this.to}` : '';
    this.subEl.textContent = this.sub || theme?.defaultSub || '';
    this.wishEl.innerHTML = '';

    const chars = Array.from(this.wish);
    const skipAnim = instant || this.reducedMotion;
    chars.forEach((ch, idx) => {
      const span = document.createElement('span');
      span.className = skipAnim ? 'blessing-char visible' : 'blessing-char';
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      if (!skipAnim) {
        span.style.animationDelay = `${idx * 75}ms`;
      }
      this.wishEl.appendChild(span);
    });

    this.stageEl.classList.add('is-visible');
  }
}
