/* ============================================================================
   리얼 핸드 AR 배틀 — 절차적 Web Audio (외부 음원 파일 0개)
   - 천둥 폭발음, 해머 상승 휘익+금속 CLANG, 해머 번개 지직, 티라노 포효/발구름,
     심장 박동, 모닥불 장작 소리, 조명탄, 길들이기 차임 등 전부 오실레이터/노이즈로 합성.
   - AudioContext 가 없는 환경(구버전 iOS 웹뷰 등)에서도 절대 throw 하지 않는다.
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};

  var S = {
    ctx: null, master: null, muted: false, noiseBuf: null,
    fireT: 0, heartT: 0, lastZap: 0
  };

  function AC() { return root.AudioContext || root.webkitAudioContext || null; }

  function unlock() {
    try {
      if (!S.ctx) {
        var C = AC();
        if (!C) return false;
        S.ctx = new C();
        S.master = S.ctx.createGain();
        S.master.gain.value = S.muted ? 0 : 0.75;
        S.master.connect(S.ctx.destination);
        // 1초 화이트 노이즈 버퍼 (천둥·바람·폭발에 재사용)
        var sr = S.ctx.sampleRate || 44100;
        var len = Math.max(1, Math.floor(sr * 1.0));
        var buf = S.ctx.createBuffer(1, len, sr);
        var d = buf.getChannelData(0);
        var seed = 20270101;
        for (var i = 0; i < len; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          d[i] = (seed / 2147483648) * 1.0 - 1.0;
        }
        S.noiseBuf = buf;
      }
      if (S.ctx.state === 'suspended' && S.ctx.resume) {
        try { S.ctx.resume(); } catch (e) {}
      }
      return true;
    } catch (e) { return false; }
  }

  function ok() { return !!(S.ctx && S.master && !S.muted); }
  function now() { return (S.ctx && S.ctx.currentTime) || 0; }

  // ── 합성 헬퍼 ──────────────────────────────────────────────
  function env(g, t0, attack, peak, decay) {
    try {
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    } catch (e) {}
  }
  function osc(type, f0, f1, dur, vol, delay, curve) {
    if (!ok()) return;
    try {
      var t0 = now() + (delay || 0);
      var o = S.ctx.createOscillator(), g = S.ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1 && f1 !== f0) {
        if (curve === 'lin') o.frequency.linearRampToValueAtTime(Math.max(20, f1), t0 + dur);
        else o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      }
      env(g, t0, Math.min(0.02, dur * 0.25), vol, dur);
      o.connect(g); g.connect(S.master);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) {}
  }
  function noise(dur, vol, ftype, f0, f1, delay, q) {
    if (!ok() || !S.noiseBuf) return;
    try {
      var t0 = now() + (delay || 0);
      var src = S.ctx.createBufferSource();
      src.buffer = S.noiseBuf;
      if (src.loop !== undefined) src.loop = true;
      var flt = S.ctx.createBiquadFilter();
      flt.type = ftype || 'lowpass';
      flt.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      if (q !== undefined) flt.Q.value = q;
      var g = S.ctx.createGain();
      env(g, t0, Math.min(0.03, dur * 0.2), vol, dur);
      src.connect(flt); flt.connect(g); g.connect(S.master);
      src.start(t0); src.stop(t0 + dur + 0.08);
    } catch (e) {}
  }

  // ── 효과음 ─────────────────────────────────────────────────
  function thunderBoom() {
    if (!ok()) return;
    noise(1.5, 0.55, 'lowpass', 420, 55);
    noise(0.16, 0.4, 'highpass', 1800, 900);
    osc('sine', 96, 34, 0.9, 0.5);
    osc('triangle', 150, 48, 0.5, 0.18, 0.02);
  }
  function whooshRise(dur) {
    dur = dur || 0.55;
    if (!ok()) return;
    noise(dur, 0.24, 'bandpass', 260, 2600, 0, 1.4);
    osc('sawtooth', 140, 720, dur, 0.12);
    osc('sine', 70, 300, dur, 0.14);
  }
  function recallWhoosh() {
    if (!ok()) return;
    noise(0.4, 0.2, 'bandpass', 1800, 320, 0, 1.2);
    osc('triangle', 520, 180, 0.4, 0.1);
  }
  function clang() {
    if (!ok()) return;
    // 금속 비조화 배음 + 저역 타격
    osc('triangle', 392, 388, 0.55, 0.24);
    osc('square', 1108, 1102, 0.34, 0.1);
    osc('triangle', 1764, 1750, 0.24, 0.07);
    osc('sine', 104, 52, 0.36, 0.5);
    noise(0.09, 0.34, 'highpass', 2400, 1400);
    noise(0.5, 0.1, 'lowpass', 900, 200, 0.02);
  }
  function clangLight() {
    if (!ok()) return;
    osc('triangle', 520, 500, 0.28, 0.16);
    osc('square', 1320, 1310, 0.16, 0.06);
    osc('sine', 120, 64, 0.2, 0.3);
    noise(0.06, 0.2, 'highpass', 2400, 1600);
  }
  function throwWhoosh() {
    if (!ok()) return;
    noise(0.26, 0.22, 'bandpass', 500, 1900, 0, 1.5);
    osc('sine', 200, 90, 0.24, 0.1);
  }
  function zap() {
    if (!ok()) return;
    noise(0.07, 0.22, 'highpass', 2200, 1200);
    osc('square', 940, 280, 0.06, 0.08);
  }
  function crackleTick() {
    if (!ok()) return;
    var f = 1500 + Math.random() * 2200;
    noise(0.045, 0.1 + Math.random() * 0.08, 'bandpass', f, f * 0.6, 0, 2.5);
    if (Math.random() < 0.35) osc('sawtooth', 180 + Math.random() * 500, 70, 0.05, 0.05);
  }
  function roar() {
    if (!ok()) return;
    noise(1.0, 0.36, 'lowpass', 520, 160);
    osc('sawtooth', 128, 55, 0.95, 0.26);
    osc('sawtooth', 96, 42, 1.0, 0.2, 0.03);
    osc('square', 220, 70, 0.3, 0.07);
  }
  function growl() {
    if (!ok()) return;
    noise(0.45, 0.24, 'lowpass', 420, 170);
    osc('sawtooth', 110, 60, 0.42, 0.16);
  }
  function stomp() {
    if (!ok()) return;
    osc('sine', 74, 28, 0.42, 0.65);
    noise(0.28, 0.3, 'lowpass', 220, 70);
  }
  function heartbeat() {
    if (!ok()) return;
    osc('sine', 62, 42, 0.14, 0.42);
    osc('sine', 56, 38, 0.16, 0.32, 0.17);
  }
  function chime() {
    if (!ok()) return;
    osc('triangle', 523, 523, 0.2, 0.16);
    osc('triangle', 659, 659, 0.22, 0.14, 0.09);
    osc('triangle', 784, 784, 0.26, 0.14, 0.18);
    osc('triangle', 1046, 1046, 0.4, 0.12, 0.27);
  }
  function chomp() {
    if (!ok()) return;
    noise(0.07, 0.22, 'bandpass', 700, 300, 0, 2);
    osc('triangle', 190, 110, 0.08, 0.14);
  }
  function chop() {
    if (!ok()) return;
    noise(0.09, 0.28, 'bandpass', 900, 500, 0, 1.6);
    osc('triangle', 190, 120, 0.1, 0.16);
  }
  function clink() {
    if (!ok()) return;
    osc('triangle', 1480, 1400, 0.12, 0.12);
    osc('square', 2200, 2050, 0.06, 0.04);
    noise(0.05, 0.16, 'highpass', 2600, 1800);
  }
  function flareLaunch() {
    if (!ok()) return;
    noise(0.32, 0.24, 'bandpass', 700, 2400, 0, 1.2);
    osc('sine', 500, 1500, 0.28, 0.1);
  }
  function flareBoom() {
    if (!ok()) return;
    thunderBoom();
    noise(0.25, 0.3, 'highpass', 2600, 1200, 0.02);
    osc('triangle', 1200, 400, 0.3, 0.1);
  }
  function fireCrackle() {
    if (!ok()) return;
    if (Math.random() < 0.6) noise(0.03, 0.06 + Math.random() * 0.07, 'highpass', 1800 + Math.random() * 1800, 900);
    if (Math.random() < 0.15) osc('triangle', 400 + Math.random() * 300, 150, 0.04, 0.04);
  }
  function hurt() {
    if (!ok()) return;
    osc('sawtooth', 230, 80, 0.22, 0.22);
    noise(0.12, 0.2, 'lowpass', 700, 200);
  }
  function deny() {
    if (!ok()) return;
    osc('square', 180, 180, 0.09, 0.1);
    osc('square', 140, 140, 0.12, 0.1, 0.1);
  }
  function modeBlip() {
    if (!ok()) return;
    osc('triangle', 520, 780, 0.12, 0.14);
    osc('triangle', 780, 1040, 0.14, 0.1, 0.07);
  }
  function ultCharge() {
    if (!ok()) return;
    osc('sawtooth', 70, 640, 0.38, 0.18);
    noise(0.38, 0.2, 'bandpass', 300, 2600, 0, 1.3);
  }
  function ultStrike() {
    thunderBoom();
    noise(0.2, 0.4, 'highpass', 3000, 1000, 0.01);
    osc('sine', 60, 30, 0.8, 0.5, 0.02);
  }
  // 궁극기 「천둥 심판」 충전 완료 — 반짝이고 웅장하게 올라가는 차임
  function ultimateReady() {
    if (!ok()) return;
    osc('triangle', 392, 392, 0.16, 0.16);
    osc('triangle', 523, 523, 0.18, 0.16, 0.08);
    osc('triangle', 659, 659, 0.2, 0.16, 0.16);
    osc('triangle', 784, 1046, 0.42, 0.2, 0.24, 'lin');
    osc('sine', 1308, 1568, 0.5, 0.1, 0.3);
    noise(0.5, 0.16, 'bandpass', 600, 4200, 0.1, 1.6);
    osc('sine', 70, 140, 0.45, 0.22, 0.12, 'lin');
  }
  // ── v3: ⚡ 하늘 번개 저장(흡수) · 저장 완료 · 🔥 번개 폭발 · 🌀 회전 비행 ──
  // 하늘에서 망치로 번개가 쏟아지며 저장되는 소리 (치지직 + 상승하는 전류 웅—)
  function chargeAbsorb() {
    if (!ok()) return;
    for (var i = 0; i < 4; i++) {
      var d = i * 0.045;
      noise(0.09, 0.2, 'highpass', 2600 + i * 420, 1300, d);
      osc('sawtooth', 160 + i * 90, 520 + i * 160, 0.1, 0.09, d, 'lin');
    }
    noise(0.42, 0.18, 'bandpass', 300, 2800, 0, 1.4);
    osc('sine', 70, 240, 0.42, 0.16, 0, 'lin');
    osc('triangle', 520, 1040, 0.36, 0.08, 0.04, 'lin');
  }
  // 번개 저장 100% 완충 — 반짝이는 3음 차임 + 전류 팡
  function chargeFull() {
    if (!ok()) return;
    osc('triangle', 659, 659, 0.14, 0.16);
    osc('triangle', 880, 880, 0.16, 0.16, 0.08);
    osc('triangle', 1318, 1318, 0.34, 0.18, 0.16);
    osc('sine', 1318, 1760, 0.3, 0.08, 0.18);
    noise(0.2, 0.2, 'highpass', 2800, 5200, 0.02, 1.2);
  }
  // 🔥 저장 번개 폭발 발사 — 저장량 q(0..1)에 따라 굵고 강하게
  function fireBlast(q) {
    if (!ok()) return;
    q = q === undefined ? 1 : Math.max(0, Math.min(1, q));
    noise(0.14 + 0.18 * q, 0.3 + 0.25 * q, 'highpass', 2400, 900);
    osc('square', 1400 + 600 * q, 160, 0.12 + 0.12 * q, 0.1 + 0.08 * q);
    osc('sine', 120, 40, 0.3 + 0.3 * q, 0.35 + 0.3 * q);
    osc('sawtooth', 90, 34, 0.35 + 0.3 * q, 0.14 + 0.14 * q, 0.01);
    noise(0.5 + 0.4 * q, 0.25 + 0.3 * q, 'lowpass', 900, 80, 0.02);
    if (q > 0.6) {
      noise(0.5, 0.3, 'bandpass', 700, 220, 0.03, 1.2);
      for (var i = 0; i < 3; i++) noise(0.05, 0.15, 'highpass', 2600 + i * 300, 1200, 0.16 + i * 0.07);
    }
  }
  // 🌀 회전 비행 — 망치를 원으로 휘두르며 하늘로 솟는 윙— 포효
  function spinRoar() {
    if (!ok()) return;
    for (var i = 0; i < 3; i++) {
      var d = i * 0.1;
      noise(0.24, 0.2 + i * 0.04, 'bandpass', 420 + i * 260, 1500 + i * 500, d, 1.5);
      osc('sawtooth', 90 + i * 40, 260 + i * 120, 0.22, 0.14, d, 'lin');
    }
    osc('sine', 56, 190, 0.6, 0.26, 0.05, 'lin');
    noise(0.7, 0.3, 'bandpass', 260, 1400, 0.1, 1.3);
    osc('triangle', 220, 880, 0.5, 0.15, 0.16, 'lin');
  }
  // 궁극기 「천둥 심판」 발동 — 암전 웅— + 6연속 천둥 직격 + 초저음 붐 + 전기 폭발
  function playUltimate() {
    if (!ok()) return;
    // 1) 발동 직전 암전: 낮게 모이는 전류 + 상승 웅—
    osc('sawtooth', 48, 120, 0.34, 0.26);
    osc('sine', 36, 90, 0.34, 0.3);
    noise(0.34, 0.28, 'bandpass', 180, 2600, 0, 1.2);
    // 2) 하늘에서 꽂히는 번개 기둥 6연타 (시차를 두고 연속 천둥)
    for (var i = 0; i < 6; i++) {
      var d = 0.1 + i * 0.065;
      noise(0.34, 0.3, 'lowpass', 3600, 220, d);
      noise(0.075, 0.24, 'highpass', 3200, 1500, d);
      osc('square', 980 + i * 130, 130, 0.13, 0.1, d);
      osc('sine', 110, 46, 0.26, 0.24, d + 0.01);
    }
    // 3) 초광역 대폭발: 강렬한 천둥 굉음 + 초저음 붐 + 전기 파열
    var tb = 0.42;
    noise(2.3, 0.68, 'lowpass', 1100, 42, tb);
    noise(0.55, 0.52, 'highpass', 2800, 600, tb);
    noise(0.3, 0.36, 'bandpass', 900, 240, tb + 0.03, 1.2);
    osc('sine', 130, 24, 1.6, 0.7, tb);
    osc('triangle', 200, 38, 0.95, 0.32, tb + 0.02);
    osc('sawtooth', 72, 26, 1.2, 0.34, tb);
    // 4) 잔류 지지직 전기 폭발
    for (var k = 0; k < 5; k++) {
      noise(0.05, 0.16, 'highpass', 2300 + k * 320, 1100, tb + 0.36 + k * 0.11);
      osc('sawtooth', 1400 - k * 130, 90, 0.05, 0.06, tb + 0.36 + k * 0.11);
    }
  }
  function tame() {
    chime();
    osc('sine', 392, 523, 0.5, 0.1, 0.05, 'lin');
  }
  function dawn() {
    if (!ok()) return;
    osc('triangle', 392, 392, 0.5, 0.09);
    osc('triangle', 494, 494, 0.5, 0.08, 0.12);
    osc('triangle', 587, 587, 0.7, 0.08, 0.24);
  }

  // 연속음: 모닥불, 심장 박동
  function tick(dt, st) {
    if (!ok()) return;
    st = st || {};
    dt = dt || 0;
    if (st.fire) {
      S.fireT += dt;
      if (S.fireT > 0.11) { S.fireT = 0; fireCrackle(); }
    }
    if (st.heart) {
      S.heartT += dt;
      if (S.heartT > 0.82) { S.heartT = 0; heartbeat(); }
    } else S.heartT = 0;
  }

  function setMuted(m) {
    S.muted = !!m;
    try { if (S.master) S.master.gain.value = S.muted ? 0 : 0.75; } catch (e) {}
    return S.muted;
  }
  function isMuted() { return !!S.muted; }

  MPTH.audio = {
    state: S, unlock: unlock, tick: tick, setMuted: setMuted, isMuted: isMuted,
    thunderBoom: thunderBoom, whooshRise: whooshRise, recallWhoosh: recallWhoosh,
    clang: clang, clangLight: clangLight, throwWhoosh: throwWhoosh, zap: zap, crackleTick: crackleTick,
    roar: roar, growl: growl, stomp: stomp, heartbeat: heartbeat, chime: chime, chomp: chomp,
    chop: chop, clink: clink, flareLaunch: flareLaunch, flareBoom: flareBoom, fireCrackle: fireCrackle,
    hurt: hurt, deny: deny, modeBlip: modeBlip, ultCharge: ultCharge, ultStrike: ultStrike,
    ultimateReady: ultimateReady, playUltimate: playUltimate,
    chargeAbsorb: chargeAbsorb, chargeFull: chargeFull, fireBlast: fireBlast, spinRoar: spinRoar,
    tame: tame, dawn: dawn
  };
})(typeof window !== 'undefined' ? window : globalThis);
