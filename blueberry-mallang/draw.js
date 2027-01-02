/* 공용 그리기 도구 — 블루베리, 잎사귀, 별빛, 그림자, 팔레트 (소프트 파스텔) */
(function () {
  'use strict';
  var BB = window.BB = window.BB || {};

  BB.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  BB.lerp = function (a, b, t) { return a + (b - a) * t; };
  BB.rand = function (a, b) { return a + Math.random() * (b - a); };
  BB.dist = function (x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return Math.sqrt(dx * dx + dy * dy); };
  BB.easeOut = function (t) { t = BB.clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); };
  BB.easeOutBack = function (t) {
    t = BB.clamp(t, 0, 1);
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  BB.angDiff = function (a, b) {
    var d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  /* 몽글몽글 부드러운 타원 그림자 */
  BB.shadow = function (ctx, x, y, rx, ry, rgb, a) {
    if (rx <= 0 || ry <= 0) return;
    var base = rgb || '128,102,98';
    var k = a == null ? 1 : a;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    g.addColorStop(0, 'rgba(' + base + ',' + (0.24 * k) + ')');
    g.addColorStop(0.52, 'rgba(' + base + ',' + (0.11 * k) + ')');
    g.addColorStop(1, 'rgba(' + base + ',0)');
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  };

  /* 네 갈래 반짝 별 */
  BB.sparkle = function (ctx, x, y, r, color, alpha, rot) {
    if (r <= 0) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.beginPath();
    var k = 0.24, i, a, rad, px, py;
    for (i = 0; i < 8; i++) {
      a = i * Math.PI / 4;
      rad = (i % 2 === 0) ? r : r * k;
      px = Math.cos(a) * rad; py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = color || '#FFF0B0';
    ctx.fill();
    ctx.restore();
  };

  /* 소프트 파스텔 블루베리 팔레트 — 진한 외곽선 없이 동색 계열의 연한 테두리 */
  BB.BERRY = {
    classic: { hi: '#F1EBFC', mid: '#BDB2EE', lo: '#948AD4', line: 'rgba(116,104,178,0.34)' },
    blue:    { hi: '#E9F1FE', mid: '#ABBCEE', lo: '#8598D8', line: 'rgba(92,108,170,0.32)' },
    deep:    { hi: '#E8DFF9', mid: '#A99CE4', lo: '#8074C8', line: 'rgba(88,74,150,0.34)' },
    golden:  { hi: '#FFF8E2', mid: '#F7D58C', lo: '#E4B15D', line: 'rgba(170,120,48,0.32)' },
    heart:   { hi: '#FFF0F9', mid: '#F5BBDF', lo: '#DC90C5', line: 'rgba(168,88,138,0.32)' },
    pale:    { hi: '#FDFAFF', mid: '#EADEFC', lo: '#CAB7F3', line: 'rgba(152,132,204,0.32)' }
  };

  /* 왕관(꼭지) — 블루베리 위 5갈래 별 모양, 소프트 엣지 */
  BB.drawCrown = function (ctx, x, y, s, pal) {
    if (s <= 0.5) return;
    pal = pal || BB.BERRY.classic;
    ctx.save();
    ctx.translate(x, y);
    var i, a, pts = [];
    for (i = 0; i < 10; i++) {
      a = -Math.PI / 2 + i * Math.PI / 5;
      var rad = (i % 2 === 0) ? s * 1.02 : s * 0.48;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    ctx.beginPath();
    var mid0x = (pts[9][0] + pts[0][0]) / 2, mid0y = (pts[9][1] + pts[0][1]) / 2;
    ctx.moveTo(mid0x, mid0y);
    for (i = 0; i < 10; i++) {
      var p0 = pts[i], p1 = pts[(i + 1) % 10];
      ctx.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2);
    }
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -s, 0, s);
    g.addColorStop(0, pal.mid);
    g.addColorStop(1, pal.lo);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.save();
    ctx.shadowColor = pal.line;
    ctx.shadowBlur = Math.max(1, s * 0.14);
    ctx.lineWidth = Math.max(0.9, s * 0.085);
    ctx.strokeStyle = pal.line;
    ctx.stroke();
    ctx.restore();
    /* 가운데 오목한 꼭지 */
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = pal.lo;
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, s * 0.065);
    ctx.strokeStyle = pal.line;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-s * 0.05, -s * 0.05, s * 0.13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    ctx.restore();
  };

  /* 블루베리 한 알 — 몽글한 그라데이션 + 진주빛 윤기 + 연한 소프트 엣지 */
  BB.drawBerry = function (ctx, x, y, r, o) {
    o = o || {};
    if (r <= 0.3) return;
    var pal = o.pal || BB.BERRY.classic;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(o.rot || 0);

    /* 몸통 */
    var g = ctx.createRadialGradient(-r * 0.34, -r * 0.42, r * 0.04, 0, 0, r * 1.12);
    g.addColorStop(0, pal.hi);
    g.addColorStop(0.5, pal.mid);
    g.addColorStop(1, pal.lo);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    /* 아래쪽 은은한 반사광 */
    var g2 = ctx.createRadialGradient(r * 0.26, r * 0.58, 0, r * 0.26, r * 0.50, r * 0.82);
    g2.addColorStop(0, 'rgba(255,255,255,0.30)');
    g2.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    /* 진주빛 은은한 링 */
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, Math.PI * 1.05, Math.PI * 1.62);
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = Math.max(1, r * 0.07);
    ctx.lineCap = 'round';
    ctx.stroke();

    /* 소프트 엣지 — 동색 계열의 매우 연한 테두리 */
    var lw = Math.max(1, r * 0.045);
    ctx.save();
    ctx.shadowColor = pal.line;
    ctx.shadowBlur = Math.max(1.5, r * 0.08);
    ctx.lineWidth = lw;
    ctx.strokeStyle = pal.line;
    ctx.beginPath();
    ctx.arc(0, 0, r - lw * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    /* 진주빛 하이라이트 */
    if (!o.noShine) {
      var sh = o.shine == null ? 0.78 : o.shine;
      ctx.save();
      ctx.translate(-r * 0.38, -r * 0.42);
      ctx.rotate(-0.62);
      var sg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.34);
      sg.addColorStop(0, 'rgba(255,255,255,' + sh + ')');
      sg.addColorStop(0.55, 'rgba(255,255,255,' + (sh * 0.5) + ')');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.34, r * 0.20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(-r * 0.54, -r * 0.06, r * 0.065, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (sh * 0.7) + ')';
      ctx.fill();
    }
    if (!o.noCrown) {
      BB.drawCrown(ctx, r * 0.10, -r * 0.60, r * 0.34, pal);
    }
    ctx.restore();
  };

  /* 파스텔 초록 잎사귀 */
  BB.drawLeaf = function (ctx, x, y, len, rot, o) {
    o = o || {};
    if (len <= 1) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    var w = len * 0.52;
    var g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, o.c0 || '#C6E5AB');
    g.addColorStop(1, o.c1 || '#A3D38F');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.42, -w * 0.95, len, 0);
    ctx.quadraticCurveTo(len * 0.42, w * 0.95, 0, 0);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.shadowColor = o.line || 'rgba(110,156,94,0.34)';
    ctx.shadowBlur = Math.max(1, len * 0.10);
    ctx.strokeStyle = o.line || 'rgba(110,156,94,0.34)';
    ctx.lineWidth = Math.max(0.9, len * 0.055);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(len * 0.12, 0);
    ctx.lineTo(len * 0.82, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(0.7, len * 0.045);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };

  /* 하트 모양 */
  BB.heartPath = function (c, s) {
    c.beginPath();
    c.moveTo(0, s * 0.92);
    c.bezierCurveTo(-s * 1.32, s * 0.05, -s * 0.78, -s * 0.98, 0, -s * 0.3);
    c.bezierCurveTo(s * 0.78, -s * 0.98, s * 1.32, s * 0.05, 0, s * 0.92);
    c.closePath();
  };

  /* 둥근 사각형 경로 */
  BB.rr = function (ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  };
})();
