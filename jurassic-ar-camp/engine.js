/* ============================================================================
   engine.js — 쥬라기 정글 AR 캠프: 2.5D 원근(perspective) Canvas 2D 월드 렌더러
   - 실제 핀홀 원근 투영(베어링·거리 → 화면 좌표·스케일)으로 공룡/나무/모닥불이
     깊이에 따라 커지고 작아지며, 시선(yaw/pitch)에 따라 배경 레이어가 패럴랙스.
   - 외부 라이브러리 0. WebGL 없이 어떤 WebView에서도 동작.
   ========================================================================== */
(function () {
  'use strict';
  const JAR = (window.JAR = window.JAR || {});
  const DEG = Math.PI / 180;
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const fract = (x) => x - Math.floor(x);
  const mod = (x, n) => ((x % n) + n) % n;

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ---------------------------- 색 유틸 ---------------------------- */
  const HEX = {};
  function parseHex(hex) {
    if (HEX[hex]) return HEX[hex];
    let h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    HEX[hex] = c;
    return c;
  }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function css(c, a) {
    const r = clamp(c[0], 0, 255) | 0, g = clamp(c[1], 0, 255) | 0, b = clamp(c[2], 0, 255) | 0;
    return a == null || a >= 1 ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }
  // 씬 색을 시간대(빛·밤)에 맞춰 조정
  function tint(hex, ti, a) {
    const c = typeof hex === 'string' ? parseHex(hex) : hex;
    const l = 0.26 + 0.74 * ti.light;
    const night = ti.night;
    let r = c[0] * l, g = c[1] * l, b = c[2] * l;
    const n = night * 0.62;
    r = r * (1 - n) + 26 * n;
    g = g * (1 - n) + 40 * n;
    b = b * (1 - n) + 82 * n;
    // 밤에는 조금 더 푸른 달빛
    if (night > 0.3) { const m = (night - 0.3) * 0.25; g += 10 * m; b += 26 * m; }
    return css([r, g, b], a);
  }
  function tintRgb(hex, ti) {
    const c = typeof hex === 'string' ? parseHex(hex) : hex;
    const l = 0.26 + 0.74 * ti.light;
    const n = ti.night * 0.62;
    let r = c[0] * l, g = c[1] * l, b = c[2] * l;
    r = r * (1 - n) + 26 * n; g = g * (1 - n) + 40 * n; b = b * (1 - n) + 82 * n;
    if (ti.night > 0.3) { const m = (ti.night - 0.3) * 0.25; g += 10 * m; b += 26 * m; }
    return [r, g, b];
  }

  /* ---------------------------- 시간대 팔레트 ---------------------------- */
  // tod: 0.00 새벽 → 0.25 한낮 → 0.50 노을 → 0.62 밤 → 0.92 밤 → 1.00 새벽
  const TOD_KEYS = [
    { t: 0.00, top: [24, 34, 78], mid: [122, 82, 122], bot: [248, 158, 112], light: 0.42, night: 0.52, label: '새벽', icon: '🌅' },
    { t: 0.10, top: [52, 132, 200], mid: [136, 200, 214], bot: [244, 238, 190], light: 0.92, night: 0.02, label: '아침', icon: '🌤️' },
    { t: 0.25, top: [32, 124, 204], mid: [112, 194, 230], bot: [214, 242, 214], light: 1.0, night: 0, label: '한낮', icon: '☀️' },
    { t: 0.38, top: [54, 132, 188], mid: [176, 196, 174], bot: [248, 220, 156], light: 0.88, night: 0.04, label: '오후', icon: '🌤️' },
    { t: 0.50, top: [50, 46, 128], mid: [224, 106, 86], bot: [252, 184, 108], light: 0.56, night: 0.28, label: '노을', icon: '🌇' },
    { t: 0.60, top: [12, 16, 46], mid: [34, 32, 78], bot: [92, 52, 96], light: 0.22, night: 0.86, label: '땅거미', icon: '🌆' },
    { t: 0.70, top: [5, 9, 28], mid: [10, 20, 48], bot: [20, 42, 66], light: 0.13, night: 1.0, label: '한밤', icon: '🌙' },
    { t: 0.90, top: [8, 14, 40], mid: [22, 32, 68], bot: [46, 46, 92], light: 0.17, night: 0.94, label: '깊은 밤', icon: '🌙' },
    { t: 1.00, top: [24, 34, 78], mid: [122, 82, 122], bot: [248, 158, 112], light: 0.42, night: 0.52, label: '새벽', icon: '🌅' }
  ];
  function timeInfo(tod) {
    tod = mod(tod, 1);
    let i = 0;
    while (i < TOD_KEYS.length - 2 && tod >= TOD_KEYS[i + 1].t) i++;
    const a = TOD_KEYS[i], b = TOD_KEYS[i + 1];
    const k = smooth((tod - a.t) / (b.t - a.t || 1));
    return {
      top: mix(a.top, b.top, k), mid: mix(a.mid, b.mid, k), bot: mix(a.bot, b.bot, k),
      light: lerp(a.light, b.light, k), night: lerp(a.night, b.night, k),
      label: k < 0.5 ? a.label : b.label, icon: k < 0.5 ? a.icon : b.icon,
      sunU: tod < 0.55 ? clamp(tod / 0.5, 0, 1.1) : -1,
      moonU: tod > 0.52 ? clamp((tod - 0.52) / 0.44, 0, 1.1) : -1
    };
  }

  /* ---------------------------- 뷰/투영 ---------------------------- */
  const VIEW = { W: 360, H: 640, dpr: 1, F: 320 };
  function resize(canvas, w, h, dpr) {
    VIEW.W = w; VIEW.H = h; VIEW.dpr = dpr || 1;
    if (canvas) {
      canvas.width = Math.max(1, Math.round(w * VIEW.dpr));
      canvas.height = Math.max(1, Math.round(h * VIEW.dpr));
    }
    VIEW.F = focalFor(w, h);
  }
  function focalFor(w, h) { return Math.min(w * 0.92, h * 1.32); }
  function horizonFor(cam, H) { return H * (0.44 - clamp(cam.pitch || 0, -0.25, 0.42) * 0.55); }

  // 월드(베어링 도, 거리 m) → 화면
  function project(bearing, r, cam, W, H, horizonY) {
    const a = bearing * DEG - (cam.yaw || 0);
    const fwd = Math.cos(a) * r;
    if (fwd < 0.45) return null;
    const right = Math.sin(a) * r - (cam.x || 0);
    const F = VIEW.F || focalFor(W, H);
    const s = F / fwd;
    return { sx: W / 2 + F * right / fwd, gy: horizonY + 1.25 * s, s: s, fwd: fwd };
  }
  // 화면 x(px) → 베어링 역변환 (음식/다트를 바닥에 던질 때)
  function screenToBearing(sx, cam, W) {
    const F = VIEW.F || 320;
    const ang = Math.atan2((sx - W / 2) / F, 1);
    return (ang + (cam.yaw || 0)) / DEG;
  }
  // 월드 베어링·거리 → 화면(카메라 좌표계 포함)
  function screenOf(bearing, r, cam, W, H, horizonY) { return project(bearing, r, cam, W, H, horizonY); }

  /* ---------------------------- 월드 좌표(걸어 다니는 플레이어) ---------------------------- */
  // 월드 좌표: x = 동쪽(+), z = 북쪽(캠프 정면). 플레이어는 cam.px, cam.pz 에 서 있고 cam.yaw 로 시선을 돌린다.
  // bearing(도)은 플레이어 기준 "시선과 무관한" 월드 방위(0 = +z, + = 시계방향=오른쪽)이며 project()가 cam.yaw를 뺀다.
  function relPolar(cam, wx, wz) {
    const dx = wx - (cam.px || 0), dz = wz - (cam.pz || 0);
    return { bearing: Math.atan2(dx, dz) / DEG, r: Math.sqrt(dx * dx + dz * dz) };
  }
  function relOf(cam, bearing, r) {
    const b = bearing * DEG;
    return { wx: (cam.px || 0) + Math.sin(b) * r, wz: (cam.pz || 0) + Math.cos(b) * r };
  }
  // 월드 좌표 → 화면(플레이어 기준)
  function projectWorld(cam, wx, wz, W, H, horizonY) {
    const rl = relPolar(cam, wx, wz);
    return project(rl.bearing, rl.r, cam, W, H, horizonY);
  }
  // 월드 점 → 화면(카메라 뒤쪽이면 fwd를 최소값으로 고정해 가장자리에도 그려지게)
  function projectWorldClamped(cam, wx, wz, W, H, horizonY, minFwd) {
    const dx = wx - (cam.px || 0), dz = wz - (cam.pz || 0);
    const yaw = cam.yaw || 0;
    const fwd = Math.max(minFwd || 0.9, dx * Math.sin(yaw) + dz * Math.cos(yaw));
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw) - (cam.x || 0);
    const F = VIEW.F || focalFor(W, H);
    const s = F / fwd;
    return { sx: W / 2 + F * right / fwd, gy: horizonY + 1.25 * s, s: s, fwd: fwd };
  }
  // 안정적인 2D 셀 해시(걷는 지면 장식용)
  function hash2(ix, iz, seed) {
    let h = (ix | 0) * 374761393 + (iz | 0) * 668265263 + (seed | 0) * 144665;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  /* ---------------------------- 절차적 배경 요소(시드 고정) ---------------------------- */
  let SCENE = null;
  function ensureScene() {
    if (SCENE) return SCENE;
    const R = rng(20261231);
    const S = { stars: [], clouds: [], palmsFar: [], palmsMid: [], broadMid: [], trunks: [], vines: [], grass: [], spores: [], fireflies: [], ridgeFar: [], ridgeNear: [], horizonTrees: [], pteros: [] };
    for (let i = 0; i < 3; i++) S.pteros.push({ u: 0.18 + i * 0.27, h: 0.35 + i * 0.22, sp: (i % 2 ? -1 : 1) * (1.6 + i * 0.5), ph: R() * 6, size: 0.8 + R() * 0.5, flap: 3.4 + R() * 1.8 });
    for (let i = 0; i < 110; i++) S.stars.push({ u: R(), v: 0.04 + R() * 0.5, r: 0.6 + R() * 1.4, tw: R() * TAU, sp: 0.6 + R() * 2.2 });
    for (let i = 0; i < 9; i++) S.clouds.push({ u: R(), v: 0.05 + R() * 0.26, w: 0.12 + R() * 0.16, a: 0.2 + R() * 0.35, sp: 0.004 + R() * 0.008, seed: R() * 100 });
    for (let i = 0; i < 18; i++) S.palmsFar.push({ u: R(), h: 0.55 + R() * 0.55, lean: (R() - 0.5) * 0.3, fronds: 6 + ((R() * 3) | 0), seed: R() * 10, tone: 0.7 + R() * 0.3 });
    for (let i = 0; i < 13; i++) S.palmsMid.push({ u: R(), h: 0.7 + R() * 0.7, lean: (R() - 0.5) * 0.35, fronds: 7 + ((R() * 3) | 0), seed: R() * 10, tone: 0.8 + R() * 0.25 });
    for (let i = 0; i < 20; i++) S.broadMid.push({ u: R(), s: 0.5 + R() * 0.7, seed: R() * 10, tone: 0.72 + R() * 0.3 });
    for (let i = 0; i < 5; i++) S.trunks.push({ u: R(), w: 0.045 + R() * 0.05, lean: (R() - 0.5) * 0.12, seed: R() * 10 });
    for (let i = 0; i < 14; i++) S.vines.push({ u: R(), len: 0.12 + R() * 0.26, sway: 0.6 + R() * 1.2, ph: R() * TAU, leaves: 3 + ((R() * 4) | 0) });
    for (let i = 0; i < 110; i++) S.grass.push({ u: R(), h: 0.014 + R() * 0.03, ph: R() * TAU, tone: R() });
    for (let i = 0; i < 54; i++) S.spores.push({ u: R(), v: 0.25 + R() * 0.7, z: 0.35 + R() * 0.9, ph: R() * TAU, size: 0.8 + R() * 2.0, sp: 0.15 + R() * 0.5 });
    for (let i = 0; i < 30; i++) S.fireflies.push({ u: R(), v: 0.36 + R() * 0.42, ph: R() * TAU, sp: 0.4 + R() * 1.1, r: 1.2 + R() * 1.6 });
    // 능선 높이 샘플(맨 앞/뒤)
    const mk = (n, seed, amp) => { const rr = rng(seed); const arr = []; for (let i = 0; i < n; i++) arr.push(amp * (0.35 + 0.65 * (Math.sin(i * 0.52) * 0.3 + Math.sin(i * 1.31 + 1.2) * 0.2 + rr() * 0.5))); return arr; };
    S.ridgeFar = mk(97, 77, 1.0);
    S.ridgeNear = mk(97, 314, 1.0);
    S.horizonTrees = [];
    { const rr = rng(909); for (let i = 0; i < 140; i++) S.horizonTrees.push(0.45 + rr() * 0.55 + 0.25 * Math.sin(i * 0.9)); }
    SCENE = S;
    return S;
  }

  /* ---------------------------- 그리기 헬퍼 ---------------------------- */
  function path(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU); }
  // 유기적 덩어리(잎/구름/연기)
  function blob(ctx, x, y, rx, ry, seed, wob, t) {
    const n = 9;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const k = 1 + Math.sin(a * 3 + seed) * wob + Math.sin(a * 5 + seed * 2.3 + (t || 0)) * wob * 0.5;
      const px = x + Math.cos(a) * rx * k, py = y + Math.sin(a) * ry * k;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function panoX(bearingDeg, yawDeg, W, degPerScreen) {
    let d = ((bearingDeg - yawDeg + 540) % 360) - 180;
    return W / 2 + d * (W / degPerScreen);
  }

  /* ---------------------------- 하늘 ---------------------------- */
  function drawSky(ctx, W, H, ti, G, horizonY) {
    const cam = G.cam, yawDeg = cam.yaw / DEG;
    const S = ensureScene();
    const g = ctx.createLinearGradient(0, 0, 0, horizonY + H * 0.06);
    g.addColorStop(0, css(ti.top));
    g.addColorStop(0.55, css(ti.mid));
    g.addColorStop(1, css(ti.bot));
    ctx.fillStyle = g;
    ctx.fillRect(-W * 0.25, -H * 0.25, W * 1.5, horizonY + H * 0.42);

    // 별
    if (ti.night > 0.12) {
      for (let i = 0; i < S.stars.length; i++) {
        const st = S.stars[i];
        const tw = 0.55 + 0.45 * Math.sin(G.t * st.sp + st.tw);
        ctx.globalAlpha = ti.night * tw * 0.95;
        ctx.fillStyle = i % 7 === 0 ? '#ffe6b8' : '#e8f2ff';
        circle(ctx, st.u * W, st.v * horizonY, st.r);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // 해 / 달
    if (ti.sunU >= 0) {
      const el = Math.sin(clamp(ti.sunU, 0, 1) * Math.PI);
      const sx = panoX(18, yawDeg, W, 110), sy = horizonY - el * H * 0.42 - H * 0.02;
      const sunCol = ti.sunU > 0.42 && ti.sunU < 0.62 ? [255, 150, 90] : [255, 236, 170];
      if (sx > -W * 0.4 && sx < W * 1.4) {
        const rad = H * 0.36 * (0.6 + 0.4 * el);
        const gg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
        gg.addColorStop(0, css(sunCol, 0.75));
        gg.addColorStop(0.25, css(sunCol, 0.28));
        gg.addColorStop(1, css(sunCol, 0));
        ctx.fillStyle = gg; ctx.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
        ctx.fillStyle = css([255, 246, 214], 0.95);
        circle(ctx, sx, sy, H * 0.035); ctx.fill();
      }
    }
    if (ti.moonU >= 0) {
      const el = Math.sin(clamp(ti.moonU, 0, 1) * Math.PI);
      const mx = panoX(-42, yawDeg, W, 110), my = horizonY - el * H * 0.4 - H * 0.04;
      if (mx > -W * 0.3 && mx < W * 1.3) {
        const rad = H * 0.2;
        const gg = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
        gg.addColorStop(0, 'rgba(210,228,255,0.5)'); gg.addColorStop(0.3, 'rgba(180,205,255,0.16)'); gg.addColorStop(1, 'rgba(160,190,255,0)');
        ctx.fillStyle = gg; ctx.fillRect(mx - rad, my - rad, rad * 2, rad * 2);
        ctx.fillStyle = '#f2f5e8'; circle(ctx, mx, my, H * 0.03); ctx.fill();
        ctx.fillStyle = 'rgba(190,200,180,0.5)'; circle(ctx, mx - H * 0.009, my - H * 0.006, H * 0.007); ctx.fill(); circle(ctx, mx + H * 0.01, my + H * 0.008, H * 0.005); ctx.fill();
      }
    }

    // 구름
    for (let i = 0; i < S.clouds.length; i++) {
      const c = S.clouds[i];
      const P = W * 2.2;
      const xoff = (c.u + G.t * c.sp) * P - yawDeg * (W / 140);
      const x = mod(xoff, P) - W * 0.6;
      if (x < -W * 0.6 || x > W * 1.6) continue;
      const cy = c.v * horizonY, cw = c.w * W * 1.6, ch = cw * 0.26;
      const col = mix(ti.mid, ti.bot, 0.4);
      ctx.fillStyle = css(col, c.a * (0.55 + 0.45 * (1 - ti.night)));
      ell(ctx, x, cy, cw * 0.55, ch * 0.7); ctx.fill();
      ell(ctx, x + cw * 0.28, cy + ch * 0.1, cw * 0.36, ch * 0.6); ctx.fill();
      ell(ctx, x - cw * 0.3, cy + ch * 0.14, cw * 0.32, ch * 0.5); ctx.fill();
      ell(ctx, x + cw * 0.05, cy - ch * 0.35, cw * 0.28, ch * 0.55); ctx.fill();
    }

    // 하늘을 나는 익룡 실루엣
    drawPterosaurs(ctx, W, H, ti, G, horizonY);

    // 화산 두 개 (원경)
    drawVolcano(ctx, W, H, ti, G, horizonY, 0, 122, 0.85, 0.23, 1);
    drawVolcano(ctx, W, H, ti, G, horizonY, 158, 122, 0.55, 0.15, 2);

    // 신광(갓레이)
    if (ti.sunU >= 0 && ti.light > 0.45) {
      const el = Math.sin(clamp(ti.sunU, 0, 1) * Math.PI);
      const sx = panoX(18, yawDeg, W, 110), sy = horizonY - el * H * 0.42;
      const k = ti.light * (1 - ti.night);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a0 = 0.9 + i * 0.26 + Math.sin(G.t * 0.07 + i) * 0.05;
        const w0 = 0.028 + 0.012 * ((i * 7) % 3);
        const len = H * 0.95;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(a0 - w0) * len, sy + Math.sin(a0 - w0) * len);
        ctx.lineTo(sx + Math.cos(a0 + w0) * len, sy + Math.sin(a0 + w0) * len);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,236,170,' + (0.055 * k).toFixed(3) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    // 먼 능선 2겹
    drawRidge(ctx, W, H, ti, G, horizonY, S.ridgeFar, 210, H * 0.13, mix(ti.mid, [36, 78, 74], 0.55), 0.55, 1);
    drawRidge(ctx, W, H, ti, G, horizonY, S.ridgeNear, 180, H * 0.1, mix(ti.mid, [22, 62, 54], 0.75), 0.8, 2);

    // 지평선 정글 실루엣
    drawHorizonForest(ctx, W, H, ti, G, horizonY, 190, H * 0.085, [18, 54, 42], 0.82, 0.35);
    drawHorizonForest(ctx, W, H, ti, G, horizonY, 150, H * 0.12, [12, 44, 32], 0.95, 0.85);

    // 수평 안개
    const hz = ctx.createLinearGradient(0, horizonY - H * 0.1, 0, horizonY + H * 0.06);
    const mist = mix(ti.mid, ti.bot, 0.6);
    hz.addColorStop(0, css(mist, 0));
    hz.addColorStop(0.65, css(mist, 0.34));
    hz.addColorStop(1, css(mist, 0.08));
    ctx.fillStyle = hz;
    ctx.fillRect(0, horizonY - H * 0.1, W, H * 0.16);
  }

  function drawPterosaurs(ctx, W, H, ti, G, horizonY) {
    const S = ensureScene(), yawDeg = G.cam.yaw / DEG;
    const col = mix(mix(ti.mid, [40, 40, 62], 0.7), [8, 12, 24], 0.3 + ti.night * 0.4);
    for (let i = 0; i < S.pteros.length; i++) {
      const p = S.pteros[i];
      const b = mod(p.u * 360 + G.t * p.sp + 360, 360);
      let d = ((b - yawDeg + 540) % 360) - 180;
      if (Math.abs(d) > 84) continue;
      const x = W / 2 + d * (W / 118);
      const y = horizonY - H * (0.2 + p.h * 0.16) + Math.sin(G.t * 0.55 + p.ph) * H * 0.014;
      const sz = H * 0.03 * p.size * (0.75 + p.h * 0.5);
      const flap = Math.sin(G.t * p.flap + p.ph);
      const tip = -sz * (0.25 + 0.75 * Math.abs(flap));
      const dirS = p.sp >= 0 ? 1 : -1;
      ctx.fillStyle = css(col, 0.78);
      // 몸통
      ell(ctx, x, y, sz * 0.32, sz * 0.13, 0); ctx.fill();
      // 좌우 날개 (펄럭임)
      ctx.beginPath();
      ctx.moveTo(x - sz * 0.1, y);
      ctx.quadraticCurveTo(x - sz * 0.55, y + tip * 0.5, x - sz * 1.25, y + tip);
      ctx.quadraticCurveTo(x - sz * 0.7, y + tip * 0.35 + sz * 0.05, x - sz * 0.18, y + sz * 0.12);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + sz * 0.1, y);
      ctx.quadraticCurveTo(x + sz * 0.55, y + tip * 0.5, x + sz * 1.25, y + tip);
      ctx.quadraticCurveTo(x + sz * 0.7, y + tip * 0.35 + sz * 0.05, x + sz * 0.18, y + sz * 0.12);
      ctx.closePath(); ctx.fill();
      // 머리 + 부리
      ctx.beginPath();
      ctx.moveTo(x + dirS * sz * 0.28, y - sz * 0.04);
      ctx.lineTo(x + dirS * sz * 1.15, y + sz * 0.04);
      ctx.lineTo(x + dirS * sz * 0.3, y + sz * 0.14);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawVolcano(ctx, W, H, ti, G, horizonY, bearing, degPerScreen, sizeK, heightK, seed) {
    const yawDeg = G.cam.yaw / DEG;
    const x = panoX(bearing, yawDeg, W, degPerScreen);
    const w = W * 0.95 * sizeK, h = H * heightK;
    if (x < -w * 0.7 || x > W + w * 0.7) return;
    const baseY = horizonY + H * 0.012;
    const col = mix(mix(ti.mid, [30, 62, 70], 0.62), [12, 22, 34], 0.35 + ti.night * 0.35);
    // 산체
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, baseY);
    ctx.quadraticCurveTo(x - w * 0.22, baseY - h * 0.55, x - w * 0.085, baseY - h * 0.93);
    ctx.lineTo(x - w * 0.035, baseY - h * 0.86);
    ctx.lineTo(x + w * 0.02, baseY - h * 0.92);
    ctx.lineTo(x + w * 0.09, baseY - h * 0.95);
    ctx.quadraticCurveTo(x + w * 0.24, baseY - h * 0.55, x + w * 0.52, baseY);
    ctx.closePath();
    ctx.fillStyle = css(col); ctx.fill();
    // 능선 하이라이트
    ctx.beginPath();
    ctx.moveTo(x - w * 0.085, baseY - h * 0.93);
    ctx.quadraticCurveTo(x - w * 0.12, baseY - h * 0.5, x - w * 0.22, baseY - h * 0.06);
    ctx.strokeStyle = css(mix(col, ti.mid, 0.5), 0.5); ctx.lineWidth = 2; ctx.stroke();
    // 분화구 용암
    const glowA = 0.45 + 0.55 * ti.night;
    const cg = ctx.createRadialGradient(x, baseY - h * 0.92, 0, x, baseY - h * 0.92, w * 0.2);
    cg.addColorStop(0, 'rgba(255,150,60,' + (0.85 * glowA).toFixed(3) + ')');
    cg.addColorStop(0.35, 'rgba(255,90,30,' + (0.35 * glowA).toFixed(3) + ')');
    cg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = cg; ctx.fillRect(x - w * 0.2, baseY - h * 0.92 - w * 0.2, w * 0.4, w * 0.4);
    // 용암 줄기
    ctx.strokeStyle = 'rgba(255,120,50,' + (0.55 * glowA).toFixed(3) + ')'; ctx.lineWidth = Math.max(1.5, w * 0.01); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.01, baseY - h * 0.9);
    ctx.quadraticCurveTo(x + w * 0.05, baseY - h * 0.6, x + w * 0.02 + Math.sin(G.t * 0.3 + seed) * 4, baseY - h * 0.38);
    ctx.stroke();
    // 연기 기둥
    for (let i = 0; i < 6; i++) {
      const ph = fract(G.t * 0.045 + i / 6 + seed * 0.17);
      const sy = baseY - h * 0.94 - ph * H * 0.3;
      const sx = x + Math.sin(ph * 4 + i * 1.7 + seed) * w * 0.06 + ph * W * 0.09;
      const sr = w * (0.035 + ph * 0.085);
      const smoke = mix([120, 118, 130], ti.mid, 0.25);
      ctx.fillStyle = css(mix(smoke, [20, 24, 36], 0.35 + ti.night * 0.3), (1 - ph) * 0.4);
      blob(ctx, sx, sy, sr, sr * 0.8, i + seed, 0.22, G.t * 0.2); ctx.fill();
    }
  }

  function drawRidge(ctx, W, H, ti, G, horizonY, arr, degPerScreen, amp, color, alpha, seed) {
    const yawDeg = G.cam.yaw / DEG, n = arr.length;
    ctx.beginPath();
    ctx.moveTo(-4, horizonY + H * 0.08);
    const steps = 56;
    for (let i = 0; i <= steps; i++) {
      const d = -degPerScreen * 0.62 + (i / steps) * degPerScreen * 1.24;
      const b = mod(yawDeg + d, 360);
      const idx = (b / 360) * n;
      const i0 = Math.floor(idx) % n, i1 = (i0 + 1) % n, k = idx - Math.floor(idx);
      const hv = arr[i0] * (1 - k) + arr[i1] * k;
      const x = W / 2 + d * (W / degPerScreen);
      ctx.lineTo(x, horizonY - hv * amp + H * 0.012);
    }
    ctx.lineTo(W + 4, horizonY + H * 0.08);
    ctx.closePath();
    ctx.fillStyle = css(mix(mix(color, ti.mid, 0.45), [10, 22, 34], 0.25 + ti.night * 0.3), alpha);
    ctx.fill();
  }

  function drawHorizonForest(ctx, W, H, ti, G, horizonY, degPerScreen, amp, color, alpha, seed) {
    const yawDeg = G.cam.yaw / DEG, arr = ensureScene().horizonTrees, n = arr.length;
    const steps = 90;
    ctx.beginPath();
    ctx.moveTo(-4, horizonY + H * 0.06);
    for (let i = 0; i <= steps; i++) {
      const d = -degPerScreen * 0.62 + (i / steps) * degPerScreen * 1.24;
      const b = mod(yawDeg + d, 360);
      const idx = (b / 360) * n;
      const i0 = Math.floor(idx) % n;
      const x = W / 2 + d * (W / degPerScreen);
      const hv = arr[i0] * (0.8 + 0.2 * Math.sin(i * 1.7 + seed * 5));
      ctx.lineTo(x, horizonY - hv * amp + H * 0.01);
    }
    ctx.lineTo(W + 4, horizonY + H * 0.06);
    ctx.closePath();
    ctx.fillStyle = css(mix(mix(color, ti.mid, 0.22), [8, 20, 30], 0.2 + ti.night * 0.35), alpha);
    ctx.fill();
  }

  /* ---------------------------- 땅 + 연못 ---------------------------- */
  function drawGround(ctx, W, H, ti, G, horizonY) {
    const g = ctx.createLinearGradient(0, horizonY, 0, H);
    g.addColorStop(0, tint('#2a4a34', ti));
    g.addColorStop(0.28, tint('#274427', ti));
    g.addColorStop(0.68, tint('#333a20', ti));
    g.addColorStop(1, tint('#2a2316', ti));
    ctx.fillStyle = g;
    ctx.fillRect(-W * 0.25, horizonY - 1, W * 1.5, H * 1.5);

    // 달빛/햇빛 웅덩이 (개활지)
    const cam = G.cam, F = VIEW.F || focalFor(W, H);
    const cxs = W / 2 - (cam.x || 0) * (F / 8);
    const cg = ctx.createRadialGradient(cxs, horizonY + (H - horizonY) * 0.35, 10, cxs, horizonY + (H - horizonY) * 0.35, W * 0.75);
    cg.addColorStop(0, tint('#4c5a32', ti, 0.5));
    cg.addColorStop(0.55, tint('#3a4a2a', ti, 0.22));
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(0, horizonY, W, H - horizonY);

    // 캠프 흙길(앞쪽 중앙)
    ctx.save();
    ctx.fillStyle = tint('#5b4a30', ti, 0.32);
    ell(ctx, cxs, H * 0.88, W * 0.52, H * 0.075); ctx.fill();
    ctx.fillStyle = tint('#69573a', ti, 0.24);
    ell(ctx, cxs, H * 0.86, W * 0.36, H * 0.045); ctx.fill();
    ctx.restore();

    // 발자국 흔적
    drawFootprints(ctx, W, H, ti, G, horizonY);
    // 월드에 고정된 풀·돌·양치식물 디테일 (걸어가면 지면이 진짜로 흘러간다)
    drawGroundDetails(ctx, W, H, ti, G, horizonY);
  }

  // 걸어 다니는 지면: 셀 해시로 끝없이 이어지는 풀·돌·작은 양치식물
  function drawGroundDetails(ctx, W, H, ti, G, horizonY) {
    const cam = G.cam, px = cam.px || 0, pz = cam.pz || 0;
    const yawDeg = cam.yaw / DEG;
    const CELL = 2.0, RAD = 23;
    const ci0 = Math.floor((px - RAD) / CELL), ci1 = Math.floor((px + RAD) / CELL);
    const cj0 = Math.floor((pz - RAD) / CELL), cj1 = Math.floor((pz + RAD) / CELL);
    const cA = tint('#3f6e37', ti), cB = tint('#55893f', ti), cRock = tint('#6a6a5c', ti), cFern = tint('#2f7a45', ti);
    for (let ix = ci0; ix <= ci1; ix++) {
      for (let iz = cj0; iz <= cj1; iz++) {
        const h1 = hash2(ix, iz, 1), h2 = hash2(ix, iz, 2), h3 = hash2(ix, iz, 3), h4 = hash2(ix, iz, 4);
        const wx = (ix + h1) * CELL, wz = (iz + h2) * CELL;
        const dx = wx - px, dz = wz - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 > RAD * RAD || d2 < 1.1) continue;
        const dist = Math.sqrt(d2);
        const bearing = Math.atan2(dx, dz) / DEG;
        const rel = ((bearing - yawDeg + 540) % 360) - 180;
        if (rel > 46 || rel < -46) continue;
        const pj = project(bearing, dist, cam, W, H, horizonY);
        if (!pj || pj.sx < -W * 0.25 || pj.sx > W * 1.25) continue;
        const s = pj.s, x = pj.sx, y = pj.gy;
        if (y < horizonY - 2 || y > H + 30) continue;
        const fade = clamp(1 - (dist - RAD * 0.55) / (RAD * 0.45), 0.12, 1);
        if (h3 > 0.87) {
          // 작은 돌 / 양치 덩굴
          const rr = (0.13 + h4 * 0.14) * s;
          ctx.globalAlpha = 0.85 * fade;
          ctx.fillStyle = cRock;
          ell(ctx, x, y - rr * 0.35, rr * 1.3, rr * 0.7, 0); ctx.fill();
          ctx.fillStyle = cFern;
          ctx.globalAlpha = 0.75 * fade;
          for (let k = 0; k < 3; k++) {
            const a = -Math.PI * 0.5 + (k - 1) * 0.55 + Math.sin(G.t * 1.2 + ix + iz + k) * 0.06;
            const L = (0.34 + h1 * 0.25) * s;
            ctx.beginPath();
            ctx.moveTo(x + (k - 1) * rr * 0.4, y);
            ctx.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (k - 1) * rr * 0.6, y - L * 0.55, x + Math.cos(a) * L + (k - 1) * rr * 0.9, y + Math.sin(a) * L * 0.4);
            ctx.lineWidth = Math.max(1, s * 0.035); ctx.strokeStyle = cFern; ctx.lineCap = 'round'; ctx.stroke();
          }
        } else {
          // 잔디 줄기 3~4줄
          const hgt = (0.14 + h4 * 0.2) * s;
          ctx.globalAlpha = 0.72 * fade;
          ctx.fillStyle = h3 > 0.45 ? cA : cB;
          const n = 3 + ((h1 * 3) | 0);
          for (let k = 0; k < n; k++) {
            const off = (k - (n - 1) / 2) * s * 0.05;
            const sw = Math.sin(G.t * 1.6 + h1 * 9 + k + ix * 0.7) * s * 0.025;
            ctx.beginPath();
            ctx.moveTo(x + off - s * 0.018, y);
            ctx.lineTo(x + off + sw, y - hgt * (0.7 + 0.3 * hash2(ix * 3 + k, iz, 7)));
            ctx.lineTo(x + off + s * 0.018, y);
            ctx.closePath(); ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // 플레이어 발자국 (걸을 때 남는 월드 흔적)
  function drawFootprints(ctx, W, H, ti, G, horizonY) {
    const fp = G.footprints;
    if (!fp || !fp.length) return;
    for (let i = 0; i < fp.length; i++) {
      const f = fp[i];
      const age = G.t - f.t;
      const k = 1 - age / (f.life || 7);
      if (k <= 0) continue;
      const rl = relPolar(G.cam, f.wx, f.wz);
      if (rl.r < 0.6) continue;
      const pj = project(rl.bearing, rl.r, G.cam, W, H, horizonY);
      if (!pj) continue;
      const s = pj.s;
      ctx.save();
      ctx.globalAlpha = clamp(k * 0.5, 0, 1);
      ctx.fillStyle = tint('#1c1a12', ti);
      ell(ctx, pj.sx, pj.gy, Math.max(1.5, s * (f.run ? 0.2 : 0.17)), Math.max(1, s * 0.07), f.side * 0.1); ctx.fill();
      ell(ctx, pj.sx - f.side * s * 0.03, pj.gy - s * 0.05, Math.max(1, s * 0.08), Math.max(1, s * 0.035), 0); ctx.fill();
      ctx.restore();
    }
  }

  function drawPond(ctx, W, H, ti, G, horizonY) {
    const p = G.pond;
    if (!p) return;
    const pj = project(p.bearing, p.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const rx = p.radius * pj.s, ry = rx * 0.3;
    const x = pj.sx, y = pj.gy;
    if (x < -rx * 1.4 || x > W + rx * 1.4) return;
    // 가장자리 흙/진흙
    ctx.fillStyle = tint('#3a3a22', ti, 0.86);
    ell(ctx, x, y, rx * 1.16, ry * 1.22); ctx.fill();
    // 물
    const wg = ctx.createLinearGradient(0, y - ry, 0, y + ry);
    wg.addColorStop(0, tint('#3f8c8a', ti));
    wg.addColorStop(0.55, tint('#2c6f78', ti));
    wg.addColorStop(1, tint('#1d4a56', ti));
    ctx.fillStyle = wg;
    ell(ctx, x, y, rx, ry); ctx.fill();
    // 하늘 반사
    ctx.fillStyle = css(mix(ti.bot, [255, 255, 255], 0.2), 0.22);
    ell(ctx, x - rx * 0.15, y - ry * 0.32, rx * 0.55, ry * 0.38); ctx.fill();
    // 물결 shimmer
    ctx.save();
    ell(ctx, x, y, rx * 0.96, ry * 0.94); ctx.clip();
    ctx.strokeStyle = 'rgba(220,245,255,0.34)'; ctx.lineWidth = Math.max(1, pj.s * 0.03);
    for (let i = 0; i < 4; i++) {
      const yy = y - ry * 0.55 + i * ry * 0.36;
      const off = Math.sin(G.t * 1.2 + i * 1.3) * rx * 0.08;
      ctx.beginPath();
      ctx.moveTo(x - rx * 0.6 + off, yy);
      ctx.quadraticCurveTo(x - rx * 0.2 + off, yy - ry * 0.14, x + off, yy);
      ctx.quadraticCurveTo(x + rx * 0.25 + off, yy + ry * 0.14, x + rx * 0.62 + off, yy);
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(G.t * 1.7 + i);
      ctx.stroke();
    }
    ctx.restore();
    // 수련잎
    ctx.fillStyle = tint('#3f8f4f', ti);
    for (let i = 0; i < 3; i++) {
      const lx = x + (i - 1) * rx * 0.5 + Math.sin(i * 2.3) * rx * 0.12;
      const ly = y + (i % 2 ? ry * 0.25 : -ry * 0.18);
      ell(ctx, lx, ly, rx * 0.13, ry * 0.26); ctx.fill();
    }
    // 갈대
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.12 + i * 0.12);
      const rxp = x + Math.cos(a) * rx * 1.02, ryp = y + Math.sin(a) * ry * 1.05;
      const hgt = pj.s * (0.5 + (i % 3) * 0.14);
      ctx.strokeStyle = tint('#4e7a3a', ti, 0.9); ctx.lineWidth = Math.max(1.2, pj.s * 0.025);
      ctx.beginPath(); ctx.moveTo(rxp, ryp);
      ctx.quadraticCurveTo(rxp + Math.sin(G.t * 1.1 + i) * 4, ryp - hgt * 0.6, rxp + Math.sin(G.t * 1.1 + i) * 8 + (i % 2 ? 4 : -4), ryp - hgt);
      ctx.stroke();
    }
    // 평화구역 표시(밤/상시 은은한 빛)
    const pg = ctx.createRadialGradient(x, y, 0, x, y, rx * 1.2);
    pg.addColorStop(0, 'rgba(130,225,255,' + (0.10 + ti.night * 0.16).toFixed(3) + ')');
    pg.addColorStop(1, 'rgba(130,225,255,0)');
    ctx.fillStyle = pg; ctx.fillRect(x - rx * 1.2, y - rx * 1.2, rx * 2.4, rx * 2.4);
    if (G._labels) G._labels.push({ x: x, y: y - ry - 10, text: '💧 평화 구역', color: 'rgba(160,235,255,0.9)', size: 11 });
  }

  /* ---------------------------- 패럴랙스 정글 ---------------------------- */
  function drawPalm(ctx, x, baseY, h, lean, fronds, seed, color, trunkColor, sway) {
    const topX = x + lean * h + Math.sin(sway + seed) * h * 0.02;
    const topY = baseY - h;
    ctx.strokeStyle = trunkColor; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, h * 0.045);
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + lean * h * 0.25, baseY - h * 0.55, topX, topY);
    ctx.stroke();
    ctx.fillStyle = color;
    for (let i = 0; i < fronds; i++) {
      const a = -Math.PI + (i / (fronds - 1)) * Math.PI + 0.15 * Math.sin(sway * 1.3 + i + seed);
      const len = h * (0.42 + 0.08 * Math.sin(i * 2.1 + seed));
      const droop = h * (0.16 + 0.1 * Math.abs(Math.cos(a)));
      const ex = topX + Math.cos(a) * len, ey = topY + Math.sin(a) * len * 0.55 + droop;
      const mx = topX + Math.cos(a) * len * 0.55, my = topY + Math.sin(a) * len * 0.55 - len * 0.1;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(mx - Math.sin(a) * len * 0.14, my, ex, ey);
      ctx.quadraticCurveTo(mx + Math.sin(a) * len * 0.14, my + len * 0.06, topX, topY);
      ctx.fill();
    }
    ctx.fillStyle = color; circle(ctx, topX, topY, Math.max(2, h * 0.05)); ctx.fill();
  }

  function drawMidJungle(ctx, W, H, ti, G, horizonY) {
    const S = ensureScene(), yawDeg = G.cam.yaw / DEG;
    // 먼 팜 라인
    {
      const P = W * 2.9, k = P / 360;
      const baseY = horizonY + H * 0.025, hBase = H * 0.115;
      for (let i = 0; i < S.palmsFar.length; i++) {
        const p = S.palmsFar[i];
        const x = mod((p.u - yawDeg / 360) * P, P) - P * 0.35;
        if (x < -W * 0.4 || x > W * 1.4) continue;
        drawPalm(ctx, x, baseY, hBase * p.h, p.lean, p.fronds, p.seed, tint('#1f5a40', ti, 0.86 * p.tone), tint('#173f30', ti, 0.9), G.t * 0.5 + i);
      }
      // 활엽수 덩어리
      for (let i = 0; i < S.broadMid.length; i++) {
        const b = S.broadMid[i];
        const x = mod((b.u - yawDeg / 360) * P * 1.07 + i * 37, P) - P * 0.35;
        if (x < -W * 0.4 || x > W * 1.4) continue;
        const r = hBase * 0.62 * b.s;
        ctx.fillStyle = tint('#1c5539', ti, 0.9 * b.tone);
        blob(ctx, x, baseY - r * 0.7, r * 1.15, r * 0.85, b.seed, 0.16, G.t * 0.3); ctx.fill();
        blob(ctx, x + r * 0.7, baseY - r * 0.4, r * 0.8, r * 0.6, b.seed + 3, 0.16, G.t * 0.3); ctx.fill();
      }
    }
    // 중간 팜 라인 (더 크고 진함)
    {
      const P = W * 4.2, k = P / 360;
      const baseY = horizonY + H * 0.065, hBase = H * 0.2;
      for (let i = 0; i < S.palmsMid.length; i++) {
        const p = S.palmsMid[i];
        const x = mod((p.u - yawDeg / 360) * P, P) - P * 0.3;
        if (x < -W * 0.5 || x > W * 1.5) continue;
        // 줄기 그림자
        ctx.save();
        drawPalm(ctx, x, baseY, hBase * p.h, p.lean, p.fronds, p.seed, tint('#17492f', ti, 0.95 * p.tone), tint('#122f24', ti, 0.98), G.t * 0.7 + i * 1.7);
        ctx.restore();
      }
    }
  }

  // 시선 끝(좌우 가장자리)의 거대한 고대 나무줄기 + 늘어진 덩굴 (근경 프레임)
  function drawJungleFrame(ctx, W, H, ti, G, horizonY) {
    const S = ensureScene(), yawDeg = G.cam.yaw / DEG, cam = G.cam;
    // 거대 줄기 (가까운 패럴랙스 띠)
    {
      const P = W * 5.2;
      for (let i = 0; i < S.trunks.length; i++) {
        const tr = S.trunks[i];
        const x = mod((tr.u - yawDeg / 360) * P, P) - P * 0.25;
        if (x < -W * 0.25 || x > W * 1.25) continue;
        const w = tr.w * W * 1.1;
        const topY = -H * 0.05, botY = horizonY + H * 0.11;
        ctx.fillStyle = tint('#3b2c1d', ti, 0.97);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.5 + tr.lean * W * 0.1, topY);
        ctx.quadraticCurveTo(x - w * 0.42, (topY + botY) / 2, x - w * 0.72, botY);
        ctx.lineTo(x + w * 0.72, botY);
        ctx.quadraticCurveTo(x + w * 0.42, (topY + botY) / 2, x + w * 0.5 + tr.lean * W * 0.1, topY);
        ctx.closePath(); ctx.fill();
        // 나무껍질 하이라이트/이끼
        ctx.strokeStyle = tint('#57432b', ti, 0.8); ctx.lineWidth = Math.max(1.5, w * 0.06);
        ctx.beginPath(); ctx.moveTo(x - w * 0.18, topY); ctx.quadraticCurveTo(x - w * 0.12, (topY + botY) / 2, x - w * 0.3, botY); ctx.stroke();
        ctx.fillStyle = tint('#2f5a34', ti, 0.5);
        ell(ctx, x + w * 0.25, botY - H * 0.04, w * 0.28, H * 0.045); ctx.fill();
        // 덩굴
        ctx.strokeStyle = tint('#2a5a34', ti, 0.92); ctx.lineWidth = Math.max(1.4, w * 0.05); ctx.lineCap = 'round';
        for (let v = 0; v < 3; v++) {
          const vx = x + (v - 1) * w * 0.4 + Math.sin(G.t * 0.5 + i + v) * 5;
          const vl = H * (0.16 + 0.12 * ((i + v) % 3));
          ctx.beginPath(); ctx.moveTo(vx, topY + H * 0.05);
          ctx.quadraticCurveTo(vx + 14 * Math.sin(G.t * 0.6 + v + i), topY + vl * 0.5, vx + 6, topY + vl + H * 0.06);
          ctx.stroke();
          ctx.fillStyle = tint('#3f8a4a', ti, 0.85);
          for (let l = 0; l < 3; l++) ell(ctx, vx + 4 + (l % 2 ? 7 : -7), topY + H * 0.1 + l * vl * 0.28, 8, 4, l % 2 ? 0.5 : -0.5), ctx.fill();
        }
      }
    }
    // 위쪽에 드리운 잎 그늘 (근경 프레임)
    const leafCol = tint('#0f3a26', ti, 0.94), leafCol2 = tint('#154a30', ti, 0.9);
    const sway = Math.sin(G.t * 0.35) * W * 0.012 + (cam.yaw / DEG) * -0.55;
    const sway2 = -sway * 1.25;
    // 왼쪽 위
    ctx.fillStyle = leafCol;
    blob(ctx, -W * 0.04 + sway, -H * 0.02, W * 0.44, H * 0.14, 1.2, 0.24, G.t * 0.4); ctx.fill();
    ctx.fillStyle = leafCol2;
    blob(ctx, W * 0.14 + sway, -H * 0.04, W * 0.26, H * 0.09, 3.1, 0.26, G.t * 0.4 + 1); ctx.fill();
    // 오른쪽 위
    ctx.fillStyle = leafCol;
    blob(ctx, W * 1.04 + sway2, -H * 0.02, W * 0.44, H * 0.14, 5.3, 0.24, G.t * 0.4 + 2); ctx.fill();
    ctx.fillStyle = leafCol2;
    blob(ctx, W * 0.86 + sway2, -H * 0.04, W * 0.26, H * 0.09, 2.2, 0.26, G.t * 0.4 + 3); ctx.fill();
    // 늘어진 덩굴 (상단)
    {
      const P = W * 3.6;
      for (let i = 0; i < S.vines.length; i++) {
        const v = S.vines[i];
        const x = mod((v.u - yawDeg / 360) * P, P) - P * 0.2;
        if (x < -W * 0.2 || x > W * 1.2) continue;
        const len = v.len * H, sw = Math.sin(G.t * v.sway + v.ph) * 10;
        ctx.strokeStyle = tint('#1c5232', ti, 0.9); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, -4);
        ctx.quadraticCurveTo(x + sw * 0.4, len * 0.55, x + sw, len);
        ctx.stroke();
        ctx.fillStyle = tint('#2f7a46', ti, 0.92);
        for (let l = 0; l < v.leaves; l++) {
          const k = (l + 0.6) / (v.leaves + 0.4);
          const ly = len * k, lx = x + sw * k * k;
          ell(ctx, lx + (l % 2 ? 8 : -8), ly, 9, 4.4, l % 2 ? 0.6 : -0.6); ctx.fill();
        }
      }
    }
    // 화면 좌우 하단 잎 (근경)
    const baseLeaf = tint('#0d3322', ti, 0.95), hiLeaf = tint('#1d6038', ti, 0.9);
    const lens = [-0.32, 0.32]; // yawDeg 기준 대략적 좌우 기준 오프셋
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      const x0 = side < 0 ? -W * 0.08 : W * 1.08;
      const x = x0 + sway2 * 0.6 * side * -1 * 0 + Math.sin(G.t * 0.4 + s) * 4 - (cam.yaw / DEG) * 0.4;
      const y = H * 0.93;
      ctx.fillStyle = baseLeaf;
      for (let i = 0; i < 4; i++) {
        const a = (side < 0 ? -0.9 : Math.PI + 0.9) + (side < 0 ? 1 : -1) * (i * 0.34 + 0.2);
        const L = W * (0.3 - i * 0.035), Wd = W * (0.06 + i * 0.004);
        const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L * 0.52 + i * 8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * L * 0.5 - Math.sin(a) * Wd * 2.2, y + Math.sin(a) * L * 0.26 + 6, ex, ey);
        ctx.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + Math.sin(a) * Wd * 1.2, y + Math.sin(a) * L * 0.3 + 6, x, y + 12);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = hiLeaf; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + side * -W * 0.12, y - H * 0.045, x + side * -W * 0.22, y - H * 0.055); ctx.stroke();
    }
  }

  /* ---------------------------- 파티클 ---------------------------- */
  function drawAtmosphere(ctx, W, H, ti, G, horizonY) {
    const S = ensureScene(), yawDeg = G.cam.yaw / DEG;
    // 포자 / 먼지
    const sporeCol = ti.night > 0.5 ? 'rgba(190,230,255,' : 'rgba(255,244,190,';
    for (let i = 0; i < S.spores.length; i++) {
      const p = S.spores[i];
      const x = mod((p.u - yawDeg / 360) * W * 1.8 + Math.sin(G.t * p.sp + p.ph) * 26, W * 1.4) - W * 0.2;
      const y = (p.v - 0.16 * Math.sin(G.t * p.sp * 0.7 + p.ph)) * H;
      const a = (0.14 + 0.2 * (1 - p.z)) * (0.4 + 0.6 * ti.light + ti.night * 0.3);
      ctx.fillStyle = sporeCol + a.toFixed(3) + ')';
      circle(ctx, x, y, p.size * p.z); ctx.fill();
    }
    // 반딧불 (밤)
    if (ti.night > 0.35) {
      for (let i = 0; i < S.fireflies.length; i++) {
        const f = S.fireflies[i];
        const bl = Math.sin(G.t * f.sp * 2.4 + f.ph);
        if (bl < 0.05) continue;
        const x = mod((f.u - yawDeg / 360) * W * 1.5 + Math.sin(G.t * f.sp + f.ph) * 30, W * 1.3) - W * 0.15;
        const y = (f.v + 0.04 * Math.cos(G.t * f.sp * 0.8 + f.ph)) * H;
        const a = ti.night * bl;
        const gr = ctx.createRadialGradient(x, y, 0, x, y, f.r * 6);
        gr.addColorStop(0, 'rgba(210,255,120,' + (a * 0.85).toFixed(3) + ')');
        gr.addColorStop(0.3, 'rgba(180,255,90,' + (a * 0.35).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(150,255,80,0)');
        ctx.fillStyle = gr; ctx.fillRect(x - f.r * 6, y - f.r * 6, f.r * 12, f.r * 12);
        ctx.fillStyle = 'rgba(245,255,190,' + a.toFixed(3) + ')';
        circle(ctx, x, y, f.r); ctx.fill();
      }
    }
    // 비 (G.rain 0..1)
    if (G.rain > 0.02) {
      const n = 70;
      ctx.strokeStyle = 'rgba(190,225,255,' + (0.28 * G.rain).toFixed(3) + ')';
      ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const u = fract(i * 0.6180339 + 0.13);
        const ph = fract(G.t * (1.4 + (i % 5) * 0.22) + u * 7.3);
        const x = u * W * 1.3 - W * 0.15 + ph * W * 0.08;
        const y = ph * H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - W * 0.012, y + H * 0.055); ctx.stroke();
      }
      // 빗줄기 안개
      ctx.fillStyle = 'rgba(120,150,170,' + (0.09 * G.rain).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* ---------------------------- 지면 오브젝트 ---------------------------- */
  function drawTree(ctx, t, W, H, ti, G, horizonY) {
    const pj = project(t.bearing, t.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const s = pj.s;
    if (pj.sx < -W * 0.6 || pj.sx > W * 1.6) return;
    const x = pj.sx, gy = pj.gy;
    const hM = t.size || 4.2;
    const stump = t.hp <= 0;
    const sway = Math.sin(G.t * 0.8 + t.phase) * 0.025 + (t.shake || 0) * Math.sin(G.t * 40) * 0.08;
    // 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ell(ctx, x, gy, s * 1.6, s * 0.42); ctx.fill();
    if (stump) {
      // 그루터기
      ctx.fillStyle = tint('#4a3623', ti);
      ctx.beginPath(); ctx.moveTo(x - s * 0.3, gy); ctx.lineTo(x - s * 0.24, gy - s * 0.5);
      ctx.lineTo(x + s * 0.24, gy - s * 0.5); ctx.lineTo(x + s * 0.3, gy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = tint('#c9a06a', ti);
      ell(ctx, x, gy - s * 0.5, s * 0.24, s * 0.09); ctx.fill();
      ctx.strokeStyle = tint('#8b6a44', ti); ctx.lineWidth = Math.max(1, s * 0.02);
      ell(ctx, x, gy - s * 0.5, s * 0.12, s * 0.045); ctx.stroke();
      return;
    }
    const trW = s * 0.26;
    const trunkH = s * hM * 0.62;
    ctx.save();
    ctx.translate(x, gy);
    ctx.rotate(sway);
    // 줄기
    const tg = ctx.createLinearGradient(-trW, 0, trW, 0);
    tg.addColorStop(0, tint('#3a2a1c', ti)); tg.addColorStop(0.5, tint('#5a4229', ti)); tg.addColorStop(1, tint('#2e2116', ti));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-trW * 1.15, 0);
    ctx.quadraticCurveTo(-trW * 0.75, -trunkH * 0.5, -trW * 0.6, -trunkH);
    ctx.lineTo(trW * 0.6, -trunkH);
    ctx.quadraticCurveTo(trW * 0.75, -trunkH * 0.5, trW * 1.15, 0);
    ctx.closePath(); ctx.fill();
    // 나무 뿌리
    ctx.fillStyle = tint('#3a2a1c', ti);
    ell(ctx, -trW * 0.8, 0, trW * 0.7, trW * 0.3); ctx.fill();
    ell(ctx, trW * 0.8, 0, trW * 0.7, trW * 0.3); ctx.fill();
    // 수관
    const cy = -trunkH - s * 0.4;
    const CR = s * (0.85 + 0.25 * Math.sin(t.phase * 3));
    const leafCols = [tint('#1f6a3c', ti), tint('#2a8048', ti), tint('#185530', ti)];
    ctx.fillStyle = leafCols[2];
    blob(ctx, -CR * 0.75, cy + CR * 0.25, CR * 0.8, CR * 0.62, t.phase, 0.2, G.t * 0.5); ctx.fill();
    blob(ctx, CR * 0.8, cy + CR * 0.2, CR * 0.85, CR * 0.6, t.phase + 2, 0.2, G.t * 0.5); ctx.fill();
    ctx.fillStyle = leafCols[0];
    blob(ctx, 0, cy - CR * 0.15, CR * 1.0, CR * 0.8, t.phase + 4, 0.22, G.t * 0.5); ctx.fill();
    ctx.fillStyle = leafCols[1];
    blob(ctx, -CR * 0.25, cy - CR * 0.4, CR * 0.55, CR * 0.45, t.phase + 6, 0.22, G.t * 0.5 + 1); ctx.fill();
    // 열매 (베리나무인 경우)
    if (t.kind === 'berrytree') {
      ctx.fillStyle = '#ff6b8a';
      for (let i = 0; i < 6; i++) {
        const a = t.phase + i * 1.9;
        circle(ctx, Math.cos(a) * CR * 0.62, cy + Math.sin(a) * CR * 0.42, Math.max(1.5, s * 0.045)); ctx.fill();
      }
    }
    ctx.restore();
    // 도끼질 진행 표시
    if (t.hp < t.maxHp) {
      const w = s * 0.9, bx = x - w / 2, by = gy - s * hM - s * 0.25;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx, by, w, 5);
      ctx.fillStyle = '#ffc65c'; ctx.fillRect(bx, by, w * (t.hp / t.maxHp), 5);
    }
  }

  function drawBush(ctx, b, W, H, ti, G, horizonY) {
    const pj = project(b.bearing, b.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const s = pj.s, x = pj.sx, gy = pj.gy;
    if (x < -W * 0.4 || x > W * 1.4) return;
    const w = (b.kind === 'fern' ? 1.05 : 1.15) * s, h = (b.kind === 'fern' ? 0.75 : 0.95) * s;
    ctx.fillStyle = 'rgba(0,0,0,0.24)'; ell(ctx, x, gy, w * 0.9, h * 0.22); ctx.fill();
    const c1 = tint(b.kind === 'fern' ? '#2f7a42' : '#23633a', ti), c2 = tint(b.kind === 'fern' ? '#46a35a' : '#348a4a', ti);
    ctx.fillStyle = c1;
    blob(ctx, x - w * 0.35, gy - h * 0.42, w * 0.55, h * 0.5, b.phase, 0.18, G.t * 0.8); ctx.fill();
    blob(ctx, x + w * 0.38, gy - h * 0.4, w * 0.55, h * 0.48, b.phase + 2, 0.18, G.t * 0.8 + 1); ctx.fill();
    ctx.fillStyle = c2;
    blob(ctx, x, gy - h * 0.62, w * 0.62, h * 0.58, b.phase + 4, 0.2, G.t * 0.8 + 2); ctx.fill();
    if (b.kind === 'fern') {
      ctx.strokeStyle = c2; ctx.lineWidth = Math.max(1.5, s * 0.03); ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.9 + i * Math.PI * 0.2 + Math.sin(G.t + b.phase) * 0.05;
        ctx.beginPath(); ctx.moveTo(x, gy - h * 0.3);
        ctx.quadraticCurveTo(x + Math.cos(a) * w * 0.5, gy - h * 0.3 - h * 0.6, x + Math.cos(a) * w * 0.95, gy - h * 0.3 + Math.sin(a) * h * 0.7);
        ctx.stroke();
      }
    } else if (b.ready) {
      ctx.fillStyle = '#ff7a99';
      for (let i = 0; i < 5; i++) {
        const a = b.phase + i * 1.3;
        circle(ctx, x + Math.cos(a) * w * 0.5, gy - h * 0.55 + Math.sin(a * 1.3) * h * 0.28, Math.max(1.8, s * 0.055)); ctx.fill();
      }
    }
    // 채집 가능 표시
    if (b.ready && G._labels) {
      G._labels.push({ x: x, y: gy - h - 8, text: b.kind === 'fern' ? '🌿' : '🫐', size: 15 });
    }
  }

  function drawCrate(ctx, c, W, H, ti, G, horizonY) {
    const pj = project(c.bearing, c.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const s = pj.s, x = pj.sx, gy = pj.gy;
    if (x < -W * 0.3 || x > W * 1.3) return;
    const bob = Math.sin(G.t * 2.4 + c.phase) * s * 0.04;
    // 빛 기둥
    const lg = ctx.createLinearGradient(0, gy - s * 3, 0, gy);
    lg.addColorStop(0, 'rgba(255,220,120,0)'); lg.addColorStop(1, 'rgba(255,215,110,0.35)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.moveTo(x - s * 0.2, gy - s * 3); ctx.lineTo(x + s * 0.2, gy - s * 3); ctx.lineTo(x + s * 0.6, gy); ctx.lineTo(x - s * 0.6, gy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ell(ctx, x, gy, s * 0.62, s * 0.2); ctx.fill();
    const bw = s * 0.72, bh = s * 0.56, by = gy - bh - bob;
    ctx.fillStyle = tint('#8a5a2c', ti); ctx.fillRect(x - bw / 2, by, bw, bh);
    ctx.fillStyle = tint('#6b421e', ti); ctx.fillRect(x - bw / 2, by, bw, bh * 0.16); ctx.fillRect(x - bw / 2, by + bh * 0.84, bw, bh * 0.16);
    ctx.strokeStyle = tint('#e0b064', ti); ctx.lineWidth = Math.max(1.5, s * 0.035);
    ctx.strokeRect(x - bw / 2, by, bw, bh);
    ctx.beginPath(); ctx.moveTo(x - bw / 2, by); ctx.lineTo(x + bw / 2, by + bh); ctx.moveTo(x + bw / 2, by); ctx.lineTo(x - bw / 2, by + bh); ctx.stroke();
    // 반짝임
    const sp = 0.5 + 0.5 * Math.sin(G.t * 5 + c.phase);
    ctx.fillStyle = 'rgba(255,240,170,' + (0.5 + 0.5 * sp).toFixed(3) + ')';
    circle(ctx, x + bw * 0.28, by - s * 0.06, s * 0.06 * (0.7 + sp * 0.5)); ctx.fill();
    if (G._labels) G._labels.push({ x: x, y: by - s * 0.35, text: '✨ 보급 상자', color: '#ffe39a', size: 11 });
  }

  function drawFire(ctx, G, W, H, ti, horizonY) {
    const f = G.fire;
    const pj = project(f.bearing, f.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const s = pj.s, x = pj.sx, gy = pj.gy;
    if (x < -W * 0.3 || x > W * 1.3) return;
    // 돌 테두리
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ell(ctx, x, gy, s * 0.85, s * 0.28); ctx.fill();
    ctx.fillStyle = tint('#5a5a52', ti);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      ell(ctx, x + Math.cos(a) * s * 0.62, gy + Math.sin(a) * s * 0.18, s * 0.16, s * 0.11); ctx.fill();
    }
    // 장작
    ctx.strokeStyle = tint('#4a3220', ti); ctx.lineWidth = s * 0.11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - s * 0.32, gy); ctx.lineTo(x + s * 0.1, gy - s * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + s * 0.32, gy); ctx.lineTo(x - s * 0.1, gy - s * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - s * 0.05, gy + s * 0.06); ctx.lineTo(x + s * 0.06, gy - s * 0.22); ctx.stroke();

    const lit = f.lit && f.fuel > 0;
    if (lit) {
      const flick = 0.86 + 0.14 * Math.sin(G.t * 13) + 0.06 * Math.sin(G.t * 23.7);
      // 빛 번짐
      const rad = s * 3.6 * flick;
      const gr = ctx.createRadialGradient(x, gy - s * 0.4, 0, x, gy - s * 0.4, rad);
      gr.addColorStop(0, 'rgba(255,180,80,0.5)');
      gr.addColorStop(0.35, 'rgba(255,130,50,0.2)');
      gr.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = gr; ctx.fillRect(x - rad, gy - s * 0.4 - rad, rad * 2, rad * 2);
      ctx.restore();
      // 불꽃 3겹
      const fh = s * 1.05 * flick;
      const fw = s * 0.42;
      const pts = (k, sway) => {
        ctx.beginPath();
        ctx.moveTo(x - fw * k, gy - s * 0.1);
        ctx.bezierCurveTo(x - fw * k * 1.2, gy - s * 0.1 - fh * 0.4 * k, x - fw * 0.3 * k + sway, gy - s * 0.1 - fh * 0.7 * k, x + sway * 1.4, gy - s * 0.1 - fh * k);
        ctx.bezierCurveTo(x + fw * 0.4 * k + sway, gy - s * 0.1 - fh * 0.65 * k, x + fw * k * 1.2, gy - s * 0.1 - fh * 0.36 * k, x + fw * k, gy - s * 0.1);
        ctx.closePath();
      };
      ctx.fillStyle = 'rgba(255,90,30,0.92)'; pts(1.0, Math.sin(G.t * 9) * s * 0.07); ctx.fill();
      ctx.fillStyle = 'rgba(255,160,40,0.95)'; pts(0.7, Math.sin(G.t * 11 + 1) * s * 0.05); ctx.fill();
      ctx.fillStyle = 'rgba(255,236,150,0.95)'; pts(0.42, Math.sin(G.t * 14 + 2) * s * 0.03); ctx.fill();
      // 불티
      for (let i = 0; i < 7; i++) {
        const ph = fract(G.t * (0.55 + i * 0.07) + i * 0.37);
        const ex = x + Math.sin(ph * 9 + i * 2 + G.t) * s * 0.5 * ph;
        const ey = gy - s * 0.5 - ph * s * 2.2;
        ctx.fillStyle = 'rgba(255,' + (150 + (i * 13) % 80) + ',60,' + (1 - ph).toFixed(3) + ')';
        circle(ctx, ex, ey, Math.max(1, s * 0.035 * (1 - ph * 0.5))); ctx.fill();
      }
    } else {
      // 꺼진 모닥불: 연기 한 줄기
      ctx.strokeStyle = 'rgba(160,170,170,0.28)'; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, gy - s * 0.15);
      ctx.quadraticCurveTo(x + Math.sin(G.t * 1.2) * s * 0.25, gy - s * 0.7, x + Math.sin(G.t * 0.9 + 1) * s * 0.4, gy - s * 1.2);
      ctx.stroke();
      if (G._labels) G._labels.push({ x: x, y: gy - s * 1.3, text: '🔥 라이터로 점화', color: 'rgba(255,210,150,0.85)', size: 11 });
    }
  }

  function drawFence(ctx, G, W, H, ti, horizonY) {
    const f = G.fence;
    if (f.level <= 0) return;
    const cam = G.cam;
    const pts = [];
    for (let b = -46; b <= 46; b += 5.75) {
      // 캠프 원점(0,0) 둘레 반지름 6.9m 호 — 월드에 고정되어 있어 걸어가면 가까워지고 멀어진다
      const wx = Math.sin(b * DEG) * 6.9, wz = Math.cos(b * DEG) * 6.9;
      const rl = relPolar(cam, wx, wz);
      const pj = project(rl.bearing, rl.r, cam, W, H, horizonY);
      pts.push(pj ? { b: b, sx: pj.sx, gy: pj.gy, s: pj.s } : null);
    }
    const dmg = 1 - clamp(f.hp / f.maxHp, 0, 1);
    // 레일 (뒤→앞 순서로 그리면 자연스러움): 먼 쪽(양 끝)부터 중앙으로
    const order = [];
    for (let i = 0; i < pts.length; i++) order.push(i);
    order.sort((a, b) => (pts[b] ? Math.abs(pts[b].b) : 999) - (pts[a] ? Math.abs(pts[a].b) : 999));
    // 가로 레일
    const rails = [0.34, 0.72];
    for (let r = 0; r < rails.length; r++) {
      for (let i = 0; i < pts.length - 1; i++) {
        const A = pts[i], B = pts[i + 1];
        if (!A || !B) continue;
        const idx = i;
        // 파손된 구간 건너뛰기 (dmg 높을 때)
        if (dmg > 0.35 && fract(idx * 0.37 + r * 0.5) < (dmg - 0.3) * 0.9) continue;
        const hA = (f.level >= 2 ? 1.25 : 1.0), hB = hA;
        ctx.strokeStyle = tint('#6b4a28', ti); ctx.lineWidth = Math.max(2, A.s * 0.09); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(A.sx, A.gy - hA * rails[r] * A.s); ctx.lineTo(B.sx, B.gy - hB * rails[r] * B.s); ctx.stroke();
      }
    }
    // 기둥
    for (let i = 0; i < pts.length; i++) {
      const P = pts[i];
      if (!P) continue;
      if (dmg > 0.3 && fract(i * 0.47) < (dmg - 0.25) * 0.8) continue;
      const hM = (f.level >= 2 ? 1.35 : 1.1) * P.s;
      const lean = (dmg > 0.5 ? Math.sin(i * 2.3) * 0.08 : 0) * hM;
      ctx.strokeStyle = tint('#7a5630', ti); ctx.lineWidth = Math.max(2.5, P.s * 0.13); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(P.sx, P.gy); ctx.lineTo(P.sx + lean, P.gy - hM); ctx.stroke();
      if (f.level >= 2) {
        // 뾰족 말뚝
        ctx.fillStyle = tint('#c9a66a', ti);
        ctx.beginPath(); ctx.moveTo(P.sx + lean - P.s * 0.09, P.gy - hM); ctx.lineTo(P.sx + lean, P.gy - hM - P.s * 0.22); ctx.lineTo(P.sx + lean + P.s * 0.09, P.gy - hM); ctx.closePath(); ctx.fill();
      }
      if (f.level >= 3 && i % 2 === 0) {
        // 깃발
        ctx.fillStyle = tint('#e5584a', ti);
        ctx.beginPath(); ctx.moveTo(P.sx + lean, P.gy - hM - P.s * 0.22); ctx.lineTo(P.sx + lean + P.s * 0.42 + Math.sin(G.t * 4 + i) * P.s * 0.05, P.gy - hM - P.s * 0.12); ctx.lineTo(P.sx + lean, P.gy - hM + P.s * 0.02); ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawEggNest(ctx, G, W, H, ti, horizonY) {
    const e = G.tools.eggPlaced;
    if (!e) return;
    const pj = project(e.bearing, e.r, G.cam, W, H, horizonY);
    if (!pj) return;
    const s = pj.s, x = pj.sx, gy = pj.gy;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x, gy, s * 0.62, s * 0.2); ctx.fill();
    ctx.fillStyle = tint('#8a6b34', ti);
    blob(ctx, x, gy - s * 0.08, s * 0.58, s * 0.2, 2.2, 0.2, 0); ctx.fill();
    ctx.strokeStyle = tint('#c9a45c', ti); ctx.lineWidth = Math.max(1.5, s * 0.04);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * s * 0.55, gy - s * 0.08 + Math.sin(a) * s * 0.04);
      ctx.lineTo(x + Math.cos(a) * s * 0.72, gy - s * 0.08 + Math.sin(a) * s * 0.2 - s * 0.12); ctx.stroke();
    }
    const wob = Math.sin(G.t * (6 + e.progress * 14)) * (e.progress > 0.3 ? 0.04 : 0.01);
    ctx.save(); ctx.translate(x, gy - s * 0.26); ctx.rotate(wob);
    ctx.fillStyle = tint('#efe3c4', ti);
    ell(ctx, 0, 0, s * 0.26, s * 0.36); ctx.fill();
    ctx.fillStyle = tint('#c9a66a', ti, 0.7);
    for (let i = 0; i < 4; i++) { circle(ctx, -s * 0.1 + (i % 2) * s * 0.2, -s * 0.12 + i * s * 0.09, s * 0.045); ctx.fill(); }
    ctx.restore();
    // 부화 링
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, gy - s * 0.7, s * 0.3, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffc65c';
    ctx.beginPath(); ctx.arc(x, gy - s * 0.7, s * 0.3, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(e.progress, 0, 1)); ctx.stroke();
    if (G._labels) G._labels.push({ x: x, y: gy - s * 1.15, text: '🥚 ' + e.name + ' 부화 ' + Math.round(e.progress * 100) + '%', color: '#ffe6a8', size: 11 });
  }

  /* ---------------------------- 거대 나무 캠프 아치 게이트 ---------------------------- */
  function drawGate(ctx, G, W, H, ti, horizonY) {
    const gt = G.gate;
    if (!gt) return;
    const cam = G.cam;
    // 게이트 중심이 카메라 뒤쪽이면 그리지 않는다
    const fwdRaw = (gt.wx - (cam.px || 0)) * Math.sin(cam.yaw || 0) + (gt.wz - (cam.pz || 0)) * Math.cos(cam.yaw || 0);
    if (fwdRaw < -1.5) return;
    const center = projectWorldClamped(cam, gt.wx, gt.wz, W, H, horizonY, 1.2);
    if (!center || center.fwd > 50) return;
    const pL = projectWorldClamped(cam, gt.wx - 2.9, gt.wz, W, H, horizonY, 1.0);
    const pR = projectWorldClamped(cam, gt.wx + 2.9, gt.wz, W, H, horizonY, 1.0);
    if (center.sx < -W * 1.2 || center.sx > W * 2.2) return;
    if (G._diag) G._diag.gate = 1;
    const sC = center.s, sL = pL.s, sR = pR.s;
    const Ht = 8.4;              // 기둥 높이(m)
    const topL = pL.gy - Ht * sL, topR = pR.gy - Ht * sR;
    const apexX = (pL.sx + pR.sx) / 2, apexY = Math.min(topL, topR) - 1.25 * sC;
    const flick = 0.85 + 0.15 * Math.sin(G.t * 12.5) + 0.06 * Math.sin(G.t * 23);

    // 게이트 너머 안개 빛 (신비로운 배경)
    const glowR = 7.5 * sC;
    const gg = ctx.createRadialGradient(center.sx, topL - 0.5 * sC, 0, center.sx, topL - 0.5 * sC, glowR);
    gg.addColorStop(0, 'rgba(190,255,220,' + (0.14 + ti.night * 0.1).toFixed(3) + ')');
    gg.addColorStop(0.55, 'rgba(120,210,180,0.06)');
    gg.addColorStop(1, 'rgba(80,160,140,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(center.sx - glowR, topL - 0.5 * sC - glowR, glowR * 2, glowR * 2);

    // ---- 기둥 그리기 ----
    const drawPost = function (p, s, inner) {
      const w = 1.25 * s, h = Ht * s;
      const x = p.sx, gy = p.gy;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ell(ctx, x, gy, w * 1.1, w * 0.32, 0); ctx.fill();
      const tg = ctx.createLinearGradient(x - w * 0.8, 0, x + w * 0.8, 0);
      tg.addColorStop(0, tint('#241a12', ti));
      tg.addColorStop(0.35, tint('#5a4026', ti));
      tg.addColorStop(0.62, tint('#6d5030', ti));
      tg.addColorStop(1, tint('#281c13', ti));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.82, gy);
      ctx.quadraticCurveTo(x - w * 0.56, gy - h * 0.5, x - w * 0.44 + (inner ? w * 0.06 : -w * 0.06), gy - h);
      ctx.lineTo(x + w * 0.44 + (inner ? w * 0.06 : -w * 0.06), gy - h);
      ctx.quadraticCurveTo(x + w * 0.56, gy - h * 0.5, x + w * 0.82, gy);
      ctx.closePath(); ctx.fill();
      // 나이테/껍질 결
      ctx.strokeStyle = rgbaFrom(tintRgb('#3a2a1a', ti), 0.55); ctx.lineWidth = Math.max(1, s * 0.06); ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const k = 0.12 + i * 0.22;
        ctx.beginPath();
        ctx.moveTo(x - w * 0.3 + Math.sin(i * 2.1) * w * 0.1, gy - h * k);
        ctx.quadraticCurveTo(x - w * 0.05, gy - h * (k + 0.08), x + w * 0.24, gy - h * (k + 0.14));
        ctx.stroke();
      }
      // 이끼 + 뿌리
      ctx.fillStyle = rgbaFrom(tintRgb('#2f6a3c', ti), 0.7);
      ell(ctx, x - w * 0.28, gy - h * 0.08, w * 0.34, h * 0.05, 0); ctx.fill();
      ell(ctx, x + w * 0.22, gy - h * 0.2, w * 0.2, h * 0.035, 0); ctx.fill();
      ctx.fillStyle = tint('#3a2a1c', ti);
      ell(ctx, x - w * 0.62, gy, w * 0.5, w * 0.22, 0); ctx.fill();
      ell(ctx, x + w * 0.62, gy, w * 0.5, w * 0.22, 0); ctx.fill();
      // 횃불 (기둥 안쪽, 3.3m 높이)
      const tx = x + (inner ? -w * 0.42 : w * 0.42), ty = gy - 3.3 * s;
      ctx.fillStyle = tint('#3a2a1a', ti);
      ctx.fillRect(tx - 0.12 * s, ty, 0.24 * s, 0.34 * s);
      const fr = 0.75 * s * flick;
      const fg = ctx.createRadialGradient(tx, ty - 0.1 * s, 0, tx, ty - 0.1 * s, fr * 1.5);
      fg.addColorStop(0, 'rgba(255,190,90,0.55)'); fg.addColorStop(0.45, 'rgba(255,130,50,0.2)'); fg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = fg; ctx.fillRect(tx - fr * 1.6, ty - 0.1 * s - fr * 1.6, fr * 3.2, fr * 3.2);
      ctx.fillStyle = 'rgba(255,110,40,0.95)';
      ctx.beginPath(); ctx.moveTo(tx - 0.11 * s, ty - 0.02 * s);
      ctx.quadraticCurveTo(tx - 0.1 * s, ty - 0.34 * s * flick, tx + Math.sin(G.t * 10) * 0.04 * s, ty - 0.55 * s * flick);
      ctx.quadraticCurveTo(tx + 0.12 * s, ty - 0.3 * s * flick, tx + 0.11 * s, ty - 0.02 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,225,130,0.95)';
      ctx.beginPath(); ctx.moveTo(tx - 0.055 * s, ty - 0.03 * s);
      ctx.quadraticCurveTo(tx - 0.04 * s, ty - 0.24 * s, tx + Math.sin(G.t * 11 + 1) * 0.02 * s, ty - 0.36 * s * flick);
      ctx.quadraticCurveTo(tx + 0.06 * s, ty - 0.2 * s, tx + 0.055 * s, ty - 0.03 * s); ctx.closePath(); ctx.fill();
    };
    // 뒤 기둥(먼 쪽)부터 그린다
    if (sL < sR) { drawPost(pR, sR, false); drawPost(pL, sL, true); }
    else { drawPost(pL, sL, false); drawPost(pR, sR, true); }

    // ---- 아치 상인방(굵은 나무 다리) ----
    const bw = 0.82 * sC;
    ctx.lineCap = 'round';
    ctx.strokeStyle = tint('#2e2116', ti); ctx.lineWidth = bw * 1.12;
    ctx.beginPath(); ctx.moveTo(pL.sx, topL + 0.1 * sL); ctx.quadraticCurveTo(apexX, apexY, pR.sx, topR + 0.1 * sR); ctx.stroke();
    ctx.strokeStyle = tint('#5d4227', ti); ctx.lineWidth = bw * 0.9;
    ctx.beginPath(); ctx.moveTo(pL.sx, topL + 0.06 * sL); ctx.quadraticCurveTo(apexX, apexY - 0.03 * sC, pR.sx, topR + 0.06 * sR); ctx.stroke();
    ctx.strokeStyle = rgbaFrom(tintRgb('#8a6a42', ti), 0.55); ctx.lineWidth = Math.max(1.5, bw * 0.14);
    ctx.beginPath(); ctx.moveTo(pL.sx + 0.2 * sL, topL - 0.22 * sL); ctx.quadraticCurveTo(apexX, apexY - 0.26 * sC, pR.sx - 0.2 * sR, topR - 0.22 * sR); ctx.stroke();
    // 덩굴 밧줄 (기둥과 상인방 연결)
    ctx.strokeStyle = tint('#c9a45c', ti); ctx.lineWidth = Math.max(1.5, 0.09 * sC);
    for (let i = 0; i < 4; i++) {
      const k = i / 3;
      const bx = pL.sx + (pR.sx - pL.sx) * (0.12 + k * 0.76);
      const by = topL + (topR - topL) * (0.12 + k * 0.76) - 0.35 * sC;
      ell(ctx, bx, by, 0.16 * sC, 0.1 * sC, 0.2); ctx.fill();
    }

    // ---- 걸려 있는 캠프 간판 ----
    const signW = 4.0 * sC, signH = 1.0 * sC;
    const sx0 = apexX, sy0 = apexY + 1.15 * sC;
    ctx.strokeStyle = tint('#c9a45c', ti); ctx.lineWidth = Math.max(1.5, 0.07 * sC);
    ctx.beginPath(); ctx.moveTo(sx0 - signW * 0.34, sy0 - signH * 0.5);
    ctx.lineTo(sx0 - signW * 0.34, sy0 - signH * 0.5 - 0.55 * sC - 0.25 * sC); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx0 + signW * 0.34, sy0 - signH * 0.5);
    ctx.lineTo(sx0 + signW * 0.34, sy0 - signH * 0.5 - 0.55 * sC - 0.2 * sC); ctx.stroke();
    const sg = ctx.createLinearGradient(0, sy0 - signH * 0.5, 0, sy0 + signH * 0.5);
    sg.addColorStop(0, tint('#9a6b3a', ti)); sg.addColorStop(1, tint('#5f3f22', ti));
    ctx.fillStyle = sg;
    roundRectPath(ctx, sx0 - signW / 2, sy0 - signH / 2, signW, signH, signH * 0.22); ctx.fill();
    ctx.strokeStyle = tint('#d9a45c', ti); ctx.lineWidth = Math.max(1.5, 0.06 * sC);
    roundRectPath(ctx, sx0 - signW / 2, sy0 - signH / 2, signW, signH, signH * 0.22); ctx.stroke();
    const fs = Math.max(8, 0.5 * sC);
    ctx.font = '400 ' + fs + 'px Jua, Pretendard, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(20,12,6,0.7)';
    ctx.fillText('JURASSIC CAMP', sx0 + 1, sy0 + 1.5);
    ctx.fillStyle = tint('#ffe6a8', ti);
    ctx.fillText('JURASSIC CAMP', sx0, sy0 + 0.5);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

    // ---- 아치에 매달린 덩굴 ----
    const vc = tint('#2a6a40', ti, 0.95), vc2 = tint('#3f8a4a', ti, 0.9);
    for (let i = 0; i < 5; i++) {
      const k = 0.14 + i * 0.18;
      const vx = pL.sx + (pR.sx - pL.sx) * k;
      const vy = (topL + (topR - topL) * k) - Math.sin(Math.PI * k) * 1.15 * sC - 0.2 * sC;
      const vl = (1.1 + (i % 3) * 0.55) * sC;
      const sw = Math.sin(G.t * 0.9 + i * 1.3) * 0.12 * sC;
      ctx.strokeStyle = vc; ctx.lineWidth = Math.max(1.5, 0.055 * sC); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + sw * 0.4, vy + vl * 0.55, vx + sw, vy + vl); ctx.stroke();
      ctx.fillStyle = vc2;
      for (let l = 0; l < 3; l++) {
        const lk = (l + 0.6) / 3.4, lx = vx + sw * lk * lk, ly = vy + vl * lk;
        ell(ctx, lx + (l % 2 ? 0.1 : -0.1) * sC, ly, 0.1 * sC, 0.055 * sC, l % 2 ? 0.6 : -0.6); ctx.fill();
      }
    }
    // 위로 솟은 양치 잎 장식
    ctx.fillStyle = tint('#1f5d38', ti, 0.95);
    for (let i = 0; i < 6; i++) {
      const k = 0.08 + i * 0.17;
      const fx = pL.sx + (pR.sx - pL.sx) * k;
      const fy = (topL + (topR - topL) * k) - Math.sin(Math.PI * k) * 1.15 * sC - 0.45 * sC;
      const fl = (0.5 + (i % 2) * 0.3) * sC;
      blob(ctx, fx, fy, fl, fl * 0.5, i * 1.7, 0.25, G.t * 0.6 + i); ctx.fill();
    }
  }

  function rgbaFrom(rgb, a) { return css(rgb, a); }

  /* ---------------------------- 안개 레이어 ---------------------------- */
  function drawMist(ctx, W, H, ti, G, horizonY, strength, low) {
    const yawDeg = G.cam.yaw / DEG;
    const base = low ? mix([210, 228, 220], ti.mid, 0.45) : mix(mix(ti.mid, ti.bot, 0.5), [235, 245, 240], 0.5);
    const n = low ? 4 : 5;
    for (let i = 0; i < n; i++) {
      const dirS = i % 2 ? 1 : -1;
      const drift = fract(i * 0.29 + G.t * 0.006 * dirS);
      const x = mod((drift * 1.5 - 0.25) * W + (yawDeg / 360) * -W * 1.2 + i * W * 0.23, W * 1.6) - W * 0.3;
      const y = low ? (horizonY + (H - horizonY) * (0.42 + i * 0.13)) : (horizonY - H * 0.02 + i * H * 0.014);
      const rx = W * (low ? (0.62 + i * 0.05) : 0.72), ry = H * (low ? 0.045 : 0.032);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      const a = (low ? 0.1 : 0.12) * strength * (0.6 + 0.4 * (1 - ti.light) + ti.night * 0.4);
      g.addColorStop(0, css(base, a));
      g.addColorStop(0.6, css(base, a * 0.45));
      g.addColorStop(1, css(base, 0));
      ctx.save();
      ctx.translate(x, y); ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------------------------- 근경 양치·야자 잎 프레임 ---------------------------- */
  function drawFrond(ctx, x0, y0, len, ang, col, col2, curve, seed, sway) {
    const segs = 14;
    let px = x0, py = y0, a = ang;
    const pts = [[px, py]];
    for (let i = 0; i < segs; i++) {
      a += curve / segs + Math.sin(sway + i * 0.2 + seed) * 0.014;
      px += Math.cos(a) * (len / segs);
      py += Math.sin(a) * (len / segs);
      pts.push([px, py]);
    }
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, len * 0.02); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.fillStyle = col2;
    for (let i = 1; i < pts.length - 1; i++) {
      const k = i / (pts.length - 1);
      const leafL = len * 0.24 * (1 - k * 0.72) * (0.72 + 0.28 * Math.sin(i * 1.7 + seed));
      if (leafL < 2) continue;
      const bx = pts[i][0], by = pts[i][1];
      const da = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const la = da + sgn * 1.02;
        const ex = bx + Math.cos(la) * leafL, ey = by + Math.sin(la) * leafL;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + Math.cos(la - sgn * 0.4) * leafL * 0.62, by + Math.sin(la - sgn * 0.4) * leafL * 0.62, ex, ey);
        ctx.quadraticCurveTo(bx + Math.cos(la + sgn * 0.4) * leafL * 0.42, by + Math.sin(la + sgn * 0.4) * leafL * 0.42, bx, by);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function drawForegroundFronds(ctx, W, H, ti, G) {
    const sway = Math.sin(G.t * 0.42) * 0.055 + Math.sin(G.t * 0.17) * 0.02;
    const c1 = tint('#0f3a26', ti, 0.96), c2 = tint('#1b5738', ti, 0.9);
    const c3 = tint('#0b2c1d', ti, 0.97), c4 = tint('#154a30', ti, 0.9);
    drawFrond(ctx, -W * 0.03, H * 0.07, W * 0.62, 0.34 + sway, c1, c2, 0.72, 1.3, G.t * 0.8);
    drawFrond(ctx, W * 1.03, H * 0.05, W * 0.66, Math.PI - 0.32 - sway, c3, c4, -0.7, 2.6, G.t * 0.8 + 1);
    drawFrond(ctx, -W * 0.03, H * 0.99, W * 0.52, -0.72 - sway * 0.7, c3, c2, -0.48, 3.3, G.t * 0.7);
    drawFrond(ctx, W * 1.03, H * 0.99, W * 0.52, Math.PI + 0.72 + sway * 0.7, c1, c4, 0.48, 4.1, G.t * 0.7 + 2);
    drawFrond(ctx, W * 0.1, -H * 0.015, H * 0.3, 1.24 + sway, c1, c2, 0.5, 5.2, G.t * 0.6);
    drawFrond(ctx, W * 0.88, -H * 0.015, H * 0.28, Math.PI - 1.2 - sway, c3, c4, -0.5, 6.4, G.t * 0.6 + 1);
  }

  /* ---------------------------- 1인칭 손 + 장착 도구/음식 ---------------------------- */
  function handCapsule(ctx, x0, y0, x1, y1, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }

  function firstPersonHandRect(G, W, H) {
    const S = Math.min(W * 0.36, H * 0.26);
    return { x: W * 0.78, y: H * 0.845, s: S };
  }

  function drawFirstPersonHands(ctx, G, W, H, ti) {
    if (!G || !G.hand) return;
    const P = G.player || { bobAmt: 0, step: 0, bobX: 0, bobY: 0 };
    const hand = G.hand;
    const sel = hand.item || G.selected || 'tranq';
    const S = Math.min(W * 0.36, H * 0.26);
    const sw = clamp(hand.swing || 0, 0, 1);
    const p = 1 - sw;
    const kind = hand.kind || '';
    let lift = 0, thrust = 0, rot = 0;
    if (sw > 0.001) {
      if (kind === 'swing') { lift = Math.sin(p * Math.PI) * 0.62; rot = -Math.sin(p * Math.PI) * 0.8; }
      else if (kind === 'throw') { thrust = -Math.sin(p * Math.PI) * 0.55; lift = Math.sin(p * Math.PI) * 0.42; }
      else if (kind === 'shoot') { thrust = Math.sin(p * Math.PI) * 0.2; rot = -Math.sin(p * Math.PI) * 0.14; }
      else if (kind === 'use') { rot = Math.sin(p * Math.PI) * 0.22; lift = Math.sin(p * Math.PI) * 0.14; }
    }
    const breathe = Math.sin(G.t * 1.75) * 0.012;
    const baseX = W * 0.78 + (P.bobX || 0) * (W / 360) * 0.9 + thrust * S * 0.4;
    const baseY = H * 0.845 + (P.bobY || 0) * (H / 640) + breathe * H + lift * S * 0.44;
    if (G._diag) G._diag.hand = 1;
    const rotA = rot * 0.55;

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(rotA);
    ctx.scale(S, S);

    const skin = tint('#e8b88c', ti), skinSh = tint('#b9835c', ti), skinHi = tint('#f8d6b2', ti);
    const sleeve = tint('#2f6b4a', ti), sleeve2 = tint('#1b4530', ti);
    const wood = tint('#8a5a2c', ti), woodHi = tint('#b58149', ti), steel = tint('#cfd8dc', ti), steelD = tint('#7d8a92', ti);

    // ---- 소매 + 팔 (오른쪽 아래에서 손목으로) ----
    ctx.fillStyle = sleeve2;
    ctx.beginPath();
    ctx.moveTo(0.04, 0.2); ctx.quadraticCurveTo(0.44, 0.42, 0.98, 1.12);
    ctx.lineTo(0.34, 1.26); ctx.quadraticCurveTo(-0.06, 0.76, 0.04, 0.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = sleeve;
    ctx.beginPath();
    ctx.moveTo(0.07, 0.22); ctx.quadraticCurveTo(0.4, 0.42, 0.78, 0.94);
    ctx.lineTo(0.42, 1.05); ctx.quadraticCurveTo(0.06, 0.68, 0.07, 0.22);
    ctx.closePath(); ctx.fill();
    // 소매 밴드
    handCapsule(ctx, 0.06, 0.22, 0.2, 0.3, 0.15, sleeve);
    handCapsule(ctx, 0.06, 0.22, 0.2, 0.3, 0.05, sleeve2);
    // 손목
    handCapsule(ctx, 0.15, 0.36, 0.03, 0.1, 0.29, skinSh);

    // ---- 장착 아이템 (손가락에 쥐이기 전에 그림) ----
    if (sel === 'hammer') {
      handCapsule(ctx, 0.16, 0.2, -0.44, -0.98, 0.125, wood);
      handCapsule(ctx, 0.15, 0.18, -0.42, -0.96, 0.05, woodHi);
      ctx.save(); ctx.translate(-0.45, -1.0); ctx.rotate(-0.42);
      const hg = ctx.createLinearGradient(0, -0.16, 0, 0.16);
      hg.addColorStop(0, steel); hg.addColorStop(0.55, steelD); hg.addColorStop(1, '#4d5a62');
      ctx.fillStyle = hg;
      roundRectPath(ctx, -0.36, -0.15, 0.72, 0.3, 0.07); ctx.fill();
      ctx.fillStyle = rgbaFrom(tintRgb('#5b3a1e', ti), 0.5);
      roundRectPath(ctx, -0.05, -0.155, 0.1, 0.31, 0.03); ctx.fill();
      ctx.restore();
    } else if (sel === 'axe') {
      handCapsule(ctx, 0.16, 0.2, -0.42, -0.96, 0.125, wood);
      handCapsule(ctx, 0.15, 0.18, -0.4, -0.94, 0.05, woodHi);
      ctx.save(); ctx.translate(-0.4, -0.94); ctx.rotate(-0.42);
      const ag = ctx.createLinearGradient(0, -0.3, 0.4, 0.3);
      ag.addColorStop(0, '#e8f1f5'); ag.addColorStop(0.5, steel); ag.addColorStop(1, steelD);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.moveTo(-0.07, -0.24); ctx.quadraticCurveTo(0.18, -0.36, 0.24, -0.28);
      ctx.quadraticCurveTo(0.46, -0.02, 0.28, 0.28);
      ctx.lineTo(-0.05, 0.17); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#4a565e'; ctx.lineWidth = 0.03; ctx.stroke();
      ctx.restore();
    } else if (sel === 'tranq') {
      ctx.save(); ctx.translate(0.0, 0.1); ctx.rotate(-1.98);
      // 몸통
      const tg = ctx.createLinearGradient(0, -0.12, 0, 0.12);
      tg.addColorStop(0, '#4a80a6'); tg.addColorStop(0.5, '#27485f'); tg.addColorStop(1, '#162c3c');
      ctx.fillStyle = tg;
      roundRectPath(ctx, -0.12, -0.115, 0.58, 0.23, 0.08); ctx.fill();
      // 손잡이 (손 안쪽으로 짧게)
      ctx.fillStyle = '#16303f';
      roundRectPath(ctx, -0.02, 0.08, 0.17, 0.26, 0.06); ctx.fill();
      // 총열
      ctx.fillStyle = '#9fb6c6';
      roundRectPath(ctx, 0.42, -0.06, 0.5, 0.12, 0.04); ctx.fill();
      ctx.fillStyle = '#2b4a5e';
      roundRectPath(ctx, 0.44, -0.018, 0.46, 0.036, 0.02); ctx.fill();
      // 다트(청록 발광)
      ctx.fillStyle = '#7fe8ff';
      ctx.beginPath(); ctx.moveTo(0.9, 0); ctx.lineTo(1.02, -0.05); ctx.lineTo(1.02, 0.05); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(127,232,255,0.22)';
      circle(ctx, 0.96, 0, 0.15); ctx.fill();
      // 조준경
      ctx.fillStyle = '#0f2230';
      roundRectPath(ctx, 0.14, -0.22, 0.22, 0.09, 0.04); ctx.fill();
      ctx.restore();
    } else if (sel === 'lighter') {
      ctx.save(); ctx.translate(-0.3, -0.36); ctx.rotate(-0.22);
      const lg = ctx.createLinearGradient(-0.14, -0.2, 0.14, 0.1);
      lg.addColorStop(0, '#f0785a'); lg.addColorStop(1, '#a83a26');
      ctx.fillStyle = lg;
      roundRectPath(ctx, -0.13, -0.2, 0.26, 0.36, 0.07); ctx.fill();
      ctx.fillStyle = steel;
      roundRectPath(ctx, -0.11, -0.27, 0.22, 0.09, 0.03); ctx.fill();
      ctx.fillStyle = '#2a1c14';
      roundRectPath(ctx, -0.06, -0.2, 0.03, 0.3, 0.015); ctx.fill();
      if (G.fire.lit || sw > 0.05) {
        const ff = 0.85 + 0.15 * Math.sin(G.t * 18);
        ctx.fillStyle = 'rgba(255,130,40,0.45)';
        circle(ctx, 0.0, -0.42, 0.26 * ff); ctx.fill();
        ctx.fillStyle = 'rgba(255,140,40,0.95)';
        ctx.beginPath(); ctx.moveTo(0.0, -0.28); ctx.quadraticCurveTo(-0.09, -0.44 * ff, 0.0, -0.6 * ff);
        ctx.quadraticCurveTo(0.1, -0.44 * ff, 0.0, -0.28); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,235,150,0.95)';
        ctx.beginPath(); ctx.moveTo(0.0, -0.29); ctx.quadraticCurveTo(-0.04, -0.4 * ff, 0.0, -0.47 * ff);
        ctx.quadraticCurveTo(0.05, -0.4 * ff, 0.0, -0.29); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (sel === 'lantern') {
      ctx.strokeStyle = steelD; ctx.lineWidth = 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-0.22, -0.16, 0.16, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
      const lx = -0.22, ly = -0.06;
      if (G.lantern) {
        const gr = ctx.createRadialGradient(lx, ly, 0, lx, ly, 0.9);
        gr.addColorStop(0, 'rgba(255,225,130,0.5)'); gr.addColorStop(0.4, 'rgba(255,205,110,0.16)'); gr.addColorStop(1, 'rgba(255,200,100,0)');
        ctx.fillStyle = gr; ctx.fillRect(lx - 0.9, ly - 0.9, 1.8, 1.8);
      }
      ctx.fillStyle = tint('#3a3026', ti);
      roundRectPath(ctx, lx - 0.16, ly - 0.02, 0.32, 0.46, 0.06); ctx.fill();
      ctx.fillStyle = G.lantern ? '#ffe9a0' : tint('#6a6152', ti);
      roundRectPath(ctx, lx - 0.11, ly + 0.05, 0.22, 0.32, 0.05); ctx.fill();
      if (G.lantern) { ctx.fillStyle = 'rgba(255,250,220,0.95)'; circle(ctx, lx, ly + 0.21, 0.06); ctx.fill(); }
      ctx.fillStyle = tint('#2a221a', ti);
      roundRectPath(ctx, lx - 0.18, ly - 0.07, 0.36, 0.07, 0.03); ctx.fill();
    } else if (sel === 'egg') {
      ctx.save(); ctx.translate(-0.22, -0.38); ctx.rotate(-0.3);
      const eg = ctx.createLinearGradient(-0.2, -0.28, 0.18, 0.26);
      eg.addColorStop(0, tint('#fffaf0', ti)); eg.addColorStop(0.6, tint('#f1e2bd', ti)); eg.addColorStop(1, tint('#c7a874', ti));
      ctx.fillStyle = eg;
      ell(ctx, 0, 0, 0.21, 0.29, 0); ctx.fill();
      ctx.strokeStyle = rgbaFrom(tintRgb('#8a6f42', ti), 0.55); ctx.lineWidth = 0.03;
      ell(ctx, 0, 0, 0.21, 0.29, 0); ctx.stroke();
      ctx.fillStyle = rgbaFrom(tintRgb('#b08c54', ti), 0.85);
      circle(ctx, -0.07, -0.09, 0.04); ctx.fill();
      circle(ctx, 0.06, 0.03, 0.05); ctx.fill();
      circle(ctx, -0.08, 0.1, 0.032); ctx.fill();
      circle(ctx, 0.09, -0.14, 0.026); ctx.fill();
      ctx.restore();
    } else if (sel === 'bag') {
      ctx.save(); ctx.translate(-0.26, -0.32); ctx.rotate(-0.18);
      const bg = ctx.createLinearGradient(-0.2, -0.2, 0.25, 0.25);
      bg.addColorStop(0, tint('#c08a4c', ti)); bg.addColorStop(1, tint('#6d4522', ti));
      ctx.fillStyle = bg;
      roundRectPath(ctx, -0.24, -0.06, 0.48, 0.36, 0.1); ctx.fill();
      ctx.fillStyle = tint('#8a5a2c', ti);
      ctx.beginPath(); ctx.moveTo(-0.24, 0.02); ctx.quadraticCurveTo(0, -0.32, 0.24, 0.02); ctx.lineTo(0.24, 0.1); ctx.quadraticCurveTo(0, -0.2, -0.24, 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffc65c';
      roundRectPath(ctx, -0.05, 0.06, 0.1, 0.1, 0.03); ctx.fill();
      ctx.restore();
    }

    // ---- 손바닥 (손가락 뿌리 아래를 받치는 살) ----
    const pg2 = ctx.createLinearGradient(-0.3, -0.2, 0.25, 0.25);
    pg2.addColorStop(0, skinHi); pg2.addColorStop(0.55, skin); pg2.addColorStop(1, skinSh);
    ctx.fillStyle = pg2;
    ell(ctx, -0.02, 0.0, 0.25, 0.2, -0.3); ctx.fill();

    // ---- 손가락 4개 (아이템 자루를 감싸 쥔 모습) ----
    const fg = ctx.createLinearGradient(-0.3, -0.5, 0.2, 0.2);
    fg.addColorStop(0, skinHi); fg.addColorStop(0.6, skin); fg.addColorStop(1, skinSh);
    const fingers = [
      { x: -0.19, y: -0.08, ang: -2.12, len: 0.32, w: 0.108 },
      { x: -0.08, y: -0.13, ang: -1.95, len: 0.36, w: 0.115 },
      { x: 0.04, y: -0.15, ang: -1.78, len: 0.34, w: 0.108 },
      { x: 0.15, y: -0.13, ang: -1.62, len: 0.29, w: 0.1 }
    ];
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i];
      const kx = f.x + Math.cos(f.ang) * f.len * 0.55, ky = f.y + Math.sin(f.ang) * f.len * 0.55;
      const tx = f.x + Math.cos(f.ang + 0.26) * f.len, ty = f.y + Math.sin(f.ang + 0.26) * f.len;
      handCapsule(ctx, f.x, f.y, kx, ky, f.w, skin);
      handCapsule(ctx, kx, ky, tx, ty, f.w * 0.9, fg);
      // 손톱
      ctx.fillStyle = rgbaFrom(tintRgb('#fbe6d2', ti), 0.8);
      ell(ctx, tx - Math.cos(f.ang) * 0.03, ty - Math.sin(f.ang) * 0.03, f.w * 0.3, f.w * 0.22, f.ang + 1.57); ctx.fill();
    }
    // 엄지 (오른쪽에서 감아 올라옴)
    handCapsule(ctx, 0.24, 0.1, 0.12, -0.1, 0.135, skin);
    handCapsule(ctx, 0.12, -0.1, -0.02, -0.27, 0.118, fg);
    // 손등 하이라이트
    ctx.fillStyle = rgbaFrom(tintRgb('#f9dcbb', ti), 0.35);
    ell(ctx, -0.05, -0.02, 0.12, 0.07, -0.35); ctx.fill();

    ctx.restore();

    // ---- 음식 이모지 (스케일 밖에서 픽셀 폰트로) ----
    if (sel === 'food' && hand.emoji) {
      const ex = baseX + (Math.cos(rotA) * (-0.2) - Math.sin(rotA) * (-0.36)) * S;
      const ey = baseY + (Math.sin(rotA) * (-0.2) + Math.cos(rotA) * (-0.36)) * S;
      ctx.save();
      ctx.font = Math.round(S * 0.56) + 'px serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(hand.emoji, ex, ey);
      ctx.restore();
    }

    // ---- 방패 들었을 때: 왼손 (화면 왼쪽 아래에서 손바닥을 든다) ----
    if (G.started && G.t < (G.shieldUntil || 0)) {
      const LS = S * 0.86;
      ctx.save();
      ctx.translate(W * 0.17, H * 0.8 + Math.sin(G.t * 9) * 2);
      ctx.scale(LS, LS);
      // 소매
      ctx.fillStyle = sleeve2;
      ctx.beginPath(); ctx.moveTo(-0.1, 0.42); ctx.quadraticCurveTo(-0.4, 0.7, -0.62, 1.25); ctx.lineTo(-0.18, 1.3); ctx.quadraticCurveTo(0.08, 0.8, -0.02, 0.42); ctx.closePath(); ctx.fill();
      // 손바닥
      const sg = ctx.createLinearGradient(-0.28, -0.3, 0.26, 0.3);
      sg.addColorStop(0, skinHi); sg.addColorStop(0.6, skin); sg.addColorStop(1, skinSh);
      ctx.fillStyle = sg;
      ell(ctx, 0, 0, 0.27, 0.25, 0); ctx.fill();
      // 손가락 4개 위로
      const fAngs = [-1.9, -1.68, -1.46, -1.24];
      for (let i = 0; i < 4; i++) {
        const bx = -0.18 + i * 0.115, by = -0.14;
        handCapsule(ctx, bx, by, bx + Math.cos(fAngs[i]) * 0.34, by + Math.sin(fAngs[i]) * 0.34, 0.105, i % 2 ? skin : skinHi);
      }
      // 엄지
      handCapsule(ctx, 0.2, 0.06, 0.34, -0.16, 0.115, skin);
      ctx.restore();
    }
  }

  /* ---------------------------- 메인 렌더 ---------------------------- */
  function render(ctx, G, dt) {
    const W = VIEW.W, H = VIEW.H, cam = G.cam;
    const ti = timeInfo(G.tod);
    const horizonY = horizonFor(cam, H);
    const ph = (G.bgMode === 'photo' && G.photoImg && (G.photoImg.width || G.photoImg.naturalWidth)) ? G.photoImg : null;
    const ar = ph ? 1 : clamp(G.arBackdrop || 0, 0, 1); // 1 = 실제 카메라/사진 배경
    const camera = !ph && ar > 0.001; // 실제 카메라 AR 모드 (사진 배경 ph와 구분)
    ensureScene();
    G._labels = [];
    G._diag = { gate: 0, hand: 0, cam: camera ? 1 : 0 };

    ctx.setTransform(VIEW.dpr, 0, 0, VIEW.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    // 카메라 모드에서도 매 프레임 반드시 캔버스를 비운다 → 뒤의 #arVideo(카메라 영상)가 그대로 비친다.
    if (!ph) { ctx.clearRect(0, 0, W, H); }

    if (ph) {
      // 내 사진 배경 (cover-fit) + 가독성 톤
      const iw = ph.width || ph.naturalWidth || 1, ih = ph.height || ph.naturalHeight || 1;
      const sc = Math.max(W / iw, H / ih);
      const dw = iw * sc, dh = ih * sc;
      ctx.drawImage(ph, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.fillStyle = css(mix(ti.mid, [10, 18, 24], 0.7), 0.14 + ti.night * 0.34);
      ctx.fillRect(0, 0, W, H);
    } else if (!camera) {
      drawSky(ctx, W, H, ti, G, horizonY);
    }
    // 카메라 모드에서는 하늘(불투명 그라데이션·별·해·산 능선)을 아예 그리지 않는다 → 카메라 영상 위에 3D 요소만 합성.

    // 화면 흔들림 + 어지럼 기울기 + 걷기 바빙
    const shake = G.shakeAmt || 0;
    let tilt = G.tiltAmt || 0;
    if (G.t < (G.dizzyUntil || 0)) tilt += Math.sin(G.t * 4.2) * 0.085;
    ctx.save();
    const P = G.player;
    if (P && P.bobAmt > 0.01) {
      ctx.translate((P.bobX || 0) * (W / 360), (P.bobY || 0) * (H / 640));
      const roll = (P.bobX || 0) * 0.0016 * (P.bobAmt || 0);
      if (Math.abs(roll) > 0.0001) { ctx.translate(W / 2, H * 0.55); ctx.rotate(roll); ctx.translate(-W / 2, -H * 0.55); }
    }
    if (shake > 0.05) {
      const sx = Math.sin(G.t * 97.3) * shake, sy = Math.cos(G.t * 83.1) * shake;
      ctx.translate(sx, sy);
    }
    if (Math.abs(tilt) > 0.0005) {
      ctx.translate(W / 2, H / 2); ctx.rotate(tilt); ctx.translate(-W / 2, -H / 2);
    }

    // 지면
    if (ar > 0.001) {
      // 카메라/사진 모드: 지면은 은은한 안개·그림자만 (불투명 면 없음)
      const g = ctx.createLinearGradient(0, horizonY, 0, H);
      g.addColorStop(0, css(mix(ti.mid, [30, 60, 40], 0.5), 0.04));
      g.addColorStop(0.5, 'rgba(20,40,26,0.10)');
      g.addColorStop(1, 'rgba(12,24,16,0.24)');
      ctx.fillStyle = g; ctx.fillRect(0, horizonY, W, H - horizonY);
      drawFootprints(ctx, W, H, ti, G, horizonY);
    } else {
      drawGround(ctx, W, H, ti, G, horizonY);
    }
    drawPond(ctx, W, H, ti, G, horizonY);

    // 중경 정글 (배경 패럴랙스) + 안개 — 카메라 모드에서는 영상이 선명히 비치도록 완전히 걷어낸다
    if (!ph && ar < 0.999) {
      ctx.save(); if (ar > 0.001) ctx.globalAlpha = 1 - ar;
      drawMidJungle(ctx, W, H, ti, G, horizonY);
      drawMist(ctx, W, H, ti, G, horizonY, 1, false);
      ctx.restore();
    }

    // 월드 오브젝트: 깊이 정렬
    const items = [];
    if (G.trees) for (let i = 0; i < G.trees.length; i++) items.push({ kind: 'tree', d: G.trees[i], r: G.trees[i].r });
    if (G.bushes) for (let i = 0; i < G.bushes.length; i++) items.push({ kind: 'bush', d: G.bushes[i], r: G.bushes[i].r });
    if (G.crates) for (let i = 0; i < G.crates.length; i++) items.push({ kind: 'crate', d: G.crates[i], r: G.crates[i].r });
    items.push({ kind: 'fire', d: G.fire, r: G.fire.r });
    items.push({ kind: 'fence', d: G.fence, r: 6.9 });
    if (G.gate) { const gr = relPolar(cam, G.gate.wx != null ? G.gate.wx : 0, G.gate.wz != null ? G.gate.wz : 0); items.push({ kind: 'gate', d: G.gate, r: gr.r }); }
    if (G.tools.eggPlaced) items.push({ kind: 'egg', d: G.tools.eggPlaced, r: G.tools.eggPlaced.r });
    if (G.dinos) for (let i = 0; i < G.dinos.length; i++) if (G.dinos[i].state !== 'gone') items.push({ kind: 'dino', d: G.dinos[i], r: G.dinos[i].r, wild: true });
    if (G.companions) for (let i = 0; i < G.companions.length; i++) items.push({ kind: 'dino', d: G.companions[i], r: G.companions[i].r, wild: false });
    items.sort((a, b) => b.r - a.r);

    const CR = JAR.creatures;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'tree') drawTree(ctx, it.d, W, H, ti, G, horizonY);
      else if (it.kind === 'bush') drawBush(ctx, it.d, W, H, ti, G, horizonY);
      else if (it.kind === 'crate') drawCrate(ctx, it.d, W, H, ti, G, horizonY);
      else if (it.kind === 'fire') drawFire(ctx, G, W, H, ti, horizonY);
      else if (it.kind === 'fence') drawFence(ctx, G, W, H, ti, horizonY);
      else if (it.kind === 'egg') drawEggNest(ctx, G, W, H, ti, horizonY);
      else if (it.kind === 'gate') drawGate(ctx, G, W, H, ti, horizonY);
      else if (it.kind === 'dino' && CR) {
        const pj = project(it.d.bearing, it.d.r, cam, W, H, horizonY);
        if (pj && pj.sx > -W * 0.8 && pj.sx < W * 1.8) {
          CR.drawDino(ctx, it.d, pj.sx, pj.gy, pj.s, ti, G, it.wild);
          const lab = CR.labelFor ? CR.labelFor(it.d, pj, W, it.wild, G) : null;
          if (lab) G._labels.push(lab);
        }
      }
    }

    // 투사체(음식/다트)
    drawProjectiles(ctx, G, W, H, horizonY);
    // 파티클
    drawAtmosphere(ctx, W, H, ti, G, horizonY);

    // 화염/랜턴 빛 (따뜻한 오버레이)
    drawLightOverlay(ctx, G, W, H, ti, horizonY);

    // 낮은 지면 안개 (오브젝트 앞을 스치는 안개) — 카메라 모드에서는 걷어낸다
    if (ar < 0.999) {
      ctx.save(); if (ar > 0.001) ctx.globalAlpha = 0.55 * (1 - ar); drawMist(ctx, W, H, ti, G, horizonY, 0.85, true); ctx.restore();
    }

    // 정글 근경 프레임 (거대 줄기·덩굴·잎 그늘 + 양치 프론드) — 카메라 모드에서는 걷어낸다
    if (ph || ar < 0.999) {
      ctx.save();
      if (ph) ctx.globalAlpha = 0.34; else if (ar > 0.001) ctx.globalAlpha = 1 - ar;
      drawJungleFrame(ctx, W, H, ti, G, horizonY);
      drawForegroundFronds(ctx, W, H, ti, G);
      ctx.restore();
    }

    // 밤 어둠 비네트 (랜턴/불빛이 있으면 옅어짐 · 카메라 모드에서는 영상을 가리지 않게 걷어냄)
    const darkK = ti.night * (G.lantern ? 0.68 : 0.86) * (camera ? 1 - ar * 0.92 : 1);
    if (darkK > 0.03) {
      const ng = ctx.createRadialGradient(W / 2, H * 0.56, H * 0.12, W / 2, H * 0.56, H * 0.78);
      ng.addColorStop(0, 'rgba(4,10,22,' + (darkK * 0.25).toFixed(3) + ')');
      ng.addColorStop(1, 'rgba(2,6,16,' + (darkK * 0.8).toFixed(3) + ')');
      ctx.fillStyle = ng; ctx.fillRect(-W, -H, W * 3, H * 3);
    }
    // 비 오버레이
    drawAtmosphereTop(ctx, G, W, H);

    ctx.restore(); // shake/tilt 끝

    // 1인칭 손 + 장착 도구/음식 (화면 공간, 흔들림에 영향받지 않음)
    drawFirstPersonHands(ctx, G, W, H, ti);

    // 화면 공간 오버레이
    drawScreenOverlays(ctx, G, W, H, ti);
    // 라벨 (화면 공간)
    drawLabels(ctx, G, W, H);
    // 실드
    if (G.t < (G.shieldUntil || 0) && CR && CR.drawShield) CR.drawShield(ctx, G, W, H, ti);
  }

  function drawAtmosphereTop(ctx, G, W, H) {
    // 예비 오버레이 훅 (비는 drawAtmosphere에 포함)
  }

  function drawLightOverlay(ctx, G, W, H, ti, horizonY) {
    const cam = G.cam;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 모닥불 광채 (근처 화면 전체에 따뜻함)
    if (G.fire.lit && G.fire.fuel > 0) {
      const pj = project(G.fire.bearing, G.fire.r, cam, W, H, horizonY);
      if (pj) {
        const fl = 0.9 + 0.1 * Math.sin(G.t * 12);
        const rad = Math.max(W, H) * 0.56 * fl;
        const g = ctx.createRadialGradient(pj.sx, pj.gy - pj.s * 0.5, 0, pj.sx, pj.gy - pj.s * 0.5, rad);
        g.addColorStop(0, 'rgba(255,160,70,' + (0.13 + ti.night * 0.11).toFixed(3) + ')');
        g.addColorStop(0.5, 'rgba(255,120,40,' + (0.05 + ti.night * 0.05).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,100,30,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    // 랜턴 빛줄기 (손전등 콘)
    if (G.lantern) {
      const rx = W / 2, ry = H * 0.82;
      const g = ctx.createRadialGradient(rx, ry, 0, rx, ry, H * 0.9);
      g.addColorStop(0, 'rgba(255,236,170,' + (0.10 + ti.night * 0.12).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(255,230,150,' + (0.04 + ti.night * 0.05).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,220,130,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  function drawProjectiles(ctx, G, W, H, horizonY) {
    if (!G.projectiles || !G.projectiles.length) return;
    for (let i = 0; i < G.projectiles.length; i++) {
      const pr = G.projectiles[i];
      const p = clamp(pr.t / pr.dur, 0, 1);
      const target = project(pr.bearing, pr.r, G.cam, W, H, horizonY) || { sx: W / 2, gy: H * 0.55 };
      const x0 = W / 2, y0 = H * 0.9;
      const x = lerp(x0, target.sx, p);
      const y = lerp(y0, target.gy - (target.s || 100) * 0.45, p) - Math.sin(p * Math.PI) * H * 0.16;
      if (pr.kind === 'dart') {
        ctx.strokeStyle = 'rgba(140,235,255,0.9)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (target.sx - x0) * 0.04, y + Math.abs(target.sx - x0) * 0.012 + 6); ctx.stroke();
        ctx.fillStyle = '#d9fbff'; circle(ctx, x, y, 3.5); ctx.fill();
      } else {
        ctx.font = Math.round(Math.max(17, H * 0.03)) + 'px serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(pr.emoji || '🍎', x, y);
        ctx.save(); ctx.translate(x, y); ctx.rotate(p * 7); ctx.fillText(pr.emoji || '🍎', 0, 0); ctx.restore();
      }
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  function drawScreenOverlays(ctx, G, W, H, ti) {
    const CR = JAR.creatures;
    if (CR && CR.drawOverlays) CR.drawOverlays(ctx, G, W, H, ti);
    // 피격 붉은 플래시
    if (G.hitFlash > 0.01) {
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, 'rgba(255,40,20,0)');
      g.addColorStop(1, 'rgba(255,40,20,' + (0.55 * G.hitFlash).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // 저체력 비네트
    if (G.hp < 35) {
      const k = (1 - G.hp / 35) * (0.5 + 0.3 * Math.sin(G.t * 4));
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.78);
      g.addColorStop(0, 'rgba(160,10,10,0)');
      g.addColorStop(1, 'rgba(160,10,10,' + (0.5 * k).toFixed(3) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
  }

  function drawLabels(ctx, G, W, H) {
    if (!G._labels || !G._labels.length) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < G._labels.length; i++) {
      const L = G._labels[i];
      ctx.font = '700 ' + (L.size || 12) + 'px Pretendard, sans-serif';
      const tw = ctx.measureText(L.text).width;
      ctx.fillStyle = 'rgba(6,16,11,0.72)';
      const bw = tw + 14, bh = (L.size || 12) + 10;
      roundRectPath(ctx, L.x - bw / 2, L.y - bh / 2, bw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = L.color || '#f3f7ec';
      ctx.fillText(L.text, L.x, L.y + 0.5);
    }
    ctx.restore();
  }
  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  JAR.engine = {
    VIEW, resize, focalFor, horizonFor, project, screenOf, screenToBearing, render, timeInfo,
    tint, tintRgb, css, mix, parseHex, clamp, lerp, smooth, fract, mod, rng, DEG, TAU, roundRectPath,
    relPolar, relOf, projectWorld, projectWorldClamped, hash2, firstPersonHandRect, drawFirstPersonHands, drawGate
  };
})();
