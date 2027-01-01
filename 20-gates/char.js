/* =========================================================
   20개의 관문 v2 — 3D 캐릭터 렌더러 (옷장 팩 + 색 틴트)
   AI 3D 렌더 스프라이트(레이어 diff-matting WebP) 합성 + 캔버스 보조 파츠
   (블러셔 글리터·별 브릿지 핀·V라인 셰이딩·페탈/별가루 이펙트·색감 틴트)
   좌표계: 발바닥 (0,0), 위쪽이 -y. 스프라이트는 600×720 정규 프레임.
   ========================================================= */
'use strict';

const TAU = Math.PI * 2;
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function rgba(hex, a) {
  if (!hex || hex[0] !== '#') return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
function Lg(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); for (const s of stops) g.addColorStop(s[0], s[1]); return g; }
function Rg(ctx, x0, y0, r0, x1, y1, r1, stops) { const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); for (const s of stops) g.addColorStop(s[0], s[1]); return g; }

/* 스프라이트 정규 프레임(600×720) 기준점 — 가로 중심 cx · 발밑 feet · 머리끝 headTop · 목선(턱 밑) neck */
const FRAME = { cx: 300, feet: 714, headTop: 30, neck: 238, dollH: 684 };

/* 나이별 체형 비율 — 발밑(0,0) 앵커 고정.
   몸통·다리(목선 아래)는 전체 배율 K 하나로만 그리고, 머리(목선 위: 머리카락·모자·장식·얼굴)
   만 목선을 축으로 한 번 더 확대·축소한다. 레이어를 중간에서 잘라 어긋나는 일이 없다.
   child: 키 0.76배 · 머리 1.16배 크고 통통한 3등신 / teen: 키 0.94배 · 머리 0.98배
   adult: 키 1.12배 · 머리 0.84배 작게 → 목 아래 몸통·다리가 길쭉한 성인 비율 */
const AGE = {
  child: { H: 0.76, head: 1.16, hx: 1.24, bx: 1.10 },
  teen:  { H: 0.94, head: 0.98, hx: 0.99, bx: 1.00 },
  adult: { H: 1.12, head: 0.84, hx: 0.88, bx: 0.95 }
};
const AGE_REF_H = AGE.adult.H * FRAME.dollH;   /* 766.08 — 화면 배치 기준(성인 최대 키) */

/* 나이별 스프라이트 변형값 */
const _ageLayout = {};
function ageLayout(age) {
  const key = AGE[age] ? age : 'teen';
  if (_ageLayout[key]) return _ageLayout[key];
  const a = AGE[key];
  const headSrc = FRAME.neck - FRAME.headTop;   /* 208 */
  const bodySrc = FRAME.feet - FRAME.neck;      /* 476 */
  const H = a.H * FRAME.dollH;                  /* 목표 전체 키 */
  const f = a.head * (headSrc / FRAME.dollH);    /* 목표 머리 비율(전체 키 대비) */
  const hf = f * bodySrc / ((1 - f) * headSrc);  /* 그 비율을 만드는 머리 확대 배율 */
  const K = H / (bodySrc + headSrc * hf);        /* 몸통·다리 전체 배율 */
  const L = {
    age: key, a: a, H: H, K: K,
    headMul: hf,
    hsX: K * a.hx, hsY: K * hf,                 /* 머리(목선 위) 배율 */
    bsX: K * a.bx, bsY: K,                      /* 몸통·다리(목선 아래) 배율 */
    headH: headSrc * K * hf,
    neckY: -bodySrc * K,                        /* 목선 y (발밑 0 기준) */
    headCy: -bodySrc * K - headSrc * K * hf / 2
  };
  _ageLayout[key] = L;
  return L;
}

function makeRig(st) {
  const L = ageLayout(st && st.age);
  const by = function (srcY) { return (srcY - FRAME.feet) * L.K; };
  const K = L.K;
  const r = {
    H: L.H, K: K, top: -L.H,
    hsX: L.hsX, hsY: L.hsY, bsX: L.bsX, bsY: L.bsY,
    neckY: L.neckY, headH: L.headH,
    hry: L.headH / 2,
    hrx: 143 * L.hsX,
    headCy: L.headCy,
    chinY: L.neckY,
    neckBase: by(244),
    shY: by(250), waistY: by(432), hipY: by(470), kneeY: by(582), ankleY: by(704),
    torso: by(432) - by(250),
    hemW: 116 * L.bsX, shW: 52 * L.bsX, wsW: 32 * L.bsX, hpW: 44 * L.bsX
  };
  return r;
}

