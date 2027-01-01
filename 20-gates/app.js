/* =========================================================
   20개의 관문 — 앱 흐름 · 화면 전환 · 오디오 · 저장 · 갤러리
   ========================================================= */
'use strict';

const $ = function (id) { return document.getElementById(id); };

/* ---------------- 저장소: localStorage가 막힌 환경(시크릿 모드·iframe 등)에서도 메모리로 동작 ---------------- */
const Store = (function () {
  const mem = {};
  let persistent = false;
  try { localStorage.setItem('tg.__probe', '1'); localStorage.removeItem('tg.__probe'); persistent = true; } catch (e) { persistent = false; }
  function keys() {
    const out = [];
    if (persistent) {
      try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && out.indexOf(k) < 0) out.push(k); } } catch (e) { persistent = false; }
    }
    for (const k in mem) if (out.indexOf(k) < 0) out.push(k);
    return out;
  }
  return {
    get persistent() { return persistent; },
    get: function (k) {
      if (Object.prototype.hasOwnProperty.call(mem, k)) return mem[k];
      if (persistent) { try { return localStorage.getItem(k); } catch (e) { persistent = false; } }
      return null;
    },
    set: function (k, v) {
      v = String(v);
      if (persistent) { try { localStorage.setItem(k, v); delete mem[k]; return true; } catch (e) { persistent = false; } }
      mem[k] = v;
      return false;
    },
    remove: function (k) { delete mem[k]; if (persistent) { try { localStorage.removeItem(k); } catch (e) { persistent = false; } } },
    keys: keys
  };
})();
const APP = {
  screen: 'title', prev: '',
  draft: { gender: 'f', age: 'teen', theme: 'f_princess', tone: 0, char: null },
  finRaf: 0, finT: 0, finCh: null,
  lastShot: null, lastShotBlob: null, lastShotName: '20-gates-result.png', delTimer: null
};

/* 새 캐릭터: 성별에 맞는 옷장 팩 1개를 무작위로 고르고, 옷 조합·색감 틴트도 매번 새로 섞는다.
   (어떤 팩이 뽑혔는지는 화면에 표시하지 않는다) */
function rollTheme(gender) {
  const pool = themePacksFor(gender);
  if (!pool.length) return 'f_princess';
  return pool[Math.floor(Math.random() * pool.length)].id;
}
function randomChar(gender, age, themeId, tone) {
  const c = Object.assign({}, DEFAULT_CHAR, { gender: gender, age: age, theme: themeId, tone: tone });
  const rnd = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  c.skin = (Math.random() < 0.72 ? rnd(SKINS.slice(0, 9)) : rnd(SKINS.slice(9))).v;
  c.hair = rnd(HAIR_STYLES[gender] || HAIR_STYLES.f).v;
  c.hairColor = rnd(HAIR_COLORS).v;
  c.top = rnd(['a', 'b', 'c', 'd']);
  c.bottom = rnd(['a', 'b']);
  for (const k of ['outer', 'shoes', 'headwear', 'accessory', 'prop', 'wings']) {
    const pool = partPool(k, gender);
    c[k] = pool.length ? rnd(pool).v : 'a';
  }
  c.eyes = rnd(['round', 'cat']);
  c.eyeColor = rnd(EYE_COLORS).v;
  c.blush = rnd(['peach', 'pinkglit']);
  c.mouth = rnd(['smile', 'open']);
  c.bangs = rnd(['see', 'star']);
  c.effect = rnd(['petal', 'stardust']);
  return normalizeChar(c);
}
function newDraft(keepAge) {
  const g = APP.draft.gender === 'm' ? 'm' : 'f';
  APP.draft.gender = g;
  APP.draft.theme = rollTheme(g);
  APP.draft.tone = Math.floor(Math.random() * TONES.length);
  APP.draft.char = randomChar(g, APP.draft.age, APP.draft.theme, APP.draft.tone);
}

