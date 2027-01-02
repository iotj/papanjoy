/* 2. 말랑이 꾹꾹이 — 꾹 누르면 매끈한 딤플, 옆으로 늘리면 쫀득 늘어나고 튕긴다 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, cy, R, t = 0;
  var sx, sy, vsx, vsy, ox, oy, vox, voy;
  var elong, dragAng, depth, dragDist;
  var press = null, styleIdx = 0;
  var STYLES = [
    { hi: '#F3EDFF', mid: '#C5BAF3', lo: '#9E92DC', line: 'rgba(116,100,182,0.34)', crown: { mid: '#B7ABEA', lo: '#9689D6', line: 'rgba(116,100,182,0.36)' }, dot: '#C5BAF3' },
    { hi: '#EAF1FF', mid: '#B0C1F0', lo: '#8A9BDA', line: 'rgba(94,110,172,0.32)', crown: { mid: '#9FB0E6', lo: '#7E8FD0', line: 'rgba(94,110,172,0.34)' }, dot: '#B0C1F0' },
    { hi: '#FFF0FA', mid: '#F5BFDC', lo: '#DD97C4', line: 'rgba(168,92,138,0.32)', crown: { mid: '#EEB0D2', lo: '#D68AB9', line: 'rgba(168,92,138,0.34)' }, dot: '#F5BFDC' }
  ];

  function layout() {
    W = BB.W; H = BB.H;
    cx = BB.cx;
    cy = H * 0.47;
    R = Math.min(W * 0.29, H * 0.235, 130);
  }

  function reset() {
    layout();
    t = 0;
    sx = 1; sy = 1; vsx = 0; vsy = 0;
    ox = 0; oy = 0; vox = 0; voy = 0;
    elong = 0; dragAng = 0; depth = 0; dragDist = 0;
    press = null;
    styleIdx = 0;
  }

  function dotPos(i) {
    return { x: cx + (i - 1) * 40, y: H - 88 };
  }

  function update(dt) {
    t += dt;
    /* 중심 스프링 — 드래그한 만큼만 따라오고 손을 떼면 제자리로 */
    var tx = 0, ty = 0, tEl = 0, tAng = dragAng;
    if (press && press.active) {
      tx = BB.clamp(press.dragDx * 0.52, -W * 0.16, W * 0.16);
      ty = BB.clamp(press.dragDy * 0.26, -R * 0.45, R * 0.45);
      var ddx = press.dragDx, ddy = press.dragDy;
      var dd = Math.sqrt(ddx * ddx + ddy * ddy);
      tEl = Math.min(0.38, (dd / R) * 0.48);
      if (dd > 6) tAng = Math.atan2(ddy, ddx);
    }
    vox += ((tx - ox) * 150 - vox * 13) * dt;
    ox += vox * dt;
    voy += ((ty - oy) * 150 - voy * 13) * dt;
    oy += voy * dt;
    dragAng += BB.angDiff(tAng, dragAng) * Math.min(1, dt * 14);
    elong += (tEl - elong) * Math.min(1, dt * 16);

    /* 딤플 깊이 */
    var dT = (press && press.active) ? 0.36 : 0;
    depth += (dT - depth) * Math.min(1, dt * (dT > depth ? 22 : 9));

    /* 납작/통통 스프링 */
    var tsx = 1, tsy = 1;
    if (press && press.active) {
      tsx = 1.12 + tEl * 0.35;
      tsy = 0.87 - tEl * 0.10;
    }
    vsx += ((tsx - sx) * 230 - vsx * 12.5) * dt;
    sx += vsx * dt;
    vsy += ((tsy - sy) * 230 - vsy * 12.5) * dt;
    sy += vsy * dt;
    sx = BB.clamp(sx, 0.72, 1.55);
    sy = BB.clamp(sy, 0.66, 1.36);

    if (!press && (Math.abs(vsx) + Math.abs(vsy) > 1.5)) BB.audio.squishWobble(styleIdx);
  }

  function blobPath(c, dentAng, dentAmt, pressDist) {
    var N = 96, i, th, g, rr;
    c.beginPath();
    for (i = 0; i <= N; i++) {
      th = (i / N) * Math.PI * 2;
      g = Math.exp(-Math.pow(BB.angDiff(th, dentAng) / 0.52, 2));
      rr = R * (1 - dentAmt * g * (0.22 + 0.78 * pressDist));
      if (i === 0) c.moveTo(Math.cos(th) * rr, Math.sin(th) * rr);
      else c.lineTo(Math.cos(th) * rr, Math.sin(th) * rr);
    }
    c.closePath();
  }

  function drawDot(c, i, active) {
    var p = dotPos(i);
    var st = STYLES[i];
    c.save();
    c.translate(p.x, p.y);
    if (active) {
      c.beginPath();
      c.arc(0, 0, 17, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,255,255,0.92)';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = 'rgba(150,128,214,0.55)';
      c.stroke();
    }
    var g = c.createRadialGradient(-4, -5, 1, 0, 0, 12);
    g.addColorStop(0, st.hi);
    g.addColorStop(0.55, st.mid);
    g.addColorStop(1, st.lo);
    c.beginPath();
    c.arc(0, 0, active ? 11.5 : 10, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = st.line;
    c.stroke();
    c.beginPath();
    c.ellipse(-3.4, -4, 3.4, 2, -0.6, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fill();
    c.restore();
  }

  function draw(c) {
    var st = STYLES[styleIdx];
    var bx = cx + ox;
    var by = cy + oy + Math.sin(t * 1.6) * 2;

    BB.shadow(c, bx, by + R * 1.04 * sy, R * 1.06 * (1 + 0.12 * (sx - 1) + 0.15 * elong), R * 0.24, '128,104,116', 1);

    var angLocal = 0, pressDist = 0;
    if (press && press.active) {
      var lx = press.px - bx, ly = press.py - by;
      var dd = Math.sqrt(lx * lx + ly * ly);
      pressDist = BB.clamp(dd / R, 0, 0.94);
      angLocal = Math.atan2(ly, lx) - dragAng;
    }
    var dentAmt = depth;

    /* ── 몸통 ── */
    c.save();
    c.translate(bx, by);
    c.rotate(dragAng);
    c.scale(1 + elong, 1 - elong * 0.36);
    c.scale(sx, sy);
    blobPath(c, angLocal, dentAmt, pressDist);
    var g = c.createRadialGradient(-R * 0.30, -R * 0.36, R * 0.08, 0, 0, R * 1.14);
    g.addColorStop(0, st.hi);
    g.addColorStop(0.5, st.mid);
    g.addColorStop(1, st.lo);
    c.fillStyle = g;
    c.fill();

    /* 클립 후 내부 음영/윤기 */
    c.save();
    blobPath(c, angLocal, dentAmt, pressDist);
    c.clip();
    /* 아래 반사광 */
    var gb = c.createRadialGradient(R * 0.22, R * 0.66, 0, R * 0.22, R * 0.56, R * 0.85);
    gb.addColorStop(0, 'rgba(255,255,255,0.30)');
    gb.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gb;
    c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
    /* 딤플 그림자 */
    if (dentAmt > 0.01) {
      var dxp = Math.cos(angLocal) * R * pressDist * 0.92;
      var dyp = Math.sin(angLocal) * R * pressDist * 0.92;
      var gd = c.createRadialGradient(dxp, dyp, R * 0.03, dxp, dyp, R * 0.72);
      gd.addColorStop(0, 'rgba(110,94,178,' + (0.38 * (dentAmt / 0.36)) + ')');
      gd.addColorStop(0.55, 'rgba(110,94,178,' + (0.12 * (dentAmt / 0.36)) + ')');
      gd.addColorStop(1, 'rgba(110,94,178,0)');
      c.fillStyle = gd;
      c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
      /* 딤플 반대편 밝은 테두리 */
      var gp = c.createRadialGradient(dxp - Math.cos(angLocal) * R * 0.5, dyp - Math.sin(angLocal) * R * 0.5, R * 0.02, dxp - Math.cos(angLocal) * R * 0.5, dyp - Math.sin(angLocal) * R * 0.5, R * 0.5);
      gp.addColorStop(0, 'rgba(255,255,255,' + (0.34 * (dentAmt / 0.36)) + ')');
      gp.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gp;
      c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
    }
    /* 반짝 하이라이트 */
    c.save();
    c.translate(-R * 0.40, -R * 0.46);
    c.rotate(-0.6);
    c.beginPath();
    c.ellipse(0, 0, R * 0.29, R * 0.16, 0, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.62)';
    c.fill();
    c.restore();
    c.beginPath();
    c.arc(-R * 0.56, -R * 0.14, R * 0.075, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.48)';
    c.fill();
    c.beginPath();
    c.ellipse(R * 0.34, R * 0.56, R * 0.16, R * 0.07, 0.5, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.22)';
    c.fill();
    c.restore();

    /* 소프트 엣지 — 진한 외곽선 대신 연한 동색 테두리 */
    var lw = Math.max(1.2, R * 0.030);
    c.save();
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.strokeStyle = st.line;
    c.shadowColor = st.line;
    c.shadowBlur = Math.max(2, R * 0.07);
    blobPath(c, angLocal, dentAmt, pressDist);
    c.stroke();
    c.restore();
    c.restore();

    /* ── 얼굴 (몸통과 같은 회전·늘어남 안에서 함께 돈다) ── */
    c.save();
    c.translate(bx, by);
    c.rotate(dragAng);
    c.scale(1 + elong, 1 - elong * 0.36);
    c.scale(1 + (sx - 1) * 0.82, 1 + (sy - 1) * 0.82);
    var sq = BB.clamp(depth / 0.36, 0, 1);
    var ink = 'rgba(104,86,160,0.78)';
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = ink;
    c.lineWidth = Math.max(2, R * 0.048);
    if (sq < 0.38) {
      /* 웃는 눈 ∩ ∩ */
      c.beginPath();
      c.arc(-R * 0.30, -R * 0.02, R * 0.115, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
      c.beginPath();
      c.arc(R * 0.30, -R * 0.02, R * 0.115, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
      /* 웃는 입 */
      c.beginPath();
      c.arc(0, R * 0.05, R * 0.105, Math.PI * 0.16, Math.PI * 0.84);
      c.stroke();
    } else {
      /* 꾹 눌린 눈 ＞ ＜ */
      c.beginPath();
      c.moveTo(-R * 0.42, -R * 0.12);
      c.lineTo(-R * 0.27, -R * 0.04);
      c.lineTo(-R * 0.42, R * 0.04);
      c.stroke();
      c.beginPath();
      c.moveTo(R * 0.42, -R * 0.12);
      c.lineTo(R * 0.27, -R * 0.04);
      c.lineTo(R * 0.42, R * 0.04);
      c.stroke();
      /* 동그란 입 */
      c.beginPath();
      c.ellipse(0, R * 0.14, R * 0.052 * (1 + 0.4 * sq), R * 0.072, 0, 0, Math.PI * 2);
      c.fillStyle = ink;
      c.fill();
    }
    /* 볼터치 */
    c.fillStyle = 'rgba(248,168,190,' + (0.50 + 0.2 * sq) + ')';
    c.beginPath();
    c.ellipse(-R * 0.47, R * 0.11 + 0.02 * R * sq, R * 0.105, R * 0.062, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(R * 0.47, R * 0.11 + 0.02 * R * sq, R * 0.105, R * 0.062, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* ── 왕관 꼭지 ── */
    c.save();
    c.translate(bx, by);
    c.rotate(dragAng);
    c.scale(1 + elong, 1 - elong * 0.36);
    c.scale(sx, sy);
    BB.drawCrown(c, R * 0.02, -R * 0.80, R * 0.31, st.crown);
    c.restore();

    /* ── 색깔 점 3개 ── */
    for (var i = 0; i < 3; i++) drawDot(c, i, i === styleIdx);
  }

  function down(p) {
    for (var i = 0; i < 3; i++) {
      var d = dotPos(i);
      if (BB.dist(p.x, p.y, d.x, d.y) < 24) {
        styleIdx = i;
        BB.audio.topping();
        vsy -= 1.6;
        return;
      }
    }
    var bx = cx + ox, by = cy + oy;
    var dx = p.x - bx, dy = p.y - by;
    if (dx * dx + dy * dy < Math.pow(R * 1.12, 2)) {
      press = { id: p.id, active: true, px: p.x, py: p.y, startX: p.x, startY: p.y, dragDx: 0, dragDy: 0, downT: t, moved: 0, vx: 0, vy: 0 };
      depth = Math.max(depth, 0.05);
      vsx += 1.4;
      vsy -= 1.6;
      BB.audio.squishPress(styleIdx);
    }
  }

  function move(p, dx, dy) {
    if (!press || !press.active || p.id !== press.id) return;
    press.px = p.x; press.py = p.y;
    press.dragDx = p.x - press.startX;
    press.dragDy = p.y - press.startY;
    press.moved += Math.abs(dx) + Math.abs(dy);
    press.rubAcc = (press.rubAcc || 0) + Math.abs(dx) + Math.abs(dy);
    if (styleIdx > 0 && press.rubAcc > 9) {
      press.rubAcc = 0;
      BB.audio.squishRub(styleIdx);
    }
    press.vx = press.vx * 0.55 + dx * 9;
    press.vy = press.vy * 0.55 + dy * 9;
  }

  function up(p) {
    if (!press || p.id !== press.id) return;
    var dur = t - press.downT;
    var vx = press.vx, vy = press.vy, moved = press.moved;
    press.active = false;
    press = null;
    BB.audio.squishPop(styleIdx);
    vsy -= 1.5;
    if (dur < 0.18 && moved < 12) {
      vsx += 1.8;
      vsy -= 2.0;
    }
    if (Math.abs(vx) > 120) vox += vx * 0.55;
    if (Math.abs(vy) > 120) voy += vy * 0.35;
  }

  BB.register('squish', {
    reset: reset,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    move: move,
    up: up,
    snap: function () { return { x: cx, y: cy, side: R * 2.95 }; },
    _peek: function () { return { sx: sx, sy: sy, depth: depth, elong: elong, dragAng: dragAng, ox: ox, oy: oy, pressed: !!(press && press.active), style: styleIdx }; }
  });
})();
