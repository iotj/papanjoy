/* 5. 블루베리 씻기 — 크림 화이트 세라믹 그릇, 문지르면 비누 거품이 보글보글 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, cy, R, ry, depth, rxIn, ryIn, rxW, ryW, rxWt, ryWt, rBerry;
  var berries = [], foam = [], ripples = [], stars = [], t = 0;
  var slosh = 0, sloshV = 0, rubAcc = 0, soundAcc = 0, doneCount = 0, won = false;

  function layout() {
    W = BB.W; H = BB.H; cx = BB.cx;
    R = Math.min(W * 0.40, H * 0.30, 190);
    ry = R * 0.34;
    depth = R * 0.58;
    rxIn = R * 0.87;
    ryIn = ry * 0.87;
    rxW = R * 0.82;
    ryW = ry * 0.80;
    rxWt = R * 0.68;
    ryWt = ry * 0.78;
    rBerry = R * 0.128;
    cy = H * 0.50;
  }

  function reset() {
    layout();
    t = 0; slosh = 0; sloshV = 0; rubAcc = 0; soundAcc = 0; doneCount = 0; won = false;
    hideWin();
    berries = []; foam = []; ripples = []; stars = [];
    var rows = [
      { ny: -0.62, nxs: [-0.50, 0.02, 0.52] },
      { ny: -0.02, nxs: [-0.62, 0.0, 0.62] },
      { ny: 0.64, nxs: [-0.33, 0.34] }
    ];
    for (var r = 0; r < rows.length; r++) {
      for (var i = 0; i < rows[r].nxs.length; i++) {
        berries.push({
          nx: rows[r].nxs[i] + BB.rand(-0.03, 0.03),
          ny: rows[r].ny + BB.rand(-0.04, 0.04),
          ph: Math.random() * 6,
          rot: BB.rand(-0.6, 0.6),
          r: rBerry * BB.rand(0.92, 1.06),
          clean: 0, foam: 0, done: false, px: cx, py: cy
        });
      }
    }
    updateBerryPos();
  }

  function updateBerryPos() {
    for (var i = 0; i < berries.length; i++) {
      var b = berries[i];
      var bob = Math.sin(t * 2.0 + b.ph) * 2.4 + Math.sin(t * 1.3 + b.ph * 1.7) * 1.2;
      b.px = cx + b.nx * rxWt + slosh * (0.35 + 0.3 * (b.ny * 0.5 + 0.5));
      b.py = cy + b.ny * ryWt + bob + slosh * 0.08 * b.ny;
    }
  }

  function spawnFoam(x, y, n, big) {
    for (var i = 0; i < n; i++) {
      if (foam.length > 190) return;
      var k = R / 156;
      foam.push({
        x: x + BB.rand(-14, 14) * k, y: y + BB.rand(-10, 10) * k,
        vx: BB.rand(-28, 28) * k, vy: BB.rand(-30, 6) * k,
        r: BB.rand(3.2, big ? 10.5 : 7.5) * k,
        life: 0, max: BB.rand(0.55, 1.35),
        ph: Math.random() * 6
      });
    }
  }

  function spawnRipple(x, y, size) {
    ripples.push({ x: x, y: y, r0: 6, r1: size, life: 0, dur: 0.62 });
  }

  function burstStars(x, y) {
    for (var i = 0; i < 9; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = BB.rand(40, 130);
      stars.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30,
        r: BB.rand(4, 10) * (R / 156), life: 0, max: BB.rand(0.4, 0.8),
        col: Math.random() < 0.5 ? '#FFF2B6' : '#FFFFFF', rot: Math.random() * 3, vr: BB.rand(-4, 4)
      });
    }
  }

  function update(dt) {
    t += dt;
    sloshV += (-slosh * 62 - sloshV * 3.2) * dt;
    slosh += sloshV * dt;
    slosh = BB.clamp(slosh, -R * 0.10, R * 0.10);
    updateBerryPos();
    var i, p;
    for (i = 0; i < berries.length; i++) {
      var b = berries[i];
      if (b.foam > 0) b.foam = Math.max(0, b.foam - dt * 0.18);
    }
    for (i = foam.length - 1; i >= 0; i--) {
      p = foam[i];
      p.life += dt;
      if (p.life >= p.max) { foam.splice(i, 1); continue; }
      p.x += (p.vx + Math.sin(t * 2.4 + p.ph) * 10) * dt;
      p.y += p.vy * dt;
      p.vy -= 10 * dt;
      p.vx *= (1 - 1.1 * dt);
    }
    for (i = ripples.length - 1; i >= 0; i--) {
      ripples[i].life += dt;
      if (ripples[i].life >= ripples[i].dur) ripples.splice(i, 1);
    }
    for (i = stars.length - 1; i >= 0; i--) {
      p = stars[i];
      p.life += dt;
      if (p.life >= p.max) { stars.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.rot += p.vr * dt;
    }
    /* 모두 반짝반짝 깨끗해지면(clean >= 0.95) 성공! */
    if (!won && berries.length) {
      var allClean = true;
      for (i = 0; i < berries.length; i++) {
        if (berries[i].clean < 0.95) { allClean = false; break; }
      }
      if (allClean) win();
    }
  }

  /* ── 성공 오버레이 카드 (쌓기와 동일한 디자인) ── */
  var winBound = false;
  function winEls() {
    return {
      box: document.getElementById('washWin'),
      retry: document.getElementById('washWinRetry'),
      quit: document.getElementById('washWinQuit'),
      close: document.getElementById('washWinClose')
    };
  }
  function ensureWinUI() {
    if (winBound) return;
    var e = winEls();
    if (!e.box || !e.retry) return;
    winBound = true;
    e.retry.addEventListener('click', function () {
      if (BB.retryStation) BB.retryStation(); else reset();
    });
    e.quit.addEventListener('click', function () {
      if (BB.goHome) BB.goHome(); else reset();
    });
    e.close.addEventListener('click', function () {
      if (BB.audio) { BB.audio.unlock(); BB.audio.click(); }
      hideWin();
    });
  }
  function win() {
    won = true;
    BB.audio.chime();
    for (var i = 0; i < berries.length; i++) burstStars(berries[i].px, berries[i].py - berries[i].r * 0.9);
    showWin();
  }
  function showWin() {
    ensureWinUI();
    var e = winEls();
    if (e.box) e.box.classList.remove('hidden');
  }
  function hideWin() {
    var b = document.getElementById('washWin');
    if (b) b.classList.add('hidden');
  }
  function enter() {
    ensureWinUI();
    if (won) showWin(); else hideWin();
  }

  function smallBubble(c, x, y, r, a) {
    if (r < 0.6) return;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,' + a + ')';
    c.fill();
    c.lineWidth = Math.max(0.9, r * 0.17);
    c.strokeStyle = 'rgba(158,196,228,' + (a * 0.8) + ')';
    c.stroke();
    c.beginPath();
    c.arc(x - r * 0.3, y - r * 0.32, r * 0.24, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,' + Math.min(1, a + 0.12) + ')';
    c.fill();
  }

  function wave(c, x0, x1, y, amp, ph) {
    c.beginPath();
    c.moveTo(x0, y);
    var n = 6, w = (x1 - x0) / n, i, xa, dir;
    for (i = 0; i < n; i++) {
      xa = x0 + w * i;
      dir = (i % 2 === 0 ? 1 : -1) * (0.6 + 0.4 * Math.sin(ph + i));
      c.quadraticCurveTo(xa + w * 0.5, y + amp * dir, xa + w, y);
    }
    c.stroke();
  }

  function drawWashBerry(c, b) {
    var x = b.px, y = b.py, r = b.r, i;
    BB.drawBerry(c, x, y, r, { rot: b.rot, pal: BB.BERRY.classic });
    /* 덜 씻긴 흙빛 */
    if (b.clean < 0.999) {
      c.save();
      c.beginPath();
      c.arc(x, y, r * 0.95, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = 'rgba(104, 86, 62,' + (0.20 * (1 - b.clean)) + ')';
      c.fillRect(x - r, y - r, r * 2, r * 2);
      c.restore();
    }
    /* 물에 잠긴 아래쪽 */
    c.save();
    c.beginPath();
    c.arc(x, y, r * 0.98, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = 'rgba(150,206,238,0.30)';
    c.fillRect(x - r, y + r * 0.26, r * 2, r * 2);
    c.restore();

    /* 비누 거품 뭉치 */
    if (b.foam > 0.03) {
      var n = Math.min(9, Math.floor(b.foam * 7) + 1);
      for (i = 0; i < n; i++) {
        var ang = -2.6 + i * 0.65 + Math.sin(b.ph + i) * 0.2;
        var rad = r * (1.02 + 0.16 * Math.sin(i * 2.1 + b.ph));
        var bx0 = x + Math.cos(ang) * rad;
        var by0 = y + Math.sin(ang) * rad * 0.94;
        var br0 = r * (0.30 + 0.14 * Math.sin(i * 1.7 + b.ph * 2));
        smallBubble(c, bx0, by0, br0, 0.84 * Math.min(1, b.foam));
      }
    }
    /* 반짝반짝 */
    if (b.clean > 0.4) {
      var k = (b.clean - 0.4) / 0.6;
      var tw = 0.55 + 0.45 * Math.sin(t * 5 + b.ph * 2);
      BB.sparkle(c, x - r * 0.92, y - r * 0.88, r * 0.56 * k * (0.7 + 0.3 * tw), '#FFF3BB', Math.min(1, k * 1.25), t * 0.6 + b.ph);
      BB.sparkle(c, x + r * 0.96, y - r * 0.5, r * 0.42 * k * (0.7 + 0.3 * tw), '#FFFFFF', Math.min(1, k * 1.25), -t * 0.5 + b.ph);
      if (b.clean > 0.985) BB.sparkle(c, x + r * 0.15, y - r * 1.08, r * 0.36, '#FFF3BB', 0.6 + 0.4 * tw, t * 0.8);
    }
  }

  function draw(c) {
    var i, p;

    /* 그림자 */
    BB.shadow(c, cx, cy + depth + R * 0.115, R * 0.92, R * 0.19, '128,104,96', 1);

    /* 굽 */
    c.save();
    c.beginPath();
    c.ellipse(cx, cy + depth + R * 0.012, R * 0.42, R * 0.088, 0, 0, Math.PI * 2);
    var gf = c.createLinearGradient(cx - R * 0.4, 0, cx + R * 0.4, 0);
    gf.addColorStop(0, '#FDF6EC');
    gf.addColorStop(0.5, '#F5EADB');
    gf.addColorStop(1, '#EAD8C2');
    c.fillStyle = gf;
    c.fill();
    c.lineWidth = 1.6;
    c.strokeStyle = 'rgba(176,146,116,0.32)';
    c.stroke();
    c.restore();
    /* 굽 연결부 */
    c.beginPath();
    c.moveTo(cx - R * 0.42, cy + depth * 0.93);
    c.lineTo(cx - R * 0.40, cy + depth + R * 0.012);
    c.lineTo(cx + R * 0.40, cy + depth + R * 0.012);
    c.lineTo(cx + R * 0.42, cy + depth * 0.93);
    c.closePath();
    c.fillStyle = '#F1E3CF';
    c.fill();

    /* 그릇 몸통 */
    c.beginPath();
    c.moveTo(cx - R, cy);
    c.bezierCurveTo(cx - R * 0.99, cy + depth * 0.64, cx - R * 0.60, cy + depth, cx, cy + depth);
    c.bezierCurveTo(cx + R * 0.60, cy + depth, cx + R * 0.99, cy + depth * 0.64, cx + R, cy);
    c.closePath();
    var gb = c.createLinearGradient(cx - R, cy, cx + R, cy + depth * 0.6);
    gb.addColorStop(0, '#FFFDFA');
    gb.addColorStop(0.3, '#FDF8F0');
    gb.addColorStop(0.66, '#F8EEE0');
    gb.addColorStop(1, '#EFE1CD');
    c.fillStyle = gb;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(176,146,116,0.34)';
    c.shadowBlur = 5;
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(176,146,116,0.34)';
    c.lineJoin = 'round';
    c.stroke();
    c.restore();
    /* 몸통 광택 */
    c.beginPath();
    c.moveTo(cx - R * 0.76, cy + depth * 0.24);
    c.quadraticCurveTo(cx - R * 0.72, cy + depth * 0.62, cx - R * 0.44, cy + depth * 0.86);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = R * 0.062;
    c.lineCap = 'round';
    c.stroke();
    c.beginPath();
    c.moveTo(cx + R * 0.74, cy + depth * 0.30);
    c.quadraticCurveTo(cx + R * 0.66, cy + depth * 0.66, cx + R * 0.38, cy + depth * 0.88);
    c.strokeStyle = 'rgba(176,136,96,0.20)';
    c.lineWidth = R * 0.075;
    c.lineCap = 'round';
    c.stroke();

    /* 테두리 */
    c.beginPath();
    c.ellipse(cx, cy, R, ry, 0, 0, Math.PI * 2);
    c.fillStyle = '#FEF9F2';
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(176,146,116,0.34)';
    c.stroke();
    c.beginPath();
    c.ellipse(cx, cy, rxIn, ryIn, 0, 0, Math.PI * 2);
    c.fillStyle = '#F3E8D8';
    c.fill();
    c.lineWidth = 1.3;
    c.strokeStyle = 'rgba(176,146,116,0.24)';
    c.stroke();

    /* 물 (파도치며 출렁) */
    c.save();
    c.beginPath();
    c.ellipse(cx + slosh * 0.6, cy, rxW, ryW, 0, 0, Math.PI * 2);
    c.clip();
    var gw = c.createLinearGradient(0, cy - ryW, 0, cy + ryW);
    gw.addColorStop(0, '#DFF3FD');
    gw.addColorStop(0.5, '#B7DEF4');
    gw.addColorStop(1, '#98C7E9');
    c.fillStyle = gw;
    c.fillRect(cx - R, cy - ry, R * 2, ry * 2);
    /* 물결 하이라이트 */
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.62)';
    c.lineWidth = Math.max(1.6, R * 0.014);
    wave(c, cx - rxW * 1.05, cx + rxW * 1.05, cy - ryW * 0.48 + Math.sin(t * 1.6) * 1.5, ryW * 0.07, t * 1.5 + slosh * 0.02);
    c.strokeStyle = 'rgba(255,255,255,0.42)';
    wave(c, cx - rxW * 1.05 + slosh, cx + rxW * 1.05 + slosh, cy + ryW * 0.18 + Math.cos(t * 1.3) * 1.5, ryW * 0.06, t * 1.2 + 2);
    c.strokeStyle = 'rgba(110,168,212,0.30)';
    wave(c, cx - rxW * 1.05, cx + rxW * 1.05, cy + ryW * 0.62, ryW * 0.05, t * 1.4 + 4);

    /* 물 위 둥둥 떠 있는 베리들 */
    var sorted = berries.slice().sort(function (a, b) { return a.py - b.py; });
    /* 물속 잔물결 */
    for (i = 0; i < sorted.length; i++) {
      p = sorted[i];
      c.beginPath();
      c.ellipse(p.px, p.py + p.r * 0.55, p.r * 1.25, p.r * 0.45, 0, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,0.6)';
      c.lineWidth = Math.max(1.2, p.r * 0.07);
      c.stroke();
    }
    for (i = 0; i < sorted.length; i++) drawWashBerry(c, sorted[i]);

    /* 물결 고리 */
    for (i = 0; i < ripples.length; i++) {
      p = ripples[i];
      var e = BB.easeOut(p.life / p.dur);
      c.beginPath();
      c.ellipse(p.x, p.y, BB.lerp(p.r0, p.r1, e), BB.lerp(p.r0, p.r1, e) * 0.46, 0, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,' + (0.8 * (1 - p.life / p.dur)) + ')';
      c.lineWidth = 2 * (1 - e) + 0.8;
      c.stroke();
    }
    c.restore();

    /* 보글보글 비누 거품 입자 */
    for (i = 0; i < foam.length; i++) {
      p = foam[i];
      var k = p.life / p.max;
      var a = k < 0.12 ? k / 0.12 : (k > 0.7 ? (1 - k) / 0.3 : 1);
      smallBubble(c, p.x, p.y, p.r * (0.7 + 0.3 * a), 0.86 * a);
    }
    /* 테두리 앞쪽 하이라이트 */
    c.beginPath();
    c.ellipse(cx, cy, R * 0.945, ry * 0.945, 0, Math.PI * 0.14, Math.PI * 0.86);
    c.strokeStyle = 'rgba(255,255,255,0.70)';
    c.lineWidth = Math.max(2, R * 0.022);
    c.lineCap = 'round';
    c.stroke();

    /* 별빛 입자 */
    for (i = 0; i < stars.length; i++) {
      p = stars[i];
      BB.sparkle(c, p.x, p.y, p.r, p.col, 1 - p.life / p.max, p.rot);
    }
  }

  function down(p) {
    if (Math.abs(p.x - cx) > R * 1.04 || p.y < cy - ry * 1.5 || p.y > cy + depth + ry) return;
    BB.audio.splash();
    spawnRipple(p.x, p.y, rBerry * 3.2);
    spawnFoam(p.x, p.y, 4, false);
    for (var i = 0; i < berries.length; i++) {
      var b = berries[i];
      if (BB.dist(p.x, p.y, b.px, b.py) < b.r * 1.6) {
        b.clean = Math.min(1, b.clean + 0.03);
        b.foam = Math.min(1.5, b.foam + 0.14);
        if (!b.done && b.clean >= 1) {
          b.done = true;
          doneCount++;
          BB.audio.sparkle();
          burstStars(b.px, b.py - b.r * 0.6);
        }
      }
    }
  }

  function move(p, dx, dy) {
    if (!p.down) return;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d <= 0) return;
    if (Math.abs(p.x - cx) > R * 1.05 || p.y < cy - ry * 1.7 || p.y > cy + depth + ry) return;
    sloshV = BB.clamp(sloshV + BB.clamp(dx * 1.2, -20, 20), -R * 0.85, R * 0.85);
    var touched = false;
    for (var i = 0; i < berries.length; i++) {
      var b = berries[i];
      var dd = BB.dist(p.x, p.y, b.px, b.py);
      var reach = b.r * 2.5;
      if (dd < reach) {
        touched = true;
        var f = 1 - dd / reach;
        b.clean = Math.min(1, b.clean + d * (0.0024 + 0.0036 * f));
        b.foam = Math.min(1.5, b.foam + d * (0.004 + 0.007 * f));
        if (!b.done && b.clean >= 1) {
          b.done = true;
          doneCount++;
          BB.audio.sparkle();
          burstStars(b.px, b.py - b.r * 0.6);
          spawnRipple(b.px, b.py, b.r * 3.4);
        }
      }
    }
    rubAcc += d;
    if (rubAcc > 5) {
      rubAcc = 0;
      spawnFoam(p.x, p.y, touched ? 2 : 1, touched);
    }
    soundAcc += d;
    if (soundAcc > 15) {
      soundAcc = 0;
      BB.audio.foam();
    }
  }

  BB.register('wash', {
    reset: reset,
    enter: enter,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    move: move,
    snap: function () { return { x: cx, y: cy + depth * 0.05, side: R * 3.15 }; },
    _peek: function () {
      var minC = 1, all = true, i;
      for (i = 0; i < berries.length; i++) {
        if (berries[i].clean < minC) minC = berries[i].clean;
        if (berries[i].clean < 0.95) all = false;
      }
      var box = document.getElementById('washWin');
      return {
        clean: berries.map(function (b) { return b.clean; }), foam: berries.map(function (b) { return b.foam; }),
        particles: foam.length, slosh: slosh, won: won, allClean95: all, minClean: minC,
        winShown: box ? !box.classList.contains('hidden') : false
      };
    }
  });
})();