/* ---------------- 오디오 (BGM <audio loop> + 효과음 MP3) ---------------- */
const AudioMgr = {
  on: true, started: false, bgm: null, pools: {}, adMuted: false,
  init: function () {
    this.bgm = $('bgm');
    this.bgm.volume = 0.5;
    for (const k of ['tap', 'gate', 'fanfare', 'shutter']) {
      const a = new Audio('sfx_' + k + '.mp3');
      a.preload = 'auto';
      this.pools[k] = a;
    }
    const saved = Store.get('tg.sound');
    this.on = saved !== '0';
    this.refresh();
  },
  setAdMute: function (m) {
    this.adMuted = !!m;
    if (this.adMuted) { try { this.bgm.pause(); } catch (e) {} }
    else { this.refresh(); }
  },
  refresh: function () {
    const b = $('sndBtn');
    if (this.on) { b.textContent = T('🎵 BGM'); b.classList.remove('off'); }
    else { b.textContent = '🔇 OFF'; b.classList.add('off'); }
    if (this.on && this.started && !this.adMuted) {
      const p = this.bgm.play();
      if (p && p.catch) p.catch(function () {});
    } else if (!this.on || this.adMuted) {
      this.bgm.pause();
    }
  },
  unlock: function () {
    if (this.started) return;
    this.started = true;
    if (this.on && !this.adMuted) {
      const p = this.bgm.play();
      if (p && p.catch) p.catch(function () {});
    }
  },
  sfx: function (k, v) {
    if (!this.on || this.adMuted) return;
    try {
      const base = this.pools[k];
      if (!base) return;
      const a = base.cloneNode();
      a.volume = v == null ? 0.8 : v;
      const p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  },
  toggle: function () {
    this.on = !this.on;
    Store.set('tg.sound', this.on ? '1' : '0');
    if (this.on) { this.unlock(); this.sfx('tap', 0.6); }
    this.refresh();
  }
};

/* ---------------- 유틸 ---------------- */
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }
function toast(msg, ms) {
  const t = $('toast');
  t.textContent = msg; show(t);
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { hide(t); }, ms || 1800);
}
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
function safeName(s) {
  const def = I18N.isEn ? 'Character' : '캐릭터';
  return String(s || def).replace(/[\/\\:*?"<>|]/g, '').slice(0, 20) || def;
}

/* ---------------- 저장 (Store: 캐릭터별 tg.char.<id>) ---------------- */
function listChars() {
  const out = [];
  try {
    for (const k of Store.keys()) {
      if (k && k.indexOf('tg.char.') === 0) {
        try { const o = JSON.parse(Store.get(k)); if (o && o.id && o.char) out.push(o); } catch (e) {}
      }
    }
  } catch (e) {}
  out.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
  return out;
}
function autoName() {
  let max = 0;
  for (const c of listChars()) {
    const m = /^(?:캐릭터|Character\s*)(\d+)$/.exec(c.name || '');
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return I18N.isEn ? ('Character ' + (max + 1)) : ('캐릭터' + (max + 1));
}
function saveChar(cur) {
  try { Store.set('tg.char.' + cur.id, JSON.stringify(cur)); return true; } catch (e) { return false; }
}
function refreshTitleCount() {
  const n = listChars().length;
  const gc = $('galCount'); if (gc) gc.textContent = n;
  $('galCount2').textContent = n ? (I18N.isEn ? n + ' saved' : n + '명') : '';
}

/* ---------------- 화면 전환 ---------------- */
function setScreen(name) {
  const was = APP.screen;
  APP.screen = name;
  try { document.body.dataset.screen = name; } catch (e) {}
  const map = { title: 'titleScreen', gallery: 'galleryScreen', photo: 'photoScreen' };
  for (const k in map) {
    if (k === name) show($(map[k])); else hide($(map[k]));
  }
  if (name !== 'run') {
    $('runCanvas').classList.add('hidden');
    hide($('runUI'));
  }
  if (name === 'title') {
    if (was !== 'title' || !APP.draft.char) newDraft();   // 새 캐릭터 = 새 옷장·색감 조합
    refreshTitleCount();
    startTitleLoop();
  } else {
    stopTitleLoop();
  }
}

/* ---------------- 타이틀 미리보기 ---------------- */
const TL = { cv: null, ctx: null, raf: 0, w: 0, h: 0, dpr: 1 };
function startTitleLoop() {
  if (!TL.cv) { TL.cv = $('titleChar'); TL.ctx = TL.cv.getContext('2d'); }
  if (TL.raf) return;
  TL.raf = requestAnimationFrame(titleTick);
}
function stopTitleLoop() { if (TL.raf) cancelAnimationFrame(TL.raf); TL.raf = 0; }
function titleTick(now) {
  if (APP.screen !== 'title') { TL.raf = 0; return; }
  const cv = TL.cv, ctx = TL.ctx;
  const r = cv.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(1, Math.floor(r.width)), H = Math.max(1, Math.floor(r.height));
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const t = now / 1000;
  const ch = APP.draft.char || normalizeChar({ gender: APP.draft.gender, age: APP.draft.age });
  const rig = makeRig(ch);
  const s = Math.min(H * 0.94 / AGE_REF_H, W * 0.92 / (rig.hemW * 2.95));
  const cx = W / 2, gy = H * 0.965;
  // 뒤 빛
  const g = ctx.createRadialGradient(cx, gy - rig.H * s * 0.48, 8, cx, gy - rig.H * s * 0.48, rig.H * s * 0.74);
  g.addColorStop(0, 'rgba(255,255,255,.92)'); g.addColorStop(0.55, 'rgba(255,248,254,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(cx, gy - rig.H * s * 0.48, rig.H * s * 0.56, rig.H * s * 0.72, 0, 0, Math.PI * 2); ctx.fill();
  // 바닥 그림자 + 받침 링
  ctx.save(); ctx.translate(cx, gy); ctx.scale(1, 0.2);
  const sh = ctx.createRadialGradient(0, 0, 4, 0, 0, rig.hemW * s * 1.35);
  sh.addColorStop(0, 'rgba(90,50,130,.26)'); sh.addColorStop(1, 'rgba(90,50,130,0)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(0, 0, rig.hemW * s * 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, gy + 1, rig.hemW * s * 1.15, rig.hemW * s * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
  // 반짝이
  for (let i = 0; i < 8; i++) {
    const a = i * 0.9 + t * 0.5, r2 = rig.H * s * (0.45 + 0.12 * (i % 3));
    const sx = cx + Math.cos(a) * r2 * 0.62, sy = gy - rig.H * s * 0.5 + Math.sin(a * 1.3) * r2 * 0.55;
    const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 2.0 + i * 1.7));
    star4(ctx, sx, sy, 4 + (i % 3) * 2.5, 'rgba(255,255,255,' + tw + ')');
  }
  ctx.save(); ctx.translate(cx, gy); ctx.scale(s, s);
  drawCharacter(ctx, ch, { pose: 'basic', t: t * 0.8 });
  ctx.restore();
  TL.raf = requestAnimationFrame(titleTick);
}

/* ---------------- 타이틀 조작 ---------------- */
function bindTitle() {
  $('segGender').addEventListener('click', function (e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.v !== APP.draft.gender) { APP.draft.gender = b.dataset.v; newDraft(); }
    for (const x of this.children) x.classList.toggle('on', x === b);
    AudioMgr.sfx('tap', 0.5);
  });
  $('segAge').addEventListener('click', function (e) {
    const b = e.target.closest('button'); if (!b) return;
    APP.draft.age = b.dataset.v;
    if (APP.draft.char) APP.draft.char.age = b.dataset.v;
    for (const x of this.children) x.classList.toggle('on', x === b);
    AudioMgr.sfx('tap', 0.5);
  });
  $('btnStart').addEventListener('click', function () {
    AudioMgr.unlock(); AudioMgr.sfx('tap', 0.7);
    startRun();
  });
  $('btnGallery').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); openGallery('title'); });
  $('sndBtn').addEventListener('click', function () { AudioMgr.toggle(); });
  $('langBtn').addEventListener('click', function () { toggleLanguage(); });
}

