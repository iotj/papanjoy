/* 4. 바구니에 쏙 담기 — 떨어지는 블루베리를 라탄 바구니로 받아 담기 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, R, rxOut, ryOut, rxIn, ryIn, depth, rs, by;
  var bx, targetBx, prevBx, tilt, tiltV, bounceT, t = 0;
  var berries = [], pile = [], slots = [], loose = [], rings = [], sparks = [];
  var spawnT = 0.1, leafT = 0.2, slotCounter = 0, caught = 0;
  var PALS = [BB.BERRY.classic, BB.BERRY.blue, BB.BERRY.deep];

  function layout() {
    W = BB.W; H = BB.H; cx = BB.cx;
    R = Math.min(W * 0.30, 118);
    rxOut = R * 1.12;
    ryOut = R * 0.27;
    rxIn = R * 0.95;
    ryIn = R * 0.215;
    depth = R * 0.60;
    rs = rxIn * 0.205;
    by = H * 0.785;
    slots = [];
    var rows = [
      { z: -0.23, xs: [-0.42, 0, 0.42] },
      { z: -0.07, xs: [-0.60, -0.20, 0.20, 0.60] },
      { z: 0.10, xs: [-0.41, 0, 0.41] }
    ];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < rows[r].xs.length; i++) {
        slots.push({ x: rows[r].xs[i] * rxIn, z: rows[r].z * rxIn, rot: BB.rand(-0.45, 0.45), pal: Math.floor(Math.random() * 3) });
      }
    }
  }

  function reset() {
    layout();
    t = 0; bx = cx; targetBx = cx; prevBx = cx; tilt = 0; tiltV = 0; bounceT = 1;
    berries = []; pile = []; loose = []; rings = []; sparks = [];
    spawnT = 0.08; leafT = 0.25; slotCounter = 0; caught = 0;
  }

  function clampBx(x) {
    var lo = Math.max(BB.left + rxOut + 4, rxOut + 6);
    var hi = Math.min(BB.right - rxOut - 4, W - rxOut - 6);
    return BB.clamp(x, lo, hi);
  }

  function spawnBerry() {
    var r = rs * BB.rand(0.94, 1.1);
    var lo = Math.max(BB.left + 20, 22) + r;
    var hi = Math.min(BB.right - 20, W - 22) - r;
    berries.push({
      x: BB.rand(lo, hi), y: -r - 16, vy: BB.rand(30, 70), vx: BB.rand(-14, 14),
      r: r, rot: BB.rand(-0.7, 0.7), vr: BB.rand(-0.9, 0.9),
      pal: PALS[Math.random() < 0.55 ? 0 : (Math.random() < 0.6 ? 1 : 2)],
      leaf: Math.random() < 0.74, state: 'fall', bounces: 0
    });
  }

  function spawnLooseLeaf() {
    loose.push({
      x: BB.left + Math.random() * BB.fieldW,
      y: -20, vx: BB.rand(-24, 24), vy: BB.rand(42, 72),
      rot: Math.random() * 6, vr: BB.rand(-1.6, 1.6), ph: Math.random() * 6,
      len: BB.rand(15, 23)
    });
  }

  function startInto(b) {
    var idx = slotCounter % slots.length;
    slotCounter++;
    b.state = 'into';
    b.slotIdx = idx;
    b.from = { x: b.x, y: b.y, r: b.r, rot: b.rot };
    b.t01 = 0;
    bounceT = 0.001;
    BB.audio.basketCatch();
    rings.push({ x: bx + (b.x - bx) * 0.45, y: by - ryOut * 0.35, r0: rs * 0.5, r1: rs * 1.9, life: 0, dur: 0.36 });
    for (var i = 0; i < 5; i++) {
      var ang = -Math.PI * 0.5 + BB.rand(-1.3, 1.3);
      var sp = BB.rand(40, 110);
      sparks.push({ x: b.x, y: by - ryOut * 0.4, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: BB.rand(2.5, 5), life: 0, max: BB.rand(0.3, 0.55), col: Math.random() < 0.5 ? '#FFF1B4' : '#FFFFFF' });
    }
  }

  function pileAdd(slotIdx) {
    for (var i = pile.length - 1; i >= 0; i--) if (pile[i].slot === slotIdx) pile.splice(i, 1);
    pile.push({ slot: slotIdx, rot: slots[slotIdx].rot, pal: Math.floor(Math.random() * 3), born: t, scale: 1.3 });
    caught++;
  }

  function update(dt) {
    t += dt;
    /* 바구니 이동 */
    prevBx = bx;
    bx += (targetBx - bx) * Math.min(1, dt * 15);
    var vx = (bx - prevBx) / Math.max(dt, 0.001);
    var tTilt = BB.clamp(vx * 0.0010, -0.15, 0.15);
    tiltV += ((tTilt - tilt) * 110 - tiltV * 11) * dt;
    tilt += tiltV * dt;
    if (bounceT < 1) bounceT += dt;

    /* 떨어지는 베리 */
    spawnT -= dt;
    var falling = 0;
    for (var i = 0; i < berries.length; i++) if (berries[i].state === 'fall') falling++;
    if (spawnT <= 0 && falling < 4) {
      spawnBerry();
      spawnT = BB.rand(0.5, 0.84);
    }
    leafT -= dt;
    if (leafT <= 0) {
      spawnLooseLeaf();
      leafT = BB.rand(0.5, 1.0);
    }

    for (i = berries.length - 1; i >= 0; i--) {
      var b = berries[i];
      if (b.state === 'fall') {
        b.vy = Math.min(640, b.vy + 430 * dt);
        b.y += b.vy * dt;
        b.x += b.vx * dt;
        b.rot += b.vr * dt;
        var minX = Math.max(BB.left + 16, 18) + b.r;
        var maxX = Math.min(BB.right - 16, W - 18) - b.r;
        if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx); }
        if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx); }
        if (b.y + b.r * 0.5 >= by - ryOut * 0.55) {
          if (Math.abs(b.x - bx) <= rxIn - b.r * 0.05) {
            startInto(b);
          } else {
            b.state = 'miss';
          }
        }
      } else if (b.state === 'miss') {
        b.vy += 430 * dt;
        b.y += b.vy * dt;
        b.x += b.vx * dt;
        b.rot += b.vr * dt;
        if (b.y + b.r >= H - 10 && b.bounces < 1) {
          b.bounces++;
          b.y = H - 10 - b.r;
          b.vy = -Math.abs(b.vy) * 0.34;
          b.vx += (b.x < cx ? -80 : 80);
          BB.audio.basketMiss();
        }
        if (b.y > H + 80) berries.splice(i, 1);
      } else if (b.state === 'into') {
        b.t01 += dt * 4.9;
        var e = BB.easeOut(Math.min(1, b.t01));
        var sl = slots[b.slotIdx];
        b.x = BB.lerp(b.from.x, bx + sl.x, e);
        b.y = BB.lerp(b.from.y, by + sl.z, e);
        b.r = BB.lerp(b.from.r, rs * 0.99, e);
        b.rot = BB.lerp(b.from.rot, sl.rot, e);
        if (b.t01 >= 1) {
          pileAdd(b.slotIdx);
          berries.splice(i, 1);
        }
      }
    }

    for (i = pile.length - 1; i >= 0; i--) {
      var pe = pile[i];
      pe.scale = 1 + 0.30 * (1 - BB.easeOut(Math.min(1, (t - pe.born) / 0.24)));
    }
    for (i = loose.length - 1; i >= 0; i--) {
      var lf = loose[i];
      lf.y += lf.vy * dt;
      lf.x += (lf.vx + Math.sin(t * 1.8 + lf.ph) * 26) * dt;
      lf.rot += lf.vr * dt;
      if (lf.y > H + 30) loose.splice(i, 1);
    }
    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].life += dt;
      if (rings[i].life >= rings[i].dur) rings.splice(i, 1);
    }
    for (i = sparks.length - 1; i >= 0; i--) {
      var sp = sparks[i];
      sp.life += dt;
      if (sp.life >= sp.max) { sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      sp.vy += 160 * dt;
    }
  }

  function bodyPath(c) {
    c.beginPath();
    c.moveTo(-rxOut, 0);
    c.bezierCurveTo(-rxOut, depth * 0.52, -R * 0.94, depth * 0.94, -R * 0.72, depth);
    c.quadraticCurveTo(0, depth * 1.15, R * 0.72, depth);
    c.bezierCurveTo(R * 0.94, depth * 0.94, rxOut, depth * 0.52, rxOut, 0);
    c.closePath();
  }

  function drawBody(c) {
    bodyPath(c);
    var g = c.createLinearGradient(-rxOut, 0, rxOut, depth);
    g.addColorStop(0, '#FBEBD3');
    g.addColorStop(0.35, '#F5DAB4');
    g.addColorStop(0.72, '#ECCA9B');
    g.addColorStop(1, '#E1B988');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(155,108,60,0.34)';
    c.shadowBlur = 5;
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(155,108,60,0.34)';
    c.lineJoin = 'round';
    c.stroke();
    c.restore();

    /* 짜임 무늬 */
    c.save();
    bodyPath(c);
    c.clip();
    var k, y, wA, u, tx, ty, bx0, by0;
    for (k = 1; k <= 5; k++) {
      y = depth * k / 5.4;
      wA = BB.lerp(rxOut, R * 0.74, Math.min(1, y / depth));
      c.beginPath();
      c.moveTo(-wA, y);
      c.quadraticCurveTo(0, y + depth * 0.085, wA, y);
      c.strokeStyle = 'rgba(160,110,60,0.26)';
      c.lineWidth = R * 0.030;
      c.stroke();
      c.beginPath();
      c.moveTo(-wA * 0.97, y + R * 0.030);
      c.quadraticCurveTo(0, y + depth * 0.085 + R * 0.030, wA * 0.97, y + R * 0.030);
      c.strokeStyle = 'rgba(255,247,228,0.62)';
      c.lineWidth = R * 0.022;
      c.stroke();
    }
    for (u = -0.84; u <= 0.85; u += 0.21) {
      tx = u * rxOut;
      ty = ryOut * Math.sqrt(Math.max(0, 1 - u * u));
      bx0 = u * R * 0.74;
      by0 = depth + depth * 0.075 * (1 - u * u) + ryOut * 0.2;
      c.beginPath();
      c.moveTo(tx, ty);
      c.quadraticCurveTo((tx + bx0) / 2 + u * R * 0.03, (ty + by0) / 2, bx0, by0);
      c.strokeStyle = 'rgba(160,110,60,0.24)';
      c.lineWidth = R * 0.034;
      c.stroke();
      c.beginPath();
      c.moveTo(tx + R * 0.026, ty);
      c.quadraticCurveTo((tx + bx0) / 2 + u * R * 0.03 + R * 0.026, (ty + by0) / 2, bx0 + R * 0.026, by0);
      c.strokeStyle = 'rgba(255,248,232,0.58)';
      c.lineWidth = R * 0.022;
      c.stroke();
    }
    /* 왼쪽 밝은 광택 */
    var hl = c.createLinearGradient(-rxOut, 0, -rxOut * 0.2, depth * 0.5);
    hl.addColorStop(0, 'rgba(255,250,236,0.46)');
    hl.addColorStop(1, 'rgba(255,250,236,0)');
    c.fillStyle = hl;
    c.fillRect(-rxOut, 0, rxOut, depth);
    c.restore();
  }

  function drawRing(c, part) {
    c.save();
    if (part === 'back') {
      c.beginPath();
      c.rect(-rxOut * 1.3, -ryOut * 1.7, rxOut * 2.6, ryOut * 1.7);
      c.clip();
    } else if (part === 'front') {
      c.beginPath();
      c.rect(-rxOut * 1.3, 0, rxOut * 2.6, ryOut * 1.7);
      c.clip();
    }
    c.beginPath();
    c.ellipse(0, 0, rxOut, ryOut, 0, 0, Math.PI * 2);
    c.ellipse(0, 0, rxIn, ryIn, 0, 0, Math.PI * 2);
    var gr = c.createLinearGradient(0, -ryOut, 0, ryOut);
    gr.addColorStop(0, '#FDF3E2');
    gr.addColorStop(0.5, '#F8E3C4');
    gr.addColorStop(1, '#EFD1A7');
    c.fillStyle = gr;
    c.fill('evenodd');
    c.lineWidth = 1.7;
    c.strokeStyle = 'rgba(155,108,60,0.34)';
    c.beginPath();
    c.ellipse(0, 0, rxOut, ryOut, 0, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1.3;
    c.strokeStyle = 'rgba(155,108,60,0.26)';
    c.beginPath();
    c.ellipse(0, 0, rxIn, ryIn, 0, 0, Math.PI * 2);
    c.stroke();

    /* 테두리 꼬임 무늬 */
    var rxm = (rxOut + rxIn) / 2, rym = (ryOut + ryIn) / 2;
    var h = (rxOut - rxIn) * 0.30;
    c.strokeStyle = 'rgba(155,108,60,0.34)';
    c.lineWidth = Math.max(1.2, R * 0.018);
    c.lineCap = 'round';
    for (var i = 0; i < 46; i++) {
      var ang = (i / 46) * Math.PI * 2;
      var px = Math.cos(ang) * rxm, py = Math.sin(ang) * rym;
      var nl = Math.sqrt(px * px + py * py) || 1;
      var nxr = px / nl, nyr = py / nl;
      var txr = -Math.sin(ang), tyr = Math.cos(ang);
      var dx1 = (nxr * 0.88 + txr * 0.48) / 1.0, dy1 = (nyr * 0.88 + tyr * 0.48) / 1.0;
      var dl = Math.sqrt(dx1 * dx1 + dy1 * dy1) || 1;
      dx1 /= dl; dy1 /= dl;
      c.beginPath();
      c.moveTo(px - dx1 * h, py - dy1 * h);
      c.lineTo(px + dx1 * h, py + dy1 * h);
      c.stroke();
    }
    /* 테두리 윗면 밝은 선 */
    c.beginPath();
    c.ellipse(0, -ryOut * 0.10, rxOut * 0.90, ryOut * 0.78, 0, Math.PI * 1.08, Math.PI * 1.92);
    c.strokeStyle = 'rgba(255,252,240,0.78)';
    c.lineWidth = Math.max(1.4, R * 0.024);
    c.lineCap = 'round';
    c.stroke();
    c.restore();
  }

  /* 바구니 바닥에 닿는 베리마다 부드러운 접촉 그림자 — 폭신하게 담긴 입체감 */
  function drawContactShadows(c) {
    var i;
    /* 더미 전체가 바닥에 깔리는 은은한 그림자 */
    c.save();
    c.translate(rxIn * 0.02, ryIn * 0.20);
    c.scale(rxIn * 0.94, ryIn * 0.84);
    var ga = c.createRadialGradient(0, 0, 0.10, 0, 0, 1);
    ga.addColorStop(0, 'rgba(86,56,28,0.26)');
    ga.addColorStop(0.62, 'rgba(86,56,28,0.16)');
    ga.addColorStop(1, 'rgba(86,56,28,0)');
    c.fillStyle = ga;
    c.beginPath();
    c.arc(0, 0, 1, 0, Math.PI * 2);
    c.fill();
    c.restore();
    for (i = 0; i < pile.length; i++) {
      var pe = pile[i];
      var sl = slots[pe.slot];
      var sc = 1 + (pe.scale - 1) * 0.5;
      /* 베리 아래로 넓게 번지는 부드러운 그림자 */
      c.save();
      c.translate(sl.x + rs * 0.30 * sc, sl.z + rs * 0.70 * sc);
      c.scale(rs * 1.34 * sc, rs * 0.56 * sc);
      var g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(88,56,28,0.48)');
      g.addColorStop(0.48, 'rgba(88,56,28,0.28)');
      g.addColorStop(1, 'rgba(88,56,28,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      c.restore();
      /* 베리 바로 아래 짙은 접촉점 */
      c.save();
      c.translate(sl.x + rs * 0.10 * sc, sl.z + rs * 0.50 * sc);
      c.scale(rs * 0.95 * sc, rs * 0.32 * sc);
      var g2 = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g2.addColorStop(0, 'rgba(70,40,16,0.44)');
      g2.addColorStop(0.55, 'rgba(70,40,16,0.24)');
      g2.addColorStop(1, 'rgba(70,40,16,0)');
      c.fillStyle = g2;
      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  function drawPile(c) {
    var sorted = pile.slice().sort(function (a, b) { return slots[a.slot].z - slots[b.slot].z; });
    for (var i = 0; i < sorted.length; i++) {
      var pe = sorted[i];
      var sl = slots[pe.slot];
      BB.drawBerry(c, sl.x, sl.z - ryIn * 0.30, rs * pe.scale, { rot: pe.rot, pal: PALS[pe.pal] });
    }
  }

  function drawBasket(c) {
    var sy = 1;
    if (bounceT < 1) sy = 1 + 0.05 * Math.sin(bounceT * 26) * Math.exp(-bounceT * 7.5);
    BB.shadow(c, bx, by + depth + R * 0.15, rxOut * 1.08, R * 0.20, '128,102,88', 1);
    c.save();
    c.translate(bx, by);
    c.rotate(tilt);
    c.translate(0, depth);
    c.scale(1, sy);
    c.translate(0, -depth);

    drawBody(c);

    /* 안쪽 바닥 */
    c.beginPath();
    c.ellipse(0, 0, rxIn, ryIn, 0, 0, Math.PI * 2);
    var gi = c.createLinearGradient(0, -ryIn, 0, ryIn);
    gi.addColorStop(0, '#D9BA95');
    gi.addColorStop(1, '#EDD3B0');
    c.fillStyle = gi;
    c.fill();

    /* 베리 접촉 그림자 — 안쪽 바닥 안에만 부드럽게 깔림 */
    c.save();
    c.beginPath();
    c.ellipse(0, 0, rxIn * 0.985, ryIn * 0.985, 0, 0, Math.PI * 2);
    c.clip();
    drawContactShadows(c);
    c.restore();

    /* 뒤쪽 테두리 — 베리 뒤에 깔림 */
    drawRing(c, 'back');

    /* 담긴 베리들 — 어떤 클리핑도 없이 윗부분이 봉긋하게 솟아 보인다 */
    drawPile(c);

    /* 앞쪽 테두리 — 베리 아랫부분을 자연스럽게 덮음 */
    drawRing(c, 'front');

    c.restore();
  }

  function drawFallingBerry(c, b) {
    c.save();
    c.translate(b.x, b.y);
    c.rotate(b.rot);
    if (b.leaf) {
      BB.drawLeaf(c, -b.r * 0.36, -b.r * 0.60, b.r * 1.28, -2.32, {});
      BB.drawLeaf(c, b.r * 0.20, -b.r * 0.70, b.r * 1.06, -0.72, {});
    }
    BB.drawBerry(c, 0, 0, b.r, { rot: 0, pal: b.pal });
    c.restore();
  }

  function draw(c) {
    var i;
    /* 흩날리는 잎 */
    for (i = 0; i < loose.length; i++) {
      var lf = loose[i];
      BB.drawLeaf(c, lf.x, lf.y, lf.len, lf.rot, { c0: '#A9D97C', c1: '#6DB257' });
    }
    /* 떨어지는 베리 */
    for (i = 0; i < berries.length; i++) {
      if (berries[i].state !== 'into') drawFallingBerry(c, berries[i]);
    }
    drawBasket(c);
    /* 담기는 중인 베리 */
    for (i = 0; i < berries.length; i++) {
      if (berries[i].state === 'into') drawFallingBerry(c, berries[i]);
    }
    /* 고리 */
    for (i = 0; i < rings.length; i++) {
      var rg = rings[i];
      var e = BB.easeOut(rg.life / rg.dur);
      c.beginPath();
      c.arc(rg.x, rg.y, BB.lerp(rg.r0, rg.r1, e), 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,246,214,' + (0.9 * (1 - rg.life / rg.dur)) + ')';
      c.lineWidth = 3 * (1 - e) + 1;
      c.stroke();
    }
    /* 반짝 */
    for (i = 0; i < sparks.length; i++) {
      var sp = sparks[i];
      BB.sparkle(c, sp.x, sp.y, sp.r * (1 - sp.life / sp.max * 0.4), sp.col, 1 - sp.life / sp.max, sp.life * 4);
    }
  }

  function down(p) {
    targetBx = clampBx(p.x);
  }
  function move(p, dx) {
    if (p.down || p.type === 'mouse') targetBx = clampBx(p.x);
  }

  BB.register('basket', {
    reset: reset,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    move: move,
    snap: function () { return { x: bx, y: by - R * 0.45, side: Math.min(W, 540) }; },
    count: function () { return '🫐 ' + caught; },
    _peek: function () {
      return {
        bx: bx, by: by, pile: pile.length, caught: caught, falling: berries.length, slots: slots,
        pileSlots: pile.map(function (p) { return { slot: p.slot, scale: p.scale }; }),
        fallList: berries.filter(function (b) { return b.state === 'fall'; }).map(function (b) { return { x: b.x, y: b.y }; }),
        geo: { R: R, rs: rs, rxIn: rxIn, ryIn: ryIn, ryOut: ryOut, depth: depth }
      };
    }
  });
})();
