/* ============================================================================
   audio.js — Web Audio 시네마틱/ASMR SFX + 정글 앰비언트 (외부 오디오 파일 0개)
   - AudioContext 미지원 환경(iOS 구버전 WebView 등)에서도 절대 예외 없이 무음 동작.
   ========================================================================== */
(function () {
  'use strict';
  const JAR = (window.JAR = window.JAR || {});

  const A = {
    ctx: null, master: null, sfxBus: null, ambBus: null,
    enabled: true, noiseBuf: null, ready: false, unlocked: false,
    amb: { wind: null, windGain: null, windFilter: null, active: false, nextCricket: 0, nextBird: 0, nextCrackle: 0, nextDrop: 0 },
    night: 0, fire: false, rain: 0
  };

  function getCtx() {
    if (A.ctx) return A.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.enabled ? 0.9 : 0; A.master.connect(A.ctx.destination);
      A.sfxBus = A.ctx.createGain(); A.sfxBus.gain.value = 1; A.sfxBus.connect(A.master);
      A.ambBus = A.ctx.createGain(); A.ambBus.gain.value = 1; A.ambBus.connect(A.master);
      A.ready = true;
    } catch (e) { A.ctx = null; A.ready = false; }
    return A.ctx;
  }

  function noise() {
    const ctx = getCtx(); if (!ctx) return null;
    if (A.noiseBuf) return A.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A.noiseBuf = buf;
    return buf;
  }

  function env(g, t0, a, peak, dur) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  function tone(type, f0, f1, t0, dur, peak, curve) {
    const ctx = A.ctx; const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur * 0.9);
    env(g, t0, Math.min(0.02, dur * 0.2), peak, dur);
    o.connect(g); g.connect(A.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.03);
    return o;
  }
  function noiseBurst(t0, dur, peak, type, f0, f1, q) {
    const ctx = A.ctx; const src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type || 'bandpass';
    flt.frequency.setValueAtTime(f0 || 1000, t0);
    if (f1) flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    flt.Q.value = q || 1;
    const g = ctx.createGain();
    env(g, t0, Math.min(0.015, dur * 0.15), peak, dur);
    src.connect(flt); flt.connect(g); g.connect(A.sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  function play(name) {
    if (!A.enabled) return;
    const ctx = getCtx(); if (!ctx || !A.ready) return;
    try {
      if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
      const t = ctx.currentTime + 0.005;
      switch (name) {
        case 'roar': // 티라노 포효: 서브베이스 스윕 + 거친 노이즈
          tone('sawtooth', 92, 38, t, 1.25, 0.5);
          tone('square', 140, 52, t + 0.03, 0.9, 0.22);
          tone('sine', 58, 28, t, 1.45, 0.6);
          noiseBurst(t, 1.1, 0.42, 'bandpass', 520, 180, 0.7);
          noiseBurst(t + 0.05, 1.2, 0.3, 'lowpass', 320, 90, 0.5);
          break;
        case 'growl':
          tone('sawtooth', 110, 70, t, 0.45, 0.28);
          tone('square', 86, 60, t, 0.4, 0.16);
          noiseBurst(t, 0.42, 0.18, 'bandpass', 300, 140, 1.4);
          break;
        case 'dart': // 마취총 피융!
          tone('sine', 1900, 420, t, 0.16, 0.32);
          noiseBurst(t, 0.06, 0.3, 'highpass', 2600, 1800, 0.8);
          tone('triangle', 520, 220, t + 0.02, 0.1, 0.12);
          break;
        case 'shield': // 탕!
          tone('triangle', 540, 520, t, 0.42, 0.32);
          tone('sine', 810, 790, t, 0.34, 0.22);
          tone('sine', 1220, 1180, t, 0.22, 0.14);
          noiseBurst(t, 0.07, 0.4, 'highpass', 3000, 2000, 0.6);
          break;
        case 'block':
          tone('triangle', 430, 420, t, 0.3, 0.24);
          noiseBurst(t, 0.12, 0.25, 'bandpass', 1200, 600, 1.2);
          break;
        case 'scratch': // 찢!
          noiseBurst(t, 0.09, 0.5, 'bandpass', 3600, 2600, 1.5);
          noiseBurst(t + 0.07, 0.11, 0.45, 'bandpass', 3000, 1400, 1.3);
          noiseBurst(t + 0.15, 0.16, 0.36, 'bandpass', 2200, 800, 1.0);
          break;
        case 'splat': // 철퍽!
          noiseBurst(t, 0.22, 0.5, 'lowpass', 900, 180, 0.8);
          tone('sine', 240, 70, t, 0.2, 0.3);
          noiseBurst(t + 0.06, 0.1, 0.22, 'bandpass', 1800, 900, 2);
          break;
        case 'wipe':
          noiseBurst(t, 0.16, 0.22, 'bandpass', 900, 1700, 0.9);
          break;
        case 'chomp':
          noiseBurst(t, 0.06, 0.5, 'lowpass', 700, 200, 0.9);
          noiseBurst(t + 0.09, 0.07, 0.42, 'lowpass', 520, 160, 0.9);
          tone('square', 150, 70, t, 0.1, 0.2);
          break;
        case 'hurt':
          tone('sine', 180, 60, t, 0.28, 0.5);
          noiseBurst(t, 0.18, 0.36, 'lowpass', 1200, 200, 0.7);
          break;
        case 'munch': // 냠냠
          for (let i = 0; i < 3; i++) noiseBurst(t + i * 0.11, 0.07, 0.28, 'bandpass', 900 + i * 200, 600, 1.6);
          break;
        case 'chime': // 길들이기 성공 차임
          [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
            tone('triangle', f, f, t + i * 0.09, 0.5, 0.26);
            tone('sine', f * 2, f * 2, t + i * 0.09, 0.35, 0.08);
          });
          break;
        case 'crate':
          tone('sine', 880, 880, t, 0.16, 0.24); tone('sine', 1320, 1320, t + 0.09, 0.26, 0.22);
          break;
        case 'chop':
          noiseBurst(t, 0.05, 0.5, 'bandpass', 1500, 700, 1.2);
          tone('sine', 170, 70, t, 0.14, 0.34);
          break;
        case 'hammer':
          tone('triangle', 300, 180, t, 0.16, 0.3);
          noiseBurst(t, 0.05, 0.36, 'bandpass', 2200, 1200, 1.5);
          break;
        case 'fire':
          noiseBurst(t, 0.5, 0.34, 'bandpass', 400, 1400, 0.7);
          tone('sine', 220, 330, t, 0.3, 0.14);
          break;
        case 'dodge':
          noiseBurst(t, 0.16, 0.24, 'bandpass', 700, 1900, 0.9);
          break;
        case 'select':
          tone('sine', 660, 760, t, 0.07, 0.1);
          break;
        case 'tap':
          tone('sine', 520, 520, t, 0.05, 0.08);
          break;
        case 'wake':
          tone('triangle', 300, 520, t, 0.25, 0.2);
          break;
        case 'click':
          tone('triangle', 700, 900, t, 0.05, 0.1);
          break;
        case 'step': // 흙바닥 발소리 (아주 작게)
          noiseBurst(t, 0.055, 0.055, 'bandpass', 320, 140, 0.9);
          noiseBurst(t + 0.02, 0.05, 0.035, 'lowpass', 180, 90, 0.7);
          break;
        default: break;
      }
    } catch (e) { /* 무음 폴백 */ }
  }

  function startAmbience() {
    const ctx = getCtx(); if (!ctx || !A.ready || A.amb.active) return;
    try {
      const src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 420; flt.Q.value = 0.4;
      const g = ctx.createGain(); g.gain.value = 0.055;
      src.connect(flt); flt.connect(g); g.connect(A.ambBus);
      src.start();
      A.amb.wind = src; A.amb.windFilter = flt; A.amb.windGain = g; A.amb.active = true;
    } catch (e) { A.amb.active = false; }
  }

  // 매 프레임 호출: 정글 앰비언트(바람·풀벌레·새·모닥불·빗소리) 스케줄링
  function tick(night, fireOn, rain, active) {
    if (!A.enabled) return;
    const ctx = getCtx(); if (!ctx || !A.ready) return;
    if (!A.unlocked) return;
    if (active) startAmbience();
    const t = ctx.currentTime;
    try {
      if (A.amb.windGain) {
        const target = active ? 0.04 + 0.03 * (1 - night) + rain * 0.05 : 0.0001;
        A.amb.windGain.gain.setTargetAtTime(target, t, 0.6);
        if (A.amb.windFilter) A.amb.windFilter.frequency.setTargetAtTime(320 + 260 * (1 - night) + rain * 500, t, 0.8);
      }
      if (!active) return;
      // 풀벌레 (밤)
      if (night > 0.4 && t > A.amb.nextCricket) {
        A.amb.nextCricket = t + 0.5 + Math.random() * 1.4;
        const f = 3800 + Math.random() * 900;
        for (let i = 0; i < 4; i++) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          const t0 = t + 0.05 + i * 0.075;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.018 * night, t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
          o.connect(g); g.connect(A.ambBus); o.start(t0); o.stop(t0 + 0.07);
        }
      }
      // 먼 새소리 (낮)
      if (night < 0.4 && t > A.amb.nextBird) {
        A.amb.nextBird = t + 2.2 + Math.random() * 4.5;
        const base = 1700 + Math.random() * 1600, n = 2 + ((Math.random() * 3) | 0);
        for (let i = 0; i < n; i++) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          const t0 = t + 0.05 + i * 0.13;
          o.frequency.setValueAtTime(base, t0);
          o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.3), t0 + 0.08);
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.016 * (1 - night), t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.11);
          o.connect(g); g.connect(A.ambBus); o.start(t0); o.stop(t0 + 0.14);
        }
      }
      // 모닥불 타닥타닥
      if (fireOn && t > A.amb.nextCrackle) {
        A.amb.nextCrackle = t + 0.06 + Math.random() * 0.22;
        noiseBurst(t, 0.03 + Math.random() * 0.04, 0.05 + Math.random() * 0.08, 'bandpass', 1400 + Math.random() * 2600, 900, 1.8);
      }
      // 빗소리 (드문 빗방울 + 노이즈)
      if (rain > 0.05 && t > A.amb.nextDrop) {
        A.amb.nextDrop = t + 0.08 + Math.random() * 0.25;
        noiseBurst(t, 0.04, 0.03 * rain, 'highpass', 3000, 2000, 0.8);
      }
    } catch (e) { /* ignore */ }
  }

  function unlock() {
    const ctx = getCtx(); if (!ctx) return;
    A.unlocked = true;
    try { if (ctx.state === 'suspended') { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } } catch (e) {}
  }
  function setEnabled(b) {
    A.enabled = !!b;
    if (A.master) { try { A.master.gain.setTargetAtTime(A.enabled ? 0.9 : 0, A.ctx.currentTime, 0.05); } catch (e) {} }
    if (!A.enabled && A.amb.windGain) { try { A.amb.windGain.gain.setTargetAtTime(0.0001, A.ctx.currentTime, 0.1); } catch (e) {} }
  }

  JAR.audio = { play, tick, unlock, setEnabled, isEnabled: function () { return A.enabled; }, _A: A };
})();
