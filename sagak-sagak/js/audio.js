'use strict';
/* ============================================================
   🌿 사각사각 — audio.js
   100% 절차적 Web Audio ASMR 엔진 (외부 음원 0개)
   · 2겹 노이즈(따뜻한 몸통 + 바삭한 공기층) + 공명 배음 + 0.5초 모노 리버브
   · oversample:'none' 소프트 tanh 리미터 · 클릭 없는 게인 엔벨로프
   · activeVoices 상한(20) + try/finally + 타임아웃 안전 해제 → 절대 안 묶인다
   · 필기도구 5종 × 종이 톤 3종 · 모래 4종 · 태핑 6종 + 책상 · 앰비언스 6채널
   ============================================================ */
(function (global) {
  var SG = global.SG = global.SG || {};

  var AC = global.AudioContext || global.webkitAudioContext || null;
  var ctx = null, nodes = null, initError = null;
  var MAX_VOICES = SG.MAX_VOICES || 20;
  var activeVoices = 0, peakVoices = 0;
  var settings = { volume: 0.8, muted: false, faded: false };
  var stats = { events: 0, byType: {}, dropped: 0, errors: 0, ambStarts: 0, ctxCount: 0 };
  var ambLevels = { rain: 0, fire: 0, wind: 0, stream: 0, cricket: 0, tea: 0 };
  var amb = {};      /* id → { gain, filter, src } */
  var ambBufs = {};  /* id → AudioBuffer */

  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) return a; return v < a ? a : v > b ? b : v; }
  function panVal(p) { p = Number(p); if (!isFinite(p)) return 0; return Math.max(-1, Math.min(1, p)); }
  function supported() { return !!AC; }
  function ready() { return !!(ctx && nodes); }

  /* ---------- 컨텍스트 · 그래프 ---------- */
  function makeNoiseBuffer(seconds) {
    var sr = ctx.sampleRate || 44100;
    var len = Math.floor(sr * seconds);
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function makeImpulseBuffer(seconds, decay) {
    /* 0.5초 모노 임펄스 — 긴 스테레오 컨볼버는 모바일 CPU 부담이 크다 */
    var sr = ctx.sampleRate || 44100;
    var len = Math.floor(sr * seconds);
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) {
      var t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < 40 ? i / 40 : 1);
    }
    return buf;
  }
  function makeTanhCurve(n) {
    var c = new Float32Array(n), k = 1.5, tk = Math.tanh(k);
    for (var i = 0; i < n; i++) {
      var x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / tk;
    }
    return c;
  }

  function init() {
    if (ctx || !AC) return false;
    try {
      ctx = new AC();
      stats.ctxCount++;
      var bus = ctx.createGain();
      var dry = ctx.createGain(); dry.gain.value = 1;
      var master = ctx.createGain(); master.gain.value = 0.0001;
      var wet = ctx.createGain(); wet.gain.value = 0.22;
      var convolver = null;
      if (ctx.createConvolver) {
        convolver = ctx.createConvolver();
        convolver.buffer = makeImpulseBuffer(0.5, 3.0);
      }
      var shaper = null;
      if (ctx.createWaveShaper) {
        shaper = ctx.createWaveShaper();
        try { shaper.curve = makeTanhCurve(2048); shaper.oversample = 'none'; } catch (e1) { /* 구형 */ }
      }
      var comp = null;
      if (ctx.createDynamicsCompressor) {
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 18; comp.ratio.value = 3;
        comp.attack.value = 0.005; comp.release.value = 0.2;
      }
      var ambBus = ctx.createGain(); ambBus.gain.value = 1;

      /* events: bus → dry → master / bus → convolver → wet → master
         ambience: ambBus → master / master → shaper → comp → destination */
      bus.connect(dry); dry.connect(master);
      if (convolver) { bus.connect(convolver); convolver.connect(wet); wet.connect(master); }
      ambBus.connect(master);
      master.connect(shaper || comp || ctx.destination);
      if (shaper) shaper.connect(comp || ctx.destination);
      if (comp) comp.connect(ctx.destination);

      nodes = {
        bus: bus, dry: dry, master: master, wet: wet, convolver: convolver,
        shaper: shaper, comp: comp, ambBus: ambBus, noiseBuf: makeNoiseBuffer(1.5)
      };
      applySettings(true);
      return true;
    } catch (e) {
      initError = String(e && e.message || e);
      ctx = null; nodes = null;
      return false;
    }
  }

  function applySettings(immediate) {
    if (!ready()) return;
    try {
      var t = ctx.currentTime;
      var sm = immediate ? 0.001 : 0.06;
      var target = (settings.muted || settings.faded) ? 0.0001 : Math.max(0.0001, settings.volume * 0.9);
      nodes.master.gain.setTargetAtTime(target, t, sm);
    } catch (e) { /* ignore */ }
  }

  function unlock() {
    if (!AC) return false;
    if (!ctx) init();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) { /* ignore */ }
    applyAmbience();
    return true;
  }

  function setVolume(v) { settings.volume = clamp(v, 0, 1); applySettings(false); return settings.volume; }
  function setMuted(b) { settings.muted = !!b; applySettings(false); return settings.muted; }
  function fadeOut(seconds) {
    settings.faded = true;
    if (ready()) {
      try {
        var tau = Math.max(0.05, (Number(seconds) || 2.5) / 3);
        nodes.master.gain.setTargetAtTime(0.0001, ctx.currentTime, tau);
      } catch (e) { /* ignore */ }
    }
    return true;
  }
  function wakeVolume() { settings.faded = false; applySettings(false); return true; }
  function getSettings() { return { volume: settings.volume, muted: settings.muted, faded: settings.faded }; }

  /* ---------- 보이스 관리: 상한 20 · try/finally · 타임아웃 안전 해제 ---------- */
  function voice(dur, type, build) {
    stats.byType[type] = (stats.byType[type] || 0) + 1;
    if (!ready()) { stats.dropped++; return false; }
    if (activeVoices >= MAX_VOICES) { stats.dropped++; return false; }
    activeVoices++;
    if (activeVoices > peakVoices) peakVoices = activeVoices;
    var released = false;
    var timers = [], stops = [], extras = [];
    function release() {
      if (released) return;
      released = true;
      activeVoices = Math.max(0, activeVoices - 1);
      for (var i = 0; i < timers.length; i++) { try { global.clearTimeout(timers[i]); } catch (e) { /* ignore */ } }
      for (var j = 0; j < stops.length; j++) {
        try { stops[j].onended = null; } catch (e2) { /* ignore */ }
        try { stops[j].stop(0); } catch (e3) { /* ignore */ }
        try { stops[j].disconnect(); } catch (e4) { /* ignore */ }
      }
      for (var k = 0; k < extras.length; k++) { try { extras[k].disconnect(); } catch (e5) { /* ignore */ } }
      timers.length = 0; stops.length = 0; extras.length = 0;
    }
    try {
      var reg = {
        main: function (node) { stops.push(node); try { node.onended = release; } catch (e) { /* ignore */ } return node; },
        add: function (node) { extras.push(node); return node; },
        timer: function (id) { timers.push(id); return id; }
      };
      build(reg, dur);
      /* onended 가 오지 않는 구형 WebView 대비 — 반드시 스스로 반환 */
      var tid = global.setTimeout(release, Math.ceil(dur * 1000) + 400);
      timers.push(tid);
      stats.events++;
      return true;
    } catch (e) {
      stats.errors++;
      initError = String(e && e.message || e);
      release();
      return false;
    }
  }

  /* ---------- 소리 파츠 ---------- */
  function panner(pan) {
    pan = panVal(pan);
    if (typeof ctx.createStereoPanner === 'function') {
      var p = ctx.createStereoPanner();
      p.pan.value = pan;
      return p;
    }
    return ctx.createGain(); /* 구형: 패닝 생략 */
  }

  /* 노이즈 버스트: 메인 소스면 reg.main, 보조 소스면 reg.add */
  function noiseBurst(reg, dur, opt) {
    var t = ctx.currentTime + (opt.delay || 0);
    var src = ctx.createBufferSource();
    src.buffer = nodes.noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = opt.type || 'bandpass';
    f.frequency.value = Math.max(40, opt.freq);
    f.Q.value = opt.q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opt.gain), t + (opt.attack || 0.012));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g);
    var p = panner(opt.pan || 0); g.connect(p); p.connect(nodes.bus);
    reg.add(g); reg.add(f); reg.add(p);
    if (opt.secondary) reg.add(src); else reg.main(src);
    src.start(t, Math.random() * 0.9, dur + 0.03);
    return { src: src, filter: f, gain: g };
  }

  /* 공명 배음(감쇠 사인/삼각파) */
  function partial(reg, opt) {
    var t = ctx.currentTime + (opt.delay || 0);
    var o = ctx.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.value = opt.freq;
    if (opt.toFreq) {
      try {
        o.frequency.setValueAtTime(opt.freq, t);
        o.frequency.exponentialRampToValueAtTime(opt.toFreq, t + (opt.decay || 0.2) * 0.65);
      } catch (e0) { /* ignore */ }
    }
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opt.gain), t + (opt.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opt.decay || 0.2));
    o.connect(g);
    var p = panner(opt.pan || 0); g.connect(p); p.connect(nodes.bus);
    reg.add(g); reg.add(p);
    if (opt.secondary) reg.add(o); else reg.main(o);
    o.start(t);
    return { osc: o, gain: g };
  }

  /* ---------- 1. 종이 쓰기 (도구 5종 × 종이 톤 3종) ---------- */
  function paperStroke(opts) {
    opts = opts || {};
    var tool = opts.tool || 'pencil';
    var tone = SG.toneById ? SG.toneById(opts.tone) : { freq: 1, air: 1, gain: 1 };
    var level = clamp(opts.level, 0, 1), pan = panVal(opts.pan);
    var dur, freq, q, g, attack, airG, bodyFreq;
    if (tool === 'fountain') {
      /* 젖은 닙의 또각또각 — 약간 낮고 매끄러운 몸통 + 고역 긁힘 */
      dur = 0.19; freq = (1050 + level * 700) * tone.freq; q = 0.7; g = (0.040 + 0.13 * level) * tone.gain; attack = 0.020;
      airG = g * 0.52 * tone.air * 1.1; bodyFreq = freq * 0.42;
    } else if (tool === 'brush') {
      /* 넓은 붓의 스윽- 쓸림 */
      dur = 0.27; freq = (560 + level * 400) * tone.freq; q = 0.5; g = (0.058 + 0.15 * level) * tone.gain; attack = 0.055;
      airG = g * 0.30 * tone.air; bodyFreq = freq * 0.5;
    } else if (tool === 'marker') {
      /* 사인펜의 낮고 매트한 미끄러짐 */
      dur = 0.17; freq = (820 + level * 460) * tone.freq; q = 1.0; g = (0.042 + 0.115 * level) * tone.gain; attack = 0.016;
      airG = g * 0.22 * tone.air; bodyFreq = freq * 0.55;
    } else if (tool === 'crayon') {
      /* 크레파스의 바스락- 굵은 왁스 결 */
      dur = 0.18; freq = (980 + level * 620) * tone.freq; q = 0.55; g = (0.050 + 0.15 * level) * tone.gain; attack = 0.018;
      airG = g * 0.58 * tone.air; bodyFreq = freq * 0.48;
    } else {
      /* 연필의 사각사각- 마른 흑연 */
      dur = 0.15; freq = (2850 + level * 1400) * tone.freq; q = 0.9; g = (0.050 + 0.19 * level) * tone.gain; attack = 0.012;
      airG = g * 0.42 * tone.air; bodyFreq = freq * 0.46;
    }
    return voice(dur + 0.05, 'paper', function (reg) {
      /* ① 몸통: 부드러운 중저역 두께 */
      noiseBurst(reg, dur, { type: 'bandpass', freq: bodyFreq, q: 0.8, gain: g * 0.55, attack: attack, pan: pan });
      /* ② 주층: 도구별 주파수 */
      noiseBurst(reg, dur, { type: 'bandpass', freq: freq, q: q, gain: g, attack: attack, pan: pan, secondary: true });
      /* ③ 공기층: 바삭한 귀 간질임 */
      noiseBurst(reg, dur * 0.82, { type: 'highpass', freq: Math.max(1200, freq * 1.5), q: 0.6, gain: airG, attack: Math.max(0.008, attack * 0.8), pan: pan, secondary: true });
    });
  }

  /* ---------- 2. 모래 빗기 4종 ---------- */
  function pebbleClick(opts) {
    opts = opts || {};
    var pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 1500;
    var pan = panVal(opts.pan);
    return voice(0.20, 'pebbleClick', function (reg) {
      partial(reg, { type: 'triangle', freq: pitch, gain: 0.115, attack: 0.002, decay: 0.055, pan: pan });
      partial(reg, { type: 'sine', freq: pitch * 1.94, gain: 0.048, attack: 0.002, decay: 0.032, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: pitch * 0.28, gain: 0.050, attack: 0.003, decay: 0.055, pan: pan, secondary: true });
      noiseBurst(reg, 0.018, { type: 'bandpass', freq: pitch * 2.1, q: 2.0, gain: 0.045, attack: 0.002, pan: pan, secondary: true });
    });
  }

  function sandSweep(opts) {
    opts = opts || {};
    var tool = opts.tool || 'finger';
    var level = clamp(opts.level, 0, 1), pan = panVal(opts.pan);
    if (tool === 'rake') {
      /* 나무 갈퀴 — 고른 이랑이 파이는 나무결 있는 쓸림 */
      var rd = 0.24, rf = 900 + level * 560, rg = 0.048 + 0.16 * level;
      return voice(rd + 0.07, 'sand', function (reg) {
        noiseBurst(reg, rd, { type: 'bandpass', freq: rf, q: 0.6, gain: rg, attack: 0.03, pan: pan });
        partial(reg, { type: 'sine', freq: 300 + level * 70, gain: 0.026 + 0.022 * level, attack: 0.012, decay: 0.10, pan: pan, secondary: true });
        noiseBurst(reg, rd * 0.8, { type: 'highpass', freq: 3000, q: 0.5, gain: rg * 0.26, attack: 0.02, pan: pan, secondary: true });
      });
    }
    if (tool === 'shell') {
      /* 조개 — 보드라운 물결이 파도에 쓸리듯 사르르 */
      var sd = 0.22, sf = 1500 + level * 780, sg = 0.042 + 0.14 * level;
      return voice(sd + 0.06, 'sand', function (reg) {
        noiseBurst(reg, sd, { type: 'bandpass', freq: sf, q: 1.1, gain: sg, attack: 0.022, pan: pan });
        noiseBurst(reg, sd * 0.7, { type: 'highpass', freq: 4200, q: 0.5, gain: sg * 0.30, attack: 0.016, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 620 + level * 140, gain: 0.014, attack: 0.01, decay: 0.09, pan: pan, secondary: true });
      });
    }
    if (tool === 'comb') {
      /* 빗살 도장 — 촘촘하고 곱게 쓸리는 고역 사각 */
      var cd = 0.18, cf = 2100 + level * 1100, cg = 0.040 + 0.135 * level;
      return voice(cd + 0.05, 'sand', function (reg) {
        noiseBurst(reg, cd, { type: 'bandpass', freq: cf, q: 0.9, gain: cg, attack: 0.018, pan: pan });
        noiseBurst(reg, cd * 0.8, { type: 'highpass', freq: 4600, q: 0.5, gain: cg * 0.42, attack: 0.014, pan: pan, secondary: true });
      });
    }
    /* 손가락 — 넓고 매끄럽게 밀리는 낮은 쓸림 */
    var fd = 0.24, ff = 520 + level * 420, fg = 0.052 + 0.16 * level;
    return voice(fd + 0.06, 'sand', function (reg) {
      noiseBurst(reg, fd, { type: 'bandpass', freq: ff, q: 0.42, gain: fg, attack: 0.04, pan: pan });
      noiseBurst(reg, fd * 0.85, { type: 'lowpass', freq: 320, q: 0.5, gain: fg * 0.5, attack: 0.04, pan: pan, secondary: true });
      noiseBurst(reg, fd * 0.7, { type: 'highpass', freq: 2400, q: 0.4, gain: fg * 0.16, attack: 0.03, pan: pan, secondary: true });
    });
  }

  /* ---------- 3. 조약돌 톡 · 물방울 · 책상 태핑 6종 ---------- */
  function pebbleTap(opts) {
    opts = opts || {};
    var pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 900;
    var pan = panVal(opts.pan);
    return voice(0.30, 'pebble', function (reg) {
      partial(reg, { type: 'triangle', freq: pitch, gain: 0.15, attack: 0.003, decay: 0.20, pan: pan });
      partial(reg, { type: 'sine', freq: pitch * 2.03, gain: 0.05, attack: 0.002, decay: 0.09, pan: pan, secondary: true });
      noiseBurst(reg, 0.03, { type: 'bandpass', freq: 2600, q: 2.0, gain: 0.05, attack: 0.002, pan: pan, secondary: true });
    });
  }

  function waterDrop(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var base = 520 + Math.random() * 140;
    return voice(0.34, 'drop', function (reg) {
      partial(reg, { type: 'sine', freq: base, toFreq: base * 0.58, gain: 0.11, attack: 0.004, decay: 0.27, pan: pan });
      noiseBurst(reg, 0.025, { type: 'highpass', freq: 2800, q: 0.6, gain: 0.022, attack: 0.002, pan: pan, secondary: true });
    });
  }

  var TAP_RECIPES = {
    /* 도자기 찻잔 — 따뜻하게 울리는 긴 링 */
    ceramic: { dur: 0.62, parts: [[1, 0.150, 0.55, 'sine'], [2.32, 0.072, 0.32, 'sine'], [3.86, 0.040, 0.20, 'sine'], [5.4, 0.022, 0.12, 'triangle']], noise: { type: 'bandpass', freq: 2400, q: 1.2, dur: 0.022, gain: 0.038 } },
    /* 편백 블록 — 속 빈 또각 */
    hinoki: { dur: 0.26, parts: [[1, 0.170, 0.16, 'sine'], [2.04, 0.068, 0.09, 'triangle'], [3.3, 0.030, 0.06, 'sine']], noise: { type: 'lowpass', freq: 950, q: 0.6, dur: 0.05, gain: 0.085 } },
    /* 대나무 풍경 — 은은한 차임 */
    bamboo: { dur: 0.44, parts: [[1, 0.125, 0.36, 'sine'], [2.0, 0.048, 0.20, 'sine'], [2.9, 0.025, 0.12, 'triangle']], noise: { type: 'bandpass', freq: 1700, q: 2.5, dur: 0.04, gain: 0.048 } },
    /* 가죽 다이어리 — 낮은 툭 */
    leather: { dur: 0.18, parts: [[0.36, 0.100, 0.09, 'sine']], noise: { type: 'lowpass', freq: 420, q: 0.5, dur: 0.11, gain: 0.135, attack: 0.006 } },
    /* 유리 구슬 — 여린 쨍 */
    glass: { dur: 0.50, parts: [[1, 0.082, 0.40, 'sine'], [2.76, 0.040, 0.22, 'sine'], [5.4, 0.020, 0.12, 'triangle']], noise: { type: 'highpass', freq: 5200, q: 0.5, dur: 0.012, gain: 0.024, attack: 0.002 } },
    /* 조약돌 — 또각 */
    pebble: { dur: 0.16, parts: [[1, 0.120, 0.075, 'triangle'], [2.2, 0.048, 0.05, 'sine'], [3.9, 0.020, 0.028, 'sine']], noise: { type: 'lowpass', freq: 900, q: 0.6, dur: 0.03, gain: 0.055 } },
    /* 나무 책상 — 묵직한 툭 */
    desk: { dur: 0.20, parts: [[1, 0.125, 0.11, 'sine'], [2.02, 0.048, 0.06, 'triangle']], noise: { type: 'lowpass', freq: 700, q: 0.6, dur: 0.04, gain: 0.06 } }
  };

  /* 책상 부수기 — 망치·도끼로 물건이 와장창/쾅/파사삭 부서지는 소리 */
  function smash(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), tool = opts.tool === 'axe' ? 'axe' : 'hammer';
    var mat = opts.material || 'wood';
    var f0 = clamp(Number(opts.pitch) || 600, 200, 1800);
    var axe = tool === 'axe';
    var dur = axe ? 0.56 : 0.46;
    return voice(dur + 0.08, 'smash', function (reg) {
      /* 휘두름 바람 + 묵직한 충격 */
      noiseBurst(reg, axe ? 0.07 : 0.05, { type: 'lowpass', freq: axe ? 260 : 340, q: 0.5, gain: axe ? 0.085 : 0.065, attack: 0.004, pan: pan });
      partial(reg, { type: 'sine', freq: axe ? 125 : 165, toFreq: axe ? 62 : 95, gain: axe ? 0.105 : 0.085, attack: 0.003, decay: axe ? 0.20 : 0.15, pan: pan, secondary: true });
      if (mat === 'ceramic' || mat === 'glass') {
        /* 와장창!/쨍그랑! — 얇은 조각이 사방으로 흩어지는 유리·도자기 파편 */
        noiseBurst(reg, 0.05, { type: 'highpass', freq: 4800, q: 0.5, gain: 0.085, attack: 0.002, pan: pan, secondary: true });
        noiseBurst(reg, 0.22, { type: 'bandpass', freq: mat === 'glass' ? 3600 : 2900, q: 0.8, gain: 0.065, attack: 0.006, pan: pan, secondary: true, delay: 0.01 });
        var gl = mat === 'glass' ? [2450, 3280, 4120, 5400, 6800] : [1620, 2140, 2860, 3520];
        for (var i = 0; i < gl.length; i++) {
          partial(reg, { type: 'sine', freq: gl[i] + (i % 2) * 130, gain: 0.040 - i * 0.005, attack: 0.002, decay: 0.20 + (i % 2) * 0.10, pan: pan, secondary: true, delay: 0.02 + i * 0.03 });
          partial(reg, { type: 'triangle', freq: gl[i] * 1.52, gain: 0.016, attack: 0.002, decay: 0.12, pan: pan, secondary: true, delay: 0.04 + i * 0.035 });
        }
        for (var c = 0; c < 4; c++) noiseBurst(reg, 0.03, { type: 'bandpass', freq: 3200 + c * 700, q: 2.4, gain: 0.028, attack: 0.002, pan: pan, secondary: true, delay: 0.07 + c * 0.045 });
      } else if (mat === 'bamboo') {
        /* 파사삭! — 대나무 살이 촘촘히 쪼개지는 소리 */
        for (var b = 0; b < 5; b++) noiseBurst(reg, 0.05 + b * 0.012, { type: 'bandpass', freq: 1700 + b * 420 + f0 * 0.2, q: 1.8, gain: 0.055 - b * 0.006, attack: 0.002, pan: pan, secondary: true, delay: 0.012 + b * 0.036 });
        noiseBurst(reg, 0.16, { type: 'highpass', freq: 3600, q: 0.5, gain: 0.028, attack: 0.02, pan: pan, secondary: true, delay: 0.02 });
        partial(reg, { type: 'triangle', freq: f0 * 1.9, toFreq: f0 * 1.2, gain: 0.034, attack: 0.003, decay: 0.10, pan: pan, secondary: true });
      } else if (mat === 'leather') {
        /* 쿵! — 말랑 두꺼운 가죽이 퍽 */
        noiseBurst(reg, 0.12, { type: 'lowpass', freq: 520, q: 0.6, gain: 0.085, attack: 0.008, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 110, toFreq: 72, gain: 0.07, attack: 0.004, decay: 0.16, pan: pan, secondary: true });
      } else if (mat === 'stone') {
        /* 뚝! 파사삭! — 조약돌이 쩍 갈라지는 소리 */
        noiseBurst(reg, 0.03, { type: 'bandpass', freq: 2500, q: 1.8, gain: 0.075, attack: 0.002, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: f0 * 1.6, toFreq: f0 * 0.9, gain: 0.05, attack: 0.002, decay: 0.07, pan: pan, secondary: true });
        for (var s = 0; s < 3; s++) noiseBurst(reg, 0.05, { type: 'bandpass', freq: 1400 + s * 500, q: 1.6, gain: 0.038, attack: 0.003, pan: pan, secondary: true, delay: 0.03 + s * 0.04 });
      } else {
        /* 쾅! 파사삭! — 나무 블록이 쪼개져 조각나는 소리 */
        for (var w = 0; w < 5; w++) noiseBurst(reg, 0.045 + w * 0.01, { type: 'bandpass', freq: 760 + w * 310 + f0 * 0.3, q: 1.2, gain: 0.062 - w * 0.006, attack: 0.002, pan: pan, secondary: true, delay: 0.008 + w * 0.038 });
        noiseBurst(reg, 0.14, { type: 'highpass', freq: 4200, q: 0.5, gain: 0.026, attack: 0.012, pan: pan, secondary: true, delay: 0.02 });
        partial(reg, { type: 'triangle', freq: f0 * 1.4, toFreq: f0 * 0.7, gain: 0.045, attack: 0.003, decay: 0.10, pan: pan, secondary: true });
      }
      if (axe) {
        /* 도끼는 더 묵직한 두 번째 쾅 + 낮은 우르릉 */
        partial(reg, { type: 'sine', freq: 78, toFreq: 46, gain: 0.095, attack: 0.006, decay: 0.30, pan: pan, secondary: true, delay: 0.02 });
        noiseBurst(reg, 0.20, { type: 'lowpass', freq: 300, q: 0.5, gain: 0.050, attack: 0.02, pan: pan, secondary: true, delay: 0.03 });
      }
    });
  }

  /* 지우개 — 쓱쓱 문지르는 고무 지우개 소리 */
  function eraserRub(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    return voice(0.20, 'eraser', function (reg) {
      noiseBurst(reg, 0.16, { type: 'bandpass', freq: 640 + lv * 260, q: 0.6, gain: 0.030 + 0.018 * lv, attack: 0.022, pan: pan });
      noiseBurst(reg, 0.13, { type: 'lowpass', freq: 320, q: 0.5, gain: 0.022, attack: 0.02, pan: pan, secondary: true });
      noiseBurst(reg, 0.10, { type: 'highpass', freq: 2400, q: 0.5, gain: 0.010, attack: 0.015, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 135 + lv * 25, toFreq: 105, gain: 0.022, attack: 0.015, decay: 0.10, pan: pan, secondary: true });
    });
  }

  function tap(kind, opts) {
    opts = opts || {};
    var recipe = TAP_RECIPES[kind] || TAP_RECIPES.desk;
    var pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 300;
    var pan = panVal(opts.pan);
    return voice(recipe.dur + 0.06, 'tap', function (reg) {
      for (var i = 0; i < recipe.parts.length; i++) {
        var pt = recipe.parts[i];
        partial(reg, {
          type: pt[3] || 'sine', freq: pitch * pt[0], gain: pt[1], attack: 0.004, decay: pt[2],
          pan: pan, secondary: i > 0
        });
      }
      if (recipe.noise) {
        noiseBurst(reg, recipe.noise.dur, {
          type: recipe.noise.type, freq: recipe.noise.freq, q: recipe.noise.q,
          gain: recipe.noise.gain, attack: recipe.noise.attack || 0.003, pan: pan, secondary: true
        });
      }
    });
  }

  /* ---------- 4. 앰비언스 6채널 (베이크 루프 버퍼) ---------- */
  function buildAmbBuffer(id) {
    var sr = ctx.sampleRate || 44100;
    var longLoop = (id === 'wind' || id === 'cricket' || id === 'stream' || id === 'tea');
    var secs = longLoop ? 4 : 2;
    var len = Math.floor(sr * secs);
    var buf = ctx.createBuffer(1, len, sr);
    var d = buf.getChannelData(0);
    var i, k, n, p, q, s;
    if (id === 'rain') {
      var b0 = 0, b1 = 0, b2 = 0;
      for (i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.06; b1 = 0.985 * b1 + w * 0.14; b2 = 0.95 * b2 + w * 0.30;
        d[i] = (b0 + b1 + b2 + w * 0.12) * 0.40;
      }
      for (n = 0; n < 64; n++) {
        p = Math.floor(Math.random() * len);
        var df = 1500 + Math.random() * 2600, dtau = 0.004 + Math.random() * 0.008, damp = 0.08 + Math.random() * 0.22;
        var fl = Math.floor(sr * 0.03);
        for (k = 0; k < fl && p + k < len; k++) d[p + k] += Math.sin(2 * Math.PI * df * k / sr) * Math.exp(-k / (dtau * sr)) * damp;
      }
    } else if (id === 'fire') {
      var br = 0;
      for (i = 0; i < len; i++) {
        var w2 = Math.random() * 2 - 1;
        br = (br + w2 * 0.02) * 0.998;
        var breathe = 0.82 + 0.18 * Math.sin(2 * Math.PI * i / len * 2);
        d[i] = br * 2.3 * breathe + w2 * 0.012;
      }
      for (n = 0; n < 24; n++) {
        s = Math.floor(Math.random() * len);
        var amp2 = 0.25 + Math.random() * 0.65, plen = Math.floor(sr * (0.004 + Math.random() * 0.01));
        for (q = 0; q < plen && s + q < len; q++) d[s + q] += (Math.random() * 2 - 1) * amp2 * (1 - q / plen) * 0.6;
      }
    } else if (id === 'wind') {
      var lp = 0, slow = 0;
      for (i = 0; i < len; i++) {
        var w3 = Math.random() * 2 - 1;
        lp += 0.035 * (w3 - lp);
        slow += 0.0012 * (lp - slow);
        var env = 0.50 + 0.32 * Math.sin(2 * Math.PI * i / len) + 0.18 * Math.sin(4 * Math.PI * i / len + 1.3);
        d[i] = (slow * 9 + lp * 0.9) * env * 0.55;
      }
    } else if (id === 'stream') {
      /* 계곡 물: 철철 흐르는 바탕 + 또르륵 물방울 */
      var l1 = 0, l2 = 0;
      for (i = 0; i < len; i++) {
        var w5 = Math.random() * 2 - 1;
        l1 += 0.25 * (w5 - l1); l2 += 0.06 * (w5 - l2);
        var flow = 0.72 + 0.20 * Math.sin(2 * Math.PI * i / len * 3) + 0.08 * Math.sin(2 * Math.PI * i / len * 7 + 1.0);
        d[i] = (l1 * 0.42 + l2 * 0.85) * flow * 0.55;
      }
      for (n = 0; n < 110; n++) {
        p = Math.floor(Math.random() * len);
        var bf = 480 + Math.random() * 1100, bl = Math.floor(sr * (0.008 + Math.random() * 0.02)), ba = 0.05 + Math.random() * 0.17;
        for (k = 0; k < bl && p + k < len; k++) {
          var penv = Math.sin(Math.PI * k / bl);
          d[p + k] += Math.sin(2 * Math.PI * bf * (1 + 0.25 * k / bl) * k / sr) * penv * penv * ba;
        }
      }
    } else if (id === 'cricket') {
      /* 밤 귀뚜라미: 4초 루프에 또르르- 쉼 반복 */
      for (n = 0; n < 8; n++) {
        var start = Math.floor(n * len / 8 + len / 32);
        var cfreq = 4150 + (n % 3) * 90;
        for (var pulse = 0; pulse < 3; pulse++) {
          var ps = start + Math.floor(pulse * sr * 0.055);
          var pd = Math.floor(sr * 0.032);
          for (q = 0; q < pd && ps + q < len; q++) {
            var penv2 = Math.sin(Math.PI * q / pd);
            d[ps + q] += Math.sin(2 * Math.PI * cfreq * q / sr) * penv2 * penv2 * 0.30;
          }
        }
      }
      for (i = 0; i < len; i++) d[i] += (Math.random() * 2 - 1) * 0.012;
    } else if (id === 'tea') {
      /* 따뜻한 차 따르기: 4초 루프에 두 번의 짧은 붓기 + 잔 부딪힘 */
      var windows = [[0.15, 1.85], [2.30, 3.40]];
      var hpS = 0, prevW = 0, lpS = 0;
      for (i = 0; i < len; i++) {
        var tsec = i / sr;
        var w6 = Math.random() * 2 - 1;
        hpS = 0.86 * (hpS + w6 - prevW); prevW = w6;
        lpS += 0.35 * (hpS - lpS);
        var pour = (hpS - lpS) * 0.55;
        var active = 0, winStart = 0, winEnd = 0;
        for (n = 0; n < windows.length; n++) {
          if (tsec >= windows[n][0] && tsec <= windows[n][1]) { active = 1; winStart = windows[n][0]; winEnd = windows[n][1]; break; }
        }
        if (active) {
          var fadeIn = Math.min(1, (tsec - winStart) / 0.12), fadeOut = Math.min(1, (winEnd - tsec) / 0.18);
          var flutter = 0.80 + 0.20 * Math.sin(2 * Math.PI * tsec * 11 + Math.sin(2 * Math.PI * tsec * 0.7));
          d[i] += pour * fadeIn * fadeOut * flutter * 0.95;
        }
        d[i] += w6 * 0.010; /* 방 안 공기 */
      }
      /* 붓는 물줄기의 또르륵 기포 + 마지막 잔 소리 */
      for (n = 0; n < windows.length; n++) {
        var ws = windows[n][0], we = windows[n][1];
        for (k = 0; k < 34; k++) {
          p = Math.floor(sr * (ws + 0.05 + Math.random() * (we - ws - 0.2)));
          var tf = 330 + Math.random() * 300, tl = Math.floor(sr * (0.014 + Math.random() * 0.012)), ta = 0.06 + Math.random() * 0.10;
          for (q = 0; q < tl && p + q < len; q++) {
            var te = Math.sin(Math.PI * q / tl);
            d[p + q] += Math.sin(2 * Math.PI * tf * (1 + 0.5 * q / tl) * q / sr) * te * te * ta;
          }
        }
        var tas = Math.floor(sr * (we - 0.06));
        for (q = 0; q < Math.floor(sr * 0.14) && tas + q < len; q++) {
          d[tas + q] += (Math.sin(2 * Math.PI * 2350 * q / sr) * 0.09 + Math.sin(2 * Math.PI * 3520 * q / sr) * 0.035) * Math.exp(-q / (sr * 0.030));
        }
      }
    } else {
      for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.3;
    }
    return buf;
  }

  var AMB_CHAIN = {
    rain: { type: 'bandpass', freq: 1200, q: 0.30, lp: 4600 },
    fire: { type: 'lowpass', freq: 750, q: 0.5, lp: 0 },
    wind: { type: 'bandpass', freq: 400, q: 0.70, lp: 0 },
    stream: { type: 'bandpass', freq: 1100, q: 0.40, lp: 5200 },
    cricket: { type: 'highpass', freq: 1800, q: 0.6, lp: 0 },
    tea: { type: 'bandpass', freq: 1800, q: 0.35, lp: 6000 }
  };
  function ambGainOf(id) {
    if (SG.ambById) { var a = SG.ambById(id); if (a) return a.gain; }
    return 0.45;
  }
  function getAmbBuffer(id) {
    if (!ambBufs[id]) ambBufs[id] = buildAmbBuffer(id);
    return ambBufs[id];
  }

  function applyChannel(id) {
    if (!ready()) return;
    var ch = amb[id];
    var level = clamp(ambLevels[id], 0, 1);
    try {
      if (!ch) {
        var cfg = AMB_CHAIN[id] || AMB_CHAIN.rain;
        var f = ctx.createBiquadFilter(); f.type = cfg.type; f.frequency.value = cfg.freq; f.Q.value = cfg.q;
        var tail = f;
        if (cfg.lp) { var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cfg.lp; lp.Q.value = 0.5; f.connect(lp); tail = lp; }
        var g = ctx.createGain(); g.gain.value = 0.0001;
        tail.connect(g); g.connect(nodes.ambBus);
        ch = amb[id] = { filter: f, tail: tail, gain: g, src: null };
      }
      var target = level * ambGainOf(id) * 0.9;
      if (level > 0.004) {
        if (!ch.src) {
          var src = ctx.createBufferSource();
          src.buffer = getAmbBuffer(id);
          src.loop = true;
          src.connect(ch.filter);
          src.start(0);
          ch.src = src;
          stats.ambStarts++;
        }
        ch.gain.gain.setTargetAtTime(Math.max(0.0001, target), ctx.currentTime, 0.22);
      } else {
        ch.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.18);
        if (ch.src) {
          var old = ch.src;
          ch.src = null;
          var stopper = function () {
            try { old.stop(0); } catch (e1) { /* ignore */ }
            try { old.disconnect(); } catch (e2) { /* ignore */ }
          };
          global.setTimeout(stopper, 700);
        }
      }
    } catch (e) {
      stats.errors++;
      initError = String(e && e.message || e);
    }
  }

  function applyAmbience() {
    for (var i = 0; i < SG.AMBIENCE.length; i++) applyChannel(SG.AMBIENCE[i].id);
  }
  function setAmbience(id, level) {
    if (!Object.prototype.hasOwnProperty.call(ambLevels, id)) return false;
    ambLevels[id] = clamp(level, 0, 1);
    applyChannel(id);
    return ambLevels[id];
  }
  function applyMix(mix) {
    if (!mix) return getAmbLevels();
    for (var i = 0; i < SG.AMBIENCE.length; i++) {
      var id = SG.AMBIENCE[i].id;
      if (mix[id] !== undefined) ambLevels[id] = clamp(mix[id], 0, 1);
    }
    applyAmbience();
    return getAmbLevels();
  }
  function getAmbLevels() {
    var o = {};
    for (var k in ambLevels) if (Object.prototype.hasOwnProperty.call(ambLevels, k)) o[k] = ambLevels[k];
    return o;
  }
  function stopAmbience() {
    for (var id in amb) {
      if (!Object.prototype.hasOwnProperty.call(amb, id)) continue;
      var ch = amb[id];
      if (ch.src) {
        try { ch.src.stop(0); } catch (e1) { /* ignore */ }
        try { ch.src.disconnect(); } catch (e2) { /* ignore */ }
        ch.src = null;
      }
      try { ch.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); } catch (e3) { /* ignore */ }
      ambLevels[id] = 0;
    }
  }

  /* ---------- 5. 장난 모드 소리 6종 (아이들이 깔깔 웃는, 크지 않고 부드러운 장난) ---------- */
  function fart(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), f0 = clamp(Number(opts.pitch) || 120, 70, 240);
    return voice(0.56, 'fart', function (reg) {
      var t = ctx.currentTime;
      var o = ctx.createOscillator(); o.type = 'sawtooth';
      try {
        o.frequency.setValueAtTime(f0 * 1.75, t);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t + 0.42);
      } catch (e) { o.frequency.value = f0; }
      /* 부르르~ 흔들리는 LFO */
      var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 24;
      var lfoG = ctx.createGain(); lfoG.gain.value = f0 * 0.55;
      lfo.connect(lfoG); lfoG.connect(o.frequency);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      o.connect(g);
      var p = panner(pan); g.connect(p); p.connect(nodes.bus);
      reg.main(o); reg.add(lfo); reg.add(lfoG); reg.add(g); reg.add(p);
      o.start(t); lfo.start(t);
      noiseBurst(reg, 0.20, { type: 'bandpass', freq: 520, q: 0.8, gain: 0.042, attack: 0.04, pan: pan, secondary: true });
    });
  }
  function quack(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), f0 = Number(opts.pitch) > 0 ? Number(opts.pitch) : 340;
    return voice(0.46, 'quack', function (reg) {
      /* 꽥! 꽥! */
      partial(reg, { type: 'sawtooth', freq: f0, toFreq: f0 * 0.62, gain: 0.085, attack: 0.01, decay: 0.11, pan: pan });
      noiseBurst(reg, 0.09, { type: 'bandpass', freq: f0 * 3.2, q: 3.0, gain: 0.048, attack: 0.01, pan: pan, secondary: true });
      partial(reg, { type: 'sawtooth', freq: f0 * 1.06, toFreq: f0 * 0.66, gain: 0.078, attack: 0.01, decay: 0.12, pan: pan, secondary: true, delay: 0.15 });
      noiseBurst(reg, 0.09, { type: 'bandpass', freq: f0 * 3.4, q: 3.0, gain: 0.042, attack: 0.01, pan: pan, secondary: true, delay: 0.15 });
    });
  }
  function tickle(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), f0 = clamp(Number(opts.pitch) || 1000, 600, 1800);
    return voice(0.14, 'tickle', function (reg) {
      partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 1.45, gain: 0.055, attack: 0.006, decay: 0.09, pan: pan });
      noiseBurst(reg, 0.05, { type: 'highpass', freq: 3800, q: 0.6, gain: 0.018, attack: 0.005, pan: pan, secondary: true });
    });
  }
  function happyBurst(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.66, 'party', function (reg) {
      noiseBurst(reg, 0.06, { type: 'bandpass', freq: 1900, q: 0.8, gain: 0.075, attack: 0.004, pan: pan });
      var notes = [660, 880, 1047, 1319];
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: 0.055 - i * 0.006, attack: 0.004, decay: 0.20, pan: pan, secondary: true, delay: 0.05 + i * 0.065 });
      }
      noiseBurst(reg, 0.30, { type: 'highpass', freq: 5200, q: 0.5, gain: 0.016, attack: 0.02, pan: pan, secondary: true, delay: 0.05 });
    });
  }
  function boing(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), f0 = clamp(Number(opts.pitch) || 240, 140, 420);
    return voice(0.42, 'boing', function (reg) {
      var t = ctx.currentTime;
      var o = ctx.createOscillator(); o.type = 'triangle';
      try {
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f0 * 2.3, t + 0.09);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.1, t + 0.34);
      } catch (e) { o.frequency.value = f0; }
      var lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 13;
      var lfoG = ctx.createGain(); lfoG.gain.value = f0 * 0.16;
      lfo.connect(lfoG); lfoG.connect(o.frequency);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      o.connect(g);
      var p = panner(pan); g.connect(p); p.connect(nodes.bus);
      reg.main(o); reg.add(lfo); reg.add(lfoG); reg.add(g); reg.add(p);
      o.start(t); lfo.start(t);
    });
  }
  function honk(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.52, 'honk', function (reg) {
      for (var i = 0; i < 2; i++) {
        var d = i === 0 ? 0 : 0.19;
        var f = i === 0 ? 425 : 500;
        partial(reg, { type: 'sawtooth', freq: f, toFreq: f * 0.97, gain: i === 0 ? 0.072 : 0.062, attack: 0.012, decay: 0.13, pan: pan, secondary: i > 0, delay: d });
        noiseBurst(reg, 0.11, { type: 'bandpass', freq: f * 2.4, q: 2.0, gain: 0.020, attack: 0.012, pan: pan, secondary: true, delay: d });
      }
    });
  }

  /* ---------- 6. 초콜릿 먹기 소리 3종 (포일 바스락 · 딱! · 아삭 바삭) ---------- */
  function foilCrinkle(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    var dur = 0.15 + lv * 0.07;
    return voice(dur + 0.06, 'foil', function (reg) {
      /* 종이 호일의 잔바스락: 고역 공기층 + 중고역 금속 긁힘 */
      noiseBurst(reg, dur, { type: 'highpass', freq: 5200, q: 0.7, gain: 0.022 + 0.022 * lv, attack: 0.01, pan: pan });
      noiseBurst(reg, dur * 0.8, { type: 'bandpass', freq: 2900 + lv * 900, q: 2.2, gain: 0.030 + 0.030 * lv, attack: 0.008, pan: pan, secondary: true });
      /* 성긴 반짝 메탈 핑 */
      partial(reg, { type: 'triangle', freq: 4300 + Math.random() * 1900, gain: 0.018, attack: 0.002, decay: 0.035, pan: pan, secondary: true, delay: 0.02 });
      partial(reg, { type: 'triangle', freq: 5100 + Math.random() * 1700, gain: 0.014, attack: 0.002, decay: 0.03, pan: pan, secondary: true, delay: dur * 0.55 });
    });
  }
  function chocoSnap(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), f0 = clamp(Number(opts.pitch) || 1500, 800, 2600);
    return voice(0.20, 'chocoSnap', function (reg) {
      /* 딱! — 날카로운 고역 트랜지언트 + 중역 크래클 + 낮은 툭 */
      noiseBurst(reg, 0.016, { type: 'highpass', freq: f0 * 2.2, q: 0.6, gain: 0.085, attack: 0.0015, pan: pan });
      noiseBurst(reg, 0.045, { type: 'bandpass', freq: f0, q: 1.2, gain: 0.075, attack: 0.002, pan: pan, secondary: true });
      partial(reg, { type: 'triangle', freq: 540, toFreq: 380, gain: 0.045, attack: 0.002, decay: 0.045, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 168, toFreq: 132, gain: 0.075, attack: 0.003, decay: 0.075, pan: pan, secondary: true });
    });
  }
  function chocoBite(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.7 : opts.level, 0, 1);
    var f0 = clamp(Number(opts.pitch) || 1800, 1000, 2800);
    var variant = clamp(opts.variant || 1, 1, 3);
    var flavor = opts.flavor || 'dark';
    var soft = flavor === 'white';
    if (variant === 2) f0 *= 1.12; else if (variant === 3) f0 *= 0.88;
    return voice(0.30, 'chocoBite', function (reg) {
      /* (1) 아-삭!: 날카로운 하이 스냅 */
      noiseBurst(reg, variant === 3 ? 0.022 : 0.016, { type: 'highpass', freq: f0 * 2.3, q: 0.6, gain: (soft ? 0.055 : 0.075) + 0.03 * lv, attack: 0.0015, pan: pan });
      /* (2) 우디 크런치: 2~3 개의 층진 크래클 */
      noiseBurst(reg, 0.04, { type: 'bandpass', freq: f0 * (variant === 3 ? 0.70 : 0.85), q: 1.6, gain: (soft ? 0.045 : 0.060) + 0.02 * lv, attack: 0.002, pan: pan, secondary: true });
      noiseBurst(reg, 0.035, { type: 'bandpass', freq: f0 * 1.25, q: 1.4, gain: 0.050 + 0.02 * lv, attack: 0.002, pan: pan, secondary: true, delay: 0.024 });
      noiseBurst(reg, 0.03, { type: 'bandpass', freq: f0 * 0.65, q: 1.8, gain: 0.042, attack: 0.002, pan: pan, secondary: true, delay: 0.052 });
      /* (3) 따뜻한 스테레오 로우 바디 */
      noiseBurst(reg, 0.13, { type: 'lowpass', freq: 290, q: 0.5, gain: 0.060 + 0.02 * lv, attack: 0.006, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 190, toFreq: 150, gain: 0.045, attack: 0.003, decay: 0.06, pan: pan, secondary: true });
      /* (4) 바삭!/와작!: 한 박자 뒤 두 번째 크런치 (variant 마다 다르게) */
      var d2 = variant === 3 ? 0.065 : 0.085;
      noiseBurst(reg, variant === 3 ? 0.045 : 0.03, { type: 'bandpass', freq: f0 * (variant === 2 ? 1.25 : 1.05), q: 1.5, gain: 0.040, attack: 0.002, pan: pan, secondary: true, delay: d2 });
      noiseBurst(reg, 0.014, { type: 'highpass', freq: f0 * 2.0, q: 0.6, gain: 0.035, attack: 0.0015, pan: pan, secondary: true, delay: d2 });
      if (variant === 3) {
        /* 와작!: 굵게 한 번 더 씹히는 세 번째 크런치 */
        noiseBurst(reg, 0.05, { type: 'bandpass', freq: f0 * 0.78, q: 1.4, gain: 0.050, attack: 0.003, pan: pan, secondary: true, delay: 0.135 });
        partial(reg, { type: 'sine', freq: 165, toFreq: 120, gain: 0.040, attack: 0.004, decay: 0.07, pan: pan, secondary: true, delay: 0.10 });
      }
      if (flavor === 'crunch') {
        /* 크런치: 톡톡 튀는 팝라이스 알갱이 */
        for (var c = 0; c < 4; c++) partial(reg, { type: 'triangle', freq: 2200 + c * 430, gain: 0.018, attack: 0.002, decay: 0.03, pan: pan, secondary: true, delay: 0.02 + c * 0.028 });
      } else if (flavor === 'cookie') {
        /* 쿠앤크: 쿠키 조각이 와그작 */
        noiseBurst(reg, 0.035, { type: 'bandpass', freq: 1250, q: 2.0, gain: 0.040, attack: 0.002, pan: pan, secondary: true, delay: 0.05 });
      }
    });
  }

  /* ---------- 7. 블루베리 껍질 벗기기 소리 3종 (뾱!/사각! · 쫄각 벗김 · 팡!! 톡!! 아르페지오) ---------- */
  function berryCrownSnap(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), ice = !!opts.ice;
    var f0 = clamp(Number(opts.pitch) || 900, 500, 1500);
    return voice(ice ? 0.42 : 0.20, 'berryCrown', function (reg) {
      /* 뾱! — 짧고 통통한 스냅 */
      noiseBurst(reg, ice ? 0.02 : 0.014, { type: 'highpass', freq: ice ? 6200 : 4200, q: 0.6, gain: ice ? 0.075 : 0.065, attack: 0.0015, pan: pan });
      partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.62, gain: 0.060, attack: 0.002, decay: 0.055, pan: pan });
      partial(reg, { type: 'sine', freq: f0 * 0.34, gain: 0.055, attack: 0.003, decay: 0.07, pan: pan, secondary: true });
      if (ice) {
        /* 아이스 서리: 결정이 사각! 부러지는 유리질 틴클 */
        partial(reg, { type: 'sine', freq: 3250, gain: 0.040, attack: 0.002, decay: 0.20, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: 4780, gain: 0.026, attack: 0.002, decay: 0.14, pan: pan, secondary: true, delay: 0.02 });
        partial(reg, { type: 'sine', freq: 6100, gain: 0.018, attack: 0.002, decay: 0.10, pan: pan, secondary: true, delay: 0.045 });
      }
    });
  }
  function berryPeel(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    return voice(0.16, 'berryPeel', function (reg) {
      /* 쫄각- 매끈하게 벗겨지는 껍질 */
      noiseBurst(reg, 0.12, { type: 'bandpass', freq: 1250 + lv * 700, q: 0.8, gain: 0.028 + 0.018 * lv, attack: 0.014, pan: pan });
      noiseBurst(reg, 0.08, { type: 'highpass', freq: 3400, q: 0.6, gain: 0.014, attack: 0.01, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 330 + lv * 140, toFreq: 240, gain: 0.022, attack: 0.01, decay: 0.10, pan: pan, secondary: true });
    });
  }
  function berryBurst(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), fever = !!opts.fever;
    var notes = fever ? [523, 659, 784, 988, 1175, 1319, 1568] : [523, 659, 784, 988, 1175];
    return voice(0.70, 'berryBurst', function (reg) {
      /* 팡!! — 쥬시한 톡 터짐 */
      noiseBurst(reg, 0.05, { type: 'bandpass', freq: 2400, q: 0.7, gain: 0.075, attack: 0.003, pan: pan });
      noiseBurst(reg, 0.18, { type: 'bandpass', freq: 1500, q: 0.4, gain: 0.030, attack: 0.02, pan: pan, secondary: true, delay: 0.01 });
      partial(reg, { type: 'sine', freq: 200, toFreq: 130, gain: 0.060, attack: 0.003, decay: 0.10, pan: pan, secondary: true });
      /* 올라가는 반짝 차임 아르페지오 */
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: 0.050 - i * 0.003, attack: 0.004, decay: 0.24, pan: pan, secondary: true, delay: 0.05 + i * 0.052 });
        partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.014, attack: 0.003, decay: 0.12, pan: pan, secondary: true, delay: 0.05 + i * 0.052 });
      }
      if (fever) {
        noiseBurst(reg, 0.34, { type: 'highpass', freq: 5600, q: 0.5, gain: 0.016, attack: 0.03, pan: pan, secondary: true, delay: 0.1 });
      }
    });
  }

  /* ---------- 7b. 과일 껍질 까기 소리 (귤·사과·키위·바나나·복숭아 — 과일마다 다른 질감 레이어) ---------- */
  function fruitProfile(fruit) {
    if (fruit === 'apple') return 'apple';
    if (fruit === 'kiwi') return 'kiwi';
    if (fruit === 'banana') return 'banana';
    if (fruit === 'peach') return 'peach';
    return 'citrus';
  }
  function sweepFilter(nb, t0, from, to, dur) {
    try {
      nb.filter.frequency.setValueAtTime(from, t0);
      nb.filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
    } catch (e) { /* ignore */ }
  }
  function fruitCrownSnap(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), fruit = fruitProfile(opts.fruit);
    var f0 = clamp(Number(opts.pitch) || (fruit === 'apple' ? 1150 : (fruit === 'kiwi' ? 760 : (fruit === 'banana' ? 820 : (fruit === 'peach' ? 880 : 1040)))), 500, 1700);
    var dur = fruit === 'apple' ? 0.24 : (fruit === 'citrus' ? 0.22 : 0.18);
    return voice(dur, 'fruitCrown', function (reg) {
      var t = ctx.currentTime;
      if (fruit === 'citrus') {
        /* 찌이익! — 알싸하게 찢기는 귤 껍질 + 상큼한 제스트 스프레이 */
        var z = noiseBurst(reg, 0.17, { type: 'bandpass', freq: 2400, q: 1.4, gain: 0.070, attack: 0.004, pan: pan });
        sweepFilter(z, t, 2100, 5600, 0.12);
        noiseBurst(reg, 0.024, { type: 'highpass', freq: 5600, q: 0.6, gain: 0.060, attack: 0.0015, pan: pan, secondary: true });
        noiseBurst(reg, 0.12, { type: 'highpass', freq: 6800, q: 0.5, gain: 0.022, attack: 0.03, pan: pan, secondary: true, delay: 0.03 });
        partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.66, gain: 0.045, attack: 0.002, decay: 0.06, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: f0 * 0.36, gain: 0.040, attack: 0.003, decay: 0.07, pan: pan, secondary: true });
      } else if (fruit === 'apple') {
        /* 사각! — 아삭 단단한 사과 껍질이 딱 끊기는 소리 */
        noiseBurst(reg, 0.02, { type: 'highpass', freq: 5800, q: 0.6, gain: 0.085, attack: 0.0015, pan: pan });
        noiseBurst(reg, 0.052, { type: 'bandpass', freq: f0 * 2.6, q: 1.5, gain: 0.070, attack: 0.002, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.58, gain: 0.055, attack: 0.002, decay: 0.06, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 205, toFreq: 150, gain: 0.062, attack: 0.003, decay: 0.08, pan: pan, secondary: true });
        noiseBurst(reg, 0.035, { type: 'bandpass', freq: f0 * 1.7, q: 1.2, gain: 0.040, attack: 0.002, pan: pan, secondary: true, delay: 0.035 });
      } else if (fruit === 'kiwi') {
        /* 톡! — 보송한 키위 꼭지가 톡 떨어지는 부드러운 소리 */
        noiseBurst(reg, 0.04, { type: 'bandpass', freq: 950, q: 1.4, gain: 0.055, attack: 0.004, pan: pan });
        noiseBurst(reg, 0.09, { type: 'highpass', freq: 2600, q: 0.5, gain: 0.016, attack: 0.012, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.72, gain: 0.045, attack: 0.004, decay: 0.07, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: f0 * 0.4, gain: 0.038, attack: 0.004, decay: 0.075, pan: pan, secondary: true });
      } else if (fruit === 'banana') {
        /* 똑! — 바나나 꼭지가 또각 부러지는 소리 */
        noiseBurst(reg, 0.03, { type: 'bandpass', freq: 1500, q: 1.3, gain: 0.060, attack: 0.002, pan: pan });
        noiseBurst(reg, 0.018, { type: 'highpass', freq: 3600, q: 0.6, gain: 0.030, attack: 0.0015, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.56, gain: 0.060, attack: 0.002, decay: 0.075, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 165, toFreq: 125, gain: 0.070, attack: 0.003, decay: 0.10, pan: pan, secondary: true });
      } else {
        /* 복숭아: 톡! — 솜털 낀 꼭지가 부드럽게 똑 */
        noiseBurst(reg, 0.032, { type: 'bandpass', freq: 1180, q: 1.2, gain: 0.052, attack: 0.004, pan: pan });
        noiseBurst(reg, 0.07, { type: 'lowpass', freq: 1700, q: 0.5, gain: 0.022, attack: 0.01, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: f0, toFreq: f0 * 0.68, gain: 0.045, attack: 0.003, decay: 0.065, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 215, toFreq: 165, gain: 0.046, attack: 0.003, decay: 0.08, pan: pan, secondary: true });
      }
    });
  }
  function fruitPeel(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1), fruit = fruitProfile(opts.fruit);
    var dur = fruit === 'kiwi' ? 0.24 : (fruit === 'peach' ? 0.24 : 0.16);
    return voice(dur, 'fruitPeel', function (reg) {
      var t = ctx.currentTime;
      if (fruit === 'citrus') {
        /* 찌이익- 알싸하게 벗겨지는 귤 껍질의 제스트 질감 */
        var n1 = noiseBurst(reg, 0.14, { type: 'bandpass', freq: 2100 + lv * 900, q: 1.5, gain: 0.030 + 0.020 * lv, attack: 0.012, pan: pan });
        sweepFilter(n1, t, 1900 + lv * 700, 3200 + lv * 800, 0.10);
        noiseBurst(reg, 0.09, { type: 'highpass', freq: 4600, q: 0.6, gain: 0.018, attack: 0.008, pan: pan, secondary: true });
        noiseBurst(reg, 0.10, { type: 'bandpass', freq: 720, q: 1.0, gain: 0.018, attack: 0.014, pan: pan, secondary: true });
        partial(reg, { type: 'triangle', freq: 1180 + lv * 300, toFreq: 820, gain: 0.016, attack: 0.004, decay: 0.06, pan: pan, secondary: true });
      } else if (fruit === 'apple') {
        /* 서걱- 서걱! 바삭하게 씹히는 사과 껍질 + 스파이럴 리본 */
        noiseBurst(reg, 0.13, { type: 'bandpass', freq: 2300 + lv * 800, q: 1.15, gain: 0.028 + 0.018 * lv, attack: 0.006, pan: pan });
        noiseBurst(reg, 0.10, { type: 'highpass', freq: 5200, q: 0.6, gain: 0.020, attack: 0.006, pan: pan, secondary: true });
        noiseBurst(reg, 0.05, { type: 'bandpass', freq: 3200 + lv * 500, q: 1.8, gain: 0.018, attack: 0.004, pan: pan, secondary: true, delay: 0.045 });
        noiseBurst(reg, 0.04, { type: 'bandpass', freq: 2700, q: 2.0, gain: 0.014, attack: 0.003, pan: pan, secondary: true, delay: 0.09 });
        partial(reg, { type: 'triangle', freq: 880 + lv * 240, toFreq: 640, gain: 0.014, attack: 0.004, decay: 0.05, pan: pan, secondary: true });
      } else if (fruit === 'kiwi') {
        /* 스윽~ 보송보송 얇은 종이 같은 키위 껍질 */
        noiseBurst(reg, 0.20, { type: 'bandpass', freq: 1000 + lv * 350, q: 0.45, gain: 0.030 + 0.014 * lv, attack: 0.035, pan: pan });
        noiseBurst(reg, 0.16, { type: 'lowpass', freq: 480, q: 0.5, gain: 0.020, attack: 0.03, pan: pan, secondary: true });
        noiseBurst(reg, 0.10, { type: 'highpass', freq: 2900, q: 0.5, gain: 0.012, attack: 0.02, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 250 + lv * 40, toFreq: 205, gain: 0.018, attack: 0.02, decay: 0.12, pan: pan, secondary: true });
      } else if (fruit === 'banana') {
        /* 쓰르륵! 매끈하게 미끄러지는 바나나 껍질 */
        var bn = noiseBurst(reg, 0.17, { type: 'bandpass', freq: 820, q: 0.9, gain: 0.030 + 0.014 * lv, attack: 0.022, pan: pan });
        sweepFilter(bn, t, 760 + lv * 200, 1900 + lv * 500, 0.13);
        var bl = noiseBurst(reg, 0.16, { type: 'lowpass', freq: 420, q: 0.5, gain: 0.020, attack: 0.02, pan: pan, secondary: true });
        sweepFilter(bl, t, 380, 880, 0.14);
        partial(reg, { type: 'sine', freq: 300 + lv * 60, toFreq: 520 + lv * 80, gain: 0.020, attack: 0.02, decay: 0.13, pan: pan, secondary: true });
      } else {
        /* 사르르~ 솜털처럼 부드럽게 말리는 복숭아 껍질 */
        noiseBurst(reg, 0.20, { type: 'lowpass', freq: 760 + lv * 260, q: 0.5, gain: 0.032 + 0.015 * lv, attack: 0.04, pan: pan });
        noiseBurst(reg, 0.15, { type: 'bandpass', freq: 1250, q: 0.5, gain: 0.018, attack: 0.03, pan: pan, secondary: true });
        noiseBurst(reg, 0.09, { type: 'highpass', freq: 3200, q: 0.5, gain: 0.010, attack: 0.02, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 270 + lv * 40, toFreq: 235, gain: 0.018, attack: 0.02, decay: 0.12, pan: pan, secondary: true });
      }
    });
  }
  function fruitBurst(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), fever = !!opts.fever, fruit = fruitProfile(opts.fruit);
    var scales = {
      citrus: { notes: [523, 698, 880, 1046, 1318], pop: 2300, low: 210, arp: 0.048, bright: 5200 },
      apple: { notes: [587, 784, 988, 1175, 1568], pop: 2900, low: 190, arp: 0.050, bright: 5600 },
      kiwi: { notes: [440, 554, 659, 880, 1108], pop: 1900, low: 175, arp: 0.044, bright: 4200 },
      banana: { notes: [392, 523, 659, 784, 988], pop: 1500, low: 150, arp: 0.048, bright: 3800 },
      peach: { notes: [523, 659, 831, 1046, 1318], pop: 2200, low: 185, arp: 0.046, bright: 4800 }
    };
    var P = scales[fruit] || scales.citrus;
    var last = P.notes[P.notes.length - 1];
    var notes = fever ? P.notes.concat([last * 1.189, last * 1.335]) : P.notes;
    return voice(0.72, 'fruitBurst', function (reg) {
      noiseBurst(reg, 0.055, { type: 'bandpass', freq: P.pop, q: 0.75, gain: 0.075, attack: 0.003, pan: pan });
      noiseBurst(reg, 0.18, { type: 'bandpass', freq: P.pop * 0.6, q: 0.45, gain: 0.030, attack: 0.02, pan: pan, secondary: true, delay: 0.01 });
      partial(reg, { type: 'sine', freq: P.low, toFreq: P.low * 0.62, gain: 0.060, attack: 0.003, decay: 0.11, pan: pan, secondary: true });
      if (fruit === 'apple') {
        /* 사각! 아삭 크런치 레이어 */
        noiseBurst(reg, 0.05, { type: 'bandpass', freq: 3300, q: 1.6, gain: 0.042, attack: 0.002, pan: pan, secondary: true, delay: 0.03 });
        noiseBurst(reg, 0.04, { type: 'highpass', freq: 6000, q: 0.6, gain: 0.030, attack: 0.002, pan: pan, secondary: true, delay: 0.03 });
      } else if (fruit === 'citrus') {
        /* 톡! 톡! 상큼한 귤 알갱이 터지는 팝 */
        for (var c = 0; c < 3; c++) partial(reg, { type: 'sine', freq: 760 + c * 190, toFreq: 1500 + c * 260, gain: 0.040 - c * 0.006, attack: 0.003, decay: 0.09, pan: pan, secondary: true, delay: 0.02 + c * 0.055 });
      } else if (fruit === 'banana') {
        /* 쏘옥! 부드러운 슬라이드 */
        partial(reg, { type: 'triangle', freq: 480, toFreq: 900, gain: 0.032, attack: 0.01, decay: 0.16, pan: pan, secondary: true });
      } else if (fruit === 'peach') {
        /* 쥬시! 복숭아 과즙이 번지는 부드러운 퍼프 */
        noiseBurst(reg, 0.22, { type: 'lowpass', freq: 900, q: 0.4, gain: 0.026, attack: 0.03, pan: pan, secondary: true, delay: 0.02 });
      } else if (fruit === 'kiwi') {
        /* 싹! 초록 향이 퍼지는 사각사각 */
        noiseBurst(reg, 0.10, { type: 'highpass', freq: 3600, q: 0.5, gain: 0.018, attack: 0.02, pan: pan, secondary: true, delay: 0.02 });
      }
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: P.arp - i * 0.0028, attack: 0.004, decay: 0.24, pan: pan, secondary: true, delay: 0.05 + i * 0.052 });
        partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.013, attack: 0.003, decay: 0.12, pan: pan, secondary: true, delay: 0.05 + i * 0.052 });
      }
      if (fever) noiseBurst(reg, 0.34, { type: 'highpass', freq: P.bright, q: 0.5, gain: 0.015, attack: 0.03, pan: pan, secondary: true, delay: 0.1 });
    });
  }

  /* ---------- 8. 메모리 카드 소리 4종 (착! · 딩동! · 툭 · 클리어 차임) ---------- */
  function cardFlip(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.14, 'cardFlip', function (reg) {
      /* 착! — 도톰한 종이 카드가 뒤집히는 소리 */
      noiseBurst(reg, 0.045, { type: 'bandpass', freq: 1750, q: 1.4, gain: 0.060, attack: 0.004, pan: pan });
      noiseBurst(reg, 0.03, { type: 'highpass', freq: 3400, q: 0.6, gain: 0.028, attack: 0.003, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 230, toFreq: 170, gain: 0.038, attack: 0.003, decay: 0.05, pan: pan, secondary: true });
    });
  }
  function cardMatch(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.55, 'cardMatch', function (reg) {
      /* 딩동! 반짝! */
      partial(reg, { type: 'sine', freq: 880, gain: 0.060, attack: 0.004, decay: 0.30, pan: pan });
      partial(reg, { type: 'triangle', freq: 1760, gain: 0.018, attack: 0.003, decay: 0.16, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 1175, gain: 0.058, attack: 0.004, decay: 0.36, pan: pan, secondary: true, delay: 0.095 });
      partial(reg, { type: 'triangle', freq: 2350, gain: 0.016, attack: 0.003, decay: 0.18, pan: pan, secondary: true, delay: 0.095 });
      noiseBurst(reg, 0.22, { type: 'highpass', freq: 5400, q: 0.5, gain: 0.016, attack: 0.02, pan: pan, secondary: true, delay: 0.09 });
    });
  }
  function cardMiss(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.20, 'cardMiss', function (reg) {
      /* 툭 — 사각사각! 부드러운 나무 툭 */
      partial(reg, { type: 'sine', freq: 225, toFreq: 168, gain: 0.075, attack: 0.004, decay: 0.10, pan: pan });
      partial(reg, { type: 'triangle', freq: 420, toFreq: 330, gain: 0.028, attack: 0.003, decay: 0.06, pan: pan, secondary: true });
      noiseBurst(reg, 0.045, { type: 'lowpass', freq: 520, q: 0.5, gain: 0.050, attack: 0.004, pan: pan, secondary: true });
    });
  }
  function memoryClear(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var notes = [523, 659, 784, 1047, 1319, 1568];
    return voice(0.95, 'memClear', function (reg) {
      /* 클리어 축하 차임 */
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: 0.055 - i * 0.004, attack: 0.005, decay: 0.34, pan: pan, secondary: i > 0, delay: i * 0.075 });
        partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.014, attack: 0.004, decay: 0.16, pan: pan, secondary: true, delay: i * 0.075 });
      }
      noiseBurst(reg, 0.42, { type: 'highpass', freq: 5600, q: 0.5, gain: 0.016, attack: 0.03, pan: pan, secondary: true, delay: 0.2 });
    });
  }

  /* ---------- 9. 필름 붙이기 소리 6종 (극세사 스욱 · 필름 슬릭 · 스르르륵 · 기포 톡 · 슥 · 완벽 밀착) ---------- */
  function clothWipe(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    return voice(0.20, 'cloth', function (reg) {
      noiseBurst(reg, 0.17, { type: 'lowpass', freq: 950 + lv * 350, q: 0.5, gain: 0.030 + 0.016 * lv, attack: 0.035, pan: pan });
      noiseBurst(reg, 0.14, { type: 'bandpass', freq: 2300 + lv * 500, q: 0.9, gain: 0.018 + 0.012 * lv, attack: 0.03, pan: pan, secondary: true });
    });
  }
  function squeegee(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    return voice(0.16, 'squeegee', function (reg) {
      noiseBurst(reg, 0.13, { type: 'bandpass', freq: 1500 + lv * 700, q: 1.6, gain: 0.032 + 0.016 * lv, attack: 0.02, pan: pan });
      partial(reg, { type: 'sine', freq: 260 + lv * 90, toFreq: 210, gain: 0.020, attack: 0.01, decay: 0.09, pan: pan, secondary: true });
    });
  }
  function filmDrop(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.32, 'filmDrop', function (reg) {
      /* 탁 — 유리 필름이 사각 놓이는 소리 */
      partial(reg, { type: 'triangle', freq: 520, toFreq: 360, gain: 0.050, attack: 0.003, decay: 0.07, pan: pan });
      noiseBurst(reg, 0.05, { type: 'bandpass', freq: 2600, q: 1.0, gain: 0.035, attack: 0.003, pan: pan, secondary: true });
      noiseBurst(reg, 0.22, { type: 'highpass', freq: 5200, q: 0.5, gain: 0.016, attack: 0.05, pan: pan, secondary: true, delay: 0.04 });
    });
  }
  function filmWave(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.62, 'filmWave', function (reg) {
      /* 스르르륵~ — 자기 접착 물결이 미끄러져 내려오는 소리 */
      var t = ctx.currentTime;
      var o = ctx.createOscillator(); o.type = 'sine';
      try { o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.42); } catch (e1) { o.frequency.value = 500; }
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.026, t + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      o.connect(g); var p = panner(pan); g.connect(p); p.connect(nodes.bus);
      reg.main(o); reg.add(g); reg.add(p); o.start(t);
      noiseBurst(reg, 0.46, { type: 'bandpass', freq: 2400, q: 1.1, gain: 0.022, attack: 0.14, pan: pan, secondary: true });
      noiseBurst(reg, 0.30, { type: 'highpass', freq: 5400, q: 0.5, gain: 0.012, attack: 0.12, pan: pan, secondary: true, delay: 0.12 });
    });
  }
  function bubblePop(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var idx = clamp(opts.index === undefined ? 0 : opts.index, 0, 12);
    var f0 = 620 * Math.pow(1.10, idx);
    return voice(0.24, 'bubblePop', function (reg) {
      /* 톡! — 위로 올라가는 기포 팝 차임 */
      partial(reg, { type: 'sine', freq: f0, toFreq: f0 * 1.55, gain: 0.085, attack: 0.003, decay: 0.10, pan: pan });
      partial(reg, { type: 'triangle', freq: f0 * 2.02, gain: 0.030, attack: 0.002, decay: 0.06, pan: pan, secondary: true });
      noiseBurst(reg, 0.018, { type: 'highpass', freq: 4200, q: 0.6, gain: 0.045, attack: 0.0015, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: f0 * 3.0, gain: 0.020, attack: 0.002, decay: 0.12, pan: pan, secondary: true, delay: 0.03 });
    });
  }
  function filmPerfect(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var notes = [659, 784, 988, 1319, 1568, 1976];
    return voice(1.0, 'filmPerfect', function (reg) {
      noiseBurst(reg, 0.5, { type: 'highpass', freq: 4800, q: 0.5, gain: 0.022, attack: 0.08, pan: pan });
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: 0.050 - i * 0.004, attack: 0.004, decay: 0.36, pan: pan, secondary: true, delay: i * 0.07 });
        partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.012, attack: 0.003, decay: 0.16, pan: pan, secondary: true, delay: i * 0.07 });
      }
      partial(reg, { type: 'sine', freq: 330, gain: 0.045, attack: 0.02, decay: 0.7, pan: pan, secondary: true });
      noiseBurst(reg, 0.36, { type: 'bandpass', freq: 6200, q: 0.8, gain: 0.016, attack: 0.06, pan: pan, secondary: true, delay: 0.35 });
    });
  }

  /* ---------- 9b. 스트레스 풀기 장난 소리 (때리기·종이 찢기·유리 깨기·도장·호루라기·뽁뽁) ---------- */
  function punch(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 110;
    return voice(0.30, 'punch', function (reg) {
      /* 퍽! — 묵직하게 꽂히는 주먹 + 팡! 바람 소리 */
      noiseBurst(reg, 0.045, { type: 'lowpass', freq: 380, q: 0.5, gain: 0.095, attack: 0.003, pan: pan });
      partial(reg, { type: 'sine', freq: pitch, toFreq: pitch * 0.5, gain: 0.105, attack: 0.002, decay: 0.11, pan: pan, secondary: true });
      noiseBurst(reg, 0.03, { type: 'bandpass', freq: 950, q: 1.2, gain: 0.070, attack: 0.002, pan: pan, secondary: true });
      noiseBurst(reg, 0.07, { type: 'bandpass', freq: 2200, q: 0.9, gain: 0.050, attack: 0.006, pan: pan, secondary: true, delay: 0.03 });
      partial(reg, { type: 'triangle', freq: 240, toFreq: 150, gain: 0.050, attack: 0.003, decay: 0.06, pan: pan, secondary: true });
    });
  }
  function paperTear(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 1200;
    return voice(0.34, 'tear', function (reg) {
      /* 찌이익! — 종이가 쫙 찢기는 선명한 필터 노이즈 */
      var t = ctx.currentTime;
      var n1 = noiseBurst(reg, 0.24, { type: 'bandpass', freq: 2400, q: 1.1, gain: 0.080, attack: 0.008, pan: pan });
      sweepFilter(n1, t, 2000, 5600, 0.18);
      noiseBurst(reg, 0.10, { type: 'highpass', freq: 4200, q: 0.6, gain: 0.040, attack: 0.006, pan: pan, secondary: true });
      for (var i = 0; i < 5; i++) noiseBurst(reg, 0.028, { type: 'bandpass', freq: pitch * (0.9 + i * 0.22), q: 2.4, gain: 0.036 - i * 0.004, attack: 0.002, pan: pan, secondary: true, delay: 0.02 + i * 0.038 });
    });
  }
  function glassShatter(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var notes = [2450, 3280, 4120, 5400, 6800, 8100];
    return voice(0.62, 'glassBreak', function (reg) {
      /* 와장창! — 반짝이는 고음 유리 파편 + 쨍그랑 */
      noiseBurst(reg, 0.05, { type: 'highpass', freq: 4800, q: 0.5, gain: 0.090, attack: 0.0015, pan: pan });
      noiseBurst(reg, 0.20, { type: 'bandpass', freq: 3900, q: 0.8, gain: 0.062, attack: 0.004, pan: pan, secondary: true, delay: 0.008 });
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i] + (i % 2) * 140, gain: 0.038 - i * 0.004, attack: 0.002, decay: 0.22 + (i % 3) * 0.08, pan: pan, secondary: true, delay: 0.015 + i * 0.028 });
        partial(reg, { type: 'triangle', freq: notes[i] * 1.48, gain: 0.014, attack: 0.002, decay: 0.11, pan: pan, secondary: true, delay: 0.03 + i * 0.03 });
      }
      for (var c = 0; c < 4; c++) noiseBurst(reg, 0.028, { type: 'bandpass', freq: 3600 + c * 900, q: 2.6, gain: 0.026, attack: 0.002, pan: pan, secondary: true, delay: 0.075 + c * 0.04 });
    });
  }
  function stampThud(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.34, 'stamp', function (reg) {
      /* 쾅! — 나무 도장을 꽝 찍는 묵직한 쿵 + 잉크 번짐 */
      partial(reg, { type: 'sine', freq: 150, toFreq: 74, gain: 0.115, attack: 0.003, decay: 0.14, pan: pan });
      noiseBurst(reg, 0.05, { type: 'lowpass', freq: 520, q: 0.5, gain: 0.085, attack: 0.003, pan: pan, secondary: true });
      noiseBurst(reg, 0.035, { type: 'bandpass', freq: 1300, q: 1.4, gain: 0.040, attack: 0.002, pan: pan, secondary: true });
      partial(reg, { type: 'triangle', freq: 320, toFreq: 190, gain: 0.045, attack: 0.003, decay: 0.06, pan: pan, secondary: true });
    });
  }
  function whistle(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 2200;
    return voice(0.46, 'whistle', function (reg) {
      /* 삐-익! — 또로롱 트릴 호루라기 */
      partial(reg, { type: 'sine', freq: pitch, toFreq: pitch * 1.22, gain: 0.070, attack: 0.006, decay: 0.10, pan: pan });
      partial(reg, { type: 'triangle', freq: pitch * 1.5, gain: 0.026, attack: 0.005, decay: 0.08, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: pitch * 1.18, toFreq: pitch * 0.94, gain: 0.062, attack: 0.006, decay: 0.16, pan: pan, secondary: true, delay: 0.13 });
      partial(reg, { type: 'sine', freq: pitch * 1.34, toFreq: pitch * 1.05, gain: 0.040, attack: 0.006, decay: 0.12, pan: pan, secondary: true, delay: 0.24 });
      noiseBurst(reg, 0.14, { type: 'highpass', freq: 5200, q: 0.6, gain: 0.014, attack: 0.02, pan: pan, secondary: true });
    });
  }
  function bubbleWrap(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), pitch = Number(opts.pitch) > 0 ? Number(opts.pitch) : 640;
    return voice(0.42, 'bubblewrap', function (reg) {
      /* 뽁! 뽁! 뽁! — 공기 방울이 연달아 톡톡 터지는 소리 */
      for (var i = 0; i < 4; i++) {
        var f = pitch * (1 + i * 0.14);
        partial(reg, { type: 'sine', freq: f, toFreq: f * 1.7, gain: 0.075 - i * 0.008, attack: 0.002, decay: 0.06, pan: pan, secondary: i > 0, delay: i * 0.07 });
        noiseBurst(reg, 0.012, { type: 'highpass', freq: 4600, q: 0.6, gain: 0.032, attack: 0.0015, pan: pan, secondary: true, delay: i * 0.07 });
      }
    });
  }

  /* ---------- 10. 🧺 과일 받기 (쏙!/톡!/팡! catch · 황금 별 반짝 · 콤보 차임 · 도토리 통통 · 낙엽/물방울) ---------- */
  function catchPop(opts) {
    opts = opts || {};
    var kind = opts.kind || 'fruit';
    var type = opts.type || 'tangerine';
    var pan = panVal(opts.pan);
    var pitch = clamp(Number(opts.pitch) > 0 ? Number(opts.pitch) : 660, 220, 1800);
    if (kind === 'star') {
      return voice(0.66, 'catchStar', function (reg) {
        /* 반짝! 황금 별 — 올라가는 4음 아르페지오 */
        var notes = [1047, 1319, 1568, 2093];
        for (var i = 0; i < notes.length; i++) {
          partial(reg, { type: 'sine', freq: notes[i], gain: 0.055 - i * 0.006, attack: 0.004, decay: 0.24, pan: pan, secondary: i > 0, delay: i * 0.055 });
          partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.014, attack: 0.003, decay: 0.12, pan: pan, secondary: true, delay: i * 0.055 });
        }
        noiseBurst(reg, 0.26, { type: 'highpass', freq: 5600, q: 0.5, gain: 0.018, attack: 0.03, pan: pan, secondary: true, delay: 0.04 });
      });
    }
    if (kind === 'acorn') {
      return voice(0.22, 'catchAcorn', function (reg) {
        /* 통통! — 도토리가 바구니에 또르륵 */
        partial(reg, { type: 'sine', freq: 215, toFreq: 140, gain: 0.080, attack: 0.003, decay: 0.10, pan: pan });
        partial(reg, { type: 'triangle', freq: 395, toFreq: 285, gain: 0.032, attack: 0.003, decay: 0.06, pan: pan, secondary: true });
        noiseBurst(reg, 0.05, { type: 'lowpass', freq: 600, q: 0.6, gain: 0.048, attack: 0.004, pan: pan, secondary: true });
      });
    }
    if (kind === 'leaf') {
      return voice(0.20, 'catchLeaf', function (reg) {
        /* 낙엽: 바스락 */
        noiseBurst(reg, 0.15, { type: 'bandpass', freq: 3200, q: 1.2, gain: 0.040, attack: 0.012, pan: pan });
        noiseBurst(reg, 0.10, { type: 'highpass', freq: 5200, q: 0.6, gain: 0.020, attack: 0.01, pan: pan, secondary: true, delay: 0.03 });
      });
    }
    if (kind === 'drop') {
      return voice(0.24, 'catchDrop', function (reg) {
        /* 물방울: 또옥 */
        partial(reg, { type: 'sine', freq: 620, toFreq: 1240, gain: 0.060, attack: 0.003, decay: 0.09, pan: pan });
        noiseBurst(reg, 0.03, { type: 'bandpass', freq: 2400, q: 1.4, gain: 0.026, attack: 0.002, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 1480, gain: 0.020, attack: 0.003, decay: 0.10, pan: pan, secondary: true, delay: 0.045 });
      });
    }
    /* 과일: 쏙!/톡!/팡! — 종류마다 피치·질감이 살짝 다르다 */
    var crisp = type === 'apple' || type === 'tangerine';
    return voice(0.22, 'catchPop', function (reg) {
      partial(reg, { type: 'sine', freq: pitch, toFreq: pitch * 1.45, gain: 0.085, attack: 0.003, decay: 0.10, pan: pan });
      partial(reg, { type: 'triangle', freq: pitch * 2.01, gain: 0.030, attack: 0.002, decay: 0.06, pan: pan, secondary: true });
      noiseBurst(reg, 0.022, { type: crisp ? 'bandpass' : 'highpass', freq: crisp ? 2600 : 3800, q: crisp ? 1.6 : 0.7, gain: 0.042, attack: 0.002, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: pitch * 2.6, gain: 0.018, attack: 0.002, decay: 0.12, pan: pan, secondary: true, delay: 0.035 });
    });
  }
  function catchCombo(opts) {
    opts = opts || {};
    var tier = clamp(opts.tier === undefined ? 2 : opts.tier, 2, 5);
    var pan = panVal(opts.pan);
    var base = tier === 2 ? 784 : (tier === 3 ? 880 : 988);
    var steps = tier === 2 ? 2 : (tier === 3 ? 3 : 4);
    return voice(0.74, 'catchCombo', function (reg) {
      /* ×2 / ×3 / ×5 콤보 상승 차임 */
      for (var i = 0; i < steps; i++) {
        var f = base * Math.pow(1.26, i);
        partial(reg, { type: 'sine', freq: f, gain: 0.058 - i * 0.004, attack: 0.004, decay: 0.26, pan: pan, secondary: i > 0, delay: i * 0.07 });
        partial(reg, { type: 'triangle', freq: f * 2, gain: 0.016, attack: 0.003, decay: 0.13, pan: pan, secondary: true, delay: i * 0.07 });
      }
      noiseBurst(reg, 0.3, { type: 'highpass', freq: 5800, q: 0.5, gain: 0.014, attack: 0.04, pan: pan, secondary: true, delay: 0.05 });
    });
  }

  /* ---------- 11. 🛷 썰매 타기 (눈 미끄러짐 샤아악~ · 점프 휙! · 부스트 슈우웅! · 별 딩동! · 쿵 충돌) ---------- */
  function sledSlide(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan), lv = clamp(opts.level === undefined ? 0.5 : opts.level, 0, 1);
    return voice(0.34, 'sledSlide', function (reg) {
      /* 샤아악~ — 눈 위를 활주하는 부드러운 고역 노이즈 + 낮은 몸통 */
      var t = ctx.currentTime;
      var n = noiseBurst(reg, 0.30, { type: 'bandpass', freq: 1500 + lv * 1200, q: 0.8, gain: 0.022 + 0.016 * lv, attack: 0.05, pan: pan });
      sweepFilter(n, t, 1300 + lv * 700, 2400 + lv * 1400, 0.28);
      noiseBurst(reg, 0.24, { type: 'highpass', freq: 4600, q: 0.6, gain: 0.011 + 0.008 * lv, attack: 0.06, pan: pan, secondary: true });
      partial(reg, { type: 'sine', freq: 120 + lv * 40, toFreq: 96, gain: 0.018, attack: 0.04, decay: 0.22, pan: pan, secondary: true });
    });
  }
  function sledJump(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.44, 'sledJump', function (reg) {
      /* 휙! — 위로 솟구치는 바람 가르기 */
      var n = noiseBurst(reg, 0.34, { type: 'bandpass', freq: 700, q: 0.9, gain: 0.050, attack: 0.03, pan: pan });
      sweepFilter(n, ctx.currentTime, 600, 2600, 0.30);
      partial(reg, { type: 'sine', freq: 330, toFreq: 780, gain: 0.040, attack: 0.015, decay: 0.22, pan: pan, secondary: true });
      noiseBurst(reg, 0.16, { type: 'highpass', freq: 4800, q: 0.6, gain: 0.016, attack: 0.04, pan: pan, secondary: true, delay: 0.08 });
    });
  }
  function sledBoost(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.80, 'sledBoost', function (reg) {
      /* 슈우우웅! — 상승하는 가속 + 반짝이는 차임 */
      var t = ctx.currentTime;
      var o = ctx.createOscillator(); o.type = 'sawtooth';
      try { o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(880, t + 0.55); } catch (e1) { o.frequency.value = 400; }
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = 1.0;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.034, t + 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.70);
      o.connect(f); f.connect(g); var p = panner(pan); g.connect(p); p.connect(nodes.bus);
      reg.main(o); reg.add(f); reg.add(g); reg.add(p); o.start(t);
      var n = noiseBurst(reg, 0.66, { type: 'bandpass', freq: 900, q: 0.7, gain: 0.050, attack: 0.16, pan: pan, secondary: true });
      sweepFilter(n, t, 700, 3200, 0.60);
      var notes = [784, 988, 1175, 1568];
      for (var i = 0; i < notes.length; i++) partial(reg, { type: 'sine', freq: notes[i], gain: 0.044 - i * 0.004, attack: 0.004, decay: 0.26, pan: pan, secondary: true, delay: 0.08 + i * 0.06 });
    });
  }
  function sledGet(opts) {
    opts = opts || {};
    var star = opts.kind === 'star';
    var pan = panVal(opts.pan);
    if (star) {
      return voice(0.64, 'sledStar', function (reg) {
        /* 딩동! — 황금 별 2음 차임 + 반짝 */
        partial(reg, { type: 'sine', freq: 1175, gain: 0.065, attack: 0.004, decay: 0.34, pan: pan });
        partial(reg, { type: 'triangle', freq: 2350, gain: 0.020, attack: 0.003, decay: 0.18, pan: pan, secondary: true });
        partial(reg, { type: 'sine', freq: 1568, gain: 0.060, attack: 0.004, decay: 0.40, pan: pan, secondary: true, delay: 0.10 });
        partial(reg, { type: 'triangle', freq: 3136, gain: 0.016, attack: 0.003, decay: 0.20, pan: pan, secondary: true, delay: 0.10 });
        noiseBurst(reg, 0.26, { type: 'highpass', freq: 5800, q: 0.5, gain: 0.018, attack: 0.03, pan: pan, secondary: true, delay: 0.10 });
      });
    }
    return voice(0.28, 'sledCoin', function (reg) {
      /* 눈꽃 코인: 가볍게 올라가는 딩! */
      partial(reg, { type: 'sine', freq: 988, toFreq: 1480, gain: 0.065, attack: 0.003, decay: 0.14, pan: pan });
      partial(reg, { type: 'triangle', freq: 1976, gain: 0.024, attack: 0.002, decay: 0.08, pan: pan, secondary: true });
      noiseBurst(reg, 0.03, { type: 'highpass', freq: 5200, q: 0.6, gain: 0.026, attack: 0.002, pan: pan, secondary: true });
    });
  }
  function sledCrash(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    return voice(0.40, 'sledCrash', function (reg) {
      /* 쿵! — 눈보라와 함께 쿵 부딪힘 */
      partial(reg, { type: 'sine', freq: 150, toFreq: 62, gain: 0.120, attack: 0.002, decay: 0.16, pan: pan });
      noiseBurst(reg, 0.07, { type: 'lowpass', freq: 480, q: 0.5, gain: 0.090, attack: 0.003, pan: pan, secondary: true });
      noiseBurst(reg, 0.22, { type: 'bandpass', freq: 1900, q: 0.6, gain: 0.045, attack: 0.008, pan: pan, secondary: true, delay: 0.02 });
      partial(reg, { type: 'triangle', freq: 330, toFreq: 170, gain: 0.045, attack: 0.003, decay: 0.07, pan: pan, secondary: true });
    });
  }
  function sledOver(opts) {
    opts = opts || {};
    var pan = panVal(opts.pan);
    var notes = [784, 659, 523, 392];
    return voice(0.98, 'sledOver', function (reg) {
      for (var i = 0; i < notes.length; i++) {
        partial(reg, { type: 'sine', freq: notes[i], gain: 0.055 - i * 0.005, attack: 0.006, decay: 0.34, pan: pan, secondary: i > 0, delay: i * 0.11 });
        partial(reg, { type: 'triangle', freq: notes[i] * 2, gain: 0.013, attack: 0.004, decay: 0.16, pan: pan, secondary: true, delay: i * 0.11 });
      }
      noiseBurst(reg, 0.3, { type: 'highpass', freq: 4200, q: 0.5, gain: 0.012, attack: 0.05, pan: pan, secondary: true });
    });
  }

  function getState() {
    var ambActive = 0;
    for (var id in amb) if (Object.prototype.hasOwnProperty.call(amb, id) && amb[id].src) ambActive++;
    return {
      supported: supported(), ready: ready(), activeVoices: activeVoices, peakVoices: peakVoices,
      events: stats.events, dropped: stats.dropped, errors: stats.errors, ambStarts: stats.ambStarts,
      ambActive: ambActive, byType: stats.byType, initError: initError, settings: getSettings()
    };
  }

  SG.audio = {
    supported: supported, ready: ready, unlock: unlock, init: init,
    setVolume: setVolume, setMuted: setMuted, fadeOut: fadeOut, wakeVolume: wakeVolume, getSettings: getSettings,
    paperStroke: paperStroke, sandSweep: sandSweep, pebbleClick: pebbleClick, pebbleTap: pebbleTap, waterDrop: waterDrop, tap: tap,
    fart: fart, quack: quack, tickle: tickle, happyBurst: happyBurst, boing: boing, honk: honk,
    punch: punch, paperTear: paperTear, glassShatter: glassShatter, stampThud: stampThud, whistle: whistle, bubbleWrap: bubbleWrap,
    foilCrinkle: foilCrinkle, chocoSnap: chocoSnap, chocoBite: chocoBite,
    eraserRub: eraserRub, smash: smash,
    berryCrownSnap: berryCrownSnap, berryPeel: berryPeel, berryBurst: berryBurst,
    fruitCrownSnap: fruitCrownSnap, fruitPeel: fruitPeel, fruitBurst: fruitBurst,
    cardFlip: cardFlip, cardMatch: cardMatch, cardMiss: cardMiss, memoryClear: memoryClear,
    clothWipe: clothWipe, squeegee: squeegee, filmDrop: filmDrop, filmWave: filmWave, bubblePop: bubblePop, filmPerfect: filmPerfect,
    catchPop: catchPop, catchCombo: catchCombo,
    sledSlide: sledSlide, sledJump: sledJump, sledBoost: sledBoost, sledGet: sledGet, sledCrash: sledCrash, sledOver: sledOver,
    setAmbience: setAmbience, applyMix: applyMix, getAmbLevels: getAmbLevels, stopAmbience: stopAmbience,
    getState: getState,
    _stats: stats
  };
})(typeof window !== 'undefined' ? window : globalThis);