/* ---------------- 언어 전환 ---------------- */
function refreshLangUi() {
  const lb = $('langBtn');
  if (lb) lb.textContent = I18N.isEn ? '🌐 한국어' : '🌐 English';
  refreshTitleCount();
  AudioMgr.refresh();
  if (APP.screen === 'gallery') renderGallery();
  if (APP.screen === 'photo') {
    $('photoTitle').textContent = T('내 캐릭터 포토존');
    hide($('pSheet')); Photo.P.sheet = null;
    document.querySelectorAll('.p-tool').forEach(function (b) { b.classList.remove('on'); });
  }
  if (APP.screen === 'run') setHud(Math.min(Runner.S.idx, GATES.length));
}
function toggleLanguage() {
  I18N.toggle();
  refreshLangUi();
  AudioMgr.sfx('tap', 0.5);
}

/* ---------------- 러너 ---------------- */
const RUN = { char: null };
function setHud(idx) {
  if (idx >= GATES.length) {
    $('hudNum').textContent = GATES.length + ' / ' + GATES.length;
    $('hudIcon').textContent = '📸'; $('hudCat').textContent = T('포토존 피날레');
    return;
  }
  const g = GATES[idx];
  $('hudNum').textContent = (idx + 1) + ' / ' + GATES.length;
  $('hudIcon').textContent = g.icon; $('hudCat').textContent = T(g.cat);
}