/* ---------------- 기본 도형 헬퍼 ---------------- */
function star4(ctx, x, y, r, color) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
  ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
  ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
  ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.restore();
}
function star5Path(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.46 : r;
    const a = (rot || 0) - Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function heartPath(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.95);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.12, cx - s * 1.08, cy - s * 0.95, cx, cy - s * 0.30);
  ctx.bezierCurveTo(cx + s * 1.08, cy - s * 0.95, cx + s * 1.25, cy + s * 0.12, cx, cy + s * 0.95);
  ctx.closePath();
}
function petalPath(ctx, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(s * 0.85, -s * 0.55, s * 0.72, s * 0.55, 0, s);
  ctx.bezierCurveTo(-s * 0.72, s * 0.55, -s * 0.85, -s * 0.55, 0, -s);
  ctx.closePath();
  ctx.restore();
}

/* =========================================================
   스프라이트 팩 로더 (char_data.js → window.SPR_DATA)
   sets: core_f/core_m (공통) · th_<pack> (옷장) · bk_<pack>_<0|1> (뒷모습)
   ========================================================= */
const _sprCache = {};
function sprImg(setKey, name) {
  const key = setKey + '/' + name;
  let o = _sprCache[key];
  if (o) return o.ok ? o : null;
  const D = window.SPR_DATA;
  const set = D && D.sets && D.sets[setKey];
  const rec = set && set[name];
  if (!rec) { _sprCache[key] = { ok: false }; return null; }
  const im = new Image();
  o = _sprCache[key] = { img: im, rec: rec, ok: false };
  im.onload = function () { o.ok = true; };
  im.onerror = function () { o.ok = false; };
  im.src = rec.d;
  return null;
}
function sprPeek(setKey, name) {
  const o = _sprCache[setKey + '/' + name];
  return !!(o && o.ok);
}
function preloadSprites() {
  const D = window.SPR_DATA;
  if (!D) return;
  for (const k in D.sets) for (const n in D.sets[k]) sprImg(k, n);
}

/* 색감 틴트 (옷에만 적용 — 캐릭터마다 다른 무드) : hue-rotate / saturate / brightness */
const TONES = [
  { h: 0, s: 1, b: 1 },
  { h: -22, s: 1.06, b: 1.02 },
  { h: -150, s: 0.96, b: 1.03 },
  { h: 42, s: 0.96, b: 1.04 },
  { h: 98, s: 0.92, b: 1.02 },
  { h: 16, s: 1.2, b: 1.02 },
  { h: -62, s: 1.1, b: 0.99 },
  { h: 10, s: 0.82, b: 1.06 }
];
const _tintCache = {};
let _ctxFilterOK = null;
function ctxFilterSupported() {
  if (_ctxFilterOK === null) {
    try { const c = document.createElement('canvas').getContext('2d'); _ctxFilterOK = ('filter' in c); }
    catch (e) { _ctxFilterOK = false; }
  }
  return _ctxFilterOK;
}
function tintedCanvas(setKey, name, o, tone) {
  const tn = TONES[tone | 0];
  if (!tn || (!tn.h && tn.s === 1 && tn.b === 1)) return null;
  if (!ctxFilterSupported()) return null;
  const key = setKey + '/' + name + '/t' + tone;
  if (_tintCache[key]) return _tintCache[key];
  const w = Math.max(1, Math.ceil(o.rec.w)), h = Math.max(1, Math.ceil(o.rec.h));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.filter = 'hue-rotate(' + tn.h + 'deg) saturate(' + tn.s + ') brightness(' + tn.b + ')';
  c.drawImage(o.img, 0, 0, w, h);
  _tintCache[key] = cv;
  return cv;
}

