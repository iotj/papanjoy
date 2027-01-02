/* 7. 디저트 공방 — 화이트 세라믹 접시 위에 베이스·휘핑크림·블루베리·시럽·민트로 꾸미기 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, cy, rx, ry, rb, cyB;
  var base = 'tart', tool = 'cream', items = [], stroke = null, t = 0, baseBorn = 0, sprinkleFlip = 0, toolIds = 0;
  var syrupCol = 'purple';
  var syrupGrad = false;
  /* 그라데이션 시럽의 끝색 짝 (시작색 → 자연스럽게 이어지는 파스텔 색) */
  var GRAD_PAIR = { purple: 'blue', blue: 'green', yellow: 'beige', white: 'yellow', green: 'yellow', beige: 'purple' };

  function layout() {
    W = BB.W; H = BB.H; cx = BB.cx;
    rx = Math.min(W * 0.44, 252);
    ry = rx * 0.30;
    cy = H * 0.48;
    cyB = cy - ry * 0.10;
    rb = rx * 0.60;
  }

  function reset() {
    layout();
    base = 'tart'; tool = 'cream'; items = []; stroke = null; t = 0; baseBorn = 0; sprinkleFlip = 0; syrupCol = 'purple'; syrupGrad = false;
    if (BB.syncTray) BB.syncTray();
  }

  function setBase(k) {
    base = k;
    baseBorn = t;
    BB.audio.baseSwap();
    if (BB.syncTray) BB.syncTray();
  }
  function setTool(k) {
    tool = k;
    BB.audio.click();
    if (BB.syncTray) BB.syncTray();
  }
  function setSyrupCol(k) {
    if (!SYRUP_PALS[k] || syrupCol === k) return;
    syrupCol = k;
    BB.audio.click();
    if (BB.syncSyrupPal) BB.syncSyrupPal();
  }
  function setSyrupGrad(v) {
    if (syrupGrad === !!v) return;
    syrupGrad = !!v;
    BB.audio.click();
    if (BB.syncSyrupPal) BB.syncSyrupPal();
  }

  function inRegion(x, y) {
    return Math.abs(x - cx) <= rx * 0.88 && y >= cyB - rb * 1.25 && y <= cyB + rb * 0.62;
  }
  function clampPlace(x, y) {
    return {
      x: BB.clamp(x, cx - rx * 0.82, cx + rx * 0.82),
      y: BB.clamp(y, cyB - rb * 1.0, cyB + rb * 0.46)
    };
  }

  function update(dt) {
    t += dt;
  }

  /* ── 접시 ── */
  function drawPlate(c) {
    BB.shadow(c, cx, cy + ry * 0.62, rx * 1.08, ry * 1.10, '128,104,96', 1);
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    var g = c.createRadialGradient(cx - rx * 0.30, cy - ry * 0.45, ry * 0.2, cx, cy, rx * 1.06);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.62, '#FDFAF5');
    g.addColorStop(1, '#F2E9DD');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(176,150,120,0.32)';
    c.shadowBlur = 5;
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(176,150,120,0.32)';
    c.stroke();
    c.restore();
    /* 안쪽 홈 */
    c.beginPath();
    c.ellipse(cx, cy - ry * 0.03, rx * 0.74, ry * 0.68, 0, 0, Math.PI * 2);
    c.fillStyle = '#F8F2E9';
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = 'rgba(190,166,140,0.28)';
    c.stroke();
    c.beginPath();
    c.ellipse(cx, cy - ry * 0.03, rx * 0.73, ry * 0.67, 0, Math.PI * 0.12, Math.PI * 0.88);
    c.strokeStyle = 'rgba(190,164,130,0.22)';
    c.lineWidth = 2.2;
    c.stroke();
    /* 테두리 광택 */
    c.beginPath();
    c.ellipse(cx, cy, rx * 0.90, ry * 0.90, 0, Math.PI * 1.04, Math.PI * 1.74);
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 3.4;
    c.lineCap = 'round';
    c.stroke();
    /* 작은 장식 점 */
    c.fillStyle = 'rgba(214,190,150,0.55)';
    var dots = [[-0.80, 0.10], [0.80, 0.10], [0, 0.73], [0, -0.70]];
    for (var i = 0; i < dots.length; i++) {
      c.beginPath();
      c.arc(cx + dots[i][0] * rx, cy + dots[i][1] * ry, 2.4, 0, Math.PI * 2);
      c.fill();
    }
  }

  /* ── 베이스 ── */
  function drawTart(c) {
    var cyT = cyB - rb * 0.08;
    var byBot = cyB + rb * 0.24;
    c.beginPath();
    c.ellipse(cx, cyT, rb, rb * 0.34, 0, Math.PI, 0, true);
    c.lineTo(cx + rb * 0.84, byBot);
    c.ellipse(cx, byBot, rb * 0.84, rb * 0.28, 0, 0, Math.PI, false);
    c.closePath();
    var g = c.createLinearGradient(0, cyT, 0, byBot + rb * 0.28);
    g.addColorStop(0, '#FCE8C6');
    g.addColorStop(0.55, '#F3D39E');
    g.addColorStop(1, '#E8BF86');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(172,120,64,0.32)';
    c.shadowBlur = 4;
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(172,120,64,0.32)';
    c.lineJoin = 'round';
    c.stroke();
    c.restore();
    /* 주름 */
    c.save();
    c.beginPath();
    c.ellipse(cx, cyT, rb, rb * 0.34, 0, Math.PI, 0, true);
    c.lineTo(cx + rb * 0.84, byBot);
    c.ellipse(cx, byBot, rb * 0.84, rb * 0.28, 0, 0, Math.PI, false);
    c.closePath();
    c.clip();
    for (var u = -0.86; u <= 0.861; u += 0.172) {
      var tx = cx + u * rb;
      var ty = cyT + rb * 0.34 * Math.sqrt(Math.max(0, 1 - u * u));
      var bx0 = cx + u * rb * 0.84;
      var by0 = byBot + rb * 0.28 * Math.sqrt(Math.max(0, 1 - u * u));
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo((tx + bx0) / 2 + u * rb * 0.02, (ty + by0) / 2, bx0, by0);
      c.strokeStyle = 'rgba(172,120,66,0.30)';
      c.lineWidth = 2.6;
      c.stroke();
      c.beginPath();
      c.moveTo(tx + 2.4, ty);
      c.quadraticCurveTo((tx + bx0) / 2 + u * rb * 0.02 + 2.4, (ty + by0) / 2, bx0 + 2.4, by0);
      c.strokeStyle = 'rgba(255,244,220,0.62)';
      c.lineWidth = 1.6;
      c.stroke();
    }
    c.restore();
    /* 윗면 커스터드 */
    c.beginPath();
    c.ellipse(cx, cyT, rb, rb * 0.34, 0, 0, Math.PI * 2);
    var gt = c.createLinearGradient(0, cyT - rb * 0.34, 0, cyT + rb * 0.34);
    gt.addColorStop(0, '#FFFBF1');
    gt.addColorStop(1, '#F9EBCF');
    c.fillStyle = gt;
    c.fill();
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(172,120,64,0.32)';
    c.stroke();
    c.beginPath();
    c.ellipse(cx, cyT, rb * 0.82, rb * 0.26, 0, 0, Math.PI * 2);
    c.fillStyle = '#FCF2DC';
    c.fill();
    c.strokeStyle = 'rgba(200,164,108,0.30)';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(cx - rb * 0.1, cyT, rb * 0.5, rb * 0.15, 0.1, 0.2, Math.PI * 1.2);
    c.stroke();
    /* 하이라이트 */
    c.beginPath();
    c.ellipse(cx - rb * 0.55, cyT + rb * 0.06, rb * 0.12, rb * 0.035, -0.3, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fill();
  }

  function drawYogurt(c) {
    var cyT = cyB - rb * 0.06;
    var bot = cyB + rb * 0.42;
    c.beginPath();
    c.moveTo(cx - rb * 0.96, cyT);
    c.bezierCurveTo(cx - rb * 0.95, cyT + rb * 0.44, cx - rb * 0.60, bot, cx, bot);
    c.bezierCurveTo(cx + rb * 0.60, bot, cx + rb * 0.95, cyT + rb * 0.44, cx + rb * 0.96, cyT);
    c.closePath();
    var g = c.createLinearGradient(cx - rb, cyT, cx + rb, bot);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, '#FBF6EE');
    g.addColorStop(1, '#F0E4D2');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(176,150,120,0.32)';
    c.shadowBlur = 4;
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(176,150,120,0.32)';
    c.stroke();
    c.restore();
    /* 몸통 광택 */
    c.beginPath();
    c.moveTo(cx - rb * 0.72, cyT + rb * 0.10);
    c.quadraticCurveTo(cx - rb * 0.68, cyT + rb * 0.30, cx - rb * 0.42, cyT + rb * 0.46);
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = rb * 0.07;
    c.lineCap = 'round';
    c.stroke();
    /* 테두리 */
    c.beginPath();
    c.ellipse(cx, cyT, rb * 0.96, rb * 0.30, 0, 0, Math.PI * 2);
    c.fillStyle = '#FFFDFA';
    c.fill();
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(176,150,120,0.32)';
    c.stroke();
    /* 요거트 */
    c.beginPath();
    c.ellipse(cx, cyT + rb * 0.01, rb * 0.84, rb * 0.24, 0, 0, Math.PI * 2);
    var gy = c.createRadialGradient(cx - rb * 0.2, cyT - rb * 0.08, 2, cx, cyT, rb * 0.8);
    gy.addColorStop(0, '#FFFFFF');
    gy.addColorStop(0.7, '#FDFAF4');
    gy.addColorStop(1, '#F4EADC');
    c.fillStyle = gy;
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = 'rgba(196,170,140,0.28)';
    c.stroke();
    /* 휘저은 소용돌이 */
    c.strokeStyle = 'rgba(210,190,164,0.65)';
    c.lineWidth = 2.6;
    c.lineCap = 'round';
    c.beginPath();
    c.ellipse(cx, cyT + rb * 0.01, rb * 0.48, rb * 0.13, 0, Math.PI * 0.15, Math.PI * 1.45);
    c.stroke();
    c.beginPath();
    c.ellipse(cx + rb * 0.04, cyT + rb * 0.02, rb * 0.24, rb * 0.065, 0, Math.PI * 0.3, Math.PI * 1.5);
    c.stroke();
  }

  function drawPancake(c, born) {
    var i, cy0;
    for (i = 0; i < 3; i++) {
      cy0 = cyB + rb * 0.28 - i * rb * 0.165;
      var rx0 = rb * (0.92 - i * 0.03), ry0 = rb * 0.30;
      /* 옆면 두께 */
      c.beginPath();
      c.ellipse(cx, cy0 + rb * 0.075, rx0, ry0, 0, 0, Math.PI * 2);
      c.fillStyle = '#EBC488';
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(172,122,66,0.30)';
      c.stroke();
      /* 윗면 */
      c.beginPath();
      c.ellipse(cx, cy0, rx0, ry0, 0, 0, Math.PI * 2);
      var g = c.createLinearGradient(0, cy0 - ry0, 0, cy0 + ry0);
      g.addColorStop(0, '#FEF0CE');
      g.addColorStop(0.6, '#F8DAA2');
      g.addColorStop(1, '#EFC988');
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = 'rgba(172,122,66,0.30)';
      c.stroke();
      /* 결 */
      c.beginPath();
      c.ellipse(cx - rx0 * 0.1, cy0, rx0 * 0.6, ry0 * 0.55, 0, 0.2, Math.PI * 1.1);
      c.strokeStyle = 'rgba(190,140,76,0.26)';
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.ellipse(cx - rx0 * 0.38, cy0 - ry0 * 0.25, rx0 * 0.2, ry0 * 0.16, -0.3, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.fill();
    }
    /* 버터 */
    c.save();
    c.translate(cx + rb * 0.02, cyB + rb * 0.10 - rb * 0.36);
    c.rotate(-0.08);
    BB.rr(c, -13, -9, 26, 18, 4);
    c.fillStyle = '#FFF4C6';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(206,172,100,0.42)';
    c.stroke();
    c.beginPath();
    c.moveTo(-8, -5);
    c.lineTo(4, -5);
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    c.lineWidth = 2.4;
    c.lineCap = 'round';
    c.stroke();
    c.restore();
  }

  function basePath(c, kind) {
    if (kind === 'yogurt') drawYogurt(c);
    else if (kind === 'pancake') drawPancake(c);
    else drawTart(c);
  }

  /* ── 토핑들 ── */
  function blobLayer(c, x, y, rx0, ry0) {
    c.beginPath();
    c.ellipse(x, y, rx0, ry0, 0, 0, Math.PI * 2);
    var g = c.createRadialGradient(x - rx0 * 0.3, y - ry0 * 0.55, 1, x, y, rx0 * 1.1);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.62, '#FDF8F0');
    g.addColorStop(1, '#F0E3D1');
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(190,166,140,0.32)';
    c.stroke();
    c.beginPath();
    c.ellipse(x - rx0 * 0.32, y - ry0 * 0.35, rx0 * 0.42, ry0 * 0.3, -0.4, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fill();
  }

  function drawCream(c, it) {
    var u = Math.min(1, (t - it.born) / 0.22);
    if (u <= 0) return;
    var sc = BB.easeOutBack(u) * it.s;
    c.save();
    c.translate(it.x, it.y);
    c.rotate(it.rot);
    c.scale(sc, sc);
    c.beginPath();
    c.ellipse(0, 10, 21, 7, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(120,86,50,0.16)';
    c.fill();
    blobLayer(c, 0, 0, 21, 14);
    blobLayer(c, 0.6, -9, 16, 11.5);
    blobLayer(c, -0.5, -18, 11, 9);
    /* 꼬리 */
    c.beginPath();
    c.moveTo(1.5, -24);
    c.quadraticCurveTo(9, -30, 4.5, -35);
    c.quadraticCurveTo(0.5, -30, -2.5, -25);
    c.closePath();
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(190,166,140,0.32)';
    c.stroke();
    c.restore();
  }

  function drawBerryTop(c, it) {
    var u = Math.min(1, (t - it.born) / 0.20);
    if (u <= 0) return;
    var sc = BB.easeOutBack(u);
    c.save();
    c.translate(it.x, it.y);
    c.scale(sc, sc);
    c.beginPath();
    c.ellipse(1, it.r * 0.78, it.r * 0.85, it.r * 0.26, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(110,78,46,0.20)';
    c.fill();
    BB.drawBerry(c, 0, 0, it.r, { rot: it.rot, pal: it.pal });
    c.restore();
  }

  function drawMint(c, it) {
    var u = Math.min(1, (t - it.born) / 0.22);
    if (u <= 0) return;
    var sc = BB.easeOutBack(u) * it.s;
    c.save();
    c.translate(it.x, it.y);
    c.beginPath();
    c.ellipse(0, 4, 15 * sc, 5 * sc, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(110,78,46,0.16)';
    c.fill();
    BB.drawLeaf(c, 0, 2, 25 * sc, it.rot - 2.35, {});
    BB.drawLeaf(c, 0, 2, 21 * sc, it.rot - 0.72, {});
    c.restore();
  }

  function drawSprinkle(c, it) {
    var u = Math.min(1, (t - it.born) / 0.2);
    if (u <= 0) return;
    var sc = BB.easeOutBack(u);
    for (var i = 0; i < it.dots.length; i++) {
      var d = it.dots[i];
      c.save();
      c.translate(it.x + d.dx * sc, it.y + d.dy * sc);
      c.rotate(d.rot);
      BB.rr(c, -d.r * 1.5, -d.r * 0.62, d.r * 3, d.r * 1.24, d.r * 0.62);
      c.fillStyle = d.col;
      c.fill();
      c.restore();
    }
  }

  /* ── 시럽: 손으로 짠 듯 굵기가 자연스럽게 변하는 글로시한 시럽 ── */
  var SY_LIGHT = { x: -0.58, y: -0.815 };

  /* 시럽 6색 팔레트 — g: 본체 그라데이션(밝음→어두움), rim: 외곽 림,
     sh: 그림자 RGB, glow/core/spec/bubble: 유광 표현,
     dg/drim/dhi/dbub: 드립 방울 전용 색 */
  var SYRUP_PALS = {
    purple: {
      g: ['#C7ADF1', '#AA8CE1', '#9271CE', '#805EBC'], rim: 'rgba(102,70,154,0.58)', sh: '96,64,146',
      glow: 'rgba(246,236,255,0.34)', core: 'rgba(255,252,255,0.84)', spec: 'rgba(255,253,255,0.9)', bubble: 'rgba(232,214,255,0.6)',
      dg: ['#C9AFF0', '#A182DA', '#7E5CB9'], drim: 'rgba(104,72,156,0.58)', dhi: 'rgba(255,250,255,0.82)', dbub: 'rgba(228,208,255,0.55)'
    },
    blue: {
      g: ['#C4E4FB', '#A3D0F4', '#84B7E8', '#6E9FD8'], rim: 'rgba(66,110,164,0.55)', sh: '66,104,156',
      glow: 'rgba(238,248,255,0.42)', core: 'rgba(252,254,255,0.88)', spec: 'rgba(253,255,255,0.92)', bubble: 'rgba(214,237,255,0.66)',
      dg: ['#C9E6FC', '#98C8F0', '#6C9CD4'], drim: 'rgba(66,108,160,0.55)', dhi: 'rgba(250,254,255,0.86)', dbub: 'rgba(210,235,255,0.6)'
    },
    yellow: {
      g: ['#FCE9A6', '#F6D67A', '#EEC65E', '#E2B347'], rim: 'rgba(168,120,30,0.55)', sh: '140,100,32',
      glow: 'rgba(255,249,222,0.46)', core: 'rgba(255,253,240,0.9)', spec: 'rgba(255,254,246,0.92)', bubble: 'rgba(255,240,186,0.7)',
      dg: ['#FDEDAF', '#F4D272', '#DDAE40'], drim: 'rgba(166,118,30,0.55)', dhi: 'rgba(255,253,242,0.88)', dbub: 'rgba(255,242,196,0.65)'
    },
    white: {
      g: ['#FFFFFF', '#FDFAF4', '#F4ECE0', '#E7DACA'], rim: 'rgba(160,138,112,0.6)', sh: '132,108,84',
      glow: 'rgba(255,255,255,0.55)', core: 'rgba(255,255,255,0.95)', spec: 'rgba(255,255,255,0.96)', bubble: 'rgba(240,229,213,0.75)',
      dg: ['#FFFFFF', '#FBF6EE', '#E5D7C4'], drim: 'rgba(158,136,110,0.6)', dhi: 'rgba(255,255,255,0.95)', dbub: 'rgba(236,224,206,0.7)'
    },
    green: {
      g: ['#D2F2D8', '#B0E4BC', '#8DD3A0', '#74BF8C'], rim: 'rgba(56,122,82,0.55)', sh: '52,108,74',
      glow: 'rgba(240,253,243,0.42)', core: 'rgba(251,255,252,0.88)', spec: 'rgba(253,255,254,0.92)', bubble: 'rgba(214,245,222,0.66)',
      dg: ['#D4F1DA', '#A2DDB1', '#6FBA87'], drim: 'rgba(56,120,80,0.55)', dhi: 'rgba(250,255,251,0.86)', dbub: 'rgba(210,244,220,0.6)'
    },
    beige: {
      g: ['#F6E6CF', '#EAD2AF', '#DDBB90', '#CCA678'], rim: 'rgba(148,108,62,0.55)', sh: '128,92,54',
      glow: 'rgba(255,248,236,0.44)', core: 'rgba(255,252,246,0.88)', spec: 'rgba(255,253,249,0.9)', bubble: 'rgba(248,232,208,0.68)',
      dg: ['#F7E8D2', '#E6CBA5', '#C7A173'], drim: 'rgba(146,106,62,0.55)', dhi: 'rgba(255,251,244,0.86)', dbub: 'rgba(246,228,200,0.62)'
    }
  };
  function syrupPal(k) {
    return SYRUP_PALS[k] || SYRUP_PALS.purple;
  }

  /* 두 색을 섞기 위한 색 파서/혼합 (hex · rgb/rgba 문자열 모두 지원) */
  function parseCol(s) {
    if (s.charAt(0) === '#') {
      var h = s.slice(1);
      if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    var m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return [128, 128, 128, 1];
    var p = m[1].split(',');
    return [parseFloat(p[0]) || 0, parseFloat(p[1]) || 0, parseFloat(p[2]) || 0, p.length > 3 ? (parseFloat(p[3]) || 0) : 1];
  }
  function mixCol(a, b, u) {
    var A = parseCol(a), B = parseCol(b);
    var r = Math.round(A[0] + (B[0] - A[0]) * u);
    var g = Math.round(A[1] + (B[1] - A[1]) * u);
    var bl = Math.round(A[2] + (B[2] - A[2]) * u);
    var al = Math.round((A[3] + (B[3] - A[3]) * u) * 100) / 100;
    return 'rgba(' + r + ',' + g + ',' + bl + ',' + al + ')';
  }

  function sstep(x) {
    x = BB.clamp(x, 0, 1);
    return x * x * (3 - 2 * x);
  }

  function catmullPath(pts) {
    var n = pts.length, out = [], i, j, steps, t, t2, t3, p0, p1, p2, p3, d;
    if (n === 2) {
      d = BB.dist(pts[0].x, pts[0].y, pts[1].x, pts[1].y);
      steps = Math.max(2, Math.min(26, Math.ceil(d / 4)));
      for (j = 0; j <= steps; j++) {
        out.push({ x: BB.lerp(pts[0].x, pts[1].x, j / steps), y: BB.lerp(pts[0].y, pts[1].y, j / steps) });
      }
      return out;
    }
    for (i = 0; i < n - 1; i++) {
      p0 = pts[Math.max(0, i - 1)]; p1 = pts[i]; p2 = pts[i + 1]; p3 = pts[Math.min(n - 1, i + 2)];
      d = BB.dist(p1.x, p1.y, p2.x, p2.y);
      steps = Math.max(2, Math.min(8, Math.ceil(d / 5)));
      for (j = 0; j < steps; j++) {
        t = j / steps; t2 = t * t; t3 = t2 * t;
        out.push({
          x: 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
          y: 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
        });
      }
    }
    out.push({ x: pts[n - 1].x, y: pts[n - 1].y });
    return out;
  }

  /* 시럽 중심선을 따라 굵기가 변하는 띠 모양 데이터 (점 개수가 바뀔 때만 다시 계산) */
  function syrupGeom(it) {
    if (it._g && it._gN === it.pts.length) return it._g;
    var raw = catmullPath(it.pts);
    var s = [raw[0]], i;
    for (i = 1; i < raw.length; i++) {
      if (BB.dist(raw[i].x, raw[i].y, s[s.length - 1].x, s[s.length - 1].y) > 0.5) s.push(raw[i]);
    }
    if (s.length < 2) s.push({ x: it.pts[it.pts.length - 1].x, y: it.pts[it.pts.length - 1].y });
    var n = s.length;
    var cum = [0];
    for (i = 1; i < n; i++) cum[i] = cum[i - 1] + BB.dist(s[i].x, s[i].y, s[i - 1].x, s[i - 1].y);
    var total = cum[n - 1] || 1;
    var sc = rx / 164;
    var hw0 = 5.3 * sc * (it.flow || 1);
    var arr = [], minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (i = 0; i < n; i++) {
      var a0 = s[Math.max(0, i - 1)], a1 = s[Math.min(n - 1, i + 1)];
      var tx = a1.x - a0.x, ty = a1.y - a0.y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
      tx /= tl; ty /= tl;
      var nx = -ty, ny = tx;
      var u = cum[i] / total;
      var ramp = sstep(u / 0.13);
      var bulge = sstep((u - 0.80) / 0.20);
      var wave = 1 + 0.12 * Math.sin(u * total * 0.050 + (it.seed || 0));
      var hw = hw0 * (0.40 + 0.60 * ramp) * wave * (1 + 0.66 * bulge);
      arr.push({ x: s[i].x, y: s[i].y, nx: nx, ny: ny, hw: hw });
      if (s[i].x < minX) minX = s[i].x;
      if (s[i].x > maxX) maxX = s[i].x;
      if (s[i].y < minY) minY = s[i].y;
      if (s[i].y > maxY) maxY = s[i].y;
    }
    var g = { pts: arr, total: total, hw0: hw0, minX: minX, minY: minY, maxX: maxX, maxY: maxY };
    it._g = g; it._gN = it.pts.length;
    return g;
  }

  /* 시럽 띠 외곽선. kOff·kW 로 빛 쪽으로 치우친 반투명 유광 하이라이트 띠에도 쓴다 */
  function traceBand(c, g, kOff, kW) {
    var P = g.pts, n = P.length, i;
    var LX = [], LY = [], RX = [], RY = [], CX = [], CY = [], HW = [], NX = [], NY = [];
    for (i = 0; i < n; i++) {
      var q = P[i];
      var proj = q.nx * SY_LIGHT.x + q.ny * SY_LIGHT.y;
      var cxx = q.x + q.nx * (q.hw * proj * kOff);
      var cyy = q.y + q.ny * (q.hw * proj * kOff);
      var hw = q.hw * kW;
      CX.push(cxx); CY.push(cyy); HW.push(hw); NX.push(q.nx); NY.push(q.ny);
      LX.push(cxx + q.nx * hw); LY.push(cyy + q.ny * hw);
      RX.push(cxx - q.nx * hw); RY.push(cyy - q.ny * hw);
    }
    c.beginPath();
    c.moveTo(LX[0], LY[0]);
    for (i = 1; i < n; i++) c.lineTo(LX[i], LY[i]);
    var angE = Math.atan2(NY[n - 1], NX[n - 1]);
    c.arc(CX[n - 1], CY[n - 1], HW[n - 1], angE, angE - Math.PI, true);
    for (i = n - 2; i >= 0; i--) c.lineTo(RX[i], RY[i]);
    var angS = Math.atan2(NY[0], NX[0]);
    c.arc(CX[0], CY[0], HW[0], angS - Math.PI, angS - 2 * Math.PI, true);
    c.closePath();
  }

  function drawSyrupDrop(c, p0, it) {
    var P = syrupPal(it.col);
    var P2 = it.grad ? syrupPal(it.col2 || GRAD_PAIR[it.col]) : null;
    var sc = (rx / 164) * (it.flow || 1);
    var rxd = 8.8 * sc, ryd = 11.8 * sc;
    var cyD = p0.y + 1.2 * sc;
    c.save();
    c.beginPath();
    c.ellipse(p0.x + 1.4 * sc, cyD + ryd * 0.84, rxd * 0.95, ryd * 0.30, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(' + P.sh + ',0.24)';
    c.shadowColor = 'rgba(' + P.sh + ',0.30)';
    c.shadowBlur = 3.5;
    c.fill();
    c.restore();
    c.save();
    c.beginPath();
    c.moveTo(p0.x, cyD - ryd * 1.28);
    c.bezierCurveTo(p0.x + rxd * 0.62, cyD - ryd * 0.78, p0.x + rxd, cyD - ryd * 0.30, p0.x + rxd, cyD + ryd * 0.10);
    c.bezierCurveTo(p0.x + rxd, cyD + ryd * 0.72, p0.x + rxd * 0.56, cyD + ryd, p0.x, cyD + ryd);
    c.bezierCurveTo(p0.x - rxd * 0.56, cyD + ryd, p0.x - rxd, cyD + ryd * 0.72, p0.x - rxd, cyD + ryd * 0.10);
    c.bezierCurveTo(p0.x - rxd, cyD - ryd * 0.30, p0.x - rxd * 0.62, cyD - ryd * 0.78, p0.x, cyD - ryd * 1.28);
    c.closePath();
    var g = c.createRadialGradient(p0.x - rxd * 0.38, cyD - ryd * 0.42, 1, p0.x, cyD + ryd * 0.1, ryd * 1.3);
    g.addColorStop(0, P.dg[0]);
    if (P2) {
      g.addColorStop(0.42, mixCol(P.dg[1], P2.dg[1], 0.5));
      g.addColorStop(1, P2.dg[2]);
    } else {
      g.addColorStop(0.42, P.dg[1]);
      g.addColorStop(1, P.dg[2]);
    }
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 1.7;
    c.strokeStyle = P2 ? P2.drim : P.drim;
    c.stroke();
    c.beginPath();
    c.ellipse(p0.x - rxd * 0.32, cyD - ryd * 0.34, rxd * 0.34, ryd * 0.30, -0.42, 0, Math.PI * 2);
    c.fillStyle = P2 ? P2.dhi : P.dhi;
    c.fill();
    c.beginPath();
    c.ellipse(p0.x + rxd * 0.12, cyD - ryd * 0.04, rxd * 0.14, ryd * 0.08, -0.5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fill();
    c.beginPath();
    c.arc(p0.x + rxd * 0.34, cyD + ryd * 0.46, rxd * 0.16, 0, Math.PI * 2);
    c.fillStyle = P2 ? P2.dbub : P.dbub;
    c.fill();
    c.restore();
  }

  function drawSyrup(c, it) {
    var P = syrupPal(it.col);
    var P2 = it.grad ? syrupPal(it.col2 || GRAD_PAIR[it.col]) : null;
    var pts = it.pts;
    if (pts.length === 1) { drawSyrupDrop(c, pts[0], it); return; }
    var g = syrupGeom(it);
    var A0 = g.pts[0], A1 = g.pts[g.pts.length - 1];
    function along(stops) {
      var lg0 = c.createLinearGradient(A0.x, A0.y, A1.x, A1.y);
      for (var i = 0; i < stops.length; i++) lg0.addColorStop(stops[i][0], stops[i][1]);
      return lg0;
    }
    c.save();
    c.lineJoin = 'round';
    /* 자연스러운 그림자 */
    c.save();
    c.translate(rx * 0.008, rx * 0.018);
    traceBand(c, g, 0, 1);
    if (P2) {
      c.fillStyle = along([[0, 'rgba(' + P.sh + ',0.22)'], [1, 'rgba(' + P2.sh + ',0.22)']]);
      c.shadowColor = 'rgba(' + P2.sh + ',0.34)';
    } else {
      c.fillStyle = 'rgba(' + P.sh + ',0.22)';
      c.shadowColor = 'rgba(' + P.sh + ',0.34)';
    }
    c.shadowBlur = Math.max(3, rx * 0.024);
    c.fill();
    c.restore();
    /* 시럽 본체 — 단색이면 입체 그라데이션, 그라데이션이면 시작색→끝색으로 자연스럽게 이어짐 */
    traceBand(c, g, 0, 1);
    if (P2) {
      c.fillStyle = along([[0, P.g[1]], [0.5, mixCol(P.g[2], P2.g[1], 0.5)], [1, P2.g[2]]]);
      c.fill();
      /* 볼륨을 주는 은은한 명암 (왼쪽 위 밝음 → 오른쪽 아래 살짝 어둠) */
      c.save();
      traceBand(c, g, 0, 1);
      c.clip();
      var shg = c.createLinearGradient(g.minX, g.minY, g.maxX, g.maxY);
      shg.addColorStop(0, 'rgba(255,255,255,0.30)');
      shg.addColorStop(0.42, 'rgba(255,255,255,0)');
      shg.addColorStop(0.62, 'rgba(50,34,72,0)');
      shg.addColorStop(1, 'rgba(50,34,72,0.16)');
      c.fillStyle = shg;
      c.fillRect(g.minX - 24, g.minY - 24, (g.maxX - g.minX) + 48, (g.maxY - g.minY) + 48);
      c.restore();
      traceBand(c, g, 0, 1);
    } else {
      var lg = c.createLinearGradient(g.minX, g.minY, g.maxX, g.maxY);
      lg.addColorStop(0, P.g[0]);
      lg.addColorStop(0.36, P.g[1]);
      lg.addColorStop(0.72, P.g[2]);
      lg.addColorStop(1, P.g[3]);
      c.fillStyle = lg;
      c.fill();
    }
    c.lineWidth = 1.7;
    c.strokeStyle = P2 ? along([[0, P.rim], [1, P2.rim]]) : P.rim;
    c.stroke();
    /* 반투명 유광 광택 띠 + 밝은 하이라이트 */
    traceBand(c, g, 0.40, 0.42);
    c.fillStyle = P2 ? along([[0, P.glow], [1, P2.glow]]) : P.glow;
    c.fill();
    traceBand(c, g, 0.62, 0.125);
    c.fillStyle = P2 ? along([[0, P.core], [1, P2.core]]) : P.core;
    c.fill();
    /* 끝에 맺힌 방울 스펙큘러 */
    var e = A1;
    var PE = P2 || P;
    c.save();
    c.translate(e.x - e.hw * 0.32, e.y - e.hw * 0.40);
    c.rotate(-0.62);
    c.beginPath();
    c.ellipse(0, 0, e.hw * 0.34, e.hw * 0.19, 0, 0, Math.PI * 2);
    c.fillStyle = PE.spec;
    c.fill();
    c.restore();
    c.beginPath();
    c.arc(e.x + e.hw * 0.30, e.y + e.hw * 0.34, e.hw * 0.135, 0, Math.PI * 2);
    c.fillStyle = PE.bubble;
    c.fill();
    c.restore();
  }

  function draw(c) {
    var i;
    drawPlate(c);
    /* 베이스 그림자 */
    BB.shadow(c, cx, cyB + rb * 0.48, rb * 1.06, rb * 0.34, '128,102,88', 0.85);
    var bu = Math.min(1, (t - baseBorn) / 0.26);
    var bsc = baseBorn > 0 ? (0.86 + 0.14 * BB.easeOutBack(bu)) : 1;
    c.save();
    c.translate(cx, cyB + rb * 0.3);
    c.scale(bsc, bsc);
    c.translate(-cx, -(cyB + rb * 0.3));
    basePath(c, base);
    c.restore();
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.type === 'syrup') drawSyrup(c, it);
      else if (it.type === 'cream') drawCream(c, it);
      else if (it.type === 'berry') drawBerryTop(c, it);
      else if (it.type === 'mint') drawMint(c, it);
      else if (it.type === 'sprinkle') drawSprinkle(c, it);
    }
  }

  function placeOne(x, y) {
    var q = clampPlace(x, y);
    if (items.length > 160) items.splice(0, 10);
    if (tool === 'cream') {
      items.push({ type: 'cream', x: q.x, y: q.y, s: BB.rand(0.86, 1.14), rot: BB.rand(-0.35, 0.35), born: t });
      BB.audio.cream();
    } else if (tool === 'berry') {
      items.push({
        type: 'berry', x: q.x, y: q.y,
        r: BB.rand(13.5, 17.5) * (rx / 164),
        rot: BB.rand(-0.8, 0.8),
        pal: Math.random() < 0.32 ? BB.BERRY.blue : BB.BERRY.classic,
        born: t
      });
      BB.audio.topping();
    } else if (tool === 'mint') {
      sprinkleFlip++;
      if (sprinkleFlip % 2 === 1) {
        items.push({ type: 'mint', x: q.x, y: q.y, rot: BB.rand(-0.6, 0.6), s: BB.rand(0.9, 1.2) * (rx / 164), born: t });
        BB.audio.mint();
      } else {
        var cols = ['#C7ACF4', '#FFF4DE', '#9ADA8A', '#8E78D8', '#F7B7D8'];
        var dots = [];
        for (var i = 0; i < 7; i++) {
          dots.push({ dx: BB.rand(-19, 19) * (rx / 164), dy: BB.rand(-13, 13) * (rx / 164), r: BB.rand(2.6, 4.2), rot: Math.random() * 3, col: cols[i % cols.length] });
        }
        items.push({ type: 'sprinkle', x: q.x, y: q.y, dots: dots, born: t });
        BB.audio.topping();
      }
    }
  }

  function down(p) {
    if (!inRegion(p.x, p.y)) return;
    if (tool === 'syrup') {
      var q = clampPlace(p.x, p.y);
      stroke = {
        type: 'syrup', col: syrupCol, grad: syrupGrad, col2: syrupGrad ? (GRAD_PAIR[syrupCol] || syrupCol) : null,
        pts: [{ x: q.x, y: q.y }], born: t, flow: BB.rand(0.9, 1.12), seed: Math.random() * 6.283
      };
      items.push(stroke);
      if (items.length > 160) items.splice(0, 10);
      BB.audio.syrup();
    } else {
      placeOne(p.x, p.y);
    }
  }

  function move(p, dx, dy) {
    if (!stroke || !p.down) return;
    var last = stroke.pts[stroke.pts.length - 1];
    var d = BB.dist(p.x, p.y, last.x, last.y);
    if (d > 5 && stroke.pts.length < 110) {
      stroke.pts.push(clampPlace(p.x, p.y));
      BB.audio.syrup();
    }
  }

  function up() {
    stroke = null;
  }

  BB.initTray = function () {
    var tray = document.getElementById('tray');
    if (tray) {
      var btns = tray.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        (function (b) {
          b.addEventListener('click', function () {
            if (BB.audio) BB.audio.unlock();
            var bk = b.getAttribute('data-base');
            var tk = b.getAttribute('data-tool');
            if (bk) setBase(bk);
            else if (tk) setTool(tk);
          });
        })(btns[i]);
      }
    }
    /* 시럽 색깔 팔레트 (시럽 도구를 골랐을 때만 보임) */
    var pal = document.getElementById('syrupPal');
    if (pal) {
      var sb = pal.querySelectorAll('.swatchbtn');
      for (var j = 0; j < sb.length; j++) {
        (function (b) {
          b.addEventListener('click', function () {
            if (BB.audio) BB.audio.unlock();
            setSyrupCol(b.getAttribute('data-syrup'));
          });
        })(sb[j]);
      }
      var gb = document.getElementById('syrupGradBtn');
      if (gb) {
        gb.addEventListener('click', function () {
          if (BB.audio) BB.audio.unlock();
          setSyrupGrad(!syrupGrad);
        });
      }
    }
    if (BB.syncSyrupPal) BB.syncSyrupPal();
  };

  BB.syncTray = function () {
    var tray = document.getElementById('tray');
    if (tray) {
      var bs = tray.querySelectorAll('.basebtn');
      for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('sel', bs[i].getAttribute('data-base') === base);
      var ts = tray.querySelectorAll('.toolbtn');
      for (i = 0; i < ts.length; i++) ts[i].classList.toggle('sel', ts[i].getAttribute('data-tool') === tool);
    }
    if (BB.syncSyrupPal) BB.syncSyrupPal();
  };

  BB.syncSyrupPal = function () {
    var pal = document.getElementById('syrupPal');
    var show = BB.curKey === 'dessert' && tool === 'syrup';
    if (pal) {
      pal.classList.toggle('hidden', !show);
      pal.classList.toggle('grad-on', syrupGrad);
    }
    var hint = document.getElementById('hint');
    if (hint) hint.classList.toggle('pal-up', !!show);
    if (pal) {
      var sb = pal.querySelectorAll('.swatchbtn');
      for (var i = 0; i < sb.length; i++) {
        var on = sb[i].getAttribute('data-syrup') === syrupCol;
        sb[i].classList.toggle('sel', on);
        sb[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      var gb = document.getElementById('syrupGradBtn');
      if (gb) {
        gb.setAttribute('aria-pressed', syrupGrad ? 'true' : 'false');
        var gl = gb.querySelector('.gradlbl');
        if (gl) {
          gl.setAttribute('data-ko', syrupGrad ? '그라데이션' : '단색');
          gl.setAttribute('data-en', syrupGrad ? 'Gradient' : 'Solid');
          var ko = document.documentElement.getAttribute('lang') !== 'en';
          gl.textContent = ko ? gl.getAttribute('data-ko') : gl.getAttribute('data-en');
        }
      }
    }
  };

  BB.register('dessert', {
    reset: reset,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    move: move,
    up: up,
    snap: function () { return { x: cx, y: cyB - rb * 0.12, side: rx * 2.35 }; },
    _peek: function () {
      return {
        base: base, tool: tool, syrupCol: syrupCol, syrupGrad: syrupGrad, items: items.length,
        types: items.map(function (i) { return i.type; }),
        syrupCols: items.filter(function (i) { return i.type === 'syrup'; }).map(function (i) { return i.col || 'purple'; }),
        syrups: items.filter(function (i) { return i.type === 'syrup'; }).map(function (i) { return { col: i.col || 'purple', grad: !!i.grad, col2: i.col2 || null }; })
      };
    }
  });
})();