/* ---------------- Poki 이벤트 흐름 ---------------- */
let EVER_PLAYED = false;
function breakThen(fn) {
  try {
    PokiAdapter.commercialBreak().then(function () { fn(); }, function () { fn(); });
  } catch (e) { fn(); }
}
function startRun() {
  if (PokiAdapter.inAd) return;
  if (!EVER_PLAYED) { EVER_PLAYED = true; actuallyStartRun(); return; }
  breakThen(actuallyStartRun);
}
function actuallyStartRun() {
  setScreen('run');
  GATES = buildGates(APP.draft.theme, true);   // 관문 옵션 순서도 매 판 새로 섞는다
  RUN.char = normalizeChar(Object.assign({}, APP.draft.char, { age: APP.draft.age }));
  $('runCanvas').classList.remove('hidden');
  show($('runUI'));
  Runner.S.cv = $('runCanvas'); Runner.S.ctx = Runner.S.cv.getContext('2d');
  setHud(0);
  $('runHint').classList.remove('gone');
  $('btnL').classList.remove('on'); $('btnR').classList.remove('on');
  Runner.start(RUN.char, onCross, onRunDone, onStep);
  PokiAdapter.gameplayStart();
}
function onStep(dir) {
  AudioMgr.sfx('tap', 0.45);
  $('btnL').classList.toggle('on', dir < 0);
  $('btnR').classList.toggle('on', dir > 0);
  clearTimeout(onStep._t);
  onStep._t = setTimeout(function () { $('btnL').classList.remove('on'); $('btnR').classList.remove('on'); }, 260);
}
function onCross(opt, gate, i, ch) {
  AudioMgr.sfx('gate', 0.85);
  setHud(i + 1);
  if (i >= 1) $('runHint').classList.add('gone');
  RUN.char = ch;
}
function onRunDone(ch) {
  Runner.stop();
  PokiAdapter.gameplayStop();
  setTimeout(function () { showFinale(ch); }, 420);
}
function bindRunInput() {
  $('btnL').addEventListener('pointerdown', function (e) { e.preventDefault(); Runner.choose(-1); });
  $('btnR').addEventListener('pointerdown', function (e) { e.preventDefault(); Runner.choose(1); });
  // 화면 탭 / 스와이프
  const cv = $('runCanvas');
  let sx = 0, sy = 0, moved = false, t0 = 0, active = false;
  cv.addEventListener('pointerdown', function (e) {
    if (APP.screen !== 'run') return;
    active = true; sx = e.clientX; sy = e.clientY; moved = false; t0 = Date.now();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!active) return;
    if (Math.abs(e.clientX - sx) > 14 || Math.abs(e.clientY - sy) > 14) moved = true;
  });
  cv.addEventListener('pointerup', function (e) {
    if (!active) return; active = false;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 0.8) { Runner.choose(dx < 0 ? -1 : 1); return; }
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16 && Date.now() - t0 < 600) {
      Runner.choose(e.clientX < window.innerWidth * 0.5 ? -1 : 1);
    }
  });
  cv.addEventListener('pointercancel', function () { active = false; });
  window.addEventListener('keydown', function (e) {
    if (APP.screen !== 'run') return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    /* 주행 중에만 좌/우 선택 — 완주 후 이름 입력(키보드 a·d 등)을 가로채지 않는다 */
    if (!Runner.S.active || Runner.S.paused || Runner.S.finished) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); Runner.choose(-1); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); Runner.choose(1); }
  });
  $('btnPause').addEventListener('click', function () {
    if (APP.screen !== 'run' || !Runner.S.active || PokiAdapter.inAd) return;
    Runner.setPaused(true);
    AudioMgr.sfx('tap', 0.5);
    show($('pauseModal'));
    PokiAdapter.gameplayStop();
  });
  $('btnResume').addEventListener('click', function () {
    if (PokiAdapter.inAd) return;
    AudioMgr.sfx('tap', 0.5);
    breakThen(function () {
      hide($('pauseModal'));
      Runner.setPaused(false);
      PokiAdapter.gameplayStart();
    });
  });
  $('btnQuit').addEventListener('click', function () {
    hide($('pauseModal'));
    Runner.setPaused(false);
    Runner.stop();
    PokiAdapter.gameplayStop();
    $('pauseModal').classList.add('hidden');
    setScreen('title');
  });
}