/* ---------------- 상태 정규화 (예전 저장 캐릭터도 새 파츠 체계로 자연 변환) ---------------- */
function skinLayerName(skin) {
  if (skin === 'beige') return 'base_beige';
  if (skin === 'peach' || !skin) return 'base';
  return 'base_' + skin;
}
function validPartValue(gender, key, v) {
  if (v === 'a' || v === 'b') return true;
  if (typeof v !== 'string') return false;
  if (v.slice(0, 2) === 'p:') {
    const rest = v.slice(2), j = rest.lastIndexOf(':');
    if (j < 0) return false;
    const p = themePackById(rest.slice(0, j));
    const idx = rest.slice(j + 1) === 'b' ? 1 : 0;
    return !!(p && p.gender === gender && p[key] && p[key][idx]);
  }
  if (v.slice(0, 2) === 'x:') return !!extraPartOf(gender, v);
  return false;
}
function normalizeChar(c) {
  const packs = (typeof THEME_PACKS !== 'undefined') ? THEME_PACKS : [];
  const out = Object.assign({}, DEFAULT_CHAR, c || {});
  out.gender = out.gender === 'm' ? 'm' : 'f';
  out.age = ({ child: 1, teen: 1, adult: 1 })[out.age] ? out.age : 'teen';
  if (c && c.coat !== undefined && c.outer === undefined) out.outer = ({ cape: 'a', bolero: 'b' })[c.coat] || 'a';
  if (c && c.bag !== undefined && c.prop === undefined) out.prop = ({ heartbag: 'a', wand: 'b' })[c.bag] || 'a';
  let pack = packs.find(function (t) { return t.id === out.theme; });
  if (!pack || pack.gender !== out.gender) {
    const pool = packs.filter(function (t) { return t.gender === out.gender; });
    pack = pool[0] || null;
    out.theme = pack ? pack.id : '';
  }
  /* 아주 옛(v1) 저장값을 팩 인덱스(a/b)로 옮긴다 */
  const maps = {
    hair: { long: 'a', twin: 'b' }, hairColor: { brown: 'a', lavender: 'b' },
    top: { puff: 'a', offshoulder: 'b' }, bottom: { dress: 'a', pleat: 'b' },
    outer: { cape: 'a', bolero: 'b' }, shoes: { mary: 'a', ballet: 'b' },
    headwear: { ribbon: 'a', tiara: 'b' }, accessory: { earring: 'a', glasses: 'b' },
    prop: { heartbag: 'a', wand: 'b' }, wings: { glass: 'a', angel: 'b' }
  };
  for (const k in maps) {
    if (k === 'top' || k === 'bottom') { if (out[k] !== 'a' && out[k] !== 'b' && out[k] !== 'c' && out[k] !== 'd') out[k] = maps[k][out[k]] || 'a'; }
    else if (k === 'hair' || k === 'hairColor') { /* 아래에서 처리 */ }
    else if (out[k] !== 'a' && out[k] !== 'b') { mapPartOld(out, k, maps); }
  }
  if (out.hair === 'long') out.hair = 'longwave';   /* 아주 옛 v1 머리 이름 → 새 스타일 */
  /* 머리: 예전 저장본(hair 'a'/'b' + 그 팩의 머리)은 그대로 유지, 새 캐릭터는 스타일 id */
  const legacyHair = (out.hair === 'a' || out.hair === 'b') && pack && pack.hair && pack.hair.length;
  const styles = HAIR_STYLES[out.gender] || [];
  if (legacyHair) {
    if (out.hairColor !== 'a' && out.hairColor !== 'b') {
      const hc = HAIR_COLORS.find(function (o) { return o.v === out.hairColor; });
      out.hairColor = (hc && hc.back) ? 'b' : 'a';
    }
  } else {
    if (!styles.some(function (o) { return o.v === out.hair; })) out.hair = styles[0] ? styles[0].v : 'bob';
    if (!HAIR_COLORS.some(function (o) { return o.v === out.hairColor; })) out.hairColor = 'brown';
  }
  if (!SKINS.some(function (o) { return o.v === out.skin; })) out.skin = 'peach';
  if (['a', 'b', 'c', 'd'].indexOf(out.top) < 0) out.top = 'a';
  if (out.bottom !== 'a' && out.bottom !== 'b') out.bottom = 'a';
  for (const k of ['outer', 'shoes', 'headwear', 'accessory', 'prop', 'wings']) {
    if (!validPartValue(out.gender, k, out[k])) out[k] = 'a';
  }
  const enums = {
    face: ['round', 'vline'], eyes: ['round', 'cat'], eyeColor: EYE_COLORS.map(function (o) { return o.v; }),
    lash: ['soft', 'arched'], blush: ['peach', 'pinkglit'], mouth: ['smile', 'open'], bangs: ['see', 'star'],
    effect: ['petal', 'stardust'], zone: ['sakura', 'palace']
  };
  for (const k in enums) { if (enums[k].indexOf(out[k]) < 0) out[k] = enums[k][0]; }
  out.tone = (typeof out.tone === 'number' && out.tone >= 0 && out.tone < TONES.length) ? (out.tone | 0) : 0;
  return out;
}
function mapPartOld(out, k, maps) {
  /* v1 저장값이거나 알 수 없는 값은 해당 팩의 a/b로 되돌린다 */
  if (out[k] in maps[k]) out[k] = maps[k][out[k]];
}

