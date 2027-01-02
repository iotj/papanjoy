/* ============================================================================
   썬더 해머 AR — 캔버스 렌더러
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
    // v4: 부드러운 접지 그림자 (사전 베이크 스프라이트 · 오프라인 숲에서만 · 카메라 AR 배경은 건드리지 않음)
    if (A.drawSoftShadow && G.arBackdrop < 0.5) {
      var shw = p.size * H * (p.type === 'pine' ? 0.5 : (p.type === 'boulder' ? 1.0 : 0.85));
      A.drawSoftShadow(ctx, x, baseY + (p.type === 'pine' ? 2 : 1), shw, shw * 0.24, p.type === 'pine' ? 0.42 : 0.55);
    }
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

  /* ── 무기 (오른손 썬더 해머 · 왼손 스톰 액스) ───────────────── */
  function weaponDefaultScale(G, w) {
    var F = (w.type === 'axe') ? MPTH.CFG.AXE_FIT : MPTH.CFG.HAMMER_FIT;
    return F.DEFAULT_SCALE_FRAC * G.H;
  }
  function drawWeaponLayer(ctx, G, W, H) {
    var A = MPTH.art, t = G.t;
    var list = G.weapons || (G.hammer ? [G.hammer] : []);
    for (var wi = 0; wi < list.length; wi++) {
      var hm = list[wi];
      if (!hm || hm.state === 'hidden') continue;
      var x = hm.nx * W, y = hm.ny * H;
      // v3: 실측 손맞춤 크기 (AR 카메라는 손바닥 실측, 오프라인은 기본 비율) + 비행 고도에 따른 원근 확대
      var sc = (hm.fit && hm.fit.scale) || weaponDefaultScale(G, hm);
      sc *= 1 + 0.10 * clamp(G.alt || 0, 0, 1);
      // v4: 모션 블러 — 빠르게 휘두르거나 돌린 무기의 잔상 스미어 궤적 (머리 + 그립 두 줄기)
      if (hm.smear && hm.smear.length > 1) {
        var sm = hm.smear, mvTotal = 0;
        for (var si = 1; si < sm.length; si++) mvTotal += Math.abs(sm[si].nx - sm[si - 1].nx) * W + Math.abs(sm[si].ny - sm[si - 1].ny) * H;
        if (mvTotal > 5) {
          for (var pass = 0; pass < 2; pass++) {
            var offR = pass === 0 ? (hm.type === 'axe' ? 46 : 44) * sc : 0;
            ctx.save();
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (var sj = 0; sj < sm.length - 1; sj++) {
              var s0 = sm[sj], s1 = sm[sj + 1];
              var ax = s0.nx * W + Math.sin(s0.angle) * offR, ay = s0.ny * H - Math.cos(s0.angle) * offR;
              var bx = s1.nx * W + Math.sin(s1.angle) * offR, by = s1.ny * H - Math.cos(s1.angle) * offR;
              var al = (1 - sj / sm.length) * (pass === 0 ? 0.42 : 0.22);
              ctx.strokeStyle = hm.type === 'axe' ? 'rgba(150,250,235,' + al.toFixed(2) + ')' : 'rgba(160,228,255,' + al.toFixed(2) + ')';
              ctx.lineWidth = (pass === 0 ? 13 : 7) * (1 - sj / sm.length) + 1.5;
              ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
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
      // v3: 저장된 번개(storedCharge) 룬 오라 — 저장량에 비례해 밝게 타오른다
      var chg = clamp((hm.storedCharge || 0) / MPTH.CFG.CHARGE_MAX, 0, 1);
      if (chg > 0.01) glow = Math.min(1.6, glow + 0.55 * chg);

      if (hm.state === 'planted') {
        A.drawCracks(ctx, x, y + 14 * sc, sc * 1.5, t);
        var zs = Math.floor(t * 12) * 13 + 5;
        for (var k = 0; k < 2; k++) {
          var ang = -Math.PI * 0.5 + (k === 0 ? -0.85 : 0.85) + Math.sin(t * 6 + k) * 0.25;
          var len = H * (0.035 + 0.015 * Math.sin(t * 9 + k * 2));
          A.drawLightning(ctx, x, y - 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len, zs + k * 31, { width: 1.5, glow: 0.8, branches: 1 });
        }
      }
      if (hm.state === 'flying') {
        ctx.save();
        ctx.globalAlpha = 0.5;
        A.drawPalmOrb(ctx, x, y, 22, t, 0.8);
        ctx.restore();
      }
      if (chg > 0.01) {
        // 무기 머리 위치에 저장 룬 오라 + 회전하는 전기 아크
        var a = hm.angle || 0;
        var hx = x + Math.sin(a) * 41 * sc, hy = y - Math.cos(a) * 41 * sc;
        ctx.save();
        ctx.globalAlpha = clamp(0.32 + 0.5 * chg + (hm.charging ? 0.15 * Math.sin(t * 22) : 0), 0, 1);
        A.drawPalmOrb(ctx, hx, hy, (20 + 46 * chg) * (0.7 + 0.3 * sc / Math.max(1, weaponDefaultScale(G, hm))), t, 0.55 + 0.45 * chg);
        A.drawRing(ctx, hx, hy, (16 + 26 * chg), 0.55 + 0.35 * chg, hm.type === 'axe' ? 'rgba(120,245,230,' : 'rgba(160,232,255,', 2.6 + 2.2 * chg);
        ctx.restore();
        if (chg > 0.35) {
          var arcs = chg > 0.85 ? 4 : 2;
          for (var ai = 0; ai < arcs; ai++) {
            var a0 = t * (4 + 3 * chg) + ai * (TAU() / arcs);
            var r0 = 22 + 34 * chg;
            ctx.save();
            ctx.globalAlpha = 0.5 + 0.35 * chg;
            A.drawLightning(ctx, hx + Math.cos(a0) * r0, hy + Math.sin(a0) * r0 * 0.85, hx + Math.cos(a0 + 1.1) * r0, hy + Math.sin(a0 + 1.1) * r0 * 0.85, Math.floor(t * 24) + ai * 37, { width: 1.6 + 1.4 * chg, glow: 0.9, branches: 0, color: hm.type === 'axe' ? '#9ffcf0' : '#a9e8ff' });
            ctx.restore();
          }
        }
      }
      if (hm.type === 'axe') A.drawStormAxe(ctx, x, y, hm.angle, sc, { glow: glow, t: t });
      else A.drawHammer(ctx, x, y, hm.angle, sc, { glow: glow, t: t });
    }
  }

  /* ── v4: 번개 빔 잔광(모션 블러) — 빔이 사라진 뒤 남는 여운 ─────────── */
  function drawBeamGlowLayer(ctx, G, W, H) {
    var gl = G.beamGlows;
    if (!gl || !gl.length) return;
    for (var i = 0; i < gl.length; i++) {
      var b = gl[i];
      var k = clamp(b.t / b.life, 0, 1);
      var a = Math.pow(1 - k, 1.6);
      var ox = b.nx * W, oy = b.ny * H;
      var ex = ox + b.dx * b.len * H, ey = oy + b.dy * b.len * H;
      var charged = b.kind === 'charged';
      var q = charged ? clamp(b.q || 0, 0, 1) : 0;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = a;
      ctx.strokeStyle = charged ? 'rgba(255,236,160,0.30)' : 'rgba(120,200,255,0.26)';
      ctx.lineWidth = (charged ? 26 + 22 * q : 20) * (1 - k * 0.5);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,246,255,0.34)';
      ctx.lineWidth = (charged ? 10 + 12 * q : 8) * (1 - k * 0.4);
      ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.restore();
    }
  }

  /* ── 번개 빔 (일반 빔 + v3 저장 번개 폭발 빔, 동시 발사 지원) ── */
  function drawBeamLayer(ctx, G, W, H) {
    var A = MPTH.art;
    var list = (G.beams && G.beams.length) ? G.beams : (G.beam ? [G.beam] : []);
    for (var bi = 0; bi < list.length; bi++) {
      var b = list[bi];
      if (!b) continue;
      var k = clamp(b.t / b.life, 0, 1);
      var ox = b.nx * W, oy = b.ny * H;
      var ex = ox + b.dx * b.len * H, ey = oy + b.dy * b.len * H;
      var seed = b.seed + Math.floor(G.t * 40) * 13;
      var charged = b.kind === 'charged';
      var q = charged ? clamp(b.q || 0, 0, 1) : 0;
      var wMul = charged ? (0.7 + 1.3 * q) : 1;
      ctx.save();
      ctx.globalAlpha = clamp(k * 2.2, 0, 1);
      A.drawLightning(ctx, ox, oy, ex, ey, seed, { width: 7.5 * wMul * (0.6 + 0.4 * k), glow: 1, branches: charged ? 3 + Math.round(3 * q) : 3 });
      A.drawLightning(ctx, ox, oy, ex, ey, seed + 11, { width: (charged ? 3.2 + 4.5 * q : 3.2), glow: 0.8, branches: charged ? 2 : 1, color: '#ffffff' });
      if (charged) {
        // 저장 번개 폭발: 황금빛 보조 번개 + 굵은 코어 + 착탄 오브
        A.drawLightning(ctx, ox, oy, ex, ey, seed + 57, { width: 2.2 + 3.6 * q, glow: 0.85, branches: 2, color: '#fff2b8' });
        A.drawPalmOrb(ctx, ex, ey, 14 + 34 * q, G.t, 0.8 + 0.2 * q);
      }
      A.drawPalmOrb(ctx, ox, oy, 20 + 14 * q, G.t, 0.95);
      A.drawPalmOrb(ctx, ex, ey, 12 + 10 * q, G.t, 0.7);
      ctx.restore();
    }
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

  /* ── v4: 가장자리 위협 표시 (사방 스폰 예고 — 화면 밖 기습 없음) ──────────
     사방 가장자리에서 적이 나타나는 순간, 그 지점에 크리스프 셰브론(잉크 외곽+네온)과
     펄스 링을 그려 어느 방향에서 오는지 미리 보여 준다. */
  function drawThreatLayer(ctx, G, W, H) {
    if (!G.threats || !G.threats.length) return;
    for (var i = 0; i < G.threats.length; i++) {
      var th = G.threats[i];
      var k = clamp(th.t / th.life, 0, 1);
      var a = k < 0.14 ? (k / 0.14) : (k > 0.7 ? (1 - (k - 0.7) / 0.3) : 1);
      var x = th.nx * W, y = th.ny * H;
      var dx = (G.hand.nx - th.nx) * W, dy = (G.hand.ny - th.ny) * H;
      if (Math.abs(dx) + Math.abs(dy) < 1) continue;
      var ang = Math.atan2(dy, dx);
      var pulse = 0.72 + 0.28 * Math.sin(G.t * 16 + th.seed * 0.7);
      var col = th.boss ? 'rgba(255,214,120,' : 'rgba(120,235,255,';
      var col2 = th.boss ? 'rgba(196,130,255,' : 'rgba(255,120,110,';
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = clamp(a * pulse, 0, 1);
      // 위협 지점 펄스 링 (잉크 외곽 + 네온 링)
      ctx.strokeStyle = 'rgba(4,8,14,0.85)'; ctx.lineWidth = 6.4;
      ctx.beginPath(); ctx.arc(0, 0, 21 + 5 * pulse, 0, TAU()); ctx.stroke();
      ctx.strokeStyle = col + '0.95)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 21 + 5 * pulse, 0, TAU()); ctx.stroke();
      // 플레이어 쪽으로 파고드는 셰브론 3겹
      ctx.rotate(ang);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var c = 0; c < 3; c++) {
        var off = 8 + c * 9 + ((G.t * 46 + c * 7) % 12);
        var cs = 11 - c * 2.2;
        ctx.beginPath();
        ctx.moveTo(off - cs * 0.5, -cs); ctx.lineTo(off + cs * 0.55, 0); ctx.lineTo(off - cs * 0.5, cs);
        ctx.strokeStyle = 'rgba(4,8,14,0.9)'; ctx.lineWidth = 7; ctx.stroke();
        ctx.strokeStyle = (c % 2 ? col2 : col) + '0.95)'; ctx.lineWidth = 3.2; ctx.stroke();
      }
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
      } else if (f.type === 'chargeBolt') {
        // v3: 하늘에서 무기 머리로 내리꽂히는 번개 줄기 (저장 연출)
        var cq = clamp(f.q || 0, 0, 1);
        var ctop = x + Math.sin(f.seed) * W * 0.1;
        ctx.save();
        ctx.globalAlpha = clamp(1 - k * 0.85, 0, 1);
        var cg = ctx.createLinearGradient(ctop, 0, x, y);
        cg.addColorStop(0, 'rgba(190,238,255,0)');
        cg.addColorStop(0.45, 'rgba(190,238,255,' + (0.3 + 0.4 * cq).toFixed(2) + ')');
        cg.addColorStop(1, 'rgba(255,255,255,0.92)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.moveTo(ctop - 3, 0); ctx.lineTo(ctop + 3, 0); ctx.lineTo(x + 7 + 8 * cq, y); ctx.lineTo(x - 7 - 8 * cq, y); ctx.closePath(); ctx.fill();
        A.drawLightning(ctx, ctop, -10, x, y, f.seed + Math.floor(G.t * 40) * 7, { width: 3.2 + 5 * cq, glow: 1, branches: 2 + Math.round(2 * cq), color: f.w === 'axe' ? '#a8fff4' : '#a9e8ff' });
        A.drawPalmOrb(ctx, x, y, 14 + 22 * cq, G.t, 0.9);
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
      } else if (f.type === 'shard') {
        // v4: 날아가는 부서진 파편 (잉크 외곽선 + 컬러)
        ctx.save();
        ctx.globalAlpha = clamp(1 - k * k, 0, 1);
        ctx.translate(x, y); ctx.rotate(f.rot || 0);
        var sz = f.size * (1 - k * 0.35);
        ctx.beginPath();
        ctx.moveTo(-sz, -sz * 0.5); ctx.lineTo(sz * 0.9, -sz * 0.15); ctx.lineTo(sz * 0.2, sz * 0.75); ctx.lineTo(-sz * 0.7, sz * 0.45);
        ctx.closePath();
        ctx.fillStyle = f.color; ctx.fill();
        ctx.strokeStyle = 'rgba(4,8,14,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      } else if (f.type === 'arc') {
        // v4: 짧은 잔류 전기 아크
        ctx.save();
        ctx.globalAlpha = clamp(1 - k, 0, 1);
        A.drawLightning(ctx, x, y, f.nx2 * W, f.ny2 * H, f.seed + Math.floor(G.t * 36) * 5, { width: 2.1, glow: 0.75, branches: 1, color: f.color || '#a9e8ff' });
        ctx.restore();
      } else if (f.type === 'dust') {
        // v4: 은은한 먼지 연기
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.fillStyle = f.color + (0.75 * (1 - k)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(x, y, f.r * H * (0.7 + k * 1.1), 0, TAU()); ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ── 가상 손 (오프라인 전용 — 실제 카메라 AR 에서는 절대 그리지 않는다) ── */
  function drawHandLayer(ctx, G, W, H) {
    var A = MPTH.art, h = G.hand, t = G.t;
    // v3: 카메라 AR · 실제 손 감지 중에는 가짜/카툰 손을 완전히 숨긴다 → 실제 손만 보인다
    if (G.fakeHandHidden || G.camMode === 1 || G.arBackdrop > 0.5) return false;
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
    return true;
  }

  /* ── v3: 🌀 회전 비행 소용돌이 + 쌍둥이 충격파 섬광 ─────────── */
  function drawSpinVortex(ctx, G, W, H) {
    var A = MPTH.art, t = G.t;
    var burst = Math.max(G.spinFlyT || 0, G.hammer.spinFlyT || 0, G.axe.spinFlyT || 0);
    if (burst <= 0.01) return;
    var a = clamp(burst / 0.7, 0, 1);
    var hands = [G.hand, G.handL];
    for (var hi = 0; hi < hands.length; hi++) {
      var hd = hands[hi];
      if (!hd || !hd.active) continue;
      var x = hd.nx * W, y = hd.ny * H;
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      for (var r = 0; r < 3; r++) {
        var rr = H * (0.07 + r * 0.035);
        ctx.strokeStyle = 'rgba(160,232,255,' + (0.5 - r * 0.12) + ')';
        ctx.lineWidth = 3.5 - r;
        ctx.lineCap = 'round';
        var a0 = t * 11 + r * 1.7;
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.72, 0, a0, a0 + 1.5); ctx.stroke();
      }
      A.drawPalmOrb(ctx, x, y, 26, t, 0.8);
      ctx.restore();
    }
  }
  function drawDualSlamLayer(ctx, G, W, H) {
    if (!(G.dualSlamT > 0.01)) return;
    var A = MPTH.art, t = G.t;
    var a = clamp(G.dualSlamT / 0.9, 0, 1);
    var sx = (G._lastSlam ? G._lastSlam.nx : 0.5) * W, sy = (G._lastSlam ? G._lastSlam.ny : 0.62) * H;
    ctx.save();
    ctx.globalAlpha = a * 0.7;
    var g = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.42 * (1.2 - a * 0.5));
    g.addColorStop(0, 'rgba(255,246,200,0.85)');
    g.addColorStop(0.4, 'rgba(140,240,255,0.45)');
    g.addColorStop(1, 'rgba(40,120,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.42 * (1.2 - a * 0.5), 0, TAU()); ctx.fill();
    ctx.restore();
    // 번개 아크 6방향
    ctx.save();
    ctx.globalAlpha = a;
    for (var i = 0; i < 6; i++) {
      var ang = i * (TAU() / 6) + t * 0.8;
      var len = H * 0.22 * (1.1 - a * 0.4);
      A.drawLightning(ctx, sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len * 0.7, Math.floor(t * 30) + i * 23, { width: 2.8, glow: 0.9, branches: 1, color: i % 2 ? '#fff2b8' : '#a8ecff' });
    }
    ctx.restore();
    if (a > 0.3) {
      ctx.save();
      ctx.globalAlpha = clamp((a - 0.3) * 2.2, 0, 1);
      var fs = Math.round(clamp(W * 0.075, 24, 40));
      ctx.font = '800 ' + fs + 'px Jua, Pretendard, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,12,24,0.9)';
      ctx.strokeText('⚡ 쌍둥이 충격파! ⚡', W / 2, H * 0.3);
      ctx.fillStyle = '#fff3bf';
      ctx.fillText('⚡ 쌍둥이 충격파! ⚡', W / 2, H * 0.3);
      ctx.restore();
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
    // v3: 회전 비행 · 고속 상승 속도선
    var spd = clamp((G.spinFlyT || 0) / 0.7 + (alt > 0.5 ? 0.45 : 0), 0, 1);
    if (spd > 0.05) {
      ctx.strokeStyle = 'rgba(215,245,255,' + (0.4 * spd * alt) + ')';
      ctx.lineWidth = 2.4;
      for (var q = 0; q < 9; q++) {
        var qy = ((q * 0.117 + t * (0.9 + q * 0.05)) % 1.2 - 0.1) * H;
        var qx = ((q * 0.37 + 0.11) % 1) * W;
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + W * 0.05, qy - H * 0.09); ctx.stroke();
      }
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
    drawThreatLayer(ctx, G, W, H);
    drawShockwaves(ctx, G, W, H);
    drawWeaponLayer(ctx, G, W, H);
    drawBeamGlowLayer(ctx, G, W, H);
    drawBeamLayer(ctx, G, W, H);
    drawFxLayer(ctx, G, W, H);
    drawSpinVortex(ctx, G, W, H);
    drawDualSlamLayer(ctx, G, W, H);

    for (i = 0; i < PROPS.length; i++) if (PROPS[i].layer === 2) drawProp(ctx, PROPS[i], G, W, H, dpr, offY);

    if (G.started) {
      // v3: 가짜 손은 오프라인에서만 · 카메라 AR/실제 손 추적 중에는 그리지 않는다
      info.fakeHandDrawn = !!drawHandLayer(ctx, G, W, H);
      drawFlightClouds(ctx, G, W, H);
    } else {
      info.fakeHandDrawn = false;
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
      // v4: 오프라인 전용 컬러 그레이드(쿨 섀도 → 웜 하이라이트) — 카메라 AR 모드에서는 그리지 않는다
      ctx.save();
      var cg = ctx.createLinearGradient(0, 0, 0, H);
      cg.addColorStop(0, 'rgba(44,116,196,0.10)');
      cg.addColorStop(0.45, 'rgba(20,60,120,0)');
      cg.addColorStop(0.8, 'rgba(255,168,88,0.05)');
      cg.addColorStop(1, 'rgba(8,18,36,0.14)');
      ctx.fillStyle = cg; ctx.fillRect(0, 0, W, H);
      ctx.restore();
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