/* ---------------- 완주 & 이름 짓기 ---------------- */
const FIN = { cv: null, ctx: null };
function showFinale(ch) {
  APP.finCh = Object.assign({}, ch);
  hide($('runCanvas')); hide($('runUI'));
  $('nameInput').value = '';
  show($('finaleModal'));
  AudioMgr.sfx('fanfare', 0.9);
  if (!FIN.cv) { FIN.cv = $('finChar'); FIN.ctx = FIN.cv.getContext('2d'); }
  FIN.cv.width = 380; FIN.cv.height = 540;
  APP.finT = 0;
  cancelAnimationFrame(APP.finRaf);
  const tick = function (now) {
    if (APP.screen !== 'run' && $('finaleModal').classList.contains('hidden')) { APP.finRaf = 0; return; }
    const ctx = FIN.ctx, W = 380, H = 540;
    ctx.clearRect(0, 0, W, H);
    const rig = makeRig(APP.finCh);
    const s = Math.min(H * 0.94 / rig.H, W * 0.96 / (rig.hemW * 3.0));
    ctx.save(); ctx.translate(W / 2, H * 0.985); ctx.scale(s, s);
    drawCharacter(ctx, APP.finCh, { pose: 'v', t: (APP.finT += 0.016) });
    ctx.restore();
    APP.finRaf = requestAnimationFrame(tick);
  };
  APP.finRaf = requestAnimationFrame(tick);
}
function bindFinale() {
  $('btnDice').addEventListener('click', function () {
    AudioMgr.sfx('tap', 0.5);
    const cur = $('nameInput').value.trim();
    const g = (APP.finCh && APP.finCh.gender) || 'f';
    const pool = g === 'm' ? NAME_IDEAS.m : NAME_IDEAS.f;
    let pick = cur, tries = 0;
    while (tries++ < 20 && pick === cur) pick = T(pool[Math.floor(Math.random() * pool.length)]);
    $('nameInput').value = pick;
  });
  $('btnSaveChar').addEventListener('click', function () {
    if (PokiAdapter.inAd) return;
    AudioMgr.sfx('tap', 0.6);
    const typed = $('nameInput').value.trim();
    const nm = typed || autoName();
    const id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
    const ch = Object.assign({}, APP.finCh);
    const cur = {
      id: id, name: nm, char: ch,
      pose: 'v', bg: ch.zone === 'palace' ? 'palace' : 'sakura', filter: 'none', sticker: 'none',
      created: Date.now()
    };
    const okSave = saveChar(cur);
    cancelAnimationFrame(APP.finRaf); APP.finRaf = 0;
    hide($('finaleModal'));
    /* 완주(레벨 종료) → 자연스러운 광고 지점 → 포토존 게임플레이 재개 */
    breakThen(function () {
      openPhoto(cur, 'title');
      PokiAdapter.gameplayStart();
      if (!okSave) toast(T('저장 공간이 부족해요 😢'));
      else if (!Store.persistent) toast(tf('‘{n}’ 저장 완료! ✨ (이번 세션만 · 시크릿 모드)', { n: nm }), 2400);
      else toast(tf('‘{n}’ 저장 완료! ✨', { n: nm }));
    });
  });
}

