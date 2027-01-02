/* ============================================================================
   미디어파이프 썬더 해머 AR — 캔버스 렌더러
   - 카메라 AR 모드(arBackdrop→1)에서는 매 프레임 clearRect 후 배경(하늘/땅)을
     건너뛰어 라이브 카메라 영상이 해머·번개·악당 뒤로 그대로 비친다.
   - 오프라인(미니앱)에서는 밤 폭풍 초원 배경 + 구름 패럴랙스(비행 고도) 직접 그림.
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};

  var spriteCache = new Map();
  var lastDpr = 0;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function TAU() { return Math.PI * 2; }

  // 숲/초원 프롭 (레이어 0=먼 배경 / 1=중경 / 2=전경)
  var PROPS = [
    { type: 'pine', nx: 0.10, ny: 0.500, size: 0.34, seed: 11, layer: 0 },
    { type: 'pine', nx: 0.30, ny: 0.474, size: 0.27, seed: 23, layer: 0 },
    { type: 'pine', nx: 0.66, ny: 0.466, size: 0.25, seed: 37, layer: 0 },
    { type: 'pine', nx: 0.90, ny: 0.500, size: 0.36, seed: 41, layer: 0 },
    { type: 'boulder', nx: 0.20, ny: 0.735, size: 0.105, seed: 67, layer: 1 },
    { type: 'boulder', nx: 0.82, ny: 0.745, size: 0.115, seed: 73, layer: 1 },
    { type: 'fern', nx: 0.32, ny: 0.800, size: 0.095, seed: 97, layer: 2 },
    { type: 'fern', nx: 0.70, ny: 0.800, size: 0.09, seed: 101, layer: 2 },
    { type: 'grass', nx: 0.05, ny: 0.860, size: 0.07, seed: 107, layer: 2 },
    { type: 'grass', nx: 0.23, ny: 0.870, size: 0.066, seed: 109, layer: 2 },
    { type: 'grass', nx: 0.42, ny: 0.875, size: 0.062, seed: 113, layer: 2 },
    { type: 'grass', nx: 0.60, ny: 0.875, size: 0.066, seed: 127, layer: 2 },
    { type: 'grass', nx: 0.78, ny: 0.865, size: 0.066, seed: 131, layer: 2 },
    { type: 'grass', nx: 0.96, ny: 0.860, size: 0.07, seed: 137, layer: 2 }
  ];

  function getSprite(key, w, h, ax, ay, dpr, drawFn) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    var s = spriteCache.get(key);
    if (s) return s;
    try {
      var cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(w * dpr));
      cv.height = Math.max(1, Math.ceil(h * dpr));
      var c = cv.getContext('2d');
      if (!c) return null;
      c.scale(dpr, dpr);
      drawFn(c, ax, ay);
      s = { canvas: cv, w: w, h: h, ax: ax, ay: ay };
      spriteCache.set(key, s);
      if (spriteCache.size > 120) spriteCache.clear();
      return s;
    } catch (e) { return null; }
  }
  function resetSprites() { spriteCache.clear(); }

  function drawProp(ctx, p, G, W, H, dpr, offY) {
    var A = MPTH.art;
    var x = p.nx * W, baseY = p.ny * H + offY;
    var key, w, h, ax, ay, drawFn;
    if (p.type === 'pine') {
      var ph = p.size * H;
      w = ph * 0.88; h = ph * 1.06; ax = w * 0.5; ay = ph * 1.02;
      key = 'pine|' + p.seed + '|' + Math.round(ph) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawPine(c, x0, y0, ph, p.seed, { sway: 0 }); };
    } else if (p.type === 'boulder') {
      var bw = p.size * H * 1.15, bh = bw * 0.62;
      w = bw * 1.3; h = bh * 1.45; ax = w * 0.5; ay = bh * 1.3;
      key = 'boulder|' + p.seed + '|' + Math.round(bw) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawBoulder(c, x0, y0, bw, bh, p.seed, { moss: 1 }); };
    } else if (p.type === 'fern') {
      var fs = p.size * H;
      w = fs * 2.3; h = fs * 1.3; ax = w * 0.5; ay = h - 5;
      key = 'fern|' + p.seed + '|' + Math.round(fs) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawFern(c, x0, y0, fs, p.seed); };
    } else {
      var gs = p.size * H;
      w = gs * 1.7; h = gs * 1.25; ax = w * 0.5; ay = h - 3;
      key = 'grass|' + p.seed + '|' + Math.round(gs) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawGrass(c, x0, y0, gs, p.seed); };
    }
    var spr = getSprite(key, w, h, ax, ay, dpr, drawFn);
    if (spr) ctx.drawImage(spr.canvas, x - ax, baseY - ay, w, h);
    else drawFn(ctx, x, baseY);
  }

  /* ── 체력바 ─────────────────────────────────────────────── */
  function drawBar(ctx, x, y, w, pct, colA, colB) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,10,14,0.76)';
    ctx.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 8);
    ctx.fillStyle = colA; ctx.fillRect(x - w / 2, y, w * clamp(pct, 0, 1), 5);
    if (colB) { ctx.fillStyle = colB; ctx.fillRect(x - w / 2, y, w * clamp(pct, 0, 1), 2); }
    ctx.restore();
  }

  /* ── 땅 균열 ────────────────────────────────────────────── */
  function drawCracksLayer(ctx, G, W, H, offY) {
    var A = MPTH.art;
    for (var i = 0; i < G.cracks.length; i++) {
      var c = G.cracks[i];
      var fade = clamp(1 - (c.age - 4.5) / 2, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade;
      A.drawCracks(ctx, c.nx * W, c.ny * H + offY + 6, H * 0.0022, G.t);
      ctx.restore();
    }
  }

  /* ── 해머 ───────────────────────────────────────────────── */
  function drawHammerLayer(ctx, G, W, H) {
    var A = MPTH.art, hm = G.hammer, t = G.t;
    if (hm.state === 'hidden') return;
    var x = hm.nx * W, y = hm.ny * H;
    var sc = H * 0.00122;
    // 궤적 번개(소환/투척)
    if (hm.trail && hm.trail.length > 1) {
      var pts = [];
      for (var i = 0; i < hm.trail.length; i++) pts.push({ x: hm.trail[i].nx * W, y: hm.trail[i].ny * H });
      A.drawBolt(ctx, pts, { width: 3, glow: 0.9 });
      A.drawBolt(ctx, A.boltPoints(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y, Math.floor(t * 30) + 7, 12, 3), { width: 1.4, glow: 0.5 });
    }
    var glow = 0.75;
    if (hm.state === 'summoning') glow = 1;
    else if (hm.state === 'planted') glow = 0.75 + 0.25 * Math.sin(t * 10);
    else if (hm.state === 'flying') glow = 0.95;

    if (hm.state === 'planted') {
      A.drawCracks(ctx, x, y + 14 * sc, sc * 1.5, t);
      // 장식용 잔류 전기 아크 (데미지 없음)
      var zs = Math.floor(t * 12) * 13 + 5;
      for (var k = 0; k < 2; k++) {
        var ang = -Math.PI * 0.5 + (k === 0 ? -0.85 : 0.85) + Math.sin(t * 6 + k) * 0.25;
        var len = H * (0.035 + 0.015 * Math.sin(t * 9 + k * 2));
        A.drawLightning(ctx, x, y - 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len, zs + k * 31, { width: 1.5, glow: 0.8, branches: 1 });
      }
    }
    if (hm.state === 'flying') {
      // 회전 궤적 잔상
      ctx.save();
      ctx.globalAlpha = 0.5;
      A.drawPalmOrb(ctx, x, y, 22, t, 0.8);
      ctx.restore();
    }
    A.drawHammer(ctx, x, y, hm.angle, sc, { glow: glow, t: t });
  }

  /* ── 번개 빔 ────────────────────────────────────────────── */
  function drawBeamLayer(ctx, G, W, H) {
    var A = MPTH.art, b = G.beam;
    if (!b) return;
    var k = clamp(b.t / b.life, 0, 1);
    var ox = b.nx * W, oy = b.ny * H;
    var ex = ox + b.dx * b.len * H, ey = oy + b.dy * b.len * H;
    var seed = b.seed + Math.floor(G.t * 40) * 13;
    ctx.save();
    ctx.globalAlpha = clamp(k * 2.2, 0, 1);
    A.drawLightning(ctx, ox, oy, ex, ey, seed, { width: 7.5 * (0.6 + 0.4 * k), glow: 1, branches: 3 });
    A.drawLightning(ctx, ox, oy, ex, ey, seed + 11, { width: 3.2, glow: 0.8, branches: 1, color: '#ffffff' });
    A.drawPalmOrb(ctx, ox, oy, 20, G.t, 0.95);
    A.drawPalmOrb(ctx, ex, ey, 12, G.t, 0.7);
    ctx.restore();
  }

  /* ── 충격파 ─────────────────────────────────────────────── */
  function drawShockwaves(ctx, G, W, H) {
    var A = MPTH.art;
    for (var i = 0; i < G.shockwaves.length; i++) {
      var s = G.shockwaves[i];
      var dly = s.delay || 0;
      if (s.t < dly) continue;
      var k = clamp((s.t - dly) / s.life, 0, 1);
      var x = s.nx * W, y = s.ny * H;
      var r = lerp(0.03, s.r, Math.pow(k, 0.55)) * H;
      // 푸른 원형 파동 (바닥 원근감: 세로로 납작한 타원 + 원형 링)
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.55;
      var g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.05);
      g.addColorStop(0, 'rgba(180,235,255,0.05)');
      g.addColorStop(0.7, 'rgba(80,180,255,0.22)');
      g.addColorStop(1, 'rgba(40,120,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.08, r * 0.52, 0, 0, TAU); ctx.fill();
      ctx.restore();
      A.drawRing(ctx, x, y, r, (1 - k) * 1.1, 'rgba(190,240,255,' + (1 - k).toFixed(2) + ')', 7 * (1 - k * 0.5));
      A.drawRing(ctx, x, y, r * 0.72, (1 - k) * 0.9, 'rgba(120,205,255,' + ((1 - k) * 0.8).toFixed(2) + ')', 4 * (1 - k * 0.4));
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = 'rgba(225,248,255,0.9)'; ctx.lineWidth = 3 * (1 - k * 0.5);
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.05, r * 0.5, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
  }

  /* ── 적 ─────────────────────────────────────────────────── */
  function drawEnemies(ctx, G, W, H, offY) {
    var A = MPTH.art;
    var list = G.enemies.slice().sort(function (a, b) { return a.ny - b.ny; });
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var x = e.nx * W, baseY = e.ny * H + 26 + offY;
      var sc = H * (e.scale || 0.001);
      var bob = e.flying ? Math.sin(e.age * 3.4 + e.phase) * 5 : Math.sin(e.age * 3) * 2;
      var art = e.def ? e.def.art : 'aegis';
      if (art === 'mech') A.drawMech(ctx, x, baseY + (e.flying ? -6 : bob), sc, G.t + e.phase, {});
      else if (art === 'titan') A.drawTitan(ctx, x, baseY + bob, sc, G.t + e.phase, {});
      else A.drawAegis(ctx, x, baseY + bob, sc, G.t + e.phase, { shieldHit: 0 });
      // 피격 번쩍임
      if (e.hitT > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(e.hitT * 2.4, 0, 0.42);
        var gx = x, gy = baseY - H * 0.085, gr = H * 0.075;
        var hg = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
        hg.addColorStop(0, 'rgba(235,248,255,0.95)'); hg.addColorStop(1, 'rgba(160,220,255,0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(gx, gy, gr, 0, TAU()); ctx.fill();
        ctx.restore();
      }
      // 체력바
      var barOff = e.boss ? 0.30 : (e.flying ? 0.18 : 0.235);
      if (e.hp < e.maxHp) {
        drawBar(ctx, x, baseY - H * barOff, e.boss ? W * 0.42 : W * 0.17, e.hp / e.maxHp, e.boss ? '#c07dff' : '#ff6b5f', '#ffd0a0');
      }
      if (e.boss) {
        ctx.save(); ctx.font = '700 13px Jua, Pretendard, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#f0dcff'; ctx.strokeStyle = 'rgba(16,6,26,0.85)'; ctx.lineWidth = 3;
        var label = '👑 ' + e.name + '  ' + Math.max(0, Math.ceil(e.hp)) + '/' + e.maxHp;
        ctx.strokeText(label, x, baseY - H * barOff - 9); ctx.fillText(label, x, baseY - H * barOff - 9);
        ctx.restore();
      }
    }
  }

  function drawEnemyShots(ctx, G, W, H, offY) {
    var A = MPTH.art;
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i];
      var x = s.nx * W, y = s.ny * H + offY * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(255,150,110,0.85)';
      ctx.beginPath(); ctx.arc(x, y, 6 + Math.sin(G.t * 24 + i) * 1.5, 0, TAU()); ctx.fill();
      ctx.fillStyle = 'rgba(255,235,200,0.95)';
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU()); ctx.fill();
      if (s.fromNx !== undefined) {
        ctx.strokeStyle = 'rgba(255,140,100,0.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lerp(s.fromNx, s.tx, Math.max(0, s.t / s.dur - 0.3)) * W, lerp(s.fromNy, s.ty, Math.max(0, s.t / s.dur - 0.3)) * H); ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ── FX ─────────────────────────────────────────────────── */
  function drawFxLayer(ctx, G, W, H) {
    var A = MPTH.art;
    for (var i = 0; i < G.fx.length; i++) {
      var f = G.fx[i];
      var dly = f.delay || 0;
      if (f.t < dly) continue;
      var k = clamp((f.t - dly) / f.life, 0, 1);
      var x = f.nx * W, y = f.ny * H;
      if (f.type === 'ring') {
        var r = lerp(f.r0, f.r1, k) * H;
        A.drawRing(ctx, x, y, r, 1 - k, f.color + (1 - k).toFixed(2) + ')', f.width * (1 - k * 0.5));
      } else if (f.type === 'float') {
        ctx.save();
        ctx.font = '800 ' + Math.round(clamp(W * 0.043, 15, 22)) + 'px Jua, Pretendard, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = k < 0.7 ? 1 : (1 - (k - 0.7) / 0.3);
        var fy = y - k * H * 0.05;
        ctx.strokeStyle = 'rgba(6,12,18,0.85)'; ctx.lineWidth = 4;
        ctx.strokeText(f.text, x, fy);
        ctx.fillStyle = f.color; ctx.fillText(f.text, x, fy);
        ctx.restore();
      } else if (f.type === 'bolt') {
        ctx.save(); ctx.globalAlpha = 1 - k;
        A.drawLightning(ctx, x, y, f.nx2 * W, f.ny2 * H, Math.floor(G.t * 26) + i * 7, { width: f.width || 2, glow: 0.9, branches: 1 });
        ctx.restore();
      } else if (f.type === 'skyBolt') {
        var topX = x + Math.sin(f.seed) * W * 0.12;
        ctx.save();
        ctx.globalAlpha = k < 0.75 ? 1 : (1 - (k - 0.75) / 0.25) * 1.6;
        ctx.fillStyle = 'rgba(200,238,255,' + (0.32 * (1 - k)) + ')';
        ctx.beginPath(); ctx.moveTo(topX - W * 0.1, 0); ctx.lineTo(topX + W * 0.1, 0); ctx.lineTo(x + W * 0.06, y); ctx.lineTo(x - W * 0.06, y); ctx.closePath(); ctx.fill();
        A.drawLightning(ctx, topX, -20, x, y, f.seed + Math.floor(G.t * 30), { width: 7.5, glow: 1, branches: 5 });
        A.drawLightning(ctx, topX - W * 0.14, -10, x, y, f.seed + 77 + Math.floor(G.t * 30), { width: 3.2, glow: 0.9, branches: 3 });
        A.drawPalmOrb(ctx, x, y, 34, G.t, 1);
        ctx.restore();
      } else if (f.type === 'slash') {
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#ffd9a8'; ctx.lineWidth = 4; ctx.lineCap = 'round';
        for (var c = 0; c < 3; c++) {
          ctx.beginPath();
          ctx.arc(x - f.dir * 12, y, 22 + c * 9, (f.dir > 0 ? -0.7 : Math.PI - 0.7), (f.dir > 0 ? 0.7 : Math.PI + 0.7));
          ctx.stroke();
        }
        ctx.restore();
      } else if (f.type === 'spark') {
        ctx.save(); ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(x, y, f.size * (1 - k * 0.6), 0, TAU()); ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ── 가상 손 ────────────────────────────────────────────── */
  function drawHandLayer(ctx, G, W, H) {
    var A = MPTH.art, h = G.hand, t = G.t;
    if (G.arBackdrop > 0.5) return; // 카메라 모드: 실제 손은 영상 + 손 뼈대 오버레이
    var x = h.nx * W, y = h.ny * H;
    var size = clamp(W * 0.28, 84, 126);
    var pose = h.gesture === 'lego' ? 'pinch' : (h.gesture === 'fist' ? 'fist' : (h.gesture === 'point' ? 'point' : 'open'));
    var air = clamp(G.alt, 0, 1);
    var energy = air > 0.05 ? air : (G.hammer.state === 'held' ? 0.45 : 0);

    // 공중 부양: 바닥 그림자 + 번개 오라
    if (air > 0.02) {
      var gy = MPTH.CFG.GROUND_Y * H + 12;
      ctx.save();
      ctx.globalAlpha = 0.34 * (1 - air * 0.55);
      ctx.fillStyle = '#02060c';
      ctx.beginPath(); ctx.ellipse(x, gy, size * (0.42 - air * 0.16), size * (0.11 - air * 0.04), 0, 0, TAU()); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.7 * air;
      A.drawPalmOrb(ctx, x, y - size * 0.05, size * 0.34, t, 0.85);
      for (var ai = 0; ai < 3; ai++) {
        var a0 = t * 5 + ai * 2.1, r0 = size * (0.36 + 0.05 * ai);
        var a1 = a0 + 0.9 + ai * 0.4;
        A.drawLightning(ctx, x + Math.cos(a0) * r0, y + Math.sin(a0) * r0 * 0.8 - size * 0.05, x + Math.cos(a1) * r0, y + Math.sin(a1) * r0 * 0.8 - size * 0.05, Math.floor(t * 18) + ai * 29, { width: 1.8, glow: 0.9, branches: 0 });
      }
      ctx.restore();
    }
    A.drawHand(ctx, x, y, pose, t, { size: size, energy: energy });
    if (h.gesture === 'fist' && G.hammer.state === 'held') A.drawPalmOrb(ctx, x + 2, y - 6, 15, t, 0.5);
    if (h.gesture === 'lego') A.drawRing(ctx, x - size * 0.12, y - size * 0.34, 7 + Math.sin(t * 20) * 2, 0.75, 'rgba(255,214,140,', 2);
    if (h.gesture === 'point' && G.poseThrustT > 0) {
      A.drawPalmOrb(ctx, x + size * 0.34, y - size * 0.22, 13, t, 0.9);
    }
  }

  /* ── 비행 구름 패럴랙스 ─────────────────────────────────── */
  function drawFlightClouds(ctx, G, W, H) {
    var alt = clamp(G.alt, 0, 1);
    if (alt < 0.02) return;
    var t = G.t;
    ctx.save();
    ctx.globalAlpha = 0.62 * alt;
    for (var i = 0; i < 6; i++) {
      var cx = ((i * 0.23 + t * (0.018 + i * 0.004)) % 1.3 - 0.15) * W;
      var cy = H * (0.52 + (i % 3) * 0.11 - alt * 0.06);
      var cw = W * (0.3 + (i % 2) * 0.16), ch = H * 0.032;
      ctx.fillStyle = 'rgba(150,185,220,0.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy, cw, ch, 0, 0, TAU()); ctx.fill();
      ctx.fillStyle = 'rgba(210,235,255,0.16)';
      ctx.beginPath(); ctx.ellipse(cx + cw * 0.2, cy - ch * 0.4, cw * 0.6, ch * 0.55, 0, 0, TAU()); ctx.fill();
    }
    // 하단 흐릿한 바람선
    ctx.strokeStyle = 'rgba(190,230,255,' + (0.22 * alt) + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (var s = 0; s < 5; s++) {
      var sy = H * (0.6 + s * 0.075), sx = ((t * (0.35 + s * 0.08) + s * 0.37) % 1.2 - 0.1) * W;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + W * 0.12, sy); ctx.stroke();
    }
    ctx.restore();
  }

  /* ── 💥 궁극기 「천둥 심판」 연출 ─────────────────────────
     암전 → 하늘에서 거대 청백/황금 번개 기둥 6줄 이상 직격 →
     전체 화면 초광역 폭발 충격파 + 땅 균열 + 파편 폭풍 + 배너. */
  function drawUltimateLayer(ctx, G, W, H) {
    var uc = G.ultCast;
    if (!uc) return;
    var A = MPTH.art, t = uc.t;
    var blastT = uc.blastT || 0.42;
    // 1) 발동 암전: 시작 순간 아주 짙게 → 번개 기둥과 함께 서서히 걷힌다
    var dark = t < 0.14 ? 0.82 : Math.max(0, 0.4 * (1 - (t - 0.14) / 0.9));
    if (dark > 0.01) {
      ctx.save();
      ctx.fillStyle = 'rgba(1,4,10,' + dark.toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 2) 하늘에서 쏟아지는 거대 번개 기둥 (적 위치 + 화면 전체 최소 6줄)
    for (var i = 0; i < uc.cols.length; i++) {
      var c = uc.cols[i];
      if (t < c.t0) continue;
      var age = t - c.t0;
      if (age > c.life) continue;
      var k = age / c.life;
      var x = c.nx * W, y = c.ny * H;
      var fade = k < 0.7 ? 1 : (1 - (k - 0.7) / 0.3);
      var flick = 0.78 + 0.22 * Math.sin(t * 70 + i * 2.3);
      var cw = c.width || 10;
      var topX = x + Math.sin(c.seed) * W * 0.06;
      ctx.save();
      ctx.globalAlpha = clamp(fade * flick, 0, 1);
      // 기둥 빛줄기 (위는 옅고 아래 착탄점은 하얗게)
      var grad = ctx.createLinearGradient(topX, 0, x, y);
      grad.addColorStop(0, 'rgba(255,250,220,0)');
      grad.addColorStop(0.25, 'rgba(255,240,170,0.55)');
      grad.addColorStop(0.7, 'rgba(190,238,255,0.75)');
      grad.addColorStop(1, 'rgba(255,255,255,0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX - cw * 0.5, -10); ctx.lineTo(topX + cw * 0.5, -10); ctx.lineTo(x + cw * 1.5, y); ctx.lineTo(x - cw * 1.5, y); ctx.closePath(); ctx.fill();
      // 굵은 청백 번개 + 황금 번개 + 흰 심선
      var sd = c.seed + Math.floor(t * 34) * 17;
      A.drawLightning(ctx, topX, -24, x, y, sd, { width: cw * 1.25, glow: 1, branches: 5 });
      A.drawLightning(ctx, topX - W * 0.07, -16, x, y, sd + 91, { width: cw * 0.55, glow: 0.9, branches: 3, color: '#ffe9a0' });
      A.drawLightning(ctx, topX + W * 0.08, -16, x, y, sd + 173, { width: cw * 0.45, glow: 0.85, branches: 2, color: '#ffffff' });
      // 착탄점 대폭발 오브
      A.drawPalmOrb(ctx, x, y, 40 + 12 * Math.sin(t * 40 + i), t, 1);
      ctx.restore();
      if (age < 0.3) A.drawRing(ctx, x, y, lerp(H * 0.02, H * 0.16, age / 0.3), 1 - age / 0.3, 'rgba(255,240,180,' + (1 - age / 0.3).toFixed(2) + ')', 7 * (1 - age / 0.3 * 0.5));
    }
    // 3) 초광역 대폭발: 전체 화면 확산 섬광 + 거대 충격파 링 + 착탄점 균열 아크
    if (t >= blastT) {
      var bt = t - blastT;
      var bk = clamp(bt / 0.55, 0, 1);
      var cx = (uc.cx !== undefined ? uc.cx : 0.5) * W, cy = (uc.cy !== undefined ? uc.cy : 0.56) * H;
      ctx.save();
      ctx.globalAlpha = (1 - bk) * 0.85;
      var g = ctx.createRadialGradient(cx, cy, H * 0.02, cx, cy, H * (0.25 + bk * 0.9));
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(255,236,160,0.7)');
      g.addColorStop(0.7, 'rgba(120,205,255,0.35)');
      g.addColorStop(1, 'rgba(40,110,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, H * (0.25 + bk * 0.9), 0, TAU()); ctx.fill();
      ctx.restore();
      var r1 = lerp(H * 0.05, H * 0.95, Math.pow(bk, 0.55));
      A.drawRing(ctx, cx, cy, r1, (1 - bk) * 1.2, 'rgba(255,244,190,' + (1 - bk).toFixed(2) + ')', 14 * (1 - bk * 0.6));
      A.drawRing(ctx, cx, cy, r1 * 0.78, 1 - bk, 'rgba(170,235,255,' + ((1 - bk) * 0.9).toFixed(2) + ')', 8 * (1 - bk * 0.5));
      // 화면을 가로지르는 잔류 번개 아크
      if (bt < 0.5) {
        var arcs = 4;
        for (var b = 0; b < arcs; b++) {
          var ang = b * (TAU() / arcs) + 0.5 + bt * 0.6;
          var len = H * (0.34 + 0.18 * (b % 2));
          A.drawLightning(ctx, cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len * 0.7, uc.seed + b * 41 + Math.floor(t * 30), { width: 3.2, glow: 0.85, branches: 2, color: '#fff2b8' });
        }
      }
    }
    // 4) 발동 배너 「천둥 심판」
    if (t < 1.15) {
      var ba = t < 0.7 ? 1 : (1 - (t - 0.7) / 0.45);
      ctx.save();
      ctx.globalAlpha = clamp(ba, 0, 1);
      var fs = Math.round(clamp(W * 0.115, 34, 60) * (1 + Math.max(0, 0.25 - t) * 1.1));
      ctx.font = '800 ' + fs + 'px Jua, Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var ty = H * 0.36;
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8,12,24,0.9)';
      ctx.strokeText('💥 천둥 심판', W / 2, ty);
      ctx.fillStyle = '#fff3bf';
      ctx.fillText('💥 천둥 심판', W / 2, ty);
      ctx.font = '800 ' + Math.round(fs * 0.32) + 'px Jua, Pretendard, sans-serif';
      ctx.strokeText('THUNDER JUDGMENT!', W / 2, ty + fs * 0.72);
      ctx.fillStyle = '#bfeeff';
      ctx.fillText('THUNDER JUDGMENT!', W / 2, ty + fs * 0.72);
      ctx.restore();
    }
  }

  /* ── 메인 렌더 ──────────────────────────────────────────── */
  function render(ctx, G, W, H, dpr) {
    if (!ctx) return;
    dpr = dpr || 1;
    if (dpr !== lastDpr) { lastDpr = dpr; }
    W = W || G.W; H = H || G.H;
    var A = MPTH.art, t = G.t;
    var info = { backdrop: false, cam: G.arBackdrop > 0.5 };
    G._renderInfo = info;
    ctx.clearRect(0, 0, W, H);

    var vis = 1 - G.arBackdrop;
    if (vis > 0.01) {
      info.backdrop = true;
      ctx.save();
      ctx.globalAlpha = vis;
      A.drawBackdropThunder(ctx, W, H, t, {
        flash: G.flash,
        skyBolt: (Math.sin(t * 0.9) > 0.985) ? { x: 0.3 + 0.4 * Math.abs(Math.sin(t * 0.37)), y: 0.36, a: 0.55 } : null
      });
      ctx.restore();
    }

    // 비행 시 지면이 살짝 가라앉는 패럴랙스
    var offY = G.alt * H * 0.05;
    var layer, i;

    drawCracksLayer(ctx, G, W, H, offY);
    for (layer = 0; layer <= 1; layer++) {
      for (i = 0; i < PROPS.length; i++) if (PROPS[i].layer === layer) drawProp(ctx, PROPS[i], G, W, H, dpr, offY);
    }

    drawEnemies(ctx, G, W, H, offY);
    drawEnemyShots(ctx, G, W, H, offY);
    drawShockwaves(ctx, G, W, H);
    drawHammerLayer(ctx, G, W, H);
    drawBeamLayer(ctx, G, W, H);
    drawFxLayer(ctx, G, W, H);

    for (i = 0; i < PROPS.length; i++) if (PROPS[i].layer === 2) drawProp(ctx, PROPS[i], G, W, H, dpr, offY);

    if (G.started) {
      drawHandLayer(ctx, G, W, H);
      drawFlightClouds(ctx, G, W, H);
    }

    // 궁극기 「천둥 심판」: 암전 · 거대 번개 기둥 · 초광역 폭발 (씬 위에 그린다)
    drawUltimateLayer(ctx, G, W, H);

    // 오버레이
    if (G.flash > 0.01) {
      ctx.save();
      ctx.fillStyle = 'rgba(215,240,255,' + clamp(G.flash * 0.62, 0, 0.8) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (G.arBackdrop > 0.5) {
      ctx.save();
      ctx.globalAlpha = G.arBackdrop;
      var gt = ctx.createLinearGradient(0, 0, 0, 110);
      gt.addColorStop(0, 'rgba(2,6,12,0.55)'); gt.addColorStop(1, 'rgba(2,6,12,0)');
      ctx.fillStyle = gt; ctx.fillRect(0, 0, W, 110);
      var gb = ctx.createLinearGradient(0, H - 170, 0, H);
      gb.addColorStop(0, 'rgba(2,6,12,0)'); gb.addColorStop(1, 'rgba(2,6,12,0.6)');
      ctx.fillStyle = gb; ctx.fillRect(0, H - 170, W, 170);
      ctx.restore();
    } else {
      ctx.save();
      var gv = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.34, W / 2, H * 0.5, Math.max(W, H) * 0.75);
      gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = gv; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (G.hurtT > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(G.hurtT / 0.6, 0, 1);
      var gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, 'rgba(255,40,40,0)'); gr.addColorStop(1, 'rgba(255,40,40,0.48)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  MPTH.render = render;
  MPTH.renderResetSprites = resetSprites;
  MPTH.renderInfo = { get sprites() { return spriteCache.size; } };
  MPTH.PROPS = PROPS;
})(typeof window !== 'undefined' ? window : globalThis);
