/* 6. 블루베리 쌓기 — 살랑이는 베리를 탭해서 떨어뜨려 탱글탱글 탑 쌓기 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, rs, tw, tableY, swingY, swingA, th = 22;
  var ceilingY = 54, baseSwingY = 86;
  var stack = [], bodies = [], drop = null, state = 'wait', waitT = 0.25, t = 0;
  var sway = 0, swayV = 0, dust = [], rings = [];
  var swingX = 0, swingRot = 0, swingPal = 0, palCycle = 0, palSeq = [0, 1, 0, 2, 0, 1];
  var prevTableY = null, prevCx = null;

  function layout() {
    var oy = prevTableY, ocx = prevCx;
    W = BB.W; H = BB.H; cx = BB.cx;
    tw = Math.min(W * 0.80, 470);
    /* 탁자 높이 — 하단 힌트 pill 안 가리는 선에서 최대한 올려 쌓을 공간 확보 */
    tableY = H * 0.85;
    /* 상단 게임바(높이 44 + top 8 = 52) 바로 아래 안전선 */
    ceilingY = 54;
    /* 화면 높이에 맞춰 베리 반지름 자동 계산 — 짧은 폰에서도 최소 10~12개 이상 쌓이도록 */
    var avail = Math.max(240, tableY - ceilingY - 12);
    rs = Math.max(15, Math.min(W * 0.056, avail / 25, 24));
    baseSwingY = ceilingY + rs + 6;
    swingA = Math.min(W * 0.20, 140);
    /* 리사이즈됐을 때 쌓인 탑·굴러가는 베리의 y좌표를 새 탁자 위치에 맞춰 옮긴다 */
    if (oy != null) {
      var dy = tableY - oy, dx = cx - ocx, i;
      for (i = 0; i < stack.length; i++) { stack[i].x += dx; stack[i].y += dy; }
      for (i = 0; i < bodies.length; i++) { bodies[i].x += dx; bodies[i].y += dy; }
      if (drop) { drop.x += dx; drop.y += dy; }
      swingX += dx;
    }
    prevTableY = tableY; prevCx = cx;
    swingY = calcSwingY();
  }

  function reset() {
    layout();
    stack = []; bodies = []; drop = null; state = 'wait'; waitT = 0.22; t = 0;
    sway = 0; swayV = 0; dust = []; rings = [];
    palCycle = 0; swingPal = 0; swingX = cx; swingRot = 0;
    hideWin();
    swingY = calcSwingY();
  }

  /* 대기 중인 베리의 높이 — 항상 현재 탑 꼭대기 위쪽(중심 간 3.0r)에 위치 */
  function calcSwingY() {
    var topRef = stack.length ? stack[stack.length - 1].y : tableY - rs * 0.94;
    var y = Math.min(baseSwingY, topRef - rs * 3.0);
    return Math.max(ceilingY + rs * 0.9, y);
  }

  /* 탑이 성공선에 닿았는지 — 최소 10개 가드, 정말 천장에 닿기 직전이면 성공 */
  function checkWin() {
    if (!stack.length || state === 'win') return;
    var topRef = stack[stack.length - 1].y;
    if (topRef <= ceilingY + rs * 2.8 + 0.01 && stack.length >= 10) win();
    else if (topRef <= ceilingY + rs * 0.6 + 0.01) win();
  }

  function win() {
    state = 'win';
    drop = null;
    var top = stack.length ? stack[stack.length - 1] : null;
    BB.audio.chime();
    if (top) {
      spawnDust(top.x, top.y - rs * 0.2, 12);
      rings.push({ x: top.x, y: top.y, r0: rs * 0.6, r1: rs * 2.6, life: 0, dur: 0.5 });
    }
    showWin();
  }

  /* ── 성공 오버레이 카드 ── */
  var winBound = false;
  function winEls() {
    return {
      box: document.getElementById('stackWin'),
      cnt: document.getElementById('stackWinCount'),
      retry: document.getElementById('stackWinRetry'),
      quit: document.getElementById('stackWinQuit'),
      close: document.getElementById('stackWinClose')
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
      if (state === 'win') { state = 'wait'; waitT = 0.30; }
      swingY = calcSwingY();
    });
  }
  function showWin() {
    ensureWinUI();
    var e = winEls();
    if (!e.box) return;
    var n = stack.length;
    if (e.cnt) e.cnt.textContent = (BB.lang === 'en' ? 'You stacked ' + n + ' blueberries!' : '블루베리 ' + n + '개를 쌓았어요!');
    e.box.classList.remove('hidden');
  }
  function hideWin() {
    var b = document.getElementById('stackWin');
    if (b) b.classList.add('hidden');
  }
  function enter() {
    ensureWinUI();
    if (state === 'win') showWin(); else hideWin();
  }

  function nextPal() {
    var p = palSeq[palCycle % palSeq.length];
    palCycle++;
    return p;
  }

  function spawnDust(x, y, n) {
    for (var i = 0; i < n; i++) {
      var ang = -Math.PI * 0.5 + BB.rand(-1.4, 1.4);
      var sp = BB.rand(25, 90);
      dust.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: BB.rand(2.5, 6), life: 0, max: BB.rand(0.3, 0.55) });
    }
  }

  function endDrop() {
    drop = null;
    state = 'wait';
    waitT = 0.40;
  }

  function startTumble(dir) {
    state = 'tumble';
    swayV += dir * 3;
    for (var i = 0; i < stack.length; i++) {
      var b = stack[i];
      var onT = (i === 0);
      bodies.push({
        x: b.x, y: b.y,
        vx: dir * (95 + i * 40 + BB.rand(0, 80)),
        vy: -BB.rand(20, 150) - i * 12,
        rot: b.rot, rv: dir * (2 + BB.rand(0, 3.2)),
        pal: b.pal, onTable: onT
      });
    }
    stack = [];
    drop = null;
    audioTumble();
    spawnDust(cx, tableY - 6, 8);
    rings.push({ x: cx, y: tableY - 4, r0: rs * 0.6, r1: rs * 2.4, life: 0, dur: 0.42 });
  }

  var tumbleSfx = 0;
  function audioTumble() {
    BB.audio.land(4);
  }

  function update(dt) {
    t += dt;
    swayV += (-sway * 95 - swayV * 5) * dt;
    sway += swayV * dt;
    var sw1 = Math.sin(t * 1.35);
    swingX = cx + sw1 * swingA;
    swingRot = Math.cos(t * 1.35) * 0.24;
    swingY = calcSwingY();

    if (state === 'wait') {
      waitT -= dt;
      if (waitT <= 0) {
        state = 'ready';
        swingPal = nextPal();
      }
    } else if (state === 'falling' && drop) {
      drop.vy += 1500 * dt;
      drop.y += drop.vy * dt;
      drop.rot += drop.rv * dt;
      var top = stack.length ? stack[stack.length - 1] : null;
      if (!top) {
        var restY = tableY - rs * 0.94;
        if (drop.y >= restY) {
          drop.y = restY;
          if (Math.abs(drop.x - cx) <= tw / 2 - rs * 0.9) {
            stack.push({ x: drop.x, y: restY, rot: drop.rot, pal: drop.pal });
            BB.audio.land(1);
            spawnDust(drop.x, restY + rs, 4);
            rings.push({ x: drop.x, y: restY + rs, r0: rs * 0.4, r1: rs * 1.3, life: 0, dur: 0.3 });
            endDrop();
          } else {
            bodies.push({ x: drop.x, y: drop.y, vx: drop.x < cx ? -70 : 70, vy: drop.vy * 0.6, rot: drop.rot, rv: drop.x < cx ? -3.5 : 3.5, pal: drop.pal, onTable: false });
            BB.audio.basketMiss();
          }
          endDrop();
        }
      } else {
        var dx = drop.x - top.x;
        var R2 = rs * 1.93;
        if (Math.abs(dx) < R2) {
          var dyy = Math.sqrt(R2 * R2 - dx * dx);
          var newY = top.y - dyy;
          if (drop.y >= newY) {
            drop.y = newY;
            if (Math.abs(dx) > rs * 0.78) {
              stack.push({ x: drop.x, y: newY, rot: drop.rot, pal: drop.pal });
              startTumble(dx > 0 ? 1 : -1);
            } else {
              stack.push({ x: drop.x, y: newY, rot: drop.rot, pal: drop.pal });
              swayV += (dx / rs) * 2.4;
              BB.audio.land(stack.length);
              spawnDust(drop.x, newY + rs, 5);
              rings.push({ x: drop.x, y: newY + rs * 0.8, r0: rs * 0.35, r1: rs * 1.1, life: 0, dur: 0.28 });
              endDrop();
              checkWin();
            }
          }
        } else {
          var restY2 = tableY - rs * 0.94;
          if (drop.y >= restY2) {
            var onT = Math.abs(drop.x - cx) <= tw / 2 - rs * 0.55;
            if (onT) {
              bodies.push({ x: drop.x, y: restY2, vx: (dx > 0 ? 1 : -1) * 200, vy: -50, rot: drop.rot, rv: (dx > 0 ? 1 : -1) * 6, pal: drop.pal, onTable: true });
            } else {
              bodies.push({ x: drop.x, y: drop.y, vx: (drop.x < cx ? -60 : 60), vy: drop.vy * 0.7, rot: drop.rot, rv: 2.5, pal: drop.pal, onTable: false });
            }
            BB.audio.land(0);
            spawnDust(drop.x, restY2 + rs, 3);
            endDrop();
          }
        }
      }
    }

    /* 굴러가는 베리들 */
    var i, b;
    for (i = bodies.length - 1; i >= 0; i--) {
      b = bodies[i];
      b.vy += 1500 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.rv * dt;
      if (b.onTable) {
        if (b.y + rs > tableY) {
          b.y = tableY - rs;
          if (b.vy > 90) {
            b.vy = -b.vy * 0.36;
            b.vx *= 0.96;
            tumbleSfx += 1;
            if (tumbleSfx % 3 === 0) BB.audio.land(1 + (tumbleSfx % 5));
            spawnDust(b.x, tableY - 2, 2);
          } else {
            b.vy = 0;
          }
        }
        b.vx *= (1 - 0.70 * dt);
        b.rv = b.vx / rs;
        if (b.x < cx - tw / 2 + rs * 0.1 || b.x > cx + tw / 2 - rs * 0.1) {
          b.onTable = false;
        } else if (Math.abs(b.vx) < 22) {
          /* 테이블 위에서 멈추면 데굴데굴 끝 */
          spawnDust(b.x, tableY - 3, 2);
          bodies.splice(i, 1);
          continue;
        }
      }
      if (b.x < -rs * 3 || b.x > W + rs * 3 || b.y > H + rs * 2.5) bodies.splice(i, 1);
    }
    if (state === 'tumble' && bodies.length === 0) {
      state = 'wait';
      waitT = 0.45;
    }

    for (i = dust.length - 1; i >= 0; i--) {
      var d = dust[i];
      d.life += dt;
      if (d.life >= d.max) { dust.splice(i, 1); continue; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 60 * dt; d.vx *= (1 - 2 * dt);
    }
    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].life += dt;
      if (rings[i].life >= rings[i].dur) rings.splice(i, 1);
    }
  }

  function drawTable(c) {
    var i;
    BB.shadow(c, cx, H - 14, tw * 0.58, 26, '128,102,88', 0.8);
    /* 다리 */
    var lw = 26, lx = tw / 2 - 46;
    var gl = c.createLinearGradient(0, tableY + 16, 0, H);
    gl.addColorStop(0, '#F1D7AB');
    gl.addColorStop(1, '#E0BE90');
    for (i = -1; i <= 1; i += 2) {
      BB.rr(c, cx + i * lx - lw / 2, tableY + 14, lw, H - tableY + 10, 6);
      c.fillStyle = gl;
      c.fill();
      c.save();
      c.shadowColor = 'rgba(155,110,62,0.34)';
      c.shadowBlur = 4;
      c.lineWidth = 1.7;
      c.strokeStyle = 'rgba(155,110,62,0.34)';
      c.stroke();
      c.restore();
    }
    /* 상판 윗면 */
    BB.rr(c, cx - tw / 2, tableY - 13, tw, 28, 12);
    var gt = c.createLinearGradient(0, tableY - 13, 0, tableY + 15);
    gt.addColorStop(0, '#FEF3DC');
    gt.addColorStop(0.55, '#F9E4BD');
    gt.addColorStop(1, '#F2D2A4');
    c.fillStyle = gt;
    c.fill();
    c.save();
    c.shadowColor = 'rgba(155,110,62,0.34)';
    c.shadowBlur = 5;
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(155,110,62,0.34)';
    c.stroke();
    c.restore();
    /* 결 */
    c.strokeStyle = 'rgba(186,142,86,0.28)';
    c.lineWidth = 1.4;
    c.lineCap = 'round';
    for (i = 0; i < 3; i++) {
      var gy = tableY - 5 + i * 6;
      var gx0 = cx - tw * 0.38 + i * 22;
      var gx1 = cx + tw * 0.36 - i * 30;
      c.beginPath();
      c.moveTo(gx0, gy);
      c.quadraticCurveTo((gx0 + gx1) / 2, gy + (i % 2 ? 3 : -3), gx1, gy);
      c.stroke();
    }
    /* 앞면 */
    BB.rr(c, cx - tw / 2, tableY + 9, tw, 22, 10);
    var gf = c.createLinearGradient(0, tableY + 9, 0, tableY + 31);
    gf.addColorStop(0, '#EED5AA');
    gf.addColorStop(1, '#DDBB8B');
    c.fillStyle = gf;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(155,110,62,0.34)';
    c.stroke();
    /* 윗면 하이라이트 */
    c.beginPath();
    c.moveTo(cx - tw / 2 + 16, tableY - 8);
    c.lineTo(cx + tw / 2 - 16, tableY - 8);
    c.strokeStyle = 'rgba(255,252,242,0.72)';
    c.lineWidth = 2.2;
    c.stroke();
  }

  function draw(c) {
    var i, b, pal;
    drawTable(c);

    /* 스택 그림자 */
    BB.shadow(c, cx + sway * 26, tableY - 8, rs * 1.35, rs * 0.36, '128,102,88', 0.9);

    /* 쌓인 베리들 */
    for (i = 0; i < stack.length; i++) {
      b = stack[i];
      var k = (i + 1) / Math.max(1, stack.length);
      var sx = b.x + sway * k * rs * 0.55;
      var sy = b.y;
      c.save();
      c.translate(sx, sy);
      c.rotate(sway * 0.16 * k);
      BB.drawBerry(c, 0, 0, rs, { rot: b.rot, pal: BB.BERRY[['classic', 'blue', 'classic', 'deep'][b.pal % 4]] });
      c.restore();
    }

    /* 굴러가는 베리들 */
    for (i = 0; i < bodies.length; i++) {
      b = bodies[i];
      BB.drawBerry(c, b.x, b.y, rs, { rot: b.rot, pal: BB.BERRY[['classic', 'blue', 'classic', 'deep'][b.pal % 4]] });
    }
    /* 떨어지는 베리 */
    if (drop) {
      BB.shadow(c, drop.x, (stack.length ? stack[stack.length - 1].y - rs : tableY - rs), rs * 1.05, rs * 0.28, '128,102,88', 0.5);
      BB.drawBerry(c, drop.x, drop.y, rs, { rot: drop.rot, pal: BB.BERRY[['classic', 'blue', 'classic', 'deep'][drop.pal % 4]] });
    }

    /* 살랑이는 베리 + 점선 안내 */
    if (state === 'ready') {
      var targetY = stack.length ? stack[stack.length - 1].y - rs * 1.93 : tableY - rs * 0.94;
      c.save();
      c.setLineDash([2.5, 9]);
      c.strokeStyle = 'rgba(150,128,214,0.36)';
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      var g0 = swingY + rs + 12;
      if (g0 < targetY - 4) {
        c.beginPath();
        c.moveTo(swingX, g0);
        c.lineTo(swingX, targetY);
        c.stroke();
      }
      c.beginPath();
      c.ellipse(swingX, targetY, rs * 0.94, rs * 0.30, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      BB.shadow(c, swingX, targetY, rs * 0.95, rs * 0.26, '128,102,88', 0.45);
      c.save();
      c.translate(swingX, swingY + Math.sin(t * 2.7) * 2);
      c.rotate(swingRot);
      BB.drawBerry(c, 0, 0, rs, { rot: 0, pal: BB.BERRY[['classic', 'blue', 'classic', 'deep'][swingPal % 4]] });
      c.restore();
    }

    /* 먼지 뭉게 */
    for (i = 0; i < dust.length; i++) {
      var d = dust[i];
      var a = 1 - d.life / d.max;
      c.beginPath();
      c.arc(d.x, d.y, d.r * (1 + d.life * 1.5), 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,250,240,' + (0.7 * a) + ')';
      c.fill();
    }
    /* 톡 고리 */
    for (i = 0; i < rings.length; i++) {
      var rg = rings[i];
      var e = BB.easeOut(rg.life / rg.dur);
      c.beginPath();
      c.ellipse(rg.x, rg.y, BB.lerp(rg.r0, rg.r1, e), BB.lerp(rg.r0, rg.r1, e) * 0.32, 0, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,240,200,' + (0.9 * (1 - rg.life / rg.dur)) + ')';
      c.lineWidth = 2.4 * (1 - e) + 0.8;
      c.stroke();
    }
  }

  function down(p) {
    if (state !== 'ready') return;
    drop = { x: swingX, y: swingY, vy: 30, rot: swingRot, rv: Math.cos(t * 1.35) * 1.4, pal: swingPal };
    state = 'falling';
    BB.audio.stackDrop();
  }

  BB.register('stack', {
    reset: reset,
    enter: enter,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    _peek: function () {
      var topRef = stack.length ? stack[stack.length - 1].y : null;
      var box = document.getElementById('stackWin');
      return {
        state: state, swingX: swingX, swingY: swingY, baseSwingY: baseSwingY, ceilingY: ceilingY,
        topX: stack.length ? stack[stack.length - 1].x : null, stack: stack.length,
        stackList: stack.map(function (b) { return { x: b.x, y: b.y }; }), topY: topRef,
        swingMargin: topRef == null ? null : round2(topRef - swingY),
        bodies: bodies.length, rs: rs, tableY: tableY,
        winShown: box ? !box.classList.contains('hidden') : false
      };
    },
    count: function () { return '🫐 ' + stack.length; }
  });

  function round2(v) { return Math.round(v * 100) / 100; }
})();