/* ---------------- 상태 → 스프라이트 세트/레이어 계획 ---------------- */
function packOf(st) {
  const packs = (typeof THEME_PACKS !== 'undefined') ? THEME_PACKS : [];
  return packs.find(function (t) { return t.id === st.theme; }) || packs[0];
}
function partResolve(st, key) {
  const gender = st.gender === 'm' ? 'm' : 'f';
  const pack = packOf(st);
  const v = st[key];
  const pref = { shoes: 'shoes', headwear: 'head', accessory: 'acc', prop: 'prop', wings: 'wings' }[key] || key;
  let p = null, idx = 0, extra = null;
  if (v === 'a' || v === 'b') { p = pack; idx = v === 'b' ? 1 : 0; }
  else if (typeof v === 'string' && v.slice(0, 2) === 'p:') {
    const rest = v.slice(2), j = rest.lastIndexOf(':');
    p = themePackById(rest.slice(0, j)); idx = rest.slice(j + 1) === 'b' ? 1 : 0;
  } else if (typeof v === 'string' && v.slice(0, 2) === 'x:') {
    extra = extraPartOf(gender, v);
    if (!extra) return null;
    return { s: 'x_' + gender, n: extra.n, c: true };
  }
  if (!p || !p[key] || !p[key][idx]) return null;
  const r = { s: 'th_' + p.id, n: pref + '_' + (idx ? 'b' : 'a'), c: true };
  if (key === 'outer') r.over = !!p.outer[idx].over;
  return r;
}
function hairPlanItem(st, pack, gender) {
  if ((st.hair === 'a' || st.hair === 'b') && pack && pack.hair && pack.hair.length) {
    return { s: 'th_' + pack.id, n: 'hair_' + (st.hair === 'b' ? 'B' : 'A') + (st.hairColor === 'b' ? 1 : 0) };
  }
  const list = HAIR_STYLES[gender] || [];
  let style = st.hair;
  if (!list.some(function (o) { return o.v === style; })) style = list[0] ? list[0].v : 'bob';
  let cid = st.hairColor;
  if (!HAIR_COLORS.some(function (o) { return o.v === cid; })) cid = 'brown';
  return { s: 'hair_' + gender, n: 'h_' + style + '_' + cid };
}
function frontSprPlan(st) {
  const core = 'core_' + (st.gender === 'm' ? 'm' : 'f');
  const gender = st.gender === 'm' ? 'm' : 'f';
  const pack = packOf(st);
  const th = 'th_' + (pack ? pack.id : '');
  const plan = [];
  plan.push({ s: core, n: skinLayerName(st.skin) });
  const ec = EYE_COLORS.some(function (o) { return o.v === st.eyeColor; }) ? st.eyeColor : 'brown';
  const eyes = st.eyes === 'cat'
    ? (ec === 'brown' ? 'eyes_cat_brown' : 'eyes_cat_' + ec)
    : (ec === 'brown' ? null : 'eyes_' + ec);
  if (eyes) plan.push({ s: core, n: eyes });
  if (st.lash === 'arched') plan.push({ s: core, n: 'lash_arched' });
  if (st.mouth === 'open') plan.push({ s: core, n: 'mouth_open' });
  const wref = partResolve(st, 'wings'); if (wref) plan.push(wref);
  const oref = partResolve(st, 'outer');
  const over = !!(oref && oref.over);
  if (oref && !over) plan.push({ s: oref.s, n: oref.n, c: true, bd: true });
  /* 옷: 상의 a/b (+ c/d = 같은 모양의 다른 컬러웨이) × 하의 a/b */
  let tShape = 'a', cw = false;
  if (st.top === 'b') tShape = 'b';
  else if (st.top === 'c') { tShape = 'a'; cw = true; }
  else if (st.top === 'd') { tShape = 'b'; cw = true; }
  const bShape = st.bottom === 'b' ? 'b' : 'a';
  plan.push({ s: th, n: (cw ? 'outx_' : 'out_') + tShape + bShape, c: true });
  const sref = partResolve(st, 'shoes'); if (sref) plan.push(sref);
  if (oref && over) plan.push({ s: oref.s, n: oref.n, c: true });
  plan.push(hairPlanItem(st, pack, gender));
  const href = partResolve(st, 'headwear'); if (href) plan.push(href);
  const aref = partResolve(st, 'accessory'); if (aref) plan.push(aref);
  const pref = partResolve(st, 'prop'); if (pref) plan.push(pref);
  return plan;
}
function backSprPlan(st) {
  const pack = packOf(st);
  let ci = 0;
  if (st.hairColor === 'b') ci = 1;
  else if (HAIR_COLORS.some(function (o) { return o.v === st.hairColor; })) {
    const hc = HAIR_COLORS.find(function (o) { return o.v === st.hairColor; });
    ci = hc && hc.back ? 1 : 0;
  }
  return [{ s: 'bk_' + (pack ? pack.id : '') + '_' + ci, n: 'body' }];
}

