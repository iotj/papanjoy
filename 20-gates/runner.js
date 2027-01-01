/* =========================================================
   20개의 관문 — 러너 (2D 캔버스 · 뒷모습 자동 달리기 · 20개 관문)
   ========================================================= */
'use strict';

const Runner = (() => {
  const G_W = 0.96, G_H = 3.35, LANE_X = 1.55, GAP = 10.4, INTERVAL = 4.9, ZCROSS = 0.55, D0 = 3.0, RW = 2.45;

  const S = {
    active: false, paused: false, finished: false,
    W: 0, H: 0, dpr: 1, cv: null, ctx: null, g: null,
    ch: null, idx: 0, pairs: [], lane: 0, laneX: 0, t: 0,
    bursts: [], floats: [], flash: 0, doneAt: 0, last: 0, raf: 0, hintUntil: 0,
    veins: null, puffs: null,
    cbCross: null, cbDone: null, cbStep: null
  };

  /* 결정적 난수 (대리석 무늬·구름 배치) */
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function makeGeom() {
    const W = S.W, H = S.H;
    return { vx: W * 0.5, vy: H * 0.345, by: H * 0.865, U: H * 0.118, k: z => D0 / (D0 + z) };
  }
  function P(wx, z) {
    const g = S.g, k = g.k(z);
    return { x: g.vx + wx * g.U * k, gy: g.vy + (g.by - g.vy) * k, k: k, u: g.U * k };
  }

  /* ---------- 초기화 / 크기 ---------- */
  function resize() {
    if (!S.cv) return;
    const W = window.innerWidth, H = window.innerHeight;
    S.dpr = Math.min(2, window.devicePixelRatio || 1);
    S.W = W; S.H = H;
    S.cv.width = Math.round(W * S.dpr); S.cv.height = Math.round(H * S.dpr);
    S.g = makeGeom();
    if (!S.veins) {
      const rnd = mulberry(20261230);
      S.veins = [];
      for (let i = 0; i < 26; i++) {
        const x0 = (rnd() - 0.5) * RW * 1.85, z0 = rnd() * 13 + 0.2;
        S.veins.push({ x0: x0, z0: z0, dx: (rnd() - 0.5) * 0.5, dz: 2.0 + rnd() * 3.6, w: 1.0 + rnd() * 1.4 });
      }
      S.puffs = [];
      for (let i = 0; i < 22; i++) {
        const side = i % 2 ? 1 : -1;
        S.puffs.push({ side: side, z: 0.6 + rnd() * 16, off: 0.15 + rnd() * 0.7, r: 0.55 + rnd() * 0.7 });
      }
    }
  }

  function start(ch, cbCross, cbDone, cbStep) {
    S.ch = Object.assign({}, ch);
    S.cbCross = cbCross; S.cbDone = cbDone; S.cbStep = cbStep;
    S.idx = 0; S.lane = 0; S.laneX = 0; S.t = 0; S.bursts = []; S.floats = []; S.flash = 0;
    S.paused = false; S.finished = false; S.doneAt = 0; S.active = true;
    S.speed = (GAP - ZCROSS) / INTERVAL;
    S.pairs = [{ i: 0, z: GAP + 2.2, seed: 1 }];
    S.last = 0;
    resize();
    step(performance.now());
  }
  function stop() { S.active = false; if (S.raf) cancelAnimationFrame(S.raf); S.raf = 0; }

  function choose(dir) {
    if (!S.active || S.paused || S.finished) return;
    S.lane = dir;
    if (S.cbStep) S.cbStep(dir);
  }

  /* ---------- 업데이트 ---------- */
  function update(dt) {
    S.t += dt;
    S.laneX += (S.lane - S.laneX) * Math.min(1, dt * 11);
    S.flash = Math.max(0, S.flash - dt * 2.2);
    for (let i = S.pairs.length - 1; i >= 0; i--) {
      const pr = S.pairs[i];
      pr.z -= S.speed * dt;
      if (!pr.done && pr.z <= ZCROSS) {
        pr.done = true;
        crossGate(pr);
      }
      if (pr.done && pr.z < -1.55) S.pairs.splice(i, 1);
    }
    for (let i = S.bursts.length - 1; i >= 0; i--) if (S.t - S.bursts[i].t0 > 1.0) S.bursts.splice(i, 1);
    for (let i = S.floats.length - 1; i >= 0; i--) if (S.t - S.floats[i].t0 > 1.7) S.floats.splice(i, 1);
    if (S.doneAt && S.t >= S.doneAt && !S.finished) {
      S.finished = true; S.active = false;
      if (S.cbDone) S.cbDone(S.ch);
    }
  }

  function crossGate(pr) {
    const gate = GATES[pr.i];
    if (!gate) return;
    const oi = S.lane < 0 ? 0 : S.lane > 0 ? 1 : 0;
    const opt = gate.opts[oi];
    S.ch[gate.key] = opt.v;
    S.idx = pr.i + 1;
    // 이펙트
    const g = S.g;
    const cx = g.vx + S.laneX * LANE_X * g.U * g.k(ZCROSS);
    const rig = makeRig(S.ch);
    const chH = 2.42 * g.U * (rig.H / 690);
    S.bursts.push({ t0: S.t, x: cx, y: g.by - chH * 0.52, r: chH * 0.62, oi: oi });
    S.floats.push({ t0: S.t, text: T(opt.name), x: cx, y: g.by - chH * 1.02, col: oi ? '#d98a2c' : '#8257d6' });
    S.flash = 0.55;
    // 다음 관문
    if (pr.i + 1 < GATES.length) S.pairs.push({ i: pr.i + 1, z: GAP, seed: pr.i + 2 });
    // 실패/도착
    S.lane = 0;
    if (pr.i === GATES.length - 1) S.doneAt = S.t + 1.0;
    if (S.cbCross) S.cbCross(opt, gate, pr.i, S.ch);
  }

  /* ---------- 그리기 ---------- */
  function draw() {
    const ctx = S.ctx, g = S.g, W = S.W, H = S.H;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 배경 (하늘길)
    const img = bgImg('bg_runway.png');
    if (img) drawCover(ctx, img, -W * 0.02, -H * 0.015, W * 1.04, H * 1.03);
    else { const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#bfd6ff'); gr.addColorStop(0.45, '#ffe3ee'); gr.addColorStop(1, '#fff5fa'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
    // 부드러운 위쪽 안개 (배경과 러웨이 연결)
    const hz = ctx.createLinearGradient(0, H * 0.24, 0, H * 0.52);
    hz.addColorStop(0, 'rgba(255,240,246,0)'); hz.addColorStop(0.55, 'rgba(255,242,247,.55)'); hz.addColorStop(1, 'rgba(255,244,250,0)');
    ctx.fillStyle = hz; ctx.fillRect(0, H * 0.24, W, H * 0.3);

    drawRunway(ctx, g);
    drawPuffs(ctx, g);

    // 관문 (먼 것부터)
    const sorted = S.pairs.slice().sort((a, b) => b.z - a.z);
    for (const pr of sorted) {
      const gate = GATES[pr.i];
      if (!gate) continue;
      for (const side of [-1, 1]) {
        const opt = gate.opts[side < 0 ? 0 : 1];
        drawGate(ctx, g, pr, gate, opt, side);
      }
    }

    // 캐릭터
    const rig = makeRig(S.ch);
    const scale = 2.42 * g.U / 690;
    const cx = g.vx + S.laneX * LANE_X * g.U * g.k(ZCROSS);
    ctx.save();
    ctx.translate(cx, g.by);
    ctx.scale(scale, scale);
    drawBackChar(ctx, S.ch, S.t);
    ctx.restore();

    // 변신 버스트
    for (const b of S.bursts) drawBurst(ctx, b);
    // 플로팅 라벨
    for (const f of S.floats) {
      const p = (S.t - f.t0) / 1.7;
      const a = p < 0.12 ? p / 0.12 : (p > 0.65 ? Math.max(0, 1 - (p - 0.65) / 0.35) : 1);
      const y = f.y - p * H * 0.075;
      ctx.save(); ctx.globalAlpha = a;
      ctx.font = '700 ' + Math.round(H * 0.032) + "px 'Jua', 'Pretendard', sans-serif";
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(f.text).width + 30;
      rr(ctx, f.x - tw / 2, y - 17, tw, 34, 17);
      ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fill();
      ctx.strokeStyle = 'rgba(160,120,220,.5)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, y + 1);
      ctx.restore();
    }
    // 전체 플래시
    if (S.flash > 0) { ctx.fillStyle = 'rgba(255,250,255,' + (S.flash * 0.42) + ')'; ctx.fillRect(0, 0, W, H); }
    // 은은한 반짝임
    drawAmbient(ctx, g);
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function drawRunway(ctx, g) {
    const H = S.H, W = S.W;
    const zs = [120, 70, 40, 24, 16, 11, 7.5, 5.2, 3.7, 2.6, 1.8, 1.25, 0.85, 0.5, 0.2, -0.15, -0.55, -1.0, -1.6, -2.05];
    const Lp = zs.map(z => P(-RW, z)), Rp = zs.map(z => P(RW, z));
    // 기본 길
    const road = () => {
      ctx.beginPath();
      ctx.moveTo(Lp[0].x, Lp[0].gy);
      for (let i = 1; i < Lp.length; i++) ctx.lineTo(Lp[i].x, Lp[i].gy);
      for (let i = Rp.length - 1; i >= 0; i--) ctx.lineTo(Rp[i].x, Rp[i].gy);
      ctx.closePath();
    };
    road();
    ctx.fillStyle = Lg(ctx, 0, g.vy, 0, H, [[0, 'rgba(255,247,243,.97)'], [0.28, 'rgba(250,240,250,.97)'], [0.62, 'rgba(243,238,252,.97)'], [1, 'rgba(252,245,253,.99)']]);
    ctx.fill();
    ctx.save(); road(); ctx.clip();
    // 좌우 색조
    let gg = ctx.createLinearGradient(0, 0, W * 0.42, 0);
    gg.addColorStop(0, 'rgba(190,175,240,.42)'); gg.addColorStop(1, 'rgba(190,175,240,0)');
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W * 0.42, H);
    gg = ctx.createLinearGradient(W, 0, W * 0.58, 0);
    gg.addColorStop(0, 'rgba(255,200,225,.42)'); gg.addColorStop(1, 'rgba(255,200,225,0)');
    ctx.fillStyle = gg; ctx.fillRect(W * 0.58, 0, W * 0.42, H);
    // 대리석 결
    for (const v of S.veins) {
      const A = P(v.x0, v.z0), C = P(v.x0 + v.dx, v.z0 + v.dz * 0.5), B = P(v.x0 - v.dx * 0.6, v.z0 + v.dz);
      if (A.k < 0.03) continue;
      ctx.beginPath(); ctx.moveTo(A.x, A.gy); ctx.quadraticCurveTo(C.x, C.gy, B.x, B.gy);
      ctx.strokeStyle = 'rgba(170,150,210,' + (0.10 + 0.12 * Math.min(1, A.k * 1.6)) + ')';
      ctx.lineWidth = Math.max(0.8, v.w * A.k * 1.5); ctx.lineCap = 'round'; ctx.stroke();
    }
    // 하늘 반사 (게이트 근처 광택)
    for (const pr of S.pairs) {
      const k = g.k(pr.z); if (k < 0.08) continue;
      for (const sx of [-LANE_X, LANE_X]) {
        const p = P(sx, pr.z);
        ctx.fillStyle = Rg(ctx, p.x, p.gy, 0, p.x, p.gy, p.u * 1.4, [[0, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]);
        ctx.save(); ctx.translate(p.x, p.gy); ctx.scale(1, 0.35); ctx.translate(-p.x, -p.gy);
        ctx.beginPath(); ctx.arc(p.x, p.gy, p.u * 1.4, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
    // 금빛 줄무늬
    const strip = (xa, xb, colFn) => {
      for (let i = 0; i < zs.length - 1; i++) {
        const a0 = P(xa, zs[i]), a1 = P(xa, zs[i + 1]), b0 = P(xb, zs[i]), b1 = P(xb, zs[i + 1]);
        if (a0.k < 0.02) continue;
        ctx.beginPath(); ctx.moveTo(a0.x, a0.gy); ctx.lineTo(a1.x, a1.gy); ctx.lineTo(b1.x, b1.gy); ctx.lineTo(b0.x, b0.gy); ctx.closePath();
        ctx.fillStyle = colFn(a1.k); ctx.fill();
      }
    };
    strip(-RW, -RW + 0.075, k => 'rgba(240,205,128,' + (0.55 + 0.4 * Math.min(1, k)) + ')');
    strip(RW - 0.075, RW, k => 'rgba(240,205,128,' + (0.55 + 0.4 * Math.min(1, k)) + ')');
    strip(-0.86, -0.78, k => 'rgba(240,205,128,' + (0.35 + 0.45 * Math.min(1, k)) + ')');
    strip(0.78, 0.86, k => 'rgba(240,205,128,' + (0.35 + 0.45 * Math.min(1, k)) + ')');
    strip(-0.035, 0.035, k => 'rgba(240,205,128,' + (0.25 + 0.45 * Math.min(1, k)) + ')');
    // 흰 테두리 광
    strip(-0.78, -0.76, k => 'rgba(255,255,255,' + (0.6 * Math.min(1, k)) + ')');
    strip(0.76, 0.78, k => 'rgba(255,255,255,' + (0.6 * Math.min(1, k)) + ')');
    ctx.restore();
    // 지평선 페이드
    const fade = ctx.createLinearGradient(0, g.vy - 10, 0, g.vy + H * 0.10);
    fade.addColorStop(0, 'rgba(255,244,246,.95)'); fade.addColorStop(1, 'rgba(255,244,246,0)');
    ctx.fillStyle = fade; ctx.fillRect(0, g.vy - 12, W, H * 0.11);
  }

  function drawPuffs(ctx, g) {
    for (const pf of S.puffs) {
      const k = g.k(pf.z); if (k < 0.05) continue;
      const p = P(pf.side * (RW + pf.off), pf.z);
      const r = pf.r * p.u * 1.5;
      ctx.fillStyle = Rg(ctx, p.x, p.gy - r * 0.25, 0, p.x, p.gy - r * 0.15, r, [[0, 'rgba(255,250,252,.92)'], [0.55, 'rgba(255,228,240,.62)'], [1, 'rgba(255,228,240,0)']]);
      ctx.beginPath(); ctx.arc(p.x, p.gy - r * 0.15, r, 0, TAU); ctx.fill();
    }
  }

  function drawGate(ctx, g, pr, gate, opt, side) {
    const p = P(side * LANE_X, pr.z);
    const k = p.k;
    if (k < 0.05 || k > 1.92) return;
    const hw = G_W * p.u, hh = G_H * p.u, cx = p.x, gy = p.gy;
    const near = Math.min(1, (k - 0.05) * 3.2);
    // 받침 빛
    ctx.save();
    ctx.fillStyle = Rg(ctx, cx, gy, 0, cx, gy, hw * 1.5, [[0, (side < 0 ? 'rgba(186,150,255,' : 'rgba(255,196,120,') + (0.42 * near) + ')'], [1, 'rgba(255,255,255,0)']]);
    ctx.translate(cx, gy); ctx.scale(1, 0.30); ctx.translate(-cx, -gy);
    ctx.beginPath(); ctx.arc(cx, gy, hw * 1.5, 0, TAU); ctx.fill();
    ctx.restore();

    const pal = side < 0
      ? { a: '#f4e6ff', b: '#c7a1ff', c: '#ff9fd0', d: '#9b78e6', glow: 'rgba(200,165,255,' }
      : { a: '#fff6dc', b: '#ffc98a', c: '#ffa6c4', d: '#e59a4a', glow: 'rgba(255,205,140,' };

    const outer = () => {
      ctx.beginPath();
      ctx.moveTo(cx - hw, gy); ctx.lineTo(cx - hw, gy - hh + hw);
      ctx.arc(cx, gy - hh + hw, hw, Math.PI, 0, false);
      ctx.lineTo(cx + hw, gy); ctx.closePath();
    };
    const t = hw * 0.20;
    const hw2 = hw - t, hh2 = hh - t;
    const inner = () => {
      ctx.beginPath();
      ctx.moveTo(cx - hw2, gy); ctx.lineTo(cx - hw2, gy - hh2 + hw2);
      ctx.arc(cx, gy - hh2 + hw2, hw2, Math.PI, 0, false);
      ctx.lineTo(cx + hw2, gy); ctx.closePath();
    };

    // 프레임 글로우
    ctx.save();
    ctx.shadowColor = (side < 0 ? 'rgba(190,150,255,.9)' : 'rgba(255,205,130,.9)'); ctx.shadowBlur = 18 * Math.min(1, k * 1.6);
    outer();
    ctx.fillStyle = Lg(ctx, cx - hw, 0, cx + hw, 0, [[0, pal.a], [0.28, pal.b], [0.52, pal.c], [0.76, pal.b], [1, pal.d]]);
    ctx.fill();
    ctx.restore();
    // 프레임 음영/광택
    ctx.save(); outer(); ctx.clip();
    ctx.fillStyle = Lg(ctx, 0, gy - hh, 0, gy, [[0, 'rgba(255,255,255,.55)'], [0.35, 'rgba(255,255,255,.08)'], [1, 'rgba(70,40,120,.20)']]);
    ctx.fillRect(cx - hw - 4, gy - hh - 4, hw * 2 + 8, hh + 8);
    // 세로 광택
    ctx.fillStyle = Lg(ctx, cx - hw, 0, cx, 0, [[0, 'rgba(255,255,255,.42)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(cx - hw, gy - hh, hw * 0.42, hh);
    ctx.restore();
    outer(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = Math.max(1.2, hw * 0.045); ctx.stroke();

    // 입구 (포털)
    inner();
    ctx.fillStyle = Lg(ctx, 0, gy - hh, 0, gy, [[0, 'rgba(255,255,255,.80)'], [0.45, (side < 0 ? 'rgba(238,226,255,.52)' : 'rgba(255,244,224,.52)')], [1, 'rgba(255,255,255,.36)']]);
    ctx.fill();
    ctx.save(); inner(); ctx.clip();
    // 포털 안쪽 빛줄기
    ctx.fillStyle = Rg(ctx, cx, gy - hh * 0.52, 0, cx, gy - hh * 0.52, hw2 * 1.25, [[0, pal.glow + '0.42)'], [1, pal.glow + '0)']]);
    ctx.fillRect(cx - hw, gy - hh, hw * 2, hh);

    // 파츠 미리보기
    const pv = renderPreview(S.ch, gate, opt.v, 320);
    const psz = Math.min(hw2 * 2 * 0.95, hh2 * 0.82);
    const py = gy - hh2 * 0.52;
    if (pv) ctx.drawImage(pv, cx - psz / 2, py - psz / 2, psz, psz);
    ctx.restore();

    // 입구 안쪽 테두리
    inner(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = Math.max(1, hw * 0.03); ctx.stroke();
    inner(); ctx.strokeStyle = pal.d; ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(0.8, hw * 0.014); ctx.stroke(); ctx.globalAlpha = 1;

    // 꼭대기 보석
    if (hw > 26) {
      const gx = cx, gyy = gy - hh + hw * 0.02, gs = hw * 0.13;
      ctx.beginPath(); ctx.moveTo(gx, gyy - gs); ctx.lineTo(gx + gs * 0.8, gyy); ctx.lineTo(gx, gyy + gs); ctx.lineTo(gx - gs * 0.8, gyy); ctx.closePath();
      ctx.fillStyle = Lg(ctx, gx - gs, gyy - gs, gx + gs, gyy + gs, [[0, '#ffffff'], [0.5, side < 0 ? '#c6b2ff' : '#ffe09a'], [1, side < 0 ? '#8462e0' : '#e09a45']]);
      ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    // 기둥 받침
    if (hw > 14) {
      for (const s2 of [-1, 1]) {
        const bx = cx + s2 * (hw - t * 0.5);
        ctx.save(); rr(ctx, bx - t * 0.72, gy - t * 0.5, t * 1.44, t * 0.62, t * 0.2);
        ctx.fillStyle = Lg(ctx, bx - t, 0, bx + t, 0, [[0, pal.a], [0.5, pal.b], [1, pal.d]]); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
      }
    }

    // 반짝이
    const sd = pr.seed * 13 + (side < 0 ? 1 : 7);
    for (let i = 0; i < 5; i++) {
      const a = sd + i * 2.3;
      const sx = cx + Math.cos(a + S.t * 0.6) * hw * (1.15 + 0.2 * Math.sin(a * 3));
      const sy = gy - hh * (0.25 + 0.5 * ((i * 0.37 + 0.2 + pr.seed * 0.11) % 1)) + Math.sin(S.t * 1.7 + i) * 6;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(S.t * 3.1 + i * 1.7 + sd));
      star4(ctx, sx, sy, hw * (0.07 + 0.05 * (i % 3)) * (0.7 + tw * 0.5), 'rgba(255,255,255,' + (0.9 * tw * near) + ')');
    }

    // 이름표 (문 앞 바닥 위) — 멀리서 다가올 때부터 읽히게, 문을 지나면 사라진다
    const labelA = !pr.done ? Math.min(1, Math.max(0, (0.96 - k) / 0.16)) : 0;
    if (hw > 17 && labelA > 0.02) {
      const txt = T(opt.name);
      let fs = Math.max(12.5, Math.min(hw * 0.30, 21.5));
      ctx.save();
      ctx.globalAlpha = labelA;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      /* 긴 이름(영문 등)도 이웃 관문 이름표와 겹치지 않게 글자 크기를 자동으로 줄인다 */
      const sepX = Math.abs(cx - P(-side * LANE_X, pr.z).x);
      const maxLabelW = Math.max(70, Math.min(S.W * 0.46, sepX * 0.92));
      ctx.font = '700 ' + fs + "px 'Jua', 'Pretendard', sans-serif";
      let tw2 = ctx.measureText(txt).width + fs * 1.35;
      while (tw2 > maxLabelW && fs > 9) {
        fs = Math.max(9, fs - 0.5);
        ctx.font = '700 ' + fs + "px 'Jua', 'Pretendard', sans-serif";
        tw2 = ctx.measureText(txt).width + fs * 1.35;
      }
      /* 두 관문 이름표가 겹칠 만큼 가까울 때는 살짝 위아래로 비켜 그린다 (부드럽게) */
      const sep = Math.abs(cx - P(-side * LANE_X, pr.z).x);
      const near = tw2 * 1.05;
      const shift = sep < near ? (1 - sep / near) * fs * 1.05 : 0;
      let ly = gy + fs * 0.95 + (side < 0 ? -shift : shift);
      rr(ctx, cx - tw2 / 2, ly - fs * 0.82, tw2, fs * 1.64, fs * 0.82);
      ctx.fillStyle = side < 0 ? 'rgba(255,255,255,.97)' : 'rgba(255,252,244,.97)'; ctx.fill();
      ctx.save();
      ctx.shadowColor = 'rgba(70,32,110,.30)'; ctx.shadowBlur = fs * 0.55; ctx.shadowOffsetY = fs * 0.12;
      ctx.strokeStyle = side < 0 ? 'rgba(138,98,220,.85)' : 'rgba(208,138,58,.85)';
      ctx.lineWidth = Math.max(1.6, fs * 0.11); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = side < 0 ? '#54279c' : '#8a4b10';
      ctx.fillText(txt, cx, ly + 0.5);
      ctx.restore();
    }
  }

  function drawBurst(ctx, b) {
    const p = (S.t - b.t0) / 1.0;
    if (p < 0 || p > 1) return;
    const e = 1 - Math.pow(1 - p, 3);
    ctx.save();
    // 링
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.9 * (1 - p)) + ')';
    ctx.lineWidth = Math.max(1.5, 7 * (1 - p));
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * (0.45 + 0.95 * e), b.r * (0.55 + 1.05 * e), 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = (b.oi ? 'rgba(255,214,130,' : 'rgba(206,176,255,') + (0.85 * (1 - p)) + ')';
    ctx.lineWidth = Math.max(1.2, 4 * (1 - p));
    ctx.beginPath(); ctx.ellipse(b.x, b.y, b.r * (0.3 + 0.7 * e), b.r * (0.4 + 0.8 * e), 0, 0, TAU); ctx.stroke();
    // 별가루
    for (let i = 0; i < 16; i++) {
      const a = i * 2.399 + b.t0 * 3;
      const d = b.r * (0.2 + 1.25 * e) * (0.72 + 0.3 * ((i * 7) % 3));
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d * 0.95 + p * p * 22;
      const sz = (5 + (i % 4) * 2.4) * (1 - p * 0.55);
      star4(ctx, x, y, sz, i % 3 === 0 ? '#fff7c8' : (i % 3 === 1 ? '#ffffff' : (b.oi ? '#ffd0e0' : '#d9c8ff')));
    }
    ctx.restore();
  }

  function drawAmbient(ctx, g) {
    const t = S.t;
    for (let i = 0; i < 14; i++) {
      const s1 = ((i * 0.618) % 1), s2 = ((i * 0.377 + 0.2) % 1);
      const x = (s1 * 1.1 - 0.05) * S.W + Math.sin(t * 0.4 + i) * 18;
      const y = ((s2 - t * 0.015 * (0.5 + s1)) % 1 + 1) % 1 * S.H;
      const tw = 0.25 + 0.6 * Math.abs(Math.sin(t * 1.6 + i * 2.1));
      star4(ctx, x, y, 2.5 + (i % 3) * 1.6, 'rgba(255,255,255,' + tw + ')');
    }
  }

  function step(now) {
    if (!S.active && !S.finished) { S.raf = 0; return; }
    if (!S.last) S.last = now;
    let dt = (now - S.last) / 1000; S.last = now;
    if (dt > 0.06) dt = 0.06;
    if (!S.paused && S.active) update(dt);
    draw();
    if (S.active) S.raf = requestAnimationFrame(step); else S.raf = 0;
  }

  /* ---------- 뒷모습 캐릭터 (3D 스프라이트 뒷모습 베이스) ---------- */
  function drawBackChar(ctx, ch, t) {
    ch = normalizeChar(ch);
    const rig = makeRig(ch);
    const D = window.SPR_DATA;
    if (!D) return;
    const plan = backSprPlan(ch);
    if (!D.sets[plan[0].s]) return;
    const L = ageLayout(ch.age);
    const H = rig.H;
    const ph = t * 9.4;
    const bob = Math.abs(Math.sin(ph)) * H * 0.016;
    const sway = Math.sin(ph * 0.5) * 0.045 + S.laneX * -0.14;
    // 바닥 그림자
    ctx.save();
    ctx.fillStyle = 'rgba(80,50,110,.24)';
    ctx.save(); ctx.scale(1, 0.16); ctx.beginPath(); ctx.arc(0, 10, H * 0.20, 0, TAU); ctx.fill(); ctx.restore();
    ctx.restore();

    ctx.save();
    ctx.translate(0, -bob);
    ctx.rotate(sway);
    // 달리며 흩날리는 잔상(발밑 잔광)
    ctx.save();
    ctx.fillStyle = Rg(ctx, 0, -H * 0.04, 0, 0, -H * 0.04, H * 0.34, [[0, 'rgba(255,236,250,.5)'], [1, 'rgba(255,236,250,0)']]);
    ctx.beginPath(); ctx.ellipse(0, -H * 0.04, H * 0.30, H * 0.07, 0, 0, TAU); ctx.fill();
    ctx.restore();
    drawSprSet(ctx, plan, L, { t: t * 1.15, sway: true, tone: ch.tone });
    if (ch.effect === 'petal') drawPetals(ctx, rig, t, 0.85, 5, 'front');
    if (ch.effect === 'stardust') drawStardust(ctx, rig, t, 0.9, 8, 'front');
    ctx.restore();
  }

  return {
    S: S, start: start, stop: stop, resize: resize, choose: choose,
    setPaused: function (p) { S.paused = p; S.last = 0; },
    get H() { return S.H; }
  };
})();
