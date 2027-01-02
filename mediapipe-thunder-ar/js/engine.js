/* ============================================================================
   미디어파이프 썬더 해머 AR — 게임 엔진 (순수 로직, DOM 의존 0)
   - 손 제스처 6종 (MediaPipe / 터치 버튼 / 키보드 공통):
       🤏 레고손(lego_hand) → 썬더 해머 소환 (번개 꼬리로 손으로 날아옴, summoning)
       ✊ 잡기(grab)        → 날아오는/가까운 해머를 손에서 멈춰 장착 (held)
       👉 앞으로 내밀기(thrust) → 내민 방향(또는 조준한 적)으로 굵은 번개 빔 발사
       💨 던지기(throw)     → 해머가 회전하며 날아가 적 타격 후 땅에 꽂힘 (planted)
       🚀 점프/비행(jump_fly) → 하늘로 날아오름 (alt 0→1)
       ⚡ 내려찍기(slam)     → 공중에서 내리찍어 거대 원형 충격파 폭발
   - ⚠ 핵심 규칙: 망치가 "가만히" 있을 때(held 정지 / planted / 공중 정지 / 소환 후
     손 옆에서 멈춘 상태)는 적과 겹쳐 있어도 데미지 0.
     오직 액티브 공격 판정(소환 비행 중 / 던져 날아가는 중 / 번개 빔 / 충격파)만
     damageEnemy 를 호출한다.
   - 좌표는 정규화(0..1) — 화면 크기가 바뀌어도 배치가 유지된다.
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};

  var CFG = {
    HP_MAX: 100,
    // 해머
    SUMMON_T: 0.65, SUMMON_DMG: 30, SUMMON_CATCH: 0.05,
    THROW_DMG: 42, THROW_HIT_R: 0.085, THROW_MAX_T: 1.2, THROW_ARC: 0.05,
    BEAM_DMG: 26, BEAM_T: 0.3, BEAM_CD: 0.45, BEAM_LEN: 1.15, BEAM_HALF_W: 0.05, BEAM_HIT_R: 0.065,
    COLLIDE_R: 0.06,
    // 비행 · 내려찍기
    FLY_RISE: 1.15, FLY_FALL: 1.5, AIR_MIN: 0.3, AIR_DODGE: 0.5,
    GROUND_Y: 0.66, SLAM_RADIUS: 0.34, SLAM_DMG: 68, SLAM_DIVE_T: 0.1, SLAM_CD: 0.75,
    SLAM_KNOCK: 0.22, SLAM_STUN: 0.55,
    // 웨이브
    WAVE_KILLS: 5, BOSS_EVERY: 3,
    COMBO_T: 2.6,
    HURT_INVULN: 0.7,
    MAX_ENEMIES: 5,
    // 궁극기 「천둥 심판」 — 액티브 공격 적중/격파로 게이지 충전(0~100)
    ULT_MAX: 100, ULT_DMG: 180, ULT_STUN: 1.2, ULT_KNOCK: 0.26,
    ULT_GAIN: { summon: 12, beam: 12, throw: 14, slam: 14 },
    ULT_COMBO_BONUS: 8, ULT_KILL_BONUS: 8,
    ULT_MIN_PILLARS: 6, ULT_CAST_T: 1.55, ULT_BLAST_T: 0.42, ULT_HITSTOP: 0.12,
    ULT_SCORE_BONUS: 400, ULT_SCORE_PER_HIT: 60
  };

  // 악당 — 모두 이 게임만의 오리지널 이름
  var ENEMIES = {
    runner: { type: 'runner', name: '쉐도우 러너',  icon: '🗡️', hp: 44,  dmg: 8,  speed: 0.075, adv: 0.05,  lineY: 0.600, scale: 0.00100, art: 'aegis', rad: 0.055, flying: false, score: 100 },
    brute:  { type: 'brute',  name: '아머 브루트',  icon: '🤖', hp: 95,  dmg: 12, speed: 0.042, adv: 0.032, lineY: 0.570, scale: 0.00122, art: 'mech',  rad: 0.070, flying: false, score: 180 },
    drone:  { type: 'drone',  name: '타이탄 드론',  icon: '🛸', hp: 62,  dmg: 9,  speed: 0.090, adv: 0.0,   lineY: 0.300, scale: 0.00092, art: 'mech',  rad: 0.055, flying: true,  score: 220, fireCd: 2.4, shotDur: 0.95 },
    boss:   { type: 'boss',   name: '쉐도우 타이탄', icon: '👑', hp: 320, dmg: 16, speed: 0.038, adv: 0.022, lineY: 0.520, scale: 0.00125, art: 'titan', rad: 0.090, flying: false, boss: true, score: 600 }
  };

  function makeState() {
    return {
      W: 390, H: 844,
      started: false, over: false,
      t: 0, runT: 0,
      hp: CFG.HP_MAX, hurtT: 0, lastHurt: -99,
      score: 0, kills: 0, wave: 1, combo: 0, comboT: 0, bestCombo: 0,
      enemies: [], shots: [], fx: [], events: [], cracks: [],
      camMode: 0, arBackdrop: 0,
      // 비행(공중)
      flying: false, alt: 0, flyT: 0, auraT: 0,
      // 해머 상태: hidden | summoning | held | flying | planted
      hammer: {
        state: 'hidden', nx: 0.5, ny: 0.34, t: 0,
        fromNx: 0, fromNy: 0, tx: 0.5, ty: 0.34, targetId: null,
        dur: 0.4, angle: 0.32, spin: 0, plantedAge: 0, arrived: false,
        trail: [], hitSet: {}
      },
      // 번개 빔 (액티브 공격)
      beam: null, beamCd: 0,
      // 내려찍기
      slamPending: null, slamCd: 0,
      shockwaves: [],
      // 궁극기 「천둥 심판」
      ult: 0, ultCast: null, ultCount: 0, hitstop: 0,
      // 손
      hand: { nx: 0.5, ny: 0.64, tx: 0.5, ty: 0.64, gesture: 'open', active: true },
      camHand: { active: false, nx: 0.5, ny: 0.64, gesture: '', mirrored: false, stamp: -9, hands: 1 },
      poseLegoT: 0, poseThrustT: 0, poseThrowT: 0, poseSlamT: 0,
      spawnT: 0.6, bossPending: false,
      flash: 0, shake: 0,
      records: { bestScore: 0, bestWave: 0, bestCombo: 0, totalKills: 0 },
      nextId: 1, _lastCamG: '',
      dmgLog: []
    };
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  function Game(opts) {
    opts = opts || {};
    this.rng = opts.rng || MPTH.art.mulberry32(20270102);
    var st = null;
    try { st = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null); } catch (e) { st = null; }
    this.storage = st;
    this.G = makeState();
    this.loadRecords();
  }

  var P = Game.prototype;

  /* ── 저장 (키 하나에 값 하나: mpth.v1.*) ─────────────────── */
  P.loadRecords = function () {
    var G = this.G;
    try {
      if (!this.storage) return;
      var bs = this.storage.getItem('mpth.v1.bestScore');
      if (bs !== null) G.records.bestScore = Math.max(0, +bs || 0);
      var bw = this.storage.getItem('mpth.v1.bestWave');
      if (bw !== null) G.records.bestWave = Math.max(0, +bw || 0);
      var bc = this.storage.getItem('mpth.v1.bestCombo');
      if (bc !== null) G.records.bestCombo = Math.max(0, +bc || 0);
      var tk = this.storage.getItem('mpth.v1.totalKills');
      if (tk !== null) G.records.totalKills = Math.max(0, +tk || 0);
    } catch (e) {}
  };
  P.saveRecords = function () {
    try {
      if (!this.storage) return false;
      this.storage.setItem('mpth.v1.bestScore', String(this.G.records.bestScore));
      this.storage.setItem('mpth.v1.bestWave', String(this.G.records.bestWave));
      this.storage.setItem('mpth.v1.bestCombo', String(this.G.records.bestCombo));
      this.storage.setItem('mpth.v1.totalKills', String(this.G.records.totalKills));
      return true;
    } catch (e) { return false; }
  };

  /* ── 좌표 헬퍼 ─────────────────────────────────────────── */
  P.distPx = function (a, b) {
    var G = this.G;
    var dx = (a.nx - b.nx) * G.W, dy = (a.ny - b.ny) * G.H;
    return hypot(dx, dy);
  };
  // 점 → 선분(픽셀) 거리
  function segDist(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    var L2 = vx * vx + vy * vy;
    var t = L2 > 0 ? clamp((wx * vx + wy * vy) / L2, 0, 1) : 0;
    return hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  P.setViewport = function (w, h) {
    var G = this.G;
    G.W = Math.max(240, w || 390);
    G.H = Math.max(320, h || 844);
    G.hand.tx = clamp(G.hand.tx, 0.06, 0.94); G.hand.ty = clamp(G.hand.ty, 0.2, 0.82);
    return G;
  };

  P.emit = function (type, data) { this.G.events.push({ type: type, data: data || null }); };
  P.drainFx = function () { var e = this.G.events; this.G.events = []; return e; };

  /* ── 시작 / 리셋 ───────────────────────────────────────── */
  P.reset = function () {
    var G = this.G, rec = G.records;
    var camMode = G.camMode, arBackdrop = G.arBackdrop, W = G.W, H = G.H;
    var fresh = makeState();
    for (var k in fresh) G[k] = fresh[k];
    G.records = rec;
    G.camMode = camMode; G.arBackdrop = arBackdrop;
    G.W = W; G.H = H;
  };
  P.start = function () {
    var G = this.G;
    var w = G.W, h = G.H;
    this.reset();
    G.W = w; G.H = h;
    G.started = true; G.over = false;
    G.spawnT = 0.5;
    this.spawnEnemy('runner', { nx: 0.30, ny: 0.38 });
    this.spawnEnemy('runner', { nx: 0.72, ny: 0.36 });
    this.emit('start');
    return G;
  };
  P.restart = function () { return this.start(); };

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
    // 손 모양(시각용)
    var cg = camera && camFresh ? CH.gesture : '';
    if (cg === 'lego' || cg === 'fist' || cg === 'point' || cg === 'open') H.gesture = cg;
    else if (G.hammer.state === 'summoning' || G.poseLegoT > 0) H.gesture = 'lego';
    else if (G.hammer.state === 'held' || G.hammer.state === 'flying') H.gesture = G.poseThrustT > 0 ? 'point' : 'fist';
    else if (G.poseThrustT > 0) H.gesture = 'point';
    else H.gesture = 'open';
  };

  /* ── 제스처 API (6종) ─────────────────────────────────── */
  P.gesture = function (name, opt) {
    var G = this.G;
    if (!G.started || G.over) return false;
    switch (name) {
      case 'lego_hand': case 'lego': return this.doLegoHand();
      case 'grab': case 'fist': return this.doGrab();
      case 'thrust': case 'beam': return this.doThrust(opt);
      case 'throw': return this.doThrow(opt);
      case 'jump_fly': case 'jump': return this.doJumpFly();
      case 'slam': return this.doSlam();
      case 'ult': case 'ultimate': return this.doUltimate();
      default: return false;
    }
  };

  /* ── 🤏 레고손: 소환 ───────────────────────────────────── */
  P.doLegoHand = function () {
    var G = this.G, hm = G.hammer;
    if (hm.state === 'hidden' || hm.state === 'planted') {
      var fromPlanted = hm.state === 'planted';
      hm.fromNx = fromPlanted ? hm.nx : (G.hand.nx > 0.5 ? -0.28 : 1.28);
      hm.fromNy = fromPlanted ? hm.ny : -0.2;
      hm.state = 'summoning'; hm.t = 0; hm.arrived = false;
      hm.nx = hm.fromNx; hm.ny = hm.fromNy;
      hm.trail = []; hm.hitSet = {}; hm.targetId = null;
      G.poseLegoT = 0.4;
      this.emit(fromPlanted ? 'recall' : 'summonStart', { fromPlanted: fromPlanted });
      return true;
    }
    if (hm.state === 'held') { this.emit('alreadyHeld'); return false; }
    return false;
  };

  /* ── ✊ 잡기: 날아오는 해머를 손에서 멈춰 장착 ─────────── */
  P.doGrab = function () {
    var G = this.G, hm = G.hammer, hx = G.hand.nx, hy = G.hand.ny;
    if (hm.state === 'summoning' && hm.t >= CFG.SUMMON_CATCH) {
      hm.state = 'held'; hm.arrived = true; hm.trail = []; hm.t = 0;
      hm.nx = hx + 0.03; hm.ny = hy - 0.05; hm.angle = 0.32;
      G.poseLegoT = 0;
      this.emit('clang', { source: 'grab' });
      this.addFxRing(hm.nx, hm.ny - 0.02, 0.02, 0.17, 0.42, 'rgba(160,232,255,', 4.5);
      this.addFxRing(hm.nx, hm.ny - 0.02, 0.01, 0.1, 0.3, 'rgba(255,255,255,', 2);
      G.shake = Math.max(G.shake, 0.2);
      return true;
    }
    if (hm.state === 'held') { G.poseLegoT = 0; return true; }
    this.emit('grabMiss', { state: hm.state });
    return false;
  };

  /* ── 👉 앞으로 내밀기: 굵은 번개 빔 ────────────────────── */
  P.doThrust = function (opt) {
    var G = this.G, hm = G.hammer;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'thrust' }); return false; }
    if (G.beamCd > 0) return false;
    var ox = G.hand.nx, oy = G.hand.ny - 0.02;
    var dx = 0, dy = -1, tgt = null;
    opt = opt || {};
    if (typeof opt.dx === 'number' && typeof opt.dy === 'number' && (opt.dx || opt.dy)) {
      var L = hypot(opt.dx, opt.dy) || 1;
      dx = opt.dx / L; dy = opt.dy / L;
    } else {
      tgt = this.nearestEnemy(ox, oy, 1e9);
      if (tgt) {
        var px = (tgt.nx - ox) * G.W, py = (tgt.ny - oy) * G.H;
        var L2 = hypot(px, py) || 1;
        dx = px / L2; dy = py / L2;
      }
    }
    G.beamCd = CFG.BEAM_CD; G.poseThrustT = 0.35; G.poseLegoT = 0;
    var beam = { t: CFG.BEAM_T, life: CFG.BEAM_T, nx: ox, ny: oy, dx: dx, dy: dy, len: CFG.BEAM_LEN, seed: Math.floor(this.rng() * 99999), hits: 0 };
    G.beam = beam;

    // ── 액티브 판정: 빔 선분 위의 적에게 번개 데미지 ──
    var ax = ox * G.W, ay = oy * G.H;
    var bx = ax + dx * beam.len * G.H, by = ay + dy * beam.len * G.H;
    var list = G.enemies.slice(), hits = 0;
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.dead) continue;
      var ex = e.nx * G.W, ey = e.ny * G.H;
      var d = segDist(ex, ey, ax, ay, bx, by);
      var R = (CFG.BEAM_HALF_W + (e.def ? e.def.rad : 0.055)) * G.H;
      if (d <= R) {
        this.damageEnemy(e, CFG.BEAM_DMG, 'beam');
        hits++;
        this.addFxBurst(e.nx, e.ny, 8, '#9fe8ff');
        this.addFxRing(e.nx, e.ny, 0.02, 0.12, 0.3, 'rgba(160,232,255,', 3);
        // 살짝 밀려남
        e.nx = clamp(e.nx + dx * 0.025, 0.1, 0.9);
      }
    }
    beam.hits = hits;
    this.emit('beam', { hits: hits });
    G.shake = Math.max(G.shake, hits ? 0.22 : 0.12);
    return true;
  };

  /* ── 💨 던지기 ─────────────────────────────────────────── */
  P.doThrow = function (opt) {
    var G = this.G, hm = G.hammer;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'throw' }); return false; }
    opt = opt || {};
    var tgt = null, dirx = 0, diry = -1;
    if (typeof opt.dx === 'number' && typeof opt.dy === 'number' && (opt.dx || opt.dy)) {
      var L = hypot(opt.dx, opt.dy) || 1;
      dirx = opt.dx / L; diry = opt.dy / L;
      tgt = this.bestEnemyInDir(G.hand.nx, G.hand.ny, dirx, diry);
    } else {
      tgt = this.nearestEnemy(G.hand.nx, G.hand.ny, 1e9);
    }
    hm.state = 'flying'; hm.t = 0; hm.spin = 0;
    hm.fromNx = hm.nx; hm.fromNy = hm.ny;
    hm.trail = []; hm.hitSet = {}; hm.targetId = tgt ? tgt.id : null;
    if (tgt) { hm.tx = tgt.nx; hm.ty = tgt.ny; }
    else {
      hm.tx = clamp(G.hand.nx + dirx * 0.45, 0.16, 0.84);
      hm.ty = clamp(G.hand.ny - 0.02 + diry * 0.45, 0.24, 0.76);
    }
    hm.dur = clamp(this.distPx({ nx: hm.fromNx, ny: hm.fromNy }, { nx: hm.tx, ny: hm.ty }) / (1.1 * G.H), 0.16, 0.75);
    G.poseThrowT = 0.3; G.poseLegoT = 0;
    this.emit('throw', { target: tgt ? tgt.type : null });
    return true;
  };
  P.bestEnemyInDir = function (nx, ny, dx, dy) {
    var G = this.G, best = null, bd = 1e18;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.dead) continue;
      var px = (e.nx - nx) * G.W, py = (e.ny - ny) * G.H;
      var d = hypot(px, py) || 1;
      var dot = (px * dx + py * dy) / d;
      if (dot < 0.25) continue; // 뒤쪽은 제외
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };

  /* ── 🚀 점프 · 비행 ─────────────────────────────────────── */
  P.doJumpFly = function () {
    var G = this.G;
    if (G.slamPending) return false;
    if (!G.flying) {
      G.flying = true;
      this.emit('jumpFly');
      this.addFxRing(G.hand.nx, G.hand.ny + 0.06, 0.02, 0.18, 0.36, 'rgba(160,232,255,', 3.5);
      this.addFxBurst(G.hand.nx, G.hand.ny + 0.05, 10, '#9fe8ff');
    } else {
      G.flying = false;
      this.emit('flyLand');
    }
    return true;
  };

  /* ── ⚡ 내려찍기 충격파 ───────────────────────────────────── */
  P.doSlam = function () {
    var G = this.G, hm = G.hammer;
    if (G.alt < CFG.AIR_MIN) { this.emit('needAir'); return false; }
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'slam' }); return false; }
    if (G.slamCd > 0 || G.slamPending) return false;
    G.slamCd = CFG.SLAM_CD; G.poseSlamT = 0.4;
    G.flying = false;
    G.slamPending = { t: CFG.SLAM_DIVE_T, nx: clamp(G.hand.nx, 0.16, 0.84), ny: CFG.GROUND_Y };
    this.emit('slamDive');
    return true;
  };
  P.updateSlam = function (dt) {
    var G = this.G;
    G.slamCd = Math.max(0, G.slamCd - dt);
    if (G.slamPending) {
      G.slamPending.t -= dt;
      G.alt = Math.max(0, G.alt - dt * CFG.FLY_FALL * 4);
      if (G.slamPending.t <= 0) {
        var p = G.slamPending; G.slamPending = null;
        this.resolveSlam(p.nx, p.ny);
      }
    }
  };
  P.resolveSlam = function (nx, ny) {
    var G = this.G;
    G.alt = 0; G.flying = false;
    G.flash = Math.max(G.flash, 0.8); G.shake = Math.max(G.shake, 0.72);
    var seed = Math.floor(this.rng() * 99999);
    G.shockwaves.push({ nx: nx, ny: ny, t: 0, life: 0.62, r: CFG.SLAM_RADIUS, seed: seed });
    G.cracks.push({ nx: nx, ny: ny, seed: seed, age: 0 });
    if (G.cracks.length > 5) G.cracks.shift();
    this.addFx({ type: 'skyBolt', nx: nx, ny: ny, life: 0.45, t: 0, seed: seed });
    this.addFxRing(nx, ny, 0.03, CFG.SLAM_RADIUS * 1.18, 0.62, 'rgba(190,238,255,', 8);
    this.addFxRing(nx, ny, 0.02, CFG.SLAM_RADIUS * 0.82, 0.5, 'rgba(255,255,255,', 4);
    this.addFxRing(nx, ny, 0.02, CFG.SLAM_RADIUS * 0.5, 0.36, 'rgba(110,200,255,', 3);
    this.addFxBurst(nx, ny, 26, '#a8ecff');
    this.addFxFloat(nx, ny - 0.12, '⚡ 충격파!', '#d9f6ff');

    // ── 액티브 판정: 충격파 반경 안의 적에게 대폭 데미지 + 넉백 ──
    var R = CFG.SLAM_RADIUS * G.H, hits = 0;
    var list = G.enemies.slice();
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.dead) continue;
      var dx = (e.nx - nx) * G.W, dy = (e.ny - ny) * G.H;
      var d = hypot(dx, dy);
      if (d <= R + (e.def ? e.def.rad * G.H : 0)) {
        var ux = d > 1 ? dx / d : (e.nx >= nx ? 1 : -1), uy = d > 1 ? dy / d : 0;
        e.nx = clamp(e.nx + ux * CFG.SLAM_KNOCK, 0.1, 0.9);
        e.ny = clamp(e.ny + uy * CFG.SLAM_KNOCK * 0.5, 0.24, 0.74);
        e.stun = Math.max(e.stun || 0, CFG.SLAM_STUN);
        this.damageEnemy(e, CFG.SLAM_DMG, 'slam');
        hits++;
      }
    }
    this.emit('slamStrike', { hits: hits, nx: nx, ny: ny });
    this.addScore(hits ? 20 * hits : 0);
    return hits;
  };

  /* ── 💥 궁극기 「천둥 심판」 ────────────────────────────────
     - 게이지(ult 0~100)는 액티브 공격(summon/beam/throw/slam)이 적에게 적중/격파할
       때만 찬다(gainUlt). held/planted/호버 같은 정지 상태에서는 절대 차지 않는다.
     - 100% 완충 후 발동: 잠깐의 암전+히트스톱 → 하늘에서 거대 번개 기둥 6줄 이상
       연속 직격 → 전체 화면 초광역 폭발. 화면 안 모든 적에게 180 데미지 +
       강한 넉백 + 1.2초 기절. 발동 즉시 게이지는 0으로 리셋된다. */
  P.isUltReady = function () {
    var G = this.G;
    return G.ult >= CFG.ULT_MAX && !G.ultCast;
  };
  P.gainUlt = function (src, killed) {
    var G = this.G;
    var base = CFG.ULT_GAIN[src];
    if (!base) return 0;                       // 액티브 4종 외에는 충전 없음
    if (G.ult >= CFG.ULT_MAX) return 0;        // 이미 완충
    var comboBonus = Math.min(CFG.ULT_COMBO_BONUS, Math.max(0, G.combo - 1));
    var gain = base + comboBonus + (killed ? CFG.ULT_KILL_BONUS : 0);
    var before = G.ult;
    G.ult = clamp(G.ult + gain, 0, CFG.ULT_MAX);
    if (before < CFG.ULT_MAX && G.ult >= CFG.ULT_MAX) this.emit('ultReady', { ult: G.ult });
    return G.ult - before;
  };
  P.doUltimate = function () {
    var G = this.G;
    if (!G.started || G.over) return false;
    if (G.ultCast) return false;               // 이미 시전 중
    if (G.ult < CFG.ULT_MAX) {                 // 아직 충전 중 → 불발(피해 0 · 게이지 소비 0)
      this.emit('ultNotReady', { ult: Math.floor(G.ult) });
      return false;
    }
    var i, k, e;
    G.ult = 0; G.ultCount++;
    G.hitstop = Math.max(G.hitstop, CFG.ULT_HITSTOP);   // 히트스톱(잠깐의 정지)
    G.flash = Math.max(G.flash, 1);
    G.shake = Math.max(G.shake, 1.2);
    var seed = Math.floor(this.rng() * 99999);
    var cx = 0.5, cy = 0.56;
    var cols = [];
    var list = G.enemies.slice();
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.dead) continue;
      cols.push({ nx: e.nx, ny: clamp(e.ny + 0.06, 0.3, 0.72), t0: 0.08 + cols.length * 0.055, life: 0.52, seed: seed + cols.length * 37 + 11, width: 11, enemyId: e.id, impact: true });
    }
    // 적이 적어도 화면 전체에 최소 6줄 이상 거대 번개 기둥이 쏟아진다
    var extraX = [0.16, 0.84, 0.5, 0.32, 0.68, 0.24, 0.76, 0.42, 0.58];
    for (k = 0; cols.length < CFG.ULT_MIN_PILLARS; k++) {
      cols.push({ nx: extraX[k % extraX.length], ny: 0.58 + ((k % 3) - 1) * 0.05, t0: 0.08 + cols.length * 0.055, life: 0.52, seed: seed + 500 + cols.length * 53, width: 9, enemyId: null, impact: false });
    }
    var cast = { t: 0, life: CFG.ULT_CAST_T, seed: seed, cols: cols, blastT: CFG.ULT_BLAST_T, blastR: 0.88, cx: cx, cy: cy, hits: 0, dmg: CFG.ULT_DMG };
    G.ultCast = cast;

    // ── 액티브 판정: 화면 안의 모든 적에게 180 데미지 + 강한 넉백 + 1.2초 기절 ──
    var hits = 0;
    var list2 = G.enemies.slice();
    for (i = 0; i < list2.length; i++) {
      e = list2[i];
      if (e.dead) continue;
      var dx = (e.nx - cx) * G.W, dy = (e.ny - cy) * G.H;
      var d = hypot(dx, dy) || 1;
      var ux = dx / d, uy = dy / d;
      e.nx = clamp(e.nx + ux * CFG.ULT_KNOCK, 0.1, 0.9);
      e.ny = clamp(e.ny + uy * CFG.ULT_KNOCK * 0.55, 0.24, 0.74);
      e.kb = ux * 0.35;
      this.damageEnemy(e, CFG.ULT_DMG, 'ult');
      if (!e.dead) e.stun = Math.max(e.stun || 0, CFG.ULT_STUN);
      this.addFxBurst(e.nx, e.ny, 14, '#fff2b8');
      this.addFxRing(e.nx, e.ny, 0.02, 0.22, 0.4, 'rgba(255,240,180,', 5);
      hits++;
    }
    var bonus = CFG.ULT_SCORE_BONUS + hits * CFG.ULT_SCORE_PER_HIT;
    cast.hits = hits; cast.score = bonus;
    this.addScore(bonus);

    // ── 연출 FX: 초광역 충격파 · 땅 균열 · 파편 폭풍 ──
    G.shockwaves.push({ nx: cx, ny: cy, t: 0, life: 0.85, r: 0.95, seed: seed, delay: CFG.ULT_BLAST_T });
    G.shockwaves.push({ nx: cx, ny: cy, t: 0, life: 0.72, r: 0.66, seed: seed + 17, delay: CFG.ULT_BLAST_T + 0.07 });
    var crackAt = [[cx, cy], [0.24, 0.52], [0.76, 0.52], [0.36, 0.67], [0.64, 0.67]];
    for (i = 0; i < crackAt.length; i++) G.cracks.push({ nx: crackAt[i][0], ny: crackAt[i][1], seed: seed + i * 61, age: 0 });
    while (G.cracks.length > 5) G.cracks.shift();
    this.addFxBurst(cx, cy, 60, '#fff2b8');
    this.addFxBurst(cx, cy, 40, '#9fe8ff');
    this.addFxBurst(cx, cy, 24, '#ffe27a');

    this.emit('ultStrike', { hits: hits, dmg: CFG.ULT_DMG, bonus: bonus, pillars: cols.length });
    return true;
  };
  P.updateUltimate = function (dt) {
    var G = this.G, uc = G.ultCast;
    if (!uc) return;
    var prev = uc.t;
    uc.t += dt;
    // 폭발 순간: 초광역 폭발 링 + 화면 섬광 + 강한 쉐이크
    if (uc.t >= uc.blastT && prev < uc.blastT) {
      this.addFxRing(uc.cx, uc.cy, 0.04, 0.9, 0.6, 'rgba(255,240,180,', 10);
      this.addFxRing(uc.cx, uc.cy, 0.04, 0.66, 0.5, 'rgba(190,240,255,', 6, 0.08);
      this.addFxRing(uc.cx, uc.cy, 0.03, 0.4, 0.4, 'rgba(255,255,255,', 4, 0.16);
      G.shake = Math.max(G.shake, 1.15);
      G.flash = Math.max(G.flash, 0.9);
      this.emit('ultBlast', { hits: uc.hits });
    }
    if (uc.t < uc.blastT + 0.55) {
      uc._sparkAcc = (uc._sparkAcc || 0) + dt;
      while (uc._sparkAcc > 0.045) {
        uc._sparkAcc -= 0.045;
        var c = uc.cols[Math.floor(this.rng() * uc.cols.length)];
        this.addFx({ type: 'spark', nx: c.nx + (this.rng() - 0.5) * 0.12, ny: c.ny + (this.rng() - 0.5) * 0.05, vx: (this.rng() - 0.5) * 0.7, vy: -0.3 - this.rng() * 0.5, life: 0.35 + this.rng() * 0.3, t: 0, color: this.rng() < 0.5 ? '#fff2b8' : '#9fe8ff', size: 1.8 + this.rng() * 2.8 });
      }
    }
    if (uc.t >= uc.life) G.ultCast = null;
  };

  /* ── 해머 업데이트 ─────────────────────────────────────── */
  P.updateHammer = function (dt) {
    var G = this.G, hm = G.hammer, hx = G.hand.nx, hy = G.hand.ny;
    var targetNx = hx + 0.03, targetNy = hy - 0.05;
    var i, k, e, tgt, ln;
    switch (hm.state) {
      case 'hidden': break;
      case 'summoning':
        hm.t += dt;
        ln = hypot((targetNx - hm.fromNx) * G.W, (targetNy - hm.fromNy) * G.H);
        hm.dur = clamp(ln / (1.25 * G.H), CFG.SUMMON_T * 0.7, CFG.SUMMON_T * 1.4);
        k = Math.min(1, hm.t / hm.dur);
        var arcS = Math.sin(k * Math.PI) * 0.08 * (hm.fromNx < 0 ? 1 : (hm.fromNx > 1 ? -1 : 0));
        hm.nx = lerp(hm.fromNx, targetNx, k * k) + arcS;
        hm.ny = lerp(hm.fromNy, targetNy, k * k) - Math.sin(k * Math.PI) * 0.07;
        hm.angle = (1 - k) * 8.5 + 0.32 + G.t * 2;
        hm.trail.push({ nx: hm.nx, ny: hm.ny }); if (hm.trail.length > 20) hm.trail.shift();
        if (k < 1) {
          // ── 액티브 판정: 소환 비행 중 경로 위의 적 타격 ──
          var ax = hm.fromNx * G.W, ay = hm.fromNy * G.H; // 이번 프레임 이동 전 위치(꼬리 끝)
          if (hm.trail.length > 1) { ax = hm.trail[hm.trail.length - 2].nx * G.W; ay = hm.trail[hm.trail.length - 2].ny * G.H; }
          var bx = hm.nx * G.W, by = hm.ny * G.H;
          for (i = 0; i < G.enemies.length; i++) {
            e = G.enemies[i];
            if (e.dead || hm.hitSet[e.id]) continue;
            var ex = e.nx * G.W, ey = e.ny * G.H;
            if (segDist(ex, ey, ax, ay, bx, by) <= (CFG.COLLIDE_R + (e.def ? e.def.rad : 0.055)) * G.H) {
              hm.hitSet[e.id] = 1;
              this.damageEnemy(e, CFG.SUMMON_DMG, 'summon');
              this.addFxBurst(e.nx, e.ny, 10, '#9fe8ff');
              G.shake = Math.max(G.shake, 0.2);
            }
          }
        } else if (!hm.arrived) {
          hm.arrived = true;
          this.emit('summonArrive');
        } else {
          // 손 옆에서 멈춰 대기(호버): 공격 판정 없음
          hm.nx = targetNx + Math.sin(G.t * 4.5) * 0.008;
          hm.ny = targetNy + Math.cos(G.t * 3.7) * 0.006;
          hm.angle = 0.32 + Math.sin(G.t * 3) * 0.05;
        }
        break;
      case 'held':
        hm.nx = targetNx; hm.ny = targetNy;
        hm.angle = 0.32 + Math.sin(G.t * 3) * 0.05;
        break;
      case 'flying':
        hm.t += dt;
        tgt = this.findEnemyById(hm.targetId);
        if (tgt) { hm.tx = tgt.nx; hm.ty = tgt.ny; }
        var prevNx = hm.nx, prevNy = hm.ny;
        k = Math.min(1, hm.t / hm.dur);
        hm.nx = lerp(hm.fromNx, hm.tx, k);
        hm.ny = lerp(hm.fromNy, hm.ty, k) - Math.sin(k * Math.PI) * CFG.THROW_ARC;
        hm.spin += dt * 22; hm.angle = hm.spin;
        hm.trail.push({ nx: hm.nx, ny: hm.ny }); if (hm.trail.length > 14) hm.trail.shift();
        // ── 액티브 판정: 던져져 날아가는 동안 경로 위의 적 타격 ──
        var pax = prevNx * G.W, pay = prevNy * G.H, pbx = hm.nx * G.W, pby = hm.ny * G.H;
        for (i = 0; i < G.enemies.length; i++) {
          e = G.enemies[i];
          if (e.dead || hm.hitSet[e.id]) continue;
          var fx2 = e.nx * G.W, fy2 = e.ny * G.H;
          if (segDist(fx2, fy2, pax, pay, pbx, pby) <= (CFG.THROW_HIT_R + (e.def ? e.def.rad : 0.055) * 0.7) * G.H) {
            hm.hitSet[e.id] = 1;
            this.damageEnemy(e, CFG.THROW_DMG, 'throw');
            this.addFxBurst(e.nx, e.ny, 14, '#ffe6a8');
            this.addFxRing(e.nx, e.ny, 0.02, 0.16, 0.36, 'rgba(255,230,170,', 4);
            G.shake = Math.max(G.shake, 0.28);
          }
        }
        if (k >= 1) {
          hm.nx = clamp(tgt && !tgt.dead ? tgt.nx : hm.tx, 0.1, 0.9);
          hm.ny = clamp((tgt && !tgt.dead ? tgt.ny : hm.ty) + 0.025, 0.26, 0.78);
          hm.angle = 0.14; hm.plantedAge = 0; hm.state = 'planted'; hm.trail = []; hm.targetId = null;
          this.emit('clangLand');
          this.addFxRing(hm.nx, hm.ny - 0.01, 0.02, 0.16, 0.42, 'rgba(160,232,255,', 3.8);
          G.shake = Math.max(G.shake, 0.2);
        }
        break;
      case 'planted':
        // 땅에 꽂혀 정지 — 데미지 0 (액티브 판정 없음)
        hm.plantedAge += dt;
        break;
    }
  };

  /* ── 적 ─────────────────────────────────────────────────── */
  P.findEnemyById = function (id) {
    if (id == null) return null;
    var list = this.G.enemies;
    for (var i = 0; i < list.length; i++) if (list[i].id === id && !list[i].dead) return list[i];
    return null;
  };
  P.nearestEnemy = function (nx, ny, maxR) {
    var G = this.G, best = null, bd = 1e18;
    if (nx === null || nx === undefined) nx = G.hand.nx;
    if (ny === null || ny === undefined) ny = G.hand.ny;
    for (var i = 0; i < G.enemies.length; i++) {
      var e = G.enemies[i];
      if (e.dead) continue;
      var d = hypot((e.nx - nx) * G.W, (e.ny - ny) * G.H);
      if (maxR !== undefined && maxR !== null && maxR < 1e8 && d > maxR * G.H) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };
  P.pickEnemyType = function () {
    var G = this.G, w = G.wave, r = this.rng();
    if (w >= 3) {
      if (r < 0.34) return 'runner';
      if (r < 0.62) return 'brute';
      if (r < 0.86) return 'drone';
      return 'brute';
    }
    if (w === 2) {
      if (r < 0.5) return 'runner';
      if (r < 0.78) return 'brute';
      return 'drone';
    }
    return r < 0.65 ? 'runner' : 'brute';
  };
  P.spawnEnemy = function (type, opt) {
    var G = this.G, r = this.rng;
    opt = opt || {};
    var def = ENEMIES[type] || ENEMIES.runner;
    var wmult = 1 + 0.14 * (G.wave - 1);
    var hp = Math.round(def.hp * wmult);
    var e = {
      id: G.nextId++, kind: 'enemy', type: def.type, name: def.name, def: def,
      nx: opt.nx !== undefined ? clamp(opt.nx, 0.12, 0.88) : 0.18 + r() * 0.64,
      ny: opt.ny !== undefined ? clamp(opt.ny, 0.24, 0.72) : (def.flying ? def.lineY : 0.34 + r() * 0.08),
      hp: hp, maxHp: hp, vx: (r() < 0.5 ? -1 : 1) * def.speed, dir: 1,
      adv: def.adv, lineY: def.lineY, dmg: def.dmg, scale: def.scale, rad: def.rad,
      flying: !!def.flying, boss: !!def.boss,
      age: 0, phase: r() * 6.28, atkCd: 1.5, fireCd: def.fireCd ? def.fireCd * (0.6 + r() * 0.5) : 0,
      stun: 0, hitT: 0, kb: 0, dead: false
    };
    e.dir = e.vx < 0 ? -1 : 1;
    G.enemies.push(e);
    this.emit('enemySpawn', { type: e.type, name: e.name, boss: e.boss });
    if (e.boss) this.emit('bossSpawn', { name: e.name });
    return e;
  };
  P.updateSpawn = function (dt) {
    var G = this.G;
    G.spawnT -= dt;
    var cap = Math.min(CFG.MAX_ENEMIES, 3 + Math.floor((G.wave - 1) / 2));
    if (G.spawnT <= 0 && G.enemies.length < cap) {
      this.spawnEnemy(this.pickEnemyType());
      G.spawnT = Math.max(1.25, 3.4 - G.wave * 0.2) * (0.8 + this.rng() * 0.4);
    }
  };
  P.updateEnemies = function (dt) {
    var G = this.G, i, e;
    for (i = G.enemies.length - 1; i >= 0; i--) {
      e = G.enemies[i];
      e.age += dt;
      e.hitT = Math.max(0, e.hitT - dt);
      if (e.kb !== 0) {
        e.nx = clamp(e.nx + e.kb * dt, 0.1, 0.9);
        e.kb *= Math.pow(0.02, dt);
        if (Math.abs(e.kb) < 0.005) e.kb = 0;
      }
      if (e.stun > 0) { e.stun -= dt; continue; }
      e.atkCd = Math.max(0, e.atkCd - dt);
      if (e.flying) {
        // 타이탄 드론: 상공을 활공하며 번개탄 발사
        e.nx += e.vx * dt * 0.9;
        if (e.nx < 0.14) { e.nx = 0.14; e.vx = Math.abs(e.vx); }
        if (e.nx > 0.86) { e.nx = 0.86; e.vx = -Math.abs(e.vx); }
        e.dir = e.vx < 0 ? -1 : 1;
        e.ny = e.lineY + Math.sin(e.age * 2.1 + e.phase) * 0.018;
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = (e.def.fireCd || 2.4) * (0.85 + this.rng() * 0.3);
          G.shots.push({
            id: G.nextId++, type: 'enemyBolt', nx: e.nx, ny: e.ny + 0.02,
            tx: clamp(G.hand.nx, 0.15, 0.85), ty: CFG.GROUND_Y - 0.1,
            t: 0, dur: e.def.shotDur || 0.95, dmg: e.dmg
          });
          this.emit('enemyShoot', { type: e.type });
        }
      } else {
        e.nx += e.vx * dt;
        if (e.nx < 0.14) { e.nx = 0.14; e.vx = Math.abs(e.vx); }
        if (e.nx > 0.86) { e.nx = 0.86; e.vx = -Math.abs(e.vx); }
        e.dir = e.vx < 0 ? -1 : 1;
        if (e.ny < e.lineY) e.ny += e.adv * dt;
        else e.ny = e.lineY + Math.sin(e.age * 2.2 + e.phase) * 0.007;
        if (e.ny >= e.lineY - 0.012 && e.atkCd <= 0) {
          e.atkCd = e.boss ? 2.4 : 2.2;
          this.emit('enemyAttack', { type: e.type });
          this.addFxSlash(clamp(e.nx + e.dir * 0.05, 0.05, 0.95), e.ny + 0.01, e.dir);
          if (G.alt < CFG.AIR_DODGE) this.hurt(e.dmg, e.type);
          else this.emit('dodged', { type: e.type });
          e.ny -= 0.03; e.stun = 0.25;
        }
      }
    }
  };
  P.updateShots = function (dt) {
    var G = this.G;
    for (var i = G.shots.length - 1; i >= 0; i--) {
      var s = G.shots[i];
      s.t += dt;
      var k = Math.min(1, s.t / s.dur);
      s.nx = lerp(s.fromNx !== undefined ? s.fromNx : s.nx, s.tx, k);
      s.ny = lerp(s.fromNy !== undefined ? s.fromNy : s.ny, s.ty, k);
      if (s.fromNx === undefined) { /* 첫 프레임 기준점 고정 */ }
      if (k >= 1) {
        G.shots.splice(i, 1);
        this.addFxRing(s.tx, s.ty, 0.01, 0.1, 0.28, 'rgba(255,140,110,', 2.5);
        this.addFxBurst(s.tx, s.ty, 6, '#ff9c7a');
        if (G.alt < CFG.AIR_DODGE) this.hurt(s.dmg || 9, 'drone');
        else this.emit('dodged', { type: 'drone' });
      }
    }
  };
  // 적 사격 발사체 기준점 고정 (스폰 직후 1회)
  P.fixShots = function () {
    var G = this.G;
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i];
      if (s.fromNx === undefined) { s.fromNx = s.nx; s.fromNy = s.ny; }
    }
  };

  /* ── 데미지 / 격파 / 점수 ─────────────────────────────── */
  P.damageEnemy = function (e, dmg, src) {
    var G = this.G;
    if (!e || e.dead) return false;
    e.hp -= dmg; e.hitT = 0.22;
    if (src !== 'slam' && src !== 'ult') e.stun = Math.max(e.stun || 0, src === 'throw' ? 0.3 : 0.16);
    G.combo++; G.comboT = CFG.COMBO_T;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    var mult = 1 + Math.min(1.5, G.combo * 0.04);
    this.addScore(Math.round(dmg * 0.8 * mult));
    G.dmgLog.push({ t: G.t, src: src, dmg: dmg, type: e.type });
    if (G.dmgLog.length > 260) G.dmgLog.shift();
    this.emit('hit', { type: e.type, src: src, dmg: dmg, combo: G.combo });
    this.addFxFloat(e.nx, e.ny - 0.09, '-' + dmg + (G.combo >= 3 ? ' x' + G.combo : ''), src === 'ult' ? '#fff2b8' : (src === 'slam' ? '#bfeeff' : (src === 'throw' ? '#ffe2a0' : '#a8ecff')));
    var killed = e.hp <= 0;
    if (killed) this.killEnemy(e);
    // 궁극기 게이지 충전: 액티브 공격(summon/beam/throw/slam) 적중·격파에만 (ult 제외)
    if (src !== 'ult') this.gainUlt(src, killed);
    return true;
  };
  P.killEnemy = function (e) {
    var G = this.G;
    if (e.dead) return;
    e.dead = true; e.hp = 0;
    G.kills++;
    var def = e.def || ENEMIES.runner;
    this.addScore((def.score || 100) + G.wave * 20);
    this.addFxBurst(e.nx, e.ny, e.boss ? 34 : 16, e.boss ? '#d59aff' : '#9fe8ff');
    this.addFxRing(e.nx, e.ny, 0.02, e.boss ? 0.3 : 0.18, 0.5, 'rgba(180,235,255,', e.boss ? 6 : 4);
    G.shake = Math.max(G.shake, e.boss ? 0.6 : 0.3);
    this.emit('enemyDown', { type: e.type, name: e.name, boss: e.boss });
    for (var i = G.enemies.length - 1; i >= 0; i--) if (G.enemies[i] === e) G.enemies.splice(i, 1);
    if (G.kills % CFG.WAVE_KILLS === 0) {
      G.wave++;
      this.addScore(150);
      G.hp = Math.min(CFG.HP_MAX, G.hp + 8);
      this.emit('wave', { wave: G.wave });
      if (G.wave % CFG.BOSS_EVERY === 0) {
        G.enemies.length = 0;
        this.spawnEnemy('boss', { nx: 0.5, ny: 0.30 });
      }
    }
  };
  P.addScore = function (v) { if (v > 0) this.G.score += v; };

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
    var G = this.G, r = G.records;
    if (G.over) return;
    G.over = true; G.hp = 0; G.flying = false;
    r.bestScore = Math.max(r.bestScore, G.score);
    r.bestWave = Math.max(r.bestWave, G.wave);
    r.bestCombo = Math.max(r.bestCombo, G.bestCombo);
    r.totalKills = (r.totalKills || 0) + G.kills;
    this.saveRecords();
    this.emit('gameOver', { score: G.score, wave: G.wave, kills: G.kills, bestCombo: G.bestCombo });
  };

  /* ── 공유 문구 ─────────────────────────────────────────── */
  P.buildShareText = function () {
    var G = this.G;
    return '⚡ 미디어파이프 썬더 해머 AR ⚡\n' +
      '점수 ' + G.score + '점 · 웨이브 ' + G.wave + ' · 격파 ' + G.kills + ' · 최고 콤보 ' + G.bestCombo + '!\n' +
      '🤏 레고손으로 썬더 해머를 부르고 ✊ 잡고 👉 번개! 🚀 날아서 ⚡ 내려찍기 충격파! 💥 궁극기 천둥 심판!';
  };

  /* ── 현재 손 제스처 상태 뱃지 ────────────────────────────── */
  P.getStateBadge = function () {
    var G = this.G, hm = G.hammer;
    var air = G.alt >= CFG.AIR_MIN || G.flying;
    var phase = 'lego', text = '🤏 레고손 → ✊ 잡기 → 👉 번개';
    if (hm.state === 'summoning') {
      phase = (hm.t >= hm.dur) ? 'grab' : 'lego';
      text = '🤏 레고손 소환! → ✊ 잡기!';
    } else if (hm.state === 'flying') {
      phase = 'thrust'; text = '💨 던진 해머 비행 중!';
    } else if (hm.state === 'held') {
      if (air) { phase = 'slam'; text = '🚀 공중! → ⚡ 내려찍기 충격파!'; }
      else { phase = 'thrust'; text = '✊ 장착! → 👉 번개 / 💨 던지기'; }
    } else if (hm.state === 'planted') {
      phase = 'lego'; text = '망치 꽂힘(데미지 0) → 🤏 레고손 재소환';
    } else if (air) {
      phase = 'fly'; text = '🚀 공중 부양! → ⚡ 내려찍기';
    } else {
      phase = 'lego'; text = '🤏 레고손 → ✊ 잡기 → 👉 번개';
    }
    if (G.slamPending) { phase = 'slam'; text = '⚡ 내려찍는 중…!'; }
    return { phase: phase, air: air, hammer: hm.state, text: text };
  };

  /* ── FX ────────────────────────────────────────────────── */
  P.addFx = function (f) { this.G.fx.push(f); if (this.G.fx.length > 140) this.G.fx.shift(); };
  P.addFxRing = function (nx, ny, r0, r1, life, color, width, delay) { this.addFx({ type: 'ring', nx: nx, ny: ny, r0: r0, r1: r1, life: life, t: 0, color: color || 'rgba(160,232,255,', width: width || 3, delay: delay || 0 }); };
  P.addFxFloat = function (nx, ny, text, color) { this.addFx({ type: 'float', nx: nx, ny: ny, text: text, color: color || '#fff', life: 0.9, t: 0 }); };
  P.addFxBolt = function (nx, ny, nx2, ny2, life, width) { this.addFx({ type: 'bolt', nx: nx, ny: ny, nx2: nx2, ny2: ny2, life: life, t: 0, width: width || 2 }); };
  P.addFxSlash = function (nx, ny, dir) { this.addFx({ type: 'slash', nx: nx, ny: ny, dir: dir || 1, life: 0.24, t: 0 }); };
  P.addFxBurst = function (nx, ny, n, color) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * 6.283, sp = 0.12 + this.rng() * 0.4;
      this.addFx({ type: 'spark', nx: nx, ny: ny, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 0.1, life: 0.32 + this.rng() * 0.42, t: 0, color: color || '#ffe0a0', size: 1.6 + this.rng() * 2.6 });
    }
  };
  P.updateFx = function (dt) {
    var G = this.G;
    for (var i = G.fx.length - 1; i >= 0; i--) {
      var f = G.fx[i];
      f.t += dt;
      if (f.t >= f.life + (f.delay || 0)) { G.fx.splice(i, 1); continue; }
      if (f.type === 'spark') {
        f.nx += f.vx * dt; f.ny += f.vy * dt; f.vy += 0.6 * dt;
      }
    }
    for (var c = G.cracks.length - 1; c >= 0; c--) {
      G.cracks[c].age += dt;
      if (G.cracks[c].age > 6.5) G.cracks.splice(c, 1);
    }
    for (var s = G.shockwaves.length - 1; s >= 0; s--) {
      G.shockwaves[s].t += dt;
      if (G.shockwaves[s].t >= G.shockwaves[s].life + (G.shockwaves[s].delay || 0)) G.shockwaves.splice(s, 1);
    }
  };

  /* ── 메인 업데이트 ─────────────────────────────────────── */
  P.update = function (dt) {
    var G = this.G;
    dt = Math.max(0, Math.min(0.05, dt || 0));
    G.t += dt;
    // 궁극기 히트스톱: 발동 직후 잠깐 세계가 멈춘다(연출은 계속 진행)
    var frozen = false;
    if (G.hitstop > 0) { G.hitstop = Math.max(0, G.hitstop - dt); frozen = true; }
    // AR 배경 크로스페이드
    if (G.arBackdrop !== G.camMode) {
      var sp = dt * 3.4;
      G.arBackdrop = G.camMode > G.arBackdrop ? Math.min(G.camMode, G.arBackdrop + sp) : Math.max(G.camMode, G.arBackdrop - sp);
    }
    G.flash = Math.max(0, G.flash - dt * 2.3);
    G.shake = Math.max(0, G.shake - dt * 1.9);
    G.hurtT = Math.max(0, G.hurtT - dt);
    G.beamCd = Math.max(0, G.beamCd - dt);
    G.poseLegoT = Math.max(0, G.poseLegoT - dt);
    G.poseThrustT = Math.max(0, G.poseThrustT - dt);
    G.poseThrowT = Math.max(0, G.poseThrowT - dt);
    G.poseSlamT = Math.max(0, G.poseSlamT - dt);
    if (G.beam) { G.beam.t -= dt; if (G.beam.t <= 0) G.beam = null; }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { if (G.combo > 0) this.emit('comboEnd', { combo: G.combo }); G.combo = 0; } }

    this.updateHand(dt);

    // 비행 고도
    var targetAlt = G.flying ? 1 : 0;
    if (G.alt !== targetAlt) {
      var rate = G.flying ? CFG.FLY_RISE : CFG.FLY_FALL;
      var da = rate * dt;
      G.alt = G.alt < targetAlt ? Math.min(targetAlt, G.alt + da) : Math.max(targetAlt, G.alt - da);
    }
    if (G.alt > 0.02) {
      G.flyT += dt; G.auraT -= dt;
      if (G.auraT <= 0 && G.started && !G.over) {
        G.auraT = 0.09;
        this.addFx({ type: 'spark', nx: G.hand.nx + (this.rng() - 0.5) * 0.16, ny: G.hand.ny - 0.05 + (this.rng() - 0.5) * 0.12, vx: (this.rng() - 0.5) * 0.08, vy: -0.12 - this.rng() * 0.12, life: 0.32, t: 0, color: '#9fe8ff', size: 1.5 + this.rng() * 1.8 });
      }
    } else G.flyT = 0;

    if (G.started && !G.over && !frozen) {
      G.runT += dt;
      this.updateSpawn(dt);
      this.updateEnemies(dt);
      this.fixShots();
      this.updateShots(dt);
      if (G.t - G.lastHurt > 6) G.hp = Math.min(CFG.HP_MAX, G.hp + 2.5 * dt);
    }
    if (!frozen) {
      this.updateHammer(dt);
      this.updateSlam(dt);
    }
    this.updateUltimate(dt);
    this.updateFx(dt);
  };

  MPTH.Game = Game;
  MPTH.CFG = CFG;
  MPTH.ENEMIES = ENEMIES;
})(typeof window !== 'undefined' ? window : globalThis);