/* ---------------- 스프라이트 레이어 합성 (나이별 체형 분기) ----------------
   몸통·다리(上衣·하의·겉옷·신발·날개·소품)는 발밑 앵커로 전체 배율 K 하나만 적용,
   머리(머리카락·모자·장식·얼굴)는 목선을 축으로 한 번 더 확대/축소한다.
   맨몸 레이어(core base)만 목선에서 나뉘는데, 목은 가늘어 그 자리가 드러나지 않는다. */
function drawSprLayer(ctx, src, r, sx, sy, ex, ey, clip0, clip1) {
  ctx.save();
  ctx.transform(sx, 0, 0, sy, ex, ey);
  if (clip0 !== undefined) { ctx.beginPath(); ctx.rect(-4000, clip0, 8000, clip1 - clip0); ctx.clip(); }
  ctx.drawImage(src, r.x, r.y, r.w, r.h);
  ctx.restore();
}
function sprIsHead(n) {
  return n.indexOf('hair_') === 0 || n.indexOf('head_') === 0 || n.indexOf('acc_') === 0 ||
         n.indexOf('eyes_') === 0 || n.indexOf('lash_') === 0 || n.indexOf('mouth_') === 0;
}
function sprIsSkin(n) { return n === 'base' || n === 'base_beige'; }
function drawSprSet(ctx, plan, L, anim) {
  const D = window.SPR_DATA;
  if (!D) return false;
  let allOk = true;
  const t = (anim && anim.t) || 0;
  const NECK = FRAME.neck;
  /* 그리는 순서: 몸통·다리(옷) → 머리·얼굴 → 손에 든 소품
     (목걸이·깃 같은 옷이 목선을 넘어 올라와도 얼굴이 그 위에 놓이게) */
  const stages = [];
  for (const it of plan) {
    if (it.n.indexOf('prop_') === 0) stages.push(Object.assign({ stage: 2 }, it));
    else if (sprIsSkin(it.n)) { stages.push(Object.assign({ stage: 0, part: 'body' }, it)); stages.push(Object.assign({ stage: 1, part: 'head' }, it)); }
    else if (sprIsHead(it.n)) stages.push(Object.assign({ stage: 1 }, it));
    else stages.push(Object.assign({ stage: 0 }, it));
  }
  stages.sort(function (a, b) { return a.stage - b.stage; });
  for (const it of stages) {
    const o = sprImg(it.s, it.n);
    if (!o) { allOk = false; continue; }
    const r = o.rec;
    let src = o.img;
    if (it.c && anim && anim.tone) {
      const tc = tintedCanvas(it.s, it.n, o, anim.tone);
      if (tc) src = tc;
    }
    let ox = 0, oy = 0, fl = 1;
    if (anim && anim.sway) {
      if (it.n.indexOf('hair_') === 0) { ox = Math.sin(t * 2.6) * 2.4 / L.a.hx; oy = Math.sin(t * 3.4 + 0.6) * 1.2 / L.a.hx; }
      else if (it.bd) { ox = Math.sin(t * 2.2 + 0.8) * 3.0 / L.a.bx; }
      else if (it.n.indexOf('wings_') === 0) fl = 1 + 0.035 * Math.sin(t * 2.4);
    }
    const hsx = L.hsX * fl, hex = -FRAME.cx * hsx + ox, hey = L.neckY - NECK * L.hsY + oy;
    const bsx = L.bsX * fl, bex = -FRAME.cx * bsx + ox, bey = -FRAME.feet * L.bsY + oy;
    if (sprIsSkin(it.n)) {
      if (it.part === 'head') drawSprLayer(ctx, src, r, hsx, L.hsY, hex, hey, -4000, NECK);   /* 머리 */
      else drawSprLayer(ctx, src, r, bsx, L.bsY, bex, bey, NECK, 4000);                       /* 몸통·다리 */
    } else if (it.stage === 1) {
      drawSprLayer(ctx, src, r, hsx, L.hsY, hex, hey);               /* 머리 그룹 */
    } else {
      drawSprLayer(ctx, src, r, bsx, L.bsY, bex, bey);               /* 몸통·다리 그룹 */
    }
  }
  return allOk;
}