/* ---------------- 포토존 ---------------- */
const PH = { from: 'title' };
function requestPhoto(cur, from) {
  if (PokiAdapter.inAd) return;
  breakThen(function () {
    openPhoto(cur, from);
    PokiAdapter.gameplayStart();
  });
}
function openPhoto(cur, from) {
  PH.from = from;
  setScreen('photo');
  Photo.P.cv = $('photoCanvas'); Photo.P.ctx = Photo.P.cv.getContext('2d');
  cur.char = normalizeChar(cur.char);
  if (!cur.bg) cur.bg = cur.char.zone === 'palace' ? 'palace' : 'sakura';
  if (!cur.pose) cur.pose = 'v';
  if (!cur.filter) cur.filter = 'none';
  if (!cur.sticker) cur.sticker = 'none';
  Photo.open(cur);
  $('photoTitle').textContent = T('내 캐릭터 포토존');
  hide($('pSheet'));
  document.querySelectorAll('.p-tool').forEach(function (b) { b.classList.remove('on'); });
}
function closePhoto() {
  Photo.close();
  hide($('pSheet'));
  PokiAdapter.gameplayStop();
  if (PH.from === 'gallery') openGallery('photo'); else setScreen('title');
}
function sheetOptions(kind) {
  if (kind === 'pose') return POSES.map(function (p) { return { v: p.v, label: p.icon + ' ' + T(p.name) }; });
  if (kind === 'bg') return BG_LIST.map(function (b) { return { v: b.v, label: T(b.name) }; });
  if (kind === 'filter') return FILTERS.map(function (f) { return { v: f.v, label: T(f.name) }; });
  return STICKERS.map(function (s) { return { v: s.v, label: T(s.name) }; });
}
const SHEET_TITLE = { pose: '💃 포즈 고르기', bg: '🖼️ 배경 고르기', filter: '✨ 필터 고르기', sticker: '🌸 소품 스티커' };
function openSheet(kind) {
  const cur = Photo.P.cur; if (!cur) return;
  const sheet = $('pSheet');
  const tools = document.querySelectorAll('.p-tool');
  if (Photo.P.sheet === kind && !sheet.classList.contains('hidden')) {
    hide(sheet); Photo.P.sheet = null;
    tools.forEach(function (b) { b.classList.remove('on'); });
    return;
  }
  Photo.P.sheet = kind;
  $('sheetTitle').textContent = T(SHEET_TITLE[kind]);
  const body = $('sheetBody');
  body.innerHTML = '';
  for (const o of sheetOptions(kind)) {
    const b = document.createElement('button');
    b.className = 'chip' + (cur[kind] === o.v ? ' on' : '');
    b.textContent = o.label;
    b.addEventListener('click', function () {
      Photo.set(kind, o.v);
      AudioMgr.sfx('tap', 0.55);
      body.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('on'); });
      b.classList.add('on');
    });
    body.appendChild(b);
  }
  show(sheet);
  tools.forEach(function (b) { b.classList.toggle('on', b.dataset.tool === kind); });
}
function takePhoto() {
  const cur = Photo.P.cur; if (!cur) return;
  Photo.P.flash = 0.85;
  AudioMgr.sfx('shutter', 0.9);
  Photo.captureBlob(function (blob) {
    if (!blob) { toast(T('사진을 저장하지 못했어요 😢')); return; }
    if (APP.lastShot) { try { URL.revokeObjectURL(APP.lastShot); } catch (e) {} }
    const url = URL.createObjectURL(blob);
    APP.lastShot = url; APP.lastShotBlob = blob; APP.lastShotName = '20-gates-result.png';
    $('shotImg').src = url;
    hide($('saveSheet'));
    show($('shotModal'));
    // 사진을 찍자마자 자동으로 공유/다운로드를 열지 않고, 결과 모달에서 ‘저장’과 ‘공유’를 따로 누르게 한다.
  });
}
/* ---------------- 결과 이미지 저장 · 공유 ---------------- */
function triggerDownload(url, fname) {
  try {
    const a = $('dlAnchor');
    a.href = url; a.download = fname;
    a.click();
    return true;
  } catch (e) { return false; }
}
function openSaveSheet() {
  if (!APP.lastShot) return;
  $('saveImg').src = APP.lastShot;
  show($('saveSheet'));
}
function fallbackShare(url, fname) {
  // Pickle 앱(Android WebView)에서는 blob: 파일을 가리키는 <a download>가 휴대폰 공유 시트를 연다.
  // Poki iframe처럼 다운로드·공유가 막힌 환경에서는 저장 안내 시트(길게 눌러 저장)를 대신 띄운다.
  let inFrame = false;
  try { inFrame = (window.self !== window.top); } catch (e) { inFrame = true; }
  const started = triggerDownload(url, fname);
  if (inFrame) { openSaveSheet(); toast(T('공유 시트가 안 뜨면 ‘저장’을 눌러 주세요'), 2200); }
  else if (started) toast(T('공유 시트가 안 뜨면 ‘저장’을 눌러 주세요'), 2200);
  else toast(T('이 기기에서는 공유를 지원하지 않아요 😢'), 2200);
}
function shareShot() {
  const blob = APP.lastShotBlob, url = APP.lastShot;
  if (!blob || !url) { toast(T('사진이 아직 준비되지 않았어요 😢')); return; }
  const fname = APP.lastShotName || '20-gates-result.png';
  let file = null;
  try { file = new File([blob], fname, { type: 'image/png' }); } catch (e) { file = null; }
  if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      navigator.share({ files: [file], title: T('20개의 관문'), text: T('20개의 관문에서 완성한 내 캐릭터!') }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        fallbackShare(url, fname);
      });
      return;
    } catch (e) {}
  }
  fallbackShare(url, fname);
}
function saveShot() {
  const url = APP.lastShot;
  if (!url || !APP.lastShotBlob) { toast(T('사진이 아직 준비되지 않았어요 😢')); return; }
  const fname = APP.lastShotName || '20-gates-result.png';
  // 1) 브라우저가 파일 다운로드를 지원하면 탭 처리 중에 바로 저장을 시도한다.
  //    (Pickle 앱 WebView에서는 이 <a download>가 갤러리 대신 공유 시트를 열 수 있다)
  triggerDownload(url, fname);
  // 2) 자동 저장이 막히는 환경에서도 갤러리에 저장할 수 있도록 실제 결과 이미지와 안내를 함께 띄운다.
  openSaveSheet();
}
function bindPhoto() {
  document.querySelectorAll('.p-tool').forEach(function (b) {
    b.addEventListener('click', function () {
      AudioMgr.sfx('tap', 0.5);
      openSheet(b.dataset.tool);
    });
  });
  $('sheetClose').addEventListener('click', function () {
    hide($('pSheet')); Photo.P.sheet = null;
    document.querySelectorAll('.p-tool').forEach(function (b) { b.classList.remove('on'); });
  });
  $('btnShutter').addEventListener('click', function () { takePhoto(); });
  $('btnPhotoBack').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); closePhoto(); });
  $('btnPhotoGallery').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); Photo.close(); hide($('pSheet')); openGallery('photo'); });
  $('btnShotClose').addEventListener('click', function () { hide($('saveSheet')); hide($('shotModal')); AudioMgr.sfx('tap', 0.5); });
  $('btnShotSave').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); saveShot(); });
  $('btnShotShare').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); shareShot(); });
  $('btnSaveSheetClose').addEventListener('click', function () { hide($('saveSheet')); AudioMgr.sfx('tap', 0.5); });
}

