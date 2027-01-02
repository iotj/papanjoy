/* 3. 톡톡 터트리기 — 반투명 블루베리 방울이 올라오고 톡톡 팡팡 */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, t = 0, bubbles = [], popping = [], bgStars = [], spawnT = 0, target = 12, popped = 0;
  var PALS = [
    { hi: '#F7F1FF', mid: '#DAC7F8', lo: '#BCA5EE', line: 'rgba(150,128,212,0.30)' },
    { hi: '#EFECFF', mid: '#C1BAF3', lo: '#A19ADF', line: 'rgba(120,114,192,0.30)' },
    { hi: '#E7EDFE', mid: '#B0BBED', lo: '#8D98D9', line: 'rgba(104,116,178,0.30)' },
    { hi: '#FEF3FC', mid: '#E8CDF6', lo: '#C9AFEB', line: 'rgba(160,130,198,0.30)' }
  ];

  function layout() {
    W = BB.W; H = BB.H;
    target = BB.clamp(Math.round(W * H / 19000), 9, 18);
    bgStars = [];
    for (var i = 0; i < 18; i++) {
      bgStars.push({
        x: BB.left + Math.random() * BB.fieldW,
        y: Math.random() * H,
        r: BB.rand(4, 10),
        ph: Math.random() * 6
      });
    }
  }

  function newBubble(bottom, spreadY) {
    var maxR = Math.min(46, W * 0.12);
    var r = BB.rand(13, maxR);
    var x = BB.left + r + Math.random() * Math.max(10, BB.fieldW - r * 2);
    var y = bottom ? H + r + Math.random() * 70 : BB.rand(-r, H * 0.92);
    if (spreadY) y = BB.rand(-r, H + 40);
    return {
      x: x, y: y, r: r,
      vy: 16 + r * 0.42 + BB.rand(0, 12),
      swA: BB.rand(8, 24), swF: BB.rand(0.45, 1.1), ph: Math.random() * 6,
      col: Math.floor(Math.random() * PALS.length)
    };
  }

  function reset() {
    layout();
    t = 0; bubbles = []; popping = []; spawnT = 0.2; popped = 0;
    /* 시작부터 풍성하게: 화면 높이에 걸쳐 채움 */
    for (var i = 0; i < target; i++) bubbles.push(newBubble(false, true));
  }

  function popIndex(i) {
    var b = bubbles[i];
    bubbles.splice(i, 1);
    popped++;
    BB.audio.pop(b.r);
    var drops = [];
    var n = 6 + Math.floor(Math.random() * 3);
    for (var k = 0; k < n; k++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = BB.rand(70, 210) * (0.55 + b.r / 70);
      drops.push({
        x: b.x + Math.cos(ang) * b.r * 0.25, y: b.y + Math.sin(ang) * b.r * 0.25,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 40,
        r: BB.rand(2.2, 5.2) * (0.6 + b.r / 60),
        life: 0, max: BB.rand(0.32, 0.55)
      });
    }
    popping.push({ x: b.x, y: b.y, r: b.r, pal: b.col, age: 0, dur: 0.44, drops: drops });
    spawnT = Math.min(spawnT, 0.1);
  }

  function tryPop(x, y) {
    for (var i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i];
      var dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r * 1.12) {
        popIndex(i);
        return true;
      }
    }
    return false;
  }

  function update(dt) {
    t += dt;
    var i, b;
    for (i = bubbles.length - 1; i >= 0; i--) {
      b = bubbles[i];
      b.y -= b.vy * dt;
      b.x += Math.sin(t * b.swF + b.ph) * b.swA * dt;
      if (b.x < BB.left + b.r) b.x = BB.left + b.r;
      if (b.x > BB.right - b.r) b.x = BB.right - b.r;
      if (b.y < -b.r - 14) {
        bubbles.splice(i, 1);
      }
    }
    spawnT -= dt;
    if (bubbles.length < target && spawnT <= 0) {
      bubbles.push(newBubble(true, false));
      spawnT = BB.rand(0.13, 0.26);
    }
    for (i = popping.length - 1; i >= 0; i--) {
      var p = popping[i];
      p.age += dt;
      for (var k = 0; k < p.drops.length; k++) {
        var d = p.drops[k];
        d.life += dt;
        d.vy += 430 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
      if (p.age >= p.dur) popping.splice(i, 1);
    }
  }

  function drawBubble(c, b) {
    var r = b.r, pal = PALS[b.col];
    c.save();
    c.globalAlpha = 0.86;
    var g = c.createRadialGradient(b.x - r * 0.34, b.y - r * 0.38, r * 0.06, b.x, b.y, r * 1.06);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.2, pal.hi);
    g.addColorStop(0.62, pal.mid);
    g.addColorStop(1, pal.lo);
    c.beginPath();
    c.arc(b.x, b.y, r, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    c.restore();
    c.save();
    c.lineWidth = Math.max(1, r * 0.044);
    c.strokeStyle = pal.line;
    c.shadowColor = pal.line;
    c.shadowBlur = Math.max(1.2, r * 0.07);
    c.globalAlpha = 0.95;
    c.beginPath();
    c.arc(b.x, b.y, r - c.lineWidth * 0.25, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.globalAlpha = 1;
    /* 진주빛 링 */
    c.beginPath();
    c.arc(b.x, b.y, r * 0.80, Math.PI * 1.05, Math.PI * 1.6);
    c.strokeStyle = 'rgba(255,255,255,0.42)';
    c.lineWidth = Math.max(1.2, r * 0.08);
    c.lineCap = 'round';
    c.stroke();
    /* 윤기 */
    c.save();
    c.translate(b.x - r * 0.36, b.y - r * 0.40);
    c.rotate(-0.6);
    var sg = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.36);
    sg.addColorStop(0, 'rgba(255,255,255,0.92)');
    sg.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg;
    c.beginPath();
    c.ellipse(0, 0, r * 0.34, r * 0.19, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.beginPath();
    c.arc(b.x - r * 0.52, b.y - r * 0.06, r * 0.07, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fill();
    /* 아래쪽 은은한 초승달 */
    c.beginPath();
    c.arc(b.x, b.y, r * 0.72, Math.PI * 0.12, Math.PI * 0.42);
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = Math.max(1.2, r * 0.075);
    c.lineCap = 'round';
    c.stroke();
  }

  function drawPop(c, p) {
    var u = BB.clamp(p.age / p.dur, 0, 1);
    var e = BB.easeOut(Math.min(1, u * 1.5));
    var pal = PALS[p.pal];
    var r = p.r;
    /* 하얀 폭신 버스트 */
    if (u < 0.4) {
      var a = 1 - u / 0.4;
      var R0 = r * (0.20 + 0.50 * e);
      var br = r * 0.46 * (1 - u * 0.42);
      var i, ang, cx0, cy0;
      c.save();
      c.globalAlpha = a * 0.96;
      c.fillStyle = '#FFFFFF';
      for (i = 0; i < 9; i++) {
        ang = (i / 9) * Math.PI * 2 + 0.25;
        cx0 = p.x + Math.cos(ang) * R0;
        cy0 = p.y + Math.sin(ang) * R0;
        c.beginPath();
        c.arc(cx0, cy0, br, 0, Math.PI * 2);
        c.fill();
      }
      c.beginPath();
      c.arc(p.x, p.y, r * 0.62 * (1 - u * 0.42), 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.save();
      c.globalAlpha = a * 0.5;
      c.strokeStyle = pal.mid;
      c.lineWidth = Math.max(1.1, r * 0.05);
      for (i = 0; i < 9; i++) {
        ang = (i / 9) * Math.PI * 2 + 0.25;
        cx0 = p.x + Math.cos(ang) * R0;
        cy0 = p.y + Math.sin(ang) * R0;
        c.beginPath();
        c.arc(cx0, cy0, br, 0, Math.PI * 2);
        c.stroke();
      }
      c.restore();
    }
    /* 고리 파동 */
    c.beginPath();
    c.arc(p.x, p.y, r * (0.9 + 0.72 * e), 0, Math.PI * 2);
    c.strokeStyle = 'rgba(190,166,245,' + (0.72 * Math.pow(1 - u, 1.7)) + ')';
    c.lineWidth = Math.max(1.1, r * 0.075 * (1 - u));
    c.stroke();
    if (u > 0.08) {
      var u2 = (u - 0.08) / 0.92;
      c.beginPath();
      c.arc(p.x, p.y, r * (0.7 + 0.45 * BB.easeOut(u2)), 0, Math.PI * 2);
      c.strokeStyle = 'rgba(255,255,255,' + (0.8 * Math.pow(1 - u2, 1.6)) + ')';
      c.lineWidth = Math.max(1, r * 0.08 * (1 - u2));
      c.stroke();
    }
    /* 작은 물방울 */
    for (var j = 0; j < p.drops.length; j++) {
      var d = p.drops[j];
      var dl = 1 - d.life / d.max;
      if (dl <= 0) continue;
      c.globalAlpha = dl;
      c.beginPath();
      c.arc(d.x, d.y, d.r * (0.6 + 0.4 * dl), 0, Math.PI * 2);
      c.fillStyle = pal.mid;
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = pal.line;
      c.globalAlpha = dl * 0.5;
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  function draw(c) {
    var i;
    /* 배경 별가루 */
    for (i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      var tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + s.ph));
      BB.sparkle(c, s.x, s.y, s.r, i % 3 === 0 ? '#FFF0B8' : '#FFFFFF', tw * 0.7, t * 0.2 + s.ph);
    }
    /* 터지는 중 */
    for (i = 0; i < popping.length; i++) drawPop(c, popping[i]);
    /* 방울들 (큰 방울이 뒤로 가게 작은 것부터) */
    var sorted = bubbles.slice().sort(function (a, b) { return b.r - a.r; });
    for (i = 0; i < sorted.length; i++) drawBubble(c, sorted[i]);
  }

  function down(p) {
    tryPop(p.x, p.y);
  }

  function move(p, dx, dy) {
    if (!p.down) return;
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    tryPop(p.x, p.y);
  }

  BB.register('pop', {
    reset: reset,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    move: move,
    _peek: function () { return { bubbles: bubbles.map(function (b) { return { x: b.x, y: b.y, r: b.r }; }), popping: popping.length, popped: popped }; },
    count: function () { return '✨ ' + popped; }
  });
})();
