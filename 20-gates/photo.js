/* =========================================================
   20개의 관문 — 포토존 씬 렌더러 & 캡처
   배경 4종 · 포즈 5종 · 필터 4종 · 소품 스티커 5종
   ========================================================= */
'use strict';

const Photo = (() => {
  const P = {
    active: false, cur: null, W: 0, H: 0, dpr: 1, cv: null, ctx: null,
    t: 0, last: 0, raf: 0, sheet: null, flash: 0
  };

  function resize() {
    if (!P.cv) return;
    const W = window.innerWidth, H = window.innerHeight;
    P.dpr = Math.min(2, window.devicePixelRatio || 1);
    P.W = W; P.H = H;
    P.cv.width = Math.round(W * P.dpr); P.cv.height = Math.round(H * P.dpr);
  }

  function open(cur) {
    P.cur = cur;
    P.active = true; P.sheet = null; P.flash = 0;
    resize();
    P.last = 0;
    if (!P.raf) P.raf = requestAnimationFrame(step);
  }
  function close() {
    P.active = false;
    if (P.raf) cancelAnimationFrame(P.raf);
    P.raf = 0;
  }
  function set(field, val) {
    if (!P.cur) return;
    P.cur[field] = val;
    if (P.cur.id) {
      try { Store.set('tg.char.' + P.cur.id, JSON.stringify(P.cur)); } catch (e) {}
    }
  }
  function step(now) {
    if (!P.active) { P.raf = 0; return; }
    if (!P.last) P.last = now;
    let dt = (now - P.last) / 1000; P.last = now;
    if (dt > 0.08) dt = 0.08;
    P.t += dt;
    if (P.flash > 0) P.flash = Math.max(0, P.flash - dt * 3.2);
    if (P.cv && P.cur) {
      const ctx = P.ctx;
      ctx.setTransform(P.dpr, 0, 0, P.dpr, 0, 0);
      renderScene(ctx, P.W, P.H, P.cur, P.t);
      if (P.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (P.flash * 0.9) + ')'; ctx.fillRect(0, 0, P.W, P.H); }
    }
    P.raf = requestAnimationFrame(step);
  }

  /* ---------- 씬 ---------- */
  // 9:16 보다 가로가 넓은 화면(태블릿·PC)에서는 가운데 9:16 무대만 그리고 양옆은 어둡게 채운다
  function renderScene(ctx, W, H, cur, t) {
    const wide = W / H > 9 / 16 + 0.001;
    if (!wide) { drawScene(ctx, W, H, cur, t); return; }
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const bg0 = BG_LIST.find(b => b.v === cur.bg) || BG_LIST[0];
    const im0 = bgImg(bg0.file);
    if (im0) drawCover(ctx, im0, 0, 0, W, H);
    ctx.fillStyle = 'rgba(40,22,64,.62)'; ctx.fillRect(0, 0, W, H);
    const sw = H * 9 / 16, ox = (W - sw) / 2;
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, 0, sw, H); ctx.clip();
    ctx.translate(ox, 0);
    drawScene(ctx, sw, H, cur, t);
    ctx.restore();
    ctx.restore();
  }
  function drawScene(ctx, W, H, cur, t) {
    const bg = BG_LIST.find(b => b.v === cur.bg) || BG_LIST[0];
    const img = bgImg(bg.file);
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (img) {
      drawCover(ctx, img, 0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#f8d8ec'); g.addColorStop(0.6, '#ffe9e0'); g.addColorStop(1, '#d9c8f5');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // 살짝 아래쪽 비네트로 캐릭터를 돋보이게
    const vg = ctx.createLinearGradient(0, H * 0.55, 0, H);
    vg.addColorStop(0, 'rgba(30,10,50,0)'); vg.addColorStop(1, 'rgba(30,10,50,.30)');
    ctx.fillStyle = vg; ctx.fillRect(0, H * 0.55, W, H * 0.45);

    const r = coverRect(img, W, H);
    const fx = r.x + bg.feet.x * r.w, fy = r.y + bg.feet.y * r.h;
    const rig0 = makeRig(cur.char);
    const chH = H * 0.575 * (rig0.H / 690);   // 나이별 실제 키에 맞춰 빛·그림자도 따라간다
    const scale = chH / rig0.H;

    // 캐릭터 뒤 은은한 빛
    const gl = ctx.createRadialGradient(fx, fy - chH * 0.5, chH * 0.04, fx, fy - chH * 0.5, chH * 0.72);
    gl.addColorStop(0, 'rgba(255,255,255,.36)'); gl.addColorStop(0.55, 'rgba(255,248,255,.12)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.ellipse(fx, fy - chH * 0.5, chH * 0.52, chH * 0.78, 0, 0, Math.PI * 2); ctx.fill();

    if (cur.pose === 'heart') {
      // 점프 포즈: 살짝 위로
      ctx.save(); ctx.translate(fx, fy - chH * 0.022); ctx.scale(scale, scale);
      drawCharacter(ctx, cur.char, { pose: 'heart', t: t, noShadow: true });
      ctx.restore();
      // 점프 그림자 (작게)
      ctx.save();
      ctx.fillStyle = 'rgba(50,25,80,.20)';
      ctx.translate(fx, fy + 4); ctx.scale(1, 0.16);
      ctx.beginPath(); ctx.arc(0, 0, chH * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 공중 하트들
      for (let i = 0; i < 4; i++) {
        const a = t * 0.9 + i * 1.6;
        const hx = fx + Math.cos(a) * chH * (0.26 + 0.05 * i), hy = fy - chH * (0.78 + 0.06 * i) + Math.sin(a * 1.3) * 8;
        const s = chH * (0.022 + 0.006 * (i % 2));
        ctx.save(); ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2.4 + i);
        heartPath(ctx, hx, hy, s);
        ctx.fillStyle = i % 2 ? '#ff9ec6' : '#ffd0e4'; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
        ctx.restore();
      }
    } else {
      ctx.save(); ctx.translate(fx, fy); ctx.scale(scale, scale);
      drawCharacter(ctx, cur.char, { pose: cur.pose, t: t });
      ctx.restore();
    }

    applyFilter(ctx, W, H, cur.filter, t);
    applySticker(ctx, W, H, cur.sticker, t);
    ctx.restore();
  }

  /* ---------- 필터 ---------- */
  function applyFilter(ctx, W, H, f, t) {
    if (!f || f === 'none') return;
    ctx.save();
    if (f === 'sunset') {
      // 따뜻한 노을
      ctx.globalCompositeOperation = 'soft-light';
      const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
      g.addColorStop(0, 'rgba(255,170,80,.55)'); g.addColorStop(0.55, 'rgba(255,130,110,.35)'); g.addColorStop(1, 'rgba(255,110,140,.25)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'screen';
      const r = ctx.createRadialGradient(W * 0.85, H * 0.14, 0, W * 0.85, H * 0.14, W * 0.85);
      r.addColorStop(0, 'rgba(255,214,140,.55)'); r.addColorStop(0.6, 'rgba(255,170,110,.18)'); r.addColorStop(1, 'rgba(255,150,100,0)');
      ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
    } else if (f === 'pastel') {
      // 몽환 파스텔
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, 'rgba(196,170,255,.34)'); g.addColorStop(0.5, 'rgba(255,190,225,.24)'); g.addColorStop(1, 'rgba(170,225,255,.32)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // 뿌연 꿈빛
      const c = ctx.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, W * 0.95);
      c.addColorStop(0, 'rgba(255,238,250,.46)'); c.addColorStop(0.55, 'rgba(236,220,255,.20)'); c.addColorStop(1, 'rgba(220,200,255,.04)');
      ctx.fillStyle = c; ctx.fillRect(0, 0, W, H);
      // 보케
      for (let i = 0; i < 9; i++) {
        const s1 = (i * 0.618) % 1, s2 = (i * 0.377 + 0.2) % 1;
        const bx = s1 * W + Math.sin(t * 0.4 + i) * 10, by = s2 * H * 0.8 + Math.cos(t * 0.3 + i * 2) * 10;
        const br = W * (0.05 + 0.09 * ((i * 7) % 5) / 5);
        const bg2 = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        bg2.addColorStop(0, 'rgba(255,255,255,.22)'); bg2.addColorStop(0.7, 'rgba(255,220,245,.12)'); bg2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'soft-light';
      const vg = ctx.createLinearGradient(0, H * 0.6, 0, H);
      vg.addColorStop(0, 'rgba(255,170,210,0)'); vg.addColorStop(1, 'rgba(255,140,190,.45)');
      ctx.fillStyle = vg; ctx.fillRect(0, H * 0.6, W, H * 0.4);
    } else if (f === 'sparkle') {
      // 반짝임
      ctx.globalCompositeOperation = 'screen';
      const r = ctx.createRadialGradient(W * 0.3, H * 0.25, 0, W * 0.3, H * 0.25, W * 1.0);
      r.addColorStop(0, 'rgba(255,235,175,.42)'); r.addColorStop(0.55, 'rgba(255,205,160,.14)'); r.addColorStop(1, 'rgba(255,190,150,0)');
      ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
      // 큰 보케
      for (let i = 0; i < 10; i++) {
        const s1 = (i * 0.618 + 0.07) % 1, s2 = (i * 0.377 + 0.11) % 1;
        const bx = s1 * W, by = s2 * H * 0.72, br = W * (0.03 + 0.06 * ((i * 5) % 4) / 4);
        const g2 = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        g2.addColorStop(0, 'rgba(255,246,200,.42)'); g2.addColorStop(0.6, 'rgba(255,225,160,.16)'); g2.addColorStop(1, 'rgba(255,225,160,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // 반짝 별
      for (let i = 0; i < 22; i++) {
        const s1 = (i * 0.618 + 0.15) % 1, s2 = (i * 0.377 + 0.31) % 1;
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.6 + i * 1.7));
        const x = s1 * W, y = s2 * H * 0.9, r2 = W * (0.012 + 0.022 * ((i * 3) % 4) / 4) * (0.6 + 0.6 * tw);
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r2 * 2.4);
        glow.addColorStop(0, 'rgba(255,250,220,' + (0.85 * tw) + ')'); glow.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r2 * 2.4, 0, Math.PI * 2); ctx.fill();
        star4(ctx, x, y, r2, 'rgba(255,255,255,' + tw + ')');
      }
    }
    ctx.restore();
  }

  /* ---------- 소품 스티커 ---------- */
  function applySticker(ctx, W, H, k, t) {
    if (!k || k === 'none') return;
    ctx.save();
    if (k === 'petal') {
      for (let i = 0; i < 26; i++) {
        const s1 = (i * 0.618) % 1, s2 = (i * 0.377 + 0.13) % 1;
        const x = s1 * W * 1.08 - W * 0.04 + Math.sin(t * 0.9 + i * 1.3) * W * 0.07;
        const y = ((s2 + t * 0.045 * (0.5 + s1)) % 1.05) * H * 1.1 - H * 0.06;
        const sz = W * (0.018 + 0.014 * s1) * (i % 5 === 0 ? 1.3 : 1);
        const rot = i * 1.7 + t * (0.6 + 0.5 * s1);
        petalPath(ctx, x, y, sz, rot);
        ctx.fillStyle = Lg(ctx, x - sz, y - sz, x + sz, y + sz, [[0, '#ffe6f1'], [0.5, '#ffa8cd'], [1, '#f27ea9']]);
        ctx.globalAlpha = 0.92; ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
      }
      // 앞쪽 큰 꽃잎 몇 장
      for (let i = 0; i < 6; i++) {
        const s1 = (i * 0.61 + 0.21) % 1;
        const x = s1 * W, y = H * (0.86 + 0.1 * ((i * 0.37) % 1)) + Math.sin(t + i) * 6;
        const sz = W * 0.035;
        petalPath(ctx, x, y, sz, i * 1.1 + t * 0.4);
        ctx.fillStyle = Lg(ctx, x - sz, y - sz, x + sz, y + sz, [[0, '#ffe0ee'], [1, '#f58fb6']]);
        ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    } else if (k === 'stardust') {
      for (let i = 0; i < 46; i++) {
        const s1 = (i * 0.618) % 1, s2 = (i * 0.377 + 0.07) % 1;
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(t * 3.0 + i * 1.9));
        const x = s1 * W + Math.sin(t * 0.7 + i) * 8, y = s2 * H * 0.96;
        const r = W * (0.006 + 0.013 * ((i * 3) % 5) / 5) * (0.7 + 0.5 * tw);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
        g.addColorStop(0, 'rgba(255,250,215,' + (0.9 * tw) + ')'); g.addColorStop(0.5, 'rgba(255,230,150,' + (0.3 * tw) + ')'); g.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, Math.PI * 2); ctx.fill();
        if (i % 2 === 0) star4(ctx, x, y, r * 1.9, i % 4 === 0 ? '#ffffff' : '#fff2bf');
      }
      // 큰 별 3개
      for (let i = 0; i < 3; i++) {
        const x = W * (0.14 + i * 0.36), y = H * (0.13 + (i % 2) * 0.07), r = W * 0.05;
        const tw = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.0 + i * 1.4));
        ctx.save(); ctx.shadowColor = 'rgba(255,235,160,.95)'; ctx.shadowBlur = 16;
        star5Path(ctx, x, y, r * tw, 0.2 + i); ctx.fillStyle = '#fff6cf'; ctx.fill(); ctx.restore();
        star5Path(ctx, x, y, r * tw, 0.2 + i); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
      }
    } else if (k === 'heart') {
      for (let i = 0; i < 16; i++) {
        const s1 = (i * 0.618) % 1, s2 = (i * 0.377 + 0.2) % 1;
        const x = s1 * W + Math.sin(t * 0.8 + i * 1.4) * W * 0.04;
        const y = ((1.08 - ((s2 + t * 0.035 * (0.5 + s1)) % 1.08)) * H * 1.02);
        const sz = W * (0.014 + 0.02 * ((i * 3) % 4) / 4);
        ctx.save(); ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 2.2 + i);
        heartPath(ctx, x, y, sz);
        ctx.fillStyle = Lg(ctx, x - sz, y - sz, x + sz, y + sz, [[0, '#ffd6e8'], [0.5, '#ff8fbd'], [1, '#ec5f98']]);
        ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();
      }
    } else if (k === 'rainbow') {
      const cx = W * 0.5, cy = H * 0.78, R0 = W * 1.02;
      const cols = ['rgba(255,140,160,.42)', 'rgba(255,190,120,.42)', 'rgba(255,240,150,.42)', 'rgba(160,235,180,.42)', 'rgba(150,205,255,.42)', 'rgba(200,170,255,.42)'];
      ctx.save(); ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < cols.length; i++) {
        ctx.strokeStyle = cols[i]; ctx.lineWidth = W * 0.03;
        ctx.beginPath(); ctx.arc(cx, cy, R0 - i * W * 0.03, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      }
      ctx.restore();
      // 양끝 구름
      for (const s of [-1, 1]) {
        const px = cx + s * R0 * Math.cos(Math.PI * 0.08), py = cy - R0 * Math.sin(Math.PI * 0.08) + W * 0.08;
        for (let i = 0; i < 4; i++) {
          const bx = px + (i - 1.5) * W * 0.07, by = py + (i % 2) * W * 0.02, br = W * 0.075;
          const g = ctx.createRadialGradient(bx, by - br * 0.2, 0, bx, by, br);
          g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.65, 'rgba(255,240,250,.8)'); g.addColorStop(1, 'rgba(255,240,250,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  /* ---------- 캡처 (900×1600 PNG, 9:16) ---------- */
  function captureCanvas() {
    const W = 900, H = 1600;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    renderScene(x, W, H, P.cur, P.t);
    return cv;
  }
  function captureBlob(cb) {
    const cv = captureCanvas();
    if (cv.toBlob) cv.toBlob(function (b) { cb(b); }, 'image/png');
    else {
      const u = cv.toDataURL('image/png');
      const bin = atob(u.split(',')[1]); const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      cb(new Blob([arr], { type: 'image/png' }));
    }
  }
  function capture() { return captureCanvas().toDataURL('image/png'); }

  return { P: P, resize: resize, open: open, close: close, set: set, renderScene: renderScene, capture: capture, captureBlob: captureBlob };
})();
