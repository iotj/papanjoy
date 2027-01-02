'use strict';
/* ============================================================
   🌿 사각사각 — render.js
   2D Canvas 렌더러 (모드별 정적 텍스처는 리사이즈 때 한 번만 오프스크린에 굽는다)
   · 종이: 아이보리 질감 + 연필·만년필·붓·사인펜·크레파스 스트로크 (벡터 기록 → 리사이즈 재생)
   · 모래: 고운 모래 알갱이 + 조약돌 + 빗결 4종(가는 모래·굵은 자갈·대나무 빗살·강돌 톡톡)
   · 태핑: 월넛 책상 + 도자기 찻잔 · 편백 블록 · 대나무 풍경 · 가죽 다이어리 · 유리 구슬 · 조약돌
   · 빗소리: 황혼의 창가 + 빗줄기 + 4-4-4 호흡 링 · 종이/모래/태핑엔 은은한 먼지 알갱이
   · per-frame shadowBlur 없음(접촉 그림자는 전부 베이크) · DPR 상한 1.5 · FX는 얇은 위쪽 캔버스에만
   ============================================================ */
(function (global) {
  var SG = global.SG = global.SG || {};
  var TAU = Math.PI * 2;

  function newCanvas(w, h) {
    if (SG.makeCanvas) return SG.makeCanvas(w, h);
    var c = document.createElement('canvas');
    c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0);
    return c;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hexRgb(hex) {
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(rgb, a) { return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (Math.round(a * 1000) / 1000) + ')'; }
  function ellipse(g, x, y, rx, ry) {
    g.beginPath();
    if (g.ellipse) g.ellipse(x, y, rx, ry, 0, 0, TAU);
    else { g.save(); g.translate(x, y); g.scale(rx, ry); g.arc(0, 0, 1, 0, TAU); g.restore(); }
  }
  function roundRectPath(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r);
    g.lineTo(x + w, y + h - r); g.arcTo(x + w, y + h, x + w - r, y + h, r);
    g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
    g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r);
    g.closePath();
  }

  /* ══════════════ 정적 텍스처 베이크 ══════════════ */
  function bakePaper(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 7), i, x, y;
    var base = g.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#f9f4e9'); base.addColorStop(0.55, '#f2ebdc'); base.addColorStop(1, '#e8dfcb');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    /* 잔잔한 가로 결 (필기 노트처럼 아주 옅게) */
    g.strokeStyle = 'rgba(140,120,90,0.05)'; g.lineWidth = 1;
    for (y = 16; y < h; y += 27) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    /* 종이 섬유 */
    var fibers = Math.round(w * h / 380);
    g.lineWidth = 0.8;
    for (i = 0; i < fibers; i++) {
      x = rnd() * w; y = rnd() * h;
      var len = 4 + rnd() * 15, ang = (rnd() - 0.5) * 0.8;
      g.strokeStyle = rnd() < 0.5 ? 'rgba(118,98,68,0.055)' : 'rgba(255,252,244,0.11)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
    }
    /* 미세 반점 (procedural noise) */
    var dots = Math.round(w * h / 850);
    for (i = 0; i < dots; i++) {
      x = rnd() * w; y = rnd() * h;
      g.fillStyle = 'rgba(104,86,60,' + (0.03 + rnd() * 0.06).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, 0.4 + rnd() * 0.9, 0, TAU); g.fill();
    }
    /* 은은한 위쪽 빛 + 가장자리 그늘 */
    var light = g.createRadialGradient(w * 0.32, h * 0.14, 10, w * 0.32, h * 0.14, Math.max(w, h) * 0.95);
    light.addColorStop(0, 'rgba(255,254,248,0.22)'); light.addColorStop(1, 'rgba(255,254,248,0)');
    g.fillStyle = light; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(120,98,66,0)'); vg.addColorStop(1, 'rgba(120,98,66,0.16)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  function drawPebble(g, x, y, r, tone) {
    /* 접촉 그림자 (베이크 시 한 번) */
    g.fillStyle = 'rgba(80,58,34,0.24)';
    ellipse(g, x + r * 0.14, y + r * 0.30, r * 1.02, r * 0.62); g.fill();
    var gr = g.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.12, x, y, r * 1.08);
    if (tone === 0) { gr.addColorStop(0, '#d9d2c6'); gr.addColorStop(0.55, '#a79e90'); gr.addColorStop(1, '#6c6459'); }
    else if (tone === 1) { gr.addColorStop(0, '#cfc4b2'); gr.addColorStop(0.55, '#9c8f7b'); gr.addColorStop(1, '#655a4b'); }
    else { gr.addColorStop(0, '#e0d8ca'); gr.addColorStop(0.55, '#b3a898'); gr.addColorStop(1, '#6f6659'); }
    g.fillStyle = gr;
    ellipse(g, x, y, r, r * 0.82); g.fill();
    g.fillStyle = 'rgba(255,250,238,0.30)';
    ellipse(g, x - r * 0.28, y - r * 0.30, r * 0.42, r * 0.24); g.fill();
    g.strokeStyle = 'rgba(70,52,32,0.28)'; g.lineWidth = Math.max(1, r * 0.10);
    g.beginPath(); g.arc(x, y + r * 0.06, r * 0.82, 0.35, Math.PI - 0.35); g.stroke();
  }

  function drawGlassMarble(g, x, y, r) {
    g.fillStyle = 'rgba(20,10,5,0.30)';
    ellipse(g, x + r * 0.15, y + r * 0.72, r * 0.95, r * 0.36); g.fill();
    var gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r * 1.05);
    gr.addColorStop(0, 'rgba(235,246,250,0.92)');
    gr.addColorStop(0.42, 'rgba(170,208,220,0.78)');
    gr.addColorStop(0.78, 'rgba(86,130,150,0.88)');
    gr.addColorStop(1, 'rgba(40,66,84,0.95)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    /* 안쪽 소용돌이 리본 */
    g.strokeStyle = 'rgba(255,238,210,0.50)'; g.lineWidth = r * 0.16; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - r * 0.45, y + r * 0.10); g.bezierCurveTo(x - r * 0.1, y - r * 0.55, x + r * 0.35, y + r * 0.45, x + r * 0.42, y - r * 0.25); g.stroke();
    g.strokeStyle = 'rgba(140,210,230,0.42)'; g.lineWidth = r * 0.10;
    g.beginPath(); g.moveTo(x - r * 0.30, y + r * 0.42); g.bezierCurveTo(x, y + r * 0.05, x + r * 0.25, y - r * 0.1, x + r * 0.5, y + r * 0.2); g.stroke();
    /* 윗 하이라이트 */
    g.fillStyle = 'rgba(255,255,255,0.88)';
    ellipse(g, x - r * 0.34, y - r * 0.40, r * 0.24, r * 0.15); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    ellipse(g, x - r * 0.08, y - r * 0.55, r * 0.10, r * 0.06); g.fill();
    /* 아래 반사광 */
    g.strokeStyle = 'rgba(255,244,224,0.38)'; g.lineWidth = r * 0.08;
    g.beginPath(); g.arc(x, y, r * 0.76, 0.55, 2.25); g.stroke();
    g.strokeStyle = 'rgba(30,54,72,0.55)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  }

  function bakeSand(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 101), i, x, y;
    var base = g.createLinearGradient(0, 0, w * 0.4, h);
    base.addColorStop(0, '#eedcba'); base.addColorStop(0.6, '#e4cfa7'); base.addColorStop(1, '#d6bd92');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    /* 고운 모래 결: 밝고 어두운 알갱이 */
    var n = Math.round(w * h / 11);
    for (i = 0; i < n; i++) {
      x = rnd() * w; y = rnd() * h;
      var v = rnd();
      if (v < 0.5) g.fillStyle = 'rgba(255,248,230,' + (0.10 + rnd() * 0.20).toFixed(2) + ')';
      else if (v < 0.86) g.fillStyle = 'rgba(150,118,78,' + (0.06 + rnd() * 0.14).toFixed(2) + ')';
      else g.fillStyle = 'rgba(96,74,48,' + (0.10 + rnd() * 0.16).toFixed(2) + ')';
      var s = rnd() < 0.8 ? 1 : 1.8;
      g.fillRect(x, y, s, s);
    }
    /* 잔잔한 모래 언덕 음영 */
    var d1 = g.createRadialGradient(w * 0.24, h * 0.22, 8, w * 0.24, h * 0.22, Math.max(w, h) * 0.6);
    d1.addColorStop(0, 'rgba(255,250,235,0.20)'); d1.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = d1; g.fillRect(0, 0, w, h);
    var d2 = g.createRadialGradient(w * 0.85, h * 0.9, 8, w * 0.85, h * 0.9, Math.max(w, h) * 0.55);
    d2.addColorStop(0, 'rgba(120,92,58,0.18)'); d2.addColorStop(1, 'rgba(120,92,58,0)');
    g.fillStyle = d2; g.fillRect(0, 0, w, h);
    /* 조약돌 (그림자 포함 베이크) */
    var m = Math.min(w, h);
    for (i = 0; i < PEBBLE_SPOTS.length; i++) {
      var p = PEBBLE_SPOTS[i];
      drawPebble(g, p[0] * w, p[1] * h, p[2] * m, i % 3);
    }
    var vg = g.createRadialGradient(w / 2, h / 2, m * 0.40, w / 2, h / 2, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(105,80,50,0)'); vg.addColorStop(1, 'rgba(105,80,50,0.20)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    /* 나무 젠 트레이 테두리 (안쪽 그늘 + 바깥 베벨) */
    var fr = Math.max(8, Math.round(Math.min(w, h) * 0.028));
    var fw = g.createLinearGradient(0, 0, 0, h);
    fw.addColorStop(0, '#9a7248'); fw.addColorStop(0.5, '#7c5732'); fw.addColorStop(1, '#5a3c20');
    g.fillStyle = fw;
    g.fillRect(0, 0, w, fr); g.fillRect(0, h - fr, w, fr); g.fillRect(0, 0, fr, h); g.fillRect(w - fr, 0, fr, h);
    /* 결 */
    g.strokeStyle = 'rgba(50,30,14,0.30)'; g.lineWidth = 1;
    for (i = 0; i < 6; i++) {
      var gp = 2 + i * (fr / 6);
      g.beginPath(); g.moveTo(0, gp + 0.5); g.lineTo(w, gp + 0.5); g.stroke();
    }
    /* 바깥 하이라이트 · 안쪽 그늘 */
    g.fillStyle = 'rgba(255,226,186,0.28)'; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h);
    g.fillStyle = 'rgba(24,12,4,0.42)'; g.fillRect(0, fr - 1, w, 2.5); g.fillRect(fr - 1, 0, 2.5, h);
    g.fillStyle = 'rgba(24,12,4,0.30)'; g.fillRect(fr, fr - 3, w - fr * 2, 3);
    g.fillStyle = 'rgba(24,12,4,0.24)'; g.fillRect(fr - 3, fr, 3, h - fr * 2);
    return c;
  }

  var PEBBLE_SPOTS = [
    [0.17, 0.23, 0.056], [0.81, 0.25, 0.048], [0.66, 0.75, 0.062],
    [0.25, 0.77, 0.050], [0.88, 0.64, 0.040], [0.46, 0.16, 0.036]
  ];

  /* 1) 도자기 찻잔 — (0.22, 0.36) */
  function drawObjCeramic(g, cx, cy, u) {
      g.fillStyle = 'rgba(20,10,5,0.30)';
      ellipse(g, cx + u * 0.012, cy + u * 0.135, u * 0.175, u * 0.060); g.fill();
      /* 손잡이 */
      g.strokeStyle = '#e7e0d2'; g.lineWidth = u * 0.030; g.lineCap = 'round';
      g.beginPath(); g.arc(cx + u * 0.112, cy + u * 0.030, u * 0.052, -1.15, 1.25); g.stroke();
      g.strokeStyle = 'rgba(120,108,92,0.45)'; g.lineWidth = u * 0.010;
      g.beginPath(); g.arc(cx + u * 0.112, cy + u * 0.030, u * 0.064, -1.0, 1.1); g.stroke();
      /* 몸통 */
      var body = g.createLinearGradient(cx - u * 0.12, 0, cx + u * 0.12, 0);
      body.addColorStop(0, '#fcf9f2'); body.addColorStop(0.45, '#f0e9dc'); body.addColorStop(1, '#c7bcaa');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(cx - u * 0.112, cy - u * 0.030);
      g.bezierCurveTo(cx - u * 0.112, cy + u * 0.075, cx - u * 0.070, cy + u * 0.115, cx, cy + u * 0.115);
      g.bezierCurveTo(cx + u * 0.070, cy + u * 0.115, cx + u * 0.112, cy + u * 0.075, cx + u * 0.112, cy - u * 0.030);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,250,0.45)'; g.lineWidth = u * 0.010;
      g.beginPath(); g.moveTo(cx - u * 0.070, cy + u * 0.010); g.quadraticCurveTo(cx - u * 0.078, cy + u * 0.070, cx - u * 0.040, cy + u * 0.096); g.stroke();
      /* 아가리 + 차 */
      g.fillStyle = '#fffdf8'; ellipse(g, cx, cy - u * 0.030, u * 0.112, u * 0.034); g.fill();
      g.strokeStyle = 'rgba(150,136,116,0.55)'; g.lineWidth = 1.2; ellipse(g, cx, cy - u * 0.030, u * 0.112, u * 0.034); g.stroke();
      var tea = g.createLinearGradient(cx - u * 0.09, cy - u * 0.05, cx + u * 0.09, cy - u * 0.01);
      tea.addColorStop(0, '#b3763a'); tea.addColorStop(0.55, '#8c5526'); tea.addColorStop(1, '#5f3715');
      g.fillStyle = tea; ellipse(g, cx, cy - u * 0.027, u * 0.092, u * 0.025); g.fill();
      g.strokeStyle = 'rgba(255,225,180,0.55)'; g.lineWidth = u * 0.006;
      g.beginPath(); g.arc(cx - u * 0.025, cy - u * 0.032, u * 0.045, Math.PI * 1.1, Math.PI * 1.8); g.stroke();
      /* 받침 접시 */
      var sau = g.createLinearGradient(cx - u * 0.16, cy + u * 0.09, cx + u * 0.16, cy + u * 0.16);
      sau.addColorStop(0, '#f6f1e6'); sau.addColorStop(0.6, '#ddd4c3'); sau.addColorStop(1, '#b3a894');
      g.fillStyle = sau; ellipse(g, cx, cy + u * 0.102, u * 0.158, u * 0.048); g.fill();
      g.strokeStyle = 'rgba(140,126,106,0.45)'; g.lineWidth = 1.1; ellipse(g, cx, cy + u * 0.102, u * 0.158, u * 0.048); g.stroke();
      g.fillStyle = 'rgba(110,96,78,0.20)'; ellipse(g, cx, cy + u * 0.105, u * 0.100, u * 0.028); g.fill();
      /* 김 두 줄 (정적) */
      g.strokeStyle = 'rgba(255,250,240,0.16)'; g.lineWidth = 2.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - u * 0.020, cy - u * 0.065); g.bezierCurveTo(cx - u * 0.045, cy - u * 0.11, cx + u * 0.010, cy - u * 0.14, cx - u * 0.015, cy - u * 0.185); g.stroke();
      g.beginPath(); g.moveTo(cx + u * 0.030, cy - u * 0.062); g.bezierCurveTo(cx + u * 0.010, cy - u * 0.105, cx + u * 0.060, cy - u * 0.135, cx + u * 0.035, cy - u * 0.175); g.stroke();
  }

  /* 2) 편백 블록 3개 — (0.50, 0.26) */
  function drawObjHinoki(g, cx, cy, b) {
      var blocks = [[cx - b * 1.05, cy - b * 0.02], [cx + b * 0.05, cy - b * 0.02], [cx - b * 0.50, cy - b * 1.07]];
      g.fillStyle = 'rgba(20,10,5,0.28)';
      ellipse(g, cx, cy + b * 0.95, b * 1.95, b * 0.36); g.fill();
      for (var k = 0; k < blocks.length; k++) {
        var bx = blocks[k][0], by = blocks[k][1];
        var gr = g.createLinearGradient(bx, by, bx + b, by + b);
        gr.addColorStop(0, '#f4e2b8'); gr.addColorStop(0.55, '#dfc592'); gr.addColorStop(1, '#c2a26a');
        g.fillStyle = gr;
        roundRectPath(g, bx, by, b, b, b * 0.12); g.fill();
        g.fillStyle = 'rgba(255,250,235,0.50)';
        roundRectPath(g, bx + b * 0.06, by + b * 0.07, b * 0.88, b * 0.14, b * 0.05); g.fill();
        g.strokeStyle = 'rgba(150,118,72,0.30)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(bx + b * 0.12, by + b * 0.42); g.lineTo(bx + b * 0.88, by + b * 0.40); g.stroke();
        g.beginPath(); g.moveTo(bx + b * 0.16, by + b * 0.66); g.lineTo(bx + b * 0.84, by + b * 0.67); g.stroke();
        g.fillStyle = 'rgba(110,80,42,0.20)';
        roundRectPath(g, bx + b * 0.78, by + b * 0.10, b * 0.18, b * 0.86, b * 0.05); g.fill();
        g.strokeStyle = 'rgba(120,92,54,0.45)'; g.lineWidth = 1.2;
        roundRectPath(g, bx, by, b, b, b * 0.12); g.stroke();
      }
  }

  /* 3) 대나무 풍경 — (0.79, 0.38) */
  function drawObjBamboo(g, cx, cy, u) {
      g.fillStyle = 'rgba(20,10,5,0.22)';
      ellipse(g, cx + u * 0.02, cy + u * 0.26, u * 0.11, u * 0.030); g.fill();
      var bar = g.createLinearGradient(0, cy - u * 0.235, 0, cy - u * 0.20);
      bar.addColorStop(0, '#9a6e46'); bar.addColorStop(1, '#5f3f26');
      g.fillStyle = bar;
      roundRectPath(g, cx - u * 0.115, cy - u * 0.238, u * 0.23, u * 0.034, u * 0.016); g.fill();
      g.fillStyle = 'rgba(255,225,180,0.20)';
      roundRectPath(g, cx - u * 0.105, cy - u * 0.234, u * 0.21, u * 0.008, 4); g.fill();
      var tubes = [[-0.076, 0.145, -0.05], [-0.026, 0.185, 0.03], [0.026, 0.225, -0.02], [0.076, 0.165, 0.06]];
      for (var k = 0; k < tubes.length; k++) {
        var ox = tubes[k][0] * u, tl = tubes[k][1] * u, rot = tubes[k][2], tw = u * 0.032;
        var topY = cy - u * 0.204;
        g.strokeStyle = 'rgba(232,214,180,0.65)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(cx + ox, cy - u * 0.204); g.lineTo(cx + ox + Math.sin(rot) * tl * 0.3, topY + tl * 0.22); g.stroke();
        g.save();
        g.translate(cx + ox, topY + tl * 0.22 + tl * 0.5);
        g.rotate(rot);
        var tg = g.createLinearGradient(-tw / 2, 0, tw / 2, 0);
        tg.addColorStop(0, '#ddd097'); tg.addColorStop(0.5, '#bdb57e'); tg.addColorStop(1, '#848a56');
        g.fillStyle = tg;
        roundRectPath(g, -tw / 2, -tl / 2, tw, tl, tw * 0.32); g.fill();
        g.strokeStyle = 'rgba(70,76,40,0.45)'; g.lineWidth = 1; roundRectPath(g, -tw / 2, -tl / 2, tw, tl, tw * 0.32); g.stroke();
        g.strokeStyle = 'rgba(90,92,52,0.42)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(-tw / 2, -tl * 0.18); g.lineTo(tw / 2, -tl * 0.18); g.stroke();
        g.beginPath(); g.moveTo(-tw / 2, tl * 0.24); g.lineTo(tw / 2, tl * 0.24); g.stroke();
        g.strokeStyle = 'rgba(255,250,225,0.30)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(-tw * 0.28, -tl * 0.42); g.lineTo(-tw * 0.28, tl * 0.42); g.stroke();
        g.restore();
      }
      g.strokeStyle = 'rgba(232,214,180,0.6)'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(cx, cy - u * 0.204); g.lineTo(cx, cy + u * 0.020); g.stroke();
      var cl = g.createRadialGradient(cx - u * 0.006, cy + u * 0.012, 1, cx, cy + u * 0.030, u * 0.030);
      cl.addColorStop(0, '#b98a5c'); cl.addColorStop(1, '#5c3a20');
      g.fillStyle = cl; g.beginPath(); g.arc(cx, cy + u * 0.036, u * 0.026, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(232,214,180,0.5)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cx, cy + u * 0.062); g.lineTo(cx, cy + u * 0.120); g.stroke();
      g.fillStyle = '#d9c9a0'; roundRectPath(g, cx - u * 0.024, cy + u * 0.118, u * 0.048, u * 0.030, 5); g.fill();
  }

  /* 4) 가죽 다이어리 — (0.22, 0.79) */
  function drawObjLeather(g, cx, cy, u) {
      var nw = u * 0.315, nh = u * 0.215, rot = -0.07;
      g.fillStyle = 'rgba(20,10,5,0.32)';
      g.save(); g.translate(cx + u * 0.012, cy + u * 0.022); g.rotate(rot);
      roundRectPath(g, -nw / 2, -nh / 2, nw, nh, u * 0.018); g.fill(); g.restore();
      g.save(); g.translate(cx, cy); g.rotate(rot);
      var lg = g.createLinearGradient(-nw / 2, -nh / 2, nw / 2, nh / 2);
      lg.addColorStop(0, '#84522f'); lg.addColorStop(0.5, '#6a3f23'); lg.addColorStop(1, '#45261a');
      g.fillStyle = lg;
      roundRectPath(g, -nw / 2, -nh / 2, nw, nh, u * 0.018); g.fill();
      g.strokeStyle = 'rgba(240,220,190,0.45)'; g.lineWidth = 1.1;
      g.setLineDash([3, 3]);
      roundRectPath(g, -nw / 2 + 5, -nh / 2 + 5, nw - 10, nh - 10, u * 0.012); g.stroke();
      g.setLineDash([]);
      g.fillStyle = 'rgba(26,14,8,0.55)';
      g.fillRect(nw * 0.30, -nh / 2, u * 0.013, nh);
      g.fillStyle = 'rgba(255,220,180,0.10)';
      g.fillRect(nw * 0.30, -nh / 2, u * 0.004, nh);
      g.fillStyle = 'rgba(255,240,220,0.10)';
      roundRectPath(g, -nw * 0.36, -nh * 0.30, nw * 0.40, nh * 0.22, 3); g.fill();
      g.strokeStyle = 'rgba(255,240,220,0.16)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(-nw * 0.31, -nh * 0.185); g.lineTo(0, -nh * 0.185); g.stroke();
      g.strokeStyle = 'rgba(255,220,180,0.22)'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-nw / 2 + u * 0.02, -nh / 2 + 1.5); g.lineTo(nw / 2 - u * 0.02, -nh / 2 + 1.5); g.stroke();
      g.fillStyle = '#a55b42';
      g.beginPath(); g.moveTo(-nw * 0.15, nh / 2 - 2); g.lineTo(-nw * 0.15 + u * 0.026, nh / 2 - 2); g.lineTo(-nw * 0.15 + u * 0.026, nh / 2 + u * 0.052); g.lineTo(-nw * 0.15 + u * 0.013, nh / 2 + u * 0.042); g.lineTo(-nw * 0.15, nh / 2 + u * 0.052); g.closePath(); g.fill();
      g.restore();
  }

  /* 5) 유리 구슬 3알 — (0.50, 0.70) */
  function drawObjGlass(g, cx, cy, u) {
      drawGlassMarble(g, cx - u * 0.012, cy + u * 0.006, u * 0.058);
      drawGlassMarble(g, cx + u * 0.080, cy + u * 0.062, u * 0.040);
      drawGlassMarble(g, cx - u * 0.078, cy + u * 0.078, u * 0.030);
  }

  /* 6) 조약돌 3개 — (0.78, 0.80) */
  function drawObjPebbles(g, cx, cy, u) {
      drawPebble(g, cx - u * 0.012, cy + u * 0.006, u * 0.066, 0);
      drawPebble(g, cx + u * 0.082, cy + u * 0.062, u * 0.044, 1);
      drawPebble(g, cx - u * 0.070, cy + u * 0.076, u * 0.032, 2);
  }

  /* ---------- 월넛 책상 + 물건 6종 ---------- */
  function bakeDesk(w, h, dpr, seed, three, bgOnly) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 303), i, s = Math.min(w, h);
    /* 책상 나무 */
    var base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#6d4c36'); base.addColorStop(0.5, '#5b3d2a'); base.addColorStop(1, '#472d1e');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    /* 나뭇결 */
    for (i = 0; i < 70; i++) {
      var gy = rnd() * h, amp = 3 + rnd() * 8, ph = rnd() * TAU;
      g.strokeStyle = rnd() < 0.45 ? 'rgba(205,155,105,0.07)' : 'rgba(30,16,8,0.10)';
      g.lineWidth = 0.8 + rnd() * 1.8;
      g.beginPath();
      for (var x = 0; x <= w; x += 24) {
        var yy = gy + Math.sin(x / 90 + ph) * amp + Math.sin(x / 33 + ph * 2) * amp * 0.25;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
    /* 판자 이음새 */
    for (i = 1; i <= 2; i++) {
      var sy = h * (i / 3) + 2;
      g.strokeStyle = 'rgba(24,12,6,0.42)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(0, sy); g.lineTo(w, sy); g.stroke();
      g.strokeStyle = 'rgba(255,220,180,0.07)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, sy + 2); g.lineTo(w, sy + 2); g.stroke();
    }
    /* 위쪽 따뜻한 조명 풀 */
    var pool = g.createRadialGradient(w * 0.46, h * 0.24, 10, w * 0.46, h * 0.24, Math.max(w, h) * 0.85);
    pool.addColorStop(0, 'rgba(255,222,175,0.22)'); pool.addColorStop(0.55, 'rgba(255,222,175,0.06)'); pool.addColorStop(1, 'rgba(255,222,175,0)');
    g.fillStyle = pool; g.fillRect(0, 0, w, h);

    /* 3D 보기: 물건들의 길게 드리운 방향성 그림자 (베이크 스프라이트 — 프레임 비용 0) */
    if (three) {
      var casts = [[0.22, 0.50, 0.21, 0.085], [0.50, 0.40, 0.20, 0.085], [0.79, 0.60, 0.15, 0.075], [0.22, 0.91, 0.21, 0.080], [0.50, 0.84, 0.17, 0.075], [0.78, 0.90, 0.17, 0.070]];
      for (i = 0; i < casts.length; i++) {
        var cs = casts[i], scx = cs[0] * w + s * 0.035, scy = cs[1] * h + s * 0.012;
        g.save();
        g.translate(scx, scy); g.scale(cs[2] * s, cs[3] * s);
        var sg = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
        sg.addColorStop(0, 'rgba(8,4,2,0.46)'); sg.addColorStop(0.65, 'rgba(8,4,2,0.22)'); sg.addColorStop(1, 'rgba(8,4,2,0)');
        g.fillStyle = sg; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill();
        g.restore();
      }
    }

    if (!bgOnly) {
      drawObjCeramic(g, 0.22 * w, 0.36 * h, s * 0.98);
      drawObjHinoki(g, 0.50 * w, 0.26 * h, s * 0.090);
      drawObjBamboo(g, 0.79 * w, 0.38 * h, s * 0.92);
      drawObjLeather(g, 0.22 * w, 0.79 * h, s);
      drawObjGlass(g, 0.50 * w, 0.70 * h, s);
      drawObjPebbles(g, 0.78 * w, 0.80 * h, s);
    }

    var vg = g.createRadialGradient(w / 2, h / 2, s * 0.42, w / 2, h / 2, Math.max(w, h) * 0.82);
    vg.addColorStop(0, 'rgba(15,8,4,0)'); vg.addColorStop(1, 'rgba(15,8,4,0.36)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* ---------- 황혼의 창가 ---------- */
  function bakeRain(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 505), i, s = Math.min(w, h);
    var sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#3b4b61'); sky.addColorStop(0.45, '#2b394b'); sky.addColorStop(1, '#1a2431');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    /* 멀리 보케 불빛 */
    for (i = 0; i < 16; i++) {
      var bx = rnd() * w, by = h * (0.30 + rnd() * 0.52), br = s * (0.025 + rnd() * 0.075);
      var col = rnd() < 0.62 ? '255,190,120' : '165,200,235';
      var bg = g.createRadialGradient(bx, by, 1, bx, by, br);
      bg.addColorStop(0, 'rgba(' + col + ',' + (0.16 + rnd() * 0.14).toFixed(2) + ')');
      bg.addColorStop(0.65, 'rgba(' + col + ',0.06)');
      bg.addColorStop(1, 'rgba(' + col + ',0)');
      g.fillStyle = bg; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill();
    }
    /* 따뜻한 실내 반사 (아래 왼쪽) */
    var glow = g.createRadialGradient(w * 0.30, h * 0.92, 8, w * 0.30, h * 0.92, Math.max(w, h) * 0.52);
    glow.addColorStop(0, 'rgba(240,175,110,0.16)'); glow.addColorStop(1, 'rgba(240,175,110,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    /* 유리 위 김 서림 */
    var fog = g.createLinearGradient(0, h * 0.55, 0, h);
    fog.addColorStop(0, 'rgba(210,224,236,0)'); fog.addColorStop(1, 'rgba(210,224,236,0.13)');
    g.fillStyle = fog; g.fillRect(0, 0, w, h);
    /* 유리 물방울 (정적) */
    for (i = 0; i < 26; i++) {
      var dx = rnd() * w, dy = rnd() * h * 0.85, dr = 1.2 + rnd() * 2.8;
      g.fillStyle = 'rgba(190,214,235,' + (0.10 + rnd() * 0.16).toFixed(2) + ')';
      ellipse(g, dx, dy, dr, dr * 1.25); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.30)';
      ellipse(g, dx - dr * 0.3, dy - dr * 0.4, dr * 0.32, dr * 0.36); g.fill();
      if (rnd() < 0.4) {
        g.strokeStyle = 'rgba(190,214,235,0.08)'; g.lineWidth = dr * 0.5;
        g.beginPath(); g.moveTo(dx, dy + dr); g.lineTo(dx + (rnd() - 0.5) * 2, dy + dr + 8 + rnd() * 18); g.stroke();
      }
    }
    /* 창틀 (나무) */
    var ft = Math.max(10, s * 0.040);
    var frameLight = g.createLinearGradient(0, 0, ft, 0);
    frameLight.addColorStop(0, '#3a2b20'); frameLight.addColorStop(0.5, '#2a1f17'); frameLight.addColorStop(1, '#1c140e');
    g.fillStyle = frameLight;
    g.fillRect(0, 0, w, ft); g.fillRect(0, h - ft, w, ft); g.fillRect(0, 0, ft, h); g.fillRect(w - ft, 0, ft, h);
    var mx = w * 0.52;
    g.fillStyle = '#261b13'; g.fillRect(mx - ft * 0.32, 0, ft * 0.64, h);
    g.fillStyle = 'rgba(255,232,200,0.10)'; g.fillRect(mx - ft * 0.32, 0, 1.5, h);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(mx + ft * 0.32 - 1.5, 0, 1.5, h);
    var my = h * 0.44;
    g.fillStyle = '#261b13'; g.fillRect(0, my - ft * 0.28, w, ft * 0.56);
    g.fillStyle = 'rgba(255,232,200,0.09)'; g.fillRect(0, my - ft * 0.28, w, 1.5);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 5; g.strokeRect(ft, ft, w - ft * 2, h - ft * 2);
    /* 창턱 */
    var sillH = Math.max(16, s * 0.070);
    var sill = g.createLinearGradient(0, h - sillH, 0, h);
    sill.addColorStop(0, '#6a4d37'); sill.addColorStop(0.4, '#4e3727'); sill.addColorStop(1, '#2c1d13');
    g.fillStyle = sill; g.fillRect(0, h - sillH, w, sillH);
    g.fillStyle = 'rgba(255,226,190,0.18)'; g.fillRect(0, h - sillH, w, 2);
    /* 창턱 위 찻잔 실루엣 */
    (function sillCup() {
      var cx = w * 0.80, cy = h - sillH, u = s;
      g.fillStyle = 'rgba(255,240,224,0.92)';
      g.beginPath();
      g.moveTo(cx - u * 0.036, cy - u * 0.062);
      g.bezierCurveTo(cx - u * 0.034, cy - u * 0.020, cx - u * 0.022, cy - u * 0.004, cx, cy - u * 0.004);
      g.bezierCurveTo(cx + u * 0.022, cy - u * 0.004, cx + u * 0.034, cy - u * 0.020, cx + u * 0.036, cy - u * 0.062);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(180,150,120,0.55)';
      ellipse(g, cx, cy - u * 0.062, u * 0.036, u * 0.011); g.fill();
      g.fillStyle = 'rgba(255,246,232,0.95)';
      ellipse(g, cx, cy - u * 0.064, u * 0.030, u * 0.008); g.fill();
      g.strokeStyle = 'rgba(255,245,232,0.16)'; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - u * 0.008, cy - u * 0.085); g.bezierCurveTo(cx - u * 0.022, cy - u * 0.125, cx + u * 0.012, cy - u * 0.15, cx - u * 0.004, cy - u * 0.19); g.stroke();
    })();
    var vg = g.createRadialGradient(w / 2, h / 2, s * 0.38, w / 2, h / 2, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(8,12,18,0)'); vg.addColorStop(1, 'rgba(8,12,18,0.42)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* ---------- 초콜릿 먹기: 리넨 테이블 + 세라믹 접시 보드 (정적 베이크) ---------- */
  function bakeChocoTable(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 707), i, x, y, s = Math.min(w, h);
    var base = g.createLinearGradient(0, 0, w * 0.4, h);
    base.addColorStop(0, '#f5eee1'); base.addColorStop(0.55, '#eee3d1'); base.addColorStop(1, '#e3d4bd');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    /* 리넨 직조 결 */
    g.strokeStyle = 'rgba(140,116,84,0.045)'; g.lineWidth = 1;
    for (y = 0; y < h; y += 9) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    for (x = 0; x < w; x += 13) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
    for (i = 0; i < Math.round(w * h / 900); i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,250,240,0.20)' : 'rgba(140,112,76,0.07)';
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 6, 1);
    }
    /* 접시(세라믹 보드) */
    var L = SG.chocoLayout(w, h);
    var pcx = w / 2, pcy = L.y0 + L.bh / 2 + 6, prx = L.bw * 0.62, pry = L.bh * 0.72;
    g.fillStyle = 'rgba(90,68,42,0.20)';
    ellipse(g, pcx + 4, pcy + 12, prx * 1.02, pry * 1.0); g.fill();
    var pg = g.createLinearGradient(pcx - prx, pcy - pry, pcx + prx, pcy + pry);
    pg.addColorStop(0, '#fdfaf4'); pg.addColorStop(0.55, '#f2ebde'); pg.addColorStop(1, '#d6c9b5');
    g.fillStyle = pg; ellipse(g, pcx, pcy, prx, pry); g.fill();
    g.strokeStyle = 'rgba(140,120,92,0.30)'; g.lineWidth = 1.6; ellipse(g, pcx, pcy, prx, pry); g.stroke();
    g.strokeStyle = 'rgba(255,255,252,0.60)'; g.lineWidth = 1.2; ellipse(g, pcx, pcy - 1.5, prx * 0.955, pry * 0.93); g.stroke();
    var inner = g.createRadialGradient(pcx, pcy, pry * 0.25, pcx, pcy, pry * 0.9);
    inner.addColorStop(0, 'rgba(255,252,246,0.25)'); inner.addColorStop(0.75, 'rgba(170,146,110,0.05)'); inner.addColorStop(1, 'rgba(120,96,66,0.16)');
    g.fillStyle = inner; ellipse(g, pcx, pcy, prx * 0.9, pry * 0.86); g.fill();
    var vg = g.createRadialGradient(w / 2, h / 2, s * 0.42, w / 2, h / 2, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(110,84,52,0)'); vg.addColorStop(1, 'rgba(110,84,52,0.22)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* 물린 자리(스캘럽) 구멍을 포함한 둥근 사각형 경로 */
  function chocoSquarePath(g, x, y, w, h, r, holes) {
    roundRectPath(g, x, y, w, h, r);
    if (holes && holes.length) {
      for (var i = 0; i < holes.length; i++) {
        var b = holes[i];
        g.moveTo(b.x + b.r, b.y);
        g.arc(b.x, b.y, b.r, 0, TAU, true);
      }
    }
  }
  function biteHoles(bites, cx, cy, w, h) {
    /* 크게 한 입 + 작은 이빨 자국이 겹친 들쭉날쭉 스캘럽 물린 자리 */
    var out = [];
    function row(bx, by, dir, n, rr) {
      for (var i = 0; i < n; i++) {
        var t = (n === 1 ? 0 : i / (n - 1)) - 0.5;
        out.push({ x: bx + dir * t * rr * 2.2 + (i % 2 ? 2.4 : -1.6), y: by + Math.sin(i * 2.1) * rr * 0.42, r: rr * (i % 2 ? 0.74 : 1.0) });
      }
    }
    if (bites >= 1) {
      row(cx + w * 0.28, cy - h * 0.36, 1, 5, w * 0.145);
      row(cx + w * 0.05, cy - h * 0.44, 1, 4, w * 0.125);
    }
    if (bites >= 2) {
      row(cx - w * 0.30, cy + h * 0.34, -1, 5, w * 0.145);
      row(cx - w * 0.06, cy + h * 0.43, -1, 4, w * 0.125);
    }
    if (bites >= 3) {
      row(cx + w * 0.06, cy + h * 0.02, 1, 4, w * 0.135);
      out.push({ x: cx - w * 0.16, y: cy - h * 0.10, r: w * 0.15 });
      out.push({ x: cx + w * 0.26, y: cy - h * 0.06, r: w * 0.12 });
    }
    return out;
  }

  /* ---------- 블루베리: 밀키 민트 테이블 (정적 베이크) ---------- */
  function bakeBerryTable(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 811), i, s = Math.min(w, h);
    var base = g.createLinearGradient(0, 0, w * 0.35, h);
    base.addColorStop(0, '#eef4ef'); base.addColorStop(0.55, '#e3ede8'); base.addColorStop(1, '#d4e2dc');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (i = 0; i < 46; i++) {
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 0, TAU); g.fill();
    }
    var sp = g.createRadialGradient(w * 0.42, h * 0.30, 8, w * 0.42, h * 0.30, Math.max(w, h) * 0.72);
    sp.addColorStop(0, 'rgba(255,255,250,0.30)'); sp.addColorStop(1, 'rgba(255,255,250,0)');
    g.fillStyle = sp; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(w / 2, h / 2, s * 0.42, w / 2, h / 2, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(70,96,86,0)'); vg.addColorStop(1, 'rgba(70,96,86,0.20)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }
  function star5Path(g, x, y, ro, ri, n) {
    n = n || 5;
    g.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var r = i % 2 === 0 ? ro : ri;
      var a = -Math.PI / 2 + i * Math.PI / n;
      var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  }

  /* ---------- 필름 붙이기: 밝은 제작 매트 (정적 베이크) ---------- */
  function bakeFilmTable(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var i, s = Math.min(w, h);
    var base = g.createLinearGradient(0, 0, w * 0.4, h);
    base.addColorStop(0, '#edf0f2'); base.addColorStop(0.55, '#e0e5e9'); base.addColorStop(1, '#d1d8dd');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    /* 커팅 매트 격자 (아주 옅게) */
    g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 1;
    for (var x = 0; x < w; x += 22) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
    for (var y = 0; y < h; y += 22) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    g.strokeStyle = 'rgba(110,124,138,0.06)'; g.lineWidth = 1;
    for (var x2 = 5; x2 < w; x2 += 22) { g.beginPath(); g.moveTo(x2 + 0.5, 0); g.lineTo(x2 + 0.5, h); g.stroke(); }
    for (var y2 = 5; y2 < h; y2 += 22) { g.beginPath(); g.moveTo(0, y2 + 0.5); g.lineTo(w, y2 + 0.5); g.stroke(); }
    var sp = g.createRadialGradient(w * 0.45, h * 0.25, 8, w * 0.45, h * 0.25, Math.max(w, h) * 0.75);
    sp.addColorStop(0, 'rgba(255,255,255,0.35)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sp; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(w / 2, h / 2, s * 0.42, w / 2, h / 2, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(70,84,96,0)'); vg.addColorStop(1, 'rgba(70,84,96,0.22)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* ── 아빠의 2D 그래픽 팁: 베이크 텍스처에 아주 고운 절차적 그레인 ── */
  function addGrain(g, w, h, rnd, n, alpha) {
    for (var i = 0; i < n; i++) {
      var x = rnd() * w, y = rnd() * h, v = rnd();
      g.fillStyle = v < 0.5
        ? 'rgba(255,255,255,' + (alpha * (0.4 + rnd() * 0.6)).toFixed(3) + ')'
        : 'rgba(40,30,20,' + (alpha * 0.55 * (0.4 + rnd() * 0.6)).toFixed(3) + ')';
      var s = 0.8 + rnd() * 1.4;
      g.fillRect(x, y, s, s);
    }
  }

  /* ---------- 🧺 과일 받기: 햇살 가득한 과수원 잔디밭 (정적 베이크) ---------- */
  function bakeCatchScene(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 733), i, x;
    /* 하늘 */
    var sky = g.createLinearGradient(0, 0, 0, h * 0.64);
    sky.addColorStop(0, '#bfe4f4'); sky.addColorStop(0.55, '#e4f2ee'); sky.addColorStop(1, '#fdf1d8');
    g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.66);
    /* 따뜻한 햇살 */
    var sun = g.createRadialGradient(w * 0.78, h * 0.10, 4, w * 0.78, h * 0.10, Math.max(w, h) * 0.55);
    sun.addColorStop(0, 'rgba(255,246,206,0.95)'); sun.addColorStop(0.25, 'rgba(255,236,180,0.42)'); sun.addColorStop(1, 'rgba(255,236,180,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, h * 0.8);
    /* 구름 3개 */
    for (i = 0; i < 3; i++) {
      var cx0 = w * (0.14 + i * 0.34) + rnd() * w * 0.06, cy0 = h * (0.08 + (i % 2) * 0.07);
      var cw = w * (0.09 + rnd() * 0.04);
      g.fillStyle = 'rgba(255,255,255,0.82)';
      ellipse(g, cx0, cy0, cw, cw * 0.42); g.fill();
      ellipse(g, cx0 + cw * 0.6, cy0 + cw * 0.06, cw * 0.72, cw * 0.34); g.fill();
      ellipse(g, cx0 - cw * 0.62, cy0 + cw * 0.10, cw * 0.62, cw * 0.30); g.fill();
    }
    /* 먼 동산 (연둣빛) */
    g.fillStyle = '#bfdcb0';
    g.beginPath(); g.moveTo(0, h * 0.56);
    for (x = 0; x <= w; x += w / 6) g.quadraticCurveTo(x + w / 12, h * (0.50 + (x / w) * 0.03), x + w / 6, h * 0.56);
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    g.fillStyle = '#a8cf98';
    g.beginPath(); g.moveTo(0, h * 0.63);
    for (x = 0; x <= w; x += w / 5) g.quadraticCurveTo(x + w / 10, h * (0.585 + (1 - x / w) * 0.02), x + w / 5, h * 0.63);
    g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    /* 잔디밭 */
    var grass = g.createLinearGradient(0, h * 0.60, 0, h);
    grass.addColorStop(0, '#b9dc9a'); grass.addColorStop(0.5, '#a3cf86'); grass.addColorStop(1, '#86b96e');
    g.fillStyle = grass; g.fillRect(0, h * 0.60, w, h * 0.40);
    /* 잔디 결 (아주 옅은 잔디 줄무늬) */
    for (i = 0; i < 7; i++) {
      g.fillStyle = 'rgba(255,255,255,' + (0.045 + (i % 2) * 0.02).toFixed(3) + ')';
      g.beginPath(); g.moveTo(-w * 0.1, h * (0.62 + i * 0.055)); g.lineTo(w * 1.1, h * (0.62 + i * 0.055));
      g.lineTo(w * 1.1, h * (0.645 + i * 0.055)); g.lineTo(-w * 0.1, h * (0.645 + i * 0.055)); g.closePath(); g.fill();
    }
    /* 들꽃 (아래쪽 가장자리 아기자기하게) */
    var petals = ['#fff6ee', '#ffe08a', '#ffc5cf', '#ffffff', '#d8ecff'];
    for (i = 0; i < 26; i++) {
      var fx0 = rnd() * w, fy0 = h * (0.66 + rnd() * 0.32);
      var fr = 1.6 + rnd() * 1.8;
      g.fillStyle = petals[i % petals.length];
      for (var p = 0; p < 5; p++) { var pa = p / 5 * TAU; ellipse(g, fx0 + Math.cos(pa) * fr * 1.5, fy0 + Math.sin(pa) * fr * 1.5, fr, fr); g.fill(); }
      g.fillStyle = '#f2b544'; ellipse(g, fx0, fy0, fr * 0.9, fr * 0.9); g.fill();
      g.fillStyle = 'rgba(86,140,74,0.34)'; g.fillRect(fx0 - 0.7, fy0 + fr, 1.4, fr * 2.6);
    }
    /* 풀잎 포기 */
    g.strokeStyle = 'rgba(96,150,84,0.42)'; g.lineWidth = 1.6; g.lineCap = 'round';
    for (i = 0; i < 34; i++) {
      var tx2 = rnd() * w, ty2 = h * (0.64 + rnd() * 0.36), th2 = 5 + rnd() * 8;
      g.beginPath(); g.moveTo(tx2, ty2); g.quadraticCurveTo(tx2 + (rnd() - 0.5) * 8, ty2 - th2 * 0.6, tx2 + (rnd() - 0.5) * 10, ty2 - th2); g.stroke();
    }
    /* 고운 절차적 그레인 + 부드러운 비네트 */
    addGrain(g, w, h, rnd, 900, 0.05);
    var vg = g.createRadialGradient(w / 2, h * 0.46, Math.min(w, h) * 0.40, w / 2, h * 0.46, Math.max(w, h) * 0.80);
    vg.addColorStop(0, 'rgba(255,246,220,0)'); vg.addColorStop(1, 'rgba(96,86,52,0.16)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* ---------- 🛷 썰매 타기: 김천 사계절썰매장 다운힐 (정적 베이크 — 하늘·능선·눈 트랙) ---------- */
  function bakeSledScene(w, h, dpr, seed) {
    var c = newCanvas(Math.round(w * dpr), Math.round(h * dpr));
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var rnd = mulberry32(seed || 977), i, x;
    var L = SG.sledLayout(w, h);
    var hy = L.horizonY, cx = L.cx;
    /* 겨울 하늘 (맑고 산뜻한 파랑 → 수평선 따뜻한 햇살) */
    var sky = g.createLinearGradient(0, 0, 0, hy + h * 0.06);
    sky.addColorStop(0, '#7cc0ee'); sky.addColorStop(0.55, '#b9e0f7'); sky.addColorStop(1, '#f6fbff');
    g.fillStyle = sky; g.fillRect(0, 0, w, hy + h * 0.06);
    /* 겨울 해 */
    var sun = g.createRadialGradient(w * 0.76, hy * 0.36, 3, w * 0.76, hy * 0.36, Math.max(w, h) * 0.34);
    sun.addColorStop(0, 'rgba(255,250,220,0.98)'); sun.addColorStop(0.22, 'rgba(255,244,196,0.55)'); sun.addColorStop(1, 'rgba(255,244,196,0)');
    g.fillStyle = sun; g.fillRect(0, 0, w, hy + h * 0.1);
    /* 구름 몇 점 */
    for (i = 0; i < 3; i++) {
      var cx0 = w * (0.12 + i * 0.36) + rnd() * w * 0.07, cy0 = hy * (0.22 + (i % 2) * 0.2), cw = w * (0.08 + rnd() * 0.04);
      g.fillStyle = 'rgba(255,255,255,0.78)';
      ellipse(g, cx0, cy0, cw, cw * 0.36); g.fill();
      ellipse(g, cx0 + cw * 0.55, cy0 + cw * 0.05, cw * 0.66, cw * 0.30); g.fill();
      ellipse(g, cx0 - cw * 0.55, cy0 + cw * 0.08, cw * 0.55, cw * 0.26); g.fill();
    }
    /* 먼 능선 2겹 (소프트한 겨울 산) */
    g.fillStyle = '#c3dcee';
    g.beginPath(); g.moveTo(0, hy + 4);
    for (x = 0; x <= w; x += w / 5) {
      var pk = hy - h * (0.05 + 0.075 * Math.abs(Math.sin(x / w * 3.1 + 0.6)));
      g.quadraticCurveTo(x + w / 10, pk, x + w / 5, hy - h * 0.025 * Math.sin(x / w * 5.2 + 1.1));
    }
    g.lineTo(w, hy + h * 0.05); g.lineTo(0, hy + h * 0.05); g.closePath(); g.fill();
    g.fillStyle = '#e2f0f9';
    g.beginPath(); g.moveTo(0, hy + 6);
    for (x = 0; x <= w; x += w / 4) {
      var pk2 = hy - h * (0.02 + 0.05 * Math.abs(Math.sin(x / w * 4.3 + 2.2)));
      g.quadraticCurveTo(x + w / 8, pk2, x + w / 4, hy + 2);
    }
    g.lineTo(w, hy + h * 0.06); g.lineTo(0, hy + h * 0.06); g.closePath(); g.fill();
    /* 수평선 소나무 숲 실루엣 */
    g.fillStyle = '#5b8d86';
    for (x = -6; x < w + 10; x += 9 + rnd() * 7) {
      var ph2 = h * (0.022 + rnd() * 0.030);
      g.beginPath(); g.moveTo(x, hy + 4); g.lineTo(x + 4 + rnd() * 2, hy + 4 - ph2); g.lineTo(x + 9 + rnd() * 2, hy + 4); g.closePath(); g.fill();
    }
    /* 눈밭 전체 */
    var snowG = g.createLinearGradient(0, hy, 0, h);
    snowG.addColorStop(0, '#eaf4fb'); snowG.addColorStop(0.45, '#d9ebf8'); snowG.addColorStop(1, '#c2ddf0');
    g.fillStyle = snowG; g.fillRect(0, hy + 3, w, h - hy);
    /* 트랙 (위는 좁고 아래는 넓은 원근 사다리꼴) */
    var topL = cx - L.halfTop, topR = cx + L.halfTop;
    var botL = cx - L.halfBot * 1.06, botR = cx + L.halfBot * 1.06;
    var track = g.createLinearGradient(0, hy, 0, h);
    track.addColorStop(0, '#f6fbff'); track.addColorStop(0.4, '#ffffff'); track.addColorStop(1, '#eaf5fe');
    g.fillStyle = track;
    g.beginPath(); g.moveTo(topL, hy + 3); g.lineTo(topR, hy + 3); g.lineTo(botR, h); g.lineTo(botL, h); g.closePath(); g.fill();
    /* 트랙 양옆 눈둑 (살짝 도톰한 그늘) */
    g.fillStyle = 'rgba(140,186,222,0.34)';
    g.beginPath(); g.moveTo(topL - 2, hy + 3); g.lineTo(topL + 5, hy + 3); g.lineTo(botL + 16, h); g.lineTo(botL - 12, h); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(topR + 2, hy + 3); g.lineTo(topR - 5, hy + 3); g.lineTo(botR - 16, h); g.lineTo(botR + 12, h); g.closePath(); g.fill();
    /* 다져 놓은 눈 골 (소실점을 향해 모이는 옅은 배냇줄) */
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(150,194,228,0.34)';
    for (i = 1; i <= 9; i++) {
      var f = i / 10;
      g.beginPath(); g.moveTo(cx + (topL + (topR - topL) * f - cx) * 0.92, hy + 5); g.lineTo(cx + (botL + (botR - botL) * f - cx) * 0.94, h); g.stroke();
    }
    /* 굽이치는 썰매 자국 (은은한 아치) */
    g.strokeStyle = 'rgba(130,176,212,0.28)'; g.lineWidth = 2.4; g.lineCap = 'round';
    for (i = 0; i < 3; i++) {
      var off = (i - 1) * w * 0.09;
      g.beginPath();
      g.moveTo(cx + off * 0.4, hy + h * 0.16);
      g.bezierCurveTo(cx + off * 1.4 - w * 0.05, h * 0.5, cx + off * 1.8 + w * 0.06, h * 0.72, cx + off * 2.2, h * 0.98);
      g.stroke();
    }
    /* 눈 반짝이 */
    for (i = 0; i < 70; i++) {
      var sx = rnd() * w, sy = hy + h * 0.04 + rnd() * (h - hy - h * 0.04);
      g.fillStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.55).toFixed(2) + ')';
      ellipse(g, sx, sy, 0.8 + rnd() * 1.3, 0.8 + rnd() * 1.3); g.fill();
    }
    /* 고운 절차적 그레인 + 따뜻한 햇살 색보정 + 비네트 */
    addGrain(g, w, h, rnd, 900, 0.045);
    var warm = g.createLinearGradient(w, 0, w * 0.2, h);
    warm.addColorStop(0, 'rgba(255,236,190,0.22)'); warm.addColorStop(0.5, 'rgba(255,240,210,0.04)'); warm.addColorStop(1, 'rgba(90,130,190,0.12)');
    g.fillStyle = warm; g.fillRect(0, 0, w, h);
    var vg = g.createRadialGradient(cx, h * 0.5, Math.min(w, h) * 0.42, cx, h * 0.5, Math.max(w, h) * 0.82);
    vg.addColorStop(0, 'rgba(40,70,110,0)'); vg.addColorStop(1, 'rgba(40,70,110,0.22)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
    return c;
  }

  /* ══════════════ 렌더러 ══════════════ */
  function Renderer(canvas, fxCanvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.fx = fxCanvas; this.fxc = fxCanvas.getContext('2d');
    this.w = 0; this.h = 0; this.dpr = 1;
    this.mode = 'paper';
    this.view = '2d';
    this.sandTool = 'finger';
    this.baked = {};
    this.strokes = []; this.curStroke = null;
    this.sandOps = []; this.rake = null;
    this.sandSeed = 101;
    this.ripples = [];
    this.drops = []; this.lastRain = 0;
    this.motes = []; this.lastFx = 0;
    this.sparks = []; this.pops = []; this.puffs = [];
    this.choco = SG.newChocoBar('dark', 1); this.crumbs = [];
    this.berry = SG.newBerryState('classic'); this.curls = []; this.crownFly = null; this._berryPrev = null; this.spiralT0 = 0;
    this.tapTool = 'hand'; this.deskState = null; this.deskSprites = null; this.shards = []; this.dust = [];
    this.impacts = []; this.stampMarks = [];
    this.memory = SG.newMemoryGame('normal', 1); this.memDirty = false;
    this.film = SG.newFilmState(7);
    this.catch = SG.newCatchState(1); this.catchInside = []; this.catchBounceT = 0; this._catchPrevBx = undefined; this._catchLean = 0; this._catchLastNow = 0;
    this.sled = SG.newSledState(1); this.sledSpray = []; this._sledPrevX = undefined; this._sledLean = 0; this._sledLastNow = 0; this._sledSpeed = SG.SLED.baseSpeed; this._sledBump = 0;
    this.stats = { paperStrokes: 0, inkSegments: 0, sandGrooves: 0, pebbleTaps: 0, deskTaps: 0, deskBreaks: 0, windowTaps: 0, pranks: 0, chocoSnaps: 0, chocoBites: 0, berryCrowns: 0, berryPeels: 0, berryDone: 0, memPicks: 0, memWins: 0, filmWipes: 0, filmPops: 0, filmPerfects: 0, catchCaught: 0, catchStars: 0, catchAcorns: 0, sledPicks: 0, sledStars: 0, sledHits: 0, sledBoosts: 0, sledClears: 0 };
  }

  Renderer.prototype.resize = function (w, h, dpr) {
    w = Math.max(1, w); h = Math.max(1, h);
    dpr = SG.clampDpr(dpr);
    if (this.w === w && this.h === h && this.dpr === dpr) return false;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.fx.width = Math.round(w * dpr); this.fx.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.fxc.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.baked = {};
    this.ripples.length = 0;
    this.sparks.length = 0; this.pops.length = 0; this.puffs.length = 0; this.crumbs.length = 0;
    this.curls.length = 0; this.crownFly = null; this._berryPrev = null; this.spiralT0 = 0;
    this.catchInside = []; this.catchBounceT = 0; this._catchPrevBx = undefined; this._catchLean = 0; this._catchLastNow = 0;
    this.sledSpray = []; this._sledPrevX = undefined; this._sledLean = 0; this._sledLastNow = 0;
    this.deskSprites = null; this.shards.length = 0; this.dust.length = 0;
    this.drops = []; this.lastRain = 0;
    this.motes = []; this.lastFx = 0;
    this.rake = null;
    this.bakeMode(this.mode);
    this.redrawAll();
    return true;
  };

  Renderer.prototype.bakeMode = function (mode) {
    if (this.baked[mode]) return this.baked[mode];
    var c;
    if (mode === 'paper') c = bakePaper(this.w, this.h, this.dpr, 7);
    else if (mode === 'sand') c = bakeSand(this.w, this.h, this.dpr, this.sandSeed);
    else if (mode === 'tap') c = bakeDesk(this.w, this.h, this.dpr, 303, this.view === '3d', true);
    else if (mode === 'prank') c = bakePaper(this.w, this.h, this.dpr, 71);
    else if (mode === 'choco') c = bakeChocoTable(this.w, this.h, this.dpr, 707);
    else if (mode === 'berry') c = bakeBerryTable(this.w, this.h, this.dpr, 811);
    else if (mode === 'memory') c = bakeBerryTable(this.w, this.h, this.dpr, 911);
    else if (mode === 'film') c = bakeFilmTable(this.w, this.h, this.dpr, 977);
    else if (mode === 'catch') c = bakeCatchScene(this.w, this.h, this.dpr, 733);
    else if (mode === 'sled') c = bakeSledScene(this.w, this.h, this.dpr, 955);
    else c = bakeRain(this.w, this.h, this.dpr, 505);
    this.baked[mode] = c;
    return c;
  };
  Renderer.prototype.setView = function (view) {
    view = SG.viewById(view);
    if (this.view === view) return view;
    this.view = view;
    this.baked = {};
    this.rake = null;
    this.ripples.length = 0;
    this.bakeMode(this.mode);
    this.redrawAll();
    return view;
  };

  Renderer.prototype.setMode = function (mode) {
    this.mode = mode;
    this.curStroke = null; this.rake = null;
    this.ripples.length = 0;
    this.sparks.length = 0; this.pops.length = 0; this.puffs.length = 0; this.crumbs.length = 0;
    this.shards.length = 0; this.dust.length = 0;
    this._berryPrev = null;
    this._catchLastNow = 0; this._sledLastNow = 0;
    this.bakeMode(mode);
    this.redrawAll();
  };

  Renderer.prototype.setSandTool = function (id) {
    this.sandTool = SG.sandToolById(id).id;
    this.rake = null;
    return this.sandTool;
  };

  Renderer.prototype.redrawAll = function () {
    var ctx = this.ctx, w = this.w, h = this.h;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    var b = this.baked[this.mode];
    if (b) ctx.drawImage(b, 0, 0, w, h);
    if (this.mode === 'paper') {
      for (var i = 0; i < this.strokes.length; i++) this.replayStroke(this.strokes[i]);
    } else if (this.mode === 'sand') {
      for (var k = 0; k < this.sandOps.length; k++) this.drawGroove(this.sandOps[k]);
    } else if (this.mode === 'tap') {
      this._drawTapScene(ctx, this._now || 0);
    } else if (this.mode === 'choco') {
      this._drawChocoBar(ctx);
    } else if (this.mode === 'berry') {
      this._drawBerryScene(ctx);
    } else if (this.mode === 'memory') {
      this._drawMemoryScene(ctx);
    } else if (this.mode === 'film') {
      this._drawFilmScene(ctx);
    } else if (this.mode === 'catch') {
      this._drawCatchScene(ctx, this._now || 0);
    } else if (this.mode === 'sled') {
      this._drawSledScene(ctx, this._now || 0);
    }
    if (this.fxc) this.fxc.clearRect(0, 0, w, h);
  };

  /* ---------- 종이 ---------- */
  Renderer.prototype.beginStroke = function (x, y, toolId, pressure, colorHex) {
    var tool = SG.toolById(toolId);
    var m = SG.paperMetrics(toolId, 0, pressure === undefined ? 0.5 : pressure);
    var rgb = hexRgb((toolId === 'crayon' && colorHex) ? colorHex : tool.color);
    var stroke = { tool: toolId, rgb: rgb, pts: [{ x: x, y: y, w: Math.max(0.8, m.width * 0.85), a: m.alpha * 0.85 }] };
    if (toolId === 'eraser') stroke.acc = 0;
    this.strokes.push(stroke);
    this.curStroke = stroke;
    this.stats.paperStrokes++;
    this.drawDot(x, y, stroke.pts[0].w, stroke.pts[0].a, toolId, rgb);
    return stroke;
  };

  Renderer.prototype.drawDot = function (x, y, width, alpha, toolId, rgb) {
    var ctx = this.ctx;
    if (toolId === 'eraser') {
      var r = Math.max(3, width * 0.5);
      ctx.save(); ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
      this._restorePaperUnder(x - r - 2, y - r - 2, (r + 2) * 2, (r + 2) * 2);
      this.stats.inkSegments++;
      return;
    }
    ctx.fillStyle = rgba(rgb, alpha);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.6, width * 0.5), 0, TAU);
    ctx.fill();
  };
  /* 지우개가 지운 자리에 원래 종이 질감을 그대로 되돌린다 (destination-over + dirty rect) */
  Renderer.prototype._restorePaperUnder = function (dx, dy, dw, dh) {
    var b = this.baked.paper, ctx = this.ctx;
    if (!b || !(dw > 0) || !(dh > 0)) return;
    var dpr = this.dpr || 1;
    var sx = Math.max(0, Math.floor(dx * dpr)), sy = Math.max(0, Math.floor(dy * dpr));
    var sw = Math.min(b.width - sx, Math.ceil(dw * dpr)), sh = Math.min(b.height - sy, Math.ceil(dh * dpr));
    if (sw <= 0 || sh <= 0) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(b, sx, sy, sw, sh, sx, sy, sw, sh);
    ctx.restore();
  };

  Renderer.prototype.inkSeg = function (x0, y0, x1, y1, width, alpha, toolId, rgb) {
    var ctx = this.ctx;
    ctx.lineCap = 'round';
    if (toolId === 'eraser') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = Math.max(4, width);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.restore();
      var pad = Math.max(4, width) + 3;
      this._restorePaperUnder(Math.min(x0, x1) - pad, Math.min(y0, y1) - pad, Math.abs(x1 - x0) + pad * 2, Math.abs(y1 - y0) + pad * 2);
      this.stats.inkSegments++;
      return;
    }
    if (toolId === 'brush') {
      /* 부드러운 꼬리(모션 페이드) 3겹: 넓은 무광 → 몸통 → 진한 심 */
      ctx.strokeStyle = rgba(rgb, alpha * 0.20);
      ctx.lineWidth = Math.max(1, width * 1.28);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = rgba(rgb, alpha * 0.55);
      ctx.lineWidth = Math.max(1, width * 1.06);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = rgba(rgb, alpha * 0.72);
      ctx.lineWidth = Math.max(0.8, width * 0.54);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    } else if (toolId === 'marker') {
      /* 사인펜: 얇은 번짐 테두리 + 진한 심 */
      ctx.strokeStyle = rgba(rgb, alpha * 0.22);
      ctx.lineWidth = Math.max(1, width * 1.22);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = rgba(rgb, alpha);
      ctx.lineWidth = Math.max(0.8, width * 0.82);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    } else if (toolId === 'crayon') {
      /* 크레파스: 성긴 왁스 결 — 반투명 몸통 + 성긴 알갱이 */
      ctx.strokeStyle = rgba(rgb, alpha * 0.72);
      ctx.lineWidth = Math.max(0.8, width);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    } else {
      ctx.strokeStyle = rgba(rgb, alpha);
      ctx.lineWidth = Math.max(0.7, width);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    this.stats.inkSegments++;
  };

  Renderer.prototype._grainAt = function (stroke, tool, nx, ny, cw, ca) {
    /* 결정적 해시 → 프레임마다 난수 없음 */
    var density = tool.grain * 0.55;
    var h = SG.hash2(Math.round(nx * 2.3), Math.round(ny * 2.9));
    if (h < density) {
      var off = (SG.hash2(Math.round(nx * 1.7) + 13, Math.round(ny * 1.3) + 7) - 0.5) * cw * 1.5;
      this.ctx.fillStyle = rgba(stroke.rgb, Math.min(1, ca * 0.78));
      this.ctx.fillRect(nx + off, ny + off * 0.4, 1.1, 1.1);
    }
    if (tool.grain >= 0.9) {
      /* 크레파스는 알갱이를 한 겹 더 */
      var h2 = SG.hash2(Math.round(nx * 3.1) + 41, Math.round(ny * 2.7) + 29);
      if (h2 < 0.5) {
        var off2 = (SG.hash2(Math.round(nx * 2.1) + 3, Math.round(ny * 3.3) + 11) - 0.5) * cw * 1.9;
        this.ctx.fillStyle = rgba(stroke.rgb, Math.min(1, ca * 0.55));
        this.ctx.fillRect(nx + off2, ny - off2 * 0.5, 1.2, 1.2);
      }
    }
  };

  Renderer.prototype.moveStroke = function (x, y, pressure, dtMs) {
    var stroke = this.curStroke;
    if (!stroke) return null;
    var tool = SG.toolById(stroke.tool);
    var p0 = stroke.pts[stroke.pts.length - 1];
    var step = SG.paperStep(p0, { x: x, y: y }, dtMs, stroke.tool, pressure);
    if (step.dist < 0.01) return step;
    var dx = step.dx, dy = step.dy;
    var w1 = step.metrics.width, a1 = step.metrics.alpha;
    var steps = Math.max(1, Math.ceil(step.dist / 3.2));
    var prevX = p0.x, prevY = p0.y, prevW = p0.w, prevA = p0.a;
    for (var i = 1; i <= steps; i++) {
      var t = i / steps;
      var nx = p0.x + dx * t, ny = p0.y + dy * t;
      var cw = prevW + (w1 - prevW) * t, ca = prevA + (a1 - prevA) * t;
      this.inkSeg(prevX, prevY, nx, ny, cw, ca, stroke.tool, stroke.rgb);
      if (tool.grain > 0.2) this._grainAt(stroke, tool, nx, ny, cw, ca);
      if (stroke.tool === 'eraser') this._eraserFlecks(stroke, nx, ny, step.dist / steps);
      prevX = nx; prevY = ny; prevW = cw; prevA = ca;
    }
    stroke.pts.push({ x: x, y: y, w: w1, a: a1 });
    return step;
  };
  /* 지우개 고무 부스러기 — 작은 분홍빛 부스러기가 톡톡 떨어진다 */
  Renderer.prototype._eraserFlecks = function (stroke, x, y, dist) {
    stroke.acc = (stroke.acc || 0) + dist;
    if (stroke.acc < 26) return;
    stroke.acc = 0;
    var now = (global.performance && global.performance.now) ? global.performance.now() : Date.now();
    var cols = ['#f0d2cc', '#f7efe2', '#e6cdc4', '#f3e4dc'];
    for (var i = 0; i < 2; i++) {
      this.crumbs.push({
        x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60,
        size: 1.6 + Math.random() * 2.2, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9,
        color: cols[i % cols.length], t0: now, dur: 620 + Math.random() * 320
      });
    }
    if (this.crumbs.length > 140) this.crumbs.splice(0, this.crumbs.length - 140);
  };

  Renderer.prototype.endStroke = function () { this.curStroke = null; return true; };

  Renderer.prototype.replayStroke = function (stroke) {
    var tool = SG.toolById(stroke.tool);
    var pts = stroke.pts;
    if (!pts.length) return;
    this.drawDot(pts[0].x, pts[0].y, pts[0].w, pts[0].a, stroke.tool, stroke.rgb);
    for (var i = 1; i < pts.length; i++) {
      var p0 = pts[i - 1], p1 = pts[i];
      var dist = Math.sqrt((p1.x - p0.x) * (p1.x - p0.x) + (p1.y - p0.y) * (p1.y - p0.y));
      var steps = Math.max(1, Math.ceil(dist / 3.2));
      var px = p0.x, py = p0.y, pw = p0.w, pa = p0.a;
      for (var k = 1; k <= steps; k++) {
        var t = k / steps;
        var nx = p0.x + (p1.x - p0.x) * t, ny = p0.y + (p1.y - p0.y) * t;
        var cw = pw + (p1.w - pw) * t, ca = pa + (p1.a - pa) * t;
        this.inkSeg(px, py, nx, ny, cw, ca, stroke.tool, stroke.rgb);
        if (tool.grain > 0.2) this._grainAt(stroke, tool, nx, ny, cw, ca);
        px = nx; py = ny; pw = cw; pa = ca;
      }
    }
  };

  Renderer.prototype.clearPaper = function () {
    this.strokes.length = 0;
    this.curStroke = null;
    this.baked.paper = null;
    this.bakeMode('paper');
    this.redrawAll();
    return true;
  };

  /* ---------- 모래 ---------- */
  Renderer.prototype.sandSpan = function () { return SG.sandSpan(this.w, this.h, this.sandTool); };
  Renderer.prototype.pebbleAt = function (x, y) {
    var m = Math.min(this.w, this.h);
    for (var i = 0; i < PEBBLE_SPOTS.length; i++) {
      var p = PEBBLE_SPOTS[i];
      var px = p[0] * this.w, py = p[1] * this.h, r = p[2] * m * 1.2;
      var dx = x - px, dy = y - py;
      if (dx * dx + dy * dy <= r * r) return { x: px, y: py, r: p[2] * m, idx: i };
    }
    return null;
  };
  Renderer.prototype._nearPebble = function (x, y, margin) {
    var m = Math.min(this.w, this.h);
    for (var i = 0; i < PEBBLE_SPOTS.length; i++) {
      var p = PEBBLE_SPOTS[i];
      var px = p[0] * this.w, py = p[1] * this.h, r = p[2] * m * (margin || 0.95);
      var dx = x - px, dy = y - py;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  };
  Renderer.prototype.drawGroove = function (op) {
    var ctx = this.ctx;
    var tool = SG.sandToolById(op.t || this.sandTool);
    if (op.scallop) {
      /* 조개 — 겹겹이 파이는 부채꼴 물결 무늬 */
      var rad = op.r || 12, a0 = op.a || 0, spread = 0.95, i;
      ctx.save(); ctx.lineCap = 'round';
      for (i = 0; i < 3; i++) {
        var rr = rad * (1 - i * 0.26);
        if (rr < 2) continue;
        ctx.strokeStyle = tool.dark; ctx.lineWidth = Math.max(1.4, tool.lw * (1 - i * 0.18));
        ctx.beginPath(); ctx.arc(op.x, op.y, rr, a0 - spread, a0 + spread); ctx.stroke();
        ctx.strokeStyle = tool.light; ctx.lineWidth = Math.max(0.9, tool.lwLight * (1 - i * 0.15));
        ctx.beginPath(); ctx.arc(op.x + 0.8, op.y + 1.1, rr, a0 - spread + 0.12, a0 + spread - 0.12); ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (op.dimple) {
      var r = op.r || 8;
      ctx.fillStyle = 'rgba(96,68,40,0.32)';
      ellipse(ctx, op.x, op.y, r * 1.15, r * 0.78); ctx.fill();
      ctx.fillStyle = 'rgba(70,48,26,0.20)';
      ellipse(ctx, op.x + r * 0.14, op.y + r * 0.10, r * 0.66, r * 0.42); ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,230,0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(op.x + 0.5, op.y + 0.9, r * 0.96, 0.25, Math.PI - 0.35); ctx.stroke();
      return;
    }
    ctx.lineCap = 'round';
    if (tool.dash && ctx.setLineDash) ctx.setLineDash(tool.dash);
    ctx.strokeStyle = tool.dark;
    ctx.lineWidth = tool.lw;
    ctx.beginPath(); ctx.moveTo(op.x1, op.y1); ctx.lineTo(op.x2, op.y2); ctx.stroke();
    ctx.strokeStyle = tool.light;
    ctx.lineWidth = tool.lwLight;
    ctx.beginPath(); ctx.moveTo(op.x1 + 0.9, op.y1 + 1.2); ctx.lineTo(op.x2 + 0.9, op.y2 + 1.2); ctx.stroke();
    if (tool.dash && ctx.setLineDash) ctx.setLineDash([]);
  };
  Renderer.prototype.beginRake = function (x, y) {
    this.rake = { x: x, y: y, span: SG.sandSpan(this.w, this.h, this.sandTool), tool: this.sandTool, acc: 0 };
    return this.rake;
  };
  Renderer.prototype.rakeTo = function (x, y, pressure, dtMs) {
    var r = this.rake;
    if (!r) return null;
    var tool = SG.sandToolById(r.tool);
    var dt = Math.max(1, dtMs || 16);
    var dx = x - r.x, dy = y - r.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var speed = dist / dt;
    var metrics = SG.sandMetrics(speed, pressure, r.tool);
    if (dist < 0.01) return { dist: 0, speed: speed, metrics: metrics, placed: 0 };
    var placed = 0;
    if (tool.scallop) {
      /* 조개: 일정 간격마다 부채꼴 물결을 찍어 나간다 */
      r.acc = (r.acc || 0) + dist;
      var stepS = Math.max(10, tool.spacing);
      var moved = Math.atan2(dy, dx) + Math.PI / 2;
      while (r.acc >= stepS) {
        r.acc -= stepS;
        var tS = 1 - r.acc / dist;
        var sx = r.x + dx * tS, sy = r.y + dy * tS;
        if (this._nearPebble(sx, sy, 0.95)) continue;
        var m2 = Math.min(this.w, this.h);
        var sop = { scallop: true, x: sx, y: sy, a: moved, r: SG.clamp(m2 * 0.036, 10, 18), t: r.tool };
        this.sandOps.push(sop);
        this.drawGroove(sop);
        this.stats.sandGrooves++;
        placed++;
      }
      if (this.sandOps.length > 6000) this.sandOps.splice(0, this.sandOps.length - 6000);
      r.x = x; r.y = y;
      return { dist: dist, speed: speed, metrics: metrics, placed: placed };
    }
    if (tool.dimple) {
      r.acc += dist;
      if (r.acc >= tool.dimpleStep) {
        r.acc = 0;
        var m = Math.min(this.w, this.h);
        if (!this._nearPebble(x, y, 0.9)) {
          var dop = { dimple: true, x: x, y: y, t: r.tool, r: SG.clamp(m * 0.022, 5.5, 11) };
          this.sandOps.push(dop);
          this.drawGroove(dop);
          this.stats.sandGrooves++;
          placed = 1;
        }
      }
      r.x = x; r.y = y;
      return { dist: dist, speed: speed, metrics: metrics, placed: placed };
    }
    var seg = SG.rakeSegment({ x: r.x, y: r.y }, { x: x, y: y }, r.span, tool.spacing);
    for (var i = 0; i < seg.teeth.length; i++) {
      var t = seg.teeth[i];
      var mx = (t.x1 + t.x2) / 2, my = (t.y1 + t.y2) / 2;
      if (this._nearPebble(mx, my, 0.95)) continue;
      var op = { x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, t: r.tool };
      this.sandOps.push(op);
      this.drawGroove(op);
      this.stats.sandGrooves++;
      placed++;
    }
    if (this.sandOps.length > 6000) this.sandOps.splice(0, this.sandOps.length - 6000);
    r.x = x; r.y = y;
    return { dist: dist, speed: speed, metrics: metrics, placed: placed };
  };
  Renderer.prototype.endRake = function () { this.rake = null; return true; };
  Renderer.prototype.resetSand = function () {
    this.sandSeed = (this.sandSeed + 37) % 9973 + 1;
    this.sandOps.length = 0;
    this.rake = null;
    this.ripples.length = 0;
    this.baked.sand = null;
    this.bakeMode('sand');
    this.redrawAll();
    return this.sandSeed;
  };
  Renderer.prototype.tapSand = function (x, y) {
    var peb = this.pebbleAt(x, y);
    if (peb) {
      this.addRipple(peb.x, peb.y, { maxR: peb.r * 3.4, dur: 680, color: '255,246,228' });
      this.stats.pebbleTaps++;
      return { pebble: peb, pitch: 820 + peb.idx * 45 };
    }
    this.addRipple(x, y, { maxR: 24, dur: 360, color: '255,246,228', alpha: 0.5 });
    return null;
  };

  /* ---------- 태핑: 살아 움직이는 책상 물건 + 망치·도끼로 와장창 부수기 ---------- */
  Renderer.prototype._deskStates = function () {
    if (!this.deskState) {
      this.deskState = {};
      for (var i = 0; i < SG.DESK_OBJECTS.length; i++) {
        var o = SG.DESK_OBJECTS[i];
        this.deskState[o.id] = { alive: true, hitT0: -9999, dir: (i % 2 ? 1 : -1), phase: i * 1.7 };
      }
    }
    return this.deskState;
  };
  Renderer.prototype.bakeDeskSprites = function () {
    if (this.deskSprites) return this.deskSprites;
    var sprites = {}, s = Math.min(this.w, this.h), dpr = this.dpr;
    var box = Math.ceil(s * 0.60);
    var defs = [
      ['ceramic', 0.22, 0.36, function (g, cx, cy) { drawObjCeramic(g, cx, cy, s * 0.98); }],
      ['hinoki', 0.50, 0.26, function (g, cx, cy) { drawObjHinoki(g, cx, cy, s * 0.090); }],
      ['bamboo', 0.79, 0.38, function (g, cx, cy) { drawObjBamboo(g, cx, cy, s * 0.92); }],
      ['leather', 0.22, 0.79, function (g, cx, cy) { drawObjLeather(g, cx, cy, s); }],
      ['glass', 0.50, 0.70, function (g, cx, cy) { drawObjGlass(g, cx, cy, s); }],
      ['pebble', 0.78, 0.80, function (g, cx, cy) { drawObjPebbles(g, cx, cy, s); }]
    ];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var c = newCanvas(Math.round(box * dpr), Math.round(box * dpr));
      var g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.save(); g.translate(box / 2, box / 2);
      d[3](g, 0, 0);
      g.restore();
      sprites[d[0]] = { canvas: c, box: box, nx: d[1], ny: d[2] };
    }
    this.deskSprites = sprites;
    return sprites;
  };
  Renderer.prototype._drawTapScene = function (g, now) {
    var sprites = this.bakeDeskSprites();
    var states = this._deskStates();
    var objs = SG.DESK_OBJECTS;
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], st = states[o.id];
      if (!st.alive) continue;
      var sp = sprites[o.id]; if (!sp) continue;
      var cx = o.cx * this.w, cy = o.cy * this.h;
      var bob = Math.sin(now / 1100 + st.phase) * 1.6 + Math.cos(now / 1700 + st.phase * 2) * 0.8;
      var rot = Math.sin(now / 1400 + st.phase) * 0.012;
      var lift = 0, kick = 0;
      var dt = now - st.hitT0;
      if (dt >= 0 && dt < 700) {
        var q = dt / 700, decay = Math.pow(1 - q, 2);
        kick = Math.sin(dt / 36) * 0.18 * decay * st.dir;
        lift = -Math.sin(Math.min(1, q * 2.2) * Math.PI) * 7 * decay;
      }
      g.save();
      g.translate(cx, cy + bob + lift);
      g.rotate(rot + kick);
      g.drawImage(sp.canvas, -sp.box / 2, -sp.box / 2, sp.box, sp.box);
      g.restore();
    }
  };
  Renderer.prototype._redrawTap = function (now) {
    if (this.mode !== 'tap' || !this.w) return;
    var ctx = this.ctx, w = this.w, h = this.h;
    this._now = now;
    ctx.clearRect(0, 0, w, h);
    var b = this.baked.tap;
    if (b) ctx.drawImage(b, 0, 0, w, h);
    this._drawTapScene(ctx, now || 0);
  };
  Renderer.prototype.tapTick = function (now) {
    if (this.mode !== 'tap' || !this.w) return;
    this._redrawTap(now || 0);
  };
  Renderer.prototype._spawnShards = function (obj, x, y, tool) {
    var palettes = {
      ceramic: ['#fffdf8', '#f0e9dc', '#c7bcaa', '#9fb7c4'], glass: ['#eaf6fc', '#b7dcee', '#8fc3dc', '#ffffff'],
      wood: ['#f4e2b8', '#dfc592', '#c2a26a', '#9a7248'], bamboo: ['#ddd097', '#bdb57e', '#848a56', '#f0e8c0'],
      leather: ['#84522f', '#6a3f23', '#45261a', '#a55b42'], stone: ['#d9d2c6', '#a79e90', '#8c8272', '#f0e8da']
    };
    var cols = palettes[obj.material] || palettes.wood;
    var s = Math.min(this.w, this.h);
    var n = (obj.material === 'glass' || obj.material === 'ceramic') ? 22 : (obj.material === 'leather' ? 10 : 16);
    if (tool === 'axe') n += 4;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.9;
      var sp = 80 + Math.random() * (tool === 'axe' ? 320 : 260);
      this.shards.push({
        x: x + (Math.random() - 0.5) * s * 0.07, y: y + (Math.random() - 0.5) * s * 0.05,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 15,
        size: Math.max(5, s * 0.018) * (0.55 + Math.random() * 1.25), color: cols[i % cols.length],
        shape: i % 3, t0: this._now, dur: 760 + Math.random() * 520
      });
    }
    if (this.shards.length > 100) this.shards.splice(0, this.shards.length - 100);
  };
  Renderer.prototype._addDust = function (x, y, obj, tool) {
    var s = Math.min(this.w, this.h);
    var n = tool === 'axe' ? 9 : 6;
    var col = obj.material === 'wood' || obj.material === 'bamboo' || obj.material === 'leather' ? '214,186,150' : '235,238,240';
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, dist = 8 + Math.random() * s * 0.06;
      this.dust.push({ x: x + Math.cos(a) * dist * 0.5, y: y + Math.sin(a) * dist * 0.4, vx: Math.cos(a) * (30 + Math.random() * 70), vy: Math.sin(a) * (20 + Math.random() * 50) - 30, r: s * (0.012 + Math.random() * 0.022), color: col, t0: this._now, dur: 520 + Math.random() * 320 });
    }
    if (this.dust.length > 40) this.dust.splice(0, this.dust.length - 40);
  };
  Renderer.prototype._drawTapFx = function (now) {
    var f = this.fxc, i;
    for (i = 0; i < this.dust.length; i++) {
      var du = this.dust[i], qd = (now - du.t0) / du.dur;
      if (qd < 0 || qd >= 1) continue;
      var tt = (now - du.t0) / 1000;
      var dx = du.x + du.vx * tt, dy = du.y + du.vy * tt;
      f.fillStyle = 'rgba(' + du.color + ',' + (0.34 * (1 - qd)).toFixed(3) + ')';
      f.beginPath(); f.arc(dx, dy, du.r * (1 + qd * 1.7), 0, TAU); f.fill();
    }
    for (i = 0; i < this.shards.length; i++) {
      var sh = this.shards[i], q = (now - sh.t0) / sh.dur;
      if (q < 0 || q >= 1) continue;
      var ts = (now - sh.t0) / 1000;
      var sx = sh.x + sh.vx * ts, sy = sh.y + sh.vy * ts + 620 * ts * ts;
      var rot = sh.rot + sh.vr * ts, sz = sh.size;
      f.save(); f.translate(sx, sy); f.rotate(rot);
      f.globalAlpha = q > 0.72 ? Math.max(0, (1 - q) / 0.28) : 1;
      f.fillStyle = sh.color;
      if (sh.shape === 0) { f.beginPath(); f.moveTo(0, -sz); f.lineTo(sz * 0.86, sz * 0.62); f.lineTo(-sz * 0.7, sz * 0.52); f.closePath(); f.fill(); }
      else if (sh.shape === 1) { f.fillRect(-sz * 0.6, -sz * 0.4, sz * 1.2, sz * 0.8); }
      else { f.beginPath(); f.moveTo(-sz * 0.8, 0); f.lineTo(0, -sz * 0.72); f.lineTo(sz * 0.86, sz * 0.22); f.lineTo(sz * 0.1, sz * 0.7); f.closePath(); f.fill(); }
      f.fillStyle = 'rgba(255,255,255,0.35)'; f.fillRect(-sz * 0.4, -sz * 0.4, sz * 0.5, sz * 0.22);
      f.restore(); f.globalAlpha = 1;
    }
    var keptS = [], keptD = [];
    for (i = 0; i < this.shards.length; i++) if (now < this.shards[i].t0 + this.shards[i].dur) keptS.push(this.shards[i]);
    for (i = 0; i < this.dust.length; i++) if (now < this.dust[i].t0 + this.dust[i].dur) keptD.push(this.dust[i]);
    this.shards = keptS; this.dust = keptD;
  };
  Renderer.prototype.tapDesk = function (x, y, now, tool) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var nx = x / this.w, ny = y / this.h;
    var obj = SG.pickDesk(nx, ny);
    var info = SG.tapPitch(obj ? obj.id : null, SG.hash2(Math.round(x), Math.round(y)));
    var pan = SG.panFromX(x, this.w);
    var tt = tool || this.tapTool || 'hand';
    var states = this._deskStates();
    this.stats.deskTaps++;
    if (obj) {
      var st = states[obj.id];
      if (tt === 'hand') {
        if (st.alive) {
          st.hitT0 = this._now; st.dir = (st.dir === 1 ? -1 : 1);
          this.addRipple(x, y, { maxR: 46, dur: 640, color: '255,240,214' });
          this._redrawTap(this._now);
        }
        return { obj: obj, kind: info.kind, pitch: info.pitch, pan: pan, tool: 'hand', broken: !st.alive, alive: st.alive, shatter: false };
      }
      if (!st.alive) {
        this.addRipple(x, y, { maxR: 26, dur: 380, color: '255,240,214', alpha: 0.5 });
        return { obj: obj, kind: 'empty', pitch: 190, pan: pan, tool: tt, broken: true, alive: false, shatter: false };
      }
      /* 망치/도끼: 와장창! 부서진다 */
      st.alive = false; st.hitT0 = this._now;
      this._spawnShards(obj, x, y, tt);
      this._addDust(x, y, obj, tt);
      this.addPopText(x, y - 26, obj.breakWord || '와장창!', '#ffe2b8', tt === 'axe' ? 27 : 24);
      this.addRipple(x, y, { maxR: Math.min(this.w, this.h) * 0.22 + 30, dur: 460, color: '255,236,200', alpha: 0.85 });
      this.addSparkles(x, y, 12, obj.spark || ['#fff3da', '#e8c89a', '#b98a5c']);
      this.stats.deskBreaks++;
      this._redrawTap(this._now);
      return { obj: obj, kind: info.kind, pitch: info.pitch, pan: pan, tool: tt, material: obj.material || 'wood', broken: true, alive: false, shatter: true, bump: true };
    }
    if (tt === 'hand') {
      this.addRipple(x, y, { maxR: 30, dur: 480, color: '255,240,214' });
      return { obj: null, kind: info.kind, pitch: info.pitch, pan: pan, tool: 'hand', shatter: false };
    }
    this.addRipple(x, y, { maxR: 44, dur: 420, color: '255,228,190', alpha: 0.75 });
    this.addSparkles(x, y, 4, ['#ffe9c8', '#e8c89a', '#fff3da']);
    this.addPopText(x, y - 20, tt === 'axe' ? '쾅!' : '쿵!', '#ffe2b8', 18);
    return { obj: null, kind: 'desk', pitch: tt === 'axe' ? 120 : 190, pan: pan, tool: tt, shatter: false, miss: true, bump: true };
  };
  Renderer.prototype.resetDesk = function () {
    var states = this._deskStates();
    for (var k in states) if (Object.prototype.hasOwnProperty.call(states, k)) { states[k].alive = true; states[k].hitT0 = -9999; }
    this.shards.length = 0; this.dust.length = 0; this.pops.length = 0; this.ripples.length = 0;
    this._redrawTap(this._now || 0);
    return true;
  };
  Renderer.prototype.deskInfo = function () {
    var states = this._deskStates(), alive = 0;
    for (var k in states) if (Object.prototype.hasOwnProperty.call(states, k) && states[k].alive) alive++;
    return { tool: this.tapTool, alive: alive, total: SG.DESK_OBJECTS.length };
  };

  /* ---------- 빗소리(창가) ---------- */
  Renderer.prototype.initDrops = function () {
    this.drops = [];
    var rnd = mulberry32(909);
    var count = Math.round(Math.min(90, Math.max(40, this.w / 5)));
    for (var i = 0; i < count; i++) {
      this.drops.push({
        x: rnd() * (this.w + 60) - 30, y: rnd() * this.h,
        len: 12 + rnd() * 24, sp: 360 + rnd() * 420, drift: -34 - rnd() * 26,
        a: 0.08 + rnd() * 0.18, w: 1 + rnd() * 0.9
      });
    }
  };
  Renderer.prototype.tapRain = function (x, y) {
    this.addRipple(x, y, { maxR: 34, dur: 760, color: '214,232,248', alpha: 0.85 });
    this.addRipple(x, y, { maxR: 16, dur: 520, color: '214,232,248', alpha: 0.6, delay: 110 });
    this.stats.windowTaps++;
    return { pan: SG.panFromX(x, this.w) };
  };

  /* ---------- 은은한 먼지 알갱이 (활동 중에만, 아주 적게) ---------- */
  Renderer.prototype.initMotes = function () {
    var rnd = mulberry32(404);
    this.motes = [];
    for (var i = 0; i < 10; i++) {
      this.motes.push({
        x: rnd() * this.w, y: rnd() * this.h, r: 0.9 + rnd() * 1.5,
        vx: (rnd() - 0.5) * 10, vy: -3 - rnd() * 7, a: 0.20 + rnd() * 0.28, ph: rnd() * TAU
      });
    }
  };
  Renderer.prototype._drawMotes = function (now, dt) {
    var f = this.fxc, w = this.w, h = this.h;
    if (!this.motes.length) this.initMotes();
    dt = Math.min(0.08, Math.max(0, dt || 0.016));
    for (var i = 0; i < this.motes.length; i++) {
      var mt = this.motes[i];
      mt.x += (mt.vx + Math.sin(now / 900 + mt.ph) * 6) * dt;
      mt.y += mt.vy * dt;
      if (mt.y < -6) { mt.y = h + 4; mt.x = (mt.x * 1.7 + 53) % w; }
      if (mt.x < -6) mt.x = w + 4; else if (mt.x > w + 6) mt.x = -4;
      var tw = 0.65 + 0.35 * Math.sin(now / 620 + mt.ph);
      f.fillStyle = 'rgba(255,246,228,' + (mt.a * tw * 0.22).toFixed(3) + ')';
      f.beginPath(); f.arc(mt.x, mt.y, mt.r * 2.4, 0, TAU); f.fill();
      f.fillStyle = 'rgba(255,246,228,' + (mt.a * tw).toFixed(3) + ')';
      f.beginPath(); f.arc(mt.x, mt.y, mt.r, 0, TAU); f.fill();
    }
  };

  Renderer.prototype.addRipple = function (x, y, opt) {
    opt = opt || {};
    this.ripples.push({
      x: x, y: y, t0: (this._now || 0) + (opt.delay || 0),
      dur: opt.dur || 600, maxR: opt.maxR || 40,
      color: opt.color || '255,240,214', alpha: opt.alpha === undefined ? 0.8 : opt.alpha
    });
    if (this.ripples.length > 24) this.ripples.shift();
    return this.ripples[this.ripples.length - 1];
  };

  /* ---------- 장난 모드 (반짝이·퍼프·팝 텍스트) ---------- */
  Renderer.prototype.addPopText = function (x, y, text, color, size) {
    this.pops.push({ x: x, y: y, text: text, color: color || '#e2634a', size: size || 20, t0: this._now || 0, dur: 950 });
    if (this.pops.length > 8) this.pops.shift();
  };
  Renderer.prototype.addSparkles = function (x, y, n, palette) {
    var pals = palette || ['#e2634a', '#e8a33d', '#5d9c74', '#5b8fc7', '#c98ac9', '#f2d16b'];
    var t0 = this._now || 0;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, sp = 60 + Math.random() * 180;
      this.sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t0: t0, dur: 520 + Math.random() * 380, color: pals[i % pals.length], size: 4 + Math.random() * 4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9 });
    }
    if (this.sparks.length > 90) this.sparks.splice(0, this.sparks.length - 90);
  };
  Renderer.prototype.addPuff = function (x, y) {
    this.puffs.push({ x: x, y: y, t0: this._now || 0, dur: 900 });
    if (this.puffs.length > 5) this.puffs.shift();
  };
  /* 장난 한 번 터뜨리기 — 시각 효과 생성 + 소리에 넘길 파라미터 반환 */
  Renderer.prototype.prank = function (kind, x, y, now) {
    kind = SG.prankById(kind).id;
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var rnd = SG.hash2(Math.round(x * 3 + 11), Math.round(y * 5 + 7));
    var pan = SG.panFromX(x, this.w);
    var tool = SG.prankById(kind);
    this.stats.pranks++;
    if (kind === 'fart') {
      this.addPuff(x, y);
      this.addRipple(x, y, { maxR: 46, dur: 620, color: '186,206,138', alpha: 0.7 });
      this.addPopText(x, y - 26, tool.pop, tool.color, 18);
      return { kind: kind, pitch: 86 + rnd * 96, pan: pan };
    }
    if (kind === 'duck') {
      this.addRipple(x, y, { maxR: 70, dur: 560, color: '245,200,96', alpha: 0.9 });
      this.addRipple(x, y, { maxR: 42, dur: 520, color: '255,236,170', alpha: 0.8, delay: 120 });
      this.addSparkles(x, y, 7, ['#f2d16b', '#e8a33d', '#fff3da']);
      this.addPopText(x, y - 28, tool.pop, tool.color, 24);
      return { kind: kind, pitch: 300 + rnd * 100, pan: pan };
    }
    if (kind === 'feather') {
      this.addSparkles(x, y, 3, ['#f2d16b', '#c98ac9', '#fff3da', '#e88f9a']);
      return { kind: 'tickle', pitch: 780 + rnd * 620, pan: pan, pop: rnd < 0.2 };
    }
    if (kind === 'confetti') {
      this.addRipple(x, y, { maxR: 60, dur: 520, color: '160,214,180', alpha: 0.85 });
      this.addSparkles(x, y, 12);
      this.addPopText(x, y - 28, tool.pop, tool.color, 24);
      return { kind: kind, pan: pan, x: x, y: y };
    }
    if (kind === 'punch') {
      /* 때리기(쿠션·샌드백): 퍽! 팡! + 만화 충격 별 + 흔들림 */
      this.impacts.push({ kind: 'punch', x: x, y: y, t0: this._now, dur: 520, rnd: rnd });
      this.addRipple(x, y, { maxR: 84, dur: 460, color: '255,150,110', alpha: 0.95 });
      this.addRipple(x, y, { maxR: 50, dur: 400, color: '255,226,170', alpha: 0.85, delay: 70 });
      this.addSparkles(x, y, 10, ['#ffd257', '#ff8a4a', '#fff3da']);
      this.addPopText(x, y - 30, tool.pop, tool.color, 28);
      return { kind: 'punch', pitch: 96 + rnd * 70, pan: pan };
    }
    if (kind === 'tear') {
      /* 종이 찢기: 찌이익! + 날아가는 종이 조각 */
      this.impacts.push({ kind: 'tear', x: x, y: y, t0: this._now, dur: 620, rnd: rnd });
      this.addSparkles(x, y, 8, ['#ffffff', '#f3ede0', '#dfe7ef']);
      this.addPopText(x, y - 26, tool.pop, tool.color, 24);
      return { kind: 'tear', pitch: 1000 + rnd * 500, pan: pan };
    }
    if (kind === 'glass') {
      /* 유리 깨기: 와장창! + 반짝이는 유리 파편 */
      for (var gi = 0; gi < 16; gi++) {
        var ga = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.9, gs = 110 + Math.random() * 300;
        this.shards.push({ x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 20, vx: Math.cos(ga) * gs, vy: Math.sin(ga) * gs - 80, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16, size: 6 + Math.random() * 8, color: ['#eaf6fc', '#b7dcee', '#8fc3dc', '#ffffff'][gi % 4], shape: gi % 3, t0: this._now, dur: 760 + Math.random() * 420 });
      }
      if (this.shards.length > 100) this.shards.splice(0, this.shards.length - 100);
      this.addRipple(x, y, { maxR: 66, dur: 460, color: '200,236,250', alpha: 0.9 });
      this.addSparkles(x, y, 16, ['#ffffff', '#bfe8ff', '#8fd0ee', '#fff3c8']);
      this.addPopText(x, y - 28, tool.pop, tool.color, 26);
      return { kind: 'glass', pitch: 1500 + rnd * 400, pan: pan };
    }
    if (kind === 'stamp') {
      /* 도장 쾅!: 빨간 잉크 도장 자국 + 나무 쿵 */
      var sz = Math.min(this.w, this.h) * 0.13;
      this.stampMarks.push({ x: x, y: y, t0: this._now, dur: 2600, size: sz, rot: (rnd - 0.5) * 0.5 });
      if (this.stampMarks.length > 6) this.stampMarks.shift();
      this.addRipple(x, y, { maxR: sz * 2.6, dur: 480, color: '230,120,110', alpha: 0.9 });
      this.addPopText(x, y - sz * 1.4, tool.pop, tool.color, 28);
      this.addSparkles(x, y, 6, ['#ffd9c8', '#ff9a8a', '#fff3da']);
      return { kind: 'stamp', pitch: 150 + rnd * 40, pan: pan };
    }
    if (kind === 'whistle') {
      /* 호루라기: 삐-익! + 음표 */
      this.impacts.push({ kind: 'whistle', x: x, y: y, t0: this._now, dur: 700, rnd: rnd });
      this.addRipple(x, y, { maxR: 76, dur: 520, color: '160,230,190', alpha: 0.85 });
      this.addSparkles(x, y, 7, ['#b9f0c8', '#fff3c8', '#ffffff', '#8fd0c0']);
      this.addPopText(x, y - 30, tool.pop, tool.color, 26);
      return { kind: 'whistle', pitch: 2000 + rnd * 400, pan: pan };
    }
    if (kind === 'bubblewrap') {
      /* 뽁뽁 연타: 공기 방울이 톡톡톡 */
      this.impacts.push({ kind: 'bubblewrap', x: x, y: y, t0: this._now, dur: 620, rnd: rnd });
      this.addRipple(x, y, { maxR: 48, dur: 420, color: '190,220,250', alpha: 0.8 });
      this.addSparkles(x, y, 8, ['#dff0ff', '#9fd0f0', '#ffffff', '#fff3c8']);
      this.addPopText(x, y - 26, tool.pop, tool.color, 24);
      return { kind: 'bubblewrap', pitch: 560 + rnd * 260, pan: pan };
    }
    this.addRipple(x, y, { maxR: 54, dur: 620, color: '150,196,236', alpha: 0.85 });
    this.addSparkles(x, y, 10, ['#5b8fc7', '#f2d16b', '#fff3da', '#c98ac9']);
    this.addPopText(x, y - 28, tool.pop, tool.color, 24);
    return { kind: kind, pitch: 200 + rnd * 110, pan: pan };
  };
  /* ---------- 초콜릿 먹기 ---------- */
  Renderer.prototype._drawChocoSquare = function (g, L, c, r, sq, f) {
    if (sq.state === 'eaten') return;
    var gap = Math.max(2.2, L.bw * 0.011);
    var x = L.x0 + c * L.cw + gap / 2, y = L.y0 + r * L.chh + gap / 2;
    var w = L.cw - gap, h = L.chh - gap;
    var cx = x + w / 2, cy = y + h / 2;
    var idx = r * L.cols + c;
    var snapped = sq.state === 'snapped';
    g.save();
    if (snapped) {
      g.translate(cx + L.bw * 0.012, cy + L.bh * 0.028);
      g.rotate(0.035);
      g.translate(-cx, -cy);
      g.fillStyle = 'rgba(40,24,12,0.30)';
      roundRectPath(g, x + gap * 1.4, y + gap * 2.4, w, h, 6); g.fill();
    }
    var holes = snapped ? biteHoles(sq.bites, cx, cy, w, h) : null;
    var rad = Math.max(4, L.bw * 0.022);
    var grad = g.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, f.top); grad.addColorStop(0.5, f.mid); grad.addColorStop(1, f.deep);
    g.fillStyle = grad;
    chocoSquarePath(g, x, y, w, h, rad, holes);
    g.fill();
    /* 윗면 광택·베벨·표면 디테일 (조각 안쪽에만) */
    g.save();
    chocoSquarePath(g, x, y, w, h, rad, holes);
    g.clip();
    g.fillStyle = 'rgba(255,240,220,' + (0.10 + f.sheen * 0.35).toFixed(2) + ')';
    roundRectPath(g, x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.15, 4); g.fill();
    g.strokeStyle = 'rgba(255,244,226,' + (0.18 + f.sheen * 0.55).toFixed(2) + ')'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x + 4, y + h * 0.72); g.lineTo(x + 4, y + 5); g.lineTo(x + w * 0.72, y + 5); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(x + w - 4, y + h * 0.3); g.lineTo(x + w - 4, y + h - 4); g.lineTo(x + w * 0.3, y + h - 4); g.stroke();
    var sd = (idx + 1) * 37 + this.choco.seed * 13;
    var i, hx, hy;
    /* 미세 그레인 */
    for (i = 0; i < 10; i++) {
      hx = x + w * (0.08 + 0.84 * SG.hash2(sd + i, 7)); hy = y + h * (0.10 + 0.80 * SG.hash2(sd + i, 19));
      g.fillStyle = 'rgba(255,236,214,0.10)'; g.fillRect(hx, hy, 1.3, 1.3);
    }
    /* 플레이버 플렉 (딸기·말차 등) */
    if (f.fleckA > 0.35) {
      for (i = 0; i < 9; i++) {
        hx = x + w * (0.10 + 0.80 * SG.hash2(sd + i * 3 + 101, 11)); hy = y + h * (0.10 + 0.80 * SG.hash2(sd + i * 3 + 57, 23));
        g.fillStyle = f.fleck; g.globalAlpha = f.fleckA * (0.5 + 0.5 * SG.hash2(sd + i, 31));
        g.fillRect(hx, hy, 2.6, 2.0);
      }
      g.globalAlpha = 1;
    }
    /* 아몬드 조각 */
    if (f.almond) {
      for (i = 0; i < 3; i++) {
        var ax = x + w * (0.24 + 0.52 * SG.hash2(sd + i * 5 + 3, 41));
        var ay = y + h * (0.24 + 0.52 * SG.hash2(sd + i * 5 + 9, 43));
        var arx = w * 0.115, ary = h * 0.062;
        var ag = g.createRadialGradient(ax - arx * 0.3, ay - ary * 0.4, 0.5, ax, ay, arx);
        ag.addColorStop(0, '#fdf3de'); ag.addColorStop(0.6, '#ecd7ae'); ag.addColorStop(1, '#c9a979');
        g.fillStyle = ag; ellipse(g, ax, ay, arx, ary); g.fill();
        g.strokeStyle = 'rgba(120,88,48,0.40)'; g.lineWidth = 1; ellipse(g, ax, ay, arx, ary); g.stroke();
      }
    }
    /* 크런치: 톡톡 튀어나온 팝라이스 알갱이 */
    if (f.bumps) {
      for (i = 0; i < 12; i++) {
        var bx = x + w * (0.12 + 0.76 * SG.hash2(sd + i * 7 + 201, 61));
        var by = y + h * (0.14 + 0.72 * SG.hash2(sd + i * 7 + 109, 67));
        var br2 = Math.max(2.2, w * (0.045 + 0.03 * SG.hash2(sd + i, 71)));
        g.fillStyle = 'rgba(70,40,20,0.30)'; ellipse(g, bx + 0.8, by + 1.4, br2, br2 * 0.72); g.fill();
        var bgr = g.createRadialGradient(bx - br2 * 0.3, by - br2 * 0.4, 0.5, bx, by, br2);
        bgr.addColorStop(0, '#fff0c8'); bgr.addColorStop(0.6, '#e8c388'); bgr.addColorStop(1, '#b98a52');
        g.fillStyle = bgr; ellipse(g, bx, by, br2, br2 * 0.72); g.fill();
      }
    }
    /* 쿠앤크: 검거멓게 박힌 쿠키 조각 */
    if (f.cookie) {
      for (i = 0; i < 9; i++) {
        var cx2 = x + w * (0.12 + 0.76 * SG.hash2(sd + i * 5 + 301, 73));
        var cy2 = y + h * (0.14 + 0.72 * SG.hash2(sd + i * 5 + 157, 79));
        var cr2 = Math.max(2.4, w * (0.05 + 0.045 * SG.hash2(sd + i, 83)));
        g.fillStyle = 'rgba(32,22,16,0.88)';
        g.beginPath();
        g.moveTo(cx2 - cr2, cy2 - cr2 * 0.2); g.lineTo(cx2 - cr2 * 0.3, cy2 - cr2 * 0.9); g.lineTo(cx2 + cr2 * 0.8, cy2 - cr2 * 0.5); g.lineTo(cx2 + cr2, cy2 + cr2 * 0.4); g.lineTo(cx2 + cr2 * 0.1, cy2 + cr2 * 0.85); g.lineTo(cx2 - cr2 * 0.85, cy2 + cr2 * 0.5); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,235,210,0.20)'; g.fillRect(cx2 - cr2 * 0.5, cy2 - cr2 * 0.45, cr2 * 0.5, cr2 * 0.28);
      }
    }
    /* 물린 자리 안쪽: 녹아 번들거리는 진한 초콜릿 베벨 */
    if (snapped && holes && holes.length) {
      g.strokeStyle = f.deep; g.lineWidth = Math.max(2.6, w * 0.03);
      chocoSquarePath(g, x, y, w, h, rad, holes); g.stroke();
      g.strokeStyle = 'rgba(255,226,196,0.42)'; g.lineWidth = 1.4;
      for (i = 0; i < holes.length; i++) {
        var hb = holes[i];
        g.beginPath(); g.arc(hb.x, hb.y, Math.max(1.6, hb.r * 0.84), 0.22, Math.PI - 0.5); g.stroke();
      }
    }
    g.restore();
    /* 윤곽 테두리 (물린 자리까지 옅게) */
    g.strokeStyle = 'rgba(255,232,204,0.22)'; g.lineWidth = 1.2;
    chocoSquarePath(g, x, y, w, h, rad, holes); g.stroke();
    g.restore();
  };

  Renderer.prototype._drawChocoFoil = function (g, L, peel) {
    var yT = L.y0 - 9, yB = L.y0 + L.bh + 9;
    if (peel >= 1) {
      /* 다 벗긴 포일: 오른쪽에 구겨서 모아둔 한 줌 */
      var sx = L.x0 + L.bw - 12, ex = L.x0 + L.bw + 16;
      g.fillStyle = 'rgba(50,36,22,0.24)';
      roundRectPath(g, sx + 3, yT + 4, ex - sx, yB - yT, 6); g.fill();
      var fg = g.createLinearGradient(sx, yT, ex, yB);
      fg.addColorStop(0, '#f4f5f8'); fg.addColorStop(0.35, '#b9c0ca'); fg.addColorStop(0.65, '#e9ebef'); fg.addColorStop(1, '#9aa2ae');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(sx, yT + 3);
      for (var j = 0; j < 10; j++) g.lineTo((j % 2 ? sx + 5 : sx - 1), yT + (yB - yT) * ((j + 0.5) / 10));
      g.lineTo(sx, yB); g.lineTo(ex, yB); g.lineTo(ex, yT); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 1.2;
      for (var q = 0; q < 5; q++) { var qy = yT + (yB - yT) * ((q + 0.5) / 5); g.beginPath(); g.moveTo(sx + 3, qy); g.lineTo(ex - 3, qy - 4); g.stroke(); }
      g.strokeStyle = 'rgba(80,88,102,0.30)'; g.lineWidth = 1.2;
      for (var q2 = 0; q2 < 4; q2++) { var qy2 = yT + (yB - yT) * ((q2 + 0.7) / 4.4); g.beginPath(); g.moveTo(sx + 4, qy2); g.lineTo(ex - 4, qy2 + 3); g.stroke(); }
      return;
    }
    var fl = SG.chocoFoilLeft(L, peel);
    var x1 = L.x0 + L.bw + 12, h = yB - yT;
    g.fillStyle = 'rgba(50,36,22,0.22)';
    roundRectPath(g, fl + 3, yT + 4, x1 - fl, h, 4); g.fill();
    /* 지그재그로 찢긴 왼쪽 경계 */
    g.beginPath();
    var teeth = 9, step = h / teeth;
    g.moveTo(fl, yT);
    for (var i = 0; i < teeth; i++) {
      var yy = yT + i * step;
      g.lineTo(fl + ((i % 2 === 0) ? 7 : -5), yy + step * 0.5);
      g.lineTo(fl + ((i % 2 === 0) ? 5 : -3), yy + step);
    }
    g.lineTo(x1, yB); g.lineTo(x1, yT); g.closePath();
    var mg = g.createLinearGradient(fl, yT, x1, yB);
    mg.addColorStop(0, '#eceef2'); mg.addColorStop(0.16, '#bfc5cf'); mg.addColorStop(0.30, '#f7f8fa');
    mg.addColorStop(0.46, '#a8afba'); mg.addColorStop(0.60, '#e4e7ec'); mg.addColorStop(0.76, '#b3bac5'); mg.addColorStop(1, '#dfe2e8');
    g.fillStyle = mg; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2;
    for (var k = 0; k < 9; k++) {
      var kx = fl + (x1 - fl) * ((k + 0.5) / 9);
      g.beginPath(); g.moveTo(kx - 8, yT + 2); g.lineTo(kx + 10, yB - 2); g.stroke();
    }
    g.strokeStyle = 'rgba(70,78,92,0.28)'; g.lineWidth = 1.4;
    for (var k2 = 0; k2 < 7; k2++) {
      var kx2 = fl + (x1 - fl) * ((k2 + 0.3) / 7);
      g.beginPath(); g.moveTo(kx2 + 9, yT + 2); g.lineTo(kx2 - 7, yB - 2); g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (var t = 0; t < 20; t++) {
      var tx = fl + (x1 - fl) * (t / 20);
      g.fillRect(tx, yT, Math.max(1, (x1 - fl) / 40), 2.2);
      g.fillRect(tx, yB - 2.2, Math.max(1, (x1 - fl) / 40), 2.2);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.70)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(fl + 6, yT + 3); g.lineTo(fl + 6, yB - 3); g.stroke();
  };

  Renderer.prototype._drawChocoBar = function (g) {
    var L = SG.chocoLayout(this.w, this.h);
    var ch = this.choco, f = SG.chocoFlavorById(ch.flavor);
    g.fillStyle = 'rgba(60,40,22,0.26)';
    roundRectPath(g, L.x0 + 4, L.y0 + 8, L.bw, L.bh, 12); g.fill();
    g.fillStyle = f.deep;
    roundRectPath(g, L.x0 - 1, L.y0 - 1, L.bw + 2, L.bh + 2, 9); g.fill();
    g.strokeStyle = 'rgba(255,240,220,0.10)'; g.lineWidth = 1.2;
    roundRectPath(g, L.x0 - 1, L.y0 - 1, L.bw + 2, L.bh + 2, 9); g.stroke();
    /* 접시 위에 흩어진 바삭 부스러기 */
    if (ch.bites > 0 || ch.snapped > 0) {
      var csd = ch.seed * 31 + ch.bites * 7 + ch.snapped;
      var nC = Math.min(28, ch.bites * 2 + ch.snapped * 3);
      for (var kc = 0; kc < nC; kc++) {
        var r1 = SG.hash2(csd + kc * 7 + 1, 91), r2 = SG.hash2(csd + kc * 7 + 5, 97), r3 = SG.hash2(csd + kc * 3 + 11, 101);
        var px, py;
        if (r3 < 0.62) { px = L.x0 - 10 + (L.bw + 20) * r1; py = L.y0 + L.bh + 7 + 22 * r2; }
        else if (r3 < 0.81) { px = L.x0 - 9 - 15 * r2; py = L.y0 + L.bh * r1; }
        else { px = L.x0 + L.bw + 9 + 15 * r2; py = L.y0 + L.bh * r1; }
        g.save(); g.translate(px, py); g.rotate(r1 * 6);
        g.fillStyle = f.crumb[kc % f.crumb.length]; g.fillRect(-1.8, -1.3, 3.4 + r2 * 2.2, 2.6);
        g.fillStyle = 'rgba(255,244,224,0.30)'; g.fillRect(-1.8, -1.3, 1.6, 1.0);
        g.restore();
      }
    }
    for (var r = 0; r < L.rows; r++) {
      for (var c = 0; c < L.cols; c++) {
        this._drawChocoSquare(g, L, c, r, ch.squares[r * L.cols + c], f);
      }
    }
    this._drawChocoFoil(g, L, ch.peel);
  };

  Renderer.prototype.redrawChoco = function () {
    if (this.mode !== 'choco' || !this.w) return;
    this.redrawAll();
  };
  Renderer.prototype.setChocoFlavor = function (id) {
    var f = SG.chocoFlavorById(id);
    this.choco = SG.newChocoBar(f.id, this.choco.seed + 1);
    this.crumbs.length = 0;
    if (this.mode === 'choco') this.redrawChoco();
    return f.id;
  };
  Renderer.prototype.resetChoco = function () {
    this.choco = SG.newChocoBar(this.choco.flavor, this.choco.seed + 7);
    this.crumbs.length = 0;
    this.ripples.length = 0;
    if (this.mode === 'choco') this.redrawChoco();
    return this.choco;
  };
  Renderer.prototype.chocoInfo = function () {
    var ch = this.choco, intact = 0, snappedLeft = 0;
    for (var i = 0; i < ch.squares.length; i++) {
      if (ch.squares[i].state === 'intact') intact++;
      else if (ch.squares[i].state === 'snapped') snappedLeft++;
    }
    return { flavor: ch.flavor, peel: ch.peel, bites: ch.bites, eaten: ch.eaten, snapped: ch.snapped, intact: intact, snappedLeft: snappedLeft };
  };
  Renderer.prototype.addCrumbs = function (x, y, n, palette, power) {
    var t0 = this._now || 0;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
      var sp = (60 + Math.random() * 150) * (power || 1);
      this.crumbs.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: 1.6 + Math.random() * 2.8, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10, color: palette[i % palette.length], t0: t0, dur: 750 + Math.random() * 500 });
    }
    if (this.crumbs.length > 140) this.crumbs.splice(0, this.crumbs.length - 140);
  };
  Renderer.prototype.peekChocoAt = function (x, y) {
    var L = SG.chocoLayout(this.w, this.h), ch = this.choco;
    return { layout: L, foil: SG.chocoFoilHit(L, ch.peel, x, y), cell: SG.chocoCellAt(L, x, y) };
  };
  Renderer.prototype.peelFoilStep = function (x) {
    var L = SG.chocoLayout(this.w, this.h), ch = this.choco;
    var start = L.x0 + L.bw * 0.5;
    var target = SG.clamp((x - start + 8) / (L.bw * 0.5), 0, 1);
    if (target > ch.peel + 0.0001) {
      var before = ch.peel; ch.peel = target; this.redrawChoco();
      return { changed: true, peel: ch.peel, delta: ch.peel - before, done: ch.peel >= 1, pan: SG.panFromX(x, this.w) };
    }
    return { changed: false, peel: ch.peel, delta: 0, done: ch.peel >= 1, pan: SG.panFromX(x, this.w) };
  };
  Renderer.prototype.peelFoilTap = function (x) {
    var ch = this.choco, before = ch.peel;
    ch.peel = Math.min(1, ch.peel + 0.14);
    this.redrawChoco();
    return { changed: ch.peel > before, peel: ch.peel, delta: ch.peel - before, done: ch.peel >= 1, pan: SG.panFromX(x, this.w) };
  };
  Renderer.prototype.snapChoco = function (cell) {
    var ch = this.choco, sq = ch.squares[cell.idx];
    if (!SG.chocoExposed(ch.peel, cell.c)) return { ok: false, reason: 'covered' };
    if (sq.state !== 'intact') return { ok: false, reason: 'already' };
    var f = SG.chocoFlavorById(ch.flavor);
    sq.state = 'snapped'; ch.snapped++;
    this._now = this._now || 0;
    this.addCrumbs(cell.cx, cell.cy, 12, f.crumb, 1.0);
    this.addSparkles(cell.cx, cell.cy, 4, f.crumb);
    this.addPopText(cell.cx, cell.cy - 14, '딱!', '#5a3a21', 22);
    this.addRipple(cell.cx, cell.cy, { maxR: 34, dur: 420, color: '245,230,200', alpha: 0.6 });
    this.stats.chocoSnaps++;
    this.redrawChoco();
    return { ok: true, kind: 'snap', idx: cell.idx, pan: SG.panFromX(cell.cx, this.w), pitch: 1250 + SG.hash2(cell.idx * 7 + 1, ch.seed + 3) * 700 };
  };
  Renderer.prototype.biteChoco = function (cell) {
    var ch = this.choco, sq = ch.squares[cell.idx];
    if (sq.state !== 'snapped') return { ok: false, reason: sq.state === 'intact' ? 'not-snapped' : 'eaten' };
    var f = SG.chocoFlavorById(ch.flavor);
    sq.bites++; ch.bites++;
    var finished = sq.bites >= SG.CHOCO.bitesPerSquare;
    if (finished) { sq.state = 'eaten'; ch.eaten++; }
    this._now = this._now || 0;
    this.addCrumbs(cell.cx + (finished ? 0 : (sq.bites === 1 ? 10 : -10)), cell.cy + 6, finished ? 20 : 14, f.crumb, finished ? 1.2 : 0.95);
    this.addSparkles(cell.cx, cell.cy, 3, f.crumb);
    var word = sq.bites === 1 ? '아삭!' : (sq.bites === 2 ? '바삭!' : '와작!');
    this.addPopText(cell.cx, cell.cy - 12, word, '#4a2e18', 21);
    if (finished) this.addPopText(cell.cx, cell.cy + 14, '냠냠!', '#4a2e18', 16);
    this.addRipple(cell.cx, cell.cy, { maxR: 30, dur: 400, color: '245,230,200', alpha: 0.5 });
    this.stats.chocoBites++;
    this.redrawChoco();
    return { ok: true, kind: 'bite', idx: cell.idx, bite: sq.bites, variant: sq.bites, word: word, finished: finished, eaten: ch.eaten, flavor: ch.flavor, pan: SG.panFromX(cell.cx, this.w), pitch: 1500 + SG.hash2(cell.idx * 5 + sq.bites, ch.seed + 5) * 800 };
  };
  Renderer.prototype._drawCrumbs = function (now) {
    var f = this.fxc;
    for (var i = 0; i < this.crumbs.length; i++) {
      var cr = this.crumbs[i], q = (now - cr.t0) / cr.dur;
      if (q < 0 || q >= 1) continue;
      var tt = (now - cr.t0) / 1000;
      var x = cr.x + cr.vx * tt, y = cr.y + cr.vy * tt + 560 * tt * tt;
      f.save();
      f.translate(x, y); f.rotate(cr.rot + cr.vr * tt);
      f.globalAlpha = q > 0.7 ? Math.max(0, (1 - q) / 0.3) : 1;
      f.fillStyle = cr.color;
      f.fillRect(-cr.size / 2, -cr.size / 2, cr.size, cr.size * 0.8);
      f.restore(); f.globalAlpha = 1;
    }
    var kept = [];
    for (var k = 0; k < this.crumbs.length; k++) if (now < this.crumbs[k].t0 + this.crumbs[k].dur) kept.push(this.crumbs[k]);
    this.crumbs = kept;
  };
  /* ---------- 🍊 과일 껍질 까기 (블루베리 4종 + 귤·사과·키위·바나나·복숭아 5종) ---------- */
  function ellipsePath(g, cx, cy, rx, ry, start, end, ccw) {
    if (g.ellipse) { g.ellipse(cx, cy, rx, ry, 0, start === undefined ? 0 : start, end === undefined ? TAU : end, !!ccw); return; }
    var k = 0.5522847498;
    g.moveTo(cx + rx, cy);
    g.bezierCurveTo(cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry);
    g.bezierCurveTo(cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy);
    g.bezierCurveTo(cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry);
    g.bezierCurveTo(cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy);
    g.closePath();
  }
  function applePathFn(g, cx, cy, rx, ry) {
    g.beginPath();
    g.moveTo(cx, cy - ry * 0.72);
    g.bezierCurveTo(cx + rx * 0.55, cy - ry * 1.05, cx + rx * 1.10, cy - ry * 0.62, cx + rx * 1.02, cy - ry * 0.05);
    g.bezierCurveTo(cx + rx * 0.98, cy + ry * 0.62, cx + rx * 0.50, cy + ry * 1.02, cx, cy + ry * 0.96);
    g.bezierCurveTo(cx - rx * 0.50, cy + ry * 1.02, cx - rx * 0.98, cy + ry * 0.62, cx - rx * 1.02, cy - ry * 0.05);
    g.bezierCurveTo(cx - rx * 1.10, cy - ry * 0.62, cx - rx * 0.55, cy - ry * 1.05, cx, cy - ry * 0.72);
    g.closePath();
  }
  function peachPathFn(g, cx, cy, rx, ry) {
    g.beginPath();
    g.moveTo(cx, cy - ry * 0.80);
    g.bezierCurveTo(cx + rx * 0.62, cy - ry * 1.05, cx + rx * 1.06, cy - ry * 0.52, cx + rx * 1.00, cy - ry * 0.02);
    g.bezierCurveTo(cx + rx * 0.96, cy + ry * 0.58, cx + rx * 0.46, cy + ry * 0.94, cx + rx * 0.06, cy + ry * 1.01);
    g.bezierCurveTo(cx + rx * 0.01, cy + ry * 1.02, cx - rx * 0.03, cy + ry * 1.02, cx - rx * 0.08, cy + ry * 1.00);
    g.bezierCurveTo(cx - rx * 0.50, cy + ry * 0.92, cx - rx * 0.96, cy + ry * 0.58, cx - rx * 1.00, cy - ry * 0.02);
    g.bezierCurveTo(cx - rx * 1.06, cy - ry * 0.52, cx - rx * 0.62, cy - ry * 1.05, cx, cy - ry * 0.80);
    g.closePath();
  }
  function bananaCurve(L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry;
    return { x0: cx + rx * 0.42, y0: cy - ry * 0.92, cx1: cx - rx * 0.92, cy1: cy - ry * 0.02, x1: cx - rx * 0.18, y1: cy + ry * 0.96 };
  }
  function qpoint(q, t) {
    var u = 1 - t;
    return { x: u * u * q.x0 + 2 * u * t * q.cx1 + t * t * q.x1, y: u * u * q.y0 + 2 * u * t * q.cy1 + t * t * q.y1 };
  }
  function bananaStrokePath(g, q, t0, t1, steps) {
    g.beginPath();
    var n = steps || 20;
    for (var i = 0; i <= n; i++) {
      var t = t0 + (t1 - t0) * (i / n), p = qpoint(q, t);
      if (i === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    }
  }
  /* 바깥 사각형(시계) − 안쪽 부채꼴(반시계) = 남은 껍질 영역. 클립 경로 안에서만 칠한다 */
  function wedgeCutFill(g, cx, cy, rx, ry, peel, rot, fillStyle, clipPathFn, box) {
    g.save();
    if (clipPathFn) { clipPathFn(); g.clip(); }
    g.fillStyle = fillStyle;
    g.beginPath();
    g.rect(box.x0, box.y0, box.w, box.h);
    if (peel > 0) {
      g.moveTo(cx, cy);
      ellipsePath(g, cx, cy, rx * 1.6, ry * 1.6, rot, rot + peel * TAU, true);
      g.closePath();
    }
    g.fill();
    g.restore();
  }
  function drawMiniFruit(g, v, x, y, r) {
    if (v.kind === 'banana') {
      g.lineCap = 'round';
      g.strokeStyle = v.skinLo; g.lineWidth = r * 0.92;
      g.beginPath(); g.moveTo(x + r * 0.34, y - r * 0.82); g.quadraticCurveTo(x - r * 0.95, y, x - r * 0.12, y + r * 0.86); g.stroke();
      g.strokeStyle = v.skin; g.lineWidth = r * 0.68; g.stroke();
      g.strokeStyle = v.skinHi; g.lineWidth = r * 0.22; g.stroke();
      return;
    }
    var rx = v.kind === 'kiwi' ? r * 0.78 : r, ry = r * 0.96;
    var gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.4, r * 0.08, x, y, rx * 1.06);
    gr.addColorStop(0, v.skinHi); gr.addColorStop(0.55, v.skin); gr.addColorStop(1, v.skinLo);
    g.fillStyle = gr; ellipse(g, x, y, rx, ry); g.fill();
    var k, a;
    if (v.kind === 'citrus') {
      g.strokeStyle = 'rgba(255,248,232,0.75)'; g.lineWidth = Math.max(1, r * 0.10);
      for (k = 0; k < 4; k++) { a = k / 4 * Math.PI; g.beginPath(); g.moveTo(x - Math.cos(a) * rx * 0.78, y - Math.sin(a) * ry * 0.78); g.lineTo(x + Math.cos(a) * rx * 0.78, y + Math.sin(a) * ry * 0.78); g.stroke(); }
    } else if (v.kind === 'kiwi') {
      g.fillStyle = '#9ad94a'; ellipse(g, x, y, rx * 0.70, ry * 0.74); g.fill();
      g.fillStyle = '#f2ffe0'; ellipse(g, x, y, rx * 0.22, ry * 0.28); g.fill();
      g.fillStyle = '#1f2a18';
      for (k = 0; k < 8; k++) { a = k / 8 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * rx * 0.46, y + Math.sin(a) * ry * 0.48, Math.max(0.7, r * 0.07), 0, TAU); g.fill(); }
    } else if (v.kind === 'apple') {
      g.fillStyle = 'rgba(255,255,255,0.40)'; ellipse(g, x - rx * 0.32, y - ry * 0.36, rx * 0.24, ry * 0.13); g.fill();
      g.fillStyle = '#4f9a3a'; ellipse(g, x + rx * 0.28, y - ry * 0.86, r * 0.24, r * 0.11); g.fill();
    } else if (v.kind === 'peach') {
      g.fillStyle = 'rgba(255,214,150,0.62)'; ellipse(g, x + rx * 0.14, y - ry * 0.04, rx * 0.58, ry * 0.66); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.40)'; ellipse(g, x - rx * 0.30, y - ry * 0.40, rx * 0.20, ry * 0.10); g.fill();
    } else {
      g.fillStyle = 'rgba(255,255,255,0.50)'; ellipse(g, x - rx * 0.32, y - ry * 0.36, rx * 0.28, ry * 0.16); g.fill();
      g.fillStyle = v.ice ? '#eefaff' : '#323d60'; star5Path(g, x + rx * 0.04, y - ry * 0.86, r * 0.32, r * 0.14, 5); g.fill();
    }
  }

  /* 꼭지(줄기·잎·꼭지 별) — 과일마다 다른 꼭지 */
  Renderer.prototype._drawCrown = function (g, v, L) {
    var kx = L.crownX, ky = L.crownY + L.R * 0.06, kr = L.R * 0.30, i;
    var lg;
    if (v.kind === 'berry') {
      g.fillStyle = 'rgba(18,24,46,0.30)';
      ellipse(g, kx + 1.5, ky + 2.5, kr * 0.95, kr * 0.60); g.fill();
      star5Path(g, kx, ky, kr, kr * 0.42, 5);
      var cg = g.createLinearGradient(kx - kr, ky - kr, kx + kr, ky + kr);
      cg.addColorStop(0, v.ice ? '#d9f1ff' : '#4a5a86'); cg.addColorStop(1, v.ice ? '#7fb3da' : '#232d4c');
      g.fillStyle = cg; g.fill();
      g.fillStyle = v.ice ? '#eefaff' : '#323d60';
      g.beginPath(); g.arc(kx, ky, kr * 0.34, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      ellipse(g, kx - kr * 0.22, ky - kr * 0.30, kr * 0.24, kr * 0.12); g.fill();
    } else if (v.kind === 'citrus') {
      g.fillStyle = 'rgba(80,60,20,0.20)'; ellipse(g, kx + 2, ky + 4, kr * 0.7, kr * 0.4); g.fill();
      g.strokeStyle = '#6b8f3a'; g.lineWidth = Math.max(4, kr * 0.42); g.lineCap = 'round';
      g.beginPath(); g.moveTo(kx, ky + kr * 0.35); g.lineTo(kx + kr * 0.15, ky - kr * 0.55); g.stroke();
      g.save(); g.translate(kx + kr * 0.58, ky - kr * 0.22); g.rotate(-0.55);
      lg = g.createLinearGradient(-kr * 0.6, 0, kr * 0.6, 0); lg.addColorStop(0, '#4f9a3a'); lg.addColorStop(1, '#8fd05a');
      g.fillStyle = lg; ellipse(g, 0, 0, kr * 0.64, kr * 0.31); g.fill();
      g.strokeStyle = 'rgba(232,255,200,0.7)'; g.lineWidth = Math.max(1.2, kr * 0.06);
      g.beginPath(); g.moveTo(-kr * 0.5, 0); g.lineTo(kr * 0.5, 0); g.stroke(); g.restore();
      g.fillStyle = '#7a5a2a'; ellipse(g, kx, ky + kr * 0.1, kr * 0.20, kr * 0.26); g.fill();
    } else if (v.kind === 'apple') {
      g.strokeStyle = '#6b4a2a'; g.lineWidth = Math.max(4.5, kr * 0.30); g.lineCap = 'round';
      g.beginPath(); g.moveTo(kx, ky + kr * 0.55); g.quadraticCurveTo(kx - kr * 0.25, ky - kr * 0.05, kx + kr * 0.25, ky - kr * 0.65); g.stroke();
      g.save(); g.translate(kx + kr * 0.62, ky - kr * 0.30); g.rotate(-0.35);
      lg = g.createLinearGradient(-kr * 0.7, 0, kr * 0.7, 0); lg.addColorStop(0, '#3f8a3a'); lg.addColorStop(1, '#8fd05a');
      g.fillStyle = lg; ellipse(g, 0, 0, kr * 0.72, kr * 0.35); g.fill();
      g.strokeStyle = 'rgba(232,255,200,0.75)'; g.lineWidth = Math.max(1.2, kr * 0.06);
      g.beginPath(); g.moveTo(-kr * 0.58, 0); g.lineTo(kr * 0.58, 0); g.stroke(); g.restore();
    } else if (v.kind === 'kiwi') {
      g.fillStyle = 'rgba(70,44,22,0.25)'; ellipse(g, kx + 2, ky + 4, kr * 0.5, kr * 0.36); g.fill();
      var ng = g.createRadialGradient(kx - kr * 0.2, ky - kr * 0.25, kr * 0.05, kx, ky, kr * 0.6);
      ng.addColorStop(0, v.skinHi); ng.addColorStop(1, v.skinLo);
      g.fillStyle = ng; ellipse(g, kx, ky, kr * 0.36, kr * 0.48); g.fill();
      g.strokeStyle = 'rgba(244,224,190,0.6)'; g.lineWidth = 1.2;
      for (i = 0; i < 7; i++) { var a2 = i / 7 * TAU; g.beginPath(); g.moveTo(kx + Math.cos(a2) * kr * 0.24, ky + Math.sin(a2) * kr * 0.32); g.lineTo(kx + Math.cos(a2) * kr * 0.42, ky + Math.sin(a2) * kr * 0.56); g.stroke(); }
    } else if (v.kind === 'banana') {
      g.strokeStyle = '#a8842c'; g.lineWidth = Math.max(6, kr * 0.42); g.lineCap = 'round';
      g.beginPath(); g.moveTo(kx + kr * 0.05, ky + kr * 0.60); g.lineTo(kx, ky - kr * 0.35); g.stroke();
      g.strokeStyle = '#7a5f1c'; g.lineWidth = Math.max(3, kr * 0.20);
      g.beginPath(); g.moveTo(kx + kr * 0.05, ky + kr * 0.60); g.lineTo(kx, ky - kr * 0.30); g.stroke();
      g.save(); g.translate(kx + kr * 0.58, ky - kr * 0.24); g.rotate(-0.5);
      lg = g.createLinearGradient(-kr * 0.6, 0, kr * 0.6, 0); lg.addColorStop(0, '#4f9a3a'); lg.addColorStop(1, '#9ad85e');
      g.fillStyle = lg; ellipse(g, 0, 0, kr * 0.60, kr * 0.27); g.fill(); g.restore();
    } else {
      g.strokeStyle = '#7a5a3a'; g.lineWidth = Math.max(3.5, kr * 0.24); g.lineCap = 'round';
      g.beginPath(); g.moveTo(kx, ky + kr * 0.45); g.lineTo(kx + kr * 0.05, ky - kr * 0.40); g.stroke();
      var leaf = function (x, y, rot) {
        g.save(); g.translate(x, y); g.rotate(rot);
        var lg4 = g.createLinearGradient(-kr * 0.6, 0, kr * 0.6, 0); lg4.addColorStop(0, '#4f9a3a'); lg4.addColorStop(1, '#8fd05a');
        g.fillStyle = lg4; ellipse(g, 0, 0, kr * 0.58, kr * 0.27); g.fill();
        g.strokeStyle = 'rgba(232,255,200,0.7)'; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(-kr * 0.48, 0); g.lineTo(kr * 0.48, 0); g.stroke(); g.restore();
      };
      leaf(kx + kr * 0.54, ky - kr * 0.18, -0.45); leaf(kx - kr * 0.52, ky - kr * 0.05, 0.55);
    }
  };

  /* 껍질 벗김 창(window): 통째로 온전한 알맹이 위에서 얇은 껍질만 가장자리부터 들려 벗겨진다 */
  function peelWindowState(L, peel) {
    var rot = -Math.PI / 2 + 0.10;
    var wx = L.cx + Math.cos(rot) * L.rx * 0.62;
    var wy = L.cy + Math.sin(rot) * L.ry * 0.62;
    var maxR = (Math.sqrt(L.rx * L.rx + L.ry * L.ry) + Math.abs(Math.cos(rot)) * L.rx * 0.62) * 1.18;
    var r0 = peel <= 0 ? 0 : (0.055 + 0.945 * Math.pow(SG.clamp(peel, 0, 1), 0.85)) * maxR;
    return { wx: wx, wy: wy, r: r0, maxR: maxR, rot: rot };
  }
  function windowRadiusAt(w, a) { return w.r * (1 + 0.065 * Math.sin(a * 5 + 1.3) + 0.035 * Math.sin(a * 9)); }
  function inPeelWindow(w, px, py) {
    if (w.r <= 0) return false;
    var dx = px - w.wx, dy = py - w.wy, d = Math.sqrt(dx * dx + dy * dy);
    if (d > w.r * 1.14) return false;
    return d <= windowRadiusAt(w, Math.atan2(dy, dx));
  }
  /* 바깥 사각형 − 물결 창(evenodd) = 아직 붙어 있는 얇은 껍질. 클립으로 과일 모양 안에만 칠한다 */
  function peelWindowFill(g, L, peel, fillStyle, clipPathFn, box) {
    var w = peelWindowState(L, peel);
    g.save();
    if (clipPathFn) { clipPathFn(); g.clip(); }
    g.fillStyle = fillStyle;
    if (w.r <= 0) {
      g.fillRect(box.x0, box.y0, box.w, box.h);
    } else {
      g.beginPath();
      g.rect(box.x0, box.y0, box.w, box.h);
      var n = 24;
      for (var i = 0; i < n; i++) {
        var a = i / n * TAU, rr = windowRadiusAt(w, a);
        var px = w.wx + Math.cos(a) * rr, py = w.wy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fill('evenodd');
    }
    g.restore();
  }
  /* 들려 말린 껍질 가장자리 립: 속껍질(화이트) + 하이라이트 + 알맹이 쪽 옅은 그림자 */
  function drawPeelLip(g, L, peel, v) {
    var w = peelWindowState(L, peel);
    if (w.r <= 4) return;
    var n = 28, i, a, rr, px, py;
    g.save();
    g.lineJoin = 'round';
    if (v.kind === 'banana') { g.restore(); return; }
    g.beginPath();
    for (i = 0; i < n; i++) { a = i / n * TAU; rr = windowRadiusAt(w, a) * 1.045; px = w.wx + Math.cos(a) * rr; py = w.wy + Math.sin(a) * rr; if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.closePath();
    g.strokeStyle = v.pith || v.skinHi; g.lineWidth = Math.max(2.8, L.R * 0.06); g.stroke();
    g.strokeStyle = v.skinHi; g.lineWidth = Math.max(1.2, L.R * 0.022); g.stroke();
    g.beginPath();
    for (i = 0; i < n; i++) { a = i / n * TAU; rr = windowRadiusAt(w, a) * 0.955; px = w.wx + Math.cos(a) * rr; py = w.wy + Math.sin(a) * rr; if (i === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.closePath();
    g.strokeStyle = 'rgba(40,24,14,0.20)'; g.lineWidth = Math.max(1.2, L.R * 0.022); g.stroke();
    g.restore();
  }

  Renderer.prototype._drawBlueberry = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, R = L.R, rx = L.rx, ry = L.ry, i;
    var N = SG.berryStrips(v), dA = TAU / N, rot = -Math.PI / 2 + 0.10;
    g.fillStyle = 'rgba(60,76,66,0.20)';
    ellipse(g, cx + R * 0.08, cy + R * 0.94, R * 0.92, R * 0.24); g.fill();
    /* 통째로 온전한 젤리 알맹이 — 항상 반짝반짝 그대로 */
    var flesh = g.createRadialGradient(cx - R * 0.32, cy - R * 0.36, R * 0.06, cx, cy, R * 1.02);
    flesh.addColorStop(0, 'rgba(255,255,255,0.95)');
    flesh.addColorStop(0.20, v.fleshA);
    flesh.addColorStop(0.74, v.fleshB);
    flesh.addColorStop(1, 'rgba(26,24,62,0.80)');
    g.fillStyle = flesh;
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    ellipse(g, cx - R * 0.34, cy - R * 0.38, R * 0.17, R * 0.10); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.30)';
    ellipse(g, cx - R * 0.12, cy - R * 0.55, R * 0.06, R * 0.04); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); g.arc(cx + R * 0.30, cy + R * 0.22, R * 0.10, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath(); g.arc(cx + R * 0.05, cy + R * 0.52, R * 0.05, 0, TAU); g.fill();
    /* 얇은 껍질 층 — 벗겨진 곳은 창처럼 뻥 뚫려 알맹이가 보인다 */
    if (b.stripsPeeled < N) {
      var clipFn = function () { g.beginPath(); g.arc(cx, cy, R, 0, TAU); };
      var sk = g.createRadialGradient(cx - R * 0.30, cy - R * 0.34, R * 0.08, cx, cy, R * 1.04);
      sk.addColorStop(0, v.skinHi); sk.addColorStop(0.55, v.skin); sk.addColorStop(1, v.skinLo);
      peelWindowFill(g, L, b.peel, sk, clipFn, { x0: cx - R * 1.2, y0: cy - R * 1.2, w: R * 2.4, h: R * 2.4 });
      var ws = peelWindowState(L, b.peel);
      g.save(); clipFn(); g.clip();
      var fr = g.createRadialGradient(cx - R * 0.22, cy - R * 0.28, R * 0.08, cx, cy, R * 1.04);
      fr.addColorStop(0, 'rgba(255,255,255,' + (v.frostA * 0.55).toFixed(2) + ')');
      fr.addColorStop(0.55, 'rgba(255,255,255,' + (v.frostA * 0.20).toFixed(2) + ')');
      fr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fr; g.fillRect(cx - R, cy - R, R * 2, R * 2);
      var sd = 31 + b.seed * 17;
      for (i = 0; i < 44; i++) {
        var ra = SG.hash2(i + sd, 3) * TAU, rr = Math.sqrt(SG.hash2(i + sd, 7)) * R * 0.94;
        var fx = cx + Math.cos(ra) * rr, fy = cy + Math.sin(ra) * rr;
        if (inPeelWindow(ws, fx, fy)) continue;
        g.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.45 * SG.hash2(i + sd, 11)).toFixed(2) + ')';
        g.beginPath(); g.arc(fx, fy, 0.8 + 1.7 * SG.hash2(i + sd, 13), 0, TAU); g.fill();
      }
      if (v.ice) {
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2;
        for (i = 0; i < 6; i++) {
          var ia = SG.hash2(i + sd, 17) * TAU, ir = R * (0.25 + 0.55 * SG.hash2(i + sd, 19));
          var ix = cx + Math.cos(ia) * ir, iy = cy + Math.sin(ia) * ir;
          if (inPeelWindow(ws, ix, iy)) continue;
          g.beginPath(); g.moveTo(ix - 6, iy); g.lineTo(ix + 6, iy); g.moveTo(ix, iy - 6); g.lineTo(ix, iy + 6); g.stroke();
        }
      }
      g.restore();
      g.strokeStyle = 'rgba(20,26,52,0.42)'; g.lineWidth = 1.6; clipFn(); g.stroke();
      drawPeelLip(g, L, b.peel, v);
    } else {
      /* 껍질을 다 벗긴 뒤에도 알맹이는 그대로 반짝 */
      g.fillStyle = 'rgba(255,255,255,0.30)';
      ellipse(g, cx - R * 0.36, cy - R * 0.42, R * 0.12, R * 0.07); g.fill();
    }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 🍊 귤 — 울퉁불퉁 오렌지 껍질이 들려 벗겨지고, 하얀 속껍질 그물 + 알맹이가 통째로 */
  Renderer.prototype._drawCitrus = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry, R = L.R, i, q;
    var N = SG.berryStrips(v), dA = TAU / N, rot = -Math.PI / 2 + 0.10;
    g.fillStyle = 'rgba(120,84,36,0.20)';
    ellipse(g, cx + R * 0.08, cy + ry * 0.94, rx * 0.90, R * 0.22); g.fill();
    /* 알맹이(과육) — 온전한 귤 한 통 */
    var fl = g.createRadialGradient(cx - rx * 0.30, cy - ry * 0.34, R * 0.05, cx, cy, rx * 1.05);
    fl.addColorStop(0, '#fff0c4'); fl.addColorStop(0.35, v.fleshA); fl.addColorStop(1, v.fleshB);
    g.fillStyle = fl; g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.fill();
    g.save(); g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.clip();
    for (i = 0; i < N; i++) {
      var a = rot + i * dA;
      g.strokeStyle = 'rgba(255,250,235,0.95)'; g.lineWidth = Math.max(1.8, R * 0.030);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * rx * 0.08, cy + Math.sin(a) * ry * 0.08); g.lineTo(cx + Math.cos(a) * rx * 1.04, cy + Math.sin(a) * ry * 1.04); g.stroke();
    }
    for (i = 0; i < N; i++) {
      var am = rot + (i + 0.5) * dA;
      g.strokeStyle = 'rgba(255,255,255,0.30)'; g.lineWidth = Math.max(1, R * 0.022);
      for (q = 0; q < 3; q++) {
        g.beginPath(); g.arc(cx, cy, rx * (0.36 + q * 0.20), am - 0.11, am + 0.11); g.stroke();
      }
      g.fillStyle = 'rgba(255,246,214,0.55)';
      ellipse(g, cx + Math.cos(am) * rx * 0.55, cy + Math.sin(am) * ry * 0.55, R * 0.045, R * 0.028); g.fill();
    }
    g.fillStyle = 'rgba(255,250,235,0.96)'; ellipse(g, cx, cy, rx * 0.11, ry * 0.11); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)'; ellipse(g, cx - rx * 0.40, cy - ry * 0.44, rx * 0.18, ry * 0.08); g.fill();
    g.restore();
    /* 얇은 오렌지 껍질 층 */
    if (b.stripsPeeled < N) {
      var clipFn = function () { g.beginPath(); ellipsePath(g, cx, cy, rx, ry); };
      var sk = g.createRadialGradient(cx - rx * 0.34, cy - ry * 0.38, R * 0.08, cx, cy, rx * 1.08);
      sk.addColorStop(0, v.skinHi); sk.addColorStop(0.55, v.skin); sk.addColorStop(1, v.skinLo);
      peelWindowFill(g, L, b.peel, sk, clipFn, { x0: cx - rx * 1.3, y0: cy - ry * 1.3, w: rx * 2.6, h: ry * 2.6 });
      var ws = peelWindowState(L, b.peel);
      g.save(); clipFn(); g.clip();
      var sd = 57 + b.seed * 23;
      for (i = 0; i < 120; i++) {
        var pa = SG.hash2(i + sd, 5) * TAU, pr = Math.sqrt(SG.hash2(i + sd, 9)) * 0.95;
        var px = cx + Math.cos(pa) * rx * pr, py = cy + Math.sin(pa) * ry * pr;
        if (inPeelWindow(ws, px, py)) continue;
        g.fillStyle = (i % 3 === 0) ? 'rgba(255,226,150,0.42)' : 'rgba(176,70,8,0.24)';
        g.beginPath(); g.arc(px, py, (0.9 + 1.7 * SG.hash2(i + sd, 15)) * (R / 95), 0, TAU); g.fill();
      }
      for (i = 0; i < 26; i++) {
        var fa = SG.hash2(i + sd, 21) * TAU, fr2 = 0.25 + 0.72 * SG.hash2(i + sd, 25);
        var fxp = cx + Math.cos(fa) * rx * fr2, fyp = cy + Math.sin(fa) * ry * fr2;
        if (inPeelWindow(ws, fxp, fyp)) continue;
        g.fillStyle = 'rgba(255,244,216,0.16)';
        ellipse(g, fxp, fyp, R * 0.07, R * 0.03); g.fill();
      }
      g.restore();
      g.strokeStyle = 'rgba(150,64,6,0.50)'; g.lineWidth = 1.9;
      g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.stroke();
      drawPeelLip(g, L, b.peel, v);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.35)'; ellipse(g, cx - rx * 0.38, cy - ry * 0.42, rx * 0.16, ry * 0.07); g.fill();
    }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 🍎 사과 — 통째로 하얀 과육 위로 빨간 껍질이 나선으로 들려 벗겨진다 */
  Renderer.prototype._drawApple = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry, R = L.R, i;
    var N = SG.berryStrips(v), dA = TAU / N, rot = -Math.PI / 2 + 0.10;
    var appleClip = function () { applePathFn(g, cx, cy, rx, ry); };
    g.fillStyle = 'rgba(96,52,30,0.20)';
    ellipse(g, cx + rx * 0.06, cy + ry * 0.93, rx * 0.90, R * 0.22); g.fill();
    /* 아삭 크림 과육 — 온전한 사과 알맹이 */
    var fl = g.createRadialGradient(cx - rx * 0.30, cy - ry * 0.32, R * 0.05, cx, cy, rx * 1.06);
    fl.addColorStop(0, '#fffdf2'); fl.addColorStop(0.35, v.fleshA); fl.addColorStop(1, v.fleshB);
    g.fillStyle = fl; applePathFn(g, cx, cy, rx, ry); g.fill();
    g.save(); appleClip(); g.clip();
    for (i = 0; i < 26; i++) {
      var fy = cy - ry + (i / 26) * ry * 2;
      g.strokeStyle = 'rgba(214,186,120,0.15)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx - rx * 0.85, fy); g.lineTo(cx + rx * 0.85, fy); g.stroke();
    }
    for (i = 0; i < 30; i++) {
      var sx = cx + (SG.hash2(i + b.seed * 7, 21) - 0.5) * rx * 1.6, sy = cy + (SG.hash2(i + b.seed * 7, 31) - 0.5) * ry * 1.6;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.arc(sx, sy, 0.9 * R / 95, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.42)'; ellipse(g, cx - rx * 0.36, cy - ry * 0.34, rx * 0.26, ry * 0.10); g.fill();
    g.fillStyle = 'rgba(255,246,214,0.40)'; ellipse(g, cx + rx * 0.18, cy + ry * 0.30, rx * 0.16, ry * 0.08); g.fill();
    g.restore();
    /* 얇은 빨간 껍질 층 */
    if (b.stripsPeeled < N) {
      var sk = g.createRadialGradient(cx - rx * 0.36, cy - ry * 0.40, R * 0.05, cx, cy, rx * 1.12);
      sk.addColorStop(0, v.skinHi); sk.addColorStop(0.42, v.skin); sk.addColorStop(1, v.skinLo);
      peelWindowFill(g, L, b.peel, sk, appleClip, { x0: cx - rx * 1.3, y0: cy - ry * 1.3, w: rx * 2.6, h: ry * 2.6 });
      var ws = peelWindowState(L, b.peel);
      g.save(); appleClip(); g.clip();
      var sd = 83 + b.seed * 19;
      for (i = 0; i < 54; i++) {
        var pa = SG.hash2(i + sd, 41) * TAU, pr = Math.sqrt(SG.hash2(i + sd, 43)) * 0.95;
        var px = cx + Math.cos(pa) * rx * pr, py = cy + Math.sin(pa) * ry * pr;
        if (inPeelWindow(ws, px, py)) continue;
        g.fillStyle = 'rgba(255,232,168,' + (0.28 + 0.36 * SG.hash2(i + sd, 47)).toFixed(2) + ')';
        g.beginPath(); g.arc(px, py, (0.8 + 1.5 * SG.hash2(i + sd, 49)) * (R / 95), 0, TAU); g.fill();
      }
      g.strokeStyle = 'rgba(255,235,220,0.30)'; g.lineWidth = Math.max(2, R * 0.035); g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - rx * 0.46, cy - ry * 0.62); g.quadraticCurveTo(cx - rx * 0.62, cy - ry * 0.1, cx - rx * 0.40, cy + ry * 0.34); g.stroke();
      g.beginPath(); g.moveTo(cx + rx * 0.58, cy - ry * 0.30); g.quadraticCurveTo(cx + rx * 0.66, cy + ry * 0.18, cx + rx * 0.48, cy + ry * 0.52); g.stroke();
      g.restore();
      g.strokeStyle = 'rgba(110,16,22,0.55)'; g.lineWidth = 1.9; applePathFn(g, cx, cy, rx, ry); g.stroke();
      drawPeelLip(g, L, b.peel, v);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.40)'; ellipse(g, cx - rx * 0.40, cy - ry * 0.42, rx * 0.20, ry * 0.07); g.fill();
    }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 🥝 키위 — 온전한 초록 알맹이 위로 보송보송 갈색 껍질이 스윽 들려 벗겨진다 */
  Renderer.prototype._drawKiwi = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry, R = L.R, i;
    var N = SG.berryStrips(v), dA = TAU / N, rot = -Math.PI / 2 + 0.10;
    g.fillStyle = 'rgba(84,66,36,0.20)';
    ellipse(g, cx + rx * 0.08, cy + ry * 0.94, rx * 0.92, R * 0.22); g.fill();
    /* 초록 과육 — 온전한 키위 */
    var fl = g.createRadialGradient(cx, cy, R * 0.04, cx, cy, rx * 1.12);
    fl.addColorStop(0, '#fbfff2'); fl.addColorStop(0.22, '#d9f5a8'); fl.addColorStop(0.48, v.fleshA); fl.addColorStop(1, v.fleshB);
    g.fillStyle = fl; g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.fill();
    g.save(); g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.clip();
    for (i = 0; i < 24; i++) {
      var a = rot + i * TAU / 24;
      g.strokeStyle = 'rgba(240,255,210,0.28)'; g.lineWidth = Math.max(1.4, R * 0.022);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * rx * 0.20, cy + Math.sin(a) * ry * 0.20); g.lineTo(cx + Math.cos(a) * rx * 0.96, cy + Math.sin(a) * ry * 0.96); g.stroke();
    }
    for (i = 0; i < 28; i++) {
      var sa = i * TAU / 28, sx = cx + Math.cos(sa) * rx * 0.52, sy = cy + Math.sin(sa) * ry * 0.46;
      g.save(); g.translate(sx, sy); g.rotate(sa);
      g.fillStyle = 'rgba(26,28,18,0.92)'; ellipse(g, 0, 0, rx * 0.050, ry * 0.028); g.fill(); g.restore();
    }
    g.fillStyle = 'rgba(250,255,238,0.96)'; ellipse(g, cx, cy, rx * 0.20, ry * 0.24); g.fill();
    g.fillStyle = 'rgba(220,244,180,0.70)'; ellipse(g, cx, cy, rx * 0.12, ry * 0.15); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.36)'; ellipse(g, cx - rx * 0.34, cy - ry * 0.42, rx * 0.20, ry * 0.09); g.fill();
    g.restore();
    /* 얇은 갈색 털 껍질 층 */
    if (b.stripsPeeled < N) {
      var clipFn = function () { g.beginPath(); ellipsePath(g, cx, cy, rx, ry); };
      var sk = g.createRadialGradient(cx - rx * 0.32, cy - ry * 0.36, R * 0.08, cx, cy, rx * 1.12);
      sk.addColorStop(0, v.skinHi); sk.addColorStop(0.55, v.skin); sk.addColorStop(1, v.skinLo);
      peelWindowFill(g, L, b.peel, sk, clipFn, { x0: cx - rx * 1.3, y0: cy - ry * 1.3, w: rx * 2.6, h: ry * 2.6 });
      var ws = peelWindowState(L, b.peel);
      g.save(); clipFn(); g.clip();
      var sd = 97 + b.seed * 29;
      for (i = 0; i < 150; i++) {
        var pa = SG.hash2(i + sd, 51) * TAU, pr = Math.sqrt(SG.hash2(i + sd, 53)) * 0.97;
        var px = cx + Math.cos(pa) * rx * pr, py = cy + Math.sin(pa) * ry * pr;
        if (inPeelWindow(ws, px, py)) continue;
        g.strokeStyle = (i % 2 === 0) ? 'rgba(255,238,206,0.40)' : 'rgba(70,44,22,0.36)';
        g.lineWidth = 1.15;
        g.beginPath(); g.moveTo(px, py);
        g.lineTo(px + Math.cos(pa) * R * 0.055 + (SG.hash2(i + sd, 59) - 0.5) * 3, py + Math.sin(pa) * R * 0.055 + (SG.hash2(i + sd, 61) - 0.5) * 3);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = 'rgba(70,44,22,0.55)'; g.lineWidth = 1.9;
      g.beginPath(); ellipsePath(g, cx, cy, rx, ry); g.stroke();
      drawPeelLip(g, L, b.peel, v);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.34)'; ellipse(g, cx - rx * 0.28, cy - ry * 0.44, rx * 0.16, ry * 0.08); g.fill();
    }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 🍌 바나나 — 크림빛 알맹이는 통째로, 노란 껍질만 위에서 아래로 스르륵 들려 벗겨진다 */
  Renderer.prototype._drawBanana = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry, R = L.R, i;
    var q = bananaCurve(L);
    var W = rx * 1.16;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.fillStyle = 'rgba(96,76,26,0.18)';
    ellipse(g, cx - rx * 0.10, cy + ry * 0.99, rx * 1.05, R * 0.20); g.fill();
    /* 크림빛 과육 (전체 먼저 — 항상 온전) */
    bananaStrokePath(g, q, 0, 1, 20);
    g.strokeStyle = '#d9c188'; g.lineWidth = W * 0.86; g.stroke();
    bananaStrokePath(g, q, 0, 1, 20);
    g.strokeStyle = v.fleshB; g.lineWidth = W * 0.74; g.stroke();
    bananaStrokePath(g, q, 0, 1, 20);
    g.strokeStyle = v.fleshA; g.lineWidth = W * 0.58; g.stroke();
    bananaStrokePath(g, q, 0.04, 0.96, 18);
    g.strokeStyle = 'rgba(255,255,255,0.58)'; g.lineWidth = W * 0.15; g.stroke();
    for (i = 0; i < 14; i++) {
      var t = 0.10 + 0.8 * SG.hash2(i + b.seed * 7, 71), p = qpoint(q, t);
      var ox = (SG.hash2(i + b.seed, 73) - 0.5) * W * 0.32, oy = (SG.hash2(i + b.seed, 75) - 0.5) * W * 0.32;
      g.fillStyle = 'rgba(150,120,70,0.35)'; g.beginPath(); g.arc(p.x + ox, p.y + oy, 1.1 * R / 100, 0, TAU); g.fill();
    }
    /* 노란 껍질 층: 아래쪽에만 얇게 남아 들려 올라간다 */
    if (b.peel < 1) {
      var t0 = SG.clamp(b.peel, 0, 1);
      bananaStrokePath(g, q, t0, 1, 20);
      g.strokeStyle = v.skinLo; g.lineWidth = W; g.stroke();
      bananaStrokePath(g, q, t0, 1, 20);
      g.strokeStyle = v.skin; g.lineWidth = W * 0.86; g.stroke();
      bananaStrokePath(g, q, t0, 1.02, 20);
      g.strokeStyle = v.skinHi; g.lineWidth = W * 0.34; g.stroke();
      bananaStrokePath(g, q, t0 + 0.012, 0.992, 20);
      g.strokeStyle = 'rgba(190,140,16,0.30)'; g.lineWidth = Math.max(1.4, R * 0.022); g.stroke();
      if (t0 > 0.001) {
        var ep = qpoint(q, t0), ep2 = qpoint(q, Math.min(0.999, t0 + 0.012));
        var ang = Math.atan2(ep2.y - ep.y, ep2.x - ep.x) + Math.PI / 2;
        g.save(); g.translate(ep.x, ep.y); g.rotate(ang);
        g.fillStyle = '#fffbe8'; ellipse(g, 0, 0, W * 0.47, W * 0.12); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.65)'; ellipse(g, -W * 0.12, -W * 0.02, W * 0.20, W * 0.03); g.fill();
        g.restore();
      }
    }
    var tp = qpoint(q, 1);
    g.fillStyle = '#8a6a2a'; ellipse(g, tp.x, tp.y, W * 0.16, W * 0.10); g.fill();
    if (b.crownDone) { var tt = qpoint(q, 0); g.fillStyle = '#a8842c'; ellipse(g, tt.x, tt.y, W * 0.14, W * 0.10); g.fill(); }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 🍑 복숭아 — 통째로 노란 복숭아 살 위로 분홍 껍질이 사르르 들려 벗겨진다 */
  Renderer.prototype._drawPeach = function (g, b, v, L) {
    var cx = L.cx, cy = L.cy, rx = L.rx, ry = L.ry, R = L.R, i;
    var N = SG.berryStrips(v), dA = TAU / N, rot = -Math.PI / 2 + 0.10;
    var peachClip = function () { peachPathFn(g, cx, cy, rx, ry); };
    g.fillStyle = 'rgba(110,62,40,0.20)';
    ellipse(g, cx + rx * 0.06, cy + ry * 0.94, rx * 0.90, R * 0.22); g.fill();
    /* 노란빛 복숭아 살 — 온전한 알맹이 */
    var fl = g.createRadialGradient(cx - rx * 0.28, cy - ry * 0.32, R * 0.05, cx, cy, rx * 1.06);
    fl.addColorStop(0, '#fff5d0'); fl.addColorStop(0.36, v.fleshA); fl.addColorStop(1, v.fleshB);
    g.fillStyle = fl; peachPathFn(g, cx, cy, rx, ry); g.fill();
    g.save(); peachClip(); g.clip();
    for (i = 0; i < 16; i++) {
      var a = rot + i * TAU / 16;
      g.strokeStyle = 'rgba(255,120,96,0.20)'; g.lineWidth = Math.max(1.6, R * 0.026);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * rx * 0.18, cy + Math.sin(a) * ry * 0.18);
      g.quadraticCurveTo(cx + Math.cos(a + 0.12) * rx * 0.62, cy + Math.sin(a + 0.12) * ry * 0.62, cx + Math.cos(a) * rx * 0.96, cy + Math.sin(a) * ry * 0.96);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.46)'; ellipse(g, cx - rx * 0.34, cy - ry * 0.40, rx * 0.24, ry * 0.09); g.fill();
    g.fillStyle = 'rgba(255,244,210,0.55)'; ellipse(g, cx, cy, rx * 0.09, ry * 0.09); g.fill();
    g.restore();
    /* 얇은 복숭아 껍질 층 */
    if (b.stripsPeeled < N) {
      var sk = g.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      sk.addColorStop(0, v.skinHi); sk.addColorStop(0.55, v.skin); sk.addColorStop(1, v.skinLo);
      peelWindowFill(g, L, b.peel, sk, peachClip, { x0: cx - rx * 1.3, y0: cy - ry * 1.3, w: rx * 2.6, h: ry * 2.6 });
      var ws = peelWindowState(L, b.peel);
      g.save(); peachClip(); g.clip();
      var bl = g.createRadialGradient(cx + rx * 0.34, cy - ry * 0.10, R * 0.05, cx + rx * 0.34, cy - ry * 0.10, rx * 0.90);
      bl.addColorStop(0, 'rgba(255,111,134,0.62)'); bl.addColorStop(1, 'rgba(255,111,134,0)');
      g.fillStyle = bl; g.fillRect(cx - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
      var sd = 113 + b.seed * 31;
      for (i = 0; i < 130; i++) {
        var pa = SG.hash2(i + sd, 3) * TAU, pr = Math.sqrt(SG.hash2(i + sd, 7)) * 0.95;
        var px = cx + Math.cos(pa) * rx * pr, py = cy + Math.sin(pa) * ry * pr;
        if (inPeelWindow(ws, px, py)) continue;
        g.fillStyle = (i % 2 === 0) ? 'rgba(255,244,228,0.44)' : 'rgba(190,86,80,0.20)';
        g.beginPath(); g.arc(px, py, (0.8 + 1.4 * SG.hash2(i + sd, 11)) * (R / 95), 0, TAU); g.fill();
      }
      g.strokeStyle = 'rgba(190,70,72,0.32)'; g.lineWidth = Math.max(2, R * 0.03); g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + rx * 0.02, cy - ry * 0.78); g.quadraticCurveTo(cx - rx * 0.12, cy, cx + rx * 0.03, cy + ry * 0.94); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.30)'; ellipse(g, cx - rx * 0.40, cy - ry * 0.48, rx * 0.22, ry * 0.08); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(176,64,60,0.55)'; g.lineWidth = 1.9; peachPathFn(g, cx, cy, rx, ry); g.stroke();
      drawPeelLip(g, L, b.peel, v);
    } else {
      g.fillStyle = 'rgba(255,255,255,0.36)'; ellipse(g, cx - rx * 0.34, cy - ry * 0.44, rx * 0.18, ry * 0.08); g.fill();
    }
    if (!b.crownDone) this._drawCrown(g, v, L);
  };

  /* 유리 그릇 — 지금까지 깐 과일이 종류별로 담긴다 */
  Renderer.prototype._drawBowl = function (g, b, L, v) {
    var bx = L.bowlX, by = L.bowlY, br = L.bowlR, i;
    g.fillStyle = 'rgba(50,70,64,0.20)';
    ellipse(g, bx + 3, by + br * 0.55, br * 1.02, br * 0.30); g.fill();
    g.fillStyle = 'rgba(226,242,246,0.42)';
    ellipse(g, bx, by, br, br * 0.70); g.fill();
    var list = [];
    if (b.bowlList && b.bowlList.length) list = b.bowlList.slice(-6);
    else if (b.bowl > 0) { var n0 = Math.min(b.bowl, 6); for (i = 0; i < n0; i++) list.push(b.variety); }
    var slots = [[-0.42, 0.10], [0.02, 0.06], [0.44, 0.12], [-0.22, -0.22], [0.24, -0.20], [0.0, 0.34]];
    for (i = 0; i < list.length; i++) {
      var mv = SG.berryVarietyById(list[i]);
      drawMiniFruit(g, mv, bx + slots[i][0] * br, by + slots[i][1] * br, br * 0.30);
    }
    g.fillStyle = 'rgba(232,246,250,0.30)';
    g.beginPath(); g.arc(bx, by + br * 0.06, br, 0.12 * Math.PI, 0.88 * Math.PI); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    ellipse(g, bx, by, br, br * 0.70); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.50)'; g.lineWidth = 1.3;
    g.beginPath(); g.arc(bx, by, br * 0.82, 0.15 * Math.PI, 0.62 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    ellipse(g, bx - br * 0.42, by - br * 0.30, br * 0.16, br * 0.07); g.fill();
  };

  Renderer.prototype._drawBerryScene = function (g) {
    var b = this.berry, v = SG.berryVarietyById(b.variety);
    var L = SG.berryLayout(this.w, this.h, b.variety);
    if (v.kind === 'citrus') this._drawCitrus(g, b, v, L);
    else if (v.kind === 'apple') this._drawApple(g, b, v, L);
    else if (v.kind === 'kiwi') this._drawKiwi(g, b, v, L);
    else if (v.kind === 'banana') this._drawBanana(g, b, v, L);
    else if (v.kind === 'peach') this._drawPeach(g, b, v, L);
    else this._drawBlueberry(g, b, v, L);
    this._drawBowl(g, b, L, v);
  };
  /* 껍질 까기 안내 화살표 — 다음에 벗길 자리를 반짝이며 가리킨다 */
  function drawPeelCueArrow(f, x, y, s, ang, color) {
    f.save(); f.translate(x, y); f.rotate(ang);
    f.fillStyle = color; f.strokeStyle = 'rgba(110,64,10,0.7)'; f.lineWidth = Math.max(1.2, s * 0.15); f.lineJoin = 'round';
    f.beginPath();
    f.moveTo(s * 0.95, 0); f.lineTo(-s * 0.05, -s * 0.72); f.lineTo(-s * 0.05, -s * 0.28); f.lineTo(-s * 0.95, -s * 0.28);
    f.lineTo(-s * 0.95, s * 0.28); f.lineTo(-s * 0.05, s * 0.28); f.lineTo(-s * 0.05, s * 0.72); f.closePath(); f.fill(); f.stroke();
    f.restore();
  }
  Renderer.prototype._drawBerryFx = function (now) {
    var f = this.fxc, i;
    /* 다음에 벗길 자리(꼭지 또는 다음 껍질 조각)에 반짝이는 안내 링 + 화살표 */
    if (this.mode === 'berry' && this.berry.phase !== 'done') {
      var bcv = SG.berryVarietyById(this.berry.variety);
      var Lc = SG.berryLayout(this.w, this.h, this.berry.variety);
      var pulse = 0.5 + 0.5 * Math.sin(now / 210);
      if (!this.berry.crownDone) {
        var cyc = Lc.crownY + Lc.R * 0.06;
        f.strokeStyle = 'rgba(255,205,90,' + (0.5 + pulse * 0.45).toFixed(3) + ')';
        f.lineWidth = 3.4; f.beginPath(); f.arc(Lc.crownX, cyc, Lc.R * (0.74 + pulse * 0.10), 0, TAU); f.stroke();
        f.strokeStyle = 'rgba(255,240,190,' + (0.35 + pulse * 0.35).toFixed(3) + ')';
        f.lineWidth = 1.6; f.beginPath(); f.arc(Lc.crownX, cyc, Lc.R * (0.90 + pulse * 0.12), 0, TAU); f.stroke();
        drawPeelCueArrow(f, Lc.crownX, cyc - Lc.R * (1.22 + pulse * 0.10), Lc.R * 0.26, Math.PI / 2, '#ffd35e');
      } else {
        var Nq = SG.berryStrips(bcv), idxq = Math.min(Nq - 1, this.berry.stripsPeeled);
        var pxq, pyq, axq, ayq, angq;
        if (SG.berryRub(bcv) === 'down') {
          var qq = qpoint(bananaCurve(Lc), (idxq + 0.5) / Nq);
          pxq = qq.x - Lc.rx * 0.10; pyq = qq.y;
          axq = pxq + Lc.rx * 0.92; ayq = pyq; angq = Math.PI;
        } else {
          var aq = -Math.PI / 2 + 0.10 + (idxq + 0.5) * TAU / Nq;
          pxq = Lc.cx + Math.cos(aq) * Lc.rx * 0.84; pyq = Lc.cy + Math.sin(aq) * Lc.ry * 0.84;
          axq = Lc.cx + Math.cos(aq) * Lc.rx * 1.46; ayq = Lc.cy + Math.sin(aq) * Lc.ry * 1.46;
          angq = aq + Math.PI;
        }
        var beat = 1 + pulse * 0.22;
        f.fillStyle = 'rgba(255,232,170,' + (0.28 + pulse * 0.25).toFixed(3) + ')';
        f.beginPath(); f.arc(pxq, pyq, Lc.R * 0.30 * beat, 0, TAU); f.fill();
        f.strokeStyle = 'rgba(255,214,110,' + (0.75 + pulse * 0.25).toFixed(3) + ')';
        f.lineWidth = 3.2; f.beginPath(); f.arc(pxq, pyq, Lc.R * (0.20 + pulse * 0.07), 0, TAU); f.stroke();
        f.strokeStyle = 'rgba(255,246,214,0.95)'; f.lineWidth = 2.0;
        f.beginPath(); f.arc(pxq, pyq, Lc.R * (0.09 + pulse * 0.02), 0, TAU); f.stroke();
        drawPeelCueArrow(f, axq + Math.cos(angq) * Lc.R * (0.10 + pulse * 0.10), ayq + Math.sin(angq) * Lc.R * (0.10 + pulse * 0.10), Lc.R * 0.24, angq, '#ffd35e');
      }
    }
    if (this.crownFly) {
      var cf = this.crownFly, q = (now - cf.t0) / cf.dur;
      if (q >= 0 && q < 1) {
        var tt = (now - cf.t0) / 1000;
        var x = cf.x + cf.vx * tt, y = cf.y + cf.vy * tt + 420 * tt * tt;
        f.save(); f.translate(x, y); f.rotate(cf.rot + cf.vr * tt);
        f.globalAlpha = q > 0.65 ? Math.max(0, (1 - q) / 0.35) : 1;
        if (!cf.kind || cf.kind === 'berry') {
          star5Path(f, 0, 0, cf.r, cf.r * 0.45, 5);
          f.fillStyle = cf.color || '#2c3654'; f.fill();
          f.fillStyle = 'rgba(255,255,255,0.45)'; ellipse(f, -cf.r * 0.2, -cf.r * 0.28, cf.r * 0.22, cf.r * 0.10); f.fill();
        } else {
          f.fillStyle = cf.color || (cf.kind === 'kiwi' ? '#7a5530' : '#5f9a43');
          ellipse(f, 0, 0, cf.r * 0.62, cf.r * 0.30); f.fill();
          f.strokeStyle = (cf.kind === 'apple' || cf.kind === 'banana') ? '#8a6a2a' : '#5a7a2a';
          f.lineWidth = Math.max(2, cf.r * 0.16); f.lineCap = 'round';
          f.beginPath(); f.moveTo(-cf.r * 0.6, cf.r * 0.1); f.lineTo(cf.r * 0.55, -cf.r * 0.12); f.stroke();
          f.fillStyle = 'rgba(255,255,255,0.38)'; ellipse(f, -cf.r * 0.15, -cf.r * 0.08, cf.r * 0.24, cf.r * 0.08); f.fill();
        }
        f.restore(); f.globalAlpha = 1;
      } else if (q >= 1) this.crownFly = null;
    }
    /* 사과: 나선 껍질 리본이 빙글빙글 풀려 나가는 궤적 */
    if (this.mode === 'berry' && this.spiralT0) {
      var vv = SG.berryVarietyById(this.berry.variety);
      var dt = now - this.spiralT0;
      if (vv.spiral && dt >= 0 && dt < 950 && this.berry.phase === 'peel' && this.berry.peel > 0) {
        var Ls = SG.berryLayout(this.w, this.h, this.berry.variety);
        var rotS = -Math.PI / 2 + 0.10, eaS = rotS + this.berry.peel * TAU;
        var fadeS = Math.max(0, 1 - dt / 950) * 0.9;
        f.save(); f.globalAlpha = fadeS; f.lineCap = 'round';
        for (var ps = 0; ps < 2; ps++) {
          f.beginPath();
          for (var k = 0; k <= 26; k++) {
            var u = k / 26, ang = eaS + u * 2.45, rad = Ls.rx * (0.58 + 0.62 * u);
            var sx2 = Ls.cx + Math.cos(ang) * rad, sy2 = Ls.cy + Math.sin(ang) * rad * (Ls.ry / Ls.rx);
            if (k === 0) f.moveTo(sx2, sy2); else f.lineTo(sx2, sy2);
          }
          f.strokeStyle = ps === 0 ? vv.skin : vv.pith;
          f.lineWidth = ps === 0 ? Math.max(6, Ls.R * 0.13) : Math.max(2.4, Ls.R * 0.05);
          f.stroke();
        }
        f.restore(); f.globalAlpha = 1;
      }
    }
    for (i = 0; i < this.curls.length; i++) {
      var cu = this.curls[i], p = (now - cu.t0) / cu.dur;
      if (p < 0 || p >= 1) continue;
      var a = cu.a + p * cu.dir * 1.5;
      var rad = cu.r0 + p * cu.r0 * 0.42;
      var px = cu.cx + Math.cos(a) * rad, py = cu.cy + Math.sin(a) * rad + p * p * cu.r0 * 0.55;
      f.save(); f.translate(px, py); f.rotate(a + p * cu.dir * 2.2);
      f.globalAlpha = p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1;
      f.lineCap = 'round';
      f.strokeStyle = cu.skin; f.lineWidth = cu.w;
      f.beginPath(); f.arc(0, 0, cu.len, 0.15 + p * 3.2, 0.15 + p * 3.2 + 1.9); f.stroke();
      f.strokeStyle = cu.hi; f.lineWidth = cu.w * 0.38;
      f.beginPath(); f.arc(0, 0, cu.len, 0.15 + p * 3.2, 0.15 + p * 3.2 + 1.4); f.stroke();
      f.restore(); f.globalAlpha = 1;
    }
    var kept = [];
    for (var k2 = 0; k2 < this.curls.length; k2++) if (now < this.curls[k2].t0 + this.curls[k2].dur) kept.push(this.curls[k2]);
    this.curls = kept;
  };
  Renderer.prototype.redrawBerry = function () {
    if (this.mode !== 'berry' || !this.w) return;
    this.redrawAll();
  };
  Renderer.prototype.setBerryVariety = function (id) {
    var v = SG.berryVarietyById(id);
    this.berry = SG.newBerryState(v.id, this.berry ? { bowl: this.berry.bowl, bowlList: this.berry.bowlList, score: this.berry.score, comboIdx: this.berry.comboIdx, fever: this.berry.fever, seed: this.berry.seed } : null);
    this.curls.length = 0; this.crownFly = null; this.crumbs.length = 0; this._berryPrev = null; this.spiralT0 = 0;
    if (this.mode === 'berry') this.redrawBerry();
    return v.id;
  };
  Renderer.prototype.resetBerry = function () {
    this.berry = SG.newBerryState(this.berry.variety, this.berry);
    this.curls.length = 0; this.crownFly = null; this.ripples.length = 0; this.pops.length = 0; this.sparks.length = 0; this._berryPrev = null; this.spiralT0 = 0;
    if (this.mode === 'berry') this.redrawBerry();
    return this.berry;
  };
  Renderer.prototype.berryInfo = function () {
    var b = this.berry, v = SG.berryVarietyById(b.variety);
    return { variety: b.variety, label: v.label, icon: v.icon, kind: v.kind, sound: v.sound, strips: SG.berryStrips(v), rub: SG.berryRub(v), crownDone: b.crownDone, peel: b.peel, stripsPeeled: b.stripsPeeled, phase: b.phase, bowl: b.bowl, bowlList: b.bowlList ? b.bowlList.slice() : [], score: b.score, comboIdx: b.comboIdx, comboMul: SG.berryComboMul(b.comboIdx), fever: b.fever, ice: v.ice };
  };
  Renderer.prototype.tapBerryCrown = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var b = this.berry, L = SG.berryLayout(this.w, this.h, b.variety), v = SG.berryVarietyById(b.variety);
    if (b.crownDone) return { ok: false, reason: 'done' };
    if (!SG.berryCrownHit(L, x, y)) return { ok: false, reason: 'miss' };
    b.crownDone = true; b.phase = 'peel';
    var crownCy = L.crownY + L.R * 0.06;
    this.crownFly = {
      x: L.crownX, y: crownCy, vx: (x - L.cx) * 1.8 + 90, vy: -210, rot: 0, vr: 9, r: L.R * 0.24, t0: this._now, dur: 900,
      kind: v.kind,
      color: v.kind === 'berry' ? (v.ice ? '#bfe6fa' : '#2c3654') : (v.kind === 'kiwi' ? '#7a5530' : ((v.kind === 'apple' || v.kind === 'banana') ? '#8a6a2a' : '#5f9a43'))
    };
    this.addPopText(L.crownX, L.crownY - L.R * 0.16, v.crownWord, v.crownInk, 24);
    this.addSparkles(L.crownX, crownCy, 8, v.spark);
    this.addRipple(L.crownX, crownCy, { maxR: L.R * 0.7, dur: 420, color: v.ripple, alpha: 0.8 });
    this.stats.berryCrowns++;
    this.redrawBerry();
    var pitch = (v.crownPitch || (v.ice ? 1150 : 860)) + SG.hash2(b.seed * 3 + 1, 9) * 160;
    return { ok: true, kind: 'crown', ice: !!v.ice, fruit: v.kind, sound: v.sound, pan: SG.panFromX(L.cx, this.w), pitch: pitch };
  };
  Renderer.prototype.hintBerryCrown = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var b = this.berry, L = SG.berryLayout(this.w, this.h, b.variety), v = SG.berryVarietyById(b.variety);
    this.addPopText(L.crownX, L.crownY - L.R * 0.14, v.crownHint || '꼭지를 뾱!', v.crownInk || '#42506f', 17);
    this.addRipple(L.crownX, L.crownY + L.R * 0.06, { maxR: L.R * 0.55, dur: 420, color: v.ripple || '214,224,240', alpha: 0.6 });
    return { ok: false, hint: true, pan: SG.panFromX(x, this.w) };
  };
  Renderer.prototype.peelBerry = function (x, y, now, extraPx) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var b = this.berry, L = SG.berryLayout(this.w, this.h, b.variety), v = SG.berryVarietyById(b.variety);
    if (!b.crownDone) return { ok: false, reason: 'crown' };
    if (b.phase === 'done') return { ok: false, reason: 'done' };
    if (!this._berryPrev) { this._berryPrev = { x: x, y: y }; return { ok: true, strips: 0, progress: b.peel, done: false, pan: SG.panFromX(x, this.w), level: 0.3, fruit: v.sound }; }
    var dx = x - this._berryPrev.x, dy = y - this._berryPrev.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    this._berryPrev = { x: x, y: y };
    if (dist < 0.5 && !(extraPx > 0)) return { ok: true, strips: 0, progress: b.peel, done: false, pan: SG.panFromX(x, this.w), level: 0.3, fruit: v.sound };
    var N = SG.berryStrips(v), rub = SG.berryRub(v);
    var gain = (rub === 'down' ? Math.abs(dy) * (dy >= 0 ? 1 : 0.25) : dist) + (extraPx > 0 ? extraPx : 0);
    /* 쉽게 까기: 너그러운 문지름 반경 안이면 1.6배 · 78% 만 벗겨도 새까맣게 마무리 팡! */
    var gainRate = SG.berryRubHit(L, x, y) ? SG.BERRY.easyGain : 0.9;
    b.peel = SG.clamp(b.peel + (gain * gainRate) / (L.R * SG.berryWrap(v)), 0, 1);
    if (b.peel >= SG.BERRY.autoFinishAt) b.peel = 1;
    var wantStrips = Math.min(N, Math.floor(b.peel * N + 0.00001));
    var newStrips = 0;
    var rot = -Math.PI / 2 + 0.10, dA = TAU / N;
    while (b.stripsPeeled < wantStrips) {
      var idx = b.stripsPeeled;
      if (rub === 'down') {
        var qb = bananaCurve(L), tp = qpoint(qb, (idx + 0.5) / N);
        this.curls.push({ a: Math.PI / 2, dir: (idx % 2 === 0) ? 1 : -1, cx: tp.x, cy: tp.y, r0: L.R * 0.26, len: L.R * 0.34, w: Math.max(5, L.R * 0.15), skin: v.skin, hi: v.skinHi, t0: this._now, dur: 820 });
        this.addSparkles(tp.x + L.rx * 0.4, tp.y, 2, v.spark);
      } else {
        var a = rot + (idx + 0.5) * dA;
        var spiral = !!v.spiral;
        this.curls.push({
          a: a, dir: (idx % 2 === 0) ? 1 : -1, cx: L.cx, cy: L.cy,
          r0: L.rx * (spiral ? 0.90 : 0.96),
          len: L.R * (spiral ? 0.46 : (v.kind === 'kiwi' ? 0.20 : 0.24)),
          w: Math.max(4, L.R * (spiral ? 0.14 : (v.kind === 'kiwi' ? 0.09 : 0.11))),
          skin: v.skin, hi: spiral ? v.pith : v.skinHi, t0: this._now, dur: spiral ? 980 : (780 + (idx % 3) * 120)
        });
        this.addSparkles(L.cx + Math.cos(a) * L.rx * 0.9, L.cy + Math.sin(a) * L.ry * 0.9, 2, v.spark);
      }
      b.stripsPeeled++;
      newStrips++;
      /* 첫 조각과 세 조각마다 벗기는 소리 글자 */
      if (idx === 0 || idx % 3 === 0) {
        if (rub === 'down') {
          var qp = qpoint(bananaCurve(L), 0.5);
          this.addPopText(qp.x + L.rx * 1.0, qp.y + (idx - 1.5) * 14, v.peelWord, v.crownInk, 16);
        } else {
          var wA = rot + (idx + 0.5) * dA;
          this.addPopText(L.cx + Math.cos(wA) * L.rx * 0.86, L.cy + Math.sin(wA) * L.ry * 0.86 - 8, v.peelWord, v.crownInk, 16);
        }
      }
    }
    if (this.curls.length > 26) this.curls.splice(0, this.curls.length - 26);
    if (v.spiral && b.peel > 0) this.spiralT0 = this._now;
    var done = false, burst = null;
    if (b.peel >= 1 && b.phase !== 'done') { done = true; burst = this._finishBerry(L, v, b); }
    if (newStrips > 0 || done) this.redrawBerry();
    this.stats.berryPeels += newStrips;
    return { ok: true, strips: newStrips, progress: b.peel, done: done, burst: burst, pan: SG.panFromX(x, this.w), level: SG.clamp(0.3 + dist / 40, 0, 1), fruit: v.sound, peelWord: v.peelWord };
  };
  /* 몸통을 톡톡 두드려도 껍질이 조금씩 벗겨진다 (아이들이 쉽게!) */
  Renderer.prototype.tapBerryBody = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var b = this.berry, L = SG.berryLayout(this.w, this.h, b.variety), v = SG.berryVarietyById(b.variety);
    if (!b.crownDone) return { ok: false, reason: 'crown' };
    if (b.phase === 'done') return { ok: false, reason: 'done' };
    if (!SG.berryRubHit(L, x, y)) return { ok: false, reason: 'miss', pan: SG.panFromX(x, this.w) };
    this._berryPrev = { x: x, y: y };
    return this.peelBerry(x, y, this._now, L.R * SG.berryWrap(v) * SG.BERRY.tapGain);
  };
  Renderer.prototype._finishBerry = function (L, v, b) {
    b.phase = 'done'; b.doneAt = this._now;
    b.comboIdx = Math.min(SG.BERRY.comboMuls.length - 1, b.comboIdx + 1);
    var feverStarted = false;
    if (b.comboIdx >= SG.BERRY.feverAt && !b.fever) { b.fever = 1; feverStarted = true; }
    var mul = SG.berryComboMul(b.comboIdx);
    var gained = 100 * mul * v.scoreMul * (b.fever ? 2 : 1);
    b.bowl++; b.score += gained;
    if (!b.bowlList) b.bowlList = [];
    b.bowlList.push(v.id);
    this.stats.berryDone++;
    this.addPopText(L.cx, L.cy - L.ry * 0.55, v.burstWord, v.burstInk, v.kind === 'berry' ? 30 : 26);
    this.addPopText(L.cx, L.cy + L.ry * 0.42, '+' + gained + (feverStarted ? ' 피버!' : ' ×' + mul), '#3a3350', 18);
    this.addSparkles(L.cx, L.cy, 22, v.spark);
    this.addCrumbs(L.cx, L.cy, v.kind === 'berry' ? 10 : 16, v.droplet, v.kind === 'berry' ? 1.3 : 1.5);
    this.addRipple(L.cx, L.cy, { maxR: Math.max(L.rx, L.ry) * 1.9, dur: 620, color: v.ripple, alpha: 0.9 });
    this.addRipple(L.cx, L.cy, { maxR: Math.max(L.rx, L.ry) * 1.3, dur: 560, color: v.ripple2, alpha: 0.7, delay: 90 });
    return { gained: gained, comboIdx: b.comboIdx, comboMul: mul, fever: !!b.fever, feverStarted: feverStarted, bowl: b.bowl, score: b.score, variety: v.id, fruit: v.kind, sound: v.sound };
  };
  Renderer.prototype.berryAutoReset = function (now) {
    var b = this.berry;
    if (b.phase !== 'done') return false;
    if (b.doneAt && now - b.doneAt >= 1500) { this.resetBerry(); return true; }
    return false;
  };

  /* ---------- 메모리 카드 맞추기 (무광 리넨·우드 카드 + 아기자기한 아이콘 8종) ---------- */
  function drawMemoryIcon(g, id, cx, cy, s, color) {
    var i, gr;
    if (id === 'choco') {
      var b = s * 0.86;
      for (var rr = 0; rr < 2; rr++) for (var cc = 0; cc < 2; cc++) {
        var bx = cx + (cc - 0.5) * (b + s * 0.14), by = cy + (rr - 0.5) * (b + s * 0.14);
        gr = g.createLinearGradient(bx - b / 2, by - b / 2, bx + b / 2, by + b / 2);
        gr.addColorStop(0, '#8a5634'); gr.addColorStop(1, '#4e2c18');
        g.fillStyle = gr; roundRectPath(g, bx - b / 2, by - b / 2, b, b, b * 0.16); g.fill();
        g.fillStyle = 'rgba(255,235,210,0.30)'; roundRectPath(g, bx - b / 2 + b * 0.12, by - b / 2 + b * 0.12, b * 0.76, b * 0.22, b * 0.08); g.fill();
      }
    } else if (id === 'berry') {
      gr = g.createRadialGradient(cx - s * 0.3, cy - s * 0.32, s * 0.06, cx, cy, s * 0.95);
      gr.addColorStop(0, '#b7c8ea'); gr.addColorStop(0.5, '#5b6c9a'); gr.addColorStop(1, '#2e3858');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy + s * 0.10, s * 0.82, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.30)'; g.beginPath(); g.arc(cx, cy + s * 0.10, s * 0.82, 0, TAU); g.fill();
      g.fillStyle = '#2c3654'; star5Path(g, cx, cy - s * 0.74, s * 0.34, s * 0.14, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.62)'; ellipse(g, cx - s * 0.30, cy - s * 0.10, s * 0.18, s * 0.11); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(cx + s * 0.32, cy + s * 0.34, s * 0.07, 0, TAU); g.fill();
    } else if (id === 'cup') {
      g.fillStyle = '#e9e1d2'; ellipse(g, cx, cy + s * 0.66, s * 0.92, s * 0.22); g.fill();
      g.strokeStyle = '#ddd3c0'; g.lineWidth = s * 0.20; g.lineCap = 'round';
      g.beginPath(); g.arc(cx + s * 0.62, cy + s * 0.08, s * 0.28, -1.15, 1.25); g.stroke();
      gr = g.createLinearGradient(cx - s * 0.6, 0, cx + s * 0.6, 0);
      gr.addColorStop(0, '#fffdf7'); gr.addColorStop(0.5, '#f1eadc'); gr.addColorStop(1, '#c8bda9');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(cx - s * 0.62, cy - s * 0.22);
      g.bezierCurveTo(cx - s * 0.62, cy + s * 0.34, cx - s * 0.38, cy + s * 0.58, cx, cy + s * 0.58);
      g.bezierCurveTo(cx + s * 0.38, cy + s * 0.58, cx + s * 0.62, cy + s * 0.34, cx + s * 0.62, cy - s * 0.22);
      g.closePath(); g.fill();
      g.fillStyle = '#fffdf8'; ellipse(g, cx, cy - s * 0.22, s * 0.62, s * 0.18); g.fill();
      g.fillStyle = '#9a5f2c'; ellipse(g, cx, cy - s * 0.20, s * 0.49, s * 0.13); g.fill();
      g.strokeStyle = 'rgba(255,250,240,0.55)'; g.lineWidth = s * 0.085; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - s * 0.10, cy - s * 0.50); g.bezierCurveTo(cx - s * 0.24, cy - s * 0.72, cx + s * 0.08, cy - s * 0.84, cx - s * 0.06, cy - s * 1.06); g.stroke();
    } else if (id === 'pencil') {
      g.save(); g.translate(cx, cy); g.rotate(-0.72);
      var pw = s * 0.40, ph = s * 1.56;
      g.fillStyle = '#e6b84e'; roundRectPath(g, -pw / 2, -ph / 2 + s * 0.20, pw, ph - s * 0.42, s * 0.04); g.fill();
      g.fillStyle = 'rgba(255,240,200,0.50)'; g.fillRect(-pw * 0.22, -ph / 2 + s * 0.22, pw * 0.16, ph - s * 0.46);
      g.fillStyle = 'rgba(120,80,20,0.25)'; g.fillRect(pw * 0.14, -ph / 2 + s * 0.22, pw * 0.20, ph - s * 0.46);
      g.fillStyle = '#f0d7ab'; g.beginPath(); g.moveTo(-pw / 2, -ph / 2 + s * 0.20); g.lineTo(0, -ph / 2 - s * 0.16); g.lineTo(pw / 2, -ph / 2 + s * 0.20); g.closePath(); g.fill();
      g.fillStyle = '#3c3530'; g.beginPath(); g.moveTo(-pw * 0.20, -ph / 2 - s * 0.02); g.lineTo(0, -ph / 2 - s * 0.16); g.lineTo(pw * 0.20, -ph / 2 - s * 0.02); g.closePath(); g.fill();
      g.fillStyle = '#d9a0a0'; roundRectPath(g, -pw / 2, ph / 2 - s * 0.24, pw, s * 0.24, s * 0.05); g.fill();
      g.fillStyle = '#b8bcc4'; g.fillRect(-pw / 2, ph / 2 - s * 0.33, pw, s * 0.11);
      g.restore();
    } else if (id === 'pebble') {
      gr = g.createRadialGradient(cx - s * 0.3, cy - s * 0.32, s * 0.08, cx, cy, s * 0.95);
      gr.addColorStop(0, '#d9d2c6'); gr.addColorStop(0.55, '#a29786'); gr.addColorStop(1, '#6c6355');
      g.fillStyle = gr; ellipse(g, cx, cy + s * 0.04, s * 0.86, s * 0.68); g.fill();
      g.fillStyle = 'rgba(255,250,238,0.35)'; ellipse(g, cx - s * 0.26, cy - s * 0.24, s * 0.34, s * 0.18); g.fill();
      g.strokeStyle = 'rgba(70,52,32,0.30)'; g.lineWidth = s * 0.08; g.beginPath(); g.arc(cx, cy + s * 0.08, s * 0.70, 0.35, Math.PI - 0.35); g.stroke();
    } else if (id === 'duck') {
      g.fillStyle = '#f4cc4f'; ellipse(g, cx - s * 0.06, cy + s * 0.26, s * 0.78, s * 0.52); g.fill();
      g.beginPath(); g.arc(cx + s * 0.44, cy - s * 0.28, s * 0.40, 0, TAU); g.fill();
      g.strokeStyle = '#e9b93c'; g.lineWidth = s * 0.10; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - s * 0.16, cy + s * 0.10); g.lineTo(cx + s * 0.30, cy + s * 0.10); g.stroke();
      g.strokeStyle = '#e9b93c'; g.lineWidth = s * 0.11; g.beginPath(); g.moveTo(cx - s * 0.42, cy + s * 0.22); g.quadraticCurveTo(cx - s * 0.30, cy + s * 0.36, cx - s * 0.14, cy + s * 0.28); g.stroke();
      g.fillStyle = '#f08a2c'; g.beginPath(); g.moveTo(cx + s * 0.80, cy - s * 0.22); g.lineTo(cx + s * 1.10, cy - s * 0.10); g.lineTo(cx + s * 0.80, cy - s * 0.02); g.closePath(); g.fill();
      g.fillStyle = '#2e2a26'; g.beginPath(); g.arc(cx + s * 0.52, cy - s * 0.34, s * 0.065, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; ellipse(g, cx - s * 0.30, cy + s * 0.10, s * 0.26, s * 0.14); g.fill();
    } else if (id === 'cloud') {
      g.fillStyle = '#eef4fa';
      g.beginPath(); g.arc(cx - s * 0.46, cy + s * 0.14, s * 0.42, 0, TAU); g.fill();
      g.beginPath(); g.arc(cx + s * 0.02, cy - s * 0.12, s * 0.56, 0, TAU); g.fill();
      g.beginPath(); g.arc(cx + s * 0.50, cy + s * 0.14, s * 0.40, 0, TAU); g.fill();
      g.fillStyle = '#dbe7f2'; roundRectPath(g, cx - s * 0.76, cy + s * 0.12, s * 1.56, s * 0.42, s * 0.21); g.fill();
      g.strokeStyle = '#8aa4bd'; g.lineWidth = s * 0.10; g.lineCap = 'round';
      g.beginPath(); g.arc(cx - s * 0.46, cy + s * 0.14, s * 0.42, 0.5 * Math.PI, 1.4 * Math.PI); g.stroke();
      g.beginPath(); g.arc(cx + s * 0.02, cy - s * 0.12, s * 0.56, 1.08 * Math.PI, 1.72 * Math.PI); g.stroke();
      g.beginPath(); g.arc(cx + s * 0.50, cy + s * 0.14, s * 0.40, 1.6 * Math.PI, 2.5 * Math.PI); g.stroke();
      g.strokeStyle = '#dbe7f2'; g.lineWidth = s * 0.16; g.beginPath(); g.moveTo(cx - s * 0.60, cy + s * 0.54); g.lineTo(cx + s * 0.64, cy + s * 0.54); g.stroke();
    } else if (id === 'star') {
      gr = g.createRadialGradient(cx - s * 0.2, cy - s * 0.25, s * 0.05, cx, cy, s * 0.95);
      gr.addColorStop(0, '#ffe89a'); gr.addColorStop(1, '#e0a52e');
      g.fillStyle = gr; star5Path(g, cx, cy, s * 0.92, s * 0.42, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; ellipse(g, cx - s * 0.2, cy - s * 0.22, s * 0.16, s * 0.1); g.fill();
    } else if (id === 'moon') {
      g.fillStyle = '#f2e6b8'; g.beginPath(); g.arc(cx, cy, s * 0.82, 0, TAU); g.fill();
      g.fillStyle = '#fbf7ee'; g.beginPath(); g.arc(cx + s * 0.34, cy - s * 0.16, s * 0.70, 0, TAU); g.fill();
      g.fillStyle = 'rgba(190,170,120,0.5)'; g.beginPath(); g.arc(cx - s * 0.34, cy + s * 0.10, s * 0.14, 0, TAU); g.fill(); g.beginPath(); g.arc(cx - s * 0.20, cy + s * 0.42, s * 0.10, 0, TAU); g.fill();
    } else if (id === 'leaf') {
      g.save(); g.translate(cx, cy); g.rotate(-0.5);
      gr = g.createLinearGradient(-s * 0.8, 0, s * 0.8, 0); gr.addColorStop(0, '#8fd05a'); gr.addColorStop(1, '#3f8a4a');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-s * 0.9, 0); g.quadraticCurveTo(0, -s * 0.85, s * 0.95, 0); g.quadraticCurveTo(0, s * 0.85, -s * 0.9, 0); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(232,255,200,0.75)'; g.lineWidth = s * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(-s * 0.78, 0); g.lineTo(s * 0.82, 0); g.stroke();
      g.lineWidth = s * 0.05; for (var li = -2; li <= 2; li++) { if (li === 0) continue; g.beginPath(); g.moveTo(li * s * 0.18, 0); g.lineTo(li * s * 0.28, -Math.sign(li) * s * 0.22); g.stroke(); }
      g.restore();
    } else if (id === 'heart') {
      gr = g.createLinearGradient(cx - s * 0.8, cy - s * 0.8, cx + s * 0.8, cy + s * 0.8); gr.addColorStop(0, '#ff9aa8'); gr.addColorStop(1, '#d24a60');
      g.fillStyle = gr; g.beginPath();
      g.moveTo(cx, cy + s * 0.82); g.bezierCurveTo(cx - s * 1.25, cy - s * 0.05, cx - s * 0.75, cy - s * 0.95, cx, cy - s * 0.32);
      g.bezierCurveTo(cx + s * 0.75, cy - s * 0.95, cx + s * 1.25, cy - s * 0.05, cx, cy + s * 0.82); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)'; ellipse(g, cx - s * 0.34, cy - s * 0.34, s * 0.20, s * 0.12); g.fill();
    } else {
      /* maple 단풍잎 */
      g.strokeStyle = '#8a4a2a'; g.lineWidth = s * 0.12; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx + s * 0.10, cy + s * 0.34); g.lineTo(cx - s * 0.14, cy + s * 0.94); g.stroke();
      gr = g.createLinearGradient(cx - s, cy - s, cx + s, cy + s);
      gr.addColorStop(0, '#e8834a'); gr.addColorStop(1, '#b2502c');
      g.fillStyle = gr; star5Path(g, cx, cy - s * 0.06, s * 0.98, s * 0.46, 5); g.fill();
      g.strokeStyle = 'rgba(120,48,22,0.50)'; g.lineWidth = s * 0.06;
      g.beginPath(); g.moveTo(cx, cy + s * 0.30); g.lineTo(cx, cy - s * 0.40); g.moveTo(cx, cy + s * 0.10); g.lineTo(cx - s * 0.36, cy - s * 0.18); g.moveTo(cx, cy + s * 0.10); g.lineTo(cx + s * 0.36, cy - s * 0.18); g.stroke();
      g.fillStyle = 'rgba(255,230,200,0.30)'; ellipse(g, cx - s * 0.20, cy - s * 0.28, s * 0.18, s * 0.12); g.fill();
    }
  }

  Renderer.prototype._drawMemoryCard = function (g, L, idx, now) {
    var gm = this.memory, card = gm.cards[idx];
    var c = idx % L.cols, r = Math.floor(idx / L.cols);
    var x = L.x0 + c * (L.cellW + L.gap), y = L.y0 + r * (L.cellH + L.gap);
    var w = L.cellW, h = L.cellH, cx = x + w / 2, cy = y + h / 2;
    var rad = Math.max(5, w * 0.10);
    g.fillStyle = 'rgba(58,50,36,0.22)';
    roundRectPath(g, x + 2, y + h * 0.045, w, h, rad); g.fill();
    var anim = card.anim && now < card.anim.t0 + card.anim.dur ? card.anim : null;
    if (card.anim && !anim) card.anim = null;
    var peekOn = gm.peeking && now < gm.peekT0 + gm.peekMs;
    var showFront = card.state !== 'down' || peekOn;
    var sx = 1, sy = 1, shx = 0, glow = 0;
    if (anim) {
      var p = Math.max(0, (now - anim.t0) / anim.dur);
      if (anim.kind === 'flip') { showFront = p >= 0.5; sx = p < 0.5 ? 1 - p * 2 : (p - 0.5) * 2; }
      else if (anim.kind === 'flipback') { showFront = p < 0.5; sx = p < 0.5 ? 1 - p * 2 : (p - 0.5) * 2; }
      else if (anim.kind === 'match') { sy = 1 + 0.07 * Math.sin(Math.PI * p); sx = sy; glow = Math.sin(Math.PI * p); }
      else if (anim.kind === 'miss') { shx = Math.sin(p * Math.PI * 4) * 4 * (1 - p); }
    }
    g.save();
    g.translate(cx + shx, cy); g.scale(Math.max(0.04, sx), sy); g.translate(-cx, -cy);
    if (showFront) {
      var fg = g.createLinearGradient(x, y, x + w, y + h);
      fg.addColorStop(0, '#fbf7ee'); fg.addColorStop(1, '#efe6d4');
      g.fillStyle = fg; roundRectPath(g, x, y, w, h, rad); g.fill();
      g.strokeStyle = card.color; g.lineWidth = Math.max(1.8, w * 0.032);
      roundRectPath(g, x + 1.5, y + 1.5, w - 3, h - 3, rad - 1); g.stroke();
      if (card.state === 'matched') {
        g.strokeStyle = 'rgba(95,122,99,0.85)'; g.lineWidth = Math.max(2.4, w * 0.045);
        roundRectPath(g, x + 1.5, y + 1.5, w - 3, h - 3, rad - 1); g.stroke();
        g.fillStyle = 'rgba(95,122,99,0.94)';
        g.beginPath(); g.arc(x + w - rad * 0.9, y + rad * 0.9, Math.max(4, w * 0.075), 0, TAU); g.fill();
        g.strokeStyle = '#fff8ee'; g.lineWidth = 1.6; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x + w - rad * 0.9 - 3, y + rad * 0.9); g.lineTo(x + w - rad * 0.9 - 0.6, y + rad * 0.9 + 2.6); g.lineTo(x + w - rad * 0.9 + 3.4, y + rad * 0.9 - 2.4); g.stroke();
      }
      drawMemoryIcon(g, card.icon, cx, cy, Math.min(w, h) * 0.27, card.color);
    } else {
      var bg = g.createLinearGradient(x, y, x + w, y + h);
      bg.addColorStop(0, '#b4885c'); bg.addColorStop(0.55, '#93663f'); bg.addColorStop(1, '#74492a');
      g.fillStyle = bg; roundRectPath(g, x, y, w, h, rad); g.fill();
      g.strokeStyle = 'rgba(255,230,196,0.16)'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(x + w * 0.14, y + h * 0.30); g.lineTo(x + w * 0.86, y + h * 0.27); g.stroke();
      g.beginPath(); g.moveTo(x + w * 0.14, y + h * 0.72); g.lineTo(x + w * 0.86, y + h * 0.75); g.stroke();
      g.strokeStyle = 'rgba(255,238,212,0.30)'; g.lineWidth = 1.3;
      roundRectPath(g, x + w * 0.09, y + h * 0.09, w * 0.82, h * 0.82, rad * 0.7); g.stroke();
      var dm = Math.min(w, h) * 0.15;
      g.fillStyle = 'rgba(255,236,206,0.30)';
      g.beginPath(); g.moveTo(cx, cy - dm * 1.4); g.lineTo(cx + dm, cy); g.lineTo(cx, cy + dm * 1.4); g.lineTo(cx - dm, cy); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,244,226,0.55)';
      g.beginPath(); g.moveTo(cx, cy - dm * 0.62); g.lineTo(cx + dm * 0.44, cy); g.lineTo(cx, cy + dm * 0.62); g.lineTo(cx - dm * 0.44, cy); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,235,205,0.35)'; g.lineWidth = 1.6;
      roundRectPath(g, x + 2.5, y + 2.5, w - 5, h - 5, rad - 1); g.stroke();
    }
    if (glow > 0) {
      g.strokeStyle = 'rgba(255,224,150,' + (glow * 0.85).toFixed(2) + ')'; g.lineWidth = Math.max(2.5, w * 0.055);
      roundRectPath(g, x - 2, y - 2, w + 4, h + 4, rad + 2); g.stroke();
    }
    g.restore();
  };
  Renderer.prototype._drawMemoryScene = function (g) {
    var gm = this.memory, now = this._now || 0;
    var L = SG.memoryLayout(this.w, this.h, gm.cols, gm.rows);
    for (var i = 0; i < gm.cards.length; i++) this._drawMemoryCard(g, L, i, now);
    if (gm.peeking && now < gm.peekT0 + gm.peekMs) {
      /* 2초 미리보기 카운트다운 표시 */
      var left = Math.max(0, (gm.peekT0 + gm.peekMs - now) / 1000);
      var label = '👀 2초 미리보기! ' + left.toFixed(1) + '초';
      var pw = Math.min(L.gw, 190), ph = 30, px = this.w / 2 - pw / 2, py = Math.max(4, L.y0 - 36);
      g.fillStyle = 'rgba(38,52,44,0.82)';
      roundRectPath(g, px, py, pw, ph, 15); g.fill();
      g.fillStyle = '#e8f6ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 13px Pretendard, "Apple SD Gothic Neo", sans-serif';
      g.fillText(label, this.w / 2, py + ph / 2 + 0.5);
      g.fillStyle = 'rgba(255,255,255,0.30)'; roundRectPath(g, px + 8, py + ph - 6, pw - 16, 3, 1.5); g.fill();
      g.fillStyle = '#8fd0a0'; roundRectPath(g, px + 8, py + ph - 6, Math.max(3, (pw - 16) * (left / (gm.peekMs / 1000))), 3, 1.5); g.fill();
    }
  };
  Renderer.prototype.redrawMemory = function () {
    if (this.mode !== 'memory' || !this.w) return;
    this.redrawAll();
  };
  Renderer.prototype.setMemoryLevel = function (id) {
    var lv = SG.memoryLevelById(id);
    this.memory = SG.newMemoryGame(lv.id, this.memory.seed + 5);
    this.ripples.length = 0; this.pops.length = 0; this.sparks.length = 0;
    if (this.mode === 'memory') this.redrawMemory();
    return lv.id;
  };
  Renderer.prototype.resetMemory = function () {
    this.memory = SG.newMemoryGame(this.memory.level, this.memory.seed + 13);
    this.ripples.length = 0; this.pops.length = 0; this.sparks.length = 0;
    if (this.mode === 'memory') this.redrawMemory();
    return this.memory;
  };
  Renderer.prototype.memoryInfo = function () {
    var gm = this.memory;
    return { level: gm.level, cols: gm.cols, rows: gm.rows, pairs: gm.pairs, moves: gm.moves, matched: gm.matched, done: gm.done, elapsedMs: gm.elapsedMs, firstPick: gm.firstPick, needPeek: gm.needPeek, peeking: gm.peeking, peekT0: gm.peekT0, peekMs: gm.peekMs };
  };
  Renderer.prototype.startMemoryPeek = function (now) {
    var gm = this.memory;
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    gm.needPeek = false; gm.peeking = true; gm.peekT0 = this._now; gm.lockUntil = this._now + gm.peekMs;
    gm.startedAt = 0; gm.firstPick = -1;
    var L = SG.memoryLayout(this.w, this.h, gm.cols, gm.rows);
    this.addPopText(this.w / 2, Math.max(24, L.y0 - 14), '2초 미리보기!', '#5c7a52', 18);
    this.redrawMemory();
    return gm;
  };
  Renderer.prototype.memoryPickAt = function (x, y) {
    var L = SG.memoryLayout(this.w, this.h, this.memory.cols, this.memory.rows);
    return SG.memoryCardAt(L, x, y);
  };
  Renderer.prototype.memoryPick = function (idx, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var gm = this.memory;
    if (idx < 0 || idx >= gm.cards.length) return { ok: false, reason: 'outside' };
    if (gm.done) return { ok: false, reason: 'done' };
    if (gm.needPeek) { this.startMemoryPeek(this._now); return { ok: false, reason: 'peek' }; }
    if (gm.peeking) return { ok: false, reason: 'peek' };
    if (this._now < gm.lockUntil) return { ok: false, reason: 'locked' };
    var card = gm.cards[idx];
    if (card.state !== 'down') return { ok: false, reason: 'face' };
    var L = SG.memoryLayout(this.w, this.h, gm.cols, gm.rows);
    var c = idx % gm.cols;
    var pan = SG.panFromX(L.x0 + (c + 0.5) * (L.cellW + L.gap), this.w);
    var pitch = 300 + SG.hash2(idx * 7 + 1, gm.seed + 3) * 240;
    this.stats.memPicks++;
    if (!gm.startedAt) gm.startedAt = this._now;
    if (gm.firstPick < 0) {
      gm.firstPick = idx;
      card.state = 'up';
      card.anim = { kind: 'flip', t0: this._now, dur: SG.MEMORY.flipMs };
      this.redrawMemory();
      return { ok: true, kind: 'flip', idx: idx, pan: pan, pitch: pitch };
    }
    var a = gm.firstPick, first = gm.cards[a];
    card.state = 'up';
    card.anim = { kind: 'flip', t0: this._now, dur: SG.MEMORY.flipMs };
    gm.moves++;
    gm.firstPick = -1;
    if (first.icon === card.icon) {
      first.state = 'matched'; card.state = 'matched';
      first.anim = { kind: 'match', t0: this._now + 140, dur: SG.MEMORY.matchAnimMs };
      card.anim = { kind: 'match', t0: this._now + 140, dur: SG.MEMORY.matchAnimMs };
      gm.matched++;
      var done = gm.matched >= gm.pairs;
      if (done) {
        gm.done = true; gm.elapsedMs = Math.max(0, this._now - gm.startedAt);
        gm.lockUntil = this._now + 400;
        this.addSparkles(L.x0 + L.gw / 2, L.y0 + L.gh / 2, 26, ['#e8a33d', '#5d9c74', '#5b8fc7', '#e2634a', '#f2d16b', '#fff3da']);
        this.addPopText(L.x0 + L.gw / 2, L.y0 + L.gh * 0.42, '완성! ✨', '#5c7a52', 26);
        this.addRipple(L.x0 + L.gw / 2, L.y0 + L.gh / 2, { maxR: Math.max(L.gw, L.gh) * 0.62, dur: 700, color: '255,236,180', alpha: 0.85 });
        this.stats.memWins++;
      } else {
        gm.lockUntil = this._now + SG.MEMORY.matchLockMs;
      }
      this.redrawMemory();
      return { ok: true, kind: 'match', idx: idx, pair: [a, idx], done: done, moves: gm.moves, elapsedMs: gm.elapsedMs, pan: pan, pitch: pitch };
    }
    first.anim = { kind: 'miss', t0: this._now, dur: SG.MEMORY.missLockMs };
    card.anim = { kind: 'miss', t0: this._now, dur: SG.MEMORY.missLockMs };
    gm.pending = [a, idx];
    gm.lockUntil = this._now + SG.MEMORY.missLockMs;
    this.redrawMemory();
    return { ok: true, kind: 'miss', idx: idx, pair: [a, idx], moves: gm.moves, pan: pan, pitch: pitch };
  };
  Renderer.prototype.memoryTick = function (now) {
    var gm = this.memory;
    if (gm.needPeek) { this.startMemoryPeek(now); return true; }
    if (gm.peeking) {
      if (now < gm.peekT0 + gm.peekMs) return true;
      /* 2초 미리보기 끝 → 모두 뒷면으로 뒤집힌다 */
      gm.peeking = false;
      gm.lockUntil = Math.max(gm.lockUntil, now) + 300;
      for (var k = 0; k < gm.cards.length; k++) {
        var ck = gm.cards[k];
        if (ck.state === 'down') ck.anim = { kind: 'flipback', t0: now + (k % 5) * 14, dur: SG.MEMORY.flipBackMs };
      }
      this.redrawMemory();
      return true;
    }
    if (gm.pending && now >= gm.lockUntil) {
      var a = gm.pending[0], b = gm.pending[1];
      gm.pending = null;
      if (gm.cards[a] && gm.cards[a].state === 'up') { gm.cards[a].state = 'down'; gm.cards[a].anim = { kind: 'flipback', t0: now, dur: SG.MEMORY.flipBackMs }; }
      if (gm.cards[b] && gm.cards[b].state === 'up') { gm.cards[b].state = 'down'; gm.cards[b].anim = { kind: 'flipback', t0: now, dur: SG.MEMORY.flipBackMs }; }
      this.redrawMemory();
      return true;
    }
    return false;
  };
  Renderer.prototype.memoryAnimActive = function (now) {
    var gm = this.memory;
    if (gm.needPeek || gm.peeking) return true;
    if (gm.pending && now < gm.lockUntil + SG.MEMORY.flipBackMs) return true;
    for (var i = 0; i < gm.cards.length; i++) {
      var an = gm.cards[i].anim;
      if (an && now < an.t0 + an.dur) return true;
    }
    return false;
  };

  /* ---------- 필름(강화유리) 붙이기 ---------- */
  Renderer.prototype._drawFilmScene = function (g) {
    var st = this.film, L = SG.filmLayout(this.w, this.h), now = this._now || 0, i;
    /* 그림자 · 본체 */
    g.fillStyle = 'rgba(50,56,64,0.28)';
    roundRectPath(g, L.x0 + 5, L.y0 + L.h * 0.02 + 8, L.w, L.h, L.r); g.fill();
    var body = g.createLinearGradient(L.x0, L.y0, L.x0 + L.w, L.y0 + L.h);
    body.addColorStop(0, '#474c56'); body.addColorStop(0.5, '#2c3037'); body.addColorStop(1, '#1b1e24');
    g.fillStyle = body; roundRectPath(g, L.x0, L.y0, L.w, L.h, L.r); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.6;
    roundRectPath(g, L.x0 + 2, L.y0 + 2, L.w - 4, L.h - 4, L.r - 2); g.stroke();
    /* 화면 */
    var scr = g.createLinearGradient(L.sx0, L.sy0, L.sx0 + L.sw, L.sy0 + L.sh);
    scr.addColorStop(0, '#26313e'); scr.addColorStop(0.5, '#1b2530'); scr.addColorStop(1, '#2c3a48');
    g.fillStyle = scr; roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.fill();
    var glow1 = g.createRadialGradient(L.sx0 + L.sw * 0.3, L.sy0 + L.sh * 0.25, 4, L.sx0 + L.sw * 0.3, L.sy0 + L.sh * 0.25, L.sw * 0.9);
    glow1.addColorStop(0, 'rgba(140,180,220,0.28)'); glow1.addColorStop(1, 'rgba(140,180,220,0)');
    g.fillStyle = glow1; roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.fill();
    var glow2 = g.createRadialGradient(L.sx0 + L.sw * 0.8, L.sy0 + L.sh * 0.8, 4, L.sx0 + L.sw * 0.8, L.sy0 + L.sh * 0.8, L.sw * 1.0);
    glow2.addColorStop(0, 'rgba(220,170,140,0.24)'); glow2.addColorStop(1, 'rgba(220,170,140,0)');
    g.fillStyle = glow2; roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.fill();
    /* 펀치홀 카메라 */
    g.fillStyle = '#0e1116';
    g.beginPath(); g.arc(L.x0 + L.w / 2, L.sy0 + L.sh * 0.038, Math.max(2.5, L.sw * 0.028), 0, TAU); g.fill();
    /* 유리 반사 스트라이프 */
    g.save(); roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.beginPath(); g.moveTo(L.sx0 + L.sw * 0.10, L.sy0); g.lineTo(L.sx0 + L.sw * 0.44, L.sy0); g.lineTo(L.sx0 + L.sw * 0.06, L.sy0 + L.sh * 0.55); g.lineTo(L.sx0, L.sy0 + L.sh * 0.55); g.lineTo(L.sx0, L.sy0 + L.sh * 0.1); g.closePath(); g.fill();
    g.restore();

    if (st.step === 'dust') {
      /* 먼지 자국 (뽀얀 먼지 뭉치 + 티) */
      for (i = 0; i < st.dust.length; i++) {
        var d = st.dust[i];
        if (d.cleaned) continue;
        var px = L.sx0 + d.u * L.sw, py = L.sy0 + d.v * L.sh, pr = Math.max(5, d.r * L.sw);
        g.fillStyle = 'rgba(226,232,238,0.55)';
        g.beginPath(); g.arc(px - pr * 0.5, py + pr * 0.2, pr * 0.6, 0, TAU); g.fill();
        g.beginPath(); g.arc(px + pr * 0.45, py + pr * 0.28, pr * 0.52, 0, TAU); g.fill();
        g.beginPath(); g.arc(px, py - pr * 0.35, pr * 0.66, 0, TAU); g.fill();
        g.fillStyle = 'rgba(250,252,255,0.9)'; ellipse(g, px - pr * 0.2, py - pr * 0.15, pr * 0.20, pr * 0.14); g.fill();
        g.fillStyle = 'rgba(52,62,74,0.55)'; g.beginPath(); g.arc(px + pr * 0.18, py + pr * 0.10, Math.max(1.2, pr * 0.12), 0, TAU); g.fill();
      }
      /* 필름 대기 점선 윤곽 */
      if (g.setLineDash) g.setLineDash([6, 5]);
      g.strokeStyle = 'rgba(200,230,250,0.38)'; g.lineWidth = 1.4;
      roundRectPath(g, L.sx0 + 3, L.sy0 + 3, L.sw - 6, L.sh - 6, L.r * 0.6); g.stroke();
      if (g.setLineDash) g.setLineDash([]);
    } else if (st.step === 'apply') {
      /* 2단계: 강화유리 필름을 손가락으로 직접 끌어 화면에 맞춘다 */
      var fb = SG.filmApplyBox(L, st);
      var off = st.filmOff || { x: 0, y: 0 };
      var near = Math.sqrt(off.x * off.x + off.y * off.y) < SG.FILM.snapTol * 2.2;
      /* 목표 화면 네 모서리 가이드 브래킷 */
      var gx = L.sx0 + 4, gy = L.sy0 + 4, gw = L.sw - 8, gh2 = L.sh - 8;
      var gl = Math.max(14, L.sw * 0.16);
      g.strokeStyle = near ? 'rgba(110,230,180,0.95)' : 'rgba(150,215,250,0.85)';
      g.lineWidth = 2.6; g.lineCap = 'round';
      var cs = [[gx, gy, 1, 1], [gx + gw, gy, -1, 1], [gx, gy + gh2, 1, -1], [gx + gw, gy + gh2, -1, -1]];
      for (i = 0; i < 4; i++) {
        g.beginPath(); g.moveTo(cs[i][0] + cs[i][2] * gl, cs[i][1]); g.lineTo(cs[i][0], cs[i][1]); g.lineTo(cs[i][0], cs[i][1] + cs[i][3] * gl); g.stroke();
      }
      if (g.setLineDash) g.setLineDash([6, 5]);
      g.strokeStyle = 'rgba(200,230,250,0.34)'; g.lineWidth = 1.4;
      roundRectPath(g, L.sx0 + 3, L.sy0 + 3, L.sw - 6, L.sh - 6, L.r * 0.6); g.stroke();
      if (g.setLineDash) g.setLineDash([]);
      /* 목표 중심 십자선 + 자석 느낌 링 */
      var pulse = 0.5 + 0.5 * Math.sin(now / 240);
      g.strokeStyle = near ? 'rgba(130,240,190,' + (0.4 + 0.5 * pulse).toFixed(2) + ')' : 'rgba(255,255,255,' + (0.2 + 0.35 * pulse).toFixed(2) + ')';
      g.lineWidth = 2;
      g.beginPath(); g.arc(L.sx0 + L.sw / 2, L.sy0 + L.sh / 2, L.sw * 0.10 * (0.8 + 0.25 * pulse), 0, TAU); g.stroke();
      /* 손에 든 유리 필름 시트 */
      g.fillStyle = 'rgba(30,40,52,0.30)';
      roundRectPath(g, fb.x + 4, fb.y + 6, fb.w, fb.h, L.r * 0.6); g.fill();
      g.fillStyle = near ? 'rgba(170,240,215,0.20)' : 'rgba(190,225,250,0.18)';
      roundRectPath(g, fb.x, fb.y, fb.w, fb.h, L.r * 0.6); g.fill();
      g.save(); roundRectPath(g, fb.x, fb.y, fb.w, fb.h, L.r * 0.6); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.22)';
      g.beginPath(); g.moveTo(fb.x + fb.w * 0.08, fb.y); g.lineTo(fb.x + fb.w * 0.36, fb.y); g.lineTo(fb.x + fb.w * 0.04, fb.y + fb.h * 0.55); g.lineTo(fb.x, fb.y + fb.h * 0.55); g.lineTo(fb.x, fb.y + fb.h * 0.1); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.beginPath(); g.moveTo(fb.x + fb.w * 0.58, fb.y + fb.h); g.lineTo(fb.x + fb.w * 0.84, fb.y + fb.h); g.lineTo(fb.x + fb.w, fb.y + fb.h * 0.62); g.lineTo(fb.x + fb.w, fb.y + fb.h * 0.82); g.closePath(); g.fill();
      g.restore();
      g.strokeStyle = near ? 'rgba(160,248,215,0.95)' : 'rgba(232,246,255,0.85)'; g.lineWidth = 2;
      roundRectPath(g, fb.x, fb.y, fb.w, fb.h, L.r * 0.6); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1;
      roundRectPath(g, fb.x + 4, fb.y + 4, fb.w - 8, fb.h - 8, L.r * 0.5); g.stroke();
      /* 필름 위 붙는 손가락 손잡이 표시 */
      g.fillStyle = 'rgba(255,255,255,0.85)'; ellipse(g, fb.cx, fb.cy, L.sw * 0.075, L.sw * 0.075); g.fill();
      g.fillStyle = 'rgba(70,120,150,0.85)'; g.font = '700 ' + Math.round(L.sw * 0.075) + 'px Pretendard, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('↔', fb.cx, fb.cy + 1);
      if (near) {
        g.fillStyle = 'rgba(46,120,96,0.85)'; g.font = '700 13px Pretendard, sans-serif';
        g.fillText('거의 다 왔어요!', L.x0 + L.w / 2, L.y0 - 12);
      }
    } else {
      /* 필름 붙는 중 / 다 붙음 */
      var p = st.step === 'apply2' ? st.film : 1;
      var hCut = Math.max(0, Math.min(L.sh, L.sh * p));
      g.save(); roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.clip();
      var fg = g.createLinearGradient(L.sx0, L.sy0, L.sx0 + L.sw, L.sy0 + L.sh);
      fg.addColorStop(0, 'rgba(170,220,248,0.13)'); fg.addColorStop(0.5, 'rgba(255,255,255,0.20)'); fg.addColorStop(1, 'rgba(150,205,242,0.11)');
      g.fillStyle = fg; g.fillRect(L.sx0, L.sy0, L.sw, hCut);
      if (st.step === 'apply2') {
        g.fillStyle = 'rgba(200,240,255,0.45)'; g.fillRect(L.sx0, L.sy0 + hCut - 4, L.sw, 6);
        g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(L.sx0, L.sy0 + hCut, L.sw, 1.6);
      }
      g.restore();
      if (st.step === 'apply2') {
        g.fillStyle = 'rgba(230,246,255,' + (0.25 + (1 - p) * 0.25).toFixed(2) + ')';
        for (var k = 0; k < 4; k++) {
          var bx = L.sx0 + L.sw * (0.2 + 0.2 * k), by = L.sy0 + L.sh * (p + 0.04 + (k % 2) * 0.03);
          if (by < L.sy0 + L.sh - 4) { g.beginPath(); g.arc(bx, by, Math.max(2.5, L.sw * 0.02), 0, TAU); g.fill(); }
        }
      }
      /* 강화유리 엣지 */
      g.strokeStyle = 'rgba(225,246,255,0.65)'; g.lineWidth = 1.8;
      roundRectPath(g, L.sx0 + 2, L.sy0 + 2, L.sw - 4, L.sh - 4, L.r * 0.6); g.stroke();
      /* 기포들 */
      if (st.step === 'bubble' || st.step === 'apply2') {
        for (i = 0; i < st.bubbles.length; i++) {
          var b = st.bubbles[i];
          if (b.popped) continue;
          if (st.step === 'apply2' && b.v > st.film - 0.02) continue;
          var bpx = L.sx0 + b.u * L.sw, bpy = L.sy0 + b.v * L.sh, bpr = Math.max(4, b.r * L.sw);
          g.fillStyle = 'rgba(40,60,80,0.25)'; ellipse(g, bpx + 1.5, bpy + 2.2, bpr, bpr * 0.92); g.fill();
          g.fillStyle = 'rgba(226,246,255,0.24)'; g.beginPath(); g.arc(bpx, bpy, bpr, 0, TAU); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.86)'; g.lineWidth = 1.6; g.beginPath(); g.arc(bpx, bpy, bpr, 0, TAU); g.stroke();
          g.strokeStyle = 'rgba(180,225,245,0.65)'; g.lineWidth = 1.1; g.beginPath(); g.arc(bpx, bpy, bpr * 0.66, 2.2, 4.1); g.stroke();
          g.fillStyle = 'rgba(255,255,255,0.9)'; ellipse(g, bpx - bpr * 0.34, bpy - bpr * 0.36, bpr * 0.24, bpr * 0.16); g.fill();
        }
      }
      /* 완료 광택 쓸기 */
      if (st.step === 'done') {
        var sp = (now - st.doneAt) / SG.FILM.doneShineMs;
        if (sp >= 0 && sp < 1) {
          g.save(); roundRectPath(g, L.sx0, L.sy0, L.sw, L.sh, L.r * 0.72); g.clip();
          var sx = L.sx0 - L.sw * 0.5 + (L.sw * 2.0) * sp;
          var sg = g.createLinearGradient(sx - L.sw * 0.3, L.sy0, sx + L.sw * 0.3, L.sy0 + L.sh);
          sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sg;
          g.beginPath(); g.moveTo(sx - L.sw * 0.35, L.sy0); g.lineTo(sx + L.sw * 0.15, L.sy0); g.lineTo(sx - L.sw * 0.25, L.sy0 + L.sh); g.lineTo(sx - L.sw * 0.75, L.sy0 + L.sh); g.closePath(); g.fill();
          g.restore();
        }
      }
    }
  };
  Renderer.prototype.redrawFilm = function () {
    if (this.mode !== 'film' || !this.w) return;
    this.redrawAll();
  };
  Renderer.prototype.resetFilm = function (now) {
    if (now !== undefined) this._now = now;
    this.film = SG.newFilmState(this.film.seed + 11);
    this._filmGrab = null;
    this.ripples.length = 0; this.pops.length = 0; this.sparks.length = 0; this.crumbs.length = 0;
    if (this.mode === 'film') this.redrawFilm();
    return this.film;
  };
  Renderer.prototype.filmInfo = function () {
    var st = this.film;
    var dustLeft = 0, bubLeft = 0, i;
    for (i = 0; i < st.dust.length; i++) if (!st.dust[i].cleaned) dustLeft++;
    for (i = 0; i < st.bubbles.length; i++) if (!st.bubbles[i].popped) bubLeft++;
    var off = st.filmOff || { x: 0, y: 0 };
    return { step: st.step, dustLeft: dustLeft, dustTotal: st.dust.length, cleaned: st.cleaned, film: st.film, bubblesLeft: bubLeft, bubbleTotal: st.bubbles.length, popped: st.popped, done: st.step === 'done', elapsedMs: st.elapsedMs, score: st.score, combo: st.combo, offX: off.x, offY: off.y, aligned: SG.filmAligned(st) };
  };
  /* 2단계 수동 필름 붙이기: 필름을 손가락으로 끌어 화면에 맞추면 짝 붙는다 */
  Renderer.prototype.filmDragStart = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var st = this.film, L = SG.filmLayout(this.w, this.h), off = st.filmOff || { x: 0, y: 0 };
    this._filmGrab = { px: x, py: y, ox: off.x, oy: off.y };
    return { kind: 'grab', step: st.step, cx: L.sx0 + L.sw / 2 + off.x * L.sw, cy: L.sy0 + L.sh / 2 + off.y * L.sh, pan: SG.panFromX(x, this.w), level: 0.4 }; 
  };
  Renderer.prototype.filmDragMove = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var st = this.film, L = SG.filmLayout(this.w, this.h), pan = SG.panFromX(x, this.w);
    if (st.step !== 'apply' || !this._filmGrab) return { kind: 'none', step: st.step, pan: pan };
    var g0 = this._filmGrab;
    var nx = SG.clamp(g0.ox + (x - g0.px) / L.sw, -0.55, 0.55);
    var ny = SG.clamp(g0.oy + (y - g0.py) / L.sh, -0.55, 0.55);
    st.filmOff = { x: nx, y: ny };
    if (SG.filmAligned(st)) {
      st.filmOff = { x: 0, y: 0 };
      st.step = 'apply2'; st.film = 0; st.filmT0 = this._now; st.stepT0 = this._now;
      if (!st.startedAt) st.startedAt = this._now;
      this._filmGrab = null;
      this.addPopText(L.x0 + L.w / 2, L.sy0 + L.sh * 0.46, '딱! 잘 붙었어요', '#3f6a8a', 17);
      this.addSparkles(L.sx0 + L.sw / 2, L.sy0 + L.sh / 2, 8, ['#ffffff', '#bfeaff', '#fff3c8']);
      this.addRipple(L.sx0 + L.sw / 2, L.sy0 + L.sh / 2, { maxR: L.sw * 0.7, dur: 360, color: '200,236,250', alpha: 0.8 });
      this.redrawFilm();
      return { kind: 'apply', snapped: true, step: st.step, pan: pan };
    }
    this.redrawFilm();
    return { kind: 'drag', snapped: false, step: st.step, off: st.filmOff, near: Math.sqrt(nx * nx + ny * ny) < SG.FILM.snapTol * 2.2, pan: pan, level: SG.clamp(0.3 + Math.abs(y - g0.py) / 60, 0, 1) };
  };
  Renderer.prototype.filmWipe = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var st = this.film, L = SG.filmLayout(this.w, this.h), n = SG.filmToNorm(L, x, y), pan = SG.panFromX(x, this.w);
    if (st.step !== 'dust') return { kind: 'none', step: st.step, pan: pan };
    var idx = SG.filmDustHit(st, n);
    if (idx >= 0) {
      st.dust[idx].cleaned = true; st.cleaned++;
      this.stats.filmWipes++;
      var px = L.sx0 + st.dust[idx].u * L.sw, py = L.sy0 + st.dust[idx].v * L.sh;
      this.addSparkles(px, py, 6, ['#ffffff', '#cfe6f5', '#fff3da']);
      this.addRipple(px, py, { maxR: 34, dur: 380, color: '220,240,252', alpha: 0.7 });
      if (!st.startedAt) st.startedAt = this._now;
      var done = st.cleaned >= st.dust.length;
      if (done) {
        st.step = 'apply'; st.stepT0 = this._now;
        this.addPopText(L.x0 + L.w / 2, L.sy0 + L.sh * 0.48, '반짝! 이제 필름을 붙여요', '#3f6a8a', 16);
      }
      this.redrawFilm();
      return { kind: 'wipe', cleaned: true, idx: idx, step: st.step, done: done, pan: pan, level: 0.85 };
    }
    return { kind: 'wipe', cleaned: false, step: st.step, done: false, pan: pan, level: 0.4 };
  };
  Renderer.prototype.filmTap = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var st = this.film, pan = SG.panFromX(x, this.w);
    if (st.step === 'apply') return { kind: 'hint', step: st.step, pan: pan };
    if (st.step === 'bubble') return this.filmPush(x, y, now);
    return { kind: 'none', step: st.step, pan: pan };
  };
  Renderer.prototype.filmTick = function (now) {
    var st = this.film;
    if (st.step === 'apply2') {
      var p = SG.clamp((now - st.filmT0) / SG.FILM.adhesionMs, 0, 1);
      st.film = p;
      if (p >= 1) {
        var L = SG.filmLayout(this.w, this.h);
        st.step = 'bubble'; st.stepT0 = now; st.film = 1;
        this.addPopText(L.x0 + L.w / 2, L.y0 - 8, '스르르륵~', '#3f6a8a', 18);
        this.redrawFilm();
        return 'bubble';
      }
      this.redrawFilm();
      return 'anim';
    }
    if (st.step === 'done' && now - st.doneAt < SG.FILM.doneShineMs + 200) { this.redrawFilm(); return 'shine'; }
    return null;
  };
  Renderer.prototype.filmAnimActive = function (now) {
    var st = this.film;
    if (st.step === 'apply2') return true;
    if (st.step === 'done' && now - st.doneAt < SG.FILM.doneShineMs + 200) return true;
    return false;
  };
  Renderer.prototype.filmPush = function (x, y, now) {
    if (now !== undefined) this._now = now;
    this._now = this._now || 0;
    var st = this.film, L = SG.filmLayout(this.w, this.h), n = SG.filmToNorm(L, x, y), pan = SG.panFromX(x, this.w);
    if (st.step !== 'bubble') return { kind: 'none', step: st.step, pan: pan };
    var idx = SG.filmBubbleHit(st, n, 0.06);
    if (idx < 0) return { kind: 'squeeze', step: st.step, pan: pan, level: 0.5 };
    var b = st.bubbles[idx];
    b.popped = true; st.popped++;
    st.score += 10 + st.popped * 2;
    this.stats.filmPops++;
    var bpx = L.sx0 + b.u * L.sw, bpy = L.sy0 + b.v * L.sh, bpr = Math.max(4, b.r * L.sw);
    var word = st.popped % 3 === 1 ? '톡!' : (st.popped % 3 === 2 ? '팡!' : '슥!');
    this.addPopText(bpx, bpy - bpr - 6, word, '#33738e', 18);
    this.addSparkles(bpx, bpy, 7, ['#dff4ff', '#9fd8f0', '#ffffff', '#fff3c8']);
    this.addRipple(bpx, bpy, { maxR: bpr * 3.4, dur: 440, color: '200,236,250', alpha: 0.85 });
    var left = st.bubbles.length - st.popped;
    var finished = left <= 0;
    if (finished) {
      st.step = 'done'; st.doneAt = this._now; st.elapsedMs = Math.max(0, this._now - st.startedAt);
      st.combo = st.popped;
      this.stats.filmPerfects++;
      this.addPopText(L.x0 + L.w / 2, L.sy0 + L.sh * 0.50, '100% 완벽 밀착! ✨', '#246f7c', 22);
      this.addSparkles(L.x0 + L.w / 2, L.sy0 + L.sh * 0.5, 34, ['#ffffff', '#bfeaff', '#ffe9a8', '#c9f5e0', '#ffd6e8']);
      this.addRipple(L.x0 + L.w / 2, L.sy0 + L.sh * 0.5, { maxR: Math.max(L.w, L.h) * 0.55, dur: 720, color: '220,244,252', alpha: 0.9 });
    }
    this.redrawFilm();
    return { kind: 'pop', idx: idx, done: finished, bubblesLeft: left, popped: st.popped, score: st.score, elapsedMs: st.elapsedMs, combo: st.combo, pan: pan, index: st.popped - 1 };
  };

  Renderer.prototype.clearPrank = function () {
    this.sparks.length = 0; this.pops.length = 0; this.puffs.length = 0; this.ripples.length = 0; this.crumbs.length = 0; this.curls.length = 0; this.crownFly = null;
    this.impacts.length = 0; this.stampMarks.length = 0; this.shards.length = 0; this.dust.length = 0;
    return true;
  };
  /* 때리기·찢기·호루라기·뽁뽁·도장 자국 그리기 */
  Renderer.prototype._drawPrankToys = function (now) {
    var f = this.fxc, i;
    for (i = 0; i < this.impacts.length; i++) {
      var im = this.impacts[i], q = (now - im.t0) / im.dur;
      if (q < 0 || q >= 1) continue;
      if (im.kind === 'punch') {
        var rr = 20 + q * 70, alpha = 1 - q;
        f.save(); f.translate(im.x, im.y); f.rotate(im.rnd * 2);
        f.globalAlpha = alpha; f.fillStyle = 'rgba(255,170,90,0.85)';
        star5Path(f, 0, 0, rr, rr * 0.48, 8); f.fill();
        f.fillStyle = 'rgba(255,245,200,0.9)'; star5Path(f, 0, 0, rr * 0.55, rr * 0.26, 8); f.fill();
        f.restore(); f.globalAlpha = 1;
        f.strokeStyle = 'rgba(255,210,150,' + (alpha * 0.8).toFixed(2) + ')'; f.lineWidth = 3 * (1 - q * 0.5); f.lineCap = 'round';
        f.beginPath(); f.arc(im.x, im.y, 34 + q * 46, -0.7, 0.7); f.stroke();
        f.beginPath(); f.arc(im.x, im.y, 34 + q * 46, Math.PI - 0.7, Math.PI + 0.7); f.stroke();
        f.beginPath(); f.arc(im.x, im.y, 34 + q * 46, Math.PI / 2 - 0.6, Math.PI / 2 + 0.6); f.stroke();
      } else if (im.kind === 'tear') {
        for (var k = 0; k < 9; k++) {
          var ta = -0.9 + k * 0.22 + im.rnd, ts = 120 + k * 24;
          var tx = im.x + Math.cos(ta) * ts * q, ty = im.y + Math.sin(ta) * ts * q * 0.6 + 120 * q * q;
          f.save(); f.translate(tx, ty); f.rotate(ta + q * 5 * (k % 2 ? 1 : -1));
          f.globalAlpha = 1 - q; f.fillStyle = k % 2 ? '#fbf7ee' : '#e6edf4';
          f.fillRect(-7, -3, 14 + (k % 3) * 3, 6);
          f.fillStyle = 'rgba(90,110,130,0.35)'; f.fillRect(-7, -3, 14, 1.4);
          f.restore(); f.globalAlpha = 1;
        }
        f.strokeStyle = 'rgba(255,255,255,' + ((1 - q) * 0.9).toFixed(2) + ')'; f.lineWidth = 2.2; f.lineJoin = 'round';
        f.beginPath();
        for (var j = 0; j < 8; j++) { var px = im.x - 46 + j * 13, py = im.y - 20 + (j % 2 ? -9 : 9) * (1 - q) + q * (j - 4) * 2; if (j === 0) f.moveTo(px, py); else f.lineTo(px, py); }
        f.stroke();
      } else if (im.kind === 'whistle') {
        for (var w = 0; w < 3; w++) {
          var wq = (q + w * 0.2) % 1;
          f.strokeStyle = 'rgba(140,220,180,' + ((1 - wq) * 0.8).toFixed(2) + ')'; f.lineWidth = 2.4;
          f.beginPath(); f.arc(im.x, im.y, 16 + wq * 54, 0, TAU); f.stroke();
        }
        f.save(); f.globalAlpha = 1 - q; f.fillStyle = '#3f8a5f';
        f.font = '900 ' + Math.round(20 + 6 * Math.sin(q * Math.PI)) + 'px "Jua", Pretendard, sans-serif'; f.textAlign = 'center';
        f.fillText('♪', im.x - 26, im.y - 30 - q * 36); f.fillText('♫', im.x + 26, im.y - 22 - q * 30);
        f.restore(); f.globalAlpha = 1;
      } else if (im.kind === 'bubblewrap') {
        for (var b = 0; b < 6; b++) {
          var bq = Math.max(0, (q - b * 0.08) / 0.55);
          if (bq <= 0 || bq >= 1) continue;
          var ba = im.rnd * 6 + b * 1.05;
          var bx = im.x + Math.cos(ba) * (14 + (b % 3) * 20), by = im.y + Math.sin(ba) * (10 + (b % 2) * 18);
          var br = 9 + (b % 3) * 4;
          f.strokeStyle = 'rgba(255,255,255,' + ((1 - bq) * 0.9).toFixed(2) + ')'; f.lineWidth = 2;
          f.beginPath(); f.arc(bx, by, br * (1 + bq * 0.9), 0, TAU); f.stroke();
          f.strokeStyle = 'rgba(150,200,240,' + ((1 - bq) * 0.7).toFixed(2) + ')'; f.lineWidth = 1.4;
          for (var sp = 0; sp < 4; sp++) { var sa = sp / 4 * TAU + b; f.beginPath(); f.moveTo(bx + Math.cos(sa) * br * (0.9 + bq * 0.5), by + Math.sin(sa) * br * (0.9 + bq * 0.5)); f.lineTo(bx + Math.cos(sa) * br * (1.35 + bq * 0.9), by + Math.sin(sa) * br * (1.35 + bq * 0.9)); f.stroke(); }
        }
      }
    }
    var keptI = [];
    for (i = 0; i < this.impacts.length; i++) if (now < this.impacts[i].t0 + this.impacts[i].dur) keptI.push(this.impacts[i]);
    this.impacts = keptI;
    for (i = 0; i < this.stampMarks.length; i++) {
      var smk = this.stampMarks[i], sq2 = (now - smk.t0) / smk.dur;
      if (sq2 < 0 || sq2 >= 1) continue;
      var pop = sq2 < 0.12 ? 0.62 + (sq2 / 0.12) * 0.38 : 1;
      var sa2 = sq2 > 0.8 ? Math.max(0, (1 - sq2) / 0.2) : 1;
      f.save(); f.translate(smk.x, smk.y); f.rotate(smk.rot);
      f.scale(pop * (1 + 0.08 * Math.sin(sq2 * 24)), pop * (1 + 0.08 * Math.sin(sq2 * 24)));
      f.globalAlpha = sa2 * 0.88;
      f.strokeStyle = '#c23a3a'; f.lineWidth = smk.size * 0.16; f.beginPath(); f.arc(0, 0, smk.size, 0, TAU); f.stroke();
      f.lineWidth = smk.size * 0.07; f.beginPath(); f.arc(0, 0, smk.size * 0.78, 0, TAU); f.stroke();
      f.fillStyle = '#c23a3a'; f.font = '900 ' + Math.round(smk.size * 0.86) + 'px "Jua", Pretendard, sans-serif'; f.textAlign = 'center'; f.textBaseline = 'middle';
      f.fillText('쾅', 0, smk.size * 0.04);
      f.restore(); f.globalAlpha = 1;
    }
    var keptM = [];
    for (i = 0; i < this.stampMarks.length; i++) if (now < this.stampMarks[i].t0 + this.stampMarks[i].dur) keptM.push(this.stampMarks[i]);
    this.stampMarks = keptM;
  };
  Renderer.prototype._drawPrank = function (now) {
    var f = this.fxc, i;
    /* 방귀 퍼프 */
    for (i = 0; i < this.puffs.length; i++) {
      var pf = this.puffs[i], p = (now - pf.t0) / pf.dur;
      if (p < 0 || p >= 1) continue;
      var ease = 1 - Math.pow(1 - p, 2), a = (1 - p) * 0.55;
      f.fillStyle = 'rgba(150,176,104,' + (a * 0.55).toFixed(3) + ')';
      for (var k = 0; k < 6; k++) {
        var ang = k / 6 * TAU + p * 1.4;
        var rad = 10 + ease * 34;
        f.beginPath();
        f.arc(pf.x + Math.cos(ang) * rad * 0.9, pf.y + Math.sin(ang) * rad * 0.6 - ease * 26, 9 + ease * 10, 0, TAU);
        f.fill();
      }
      f.strokeStyle = 'rgba(226,244,196,' + (a * 0.8).toFixed(3) + ')';
      f.lineWidth = 2.2;
      f.beginPath(); f.arc(pf.x, pf.y - ease * 10, 12 + ease * 40, 0, TAU); f.stroke();
    }
    /* 반짝이 별 */
    for (i = 0; i < this.sparks.length; i++) {
      var sp = this.sparks[i], q = (now - sp.t0) / sp.dur;
      if (q < 0 || q >= 1) continue;
      var tt = (now - sp.t0) / 1000;
      var sx = sp.x + sp.vx * tt * (1 - q * 0.4), sy = sp.y + sp.vy * tt + 220 * tt * tt;
      var ss = sp.size * (0.6 + 0.5 * Math.min(1, q * 3)) * (1 - q * 0.3);
      f.save();
      f.translate(sx, sy); f.rotate(sp.rot + sp.vr * tt);
      f.globalAlpha = 1 - q;
      f.fillStyle = sp.color;
      f.beginPath(); f.moveTo(0, -ss * 1.5); f.lineTo(ss * 0.45, 0); f.lineTo(0, ss * 1.5); f.lineTo(-ss * 0.45, 0); f.closePath(); f.fill();
      f.beginPath(); f.moveTo(-ss * 1.5, 0); f.lineTo(0, -ss * 0.45); f.lineTo(ss * 1.5, 0); f.lineTo(0, ss * 0.45); f.closePath(); f.fill();
      f.restore(); f.globalAlpha = 1;
    }
    /* 만화식 팝 텍스트 */
    for (i = 0; i < this.pops.length; i++) {
      var pt = this.pops[i], r = (now - pt.t0) / pt.dur;
      if (r < 0 || r >= 1) continue;
      var sc = r < 0.18 ? (0.5 + (r / 0.18) * 0.7) : (1.2 - Math.min(1, (r - 0.18) / 0.82) * 0.15);
      var py = pt.y - (1 - Math.pow(1 - r, 2)) * 34;
      f.save();
      f.translate(pt.x, py); f.scale(sc, sc);
      f.globalAlpha = r < 0.7 ? 1 : Math.max(0, 1 - (r - 0.7) / 0.3);
      f.textAlign = 'center'; f.textBaseline = 'middle';
      f.font = '900 ' + pt.size + 'px "Jua", Pretendard, "Apple SD Gothic Neo", sans-serif';
      f.lineWidth = 4.5; f.strokeStyle = 'rgba(255,250,240,0.92)'; f.lineJoin = 'round';
      f.strokeText(pt.text, 0, 0);
      f.fillStyle = pt.color;
      f.fillText(pt.text, 0, 0);
      f.restore(); f.globalAlpha = 1;
    }
    var aliveS = [], aliveP = [], aliveF = [];
    for (i = 0; i < this.sparks.length; i++) if (now < this.sparks[i].t0 + this.sparks[i].dur) aliveS.push(this.sparks[i]);
    for (i = 0; i < this.pops.length; i++) if (now < this.pops[i].t0 + this.pops[i].dur) aliveP.push(this.pops[i]);
    for (i = 0; i < this.puffs.length; i++) if (now < this.puffs[i].t0 + this.puffs[i].dur) aliveF.push(this.puffs[i]);
    this.sparks = aliveS; this.pops = aliveP; this.puffs = aliveF;
  };

  Renderer.prototype.fxActive = function (now) {
    if (this.mode === 'rain') return true;
    if (this.mode === 'berry' && this.berry.phase !== 'done') return true;
    for (var i = 0; i < this.ripples.length; i++) {
      if (now < this.ripples[i].t0 + this.ripples[i].dur) return true;
    }
    for (var j = 0; j < this.sparks.length; j++) if (now < this.sparks[j].t0 + this.sparks[j].dur) return true;
    for (var k = 0; k < this.pops.length; k++) if (now < this.pops[k].t0 + this.pops[k].dur) return true;
    for (var m = 0; m < this.puffs.length; m++) if (now < this.puffs[m].t0 + this.puffs[m].dur) return true;
    for (var n = 0; n < this.crumbs.length; n++) if (now < this.crumbs[n].t0 + this.crumbs[n].dur) return true;
    for (var c2 = 0; c2 < this.curls.length; c2++) if (now < this.curls[c2].t0 + this.curls[c2].dur) return true;
    if (this.spiralT0 && now < this.spiralT0 + 950 && this.berry.phase === 'peel') return true;
    for (var s2 = 0; s2 < this.shards.length; s2++) if (now < this.shards[s2].t0 + this.shards[s2].dur) return true;
    for (var d2 = 0; d2 < this.dust.length; d2++) if (now < this.dust[d2].t0 + this.dust[d2].dur) return true;
    for (var im2 = 0; im2 < this.impacts.length; im2++) if (now < this.impacts[im2].t0 + this.impacts[im2].dur) return true;
    for (var sm2 = 0; sm2 < this.stampMarks.length; sm2++) if (now < this.stampMarks[sm2].t0 + this.stampMarks[sm2].dur) return true;
    if (this.crownFly && now < this.crownFly.t0 + this.crownFly.dur) return true;
    return false;
  };

  Renderer.prototype._drawRipples = function (now) {
    var f = this.fxc;
    var alive = 0;
    for (var i = 0; i < this.ripples.length; i++) {
      var rp = this.ripples[i];
      if (now < rp.t0) { alive++; continue; }
      var p = (now - rp.t0) / rp.dur;
      if (p >= 1) continue;
      alive++;
      var ease = 1 - Math.pow(1 - p, 2.4);
      var rad = Math.max(0.5, rp.maxR * ease);
      var a = (1 - p) * rp.alpha;
      f.strokeStyle = 'rgba(' + rp.color + ',' + (a * 0.85).toFixed(3) + ')';
      f.lineWidth = 2.0 * (1 - p * 0.55);
      f.beginPath(); f.arc(rp.x, rp.y, rad, 0, TAU); f.stroke();
      f.strokeStyle = 'rgba(' + rp.color + ',' + (a * 0.48).toFixed(3) + ')';
      f.lineWidth = 1.2 * (1 - p * 0.5);
      f.beginPath(); f.arc(rp.x, rp.y, Math.max(0.4, rad * 0.58), 0, TAU); f.stroke();
      f.fillStyle = 'rgba(' + rp.color + ',' + (a * 0.08).toFixed(3) + ')';
      f.beginPath(); f.arc(rp.x, rp.y, rad, 0, TAU); f.fill();
    }
    if (alive === 0) { this.ripples.length = 0; return; }
    var kept = [];
    for (var k = 0; k < this.ripples.length; k++) {
      var q = this.ripples[k];
      if (now < q.t0 + q.dur) kept.push(q);
    }
    this.ripples = kept;
  };

  Renderer.prototype._drawRain = function (now, opts) {
    var f = this.fxc, w = this.w, h = this.h;
    if (!this.drops.length) this.initDrops();
    var dt = this.lastRain ? Math.min(0.1, Math.max(0, (now - this.lastRain) / 1000)) : 0.016;
    this.lastRain = now;
    f.lineCap = 'round';
    for (var i = 0; i < this.drops.length; i++) {
      var d = this.drops[i];
      d.y += d.sp * dt;
      d.x += d.drift * dt;
      if (d.y > h * 0.94 || d.x < -30) {
        d.y = -d.len - (i * 37) % 50;
        d.x = ((i * 131) % (w + 60)) + 30;
      }
      f.strokeStyle = 'rgba(205,224,242,' + d.a.toFixed(3) + ')';
      f.lineWidth = d.w;
      f.beginPath();
      f.moveTo(d.x, d.y);
      f.lineTo(d.x + d.drift * 0.016 * (d.len / 22), d.y + d.len);
      f.stroke();
    }
    /* 4-4-4 호흡 링 */
    if (opts && opts.breath) {
      var t = Math.max(0, (now - (opts.breathT0 || 0)) / 1000);
      var ph = SG.breathPhase(t);
      var cx = w * 0.5, cy = h * 0.46;
      var baseR = Math.min(w, h) * 0.23;
      var R = Math.max(4, baseR * ph.ring);
      var gr = f.createRadialGradient(cx, cy, R * 0.55, cx, cy, R * 1.4);
      gr.addColorStop(0, 'rgba(255,238,214,0)');
      gr.addColorStop(0.60, 'rgba(255,238,214,0.17)');
      gr.addColorStop(1, 'rgba(255,238,214,0)');
      f.fillStyle = gr;
      f.beginPath(); f.arc(cx, cy, R * 1.4, 0, TAU); f.fill();
      f.fillStyle = 'rgba(255,240,220,0.07)';
      f.beginPath(); f.arc(cx, cy, R, 0, TAU); f.fill();
      f.strokeStyle = 'rgba(255,246,232,0.80)';
      f.lineWidth = 2.2;
      f.beginPath(); f.arc(cx, cy, R, 0, TAU); f.stroke();
      f.strokeStyle = 'rgba(255,246,232,0.25)';
      f.lineWidth = 1;
      f.beginPath(); f.arc(cx, cy, baseR * 1.18, 0, TAU); f.stroke();
      f.textAlign = 'center'; f.textBaseline = 'middle';
      f.font = '600 18px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      f.fillStyle = 'rgba(253,248,238,0.96)';
      f.fillText(ph.label, cx, cy - 3);
      f.font = '500 11px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      f.fillStyle = 'rgba(240,232,218,0.72)';
      f.fillText('4 · 4 · 4 호흡', cx, cy + 22);
      return ph;
    }
    return null;
  };

  Renderer.prototype.drawFx = function (now, opts) {
    if (!this.w || !this.h) return null;
    opts = opts || {};
    this._now = now;
    var f = this.fxc;
    f.clearRect(0, 0, this.w, this.h);
    var dt = this.lastFx ? Math.min(0.1, Math.max(0, (now - this.lastFx) / 1000)) : 0.016;
    this.lastFx = now;
    var ph = null;
    if (this.mode === 'rain') ph = this._drawRain(now, opts);
    else if (opts.motes) this._drawMotes(now, dt);
    this._drawRipples(now);
    this._drawPrank(now);
    this._drawCrumbs(now);
    this._drawBerryFx(now);
    this._drawTapFx(now);
    this._drawSledFx(now);
    this._drawPrankToys(now);
    return ph;
  };

  /* ══════════════ 🧺 과일 받기 — 유이와 바구니 ══════════════ */
  function drawCatchFruit(g, def, x, y, r, rot) {
    var t = def.id;
    g.save();
    g.translate(x, y);
    g.rotate(rot || 0);
    var ink = 'rgba(70,44,24,0.58)';
    var lw = Math.max(1.3, r * 0.085);
    if (t === 'tangerine') {
      g.fillStyle = '#ff9a2e'; ellipse(g, 0, 0, r, r * 0.95); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; ellipse(g, 0, 0, r, r * 0.95); g.stroke();
      g.fillStyle = '#ffc35e'; ellipse(g, -r * 0.30, -r * 0.34, r * 0.36, r * 0.24); g.fill();
      g.fillStyle = 'rgba(214,104,16,0.5)';
      for (var d = 0; d < 5; d++) { var a = d * 1.26 + 0.4; ellipse(g, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.42, r * 0.05, r * 0.05); g.fill(); }
      g.fillStyle = '#5f9a43'; ellipse(g, r * 0.18, -r * 0.92, r * 0.30, r * 0.15); g.fill();
      g.strokeStyle = '#3f7a2e'; g.lineWidth = Math.max(1, r * 0.06); ellipse(g, r * 0.18, -r * 0.92, r * 0.30, r * 0.15); g.stroke();
    } else if (t === 'apple') {
      g.fillStyle = '#e2453e';
      g.beginPath(); g.moveTo(0, -r * 0.72); g.bezierCurveTo(r * 1.08, -r * 0.92, r * 1.06, r * 0.72, 0, r * 0.94); g.bezierCurveTo(-r * 1.06, r * 0.72, -r * 1.08, -r * 0.92, 0, -r * 0.72); g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      g.fillStyle = 'rgba(255,140,124,0.85)'; ellipse(g, -r * 0.38, -r * 0.26, r * 0.22, r * 0.36); g.fill();
      g.fillStyle = 'rgba(255,242,208,0.6)'; ellipse(g, -r * 0.42, -r * 0.42, r * 0.09, r * 0.14); g.fill();
      g.strokeStyle = '#6b4426'; g.lineWidth = Math.max(1.4, r * 0.10); g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, -r * 0.66); g.quadraticCurveTo(r * 0.08, -r * 0.96, r * 0.24, -r * 1.08); g.stroke();
      g.fillStyle = '#5f9a43'; ellipse(g, r * 0.42, -r * 0.94, r * 0.28, r * 0.14); g.fill();
    } else if (t === 'kiwi') {
      /* 반으로 자른 초록 키위 (초록 살 + 검은 씨 고리) */
      g.fillStyle = '#9a6b3f'; ellipse(g, 0, 0, r * 0.95, r); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; ellipse(g, 0, 0, r * 0.95, r); g.stroke();
      g.fillStyle = '#a8ea5e'; ellipse(g, 0, 0, r * 0.74, r * 0.80); g.fill();
      g.strokeStyle = 'rgba(63,154,58,0.6)'; g.lineWidth = Math.max(1, r * 0.06); ellipse(g, 0, 0, r * 0.74, r * 0.80); g.stroke();
      g.fillStyle = '#f2ffe0'; ellipse(g, 0, 0, r * 0.26, r * 0.34); g.fill();
      g.fillStyle = '#2c3a22';
      for (var k = 0; k < 9; k++) { var ka = k / 9 * TAU; ellipse(g, Math.cos(ka) * r * 0.44, Math.sin(ka) * r * 0.48, r * 0.055, r * 0.095); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.42)'; ellipse(g, -r * 0.38, -r * 0.46, r * 0.18, r * 0.10); g.fill();
    } else if (t === 'banana') {
      g.fillStyle = '#ffd93b';
      g.beginPath(); g.moveTo(-r * 0.86, -r * 0.42);
      g.quadraticCurveTo(-r * 0.30, r * 1.10, r * 0.92, r * 0.10);
      g.quadraticCurveTo(r * 0.42, r * 0.56, -r * 0.30, r * 0.22);
      g.quadraticCurveTo(-r * 0.66, r * 0.02, -r * 0.86, -r * 0.42);
      g.closePath(); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; g.stroke();
      g.strokeStyle = 'rgba(255,244,160,0.9)'; g.lineWidth = Math.max(1.2, r * 0.12); g.lineCap = 'round';
      g.beginPath(); g.moveTo(-r * 0.58, -r * 0.06); g.quadraticCurveTo(-r * 0.06, r * 0.66, r * 0.62, r * 0.22); g.stroke();
      g.fillStyle = '#8a6a2a'; ellipse(g, -r * 0.86, -r * 0.42, r * 0.11, r * 0.12); g.fill();
      ellipse(g, r * 0.92, r * 0.10, r * 0.10, r * 0.11); g.fill();
    } else if (t === 'peach') {
      g.fillStyle = '#ff9a8a'; ellipse(g, 0, 0, r, r * 0.96); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; ellipse(g, 0, 0, r, r * 0.96); g.stroke();
      g.fillStyle = 'rgba(255,111,134,0.55)'; ellipse(g, r * 0.30, r * 0.08, r * 0.52, r * 0.56); g.fill();
      g.fillStyle = 'rgba(255,222,194,0.88)'; ellipse(g, -r * 0.34, -r * 0.36, r * 0.34, r * 0.22); g.fill();
      g.strokeStyle = 'rgba(224,90,85,0.65)'; g.lineWidth = Math.max(1.2, r * 0.08); g.lineCap = 'round';
      g.beginPath(); g.moveTo(r * 0.08, -r * 0.86); g.quadraticCurveTo(r * 0.36, 0, r * 0.10, r * 0.86); g.stroke();
      g.fillStyle = '#5f9a43'; ellipse(g, -r * 0.20, -r * 0.92, r * 0.30, r * 0.15); g.fill();
    } else if (t === 'blueberry') {
      g.fillStyle = '#5b6c9a'; ellipse(g, 0, 0, r * 0.92, r * 0.90); g.fill();
      g.strokeStyle = 'rgba(40,46,82,0.72)'; g.lineWidth = lw; ellipse(g, 0, 0, r * 0.92, r * 0.90); g.stroke();
      g.fillStyle = 'rgba(213,225,240,0.62)'; ellipse(g, -r * 0.30, -r * 0.32, r * 0.34, r * 0.22); g.fill();
      g.fillStyle = '#2f3a5c';
      star5Path(g, 0, -r * 0.62, r * 0.26, r * 0.11, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.65)'; ellipse(g, -r * 0.36, -r * 0.36, r * 0.10, r * 0.07); g.fill();
    } else if (t === 'star') {
      g.fillStyle = 'rgba(255,226,130,0.34)'; ellipse(g, 0, 0, r * 1.28, r * 1.28); g.fill();
      star5Path(g, 0, 0, r * 1.12, r * 0.50, 5);
      g.fillStyle = '#ffd24a'; g.fill();
      g.strokeStyle = 'rgba(176,124,10,0.85)'; g.lineWidth = lw; g.stroke();
      star5Path(g, -r * 0.08, -r * 0.10, r * 0.52, r * 0.23, 5);
      g.fillStyle = '#fff3b0'; g.fill();
      g.fillStyle = '#ffffff'; ellipse(g, -r * 0.30, -r * 0.34, r * 0.11, r * 0.08); g.fill();
    } else if (t === 'acorn') {
      g.fillStyle = '#b37e48'; ellipse(g, 0, r * 0.16, r * 0.72, r * 0.80); g.fill();
      g.strokeStyle = ink; g.lineWidth = lw; ellipse(g, 0, r * 0.16, r * 0.72, r * 0.80); g.stroke();
      g.fillStyle = '#7a4f24';
      g.beginPath(); g.moveTo(-r * 0.82, -r * 0.10); g.quadraticCurveTo(0, -r * 0.62, r * 0.82, -r * 0.10); g.quadraticCurveTo(0, r * 0.26, -r * 0.82, -r * 0.10); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(60,36,14,0.6)'; g.lineWidth = Math.max(1, r * 0.06); g.stroke();
      g.fillStyle = '#5c3a1c'; g.fillRect(-r * 0.08, -r * 0.86, r * 0.16, r * 0.36);
      g.fillStyle = 'rgba(255,232,196,0.5)'; ellipse(g, -r * 0.28, r * 0.26, r * 0.16, r * 0.24); g.fill();
    } else if (t === 'leaf') {
      g.fillStyle = '#d98b3a';
      g.beginPath(); g.moveTo(0, -r * 1.05); g.quadraticCurveTo(r * 0.92, -r * 0.22, 0, r * 1.0); g.quadraticCurveTo(-r * 0.92, -r * 0.22, 0, -r * 1.05); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(124,68,20,0.72)'; g.lineWidth = lw; g.stroke();
      g.strokeStyle = 'rgba(255,224,170,0.8)'; g.lineWidth = Math.max(1, r * 0.08); g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, -r * 0.86); g.lineTo(0, r * 0.86); g.stroke();
      g.beginPath(); g.moveTo(0, -r * 0.2); g.lineTo(r * 0.36, -r * 0.44); g.moveTo(0, r * 0.22); g.lineTo(-r * 0.36, 0); g.stroke();
    } else {
      /* 물방울 */
      g.fillStyle = '#7fc4ee';
      g.beginPath(); g.moveTo(0, -r * 1.05); g.quadraticCurveTo(r * 0.86, r * 0.10, 0, r * 0.88); g.quadraticCurveTo(-r * 0.86, r * 0.10, 0, -r * 1.05); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(38,96,140,0.6)'; g.lineWidth = lw; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.78)'; ellipse(g, -r * 0.28, r * 0.10, r * 0.16, r * 0.26); g.fill();
      g.fillStyle = 'rgba(220,245,255,0.8)'; ellipse(g, r * 0.24, r * 0.36, r * 0.10, r * 0.14); g.fill();
    }
    g.restore();
  }

  /* 유이(7살) — 갈색 보브머리 + 분홍 나비리본 + 분홍 후드 + 앞으로 넓게 든 짚 바구니 */
  function drawYuiCharacter(g, cx, rimY, half, now, bounce, lean, insideList) {
    var t = now / 1000;
    var headR = Math.max(16, half * 0.50);
    var bob = Math.sin(t * 2.2) * headR * 0.05 + bounce * -0.5;
    var hy = rimY - headR * 2.45 + bob;
    var hx = cx + (lean || 0) * headR * 1.4;
    /* 잔디 위 부드러운 그림자 */
    g.fillStyle = 'rgba(70,96,58,0.22)';
    ellipse(g, cx, rimY + half * 1.08, half * 1.12, half * 0.22); g.fill();
    /* 몸통 (분홍 후드) */
    var bodyW = half * 1.12;
    var bodyTop = hy + headR * 0.72;
    g.fillStyle = '#ffb7c4';
    roundRectPath(g, cx - bodyW / 2, bodyTop, bodyW, rimY - bodyTop + half * 0.5, bodyW * 0.34); g.fill();
    g.strokeStyle = 'rgba(168,74,96,0.45)'; g.lineWidth = Math.max(1.2, headR * 0.055);
    roundRectPath(g, cx - bodyW / 2, bodyTop, bodyW, rimY - bodyTop + half * 0.5, bodyW * 0.34); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.38)';
    roundRectPath(g, cx - bodyW * 0.30, bodyTop + 4, bodyW * 0.22, rimY - bodyTop - 2, bodyW * 0.11); g.fill();
    /* 뒷머리 (짙은 갈색 보브) */
    g.fillStyle = '#4b3427';
    ellipse(g, hx, hy + headR * 0.08, headR * 1.22, headR * 1.18); g.fill();
    roundRectPath(g, hx - headR * 1.22, hy, headR * 2.44, headR * 1.30, headR * 0.62); g.fill();
    g.strokeStyle = 'rgba(36,22,12,0.6)'; g.lineWidth = Math.max(1.2, headR * 0.055);
    ellipse(g, hx, hy + headR * 0.08, headR * 1.22, headR * 1.18); g.stroke();
    /* 얼굴 */
    g.fillStyle = '#ffe3c8';
    ellipse(g, hx, hy + headR * 0.10, headR * 0.96, headR * 0.94); g.fill();
    g.strokeStyle = 'rgba(186,124,84,0.5)'; g.lineWidth = Math.max(1, headR * 0.04);
    ellipse(g, hx, hy + headR * 0.10, headR * 0.96, headR * 0.94); g.stroke();
    /* 앞머리 (삐죽삐죽 보브 컷) */
    g.fillStyle = '#4b3427';
    g.beginPath();
    g.moveTo(hx - headR * 0.98, hy - headR * 0.08);
    g.quadraticCurveTo(hx - headR * 0.90, hy - headR * 1.12, hx, hy - headR * 1.06);
    g.quadraticCurveTo(hx + headR * 0.90, hy - headR * 1.12, hx + headR * 0.98, hy - headR * 0.08);
    g.quadraticCurveTo(hx + headR * 0.62, hy - headR * 0.52, hx + headR * 0.18, hy - headR * 0.44);
    g.quadraticCurveTo(hx - headR * 0.30, hy - headR * 0.36, hx - headR * 0.48, hy - headR * 0.55);
    g.quadraticCurveTo(hx - headR * 0.72, hy - headR * 0.48, hx - headR * 0.98, hy - headR * 0.08);
    g.closePath(); g.fill();
    /* 머리 위 분홍 나비 리본 */
    var bx0 = hx + headR * 0.72, by0 = hy - headR * 0.88;
    g.fillStyle = '#ff7f96';
    ellipse(g, bx0 - headR * 0.26, by0, headR * 0.30, headR * 0.20); g.fill();
    ellipse(g, bx0 + headR * 0.26, by0, headR * 0.30, headR * 0.20); g.fill();
    g.strokeStyle = 'rgba(150,40,66,0.55)'; g.lineWidth = Math.max(1, headR * 0.04);
    ellipse(g, bx0 - headR * 0.26, by0, headR * 0.30, headR * 0.20); g.stroke();
    ellipse(g, bx0 + headR * 0.26, by0, headR * 0.30, headR * 0.20); g.stroke();
    g.fillStyle = '#ff5f7c';
    ellipse(g, bx0, by0, headR * 0.13, headR * 0.15); g.fill();
    /* 눈 (가끔 깜빡) + 반짝이 */
    var eyeY = hy + headR * 0.14;
    var blink = (t % 3.6) > 3.50;
    g.fillStyle = '#3a2a22';
    if (blink) {
      g.strokeStyle = '#3a2a22'; g.lineWidth = Math.max(1.4, headR * 0.07); g.lineCap = 'round';
      g.beginPath(); g.moveTo(hx - headR * 0.48, eyeY); g.lineTo(hx - headR * 0.24, eyeY); g.stroke();
      g.beginPath(); g.moveTo(hx + headR * 0.24, eyeY); g.lineTo(hx + headR * 0.48, eyeY); g.stroke();
    } else {
      ellipse(g, hx - headR * 0.36, eyeY, headR * 0.125, headR * 0.165); g.fill();
      ellipse(g, hx + headR * 0.36, eyeY, headR * 0.125, headR * 0.165); g.fill();
      g.fillStyle = '#ffffff';
      ellipse(g, hx - headR * 0.40, eyeY - headR * 0.06, headR * 0.05, headR * 0.055); g.fill();
      ellipse(g, hx + headR * 0.32, eyeY - headR * 0.06, headR * 0.05, headR * 0.055); g.fill();
    }
    /* 볼터치 */
    g.fillStyle = 'rgba(255,140,150,0.42)';
    ellipse(g, hx - headR * 0.58, eyeY + headR * 0.27, headR * 0.17, headR * 0.10); g.fill();
    ellipse(g, hx + headR * 0.58, eyeY + headR * 0.27, headR * 0.17, headR * 0.10); g.fill();
    /* 웃는 입 */
    g.strokeStyle = '#9c4a3c'; g.lineWidth = Math.max(1.4, headR * 0.075); g.lineCap = 'round';
    g.beginPath(); g.arc(hx, eyeY + headR * 0.30, headR * 0.22, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke();
    /* 바구니 (앞에 든 넓은 짚 바구니) */
    var rim = rimY + bounce;
    g.fillStyle = '#5d3b1e';
    ellipse(g, cx, rim - half * 0.04, half * 0.94, half * 0.20); g.fill();
    if (insideList && insideList.length) {
      for (var i2 = 0; i2 < insideList.length && i2 < 5; i2++) {
        var ins = insideList[i2], age = (now - ins.t0) / 1200;
        if (age < 0 || age > 1) continue;
        var ix = cx + (i2 - 1) * half * 0.36;
        g.globalAlpha = 1 - age * 0.8;
        drawCatchFruit(g, SG.catchTypeById(ins.type), ix, rim - half * 0.10 - Math.sin((1 - age) * Math.PI) * half * 0.14, half * 0.24, 0);
        g.globalAlpha = 1;
      }
    }
    /* 바구니 몸통 */
    var wicker = g.createLinearGradient(cx, rim, cx, rim + half);
    wicker.addColorStop(0, '#e0ac66'); wicker.addColorStop(0.55, '#c98f4e'); wicker.addColorStop(1, '#9c6730');
    g.fillStyle = wicker;
    g.beginPath();
    g.moveTo(cx - half * 0.98, rim + half * 0.05);
    g.quadraticCurveTo(cx - half * 0.92, rim + half * 0.78, cx - half * 0.62, rim + half * 0.98);
    g.quadraticCurveTo(cx, rim + half * 1.10, cx + half * 0.62, rim + half * 0.98);
    g.quadraticCurveTo(cx + half * 0.92, rim + half * 0.78, cx + half * 0.98, rim + half * 0.05);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(96,56,18,0.58)'; g.lineWidth = Math.max(1.3, half * 0.04); g.stroke();
    /* 엮음 결 (가로 3줄 + 세로 5줄) */
    g.strokeStyle = 'rgba(112,68,26,0.45)'; g.lineWidth = Math.max(1.4, half * 0.045);
    for (var row = 1; row <= 3; row++) {
      var ry = rim + half * (0.16 + row * 0.22), rw = half * (0.98 - row * 0.09);
      g.beginPath(); g.moveTo(cx - rw, ry); g.quadraticCurveTo(cx, ry + half * 0.14, cx + rw, ry); g.stroke();
    }
    g.strokeStyle = 'rgba(255,234,190,0.36)'; g.lineWidth = Math.max(1.2, half * 0.035);
    for (var col2 = -2; col2 <= 2; col2++) {
      g.beginPath(); g.moveTo(cx + col2 * half * 0.32, rim + half * 0.10); g.quadraticCurveTo(cx + col2 * half * 0.22, rim + half * 0.55, cx + col2 * half * 0.36, rim + half * 0.96); g.stroke();
    }
    /* 바구니 테두리 (도톰한 굴림 + 윗면 햇살 하이라이트) */
    g.fillStyle = '#ecc182';
    roundRectPath(g, cx - half * 1.05, rim - half * 0.17, half * 2.10, half * 0.30, half * 0.15); g.fill();
    g.strokeStyle = 'rgba(120,74,28,0.58)'; g.lineWidth = Math.max(1.2, half * 0.035);
    roundRectPath(g, cx - half * 1.05, rim - half * 0.17, half * 2.10, half * 0.30, half * 0.15); g.stroke();
    g.fillStyle = 'rgba(255,244,214,0.5)';
    roundRectPath(g, cx - half * 0.92, rim - half * 0.13, half * 0.80, half * 0.075, half * 0.04); g.fill();
    /* 양손 (바구니 테두리를 꼭 잡은 작은 손) */
    var handY = rim + half * 0.02;
    g.fillStyle = '#ffb7c4';
    roundRectPath(g, cx - half * 1.12, handY - half * 0.34, half * 0.34, half * 0.52, half * 0.16); g.fill();
    roundRectPath(g, cx + half * 0.78, handY - half * 0.34, half * 0.34, half * 0.52, half * 0.16); g.fill();
    g.strokeStyle = 'rgba(168,74,96,0.4)'; g.lineWidth = Math.max(1, half * 0.03);
    roundRectPath(g, cx - half * 1.12, handY - half * 0.34, half * 0.34, half * 0.52, half * 0.16); g.stroke();
    roundRectPath(g, cx + half * 0.78, handY - half * 0.34, half * 0.34, half * 0.52, half * 0.16); g.stroke();
    g.fillStyle = '#ffe3c8';
    ellipse(g, cx - half * 0.95, handY + half * 0.05, half * 0.17, half * 0.15); g.fill();
    ellipse(g, cx + half * 0.95, handY + half * 0.05, half * 0.17, half * 0.15); g.fill();
  }

  Renderer.prototype._drawCatchScene = function (g, now) {
    var st = this.catch, L = SG.catchLayout(this.w, this.h);
    var bx = SG.catchBasketX(st, L);
    var prevX = this._catchPrevBx === undefined ? bx : this._catchPrevBx;
    var vel = bx - prevX; this._catchPrevBx = bx;
    this._catchLean = (this._catchLean || 0) * 0.80 + SG.clamp(vel * 0.012, -0.10, 0.10) * 0.20;
    var bq = this.catchBounceT ? SG.clamp((now - this.catchBounceT) / 300, 0, 1) : 1;
    var bounce = bq < 1 ? Math.sin(bq * Math.PI) * L.basketHalf * 0.16 : 0;
    /* 떨어지는 과일: 떨어지는 궤적을 은은한 잔상(smear)으로 */
    for (var s = 0; s < st.items.length; s++) {
      var sm = st.items[s];
      var defS = SG.catchTypeById(sm.type);
      g.fillStyle = 'rgba(255,255,255,0.16)';
      ellipse(g, sm.x, sm.y - sm.r * 0.9, sm.r * 0.55, sm.r * 1.35); g.fill();
      g.fillStyle = 'rgba(120,96,60,0.10)';
      ellipse(g, sm.x, sm.y + sm.r * 0.1, sm.r * 0.9, sm.r * 0.9); g.fill();
    }
    for (var i = 0; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.y < L.basketY - 2) drawCatchFruit(g, SG.catchTypeById(it.type), it.x, it.y, it.r, it.rot);
    }
    drawYuiCharacter(g, bx, L.basketY, L.basketHalf, now, bounce, this._catchLean, this.catchInside);
    for (var j = 0; j < st.items.length; j++) {
      var it2 = st.items[j];
      if (it2.y >= L.basketY - 2) drawCatchFruit(g, SG.catchTypeById(it2.type), it2.x, it2.y, it2.r, it2.rot);
    }
  };
  Renderer.prototype._redrawCatch = function (now) {
    if (this.mode !== 'catch' || !this.w) return;
    var ctx = this.ctx, w = this.w, h = this.h;
    ctx.clearRect(0, 0, w, h);
    var b = this.baked.catch;
    if (b) ctx.drawImage(b, 0, 0, w, h);
    this._drawCatchScene(ctx, now || 0);
  };
  Renderer.prototype.catchTick = function (now) {
    if (this.mode !== 'catch' || !this.w) return [];
    now = now || 0;
    var st = this.catch, L = SG.catchLayout(this.w, this.h);
    var dt = this._catchLastNow ? Math.min(50, Math.max(0, now - this._catchLastNow)) : 16;
    this._catchLastNow = now;
    this._now = now;
    var ev = SG.catchStep(st, dt, L);
    var bxNow = SG.catchBasketX(st, L);
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      var def = SG.catchTypeById(e.type);
      if (e.kind === 'catch' || e.kind === 'star') {
        this.catchBounceT = now;
        this.catchInside.push({ type: e.type, t0: now });
        if (this.catchInside.length > 5) this.catchInside.shift();
        this.stats.catchCaught++;
        if (e.kind === 'star') this.stats.catchStars++;
        this.addPopText(SG.clamp(e.x + (e.x <= bxNow ? -L.basketHalf * 0.55 : L.basketHalf * 0.55), 26, this.w - 26), L.basketY - L.basketHalf * 2.05, '+' + e.points, def.ink, e.kind === 'star' ? 26 : 20);
        this.addSparkles(e.x, L.basketY - L.basketHalf * 0.30, e.kind === 'star' ? 16 : 7, def.spark);
        this.addRipple(e.x, L.basketY - L.basketHalf * 0.10, { maxR: L.basketHalf * (e.kind === 'star' ? 1.5 : 0.95), dur: 380, color: e.kind === 'star' ? '255,214,110' : '255,240,214', alpha: 0.8 });
        if (e.tierUp) {
          this.addPopText(bxNow, L.basketY - L.basketHalf * 2.82, '×' + e.tierUp + ' 콤보!', '#d0562e', 24);
          this.addSparkles(bxNow, L.basketY - L.basketHalf * 1.55, 12, ['#ffd24a', '#ff8a4a', '#fff3c8', '#ffffff']);
        }
      } else if (e.kind === 'acorn') {
        this.catchBounceT = now;
        this.stats.catchAcorns++;
        this.addPopText(e.x, L.basketY - L.basketHalf * 0.72, e.comboBefore > 1 ? '통통! 콤보 리셋' : '통통!', def.ink, 17);
        this.addRipple(e.x, L.basketY - L.basketHalf * 0.10, { maxR: L.basketHalf * 0.9, dur: 360, color: '196,152,100', alpha: 0.8 });
      } else if (e.kind === 'leaf' || e.kind === 'drop') {
        this.addPopText(e.x, L.basketY - L.basketHalf * 0.60, def.word, def.ink, 15);
        this.addRipple(e.x, L.basketY - L.basketHalf * 0.10, { maxR: L.basketHalf * 0.7, dur: 320, color: e.kind === 'drop' ? '170,220,248' : '226,190,140', alpha: 0.7 });
      }
    }
    this._redrawCatch(now);
    var keptIn = [];
    for (var k = 0; k < this.catchInside.length; k++) if (now - this.catchInside[k].t0 < 1200) keptIn.push(this.catchInside[k]);
    this.catchInside = keptIn;
    return ev;
  };
  Renderer.prototype.catchSetPointer = function (x) {
    var L = SG.catchLayout(this.w, this.h);
    return SG.catchSetTarget(this.catch, (x - L.minX) / Math.max(1, L.maxX - L.minX));
  };
  Renderer.prototype.catchNudge = function (d) { return SG.catchNudge(this.catch, d); };
  Renderer.prototype.resetCatch = function (now) {
    if (now !== undefined) this._now = now;
    this.catch = SG.newCatchState(this.catch.seed + 1);
    this.catchInside = []; this.catchBounceT = 0; this._catchPrevBx = undefined; this._catchLean = 0; this._catchLastNow = 0;
    this.ripples.length = 0; this.sparks.length = 0; this.pops.length = 0;
    if (this.mode === 'catch') this._redrawCatch(this._now || 0);
    return this.catch;
  };
  Renderer.prototype.catchInfo = function () {
    var st = this.catch;
    return { score: st.score, combo: st.combo, comboMul: SG.catchComboMul(st.combo), bestCombo: st.bestCombo, caught: st.caught, stars: st.stars, acorns: st.acorns, leaves: st.leaves, drops: st.drops, x: st.x, tx: st.tx, items: st.items.length, elapsedMs: st.elapsedMs };
  };

  /* ══════════════ 🛷 썰매 타기 — 소나무·아이템·썰매꾼 ══════════════ */
  function drawSledPine(g, x, y, s) {
    var w3 = s * 0.52;
    g.fillStyle = 'rgba(70,112,158,0.22)'; ellipse(g, x + s * 0.10, y + s * 0.02, w3 * 0.85, s * 0.10); g.fill();
    g.fillStyle = '#7a5236'; g.fillRect(x - w3 * 0.08, y - s * 0.16, w3 * 0.16, s * 0.18);
    var layers = [[0.05, 0.42, 0.44], [0.28, 0.66, 0.38], [0.52, 0.92, 0.50]];
    for (var i = 0; i < 3; i++) {
      var f0 = layers[i][0], f1 = layers[i][1], wf = layers[i][2];
      g.fillStyle = i === 0 ? '#2f6e60' : (i === 1 ? '#357a69' : '#3d8774');
      g.beginPath(); g.moveTo(x, y - s * f1 - s * 0.12); g.lineTo(x + w3 * wf, y - s * f0); g.lineTo(x - w3 * wf, y - s * f0); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(22,56,48,0.55)'; g.lineWidth = Math.max(1, s * 0.028); g.stroke();
      /* 눈 얹임 (윗면 하이라이트) */
      g.fillStyle = 'rgba(244,251,255,0.92)';
      g.beginPath(); g.moveTo(x, y - s * f1 - s * 0.12);
      g.lineTo(x + w3 * wf * 0.56, y - s * (f0 + (f1 - f0) * 0.45));
      g.quadraticCurveTo(x, y - s * (f0 + (f1 - f0) * 0.30), x - w3 * wf * 0.56, y - s * (f0 + (f1 - f0) * 0.45));
      g.closePath(); g.fill();
    }
  }
  function drawSledItem(g, type, x, y, s, now) {
    var t = now / 1000;
    g.fillStyle = 'rgba(80,120,168,0.26)'; ellipse(g, x, y + s * 0.52, s * 0.82, s * 0.28); g.fill();
    if (type === 'coin') {
      var pulse = 0.92 + 0.08 * Math.sin(t * 6 + x * 0.05);
      g.save(); g.translate(x, y - s * 0.25); g.scale(pulse, pulse);
      g.fillStyle = '#ffd24a'; ellipse(g, 0, 0, s * 0.66, s * 0.66); g.fill();
      g.strokeStyle = 'rgba(160,108,12,0.75)'; g.lineWidth = Math.max(1.2, s * 0.08); ellipse(g, 0, 0, s * 0.66, s * 0.66); g.stroke();
      g.fillStyle = '#fff0a8'; ellipse(g, -s * 0.14, -s * 0.18, s * 0.34, s * 0.30); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1.2, s * 0.10); g.lineCap = 'round';
      for (var i = 0; i < 3; i++) { var a = i * Math.PI / 3; g.beginPath(); g.moveTo(-Math.cos(a) * s * 0.36, -Math.sin(a) * s * 0.36); g.lineTo(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36); g.stroke(); }
      g.fillStyle = '#ffffff'; ellipse(g, 0, 0, s * 0.09, s * 0.09); g.fill();
      g.restore();
    } else if (type === 'star') {
      var gl = 0.5 + 0.5 * Math.sin(t * 5 + x * 0.03);
      g.fillStyle = 'rgba(255,224,120,' + (0.22 + gl * 0.20).toFixed(3) + ')';
      ellipse(g, x, y - s * 0.30, s * 1.05, s * 1.05); g.fill();
      star5Path(g, x, y - s * 0.30, s * 0.82, s * 0.38, 5);
      g.fillStyle = '#ffc93a'; g.fill();
      g.strokeStyle = 'rgba(168,114,10,0.85)'; g.lineWidth = Math.max(1.2, s * 0.075); g.stroke();
      star5Path(g, x - s * 0.06, y - s * 0.38, s * 0.36, s * 0.17, 5);
      g.fillStyle = '#fff3b0'; g.fill();
    } else if (type === 'boost') {
      var bw = s * 1.35, bh = s * 0.92;
      g.save(); g.translate(x, y);
      g.fillStyle = '#28c2e6'; roundRectPath(g, -bw / 2, -bh * 0.85, bw, bh * 1.15, s * 0.22); g.fill();
      g.strokeStyle = 'rgba(16,90,124,0.75)'; g.lineWidth = Math.max(1.3, s * 0.09); roundRectPath(g, -bw / 2, -bh * 0.85, bw, bh * 1.15, s * 0.22); g.stroke();
      g.fillStyle = '#8ff0ff'; roundRectPath(g, -bw / 2 + s * 0.10, -bh * 0.85 + s * 0.09, bw - s * 0.20, bh * 0.38, s * 0.14); g.fill();
      for (var c = 0; c < 3; c++) {
        var yy = -bh * 0.68 + c * bh * 0.34, shift = ((t * 2.2 + c * 0.3) % 1) * s * 0.12;
        g.strokeStyle = c === 2 ? '#fff3a0' : '#ffe156'; g.lineWidth = Math.max(2, s * 0.16); g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(-bw * 0.22, yy - s * 0.10 + shift); g.lineTo(0, yy + s * 0.10 + shift); g.lineTo(bw * 0.22, yy - s * 0.10 + shift); g.stroke();
      }
      g.restore();
    } else if (type === 'snowman') {
      g.fillStyle = '#ffffff'; ellipse(g, x, y - s * 0.12, s * 0.62, s * 0.56); g.fill();
      ellipse(g, x, y - s * 0.80, s * 0.42, s * 0.40); g.fill();
      g.strokeStyle = 'rgba(110,152,192,0.8)'; g.lineWidth = Math.max(1.2, s * 0.06);
      ellipse(g, x, y - s * 0.12, s * 0.62, s * 0.56); g.stroke();
      ellipse(g, x, y - s * 0.80, s * 0.42, s * 0.40); g.stroke();
      g.fillStyle = '#2c3a4a';
      ellipse(g, x - s * 0.15, y - s * 0.88, s * 0.055, s * 0.065); g.fill();
      ellipse(g, x + s * 0.15, y - s * 0.88, s * 0.055, s * 0.065); g.fill();
      ellipse(g, x, y - s * 0.50, s * 0.05, s * 0.055); g.fill();
      ellipse(g, x, y - s * 0.32, s * 0.05, s * 0.055); g.fill();
      g.fillStyle = '#ff8a2a';
      g.beginPath(); g.moveTo(x, y - s * 0.78); g.lineTo(x + s * 0.26, y - s * 0.72); g.lineTo(x, y - s * 0.68); g.closePath(); g.fill();
      g.fillStyle = '#e2483e';
      roundRectPath(g, x - s * 0.34, y - s * 0.60, s * 0.68, s * 0.14, s * 0.06); g.fill();
      roundRectPath(g, x + s * 0.14, y - s * 0.56, s * 0.16, s * 0.40, s * 0.06); g.fill();
      g.fillStyle = '#4c6a86';
      roundRectPath(g, x - s * 0.30, y - s * 1.28, s * 0.60, s * 0.20, s * 0.05); g.fill();
      roundRectPath(g, x - s * 0.22, y - s * 1.44, s * 0.44, s * 0.24, s * 0.06); g.fill();
    } else if (type === 'rock') {
      g.fillStyle = '#8b96a4';
      g.beginPath(); g.moveTo(x - s * 0.66, y); g.quadraticCurveTo(x - s * 0.74, y - s * 0.54, x - s * 0.22, y - s * 0.72);
      g.quadraticCurveTo(x + s * 0.36, y - s * 0.86, x + s * 0.64, y - s * 0.34);
      g.quadraticCurveTo(x + s * 0.74, y - s * 0.06, x + s * 0.58, y); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(52,66,84,0.7)'; g.lineWidth = Math.max(1.2, s * 0.07); g.stroke();
      g.fillStyle = '#a9b4c0';
      g.beginPath(); g.moveTo(x - s * 0.40, y - s * 0.48); g.quadraticCurveTo(x - s * 0.10, y - s * 0.68, x + s * 0.24, y - s * 0.56);
      g.quadraticCurveTo(x - s * 0.06, y - s * 0.40, x - s * 0.40, y - s * 0.48); g.closePath(); g.fill();
      g.fillStyle = '#f6fbff';
      g.beginPath(); g.moveTo(x - s * 0.46, y - s * 0.46); g.quadraticCurveTo(x - s * 0.12, y - s * 0.86, x + s * 0.34, y - s * 0.72);
      g.quadraticCurveTo(x + s * 0.10, y - s * 0.58, x - s * 0.10, y - s * 0.62); g.quadraticCurveTo(x - s * 0.28, y - s * 0.52, x - s * 0.46, y - s * 0.46); g.closePath(); g.fill();
    } else if (type === 'log') {
      g.fillStyle = '#6e4626';
      roundRectPath(g, x - s * 0.72, y - s * 0.56, s * 1.44, s * 0.56, s * 0.22); g.fill();
      g.strokeStyle = 'rgba(58,34,14,0.7)'; g.lineWidth = Math.max(1.2, s * 0.07); roundRectPath(g, x - s * 0.72, y - s * 0.56, s * 1.44, s * 0.56, s * 0.22); g.stroke();
      g.fillStyle = '#8a5c34';
      roundRectPath(g, x - s * 0.72, y - s * 0.56, s * 1.44, s * 0.22, s * 0.12); g.fill();
      g.fillStyle = '#d9a468'; ellipse(g, x + s * 0.62, y - s * 0.28, s * 0.16, s * 0.28); g.fill();
      g.strokeStyle = '#a9743e'; g.lineWidth = Math.max(1, s * 0.05);
      ellipse(g, x + s * 0.62, y - s * 0.28, s * 0.09, s * 0.17); g.stroke();
      for (var k2 = 0; k2 < 3; k2++) {
        g.fillStyle = k2 % 2 ? '#5c3a1e' : '#7a4e2a';
        ellipse(g, x - s * 0.48 + k2 * s * 0.36, y - s * 0.30, s * 0.12, s * 0.16); g.fill();
      }
      g.fillStyle = '#4d8a5a'; ellipse(g, x - s * 0.5, y - s * 0.68, s * 0.24, s * 0.14); g.fill();
      ellipse(g, x - s * 0.26, y - s * 0.78, s * 0.20, s * 0.12); g.fill();
    }
  }
  function drawSledder(g, x, y, s, lean, jumpH, now, blinkOff, boost) {
    g.save();
    g.translate(x, y);
    g.rotate(lean || 0);
    var sh = 1 - jumpH * 0.45;
    g.fillStyle = 'rgba(70,116,164,' + (0.30 * sh).toFixed(3) + ')';
    ellipse(g, 0, 6, s * (1.25 - jumpH * 0.25), s * (0.34 - jumpH * 0.10)); g.fill();
    g.translate(0, -jumpH * s * 1.05);
    if (!blinkOff) {
      /* 썰매 (빨간 데크 + 은색 날) */
      g.strokeStyle = '#5c6b7c'; g.lineWidth = Math.max(2, s * 0.11); g.lineCap = 'round';
      g.beginPath(); g.moveTo(-s * 0.92, s * 0.06); g.lineTo(s * 0.62, s * 0.06); g.quadraticCurveTo(s * 1.02, s * 0.04, s * 1.06, -s * 0.28); g.stroke();
      g.beginPath(); g.moveTo(-s * 0.82, s * 0.20); g.lineTo(s * 0.58, s * 0.20); g.quadraticCurveTo(s * 0.92, s * 0.18, s * 0.96, -s * 0.10); g.stroke();
      g.fillStyle = '#e0483c';
      roundRectPath(g, -s * 0.86, -s * 0.16, s * 1.62, s * 0.26, s * 0.12); g.fill();
      g.strokeStyle = 'rgba(110,26,20,0.6)'; g.lineWidth = Math.max(1.3, s * 0.06); roundRectPath(g, -s * 0.86, -s * 0.16, s * 1.62, s * 0.26, s * 0.12); g.stroke();
      g.fillStyle = '#ff7a64';
      roundRectPath(g, -s * 0.78, -s * 0.14, s * 1.40, s * 0.09, s * 0.045); g.fill();
      /* 아이 몸통 (파란 패딩) */
      g.fillStyle = '#3f7fd0';
      roundRectPath(g, -s * 0.44, -s * 0.86, s * 0.88, s * 0.76, s * 0.30); g.fill();
      g.strokeStyle = 'rgba(24,58,110,0.6)'; g.lineWidth = Math.max(1.3, s * 0.06); roundRectPath(g, -s * 0.44, -s * 0.86, s * 0.88, s * 0.76, s * 0.30); g.stroke();
      g.fillStyle = '#6aa6ec';
      roundRectPath(g, -s * 0.32, -s * 0.82, s * 0.24, s * 0.62, s * 0.12); g.fill();
      /* 팔 (양옆으로 쫙) + 노란 장갑 */
      g.fillStyle = '#3f7fd0';
      roundRectPath(g, -s * 0.86, -s * 0.78, s * 0.46, s * 0.26, s * 0.13); g.fill();
      roundRectPath(g, s * 0.40, -s * 0.78, s * 0.46, s * 0.26, s * 0.13); g.fill();
      g.strokeStyle = 'rgba(24,58,110,0.55)'; g.lineWidth = Math.max(1.2, s * 0.05);
      roundRectPath(g, -s * 0.86, -s * 0.78, s * 0.46, s * 0.26, s * 0.13); g.stroke();
      roundRectPath(g, s * 0.40, -s * 0.78, s * 0.46, s * 0.26, s * 0.13); g.stroke();
      g.fillStyle = '#ffd24a';
      ellipse(g, -s * 0.88, -s * 0.64, s * 0.16, s * 0.15); g.fill();
      ellipse(g, s * 0.88, -s * 0.64, s * 0.16, s * 0.15); g.fill();
      /* 머리 + 노란 비니 + 폼폼 */
      g.fillStyle = '#ffe3c8'; ellipse(g, 0, -s * 1.10, s * 0.34, s * 0.32); g.fill();
      g.strokeStyle = 'rgba(170,110,70,0.55)'; g.lineWidth = Math.max(1.1, s * 0.05); ellipse(g, 0, -s * 1.10, s * 0.34, s * 0.32); g.stroke();
      g.fillStyle = '#ffcf3a';
      g.beginPath(); g.arc(0, -s * 1.18, s * 0.40, Math.PI, TAU); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(170,110,10,0.6)'; g.lineWidth = Math.max(1.1, s * 0.05); g.stroke();
      roundRectPath(g, -s * 0.42, -s * 1.24, s * 0.84, s * 0.16, s * 0.08); g.fill();
      g.fillStyle = '#fff3d0'; ellipse(g, 0, -s * 1.62, s * 0.15, s * 0.15); g.fill();
      /* 목도리 (빨강, 뒤로 펄덕) */
      g.fillStyle = '#e8504a';
      roundRectPath(g, -s * 0.40, -s * 0.90, s * 0.80, s * 0.20, s * 0.10); g.fill();
      var wave = Math.sin(now / 120) * s * 0.10;
      g.beginPath(); g.moveTo(-s * 0.30, -s * 0.82);
      g.quadraticCurveTo(-s * 0.78, -s * 0.70 + wave, -s * 1.06, -s * 0.46 + wave * 1.4);
      g.lineTo(-s * 0.98, -s * 0.30 + wave * 1.4);
      g.quadraticCurveTo(-s * 0.72, -s * 0.52 + wave, -s * 0.26, -s * 0.66);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(120,26,24,0.6)'; g.lineWidth = Math.max(1.1, s * 0.045); g.stroke();
      /* 귀 두 방울 */
      g.fillStyle = '#ffe3c8'; ellipse(g, -s * 0.33, -s * 1.04, s * 0.09, s * 0.12); g.fill();
      ellipse(g, s * 0.33, -s * 1.04, s * 0.09, s * 0.12); g.fill();
      /* 부스트 무지개 바람선 */
      if (boost) {
        var cols = ['#ff6b6b', '#ffb24a', '#ffe45c', '#6fdc8c', '#62b6ff', '#b48cff'];
        for (var ci = 0; ci < cols.length; ci++) {
          g.strokeStyle = cols[ci]; g.globalAlpha = 0.74; g.lineWidth = Math.max(2, s * 0.09); g.lineCap = 'round';
          g.beginPath();
          g.moveTo(-s * (0.70 + ci * 0.14), -s * (0.55 + (ci % 3) * 0.12));
          g.quadraticCurveTo(-s * (1.25 + ci * 0.16), -s * (0.48 + (ci % 3) * 0.10), -s * (1.75 + ci * 0.14), -s * (0.72 + (ci % 2) * 0.14));
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
    g.restore();
  }
  Renderer.prototype._drawSledScene = function (g, now) {
    var st = this.sled, L = SG.sledLayout(this.w, this.h);
    var w = this.w, h = this.h, cx = L.cx;
    /* 소나무들이 쌩쌩 지나간다 (양옆) */
    var pines = [];
    for (var side = -1; side <= 1; side += 2) {
      for (var k = 0; k < 5; k++) {
        var ph = ((st.dist * 0.048 + (k / 5) + (side > 0 ? 0.5 / 5 : 0)) % 1 + 1) % 1;
        if (ph < 0.03) continue;
        pines.push({ side: side, k: k, prog: ph });
      }
    }
    pines.sort(function (a, b) { return a.prog - b.prog; });
    for (var pi = 0; pi < pines.length; pi++) {
      var pn = pines[pi], pp = pn.prog;
      var ps = SG.sledScale(pp);
      var py = L.horizonY + (h - L.horizonY) * Math.pow(pp, 1.52) * 1.02;
      var edge = L.halfTop + (L.halfBot * 1.06 - L.halfTop) * Math.pow(pp, 1.45);
      var spread = 1.05 + ((pn.k * 37) % 10) / 70;
      var px = cx + pn.side * edge * spread;
      var size = w * 0.125 * ps * (0.86 + (pn.k % 3) * 0.14);
      drawSledPine(g, px, py, size);
    }
    /* 아이템 (먼 것부터) */
    var items = st.items.slice().sort(function (a, b) { return a.prog - b.prog; });
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var sc = SG.sledScale(it.prog);
      var ix = cx + it.u * L.range * sc;
      var iy = SG.sledY(L, it.prog);
      var tdef = SG.sledTypeById(it.type);
      var rad = w * 0.058 * sc * tdef.rMul;
      drawSledItem(g, it.type, ix, iy + rad * 0.10, rad, now);
    }
    /* 썰매 타는 아이 */
    var plX = SG.sledPlayerX(L, st.x);
    var jumpH = SG.sledJumpH(st);
    var prevX = this._sledPrevX === undefined ? st.x : this._sledPrevX;
    var vel = st.x - prevX; this._sledPrevX = st.x;
    this._sledLean = (this._sledLean || 0) * 0.80 + SG.clamp(vel * 2.2, -0.26, 0.26) * 0.20;
    var blinkOff = st.invulnMs > 0 && (Math.floor(now / 75) % 2 === 0);
    drawSledder(g, plX, L.playerY, Math.max(22, w * 0.068), this._sledLean, jumpH, now, blinkOff, st.boostMs > 0);
    /* 게임오버 안내 */
    if (st.phase === 'done') {
      var pw = Math.min(w * 0.80, 330), ph2 = Math.min(104, h * 0.24), px0 = (w - pw) / 2, py0 = Math.max(8, h * 0.30 - 4);
      g.fillStyle = 'rgba(20,40,70,0.68)';
      roundRectPath(g, px0, py0, pw, ph2, 18); g.fill();
      g.strokeStyle = 'rgba(255,240,210,0.5)'; g.lineWidth = 1.6; roundRectPath(g, px0, py0, pw, ph2, 18); g.stroke();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#fff7e4'; g.font = '900 ' + Math.round(Math.min(w, h) * 0.062) + 'px "Jua", Pretendard, sans-serif';
      g.fillText('도착! ' + SG.sledScore(st) + '점', w / 2, py0 + ph2 * 0.36);
      g.fillStyle = '#ffe08a'; g.font = '700 ' + Math.round(Math.min(w, h) * 0.036) + 'px Pretendard, sans-serif';
      g.fillText('「다시 타기」를 누르면 한 번 더!', w / 2, py0 + ph2 * 0.72);
    }
  };
  Renderer.prototype._redrawSled = function (now) {
    if (this.mode !== 'sled' || !this.w) return;
    var ctx = this.ctx, w = this.w, h = this.h;
    ctx.clearRect(0, 0, w, h);
    var b = this.baked.sled;
    if (b) ctx.drawImage(b, 0, 0, w, h);
    this._drawSledScene(ctx, now || 0);
  };
  Renderer.prototype._spawnSledSpray = function (x, y, n, power) {
    var now = this._now || 0;
    for (var i = 0; i < n; i++) {
      this.sledSpray.push({
        x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 170 * power, vy: -26 - Math.random() * 110 * power,
        r: 2 + Math.random() * 3.2 * power, t0: now, dur: 380 + Math.random() * 300
      });
    }
    if (this.sledSpray.length > 70) this.sledSpray.splice(0, this.sledSpray.length - 70);
  };
  Renderer.prototype.sledTick = function (now) {
    if (this.mode !== 'sled' || !this.w) return [];
    now = now || 0;
    var st = this.sled, L = SG.sledLayout(this.w, this.h);
    var dt = this._sledLastNow ? Math.min(50, Math.max(0, now - this._sledLastNow)) : 16;
    this._sledLastNow = now;
    this._now = now;
    var ev = SG.sledStep(st, dt, L, now);
    var plX = SG.sledPlayerX(L, st.x);
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.kind === 'coin' || e.kind === 'star') {
        this.stats.sledPicks++;
        if (e.kind === 'star') this.stats.sledStars++;
        this.addPopText(e.x, e.y - 14, '+' + e.points, e.kind === 'star' ? '#b8860b' : '#2f7fb0', e.kind === 'star' ? 24 : 18);
        this.addSparkles(e.x, e.y - 10, e.kind === 'star' ? 16 : 8, e.kind === 'star' ? ['#ffd24a', '#fff3b0', '#ffffff', '#ffb347'] : ['#bfe8ff', '#ffffff', '#ffd24a', '#9fd8f0']);
        this.addRipple(e.x, e.y, { maxR: L.w * 0.06, dur: 360, color: e.kind === 'star' ? '255,214,120' : '190,232,255', alpha: 0.8 });
      } else if (e.kind === 'boost') {
        this.stats.sledBoosts++;
        this.addPopText(plX, L.playerY - L.w * 0.16, '슈우웅! 부스트!', '#1d8fc0', 24);
        this.addSparkles(e.x, e.y - 10, 14, ['#8ff0ff', '#ffe156', '#ff8fb0', '#b48cff', '#ffffff']);
        this.addRipple(plX, L.playerY, { maxR: L.w * 0.14, dur: 460, color: '140,230,255', alpha: 0.9 });
        this._spawnSledSpray(e.x, e.y - 6, 10, 1.5);
      } else if (e.kind === 'hit') {
        this.stats.sledHits++;
        this.addPopText(e.x, e.y - L.w * 0.12, e.over ? '쿵! 도착!' : '쿵! 하트 -1', '#c23a32', 24);
        this.addSparkles(e.x, e.y - 10, 14, ['#ffffff', '#cfe6f8', '#ffb0a0', '#b8d8f0']);
        this.addRipple(e.x, e.y, { maxR: L.w * 0.16, dur: 480, color: '255,170,150', alpha: 0.9 });
        this._spawnSledSpray(e.x, e.y - 8, 14, 1.4);
      } else if (e.kind === 'clear') {
        this.stats.sledClears++;
        this.addPopText(e.x, e.y - L.w * 0.12, '휙! +5', '#3a7fa6', 18);
        this.addSparkles(e.x, e.y - 10, 6, ['#ffffff', '#d8f0ff']);
      }
    }
    if (st.phase === 'run' && dt > 0) {
      var emit = st.boostMs > 0 ? 3 : 2;
      for (var si = 0; si < emit; si++) this._spawnSledSpray(plX + (Math.random() - 0.5) * L.w * 0.09, L.playerY + 2, 1, st.boostMs > 0 ? 1.5 : 1);
    }
    this._sledSpeed = st.speed;
    this._redrawSled(now);
    return ev;
  };
  Renderer.prototype._drawSledFx = function (now) {
    var f = this.fxc, i, w = this.w, h = this.h;
    var st = this.sled;
    /* 눈보라 스프레이 */
    for (i = 0; i < this.sledSpray.length; i++) {
      var sp = this.sledSpray[i], q = (now - sp.t0) / sp.dur;
      if (q < 0 || q >= 1) continue;
      var tt = (now - sp.t0) / 1000;
      var px = sp.x + sp.vx * tt, py = sp.y + sp.vy * tt + 260 * tt * tt;
      f.fillStyle = 'rgba(255,255,255,' + (0.78 * (1 - q)).toFixed(3) + ')';
      f.beginPath(); f.arc(px, py, sp.r * (1 + q * 0.9), 0, TAU); f.fill();
    }
    var kept = [];
    for (i = 0; i < this.sledSpray.length; i++) if (now < this.sledSpray[i].t0 + this.sledSpray[i].dur) kept.push(this.sledSpray[i]);
    this.sledSpray = kept;
    if (this.mode !== 'sled' || st.phase !== 'run') return;
    /* 속도선 + 부스트 무지개 바람 */
    var spd = SG.clamp((st.speed - 10) / 14, 0, 1);
    var boost = st.boostMs > 0;
    var intensity = boost ? 1 : spd * 0.6;
    if (intensity > 0.05) {
      var n = boost ? 22 : Math.round(8 + spd * 10);
      var t = now / 1000;
      f.lineCap = 'round';
      for (i = 0; i < n; i++) {
        var onRight = (i % 2) === 1;
        var band = Math.sin(i * 127.1) * 0.5 + 0.5;
        var ry = ((t * (1.5 + (i % 5) * 0.3) + i * 0.19) % 1) * h;
        var len = (boost ? 38 : 22) + (i % 4) * 8;
        var bx0 = onRight ? w * (0.76 + band * 0.22) : w * (0.02 + band * 0.22);
        var slant = (onRight ? 1 : -1) * (h - ry) * 0.07;
        if (boost) {
          f.strokeStyle = ['rgba(255,130,130,0.55)', 'rgba(255,210,90,0.55)', 'rgba(130,230,190,0.55)', 'rgba(130,190,255,0.55)', 'rgba(200,150,255,0.55)'][i % 5];
          f.lineWidth = 2.4;
        } else {
          f.strokeStyle = 'rgba(255,255,255,' + (0.34 * intensity).toFixed(3) + ')';
          f.lineWidth = 1.6;
        }
        f.beginPath(); f.moveTo(bx0 + slant, ry); f.lineTo(bx0 + slant * 0.72, ry - len); f.stroke();
      }
      if (boost) {
        var grd = f.createLinearGradient(0, 0, w, 0);
        grd.addColorStop(0, 'rgba(255,120,120,0.16)'); grd.addColorStop(0.25, 'rgba(255,220,100,0.16)'); grd.addColorStop(0.5, 'rgba(120,230,170,0.16)'); grd.addColorStop(0.75, 'rgba(120,190,255,0.16)'); grd.addColorStop(1, 'rgba(200,140,255,0.16)');
        f.fillStyle = grd; f.fillRect(0, 0, 14, h); f.fillRect(w - 14, 0, 14, h);
      }
    }
  };
  Renderer.prototype.sledSetPointer = function (x) {
    var L = SG.sledLayout(this.w, this.h);
    return SG.sledSetTarget(this.sled, (x - L.cx) / Math.max(1, L.range));
  };
  Renderer.prototype.sledNudge = function (d) { return SG.sledNudge(this.sled, d); };
  Renderer.prototype.sledJump = function () { return SG.sledJump(this.sled); };
  Renderer.prototype.resetSled = function (now) {
    if (now !== undefined) this._now = now;
    this.sled = SG.newSledState(this.sled.seed + 1);
    this.sledSpray = []; this._sledPrevX = undefined; this._sledLean = 0; this._sledLastNow = 0;
    this.ripples.length = 0; this.sparks.length = 0; this.pops.length = 0; this.shards.length = 0; this.dust.length = 0;
    if (this.mode === 'sled') this._redrawSled(this._now || 0);
    return this.sled;
  };
  Renderer.prototype.sledInfo = function () {
    var st = this.sled;
    return { phase: st.phase, hearts: st.hearts, dist: st.dist, score: SG.sledScore(st), bonus: st.bonus, speed: st.speed, boostMs: st.boostMs, jumpMs: st.jumpMs, invulnMs: st.invulnMs, stars: st.stars, coins: st.coins, boosts: st.boosts, cleared: st.cleared, hits: st.hits, ux: st.ux, x: st.x, items: st.items.length, elapsedMs: st.elapsedMs };
  };

  /* ---------- 화면 전체 콘페티 · 거품 폭탄 오버레이 ---------- */
  function Party(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.w = 0; this.h = 0; this.dpr = 1; this.items = []; this.last = 0;
  }
  Party.prototype.resize = function (w, h, dpr) {
    dpr = SG.clampDpr(dpr);
    if (this.w === w && this.h === h && this.dpr === dpr) return false;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  };
  Party.prototype.burst = function (x, y, now) {
    if (!this.w) return 0;
    now = now || 0;
    var colors = ['#e2634a', '#e8a33d', '#5d9c74', '#5b8fc7', '#c98ac9', '#f2d16b', '#fff3da'];
    var i;
    for (i = 0; i < 64; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.7;
      var sp = 190 + Math.random() * 420;
      this.items.push({ type: 'conf', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, w: 5 + Math.random() * 5, h: 8 + Math.random() * 7, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 16, color: colors[i % colors.length], t0: now, dur: 1500 + Math.random() * 1000, ph: Math.random() * TAU });
    }
    for (i = 0; i < 14; i++) {
      this.items.push({ type: 'bubble', x: x + (Math.random() - 0.5) * 90, y: y + (Math.random() - 0.5) * 60, vx: (Math.random() - 0.5) * 70, vy: -40 - Math.random() * 110, r: 7 + Math.random() * 15, t0: now, dur: 1700 + Math.random() * 900, ph: Math.random() * TAU });
    }
    for (i = 0; i < 12; i++) {
      var a2 = Math.random() * TAU, s2 = 120 + Math.random() * 260;
      this.items.push({ type: 'star', x: x, y: y, vx: Math.cos(a2) * s2, vy: Math.sin(a2) * s2 - 60, s: 5 + Math.random() * 6, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8, color: colors[(i + 2) % colors.length], t0: now, dur: 800 + Math.random() * 500 });
    }
    if (this.items.length > 170) this.items.splice(0, this.items.length - 170);
    return this.items.length;
  };
  Party.prototype.active = function (now) {
    for (var i = this.items.length - 1; i >= 0; i--) if (now < this.items[i].t0 + this.items[i].dur) return true;
    return false;
  };
  Party.prototype.clear = function () {
    this.items.length = 0;
    if (this.w) this.ctx.clearRect(0, 0, this.w, this.h);
  };
  Party.prototype.tick = function (now) {
    if (!this.w) return 0;
    var f = this.ctx, w = this.w, h = this.h;
    var dt = this.last ? Math.min(0.05, Math.max(0, (now - this.last) / 1000)) : 0.016;
    this.last = now;
    f.clearRect(0, 0, w, h);
    var kept = [];
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      var r = (now - it.t0) / it.dur;
      if (r >= 1) continue;
      kept.push(it);
      if (it.type === 'conf') {
        it.vy += 620 * dt; it.vx *= 0.992;
        it.x += (it.vx + Math.sin(now / 160 + it.ph) * 40) * dt; it.y += it.vy * dt; it.rot += it.vr * dt;
        if (it.y > h + 30) { it.y = h + 30; it.vy = 0; it.vx = 0; }
        f.save(); f.translate(it.x, it.y); f.rotate(it.rot);
        f.globalAlpha = r > 0.8 ? Math.max(0, (1 - r) / 0.2) : 1;
        f.fillStyle = it.color; f.fillRect(-it.w / 2, -it.h / 2, it.w, it.h);
        f.fillStyle = 'rgba(255,255,255,0.35)'; f.fillRect(-it.w / 2, -it.h / 2, it.w, it.h * 0.32);
        f.restore(); f.globalAlpha = 1;
      } else if (it.type === 'bubble') {
        it.vy -= 26 * dt; it.x += (it.vx + Math.sin(now / 300 + it.ph) * 30) * dt; it.y += it.vy * dt;
        var ba = r < 0.1 ? r / 0.1 : (r > 0.75 ? Math.max(0, (1 - r) / 0.25) : 1);
        f.globalAlpha = ba * 0.9;
        f.fillStyle = 'rgba(190,225,246,0.16)';
        f.beginPath(); f.arc(it.x, it.y, it.r, 0, TAU); f.fill();
        f.strokeStyle = 'rgba(255,255,255,0.80)'; f.lineWidth = 1.4;
        f.beginPath(); f.arc(it.x, it.y, it.r, 0, TAU); f.stroke();
        f.strokeStyle = 'rgba(255,214,232,0.55)'; f.lineWidth = 1;
        f.beginPath(); f.arc(it.x, it.y, it.r * 0.78, 2.6, 4.2); f.stroke();
        f.fillStyle = 'rgba(255,255,255,0.85)';
        f.beginPath(); f.arc(it.x - it.r * 0.35, it.y - it.r * 0.38, Math.max(1, it.r * 0.2), 0, TAU); f.fill();
        f.globalAlpha = 1;
      } else {
        it.vy += 360 * dt;
        it.x += it.vx * dt; it.y += it.vy * dt; it.rot += it.vr * dt;
        var sa = (1 - r) * (r < 0.15 ? r / 0.15 : 1);
        f.save(); f.translate(it.x, it.y); f.rotate(it.rot);
        f.globalAlpha = sa; f.fillStyle = it.color;
        f.beginPath(); f.moveTo(0, -it.s * 1.5); f.lineTo(it.s * 0.45, 0); f.lineTo(0, it.s * 1.5); f.lineTo(-it.s * 0.45, 0); f.closePath(); f.fill();
        f.beginPath(); f.moveTo(-it.s * 1.5, 0); f.lineTo(0, -it.s * 0.45); f.lineTo(it.s * 1.5, 0); f.lineTo(0, it.s * 0.45); f.closePath(); f.fill();
        f.restore(); f.globalAlpha = 1;
      }
    }
    this.items = kept;
    return kept.length;
  };

  SG.Renderer = Renderer;
  SG.Party = Party;
  SG.renderUtil = { mulberry32: mulberry32, hexRgb: hexRgb, PEBBLE_SPOTS: PEBBLE_SPOTS };
})(typeof window !== 'undefined' ? window : globalThis);