/* ---------------- 갤러리 ---------------- */
function drawThumb(cv, cur) {
  const W = 300, H = 400;
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const bg = BG_LIST.find(function (b) { return b.v === cur.bg; }) || BG_LIST[0];
  const img = bgImg(bg.file);
  if (img) drawCover(x, img, 0, 0, W, H);
  else { x.fillStyle = '#f6e9fb'; x.fillRect(0, 0, W, H); }
  const r = coverRect(img, W, H);
  const fx = r.x + bg.feet.x * r.w, fy = r.y + bg.feet.y * r.h;
  const s = (H * 0.70) / 690;
  x.save(); x.translate(fx, fy); x.scale(s, s);
  drawCharacter(x, cur.char, { pose: 'v', t: 0.5 });
  x.restore();
}
function openGallery(from) {
  PokiAdapter.gameplayStop();
  setScreen('gallery');
  refreshTitleCount();
  renderGallery();
}
function renderGallery() {
  const grid = $('galGrid');
  grid.innerHTML = '';
  const list = listChars();
  $('galCount2').textContent = list.length ? (I18N.isEn ? list.length + ' saved' : list.length + '명') : '';
  if (!list.length) { show($('galEmpty')); return; }
  hide($('galEmpty'));
  for (const c of list) {
    const card = document.createElement('div');
    card.className = 'g-card';
    const cv = document.createElement('canvas');
    cv.className = 'g-thumb';
    drawThumb(cv, c);
    cv.addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); Photo.P.cv = $('photoCanvas'); Photo.P.ctx = Photo.P.cv.getContext('2d'); requestPhoto(JSON.parse(JSON.stringify(c)), 'gallery'); });
    // (열 때 normalizeChar로 예전 저장본도 변환)
    const nm = document.createElement('div');
    nm.className = 'g-name'; nm.textContent = c.name;
    nm.addEventListener('click', function () { cv.click(); });
    const dt = document.createElement('div');
    dt.className = 'g-date';
    const d = new Date(c.created || Date.now());
    dt.textContent = I18N.isEn ? ('Born ' + I18N.MONTHS[d.getMonth()] + ' ' + d.getDate()) : (d.getMonth() + 1 + '월 ' + d.getDate() + '일 탄생');
    const btns = document.createElement('div');
    btns.className = 'g-btns';
    const use = document.createElement('button');
    use.className = 'g-use'; use.textContent = T('📸 포토존');
    use.addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); requestPhoto(JSON.parse(JSON.stringify(c)), 'gallery'); });
    const del = document.createElement('button');
    del.className = 'g-del'; del.textContent = '✕';
    let armed = false, timer = null;
    del.addEventListener('click', function () {
      if (!armed) {
        armed = true; del.classList.add('confirm'); del.textContent = T('삭제?');
        AudioMgr.sfx('tap', 0.5);
        timer = setTimeout(function () { armed = false; del.classList.remove('confirm'); del.textContent = '✕'; }, 2600);
        return;
      }
      clearTimeout(timer);
      Store.remove('tg.char.' + c.id);
      AudioMgr.sfx('tap', 0.6);
      toast(tf('‘{n}’ 삭제했어요', { n: c.name }));
      renderGallery(); refreshTitleCount();
    });
    btns.appendChild(use); btns.appendChild(del);
    card.appendChild(cv); card.appendChild(nm); card.appendChild(dt); card.appendChild(btns);
    grid.appendChild(card);
  }
}
function bindGallery() {
  $('btnGalBack').addEventListener('click', function () { AudioMgr.sfx('tap', 0.5); setScreen('title'); });
  $('btnNewChar').addEventListener('click', function () { AudioMgr.sfx('tap', 0.6); setScreen('title'); });
}

