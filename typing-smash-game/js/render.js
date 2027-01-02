/* ============================================================
   타자 스매시: 번개 키보드 — Canvas 2D 렌더러
   별무리 우주 배경 · 에너지 쉴드 · 단어를 실은 운석 · 번개 스매시 이펙트
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};
  const TAU = Math.PI * 2;
  const FONT = '"Jua", "Pretendard", "Noto Sans KR", sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function fract(x) { return x - Math.floor(x); }
  function hash(n) { return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function mix(c1, c2, t) {
    return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.w = 0; this.h = 0; this.dpr = 1;
      this.view = { left: 0, top: 0, right: 0, bottom: 0 };
      this.stars = [];
      this.bolts = [];
      this.rings = [];
      this.parts = [];
      this.popups = [];
      this._bg = null;
      this._layouts = new Map();
      this.shakeAmp = 0; this.shakeT = 0; this.shakeDur = 0.3;
      this.shieldFlash = 0;
      this.flash = 0;
      this.errFlash = 0;
      this.racePulse = 0;
      this.time = 0;
    }

    resize(w, h, dpr) {
      this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = dpr || 1;
      const c = this.canvas;
      const pw = Math.round(this.w * this.dpr), ph = Math.round(this.h * this.dpr);
      if (c.width !== pw) c.width = pw;
      if (c.height !== ph) c.height = ph;
      if (c.style) { c.style.width = this.w + 'px'; c.style.height = this.h + 'px'; }
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this._bg = null;
      this._layouts.clear();
      // 별 만들기
      const count = clamp(Math.round((this.w * this.h) / 5200), 70, 260);
      this.stars = [];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          r: 0.5 + Math.random() * 1.5,
          p: Math.random() * TAU,
          sp: 0.6 + Math.random() * 2.2,
          a: 0.35 + Math.random() * 0.55,
          c: Math.random() < 0.22 ? [160, 225, 255] : (Math.random() < 0.15 ? [255, 226, 160] : [255, 255, 255])
        });
      }
    }

    setView(v) {
      const nv = {
        left: Math.round(v.left || 0), top: Math.round(v.top || 0),
        right: Math.round(v.right == null ? this.w : v.right),
        bottom: Math.round(v.bottom == null ? this.h : v.bottom)
      };
      if (nv.left !== this.view.left || nv.top !== this.view.top || nv.right !== this.view.right || nv.bottom !== this.view.bottom) {
        this.view = nv;
        if (this._layouts.size > 160) this._layouts.clear();
      }
    }

    get viewW() { return Math.max(1, this.view.right - this.view.left); }
    get viewH() { return Math.max(1, this.view.bottom - this.view.top); }
    get scale() { return clamp(this.viewW / 460, 0.8, 1.3); }

    meteorPix(nx, ny) {
      const v = this.view;
      const padTop = v.top + 18;
      const sy = v.bottom - 6;
      const usable = Math.max(1, (v.right - v.left) - 44);
      return { x: v.left + 22 + nx * usable, y: padTop + (sy - padTop) * ny };
    }

    // ── 이벤트 → 이펙트 ──────────────────────────────────────
    shake(amp, dur) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = dur; this.shakeDur = dur; }

    addBolt(x1, y1, x2, y2, opt) {
      opt = opt || {};
      const n = 9;
      const pts = [{ x: x1, y: y1 }];
      const jitter = opt.jitter == null ? 20 : opt.jitter;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        pts.push({ x: lerp(x1, x2, t) + (Math.random() * 2 - 1) * jitter, y: lerp(y1, y2, t) + (Math.random() * 2 - 1) * 7 });
      }
      pts.push({ x: x2, y: y2 });
      this.bolts.push({ pts: pts, t: 0, life: opt.life || 0.24, w: opt.w || 5, color: opt.color || [125, 238, 255] });
      // 갈래 번개
      if (opt.branch !== false) {
        const k = 2 + Math.floor(Math.random() * 2);
        for (let b = 0; b < k; b++) {
          const from = pts[3 + Math.floor(Math.random() * 4)];
          const dir = Math.random() < 0.5 ? -1 : 1;
          const bp = [{ x: from.x, y: from.y }];
          let bx = from.x, by = from.y;
          for (let s = 0; s < 3; s++) {
            bx += dir * (10 + Math.random() * 18);
            by += 10 + Math.random() * 16;
            bp.push({ x: bx, y: by });
          }
          this.bolts.push({ pts: bp, t: 0, life: 0.17, w: 2.2, color: opt.color || [125, 238, 255] });
        }
      }
    }

    addRing(x, y, color, r1, life, w) {
      this.rings.push({ x: x, y: y, t: 0, life: life || 0.48, r0: 6, r1: r1 || 96, color: color || [125, 238, 255], w: w || 4 });
    }

    addParts(x, y, n, color, speed) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const sp = (speed || 150) * (0.35 + Math.random() * 0.9);
        this.parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          t: 0, life: 0.35 + Math.random() * 0.4,
          size: 1.6 + Math.random() * 2.8,
          color: color || [125, 238, 255], grav: 160
        });
      }
    }

    addPopup(x, y, text, color, size, life) {
      this.popups.push({ x: x, y: y, text: text, t: 0, life: life || 0.95, color: color || '#ffe66d', size: size || 28 });
    }

    push(e, engine) {
      const v = this.view;
      const sc = this.scale;
      if (e.type === 'smash') {
        const p = this.meteorPix(e.x, e.y);
        this.addBolt(v.left + v.right * 0.5 * 0.6 + Math.random() * this.viewW * 0.25, v.top - 10, p.x, p.y, { w: 5.5, jitter: 22 });
        this.addBolt(p.x + (Math.random() * 80 - 40), v.top - 10, p.x, p.y, { w: 3, jitter: 12, branch: false, life: 0.18 });
        this.addRing(p.x, p.y, [125, 238, 255], 104 * sc, 0.5, 5);
        this.addRing(p.x, p.y, [255, 226, 109], 62 * sc, 0.38, 3);
        this.addParts(p.x, p.y, 22, [125, 238, 255], 210);
        this.addParts(p.x, p.y, 10, [255, 214, 102], 150);
        const popX = clamp(p.x, v.left + 70, v.right - 70);
        const popY = Math.max(v.top + 68, p.y - 26 * sc);
        this.addPopup(popX, popY, '+' + e.points, '#ffe66d', Math.round((30 + Math.min(12, e.combo)) * sc));
        if (e.combo >= 2) this.addPopup(popX, popY + 34 * sc, '×' + e.mult.toFixed(1) + ' 콤보', '#7df3ff', Math.round(20 * sc), 0.8);
        this.shake(8 + Math.min(8, e.combo * 0.4), 0.28);
        this.flash = Math.max(this.flash, 0.85);
      } else if (e.type === 'shieldHit') {
        const p = this.meteorPix(e.x, 1);
        this.addRing(p.x, v.bottom - 6, [255, 92, 122], 96 * sc, 0.5, 5);
        this.addParts(p.x, v.bottom - 14, 18, [255, 120, 90], 180);
        this.addPopup(p.x, v.bottom - 46 * sc, '쉴드 -20', '#ff8099', Math.round(26 * sc));
        this.shake(13, 0.4);
        this.shieldFlash = 1;
        this.flash = Math.max(this.flash, 0.5);
      } else if (e.type === 'complete') {
        const n = (engine && engine.completed) || 1;
        const x = v.left + this.viewW * (0.24 + fract(n * 0.37) * 0.52);
        const y = v.top + this.viewH * (0.26 + fract(n * 0.23) * 0.3);
        this.addBolt(v.left + this.viewW * (0.3 + Math.random() * 0.4), v.top - 10, x, y, { w: 5, jitter: 20 });
        this.addRing(x, y, [125, 238, 255], 110 * sc, 0.5, 5);
        this.addRing(x, y, [167, 139, 250], 70 * sc, 0.4, 3);
        this.addParts(x, y, 18, [125, 238, 255], 200);
        this.addPopup(x, y - 18 * sc, '+' + e.points, '#ffe66d', Math.round((28 + Math.min(12, e.combo)) * sc));
        if (e.combo >= 2) this.addPopup(x, y + 16 * sc, '×' + e.mult.toFixed(1) + ' 콤보', '#7df3ff', Math.round(20 * sc), 0.8);
        this.racePulse = 1;
        this.shake(5 + Math.min(5, e.combo * 0.25), 0.2);
        this.flash = Math.max(this.flash, 0.6);
      } else if (e.type === 'comboMilestone') {
        const cx = v.left + this.viewW / 2;
        const cy = v.top + this.viewH * 0.3;
        this.addPopup(cx, cy, '콤보 ×' + e.combo + '!', '#ffd23f', Math.round(36 * sc), 1.1);
        this.addRing(cx, cy, [255, 210, 63], 130 * sc, 0.6, 4);
        this.flash = Math.max(this.flash, 0.5);
      } else if (e.type === 'wave') {
        const cx = v.left + this.viewW / 2;
        this.addPopup(cx, v.top + 34, '웨이브 ' + e.wave + ' 시작!', '#b9a7ff', Math.round(30 * sc), 1.3);
      } else if (e.type === 'over') {
        if (e.reason === 'shield') {
          const cx = v.left + this.viewW / 2;
          this.addRing(cx, v.bottom - 6, [255, 92, 122], Math.max(this.viewW, 260) * 0.62, 0.7, 6);
          this.addParts(cx, v.bottom - 20, 30, [255, 120, 90], 240);
          this.shake(16, 0.5);
        }
      } else if (e.type === 'error') {
        this.errFlash = 1;
      }
      void engine;
    }

    // ── 텍스트 줄바꿈 레이아웃 ───────────────────────────────
    layoutText(text, font, maxWidth) {
      const key = font + '|' + maxWidth + '|' + text;
      const hit = this._layouts.get(key);
      if (hit) return hit;
      const ctx = this.ctx;
      ctx.font = font;
      const size = parseInt(font, 10) || 20;
      const lineH = Math.round(size * 1.26);
      const lines = [];
      if (text.length * size * 0.62 <= maxWidth || text.indexOf(' ') < 0) {
        // 한 줄에 들어가거나 띄어쓰기가 없으면 한 줄 (넘치면 글자 단위로 자름)
        if (ctx.measureText(text).width <= maxWidth) {
          lines.push({ start: 0, text: text, width: ctx.measureText(text).width });
        } else {
          let start = 0;
          while (start < text.length) {
            let end = start + 1;
            while (end <= text.length && ctx.measureText(text.slice(start, end)).width <= maxWidth) end++;
            end = Math.max(start + 1, end - 1);
            lines.push({ start: start, text: text.slice(start, end), width: ctx.measureText(text.slice(start, end)).width });
            start = end;
          }
        }
      } else {
        const words = text.split(' ');
        let pos = 0, cur = '', curStart = 0;
        for (let i = 0; i < words.length; i++) {
          const w = words[i];
          const trial = cur ? cur + ' ' + w : w;
          if (ctx.measureText(trial).width <= maxWidth || !cur) {
            if (!cur) curStart = pos;
            cur = trial;
          } else {
            lines.push({ start: curStart, text: cur, width: ctx.measureText(cur).width });
            cur = w;
            curStart = pos + 1; // 공백 하나 건너뜀
          }
          pos += w.length + 1;
        }
        if (cur) lines.push({ start: curStart, text: cur, width: ctx.measureText(cur).width });
      }
      let width = 0;
      for (const l of lines) width = Math.max(width, l.width);
      const lay = { lines: lines, width: width, height: lines.length * lineH, lineH: lineH, size: size };
      this._layouts.set(key, lay);
      return lay;
    }

    // ── 배경 ────────────────────────────────────────────────
    drawBackground(ctx, time) {
      const W = this.w, H = this.h;
      if (!this._bg) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#070a24');
        g.addColorStop(0.5, '#0c1136');
        g.addColorStop(1, '#141a52');
        const n1 = ctx.createRadialGradient(W * 0.86, H * 0.1, 0, W * 0.86, H * 0.1, Math.max(W, H) * 0.72);
        n1.addColorStop(0, 'rgba(124, 77, 255, 0.30)');
        n1.addColorStop(0.55, 'rgba(124, 77, 255, 0.08)');
        n1.addColorStop(1, 'rgba(124, 77, 255, 0)');
        const n2 = ctx.createRadialGradient(W * 0.08, H * 0.9, 0, W * 0.08, H * 0.9, Math.max(W, H) * 0.8);
        n2.addColorStop(0, 'rgba(0, 176, 255, 0.22)');
        n2.addColorStop(0.55, 'rgba(0, 176, 255, 0.05)');
        n2.addColorStop(1, 'rgba(0, 176, 255, 0)');
        this._bg = { g: g, n1: n1, n2: n2 };
      }
      ctx.fillStyle = this._bg.g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = this._bg.n1; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = this._bg.n2; ctx.fillRect(0, 0, W, H);

      // 별
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * s.sp + s.p);
        ctx.fillStyle = rgba(s.c, s.a * tw);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
      // 가끔 별똥별 (잔잔한 배경용)
      const cyc = fract(time / 4.2);
      if (cyc < 0.14) {
        const t = cyc / 0.14;
        const sx = W * (0.15 + hash(Math.floor(time / 4.2)) * 0.6), sy = H * (0.06 + hash(Math.floor(time / 4.2) + 3) * 0.2);
        const dx = 140 * t, dy = 60 * t;
        const grd = ctx.createLinearGradient(sx, sy, sx + dx + 2, sy + dy + 2);
        grd.addColorStop(0, 'rgba(255,255,255,0)');
        grd.addColorStop(1, 'rgba(180,235,255,' + (0.9 * Math.sin(t * Math.PI)) + ')');
        ctx.strokeStyle = grd; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + dx, sy + dy); ctx.stroke();
      }
    }

    // ── 쉴드 ────────────────────────────────────────────────
    drawShield(ctx, engine, time) {
      const v = this.view;
      const sy = v.bottom - 6;
      const x0 = v.left + 6, x1 = v.right - 6;
      const C = TS.data.CONFIG;
      const hp = clamp(engine.shield / C.smashShield, 0, 1);
      const col = mix([255, 84, 112], [95, 232, 255], hp);
      const fl = this.shieldFlash;
      ctx.save();
      // 에너지 벽
      const wall = ctx.createLinearGradient(0, sy - 40, 0, sy);
      wall.addColorStop(0, rgba(col, 0));
      wall.addColorStop(1, rgba(col, 0.26 + fl * 0.4));
      ctx.fillStyle = wall;
      ctx.fillRect(x0, sy - 40, x1 - x0, 40);
      // 물결 치는 쉴드 선
      ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = 16 + fl * 34;
      ctx.strokeStyle = rgba(mix(col, [255, 255, 255], fl * 0.6), 0.96);
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 6) {
        const y = sy + Math.sin(x * 0.034 + time * 5.2) * 2.2;
        if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // 구간 표시
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let x = x0 + 20; x < x1 - 6; x += 46) ctx.fillRect(x - 1, sy - 7, 2, 14);
      ctx.restore();
    }

    // ── 운석 + 단어 카드 ─────────────────────────────────────
    drawMeteor(ctx, engine, m, time, k) {
      const p = this.meteorPix(m.x, m.y);
      const r = (m.sentence ? 19 : 25) * k;
      const locked = engine.lockedId === m.id;
      const matched = locked ? TS.util.commonChars(m.text, engine.input) : 0;
      const dim = engine.input !== '' && !locked && engine.valid;

      // 꼬리 불꽃
      ctx.save();
      for (let j = 5; j >= 1; j--) {
        const ty = p.y - r * 0.85 - j * r * 0.52;
        const tr = r * (0.78 - j * 0.11);
        const tg = ctx.createRadialGradient(p.x, ty, 0, p.x, ty, Math.max(1, tr));
        tg.addColorStop(0, 'rgba(255, 205, 110, ' + (0.5 - j * 0.075) + ')');
        tg.addColorStop(0.6, 'rgba(255, 120, 60, ' + (0.26 - j * 0.04) + ')');
        tg.addColorStop(1, 'rgba(255, 90, 60, 0)');
        ctx.fillStyle = tg;
        ctx.beginPath(); ctx.arc(p.x + Math.sin(time * 9 + m.id + j) * 3, ty, Math.max(1, tr), 0, TAU); ctx.fill();
      }
      ctx.restore();

      // 잠금 빔 (운석 → 쉴드)
      if (locked) {
        const sy = this.view.bottom - 6;
        const beam = ctx.createLinearGradient(0, p.y + r, 0, sy);
        beam.addColorStop(0, 'rgba(99,241,255,0.34)');
        beam.addColorStop(1, 'rgba(99,241,255,0.02)');
        ctx.save();
        ctx.strokeStyle = beam; ctx.lineWidth = 3; ctx.setLineDash([5, 9]); ctx.lineDashOffset = -time * 46;
        ctx.beginPath(); ctx.moveTo(p.x, p.y + r + 4); ctx.lineTo(p.x, sy); ctx.stroke();
        ctx.restore();
      }

      // 잠금 링
      if (locked) {
        ctx.save();
        ctx.strokeStyle = '#63f1ff';
        ctx.shadowColor = '#63f1ff'; ctx.shadowBlur = 16;
        ctx.lineWidth = 3;
        ctx.setLineDash([11, 8]); ctx.lineDashOffset = -time * 50;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 10, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      // 운석 몸통
      ctx.save();
      ctx.globalAlpha = dim ? 0.62 : 1;
      ctx.translate(p.x, p.y);
      ctx.rotate(m.rot);
      ctx.shadowColor = locked ? '#63f1ff' : '#ff7a3c';
      ctx.shadowBlur = locked ? 24 : 16;
      const bg = ctx.createRadialGradient(-r * 0.35, -r * 0.38, r * 0.1, 0, 0, r);
      bg.addColorStop(0, '#ffeab4');
      bg.addColorStop(0.32, '#ffa24f');
      bg.addColorStop(0.7, '#cf4f3d');
      bg.addColorStop(1, '#5a1d3f');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // 크레이터
      const hs = hash(m.id * 7.3);
      ctx.fillStyle = 'rgba(90, 26, 52, 0.5)';
      for (let c = 0; c < 3; c++) {
        const a = hs * TAU + c * 2.2;
        const d = r * (0.22 + c * 0.16);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.2 - c * 0.035), 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255, 228, 180, 0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, r - 0.8, Math.PI * 0.95, Math.PI * 1.6); ctx.stroke();
      ctx.restore();

      // 단어 카드
      ctx.save();
      ctx.globalAlpha = dim ? 0.72 : 1;
      const size = Math.max(m.sentence ? 15.5 : 20, Math.round((m.sentence ? 17.5 : 24.5) * k));
      const font = size + 'px ' + FONT;
      const maxTextW = m.sentence ? Math.min(this.viewW - 40, 430 * k) : Math.min(this.viewW - 40, 300 * k);
      const lay = this.layoutText(m.text, font, maxTextW);
      const padX = 12, padY = 7;
      const cw = lay.width + padX * 2;
      const ch = lay.height + padY * 2;
      const v = this.view;
      let cx = clamp(p.x - cw / 2, v.left + 6, Math.max(v.left + 6, v.right - 6 - cw));
      let cy = p.y + r + 12;
      if (cy + ch > v.bottom - 14) cy = p.y - r - 12 - ch;
      cy = Math.max(v.top + 2, cy);

      roundRect(ctx, cx, cy, cw, ch, 12);
      ctx.fillStyle = locked ? 'rgba(16, 28, 74, 0.95)' : 'rgba(8, 11, 36, 0.88)';
      ctx.fill();
      ctx.lineWidth = locked ? 2.4 : 1.4;
      ctx.strokeStyle = locked ? '#63f1ff' : 'rgba(140, 170, 255, 0.5)';
      if (locked) { ctx.shadowColor = 'rgba(99,241,255,0.8)'; ctx.shadowBlur = 12; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.font = font;
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      const restColor = locked ? '#ffffff' : '#f2f6ff';
      const typedColor = '#3ee6ff';
      for (let i = 0; i < lay.lines.length; i++) {
        const ln = lay.lines[i];
        const lx = cx + (cw - ln.width) / 2;
        const ly = cy + padY + size * 0.84 + i * lay.lineH;
        ctx.fillStyle = restColor;
        ctx.fillText(ln.text, lx, ly);
        const n = clamp(matched - ln.start, 0, ln.text.length);
        if (n > 0) {
          const pw = ctx.measureText(ln.text.slice(0, n)).width;
          ctx.save();
          ctx.beginPath();
          ctx.rect(lx - 2, ly - size, pw + 4, size * 1.5);
          ctx.clip();
          ctx.fillStyle = typedColor;
          ctx.fillText(ln.text, lx, ly);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    drawSmash(ctx, engine, time) {
      this.drawShield(ctx, engine, time);
      const k = this.scale;
      for (const m of engine.meteors) this.drawMeteor(ctx, engine, m, time, k);
    }

    // ── 레이스 연출 ──────────────────────────────────────────
    drawRace(ctx, engine, time, dt) {
      const v = this.view;
      const cx = v.left + this.viewW / 2, cy = v.top + this.viewH / 2;
      const boost = 1 + Math.min(1.8, (engine.combo || 0) * 0.07);
      this.racePulse = Math.max(0, this.racePulse - dt * 2.2);

      // 중앙 포탈 글로우
      const glowR = Math.min(this.viewW, this.viewH) * (0.36 + this.racePulse * 0.1);
      const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR);
      gg.addColorStop(0, 'rgba(99, 241, 255, ' + (0.14 + this.racePulse * 0.2) + ')');
      gg.addColorStop(0.55, 'rgba(110, 110, 255, 0.07)');
      gg.addColorStop(1, 'rgba(110, 110, 255, 0)');
      ctx.fillStyle = gg;
      ctx.fillRect(v.left, v.top, this.viewW, this.viewH);

      // 워프 속도선
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 48; i++) {
        const hx = hash(i * 1.37 + 0.11), hy = hash(i * 2.71 + 0.53), hs = hash(i * 3.91 + 0.29);
        const x = v.left + hx * this.viewW;
        const len = (18 + hs * 70) * (0.7 + boost * 0.4);
        const sp = (0.12 + hs * 0.3) * boost;
        const y = v.top + fract(hy + time * sp) * (this.viewH + len) - len;
        const a = (0.10 + hs * 0.24) * (0.6 + this.racePulse * 0.8);
        const lg = ctx.createLinearGradient(0, y, 0, y + len);
        lg.addColorStop(0, 'rgba(150, 225, 255, 0)');
        lg.addColorStop(1, 'rgba(150, 225, 255, ' + a + ')');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1 + hs * 1.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + len); ctx.stroke();
      }
      ctx.restore();

      // 펄스 링
      if (this.racePulse > 0.02) {
        ctx.save();
        ctx.globalAlpha = this.racePulse * 0.8;
        ctx.strokeStyle = '#63f1ff';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#63f1ff'; ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(this.viewW, this.viewH) * (0.2 + (1 - this.racePulse) * 0.3), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ── 이펙트 렌더 ──────────────────────────────────────────
    drawFx(ctx, dt) {
      // 번개
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.t += dt;
        if (b.t >= b.life) { this.bolts.splice(i, 1); continue; }
        const a = 1 - b.t / b.life;
        ctx.save();
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = rgba(b.color, a); ctx.shadowBlur = 24;
        ctx.strokeStyle = rgba(b.color, a * 0.4); ctx.lineWidth = b.w * 2.4;
        ctx.beginPath();
        for (let j = 0; j < b.pts.length; j++) { const p = b.pts[j]; if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); }
        ctx.stroke();
        ctx.shadowBlur = 8;
        ctx.strokeStyle = rgba([175, 244, 255], a * 0.92); ctx.lineWidth = b.w * 1.15;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = Math.max(1.3, b.w * 0.52);
        ctx.stroke();
        ctx.restore();
      }
      // 충격파 링
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.t += dt;
        if (r.t >= r.life) { this.rings.splice(i, 1); continue; }
        const t = r.t / r.life;
        const e = 1 - Math.pow(1 - t, 3);
        const rad = lerp(r.r0, r.r1, e);
        const a = (1 - t) * 0.9;
        ctx.save();
        ctx.strokeStyle = rgba(r.color, a);
        ctx.shadowColor = rgba(r.color, a); ctx.shadowBlur = 16;
        ctx.lineWidth = Math.max(1, r.w * (1 - t));
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      // 파티클
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.t += dt;
        if (p.t >= p.life) { this.parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const a = 1 - p.t / p.life;
        ctx.fillStyle = rgba(p.color, a);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.4 + a * 0.6)), 0, TAU); ctx.fill();
      }
      // 점수 팝업
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.t += dt;
        if (p.t >= p.life) { this.popups.splice(i, 1); continue; }
        const t = p.t / p.life;
        const popIn = Math.min(1, p.t / 0.16);
        const sc = popIn < 1 ? 1.35 - 0.35 * popIn : 1;
        const alpha = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
        const y = p.y - 44 * t;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, y);
        ctx.scale(sc, sc);
        ctx.font = '700 ' + p.size + 'px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(6, 8, 26, 0.92)'; ctx.lineWidth = Math.max(4, p.size * 0.22);
        ctx.strokeText(p.text, 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      }
    }

    // ── 메인 렌더 ────────────────────────────────────────────
    render(engine, time, dt) {
      const ctx = this.ctx;
      const W = this.w, H = this.h;
      dt = dt || 0;
      this.time = time;

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      if (this.shakeT > 0) {
        this.shakeT = Math.max(0, this.shakeT - dt);
        const a = this.shakeAmp * (this.shakeT / this.shakeDur);
        ctx.translate((Math.random() * 2 - 1) * a, (Math.random() * 2 - 1) * a);
      }
      this.drawBackground(ctx, time);

      if (engine.mode === 'race' && engine.state !== 'idle') {
        this.drawRace(ctx, engine, time, dt);
      } else {
        this.drawSmash(ctx, engine, time);
      }
      this.drawFx(ctx, dt);
      ctx.restore();

      // 화면 플래시
      if (this.flash > 0) {
        ctx.fillStyle = 'rgba(160, 215, 255, ' + (this.flash * 0.22) + ')';
        ctx.fillRect(0, 0, W, H);
        this.flash = Math.max(0, this.flash - dt * 5.5);
      }
      // 오타 가장자리 붉은 숨결
      if (this.errFlash > 0) {
        const a = this.errFlash * 0.36;
        const edge = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
        edge.addColorStop(0, 'rgba(255, 60, 100, 0)');
        edge.addColorStop(1, 'rgba(255, 60, 100, ' + a + ')');
        ctx.fillStyle = edge;
        ctx.fillRect(0, 0, W, H);
        this.errFlash = Math.max(0, this.errFlash - dt * 3.2);
      }
      // 쉴드 피격 잔광
      if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.6);
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }
  }

  TS.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
