/* ============================================================================
   리얼 핸드 AR 배틀 — 캔버스 렌더러
   - 카메라 AR 모드(arBackdrop→1)에서는 매 프레임 clearRect 후 배경(하늘/땅)을
     건너뛰어 라이브 카메라 영상이 나무·바위·해머·공룡 뒤로 그대로 비친다.
   - 오프라인(미니앱)에서는 폭풍우 소나무 숲 / 공룡섬 해질녘 배경을 직접 그린다.
   ========================================================================== */
(function (root) {
  'use strict';
  var RHAB = root.RHAB = root.RHAB || {};

  var spriteCache = new Map();
  var lastDpr = 0;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function TAU() { return Math.PI * 2; }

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

  function drawProp(ctx, p, G, W, H, dpr) {
    var A = RHAB.art;
    var x = p.nx * W, baseY = p.ny * H;
    if (p.shake > 0) x += Math.sin(G.t * 55) * 4 * p.shake;
    var key, w, h, ax, ay, drawFn;
    if (p.type === 'pine') {
      var ph = p.size * H;
      w = ph * 0.88; h = ph * 1.06; ax = w * 0.5; ay = ph * 1.02;
      key = 'pine|' + p.seed + '|' + Math.round(ph) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawPine(c, x0, y0, ph, p.seed, { sway: 0 }); };
    } else if (p.type === 'palm') {
      var hh = p.size * H;
      w = hh * 1.05; h = hh * 1.16; ax = w * 0.5; ay = hh * 1.1;
      key = 'palm|' + p.seed + '|' + Math.round(hh) + '|' + dpr;
      drawFn = function (c, x0, y0) { A.drawPalm(c, x0, y0, hh, p.seed, { sway: 0 }); };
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
    ctx.fillStyle = 'rgba(6,10,14,0.72)';
    ctx.fillRect(x - w / 2 - 1.5, y - 1.5, w + 3, 8);
    ctx.fillStyle = colA; ctx.fillRect(x - w / 2, y, w * clamp(pct, 0, 1), 5);
    if (colB) { ctx.fillStyle = colB; ctx.fillRect(x - w / 2, y, w * clamp(pct, 0, 1), 2); }
    ctx.restore();
  }

  /* ── 해머 ───────────────────────────────────────────────── */
  function drawHammerLayer(ctx, G, W, H) {
    var A = RHAB.art, hm = G.hammer, t = G.t;
    if (hm.state === 'hidden') return;
    if (G.ultPending) return; // 두 손으로 번개를 모으는 동안 해머는 잠시 숨김
    var x = hm.nx * W, y = hm.ny * H;
    var sc = H * 0.00122;
    // 궤적 번개(소환/비행/회수)
    if (hm.trail && hm.trail.length > 1) {
      var pts = [];
      for (var i = 0; i < hm.trail.length; i++) pts.push({ x: hm.trail[i].nx * W, y: hm.trail[i].ny * H });
      A.drawBolt(ctx, pts, { width: 3, glow: 0.9 });
      A.drawBolt(ctx, A.boltPoints(pts[0].x, pts[0].y, pts[pts.length - 1].x, pts[pts.length - 1].y, Math.floor(t * 30) + 7, 14, 3), { width: 1.4, glow: 0.5 });
    }
    var glow = 0.75;
    if (hm.state === 'summon') glow = 1;
    else if (hm.state === 'planted') glow = 0.8 + 0.2 * Math.sin(t * 10);
    else if (hm.state === 'flying' || hm.state === 'returning') glow = 0.95;

    if (hm.state === 'planted') {
      // 박힌 자리의 지면 균열 + 잔류 번개
      A.drawCracks(ctx, x, y + 14 * sc, sc * 1.6, t);
      var zs = Math.floor(t * 12) * 13 + 5;
      for (var k = 0; k < 2; k++) {
        var ang = -Math.PI * 0.5 + (k === 0 ? -0.75 : 0.75) + Math.sin(t * 6 + k) * 0.25;
        var len = H * (0.045 + 0.02 * Math.sin(t * 9 + k * 2));
        A.drawLightning(ctx, x, y - 4, x + Math.cos(ang) * len, y + Math.sin(ang) * len, zs + k * 31, { width: 1.8, glow: 0.85, branches: 1 });
      }
    }
    A.drawHammer(ctx, x, y, hm.angle, sc, { glow: glow, t: t });
  }

  /* ── 가상 손 ────────────────────────────────────────────── */
  function drawHandLayer(ctx, G, W, H) {
    var A = RHAB.art, h = G.hand, t = G.t;
    var x = h.nx * W, y = h.ny * H;
    var size = clamp(W * 0.29, 86, 128);
    if (G.arBackdrop > 0.5) {
      // 카메라 모드: 실제 손은 카메라 영상 + 손 뼈대 오버레이로 보여준다 (손 위에 번개·기운 없음)
      return;
    }
    if (h.gesture === 'ult') {
      // 두 손을 모아 구체를 만드는 궁극기 자세
      var k = G.ultPending ? 1 - clamp(G.ultPending.t / RHAB.CFG.ULT_DELAY, 0, 1) : 0.9;
      var gap = lerp(64, 30, k);
      A.drawHand(ctx, x - gap, y + 8, 'cupped', t, { size: size });
      A.drawHand(ctx, x + gap, y + 8, 'cupped', t, { size: size, mirror: true });
      A.drawPalmOrb(ctx, x, y - 4, 18 + 26 * k, t, 1);
      var seedU = Math.floor(t * 26) * 7 + 3;
      for (var i = 0; i < 4; i++) {
        var a = i * 1.57 + t * 3;
        A.drawLightning(ctx, x + Math.cos(a) * gap * 0.9, y + 4 + Math.sin(a) * 20, x, y - 4, seedU + i * 41, { width: 1.6, glow: 0.9, branches: 0 });
      }
      return;
    }
    // 펼친 손(open)은 아무런 번개·기운 없이 편안한 손 모양만 그린다.
    // 공룡시대 🧑 기본 사람은 갑옷 없는 캐주얼 소매 손.
    A.drawHand(ctx, x, y, h.gesture, t, { size: size, sleeve: G.mode === 'dino' && G.hero === 'human' });
    if (h.gesture === 'fist' && G.hammer.state === 'held') {
      A.drawPalmOrb(ctx, x + 2, y - 6, 16, t, 0.55);
    }
    if (h.gesture === 'pinch') {
      // 집기/먹이 던지기 반짝임
      A.drawRing(ctx, x - size * 0.12, y - size * 0.34, 7 + Math.sin(t * 20) * 2, 0.75, 'rgba(255,214,140,', 2);
    }
  }

  /* ── 엔티티 ─────────────────────────────────────────────── */
  function drawEnemies(ctx, G, W, H) {
    var A = RHAB.art;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      var x = e.nx * W, baseY = e.ny * H + 26;
      var sc = H * (e.scale || (e.type === 'guard' ? 0.00108 : 0.00112));
      var bob = e.type === 'mech' ? 0 : Math.sin(e.age * 3) * 2;
      if (e.type === 'guard') A.drawAegis(ctx, x, baseY + bob, sc, G.t + e.phase, { shieldHit: e.shieldHit });
      else if (e.type === 'mech') A.drawMech(ctx, x, baseY, sc, G.t + e.phase, {});
      else if (e.type === 'titan') A.drawTitan(ctx, x, baseY + bob, sc, G.t + e.phase, {});
      else if (e.type === 'trex') A.drawTRex(ctx, x, baseY, sc, G.t + e.phase, { flip: G.hand.nx < e.nx ? -1 : 1, jaw: e.ny >= (e.lineY || 0.53) - 0.02 ? 0.3 + 0.12 * Math.sin(G.t * 5) : 0.14 });
      else if (e.type === 'custom' && e.spec) A.drawCustomVillain(ctx, x, baseY, sc, G.t + e.phase, e.spec);
      else A.drawAegis(ctx, x, baseY + bob, sc, G.t + e.phase, { shieldHit: e.shieldHit });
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
      // 체력바 (+ 내 악당 이름 · 보스 표식)
      var barOff = e.type === 'trex' ? 0.30 : (e.type === 'guard' ? 0.235 : 0.25);
      if (e.hp < e.maxHp) {
        drawBar(ctx, x, baseY - H * barOff, W * 0.17, e.hp / e.maxHp, e.type === 'custom' ? '#d58cff' : '#ff6b5f', '#ffd0a0');
      }
      if (e.type === 'custom' && e.name) {
        ctx.save(); ctx.font = '700 12px Jua, Pretendard, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#f0dcff'; ctx.strokeStyle = 'rgba(16,6,26,0.85)'; ctx.lineWidth = 3;
        ctx.strokeText((e.boss ? '👑 ' : '😈 ') + e.name, x, baseY - H * barOff - 9);
        ctx.fillText((e.boss ? '👑 ' : '😈 ') + e.name, x, baseY - H * barOff - 9);
        ctx.restore();
      }
    }
  }

  function drawDinos(ctx, G, W, H) {
    var A = RHAB.art;
    // 아래쪽(가까운) 공룡부터 그리도록 ny 내림차순 정렬
    var list = G.dinos.slice().sort(function (a, b) { return b.ny - a.ny; });
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var x = d.nx * W, baseY = d.ny * H + 20;
      var flip = d.species === 'trike' ? (d.dir || 1) : (G.hand.nx < d.nx ? -1 : 1);
      var rm = 0;
      if (d.species === 'trike') {
        var S = H * 0.30;
        A.drawTrike(ctx, x, baseY, S, G.t + d.phase, { flip: flip, head: Math.sin(G.t * 0.9 + d.phase) * 0.04 });
        rm = H * 0.155;
      } else if (d.species === 'raptor') {
        var S2 = H * 0.23;
        A.drawRaptor(ctx, x, baseY, S2, G.t + d.phase, { flip: flip, head: d.state === 'attack' ? -0.12 : 0.02 });
        rm = H * 0.125;
      } else {
        var S3 = H * 0.34;
        var jaw = d.state === 'attack' ? (0.36 + 0.12 * Math.sin(G.t * 5)) : (0.14 + 0.06 * Math.sin(G.t * 1.5));
        A.drawTRex(ctx, x, baseY, S3, G.t + d.phase, { flip: flip, jaw: jaw, head: d.state === 'attack' ? -0.08 : 0 });
        rm = H * 0.25;
      }
      if (d.hitT > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(d.hitT * 2.2, 0, 0.4);
        var dgx = x, dgy = baseY - rm * 0.55, dgr = rm * 0.8;
        var dhg = ctx.createRadialGradient(dgx, dgy, 0, dgx, dgy, dgr);
        dhg.addColorStop(0, 'rgba(255,246,226,0.95)'); dhg.addColorStop(1, 'rgba(255,200,140,0)');
        ctx.fillStyle = dhg;
        ctx.beginPath(); ctx.arc(dgx, dgy, dgr, 0, TAU()); ctx.fill();
        ctx.restore();
      }
      // 체력바 / 길들이기 하트 미터
      if (d.species === 'trike') {
        if (!d.tamed && d.tame > 0) {
          drawBar(ctx, x, baseY - rm - 6, W * 0.19, d.tame / 100, '#ff7fa8', '#ffd0e0');
          ctx.save(); ctx.font = '700 13px Jua, Pretendard, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = '#ffe0ea'; ctx.strokeStyle = 'rgba(20,8,14,0.8)'; ctx.lineWidth = 3;
          ctx.strokeText('💚 ' + Math.round(d.tame) + '%', x, baseY - rm - 14);
          ctx.fillText('💚 ' + Math.round(d.tame) + '%', x, baseY - rm - 14);
          ctx.restore();
        } else if (d.tamed) {
          ctx.save(); ctx.font = '700 14px Jua, Pretendard, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = '#b6ffc4'; ctx.strokeStyle = 'rgba(8,24,12,0.85)'; ctx.lineWidth = 3;
          ctx.strokeText('💚 내 친구', x, baseY - rm - 8); ctx.fillText('💚 내 친구', x, baseY - rm - 8);
          ctx.restore();
        }
      } else if (d.hp < d.maxHp) {
        drawBar(ctx, x, baseY - rm - 6, d.species === 'trex' ? W * 0.34 : W * 0.19, d.hp / d.maxHp, '#ff7a5c', '#ffd0a0');
        if (d.species === 'trex') {
          ctx.save(); ctx.font = '700 13px Jua, Pretendard, sans-serif'; ctx.textAlign = 'center';
          ctx.fillStyle = '#ffd2b0'; ctx.strokeStyle = 'rgba(30,10,6,0.85)'; ctx.lineWidth = 3;
          ctx.strokeText('🦖 티라노사우루스 · 길들이기 0%', x, baseY - rm + 16);
          ctx.fillText('🦖 티라노사우루스 · 길들이기 0%', x, baseY - rm + 16);
          ctx.restore();
        }
      }
      if (d.stun > 0.3) {
        // 기절 별
        ctx.save(); ctx.font = '14px sans-serif'; ctx.textAlign = 'center';
        for (var s = 0; s < 3; s++) {
          var a = G.t * 4 + s * 2.1;
          ctx.fillText('✦', x + Math.cos(a) * 22, baseY - rm - 20 + Math.sin(a) * 6);
        }
        ctx.restore();
      }
    }
  }

  function drawCampfires(ctx, G, W, H) {
    for (var i = 0; i < G.campfires.length; i++) {
      var c = G.campfires[i];
      RHAB.art.drawCampfire(ctx, c.nx * W, c.ny * H, H * 0.0016, G.t + i);
    }
  }

  function drawShots(ctx, G, W, H) {
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i];
      var x = s.nx * W, y = s.ny * H;
      // 꼬리 불꽃
      ctx.save();
      ctx.strokeStyle = 'rgba(255,190,110,0.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lerp(s.fromNx, s.tx, Math.max(0, s.t / s.dur - 0.22)) * W, lerp(s.fromNy, s.ty, Math.max(0, s.t / s.dur - 0.22)) * H - Math.sin(Math.max(0, s.t / s.dur - 0.1) * Math.PI) * 0.05 * H); ctx.stroke();
      ctx.restore();
      RHAB.art.drawFlare(ctx, x, y, 7 + Math.sin(G.t * 30) * 1.5, G.t);
    }
  }

  function drawFxLayer(ctx, G, W, H) {
    var A = RHAB.art;
    for (var i = 0; i < G.fx.length; i++) {
      var f = G.fx[i];
      var k = clamp(f.t / f.life, 0, 1);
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
        ctx.fillStyle = 'rgba(200,238,255,' + (0.35 * (1 - k)) + ')';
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
      } else if (f.type === 'flareBoom') {
        ctx.save(); ctx.globalAlpha = 1 - k;
        A.drawFlare(ctx, x, y, 22 * (1 - k * 0.5), G.t);
        ctx.restore();
      } else if (f.type === 'spark') {
        ctx.save(); ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(x, y, f.size * (1 - k * 0.6), 0, TAU()); ctx.fill();
        ctx.restore();
      }
    }
  }

  /* ── 메인 렌더 ──────────────────────────────────────────── */
  function render(ctx, G, W, H, dpr) {
    if (!ctx) return;
    dpr = dpr || 1;
    if (dpr !== lastDpr) { lastDpr = dpr; }
    W = W || G.W; H = H || G.H;
    var A = RHAB.art, t = G.t;
    var info = { backdrop: false, cam: G.arBackdrop > 0.5 };
    G._renderInfo = info;
    // 매 프레임 전체 지우기 (카메라 모드에서 투명 캔버스 유지)
    ctx.clearRect(0, 0, W, H);

    // ── 배경(오프라인) — 카메라 모드에서는 그리지 않는다 ──
    var vis = 1 - G.arBackdrop;
    if (vis > 0.01) {
      info.backdrop = true;
      ctx.save();
      ctx.globalAlpha = vis;
      var mb = G.modeBlend;
      var theme = G.bg || 'forest';
      if (theme !== 'forest') {
        // 선택한 배경 테마 (오프라인 전용 — 카메라 AR 중에는 위 vis 조건으로 그리지 않아 투과된다)
        A.drawBackdropTheme(ctx, theme, W, H, t, {
          flash: G.flash,
          night: G.mode === 'dino' ? G.night : 0,
          skyBolt: (theme === 'forest' && G.mode === 'thunder' && Math.sin(t * 0.9) > 0.985) ? { x: 0.3 + 0.4 * Math.abs(Math.sin(t * 0.37)), y: 0.36, a: 0.55 } : null
        });
      } else {
        if (mb < 0.995) A.drawBackdropThunder(ctx, W, H, t, { flash: G.flash, skyBolt: (G.mode === 'thunder' && Math.sin(t * 0.9) > 0.985) ? { x: 0.3 + 0.4 * Math.abs(Math.sin(t * 0.37)), y: 0.36, a: 0.55 } : null });
        if (mb > 0.005) {
          if (mb < 0.995) ctx.globalAlpha = vis * mb; else ctx.globalAlpha = vis;
          A.drawBackdropDino(ctx, W, H, t, { night: G.night });
        }
      }
      ctx.restore();
    }

    // ── 프롭: 먼 배경(0) → 중경(1) ──
    var layer, i, p;
    for (layer = 0; layer <= 1; layer++) {
      for (i = 0; i < G.props.length; i++) {
        p = G.props[i];
        if (p.layer === layer) drawProp(ctx, p, G, W, H, dpr);
      }
      if (layer === 0 && vis > 0.01) {
        // 먼 숲 안개
        ctx.save();
        ctx.globalAlpha = vis * 0.5;
        var hz = H * 0.47;
        var g = ctx.createLinearGradient(0, hz - H * 0.04, 0, hz + H * 0.08);
        g.addColorStop(0, 'rgba(170,190,200,0)');
        g.addColorStop(0.5, G.modeBlend > 0.5 ? 'rgba(240,200,150,0.2)' : 'rgba(150,175,190,0.22)');
        g.addColorStop(1, 'rgba(170,190,200,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, hz - H * 0.04, W, H * 0.12);
        ctx.restore();
      }
    }

    // ── 모닥불(뒤) ──
    drawCampfires(ctx, G, W, H);

    // ── 엔티티 ──
    if (G.mode === 'thunder' || G.modeBlend < 0.5) drawEnemies(ctx, G, W, H);
    if (G.mode === 'dino' || G.modeBlend >= 0.5) drawDinos(ctx, G, W, H);

    drawShots(ctx, G, W, H);
    drawHammerLayer(ctx, G, W, H);
    drawFxLayer(ctx, G, W, H);

    // ── 프롭: 전경(2) ──
    for (i = 0; i < G.props.length; i++) {
      p = G.props[i];
      if (p.layer === 2) drawProp(ctx, p, G, W, H, dpr);
    }

    // ── 손 ──
    if (G.started) drawHandLayer(ctx, G, W, H);

    // ── 오버레이 ──
    if (G.flash > 0.01) {
      ctx.save();
      ctx.fillStyle = 'rgba(215,240,255,' + clamp(G.flash * 0.62, 0, 0.8) + ')';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 카메라 모드: 밤 틴트(옅게) + 상/하단 가독성 그라데이션 (가운데는 투명 유지)
    if (G.arBackdrop > 0.5) {
      ctx.save();
      ctx.globalAlpha = G.arBackdrop;
      if (G.mode === 'dino' && G.night > 0.02) {
        ctx.fillStyle = 'rgba(4,10,28,' + (0.3 * G.night) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      var gt = ctx.createLinearGradient(0, 0, 0, 110);
      gt.addColorStop(0, 'rgba(2,6,12,0.55)'); gt.addColorStop(1, 'rgba(2,6,12,0)');
      ctx.fillStyle = gt; ctx.fillRect(0, 0, W, 110);
      var gb = ctx.createLinearGradient(0, H - 170, 0, H);
      gb.addColorStop(0, 'rgba(2,6,12,0)'); gb.addColorStop(1, 'rgba(2,6,12,0.6)');
      ctx.fillStyle = gb; ctx.fillRect(0, H - 170, W, 170);
      ctx.restore();
    } else {
      // 오프라인 비네트
      ctx.save();
      var gv = ctx.createRadialGradient(W / 2, H * 0.46, Math.min(W, H) * 0.34, W / 2, H * 0.5, Math.max(W, H) * 0.75);
      gv.addColorStop(0, 'rgba(0,0,0,0)'); gv.addColorStop(1, 'rgba(0,0,0,0.45)');
      ctx.fillStyle = gv; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 피격 붉은 비네트
    if (G.hurtT > 0.02) {
      ctx.save();
      ctx.globalAlpha = clamp(G.hurtT / 0.6, 0, 1);
      var gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      gr.addColorStop(0, 'rgba(255,40,40,0)'); gr.addColorStop(1, 'rgba(255,40,40,0.48)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 궁극기 충전 중 은은한 푸른 기
    if (G.ultPending) {
      ctx.save();
      ctx.fillStyle = 'rgba(120,200,255,0.12)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  RHAB.render = render;
  RHAB.renderResetSprites = resetSprites;
  RHAB.renderInfo = { get sprites() { return spriteCache.size; } };
})(typeof window !== 'undefined' ? window : globalThis);