/* ---------------- 로딩 완료 알림 (첫 타이틀 프레임 + 배경 이미지 준비) ---------------- */
function finishLoadingSoon() {
  let sent = false;
  const done = function () { if (sent) return; sent = true; PokiAdapter.loadingFinished(); };
  let pending = 0;
  const check = function () { pending--; if (pending <= 0) done(); };
  for (const f of BG_FILES) {
    const im = IMG[f];
    if (!im) continue;
    if (im.complete) continue;
    pending++;
    im.addEventListener('load', check);
    im.addEventListener('error', check);
  }
  if (pending === 0) requestAnimationFrame(function () { requestAnimationFrame(done); });
  setTimeout(done, 3000);
}

/* ---------------- 시작 ---------------- */
let BOOTED = false;
function boot() {
  if (BOOTED) return; BOOTED = true;
  loadAssets();
  I18N.collectStatic();
  I18N.applyStatic();
  try { if (typeof BG_DATA !== 'undefined' && BG_DATA['bg_cloud.png']) document.querySelector('.t-bg').style.backgroundImage = 'url(' + BG_DATA['bg_cloud.png'] + ')'; } catch (e) {}
  AudioMgr.init();
  // 광고 재생 중에는 게임 소리를 끈다 (Poki 요구사항)
  PokiAdapter.onAdStart(function () { AudioMgr.setAdMute(true); });
  PokiAdapter.onAdEnd(function () { AudioMgr.setAdMute(false); });
  Photo.P.cv = $('photoCanvas'); Photo.P.ctx = Photo.P.cv.getContext('2d');
  bindTitle(); bindRunInput(); bindFinale(); bindPhoto(); bindGallery();
  // 첫 터치 시 BGM 자동 재생
  const unlock = function () { AudioMgr.unlock(); };
  document.addEventListener('pointerdown', unlock, { capture: true, once: true });
  document.addEventListener('keydown', unlock, { capture: true, once: true });
  // 크기 변경
  window.addEventListener('resize', function () {
    if (APP.screen === 'run') Runner.resize();
    if (APP.screen === 'photo') Photo.resize();
  });
  // 탭 전환: 화면이 숨겨지면 자동 일시정지(게임플레이 중단 이벤트), 다시 보일 때 캔버스 크기 갱신
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (APP.screen === 'run' && Runner.S.active && !Runner.S.paused && !PokiAdapter.inAd) {
        Runner.setPaused(true);
        show($('pauseModal'));
        PokiAdapter.gameplayStop();
      }
    } else {
      if (APP.screen === 'run') Runner.resize();
      if (APP.screen === 'photo') Photo.resize();
    }
  });
  refreshTitleCount();
  newDraft();
  setScreen('title');
  refreshLangUi();
  // 검증·디버그용 핸들 (?debug=1 일 때만, 실제 배포에는 없음)
  if (/[?&]debug=1/.test(location.search)) {
    window.__TG = { APP: APP, Runner: Runner, Photo: Photo, GATES: GATES, setScreen: setScreen, AudioMgr: AudioMgr, listChars: listChars, autoName: autoName, startRun: startRun, openPhoto: openPhoto, openGallery: openGallery, takePhoto: takePhoto, showFinale: showFinale, saveShot: saveShot, shareShot: shareShot, Store: Store, toggleLanguage: toggleLanguage, I18N: I18N, breakThen: breakThen };
  }
  finishLoadingSoon();
}
function startGame() { boot(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { PokiAdapter.init(startGame); });
else PokiAdapter.init(startGame);
