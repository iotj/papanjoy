/* ============================================================
   타자 스매시: 번개 키보드 — 절차적 Web Audio 사운드
   외부 오디오 파일 0개 · AudioContext 없으면 조용히 넘어감
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};

  class Sound {
    constructor() {
      this.enabled = true;
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.lastKey = 0;
    }

    ensure() {
      if (this.ctx) return this.ctx;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.master.connect(this.ctx.destination);
      } catch (e) {
        this.ctx = null;
        this.master = null;
      }
      return this.ctx;
    }

    resume() {
      const c = this.ensure();
      if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { } }
    }

    setEnabled(on) { this.enabled = !!on; }

    _ok() { return this.enabled && this.ensure(); }

    // ── 기본 소리 소스 ──────────────────────────────────────
    tone(o) {
      const ctx = this._ok();
      if (!ctx) return;
      try {
        const t0 = ctx.currentTime + (o.delay || 0);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.dur || 0.1));
        const vol = (o.vol == null ? 0.2 : o.vol);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
        osc.connect(g); g.connect(this.master);
        osc.start(t0); osc.stop(t0 + (o.dur || 0.1) + 0.03);
      } catch (e) { }
    }

    _noise(ctx) {
      if (this.noiseBuf) return this.noiseBuf;
      try {
        const len = Math.floor(ctx.sampleRate * 1.2);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      } catch (e) { this.noiseBuf = null; }
      return this.noiseBuf;
    }

    noise(o) {
      const ctx = this._ok();
      if (!ctx) return;
      try {
        const buf = this._noise(ctx);
        if (!buf) return;
        const t0 = ctx.currentTime + (o.delay || 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const flt = ctx.createBiquadFilter();
        flt.type = o.filter || 'bandpass';
        flt.frequency.setValueAtTime(o.freq || 1400, t0);
        if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + (o.dur || 0.12));
        flt.Q.value = o.q || 0.9;
        const g = ctx.createGain();
        const vol = (o.vol == null ? 0.2 : o.vol);
        g.gain.setValueAtTime(vol, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
        src.connect(flt); flt.connect(g); g.connect(this.master);
        src.start(t0, Math.random() * 0.3, (o.dur || 0.12) + 0.05);
      } catch (e) { }
    }

    // ── 게임 사운드 ────────────────────────────────────────
    click() {
      this.tone({ freq: 880, to: 620, dur: 0.05, type: 'triangle', vol: 0.1 });
    }
    lock() {
      this.tone({ freq: 1320, dur: 0.035, type: 'sine', vol: 0.05 });
    }
    spawn() {
      // 운석 등장 경고음 — 낮게 웅 하는 한 음
      this.tone({ freq: 300, to: 190, dur: 0.14, type: 'sine', vol: 0.07 });
    }
    key() {
      const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (now - this.lastKey < 24) return;
      this.lastKey = now;
      this.noise({ freq: 2600, to: 1400, dur: 0.028, vol: 0.07, q: 1.4 });
      this.tone({ freq: 420, to: 240, dur: 0.03, type: 'square', vol: 0.035 });
    }
    error() {
      this.tone({ freq: 190, to: 120, dur: 0.16, type: 'sawtooth', vol: 0.14 });
    }
    hurt() {
      this.tone({ freq: 220, to: 70, dur: 0.34, type: 'sawtooth', vol: 0.22 });
      this.noise({ freq: 420, to: 120, dur: 0.3, vol: 0.22, filter: 'lowpass' });
    }
    start() {
      this.tone({ freq: 330, to: 660, dur: 0.12, type: 'triangle', vol: 0.14 });
      this.tone({ freq: 495, to: 990, dur: 0.14, type: 'triangle', vol: 0.1, delay: 0.07 });
    }
    pause() {
      this.tone({ freq: 520, to: 320, dur: 0.1, type: 'sine', vol: 0.1 });
    }
    smashing(combo) {
      // 번개 찌릿 + 저음 쾅
      this.noise({ freq: 5200, to: 700, dur: 0.2, vol: 0.22, filter: 'highpass', q: 0.7 });
      this.tone({ freq: 1100, to: 90, dur: 0.2, type: 'sawtooth', vol: 0.16 });
      this.tone({ freq: 72, to: 44, dur: 0.24, type: 'sine', vol: 0.3 });
      // 콤보가 높을수록 높은 종소리
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1046.5];
      const note = scale[Math.min(scale.length - 1, Math.max(0, (combo || 1) - 1))];
      this.tone({ freq: note, dur: 0.1, type: 'triangle', vol: 0.11, delay: 0.03 });
    }
    combo(combo) {
      const base = 659.25;
      [1, 1.25, 1.5, 2].forEach((m, i) => {
        this.tone({ freq: base * m, dur: 0.12, type: 'triangle', vol: 0.12, delay: i * 0.055 });
      });
    }
    wave() {
      this.tone({ freq: 392, to: 523.25, dur: 0.16, type: 'triangle', vol: 0.12 });
      this.tone({ freq: 523.25, to: 783.99, dur: 0.2, type: 'triangle', vol: 0.11, delay: 0.12 });
    }
    over(res) {
      const win = res && res.stars >= 2;
      const notes = win ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 293.66, 220];
      notes.forEach((f, i) => {
        this.tone({ freq: f, dur: win ? 0.2 : 0.26, type: 'triangle', vol: 0.14, delay: i * 0.13 });
      });
      if (win) this.noise({ freq: 6000, to: 2000, dur: 0.5, vol: 0.08, filter: 'highpass', delay: 0.1 });
    }
  }

  TS.Sound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
