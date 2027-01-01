/* ============================================================================
   리얼 핸드 AR 배틀 — 게임 엔진 (순수 로직, DOM 의존 0)
   - 모드 2종: ⚡ 썬더 AR 배틀 / 🦖 공룡섬 AR 생존 (1개의 알약 버튼으로 전환)
   - 제스처: fist(✊ 해머 소환·회수·강타) / throw(👉 해머 던지기·조명탄)
             ult(👊 천둥 강타) / gather(🤏 채집·먹이)
             (✋ 손바닥 펴기는 대기 자세 — 손에서 번개 빔이 나가지 않는다)
   - 좌표는 정규화(0..1) — 화면 크기가 바뀌어도 배치가 유지된다.
   ========================================================================== */
(function (root) {
  'use strict';
  var RHAB = root.RHAB = root.RHAB || {};

  var CFG = {
    HP_MAX: 100,
    SUMMON_T: 0.5, THROW_T: 0.3, RETURN_T: 0.4,
    HAMMER_THROW_DMG: 36, HAMMER_MELEE_DMG: 26, HAMMER_PLANT_DMG: 12, HAMMER_PLANT_T: 0.9,
    MELEE_RANGE: 0.17, PLANT_RANGE: 0.17,
    ULT_MAX: 100, ULT_DMG: 95, ULT_RADIUS: 0.21, ULT_DELAY: 0.34, ULT_GAIN: 5,
    WAVE_KILLS: 5,
    DAY_LEN: 26,
    GATHER_CD: 0.3, FEED_CD: 0.45, TAME_STEP: 34,
    FLARE_DMG: 50, FLARE_STUN: 2.0, FLARE_RADIUS: 0.17, FLARE_WOOD: 2,
    CAMP_LIFE: 40, CAMP_RADIUS: 0.21, CAMP_WOOD: 3, CAMP_STONE: 2,
    HURT_INVULN: 0.6, GATHER_REACH: 0.12, FEED_CARN_REACH: 0.26
  };

  var DINO = {
    trike:  { name: '트리케라톱스', diet: 'herb', tamable: true,  hp: 120, dmg: 0,  speed: 0.030 },
    raptor: { name: '벨로시랩터',   diet: 'carn', tamable: false, hp: 70,  dmg: 10, speed: 0.055 },
    trex:   { name: '티라노사우루스', diet: 'carn', tamable: false, hp: 260, dmg: 18, speed: 0.030 }
  };

  // 배경 테마 (오프라인 배경 전환 · 카메라 AR 중에는 투과되어 그려지지 않음)
  var BG_THEMES = [
    { id: 'forest',  name: '밤 소나무 숲',  icon: '🌲', desc: '기본 폭풍 숲' },
    { id: 'city',    name: '폭풍 폐허 도시', icon: '🏙️', desc: '비 내리는 폐허 스카이라인' },
    { id: 'volcano', name: '붉은 화산 협곡', icon: '🌋', desc: '메사 절벽 · 용암 균열' },
    { id: 'beach',   name: '맑은 정글 해변', icon: '🏝️', desc: '청록 바다 · 모래톱' },
    { id: 'cosmic',  name: '타이탄 우주 제단', icon: '🔮', desc: '성운 · 수정 오벨리스크' }
  ];

  // 악당 선택
  var VILLAINS = [
    { id: 'guard',  name: '아이기스 가드', icon: '🛡️', desc: '방패 전사' },
    { id: 'mech',   name: '크롬 메카',     icon: '🤖', desc: '호버 메카' },
    { id: 'titan',  name: '타이탄 로드',   icon: '👑', desc: '보랏빛 우주 워로드 · 6보석 건틀렛' },
    { id: 'trex',   name: '거대 티라노',   icon: '🦖', desc: '정글의 폭군' },
    { id: 'mixed',  name: '혼합 웨이브',   icon: '🎲', desc: '모두 섞여서 등장' },
    { id: 'custom', name: '내 악당',       icon: '😈', desc: '내가 만든 악당' }
  ];
  var VILLAIN_CFG = {
    guard:  { hp: 64,  dmg: 10, speed: 0.055, adv: 0.030, lineY: 0.575, scale: 0.00108 },
    mech:   { hp: 80,  dmg: 8,  speed: 0.075, adv: 0.022, lineY: 0.500, scale: 0.00112 },
    titan:  { hp: 150, dmg: 14, speed: 0.045, adv: 0.020, lineY: 0.500, scale: 0.00110 },
    trex:   { hp: 220, dmg: 18, speed: 0.040, adv: 0.022, lineY: 0.530, scale: 0.00130 },
    custom: { hp: 110, dmg: 12, speed: 0.060, adv: 0.026, lineY: 0.530, scale: 0.00110 }
  };
  var CUSTOM_DEFAULT = { name: '다크 킹', body: 'warrior', color: 'purple', weapon: 'shield', boss: false };
  var CUSTOM_BODIES = ['warrior', 'robot', 'dino', 'titan'];
  var CUSTOM_COLORS = ['purple', 'red', 'blue', 'green', 'gold', 'black'];
  var CUSTOM_WEAPONS = ['shield', 'ray', 'horn', 'gauntlet'];

  function sanitizeCustom(spec) {
    spec = spec || {};
    var name = typeof spec.name === 'string' ? spec.name.trim().slice(0, 12) : '';
    if (!name) name = CUSTOM_DEFAULT.name;
    return {
      name: name,
      body: CUSTOM_BODIES.indexOf(spec.body) >= 0 ? spec.body : CUSTOM_DEFAULT.body,
      color: CUSTOM_COLORS.indexOf(spec.color) >= 0 ? spec.color : CUSTOM_DEFAULT.color,
      weapon: CUSTOM_WEAPONS.indexOf(spec.weapon) >= 0 ? spec.weapon : CUSTOM_DEFAULT.weapon,
      boss: !!spec.boss
    };
  }

  // 숲 프롭 (레이어 0=먼 배경 / 1=중경 / 2=전경). 위치는 정규화 좌표.
  function propDefs() {
    return [
      { type: 'pine', nx: 0.10, ny: 0.500, size: 0.38, seed: 11, layer: 0, res: null },
      { type: 'pine', nx: 0.29, ny: 0.470, size: 0.30, seed: 23, layer: 0, res: null },
      { type: 'palm', nx: 0.46, ny: 0.474, size: 0.32, seed: 53, layer: 0, res: null },
      { type: 'pine', nx: 0.65, ny: 0.462, size: 0.28, seed: 37, layer: 0, res: null },
      { type: 'pine', nx: 0.90, ny: 0.500, size: 0.40, seed: 41, layer: 0, res: null },

      { type: 'pine', nx: 0.05, ny: 0.690, size: 0.46, seed: 61, layer: 1, res: 'wood' },
      { type: 'boulder', nx: 0.20, ny: 0.700, size: 0.115, seed: 67, layer: 1, res: 'stone' },
      { type: 'palm', nx: 0.73, ny: 0.640, size: 0.33, seed: 79, layer: 1, res: 'wood' },
      { type: 'boulder', nx: 0.82, ny: 0.720, size: 0.125, seed: 73, layer: 1, res: 'stone' },
      { type: 'pine', nx: 0.95, ny: 0.690, size: 0.48, seed: 71, layer: 1, res: 'wood' },

      { type: 'boulder', nx: 0.115, ny: 0.820, size: 0.165, seed: 83, layer: 2, res: 'stone' },
      { type: 'boulder', nx: 0.885, ny: 0.830, size: 0.175, seed: 89, layer: 2, res: 'stone' },
      { type: 'fern', nx: 0.30, ny: 0.800, size: 0.10, seed: 97, layer: 2, res: null },
      { type: 'fern', nx: 0.68, ny: 0.800, size: 0.095, seed: 101, layer: 2, res: null },
      { type: 'fern', nx: 0.50, ny: 0.790, size: 0.07, seed: 103, layer: 2, res: null },
      { type: 'grass', nx: 0.03, ny: 0.860, size: 0.075, seed: 107, layer: 2, res: null },
      { type: 'grass', nx: 0.22, ny: 0.870, size: 0.07, seed: 109, layer: 2, res: null },
      { type: 'grass', nx: 0.40, ny: 0.875, size: 0.065, seed: 113, layer: 2, res: null },
      { type: 'grass', nx: 0.60, ny: 0.875, size: 0.07, seed: 127, layer: 2, res: null },
      { type: 'grass', nx: 0.78, ny: 0.865, size: 0.07, seed: 131, layer: 2, res: null },
      { type: 'grass', nx: 0.97, ny: 0.860, size: 0.075, seed: 137, layer: 2, res: null }
    ];
  }

  function makeState() {
    return {
      W: 390, H: 844,
      mode: 'thunder', modeBlend: 0,
      started: false, over: false,
      t: 0, runT: 0,
      hp: CFG.HP_MAX, ult: CFG.ULT_MAX, hurtT: 0, lastHurt: -99,
      score: 0, kills: 0, wins: 0, wave: 1,
      days: 0, day: 1, dayT: 0, nightOn: false, night: 0,
      wood: 0, stone: 0, flares: 0, campfires: [],
      enemies: [], dinos: [], shots: [], fx: [], events: [], props: [],
      camMode: 0, arBackdrop: 0,
      hero: 'thunder', shoveCd: 0, dodgeCd: 0,
      bg: 'forest', villain: 'mixed', customVillain: { name: CUSTOM_DEFAULT.name, body: CUSTOM_DEFAULT.body, color: CUSTOM_DEFAULT.color, weapon: CUSTOM_DEFAULT.weapon, boss: CUSTOM_DEFAULT.boss },
      hammer: {
        state: 'hidden', nx: 0.75, ny: 0.15, t: 0, fromNx: 0, fromNy: 0, targetId: null,
        targetNx: 0.5, targetNy: 0.42, angle: 0.32, swing: 0, swingCd: 0, zapT: 0, plantedAge: 0, trail: []
      },
      hand: { nx: 0.5, ny: 0.66, tx: 0.5, ty: 0.66, gesture: 'open', active: true },
      camHand: { active: false, nx: 0.5, ny: 0.66, gesture: '', mirrored: false, stamp: -9, hands: 0 },
      posePointT: 0, posePinchT: 0,
      spawnT: 0.8, raptorT: 1.2, trexT: 7,
      ultPending: null, ultAnim: 0,
      flash: 0, shake: 0, gatherCd: 0, feedCd: 0, flareCd: 0,
      records: { bestThunder: 0, bestDays: 0, totalWins: 0 },
      nextId: 1, _lastCamG: ''
    };
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function Game(opts) {
    opts = opts || {};
    this.rng = opts.rng || RHAB.art.mulberry32(20270101);
    var st = null;
    try { st = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { st = null; }
    this.storage = st;
    this.G = makeState();
    this.G.props = propDefs();
    for (var i = 0; i < this.G.props.length; i++) { this.G.props[i].id = i + 1; this.G.props[i].shake = 0; }
    this.loadRecords();
    this.loadPrefs();
  }

  var P = Game.prototype;

  /* ── 저장 ─────────────────────────────────────────────── */
  P.loadRecords = function () {
    var G = this.G;
    try {
      if (!this.storage) return;
      var raw = this.storage.getItem('rhab.rec.v1');
      if (!raw) return;
      var r = JSON.parse(raw);
      if (r && typeof r === 'object') {
        G.records.bestThunder = Math.max(0, +r.bestThunder || 0);
        G.records.bestDays = Math.max(0, +r.bestDays || 0);
        G.records.totalWins = Math.max(0, +r.totalWins || 0);
      }
    } catch (e) {}
  };
  P.saveRecords = function () {
    try {
      if (!this.storage) return false;
      this.storage.setItem('rhab.rec.v1', JSON.stringify(this.G.records));
      return true;
    } catch (e) { return false; }
  };
  P.loadPrefs = function () {
    var G = this.G;
    try {
      if (!this.storage) return;
      var bg = this.storage.getItem('rhab.bg.v1');
      if (bg && BG_THEMES.some(function (t) { return t.id === bg; })) G.bg = bg;
      var v = this.storage.getItem('rhab.villain.v1');
      if (v && VILLAINS.some(function (t) { return t.id === v; })) G.villain = v;
      var cv = this.storage.getItem('rhab.customVillain.v1');
      if (cv) G.customVillain = sanitizeCustom(JSON.parse(cv));
      var hr = this.storage.getItem('rhab.hero.v1');
      if (hr === 'human' || hr === 'thunder') G.hero = hr;
    } catch (e) {}
  };

  /* ── 좌표 헬퍼 ────────────────────────────────────────── */
  P.distPx = function (a, b) {
    var G = this.G;
    var dx = (a.nx - b.nx) * G.W, dy = (a.ny - b.ny) * G.H;
    return Math.sqrt(dx * dx + dy * dy);
  };
  P.setViewport = function (w, h) {
    var G = this.G;
    G.W = Math.max(240, w || 390);
    G.H = Math.max(320, h || 844);
    G.hand.tx = clamp(G.hand.tx, 0.06, 0.94); G.hand.ty = clamp(G.hand.ty, 0.2, 0.82);
    return G;
  };

  P.emit = function (type, data) { this.G.events.push({ type: type, data: data || null }); };
  P.drainFx = function () { var e = this.G.events; this.G.events = []; return e; };

  /* ── 시작 / 리셋 / 모드 ─────────────────────────────────── */
  P.reset = function (mode) {
    var G = this.G, rec = G.records, props = G.props;
    var camMode = G.camMode, arBackdrop = G.arBackdrop;
    var bg = G.bg, villain = G.villain, customVillain = G.customVillain, hero = G.hero;
    var fresh = makeState();
    for (var k in fresh) G[k] = fresh[k];
    G.records = rec; G.props = props;
    G.mode = mode === 'dino' ? 'dino' : 'thunder';
    G.modeBlend = G.mode === 'dino' ? 1 : 0;
    G.W = fresh.W; G.H = fresh.H;
    // 카메라 AR·배경·악당 선택은 모드 전환/재시작 후에도 유지한다
    G.camMode = camMode; G.arBackdrop = arBackdrop;
    G.bg = bg; G.villain = villain; G.customVillain = customVillain; G.hero = hero;
  };

  /* ── 공룡시대 캐릭터: ⚡ 번개 전사 ↔ 🧑 기본 사람 ── */
  P.currentHero = function () { var G = this.G; return G.mode === 'dino' ? G.hero : 'thunder'; };
  P.setHero = function (id) {
    var G = this.G;
    if (id !== 'human' && id !== 'thunder') return false;
    if (G.mode !== 'dino') { G.hero = 'thunder'; return id === 'thunder'; }
    if (G.hero === id) return true;
    G.hero = id;
    if (id === 'human' && G.hammer.state !== 'hidden') { G.hammer.state = 'hidden'; G.hammer.trail = []; }
    try { if (this.storage) this.storage.setItem('rhab.hero.v1', id); } catch (e) {}
    this.emit('heroChange', { hero: id });
    return true;
  };
  P.doShove = function () {
    var G = this.G;
    if (G.shoveCd > 0) return false;
    G.shoveCd = 0.55; G.posePinchT = 0; G.posePointT = 0;
    var hit = 0, foes = this.foes().slice();
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (f.dead) continue;
      if (this.distPx(G.hand, f) <= CFG.MELEE_RANGE * G.H * 1.15) {
        this.damageTarget(f, 8, 'shove');
        f.stun = Math.max(f.stun || 0, 0.9);
        f.ny = Math.max(0.24, f.ny - 0.05);
        f.nx = clamp(f.nx + (f.nx >= G.hand.nx ? 0.07 : -0.07), 0.12, 0.88);
        hit++;
      }
    }
    this.addFxRing(G.hand.nx, G.hand.ny - 0.02, 0.02, hit ? 0.13 : 0.08, 0.24, 'rgba(255,230,170,', hit ? 3.5 : 2);
    this.addFxFloat(G.hand.nx, G.hand.ny - 0.08, hit ? '💥 밀쳐냈다!' : '휙!', '#ffe6b0');
    this.emit(hit ? 'shove' : 'shoveMiss', { hit: hit });
    if (hit) G.shake = Math.max(G.shake, 0.16);
    return true;
  };
  P.doDodge = function () {
    var G = this.G;
    if (G.dodgeCd > 0) { this.emit('dodgeDenied'); return false; }
    G.dodgeCd = 2.2; G.hurtT = Math.max(G.hurtT, 0.9);
    this.emit('dodge');
    this.addFxRing(G.hand.nx, G.hand.ny, 0.02, 0.16, 0.34, 'rgba(200,255,230,', 3.2);
    return true;
  };

  /* ── 배경 · 악당 선택 ──────────────────────────────────── */
  P.setBackground = function (id) {
    var G = this.G;
    if (!BG_THEMES.some(function (t) { return t.id === id; })) return false;
    if (G.bg === id) return true;
    G.bg = id;
    try { if (this.storage) this.storage.setItem('rhab.bg.v1', id); } catch (e) {}
    this.emit('bgChange', { id: id });
    return true;
  };
  P.setVillain = function (id) {
    var G = this.G;
    if (!VILLAINS.some(function (t) { return t.id === id; })) return false;
    if (G.villain === id) return true;
    G.villain = id;
    try { if (this.storage) this.storage.setItem('rhab.villain.v1', id); } catch (e) {}
    this.emit('villainChange', { id: id });
    return true;
  };
  P.setCustomVillain = function (spec) {
    var G = this.G;
    G.customVillain = sanitizeCustom(spec);
    try { if (this.storage) this.storage.setItem('rhab.customVillain.v1', JSON.stringify(G.customVillain)); } catch (e) {}
    this.emit('customVillain', { spec: G.customVillain });
    return G.customVillain;
  };
  P.start = function (mode) {
    var G = this.G;
    mode = mode || G.mode || 'thunder';
    var w = G.W, h = G.H;
    this.reset(mode);
    G.W = w; G.H = h;
    G.started = true;
    if (G.mode === 'dino') {
      G.wood = 2; G.stone = 1; G.flares = 1;
      this.spawnDino('trike', 0.28, 0.56);
      G.raptorT = 1.4; G.trexT = 7.5;
      G.dayT = 0; G.day = 1; G.days = 0;
    } else {
      G.spawnT = 0.8;
    }
    this.emit('start', { mode: G.mode });
    return G;
  };
  P.restart = function () { return this.start(this.G.mode); };
  P.setMode = function (mode) {
    var G = this.G;
    mode = mode === 'dino' ? 'dino' : 'thunder';
    if (mode === G.mode && G.started && !G.over) return G;
    this.start(mode);
    this.emit('modeSwitch', { mode: G.mode });
    return G;
  };

  /* ── 손 / 카메라 입력 ─────────────────────────────────── */
  P.setHandPos = function (nx, ny) {
    var G = this.G;
    G.hand.tx = clamp(nx, 0.06, 0.94); G.hand.ty = clamp(ny, 0.2, 0.82);
  };
  P.handFrame = function (h) {
    var G = this.G;
    if (!h || !h.active) { G.camHand.active = false; G.camHand.gesture = ''; return; }
    G.camHand.active = true;
    G.camHand.nx = clamp(+h.x || 0, 0, 1);
    G.camHand.ny = clamp(+h.y || 0, 0, 1);
    G.camHand.gesture = h.gesture || '';
    G.camHand.mirrored = !!h.mirrored;
    G.camHand.hands = h.hands || 1;
    G.camHand.stamp = G.t;
  };
  P.setARBackdrop = function (v, instant) {
    var G = this.G;
    G.camMode = v ? 1 : 0;
    if (instant) G.arBackdrop = G.camMode;
  };
  P.updateHand = function (dt) {
    var G = this.G, H = G.hand, CH = G.camHand;
    var camFresh = CH.active && (G.t - CH.stamp) < 0.35;
    var camera = G.arBackdrop > 0.5 || G.camMode === 1;
    if (camera) {
      if (camFresh) {
        H.nx = CH.nx; H.ny = CH.ny; H.tx = H.nx; H.ty = H.ny; H.active = true;
      } else {
        H.active = false;
      }
    } else {
      var k = 1 - Math.exp(-dt * 16);
      H.nx += (H.tx - H.nx) * k; H.ny += (H.ty - H.ny) * k;
      H.active = true;
    }
    // 카메라 제스처 → 1회성 동작(에지 검출). 열린 손바닥(palm/open)은 대기 자세일 뿐 동작 없음.
    var g = camFresh ? CH.gesture : '';
    if (g !== G._lastCamG) {
      if (g === 'fist') this.gesture('fist');
      else if (g === 'point') this.gesture('throw');
      else if (g === 'pinch') this.gesture('gather');
      else if (g === 'ult') this.gesture('ult');
      G._lastCamG = g;
    }

    // 손 모양(시각용) — 'palm'(열린 손바닥)은 'open'(편안히 편 손)으로만 보여준다.
    if (camera && camFresh && CH.gesture) {
      H.gesture = CH.gesture === 'fist' ? 'fist' : CH.gesture === 'point' ? 'point' : CH.gesture === 'pinch' ? 'pinch' : CH.gesture === 'ult' ? 'ult' : 'open';
    } else if (G.ultPending) H.gesture = 'ult';
    else if (G.hammer.state === 'held' || G.hammer.state === 'summon') H.gesture = 'fist';
    else if (G.posePointT > 0) H.gesture = 'point';
    else if (G.posePinchT > 0) H.gesture = 'pinch';
    else H.gesture = 'open';
  };

  /* ── 제스처 API ───────────────────────────────────────── */
  P.gesture = function (name) {
    var G = this.G;
    if (!G.started || G.over) return false;
    switch (name) {
      case 'fist': return this.doFist();
      case 'throw': case 'point': return this.doThrow();
      case 'ult': return this.doUlt();
      case 'gather': case 'pinch': return this.doGather();
      default: return false;
    }
  };

  /* ── 해머 ─────────────────────────────────────────────── */
  P.doFist = function () {
    var G = this.G, hm = G.hammer;
    if (this.currentHero() === 'human') return this.doShove();
    if (hm.state === 'hidden' || hm.state === 'planted') return this.summonHammer();
    if (hm.state === 'held') return this.meleeSwing();
    return false;
  };
  P.summonHammer = function () {
    var G = this.G, hm = G.hammer;
    if (this.currentHero() === 'human') { this.emit('noHammer'); return false; }
    if (hm.state === 'planted') {
      hm.state = 'returning'; hm.t = 0; hm.fromNx = hm.nx; hm.fromNy = hm.ny; hm.trail = [];
      this.emit('recall');
      return true;
    }
    if (hm.state !== 'hidden') return false;
    hm.state = 'summon'; hm.t = 0; hm.trail = []; hm.targetId = null;
    var side = G.hand.nx > 0.5 ? -1 : 1;
    hm.fromNx = side < 0 ? -0.22 : 1.22; hm.fromNy = -0.14;
    hm.nx = hm.fromNx; hm.ny = hm.fromNy;
    this.emit('summonStart');
    return true;
  };
  P.meleeSwing = function () {
    var G = this.G, hm = G.hammer;
    if (hm.swingCd > 0) return false;
    hm.swingCd = 0.45; hm.swing = 1;
    var hit = 0, foes = this.foes().slice();
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (f.dead) continue;
      if (this.distPx(G.hand, f) <= CFG.MELEE_RANGE * G.H) { this.damageTarget(f, CFG.HAMMER_MELEE_DMG, 'hammer'); hit++; }
    }
    this.emit(hit ? 'clangLight' : 'swing', { hit: hit });
    this.addFxRing(G.hand.nx, G.hand.ny, 0.02, hit ? 0.15 : 0.09, 0.26, 'rgba(150,225,255,', hit ? 4 : 2.5);
    if (hit) G.shake = Math.max(G.shake, 0.18);
    return true;
  };
  P.doThrow = function () {
    var G = this.G, hm = G.hammer;
    if (G.mode === 'dino') return this.doFlare();
    if (hm.state === 'held') {
      var tgt = this.nearestFoe(G.hand.nx, G.hand.ny, 1e9, 1e9);
      hm.state = 'flying'; hm.t = 0; hm.fromNx = hm.nx; hm.fromNy = hm.ny; hm.trail = [];
      if (tgt) { hm.targetId = tgt.id; hm.targetNx = tgt.nx; hm.targetNy = tgt.ny; }
      else {
        hm.targetId = null;
        hm.targetNx = clamp(G.hand.nx + (this.rng() - 0.5) * 0.24, 0.16, 0.84);
        hm.targetNy = 0.40;
      }
      this.emit('throw', { target: tgt ? (tgt.type || tgt.species) : null });
      return true;
    }
    if (hm.state === 'planted') return this.summonHammer();
    return false;
  };

  P.updateHammer = function (dt) {
    var G = this.G, hm = G.hammer, hx = G.hand.nx, hy = G.hand.ny;
    hm.swing = Math.max(0, hm.swing - dt * 4.2);
    hm.swingCd = Math.max(0, hm.swingCd - dt);
    var k, e, tgt;
    switch (hm.state) {
      case 'summon':
        hm.t += dt; k = Math.min(1, hm.t / CFG.SUMMON_T); e = k * k;
        hm.nx = lerp(hm.fromNx, hx + 0.03, e) + Math.sin(k * Math.PI) * 0.07 * (hm.fromNx < 0 ? 1 : -1);
        hm.ny = lerp(hm.fromNy, hy - 0.04, e) - Math.sin(k * Math.PI) * 0.08;
        hm.angle = (1 - k) * 7.5 + 0.32;
        hm.trail.push({ nx: hm.nx, ny: hm.ny }); if (hm.trail.length > 18) hm.trail.shift();
        if (k >= 1) {
          hm.state = 'held'; hm.nx = hx + 0.03; hm.ny = hy - 0.04; hm.angle = 0.32; hm.trail = [];
          this.emit('clang', { source: 'summon' });
          this.addFxRing(hm.nx, hm.ny - 0.02, 0.02, 0.17, 0.42, 'rgba(160,232,255,', 4.5);
          this.addFxRing(hm.nx, hm.ny - 0.02, 0.01, 0.1, 0.3, 'rgba(255,255,255,', 2);
          G.shake = Math.max(G.shake, 0.22);
          this.addUlt(8);
        }
        break;
      case 'held':
        hm.nx = hx + 0.03; hm.ny = hy - 0.04;
        hm.angle = 0.32 + Math.sin(G.t * 3) * 0.05 - hm.swing * 1.45;
        break;
      case 'flying':
        hm.t += dt; k = Math.min(1, hm.t / CFG.THROW_T);
        tgt = this.findFoeById(hm.targetId);
        if (tgt) { hm.targetNx = tgt.nx; hm.targetNy = tgt.ny; }
        hm.nx = lerp(hm.fromNx, hm.targetNx, k); hm.ny = lerp(hm.fromNy, hm.targetNy, k) - Math.sin(k * Math.PI) * 0.035;
        hm.angle += dt * 18;
        hm.trail.push({ nx: hm.nx, ny: hm.ny }); if (hm.trail.length > 12) hm.trail.shift();
        if (k >= 1) {
          if (tgt && !tgt.dead) {
            this.damageTarget(tgt, CFG.HAMMER_THROW_DMG, 'hammer');
            hm.nx = tgt.nx; hm.ny = tgt.ny;
          }
          hm.plantedAge = 0; hm.zapT = 0.3;
          hm.nx = clamp(hm.nx, 0.1, 0.9);
          hm.ny = clamp(hm.ny + 0.03, 0.28, 0.78);
          hm.angle = tgt ? -0.48 : 0.1;
          hm.state = 'planted'; hm.trail = [];
          this.emit('clangLand');
          this.addFxRing(hm.nx, hm.ny - 0.01, 0.02, 0.15, 0.42, 'rgba(160,232,255,', 3.8);
          G.shake = Math.max(G.shake, 0.2);
          this.addUlt(5);
        }
        break;
      case 'planted':
        hm.plantedAge += dt; hm.zapT -= dt;
        if (hm.zapT <= 0) {
          hm.zapT = CFG.HAMMER_PLANT_T;
          var z = this.nearestFoe(hm.nx, hm.ny, CFG.PLANT_RANGE, 1e9);
          this.emit('plantZap', { hit: !!z });
          if (z) { this.damageTarget(z, CFG.HAMMER_PLANT_DMG, 'plant'); this.addFxBolt(hm.nx, hm.ny - 0.01, z.nx, z.ny, 0.2, 2.2); }
          this.addFxRing(hm.nx, hm.ny - 0.01, 0.01, 0.055, 0.3, 'rgba(140,220,255,', 2);
        }
        break;
      case 'returning':
        hm.t += dt; k = Math.min(1, hm.t / CFG.RETURN_T); e = k * k * (3 - 2 * k);
        hm.nx = lerp(hm.fromNx, hx + 0.03, e);
        hm.ny = lerp(hm.fromNy, hy - 0.04, e) - Math.sin(k * Math.PI) * 0.05;
        hm.angle = (1 - k) * -6.5 + 0.32;
        hm.trail.push({ nx: hm.nx, ny: hm.ny }); if (hm.trail.length > 12) hm.trail.shift();
        if (k >= 1) {
          hm.state = 'held'; hm.trail = []; hm.angle = 0.32;
          this.emit('clang', { source: 'return' });
          this.addFxRing(hm.nx, hm.ny - 0.02, 0.02, 0.13, 0.34, 'rgba(160,232,255,', 3.5);
          G.shake = Math.max(G.shake, 0.15);
        }
        break;
    }
  };

  /* ── 궁극기: 하늘 번개 강타 ─────────────────────────────── */
  P.doUlt = function () {
    var G = this.G;
    if (this.currentHero() === 'human') return this.doDodge();
    if (G.ult < CFG.ULT_MAX) { this.emit('ultDenied', { ult: Math.floor(G.ult) }); return false; }
    G.ult = 0;
    var tgt = this.nearestFoe(G.hand.nx, G.hand.ny, 1e9, 1e9);
    G.ultPending = { t: CFG.ULT_DELAY, nx: tgt ? tgt.nx : clamp(G.hand.nx, 0.2, 0.8), ny: tgt ? tgt.ny : 0.42 };
    G.ultAnim = 1;
    this.emit('ultCharge');
    return true;
  };
  P.updateUlt = function (dt) {
    var G = this.G;
    if (G.ultAnim > 0) G.ultAnim = Math.max(0, G.ultAnim - dt * 1.6);
    if (G.ultPending) {
      G.ultPending.t -= dt;
      if (G.ultPending.t <= 0) {
        var u = G.ultPending; G.ultPending = null;
        this.resolveUlt(u.nx, u.ny);
      }
    }
  };
  P.resolveUlt = function (nx, ny) {
    var G = this.G;
    G.flash = 1; G.shake = Math.max(G.shake, 0.6);
    this.emit('ultStrike');
    this.addFx({ type: 'skyBolt', nx: nx, ny: ny, life: 0.5, t: 0, seed: Math.floor(this.rng() * 99999) });
    this.addFxRing(nx, ny, 0.03, 0.32, 0.62, 'rgba(205,242,255,', 7);
    this.addFxRing(nx, ny, 0.02, 0.2, 0.45, 'rgba(255,255,255,', 3);
    G.fx.push({ type: 'bolt', nx: nx, ny: ny, nx2: nx + 0.1, ny2: ny - 0.16, life: 0.16, t: 0, width: 2 });
    var R = CFG.ULT_RADIUS * G.H;
    var foes = this.foes().slice();
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.dead && this.distPx({ nx: nx, ny: ny }, f) <= R) this.damageTarget(f, CFG.ULT_DMG, 'ult');
    }
    this.addScore(40);
  };

  /* ── 적 / 공룡 조회 & 데미지 ───────────────────────────── */
  P.foes = function () {
    var G = this.G;
    if (G.mode === 'dino') {
      var out = [];
      for (var i = 0; i < G.dinos.length; i++) if (G.dinos[i].diet === 'carn' && !G.dinos[i].dead) out.push(G.dinos[i]);
      return out;
    }
    return G.enemies;
  };
  P.findFoeById = function (id) {
    var G = this.G;
    if (id == null) return null;
    var list = G.mode === 'dino' ? G.dinos : G.enemies;
    for (var i = 0; i < list.length; i++) if (list[i].id === id && !list[i].dead) return list[i];
    return null;
  };
  P.nearestFoe = function (nx, ny, maxR, excludeId) {
    var G = this.G, list = this.foes(), best = null, bd = 1e18;
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.dead || f.id === excludeId) continue;
      var dx = (f.nx - (nx === null || nx === undefined ? G.hand.nx : nx)) * G.W;
      var dy = (f.ny - (ny === null || ny === undefined ? G.hand.ny : ny)) * G.H;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (maxR !== undefined && maxR !== null && maxR < 1e8 && d > maxR * G.H) continue;
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  };
  P.nearestCarnivore = function (maxR) { return this.nearestFoe(this.G.hand.nx, this.G.hand.ny, maxR === undefined ? 1e9 : maxR, null); };

  P.damageTarget = function (t, dmg, src) {
    if (!t || t.dead) return false;
    if (this.G.mode === 'dino' || t.species) return this.damageDino(t, dmg, src);
    return this.damageEnemy(t, dmg, src);
  };
  P.damageEnemy = function (e, dmg, src) {
    var G = this.G;
    if (e.dead) return false;
    e.hp -= dmg; e.hitT = 0.2;
    if (src !== 'ult') e.stun = Math.max(e.stun, 0.16);
    if ((e.type === 'guard' || (e.type === 'custom' && e.spec && e.spec.weapon === 'shield')) && src !== 'ult') e.shieldHit = 1;
    this.addUlt(dmg * 0.22);
    this.addScore(Math.round(dmg * 0.8));
    this.emit('hit', { type: e.type, src: src, dmg: dmg });
    if (e.hp <= 0) this.killEnemy(e);
    return true;
  };
  P.killEnemy = function (e) {
    var G = this.G;
    if (e.dead) return;
    e.dead = true; e.hp = 0;
    G.kills++; G.wins++;
    this.addScore(100 + G.wave * 20);
    this.addUlt(18);
    this.emit('enemyDown', { type: e.type, name: e.name });
    this.addFxBurst(e.nx, e.ny, 16, e.type === 'guard' ? '#ffd27a' : '#8fe6ff');
    this.addFxRing(e.nx, e.ny, 0.02, 0.2, 0.45, 'rgba(255,225,170,', 4);
    G.shake = Math.max(G.shake, 0.3);
    for (var i = G.enemies.length - 1; i >= 0; i--) if (G.enemies[i] === e) G.enemies.splice(i, 1);
    if (G.mode === 'thunder' && G.kills % CFG.WAVE_KILLS === 0) {
      G.wave++; this.addScore(150); this.emit('wave', { wave: G.wave });
    }
  };
  P.damageDino = function (d, dmg, src) {
    var G = this.G;
    if (d.dead || d.diet !== 'carn') return false; // 초식 공룡은 공격에 다치지 않는다
    d.hp -= dmg; d.hitT = 0.2;
    if (src === 'flare') d.stun = Math.max(d.stun, CFG.FLARE_STUN);
    else d.stun = Math.max(d.stun, 0.08);
    this.addUlt(Math.min(18, dmg * 0.22));
    this.addScore(Math.round(dmg * 0.9));
    this.emit('hit', { species: d.species, src: src, dmg: dmg });
    if (d.hp <= 0) this.killDino(d);
    return true;
  };
  P.killDino = function (d) {
    var G = this.G;
    if (d.dead) return;
    d.dead = true; d.hp = 0;
    G.kills++; G.wins++;
    this.addScore(d.species === 'trex' ? 500 : 180);
    this.addUlt(14);
    this.emit('dinoDown', { species: d.species });
    this.addFxBurst(d.nx, d.ny, d.species === 'trex' ? 26 : 14, '#ffcf8a');
    this.addFxRing(d.nx, d.ny, 0.02, d.species === 'trex' ? 0.26 : 0.16, 0.5, 'rgba(255,214,160,', 4);
    G.shake = Math.max(G.shake, d.species === 'trex' ? 0.5 : 0.3);
    for (var i = G.dinos.length - 1; i >= 0; i--) if (G.dinos[i] === d) G.dinos.splice(i, 1);
  };
  P.addUlt = function (v) { var G = this.G; G.ult = clamp(G.ult + v, 0, CFG.ULT_MAX); };
  P.addScore = function (v) { var G = this.G; G.score += v; };

  /* ── 썬더 모드 적 ─────────────────────────────────────── */
  P.pickVillainType = function () {
    var G = this.G, v = G.villain;
    if (v === 'mixed' || !VILLAIN_CFG[v]) {
      if (G.kills === 0 && G.enemies.length === 0) return 'guard';
      return ((G.kills + G.enemies.length) % 2 === 0) ? 'guard' : 'mech';
    }
    return v;
  };
  P.villainName = function (type) {
    if (type === 'custom') return this.G.customVillain.name;
    for (var i = 0; i < VILLAINS.length; i++) if (VILLAINS[i].id === type) return VILLAINS[i].name;
    return '적';
  };
  P.spawnEnemy = function (type, opt) {
    var G = this.G, r = this.rng;
    opt = opt || {};
    type = VILLAIN_CFG[type] ? type : this.pickVillainType();
    var b = VILLAIN_CFG[type];
    var spec = null, hpBase = b.hp, dmgBase = b.dmg, speed = b.speed;
    if (type === 'custom') {
      spec = sanitizeCustom(opt.spec || G.customVillain);
      hpBase = spec.boss ? Math.round(b.hp * 1.8) : b.hp;
      dmgBase = spec.boss ? Math.round(b.dmg * 1.35) : b.dmg;
      speed = b.speed * (spec.boss ? 0.85 : 1);
      if (spec.body === 'dino') { hpBase = Math.round(hpBase * 1.2); dmgBase = Math.round(dmgBase * 1.15); }
    }
    var mult = 1 + 0.16 * (G.wave - 1);
    var e = {
      id: G.nextId++, kind: 'enemy', type: type, name: type === 'custom' ? spec.name : this.villainName(type),
      nx: opt.nx !== undefined ? clamp(opt.nx, 0.12, 0.88) : 0.2 + r() * 0.6,
      ny: opt.ny !== undefined ? clamp(opt.ny, 0.25, 0.7) : 0.36 + r() * 0.05,
      hp: Math.round(hpBase * mult), maxHp: Math.round(hpBase * mult),
      vx: (r() < 0.5 ? -1 : 1) * speed,
      adv: b.adv, lineY: b.lineY, dmg: dmgBase, scale: b.scale,
      spec: spec, boss: !!(spec && spec.boss),
      age: 0, phase: r() * 6.28, atkCd: 1.4, stun: 0, hitT: 0, shieldHit: 0, facing: -1, dead: false
    };
    G.enemies.push(e);
    this.emit('enemySpawn', { type: type, name: e.name });
    return e;
  };
  // ⚡ 내 악당 바로 소환 — 현재 전장(썬더 모드) 한가운데에 내 악당을 즉시 등장시킨다
  P.spawnVillainNow = function () {
    var G = this.G;
    if (!G.started || G.over) return null;
    if (G.mode !== 'thunder') this.setMode('thunder');
    if (G.villain !== 'custom') {
      G.villain = 'custom';
      try { if (this.storage) this.storage.setItem('rhab.villain.v1', 'custom'); } catch (e) {}
    }
    var e = this.spawnEnemy('custom', { spec: G.customVillain, nx: 0.5, ny: 0.44 });
    this.addFxRing(0.5, 0.44, 0.02, 0.22, 0.55, 'rgba(210,140,255,', 4.5);
    this.emit('villainSummon', { name: e.name });
    return e;
  };
  P.updateThunder = function (dt) {
    var G = this.G, i;
    G.spawnT -= dt;
    if (G.spawnT <= 0 && G.enemies.length < 3) {
      var type = this.pickVillainType();
      this.spawnEnemy(type);
      G.spawnT = Math.max(1.5, 4.0 - G.wave * 0.22) * (0.8 + this.rng() * 0.4);
    }
    for (i = G.enemies.length - 1; i >= 0; i--) {
      var e = G.enemies[i];
      e.age += dt; e.hitT = Math.max(0, e.hitT - dt); e.shieldHit = Math.max(0, e.shieldHit - dt * 3);
      if (e.stun > 0) { e.stun -= dt; continue; }
      e.atkCd = Math.max(0, e.atkCd - dt);
      e.nx += e.vx * dt;
      if (e.nx < 0.14) { e.nx = 0.14; e.vx = Math.abs(e.vx); }
      if (e.nx > 0.86) { e.nx = 0.86; e.vx = -Math.abs(e.vx); }
      var lineY = e.lineY || 0.5;
      if (e.ny < lineY) e.ny += e.adv * dt;
      else e.ny = lineY + Math.sin(e.age * 2.2 + e.phase) * 0.008;
      e.facing = e.nx < G.hand.nx ? 1 : -1;
      if (e.ny >= lineY - 0.012 && e.atkCd <= 0) {
        e.atkCd = e.type === 'guard' ? 2.3 : 2.6;
        var dir = e.nx < G.hand.nx ? 1 : -1;
        this.emit('enemyAttack', { type: e.type });
        this.addFxSlash(clamp(e.nx + dir * 0.06, 0.05, 0.95), e.ny + 0.015, dir);
        this.hurt(e.dmg, e.type);
        e.ny -= 0.035; e.stun = 0.25;
      }
    }
  };

  /* ── 공룡섬 모드 ───────────────────────────────────────── */
  P.spawnDino = function (species, nx, ny) {
    var G = this.G, r = this.rng, b = DINO[species] || DINO.raptor;
    var d = {
      id: G.nextId++, kind: 'dino', species: species, diet: b.diet, tamable: b.tamable,
      nx: clamp(nx === undefined ? 0.3 + r() * 0.4 : nx, 0.12, 0.88),
      ny: clamp(ny === undefined ? 0.4 : ny, 0.2, 0.7),
      baseNy: ny === undefined ? 0.4 : ny,
      dir: r() < 0.5 ? -1 : 1, hp: b.hp, maxHp: b.hp, tamed: false, tame: 0,
      state: b.diet === 'herb' ? 'wander' : 'stalk', age: 0, phase: r() * 6.28,
      speed: b.speed, dmg: b.dmg, atkCd: 1.4, stun: 0, hitT: 0, stompT: 1.2, something: 0, dead: false
    };
    G.dinos.push(d);
    this.emit('dinoSpawn', { species: species });
    if (species === 'trex') this.emit('roar');
    return d;
  };
  P.updateDinoMode = function (dt) {
    var G = this.G, i, d;
    // 하루/밤 주기
    G.dayT += dt;
    if (G.dayT >= CFG.DAY_LEN) {
      G.dayT -= CFG.DAY_LEN; G.days++; G.day++;
      this.addScore(60); G.hp = Math.min(CFG.HP_MAX, G.hp + 4);
      G.nightOn = !G.nightOn;
      this.emit(G.nightOn ? 'night' : 'dawn', { day: G.day });
    }
    G.night += ((G.nightOn ? 1 : 0) - G.night) * Math.min(1, dt * 2.5);

    // 모닥불 수명
    for (i = G.campfires.length - 1; i >= 0; i--) {
      var c = G.campfires[i];
      c.t += dt; c.life -= dt;
      if (c.life <= 0) { G.campfires.splice(i, 1); this.emit('fireOut'); }
    }

    // 스폰
    G.raptorT -= dt; G.trexT -= dt;
    var raptors = 0, hasTrex = false;
    for (i = 0; i < G.dinos.length; i++) { if (G.dinos[i].species === 'raptor') raptors++; if (G.dinos[i].species === 'trex') hasTrex = true; }
    if (G.raptorT <= 0) {
      if (raptors < 2) this.spawnDino('raptor', 0.18 + this.rng() * 0.64, 0.30 + this.rng() * 0.06);
      G.raptorT = 6.5;
    }
    if (G.trexT <= 0) {
      if (!hasTrex) this.spawnDino('trex', 0.5, 0.24);
      G.trexT = 24;
    }

    var nightSpd = G.nightOn ? 1.22 : 1.0;
    for (i = G.dinos.length - 1; i >= 0; i--) {
      d = G.dinos[i];
      d.age += dt;
      if (d.hitT > 0) d.hitT -= dt;
      if (d.stun > 0) { d.stun -= dt; continue; }
      d.atkCd = Math.max(0, d.atkCd - dt);
      if (d.species === 'trike') this.updateTrike(d, dt);
      else this.updateCarnivore(d, dt, nightSpd);
    }
  };
  P.updateTrike = function (d, dt) {
    var G = this.G;
    if (d.tamed) {
      var tx = clamp(G.hand.nx - 0.26, 0.14, 0.86), ty = clamp(G.hand.ny + 0.02, 0.5, 0.76);
      var mx = 0.1 * dt, my = 0.1 * dt;
      d.nx += clamp(tx - d.nx, -mx, mx);
      d.ny += clamp(ty - d.ny, -my, my);
      d.dir = tx < d.nx ? -1 : 1;
      d.state = 'follow';
      if (d.atkCd <= 0) {
        var c = this.nearestFoe(d.nx, d.ny, 0.18, null);
        if (c) {
          d.atkCd = 2.0;
          this.damageDino(c, 22, 'trike');
          this.emit('trikeHit');
          this.addFxBolt(d.nx, d.ny - 0.03, c.nx, c.ny, 0.18, 2.2);
          this.addFxFloat(c.nx, c.ny - 0.09, '💥 돌진!', '#ffe0a0');
        }
      }
    } else {
      d.state = 'wander';
      d.nx += d.dir * d.speed * dt;
      if (d.nx < 0.16) { d.nx = 0.16; d.dir = 1; }
      if (d.nx > 0.84) { d.nx = 0.84; d.dir = -1; }
      if (this.rng() < dt * 0.22) d.dir = -d.dir;
      d.ny = d.baseNy + Math.sin(d.age * 0.8 + d.phase) * 0.012;
    }
  };
  P.updateCarnivore = function (d, dt, nightSpd) {
    var G = this.G;
    // 모닥불에 쫓김
    var camp = null, cd = 1e18;
    for (var ci = 0; ci < G.campfires.length; ci++) {
      var cc = G.campfires[ci];
      var dd = this.distPx(cc, d);
      if (dd < cd) { cd = dd; camp = cc; }
    }
    if (camp && cd < CFG.CAMP_RADIUS * G.H) {
      d.state = 'repelled';
      d.ny = Math.max(0.28, d.ny - 0.075 * dt);
      d.nx = clamp(d.nx + (d.nx >= camp.nx ? 1 : -1) * 0.045 * dt, 0.12, 0.88);
      return;
    }
    var spd = d.speed * nightSpd;
    if (d.species === 'raptor') {
      d.state = 'stalk';
      d.nx += d.dir * spd * dt;
      if (d.nx < 0.12) { d.nx = 0.12; d.dir = 1; }
      else if (d.nx > 0.88) { d.nx = 0.88; d.dir = -1; }
      if (this.rng() < dt * 0.5) d.dir = -d.dir;
      var lineY = 0.575;
      if (d.ny < lineY) d.ny += spd * 0.42 * dt;
      else {
        d.state = 'attack';
        d.ny = lineY + Math.sin(d.age * 4 + d.phase) * 0.004;
        if (d.atkCd <= 0) {
          d.atkCd = 1.9;
          this.emit('bite', { species: 'raptor' });
          this.addFxSlash(clamp(d.nx + (d.nx < G.hand.nx ? 0.05 : -0.05), 0.05, 0.95), d.ny - 0.01, d.nx < G.hand.nx ? 1 : -1);
          this.hurt(d.dmg, 'raptor');
          d.ny -= 0.03;
          d.nx = clamp(d.nx + (d.nx < G.hand.nx ? -0.05 : 0.05), 0.12, 0.88);
        }
      }
    } else { // 티라노
      if (d.ny < 0.44) {
        d.state = 'stalk';
        d.ny += spd * dt;
        d.nx = clamp(d.nx + Math.sin(d.age * 1.1 + d.phase) * 0.02 * dt, 0.2, 0.8);
      } else {
        d.state = 'attack';
        d.ny = 0.44 + Math.sin(d.age * 2 + d.phase) * 0.006;
        d.stompT -= dt;
        if (d.stompT <= 0) {
          d.stompT = 3.2;
          this.emit('stomp');
          G.shake = Math.max(G.shake, 0.35);
          this.addFxRing(d.nx, d.ny + 0.03, 0.03, 0.22, 0.5, 'rgba(214,200,164,', 3.4);
        }
        if (d.atkCd <= 0) {
          d.atkCd = 2.3;
          this.emit('bite', { species: 'trex' });
          this.addFxSlash(clamp(d.nx + (d.nx < G.hand.nx ? 0.08 : -0.08), 0.05, 0.95), d.ny - 0.02, d.nx < G.hand.nx ? 1 : -1);
          this.hurt(d.dmg, 'trex');
        }
      }
    }
  };

  /* ── 조명탄 · 모닥불 · 채집 · 길들이기 ───────────────────── */
  P.craftFlare = function () {
    var G = this.G;
    if (G.wood < CFG.FLARE_WOOD) { this.emit('needResources', { need: 'flare' }); return false; }
    G.wood -= CFG.FLARE_WOOD; G.flares++; this.addScore(15);
    this.emit('craftFlare');
    return true;
  };
  P.craftCampfire = function () {
    var G = this.G;
    if (G.wood < CFG.CAMP_WOOD || G.stone < CFG.CAMP_STONE) { this.emit('needResources', { need: 'campfire' }); return false; }
    G.wood -= CFG.CAMP_WOOD; G.stone -= CFG.CAMP_STONE;
    var c = { id: G.nextId++, nx: clamp(G.hand.nx + (this.rng() - 0.5) * 0.12, 0.15, 0.85), ny: 0.745, life: CFG.CAMP_LIFE, t: 0 };
    G.campfires.push(c);
    this.addScore(25);
    this.emit('campfire');
    return true;
  };
  P.doFlare = function () {
    var G = this.G;
    if (G.flareCd > 0) return false;
    if (G.flares <= 0) {
      if (G.wood >= CFG.FLARE_WOOD) this.craftFlare();
      else { this.emit('noFlare'); return false; }
    }
    G.flares--; G.flareCd = 0.55; G.posePointT = 0.35;
    var tgt = this.nearestFoe(G.hand.nx, G.hand.ny, 1e9, 1e9);
    var shot = {
      id: G.nextId++, type: 'flare',
      nx: G.hand.nx, ny: G.hand.ny - 0.03, fromNx: G.hand.nx, fromNy: G.hand.ny - 0.03,
      tx: tgt ? tgt.nx : clamp(G.hand.nx, 0.2, 0.8), ty: tgt ? tgt.ny : 0.36,
      targetId: tgt ? tgt.id : null, t: 0, dur: 0.42
    };
    G.shots.push(shot);
    this.emit('flareLaunch');
    return true;
  };
  P.updateShots = function (dt) {
    var G = this.G;
    for (var i = G.shots.length - 1; i >= 0; i--) {
      var s = G.shots[i];
      s.t += dt;
      var k = Math.min(1, s.t / s.dur);
      var tgt = this.findFoeById(s.targetId);
      if (tgt) { s.tx = tgt.nx; s.ty = tgt.ny; }
      s.nx = lerp(s.fromNx, s.tx, k);
      s.ny = lerp(s.fromNy, s.ty, k) - Math.sin(k * Math.PI) * 0.05;
      if (k >= 1) {
        G.shots.splice(i, 1);
        this.explodeFlare(s.nx, s.ny);
      }
    }
  };
  P.explodeFlare = function (nx, ny) {
    var G = this.G, R = CFG.FLARE_RADIUS * G.H;
    G.flash = Math.max(G.flash, 0.55); G.shake = Math.max(G.shake, 0.3);
    this.emit('flareBoom');
    this.addFx({ type: 'flareBoom', nx: nx, ny: ny, life: 0.4, t: 0 });
    this.addFxRing(nx, ny, 0.02, 0.24, 0.5, 'rgba(255,225,170,', 5);
    var foes = this.foes().slice();
    for (var i = 0; i < foes.length; i++) {
      var f = foes[i];
      if (!f.dead && this.distPx({ nx: nx, ny: ny }, f) <= R) this.damageTarget(f, CFG.FLARE_DMG, 'flare');
    }
    this.addFxBurst(nx, ny, 14, '#ffd68a');
  };

  P.propBox = function (p) {
    var G = this.G, H = G.H, W = G.W;
    var cx = p.nx * W, base = p.ny * H, hw, top;
    if (p.type === 'boulder') { hw = p.size * H * 0.55; top = base - p.size * H * 0.62; }
    else if (p.type === 'pine' || p.type === 'palm') { hw = p.size * H * 0.26; top = base - p.size * H; }
    else return null;
    return { l: cx - hw, r: cx + hw, t: top, b: base, cx: cx, cy: (top + base) / 2 };
  };
  P.nearestProp = function (maxR) {
    var G = this.G, best = null, bd = 1e18;
    for (var i = 0; i < G.props.length; i++) {
      var p = G.props[i];
      if (!p.res) continue;
      var b = this.propBox(p);
      var c = { nx: b.cx / G.W, ny: b.cy / G.H };
      var d = this.distPx(G.hand, c);
      if (maxR !== undefined && maxR !== null && d > maxR * G.H) continue;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  };
  P.propAt = function (nx, ny) {
    var G = this.G, px = nx * G.W, py = ny * G.H, best = null, bd = 1e9;
    for (var i = 0; i < G.props.length; i++) {
      var p = G.props[i];
      if (!p.res) continue;
      var b = this.propBox(p);
      if (px >= b.l - 6 && px <= b.r + 6 && py >= b.t - 6 && py <= b.b + 6) {
        var d = Math.hypot(px - b.cx, py - b.cy);
        if (d < bd) { bd = d; best = p; }
      }
    }
    return best;
  };
  P.gatherFromProp = function (prop) {
    var G = this.G;
    if (!prop || !prop.res || G.gatherCd > 0) return false;
    G.gatherCd = CFG.GATHER_CD; prop.shake = 0.35; G.posePinchT = 0.32;
    if (prop.res === 'wood') {
      G.wood++; this.addScore(8);
      this.emit('chop', { prop: prop.id });
      this.addFxFloat(prop.nx, prop.ny - 0.07, '🪵 +1', '#ffe0a0');
      this.addFxBurst(prop.nx, prop.ny - 0.05, 6, '#c89152');
    } else {
      G.stone++; this.addScore(8);
      this.emit('clink', { prop: prop.id });
      this.addFxFloat(prop.nx, prop.ny - 0.06, '🪨 +1', '#cfe0ea');
      this.addFxBurst(prop.nx, prop.ny - 0.04, 6, '#9fb0bd');
    }
    return true;
  };
  P.nearestUntamedTrike = function () {
    var G = this.G, best = null, bd = 1e18;
    for (var i = 0; i < G.dinos.length; i++) {
      var d = G.dinos[i];
      if (d.species !== 'trike' || d.tamed || d.dead) continue;
      var dd = this.distPx(G.hand, d);
      if (dd < bd) { bd = dd; best = d; }
    }
    return best;
  };
  P.doGather = function () {
    var G = this.G;
    if (G.mode !== 'dino') { this.emit('gatherNoop'); return false; }
    if (G.gatherCd > 0 || G.feedCd > 0) return false;
    // 1) 아직 길들지 않은 트리케라톱스가 있으면 먹이 주기(🍎)
    var trike = this.nearestUntamedTrike();
    if (trike) return this.feedDino(trike);
    // 2) 손이 닿는 나무·바위가 있으면 채집
    var prop = this.nearestProp(CFG.GATHER_REACH);
    if (prop) return this.gatherFromProp(prop);
    // 3) 코앞에 육식 공룡이 있으면 길들이기 시도 → 0% 불가 안내
    var carn = this.nearestFoe(G.hand.nx, G.hand.ny, CFG.FEED_CARN_REACH, 1e9);
    if (carn) return this.attemptFeed(carn);
    // 4) 화면 어딘가의 가장 가까운 자원 프롭에서 채집
    prop = this.nearestProp(null);
    if (!prop) { this.emit('gatherNone'); return false; }
    return this.gatherFromProp(prop);
  };
  P.feedDino = function (d) {
    var G = this.G;
    if (!d || d.dead) return false;
    if (d.species !== 'trike') { this.emit('untamable', { species: d.species }); return false; }
    if (d.tamed) return false;
    G.feedCd = CFG.FEED_CD; G.posePinchT = 0.32;
    d.tame = Math.min(100, d.tame + CFG.TAME_STEP);
    this.emit('chomp', { id: d.id, tame: d.tame });
    this.addFxFloat(d.nx, d.ny - 0.13, '🍎 냠! ' + d.tame + '%', '#ffd6a8');
    if (d.tame >= 100) {
      d.tamed = true; d.state = 'follow'; d.tame = 100; d.atkCd = 1.2;
      this.addScore(150); this.addUlt(10);
      this.emit('tame', { id: d.id });
      this.addFxFloat(d.nx, d.ny - 0.19, '💚 길들였어요!', '#a8f2b4');
      this.addFxRing(d.nx, d.ny - 0.02, 0.02, 0.16, 0.5, 'rgba(160,255,190,', 3.5);
    }
    return true;
  };
  // 육식 공룡에게 먹이 시도: 언제나 0% — 절대 길들지 않음
  P.attemptFeed = function (d) {
    if (!d) return false;
    if (d.species === 'trike') return this.feedDino(d);
    d.tame = 0;
    this.emit('untamable', { species: d.species });
    this.addFxFloat(d.nx, d.ny - 0.12, '길들이기 0% ✖', '#ff9184');
    return false;
  };
  P.handleTap = function (nx, ny) {
    var G = this.G;
    if (!G.started || G.over) return false;
    if (G.mode === 'dino') {
      var p = this.propAt(nx, ny);
      if (p && p.res) return this.gatherFromProp(p);
    }
    return false;
  };

  /* ── 피해 / 게임오버 ───────────────────────────────────── */
  P.hurt = function (amount, src) {
    var G = this.G;
    if (!G.started || G.over || G.hurtT > 0) return false;
    G.hp = Math.max(0, G.hp - amount);
    G.hurtT = CFG.HURT_INVULN; G.lastHurt = G.t;
    G.shake = Math.max(G.shake, 0.32);
    this.emit('hurt', { amount: amount, src: src });
    if (G.hp <= 0) this.gameOver();
    return true;
  };
  P.gameOver = function () {
    var G = this.G;
    if (G.over) return;
    G.over = true; G.hp = 0;
    if (G.mode === 'thunder') G.records.bestThunder = Math.max(G.records.bestThunder, G.score);
    else G.records.bestDays = Math.max(G.records.bestDays, G.days);
    G.records.totalWins = (G.records.totalWins || 0) + G.wins;
    this.saveRecords();
    this.emit('gameOver', { mode: G.mode, score: G.score, wins: G.wins, days: G.days });
  };

  /* ── 시각 FX ───────────────────────────────────────────── */
  P.addFx = function (f) { this.G.fx.push(f); if (this.G.fx.length > 110) this.G.fx.shift(); };
  P.addFxRing = function (nx, ny, r0, r1, life, color, width) { this.addFx({ type: 'ring', nx: nx, ny: ny, r0: r0, r1: r1, life: life, t: 0, color: color || 'rgba(160,232,255,', width: width || 3 }); };
  P.addFxFloat = function (nx, ny, text, color) { this.addFx({ type: 'float', nx: nx, ny: ny, text: text, color: color || '#fff', life: 1.0, t: 0 }); };
  P.addFxBolt = function (nx, ny, nx2, ny2, life, width) { this.addFx({ type: 'bolt', nx: nx, ny: ny, nx2: nx2, ny2: ny2, life: life, t: 0, width: width || 2 }); };
  P.addFxSlash = function (nx, ny, dir) { this.addFx({ type: 'slash', nx: nx, ny: ny, dir: dir || 1, life: 0.24, t: 0 }); };
  P.addFxBurst = function (nx, ny, n, color) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * 6.283, sp = 0.1 + this.rng() * 0.32;
      this.addFx({ type: 'spark', nx: nx, ny: ny, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 0.1, life: 0.35 + this.rng() * 0.4, t: 0, color: color || '#ffe0a0', size: 1.6 + this.rng() * 2.4 });
    }
  };
  P.updateFx = function (dt) {
    var G = this.G;
    for (var i = G.fx.length - 1; i >= 0; i--) {
      var f = G.fx[i];
      f.t += dt;
      if (f.t >= f.life) { G.fx.splice(i, 1); continue; }
      if (f.type === 'spark') {
        f.nx += f.vx * dt; f.ny += f.vy * dt; f.vy += 0.55 * dt;
      }
    }
    for (var p = 0; p < G.props.length; p++) if (G.props[p].shake > 0) G.props[p].shake = Math.max(0, G.props[p].shake - dt * 1.6);
  };

  /* ── 메인 업데이트 ─────────────────────────────────────── */
  P.update = function (dt) {
    var G = this.G;
    dt = Math.max(0, Math.min(0.05, dt || 0));
    G.t += dt;
    // AR 배경 크로스페이드
    if (G.arBackdrop !== G.camMode) {
      var sp = dt * 3.4;
      G.arBackdrop = G.camMode > G.arBackdrop ? Math.min(G.camMode, G.arBackdrop + sp) : Math.max(G.camMode, G.arBackdrop - sp);
    }
    G.flash = Math.max(0, G.flash - dt * 2.4);
    G.shake = Math.max(0, G.shake - dt * 1.9);
    G.hurtT = Math.max(0, G.hurtT - dt);
    G.gatherCd = Math.max(0, G.gatherCd - dt);
    G.feedCd = Math.max(0, G.feedCd - dt);
    G.flareCd = Math.max(0, G.flareCd - dt);
    G.shoveCd = Math.max(0, G.shoveCd - dt);
    G.dodgeCd = Math.max(0, G.dodgeCd - dt);
    G.posePointT = Math.max(0, G.posePointT - dt);
    G.posePinchT = Math.max(0, G.posePinchT - dt);
    G.modeBlend += ((G.mode === 'dino' ? 1 : 0) - G.modeBlend) * Math.min(1, dt * 6);

    this.updateHand(dt);

    if (G.started && !G.over) {
      G.runT += dt;
      G.ult = Math.min(CFG.ULT_MAX, G.ult + CFG.ULT_GAIN * dt);
      if (G.mode === 'thunder') this.updateThunder(dt); else this.updateDinoMode(dt);
      // 체력 자연 회복 (6초 이상 무피해)
      if (G.t - G.lastHurt > 6) G.hp = Math.min(CFG.HP_MAX, G.hp + 3 * dt);
    }
    this.updateHammer(dt);
    this.updateShots(dt);
    this.updateUlt(dt);
    this.updateFx(dt);
  };

  RHAB.Game = Game;
  RHAB.CFG = CFG;
  RHAB.DINO = DINO;
  RHAB.BG_THEMES = BG_THEMES;
  RHAB.VILLAINS = VILLAINS;
  RHAB.VILLAIN_CFG = VILLAIN_CFG;
  RHAB.CUSTOM_DEFAULT = CUSTOM_DEFAULT;
  RHAB.CUSTOM_BODIES = CUSTOM_BODIES;
  RHAB.CUSTOM_COLORS = CUSTOM_COLORS;
  RHAB.CUSTOM_WEAPONS = CUSTOM_WEAPONS;
  RHAB.sanitizeCustom = sanitizeCustom;
  RHAB.propDefs = propDefs;
})(typeof window !== 'undefined' ? window : globalThis);
