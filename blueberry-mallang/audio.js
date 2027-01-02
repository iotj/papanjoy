/* Web Audio 합성 ASMR — 폰 스피커 친화적 450~2600Hz */
(function () {
  'use strict';
  var BB = window.BB = window.BB || {};
  var LEVELS = [0, 0.22, 0.5, 0.86];
  var state = { level: 2, muted: false };
  var ctx = null, master = null, noiseBuf = null;
  var lastAt = {};

  try {
    var sl = localStorage.getItem('bb.volume');
    if (sl !== null) {
      var n = parseInt(sl, 10);
      if (n >= 1 && n <= 3) state.level = n;
    }
    if (localStorage.getItem('bb.mute') === '1') state.muted = true;
  } catch (e) {}

  function targetGain() { return state.muted ? 0 : LEVELS[state.level]; }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
      return ctx;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = targetGain();
      master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.0);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) {
      ctx = null;
      return null;
    }
    return ctx;
  }

  function applyGain() {
    if (!ctx || !master) return;
    try {
      master.gain.setTargetAtTime(targetGain(), ctx.currentTime, 0.03);
    } catch (e) {
      try { master.gain.value = targetGain(); } catch (e2) {}
    }
  }

  function gate(name, ms) {
    if (!name) return true;
    var now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (lastAt[name] && now - lastAt[name] < ms) return false;
    lastAt[name] = now;
    return true;
  }

  function tone(o) {
    var c = ensure();
    if (!c || targetGain() <= 0) return;
    try {
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.12;
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = o.type || 'sine';
      var f0 = o.f0 || 880;
      var f1 = o.f1 == null ? f0 : o.f1;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t0 + dur);
      var v = o.gain == null ? 0.25 : o.gain;
      var atk = o.attack == null ? 0.004 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var node = osc;
      if (o.lp) {
        var fl = c.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.value = o.lp;
        osc.connect(fl);
        node = fl;
      }
      node.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    } catch (e) {}
  }

  function noise(o) {
    var c = ensure();
    if (!c || targetGain() <= 0) return;
    try {
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.08;
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      var fl = c.createBiquadFilter();
      fl.type = o.type || 'bandpass';
      var f0 = o.f0 || 1500;
      var f1 = o.f1 == null ? f0 : o.f1;
      fl.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) fl.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t0 + dur);
      fl.Q.value = o.Q == null ? 1.2 : o.Q;
      var g = c.createGain();
      var v = o.gain == null ? 0.2 : o.gain;
      var atk = o.attack == null ? 0.003 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(fl);
      fl.connect(g);
      g.connect(master);
      src.start(t0, Math.random() * 0.5);
      src.stop(t0 + dur + 0.04);
    } catch (e) {}
  }

  var S = {
    unlock: function () {
      var c = ensure();
      if (c && c.state === 'suspended') {
        try { c.resume(); } catch (e) {}
      }
    },
    getLevel: function () { return state.level; },
    isMuted: function () { return state.muted; },
    cycleVolume: function () {
      state.level = state.level % 3 + 1;
      state.muted = false;
      try {
        localStorage.setItem('bb.volume', String(state.level));
        localStorage.setItem('bb.mute', '0');
      } catch (e) {}
      applyGain();
      S.click();
      return state.level;
    },
    toggleMute: function () {
      state.muted = !state.muted;
      try { localStorage.setItem('bb.mute', state.muted ? '1' : '0'); } catch (e) {}
      applyGain();
      if (!state.muted) S.click();
      return state.muted;
    },

    /* 공용 UI */
    click: function () {
      tone({ type: 'sine', f0: 1250, f1: 1560, dur: 0.07, gain: 0.16 });
      noise({ type: 'bandpass', f0: 2400, dur: 0.035, gain: 0.06, Q: 2 });
    },
    shutter: function () {
      noise({ type: 'bandpass', f0: 2100, f1: 900, dur: 0.07, gain: 0.2, Q: 1.4 });
      noise({ type: 'bandpass', f0: 1400, f1: 2400, dur: 0.06, gain: 0.14, Q: 1.2, delay: 0.07 });
      tone({ type: 'sine', f0: 1700, f1: 2200, dur: 0.09, gain: 0.1, delay: 0.08 });
    },

    /* 1. 껍질 까기 */
    peelTick: function () {
      if (!gate('peelTick', 45)) return;
      noise({ type: 'bandpass', f0: 1900 + Math.random() * 700, f1: 1400, dur: 0.045, gain: 0.2, Q: 1.6 });
      tone({ type: 'triangle', f0: 1500 + Math.random() * 500, f1: 1000, dur: 0.035, gain: 0.09 });
    },
    rip: function () {
      noise({ type: 'bandpass', f0: 800, f1: 2400, dur: 0.17, gain: 0.24, Q: 1.1, attack: 0.02 });
      tone({ type: 'triangle', f0: 700, f1: 1450, dur: 0.13, gain: 0.14 });
    },
    chime: function () {
      var notes = [1047, 1319, 1568, 2093];
      for (var i = 0; i < notes.length; i++) {
        tone({ type: 'triangle', f0: notes[i], dur: 0.34, gain: 0.17, delay: i * 0.075, attack: 0.006 });
        tone({ type: 'sine', f0: notes[i] * 1.5, dur: 0.2, gain: 0.05, delay: i * 0.075 });
      }
      noise({ type: 'bandpass', f0: 2600, dur: 0.25, gain: 0.07, Q: 0.9, delay: 0.05, attack: 0.03 });
    },

    /* 2. 말랑이 꾹꾹이 — 스타일별로 소리가 다르다 (0 라벤더 쫀득 / 1 딥블루 크런치 / 2 핑크 사각사각) */
    squishPress: function (style) {
      if (style === 1) {
        /* 크런치: 바삭바삭 터지는 크랙 + 짧은 팝 다발 (700~4200Hz) */
        for (var i = 0; i < 7; i++) {
          var f = 1000 + Math.random() * 3000;
          noise({ type: 'bandpass', f0: f, f1: f * (0.55 + Math.random() * 0.35), dur: 0.022 + Math.random() * 0.026, gain: 0.15 + Math.random() * 0.10, Q: 2.0 + Math.random() * 2.2, delay: i * 0.013 + Math.random() * 0.010, attack: 0.002 });
        }
        for (var k = 0; k < 4; k++) {
          var pf = 760 + Math.random() * 950;
          tone({ type: 'triangle', f0: pf, f1: pf * 0.52, dur: 0.034, gain: 0.15, delay: 0.010 + k * 0.027 + Math.random() * 0.010, attack: 0.002 });
        }
        noise({ type: 'highpass', f0: 2600, dur: 0.10, gain: 0.08, attack: 0.004 });
        return;
      }
      if (style === 2) {
        /* 사각사각: 보들보들 고음역 입자 노이즈 리듬 (1400~4800Hz) */
        for (var j = 0; j < 7; j++) {
          var sf = 1500 + Math.random() * 3100;
          noise({ type: 'bandpass', f0: sf, f1: sf * (0.82 + Math.random() * 0.3), dur: 0.030 + Math.random() * 0.028, gain: 0.085 + Math.random() * 0.05, Q: 1.5 + Math.random() * 1.8, delay: j * 0.014 + Math.random() * 0.008, attack: 0.004 });
        }
        tone({ type: 'sine', f0: 1850 + Math.random() * 700, f1: 2350, dur: 0.04, gain: 0.035, attack: 0.006 });
        return;
      }
      tone({ type: 'sine', f0: 620, f1: 430, dur: 0.16, gain: 0.26, attack: 0.012 });
      tone({ type: 'triangle', f0: 930, f1: 690, dur: 0.13, gain: 0.1, attack: 0.01 });
      noise({ type: 'lowpass', f0: 900, f1: 520, dur: 0.15, gain: 0.1, attack: 0.02, Q: 0.8 });
    },
    squishPop: function (style) {
      if (style === 1) {
        /* 크런치: 마지막 한 입 파작 터지는 소리 */
        for (var i = 0; i < 6; i++) {
          var f = 850 + Math.random() * 3300;
          noise({ type: 'bandpass', f0: f, f1: f * (0.48 + Math.random() * 0.2), dur: 0.02 + Math.random() * 0.026, gain: 0.14 + Math.random() * 0.09, Q: 2.2 + Math.random() * 2.0, delay: 0.005 + i * 0.016 + Math.random() * 0.008, attack: 0.002 });
        }
        tone({ type: 'triangle', f0: 1250, f1: 680, dur: 0.055, gain: 0.17, attack: 0.002, delay: 0.012 });
        tone({ type: 'sine', f0: 2200, f1: 1500, dur: 0.03, gain: 0.08, delay: 0.02 });
        return;
      }
      if (style === 2) {
        /* 사각사각: 손을 뗄 때 사르르 흩어지는 고운 입자 */
        for (var j = 0; j < 7; j++) {
          var sf = 1500 + Math.random() * 3200;
          noise({ type: 'bandpass', f0: sf, f1: sf * (0.7 + Math.random() * 0.2), dur: 0.028 + Math.random() * 0.022, gain: 0.10 - j * 0.009, Q: 1.8 + Math.random() * 1.6, delay: j * 0.019 + Math.random() * 0.006, attack: 0.004 });
        }
        tone({ type: 'sine', f0: 2100, f1: 2600, dur: 0.05, gain: 0.04, delay: 0.02, attack: 0.006 });
        return;
      }
      var base = 540 + Math.random() * 120;
      for (var n = 0; n < 4; n++) {
        tone({ type: 'sine', f0: base + n * 130 + Math.random() * 60, f1: base + n * 130 + 190, dur: 0.075, gain: 0.16 - n * 0.02, delay: n * 0.045, attack: 0.006 });
      }
      noise({ type: 'bandpass', f0: 1500, f1: 2300, dur: 0.14, gain: 0.1, Q: 1.4, delay: 0.03, attack: 0.02 });
    },
    squishWobble: function (style) {
      if (!gate('squishWobble' + (style || 0), 90)) return;
      if (style === 1) {
        for (var i = 0; i < 3; i++) {
          var f = 900 + Math.random() * 2000;
          noise({ type: 'bandpass', f0: f, f1: f * 0.55, dur: 0.022, gain: 0.09 - i * 0.015, Q: 2.4, delay: i * 0.038, attack: 0.002 });
        }
        return;
      }
      if (style === 2) {
        for (var j = 0; j < 4; j++) {
          var sf = 1600 + Math.random() * 3000;
          noise({ type: 'bandpass', f0: sf, dur: 0.026, gain: 0.075 - j * 0.012, Q: 2.2, delay: j * 0.032, attack: 0.004 });
        }
        return;
      }
      tone({ type: 'sine', f0: 520, f1: 640, dur: 0.09, gain: 0.1, attack: 0.008 });
      tone({ type: 'sine', f0: 640, f1: 520, dur: 0.09, gain: 0.08, attack: 0.008, delay: 0.07 });
    },
    squishRub: function (style) {
      if (!gate('squishRub' + (style || 0), 55)) return;
      if (style === 1) {
        /* 문지를 때: 자잘한 크래커 부서지는 크런치 */
        for (var i = 0; i < 3; i++) {
          var f = 850 + Math.random() * 3200;
          noise({ type: 'bandpass', f0: f, f1: f * (0.5 + Math.random() * 0.25), dur: 0.018 + Math.random() * 0.018, gain: 0.11 + Math.random() * 0.07, Q: 2.2 + Math.random() * 1.8, delay: i * 0.011 + Math.random() * 0.006, attack: 0.002 });
        }
        tone({ type: 'triangle', f0: 780 + Math.random() * 900, f1: 560, dur: 0.022, gain: 0.07, delay: 0.006, attack: 0.002 });
        return;
      }
      if (style === 2) {
        /* 문지를 때: 사각사각 고운 모래 입자 */
        for (var j = 0; j < 4; j++) {
          var sf = 1500 + Math.random() * 3200;
          noise({ type: 'bandpass', f0: sf, f1: sf * (0.85 + Math.random() * 0.25), dur: 0.024 + Math.random() * 0.016, gain: 0.07 + Math.random() * 0.035, Q: 1.8 + Math.random() * 1.5, delay: j * 0.012 + Math.random() * 0.005, attack: 0.004 });
        }
      }
    },

    /* 3. 톡톡 터트리기 */
    pop: function (r) {
      var k = r ? BB.clamp(46 / r, 0.75, 1.5) : 1;
      tone({ type: 'sine', f0: 1150 * k, f1: 460 * k, dur: 0.095, gain: 0.3, attack: 0.003 });
      tone({ type: 'triangle', f0: 1950 * k, f1: 1500 * k, dur: 0.05, gain: 0.1, attack: 0.002 });
      noise({ type: 'bandpass', f0: 2500, f1: 1300, dur: 0.055, gain: 0.2, Q: 1.1 });
      tone({ type: 'sine', f0: 1700, f1: 2100, dur: 0.05, gain: 0.055, delay: 0.045 });
    },

    /* 4. 바구니에 쏙 */
    basketCatch: function () {
      tone({ type: 'triangle', f0: 820, f1: 540, dur: 0.085, gain: 0.3, attack: 0.003 });
      noise({ type: 'bandpass', f0: 1300, f1: 900, dur: 0.05, gain: 0.2, Q: 1.3 });
      tone({ type: 'sine', f0: 1300, f1: 1650, dur: 0.05, gain: 0.07, delay: 0.02 });
    },
    basketMiss: function () {
      if (!gate('basketMiss', 80)) return;
      tone({ type: 'sine', f0: 470, f1: 300, dur: 0.1, gain: 0.12, attack: 0.006 });
    },

    /* 5. 블루베리 씻기 */
    splash: function () {
      noise({ type: 'bandpass', f0: 950, f1: 1900, dur: 0.16, gain: 0.16, Q: 0.9, attack: 0.015 });
      tone({ type: 'sine', f0: 1480, f1: 2050, dur: 0.08, gain: 0.07 });
    },
    foam: function () {
      if (!gate('foam', 105)) return;
      noise({ type: 'bandpass', f0: 1700 + Math.random() * 700, f1: 2100, dur: 0.13, gain: 0.15, Q: 0.9, attack: 0.035 });
      var base = 850 + Math.random() * 400;
      for (var i = 0; i < 3; i++) {
        tone({ type: 'sine', f0: base + Math.random() * 500, f1: base + 600 + Math.random() * 300, dur: 0.05, gain: 0.07, delay: i * 0.03 + Math.random() * 0.02 });
      }
    },
    sparkle: function () {
      var notes = [1319, 1760, 2093, 2637];
      for (var i = 0; i < notes.length; i++) {
        tone({ type: 'sine', f0: notes[i], dur: 0.22, gain: 0.11, delay: i * 0.05, attack: 0.004 });
      }
    },

    /* 6. 블루베리 쌓기 */
    stackDrop: function () {
      tone({ type: 'sine', f0: 680, f1: 520, dur: 0.085, gain: 0.18, attack: 0.006 });
    },
    land: function (n) {
      var f = 760 - Math.min(n || 0, 8) * 22;
      tone({ type: 'triangle', f0: f, f1: f * 0.62, dur: 0.11, gain: 0.28, attack: 0.003 });
      tone({ type: 'sine', f0: f * 1.9, f1: f * 1.5, dur: 0.05, gain: 0.08, delay: 0.012 });
      noise({ type: 'bandpass', f0: 1200, f1: 850, dur: 0.05, gain: 0.14, Q: 1.4 });
    },

    /* 7. 디저트 공방 */
    cream: function () {
      noise({ type: 'bandpass', f0: 700, f1: 1500, dur: 0.13, gain: 0.18, Q: 1.0, attack: 0.03 });
      tone({ type: 'sine', f0: 520, f1: 780, dur: 0.13, gain: 0.13, attack: 0.02 });
    },
    topping: function () {
      tone({ type: 'sine', f0: 1500, f1: 920, dur: 0.075, gain: 0.24, attack: 0.003 });
      tone({ type: 'triangle', f0: 2000, f1: 1650, dur: 0.04, gain: 0.08 });
    },
    syrup: function () {
      if (!gate('syrup', 140)) return;
      noise({ type: 'bandpass', f0: 650, f1: 1600, dur: 0.2, gain: 0.2, Q: 1.1, attack: 0.04 });
      tone({ type: 'sine', f0: 500, f1: 880, dur: 0.18, gain: 0.12, attack: 0.03 });
    },
    baseSwap: function () {
      tone({ type: 'triangle', f0: 520, f1: 380, dur: 0.1, gain: 0.24, attack: 0.004 });
      tone({ type: 'sine', f0: 1319, dur: 0.18, gain: 0.1, delay: 0.06 });
      tone({ type: 'sine', f0: 1568, dur: 0.18, gain: 0.08, delay: 0.11 });
    },
    mint: function () {
      noise({ type: 'bandpass', f0: 2300, f1: 1700, dur: 0.06, gain: 0.15, Q: 1.6 });
      tone({ type: 'sine', f0: 1760, f1: 2093, dur: 0.06, gain: 0.1 });
    }
  };

  BB.audio = S;
})();
