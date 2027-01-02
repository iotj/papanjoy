/* ============================================================================
   리얼 핸드 AR 배틀 — 절차적 Canvas2D 아트 (외부 이미지 0개, 100% 오리지널)
   - 소나무(줄기 껍질·바늘잎 층), 야자나무, 이끼 바위, 고사리·풀숲
   - 룬 문양이 새겨진 단조 강철 썬더 해머(가죽 감김 손잡이·푸른 룬 균열)
   - 손바닥 번개(분기형 플라즈마 아크), 1인칭 가상 손(제스처 포즈)
   - 아이기스 가드(방패 전사) · 크롬 메카(호버 메카)
   - 트리케라톱스 · 벨로시랩터 · 티라노사우루스(실루엣 비례 + 디테일)
   - 폭풍우 소나무 숲 배경 / 공룡섬 해질녘 배경
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};
  var TAU = Math.PI * 2;

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function rng(seed) { return mulberry32((seed | 0) || 1); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function lg(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
    return g;
  }
  function rg(ctx, x0, y0, r0, x1, y1, r1, stops) {
    var g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (var i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
    return g;
  }

  /* ══════════════════════ v4: 아빠 디자인 팁 — 공용 그래픽 유틸 ══════════════════════
     ① 사전 베이크 부드러운 접지 그림자(스프라이트) — 매 프레임 shadowBlur 금지
     ② 사전 계산(베이크) 금속 스크래치 노이즈 테이블 · 땅 돌 균열 테이블 */
  var softShadowSprite; // undefined = 아직 안 만듦, false = 오프스크린 불가(헤드리스)
  function getSoftShadowSprite() {
    if (softShadowSprite !== undefined) return softShadowSprite;
    softShadowSprite = false;
    try {
      if (typeof document !== 'undefined' && document.createElement) {
        var cv = document.createElement('canvas'); cv.width = 64; cv.height = 32;
        var c = cv.getContext('2d');
        if (c) {
          c.save(); c.scale(1, 0.5);
          var g = c.createRadialGradient(32, 32, 1, 32, 32, 31);
          g.addColorStop(0, 'rgba(0,0,0,0.78)'); g.addColorStop(0.55, 'rgba(0,0,0,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = g; c.beginPath(); c.arc(32, 32, 31, 0, TAU); c.fill();
          c.restore();
          softShadowSprite = cv;
        }
      }
    } catch (e) { softShadowSprite = false; }
    return softShadowSprite;
  }
  // 부드러운 접지 그림자: 사전 베이크 스프라이트가 있으면 drawImage, 없으면 라디얼 그라디언트 대체
  function drawSoftShadow(ctx, cx, cy, rx, ry, alpha) {
    if (!(rx > 0) || !(ry > 0) || !(alpha > 0.01)) return;
    var spr = getSoftShadowSprite();
    ctx.save();
    if (spr && ctx.drawImage) {
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.drawImage(spr, cx - rx, cy - ry, rx * 2, ry * 2);
    } else {
      ctx.translate(cx, cy); ctx.scale(1, ry / rx);
      var g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
      g.addColorStop(0, 'rgba(0,0,0,' + (0.66 * alpha).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(0,0,0,' + (0.34 * alpha).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 사전 베이크 노이즈 테이블: 미세 스크래치/스패클을 시드 고정으로 한 번만 계산
  function makeNoiseTable(seed, count, x0, x1, y0, y1) {
    var r = rng(seed), out = [];
    for (var i = 0; i < count; i++) {
      out.push({
        x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0),
        len: 1.6 + r() * 4.2, ang: (r() - 0.5) * 1.4, a: 0.1 + r() * 0.16,
        light: r() < 0.45, w: 0.6 + r() * 0.55
      });
    }
    return out;
  }
  function drawNoiseTable(ctx, table, mul) {
    mul = mul === undefined ? 1 : mul;
    ctx.lineCap = 'round';
    for (var i = 0; i < table.length; i++) {
      var n = table[i];
      ctx.strokeStyle = n.light ? 'rgba(255,255,255,' + clamp(n.a * mul, 0, 1).toFixed(2) + ')' : 'rgba(3,6,12,' + clamp(n.a * mul * 1.4, 0, 1).toFixed(2) + ')';
      ctx.lineWidth = n.w;
      ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(n.x + Math.cos(n.ang) * n.len, n.y + Math.sin(n.ang) * n.len); ctx.stroke();
    }
  }
  // 썬더 해머 머리(−27..27, −54..−28) · 스톰 액스 머리(−34..28, −70..−14) 표면 노이즈 (미리 계산)
  var HAMMER_NOISE = makeNoiseTable(7331, 16, -26, 26, -54, -29);
  var AXE_NOISE = makeNoiseTable(9113, 20, -33, 27, -69, -15);
  // 오프라인 숲 바닥 돌 균열/자갈 (정규화 좌표 · 미리 계산)
  var GROUND_CRACKS = (function () {
    var r = rng(31337), out = [];
    for (var i = 0; i < 9; i++) {
      var pts = [], px = 0, py = 0, n = 3 + Math.floor(r() * 3), dir = r() * 6.28;
      for (var k = 0; k < n; k++) {
        dir += (r() - 0.5) * 1.5;
        px += Math.cos(dir) * (9 + r() * 16); py += Math.sin(dir) * (3 + r() * 6);
        pts.push([px, py]);
      }
      out.push({ nx: 0.06 + r() * 0.88, ny: 0.08 + r() * 0.84, w: 1 + r() * 1.2, pts: pts });
    }
    return out;
  })();
  var GROUND_PEBBLES = (function () {
    var r = rng(5150), out = [];
    for (var i = 0; i < 22; i++) out.push({ nx: r(), ny: r(), r: 1 + r() * 2.6 });
    return out;
  })();
  function smoothClosed(ctx, pts) {
    var n = pts.length;
    ctx.beginPath();
    ctx.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
    for (var i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    ctx.closePath();
  }
  function smoothOpen(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i], q = pts[i + 1];
      ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
    }
    var last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  /* ══════════════════════════════ 소나무 ══════════════════════════════ */
  // 한 층의 가지(스커트): 어두운 덩어리 + 늘어진 바늘 술 + 3겹 바늘 결
  function drawSkirt(ctx, cx, ty, half, droop, side, h, r, f, rim) {
    var tipX = cx + side * half, tipY = ty + droop * 0.52;
    var back = f < 0.33 ? '#071d0f' : (f < 0.68 ? '#0b2717' : '#103320');
    var midc = rim > 0.25 ? '#3e7d54' : '#1a472e';
    var lite = rim > 0.25 ? '#8ccda1' : '#2e6b45';
    ctx.fillStyle = back;
    ctx.beginPath();
    ctx.moveTo(cx - side * 2, ty - h * 0.01);
    ctx.quadraticCurveTo(cx + side * half * 0.5, ty - h * 0.02 - droop * 0.15, tipX, tipY);
    var steps = 5;
    for (var k = 1; k <= steps; k++) {
      var t0 = 1 - k / steps;
      var ex = cx + (tipX - cx) * t0;
      var ey = ty + droop * (0.32 + 0.62 * t0);
      var dipX = cx + (tipX - cx) * (t0 + 0.5 / steps);
      var dipY = ey + droop * (0.3 + r() * 0.22) * (0.45 + t0);
      ctx.quadraticCurveTo(dipX, dipY, ex, ey);
    }
    ctx.closePath(); ctx.fill();
    // 바늘 결 3겹
    var layers = [[16, midc, 0.0078], [11, lite, 0.0055], [7, lite, 0.0038]];
    for (var li = 0; li < 3; li++) {
      var n = layers[li][0];
      ctx.strokeStyle = layers[li][1];
      ctx.lineWidth = Math.max(1, h * layers[li][2]);
      ctx.lineCap = 'round';
      for (var j = 0; j < n; j++) {
        var t = (j + r() * 0.8) / n;
        var bx = cx + (tipX - cx) * (0.08 + 0.9 * t);
        var by = ty + droop * (0.1 + 0.42 * t) + (r() - 0.5) * droop * 0.22;
        var ang = (side > 0 ? 0.44 : Math.PI - 0.44) + side * (r() - 0.45) * 0.8;
        var nl = h * (0.026 + r() * 0.034) * (0.55 + 0.6 * Math.sin(t * Math.PI + 0.3));
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang) * nl, by + Math.sin(ang) * nl); ctx.stroke();
      }
    }
  }

  function drawPine(ctx, x, baseY, h, seed, opt) {
    opt = opt || {};
    var r = rng(seed || 1);
    var sway = opt.sway || 0;
    var rim = opt.rim || 0;
    var lean = (r() - 0.5) * h * 0.05 + sway * h * 0.02;
    ctx.save();
    ctx.translate(x, baseY);
    // 바닥 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, 0, h * 0.17, h * 0.024, 0, 0, TAU); ctx.fill();
    // 뿌리 버팀목
    ctx.fillStyle = '#26170d';
    ctx.beginPath(); ctx.moveTo(-h * 0.055, 0); ctx.lineTo(-h * 0.014, -h * 0.07); ctx.lineTo(h * 0.014, -h * 0.07); ctx.lineTo(h * 0.06, 0); ctx.lineTo(h * 0.03, -h * 0.004); ctx.lineTo(-h * 0.03, -h * 0.004); ctx.closePath(); ctx.fill();
    // 줄기 (원통 명암)
    var tw = h * 0.032 * (0.8 + r() * 0.35), th = h * 0.9;
    ctx.fillStyle = lg(ctx, -tw * 1.2, 0, tw * 1.2, 0, [0, '#150d08', 0.3, '#54391f', 0.5, '#7a5836', 0.74, '#3d2916', 1, '#110a06']);
    ctx.beginPath();
    ctx.moveTo(-tw * 1.15, -h * 0.01);
    ctx.quadraticCurveTo(-tw * 0.82, -h * 0.09, -tw * 0.7, -h * 0.24);
    ctx.lineTo(lean - tw * 0.30, -th);
    ctx.lineTo(lean + tw * 0.30, -th);
    ctx.lineTo(tw * 0.7, -h * 0.24);
    ctx.quadraticCurveTo(tw * 0.82, -h * 0.09, tw * 1.15, -h * 0.01);
    ctx.closePath(); ctx.fill();
    // 껍질 결
    ctx.strokeStyle = 'rgba(14,8,5,0.6)'; ctx.lineCap = 'round';
    for (var bi = 0; bi < 9; bi++) {
      var by = -h * (0.06 + bi * 0.085 + r() * 0.03);
      var bx = (r() - 0.5) * tw * 1.2 + lean * (bi / 10);
      ctx.lineWidth = Math.max(1, h * 0.0035);
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + tw * 0.25, by - h * 0.03, bx + (r() - 0.5) * tw * 0.4, by - h * 0.06); ctx.stroke();
    }
    // 가지 층 (아래 → 위): 겹겹이 쌓인 원뿔형 소나무 잎
    var tiers = 8;
    for (var i = 0; i < tiers; i++) {
      var f = i / (tiers - 1);
      var ty = -h * (0.2 + 0.73 * f);
      var cx = lean * (0.3 + 0.7 * f);
      var half = h * 0.33 * Math.pow(1 - f, 0.82) * (0.86 + r() * 0.24);
      var droop = h * (0.125 - 0.06 * f);
      for (var side = -1; side <= 1; side += 2) drawSkirt(ctx, cx, ty, half, droop, side, h, r, f, rim);
    }
    // 꼭대기 순
    ctx.strokeStyle = rim > 0.25 ? '#5fa372' : '#1d4f33';
    ctx.lineWidth = Math.max(1, h * 0.014); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lean, -h * 0.92); ctx.lineTo(lean, -h * 1.0); ctx.stroke();
    ctx.restore();
  }

  /* ══════════════════════════════ 야자나무 ══════════════════════════════ */
  function drawPalm(ctx, x, baseY, h, seed, opt) {
    opt = opt || {};
    var r = rng(seed || 3);
    var sway = opt.sway || 0;
    var bend = (r() - 0.5) * h * 0.22 + sway * h * 0.03;
    ctx.save(); ctx.translate(x, baseY);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 0, h * 0.14, h * 0.025, 0, 0, TAU); ctx.fill();
    // 줄기 (마디)
    var N = 11, prevX = 0, prevY = 0;
    ctx.lineCap = 'round';
    for (var i = 1; i <= N; i++) {
      var t = i / N;
      var px = bend * t * t, py = -h * 0.86 * t;
      ctx.strokeStyle = lg(ctx, prevX - 7, 0, prevX + 7, 0, [0, '#33210f', 0.5, '#8a6a3c', 1, '#3a2611']);
      ctx.lineWidth = lerp(h * 0.052, h * 0.028, t);
      ctx.beginPath(); ctx.moveTo(prevX, prevY); ctx.lineTo(px, py); ctx.stroke();
      ctx.strokeStyle = 'rgba(20,12,6,0.5)'; ctx.lineWidth = Math.max(1, h * 0.006);
      ctx.beginPath(); ctx.moveTo(px - h * 0.02 * (1 - t * 0.5), py); ctx.lineTo(px + h * 0.02 * (1 - t * 0.5), py); ctx.stroke();
      prevX = px; prevY = py;
    }
    // 잎사귀 (8장)
    var tx = prevX, ty = prevY;
    for (var k = 0; k < 8; k++) {
      var a = -Math.PI * 0.5 + (k - 3.5) * 0.42 + (r() - 0.5) * 0.15;
      var len = h * (0.34 + r() * 0.1);
      var ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.72 + len * 0.24;
      var mx = tx + Math.cos(a) * len * 0.55, my = ty + Math.sin(a) * len * 0.4 - len * 0.08;
      ctx.strokeStyle = '#1a3a1e'; ctx.lineWidth = Math.max(1, h * 0.012); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      // 작은 잎들
      ctx.strokeStyle = '#2c6b35'; ctx.lineWidth = Math.max(1, h * 0.0075);
      for (var j = 1; j <= 8; j++) {
        var u = j / 9;
        var qx = (1 - u) * (1 - u) * tx + 2 * (1 - u) * u * mx + u * u * ex;
        var qy = (1 - u) * (1 - u) * ty + 2 * (1 - u) * u * my + u * u * ey;
        var ll = h * 0.07 * (1 - u * 0.55);
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx - ll * 0.5, qy + ll * 0.75); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx + ll * 0.65, qy + ll * 0.6); ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 이끼 바위 ══════════════════════════════ */
  function drawBoulder(ctx, x, baseY, w, h, seed, opt) {
    opt = opt || {};
    var r = rng(seed || 7);
    var cool = opt.cool || 0; // 0 따뜻한 낮, 1 푸른 뇌우
    ctx.save(); ctx.translate(x, baseY);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.6, h * 0.14, 0, 0, TAU); ctx.fill();

    var pts = [], N = 11, i;
    for (i = 0; i < N; i++) {
      var a = (i / N) * TAU + 0.2;
      var rx = w * 0.5 * (0.78 + r() * 0.34);
      var ry = h * 0.5 * (0.78 + r() * 0.34);
      var px = Math.cos(a) * rx;
      var py = -h * 0.5 + Math.sin(a) * ry * (0.9 + r() * 0.15);
      if (py > 0) py = 0;
      if (py < -h) py = -h;
      pts.push({ x: px, y: py });
    }
    smoothClosed(ctx, pts);
    var topCol = cool ? '#8d9aa3' : '#b9b7a4';
    var midCol = cool ? '#4b565c' : '#70726a';
    var lowCol = cool ? '#1e262b' : '#2f332d';
    ctx.fillStyle = lg(ctx, -w * 0.35, -h, w * 0.25, 0, [0, topCol, 0.3, midCol, 0.68, lowCol, 1, '#101411']);
    ctx.fill();

    ctx.save();
    smoothClosed(ctx, pts); ctx.clip();
    // 면(facet) 셰이딩
    for (i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.18)';
      var fx = (r() - 0.5) * w * 0.7, fy = -h * (0.35 + r() * 0.5);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + (r() - 0.5) * w * 0.55, fy + (r() - 0.4) * h * 0.5);
      ctx.lineTo(fx + (r() - 0.5) * w * 0.5, fy + (r() - 0.2) * h * 0.55);
      ctx.closePath(); ctx.fill();
    }
    // 균열
    ctx.strokeStyle = 'rgba(8,12,9,0.6)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < 3; i++) {
      ctx.lineWidth = Math.max(1, h * (0.018 + r() * 0.015));
      var cx0 = (r() - 0.5) * w * 0.6, cy0 = -h * (0.75 + r() * 0.2);
      ctx.beginPath(); ctx.moveTo(cx0, cy0);
      ctx.lineTo(cx0 + (r() - 0.5) * w * 0.16, cy0 + h * 0.22);
      ctx.lineTo(cx0 + (r() - 0.5) * w * 0.22, cy0 + h * 0.42);
      ctx.stroke();
    }
    // 이끼 덮인 윗부분
    var moss = opt.moss === undefined ? 1 : opt.moss;
    if (moss > 0) {
      for (i = 0; i < 9; i++) {
        var mx = (r() - 0.5) * w * 0.74;
        var my = -h * (0.7 + r() * 0.24);
        var mr = w * (0.08 + r() * 0.12);
        ctx.fillStyle = 'rgba(' + Math.round(46 + r() * 20) + ',' + Math.round(92 + r() * 30) + ',' + Math.round(40 + r() * 14) + ',0.92)';
        ctx.beginPath(); ctx.ellipse(mx, my, mr, mr * 0.55, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(150,190,90,0.35)';
        ctx.beginPath(); ctx.ellipse(mx - mr * 0.2, my - mr * 0.2, mr * 0.45, mr * 0.22, 0, 0, TAU); ctx.fill();
      }
      // 이끼가 흘러내리는 자락
      for (i = 0; i < 4; i++) {
        var dx = (r() - 0.5) * w * 0.6, dy = -h * (0.6 + r() * 0.2);
        ctx.fillStyle = 'rgba(52,100,44,0.8)';
        ctx.beginPath(); ctx.ellipse(dx, dy, w * 0.05, h * 0.13, 0.15, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();

    // 윗면 하이라이트 림
    ctx.strokeStyle = 'rgba(220,235,220,0.22)'; ctx.lineWidth = Math.max(1, h * 0.02);
    smoothClosed(ctx, pts); ctx.stroke();
    // 풀숲 받침
    for (i = 0; i < 5; i++) {
      var gx = -w * 0.5 + (i / 4) * w;
      ctx.strokeStyle = i % 2 ? '#24512a' : '#34703a';
      ctx.lineWidth = Math.max(1, w * 0.014); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx, 0);
      ctx.quadraticCurveTo(gx + (r() - 0.5) * w * 0.16, -h * 0.16, gx + (r() - 0.5) * w * 0.24, -h * (0.16 + r() * 0.18));
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 고사리·풀숲 ══════════════════════════════ */
  function drawFern(ctx, x, baseY, size, seed, opt) {
    var r = rng(seed || 5);
    ctx.save(); ctx.translate(x, baseY);
    for (var k = 0; k < 7; k++) {
      var a = -Math.PI * 0.5 + (k - 3) * 0.3 + (r() - 0.5) * 0.14;
      var len = size * (0.75 + r() * 0.35);
      var ex = Math.cos(a) * len * 1.05, ey = Math.sin(a) * len * 0.72 + len * 0.22;
      var mx = Math.cos(a) * len * 0.55, my = Math.sin(a) * len * 0.5 - len * 0.1;
      var col = ['#15371f', '#1e4a2a', '#2a6036', '#3d7a44'][k % 4];
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, size * 0.022); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.fillStyle = col;
      for (var j = 2; j <= 8; j++) {
        var u = j / 9;
        var qx = (1 - u) * (1 - u) * 0 + 2 * (1 - u) * u * mx + u * u * ex;
        var qy = 2 * (1 - u) * u * my + u * u * ey;
        var ll = size * 0.14 * (1 - u * 0.6) * (j % 2 ? 1 : 0.8);
        ctx.beginPath(); ctx.ellipse(qx - ll * 0.45, qy - ll * 0.15, ll, ll * 0.34, -0.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.ellipse(qx + ll * 0.45, qy - ll * 0.15, ll, ll * 0.34, 0.5, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawGrass(ctx, x, baseY, size, seed, opt) {
    var r = rng(seed || 9);
    var rim = (opt && opt.rim) || 0;
    ctx.save(); ctx.translate(x, baseY);
    var n = 7 + Math.floor(r() * 4);
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * 0.5 + (r() - 0.5) * 1.1;
      var len = size * (0.55 + r() * 0.6);
      var col = rim > 0.3 ? (i % 2 ? '#5e9c6c' : '#3c7a52') : (i % 2 ? '#1d4a28' : '#2c6334');
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, size * 0.075); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo((r() - 0.5) * size * 0.3, 0);
      ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.62, Math.cos(a) * len, Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 썬더 해머 ══════════════════════════════ */
  function drawRune(ctx, x, y, i, t) {
    var sets = [
      [[-2.6, -3.6], [-2.6, 3.6], [0, -3.6], [2.6, -1], [0, -1]],
      [[-2.6, 3.6], [0, -3.6], [2.6, 3.6]],
      [[0, -3.6], [0, 3.6], [-2.6, -0.8], [0, 1.2], [2.6, -0.8]],
      [[2.6, -3.6], [-2.6, 0], [2.6, 0], [-2.6, 3.6]],
      [[-2.6, -3.6], [2.6, -3.6], [0, 0], [0, 3.6], [-2.6, 1.2], [2.6, 1.2]]
    ];
    var s = sets[i % sets.length];
    ctx.beginPath();
    for (var k = 0; k < s.length; k++) {
      var px = x + s[k][0], py = y + s[k][1] + Math.sin(t * 3 + i) * 0.25;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // grip(손잡이 가운데)이 (x,y)에 오도록, 머리가 위로 향한 기본 자세 (angle 회전)
  function drawHammer(ctx, x, y, angle, scale, opt) {
    opt = opt || {};
    var glow = opt.glow === undefined ? 0.65 : opt.glow;
    var t = opt.t || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    ctx.scale(scale || 1, scale || 1);

    // 푸른 뇌광 후광
    if (glow > 0.02) {
      ctx.fillStyle = rg(ctx, 0, -40, 2, 0, -40, 66, [0, 'rgba(140,225,255,' + (0.42 * glow) + ')', 0.4, 'rgba(60,150,255,' + (0.16 * glow) + ')', 1, 'rgba(20,80,200,0)']);
      ctx.beginPath(); ctx.arc(0, -40, 66, 0, TAU); ctx.fill();
    }
    // ── 손잡이 (가죽 감김) ──
    // v3: 실측 비율(머리 폭 58 : 전체 길이 118 ≈ 2.2 : 4.5 = 머리폭 2.2×손바닥폭 : 전체 4.5×손바닥폭)에 맞춰 자루를 15 늘렸다.
    ctx.fillStyle = lg(ctx, -5, 0, 6, 0, [0, '#1d1008', 0.32, '#6d4425', 0.52, '#9a663a', 0.78, '#472a14', 1, '#170c06']);
    ctx.beginPath(); ctx.moveTo(-4.2, 55); ctx.lineTo(-4.0, -27); ctx.lineTo(4.0, -27); ctx.lineTo(4.2, 55); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.1; ctx.stroke();   // v4: 잉크 외곽선
    ctx.lineWidth = 1.6; ctx.lineCap = 'butt';
    for (var wi = 0; wi < 12; wi++) {
      var wy = -25 + wi * 6.9;
      ctx.strokeStyle = 'rgba(16,8,4,0.66)';
      ctx.beginPath(); ctx.moveTo(-4.6, wy); ctx.lineTo(4.6, wy + 3.1); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,165,105,0.22)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-4.4, wy - 1.3); ctx.lineTo(4.4, wy + 1.8); ctx.stroke();
      ctx.lineWidth = 1.6;
    }
    // 강철 버트 캡 + 가죽 손목 고리
    ctx.fillStyle = lg(ctx, -5, 0, 5, 0, [0, '#333c46', 0.45, '#d6dee6', 1, '#232a31']);
    ctx.beginPath(); ctx.moveTo(-4.9, 54.5); ctx.lineTo(4.9, 54.5); ctx.lineTo(3.6, 62); ctx.lineTo(-3.6, 62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2112'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0.5, 60); ctx.quadraticCurveTo(13, 67, 9, 78); ctx.stroke();
    // ── 강철 칼라 ──
    ctx.fillStyle = lg(ctx, -9, 0, 9, 0, [0, '#262d35', 0.4, '#c5d0da', 0.6, '#8593a1', 1, '#1c232a']);
    ctx.beginPath(); ctx.moveTo(-7, -23); ctx.lineTo(7, -23); ctx.lineTo(9, -31); ctx.lineTo(-9, -31); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.1; ctx.stroke();   // v4: 잉크 외곽선
    // ── 머리 (모가 깎인 단조 강철 블록) ──
    var hw = 29, hh = 15, cy = -41, ch = 7;
    function headPath() {
      ctx.beginPath();
      ctx.moveTo(-hw + ch, cy - hh); ctx.lineTo(hw - ch, cy - hh);
      ctx.lineTo(hw, cy - hh + ch); ctx.lineTo(hw, cy + hh - ch);
      ctx.lineTo(hw - ch, cy + hh); ctx.lineTo(-hw + ch, cy + hh);
      ctx.lineTo(-hw, cy + hh - ch); ctx.lineTo(-hw, cy - hh + ch);
      ctx.closePath();
    }
    headPath();
    ctx.fillStyle = lg(ctx, -hw, cy - hh, hw * 0.55, cy + hh, [0, '#f5f8fb', 0.2, '#c3cdd7', 0.48, '#7e8b98', 0.76, '#3a434e', 1, '#191f26']);
    ctx.fill();
    // v4: 사전 베이크 금속 노이즈 (머리 안쪽에 클리핑된 미세 스크래치 + 스페클)
    ctx.save(); headPath(); ctx.clip();
    drawNoiseTable(ctx, HAMMER_NOISE, 1);
    ctx.restore();
    // v4 웹 참고(노르딕 전투망치 120×50×50mm · 머리 위 쇠 쐐기 · 칼라 놋쇠 리벳): 쐐기 + 리벳
    ctx.fillStyle = '#cfd9e2';
    ctx.beginPath(); ctx.moveTo(-2.4, cy - hh - 0.2); ctx.lineTo(0, cy - hh - 5.4); ctx.lineTo(2.4, cy - hh - 0.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#f0c869';
    ctx.beginPath(); ctx.arc(-4.8, -27.4, 1.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(4.8, -27.4, 1.5, 0, TAU); ctx.fill();
    // 양쪽 타격면 하이라이트
    ctx.fillStyle = lg(ctx, -hw, 0, -hw + 8, 0, [0, '#ffffff', 1, '#b6c2cd']);
    ctx.beginPath(); ctx.moveTo(-hw, cy - hh + ch); ctx.lineTo(-hw + 6.5, cy - hh + ch + 1); ctx.lineTo(-hw + 6.5, cy + hh - ch - 1); ctx.lineTo(-hw, cy + hh - ch); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lg(ctx, hw, 0, hw - 8, 0, [0, '#dbe3ea', 1, '#6c7985']);
    ctx.beginPath(); ctx.moveTo(hw, cy - hh + ch); ctx.lineTo(hw - 6.5, cy - hh + ch + 1); ctx.lineTo(hw - 6.5, cy + hh - ch - 1); ctx.lineTo(hw, cy + hh - ch); ctx.closePath(); ctx.fill();
    // 베벨 모서리
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-hw + ch + 3, cy - hh + 3.6); ctx.lineTo(hw - ch - 3, cy - hh + 3.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(8,12,16,0.6)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-hw + ch + 3, cy + hh - 3.6); ctx.lineTo(hw - ch - 3, cy + hh - 3.6); ctx.stroke();
    // 룬이 새겨진 어두운 홈
    ctx.fillStyle = 'rgba(10,16,24,0.62)';
    ctx.fillRect(-hw + ch + 2.5, cy - 5, (hw - ch - 2.5) * 2, 10);
    // 룬 문양 (푸른 뇌광)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var rx = [-15, -7.5, 0, 7.5, 15];
    if (glow > 0.05) {
      ctx.strokeStyle = 'rgba(70,170,255,' + (0.3 * glow) + ')'; ctx.lineWidth = 4.5;
      for (var gi = 0; gi < rx.length; gi++) drawRune(ctx, rx[gi], cy, gi, t);
    }
    ctx.strokeStyle = 'rgba(160,235,255,' + (0.5 + 0.5 * glow) + ')'; ctx.lineWidth = 1.6;
    for (var ri = 0; ri < rx.length; ri++) drawRune(ctx, rx[ri], cy, ri, t);
    // 룬에서 번지는 푸른 균열
    ctx.strokeStyle = 'rgba(120,215,255,' + (0.45 + 0.45 * glow) + ')'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-2, cy - 5); ctx.lineTo(1, cy - 9.5); ctx.lineTo(-3, cy - 13);
    ctx.moveTo(8, cy + 5); ctx.lineTo(11, cy + 9); ctx.lineTo(7, cy + 13.5);
    ctx.moveTo(-18, cy + 5); ctx.lineTo(-21, cy + 9); ctx.lineTo(-17, cy + 12.5);
    ctx.stroke();
    // v4: 굵고 선명한 잉크 외곽선 + 청록/금빛 림 라이트
    headPath(); ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(150,228,255,' + (0.62 + 0.3 * Math.min(1, glow)).toFixed(2) + ')'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(-hw + ch + 1.5, cy - hh + 1.6); ctx.lineTo(hw - ch - 1.5, cy - hh + 1.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,224,150,' + (0.5 + 0.32 * Math.min(1, glow)).toFixed(2) + ')'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-hw + ch + 2.5, cy + 5.3); ctx.lineTo(hw - ch - 2.5, cy + 5.3); ctx.stroke();
    ctx.restore();
  }

  /* ══════════════════════════════ 스톰 액스 (왼손 쌍수 무기) ══════════════════════════════
     초승달 강철 폭풍 칼날 + 유기적 나무/뿌리 자루 + 청록 빛 림 + 가시 박힌 망치 등판.
     도형 단위: 머리(칼날끝 -36 ~ 등판 +31) 폭 67, 전체 길이(칼날끝 -74 ~ 버트 +66) 140.
     그립 중심은 y=+7 (drawHammer 와 동일) — 손바닥에 자루 그립이 정확히 닿는다. */
  function drawStormAxe(ctx, x, y, angle, scale, opt) {
    opt = opt || {};
    var glow = opt.glow === undefined ? 0.75 : opt.glow;
    var t = opt.t || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle || 0);
    ctx.scale(scale || 1, scale || 1);

    // 청록 폭풍 후광
    if (glow > 0.02) {
      ctx.fillStyle = rg(ctx, -6, -44, 2, -6, -44, 74, [0, 'rgba(120,245,230,' + (0.4 * glow) + ')', 0.45, 'rgba(50,170,210,' + (0.16 * glow) + ')', 1, 'rgba(20,70,120,0)']);
      ctx.beginPath(); ctx.arc(-6, -44, 74, 0, TAU); ctx.fill();
    }

    // ── 유기적 나무/뿌리 자루 (살짝 굽은 질감) ──
    ctx.fillStyle = lg(ctx, -6, 0, 7, 0, [0, '#170d07', 0.3, '#5b3a20', 0.52, '#8a5b34', 0.78, '#432713', 1, '#140a05']);
    ctx.beginPath();
    ctx.moveTo(-4.6, 62);
    ctx.quadraticCurveTo(-5.6, 30, -4.4, 0);
    ctx.quadraticCurveTo(-5.0, -24, -4.2, -36);
    ctx.lineTo(4.2, -36);
    ctx.quadraticCurveTo(5.4, -12, 4.3, 8);
    ctx.quadraticCurveTo(5.6, 36, 4.6, 62);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.1; ctx.stroke();   // v4: 잉크 외곽선
    // v4 웹 참고(Viking bearded axe 교차 가죽 랩 + 놋쇠 못): 칼라 아래 가죽 교차 랩 + 리벳
    ctx.strokeStyle = '#3a2112'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5.6, -21); ctx.lineTo(5.6, -13); ctx.moveTo(5.6, -21); ctx.lineTo(-5.6, -13); ctx.stroke();
    ctx.fillStyle = '#f0c869';
    ctx.beginPath(); ctx.arc(-4.6, -17, 1.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(4.6, -17, 1.3, 0, TAU); ctx.fill();
    // 뿌리/덩굴 결 (세로 골)
    ctx.strokeStyle = 'rgba(22,10,5,0.55)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (var vi = 0; vi < 3; vi++) {
      ctx.beginPath();
      ctx.moveTo(-2.6 + vi * 2.4, 58);
      ctx.bezierCurveTo(-4.2 + vi * 2.8, 30, -2.2 + vi * 2.4, 0, -2.8 + vi * 2.2, -30);
      ctx.stroke();
    }
    // 가죽 감김 그립 (손이 잡는 부분: y -8 ~ +30)
    for (var wi = 0; wi < 6; wi++) {
      var wy = -8 + wi * 6.2;
      ctx.strokeStyle = 'rgba(18,9,4,0.66)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-5.4, wy); ctx.lineTo(5.4, wy + 2.8); ctx.stroke();
      ctx.strokeStyle = 'rgba(210,165,110,0.22)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(-5.2, wy - 1.2); ctx.lineTo(5.2, wy + 1.6); ctx.stroke();
    }
    // 자루를 감는 덩굴/뿌리 덩어리 (아래쪽)
    ctx.strokeStyle = '#3a2413'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3.4, 44); ctx.bezierCurveTo(-12, 50, 10, 58, 3.2, 66); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,105,62,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-3.4, 43); ctx.bezierCurveTo(-12, 49, 10, 57, 3.2, 65); ctx.stroke();
    // 강철 버트 캡
    ctx.fillStyle = lg(ctx, -6, 0, 6, 0, [0, '#2f3a42', 0.45, '#d6e2ea', 1, '#1f2830']);
    ctx.beginPath(); ctx.moveTo(-5.4, 61); ctx.lineTo(5.4, 61); ctx.lineTo(3.8, 68); ctx.lineTo(-3.8, 68); ctx.closePath(); ctx.fill();

    // ── 머리 소켓(강철 칼라 + 청록 코어) ──
    ctx.fillStyle = lg(ctx, -10, 0, 10, 0, [0, '#222c34', 0.42, '#c6d6df', 0.62, '#7f939f', 1, '#1a2329']);
    ctx.beginPath(); ctx.moveTo(-7.5, -28); ctx.lineTo(7.5, -28); ctx.lineTo(9.5, -38); ctx.lineTo(-9.5, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,245,230,' + (0.45 + 0.5 * glow) + ')';
    ctx.beginPath(); ctx.ellipse(0, -33, 2.6, 3.6, 0, 0, TAU); ctx.fill();

    // ── 초승달 폭풍 칼날 (왼쪽 −x) ──
    function bladePath() {
      ctx.beginPath();
      ctx.moveTo(-7, -74);
      ctx.bezierCurveTo(-30, -70, -40, -54, -36, -42);
      ctx.bezierCurveTo(-40, -30, -30, -14, -7, -10);
      ctx.lineTo(-10, -24);
      ctx.bezierCurveTo(-21, -28, -25, -35, -23, -42);
      ctx.bezierCurveTo(-25, -49, -21, -56, -10, -60);
      ctx.closePath();
    }
    bladePath();
    ctx.fillStyle = lg(ctx, -36, -74, -8, -10, [0, '#f4fbff', 0.28, '#c2d3de', 0.55, '#7f93a3', 0.8, '#3a4a58', 1, '#18222b']);
    ctx.fill();
    // v4: 사전 베이크 금속 노이즈 (칼날 안쪽에 클리핑된 미세 스크래치)
    ctx.save(); bladePath(); ctx.clip(); drawNoiseTable(ctx, AXE_NOISE, 0.85); ctx.restore();
    // 칼날 안쪽 결
    ctx.strokeStyle = 'rgba(10,20,28,0.55)'; ctx.lineWidth = 1.3; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, -66); ctx.bezierCurveTo(-25, -60, -30, -52, -30, -42);
    ctx.bezierCurveTo(-30, -32, -25, -24, -13, -18);
    ctx.stroke();
    // 청록 빛 테두리(칼날 바깥 절삭면) — 번쩍이는 뇌광 림
    var rimA = 0.55 + 0.4 * glow + 0.15 * Math.sin(t * 5);
    ctx.strokeStyle = 'rgba(110,245,235,' + Math.min(1, rimA * 0.45) + ')'; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(-7, -74); ctx.bezierCurveTo(-30, -70, -40, -54, -36, -42); ctx.bezierCurveTo(-40, -30, -30, -14, -7, -10); ctx.stroke();
    ctx.strokeStyle = 'rgba(215,255,250,' + Math.min(1, rimA) + ')'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-7, -74); ctx.bezierCurveTo(-30, -70, -40, -54, -36, -42); ctx.bezierCurveTo(-40, -30, -30, -14, -7, -10); ctx.stroke();
    // 칼날 룬 3개
    ctx.strokeStyle = 'rgba(160,250,240,' + (0.5 + 0.45 * glow) + ')'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    drawRune(ctx, -18, -54, 0, t); drawRune(ctx, -23, -42, 1, t); drawRune(ctx, -18, -30, 2, t);
    // v4 웹 참고(Norse bearded axe · Urnes knotwork 인터레이스): 칼날 면에 꼬임 매끔 음각 (이중선)
    for (var ki = 0; ki < 3; ki++) {
      var ky = -58 + ki * 12;
      ctx.strokeStyle = 'rgba(16, 28, 36, 0.5)'; ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(-11, ky); ctx.bezierCurveTo(-17, ky - 5, -23, ky + 3.4, -29 + ki * 1.5, ky - 0.6); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,250,245,' + (0.15 + 0.13 * glow).toFixed(2) + ')'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(-11, ky + 1.5); ctx.bezierCurveTo(-17, ky - 3.2, -23, ky + 4.8, -29 + ki * 1.5, ky + 0.8); ctx.stroke();
    }
    // 칼날 외곽선 (v4: 굵고 선명한 잉크)
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -74); ctx.bezierCurveTo(-30, -70, -40, -54, -36, -42); ctx.bezierCurveTo(-40, -30, -30, -14, -7, -10); ctx.stroke();

    // ── 가시 박힌 망치 등판 (오른쪽 +x) ──
    function platePath() {
      ctx.beginPath();
      ctx.moveTo(6, -60); ctx.lineTo(22, -56); ctx.lineTo(31, -47); ctx.lineTo(28, -42); ctx.lineTo(31, -37); ctx.lineTo(22, -28); ctx.lineTo(6, -24); ctx.closePath();
    }
    platePath();
    ctx.fillStyle = lg(ctx, 6, -60, 31, -24, [0, '#e9f3f9', 0.35, '#a9bcc9', 0.68, '#556775', 1, '#1b252d']);
    ctx.fill();
    ctx.save(); platePath(); ctx.clip(); drawNoiseTable(ctx, AXE_NOISE, 0.8); ctx.restore();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    // v4: 금빛 림 라이트 (등판 상단 모서리)
    ctx.strokeStyle = 'rgba(255,224,150,' + (0.6 + 0.32 * Math.min(1, glow)).toFixed(2) + ')'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(7.5, -58.6); ctx.lineTo(21.5, -54.8); ctx.lineTo(29, -47); ctx.stroke();
    // 등판 위 작은 가시 3개
    ctx.fillStyle = '#c7d8e2';
    ctx.beginPath(); ctx.moveTo(15, -56); ctx.lineTo(19, -63); ctx.lineTo(22, -55); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(24, -49); ctx.lineTo(32, -49); ctx.lineTo(25, -44); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(16, -28); ctx.lineTo(20, -21); ctx.lineTo(23, -29); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,245,230,' + (0.35 + 0.35 * glow) + ')'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(9, -52); ctx.lineTo(22, -48); ctx.stroke();

    // 머리 중심 룬 홈 (청록 뇌광)
    ctx.fillStyle = 'rgba(8,18,24,0.6)'; ctx.fillRect(-4.5, -46, 9, 8);
    ctx.strokeStyle = 'rgba(170,255,245,' + (0.55 + 0.4 * glow) + ')'; ctx.lineWidth = 1.5;
    drawRune(ctx, 0, -42, 2, t);
    ctx.restore();
  }

  /* ══════════════════════════════ 번개(분기형 플라즈마) ══════════════════════════════ */
  function boltPoints(x1, y1, x2, y2, seed, disp, steps) {
    var r = rng(seed || 1);
    var pts = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    var d = disp === undefined ? Math.hypot(x2 - x1, y2 - y1) * 0.16 : disp;
    var n = steps === undefined ? 4 : steps;
    for (var s = 0; s < n; s++) {
      var np = [pts[0]];
      for (var i = 0; i < pts.length - 1; i++) {
        var a = pts[i], b = pts[i + 1];
        var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
        var off = (r() - 0.5) * 2 * d;
        np.push({ x: (a.x + b.x) / 2 - dy / len * off, y: (a.y + b.y) / 2 + dx / len * off });
        np.push(b);
      }
      pts = np; d *= 0.52;
    }
    return pts;
  }
  function strokePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  function drawBolt(ctx, pts, opt) {
    opt = opt || {};
    var w = opt.width || 3, glow = opt.glow === undefined ? 1 : opt.glow;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (glow > 0) {
      ctx.strokeStyle = 'rgba(50,140,255,' + (0.22 * glow) + ')'; ctx.lineWidth = w * 6.5; strokePoly(ctx, pts);
      ctx.strokeStyle = 'rgba(95,190,255,' + (0.5 * glow) + ')'; ctx.lineWidth = w * 2.7; strokePoly(ctx, pts);
    }
    ctx.strokeStyle = opt.color || '#a9e8ff'; ctx.lineWidth = w; strokePoly(ctx, pts);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(0.8, w * 0.44); strokePoly(ctx, pts);
    ctx.restore();
  }
  // 메인 볼트 + 가지들
  function drawLightning(ctx, x1, y1, x2, y2, seed, opt) {
    opt = opt || {};
    var r = rng((seed || 1) * 7919 + 13);
    var main = boltPoints(x1, y1, x2, y2, seed, undefined, 4);
    drawBolt(ctx, main, opt);
    var branches = opt.branches === undefined ? 3 : opt.branches;
    var dx = x2 - x1, dy = y2 - y1, base = Math.atan2(dy, dx);
    for (var b = 0; b < branches; b++) {
      var idx = Math.floor(main.length * (0.2 + r() * 0.6));
      var p = main[idx] || main[0];
      var ang = base + (r() < 0.5 ? -1 : 1) * (0.45 + r() * 0.65);
      var len = Math.hypot(dx, dy) * (0.18 + r() * 0.22);
      var bp = boltPoints(p.x, p.y, p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len, seed * 3 + b * 17, len * 0.2, 3);
      drawBolt(ctx, bp, { width: (opt.width || 3) * 0.42, glow: (opt.glow === undefined ? 1 : opt.glow) * 0.8 });
    }
    return main;
  }

  function drawRing(ctx, x, y, r, alpha, color, width) {
    if (r <= 0 || alpha <= 0) return;
    var a = clamp(alpha, 0, 1), w = width || 3;
    ctx.save();
    ctx.globalAlpha = a;
    // v4: 크리스프 잉크 외곽선 → 컬러 링 → 화이트 핫 림 (충격파 링이 더 선명하게)
    ctx.strokeStyle = 'rgba(3,6,10,0.55)'; ctx.lineWidth = w + 2.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = color || 'rgba(150,225,255,1)'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = Math.max(0.8, w * 0.32);
    ctx.beginPath(); ctx.arc(x, y, Math.max(1, r - w * 0.28), 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawPalmOrb(ctx, x, y, r, t, power) {
    power = power === undefined ? 1 : power;
    if (power <= 0.01) return;
    ctx.save();
    ctx.fillStyle = rg(ctx, x, y, 0, x, y, r * 2.8, [0, 'rgba(255,255,255,' + (0.95 * power) + ')', 0.2, 'rgba(165,235,255,' + (0.8 * power) + ')', 0.5, 'rgba(60,150,255,' + (0.34 * power) + ')', 1, 'rgba(20,60,160,0)']);
    ctx.beginPath(); ctx.arc(x, y, r * 2.8, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(225,248,255,' + (0.85 * power) + ')';
    for (var i = 0; i < 3; i++) {
      var a0 = t * (4 + i * 1.7) + i * 2.1;
      ctx.lineWidth = Math.max(1, r * 0.11);
      ctx.beginPath(); ctx.arc(x, y, r * (0.72 + i * 0.28), a0, a0 + 1.5); ctx.stroke();
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 1인칭 가상 손 ══════════════════════════════ */
  // gesture: 'open' | 'fist' | 'point' | 'pinch' | 'cupped' | 'ult'
  var POSES = {
    open:  { f: [[0.06, 0.05, 0.03], [-0.02, 0.02, 0.02], [0.08, 0.05, 0.03], [0.20, 0.12, 0.07]], len: [1, 1, 1], thumb: [-0.66, -0.42, -0.22], tl: [1, 0.95, 0.85] },
    palm:  { f: [[0.10, 0.06, 0.02], [0.0, 0.03, 0.02], [0.10, 0.06, 0.03], [0.26, 0.15, 0.08]], len: [1.06, 1.06, 1.06], thumb: [-0.95, -0.62, -0.36], tl: [1, 0.95, 0.88] },
    fist:  { f: [[1.15, 2.2, 2.6], [1.15, 2.2, 2.6], [1.12, 2.2, 2.6], [1.05, 2.1, 2.5]], len: [0.52, 0.42, 0.36], thumb: [0.62, 1.42, 1.8], tl: [0.95, 0.85, 0.75] },
    point: { f: [[0.04, 0.03, 0.02], [1.15, 2.2, 2.6], [1.12, 2.2, 2.6], [1.05, 2.1, 2.5]], len: [1.08, 0.52, 0.36], thumb: [0.62, 1.42, 1.8], tl: [0.95, 0.85, 0.75] },
    pinch: { f: [[0.38, 0.52, 0.92], [1.12, 2.2, 2.6], [1.1, 2.2, 2.6], [1.02, 2.1, 2.5]], len: [0.88, 0.42, 0.36], thumb: [-0.62, -0.12, 0.42], tl: [0.95, 0.86, 0.76] },
    cupped:{ f: [[0.5, 0.55, 0.4], [0.42, 0.5, 0.36], [0.5, 0.56, 0.4], [0.6, 0.62, 0.42]], len: [0.86, 0.9, 0.86, 0.78], thumb: [-0.85, -0.5, -0.25], tl: [0.85, 0.8, 0.72] }
  };
  var FINGER_LEN = [32, 36, 32, 25];   // 단위 px (size 120 기준)
  var FINGER_X = [-20, -7, 7, 20];

  function drawHand(ctx, x, y, gesture, t, opt) {
    opt = opt || {};
    var pose = POSES[gesture] || POSES.open;
    var size = opt.size || 120;
    var sc = size / 120;
    var energy = opt.energy || 0; // 0..1 손에 깃든 푸른 기운
    var t2 = t || 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale((opt.mirror ? -1 : 1) * sc, sc);

    // ── 손목·팔뚝 ──
    ctx.fillStyle = lg(ctx, -30, 0, 34, 0, [0, '#8e5c40', 0.35, '#e7b994', 0.6, '#c08a64', 1, '#6d4530']);
    ctx.beginPath();
    ctx.moveTo(-25, 46); ctx.quadraticCurveTo(-27, 86, -34, 150);
    ctx.lineTo(36, 150); ctx.quadraticCurveTo(28, 86, 26, 46); ctx.closePath(); ctx.fill();
    if (opt.sleeve) {
      // 🧑 기본 사람: 캐주얼 맨투맨 소매 (장식 · 갑옷 없음)
      ctx.fillStyle = lg(ctx, -30, 0, 32, 0, [0, '#2f4a68', 0.45, '#5b84ad', 0.7, '#3f6186', 1, '#22364d']);
      ctx.beginPath(); ctx.moveTo(-27, 80); ctx.lineTo(28, 80); ctx.lineTo(36, 128); ctx.lineTo(-34, 128); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(220,240,255,0.22)';
      ctx.beginPath(); ctx.moveTo(-27, 80); ctx.lineTo(28, 80); ctx.lineTo(30, 92); ctx.lineTo(-29, 92); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(150,190,225,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-28, 86); ctx.lineTo(29, 86); ctx.stroke();
    } else {
      // 가죽 손목 보호대 (번개 전사)
      ctx.fillStyle = lg(ctx, -30, 0, 32, 0, [0, '#2a1d16', 0.4, '#6c4a32', 0.62, '#4a3122', 1, '#1c120d']);
      ctx.beginPath(); ctx.moveTo(-26, 86); ctx.lineTo(27, 86); ctx.lineTo(33, 128); ctx.lineTo(-31, 128); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(210,170,110,0.4)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-27, 92); ctx.lineTo(28, 92); ctx.stroke();
    }
    // 팔뚝 번개 무늬
    if (energy > 0.03) {
      ctx.strokeStyle = 'rgba(130,220,255,' + (0.55 * energy) + ')'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 104); ctx.lineTo(-4, 112); ctx.lineTo(-10, 120); ctx.lineTo(0, 124);
      ctx.moveTo(8, 100); ctx.lineTo(14, 110); ctx.lineTo(8, 116);
      ctx.stroke();
    }

    // ── 손바닥 ──
    var palmGrad = lg(ctx, -36, -30, 32, 40, [0, energy > 0.3 ? '#d9e9f2' : '#f2c8a6', 0.4, '#d79d76', 1, '#8a593d']);
    ctx.fillStyle = palmGrad;
    ctx.beginPath();
    ctx.moveTo(-30, 30);
    ctx.quadraticCurveTo(-38, -6, -27, -27);
    ctx.quadraticCurveTo(-14, -36, 0, -30);
    ctx.quadraticCurveTo(14, -36, 27, -27);
    ctx.quadraticCurveTo(36, -6, 30, 30);
    ctx.quadraticCurveTo(28, 46, 22, 56);
    ctx.lineTo(-22, 56);
    ctx.quadraticCurveTo(-28, 46, -30, 30);
    ctx.closePath(); ctx.fill();
    // 손바닥 주름
    ctx.strokeStyle = 'rgba(110,62,40,0.3)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-22, 2); ctx.quadraticCurveTo(-4, 8, 14, -4);
    ctx.moveTo(-18, 22); ctx.quadraticCurveTo(2, 12, 22, 20);
    ctx.stroke();
    // 손바닥 에너지 코어
    if (energy > 0.05) {
      ctx.fillStyle = rg(ctx, 0, 2, 0, 0, 2, 34, [0, 'rgba(235,250,255,' + (0.85 * energy) + ')', 0.3, 'rgba(120,210,255,' + (0.55 * energy) + ')', 1, 'rgba(40,120,255,0)']);
      ctx.beginPath(); ctx.arc(0, 2, 34, 0, TAU); ctx.fill();
    }

    // ── 손가락 (4개) ──
    var skinStops = [0, '#f4cba9', 0.55, '#c98f68', 1, '#7c4d34'];
    function drawSeg(x0, y0, x1, y1, w, skin) {
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(70,38,24,0.85)'; ctx.lineWidth = w + 3.2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = skin; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,232,210,0.3)'; ctx.lineWidth = Math.max(1, w * 0.26);
      ctx.beginPath(); ctx.moveTo(x0 - w * 0.16, y0); ctx.lineTo(x1 - w * 0.16, y1); ctx.stroke();
    }
    for (var fi = 0; fi < 4; fi++) {
      var seg = pose.f[fi], lm = pose.len[fi] || 1;
      var fx = FINGER_X[fi], fy = -26;
      var ang = 0;
      var len = FINGER_LEN[fi] * lm;
      for (var s = 0; s < 3; s++) {
        ang += seg[s];
        var sl = len * [0.44, 0.32, 0.26][s];
        var nx = fx + Math.sin(ang) * sl, ny = fy - Math.cos(ang) * sl;
        drawSeg(fx, fy, nx, ny, [14.5, 13, 11.5][s] * (1 - fi * 0.045), '#e2ad86');
        fx = nx; fy = ny;
      }
      // 손톱 (펴진 손가락만)
      if (gesture !== 'fist' && !(gesture === 'point' && fi > 0) && !(gesture === 'pinch' && fi > 0)) {
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(90,50,34,0.55)';
        ctx.beginPath(); ctx.ellipse(0.2, -3.4, 4.7, 6.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,232,222,0.92)';
        ctx.beginPath(); ctx.ellipse(0, -3.2, 3.8, 5.6, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
    // 손가락 관절(주먹 쥔 손가락 마디) 하이라이트
    if (gesture === 'fist' || gesture === 'point' || gesture === 'pinch') {
      ctx.fillStyle = 'rgba(245,205,175,0.5)';
      for (var ki = 1; ki < 4; ki++) {
        if (gesture === 'point' && ki === 0) continue;
        if (gesture === 'pinch' && ki === 0) continue;
        ctx.beginPath(); ctx.ellipse(FINGER_X[ki], -31, 7.5, 5, 0, 0, TAU); ctx.fill();
      }
    }

    // ── 엄지 ──
    var tx = -30, ty = 18, tang = 0;
    for (var ts = 0; ts < 3; ts++) {
      tang += pose.thumb[ts];
      var tl = 25 * (pose.tl[ts] || 1);
      var tnx = tx + Math.sin(tang) * tl, tny = ty - Math.cos(tang) * tl;
      drawSeg(tx, ty, tnx, tny, [16.5, 14.5, 12.5][ts], '#e0a880');
      tx = tnx; ty = tny;
    }
    // 손등/가장자리 푸른 림라이트
    if (opt.energy > 0.25) {
      ctx.strokeStyle = 'rgba(170,232,255,' + (0.45 * opt.energy) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-31, 26); ctx.quadraticCurveTo(-36, -6, -26, -25); ctx.stroke();
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 아이기스 가드 (방패 전사) ══════════════════════════════ */
  function drawAegis(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = (scale || 1) * 1.0; // 단위: 총신장 150
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S, S);
    // v4: 부드러운 접지 그림자 (사전 베이크 스프라이트)
    drawSoftShadow(ctx, 0, 2, 52, 12, 0.64);
    var bob = Math.sin(t * 2.4) * 1.5;

    // ── 다리 ──
    for (var li = 0; li < 2; li++) {
      var lx = li ? 17 : -17;
      ctx.fillStyle = lg(ctx, lx - 12, 0, lx + 12, 0, [0, '#1d242b', 0.35, '#8a97a4', 0.55, '#5c6874', 1, '#141a20']);
      ctx.beginPath(); ctx.moveTo(lx - 12, -60); ctx.lineTo(lx + 12, -60); ctx.lineTo(lx + 10, -8); ctx.lineTo(lx - 10, -8); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2; ctx.stroke();   // v4: 잉크 외곽선
      // 무릎 금장
      ctx.fillStyle = lg(ctx, lx - 10, 0, lx + 10, 0, [0, '#8a6420', 0.45, '#f0c869', 1, '#6d4c16']);
      ctx.beginPath(); ctx.ellipse(lx, -60, 12.5, 8, 0, 0, TAU); ctx.fill();
      // 부츠
      ctx.fillStyle = '#232a31';
      ctx.beginPath(); ctx.moveTo(lx - 12, -12); ctx.lineTo(lx + 12, -12); ctx.lineTo(lx + 15, 0); ctx.lineTo(lx - 15, 0); ctx.closePath(); ctx.fill();
    }
    ctx.translate(0, bob);

    // ── 허리 갑옷(타셋) ──
    ctx.fillStyle = '#3b2a1c';
    for (var ti = -2; ti <= 2; ti++) {
      ctx.fillStyle = ti % 2 ? '#5c4630' : '#4a3826';
      ctx.beginPath(); ctx.moveTo(ti * 13 - 6, -86); ctx.lineTo(ti * 13 + 6, -86); ctx.lineTo(ti * 13 + 5, -56); ctx.lineTo(ti * 13 - 5, -56); ctx.closePath(); ctx.fill();
    }
    // ── 흉갑 ──
    ctx.fillStyle = lg(ctx, -34, -130, 30, -84, [0, '#e6edf3', 0.25, '#9daab7', 0.55, '#5a6672', 0.85, '#242c34', 1, '#141a20']);
    ctx.beginPath();
    ctx.moveTo(-31, -84); ctx.lineTo(31, -84);
    ctx.quadraticCurveTo(38, -104, 32, -124);
    ctx.lineTo(14, -130); ctx.lineTo(-14, -130);
    ctx.lineTo(-32, -124);
    ctx.quadraticCurveTo(-38, -104, -31, -84);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // v4: 청록 림 라이트 (오른쪽 흉갑 가장자리)
    ctx.strokeStyle = 'rgba(150,232,255,0.62)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(31, -84); ctx.quadraticCurveTo(38, -104, 32, -124); ctx.stroke();
    // 가슴 문양 (빛나는 다이아몬드)
    ctx.fillStyle = rg(ctx, 0, -106, 0, 0, -106, 24, [0, 'rgba(190,240,255,0.95)', 0.5, 'rgba(70,170,255,0.55)', 1, 'rgba(30,90,200,0)']);
    ctx.beginPath(); ctx.arc(0, -106, 24, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d9f4ff';
    ctx.beginPath(); ctx.moveTo(0, -117); ctx.lineTo(9, -106); ctx.lineTo(0, -95); ctx.lineTo(-9, -106); ctx.closePath(); ctx.fill();
    // 금장 벨트
    ctx.fillStyle = lg(ctx, 0, -88, 0, -80, [0, '#f3cc72', 0.5, '#c4952f', 1, '#6f5015']);
    ctx.fillRect(-32, -88, 64, 8);
    // ── 견갑 (어깨 장갑) ──
    for (var si = -1; si <= 1; si += 2) {
      ctx.fillStyle = lg(ctx, si * 30, -140, si * 52, -112, [0, '#e9f0f5', 0.4, '#8e9ba8', 0.8, '#2c343d', 1, '#161c22']);
      ctx.beginPath(); ctx.ellipse(si * 39, -122, 20, 17, si * 0.25, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();   // v4: 잉크 외곽선
      ctx.strokeStyle = 'rgba(240,200,105,0.85)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(si * 39, -122, 18, 15, si * 0.25, 0.4, 2.6 + si * 0.2); ctx.stroke();
    }
    // ── 오른팔 + 창 ──
    ctx.strokeStyle = '#727f8c'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(40, -118); ctx.lineTo(50, -94); ctx.stroke();
    ctx.strokeStyle = '#323a43'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(52, -176); ctx.lineTo(52, -22); ctx.stroke();
    // 창끝
    ctx.fillStyle = lg(ctx, 42, 0, 62, 0, [0, '#f4f8fb', 0.5, '#9fb0bf', 1, '#4a5865']);
    ctx.beginPath(); ctx.moveTo(52, -204); ctx.lineTo(60, -178); ctx.lineTo(52, -170); ctx.lineTo(44, -178); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rg(ctx, 52, -190, 0, 52, -190, 22, [0, 'rgba(150,230,255,0.8)', 1, 'rgba(50,140,255,0)']);
    ctx.beginPath(); ctx.arc(52, -190, 22, 0, TAU); ctx.fill();
    // ── 왼팔 + 방패 ──
    ctx.strokeStyle = '#727f8c'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-40, -116); ctx.lineTo(-46, -96); ctx.stroke();
    // 방패 본체
    var shx = -46, shy = -94, shr = 42;
    ctx.fillStyle = lg(ctx, shx - shr, shy - shr, shx + shr, shy + shr, [0, '#dbe4ec', 0.4, '#8b98a5', 0.75, '#3a444e', 1, '#171d24']);
    ctx.beginPath(); ctx.arc(shx, shy, shr, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.6; ctx.stroke();   // v4: 잉크 외곽선
    ctx.strokeStyle = lg(ctx, shx - shr, shy - shr, shx + shr, shy + shr, [0, '#ffe49a', 0.5, '#d3a43c', 1, '#6d4c16']);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(shx, shy, shr - 3, 0, TAU); ctx.stroke();
    // 방패 에너지막
    ctx.fillStyle = rg(ctx, shx, shy, 2, shx, shy, shr - 8, [0, 'rgba(210,248,255,0.75)', 0.4, 'rgba(90,190,255,0.45)', 1, 'rgba(20,70,160,0.25)']);
    ctx.beginPath(); ctx.arc(shx, shy, shr - 8, 0, TAU); ctx.fill();
    // 육각 무늬
    ctx.strokeStyle = 'rgba(200,240,255,0.5)'; ctx.lineWidth = 1.2;
    for (var hx = 0; hx < 1; hx++) {
      for (var ring = 1; ring <= 2; ring++) {
        ctx.beginPath();
        for (var k = 0; k <= 6; k++) {
          var a = k * Math.PI / 3 + (ring === 2 ? 0.5 : 0);
          var px = shx + Math.cos(a) * ring * 11, py = shy + Math.sin(a) * ring * 11;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }
    // 방패 중심 문양
    ctx.fillStyle = 'rgba(225,248,255,0.95)';
    ctx.beginPath(); ctx.moveTo(shx, shy - 10); ctx.lineTo(shx + 8, shy); ctx.lineTo(shx, shy + 10); ctx.lineTo(shx - 8, shy); ctx.closePath(); ctx.fill();
    // 방패 피격 균열
    var hit = opt.shieldHit || 0;
    if (hit > 0.02) {
      ctx.strokeStyle = 'rgba(255,255,255,' + clamp(hit, 0, 1) + ')'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(shx - 22, shy - 18); ctx.lineTo(shx - 8, shy - 4); ctx.lineTo(shx - 16, shy + 8); ctx.lineTo(shx - 4, shy + 18);
      ctx.moveTo(shx + 14, shy - 20); ctx.lineTo(shx + 6, shy - 6); ctx.lineTo(shx + 18, shy + 4);
      ctx.stroke();
    }
    // ── 투구 ──
    ctx.fillStyle = lg(ctx, -16, -160, 14, -128, [0, '#f0f5f9', 0.35, '#97a4b1', 0.7, '#3e4852', 1, '#1a2027']);
    ctx.beginPath();
    ctx.moveTo(-16, -130); ctx.lineTo(-15, -146);
    ctx.quadraticCurveTo(0, -162, 15, -146);
    ctx.lineTo(16, -130); ctx.lineTo(6, -128); ctx.lineTo(5, -136); ctx.lineTo(-5, -136); ctx.lineTo(-6, -128);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // v4: 금빛 투구 림 라이트
    ctx.strokeStyle = 'rgba(255,226,150,0.7)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-15, -146); ctx.quadraticCurveTo(0, -161, 15, -146); ctx.stroke();
    // 눈 슬릿 발광
    ctx.fillStyle = 'rgba(140,235,255,0.95)';
    ctx.fillRect(-11, -143, 7, 2.6); ctx.fillRect(4, -143, 7, 2.6);
    ctx.fillStyle = rg(ctx, 0, -142, 0, 0, -142, 20, [0, 'rgba(120,220,255,0.55)', 1, 'rgba(40,120,255,0)']);
    ctx.beginPath(); ctx.arc(0, -142, 20, 0, TAU); ctx.fill();
    // 투구 깃털
    ctx.fillStyle = '#b8343a';
    ctx.beginPath();
    ctx.moveTo(0, -160); ctx.quadraticCurveTo(-8, -182, -26, -176);
    ctx.quadraticCurveTo(-10, -170, -2, -158); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e2605a';
    ctx.beginPath(); ctx.moveTo(-2, -160); ctx.quadraticCurveTo(-10, -176, -22, -172); ctx.quadraticCurveTo(-10, -166, -3, -158); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ══════════════════════════════ 크롬 메카 (호버 메카) ══════════════════════════════ */
  function drawMech(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = (scale || 1) * 1.0;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S, S);
    var hover = 18 + Math.sin(t * 2.6) * 4;
    ctx.translate(0, -hover);
    // v4: 부드러운 접지 그림자 (호버 — 사전 베이크 스프라이트)
    drawSoftShadow(ctx, 0, hover + 2, 54, 10, 0.5);
    // 추진기 화염
    for (var th = -1; th <= 1; th += 2) {
      var fx = th * 22, fy = -6;
      var fl = 34 + Math.sin(t * 18 + th) * 6;
      ctx.fillStyle = lg(ctx, 0, fy, 0, fy + fl, [0, 'rgba(220,250,255,0.95)', 0.35, 'rgba(90,200,255,0.75)', 1, 'rgba(30,90,255,0)']);
      ctx.beginPath(); ctx.moveTo(fx - 11, fy); ctx.lineTo(fx + 11, fy); ctx.lineTo(fx + 2, fy + fl); ctx.lineTo(fx - 2, fy + fl); ctx.closePath(); ctx.fill();
    }
    // ── 다리 (유압 스트럿) ──
    for (var li = -1; li <= 1; li += 2) {
      var lx = li * 21;
      ctx.fillStyle = lg(ctx, lx - 10, 0, lx + 10, 0, [0, '#222a32', 0.4, '#9fadba', 0.62, '#5a6672', 1, '#131920']);
      ctx.beginPath(); ctx.moveTo(lx - 11, -62); ctx.lineTo(lx + 11, -62); ctx.lineTo(lx + 8, -34); ctx.lineTo(lx - 8, -34); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2; ctx.stroke();   // v4: 잉크 외곽선
      ctx.fillStyle = lg(ctx, lx - 8, 0, lx + 8, 0, [0, '#2a333c', 0.45, '#c6d2dd', 1, '#1a2128']);
      ctx.fillRect(lx - 5, -36, 10, 22);
      ctx.fillStyle = '#1b2128';
      ctx.beginPath(); ctx.moveTo(lx - 10, -16); ctx.lineTo(lx + 10, -16); ctx.lineTo(lx + 8, -4); ctx.lineTo(lx - 8, -4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(140,230,255,0.85)';
      ctx.fillRect(lx - 6, -8, 12, 3);
    }
    // ── 골반 블록 ──
    ctx.fillStyle = lg(ctx, -26, -76, 26, -58, [0, '#4a5560', 0.5, '#c2ced9', 0.72, '#5d6a77', 1, '#1d242c']);
    ctx.beginPath(); ctx.moveTo(-24, -60); ctx.lineTo(24, -60); ctx.lineTo(28, -74); ctx.lineTo(-28, -74); ctx.closePath(); ctx.fill();
    // ── 몸통 (크롬 장갑) ──
    var torsoGrad = lg(ctx, -42, -132, 38, -68, [0, '#3b4550', 0.18, '#aab7c4', 0.34, '#f6fafd', 0.48, '#b9c6d3', 0.7, '#5f6c79', 0.9, '#242c35', 1, '#12171d']);
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.moveTo(-36, -72); ctx.lineTo(36, -72);
    ctx.quadraticCurveTo(46, -100, 38, -126);
    ctx.lineTo(18, -134); ctx.lineTo(-18, -134);
    ctx.lineTo(-38, -126);
    ctx.quadraticCurveTo(-46, -100, -36, -72);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // v4: 청록 림 라이트 (오른쪽 몸통 가장자리)
    ctx.strokeStyle = 'rgba(150,235,255,0.62)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(36, -73); ctx.quadraticCurveTo(45.5, -100, 37.5, -125); ctx.stroke();
    // 장갑 패널 라인
    ctx.strokeStyle = 'rgba(10,14,18,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-30, -88); ctx.lineTo(30, -88);
    ctx.moveTo(-8, -126); ctx.lineTo(-10, -74);
    ctx.moveTo(8, -126); ctx.lineTo(10, -74);
    ctx.stroke();
    // 가슴 코어 (맥동)
    var pulse = 0.7 + 0.3 * Math.sin(t * 5);
    ctx.fillStyle = rg(ctx, 0, -102, 0, 0, -102, 22, [0, 'rgba(200,245,255,' + (0.95 * pulse) + ')', 0.5, 'rgba(70,180,255,' + (0.6 * pulse) + ')', 1, 'rgba(20,80,200,0)']);
    ctx.beginPath(); ctx.arc(0, -102, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = '#dff7ff';
    ctx.beginPath(); ctx.arc(0, -102, 6, 0, TAU); ctx.fill();
    // 배기 그릴
    ctx.fillStyle = 'rgba(8,12,16,0.7)'; ctx.fillRect(-26, -82, 52, 6);
    ctx.fillStyle = 'rgba(120,225,255,0.8)';
    for (var gv = 0; gv < 5; gv++) ctx.fillRect(-23 + gv * 10.5, -80.5, 6, 2.4);
    // ── 어깨 포드 + 캐논 ──
    for (var si = -1; si <= 1; si += 2) {
      ctx.fillStyle = lg(ctx, si * 34, -140, si * 58, -108, [0, '#e8eff5', 0.35, '#8b98a6', 0.7, '#3a4450', 1, '#161c23']);
      ctx.beginPath(); ctx.moveTo(si * 34, -136); ctx.lineTo(si * 54, -126); ctx.lineTo(si * 54, -108); ctx.lineTo(si * 34, -116); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();   // v4: 잉크 외곽선
      // 캐논 포신
      ctx.strokeStyle = '#2c353e'; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(si * 50, -118); ctx.lineTo(si * 66, -146); ctx.stroke();
      ctx.strokeStyle = '#9aa8b6'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(si * 50, -120); ctx.lineTo(si * 64, -144); ctx.stroke();
      ctx.fillStyle = 'rgba(140,235,255,0.95)';
      ctx.beginPath(); ctx.arc(si * 67, -148, 4.5, 0, TAU); ctx.fill();
      ctx.fillStyle = rg(ctx, si * 67, -148, 0, si * 67, -148, 14, [0, 'rgba(120,225,255,0.6)', 1, 'rgba(40,120,255,0)']);
      ctx.beginPath(); ctx.arc(si * 67, -148, 14, 0, TAU); ctx.fill();
      // 팔 (손톱 블레이드)
      ctx.strokeStyle = '#67737f'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(si * 42, -112); ctx.lineTo(si * 47, -84); ctx.stroke();
      ctx.fillStyle = '#bcc9d6';
      ctx.beginPath(); ctx.moveTo(si * 44, -82); ctx.lineTo(si * 52, -58); ctx.lineTo(si * 40, -78); ctx.closePath(); ctx.fill();
    }
    // ── 머리 (돔 + 발광 바이저) ──
    ctx.fillStyle = lg(ctx, -18, -162, 14, -132, [0, '#f2f7fa', 0.4, '#9eacb9', 0.75, '#46525e', 1, '#1a2129']);
    ctx.beginPath();
    ctx.moveTo(-18, -134); ctx.quadraticCurveTo(-20, -158, 0, -162); ctx.quadraticCurveTo(20, -158, 18, -134);
    ctx.lineTo(10, -132); ctx.lineTo(-10, -132); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // v4: 청록 림 라이트 (헤드 돔)
    ctx.strokeStyle = 'rgba(160,240,255,0.72)'; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(-17.5, -140); ctx.quadraticCurveTo(-19, -157, 0, -161); ctx.stroke();
    // 바이저
    ctx.fillStyle = 'rgba(10,16,22,0.9)';
    ctx.beginPath(); ctx.moveTo(-15, -146); ctx.lineTo(15, -146); ctx.lineTo(12, -138); ctx.lineTo(-12, -138); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(150,240,255,' + (0.8 + 0.2 * Math.sin(t * 6)) + ')';
    ctx.fillRect(-11, -144, 22, 3.2);
    ctx.fillStyle = rg(ctx, 0, -142, 0, 0, -142, 26, [0, 'rgba(110,220,255,0.5)', 1, 'rgba(30,100,255,0)']);
    ctx.beginPath(); ctx.arc(0, -142, 26, 0, TAU); ctx.fill();
    // 안테나 + 적색 점멸등
    ctx.strokeStyle = '#7d8a97'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(12, -160); ctx.lineTo(20, -180); ctx.stroke();
    ctx.fillStyle = 'rgba(255,90,90,' + (0.45 + 0.55 * Math.abs(Math.sin(t * 4))) + ')';
    ctx.beginPath(); ctx.arc(20, -180, 3.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  /* ══════════════════════════════ 공룡들 ══════════════════════════════ */
  // 티라노사우루스: feet at (x, baseY), facing +x (opt.flip=-1 이면 왼쪽), 단위 100 = 키 100
  function drawTRex(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = (scale || 1); // px per 100 unit? 여기선 scale 자체가 px/unit*100
    var flip = opt.flip === -1 ? -1 : 1;
    var headAng = opt.head || 0;
    var jaw = opt.jaw === undefined ? (0.12 + 0.08 * Math.abs(Math.sin(t * 1.6))) : opt.jaw;
    var walk = opt.walk === undefined ? t * 5 : opt.walk;
    var bob = Math.sin(walk * 2) * 0.7;
    var base = opt.tint || '#243024';
    var dark = '#131b15', mid = '#2c3b2c', belly = '#3f5038', light = '#55694a';

    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S * flip / 100, S / 100);
    // 바닥 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(-4, 0, 40, 5, 0, 0, TAU); ctx.fill();

    // ── 꼬리 (뿌리에서 흔들) ──
    ctx.save();
    ctx.translate(-16, -32 + bob);
    ctx.rotate(Math.sin(t * 1.8) * 0.05);
    ctx.translate(16, 32 - bob);
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-16, -42 + bob); ctx.quadraticCurveTo(-36, -38 + bob, -58, -20);
    ctx.quadraticCurveTo(-37, -28 + bob, -15, -26 + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(6,10,8,0.6)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-18, -40 + bob); ctx.quadraticCurveTo(-36, -36 + bob, -56, -21); ctx.stroke();
    ctx.restore();

    // ── 뒷다리 (어둡게) ──
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var sw = Math.sin(walk);
    // 먼 쪽 다리
    ctx.strokeStyle = dark; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-2, -36 + bob); ctx.lineTo(6 + sw * 3.5, -19); ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(6 + sw * 3.5, -19); ctx.lineTo(-2 - sw * 2.5, -4); ctx.stroke();
    ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(-2 - sw * 2.5, -4); ctx.lineTo(10 - sw * 2, -1.2); ctx.stroke();

    // ── 몸통 ──
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-22, -38 + bob);
    ctx.quadraticCurveTo(-24, -50 + bob, -8, -56 + bob);
    ctx.quadraticCurveTo(8, -60 + bob, 20, -52 + bob);
    ctx.quadraticCurveTo(30, -44 + bob, 24, -32 + bob);
    ctx.quadraticCurveTo(12, -22 + bob, -2, -24 + bob);
    ctx.quadraticCurveTo(-18, -26 + bob, -22, -38 + bob);
    ctx.closePath(); ctx.fill();
    // 배 밝은 면
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.moveTo(-14, -28 + bob); ctx.quadraticCurveTo(4, -24 + bob, 22, -34 + bob);
    ctx.quadraticCurveTo(10, -22 + bob, -4, -23 + bob); ctx.closePath(); ctx.fill();
    // 등 줄무늬
    ctx.strokeStyle = 'rgba(8,12,9,0.6)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (var st = 0; st < 5; st++) {
      var sx = -18 + st * 8.5, sy = -49 + bob + Math.abs(st - 1.5) * 1.8;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 2.2, sy + 4.8); ctx.stroke();
    }
    // 피부 비늘 점
    ctx.fillStyle = 'rgba(120,150,110,0.14)';
    for (var ds = 0; ds < 18; ds++) {
      var rx = -20 + (ds * 13 % 46), ry = -52 + bob + (ds * 7 % 24);
      ctx.beginPath(); ctx.arc(rx, ry, 0.9, 0, TAU); ctx.fill();
    }

    // ── 목 ──
    ctx.strokeStyle = mid; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(16, -46 + bob); ctx.lineTo(27, -58 + bob); ctx.stroke();
    ctx.strokeStyle = belly; ctx.lineWidth = 5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(21, -44 + bob); ctx.lineTo(31, -54 + bob); ctx.stroke();
    ctx.lineCap = 'round';

    // ── 작은 팔 ──
    ctx.strokeStyle = mid; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(21, -40 + bob); ctx.lineTo(25, -33 + bob); ctx.lineTo(30, -32 + bob); ctx.stroke();
    ctx.strokeStyle = '#0f1612'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(30, -32 + bob); ctx.lineTo(32.5, -30 + bob); ctx.moveTo(30, -32 + bob); ctx.lineTo(32, -33.5 + bob); ctx.stroke();

    // ── 머리 ──
    ctx.save();
    ctx.translate(26, -58 + bob);
    ctx.rotate(headAng);
    // 두개골
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-7, -3); ctx.quadraticCurveTo(-4, -12, 6, -12);
    ctx.quadraticCurveTo(13, -12, 17, -7);
    ctx.lineTo(24, -5.5); ctx.quadraticCurveTo(26, -3.5, 23, -2);
    ctx.lineTo(15, -1.5); ctx.lineTo(4, -2); ctx.closePath(); ctx.fill();
    // 콧등 하이라이트
    ctx.strokeStyle = 'rgba(150,185,140,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-2, -10.5); ctx.quadraticCurveTo(8, -12, 16, -7.5); ctx.stroke();
    // 눈 (호박빛 발광)
    ctx.fillStyle = 'rgba(8,10,8,0.9)';
    ctx.beginPath(); ctx.ellipse(2.6, -7.8, 3.2, 2.5, -0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = rg(ctx, 2.6, -7.8, 0, 2.6, -7.8, 6, [0, 'rgba(255,220,120,1)', 0.4, 'rgba(255,150,40,0.9)', 1, 'rgba(255,90,0,0)']);
    ctx.beginPath(); ctx.arc(2.6, -7.8, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#120c05'; ctx.beginPath(); ctx.ellipse(2.9, -7.8, 0.8, 1.9, 0, 0, TAU); ctx.fill();
    // 콧구멍
    ctx.fillStyle = 'rgba(6,8,6,0.8)'; ctx.beginPath(); ctx.ellipse(21.5, -5, 1.3, 0.7, 0.3, 0, TAU); ctx.fill();
    // 윗니
    ctx.fillStyle = '#efe6cf';
    for (var ti = 0; ti < 6; ti++) {
      var tx = 7 + ti * 2.7, ty = -2.6 + ti * 0.1;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + 1.3, ty); ctx.lineTo(tx + 0.6, ty + 2.4); ctx.closePath(); ctx.fill();
    }
    // 아래턱 (hinge 기준 회전)
    ctx.save();
    ctx.translate(-1, -1.4);
    ctx.rotate(jaw);
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-2, 0); ctx.lineTo(16, 0.4); ctx.quadraticCurveTo(20, 1, 20.5, 3.4);
    ctx.quadraticCurveTo(16, 5.4, 8, 4.8); ctx.lineTo(-1, 3.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8dfc8';
    for (var tj = 0; tj < 5; tj++) {
      var jx = 2 + tj * 3.1, jy = 0.4;
      ctx.beginPath(); ctx.moveTo(jx, jy); ctx.lineTo(jx + 1.5, jy); ctx.lineTo(jx + 0.7, jy - 2.2); ctx.closePath(); ctx.fill();
    }
    // 혀/입속 어둠
    ctx.fillStyle = 'rgba(60,18,18,0.85)';
    ctx.beginPath(); ctx.ellipse(8, 1.5, 7, 1.6, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.restore();

    // ── 앞다리 (가까운 쪽, 밝게) ──
    ctx.strokeStyle = light; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(-8, -37 + bob); ctx.lineTo(2 + sw * 3.5, -21); ctx.stroke();
    ctx.strokeStyle = light; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(2 + sw * 3.5, -21); ctx.lineTo(-4 - sw * 2.5, -5.5); ctx.stroke();
    ctx.lineWidth = 5.6;
    ctx.beginPath(); ctx.moveTo(-4 - sw * 2.5, -5.5); ctx.lineTo(8 - sw * 2, -1.2); ctx.stroke();
    // 발톱
    ctx.strokeStyle = '#0c110d'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    for (var cw = 0; cw < 3; cw++) {
      ctx.beginPath(); ctx.moveTo(7 - sw * 2, -1.4); ctx.lineTo(11.5 - sw * 2, -0.4 + cw * 0.3); ctx.stroke();
    }
    // 허벅지 근육 하이라이트
    ctx.strokeStyle = 'rgba(120,150,115,0.22)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -42 + bob); ctx.quadraticCurveTo(-2, -34 + bob, 2, -23); ctx.stroke();
    // 전신 림라이트
    ctx.strokeStyle = 'rgba(170,205,180,0.28)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-18, -41 + bob); ctx.quadraticCurveTo(-22, -52 + bob, -6, -56.5 + bob); ctx.quadraticCurveTo(10, -60 + bob, 21, -51.5 + bob); ctx.stroke();
    ctx.restore();
  }

  function drawRaptor(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = scale || 1; // px per 100 unit (키 100 기준)
    var flip = opt.flip === -1 ? -1 : 1;
    var walk = opt.walk === undefined ? t * 7 : opt.walk;
    var sw = Math.sin(walk), bob = Math.abs(Math.cos(walk)) * 0.8;
    var jaw = opt.jaw === undefined ? 0.06 + 0.04 * Math.sin(t * 2.2) : opt.jaw;
    var dark = '#191511', mid = '#3a2e22', belly = '#5b4733', crest = '#b85a2a', light = '#4a3a2a';
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S * flip / 100, S / 100);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 3.6, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // 꼬리 (뻣뻣한 S자)
    ctx.save(); ctx.translate(-11, -23 + bob); ctx.rotate(Math.sin(t * 2.6) * 0.07); ctx.translate(11, 23 - bob);
    ctx.strokeStyle = mid; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(-9, -23 + bob); ctx.quadraticCurveTo(-24, -29 + bob, -38, -19); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-24, -27.5 + bob); ctx.quadraticCurveTo(-32, -27 + bob, -41, -17.5); ctx.stroke();
    ctx.strokeStyle = crest; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-12, -26 + bob); ctx.lineTo(-20, -30 + bob); ctx.moveTo(-18, -25.5 + bob); ctx.lineTo(-27, -30 + bob); ctx.moveTo(-24, -23 + bob); ctx.lineTo(-33, -27 + bob); ctx.stroke();
    ctx.restore();

    // 먼 다리
    ctx.strokeStyle = dark; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(2, -23 + bob); ctx.lineTo(7 + sw * 4, -11 + bob * 0.3); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(7 + sw * 4, -11 + bob * 0.3); ctx.lineTo(2 - sw * 3, -1.5); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(2 - sw * 3, -1.5); ctx.lineTo(10 - sw * 2, 0); ctx.stroke();

    // 몸통
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-14, -22 + bob); ctx.quadraticCurveTo(-14, -33 + bob, 0, -34 + bob);
    ctx.quadraticCurveTo(12, -34 + bob, 15, -25 + bob);
    ctx.quadraticCurveTo(10, -16 + bob, -2, -17 + bob); ctx.quadraticCurveTo(-12, -17 + bob, -14, -22 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = belly;
    ctx.beginPath(); ctx.moveTo(-10, -19 + bob); ctx.quadraticCurveTo(2, -16 + bob, 13, -22 + bob); ctx.quadraticCurveTo(4, -16.5 + bob, -4, -17.5 + bob); ctx.closePath(); ctx.fill();

    // 목
    ctx.strokeStyle = mid; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(8, -30 + bob); ctx.lineTo(16, -36 + bob); ctx.stroke();

    // 머리
    ctx.save(); ctx.translate(15, -36 + bob); ctx.rotate(opt.head || 0);
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(-5, -3); ctx.quadraticCurveTo(-3, -7, 3, -7); ctx.lineTo(8, -5.4);
    ctx.lineTo(17, -3.4); ctx.quadraticCurveTo(18.5, -2.2, 16.5, -1.2);
    ctx.lineTo(6, -1.2); ctx.lineTo(-3, -1.4); ctx.closePath(); ctx.fill();
    // 눈
    ctx.fillStyle = 'rgba(8,8,6,0.9)'; ctx.beginPath(); ctx.ellipse(1.6, -4.6, 1.9, 1.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = rg(ctx, 1.6, -4.6, 0, 1.6, -4.6, 4.5, [0, 'rgba(255,235,130,1)', 0.5, 'rgba(255,170,50,0.8)', 1, 'rgba(255,110,0,0)']);
    ctx.beginPath(); ctx.arc(1.6, -4.6, 4.5, 0, TAU); ctx.fill();
    // 이빨
    ctx.fillStyle = '#efe6cf';
    for (var ti = 0; ti < 5; ti++) {
      var tx = 6 + ti * 2.1;
      ctx.beginPath(); ctx.moveTo(tx, -1.5); ctx.lineTo(tx + 1, -1.5); ctx.lineTo(tx + 0.5, 0.3); ctx.closePath(); ctx.fill();
    }
    // 아래턱
    ctx.save(); ctx.translate(-2.5, -1.2); ctx.rotate(jaw);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12, 0.2); ctx.lineTo(15, 1.6); ctx.lineTo(6, 2.4); ctx.lineTo(-1, 1.8); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();

    // 머리 깃털(깃뭉치)
    ctx.strokeStyle = crest; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(12, -41 + bob); ctx.lineTo(4, -48 + bob);
    ctx.moveTo(14, -41 + bob); ctx.lineTo(8, -50 + bob);
    ctx.moveTo(17, -40 + bob); ctx.lineTo(14, -49 + bob);
    ctx.stroke();
    // 팔 (깃털 달린 앞발)
    ctx.strokeStyle = mid; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(10, -26 + bob); ctx.lineTo(16, -21 + bob); ctx.lineTo(22, -22 + bob); ctx.stroke();
    ctx.strokeStyle = crest; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(15, -23 + bob); ctx.lineTo(18, -17 + bob); ctx.moveTo(18, -22 + bob); ctx.lineTo(21, -16 + bob); ctx.stroke();

    // 가까운 다리 (낫 발톱)
    ctx.strokeStyle = light; ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(-3, -22 + bob); ctx.lineTo(5 + sw * 4, -11 + bob * 0.3); ctx.stroke();
    ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(5 + sw * 4, -11 + bob * 0.3); ctx.lineTo(-1 - sw * 3, -1.8); ctx.stroke();
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(-1 - sw * 3, -1.8); ctx.lineTo(9 - sw * 2, 0); ctx.stroke();
    ctx.strokeStyle = '#0c0b09'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(2 - sw * 3, -2.4); ctx.lineTo(6 - sw * 3, -5.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8 - sw * 2, 0); ctx.lineTo(12.5 - sw * 2, 0.6); ctx.stroke();
    ctx.restore();
  }

  function drawTrike(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = scale || 1;
    var flip = opt.flip === -1 ? -1 : 1;
    var walk = opt.walk === undefined ? t * 2.6 : opt.walk;
    var sw = Math.sin(walk), bob = Math.abs(Math.cos(walk)) * 0.8;
    var dark = '#232b1c', mid = '#44533a', belly = '#63724f', frill = '#6e5a3c', frillDark = '#4c3d28', horn = '#e9dfc4', hornDark = '#9c8d6c', spot = '#c96d2e';
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S * flip / 100, S / 100);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(-2, 0, 46, 5.5, 0, 0, TAU); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';

    // 꼬리
    ctx.fillStyle = mid;
    ctx.beginPath(); ctx.moveTo(-24, -26 + bob); ctx.quadraticCurveTo(-36, -24, -46, -14); ctx.quadraticCurveTo(-34, -16, -24, -14); ctx.closePath(); ctx.fill();

    // 먼 쪽 다리 2개
    ctx.strokeStyle = dark; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-16, -20 + bob); ctx.lineTo(-19 - sw * 2, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13, -20 + bob); ctx.lineTo(14 + sw * 2, 0); ctx.stroke();

    // 몸통
    ctx.fillStyle = mid;
    ctx.beginPath(); ctx.ellipse(-4, -25 + bob, 27, 16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = belly;
    ctx.beginPath(); ctx.ellipse(-2, -17 + bob, 22, 8, 0, 0, TAU); ctx.fill();
    // 등 줄무늬
    ctx.strokeStyle = 'rgba(14,18,10,0.5)'; ctx.lineWidth = 2;
    for (var st = 0; st < 4; st++) { ctx.beginPath(); ctx.moveTo(-20 + st * 9, -39 + bob); ctx.lineTo(-17 + st * 9, -33 + bob); ctx.stroke(); }

    // 가까운 쪽 다리 2개
    ctx.strokeStyle = mid; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(-13, -20 + bob); ctx.lineTo(-15 + sw * 2.5, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, -20 + bob); ctx.lineTo(18 - sw * 2.5, -2); ctx.stroke();
    ctx.fillStyle = '#20261a';
    ctx.beginPath(); ctx.ellipse(-14 + sw * 2.5, -1.5, 7.5, 3.4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(19 - sw * 2.5, -1.5, 7.5, 3.4, 0, 0, TAU); ctx.fill();

    // 머리 + 프릴 (head 그룹)
    ctx.save();
    ctx.translate(22, -24 + bob);
    ctx.rotate((opt.head || 0) + Math.sin(t * 1.2) * 0.03);
    // 프릴 (부채꼴 + 가장자리 돌기)
    ctx.fillStyle = frillDark;
    ctx.beginPath();
    ctx.moveTo(-2, 6);
    ctx.quadraticCurveTo(-14, -10, -6, -18);
    ctx.quadraticCurveTo(2, -22, 10, -16);
    ctx.quadraticCurveTo(14, -6, 8, 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = frill;
    ctx.beginPath();
    ctx.moveTo(-1, 4);
    ctx.quadraticCurveTo(-10, -8, -4, -15);
    ctx.quadraticCurveTo(2, -18, 8, -13);
    ctx.quadraticCurveTo(11, -5, 6, 4);
    ctx.closePath(); ctx.fill();
    // 프릴 점무늬
    ctx.fillStyle = spot;
    ctx.beginPath(); ctx.arc(-3, -10, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(2, -13, 1.8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(5, -7, 2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-6, -3, 1.6, 0, TAU); ctx.fill();
    // 프릴 가장자리 뿔돌기
    ctx.fillStyle = '#d9cba8';
    var bumps = [[-11, -11], [-6, -17.5], [0.5, -19.5], [7, -16.5], [11.5, -10]];
    for (var b = 0; b < bumps.length; b++) {
      ctx.beginPath(); ctx.arc(bumps[b][0], bumps[b][1], 2, 0, TAU); ctx.fill();
    }
    // 얼굴
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.moveTo(4, 2); ctx.quadraticCurveTo(4, -8, 11, -9);
    ctx.quadraticCurveTo(18, -8, 22, -2);
    ctx.lineTo(26, 3); ctx.quadraticCurveTo(22, 8, 14, 8); ctx.quadraticCurveTo(6, 8, 4, 2); ctx.closePath(); ctx.fill();
    // 부리
    ctx.fillStyle = '#2b2a1e';
    ctx.beginPath(); ctx.moveTo(24, -1); ctx.lineTo(32, 3); ctx.lineTo(24, 7); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(160,170,130,0.4)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(25, 1); ctx.lineTo(30, 3.2); ctx.stroke();
    // 눈
    ctx.fillStyle = 'rgba(8,8,6,0.95)'; ctx.beginPath(); ctx.arc(13, -3, 2.3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,225,150,0.9)'; ctx.beginPath(); ctx.arc(13.6, -3.6, 0.85, 0, TAU); ctx.fill();
    // 코뿔
    ctx.fillStyle = horn;
    ctx.beginPath(); ctx.moveTo(21, -6); ctx.lineTo(23, -14); ctx.lineTo(24.5, -5.5); ctx.closePath(); ctx.fill();
    // 눈썹 뿔 2개 (긴 뿔 + 짧은 뿔)
    ctx.fillStyle = hornDark;
    ctx.beginPath(); ctx.moveTo(10, -8); ctx.lineTo(13, -22); ctx.lineTo(15, -8.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = horn;
    ctx.beginPath(); ctx.moveTo(10.5, -8); ctx.lineTo(15, -26); ctx.lineTo(15.6, -8.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = hornDark;
    ctx.beginPath(); ctx.moveTo(7, -9); ctx.lineTo(8, -20); ctx.lineTo(11, -9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = horn;
    ctx.beginPath(); ctx.moveTo(7.4, -9); ctx.lineTo(9.6, -23); ctx.lineTo(11.2, -9); ctx.closePath(); ctx.fill();
    // 뿔 마디
    ctx.strokeStyle = 'rgba(120,105,75,0.5)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(12, -14); ctx.lineTo(14, -14.6); ctx.stroke();
    ctx.restore();
    // 전신 림라이트
    ctx.strokeStyle = 'rgba(180,210,170,0.22)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-24, -37 + bob); ctx.quadraticCurveTo(-4, -42 + bob, 14, -38 + bob); ctx.stroke();
    ctx.restore();
  }

  /* ══════════════════════════════ 모닥불 ══════════════════════════════ */
  function drawCampfire(ctx, x, baseY, scale, t, opt) {
    var S = scale || 1;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S, S);
    // 따뜻한 빛무리
    ctx.fillStyle = rg(ctx, 0, -10, 0, 0, -10, 90, [0, 'rgba(255,190,90,0.5)', 0.4, 'rgba(255,120,40,0.2)', 1, 'rgba(255,90,20,0)']);
    ctx.beginPath(); ctx.arc(0, -10, 90, 0, TAU); ctx.fill();
    // 장작
    ctx.strokeStyle = '#3b2414'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(18, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-18, -8); ctx.stroke();
    ctx.strokeStyle = '#6a4426'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-18, -1); ctx.lineTo(16, -8.6); ctx.stroke();
    // 돌 테두리
    ctx.fillStyle = '#4a4f48';
    for (var i = 0; i < 6; i++) { var a = i * 1.05 + 0.3; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 25, 1 + Math.sin(a) * 4, 6, 4, a, 0, TAU); ctx.fill(); }
    // 불꽃 (3겹)
    var f = 1 + Math.sin(t * 11) * 0.12, f2 = 1 + Math.sin(t * 9 + 1.2) * 0.16;
    ctx.fillStyle = 'rgba(255,110,30,0.92)';
    ctx.beginPath(); ctx.moveTo(-17, -4); ctx.quadraticCurveTo(-20, -26 * f, -4, -44 * f); ctx.quadraticCurveTo(2, -30 * f2, 8, -40 * f); ctx.quadraticCurveTo(18, -22 * f, 16, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,180,60,0.95)';
    ctx.beginPath(); ctx.moveTo(-10, -4); ctx.quadraticCurveTo(-12, -22 * f2, 0, -33 * f); ctx.quadraticCurveTo(5, -20 * f, 9, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,0.95)';
    ctx.beginPath(); ctx.moveTo(-4, -4); ctx.quadraticCurveTo(-5, -14 * f, 1, -22 * f2); ctx.quadraticCurveTo(5, -12 * f, 4, -4); ctx.closePath(); ctx.fill();
    // 불똥
    ctx.fillStyle = 'rgba(255,200,90,0.9)';
    for (var e = 0; e < 5; e++) {
      var et = (t * 0.9 + e * 0.23) % 1;
      ctx.globalAlpha = 1 - et;
      ctx.beginPath(); ctx.arc(Math.sin(e * 3 + t) * 10 * et, -30 - et * 55, 1.6 * (1 - et * 0.5), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawFlare(ctx, x, y, r, t) {
    ctx.save();
    ctx.fillStyle = rg(ctx, x, y, 0, x, y, r * 4.5, [0, 'rgba(255,255,255,1)', 0.2, 'rgba(255,220,140,0.9)', 0.55, 'rgba(255,110,50,0.45)', 1, 'rgba(255,60,20,0)']);
    ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.9)'; ctx.lineWidth = 2;
    for (var i = 0; i < 6; i++) {
      var a = i * 1.05 + t * 3;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2);
      ctx.lineTo(x + Math.cos(a) * r * (2.2 + (i % 2)), y + Math.sin(a) * r * (2.2 + (i % 2))); ctx.stroke();
    }
    ctx.restore();
  }

  function drawCracks(ctx, x, y, scale, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale || 1, scale || 1);
    ctx.strokeStyle = 'rgba(8,10,8,0.75)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 0); ctx.lineTo(-14, 6); ctx.lineTo(-20, 14);
    ctx.moveTo(4, 0); ctx.lineTo(16, 5); ctx.lineTo(24, 12);
    ctx.moveTo(0, 2); ctx.lineTo(-2, 12); ctx.lineTo(-8, 18);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,215,255,' + (0.45 + 0.3 * Math.sin(t * 9)) + ')'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, 0); ctx.lineTo(-14, 6); ctx.moveTo(4, 0); ctx.lineTo(16, 5); ctx.moveTo(0, 2); ctx.lineTo(-2, 12);
    ctx.stroke();
    ctx.restore();
  }

  /* ══════════════════════════════ 배경 ══════════════════════════════ */
  // 폭풍우 몰아치는 소나무 숲 (썬더 배틀)
  function drawBackdropThunder(ctx, W, H, t, opt) {
    opt = opt || {};
    var flash = opt.flash || 0;
    var horizon = H * 0.455;
    // 하늘
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.15, [0, '#04070f', 0.28, '#0b1628', 0.55, '#172c44', 0.8, '#2f4a5e', 0.94, '#7a6a5a', 1, '#d29a5e']);
    ctx.fillRect(0, 0, W, horizon * 1.15);
    // 번개가 치면 하늘이 번쩍
    if (flash > 0.01) {
      ctx.fillStyle = 'rgba(190,225,255,' + (0.55 * flash) + ')';
      ctx.fillRect(0, 0, W, horizon * 1.15);
    }
    // 폭풍 구름 층
    var r = rng(4242);
    for (var i = 0; i < 9; i++) {
      var cx = r() * W, cy = H * (0.06 + r() * 0.3), cw = W * (0.24 + r() * 0.3), ch = H * (0.03 + r() * 0.045);
      ctx.fillStyle = 'rgba(' + Math.round(20 + r() * 18) + ',' + Math.round(32 + r() * 22) + ',' + Math.round(52 + r() * 26) + ',' + (0.55 + r() * 0.25) + ')';
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.08 + i) * 12, cy, cw, ch, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(180,205,230,' + (0.05 + flash * 0.25) + ')';
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.08 + i) * 12, cy - ch * 0.35, cw * 0.72, ch * 0.42, 0, 0, TAU); ctx.fill();
    }
    // 지평선의 잔광
    ctx.fillStyle = rg(ctx, W * 0.5, horizon, 0, W * 0.5, horizon, W * 0.8, [0, 'rgba(255,170,90,0.42)', 0.5, 'rgba(220,110,60,0.16)', 1, 'rgba(120,60,40,0)']);
    ctx.fillRect(0, horizon - H * 0.2, W, H * 0.32);
    // 먼 산등성이 (2겹)
    ctx.fillStyle = '#142334';
    ctx.beginPath(); ctx.moveTo(0, horizon);
    var ridge = [[0.08, 0.085], [0.2, 0.03], [0.32, 0.075], [0.46, 0.02], [0.6, 0.07], [0.74, 0.018], [0.88, 0.06], [1, 0.03]];
    for (i = 0; i < ridge.length; i++) ctx.lineTo(ridge[i][0] * W, horizon - ridge[i][1] * H);
    ctx.lineTo(W, horizon + 10); ctx.lineTo(0, horizon + 10); ctx.closePath(); ctx.fill();
    // 먼 능선의 소나무 실루엣 (안개에 흐리게)
    ctx.fillStyle = 'rgba(10,22,30,0.85)';
    for (i = 0; i < 22; i++) {
      var px = (i + 0.5) / 22 * W + Math.sin(i * 7.1) * 8;
      var ph = H * (0.035 + ((i * 37) % 10) * 0.004);
      ctx.beginPath(); ctx.moveTo(px, horizon - ph); ctx.lineTo(px - ph * 0.3, horizon + 2); ctx.lineTo(px + ph * 0.3, horizon + 2); ctx.closePath(); ctx.fill();
    }
    // 앞 능선
    ctx.fillStyle = '#0b1820';
    ctx.beginPath(); ctx.moveTo(0, horizon + H * 0.03);
    ctx.quadraticCurveTo(W * 0.3, horizon - H * 0.02, W * 0.55, horizon + H * 0.012);
    ctx.quadraticCurveTo(W * 0.82, horizon + H * 0.04, W, horizon - H * 0.008);
    ctx.lineTo(W, horizon + H * 0.14); ctx.lineTo(0, horizon + H * 0.14); ctx.closePath(); ctx.fill();

    // 숲 바닥 (이끼 낀 흙)
    var groundY = horizon + H * 0.045;
    ctx.fillStyle = lg(ctx, 0, groundY, 0, H, [0, '#12251a', 0.3, '#16291c', 0.7, '#0b1710', 1, '#050c08']);
    ctx.fillRect(0, groundY, W, H - groundY);
    // 땅의 빛 웅덩이
    ctx.fillStyle = rg(ctx, W * 0.5, groundY + H * 0.12, 0, W * 0.5, groundY + H * 0.12, W * 0.55, [0, 'rgba(120,150,110,0.16)', 1, 'rgba(20,40,30,0)']);
    ctx.fillRect(0, groundY, W, H - groundY);
    // 흙/이끼 결
    var r2 = rng(909);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.4;
    for (i = 0; i < 26; i++) {
      var gx = r2() * W, gy = groundY + r2() * (H - groundY) * 0.8;
      ctx.beginPath(); ctx.ellipse(gx, gy, 20 + r2() * 40, 4 + r2() * 6, 0, 0, Math.PI); ctx.stroke();
    }
    // v4: 사전 계산한 바닥 돌 균열 + 자갈 스페클 (오프라인 숲 전용 — 카메라 AR 에서는 이 배경 자체를 안 그림)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (i = 0; i < GROUND_CRACKS.length; i++) {
      var gc = GROUND_CRACKS[i];
      var cx0 = gc.nx * W, cy0 = groundY + gc.ny * (H - groundY) * 0.86;
      ctx.strokeStyle = 'rgba(2,6,4,0.58)'; ctx.lineWidth = gc.w;
      ctx.beginPath(); ctx.moveTo(cx0, cy0);
      for (var gi = 0; gi < gc.pts.length; gi++) ctx.lineTo(cx0 + gc.pts[gi][0], cy0 + gc.pts[gi][1]);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,190,160,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx0, cy0 - 1.2);
      for (gi = 0; gi < gc.pts.length; gi++) ctx.lineTo(cx0 + gc.pts[gi][0], cy0 + gc.pts[gi][1] - 1.2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(160,180,160,0.13)';
    for (i = 0; i < GROUND_PEBBLES.length; i++) {
      var pb = GROUND_PEBBLES[i];
      ctx.beginPath(); ctx.ellipse(pb.nx * W, groundY + pb.ny * (H - groundY) * 0.9, pb.r, pb.r * 0.55, 0, 0, TAU); ctx.fill();
    }
    // 수평 안개띠
    for (i = 0; i < 3; i++) {
      var fy = groundY - H * 0.01 + i * H * 0.05;
      ctx.fillStyle = lg(ctx, 0, fy - H * 0.03, 0, fy + H * 0.03, [0, 'rgba(150,175,190,0)', 0.5, 'rgba(150,175,190,' + (0.1 - i * 0.02) + ')', 1, 'rgba(150,175,190,0)']);
      ctx.fillRect(0, fy - H * 0.03, W, H * 0.06);
    }
    // 하늘의 번개 실핏줄 (배경 연출, 가끔)
    if (opt.skyBolt) {
      var sx = opt.skyBolt.x * W, sy = opt.skyBolt.y * H;
      ctx.save(); ctx.globalAlpha = opt.skyBolt.a || 0.5;
      drawLightning(ctx, sx, 0, sx + W * 0.08, sy, Math.floor(t * 8) + 3, { width: 2.2, glow: 1, branches: 2 });
      ctx.restore();
    }
  }

  // 공룡섬 해질녘 (생존 모드)
  function drawBackdropDino(ctx, W, H, t, opt) {
    opt = opt || {};
    var night = opt.night || 0; // 0 낮/노을 ~ 1 밤
    var horizon = H * 0.455;
    // 하늘
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.15, [0, '#14294a', 0.3, '#2c5473', 0.58, '#6f8c8e', 0.78, '#e0a468', 0.93, '#f6c27a', 1, '#ffd89a']);
    ctx.fillRect(0, 0, W, horizon * 1.15);
    // 해 (낮은 태양)
    var sunX = W * 0.72, sunY = horizon - H * 0.06;
    ctx.fillStyle = rg(ctx, sunX, sunY, 0, sunX, sunY, W * 0.6, [0, 'rgba(255,240,200,0.95)', 0.12, 'rgba(255,205,130,0.7)', 0.4, 'rgba(255,150,80,0.25)', 1, 'rgba(255,120,60,0)']);
    ctx.beginPath(); ctx.arc(sunX, sunY, W * 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,225,0.95)';
    ctx.beginPath(); ctx.arc(sunX, sunY, W * 0.085, 0, TAU); ctx.fill();
    // 구름 (따뜻한 색)
    var r = rng(1717);
    for (var i = 0; i < 7; i++) {
      var cx = r() * W, cy = H * (0.08 + r() * 0.26), cw = W * (0.2 + r() * 0.26), ch = H * (0.018 + r() * 0.03);
      ctx.fillStyle = 'rgba(255,' + Math.round(190 + r() * 30) + ',' + Math.round(150 + r() * 40) + ',' + (0.22 + r() * 0.2) + ')';
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.05 + i) * 10, cy, cw, ch, 0, 0, TAU); ctx.fill();
    }
    // 화산 섬 실루엣
    ctx.fillStyle = '#26323f';
    ctx.beginPath(); ctx.moveTo(0, horizon + 4);
    ctx.lineTo(W * 0.12, horizon - H * 0.03); ctx.lineTo(W * 0.26, horizon - H * 0.1);
    ctx.lineTo(W * 0.31, horizon - H * 0.115); ctx.lineTo(W * 0.34, horizon - H * 0.09);
    ctx.lineTo(W * 0.46, horizon - H * 0.03); ctx.lineTo(W * 0.6, horizon - H * 0.012);
    ctx.lineTo(W * 0.78, horizon - H * 0.04); ctx.lineTo(W * 0.92, horizon - H * 0.01);
    ctx.lineTo(W, horizon - H * 0.02); ctx.lineTo(W, horizon + 6); ctx.closePath(); ctx.fill();
    // 화산 연기
    ctx.fillStyle = 'rgba(80,70,70,0.34)';
    for (i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.ellipse(W * 0.31 + i * W * 0.03 + Math.sin(t * 0.3 + i) * 4, horizon - H * 0.13 - i * H * 0.025, W * (0.04 + i * 0.015), H * (0.014 + i * 0.005), 0, 0, TAU); ctx.fill();
    }
    // 바다
    var seaY = horizon;
    ctx.fillStyle = lg(ctx, 0, seaY, 0, seaY + H * 0.08, [0, '#2f6f80', 0.5, '#255a6b', 1, '#1b4453']);
    ctx.fillRect(0, seaY, W, H * 0.08);
    // 수면 반짝임
    ctx.fillStyle = 'rgba(255,220,160,0.5)';
    for (i = 0; i < 9; i++) {
      var gx = sunX + (r() - 0.5) * W * 0.5, gy = seaY + 4 + r() * H * 0.05;
      ctx.fillRect(gx, gy, 8 + r() * 24 + Math.sin(t * 2 + i) * 3, 1.4);
    }
    // 섬 해안선 (모래톱)
    var shoreY = seaY + H * 0.055;
    ctx.fillStyle = '#8a7a56';
    ctx.beginPath(); ctx.moveTo(0, shoreY + H * 0.01);
    ctx.quadraticCurveTo(W * 0.3, shoreY - H * 0.012, W * 0.62, shoreY + H * 0.008);
    ctx.quadraticCurveTo(W * 0.84, shoreY + H * 0.018, W, shoreY - H * 0.006);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    // 정글 바닥
    ctx.fillStyle = lg(ctx, 0, shoreY + H * 0.02, 0, H, [0, '#25402a', 0.3, '#1c3322', 0.7, '#102017', 1, '#08120c']);
    ctx.fillRect(0, shoreY + H * 0.015, W, H);
    // 햇살 빛줄기
    ctx.fillStyle = lg(ctx, sunX, sunY, sunX - W * 0.5, H * 0.8, [0, 'rgba(255,225,160,0.14)', 1, 'rgba(255,225,160,0)']);
    ctx.beginPath(); ctx.moveTo(sunX - 30, sunY); ctx.lineTo(sunX + 40, sunY); ctx.lineTo(W * 0.1, H); ctx.lineTo(-W * 0.2, H); ctx.closePath(); ctx.fill();
    // 밤 오버레이
    if (night > 0.01) {
      ctx.fillStyle = 'rgba(4,10,26,' + (0.62 * night) + ')';
      ctx.fillRect(0, 0, W, H);
      // 별
      var rs = rng(555);
      for (i = 0; i < 42; i++) {
        var sx2 = rs() * W, sy2 = rs() * H * 0.4;
        ctx.fillStyle = 'rgba(230,240,255,' + (night * (0.3 + 0.5 * rs()) * (0.7 + 0.3 * Math.sin(t * 3 + i))) + ')';
        ctx.fillRect(sx2, sy2, 1.6, 1.6);
      }
      // 달
      ctx.fillStyle = 'rgba(235,240,250,' + (0.9 * night) + ')';
      ctx.beginPath(); ctx.arc(W * 0.2, H * 0.11, W * 0.06, 0, TAU); ctx.fill();
    }
  }

  /* ══════════════════════════════ 추가 배경 4종 ══════════════════════════════ */
  function nightOverlay(ctx, W, H, t, night, starSeed) {
    if (night <= 0.01) return;
    ctx.fillStyle = 'rgba(4,10,26,' + (0.62 * night) + ')';
    ctx.fillRect(0, 0, W, H);
    var rs = rng(starSeed || 555);
    for (var i = 0; i < 42; i++) {
      var sx = rs() * W, sy = rs() * H * 0.4;
      ctx.fillStyle = 'rgba(230,240,255,' + (night * (0.3 + 0.5 * rs()) * (0.7 + 0.3 * Math.sin(t * 3 + i))) + ')';
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.fillStyle = 'rgba(235,240,250,' + (0.9 * night) + ')';
    ctx.beginPath(); ctx.arc(W * 0.2, H * 0.11, W * 0.06, 0, TAU); ctx.fill();
  }

  // 폭풍 폐허 도시 —비 내리는 부서진 스카이라인 · 꺼지고 켜지는 창 · 가로등
  function drawBackdropCity(ctx, W, H, t, opt) {
    opt = opt || {};
    var flash = opt.flash || 0, horizon = H * 0.46, i, r;
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.2, [0, '#070a18', 0.32, '#141a36', 0.58, '#2a2a54', 0.8, '#56406a', 1, '#b07e80']);
    ctx.fillRect(0, 0, W, horizon * 1.2);
    if (flash > 0.01) { ctx.fillStyle = 'rgba(190,220,255,' + (0.45 * flash) + ')'; ctx.fillRect(0, 0, W, horizon * 1.2); }
    r = rng(8181);
    for (i = 0; i < 8; i++) {
      var cx = r() * W, cy = H * (0.05 + r() * 0.28), cw = W * (0.26 + r() * 0.34), ch = H * (0.028 + r() * 0.05);
      ctx.fillStyle = 'rgba(' + Math.round(22 + r() * 22) + ',' + Math.round(22 + r() * 20) + ',' + Math.round(48 + r() * 30) + ',' + (0.55 + r() * 0.25) + ')';
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.07 + i) * 10, cy, cw, ch, 0, 0, TAU); ctx.fill();
    }
    // 번쩍이는 도시 잔광
    ctx.fillStyle = rg(ctx, W * 0.5, horizon, 0, W * 0.5, horizon, W * 0.8, [0, 'rgba(255,160,120,0.32)', 0.5, 'rgba(140,90,180,0.16)', 1, 'rgba(40,20,80,0)']);
    ctx.fillRect(0, horizon - H * 0.22, W, H * 0.32);
    // 먼 스카이라인
    var rb = rng(3131);
    for (i = 0; i < 12; i++) {
      var bw = W * (0.06 + rb() * 0.07), bx = (i / 12) * W + rb() * 8, bh = H * (0.08 + rb() * 0.14);
      ctx.fillStyle = '#1a1d3a';
      ctx.fillRect(bx, horizon - bh, bw, bh + 8);
      if (rb() < 0.5) { ctx.fillStyle = '#1a1d3a'; ctx.beginPath(); ctx.moveTo(bx + 4, horizon - bh); ctx.lineTo(bx + bw * 0.4, horizon - bh - 10); ctx.lineTo(bx + bw * 0.7, horizon - bh); ctx.closePath(); ctx.fill(); }
    }
    // 가까운 폐허 빌딩 + 창문
    for (i = 0; i < 7; i++) {
      var nw = W * (0.1 + rb() * 0.09), nx = (i / 7) * W - 10 + rb() * 14, nh = H * (0.13 + rb() * 0.17);
      ctx.fillStyle = '#0b0f22';
      ctx.fillRect(nx, horizon - nh, nw, nh + 10);
      // 부서진 꼭대기
      ctx.beginPath(); ctx.moveTo(nx, horizon - nh); ctx.lineTo(nx + nw * 0.3, horizon - nh - 6); ctx.lineTo(nx + nw * 0.55, horizon - nh + 3); ctx.lineTo(nx + nw * 0.8, horizon - nh - 9); ctx.lineTo(nx + nw, horizon - nh + 2); ctx.lineTo(nx + nw, horizon - nh + 14); ctx.lineTo(nx, horizon - nh + 14); ctx.closePath(); ctx.fill();
      // 창문 격자 (켜진 창 · 깨진 창)
      var cols = Math.max(2, Math.floor(nw / (W * 0.035))), rows = Math.max(3, Math.floor(nh / (H * 0.026)));
      for (var cy2 = 0; cy2 < rows; cy2++) {
        for (var cx2 = 0; cx2 < cols; cx2++) {
          var vr = rb(), wx = nx + 5 + cx2 * ((nw - 10) / cols), wy = horizon - nh + 10 + cy2 * ((nh - 14) / rows);
          if (vr < 0.16) ctx.fillStyle = 'rgba(255,206,120,' + (0.55 + 0.3 * Math.sin(t * 2 + i + cx2)) + ')';
          else if (vr < 0.24) ctx.fillStyle = 'rgba(120,225,255,' + (0.5 + 0.35 * Math.sin(t * 3 + cy2)) + ')';
          else ctx.fillStyle = 'rgba(120,150,200,0.16)';
          ctx.fillRect(wx, wy, Math.max(2, (nw - 10) / cols - 3), Math.max(2, (nh - 14) / rows - 4));
        }
      }
    }
    // 가로등 (불규칙하게 켜짐)
    for (i = 0; i < 4; i++) {
      var lx = W * (0.12 + i * 0.25), ly = horizon + H * 0.05;
      ctx.strokeStyle = '#0a0d18'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - H * 0.16); ctx.lineTo(lx + 12, ly - H * 0.17); ctx.stroke();
      var on = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + i * 2.1));
      ctx.fillStyle = rg(ctx, lx + 12, ly - H * 0.17, 0, lx + 12, ly - H * 0.17, 44, [0, 'rgba(255,220,150,' + (0.55 * on) + ')', 1, 'rgba(255,180,90,0)']);
      ctx.beginPath(); ctx.arc(lx + 12, ly - H * 0.17, 44, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,235,190,' + (0.6 + 0.4 * on) + ')';
      ctx.beginPath(); ctx.arc(lx + 12, ly - H * 0.17, 3.2, 0, TAU); ctx.fill();
    }
    // 젖은 아스팔트
    var groundY = horizon + H * 0.045;
    ctx.fillStyle = lg(ctx, 0, groundY, 0, H, [0, '#161a2b', 0.35, '#10131f', 0.75, '#080a12', 1, '#04050a']);
    ctx.fillRect(0, groundY, W, H - groundY);
    // 물웅덩이 반사
    for (i = 0; i < 6; i++) {
      var px = W * (0.1 + i * 0.16), py = groundY + H * (0.05 + (i % 3) * 0.07);
      ctx.fillStyle = 'rgba(120,160,230,0.12)';
      ctx.beginPath(); ctx.ellipse(px, py, W * 0.12, H * 0.012, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,130,0.14)';
      ctx.beginPath(); ctx.ellipse(px + 10, py, W * 0.05, H * 0.006, 0, 0, TAU); ctx.fill();
    }
    // 균열
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5;
    for (i = 0; i < 10; i++) {
      var gx = rb() * W, gy = groundY + rb() * (H - groundY) * 0.8;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 14 + rb() * 22, gy + 5); ctx.lineTo(gx + 26 + rb() * 20, gy - 2); ctx.stroke();
    }
    // 빗줄기
    ctx.strokeStyle = 'rgba(185,215,255,0.28)'; ctx.lineWidth = 1.2;
    for (i = 0; i < 48; i++) {
      var rx = (i * 53.7) % W, ry = ((i * 97.3 + t * 620) % (H * 0.92));
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 5, ry + 17); ctx.stroke();
    }
    nightOverlay(ctx, W, H, t, opt.night || 0, 717);
  }

  // 붉은 화산 협곡 — 붉은 메사 절벽 · 흐르는 용암 균열 · 떠다니는 불티
  function drawBackdropVolcano(ctx, W, H, t, opt) {
    opt = opt || {}; opt = opt || {};
    var horizon = H * 0.455, i, r;
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.2, [0, '#12030a', 0.3, '#3a0a12', 0.6, '#7c1e18', 0.84, '#d6532a', 1, '#ffb05a']);
    ctx.fillRect(0, 0, W, horizon * 1.2);
    // 화산재 구름
    r = rng(2727);
    for (i = 0; i < 8; i++) {
      var cx = r() * W, cy = H * (0.05 + r() * 0.26), cw = W * (0.24 + r() * 0.3), ch = H * (0.026 + r() * 0.05);
      ctx.fillStyle = 'rgba(' + Math.round(50 + r() * 35) + ',' + Math.round(16 + r() * 14) + ',' + Math.round(16 + r() * 14) + ',' + (0.5 + r() * 0.25) + ')';
      ctx.beginPath(); ctx.ellipse(cx + Math.sin(t * 0.06 + i) * 10, cy, cw, ch, 0, 0, TAU); ctx.fill();
    }
    // 멀리 타오르는 봉우리
    ctx.fillStyle = '#2a0d12';
    ctx.beginPath(); ctx.moveTo(0, horizon); ctx.lineTo(W * 0.16, horizon - H * 0.05); ctx.lineTo(W * 0.28, horizon - H * 0.14); ctx.lineTo(W * 0.31, horizon - H * 0.145); ctx.lineTo(W * 0.36, horizon - H * 0.09); ctx.lineTo(W * 0.48, horizon - H * 0.04); ctx.lineTo(W * 0.62, horizon - H * 0.02); ctx.lineTo(W * 0.8, horizon - H * 0.06); ctx.lineTo(W, horizon - H * 0.02); ctx.lineTo(W, horizon + 6); ctx.lineTo(0, horizon + 6); ctx.closePath(); ctx.fill();
    // 용암 분출구 빛
    var vx = W * 0.31, vy = horizon - H * 0.145;
    ctx.fillStyle = rg(ctx, vx, vy, 0, vx, vy, W * 0.34, [0, 'rgba(255,190,90,0.85)', 0.3, 'rgba(255,90,40,0.45)', 1, 'rgba(255,60,20,0)']);
    ctx.beginPath(); ctx.arc(vx, vy, W * 0.34, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,150,' + (0.6 + 0.4 * Math.sin(t * 2.3)) + ')';
    ctx.beginPath(); ctx.ellipse(vx, vy + 2, W * 0.045, H * 0.01, 0, 0, TAU); ctx.fill();
    // 붉은 메사 절벽 (2겹)
    ctx.fillStyle = '#5a1a14';
    ctx.beginPath(); ctx.moveTo(0, horizon + 6); ctx.lineTo(0, horizon - H * 0.03); ctx.lineTo(W * 0.1, horizon - H * 0.06); ctx.lineTo(W * 0.22, horizon - H * 0.055); ctx.lineTo(W * 0.24, horizon - H * 0.025); ctx.lineTo(W * 0.46, horizon - H * 0.03); ctx.lineTo(W * 0.52, horizon - H * 0.065); ctx.lineTo(W * 0.72, horizon - H * 0.07); ctx.lineTo(W * 0.76, horizon - H * 0.03); ctx.lineTo(W, horizon - H * 0.045); ctx.lineTo(W, horizon + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a0e0e';
    ctx.beginPath(); ctx.moveTo(0, horizon + H * 0.03); ctx.lineTo(0, horizon - H * 0.005); ctx.lineTo(W * 0.14, horizon - H * 0.022); ctx.lineTo(W * 0.3, horizon + H * 0.012); ctx.lineTo(W * 0.44, horizon - H * 0.012); ctx.lineTo(W * 0.62, horizon + H * 0.018); ctx.lineTo(W * 0.8, horizon - H * 0.008); ctx.lineTo(W, horizon + H * 0.02); ctx.lineTo(W, horizon + H * 0.14); ctx.lineTo(0, horizon + H * 0.14); ctx.closePath(); ctx.fill();
    // 협곡 바닥
    var groundY = horizon + H * 0.045;
    ctx.fillStyle = lg(ctx, 0, groundY, 0, H, [0, '#3a1210', 0.3, '#2a0d0c', 0.7, '#17080a', 1, '#0b0405']);
    ctx.fillRect(0, groundY, W, H - groundY);
    // 흐르는 용암 균열
    var rl = rng(4141);
    var pulse = 0.65 + 0.35 * Math.sin(t * 2.1);
    for (i = 0; i < 5; i++) {
      var ly0 = groundY + H * (0.04 + i * 0.055);
      ctx.strokeStyle = 'rgba(255,120,40,' + (0.55 + 0.3 * pulse) + ')'; ctx.lineWidth = 4 - i * 0.4;
      ctx.beginPath();
      var lx0 = W * (0.04 + rl() * 0.2);
      ctx.moveTo(lx0, ly0);
      for (var s = 1; s <= 6; s++) ctx.lineTo(lx0 + s * W * (0.13 + rl() * 0.03), ly0 + Math.sin(s * 1.7 + i + t * 0.5) * H * 0.012);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,225,150,' + (0.5 * pulse) + ')'; ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // 떠다니는 불티
    ctx.save();
    for (i = 0; i < 26; i++) {
      var ex = ((i * 73.7 + Math.sin(t * 0.8 + i) * 24) % (W + 20));
      var ey = H - ((i * 111.3 + t * (22 + (i % 5) * 9)) % (H * 0.9));
      var ea = 0.35 + 0.5 * Math.abs(Math.sin(t * 3 + i));
      ctx.fillStyle = 'rgba(255,' + Math.round(130 + (i % 4) * 20) + ',60,' + ea + ')';
      ctx.beginPath(); ctx.arc(ex, ey, 1.3 + (i % 3) * 0.7, 0, TAU); ctx.fill();
    }
    ctx.restore();
    nightOverlay(ctx, W, H, t, opt.night || 0, 919);
  }

  // 맑은 정글 해변 — 밝은 낮 하늘 · 청록 바다 · 부드러운 모래톱
  function drawBackdropBeach(ctx, W, H, t, opt) {
    opt = opt || {};
    var horizon = H * 0.44, i, r;
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.15, [0, '#2f9fe0', 0.35, '#63c4f2', 0.68, '#a9e4fb', 0.9, '#e2f7ff', 1, '#fff4cf']);
    ctx.fillRect(0, 0, W, horizon * 1.15);
    // 햇살
    var sunX = W * 0.74, sunY = H * 0.13;
    ctx.fillStyle = rg(ctx, sunX, sunY, 0, sunX, sunY, W * 0.42, [0, 'rgba(255,252,220,0.98)', 0.14, 'rgba(255,240,170,0.7)', 0.4, 'rgba(255,230,150,0.22)', 1, 'rgba(255,230,150,0)']);
    ctx.beginPath(); ctx.arc(sunX, sunY, W * 0.42, 0, TAU); ctx.fill();
    // 흰 구름
    r = rng(1212);
    for (i = 0; i < 7; i++) {
      var cx = (r() * W + Math.sin(t * 0.05 + i) * 8), cy = H * (0.06 + r() * 0.24), cw = W * (0.18 + r() * 0.22), ch = H * (0.018 + r() * 0.028);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + r() * 0.3) + ')';
      ctx.beginPath(); ctx.ellipse(cx, cy, cw, ch, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + cw * 0.35, cy + ch * 0.4, cw * 0.6, ch * 0.7, 0, 0, TAU); ctx.fill();
    }
    // 바다
    var seaY = horizon;
    ctx.fillStyle = lg(ctx, 0, seaY, 0, seaY + H * 0.11, [0, '#1b86b0', 0.35, '#2bb0c6', 0.75, '#6fe0d2', 1, '#b9f5e6']);
    ctx.fillRect(0, seaY, W, H * 0.11);
    // 수면 반짝임
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (i = 0; i < 16; i++) {
      var gx = (i * 97.3) % W, gy = seaY + 4 + ((i * 53) % (H * 0.075));
      ctx.fillRect(gx, gy, 10 + ((i * 17) % 22) + Math.sin(t * 2.2 + i) * 3, 1.5);
    }
    // 먼 섬 실루엣
    ctx.fillStyle = 'rgba(40,110,120,0.6)';
    ctx.beginPath(); ctx.moveTo(W * 0.58, seaY); ctx.quadraticCurveTo(W * 0.7, seaY - H * 0.04, W * 0.86, seaY); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W * 0.05, seaY); ctx.quadraticCurveTo(W * 0.13, seaY - H * 0.026, W * 0.24, seaY); ctx.closePath(); ctx.fill();
    // 모래톱
    var shoreY = seaY + H * 0.095;
    ctx.fillStyle = lg(ctx, 0, shoreY, 0, shoreY + H * 0.07, [0, '#f7e7b6', 0.5, '#efd596', 1, '#d9b878']);
    ctx.beginPath(); ctx.moveTo(0, shoreY + H * 0.012);
    ctx.quadraticCurveTo(W * 0.3, shoreY - H * 0.012, W * 0.62, shoreY + H * 0.008);
    ctx.quadraticCurveTo(W * 0.84, shoreY + H * 0.02, W, shoreY - H * 0.006);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    // 파도 거품선
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, shoreY + H * 0.01); ctx.quadraticCurveTo(W * 0.3, shoreY - H * 0.012 + Math.sin(t * 1.3) * 2, W * 0.62, shoreY + H * 0.01); ctx.quadraticCurveTo(W * 0.84, shoreY + H * 0.02, W, shoreY - H * 0.004); ctx.stroke();
    // 정글 흙 · 풀밭
    ctx.fillStyle = lg(ctx, 0, shoreY + H * 0.06, 0, H, [0, '#4f9a4a', 0.4, '#2f6b36', 0.8, '#1c4526', 1, '#12301b']);
    ctx.fillRect(0, shoreY + H * 0.06, W, H - shoreY);
    // 풀숲 디테일
    var rg2 = rng(606);
    ctx.strokeStyle = 'rgba(120,200,110,0.35)'; ctx.lineWidth = 1.6;
    for (i = 0; i < 30; i++) {
      var bx = rg2() * W, by = shoreY + H * 0.07 + rg2() * (H - shoreY) * 0.85;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + 3, by - 9, bx + 6, by); ctx.stroke();
    }
    nightOverlay(ctx, W, H, t, opt.night || 0, 212);
  }

  // 타이탄 우주 제단 — 보랏빛 성운 · 떠 있는 수정 오벨리스크 · 룬 원
  function drawBackdropCosmic(ctx, W, H, t, opt) {
    opt = opt || {};
    var horizon = H * 0.46, i, r;
    ctx.fillStyle = lg(ctx, 0, 0, 0, horizon * 1.2, [0, '#070314', 0.3, '#180a38', 0.62, '#30135f', 0.86, '#4d1d7e', 1, '#8a3fb0']);
    ctx.fillRect(0, 0, W, horizon * 1.2);
    // 성운
    ctx.fillStyle = rg(ctx, W * 0.28, H * 0.2, 0, W * 0.28, H * 0.2, W * 0.45, [0, 'rgba(170,90,255,0.35)', 0.5, 'rgba(90,50,200,0.16)', 1, 'rgba(40,10,90,0)']);
    ctx.fillRect(0, 0, W, horizon * 1.2);
    ctx.fillStyle = rg(ctx, W * 0.78, H * 0.28, 0, W * 0.78, H * 0.28, W * 0.38, [0, 'rgba(70,220,255,0.25)', 0.5, 'rgba(60,120,220,0.1)', 1, 'rgba(20,30,90,0)']);
    ctx.fillRect(0, 0, W, horizon * 1.2);
    // 별
    var rs = rng(9797);
    for (i = 0; i < 80; i++) {
      var sx = rs() * W, sy = rs() * H * 0.44, tw = 0.45 + 0.5 * Math.abs(Math.sin(t * (0.8 + (i % 5) * 0.3) + i));
      ctx.fillStyle = 'rgba(235,230,255,' + (tw * (0.35 + rs() * 0.55)) + ')';
      ctx.fillRect(sx, sy, 1.4 + (i % 3) * 0.5, 1.4 + (i % 3) * 0.5);
    }
    // 행성 고리
    ctx.strokeStyle = 'rgba(170,140,255,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(W * 0.2, H * 0.15, W * 0.11, H * 0.022, -0.35, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(120,80,200,0.55)';
    ctx.beginPath(); ctx.arc(W * 0.2, H * 0.15, W * 0.05, 0, TAU); ctx.fill();
    // 떠 있는 수정 오벨리스크 4개
    for (i = 0; i < 4; i++) {
      var ox = W * (0.14 + i * 0.24) + Math.sin(t * 0.5 + i) * 5;
      var oy = horizon - H * (0.065 + (i % 2) * 0.035) + Math.sin(t * 1.1 + i * 1.7) * 6;
      var oh = H * (0.075 + (i % 2) * 0.02), ow = oh * 0.28;
      ctx.fillStyle = 'rgba(150,110,255,0.2)';
      ctx.beginPath(); ctx.ellipse(ox, oy + oh * 0.2, ow * 2.2, oh * 0.7, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = lg(ctx, ox - ow, oy - oh / 2, ox + ow, oy + oh / 2, [0, '#d9c8ff', 0.35, '#8a5cff', 0.7, '#4a248f', 1, '#241046']);
      ctx.beginPath(); ctx.moveTo(ox, oy - oh * 0.62); ctx.lineTo(ox + ow, oy - oh * 0.08); ctx.lineTo(ox + ow * 0.55, oy + oh * 0.5); ctx.lineTo(ox - ow * 0.55, oy + oh * 0.5); ctx.lineTo(ox - ow, oy - oh * 0.08); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(230,220,255,0.55)';
      ctx.beginPath(); ctx.moveTo(ox, oy - oh * 0.62); ctx.lineTo(ox + ow * 0.28, oy - oh * 0.08); ctx.lineTo(ox, oy + oh * 0.4); ctx.closePath(); ctx.fill();
    }
    // 지평선 능선
    ctx.fillStyle = '#1a0b38';
    ctx.beginPath(); ctx.moveTo(0, horizon + 6); ctx.lineTo(0, horizon - H * 0.02); ctx.lineTo(W * 0.2, horizon - H * 0.05); ctx.lineTo(W * 0.36, horizon - H * 0.015); ctx.lineTo(W * 0.54, horizon - H * 0.055); ctx.lineTo(W * 0.72, horizon - H * 0.02); ctx.lineTo(W * 0.88, horizon - H * 0.045); ctx.lineTo(W, horizon - H * 0.015); ctx.lineTo(W, horizon + 10); ctx.closePath(); ctx.fill();
    // 제단 바닥
    var groundY = horizon + H * 0.045;
    ctx.fillStyle = lg(ctx, 0, groundY, 0, H, [0, '#1c0d3a', 0.35, '#140929', 0.75, '#0a0418', 1, '#05020d']);
    ctx.fillRect(0, groundY, W, H - groundY);
    // 룬 원 · 빛나는 균열
    var cx = W * 0.5, cy = groundY + H * 0.115;
    ctx.save();
    ctx.strokeStyle = 'rgba(170,120,255,' + (0.35 + 0.25 * Math.sin(t * 1.8)) + ')'; ctx.lineWidth = 2;
    for (i = 1; i <= 3; i++) {
      ctx.beginPath(); ctx.ellipse(cx, cy, W * 0.1 * i, H * 0.02 * i, 0, 0, TAU); ctx.stroke();
    }
    for (i = 0; i < 8; i++) {
      var ra = i * 0.785 + t * 0.25;
      ctx.fillStyle = 'rgba(190,150,255,0.5)';
      ctx.fillRect(cx + Math.cos(ra) * W * 0.22, cy + Math.sin(ra) * H * 0.04, 3, 3);
    }
    ctx.restore();
    // 떠다니는 마력 입자
    for (i = 0; i < 18; i++) {
      var px = (i * 83.1) % W, py = H - ((i * 127.7 + t * (16 + (i % 4) * 8)) % (H * 0.85));
      ctx.fillStyle = 'rgba(190,150,255,' + (0.25 + 0.4 * Math.abs(Math.sin(t * 2 + i))) + ')';
      ctx.beginPath(); ctx.arc(px, py, 1.4 + (i % 2), 0, TAU); ctx.fill();
    }
    nightOverlay(ctx, W, H, t, opt.night || 0, 9797);
  }

  function drawBackdropTheme(ctx, id, W, H, t, opt) {
    if (id === 'city') drawBackdropCity(ctx, W, H, t, opt);
    else if (id === 'volcano') drawBackdropVolcano(ctx, W, H, t, opt);
    else if (id === 'beach') drawBackdropBeach(ctx, W, H, t, opt);
    else if (id === 'cosmic') drawBackdropCosmic(ctx, W, H, t, opt);
    else drawBackdropThunder(ctx, W, H, t, opt);
  }

  /* ══════════════════════════════ 타이탄 로드 (우주 워로드) ══════════════════════════════ */
  function drawTitan(ctx, x, baseY, scale, t, opt) {
    opt = opt || {};
    var S = (scale || 1) * 1.12;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S, S);
    // v4: 부드러운 접지 그림자 (사전 베이크 스프라이트)
    drawSoftShadow(ctx, 0, 2, 66, 13, 0.64);
    // 보랏빛 코스믹 오라
    var pulse = 0.6 + 0.4 * Math.sin(t * 2.4);
    ctx.fillStyle = rg(ctx, 0, -92, 0, 0, -92, 96, [0, 'rgba(170,110,255,' + (0.26 * pulse) + ')', 0.6, 'rgba(90,40,200,0.12)', 1, 'rgba(40,10,90,0)']);
    ctx.beginPath(); ctx.arc(0, -92, 96, 0, TAU); ctx.fill();
    // 망토
    ctx.fillStyle = lg(ctx, -50, -140, 40, -8, [0, '#5b1e9e', 0.45, '#31105e', 1, '#170630']);
    ctx.beginPath(); ctx.moveTo(-34, -132); ctx.quadraticCurveTo(-72, -80, -56, -4); ctx.lineTo(-22, -10); ctx.lineTo(-20, -120); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    ctx.beginPath(); ctx.moveTo(34, -132); ctx.quadraticCurveTo(72, -80, 56, -4); ctx.lineTo(22, -10); ctx.lineTo(20, -120); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.2; ctx.stroke();
    // v4: 보랏빛/금빛 망토 림 라이트
    ctx.strokeStyle = 'rgba(230,190,255,0.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(35, -131); ctx.quadraticCurveTo(71, -80, 55.5, -5); ctx.stroke();
    // 다리 (보랏빛 장갑)
    for (var li = -1; li <= 1; li += 2) {
      var lx = li * 20;
      ctx.fillStyle = lg(ctx, lx - 14, 0, lx + 14, 0, [0, '#1c0b3a', 0.38, '#6a35c8', 0.62, '#3a1a74', 1, '#120524']);
      ctx.beginPath(); ctx.moveTo(lx - 15, -64); ctx.lineTo(lx + 15, -64); ctx.lineTo(lx + 12, -22); ctx.lineTo(lx + 18, 0); ctx.lineTo(lx - 16, 0); ctx.lineTo(lx - 11, -24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2.1; ctx.stroke();   // v4: 잉크 외곽선
      // 황금 무릎 · 발목 장식
      ctx.fillStyle = lg(ctx, lx - 12, -44, lx + 12, -26, [0, '#fff0b0', 0.45, '#e6a92e', 1, '#7a4d0a']);
      ctx.beginPath(); ctx.moveTo(lx - 12, -40); ctx.lineTo(lx + 12, -40); ctx.lineTo(lx + 8, -24); ctx.lineTo(lx - 8, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0b93c';
      ctx.fillRect(lx - 15, -6, 30, 6);
    }
    // 몸통 (우주 장갑 + 금장 테두리)
    ctx.fillStyle = lg(ctx, -48, -148, 44, -60, [0, '#2a1058', 0.22, '#7b45da', 0.46, '#b98cff', 0.64, '#5a2aa8', 0.86, '#2a0f56', 1, '#16052e']);
    ctx.beginPath();
    ctx.moveTo(-42, -66); ctx.lineTo(42, -66);
    ctx.quadraticCurveTo(52, -100, 42, -132);
    ctx.lineTo(22, -146); ctx.lineTo(-22, -146);
    ctx.lineTo(-42, -132);
    ctx.quadraticCurveTo(-52, -100, -42, -66);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // v4: 금빛/보랏빛 림 라이트 (몸통 오른쪽 가장자리)
    ctx.strokeStyle = 'rgba(255,220,130,0.7)'; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(42, -67); ctx.quadraticCurveTo(52, -100, 42, -132); ctx.stroke();
    // 금장 흉갑
    ctx.strokeStyle = 'rgba(255,214,110,0.85)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-34, -130); ctx.lineTo(-18, -110); ctx.lineTo(0, -122); ctx.lineTo(18, -110); ctx.lineTo(34, -130); ctx.stroke();
    // 가슴 코어 (보랏빛 별)
    var cp = 0.65 + 0.35 * Math.sin(t * 4.2);
    ctx.fillStyle = rg(ctx, 0, -98, 0, 0, -98, 26, [0, 'rgba(235,220,255,' + (0.95 * cp) + ')', 0.35, 'rgba(170,110,255,' + (0.7 * cp) + ')', 1, 'rgba(80,30,200,0)']);
    ctx.beginPath(); ctx.arc(0, -98, 26, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f6eeff';
    ctx.beginPath(); ctx.arc(0, -98, 7, 0, TAU); ctx.fill();
    // 어깨 갑옷 (뾰족한 보랏빛 폴드론)
    for (var si = -1; si <= 1; si += 2) {
      ctx.fillStyle = lg(ctx, si * 36, -154, si * 70, -112, [0, '#c8a4ff', 0.35, '#7a45da', 0.7, '#3a1a74', 1, '#16052e']);
      ctx.beginPath(); ctx.moveTo(si * 34, -140); ctx.lineTo(si * 58, -158); ctx.lineTo(si * 72, -132); ctx.lineTo(si * 64, -110); ctx.lineTo(si * 36, -118); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();   // v4: 잉크 외곽선
      ctx.fillStyle = '#f0b93c';
      ctx.beginPath(); ctx.moveTo(si * 58, -158); ctx.lineTo(si * 66, -132); ctx.lineTo(si * 52, -136); ctx.closePath(); ctx.fill();
    }
    // 머리 (투구 + 왕관 + 빛나는 눈)
    ctx.fillStyle = lg(ctx, -18, -196, 16, -148, [0, '#b98cff', 0.35, '#6a35c8', 0.72, '#2a1058', 1, '#140428']);
    ctx.beginPath(); ctx.moveTo(-19, -152); ctx.quadraticCurveTo(-22, -180, 0, -186); ctx.quadraticCurveTo(22, -180, 19, -152); ctx.lineTo(10, -148); ctx.lineTo(-10, -148); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.3; ctx.lineJoin = 'round'; ctx.stroke();   // v4: 잉크 외곽선
    // 왕관 3가닥
    ctx.fillStyle = '#f2bd42';
    ctx.beginPath(); ctx.moveTo(-18, -182); ctx.lineTo(-22, -204); ctx.lineTo(-8, -190); ctx.lineTo(0, -210); ctx.lineTo(8, -190); ctx.lineTo(22, -204); ctx.lineTo(18, -182); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.92)'; ctx.lineWidth = 2; ctx.stroke();
    // v4: 금빛 왕관 림 라이트
    ctx.strokeStyle = 'rgba(255,240,180,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-20, -200); ctx.lineTo(-8, -189.5); ctx.lineTo(0, -208); ctx.stroke();
    ctx.fillStyle = 'rgba(235,220,255,' + (0.85 + 0.15 * Math.sin(t * 5)) + ')';
    ctx.fillRect(-11, -170, 8, 4); ctx.fillRect(3, -170, 8, 4);
    ctx.fillStyle = rg(ctx, 0, -168, 0, 0, -168, 26, [0, 'rgba(180,120,255,0.45)', 1, 'rgba(80,30,200,0)']);
    ctx.beginPath(); ctx.arc(0, -168, 26, 0, TAU); ctx.fill();
    // 오른팔: 코스믹 블레이드
    ctx.strokeStyle = '#6a35c8'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(48, -126); ctx.lineTo(66, -96); ctx.stroke();
    ctx.fillStyle = lg(ctx, 60, -190, 84, -110, [0, '#f0e4ff', 0.35, '#a46cff', 0.7, '#4a1f9e', 1, '#1c0838']);
    ctx.beginPath(); ctx.moveTo(66, -96); ctx.lineTo(56, -160); ctx.lineTo(74, -198); ctx.lineTo(82, -150); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();   // v4: 잉크 외곽선
    ctx.strokeStyle = 'rgba(220,190,255,' + (0.5 + 0.4 * Math.sin(t * 5)) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(68, -110); ctx.lineTo(75, -186); ctx.stroke();
    // 왼팔: 황금 6보석 건틀렛 (화면 왼쪽으로 뻗어 앞을 겨눔)
    ctx.strokeStyle = '#6a35c8'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(-48, -126); ctx.lineTo(-62, -92); ctx.stroke();
    ctx.fillStyle = lg(ctx, -88, -110, -44, -66, [0, '#fff3b8', 0.3, '#f2bd42', 0.62, '#a06b12', 1, '#5c3706']);
    ctx.beginPath(); ctx.moveTo(-84, -98); ctx.lineTo(-46, -106); ctx.lineTo(-40, -72); ctx.lineTo(-78, -62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(3,6,10,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();   // v4: 잉크 외곽선
    // 손가락 마디 4개
    ctx.fillStyle = '#f2bd42';
    for (var fi = 0; fi < 4; fi++) {
      var fx = -82 + fi * 11;
      ctx.beginPath(); ctx.ellipse(fx, -58, 5.5, 9, 0.2, 0, TAU); ctx.fill();
    }
    // 6보석 (무지개빛)
    var gemCols = ['#a86cff', '#ff5d5d', '#4da3ff', '#4fe07c', '#ffd84a', '#ff9b3d'];
    for (var gi = 0; gi < 6; gi++) {
      var gx = -80 + gi * 7.4, gy = gi < 4 ? -86 : -74 + (gi - 4) * 3;
      var gp = 0.6 + 0.4 * Math.sin(t * 5 + gi * 1.1);
      ctx.fillStyle = gemCols[gi];
      ctx.beginPath(); ctx.arc(gx, gy, 4.2, 0, TAU); ctx.fill();
      ctx.fillStyle = rg(ctx, gx, gy, 0, gx, gy, 11, [0, 'rgba(255,255,255,' + (0.55 * gp) + ')', 1, 'rgba(255,255,255,0)']);
      ctx.beginPath(); ctx.arc(gx, gy, 11, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  /* ══════════════════════════════ 내 악당 (커스텀 빌더) ══════════════════════════════ */
  var CV_COLORS = {
    purple: { main: '#8b5cf6', dark: '#2e1a66', light: '#d6c4ff', glow: 'rgba(170,120,255,' },
    red:    { main: '#ef4444', dark: '#5c1414', light: '#ffc2b8', glow: 'rgba(255,110,90,' },
    blue:   { main: '#3b82f6', dark: '#122a5c', light: '#bfe0ff', glow: 'rgba(110,180,255,' },
    green:  { main: '#22c55e', dark: '#0f3d22', light: '#bff5cf', glow: 'rgba(110,240,150,' },
    gold:   { main: '#f5b93b', dark: '#5c3b08', light: '#fff0b8', glow: 'rgba(255,210,110,' },
    black:  { main: '#3a3f4b', dark: '#0b0d12', light: '#b9c2d0', glow: 'rgba(170,190,220,' }
  };

  // spec: { body: 'warrior'|'robot'|'dino'|'titan', color: 'purple'|..., weapon: 'shield'|'ray'|'horn'|'gauntlet', boss: bool }
  function drawCustomVillain(ctx, x, baseY, scale, t, spec) {
    spec = spec || {};
    var pal = CV_COLORS[spec.color] || CV_COLORS.purple;
    var body = spec.body || 'warrior', weapon = spec.weapon || 'shield', boss = !!spec.boss;
    var S = (scale || 1) * (boss ? 1.3 : 1);
    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(S, S);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath(); ctx.ellipse(0, 0, 54, 10, 0, 0, TAU); ctx.fill();
    var pulse = 0.6 + 0.4 * Math.sin(t * 2.6);
    // 오라
    ctx.fillStyle = rg(ctx, 0, -92, 0, 0, -92, 94, [0, pal.glow + (0.24 * pulse) + ')', 0.6, pal.glow + '0.08)', 1, 'rgba(0,0,0,0)']);
    ctx.beginPath(); ctx.arc(0, -92, 94, 0, TAU); ctx.fill();

    if (body === 'dino') {
      // 공룡형: 꼬리 · 다리 · 몸통 · 큰 턱
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(22, -40); ctx.quadraticCurveTo(72, -30, 76, 0); ctx.stroke();
      ctx.strokeStyle = pal.main; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(22, -40); ctx.quadraticCurveTo(72, -30, 76, 0); ctx.stroke();
      for (var dl = -1; dl <= 1; dl += 2) {
        ctx.fillStyle = pal.dark;
        ctx.beginPath(); ctx.ellipse(dl * 16, -8, 13, 12, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = pal.main;
        ctx.beginPath(); ctx.ellipse(dl * 16, -14, 10, 8, 0, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = lg(ctx, -36, -122, 32, -44, [0, pal.light, 0.25, pal.main, 0.75, pal.dark, 1, '#0a0a10']);
      ctx.beginPath(); ctx.ellipse(0, -76, 36, 42, 0.1, 0, TAU); ctx.fill();
      // 배 비늘
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (var bs = 0; bs < 4; bs++) { ctx.beginPath(); ctx.ellipse(-8, -102 + bs * 13, 16, 5, 0, 0, TAU); ctx.fill(); }
      // 머리 + 턱
      ctx.fillStyle = lg(ctx, -36, -164, 30, -116, [0, pal.light, 0.3, pal.main, 0.8, pal.dark, 1, '#0a0a10']);
      ctx.beginPath(); ctx.moveTo(-34, -128); ctx.quadraticCurveTo(-30, -164, 0, -168); ctx.quadraticCurveTo(28, -166, 34, -132); ctx.lineTo(40, -118); ctx.lineTo(-32, -116); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.light;
      for (var th2 = 0; th2 < 3; th2++) { ctx.beginPath(); ctx.moveTo(-22 + th2 * 13, -112); ctx.lineTo(-18 + th2 * 13, -104); ctx.lineTo(-14 + th2 * 13, -112); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,240,180,' + (0.8 + 0.2 * Math.sin(t * 5)) + ')';
      ctx.beginPath(); ctx.ellipse(-12, -144, 6, 3.4, -0.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(12, -146, 6, 3.4, 0.2, 0, TAU); ctx.fill();
    } else if (body === 'robot') {
      // 로봇형: 사각 머리 + 안테나 + 흡기 그릴 + 유압 다리
      for (var rl = -1; rl <= 1; rl += 2) {
        ctx.fillStyle = lg(ctx, rl * 22 - 12, 0, rl * 22 + 12, 0, [0, pal.dark, 0.5, pal.main, 1, '#0a0a10']);
        ctx.fillRect(rl * 24 - 11, -58, 22, 40);
        ctx.fillStyle = pal.dark; ctx.fillRect(rl * 24 - 14, -20, 28, 20);
        ctx.fillStyle = pal.light; ctx.fillRect(rl * 24 - 7, -10, 14, 3);
      }
      ctx.fillStyle = lg(ctx, -42, -136, 40, -56, [0, pal.light, 0.25, pal.main, 0.62, pal.dark, 1, '#0a0a10']);
      ctx.beginPath(); ctx.moveTo(-40, -58); ctx.lineTo(40, -58); ctx.lineTo(46, -96); ctx.lineTo(34, -134); ctx.lineTo(-34, -134); ctx.lineTo(-46, -96); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.dark; ctx.fillRect(-28, -80, 56, 7);
      ctx.fillStyle = pal.glow + (0.7 * pulse) + ')';
      for (var rv = 0; rv < 4; rv++) ctx.fillRect(-23 + rv * 13, -78.5, 8, 3);
      ctx.fillStyle = rg(ctx, 0, -104, 0, 0, -104, 20, [0, pal.light, 0.5, pal.main, 1, 'rgba(0,0,0,0)']);
      ctx.beginPath(); ctx.arc(0, -104, 20, 0, TAU); ctx.fill();
      // 머리
      ctx.fillStyle = lg(ctx, -22, -184, 18, -138, [0, pal.light, 0.3, pal.main, 0.75, pal.dark, 1, '#0a0a10']);
      ctx.fillRect(-22, -176, 44, 38);
      ctx.fillStyle = 'rgba(8,10,16,0.9)'; ctx.fillRect(-17, -166, 34, 12);
      ctx.fillStyle = pal.glow + (0.85 + 0.15 * Math.sin(t * 6)) + ')';
      ctx.fillRect(-13, -163, 26, 5);
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(12, -176); ctx.lineTo(20, -196); ctx.stroke();
      ctx.fillStyle = pal.light; ctx.beginPath(); ctx.arc(20, -196, 3.5, 0, TAU); ctx.fill();
    } else if (body === 'titan') {
      // 타이탄형: 거대한 어깨 · 왕관 · 별 코어
      for (var tl = -1; tl <= 1; tl += 2) {
        ctx.fillStyle = lg(ctx, tl * 20 - 14, 0, tl * 20 + 14, 0, [0, pal.dark, 0.45, pal.main, 1, '#09090f']);
        ctx.beginPath(); ctx.moveTo(tl * 20 - 15, -62); ctx.lineTo(tl * 20 + 15, -62); ctx.lineTo(tl * 20 + 12, -20); ctx.lineTo(tl * 20 + 17, 0); ctx.lineTo(tl * 20 - 16, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = pal.light; ctx.fillRect(tl * 20 - 12, -40, 24, 6);
      }
      ctx.fillStyle = lg(ctx, -48, -148, 44, -60, [0, pal.dark, 0.25, pal.main, 0.5, pal.light, 0.68, pal.main, 0.9, pal.dark, 1, '#09090f']);
      ctx.beginPath(); ctx.moveTo(-42, -66); ctx.lineTo(42, -66); ctx.quadraticCurveTo(52, -100, 42, -132); ctx.lineTo(22, -146); ctx.lineTo(-22, -146); ctx.lineTo(-42, -132); ctx.quadraticCurveTo(-52, -100, -42, -66); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rg(ctx, 0, -98, 0, 0, -98, 25, [0, pal.light, 0.4, pal.main, 1, 'rgba(0,0,0,0)']);
      ctx.beginPath(); ctx.arc(0, -98, 25, 0, TAU); ctx.fill();
      for (var ts2 = -1; ts2 <= 1; ts2 += 2) {
        ctx.fillStyle = pal.dark;
        ctx.beginPath(); ctx.moveTo(ts2 * 34, -140); ctx.lineTo(ts2 * 60, -160); ctx.lineTo(ts2 * 74, -132); ctx.lineTo(ts2 * 64, -110); ctx.lineTo(ts2 * 36, -118); ctx.closePath(); ctx.fill();
        ctx.fillStyle = pal.main;
        ctx.beginPath(); ctx.moveTo(ts2 * 36, -136); ctx.lineTo(ts2 * 58, -152); ctx.lineTo(ts2 * 66, -130); ctx.lineTo(ts2 * 58, -118); ctx.lineTo(ts2 * 38, -122); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = lg(ctx, -18, -196, 16, -148, [0, pal.light, 0.35, pal.main, 0.72, pal.dark, 1, '#09090f']);
      ctx.beginPath(); ctx.moveTo(-19, -152); ctx.quadraticCurveTo(-22, -180, 0, -186); ctx.quadraticCurveTo(22, -180, 19, -152); ctx.lineTo(10, -148); ctx.lineTo(-10, -148); ctx.closePath(); ctx.fill();
      ctx.fillStyle = pal.light;
      ctx.fillRect(-11, -170, 8, 4); ctx.fillRect(3, -170, 8, 4);
    } else {
      // 전사형: 망토 · 판금 갑옷 · 투구
      ctx.fillStyle = pal.dark;
      ctx.beginPath(); ctx.moveTo(-32, -130); ctx.quadraticCurveTo(-66, -78, -52, -6); ctx.lineTo(-20, -12); ctx.lineTo(-18, -120); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(32, -130); ctx.quadraticCurveTo(66, -78, 52, -6); ctx.lineTo(20, -12); ctx.lineTo(18, -120); ctx.closePath(); ctx.fill();
      for (var wl = -1; wl <= 1; wl += 2) {
        ctx.fillStyle = lg(ctx, wl * 20 - 14, 0, wl * 20 + 14, 0, [0, pal.dark, 0.45, pal.main, 1, '#09090f']);
        ctx.beginPath(); ctx.moveTo(wl * 20 - 14, -64); ctx.lineTo(wl * 20 + 14, -64); ctx.lineTo(wl * 20 + 10, -22); ctx.lineTo(wl * 20 + 16, 0); ctx.lineTo(wl * 20 - 15, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = pal.light; ctx.fillRect(wl * 20 - 11, -42, 22, 6);
      }
      ctx.fillStyle = lg(ctx, -42, -142, 38, -60, [0, pal.dark, 0.3, pal.main, 0.55, pal.light, 0.7, pal.main, 1, '#09090f']);
      ctx.beginPath(); ctx.moveTo(-36, -64); ctx.lineTo(36, -64); ctx.quadraticCurveTo(44, -98, 34, -128); ctx.lineTo(16, -140); ctx.lineTo(-16, -140); ctx.lineTo(-34, -128); ctx.quadraticCurveTo(-44, -98, -36, -64); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.light; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-22, -70); ctx.lineTo(0, -96); ctx.lineTo(22, -70); ctx.moveTo(0, -96); ctx.lineTo(0, -132); ctx.stroke();
      for (var ws = -1; ws <= 1; ws += 2) {
        ctx.fillStyle = pal.dark;
        ctx.beginPath(); ctx.ellipse(ws * 40, -128, 22, 18, ws * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = pal.main;
        ctx.beginPath(); ctx.ellipse(ws * 40, -130, 17, 13, ws * 0.3, 0, TAU); ctx.fill();
        ctx.fillStyle = pal.light;
        ctx.beginPath(); ctx.arc(ws * 40, -130, 5, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = lg(ctx, -18, -188, 16, -144, [0, pal.light, 0.35, pal.main, 0.72, pal.dark, 1, '#09090f']);
      ctx.beginPath(); ctx.moveTo(-19, -148); ctx.quadraticCurveTo(-22, -176, 0, -182); ctx.quadraticCurveTo(22, -176, 19, -148); ctx.lineTo(10, -144); ctx.lineTo(-10, -144); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(10,12,18,0.85)'; ctx.fillRect(-13, -166, 26, 6);
      ctx.fillStyle = pal.glow + (0.85 + 0.15 * Math.sin(t * 5)) + ')';
      ctx.fillRect(-10, -165, 8, 4); ctx.fillRect(2, -165, 8, 4);
    }

    // ── 무기 / 특징 ──
    if (weapon === 'shield') {
      ctx.save(); ctx.translate(-48, -92);
      var sp = 0.75 + 0.25 * Math.sin(t * 3.4);
      ctx.strokeStyle = pal.glow + (0.9 * sp) + ')'; ctx.lineWidth = 4;
      ctx.fillStyle = pal.glow + (0.22 + 0.12 * sp) + ')';
      ctx.beginPath();
      for (var hi = 0; hi < 6; hi++) { var ha = hi * Math.PI / 3 - Math.PI / 2; var hx = Math.cos(ha) * 30, hy = Math.sin(ha) * 34; if (hi === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = pal.light; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if (weapon === 'ray') {
      ctx.fillStyle = pal.dark;
      ctx.fillRect(-58, -138, 30, 18);
      ctx.fillStyle = pal.main;
      ctx.fillRect(-56, -135, 26, 12);
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-56, -130); ctx.lineTo(-78, -138); ctx.stroke();
      var rp = 0.6 + 0.4 * Math.sin(t * 6);
      ctx.fillStyle = rg(ctx, -80, -138, 0, -80, -138, 16, [0, pal.light, 0.35, pal.glow + (0.7 * rp) + ')', 1, 'rgba(0,0,0,0)']);
      ctx.beginPath(); ctx.arc(-80, -138, 16, 0, TAU); ctx.fill();
      ctx.strokeStyle = pal.glow + (0.7 * rp) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-80, -138); ctx.lineTo(-104, -140); ctx.stroke();
    } else if (weapon === 'horn') {
      for (var hd = -1; hd <= 1; hd += 2) {
        var hy2 = body === 'dino' ? -162 : -176;
        ctx.fillStyle = pal.dark;
        ctx.beginPath(); ctx.moveTo(hd * 10, hy2 + 6); ctx.quadraticCurveTo(hd * 34, hy2 - 10, hd * 20, hy2 - 34); ctx.quadraticCurveTo(hd * 22, hy2 - 10, hd * 2, hy2 + 2); ctx.closePath(); ctx.fill();
        var fp = 0.6 + 0.4 * Math.sin(t * 7 + hd);
        ctx.fillStyle = rg(ctx, hd * 24, hy2 - 16, 0, hd * 24, hy2 - 16, 24, [0, 'rgba(255,240,170,' + (0.85 * fp) + ')', 0.45, 'rgba(255,120,40,' + (0.6 * fp) + ')', 1, 'rgba(255,60,20,0)']);
        ctx.beginPath(); ctx.arc(hd * 24, hy2 - 16, 24, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,180,80,' + (0.8 * fp) + ')';
        ctx.beginPath(); ctx.moveTo(hd * 20, hy2 - 34); ctx.lineTo(hd * 30, hy2 - 52 * fp); ctx.lineTo(hd * 26, hy2 - 30); ctx.closePath(); ctx.fill();
      }
    } else if (weapon === 'gauntlet') {
      ctx.fillStyle = lg(ctx, -90, -110, -44, -62, [0, '#fff3b8', 0.3, '#f2bd42', 0.62, '#a06b12', 1, '#5c3706']);
      ctx.beginPath(); ctx.moveTo(-88, -96); ctx.lineTo(-48, -106); ctx.lineTo(-42, -70); ctx.lineTo(-80, -60); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2bd42';
      for (var gf = 0; gf < 4; gf++) { ctx.beginPath(); ctx.ellipse(-86 + gf * 11, -56, 5.5, 9, 0.2, 0, TAU); ctx.fill(); }
      var gems = [pal.main, pal.light, '#ffffff'];
      for (var gg = 0; gg < 3; gg++) {
        var gx2 = -80 + gg * 14, gy2 = -84 - (gg === 1 ? 4 : 0);
        var gp2 = 0.6 + 0.4 * Math.sin(t * 5 + gg);
        ctx.fillStyle = gems[gg]; ctx.beginPath(); ctx.arc(gx2, gy2, 4.4, 0, TAU); ctx.fill();
        ctx.fillStyle = rg(ctx, gx2, gy2, 0, gx2, gy2, 12, [0, 'rgba(255,255,255,' + (0.55 * gp2) + ')', 1, 'rgba(255,255,255,0)']);
        ctx.beginPath(); ctx.arc(gx2, gy2, 12, 0, TAU); ctx.fill();
      }
    }
    // 거대 보스: 황금 왕관 + 뿔
    if (boss) {
      ctx.fillStyle = '#f2bd42';
      var crownY = body === 'dino' ? -164 : (body === 'robot' ? -176 : -182);
      ctx.beginPath(); ctx.moveTo(-20, crownY); ctx.lineTo(-24, crownY - 20); ctx.lineTo(-9, crownY - 8); ctx.lineTo(0, crownY - 26); ctx.lineTo(9, crownY - 8); ctx.lineTo(24, crownY - 20); ctx.lineTo(20, crownY); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); ctx.arc(0, crownY - 6, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,90,70,' + (0.35 + 0.35 * Math.sin(t * 3)) + ')'; ctx.beginPath(); ctx.arc(0, crownY - 6, 10, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  MPTH.art = {
    mulberry32: mulberry32, rng: rng, clamp: clamp, lerp: lerp,
    drawPine: drawPine, drawPalm: drawPalm, drawBoulder: drawBoulder, drawFern: drawFern, drawGrass: drawGrass,
    drawHammer: drawHammer, drawStormAxe: drawStormAxe, drawHand: drawHand, drawPalmOrb: drawPalmOrb, drawRing: drawRing,
    boltPoints: boltPoints, drawBolt: drawBolt, drawLightning: drawLightning,
    drawAegis: drawAegis, drawMech: drawMech, drawTRex: drawTRex, drawRaptor: drawRaptor, drawTrike: drawTrike,
    drawCampfire: drawCampfire, drawFlare: drawFlare, drawCracks: drawCracks,
    drawBackdropThunder: drawBackdropThunder, drawBackdropDino: drawBackdropDino,
    drawBackdropCity: drawBackdropCity, drawBackdropVolcano: drawBackdropVolcano, drawBackdropBeach: drawBackdropBeach,
    drawBackdropCosmic: drawBackdropCosmic, drawBackdropTheme: drawBackdropTheme,
    drawTitan: drawTitan, drawCustomVillain: drawCustomVillain, CV_COLORS: CV_COLORS,
    POSES: POSES,
    // v4: 공용 그래픽 유틸 (접지 그림자 스프라이트 · 노이즈 테이블)
    drawSoftShadow: drawSoftShadow, getSoftShadowSprite: getSoftShadowSprite, drawNoiseTable: drawNoiseTable,
    HAMMER_NOISE: HAMMER_NOISE, AXE_NOISE: AXE_NOISE, GROUND_CRACKS: GROUND_CRACKS, GROUND_PEBBLES: GROUND_PEBBLES
  };
})(typeof window !== 'undefined' ? window : globalThis);