/* ---------------- 캔버스 보조 파츠 (블러셔·V라인·별 브릿지) — 머리 변형(L)을 따라간다 ---------------- */
function drawFaceFx(ctx, st, coreKey, L, t) {
  const D = window.SPR_DATA; if (!D) return;
  const A = D.anchors && D.anchors[coreKey];
  if (!A || !A.iris || A.iris.length < 2) return;
  const nx = function (v) { return (v - FRAME.cx) * L.hsX; };
  const ny = function (v) { return L.neckY + (v - FRAME.neck) * L.hsY; };
  const iL = A.iris[0], iR = A.iris[1];
  const dx = (iR[0] - iL[0]) / 2, eyeY = (iL[1] + iR[1]) / 2, cx = (iL[0] + iR[0]) / 2;
  const X = nx(cx), EY = ny(eyeY);

  /* 1) 볼터치 — 핑크 글리터 */
  if (st.blush === 'pinkglit') {
    const cdx = dx * 1.28 * L.hsX, cy = EY + dx * 0.86 * L.hsY, R = dx * 0.82 * L.hsX;
    for (const sd of [-1, 1]) {
      const bx = X + sd * cdx, by = cy;
      ctx.save();
      ctx.translate(bx, by); ctx.scale(1, 0.66);
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU);
      ctx.fillStyle = Rg(ctx, 0, 0, 0, 0, 0, R, [[0, 'rgba(255,96,158,.62)'], [0.55, 'rgba(255,125,178,.32)'], [1, 'rgba(255,125,178,0)']]);
      ctx.fill(); ctx.restore();
      const tw = 0.6 + 0.4 * Math.sin(t * 3 + sd);
      star4(ctx, bx - sd * R * 0.22, by - R * 0.28, R * 0.22 * tw, 'rgba(255,255,255,.95)');
      star4(ctx, bx + sd * R * 0.30, by + R * 0.06, R * 0.15 * tw, 'rgba(255,244,190,.95)');
      star4(ctx, bx + sd * R * 0.02, by + R * 0.30, R * 0.12, 'rgba(255,255,255,.9)');
      ctx.fillStyle = 'rgba(255,80,140,.92)';
      heartPath(ctx, bx + sd * R * 0.10, by - R * 0.02, R * 0.13); ctx.fill();
    }
  }

  /* 2) 얼굴형 — 갸름한 V라인 셰이딩 */
  if (st.face === 'vline') {
    const jy = ny(eyeY + dx * 1.42), jx = dx * 1.06 * L.hsX;
    for (const sd of [-1, 1]) {
      ctx.save();
      ctx.translate(X + sd * jx, jy); ctx.scale(0.58, 1);
      ctx.beginPath(); ctx.arc(0, 0, dx * 0.62 * L.hsY, 0, TAU);
      ctx.fillStyle = Rg(ctx, 0, 0, 0, 0, 0, dx * 0.62 * L.hsY, [[0, 'rgba(176,112,92,.26)'], [1, 'rgba(176,112,92,0)']]);
      ctx.fill(); ctx.restore();
    }
    const chy = ny(eyeY + dx * 1.62);
    ctx.save();
    ctx.translate(X, chy); ctx.scale(0.7, 1);
    ctx.beginPath(); ctx.arc(0, 0, dx * 0.36 * L.hsY, 0, TAU);
    ctx.fillStyle = Rg(ctx, 0, 0, 0, 0, 0, dx * 0.36 * L.hsY, [[0, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fill(); ctx.restore();
  }

  /* 3) 앞머리 포인트 — 별 브릿지 + 반짝 핀 */
  if (st.bangs === 'star') {
    const topY = ny(A.headTop), fy = ny(eyeY);
    const px = X - dx * 1.12 * L.hsX, py = topY + (fy - topY) * 0.42;
    const R = dx * 0.50 * L.hsX;
    ctx.save();
    ctx.translate(X - dx * 0.25 * L.hsX, topY + (fy - topY) * 0.30);
    ctx.rotate(-0.36);
    const gl = ctx.createLinearGradient(0, -R * 2.6, 0, R * 2.0);
    gl.addColorStop(0, 'rgba(255,250,225,0)'); gl.addColorStop(0.5, 'rgba(255,246,210,.62)'); gl.addColorStop(1, 'rgba(255,250,225,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.ellipse(0, 0, R * 0.24, R * 2.1, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(255,224,130,.95)'; ctx.shadowBlur = R * 1.4;
    star5Path(ctx, px, py, R, 0.25);
    ctx.fillStyle = Rg(ctx, px - R * 0.3, py - R * 0.35, 0, px, py, R, [[0, '#fffbe8'], [0.45, '#ffe27c'], [1, '#f0a836']]);
    ctx.fill();
    ctx.restore();
    star5Path(ctx, px, py, R, 0.25); ctx.strokeStyle = 'rgba(255,253,240,.95)'; ctx.lineWidth = Math.max(1, R * 0.12); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, R * 0.20, 0, TAU); ctx.fillStyle = '#ff9ec4'; ctx.fill();
    const tw = 0.55 + 0.45 * Math.sin(t * 3.2);
    star4(ctx, px + R * 1.35, py - R * 0.75, R * 0.34 * tw, 'rgba(255,255,255,.95)');
    star4(ctx, px - R * 0.95, py - R * 0.55, R * 0.26, 'rgba(255,246,200,.95)');
    star4(ctx, px + R * 0.75, py + R * 0.75, R * 0.22 * tw, 'rgba(255,255,255,.9)');
  }
}

/* ---------------- 오라 / 이펙트 ---------------- */
function drawAura(ctx, st, rig, t) {
  const cx = 0, cy = rig.shY + rig.torso * 0.25, r = rig.H * 0.62;
  const col = (st.wings === 'b' && st.theme && st.theme.indexOf('m_') === 0) ? '190,220,255' : '220,210,255';
  const pulse = 0.85 + 0.15 * Math.sin((t || 0) * 1.8);
  ctx.save();
  ctx.fillStyle = Rg(ctx, cx, cy, r * 0.08, cx, cy, r, [[0, 'rgba(' + col + ',' + 0.26 * pulse + ')'], [0.55, 'rgba(' + col + ',' + 0.10 * pulse + ')'], [1, 'rgba(' + col + ',0)']]);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawPetals(ctx, rig, t, alpha, n, layer) {
  const H = rig.H, w = rig.hemW;
  for (let i = 0; i < n; i++) {
    const s1 = ((i * 0.618 + (layer === 'back' ? 0.13 : 0)) % 1);
    const s2 = ((i * 0.377 + 0.41 + (layer === 'back' ? 0.27 : 0)) % 1);
    const dir = i % 2 ? 1 : -1;
    const ang = i * 1.7 + t * 0.55 * dir + layer.length;
    const rad = w * (1.05 + 0.5 * s1) + 26;
    const px = Math.cos(ang) * rad * 1.08;
    const py = rig.top - 10 + ((s2 + t * 0.045 * (0.6 + s1)) % 1) * (H + 40) + Math.sin(ang * 1.6) * 14;
    const size = 7 + s1 * 7;
    ctx.save(); ctx.globalAlpha = alpha * (0.75 + 0.25 * Math.sin(t * 2 + i));
    petalPath(ctx, px, py, size, ang * 0.9 + s2 * 3);
    ctx.fillStyle = Lg(ctx, px - size, py - size, px + size, py + size, [[0, '#ffe3ef'], [0.55, '#ffa9cc'], [1, '#f47aa8']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
  }
}
function drawStardust(ctx, rig, t, alpha, n, layer) {
  const H = rig.H, w = rig.hemW;
  for (let i = 0; i < n; i++) {
    const s1 = ((i * 0.618 + (layer === 'back' ? 0.21 : 0)) % 1);
    const s2 = ((i * 0.377 + 0.35 + (layer === 'back' ? 0.33 : 0)) % 1);
    const ang = i * 2.1 + t * 0.35 * (i % 2 ? 1 : -1);
    const rad = w * (0.8 + 0.75 * s1) + 20;
    const px = Math.cos(ang) * rad * 1.1;
    const py = rig.top + 10 + s2 * (H - 10) + Math.sin(ang * 1.4) * 18;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 3.2 + i * 1.9));
    const r = 3.5 + s1 * 6.5;
    ctx.save(); ctx.globalAlpha = alpha * tw;
    const g = Rg(ctx, px, py, 0, px, py, r * 2.4, [[0, 'rgba(255,250,210,.95)'], [0.4, 'rgba(255,230,150,.45)'], [1, 'rgba(255,230,150,0)']]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * 2.4, 0, TAU); ctx.fill();
    star4(ctx, px, py, r * 1.5, i % 3 === 0 ? '#fff' : '#fff4c2');
    ctx.restore();
  }
}

/* ---------------- 전체 캐릭터 (정면) ----------------
   opt: { pose, t, noShadow } — 포즈는 3D 스프라이트의 바운스·틸트·점프 변환 + 이펙트 */
function drawCharacter(ctx, st, opt) {
  opt = opt || {};
  st = normalizeChar(st);
  const pose = opt.pose || 'basic';
  const t = opt.t || 0;
  const rig = makeRig(st);
  const L = ageLayout(st.age);
  const D = window.SPR_DATA;
  if (!D) return rig;
  const H = rig.H;

  let rot = 0, tx = 0, ty = 0, sc = 1;
  if (pose === 'v') {
    rot = Math.sin(t * 2.0) * 0.035; ty = -Math.abs(Math.sin(t * 3.0)) * H * 0.018; sc = 1.015;
  } else if (pose === 'wave') {
    rot = Math.sin(t * 3.2) * 0.075; ty = -Math.abs(Math.sin(t * 6.4)) * H * 0.006;
  } else if (pose === 'hip') {
    rot = 0.055 + Math.sin(t * 2.2) * 0.022; tx = H * 0.014;
  } else if (pose === 'heart') {
    ty = -(Math.abs(Math.sin(t * 3.4)) * H * 0.045 + H * 0.012); rot = Math.sin(t * 3.4) * 0.03;
  } else {
    rot = Math.sin(t * 1.5) * 0.012; ty = Math.sin(t * 2.1) * H * 0.004;
  }

  if (!opt.noShadow) {
    ctx.save();
    ctx.fillStyle = Rg(ctx, 0, 2, 0, 0, 2, rig.hemW * (pose === 'heart' ? 0.9 : 1.25), [[0, 'rgba(60,30,80,.26)'], [1, 'rgba(60,30,80,0)']]);
    ctx.translate(0, 0); ctx.scale(1, 0.16); ctx.beginPath(); ctx.arc(0, 10, rig.hemW * (pose === 'heart' ? 0.9 : 1.25), 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(rot);
  ctx.scale(sc, sc);
  drawAura(ctx, st, rig, t);
  drawSprSet(ctx, frontSprPlan(st), L, { t: t, sway: true, tone: st.tone });
  drawFaceFx(ctx, st, 'core_' + (st.gender === 'm' ? 'm' : 'f'), L, t);
  if (st.effect === 'petal') drawPetals(ctx, rig, t, 1, 7, 'front');
  if (st.effect === 'stardust') drawStardust(ctx, rig, t, 1, 11, 'front');
  ctx.restore();
  return rig;
}

/* ---------------- 관문 미리보기용 크롭 ---------------- */
const CROPS = {
  head(rig) { const half = rig.headH * 0.96; return { x: 0, y: rig.headCy + rig.headH * 0.07, half: half }; },
  bust(rig) { const top = rig.top - 26 * rig.K, bot = rig.waistY + 70 * rig.K; return { x: 0, y: (top + bot) / 2, half: Math.max((bot - top) / 2, rig.shW + 90 * rig.K) }; },
  lower(rig) { const top = rig.neckY + 6 * rig.K, bot = 16; return { x: 0, y: (top + bot) / 2, half: Math.max((bot - top) / 2 * 1.02, rig.hemW * 1.32) }; },
  feet(rig) { const top = rig.kneeY - 26 * rig.K, bot = 14; return { x: 0, y: (top + bot) / 2, half: (bot - top) / 2 * 1.08 }; },
  full(rig) { const top = rig.top - 34 * rig.K, bot = rig.kneeY - 6 * rig.K; return { x: 0, y: (top + bot) / 2, half: Math.max((bot - top) / 2 * 1.22, rig.shW + 126 * rig.K) }; }
};

const _previewCache = new Map();
function renderPreview(st, gate, optV, size) {
  size = size || 360;
  st = normalizeChar(st);
  const key = gate.key + ':' + optV + ':' + JSON.stringify(st) + ':' + size;
  if (_previewCache.has(key)) return _previewCache.get(key);
  const tmp = Object.assign({}, st);
  tmp[gate.key] = optV;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const x = cv.getContext('2d');
  let ready = true;
  if (gate.crop === 'bg') {
    const bg = BG_LIST.find(function (b) { return b.v === optV; }) || BG_LIST[0];
    const im = bgImg(bg.file);
    drawCover(x, im, 0, 0, size, size);
    x.fillStyle = 'rgba(255,255,255,.10)'; x.fillRect(0, 0, size, size);
    const g = x.createLinearGradient(0, size * 0.6, 0, size);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(40,20,60,.35)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    if (!im) ready = false;
  } else {
    const rig = makeRig(tmp);
    const box = CROPS[gate.crop](rig);
    const plan = frontSprPlan(tmp);
    for (const it of plan) { if (!sprPeek(it.s, it.n)) { ready = false; sprImg(it.s, it.n); } }
    const g = x.createRadialGradient(size / 2, size * 0.52, size * 0.05, size / 2, size * 0.52, size * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    const s = (size / (box.half * 2)) * 0.99;
    x.save();
    x.translate(size / 2, size / 2);
    x.scale(s, s);
    x.translate(-box.x, -box.y);
    drawCharacter(x, tmp, { pose: 'basic', t: 0.6, noShadow: gate.crop !== 'full' && gate.crop !== 'lower' && gate.crop !== 'feet' });
    if (gate.key === 'effect') {
      if (optV === 'petal') drawPetals(x, rig, 0.6, 1, 15, 'front');
      else drawStardust(x, rig, 0.6, 1, 24, 'front');
    }
    x.restore();
  }
  if (!ready) return cv;
  if (_previewCache.size > 90) _previewCache.clear();
  _previewCache.set(key, cv);
  return cv;
}
