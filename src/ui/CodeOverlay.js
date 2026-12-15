/**
 * 视频 1 标志性「左侧 noel.js 浪漫代码同步打字 + 右侧发光手写情书」叠层：
 * - 严格跟随 15.6 秒电影开场阶段逐行打字浮现（gift.open -> light.spiral -> tree.formFrom -> heart -> write）
 * - 支持一键隐藏/切换「纯净展示模式」，移动端自动收束防止遮挡树体
 */

const CODE_LINES = [
  { stage: 1, html: '<span class="ck">const</span> <span class="cv">tree</span> = <span class="ck">new</span> <span class="cf">Pine</span>();' },
  { stage: 1, html: '<span class="ck">const</span> <span class="cv">light</span> = <span class="cv">gift</span>.<span class="cf">open</span>();' },
  { stage: 2, html: '<span class="ck">await</span> <span class="cv">light</span>.<span class="cf">spiral</span>();' },
  { stage: 3, html: '<span class="ck">const</span> <span class="cv">dust</span> = <span class="cv">light</span>.<span class="cf">scatter</span>();' },
  { stage: 4, html: '<span class="ck">await</span> <span class="cv">dust</span>.<span class="cf">gather</span>();' },
  { stage: 4, html: '<span class="cv">tree</span>.<span class="cf">formFrom</span>(<span class="cv">dust</span>);' },
  { stage: 5, html: '<span class="ck">await</span> <span class="cv">dust</span>.<span class="cf">trace</span>(<span class="cv">ribbon</span>);' },
  { stage: 6, html: '<span class="cv">tree</span>.<span class="cv">tip</span> = <span class="cf">heart</span>(<span class="cv">dust</span>);' },
  { stage: 6, html: '<span class="cf">write</span>(<span class="cs">"Merry Christmas"</span>);' },
];

export class CodeOverlay {
  constructor() {
    this.codeBox = document.getElementById('noel-code-overlay');
    this.codeBody = document.getElementById('noel-code-body');
    this.letterBox = document.getElementById('side-letter-overlay');
    this.letterTo = document.getElementById('side-letter-to');
    this.letterBody = document.getElementById('side-letter-body');
    this.letterFrom = document.getElementById('side-letter-from');
    this.cineBar = document.getElementById('cine-action-bar');

    this.enabled = true;
    this.visibleLines = 0;
  }

  setEnabled(flag) {
    this.enabled = flag;
    this.codeBox?.classList.toggle('hidden', !flag);
    this.letterBox?.classList.toggle('hidden', !flag);
  }

  syncLetterContent({ to, wish, sub, from }) {
    if (this.letterTo) this.letterTo.textContent = `TO: ${to || '亲爱的你'}`;
    if (this.letterBody) {
      this.letterBody.textContent = `${wish || '圣诞快乐！'}\n${sub || '但愿这个冬天，爱与好运同在，在无法预料的未来里，我们平安就好。祝眉目舒展，顺问冬安。'}`;
    }
    if (this.letterFrom) this.letterFrom.textContent = `—— ${from || '星河寄语'}`;
  }

  reset() {
    this.visibleLines = 0;
    if (this.codeBody) this.codeBody.innerHTML = '';
    this.letterBox?.classList.remove('is-revealed');
    if (this.enabled) {
      this.codeBox?.classList.remove('hidden');
      this.codeBox?.classList.add('is-active');
    }
    this.cineBar?.classList.remove('hidden');
  }

  setStage(stage) {
    if (!this.enabled || !this.codeBody) return;
    const targetLines = CODE_LINES.filter((l) => l.stage <= stage);
    if (targetLines.length > this.visibleLines) {
      for (let i = this.visibleLines; i < targetLines.length; i++) {
        const row = document.createElement('div');
        row.className = 'code-line';
        row.innerHTML = `<span class="line-no">${String(i + 1).padStart(2, ' ')}</span><span class="line-src">${targetLines[i].html}</span>`;
        this.codeBody.appendChild(row);
      }
      this.visibleLines = targetLines.length;
    }

    if (stage >= 6) {
      this.letterBox?.classList.remove('hidden');
      requestAnimationFrame(() => this.letterBox?.classList.add('is-revealed'));
    }
  }

  showAllImmediate() {
    this.visibleLines = 0;
    if (this.codeBody) this.codeBody.innerHTML = '';
    this.setStage(6);
    this.cineBar?.classList.add('hidden');
  }

  onCinematicComplete() {
    this.cineBar?.classList.add('hidden');
  }
}
