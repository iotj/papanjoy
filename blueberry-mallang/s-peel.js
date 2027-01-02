/* 1. 껍질 까기 — 톡톡 누르면 껍질이 꽃잎처럼 말려 벗겨진다 (클릭·탭 전용, 소프트 파스텔) */
(function () {
  'use strict';
  var BB = window.BB;
  var W, H, cx, cy0, R, L, Wd, bobY;
  var PIV_Y, ANGLES = [-1.06, -0.53, 0, 0.53, 1.06], SIDES = [-1, -1, 1, 1, 1];
  var petals = [], t = 0;
  var phase = 'play', timer = 0, variant = 'classic', flash = 0;
  var parts = [], stars = [], rings = [];
  var V = {
    classic: {
      pal: BB.BERRY.classic,
      flesh: { hi: '#FFFAFF', mid: '#EFDFF8', lo: '#D0B8EC', line: 'rgba(150,118,196,0.30)' },
      curl: ['#F8F1FF', '#D3C3F3', '#AD9AE1'], mark: null
    },
    golden: {
      pal: BB.BERRY.golden,
      flesh: { hi: '#FFFEF4', mid: '#FCEBB8', lo: '#F2CE7A', line: 'rgba(176,130,56,0.30)' },
      curl: ['#FFF7DC', '#F8D994', '#E9B963'], mark: 'sun'
    },
    heart: {
      pal: BB.BERRY.heart,
      flesh: { hi: '#FFF6FC', mid: '#FBCFE9', lo: '#EEA2D3', line: 'rgba(172,96,144,0.30)' },
      curl: ['#FFF0FA', '#F7C4E4', '#E196C9'], mark: 'heart'
    }
  };

  function layout() {
    W = BB.W; H = BB.H;
    cx = BB.cx;
    cy0 = H * 0.49;
    R = Math.min(W * 0.27, H * 0.215, 134);
    L = R * 1.95;
    Wd = R * 0.72;
    PIV_Y = -R * 0.70;
    bobY = cy0;
  }

  /* 껍질 벗기기 이징 — 튀지 않고 부드럽게 말려 내려가는 차분한 곡선 */
  var PEEL_DUR = 0.52;
  function easePeel(u) {
    u = Math.max(0, Math.min(1, u));
    /* easeInOutQuad: 살짝 들려 나가 차분히 말리고 포근히 멈춘다 */
    return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  }

  function makePetals() {
    petals = [];
    for (var i = 0; i < ANGLES.length; i++) {
      petals.push({ idx: i, a: ANGLES[i], side: SIDES[i], p: 0, t01: 0, peeling: false, done: false, wob: 0, acc: 0, sway: Math.random() * 6 });
    }
  }

  function pickVariant(first) {
    if (first) return 'classic';
    var r = Math.random();
    if (r < 0.12) return 'golden';
    if (r < 0.24) return 'heart';
    return 'classic';
  }

  function reset() {
    layout();
    t = 0; phase = 'play'; timer = 0; flash = 0;
    variant = 'classic';
    makePetals();
    parts = []; stars = []; rings = [];
  }

  function edgePoint(petal) {
    var d = petalEdgeDist(petal);
    return { x: Math.sin(petal.a) * d, y: PIV_Y + Math.cos(petal.a) * d };
  }

  function leafHalf(u) {
    return Wd * 0.5 * Math.pow(Math.sin(Math.PI * (0.07 + 0.86 * u)), 0.62);
  }

  /* 왕관 꼭짓점에서 껍질 줄기를 따라가다 베리 테두리와 만나는 거리 */
  function rimDist(petal) {
    var ca = Math.cos(petal.a), sa = Math.sin(petal.a);
    return R * (0.70 * ca + Math.sqrt(Math.max(0.05, 1 - 0.49 * sa * sa)));
  }

  /* 지금 벗겨진 경계까지의 거리 — 왕관에서 시작해 베리 테두리 밖까지 밀려 나간다 */
  function petalEdgeDist(petal) {
    return Math.min(L, rimDist(petal) * 1.04 * petal.p);
  }

  /* 껍질 낱장(평평한 부분) — 왕관 쪽부터 벗겨져 나가고 바깥쪽 조각만 남는다 */
  function drawFlat(c, petal) {
    var a = petal.a;
    var d0 = petalEdgeDist(petal);
    if (d0 >= L - R * 0.02) return;
    var un0 = d0 / L;
    var dx = Math.sin(a), dy = Math.cos(a);
    var nx = Math.cos(a), ny = -Math.sin(a);
    var N = 16, i, un, dist, hw, mx, my;
    var left = [], right = [];
    for (i = 0; i <= N; i++) {
      un = un0 + (1 - un0) * i / N;
      dist = un * L;
      hw = leafHalf(un);
      mx = dx * dist; my = PIV_Y + dy * dist;
      left.push([mx + nx * hw, my + ny * hw]);
      right.push([mx - nx * hw, my - ny * hw]);
    }
    c.beginPath();
    c.moveTo(left[0][0], left[0][1]);
    for (i = 1; i <= N; i++) c.lineTo(left[i][0], left[i][1]);
    var th = leafHalf(1);
    c.quadraticCurveTo(dx * (L + th * 1.05), PIV_Y + dy * (L + th * 1.05), right[N][0], right[N][1]);
    for (i = N - 1; i >= 0; i--) c.lineTo(right[i][0], right[i][1]);
    c.closePath();
    var pal = V[variant].pal;
    var g = c.createRadialGradient(-R * 0.30, -R * 0.36, R * 0.12, 0, 0, R * 1.12);
    g.addColorStop(0, pal.hi);
    g.addColorStop(0.5, pal.mid);
    g.addColorStop(1, pal.lo);
    c.fillStyle = g;
    c.fill();
    /* 소프트 엣지 — 진한 테두리 대신 연한 동색 테두리 */
    c.save();
    c.lineJoin = 'round';
    c.lineWidth = Math.max(1, R * 0.026);
    c.strokeStyle = pal.line;
    c.shadowColor = pal.line;
    c.shadowBlur = Math.max(1.5, R * 0.055);
    c.stroke();
    c.restore();
    /* 잎맥 결 */
    var v0 = Math.max(un0 + 0.03, 0.10), v1 = Math.min(0.86, Math.max(v0 + 0.05, 0.80));
    c.beginPath();
    c.moveTo(dx * L * v0, PIV_Y + dy * L * v0);
    c.lineTo(dx * L * v1, PIV_Y + dy * L * v1);
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = Math.max(1, R * 0.030);
    c.lineCap = 'round';
    c.stroke();
  }

  /* 껍질 리본의 중심선과 폭 계산 — 벗겨진 경계에서 바깥(옆·아래)으로 말려 나간다 */
  function curlGeom(petal, p, wob) {
    var a = petal.a, side = petal.side;
    var d0 = petalEdgeDist(petal);
    var un0 = Math.min(1, d0 / L);
    var h0 = Math.max(R * 0.06, leafHalf(un0) * 0.94);
    var Lc = R * (0.30 + 0.52 * p);
    if (Lc < R * 0.05 || d0 < R * 0.02) return null;
    var steps = 20, ds = Lc / steps;
    var turn = 1.15 + 1.75 * p;
    var x = Math.sin(a) * (d0 - R * 0.015), y = PIV_Y + Math.cos(a) * (d0 - R * 0.015);
    var pts = [], i, u, beta;
    beta = a + (wob || 0);
    pts.push({ x: x, y: y, tx: Math.sin(beta), ty: Math.cos(beta), nx: Math.cos(beta), ny: -Math.sin(beta), hw: h0 });
    for (i = 1; i <= steps; i++) {
      u = (i - 0.5) / steps;
      beta = a + (wob || 0) + side * turn * Math.pow(u, 1.32);
      x += Math.sin(beta) * ds;
      y += Math.cos(beta) * ds;
      var bEnd = a + (wob || 0) + side * turn * Math.pow(i / steps, 1.32);
      pts.push({
        x: x, y: y, tx: Math.sin(bEnd), ty: Math.cos(bEnd),
        nx: Math.cos(bEnd), ny: -Math.sin(bEnd),
        hw: h0 * (1 - 0.55 * (i / steps)) * (0.72 + 0.28 * Math.min(1, p))
      });
    }
    return pts;
  }

  function traceCurl(c, pts) {
    var n = pts.length - 1, i2;
    var left = [], right = [];
    for (i2 = 0; i2 <= n; i2++) {
      left.push([pts[i2].x + pts[i2].nx * pts[i2].hw, pts[i2].y + pts[i2].ny * pts[i2].hw]);
      right.push([pts[i2].x - pts[i2].nx * pts[i2].hw, pts[i2].y - pts[i2].ny * pts[i2].hw]);
    }
    var end = pts[n];
    var hwEnd = end.hw * 0.82;
    c.beginPath();
    c.moveTo(left[0][0], left[0][1]);
    for (i2 = 1; i2 <= n; i2++) c.lineTo(left[i2][0], left[i2][1]);
    c.quadraticCurveTo(end.x + end.tx * hwEnd * 1.6, end.y + end.ty * hwEnd * 1.6, right[n][0], right[n][1]);
    for (i2 = n - 1; i2 >= 0; i2--) c.lineTo(right[i2][0], right[i2][1]);
    c.closePath();
  }

  function drawCurl(c, petal, p, wob) {
    var pts = curlGeom(petal, p, wob);
    if (!pts) return;
    var n = pts.length - 1, i, end = pts[n];
    var cur = V[variant].curl;
    var pal = V[variant].pal;
    c.save();
    /* 껍질이 들려 올라간 느낌의 부드러운 그림자 */
    c.save();
    c.translate(R * 0.028, R * 0.055);
    traceCurl(c, pts);
    c.fillStyle = 'rgba(92,62,136,0.20)';
    c.shadowColor = 'rgba(92,62,136,0.26)';
    c.shadowBlur = Math.max(2, R * 0.055);
    c.fill();
    c.restore();
    traceCurl(c, pts);
    var g = c.createLinearGradient(pts[0].x, pts[0].y, end.x, end.y);
    g.addColorStop(0, cur[2]);
    g.addColorStop(0.42, cur[1]);
    g.addColorStop(1, cur[0]);
    c.fillStyle = g;
    c.fill();
    c.save();
    c.lineJoin = 'round';
    c.lineWidth = Math.max(1, R * 0.024);
    c.strokeStyle = pal.line;
    c.shadowColor = pal.line;
    c.shadowBlur = Math.max(1.2, R * 0.045);
    c.stroke();
    c.restore();
    /* 말린 끝 동그란 마감 */
    c.beginPath();
    c.arc(end.x, end.y, end.hw * 0.78, 0, Math.PI * 2);
    c.fillStyle = cur[0];
    c.fill();
    c.lineWidth = Math.max(0.9, R * 0.020);
    c.strokeStyle = pal.line;
    c.stroke();
    /* 유광 하이라이트 — 빛 쪽으로 살짝 치우친 밝은 결 */
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    for (i = 0; i <= n; i++) {
      var q = pts[i];
      var proj = q.nx * -0.58 + q.ny * -0.815;
      var gx = q.x + q.nx * proj * q.hw * 0.46;
      var gy = q.y + q.ny * proj * q.hw * 0.46;
      if (i === 0) c.moveTo(gx, gy); else c.lineTo(gx, gy);
    }
    c.strokeStyle = 'rgba(255,255,255,0.50)';
    c.lineWidth = Math.max(1.2, pts[0].hw * 0.20);
    c.stroke();
    c.restore();
    c.restore();
  }

  /* 진주빛 연보라 속살 */
  function drawFlesh(c) {
    var v = V[variant];
    var f = v.flesh;
    var rr = R * 0.985;
    var g = c.createRadialGradient(-R * 0.30, -R * 0.36, R * 0.08, 0, 0, R * 1.10);
    g.addColorStop(0, f.hi);
    g.addColorStop(0.5, f.mid);
    g.addColorStop(1, f.lo);
    c.beginPath();
    c.arc(0, 0, rr, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    /* 아래쪽 진주 반사광 */
    var g2 = c.createRadialGradient(R * 0.24, R * 0.60, 0, R * 0.24, R * 0.50, R * 0.82);
    g2.addColorStop(0, 'rgba(255,255,255,0.38)');
    g2.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g2;
    c.beginPath();
    c.arc(0, 0, rr, 0, Math.PI * 2);
    c.fill();
    /* 진주빛 연한 링 */
    c.beginPath();
    c.arc(0, 0, R * 0.84, Math.PI * 1.04, Math.PI * 1.62);
    c.strokeStyle = 'rgba(255,255,255,0.46)';
    c.lineWidth = Math.max(2, R * 0.06);
    c.lineCap = 'round';
    c.stroke();
    /* 소프트 엣지 */
    c.save();
    c.lineWidth = Math.max(1.1, R * 0.030);
    c.strokeStyle = f.line;
    c.shadowColor = f.line;
    c.shadowBlur = Math.max(1.5, R * 0.06);
    c.beginPath();
    c.arc(0, 0, rr, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    /* 윤기 하이라이트 */
    c.save();
    c.translate(-R * 0.34, -R * 0.40);
    c.rotate(-0.6);
    var sg = c.createRadialGradient(0, 0, 0, 0, 0, R * 0.34);
    sg.addColorStop(0, 'rgba(255,255,255,0.86)');
    sg.addColorStop(0.55, 'rgba(255,255,255,0.44)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg;
    c.beginPath();
    c.ellipse(0, 0, R * 0.34, R * 0.20, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.beginPath();
    c.arc(-R * 0.55, -R * 0.08, R * 0.065, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.62)';
    c.fill();
    /* 작은 진주 점 */
    c.beginPath();
    c.arc(R * 0.46, R * 0.30, R * 0.05, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.fill();
    if (v.mark === 'heart') {
      c.save();
      c.translate(R * 0.14, R * 0.18);
      c.rotate(0.14);
      BB.heartPath(c, R * 0.30);
      c.fillStyle = 'rgba(242,126,186,0.46)';
      c.fill();
      c.lineWidth = R * 0.022;
      c.strokeStyle = 'rgba(206,96,158,0.40)';
      c.stroke();
      c.restore();
    } else if (v.mark === 'sun') {
      c.save();
      c.translate(R * 0.10, R * 0.16);
      c.globalAlpha = 0.55;
      BB.sparkle(c, 0, 0, R * 0.3, '#FFFDF0', 1, 0.2);
      c.restore();
    }
  }

  function sparkleList() {
    return [
      [-0.46, -0.04, 0.115], [0.38, -0.34, 0.095], [0.10, 0.42, 0.085],
      [-0.16, -0.54, 0.07], [0.56, 0.14, 0.065], [-0.62, 0.30, 0.06]
    ];
  }

  function spawnStars(x, y, n, spread, big) {
    for (var i = 0; i < n; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = BB.rand(spread * 0.3, spread);
      stars.push({
        x: x, y: y,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - spread * 0.25,
        r: (big ? BB.rand(0.08, 0.19) : BB.rand(0.045, 0.11)) * R,
        life: 0, max: BB.rand(0.45, 0.9),
        col: Math.random() < 0.55 ? '#FFF4C6' : '#FFFFFF',
        rot: Math.random() * 3, vr: BB.rand(-3, 3)
      });
    }
  }

  function spawnRing(x, y, maxR) {
    rings.push({ x: x, y: y, r0: R * 0.2, maxR: maxR, life: 0, dur: 0.42 });
  }

  function spawnCrumb(x, y) {
    var cur = V[variant].curl;
    parts.push({
      x: x, y: y, vx: BB.rand(-45, 45), vy: BB.rand(-70, -10),
      r: BB.rand(R * 0.026, R * 0.05), life: 0, max: BB.rand(0.35, 0.65),
      col: cur[Math.floor(Math.random() * 2)], rot: Math.random() * 6, vr: BB.rand(-6, 6)
    });
  }

  function finishPetal(petal) {
    petal.p = 1;
    petal.done = true;
    /* 꽃잎이 베리 테두리 밖으로 활짝 벌어지는 지점 */
    var dr = rimDist(petal);
    var F = { x: Math.sin(petal.a) * dr, y: PIV_Y + Math.cos(petal.a) * dr };
    BB.audio.rip();
    spawnRing(F.x, F.y, R * 0.9);
    spawnStars(F.x, F.y, 7, R * 2.2, false);
    for (var i = 0; i < 5; i++) spawnCrumb(F.x, F.y);
    var allDone = true;
    for (var k = 0; k < petals.length; k++) if (!petals[k].done) allDone = false;
    if (allDone) complete();
  }

  function complete() {
    phase = 'pop';
    timer = 0;
    flash = 1;
    BB.audio.chime();
    spawnRing(0, 0, R * 2.4);
    spawnStars(0, -R * 0.1, 16, R * 3.4, true);
  }

  function update(dt) {
    t += dt;
    bobY = cy0 + Math.sin(t * 1.5) * R * 0.022;
    if (phase === 'pop') {
      timer += dt;
      if (timer >= 0.62) {
        variant = pickVariant(false);
        makePetals();
        phase = 'enter';
        timer = 0;
        BB.audio.topping();
      }
    } else if (phase === 'enter') {
      timer += dt;
      if (timer >= 0.42) { phase = 'play'; timer = 0; }
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 1.8);
    var i, p;
    for (i = 0; i < petals.length; i++) {
      p = petals[i];
      if (p.peeling && !p.done) {
        p.t01 += dt / PEEL_DUR;
        p.p = Math.min(1, easePeel(p.t01));
        p.acc += dt;
        if (p.acc > 0.06) {
          p.acc = 0;
          var F0 = edgePoint(p);
          spawnCrumb(F0.x, F0.y);
        }
        if (p.t01 >= 1) {
          p.p = 1;
          p.peeling = false;
          finishPetal(p);
        }
      }
    }
    for (i = petals.length - 1; i >= 0; i--) {
      p = petals[i];
      if (p.wob > 0) p.wob = Math.max(0, p.wob - dt * 2.4);
    }
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vy += 420 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (i = stars.length - 1; i >= 0; i--) {
      p = stars[i];
      p.life += dt;
      if (p.life >= p.max) { stars.splice(i, 1); continue; }
      p.vy += 120 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (i = rings.length - 1; i >= 0; i--) {
      p = rings[i];
      p.life += dt;
      if (p.life >= p.dur) rings.splice(i, 1);
    }
  }

  function draw(c) {
    var i, p;
    /* 그림자 */
    var sScale = 1;
    if (phase === 'pop') { var u = timer / 0.62; sScale = 1 - 0.30 * u * u; }
    else if (phase === 'enter') { var uu = timer / 0.42; sScale = 0.32 + 0.68 * BB.easeOutBack(uu); }
    BB.shadow(c, cx, cy0 + R * 1.12, R * 1.04 * Math.max(0.4, sScale), R * 0.24 * Math.max(0.4, sScale), '128,104,116', 1);

    c.save();
    c.translate(cx, bobY);
    c.scale(sScale, sScale);

    /* 속살 */
    drawFlesh(c);

    /* 속살 반짝임 */
    var frac = 0;
    for (i = 0; i < petals.length; i++) frac += petals[i].done ? 1 : petals[i].p;
    frac /= petals.length;
    var sp = sparkleList();
    for (i = 0; i < sp.length; i++) {
      var tw = 0.55 + 0.45 * Math.sin(t * 3.1 + i * 1.7);
      var al = (0.15 + 0.85 * frac) * tw;
      if (al > 0.05) {
        BB.sparkle(c, sp[i][0] * R, sp[i][1] * R, sp[i][2] * R, i % 2 ? '#FFFFFF' : '#FFF5CE', al, 0.25 * i + t * 0.25);
      }
    }

    /* 껍질 평평한 부분 (구체 안쪽으로 클립) */
    c.save();
    c.beginPath();
    c.arc(0, 0, R * 0.985, 0, Math.PI * 2);
    c.clip();
    for (i = 0; i < petals.length; i++) {
      p = petals[i];
      if (!p.done) drawFlat(c, p);
    }
    c.restore();

    /* 말린 껍질들 — 벗겨진 껍질은 양옆·아래로 활짝 말려 꽃잎처럼 벌어진다 */
    for (i = 0; i < petals.length; i++) {
      p = petals[i];
      if (p.p < 0.012) continue;
      var wob = p.done ? Math.sin(t * 1.7 + p.idx * 1.25) * 0.035
        : Math.sin(t * 6.2 + p.idx * 1.4) * 0.045 * (1 - p.p);
      drawCurl(c, p, p.done ? 1 : p.p, wob);
    }

    /* 은은한 전체 윤기 */
    c.save();
    c.beginPath();
    c.arc(0, 0, R * 0.985, 0, Math.PI * 2);
    c.clip();
    var gl = c.createRadialGradient(-R * 0.36, -R * 0.44, 0, -R * 0.36, -R * 0.44, R * 0.62);
    gl.addColorStop(0, 'rgba(255,255,255,' + (0.26 + 0.10 * frac) + ')');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gl;
    c.beginPath();
    c.arc(-R * 0.36, -R * 0.44, R * 0.62, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* 왕관 */
    var palv = V[variant];
    BB.drawCrown(c, R * 0.015, -R * 0.845, R * 0.30, { mid: palv.pal.mid, lo: palv.pal.lo, line: palv.pal.line });

    /* 고리 파동 */
    for (i = 0; i < rings.length; i++) {
      p = rings[i];
      var e = BB.easeOut(p.life / p.dur);
      var rad = BB.lerp(p.r0, p.maxR, e);
      c.beginPath();
      c.arc(p.x, p.y, rad, 0, Math.PI * 2);
      c.strokeStyle = 'rgba(226,212,255,' + (0.8 * (1 - p.life / p.dur)) + ')';
      c.lineWidth = Math.max(1.5, R * 0.05 * (1 - e));
      c.stroke();
    }

    /* 껍질 부스러기 */
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      var k = 1 - p.life / p.max;
      c.save();
      c.globalAlpha = k;
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.beginPath();
      c.ellipse(0, 0, p.r, p.r * 0.66, 0, 0, Math.PI * 2);
      c.fillStyle = p.col;
      c.fill();
      c.restore();
    }

    /* 별빛 */
    for (i = 0; i < stars.length; i++) {
      p = stars[i];
      var a2 = 1 - p.life / p.max;
      BB.sparkle(c, p.x, p.y, p.r * (0.6 + 0.4 * a2), p.col, a2, p.rot);
    }

    /* 완성 팡! 섬광 */
    if (flash > 0 && phase === 'pop') {
      c.save();
      c.globalAlpha = flash * 0.55;
      var fg = c.createRadialGradient(0, 0, R * 0.3, 0, 0, R * 2.1);
      fg.addColorStop(0, 'rgba(255,248,224,0.9)');
      fg.addColorStop(1, 'rgba(255,248,224,0)');
      c.fillStyle = fg;
      c.beginPath();
      c.arc(0, 0, R * 2.1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    c.restore();
  }

  /* 톡 누르면 가까운 껍질 꽃잎이 톡! 하고 벗겨진다 */
  function down(p) {
    if (phase !== 'play') return;
    var dx = p.x - cx, dy = p.y - bobY;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > R * 1.55) return;
    /* 껍질은 왕관 아래 고정점에서 꽃잎처럼 뻗어 나가므로, 그 고정점 기준 각도로 고른다 */
    var ang = Math.atan2(dx, dy - PIV_Y);
    var best = null, bestD = 9;
    for (var i = 0; i < petals.length; i++) {
      var pt = petals[i];
      if (pt.done || pt.peeling) continue;
      var d = Math.abs(BB.angDiff(ang, pt.a));
      if (d < bestD) { bestD = d; best = pt; }
    }
    if (best) {
      best.peeling = true;
      best.t01 = 0;
      best.acc = 0;
      best.wob = 1;
      BB.audio.peelTick();
      var F0 = edgePoint(best);
      spawnCrumb(F0.x, F0.y);
    }
  }

  BB.register('peel', {
    reset: reset,
    layout: layout,
    update: update,
    draw: draw,
    down: down,
    snap: function () { return { x: cx, y: cy0, side: R * 3.05 }; },
    _forceVariant: function (v) { if (V[v]) variant = v; },
    _peek: function () {
      return {
        phase: phase, variant: variant,
        p: petals.map(function (q) { return q.p; }),
        done: petals.map(function (q) { return q.done; }),
        peeling: petals.map(function (q) { return q.peeling; })
      };
    }
  });
})();
