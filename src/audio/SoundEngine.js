import { TRACKS } from '../config/tracks.js';

/**
 * 零外链 WebAudio 音乐与拟真烟花音效引擎：
 * - 3 首可切换圣诞/星河乐曲（八音盒钢片琴主奏 + 温暖和声铺底）
 * - 拟真程序化烟花音效（升空呼啸 / 低频震响炸裂 / 高频噼啪尾音）与交互叮咚音效
 * - 严格遵守移动端/微信浏览器策略：首帧后由 touchstart / pointerdown / WeixinJSBridgeReady 解锁起播
 */

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;

    this.trackIndex = 0;
    this.isPlaying = false;
    this.muted = false;
    this._schedulerTimer = 0;
    this._melodyStep = 0;
    this._chordStep = 0;
    this._nextMelodyTime = 0;
    this._nextChordTime = 0;
    this._unlocked = false;

    this._setupUnlockHooks();
  }

  _setupUnlockHooks() {
    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this._unlocked = true;
    };
    window.addEventListener('touchstart', unlock, { passive: true, once: true });
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    document.addEventListener('WeixinJSBridgeReady', unlock, false);
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.72;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.42;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.62;

    this.musicGain.connect(compressor);
    this.sfxGain.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // 预生成 2 秒白噪声缓存，供烟花升空/炸响/噼啪尾音复用
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    return this.ctx;
  }

  getCurrentTrack() {
    return TRACKS[this.trackIndex];
  }

  startMusic() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    this.muted = false;
    if (this.isPlaying) return true;

    this.isPlaying = true;
    this._melodyStep = 0;
    this._chordStep = 0;
    const now = ctx.currentTime + 0.08;
    this._nextMelodyTime = now;
    this._nextChordTime = now;

    this._schedulerTimer = window.setInterval(() => this._schedule(), 80);
    return true;
  }

  stopMusic() {
    this.isPlaying = false;
    if (this._schedulerTimer) {
      window.clearInterval(this._schedulerTimer);
      this._schedulerTimer = 0;
    }
  }

  toggleMusic() {
    if (this.isPlaying) {
      this.stopMusic();
      return false;
    }
    return this.startMusic();
  }

  selectTrack(index) {
    this.trackIndex = ((index % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (this.isPlaying) {
      this.stopMusic();
      this.startMusic();
    } else {
      this.startMusic();
    }
    return TRACKS[this.trackIndex];
  }

  nextTrack() {
    return this.selectTrack(this.trackIndex + 1);
  }

  _schedule() {
    if (!this.isPlaying || !this.ctx || this.ctx.state !== 'running') return;
    const track = TRACKS[this.trackIndex];
    const secPerBeat = 60 / track.tempo;
    const horizon = this.ctx.currentTime + 0.35;

    while (this._nextMelodyTime < horizon) {
      const [midi, beats] = track.melody[this._melodyStep % track.melody.length];
      if (midi > 0) {
        this._playBellNote(midiToFreq(midi), this._nextMelodyTime, beats * secPerBeat, track.waveform);
      }
      this._nextMelodyTime += beats * secPerBeat;
      this._melodyStep++;
    }

    while (this._nextChordTime < horizon) {
      const [notes, beats] = track.chords[this._chordStep % track.chords.length];
      this._playWarmPad(notes, this._nextChordTime, beats * secPerBeat, track.padType);
      this._nextChordTime += beats * secPerBeat;
      this._chordStep++;
    }
  }

  _playBellNote(freq, time, dur, wave = 'sine') {
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = wave;
    osc1.frequency.setValueAtTime(freq, time);
    // 八音盒泛音叠加（2 倍频轻柔闪烁）
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, time);

    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.24, time + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + Math.min(dur * 1.45, 2.1));

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    const stopAt = time + Math.min(dur * 1.5, 2.2);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }

  _playWarmPad(midiNotes, time, dur, wave = 'sine') {
    const ctx = this.ctx;
    for (const midi of midiNotes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 680;

      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(midi), time);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.055, time + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc.stop(time + dur + 0.05);
    }
  }

  /**
   * 交互星尘轻响
   */
  playSparkChime() {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const scale = [72, 74, 76, 79, 81, 84, 88];
    const midi = scale[Math.floor(Math.random() * scale.length)];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), now);
    osc.frequency.exponentialRampToValueAtTime(midiToFreq(midi + 12), now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  /**
   * 3→2→1 倒计时清脆钟声
   */
  playCountdownTick(isFinal = false) {
    const ctx = this.ensureContext();
    if (!ctx || this.muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const freq = isFinal ? 1046.5 : 783.99;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(isFinal ? 0.34 : 0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (isFinal ? 0.95 : 0.45));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  /**
   * 烟花升空呼啸声
   */
  playFireworkLaunch() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.58);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.68);
  }

  /**
   * 烟花夜空炸响 + 低频震动 + 噼啪星火尾音
   */
  playFireworkBoom() {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || this.muted) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;

    // 1. 低频闷响震波
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    subGain.gain.setValueAtTime(0.45, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.55);

    // 2. 礼花扩散爆鸣噪声
    const boomSrc = ctx.createBufferSource();
    boomSrc.buffer = this.noiseBuffer;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(1450, now);
    lowpass.frequency.exponentialRampToValueAtTime(220, now + 0.85);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(0.36, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.92);
    boomSrc.connect(lowpass);
    lowpass.connect(boomGain);
    boomGain.connect(this.sfxGain);
    boomSrc.start(now);
    boomSrc.stop(now + 0.95);

    // 3. 噼啪星尘尾音（8 颗延迟微爆）
    for (let i = 0; i < 8; i++) {
      const t = now + 0.16 + i * 0.095 + Math.random() * 0.08;
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800 + Math.random() * 2400;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.exponentialRampToValueAtTime(0.11 + Math.random() * 0.07, t + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
      crack.connect(hp);
      hp.connect(cg);
      cg.connect(this.sfxGain);
      crack.start(t, Math.random() * 1.2, 0.08);
    }
  }

  dispose() {
    this.stopMusic();
    this.ctx?.close?.();
    this.ctx = null;
  }
}
