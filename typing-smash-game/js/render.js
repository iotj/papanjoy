/* ============================================================
   타자 스매시: 번개 키보드 — Canvas 2D 렌더러 (그래픽 5종 업그레이드)
   · 절차적 노이즈: 암석 질감 운석 · 성운 배경 · 은은한 필름 그레인
   · 파티클: 불꽃 잔불(엠버) 꼬리 · 전기 스매시 스파크 · 부서지는 암석 파편
   · 소프트 섀도/광휘: 운석 아래 그림자·글로우 헤일로 · 번개 빔 광휘
   · 모션 블러: 낙하 잔상 스트리크 · 번개 타격 애프터이미지
   · 컬러 그레이딩 · 비네트 · 스매시/콤보 히트 림 플래시
   모든 그래픽은 100% 절차적 Canvas 2D (외부 URL 0건)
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
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function tracePts(ctx, pts) {
    ctx.beginPath();
    for (let j = 0; j < pts.length; j++) {
      const p = pts[j];
      if (j === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
  }
  function pathShape(ctx, shape, r) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i];
      const x = Math.cos(p.a) * r * p.r, y = Math.sin(p.a) * r * p.r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }

  // ── 절차적 노이즈 유틸 (시드 고정 · 타일 이음매 없음) ──────
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function valueNoiseTile(seed, size, freq, octaves, pers) {
    const rnd = mulberry32(seed);
    const out = new Float32Array(size * size);
    let amp = 1, tot = 0;
    for (let o = 0; o < octaves; o++) {
      const L = Math.max(2, Math.round(freq * Math.pow(2, o)));
      const lat = new Float32Array(L * L);
      for (let i = 0; i < lat.length; i++) lat[i] = rnd();
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * L;
        const yi = Math.floor(fy), y0 = yi % L, y1 = (y0 + 1) % L, ty = fy - yi;
        const sy = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * L;
          const xi = Math.floor(fx), x0 = xi % L, x1 = (x0 + 1) % L, tx = fx - xi;
          const sx = tx * tx * (3 - 2 * tx);
          const a = lat[y0 * L + x0], b = lat[y0 * L + x1], c = lat[y1 * L + x0], d = lat[y1 * L + x1];
          const v = lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
          out[y * size + x] += v * amp;
        }
      }
      tot += amp;
      amp *= pers;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  function makeRockTile(doc) {
    const size = 128;
    const c = doc.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d'); if (!g) return null;
    const n = valueNoiseTile(7, size, 4, 4, 0.55);
    const n2 = valueNoiseTile(19, size, 12, 2, 0.5);
    const img = g.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const v = clamp(n[i] * 0.72 + n2[i] * 0.28, 0, 1);
      const d = v - 0.5;
      const m = 128 + d * 186;
      img.data[i * 4] = clamp(Math.round(m + d * 34), 0, 255);
      img.data[i * 4 + 1] = clamp(Math.round(m - d * 8), 0, 255);
      img.data[i * 4 + 2] = clamp(Math.round(m - d * 40), 0, 255);
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function makeCloudTile(doc) {
    const size = 192;
    const c = doc.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d'); if (!g) return null;
    const n = valueNoiseTile(41, size, 3, 5, 0.55);
    const img = g.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const v = clamp((n[i] - 0.27) * 1.95, 0, 1);
      const m = 66 + v * 156;
      img.data[i * 4] = m; img.data[i * 4 + 1] = m; img.data[i * 4 + 2] = m; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function makeGrainTile(doc, seed) {
    const size = 128;
    const c = doc.createElement('canvas'); c.width = size; c.height = size;
    const g = c.getContext('2d'); if (!g) return null;
    const img = g.createImageData(size, size);
    const rnd = mulberry32(seed);
    for (let i = 0; i < size * size; i++) {
      const v = clamp(128 + (rnd() * 2 - 1) * 80, 0, 255);
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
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
      // 그래픽 업그레이드 이펙트 풀
      this.embers = [];      // 운석 꼬리에서 흩날리는 잔불
      this.sparks = [];      // 전기 스매시 스파크 (직선 잔상)
      this.debris = [];      // 부서진 암석 파편 조각
      this.smoke = [];       // 스매시 연기 퍼프
      this.ghosts = [];      // 번개 타격 애프터이미지 (모션 블러)
      this.impacts = [];     // 타격 지점 광휘 섬광
      this.hitFlash = 0;     // 스매시/콤보 히트 림 플래시
      this.hitColor = [125, 238, 255];
      this._bg = null;
      this._layouts = new Map();
      this._shapes = new Map();
      this._emberAcc = new Map();
      this._noiseBuilt = false;
      this._rockTile = null; this._cloudTile = null; this._grainTiles = null;
      this._rockPattern = null; this._grainPatterns = null;
      this._bgCanvas = null; this._gradeCanvas = null; this._vignetteCanvas = null;
      this.shakeAmp = 0; this.shakeT = 0; this.shakeDur = 0.3;
      this.shieldFlash = 0;
      this.flash = 0;
      this.errFlash = 0;
      this.racePulse = 0;
      this.time = 0;
      // 블렌드 모드 지원 여부 (미지원 WebView에서는 저알파 오버레이로 대체)
      this._blendOk = false;
      try {
        const prev = this.ctx.globalCompositeOperation;
        this.ctx.globalCompositeOperation = 'soft-light';
        this._blendOk = this.ctx.globalCompositeOperation === 'soft-light';
        this.ctx.globalCompositeOperation = prev;
      } catch (e) { this._blendOk = false; }
    }

    _doc() { return root.document || (typeof document !== 'undefined' ? document : null); }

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
      this._shapes.clear();
      this._emberAcc.clear();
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
      // 절차적 텍스처·배경·후처리 캔버스 재생성
      try {
        this._ensureNoise();
        this._buildPatterns();
        this._buildBackground();
        this._buildPost();
      } catch (e) {
        this._bgCanvas = null; this._gradeCanvas = null; this._vignetteCanvas = null;
      }
    }

    // ── 절차적 노이즈 타일 ───────────────────────────────────
    _ensureNoise() {
      if (this._noiseBuilt) return;
      const doc = this._doc();
      if (!doc || !doc.createElement) return;
      try {
        this._rockTile = makeRockTile(doc);
        this._cloudTile = makeCloudTile(doc);
        this._grainTiles = [makeGrainTile(doc, 101), makeGrainTile(doc, 202), makeGrainTile(doc, 303)];
        this._noiseBuilt = true;
      } catch (e) { this._noiseBuilt = false; }
    }
    _buildPatterns() {
      this._rockPattern = null;
      this._grainPatterns = null;
      try {
        if (this._rockTile) this._rockPattern = this.ctx.createPattern(this._rockTile, 'repeat');
        if (this._grainTiles) {
          this._grainPatterns = [];
          for (let i = 0; i < this._grainTiles.length; i++) {
            const t = this._grainTiles[i];
            if (t) { const p = this.ctx.createPattern(t, 'repeat'); if (p) this._grainPatterns.push(p); }
          }
        }
      } catch (e) { /* 패턴 미지원 시 텍스처 생략 */ }
    }

    // ── 성운 배경 (한 번 그려 두고 매 프레임 drawImage) ────────
    _buildBackground() {
      const doc = this._doc();
      if (!doc || !doc.createElement) return;
      const W = Math.max(1, Math.round(this.w)), H = Math.max(1, Math.round(this.h));
      const dpr = this.dpr || 1;
      const c = doc.createElement('canvas');
      c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr));
      const g = c.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._bgCanvas = c;

      // 기본 밤하늘 그라디언트
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#050822');
      base.addColorStop(0.42, '#0a1038');
      base.addColorStop(0.78, '#121950');
      base.addColorStop(1, '#0b1040');
      g.fillStyle = base; g.fillRect(0, 0, W, H);

      const R = Math.max(W, H);
      // 성운 구름 덩어리 (여러 색의 소프트 라디얼)
      g.save();
      g.globalCompositeOperation = this._blendOk ? 'lighter' : 'source-over';
      const blobs = [
        { x: 0.84, y: 0.10, r: 0.60, c: [124, 77, 255], a: 0.36 },
        { x: 0.14, y: 0.22, r: 0.54, c: [58, 104, 255], a: 0.28 },
        { x: 0.72, y: 0.44, r: 0.42, c: [196, 72, 255], a: 0.18 },
        { x: 0.08, y: 0.86, r: 0.62, c: [0, 176, 255], a: 0.24 },
        { x: 0.56, y: 0.96, r: 0.52, c: [74, 62, 224], a: 0.22 },
        { x: 0.34, y: 0.60, r: 0.34, c: [255, 84, 168], a: 0.10 }
      ];
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const bx = b.x * W, by = b.y * H, br = b.r * R;
        const gr = g.createRadialGradient(bx, by, 0, bx, by, br);
        gr.addColorStop(0, rgba(b.c, b.a));
        gr.addColorStop(0.45, rgba(b.c, b.a * 0.45));
        gr.addColorStop(1, rgba(b.c, 0));
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
      // 대각선 은하수 띠 (타원형 소프트 글로우)
      g.save();
      g.translate(W * 0.52, H * 0.46);
      g.rotate(-0.52);
      g.scale(1, 0.34);
      const band = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(W, H) * 0.62);
      band.addColorStop(0, 'rgba(120, 150, 255, 0.20)');
      band.addColorStop(0.5, 'rgba(140, 90, 255, 0.09)');
      band.addColorStop(1, 'rgba(120, 90, 255, 0)');
      g.fillStyle = band;
      g.beginPath(); g.arc(0, 0, Math.max(W, H) * 0.62, 0, TAU); g.fill();
      g.restore();
      g.restore();

      // 절차적 구름 노이즈로 성운 결을 살린다 (soft-light)
      if (this._cloudTile) {
        try {
          const cp = g.createPattern(this._cloudTile, 'repeat');
          if (cp) {
            g.save();
            g.globalCompositeOperation = this._blendOk ? 'soft-light' : 'source-over';
            g.globalAlpha = this._blendOk ? 0.85 : 0.10;
            g.fillStyle = cp; g.fillRect(0, 0, W, H);
            g.restore();
          }
        } catch (e) { }
      }

      // 아주 먼 배경 별 (정적) — 반짝이는 별은 매 프레임 따로 그린다
      const rnd = mulberry32(9001);
      for (let i = 0; i < 150; i++) {
        const sx = rnd() * W, sy = rnd() * H, sr = 0.35 + rnd() * 0.75;
        const a = 0.10 + rnd() * 0.30;
        g.fillStyle = rnd() < 0.25 ? 'rgba(170,220,255,' + a + ')' : 'rgba(255,255,255,' + a + ')';
        g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      }
    }

    // ── 컬러 그레이딩 · 비네트 캔버스 ─────────────────────────
    _buildPost() {
      const doc = this._doc();
      if (!doc || !doc.createElement) return;
      const W = Math.max(1, Math.round(this.w)), H = Math.max(1, Math.round(this.h));
      const dpr = this.dpr || 1;
      // 컬러 그레이딩 (위=차가운 블루, 아래=따뜻한 퍼플)
      let c = doc.createElement('canvas');
      c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr));
      let g = c.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const lg = g.createLinearGradient(0, 0, 0, H);
        lg.addColorStop(0, 'rgb(96, 140, 255)');
        lg.addColorStop(0.45, 'rgb(128, 128, 128)');
        lg.addColorStop(0.78, 'rgb(150, 112, 202)');
        lg.addColorStop(1, 'rgb(196, 124, 168)');
        g.fillStyle = lg; g.fillRect(0, 0, W, H);
        const rg = g.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.42, Math.max(W, H) * 0.56);
        rg.addColorStop(0, 'rgb(152, 152, 152)');
        rg.addColorStop(1, 'rgb(108, 108, 108)');
        g.fillStyle = rg; g.fillRect(0, 0, W, H);
        this._gradeCanvas = c;
      }
      // 비네트 (가장자리 어둡게)
      c = doc.createElement('canvas');
      c.width = Math.max(1, Math.round(W * dpr)); c.height = Math.max(1, Math.round(H * dpr));
      g = c.getContext('2d');
      if (g) {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const vg = g.createRadialGradient(W * 0.5, H * 0.46, Math.min(W, H) * 0.34, W * 0.5, H * 0.46, Math.max(W, H) * 0.76);
        vg.addColorStop(0, 'rgba(3, 5, 22, 0)');
        vg.addColorStop(0.62, 'rgba(3, 5, 22, 0.18)');
        vg.addColorStop(1, 'rgba(2, 3, 16, 0.62)');
        g.fillStyle = vg; g.fillRect(0, 0, W, H);
        this._vignetteCanvas = c;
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
      const col = opt.color || [125, 238, 255];
      const life = opt.life || 0.24;
      const bw = opt.w || 5;
      this.bolts.push({ pts: pts, t: 0, life: life, w: bw, color: col });
      // 모션 블러 — 번개 타격 애프터이미지 (조금 더 오래 남는 잔상)
      if (opt.ghost !== false) {
        if (this.ghosts.length >= 44) this.ghosts.splice(0, this.ghosts.length - 43);
        this.ghosts.push({ pts: pts, t: 0, life: life + 0.34, w: bw, color: col });
      }
      // 타격 지점 광휘 섬광
      if (opt.impact !== false) {
        if (this.impacts.length >= 16) this.impacts.shift();
        this.impacts.push({ x: x2, y: y2, t: 0, life: 0.36, r: opt.impactR || 84, color: col });
      }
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
          this.bolts.push({ pts: bp, t: 0, life: 0.17, w: 2.2, color: col });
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

    // 전기 스매시 스파크 — 속도 방향으로 길게 번쩍이는 직선 파티클
    addSparks(x, y, n, color, speed, opt) {
      opt = opt || {};
      for (let i = 0; i < n; i++) {
        if (this.sparks.length >= 260) break;
        const a = Math.random() * TAU;
        const sp = (speed || 260) * (0.35 + Math.random() * 0.95);
        this.sparks.push({
          x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 24,
          t: 0, life: (opt.life || 0.26) * (0.6 + Math.random() * 0.8),
          len: opt.len || 0.036, w: (opt.w || 2.0) * (0.7 + Math.random() * 0.8),
          color: color || [125, 238, 255], grav: opt.grav == null ? 170 : opt.grav
        });
      }
    }

    // 부서진 암석 파편 조각 — 회전하며 튀어 오르는 다각형 파편
    addDebris(x, y, n, size, opt) {
      opt = opt || {};
      for (let i = 0; i < n; i++) {
        if (this.debris.length >= 150) break;
        const a = Math.random() * TAU;
        const sp = (opt.speed || 210) * (0.3 + Math.random() * 0.95);
        const nv = 5 + Math.floor(Math.random() * 3);
        const pts = [];
        for (let v = 0; v < nv; v++) {
          pts.push({ a: (v / nv) * TAU + (Math.random() - 0.5) * 0.55, r: 0.62 + Math.random() * 0.5 });
        }
        this.debris.push({
          x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 4,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
          t: 0, life: 0.55 + Math.random() * 0.55,
          size: (size || 7) * (0.55 + Math.random() * 0.9),
          rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 12,
          pts: pts, hot: Math.random() < (opt.hot == null ? 0.45 : opt.hot),
          cool: !!opt.cool
        });
      }
    }

    addSmoke(x, y, n, size, color) {
      for (let i = 0; i < n; i++) {
        if (this.smoke.length >= 44) break;
        const a = Math.random() * TAU;
        const sp = 40 + Math.random() * 70;
        this.smoke.push({
          x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 26,
          t: 0, life: 0.45 + Math.random() * 0.4,
          size: (size || 14) * (0.7 + Math.random() * 0.7),
          color: color || [128, 76, 96]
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
        this.addBolt(v.left + v.right * 0.5 * 0.6 + Math.random() * this.viewW * 0.25, v.top - 10, p.x, p.y, { w: 5.5, jitter: 22, impactR: 96 * sc });
        this.addBolt(p.x + (Math.random() * 80 - 40), v.top - 10, p.x, p.y, { w: 3, jitter: 12, branch: false, life: 0.18, impact: false, ghost: false });
        this.addRing(p.x, p.y, [125, 238, 255], 104 * sc, 0.5, 5);
        this.addRing(p.x, p.y, [255, 226, 109], 62 * sc, 0.38, 3);
        this.addParts(p.x, p.y, 22, [125, 238, 255], 210);
        this.addParts(p.x, p.y, 10, [255, 214, 102], 150);
        this.addSparks(p.x, p.y, 20, [178, 246, 255], 350, { len: 0.038, w: 2.3 });
        this.addSparks(p.x, p.y, 10, [255, 236, 150], 270, { len: 0.034, w: 2.0 });
        this.addDebris(p.x, p.y, 14 + Math.min(10, e.combo || 0), 12 * sc, { speed: 250 });
        this.addSmoke(p.x, p.y, 5, 15 * sc);
        this.hitFlash = 1; this.hitColor = [125, 238, 255];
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
        this.addSparks(p.x, v.bottom - 10, 14, [255, 150, 120], 300, { len: 0.036, w: 2.1 });
        this.addDebris(p.x, v.bottom - 10, 5, 9 * sc, { speed: 190, hot: 0.3 });
        this.addSmoke(p.x, v.bottom - 12, 4, 13 * sc, [150, 70, 80]);
        this.addPopup(p.x, v.bottom - 46 * sc, '쉴드 -20', '#ff8099', Math.round(26 * sc));
        this.hitFlash = Math.max(this.hitFlash, 0.9); this.hitColor = [255, 96, 120];
        this.shake(13, 0.4);
        this.shieldFlash = 1;
        this.flash = Math.max(this.flash, 0.5);
      } else if (e.type === 'complete') {
        const n = (engine && engine.completed) || 1;
        const x = v.left + this.viewW * (0.24 + fract(n * 0.37) * 0.52);
        const y = v.top + this.viewH * (0.26 + fract(n * 0.23) * 0.3);
        this.addBolt(v.left + this.viewW * (0.3 + Math.random() * 0.4), v.top - 10, x, y, { w: 5, jitter: 20, impactR: 88 * sc });
        this.addRing(x, y, [125, 238, 255], 110 * sc, 0.5, 5);
        this.addRing(x, y, [167, 139, 250], 70 * sc, 0.4, 3);
        this.addParts(x, y, 18, [125, 238, 255], 200);
        this.addSparks(x, y, 20, [178, 246, 255], 340, { len: 0.038, w: 2.3 });
        this.addSparks(x, y, 10, [196, 170, 255], 260, { len: 0.034, w: 2.0 });
        this.addDebris(x, y, 10 + Math.min(8, e.combo || 0), 10 * sc, { speed: 230, cool: true, hot: 0.7 });
        this.addSmoke(x, y, 3, 13 * sc, [104, 92, 170]);
        this.hitFlash = 1; this.hitColor = [150, 200, 255];
        this.addPopup(x, y - 18 * sc, '+' + e.points, '#ffe66d', Math.round((28 + Math.min(12, e.combo)) * sc));
        if (e.combo >= 2) this.addPopup(x, y + 16 * sc, '×' + e.mult.toFixed(1) + ' 콤보', '#7df3ff', Math.round(20 * sc), 0.8);
        this.racePulse = 1;
        this.shake(5 + Math.min(5, e.combo * 0.25), 0.2);
        this.flash = Math.max(this.flash, 0.6);
      } else if (e.type === 'comboMilestone') {
        const cx = v.left + this.viewW / 2;
        const cy = v.top + this.viewH * 0.15;
        this.addPopup(cx, cy, '콤보 ×' + e.combo + '!', '#ffd23f', Math.round(36 * sc), 1.1);
        this.addRing(cx, cy, [255, 210, 63], 130 * sc, 0.6, 4);
        this.addRing(cx, cy, [255, 244, 190], 78 * sc, 0.45, 3);
        this.addSparks(cx, cy, 16, [255, 232, 140], 300);
        this.hitFlash = 1; this.hitColor = [255, 214, 90];
        this.flash = Math.max(this.flash, 0.5);
      } else if (e.type === 'wave') {
        const cx = v.left + this.viewW / 2;
        this.addPopup(cx, v.top + 34, '웨이브 ' + e.wave + ' 시작!', '#b9a7ff', Math.round(30 * sc), 1.3);
        this.hitFlash = Math.max(this.hitFlash, 0.45); this.hitColor = [185, 167, 255];
      } else if (e.type === 'over') {
        if (e.reason === 'shield') {
          const cx = v.left + this.viewW / 2;
          this.addRing(cx, v.bottom - 6, [255, 92, 122], Math.max(this.viewW, 260) * 0.62, 0.7, 6);
          this.addParts(cx, v.bottom - 20, 30, [255, 120, 90], 240);
          this.addSparks(cx, v.bottom - 18, 22, [255, 160, 120], 360);
          this.hitFlash = 1; this.hitColor = [255, 90, 110];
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
      if (!this._bgCanvas) {
        if (!this._bg) {
          const g = ctx.createLinearGradient(0, 0, 0, H);
          g.addColorStop(0, '#050822');
          g.addColorStop(0.42, '#0a1038');
          g.addColorStop(0.78, '#121950');
          g.addColorStop(1, '#0b1040');
          const n1 = ctx.createRadialGradient(W * 0.86, H * 0.1, 0, W * 0.86, H * 0.1, Math.max(W, H) * 0.72);
          n1.addColorStop(0, 'rgba(124, 77, 255, 0.34)');
          n1.addColorStop(0.55, 'rgba(124, 77, 255, 0.09)');
          n1.addColorStop(1, 'rgba(124, 77, 255, 0)');
          const n2 = ctx.createRadialGradient(W * 0.08, H * 0.9, 0, W * 0.08, H * 0.9, Math.max(W, H) * 0.8);
          n2.addColorStop(0, 'rgba(0, 176, 255, 0.26)');
          n2.addColorStop(0.55, 'rgba(0, 176, 255, 0.06)');
          n2.addColorStop(1, 'rgba(0, 176, 255, 0)');
          this._bg = { g: g, n1: n1, n2: n2 };
        }
        ctx.fillStyle = this._bg.g;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = this._bg.n1; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = this._bg.n2; ctx.fillRect(0, 0, W, H);
      } else {
        ctx.drawImage(this._bgCanvas, 0, 0, W, H);
      }

      // 별 (반짝임)
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const tw = 0.55 + 0.45 * Math.sin(time * s.sp + s.p);
        const a = s.a * tw;
        if (s.r > 1.25) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = rgba(s.c, a * 0.25);
          ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 2.6, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = rgba(s.c, a);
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
        ctx.save();
        ctx.strokeStyle = grd; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(150,230,255,0.8)'; ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + dx, sy + dy); ctx.stroke();
        ctx.fillStyle = 'rgba(240,252,255,' + (0.9 * Math.sin(t * Math.PI)) + ')';
        ctx.beginPath(); ctx.arc(sx + dx, sy + dy, 2.1, 0, TAU); ctx.fill();
        ctx.restore();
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
      // 에너지 벽 (소프트 글로우 포함)
      const wall = ctx.createLinearGradient(0, sy - 64, 0, sy);
      wall.addColorStop(0, rgba(col, 0));
      wall.addColorStop(0.55, rgba(col, 0.08 + fl * 0.16));
      wall.addColorStop(1, rgba(col, 0.28 + fl * 0.42));
      ctx.fillStyle = wall;
      ctx.fillRect(x0, sy - 64, x1 - x0, 64);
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

    // 운석 실루엣 (운석 id별 고정 · 울퉁불퉁한 암석 다각형)
    meteorShape(id) {
      let s = this._shapes.get(id);
      if (s) return s;
      if (this._shapes.size > 400) this._shapes.clear();
      const n = 14;
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const h1 = hash(id * 13.7 + i * 7.31);
        const h2 = hash(id * 3.3 + i * 11.17 + 5.1);
        pts.push({ a: a + (h2 - 0.5) * 0.16, r: 0.86 + h1 * 0.2 });
      }
      this._shapes.set(id, pts);
      return pts;
    }

    // 운석 꼬리 잔불(엠버) 스폰
    _spawnEmbers(m, p, r, dt) {
      if (!(dt > 0)) return;
      let acc = (this._emberAcc.get(m.id) || 0) + dt * 26;
      let n = Math.floor(acc);
      acc -= n;
      if (this._emberAcc.size > 100) this._emberAcc.clear();
      this._emberAcc.set(m.id, acc);
      if (n > 4) n = 4;
      for (let i = 0; i < n; i++) {
        if (this.embers.length >= 240) break;
        this.embers.push({
          x: p.x + (Math.random() - 0.5) * r * 1.3,
          y: p.y - r * 0.35 - Math.random() * r * 1.1,
          vx: (Math.random() - 0.5) * 28,
          vy: -(16 + Math.random() * 46),
          t: 0, life: 0.45 + Math.random() * 0.55,
          size: 1.1 + Math.random() * 1.9,
          hue: Math.random()
        });
      }
    }

    // ── 운석 + 단어 카드 ─────────────────────────────────────
    drawMeteor(ctx, engine, m, time, k, dt) {
      const p = this.meteorPix(m.x, m.y);
      const r = (m.sentence ? 19 : 25) * k;
      const locked = engine.lockedId === m.id;
      const matched = locked ? TS.util.commonChars(m.text, engine.input) : 0;
      const dim = engine.input !== '' && !locked && engine.valid;
      const sy = this.view.bottom - 6;

      // ① 운석 아래 소프트 그림자 · 붉은 글로우 (쉴드 바닥에 드리우는 빛)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(p.x, sy, 0, p.x, sy, r * 3.0);
      gg.addColorStop(0, locked ? 'rgba(99,241,255,0.22)' : 'rgba(255,140,70,0.17)');
      gg.addColorStop(1, locked ? 'rgba(99,241,255,0)' : 'rgba(255,140,70,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.ellipse(p.x, sy, r * 2.8, 11, 0, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.save();
      const shg = ctx.createRadialGradient(p.x, sy + 2, 0, p.x, sy + 2, r * 1.3);
      shg.addColorStop(0, 'rgba(0,0,14,0.42)');
      shg.addColorStop(1, 'rgba(0,0,14,0)');
      ctx.fillStyle = shg;
      ctx.beginPath(); ctx.ellipse(p.x, sy + 2, r * 1.3, 5.5, 0, 0, TAU); ctx.fill();
      ctx.restore();

      // ② 운석 뒤 광휘 헤일로 (소프트 글로우)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createRadialGradient(p.x, p.y, r * 0.35, p.x, p.y, r * 2.6);
      hg.addColorStop(0, locked ? 'rgba(90,225,255,0.30)' : 'rgba(255,136,64,0.28)');
      hg.addColorStop(0.5, locked ? 'rgba(90,225,255,0.10)' : 'rgba(255,110,50,0.10)');
      hg.addColorStop(1, 'rgba(255,90,50,0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, TAU); ctx.fill();
      ctx.restore();

      // ③ 모션 블러 — 낙하 잔상 스트리크 + 고스트 실루엣
      const sway = Math.sin(time * 9 + m.id) * 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let s = 0; s < 3; s++) {
        const off = (s - 1) * r * 0.55;
        const len = r * (2.1 + s * 0.7);
        const lg = ctx.createLinearGradient(0, p.y - r * 0.5, 0, p.y - r * 0.5 - len);
        lg.addColorStop(0, 'rgba(255,176,96,0.34)');
        lg.addColorStop(0.5, 'rgba(255,116,60,0.14)');
        lg.addColorStop(1, 'rgba(255,90,50,0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = Math.max(2, r * (0.32 - s * 0.07));
        ctx.beginPath();
        ctx.moveTo(p.x + off, p.y - r * 0.25);
        ctx.lineTo(p.x + off * 0.4 + sway, p.y - r * 0.5 - len);
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      for (let g = 1; g <= 2; g++) {
        ctx.fillStyle = locked ? 'rgba(120,230,255,' + (0.10 / g) + ')' : 'rgba(255,140,80,' + (0.11 / g) + ')';
        ctx.beginPath();
        ctx.arc(p.x + sway * g * 0.3, p.y - r * 0.8 * g, r * (1 - g * 0.12), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // ④ 불꽃 꼬리 — 겹겹의 소프트 플레임 + 흔들리는 불꽃 혀 + 잔불 파티클
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let j = 6; j >= 1; j--) {
        const ty = p.y - r * 0.72 - j * r * 0.5;
        const wob = Math.sin(time * 10 + m.id * 1.7 + j * 0.9) * (2 + j * 0.9);
        const tr = r * (0.82 - j * 0.105);
        if (tr <= 1) continue;
        const hot = 1 - j / 8;
        const tg = ctx.createRadialGradient(p.x + wob, ty, 0, p.x + wob, ty, tr);
        tg.addColorStop(0, 'rgba(255,' + Math.round(205 + 30 * hot) + ',' + Math.round(120 + 60 * hot) + ',' + (0.46 - j * 0.062).toFixed(3) + ')');
        tg.addColorStop(0.55, 'rgba(255,120,50,' + (0.24 - j * 0.032).toFixed(3) + ')');
        tg.addColorStop(1, 'rgba(255,80,40,0)');
        ctx.fillStyle = tg;
        ctx.beginPath(); ctx.arc(p.x + wob, ty, tr, 0, TAU); ctx.fill();
      }
      const fl = 0.7 + 0.3 * Math.sin(time * 17 + m.id * 3.1);
      const fu = r * (1.5 + fl * 0.7);
      const ftg = ctx.createLinearGradient(p.x, p.y - r * 0.4, p.x, p.y - r - fu);
      ftg.addColorStop(0, 'rgba(255,236,170,0.55)');
      ftg.addColorStop(0.5, 'rgba(255,150,60,0.25)');
      ftg.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = ftg;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.45, p.y - r * 0.28);
      ctx.quadraticCurveTo(p.x - r * 0.25 + Math.sin(time * 12 + m.id) * r * 0.3, p.y - r - fu * 0.55, p.x + Math.sin(time * 9 + m.id) * r * 0.22, p.y - r - fu);
      ctx.quadraticCurveTo(p.x + r * 0.25 + Math.sin(time * 13 + m.id) * r * 0.25, p.y - r - fu * 0.45, p.x + r * 0.45, p.y - r * 0.28);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      this._spawnEmbers(m, p, r, dt);

      // ⑤ 잠금 빔 (운석 → 쉴드) — 번개 망치 빔: 소프트 광휘 + 코어 + 글로우 헤일로
      if (locked) {
        const topY = p.y + r + 4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const beam = ctx.createLinearGradient(0, topY, 0, sy);
        beam.addColorStop(0, 'rgba(99,241,255,0.20)');
        beam.addColorStop(0.6, 'rgba(99,241,255,0.09)');
        beam.addColorStop(1, 'rgba(99,241,255,0.03)');
        ctx.strokeStyle = beam; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(p.x, topY); ctx.lineTo(p.x, sy); ctx.stroke();
        ctx.strokeStyle = 'rgba(99,241,255,0.55)'; ctx.lineWidth = 2.6;
        ctx.setLineDash([5, 9]); ctx.lineDashOffset = -time * 46;
        ctx.beginPath(); ctx.moveTo(p.x, topY); ctx.lineTo(p.x, sy); ctx.stroke();
        ctx.setLineDash([2, 22]); ctx.lineDashOffset = -time * 160;
        ctx.strokeStyle = 'rgba(232,252,255,0.95)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(p.x, topY); ctx.lineTo(p.x, sy); ctx.stroke();
        ctx.setLineDash([]);
        // 빔 접점 글로우 헤일로
        const h1 = ctx.createRadialGradient(p.x, p.y + r * 0.6, 0, p.x, p.y + r * 0.6, r * 1.6);
        h1.addColorStop(0, 'rgba(150,245,255,0.44)');
        h1.addColorStop(1, 'rgba(99,241,255,0)');
        ctx.fillStyle = h1;
        ctx.beginPath(); ctx.arc(p.x, p.y + r * 0.6, r * 1.6, 0, TAU); ctx.fill();
        const h2 = ctx.createRadialGradient(p.x, sy, 0, p.x, sy, 34);
        h2.addColorStop(0, 'rgba(150,245,255,0.42)');
        h2.addColorStop(1, 'rgba(99,241,255,0)');
        ctx.fillStyle = h2;
        ctx.beginPath(); ctx.arc(p.x, sy, 34, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // ⑥ 잠금 링
      if (locked) {
        ctx.save();
        ctx.strokeStyle = '#63f1ff';
        ctx.shadowColor = '#63f1ff'; ctx.shadowBlur = 16;
        ctx.lineWidth = 3;
        ctx.setLineDash([11, 8]); ctx.lineDashOffset = -time * 50;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 10, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(200,250,255,0.55)'; ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 13]); ctx.lineDashOffset = time * 60;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 15, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      // ⑦ 운석 몸통 — 절차적 노이즈 암석 질감 · 크레이터 · 균열 · 림 라이트 · 잉크 외곽선
      const shape = this.meteorShape(m.id);
      ctx.save();
      ctx.globalAlpha = dim ? 0.62 : 1;
      ctx.translate(p.x, p.y);
      ctx.rotate(m.rot);
      // 소프트 드롭 섀도
      ctx.save();
      ctx.translate(r * 0.12, r * 0.2);
      ctx.fillStyle = 'rgba(3,2,16,0.5)';
      ctx.beginPath(); pathShape(ctx, shape, r); ctx.closePath(); ctx.fill();
      ctx.restore();
      // 베이스 그라디언트 + 외곽 글로우
      ctx.save();
      ctx.beginPath(); pathShape(ctx, shape, r); ctx.closePath();
      ctx.shadowColor = locked ? '#63f1ff' : '#ff7a3c';
      ctx.shadowBlur = locked ? 24 : 16;
      const bg = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.08, 0, 0, r * 1.06);
      bg.addColorStop(0, '#fff0c0');
      bg.addColorStop(0.28, '#ffb05c');
      bg.addColorStop(0.62, '#d1583e');
      bg.addColorStop(0.88, '#7a2a48');
      bg.addColorStop(1, '#3a1338');
      ctx.fillStyle = bg; ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      // 몸통 내부 클립: 노이즈 암석 텍스처 → 크레이터 → 균열 → 림 라이트 → 스페큘러
      ctx.save();
      ctx.beginPath(); pathShape(ctx, shape, r); ctx.closePath(); ctx.clip();
      if (this._rockPattern) {
        ctx.save();
        ctx.globalCompositeOperation = this._blendOk ? 'overlay' : 'source-over';
        ctx.globalAlpha = this._blendOk ? 0.92 : 0.18;
        ctx.fillStyle = this._rockPattern;
        ctx.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
        ctx.restore();
      }
      // 크레이터
      const hs = hash(m.id * 7.3);
      for (let c = 0; c < 4; c++) {
        const a = hs * TAU + c * 1.7 + c * c * 0.37;
        const d = r * (0.16 + (c % 3) * 0.2);
        const cr = r * (0.19 - (c % 3) * 0.035);
        const cx0 = Math.cos(a) * d, cy0 = Math.sin(a) * d;
        const cg = ctx.createRadialGradient(cx0 - cr * 0.3, cy0 - cr * 0.3, cr * 0.1, cx0, cy0, cr);
        cg.addColorStop(0, 'rgba(52,14,44,0.72)');
        cg.addColorStop(0.8, 'rgba(92,32,52,0.45)');
        cg.addColorStop(1, 'rgba(255,190,120,0.22)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(cx0, cy0, cr, 0, TAU); ctx.fill();
      }
      // 균열 (어두운 잔금 + 안쪽 열기)
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let c = 0; c < 2; c++) {
        const a0 = hs * 5.1 + c * 2.6;
        let cxp = Math.cos(a0) * r * 0.1, cyp = Math.sin(a0) * r * 0.1;
        ctx.beginPath(); ctx.moveTo(cxp, cyp);
        for (let s = 0; s < 3; s++) {
          const aa = a0 + (hash(m.id * 3.1 + c * 7 + s * 2.3) - 0.5) * 1.1;
          const step = r * (0.2 + hash(m.id + c * 5 + s) * 0.14);
          cxp += Math.cos(aa) * step; cyp += Math.sin(aa) * step;
          ctx.lineTo(cxp, cyp);
        }
        ctx.strokeStyle = 'rgba(255,170,90,0.34)'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.stroke();
        ctx.strokeStyle = 'rgba(38,10,34,0.8)'; ctx.lineWidth = Math.max(1, r * 0.05); ctx.stroke();
      }
      ctx.restore();
      // 림 라이트: 왼쪽 위 따뜻한 하이라이트 · 오른쪽 아래 하늘색 반사광
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,238,194,0.88)'; ctx.lineWidth = Math.max(1.6, r * 0.1);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI * 0.94, Math.PI * 1.52); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,156,92,0.5)'; ctx.lineWidth = Math.max(1.2, r * 0.065);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.82, Math.PI * 1.52, Math.PI * 1.98); ctx.stroke();
      ctx.strokeStyle = 'rgba(132,222,255,0.36)'; ctx.lineWidth = Math.max(1.2, r * 0.065);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.8, Math.PI * 0.06, Math.PI * 0.52); ctx.stroke();
      // 스페큘러 글린트
      const sp = ctx.createRadialGradient(-r * 0.36, -r * 0.4, 0, -r * 0.36, -r * 0.4, r * 0.44);
      sp.addColorStop(0, 'rgba(255,255,235,0.78)');
      sp.addColorStop(0.5, 'rgba(255,240,200,0.22)');
      sp.addColorStop(1, 'rgba(255,255,235,0)');
      ctx.fillStyle = sp;
      ctx.beginPath(); ctx.arc(-r * 0.36, -r * 0.4, r * 0.44, 0, TAU); ctx.fill();
      ctx.restore();
      // 크리스프 잉크 외곽선
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(34,8,30,0.88)'; ctx.lineWidth = Math.max(1.6, r * 0.075);
      ctx.beginPath(); pathShape(ctx, shape, r); ctx.closePath(); ctx.stroke();
      // 안쪽 밝은 림 라인 (잉크선 안쪽 하이라이트)
      ctx.strokeStyle = locked ? 'rgba(196,250,255,0.62)' : 'rgba(255,232,186,0.55)';
      ctx.lineWidth = Math.max(1, r * 0.04);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.79, Math.PI * 1.02, Math.PI * 1.5); ctx.stroke();
      ctx.restore();

      // ⑧ 단어 카드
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
      ctx.save();
      ctx.shadowColor = 'rgba(0, 2, 14, 0.6)';
      ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      ctx.fillStyle = locked ? 'rgba(16, 28, 74, 0.95)' : 'rgba(8, 11, 36, 0.9)';
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = locked ? 2.4 : 1.4;
      ctx.strokeStyle = locked ? '#63f1ff' : 'rgba(140, 170, 255, 0.55)';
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

    drawSmash(ctx, engine, time, dt) {
      this.drawShield(ctx, engine, time);
      const k = this.scale;
      for (const m of engine.meteors) this.drawMeteor(ctx, engine, m, time, k, dt || 0);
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
      // 1) 번개 애프터이미지 (모션 블러 잔상)
      for (let i = this.ghosts.length - 1; i >= 0; i--) {
        const g = this.ghosts[i];
        g.t += dt;
        if (g.t >= g.life) { this.ghosts.splice(i, 1); continue; }
        const t = g.t / g.life;
        const a = Math.pow(1 - t, 2) * 0.42;
        ctx.save();
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(g.color, a * 0.55);
        ctx.lineWidth = g.w * 3.2;
        tracePts(ctx, g.pts); ctx.stroke();
        // 좌우로 살짝 번진 잔상 (모션 블러)
        const off = 2 + t * 7;
        for (let s = -1; s <= 1; s += 2) {
          ctx.save();
          ctx.translate(off * s, 0);
          ctx.strokeStyle = rgba(g.color, a * 0.28);
          ctx.lineWidth = g.w * 1.3;
          tracePts(ctx, g.pts); ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
      // 2) 번개 줄기
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.t += dt;
        if (b.t >= b.life) { this.bolts.splice(i, 1); continue; }
        const a = 1 - b.t / b.life;
        ctx.save();
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = rgba(b.color, a); ctx.shadowBlur = 24;
        ctx.strokeStyle = rgba(b.color, a * 0.42); ctx.lineWidth = b.w * 2.6;
        tracePts(ctx, b.pts); ctx.stroke();
        ctx.shadowBlur = 8;
        ctx.strokeStyle = rgba([175, 244, 255], a * 0.92); ctx.lineWidth = b.w * 1.15;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,' + a + ')'; ctx.lineWidth = Math.max(1.3, b.w * 0.52);
        ctx.stroke();
        ctx.restore();
      }
      // 3) 타격 지점 광휘 섬광
      for (let i = this.impacts.length - 1; i >= 0; i--) {
        const im = this.impacts[i];
        im.t += dt;
        if (im.t >= im.life) { this.impacts.splice(i, 1); continue; }
        const t = im.t / im.life;
        const e = 1 - Math.pow(1 - t, 2);
        const rad = im.r * (0.35 + 0.65 * e);
        const a = 1 - t;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(im.x, im.y, 0, im.x, im.y, rad);
        g.addColorStop(0, 'rgba(255,255,255,' + (a * 0.85) + ')');
        g.addColorStop(0.28, rgba(im.color, a * 0.7));
        g.addColorStop(1, rgba(im.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(im.x, im.y, rad, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.62) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(im.x - rad * 0.95, im.y); ctx.lineTo(im.x + rad * 0.95, im.y);
        ctx.moveTo(im.x, im.y - rad * 0.55); ctx.lineTo(im.x, im.y + rad * 0.55);
        ctx.stroke();
        ctx.restore();
      }
      // 4) 충격파 링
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
      // 5) 전기 스매시 스파크 (직선 잔상)
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const s = this.sparks[i];
        s.t += dt;
        if (s.t >= s.life) { this.sparks.splice(i, 1); continue; }
        s.vy += s.grav * dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.vx *= Math.max(0, 1 - 1.6 * dt);
        s.vy *= Math.max(0, 1 - 0.9 * dt);
        const a = 1 - s.t / s.life;
        const tx = s.x - s.vx * s.len, ty = s.y - s.vy * s.len;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(s.color, a * 0.92);
        ctx.lineWidth = Math.max(0.8, s.w * (0.4 + a * 0.6));
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.restore();
      }
      // 6) 부서진 암석 파편 조각
      for (let i = this.debris.length - 1; i >= 0; i--) {
        const d = this.debris[i];
        d.t += dt;
        if (d.t >= d.life) { this.debris.splice(i, 1); continue; }
        d.vy += 560 * dt;
        d.x += d.vx * dt; d.y += d.vy * dt;
        d.vx *= Math.max(0, 1 - 0.5 * dt);
        d.rot += d.spin * dt;
        const age = d.t / d.life;
        const coolT = Math.min(1, age / 0.4);
        let c;
        if (d.cool) {
          c = d.hot ? mix([235, 250, 255], [110, 140, 250], coolT) : mix([160, 200, 255], [74, 96, 190], coolT * 0.6);
        } else {
          c = d.hot ? mix([255, 186, 96], [108, 58, 66], coolT) : mix([158, 92, 78], [72, 36, 52], coolT * 0.6);
        }
        const alpha = age > 0.72 ? Math.max(0, 1 - (age - 0.72) / 0.28) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.beginPath();
        for (let v = 0; v < d.pts.length; v++) {
          const vp = d.pts[v];
          const vx = Math.cos(vp.a) * d.size * vp.r, vy = Math.sin(vp.a) * d.size * vp.r;
          if (v === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        // 입체감 있는 소프트 셰이딩 (왼쪽 위 밝게 · 오른쪽 아래 어둡게)
        const dg = ctx.createRadialGradient(-d.size * 0.35, -d.size * 0.4, d.size * 0.1, 0, 0, d.size * 1.15);
        dg.addColorStop(0, rgba(mix(c, [255, 255, 255], 0.34), 1));
        dg.addColorStop(0.55, rgba(c, 1));
        dg.addColorStop(1, rgba(mix(c, [0, 0, 0], 0.42), 1));
        ctx.fillStyle = dg;
        ctx.fill();
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(1, d.size * 0.16);
        ctx.strokeStyle = d.cool ? 'rgba(20,26,70,0.85)' : 'rgba(26,8,26,0.85)';
        ctx.stroke();
        if (d.hot && age < 0.5) {
          const p0 = d.pts[0], p1 = d.pts[1];
          ctx.strokeStyle = rgba(d.cool ? [238, 251, 255] : [255, 238, 176], (1 - age * 2) * 0.9);
          ctx.lineWidth = Math.max(1, d.size * 0.11);
          ctx.beginPath();
          ctx.moveTo(Math.cos(p0.a) * d.size * p0.r, Math.sin(p0.a) * d.size * p0.r);
          ctx.lineTo(Math.cos(p1.a) * d.size * p1.r, Math.sin(p1.a) * d.size * p1.r);
          ctx.stroke();
        }
        ctx.restore();
      }
      // 7) 스매시 연기 퍼프
      for (let i = this.smoke.length - 1; i >= 0; i--) {
        const s = this.smoke[i];
        s.t += dt;
        if (s.t >= s.life) { this.smoke.splice(i, 1); continue; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        s.vx *= Math.max(0, 1 - 1.2 * dt); s.vy *= Math.max(0, 1 - 1.0 * dt);
        const t = s.t / s.life;
        const rad = s.size * (0.5 + t * 1.3);
        const a = (1 - t) * 0.28;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad);
        g.addColorStop(0, rgba(s.color, a));
        g.addColorStop(1, rgba(s.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(s.x, s.y, rad, 0, TAU); ctx.fill();
      }
      // 8) 파티클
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
      // 9) 운석 꼬리 잔불(엠버)
      if (this.embers.length) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = this.embers.length - 1; i >= 0; i--) {
          const e = this.embers[i];
          e.t += dt;
          if (e.t >= e.life) { this.embers.splice(i, 1); continue; }
          e.x += e.vx * dt; e.y += e.vy * dt;
          e.vy -= 12 * dt;
          e.vx += Math.sin(e.y * 0.06 + e.t * 18) * 26 * dt;
          const a = 1 - e.t / e.life;
          const sz = Math.max(0.6, e.size * (0.45 + a * 0.65));
          const tw = 0.65 + 0.35 * Math.sin(e.t * 34 + e.size * 9);
          ctx.fillStyle = e.hue < 0.3 ? 'rgba(255,240,180,' + (a * tw) + ')'
            : (e.hue < 0.7 ? 'rgba(255,170,70,' + (a * tw) + ')' : 'rgba(255,104,52,' + (a * tw) + ')');
          ctx.beginPath(); ctx.arc(e.x, e.y, sz, 0, TAU); ctx.fill();
        }
        ctx.restore();
      }
      // 10) 점수 팝업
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

    // ── 후처리: 컬러 그레이딩 · 그레인 · 비네트 ────────────────
    drawPost(ctx, time) {
      const W = this.w, H = this.h;
      if (this._gradeCanvas) {
        ctx.save();
        if (this._blendOk) {
          ctx.globalCompositeOperation = 'soft-light';
          ctx.globalAlpha = 0.42;
        } else {
          ctx.globalAlpha = 0.10;
        }
        ctx.drawImage(this._gradeCanvas, 0, 0, W, H);
        ctx.restore();
      }
      if (this._grainPatterns && this._grainPatterns.length) {
        const idx = ((Math.floor(time * 12) % this._grainPatterns.length) + this._grainPatterns.length) % this._grainPatterns.length;
        ctx.save();
        if (this._blendOk) {
          ctx.globalCompositeOperation = 'overlay';
          ctx.globalAlpha = 0.16;
        } else {
          ctx.globalAlpha = 0.035;
        }
        ctx.fillStyle = this._grainPatterns[idx];
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (this._vignetteCanvas) {
        ctx.drawImage(this._vignetteCanvas, 0, 0, W, H);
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
        this.drawSmash(ctx, engine, time, dt);
      }
      this.drawFx(ctx, dt);
      ctx.restore();

      // 컬러 그레이딩 · 필름 그레인 · 비네트 (화면 고정 후처리)
      this.drawPost(ctx, time);

      // 스매시/콤보 히트 림 플래시 (가장자리 번쩍 + 테두리 스트로크)
      if (this.hitFlash > 0) {
        const a = this.hitFlash;
        const col = this.hitColor;
        const cx = W / 2, cy = H * 0.46;
        const rim = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.36, cx, cy, Math.max(W, H) * 0.74);
        rim.addColorStop(0, rgba(col, 0));
        rim.addColorStop(0.68, rgba(col, 0.05 * a));
        rim.addColorStop(1, rgba(col, 0.34 * a));
        ctx.fillStyle = rim;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = rgba(mix(col, [255, 255, 255], 0.55), 0.5 * a);
        ctx.lineWidth = 3;
        ctx.shadowColor = rgba(col, 0.9 * a); ctx.shadowBlur = 18;
        ctx.strokeRect(2, 2, W - 4, H - 4);
        ctx.restore();
        this.hitFlash = Math.max(0, this.hitFlash - dt * 3.6);
      }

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
