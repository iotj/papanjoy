/* ============================================================================
   썬더 해머 AR — 게임 엔진 v4 (순수 로직, DOM 의존 0)
   ── v4: 🥊 더 어렵게 + 🐻 브롤스타즈식 느린 궁극기 충전 + 🌀 사방 포위 ──────────────
     · 악당 체력·공격력·이동 속도·스폰 주기 상향 + 웨이브 스케일 강화(HP +16%/웨이브·공격 +6%·속도 +5%)
       (쉐도우 러너 58HP · 아머 브루트 130HP · 타이탄 드론 78HP · 쉐도우 타이탄 400HP → 웨이브 3 보스 528HP)
     · 적 더 많게: 웨이브당 8격파 · 동시 적 상한 4+웨이브/2 (최대 10명, 기존 3·최대 5) · 스폰 간격 2.2-0.16×wave(최소 0.7초)
     · 사방으로 적이 있게: 화면 가장자리 7방향(top·upperLeft·upperRight·left·right·lowerLeft·lowerRight)에서
       번가아 스폰 → 플레이어(손) 중심 원형 링으로 접근하며 맴돌고 공격. 생성 순간 가장자리에 위협 표시(G.threats).
     · 피 충전 속도 낮게: 무피격 12초 뒤 0.5/s 회복(기존 6초 뒤 2.5/s) · 웨이브 클리어 +3 HP(기존 +8).
       플레이어 무적 0.55초(기존 0.7) · 적 근접 공격 주기 1.65초(보스 1.9초, 기존 2.2·2.4) — 방치하면 금방 쓰러진다!
     · 궁극기 「천둥 심판」 충전을 대폭 낮춤: 적중 1회당 +3~4 (기존 +12~14), 콤보 보너스 최대 +1, 격파 +2
       → 빔/던지기 연속 26회, 내려찍기/저장 발사 연속 21회면 100% (Brawl-Stars식 느린 궁극기!)
     · 100% 완충 시 발동 효과는 그대로: 화면 전체 180 대미지 + 1.2초 기절 + 번개 기둥 6줄 이상!
     · 정지 상태(held·planted·호버·공중 정지)와 하늘 번개 저장은 여전히 데미지 0 · 궁극기 충전 0.
     · 그래픽(v4): 모션 블러 샘플(w.smear) · 빔 잔광(G.beamGlows) · 파티클 상한(CFG.MAX_FX) ·
       파편(shard)·전기 아크(arc)·먼지(dust) 파티클 · 위협 표시(G.threats) 데이터.
   ── 양손 쌍수(DUAL-WIELD) v3 ───────────────────────────────────────────────
     · 오른손(right) = 썬더 해머(Thunder Hammer)   · 왼손(left) = 스톰 액스(Storm Axe)
     · AR 카메라에서 두 손을 동시에 추적(HandLandmarker numHands: 2), 실제 손만 보이고
       가짜 손은 숨긴다(G.fakeHandHidden). 손이 보이면 그 손의 무기가 자동으로 손에 장착(held).
     · 한 손만 보이면 그 손의 무기만, 두 손이 보이면 두 무기가 동시에 — 각 손이
       독립적으로 번개 저장 / 발사 / 회전 비행 / 내려찍기(둘 다 함께 내려찍으면 쌍둥이 충격파!)
     · 오프라인(미니앱)은 G.slot('right'|'left'|'both') 으로 오른손 해머 · 왼손 액스 · 쌍수 동시 선택.
   ── 기존(단일 손) 조작 6종 + v3 동작 ──────────────────────────────────────
     🤏 레고손(lego_hand) → 무기 소환 (번개 꼬리로 손으로 날아옴, summoning)
     ✊ 잡기(grab)        → 날아오는/가까운 무기를 손에서 멈춰 장착 (held)
     👉 앞으로 내밀기(thrust) → 저장된 번개가 있으면 발사(비례 대미지), 없으면 번개 빔
     💨 던지기(throw)     → 무기가 회전하며 날아가 적 타격 후 땅에 꽂힘 (planted)
     🚀 점프/비행(jump_fly) → 하늘로 날아오름 (alt 0→1)
     ⚡ 내려찍기(slam)     → 공중에서 급강하 → 거대 원형 충격파 폭발
     ⚡ 번개 저장(charge)  → 손을 위로(또는 저장 버튼 홀드) → 하늘 번개를 무기 머리로 흡수
     🔥 발사(fire)        → 저장량(0..100)에 비례한 번개 폭발 (최대 120 대미지 + 큰 넉백)
     🌀 회전 비행(spin_fly) → 무기를 원을 그리며 흔들면 하늘로 비행 → ⚡ 급강하 충격파
   ── ⚠ 핵심 규칙 ─────────────────────────────────────────────────────────
     무기가 "가만히" 있을 때(held 정지 / planted / 공중 정지 / 소환 후 호버)는 적과 겹쳐도
     데미지 0 · 궁극기 충전 0. 하늘 번개 저장(흡수)은 storedCharge 만 채우고 적 데미지 0 ·
     궁극기 게이지 0. 오직 액티브 공격(소환 비행 / 던져 날아가는 중 / 번개 빔 / 저장 번개
     발사 / 충격파)만 damageEnemy 를 호출한다.
   ── 좌표는 정규화(0..1) — 화면 크기가 바뀌어도 배치가 유지된다. ────────────
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};

  var CFG = {
    HP_MAX: 100,
    // 해머 / 액스 공통
    SUMMON_T: 0.65, SUMMON_DMG: 30, SUMMON_CATCH: 0.05,
    THROW_DMG: 42, THROW_HIT_R: 0.085, THROW_MAX_T: 1.2, THROW_ARC: 0.05,
    BEAM_DMG: 26, BEAM_T: 0.3, BEAM_CD: 0.45, BEAM_LEN: 1.15, BEAM_HALF_W: 0.05, BEAM_HIT_R: 0.065,
    COLLIDE_R: 0.06,
    // 비행 · 내려찍기
    FLY_RISE: 1.15, FLY_FALL: 1.5, AIR_MIN: 0.3, AIR_DODGE: 0.5,
    GROUND_Y: 0.66, SLAM_RADIUS: 0.34, SLAM_DMG: 68, SLAM_DIVE_T: 0.1, SLAM_CD: 0.75,
    SLAM_KNOCK: 0.22, SLAM_STUN: 0.55,
    // 웨이브 (v4: 웨이브가 오를수록 체력·공격력·이동 속도가 가파르게 상승 · 웨이브당 8격파)
    WAVE_KILLS: 8, BOSS_EVERY: 3,
    WAVE_HP_MULT: 0.16, WAVE_DMG_MULT: 0.06, WAVE_SPD_MULT: 0.05,
    // v4: 스폰 주기 — 기존 (3.4 - 0.2×wave, 최소 1.25) → (2.2 - 0.16×wave, 최소 0.7)
    SPAWN_BASE: 2.2, SPAWN_WAVE_STEP: 0.16, SPAWN_MIN: 0.7, SPAWN_FIRST: 0.35,
    // v4: 동시 적 상한 — 기본 4 + 웨이브/2, 최대 10 (기존 기본 3 · 최대 5)
    ENEMY_CAP_BASE: 4, MAX_ENEMIES: 10,
    // v4: 적 근접 공격 주기 (기존 2.2초 · 보스 2.4초 → 1.65초 · 보스 1.9초)
    ATK_CD: 1.65, BOSS_ATK_CD: 1.9,
    // v4: 플레이어 — 무적 0.55초(기존 0.7) · 낮은 체력 충전: 12초 무피격 뒤 0.5/s 회복(기존 6초 뒤 2.5/s) · 웨이브 클리어 +3 HP(기존 +8)
    HURT_INVULN: 0.55, REGEN_DELAY: 12.0, REGEN_RATE: 0.5, WAVE_HEAL: 3,
    COMBO_T: 2.6,
    // v4: 360° 사방 포위 — 화면 가장자리 7방향 스폰 구역(위·좌상·우상·좌·우·좌하·우하)
    SPAWN_ZONES: [
      { id: 'top', nx: 0.50, ny: 0.245 },
      { id: 'upperLeft', nx: 0.14, ny: 0.285 },
      { id: 'upperRight', nx: 0.86, ny: 0.285 },
      { id: 'left', nx: 0.10, ny: 0.47 },
      { id: 'right', nx: 0.90, ny: 0.47 },
      { id: 'lowerLeft', nx: 0.14, ny: 0.675 },
      { id: 'lowerRight', nx: 0.86, ny: 0.675 }
    ],
    ATK_RING: 0.115, BOSS_RING: 0.15, DRONE_RING: 0.25,
    ENEMY_X_MIN: 0.06, ENEMY_X_MAX: 0.94, ENEMY_Y_MIN: 0.12, ENEMY_Y_MAX: 0.80,
    THREAT_T: 1.5, MAX_THREATS: 8,
    // v4: 그래픽 — 모션 블러 샘플 수 · 빔 잔광 수명 · 파티클 상한(Android 경량)
    SMEAR_SAMPLES: 4, BEAM_GLOW_T: 0.34, BEAM_GLOW_MAX: 8, MAX_FX: 150,
    // v4: 🎤 음성 무기 소환 — 레고손(소환 대기) 상태 유지 시간(초)과 소환 명령어
    LEGO_READY_T: 5.0,
    // 궁극기 「천둥 심판」 — v4: 브롤스타즈식 느린 충전(0~100)
    //   적중 1회당 +3~4 (기존 +12~14), 콤보 보너스 최대 +1 (기존 +8), 격파 +2 (기존 +8)
    ULT_MAX: 100, ULT_DMG: 180, ULT_STUN: 1.2, ULT_KNOCK: 0.26,
    ULT_GAIN: { summon: 3, beam: 3, throw: 3, slam: 4, fire: 4 },
    ULT_COMBO_BONUS: 1, ULT_KILL_BONUS: 2,
    ULT_MIN_PILLARS: 6, ULT_CAST_T: 1.55, ULT_BLAST_T: 0.42, ULT_HITSTOP: 0.12,
    ULT_SCORE_BONUS: 400, ULT_SCORE_PER_HIT: 60,
    // ── v3: 실측 손맞춤 비율 (README.md 출처 참고) ──
    //   손바닥 폭 ≈ 0.80 × (손목[0]→중지MCP[9] 길이)
    //   썬더 해머: 머리 폭 ≈ 2.2 × 손바닥 폭 / 전체 길이 ≈ 4.5 × 손바닥 폭
    //     art.drawHammer 도형: 머리 폭 58, 전체 길이(머리끝 -56 ~ 버트 +62) 118 → 58/118 = 0.491 ≈ 2.2/4.5
    //   스톰 액스: 머리(초승달 칼날+가시 망치판) 폭 ≈ 2.4 × 손바닥 폭 / 전체 길이 ≈ 5.0 × 손바닥 폭
    //     art.drawStormAxe 도형: 머리 폭 67, 전체 길이(칼날끝 -74 ~ 버트 +66) 140 → 67/140 = 0.479 ≈ 2.4/5.0
    //   → 액스가 해머보다 손바닥 폭 기준 0.5배 더 길다(자루가 더 길다).
    PALM_WIDTH_RATIO: 0.80,
    HAMMER_FIT: {
      TYPE: 'hammer', PALM_WIDTH_RATIO: 0.80, HEAD_W_RATIO: 2.2, LENGTH_RATIO: 4.5,
      NATIVE_LEN: 118, NATIVE_HEAD_W: 58, GRIP_Y: 7, TOP_EXT: 63, BOT_EXT: 55, LEFT_EXT: 29, RIGHT_EXT: 29,
      DEFAULT_SCALE_FRAC: 0.00122, MIN_SCALE_FRAC: 0.00105, MAX_LEN_FRAC: 0.44
    },
    AXE_FIT: {
      TYPE: 'axe', PALM_WIDTH_RATIO: 0.80, HEAD_W_RATIO: 2.4, LENGTH_RATIO: 5.0,
      NATIVE_LEN: 140, NATIVE_HEAD_W: 67, GRIP_Y: 7, TOP_EXT: 81, BOT_EXT: 59, LEFT_EXT: 36, RIGHT_EXT: 32,
      DEFAULT_SCALE_FRAC: 0.00108, MIN_SCALE_FRAC: 0.00095, MAX_LEN_FRAC: 0.50
    },
    // ── v3: ⚡ 하늘 번개 저장 → 충전 → 발사 ──
    CHARGE_MAX: 100, CHARGE_RATE: 62, CHARGE_ZONE_Y: 0.36, CHARGE_ZONE_HYST: 0.04,
    CHARGE_BOLT_T: 0.12,
    FIRE_BASE_DMG: 22, FIRE_BONUS_DMG: 98, FIRE_KNOCK: 0.24, FIRE_KNOCK_BASE: 0.04,
    FIRE_T: 0.44, FIRE_CD: 0.5, FIRE_LEN: 1.05, FIRE_LEN_BONUS: 0.55,
    FIRE_HALF_W: 0.05,
    // ── v3: 🌀 회전 비행 → 하늘 → ⚡ 급강하 내려찍기 ──
    SPIN_WINDOW: 0.8, SPIN_ANGLE: 4.19, SPIN_MIN_R: 0.03, SPIN_MAX_R: 0.42,
    SPIN_MIN_SAMPLES: 6, SPIN_CD: 1.0, SPIN_TELEPORT: 0.28, SPIN_BURST_T: 0.7,
    SPIN_MAX_CV: 0.33, SPIN_MIN_NET: 0.85,
    SLAM_DOWN_VEL: 2.2,
    // v4: 망치 머리(손끝)가 위쪽 0° 기준 120° 이상 아래를 향하면(손을 뒤집으면) 내려찍기!
    SLAM_TILT_ANGLE: 2.1,
    // ── v3: 🤝 쌍수 동시 내려찍기 보너스 ──
    DUAL_SLAM_WINDOW: 0.3, DUAL_SLAM_RADIUS: 0.42, DUAL_SLAM_SCORE: 150
  };

  // 악당 — 모두 이 게임만의 오리지널 이름
  // v4: 악당 전면 상향 (v3 → v4)
  //   러너 44HP·8dmg·0.075 → 58HP·11dmg·0.092 / 브루트 95·12·0.042 → 130·16·0.054
  //   드론 62·9·0.090·2.4s → 78·12·0.112·1.85s / 보스 320·16·0.038 → 400·22·0.048
  var ENEMIES = {
    runner: { type: 'runner', name: '쉐도우 러너',  icon: '🗡️', hp: 58,  dmg: 11, speed: 0.092, adv: 0.066, lineY: 0.600, scale: 0.00100, art: 'aegis', rad: 0.055, flying: false, score: 100 },
    brute:  { type: 'brute',  name: '아머 브루트',  icon: '🤖', hp: 130, dmg: 16, speed: 0.054, adv: 0.042, lineY: 0.570, scale: 0.00122, art: 'mech',  rad: 0.070, flying: false, score: 180 },
    drone:  { type: 'drone',  name: '타이탄 드론',  icon: '🛸', hp: 78,  dmg: 12, speed: 0.112, adv: 0.09,  lineY: 0.300, scale: 0.00092, art: 'mech',  rad: 0.055, flying: true,  score: 220, fireCd: 1.85, shotDur: 0.85 },
    boss:   { type: 'boss',   name: '쉐도우 타이탄', icon: '👑', hp: 400, dmg: 22, speed: 0.048, adv: 0.030, lineY: 0.520, scale: 0.00125, art: 'titan', rad: 0.090, flying: false, boss: true, score: 600 }
  };

  function makeWeapon(type, side) {
    var isAxe = type === 'axe';
    return {
      type: type, side: side, name: isAxe ? '스톰 액스' : '썬더 해머',
      state: 'hidden', nx: 0.5, ny: 0.34, t: 0,
      fromNx: 0, fromNy: 0, tx: 0.5, ty: 0.34, targetId: null,
      dur: 0.4, angle: isAxe ? -0.28 : 0.32, spin: 0, plantedAge: 0, arrived: false,
      trail: [], hitSet: {},
      // v3: 번개 저장 · 발사 · 회전 비행 (무기별 독립)
      storedCharge: 0, charging: false, chargeFxT: 0, chargeFullSent: false,
      fireCd: 0, poseFireT: 0, beamCd: 0,
      spinHist: [], spinCd: 0, spinAngle: 0, spinRadius: 0, spinDir: 1, spinFlyT: 0,
      slamCd: 0, slamPending: null, poseSlamT: 0,
      holdAngle: undefined, fit: null,
      // v4: 모션 블러용 최근 자세 샘플(링 버퍼)
      smear: [], smearT: 0,
      // v4: 🎤 음성 소환 — voice=음성으로 불러낸 무기 · handSide=어느 손에 배정됐는지(null=기본 손)
      voice: false, handSide: null
    };
  }
  function makeCamHand() {
    return { active: false, nx: 0.5, ny: 0.64, gesture: '', mirrored: false, stamp: -9, hands: 1, palm: 0, tilt: null };
  }
  function makeHandSide() {
    return { nx: 0.5, ny: 0.64, tx: 0.5, ty: 0.64, gesture: 'open', active: true, palm: 0, tilt: null };
  }

  function makeState() {
    var hammer = makeWeapon('hammer', 'right');
    var axe = makeWeapon('axe', 'left');
    return {
      W: 390, H: 844,
      started: false, over: false,
      t: 0, runT: 0,
      hp: CFG.HP_MAX, hurtT: 0, lastHurt: -99,
      score: 0, kills: 0, wave: 1, combo: 0, comboT: 0, bestCombo: 0,
      enemies: [], shots: [], fx: [], events: [], cracks: [],
      // v4: 가장자리 위협 표시(사방 스폰 예고) · 빔 잔광(모션 블러)
      threats: [], beamGlows: [],
      camMode: 0, arBackdrop: 0,
      // 비행(공중) — 양손 공용 고도
      flying: false, alt: 0, flyT: 0, auraT: 0,
      // 무기 2종: 오른손 썬더 해머 / 왼손 스톰 액스
      hammer: hammer, axe: axe, weapons: [hammer, axe],
      // 번개 빔 (액티브 공격) — 동시 발사 지원
      beams: [], beam: null, beamCd: 0,
      // 내려찍기 (해머는 기존 필드 G.slamPending/G.slamCd 유지, 액스는 axe.slamPending/axe.slamCd)
      slamPending: null, slamCd: 0,
      shockwaves: [],
      // 궁극기 「천둥 심판」
      ult: 0, ultCast: null, ultCount: 0, hitstop: 0,
      // 손 2개: G.hand = 오른손(겸 오프라인 가상 손), G.handL = 왼손
      hand: makeHandSide(), handL: makeHandSide(),
      camHand: makeCamHand(), camHandL: makeCamHand(),
      handDetected: false, handDetectedL: false,
      fakeHandHidden: false,
      // 오프라인 손 선택: 'right'(오른손 해머) | 'left'(왼손 액스) | 'both'(쌍수 동시!)
      slot: 'right', chargeHold: false,
      // v4: 레고손 소환 대기 남은 시간(초) — 이 동안 음성 "스톰"/"묠" 으로 무기를 불러낸다
      legoReadyT: 0,
      dualSlamT: 0, dualSlamCount: 0, _lastSlam: null, _chargeToastT: 0,
      handVy: 0, handVyL: 0, _prevHandY: undefined, _prevHandYL: undefined,
      poseLegoT: 0, poseThrustT: 0, poseThrowT: 0, poseSlamT: 0, poseFireT: 0,
      spawnT: 0.6, bossPending: false,
      flash: 0, shake: 0,
      records: { bestScore: 0, bestWave: 0, bestCombo: 0, totalKills: 0 },
      nextId: 1, _lastCamG: '',
      dmgLog: [],
      hammerFit: null, axeFit: null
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
    G.handL.tx = clamp(G.handL.tx, 0.06, 0.94); G.handL.ty = clamp(G.handL.ty, 0.2, 0.82);
    return G;
  };

  P.emit = function (type, data) { this.G.events.push({ type: type, data: data || null }); };
  P.drainFx = function () { var e = this.G.events; this.G.events = []; return e; };

  /* ── 시작 / 리셋 ───────────────────────────────────────── */
  P.reset = function () {
    var G = this.G, rec = G.records;
    var camMode = G.camMode, arBackdrop = G.arBackdrop, W = G.W, H = G.H, slot = G.slot;
    var fresh = makeState();
    for (var k in fresh) G[k] = fresh[k];
    G.records = rec;
    G.camMode = camMode; G.arBackdrop = arBackdrop;
    G.W = W; G.H = H;
    G.slot = slot || 'right';
  };
  P.start = function () {
    var G = this.G;
    var w = G.W, h = G.H;
    this.reset();
    G.W = w; G.H = h;
    G.started = true; G.over = false;
    G.spawnT = CFG.SPAWN_FIRST;
    // v4: 시작부터 사방(좌상·우상·위)에서 3방향 포위
    this.spawnEnemy('runner', { zone: 'upperLeft' });
    this.spawnEnemy('runner', { zone: 'upperRight' });
    this.spawnEnemy('runner', { zone: 'top' });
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
    var isLeft = !!(h && h.hand === 'left');
    var CH = isLeft ? G.camHandL : G.camHand;
    if (!h || !h.active) {
      // 손이 안 보임: active 만 내리고 stamp 는 그대로 둔다(0.35초 유예 뒤 만료)
      CH.active = false; CH.gesture = '';
      return;
    }
    CH.active = true;
    CH.nx = clamp(+h.x || 0, 0, 1);
    CH.ny = clamp(+h.y || 0, 0, 1);
    CH.gesture = h.gesture || '';
    CH.mirrored = !!h.mirrored;
    CH.hands = h.hands || 1;
    // v3: MediaPipe 손바닥 실측값 — palm = wrist[0]→middle MCP[9] 길이(화면 높이 대비), tilt = 손 기울기(rad)
    CH.palm = (typeof h.palm === 'number' && isFinite(h.palm) && h.palm > 0) ? clamp(h.palm, 0, 1.5) : 0;
    CH.tilt = (typeof h.tilt === 'number' && isFinite(h.tilt)) ? h.tilt : null;
    CH.stamp = G.t;
  };
  P.setARBackdrop = function (v, instant) {
    var G = this.G;
    G.camMode = v ? 1 : 0;
    if (instant) G.arBackdrop = G.camMode;
  };
  P.weaponForSide = function (side) { return side === 'left' ? this.G.axe : this.G.hammer; };
  // v4: 무기가 어느 손에 속했는지 — 음성 소환으로 다른 손에 배정(handSide)될 수 있다 (왼손·오른손 무관!)
  P.weaponSide = function (w) {
    if (!w) return 'right';
    if (w.handSide === 'left' || w.handSide === 'right') return w.handSide;
    return w.type === 'axe' ? 'left' : 'right';
  };
  P.weaponHand = function (w) { return this.weaponSide(w) === 'left' ? this.G.handL : this.G.hand; };
  P.camHandOf = function (w) { return this.weaponSide(w) === 'left' ? this.G.camHandL : this.G.camHand; };
  // 사이드에 배정된 무기 목록 (기본: 왼손=스톰 액스 · 오른손=썬더 해머 / 음성 소환 시 바뀔 수 있음)
  P.sideWeapons = function (side) {
    var G = this.G, out = [];
    for (var i = 0; i < G.weapons.length; i++) if (this.weaponSide(G.weapons[i]) === side) out.push(G.weapons[i]);
    return out;
  };

  P._updateSide = function (side, dt, camMode) {
    var G = this.G;
    var isLeft = side === 'left';
    var H = isLeft ? G.handL : G.hand;
    var CH = isLeft ? G.camHandL : G.camHand;
    var camFresh = (G.t - CH.stamp) < 0.35 && (CH.stamp > -1 || CH.active);
    if (camMode) {
      if (camFresh) {
        H.nx = CH.nx; H.ny = CH.ny; H.tx = H.nx; H.ty = H.ny; H.active = true;
        H.palm = CH.palm || 0; H.tilt = (CH.tilt === null || CH.tilt === undefined) ? null : CH.tilt;
      } else {
        H.active = false; H.palm = 0; H.tilt = null;
      }
    } else {
      var k = 1 - Math.exp(-dt * 16);
      if (isLeft) { H.tx = G.hand.tx; H.ty = G.hand.ty; }
      H.nx += (H.tx - H.nx) * k; H.ny += (H.ty - H.ny) * k;
      H.active = true; H.palm = 0; H.tilt = null;
    }
    if (isLeft) G.handDetectedL = !!(camMode && H.active);
    else G.handDetected = !!(camMode && H.active);

    // ── AR 카메라: 손이 추적되면 그 손에 배정된 무기는 손에 자동 장착(held) — 실제 손만 보인다 ──
    var ws = this.sideWeapons(side);
    var w = this.weaponForSide(side);
    if (camMode) {
      for (var wi = 0; wi < ws.length; wi++) {
        var ww = ws[wi];
        if (H.active) {
          if (ww.state === 'hidden' || ww.state === 'summoning') {
            ww.state = 'held'; ww.arrived = true; ww.trail = []; ww.t = 0; ww.hitSet = {}; ww.targetId = null;
            ww.nx = H.nx; ww.ny = H.ny; ww.angle = ww.type === 'axe' ? -0.28 : 0.32;
            ww.holdAngle = undefined;
            this.emit('equip', { w: ww.type, side: side, name: ww.name });
          }
        } else {
          if (ww.state === 'held' || ww.state === 'summoning' || ww.state === 'planted') {
            ww.state = 'hidden'; ww.trail = []; ww.arrived = false; ww.t = 0;
            ww.voice = false;
            if (ww.handSide === side) ww.handSide = null;   // 손이 사라지면 기본 손으로 되돌림
          }
        }
      }
    }
    // 손 모양(시각용) — 이 손에 배정된 무기 기준
    if (ws.length) w = ws[0];
    var cg = camMode && camFresh ? CH.gesture : '';
    if (cg === 'lego' || cg === 'fist' || cg === 'point' || cg === 'open') H.gesture = cg;
    else if (w.state === 'summoning' || G.poseLegoT > 0) H.gesture = 'lego';
    else if (w.state === 'held' || w.state === 'flying') H.gesture = G.poseThrustT > 0 ? 'point' : 'fist';
    else if (G.poseThrustT > 0) H.gesture = 'point';
    else H.gesture = 'open';
  };

  P.updateHand = function (dt) {
    var G = this.G;
    var camera = G.arBackdrop > 0.5 || G.camMode === 1;
    this._updateSide('right', dt, camera);
    this._updateSide('left', dt, camera);
    // v4: 카메라 AR — 어느 손이든 레고손 제스처를 잡으면 '레고손 소환 대기' 상태를 연장한다
    if (camera) {
      var fr = (G.t - G.camHand.stamp) < 0.35 && G.camHand.gesture === 'lego';
      var fl = (G.t - G.camHandL.stamp) < 0.35 && G.camHandL.gesture === 'lego';
      if (fr || fl) G.legoReadyT = CFG.LEGO_READY_T;
    }
    // v3: 진짜 카메라 AR(또는 손 인식 추적) 중에는 가짜/카툰 손을 절대 그리지 않는다 → 실제 손만 보인다
    G.fakeHandHidden = (G.camMode === 1) || (G.arBackdrop > 0.5) || G.handDetected || G.handDetectedL;
  };

  /* ── 무기 선택 / 제스처 API ─────────────────────────────── */
  // 오프라인 손 선택: 'right' → 오른손 해머 · 'left' → 왼손 액스 · 'both' → 쌍수 동시!
  P.setSlot = function (slot) {
    var G = this.G;
    if (slot !== 'right' && slot !== 'left' && slot !== 'both') return false;
    G.slot = slot;
    this.emit('slot', { slot: slot });
    return true;
  };
  P.cycleSlot = function () {
    var s = this.G.slot;
    return this.setSlot(s === 'right' ? 'left' : (s === 'left' ? 'both' : 'right'));
  };
  P.slotLabel = function (slot) {
    slot = slot || this.G.slot;
    return slot === 'left' ? '왼손 액스' : (slot === 'both' ? '쌍수 동시!' : '오른손 해머');
  };
  P.handLabel = function (side) {
    return side === 'left' ? '왼손 스톰 액스' : '오른손 썬더 해머';
  };
  P.targetWeapons = function (hand) {
    var G = this.G;
    if (hand === 'left') return [G.axe];
    if (hand === 'right') return [G.hammer];
    if (G.camMode === 1) return [G.hammer, G.axe];
    var list;
    if (G.slot === 'left') list = [G.axe];
    else if (G.slot === 'both') list = [G.hammer, G.axe];
    else list = [G.hammer];
    // v4: 음성으로 불러낸 무기는 현재 슬롯(손 선택)과 상관없이 버튼/키보드로도 잡고 싸울 수 있다
    for (var i = 0; i < G.weapons.length; i++) {
      var w = G.weapons[i];
      if (w.voice && w.state !== 'hidden' && list.indexOf(w) < 0) list.push(w);
    }
    return list;
  };
  P.gesture = function (name, opt, hand) {
    var G = this.G;
    if (!G.started || G.over) return false;
    if (name === 'charge') return this.setChargeHold(true);
    if (name === 'ult' || name === 'ultimate') return this.doUltimate();
    if (name === 'jump_fly' || name === 'jump') return this.doJumpFly();
    // v4: 레고손(소환) 자세 → '레고손 소환 대기' 상태를 연장한다 (이 동안 음성 "스톰"/"묠" 으로 무기를 부름)
    if (name === 'lego_hand' || name === 'lego') G.legoReadyT = CFG.LEGO_READY_T;
    var list = this.targetWeapons(hand), any = false, i;
    for (i = 0; i < list.length; i++) {
      var w = list[i], r = false;
      switch (name) {
        case 'lego_hand': case 'lego': r = this.doLegoHand(w); break;
        case 'grab': case 'fist': r = this.doGrab(w); break;
        case 'thrust': case 'beam': r = this.doThrust(w, opt); break;
        case 'throw': r = this.doThrow(w, opt); break;
        case 'slam': r = this.doSlam(w); break;
        case 'fire': case '발사': r = this.doFire(w, opt); break;
        case 'spin_fly': case 'spin': case '회전비행': r = this.doSpinFly(w, 1); break;
        default: r = false;
      }
      if (r) any = true;
    }
    return any;
  };
  // v3: 오프라인 버튼(길게 누르기) · 키보드 C 로 번개 저장 홀드 on/off
  P.setChargeHold = function (on) {
    var G = this.G;
    G.chargeHold = !!on;
    return true;
  };

  /* ── v4: 🎤 음성 무기 소환 (왼손·오른손 상관없이, 레고손 상태에서) ──────────
     · "스톰" (또는 스톰!·스톰 액스·스톰…) → 스톰 액스(axe) 가 손으로 날아온다
     · "묠" (또는 묠!·몰·멸…) → 썬더 해머(hammer) 가 손으로 날아온다
     · 어느 손이든 레고손(소환 대기) 상태면 그 손으로 소환 — 카메라 AR 에서는 요청한 손에
       handSide 로 배정되어 그 손을 향해 날아가 자동 장착된다. 오프라인은 가상 손 하나를 쓴다.
     · 레고손 상태가 아니면 소환하지 않는다(voiceNoReady) — 아무 데서나 말해도 안 불러옴. */
  P.voiceParse = function (text) {
    var s = String(text || '').toLowerCase().replace(/[\s\.,!?~'"`·…\-_]+/g, '');
    if (!s) return null;
    if (s.indexOf('스톰') >= 0) return 'axe';           // 스톰 · 스톰! · 스톰 액스 … (스톰으로 시작하는 말)
    if (s.indexOf('묠') >= 0) return 'hammer';           // 묠 · 묠! … (묠이 들어간 말)
    if (/^(몰|멸)/.test(s) && !/^몰라/.test(s)) return 'hammer';   // 몰 · 멸 (fuzzy)
    return null;
  };
  // 이 손이 지금 '레고손(소환 대기)' 상태인가?
  P.isLegoReady = function (side) {
    var G = this.G;
    var H = side === 'left' ? G.handL : G.hand;
    if (!H.active) return false;
    if (G.camMode === 1) return H.gesture === 'lego' || G.legoReadyT > 0;
    return G.legoReadyT > 0;
  };
  P.legoReadySides = function () {
    var out = [];
    if (this.isLegoReady('left')) out.push('left');
    if (this.isLegoReady('right')) out.push('right');
    return out;
  };
  // kind: 'axe'("스톰") | 'hammer'("묠") — 소환 시작하면 true
  P.voiceSummon = function (kind) {
    var G = this.G;
    if (kind !== 'axe' && kind !== 'hammer') return false;
    if (!G.started || G.over) return false;
    var w = kind === 'axe' ? G.axe : G.hammer;
    var ready = this.legoReadySides();
    if (!ready.length) { this.emit('voiceNoReady', { w: kind }); return false; }
    // 어느 손이 레고손이든 OK: 요청 무기의 기본 손이 레고손이면 그 손, 아니면 첫 번째 레고손
    var defSide = w.type === 'axe' ? 'left' : 'right';
    var side = ready.indexOf(defSide) >= 0 ? defSide : ready[0];
    var curSide = this.weaponSide(w);
    if (G.camMode === 1) w.handSide = side;
    if (w.state === 'held') {
      if (G.camMode !== 1 || curSide === side) { this.emit('voiceAlready', { w: w.type, side: side }); return false; }
      // 다른 손(레고손)으로 재소환 — 지금 위치에서 그 손으로 날아간다
      w.state = 'summoning'; w.t = 0; w.arrived = false; w.trail = []; w.hitSet = {}; w.targetId = null;
      w.fromNx = w.nx; w.fromNy = w.ny; w.voice = true; w.holdAngle = undefined;
      G.poseLegoT = 0.4; G.legoReadyT = CFG.LEGO_READY_T;
      this.emit('voiceSummon', { w: w.type, side: side, recalled: true, name: w.name });
      return true;
    }
    if (w.state === 'summoning') { this.emit('voiceAlready', { w: w.type, side: side }); return false; }
    // hidden 또는 planted → 레고손 소환 (번개 꼬리로 손으로 날아온다)
    w.voice = true;
    G.poseLegoT = 0.4; G.legoReadyT = CFG.LEGO_READY_T;
    var ok = this.doLegoHand(w);
    if (ok) this.emit('voiceSummon', { w: w.type, side: side, recalled: false, name: w.name });
    return ok;
  };
  // 음성 인식 문장 → 명령 매칭 → 소환 (UI 가 인식 결과를 그대로 넘긴다)
  P.voiceCommand = function (text) {
    var kind = this.voiceParse(text);
    if (!kind) { this.emit('voiceIgnored', { text: String(text || '') }); return false; }
    return this.voiceSummon(kind);
  };

  /* ── v3: 실측 손맞춤 — 손바닥(wrist→middle MCP) 길이로 무기 크기 결정 ── */
  P.computeWeaponFit = function (w) {
    var G = this.G, H = G.H;
    var F = (w && w.type === 'axe') ? CFG.AXE_FIT : CFG.HAMMER_FIT;
    var hand = this.weaponHand(w);
    var camMode = G.camMode === 1;
    var palm = (camMode && hand && hand.palm > 0.03) ? hand.palm : 0;
    var fit;
    if (palm > 0) {
      var palmW = palm * CFG.PALM_WIDTH_RATIO;          // 손바닥 폭(화면 높이 대비)
      var wantLen = F.LENGTH_RATIO * palmW * H;         // 실제 비율 전체 길이(px)
      var clamped = false;
      var maxLen = F.MAX_LEN_FRAC * H;
      if (wantLen > maxLen) { wantLen = maxLen; clamped = true; }
      // 화면 위/아래/좌/우로 잘리지 않게 손 위치 기준 여유 공간만큼 제한
      var hy = clamp((hand.ny !== undefined ? hand.ny : 0.6), 0.02, 0.98) * H;
      var hx = clamp((hand.nx !== undefined ? hand.nx : 0.5), 0.02, 0.98) * G.W;
      var spaceUp = (hy - 6) / (F.TOP_EXT / F.NATIVE_LEN);
      var spaceDn = (H - hy - 6) / (F.BOT_EXT / F.NATIVE_LEN);
      var spaceL = (hx - 14) / (F.LEFT_EXT / F.NATIVE_LEN);
      var spaceR = (G.W - hx - 14) / (F.RIGHT_EXT / F.NATIVE_LEN);
      var minScale = F.MIN_SCALE_FRAC * H;
      var spaceLen = Math.max(F.NATIVE_LEN * minScale, Math.min(spaceUp, spaceDn, spaceL, spaceR));
      if (wantLen > spaceLen) { wantLen = spaceLen; clamped = true; }
      var sc = wantLen / F.NATIVE_LEN;
      if (sc < minScale) { sc = minScale; clamped = true; }
      fit = { fromPalm: true, scale: sc, lengthPx: sc * F.NATIVE_LEN, headPx: sc * F.NATIVE_HEAD_W, palmSpanPx: palm * H, clamped: clamped };
    } else {
      var sc2 = F.DEFAULT_SCALE_FRAC * H;
      fit = { fromPalm: false, scale: sc2, lengthPx: sc2 * F.NATIVE_LEN, headPx: sc2 * F.NATIVE_HEAD_W, palmSpanPx: 0, clamped: false };
    }
    return fit;
  };
  P.anchorAt = function (hand, angle, sc) {
    var G = this.G, gy = CFG.HAMMER_FIT.GRIP_Y;
    return {
      nx: hand.nx + Math.sin(angle) * gy * sc / G.W,
      ny: hand.ny - Math.cos(angle) * gy * sc / G.H
    };
  };
  // 무기 자루의 그립 중심(손바닥에 닿아야 하는 지점)의 화면 좌표
  P.weaponGrip = function (w) {
    var G = this.G;
    var F = (w.type === 'axe') ? CFG.AXE_FIT : CFG.HAMMER_FIT;
    var sc = (w.fit && w.fit.scale) || (F.DEFAULT_SCALE_FRAC * G.H);
    var a = w.angle || 0, gy = CFG.HAMMER_FIT.GRIP_Y;
    return { nx: w.nx - Math.sin(a) * gy * sc / G.W, ny: w.ny + Math.cos(a) * gy * sc / G.H };
  };
  P.hammerGrip = function () { return this.weaponGrip(this.G.hammer); };

  /* ── 🤏 레고손: 소환 ───────────────────────────────────── */
  P.doLegoHand = function (w) {
    var G = this.G, hm = w || G.hammer;
    if (hm.state === 'hidden' || hm.state === 'planted') {
      var hand = this.weaponHand(hm);
      var fromPlanted = hm.state === 'planted';
      hm.fromNx = fromPlanted ? hm.nx : (hand.nx > 0.5 ? -0.28 : 1.28);
      hm.fromNy = fromPlanted ? hm.ny : -0.2;
      hm.state = 'summoning'; hm.t = 0; hm.arrived = false;
      hm.nx = hm.fromNx; hm.ny = hm.fromNy;
      hm.trail = []; hm.hitSet = {}; hm.targetId = null;
      G.poseLegoT = 0.4;
      this.emit(fromPlanted ? 'recall' : 'summonStart', { fromPlanted: fromPlanted, w: hm.type });
      return true;
    }
    if (hm.state === 'held') { this.emit('alreadyHeld', { w: hm.type }); return false; }
    return false;
  };

  /* ── ✊ 잡기: 날아오는 무기를 손에서 멈춰 장착 ─────────── */
  P.doGrab = function (w) {
    var G = this.G, hm = w || G.hammer, hand = this.weaponHand(hm), hx = hand.nx, hy = hand.ny;
    if (hm.state === 'summoning' && hm.t >= CFG.SUMMON_CATCH) {
      hm.state = 'held'; hm.arrived = true; hm.trail = []; hm.t = 0;
      hm.nx = hx; hm.ny = hy - 0.01; hm.angle = hm.type === 'axe' ? -0.28 : 0.32;
      G.poseLegoT = 0; hm.holdAngle = undefined;
      this.emit('clang', { source: 'grab', w: hm.type });
      this.addFxRing(hm.nx, hm.ny - 0.02, 0.02, 0.17, 0.42, 'rgba(160,232,255,', 4.5);
      this.addFxRing(hm.nx, hm.ny - 0.02, 0.01, 0.1, 0.3, 'rgba(255,255,255,', 2);
      G.shake = Math.max(G.shake, 0.2);
      return true;
    }
    if (hm.state === 'held') { G.poseLegoT = 0; return true; }
    this.emit('grabMiss', { state: hm.state, w: hm.type });
    return false;
  };

  /* ── 👉 앞으로 내밀기: 저장된 번개가 있으면 발사, 없으면 일반 번개 빔 ── */
  P.doThrust = function (w, opt) {
    var G = this.G, hm = w || G.hammer;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'thrust', w: hm.type }); return false; }
    // v3: ⚡ 저장된 번개(hm.storedCharge > 0)가 있으면 저장 비례 "번개 폭발"을 쏜다
    if (hm.storedCharge > 0) return this.doFire(hm, opt);
    if (hm.beamCd > 0) return false;
    var hand = this.weaponHand(hm);
    var ox = hand.nx, oy = hand.ny - 0.02;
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
    hm.beamCd = CFG.BEAM_CD; G.poseThrustT = 0.35; G.poseLegoT = 0;
    if (hm === G.hammer) G.beamCd = CFG.BEAM_CD;
    var beam = { kind: 'beam', w: hm.type, t: CFG.BEAM_T, life: CFG.BEAM_T, nx: ox, ny: oy, dx: dx, dy: dy, len: CFG.BEAM_LEN, halfW: CFG.BEAM_HALF_W, width: 7.5, seed: Math.floor(this.rng() * 99999), hits: 0 };
    beam._inList = true;
    G.beams.push(beam); G.beam = beam;
    this.addBeamGlow(beam);   // v4: 번개 빔 잔광(모션 블러)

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
        this.damageEnemy(e, CFG.BEAM_DMG, 'beam', hm.type);
        hits++;
        this.addFxBurst(e.nx, e.ny, 8, '#9fe8ff');
        this.addFxRing(e.nx, e.ny, 0.02, 0.12, 0.3, 'rgba(160,232,255,', 3);
        e.nx = clamp(e.nx + dx * 0.025, 0.1, 0.9);
      }
    }
    beam.hits = hits;
    this.emit('beam', { hits: hits, w: hm.type });
    G.shake = Math.max(G.shake, hits ? 0.22 : 0.12);
    return true;
  };

  /* ── v3: ⚡ 하늘 번개 저장 → 충전(storedCharge 0..100) → 🔥 발사 ────────────
     - 저장(충전)은 하늘 번개를 무기 머리로 흡수하는 것: 적 데미지 0 · 궁극기 게이지 0.
       (오직 storedCharge 만 채운다. 정지 상태의 무기는 데미지 0 · 궁극기 0 유지)
     - 발사: storedCharge 에 비례한 대미지(22 + 98×q → 최대 120) · 굵은 빔 · 큰 넉백.
       발사 후 storedCharge 는 0 으로 소모된다. */
  P.fireDamage = function (q) {
    q = clamp(q, 0, 1);
    return Math.round(CFG.FIRE_BASE_DMG + CFG.FIRE_BONUS_DMG * q);
  };
  P.fireKnock = function (q) {
    return CFG.FIRE_KNOCK_BASE + CFG.FIRE_KNOCK * clamp(q, 0, 1);
  };
  P.doFire = function (w, opt) {
    var G = this.G, hm = w || G.hammer;
    if (!G.started || G.over) return false;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'fire', w: hm.type }); return false; }
    if (hm.fireCd > 0) return false;
    if (hm.storedCharge <= 0) { this.emit('noCharge', { w: hm.type }); return false; }
    opt = opt || {};
    var q = clamp(hm.storedCharge / CFG.CHARGE_MAX, 0, 1);
    var dmg = this.fireDamage(q);
    var knock = this.fireKnock(q);
    var hand = this.weaponHand(hm);
    var ox = hand.nx, oy = hand.ny - 0.02;
    var dx = 0, dy = -1, tgt = null, i, e;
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
    hm.storedCharge = 0; hm.charging = false; hm.chargeFullSent = false; hm.chargeFxT = 0;
    hm.fireCd = CFG.FIRE_CD; hm.poseFireT = 0.4; G.poseFireT = 0.4; G.poseThrustT = 0.35; G.poseLegoT = 0;
    G._chargeToastT = G.t + 1.0; // 발사 직후 재충전 시작 토스트가 '번개 폭발' 토스트를 덮지 않게
    var len = CFG.FIRE_LEN + CFG.FIRE_LEN_BONUS * q;
    var halfW = CFG.FIRE_HALF_W * (0.65 + 1.35 * q);
    var beam = {
      kind: 'charged', w: hm.type, q: q, dmg: dmg, knock: knock,
      t: CFG.FIRE_T, life: CFG.FIRE_T, nx: ox, ny: oy, dx: dx, dy: dy,
      len: len, halfW: halfW, width: 5.5 + 8.5 * q, seed: Math.floor(this.rng() * 99999), hits: 0, _inList: true
    };
    G.beams.push(beam); G.beam = beam;
    this.addBeamGlow(beam);   // v4: 저장 번개 폭발 빔 잔광
    G.flash = Math.max(G.flash, 0.22 + 0.62 * q);
    G.shake = Math.max(G.shake, 0.24 + 0.62 * q);
    // ── 액티브 판정: 저장 번개 폭발 빔 경로 위 적에게 저장량 비례 데미지 + 넉백 ──
    var ax = ox * G.W, ay = oy * G.H;
    var bx = ax + dx * len * G.H, by = ay + dy * len * G.H;
    var list = G.enemies.slice(), hits = 0;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.dead) continue;
      var ex = e.nx * G.W, ey = e.ny * G.H;
      var d = segDist(ex, ey, ax, ay, bx, by);
      var R = (halfW + (e.def ? e.def.rad : 0.055)) * G.H;
      if (d <= R) {
        var ux = (e.nx - ox) * G.W, uy = (e.ny - oy) * G.H;
        var uL = hypot(ux, uy) || 1; ux /= uL; uy /= uL;
        e.nx = clamp(e.nx + ux * knock, 0.1, 0.9);
        e.ny = clamp(e.ny + uy * knock * 0.5, 0.24, 0.74);
        e.stun = Math.max(e.stun || 0, 0.2 + 0.35 * q);
        this.damageEnemy(e, dmg, 'fire', hm.type);
        this.addFxBurst(e.nx, e.ny, 10 + Math.round(14 * q), q > 0.55 ? '#fff2b8' : '#9fe8ff');
        this.addFxRing(e.nx, e.ny, 0.02, 0.12 + 0.14 * q, 0.34, 'rgba(160,232,255,', 3 + 3 * q);
        hits++;
      }
    }
    beam.hits = hits;
    this.addFxRing(ox + dx * 0.08, oy + dy * 0.08, 0.02, 0.16 + 0.2 * q, 0.4, 'rgba(190,238,255,', 4 + 5 * q);
    this.addFxBurst(ox + dx * 0.12, oy + dy * 0.12, 10 + Math.round(16 * q), '#d9f6ff');
    this.addFxFloat(ox, oy - 0.1, '🔥 번개 폭발 ' + dmg + '!', '#d9f6ff');
    this.emit('fire', { q: q, dmg: dmg, hits: hits, knock: knock, w: hm.type, name: hm.name });
    return true;
  };

  /* ── v3: ⚡ 하늘 번개 저장 충전 업데이트 (순수 흡수: 적 데미지 0 · 궁극기 0) ── */
  P.isWeaponChargeable = function (w) {
    var G = this.G;
    if (G.camMode === 1) return this.weaponSide(w) === 'left' ? G.handDetectedL : G.handDetected;
    if (w.voice && w.state === 'held') return true;   // v4: 음성 소환된 무기는 슬롯과 무관하게 저장 가능
    if (G.slot === 'both') return true;
    if (G.slot === 'left') return w.type === 'axe';
    return w.type === 'hammer';
  };
  P.isHandRaised = function (w, zoneY) {
    var G = this.G;
    if (G.camMode === 1) {
      var hand = this.weaponHand(w);
      var CH = this.camHandOf(w);
      var fresh = (G.t - CH.stamp) < 0.35 && hand.active;
      return !!(fresh && hand.ny < zoneY);
    }
    return !!G.chargeHold;
  };
  P.updateCharge = function (dt) {
    var G = this.G, i;
    for (i = 0; i < G.weapons.length; i++) {
      var w = G.weapons[i];
      w.fireCd = Math.max(0, w.fireCd - dt);
      w.poseFireT = Math.max(0, (w.poseFireT || 0) - dt);
      var can = G.started && !G.over && w.state === 'held' && !G.slamPending && !G.axe.slamPending &&
        this.isWeaponChargeable(w) && this.weaponHand(w).active;
      var zone = w.charging ? CFG.CHARGE_ZONE_Y + CFG.CHARGE_ZONE_HYST : CFG.CHARGE_ZONE_Y;
      var raised = this.isHandRaised(w, zone);
      var was = w.charging;
      w.charging = !!(can && raised && w.storedCharge < CFG.CHARGE_MAX);
      if (w.charging) {
        if (!was && G.t >= (G._chargeToastT || 0)) this.emit('chargeStart', { w: w.type, name: w.name });
        var before = w.storedCharge;
        w.storedCharge = Math.min(CFG.CHARGE_MAX, w.storedCharge + CFG.CHARGE_RATE * dt);
        w.chargeFxT -= dt;
        if (w.chargeFxT <= 0) {
          w.chargeFxT = CFG.CHARGE_BOLT_T;
          // 하늘 → 무기 머리로 내리꽂히는 번개 (연출 전용: 적 데미지 0, 궁극기 0)
          var q = w.storedCharge / CFG.CHARGE_MAX;
          var fit = w.fit || this.computeWeaponFit(w);
          var ga = w.angle || 0.32, sc = fit.scale;
          var headNx = w.nx + Math.sin(ga) * 41 * sc / G.W;
          var headNy = w.ny - Math.cos(ga) * 41 * sc / G.H;
          this.addFx({ type: 'chargeBolt', nx: headNx, ny: headNy, life: 0.18, t: 0, seed: Math.floor(this.rng() * 99999), q: q, w: w.type });
        }
        if (before < CFG.CHARGE_MAX && w.storedCharge >= CFG.CHARGE_MAX) {
          w.chargeFullSent = true;
          this.emit('chargeFull', { charge: w.storedCharge, w: w.type, name: w.name });
        }
      } else {
        w.chargeFxT = 0;
      }
    }
  };

  /* ── v3: 🌀 회전 비행 — 무기를 원을 그리며 흔들면 하늘로! ── */
  P.doSpinFly = function (w, dir) {
    var G = this.G, hm = w || G.hammer;
    if (!G.started || G.over) return false;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'spin_fly', w: hm.type }); return false; }
    if (G.flying || G.alt >= CFG.AIR_MIN) { this.emit('alreadyAir', { w: hm.type }); return false; }
    if (G.slamPending || G.axe.slamPending) return false;
    var hand = this.weaponHand(hm);
    G.flying = true; G.spinFlyT = CFG.SPIN_BURST_T; hm.spinFlyT = CFG.SPIN_BURST_T; hm.spinCd = CFG.SPIN_CD;
    hm.spinDir = dir === -1 ? -1 : 1;
    hm.spinHist.length = 0; hm.spinAngle = 0;
    this.emit('spinFly', { dir: hm.spinDir, w: hm.type, name: hm.name });
    this.addFxRing(hand.nx, hand.ny, 0.02, 0.22, 0.42, 'rgba(160,232,255,', 4.5);
    this.addFxRing(hand.nx, hand.ny, 0.01, 0.12, 0.3, 'rgba(255,255,255,', 2.4);
    this.addFxBurst(hand.nx, hand.ny, 14, '#9fe8ff');
    G.shake = Math.max(G.shake, 0.22);
    return true;
  };
  P.updateSpin = function (dt) {
    var G = this.G, wi;
    for (wi = 0; wi < G.weapons.length; wi++) {
      var w = G.weapons[wi];
      w.spinCd = Math.max(0, w.spinCd - dt);
      w.spinFlyT = Math.max(0, w.spinFlyT - dt);
      var hand = this.weaponHand(w);
      var sample = G.started && !G.over && w.state === 'held' && !G.flying && G.alt < CFG.AIR_MIN &&
        !G.slamPending && !G.axe.slamPending && hand.active &&
        (G.camMode === 1 ? (w.side === 'left' ? G.handDetectedL : G.handDetected) : this.isWeaponChargeable(w));
      var hist = w.spinHist;
      if (!sample) { hist.length = 0; w.spinAngle = 0; w.spinRadius = 0; continue; }
      var x = hand.nx * G.W, y = hand.ny * G.H, now = G.t;
      if (hist.length) {
        var last = hist[hist.length - 1];
        var moved = hypot(x - last.x, y - last.y);
        if (moved > CFG.SPIN_TELEPORT * G.H) { hist.length = 0; w.spinAngle = 0; }
        else if (moved >= 1.5) hist.push({ x: x, y: y, t: now });
      } else hist.push({ x: x, y: y, t: now });
      while (hist.length > 1 && now - hist[0].t > CFG.SPIN_WINDOW) hist.shift();
      if (hist.length < CFG.SPIN_MIN_SAMPLES) { w.spinAngle = 0; continue; }
      if (now - hist[0].t < 0.25) { w.spinAngle = 0; continue; }
      var i, cx = 0, cy = 0;
      for (i = 0; i < hist.length; i++) { cx += hist[i].x; cy += hist[i].y; }
      cx /= hist.length; cy /= hist.length;
      var rMin = 1e9, rMax = 0, rSum = 0, r2Sum = 0, sum = 0, sumAbs = 0, prevA = 0, hasPrev = false;
      for (i = 0; i < hist.length; i++) {
        var dx = hist[i].x - cx, dy = hist[i].y - cy, r = hypot(dx, dy);
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
        rSum += r; r2Sum += r * r;
        var a = Math.atan2(dy, dx);
        if (hasPrev) {
          var d = a - prevA;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          sum += d; sumAbs += Math.abs(d);
        }
        prevA = a; hasPrev = true;
      }
      var meanR = rSum / hist.length;
      var rVar = Math.max(0, r2Sum / hist.length - meanR * meanR);
      var rCV = meanR > 0 ? Math.sqrt(rVar) / meanR : 9;
      w.spinAngle = sum; w.spinRadius = meanR; w.spinCV = rCV;
      var minR = CFG.SPIN_MIN_R * G.H;
      // 진짜 원 궤적만: 반지름이 고르게 유지(CV ≤ 0.33 = CFG.SPIN_MAX_CV) · 한 방향으로 꾸준히(net/sumAbs ≥ 0.85) · 너무 크거나 작지 않음
      var shaped = meanR >= minR && rMin >= minR * 0.5 && rMax <= CFG.SPIN_MAX_R * G.H &&
        rCV <= CFG.SPIN_MAX_CV && (sumAbs > 0 && Math.abs(sum) / sumAbs >= CFG.SPIN_MIN_NET);
      if (shaped && Math.abs(sum) >= CFG.SPIN_ANGLE && w.spinCd <= 0) {
        var dir = sum > 0 ? 1 : -1;
        hist.length = 0; w.spinAngle = 0;
        this.doSpinFly(w, dir);
      }
    }
  };
  // v4: 무기 머리(손끝 방향)가 화면 아래를 향하는가? — 손이 뒤집혀 손목[0]→중지MCP[9] 방향이 아래로.
  //   hand.tilt(=atan2(vy, ±vx), 화면 y 아래=+)를 위쪽 0° · 아래쪽 180° 로 환산해
  //   SLAM_TILT_ANGLE(2.1rad ≈ 120°) 이상이면 true. (카메라 AR 만 tilt 값이 있고 오프라인은 null → 항상 false)
  P.isHeadDown = function (hand) {
    if (!hand || hand.tilt === null || hand.tilt === undefined) return false;
    var s = Math.sin(hand.tilt);
    if (s <= 0) return false;
    var fromUp = Math.PI / 2 + Math.asin(clamp(s, -1, 1));
    return fromUp >= CFG.SLAM_TILT_ANGLE;
  };
  // v3: 공중에서 손을 화면 아래로 '확' 내리면 자동 급강하 내려찍기 (양손 각각 독립)
  // v4: v뿐 아니라 망치 머리를 아래로 뒤집기(손 반전, 위쪽 0°→아래 120° 이상)만으로도 내려찍기!
  P.checkHandSlam = function (dt) {
    var G = this.G;
    if (!G.started || G.over) return;
    // v4: 손 반전(머리 아래) → 내려찍기 (올렸다 다시 뒤집을 때마다 1번, 상승 에지)
    var sidesT = [[G.hand, G.hammer], [G.handL, G.axe]];
    for (var ti = 0; ti < 2; ti++) {
      var hnd = sidesT[ti][0], wpn = sidesT[ti][1];
      var down = this.isHeadDown(hnd);
      if (down && !hnd._tiltDown && wpn.state === 'held' && !G.slamPending && !G.axe.slamPending) {
        var cdT = wpn.type === 'axe' ? G.axe.slamCd : G.slamCd;
        if (cdT <= 0) {
          // 지면에서 뒤집어도 바로 내려찍기 — 잠깐 떠올라(비행) 즉시 착지 충격파
          if (!(G.flying || G.alt >= CFG.AIR_MIN)) { G.flying = true; G.alt = Math.max(G.alt, CFG.AIR_MIN + 0.02); this.emit('jumpFly'); }
          this.doSlam(wpn);
        }
      }
      hnd._tiltDown = down;
    }
    if (dt > 0) {
      var nyR = G.hand.ny;
      if (G._prevHandY !== undefined) {
        G.handVy = (nyR - G._prevHandY) / dt;
        if ((G.flying || G.alt >= CFG.AIR_MIN) && G.hammer.state === 'held' && !G.slamPending && G.slamCd <= 0 &&
            G.handVy >= CFG.SLAM_DOWN_VEL && nyR > 0.34) {
          this.doSlam(G.hammer);
        }
      }
      G._prevHandY = nyR;
      var nyL = G.handL.ny;
      if (G._prevHandYL !== undefined) {
        G.handVyL = (nyL - G._prevHandYL) / dt;
        if ((G.flying || G.alt >= CFG.AIR_MIN) && G.axe.state === 'held' && !G.axe.slamPending && G.axe.slamCd <= 0 &&
            G.handVyL >= CFG.SLAM_DOWN_VEL && nyL > 0.34) {
          this.doSlam(G.axe);
        }
      }
      G._prevHandYL = nyL;
    }
  };

  /* ── 💨 던지기 ─────────────────────────────────────────── */
  P.doThrow = function (w, opt) {
    var G = this.G, hm = w || G.hammer;
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'throw', w: hm.type }); return false; }
    var hand = this.weaponHand(hm);
    opt = opt || {};
    var tgt = null, dirx = 0, diry = -1;
    if (typeof opt.dx === 'number' && typeof opt.dy === 'number' && (opt.dx || opt.dy)) {
      var L = hypot(opt.dx, opt.dy) || 1;
      dirx = opt.dx / L; diry = opt.dy / L;
      tgt = this.bestEnemyInDir(hand.nx, hand.ny, dirx, diry);
    } else {
      tgt = this.nearestEnemy(hand.nx, hand.ny, 1e9);
    }
    hm.state = 'flying'; hm.t = 0; hm.spin = 0;
    hm.fromNx = hm.nx; hm.fromNy = hm.ny;
    hm.trail = []; hm.hitSet = {}; hm.targetId = tgt ? tgt.id : null;
    if (tgt) { hm.tx = tgt.nx; hm.ty = tgt.ny; }
    else {
      hm.tx = clamp(hand.nx + dirx * 0.45, 0.16, 0.84);
      hm.ty = clamp(hand.ny - 0.02 + diry * 0.45, 0.24, 0.76);
    }
    hm.dur = clamp(this.distPx({ nx: hm.fromNx, ny: hm.fromNy }, { nx: hm.tx, ny: hm.ty }) / (1.1 * G.H), 0.16, 0.75);
    G.poseThrowT = 0.3; G.poseLegoT = 0;
    this.emit('throw', { target: tgt ? tgt.type : null, w: hm.type });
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
      if (dot < 0.25) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };

  /* ── 🚀 점프 · 비행 (양손 공용) ─────────────────────────── */
  P.doJumpFly = function () {
    var G = this.G;
    if (G.slamPending || G.axe.slamPending) return false;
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

  /* ── ⚡ 내려찍기 충격파 (무기별 독립, 둘 다 함께면 쌍둥이 충격파!) ── */
  P.doSlam = function (w) {
    var G = this.G, hm = w || G.hammer;
    if (G.alt < CFG.AIR_MIN) { this.emit('needAir', { w: hm.type }); return false; }
    if (hm.state !== 'held') { this.emit('needHammer', { need: 'slam', w: hm.type }); return false; }
    var cd = hm.type === 'axe' ? hm.slamCd : G.slamCd;
    var pend = hm.type === 'axe' ? hm.slamPending : G.slamPending;
    if (cd > 0 || pend) return false;
    if (hm.type === 'axe') hm.slamCd = CFG.SLAM_CD; else G.slamCd = CFG.SLAM_CD;
    hm.poseSlamT = 0.4; G.poseSlamT = 0.4;
    G.flying = false;
    var hand = this.weaponHand(hm);
    var offX = (G.camMode !== 1 && G.slot === 'both') ? (hm.type === 'axe' ? -0.04 : 0.04) : 0;
    var p = { t: CFG.SLAM_DIVE_T, nx: clamp(hand.nx + offX, 0.16, 0.84), ny: CFG.GROUND_Y, w: hm.type };
    if (hm.type === 'axe') hm.slamPending = p; else G.slamPending = p;
    this.emit('slamDive', { w: hm.type });
    return true;
  };
  P.updateSlam = function (dt) {
    var G = this.G;
    G.slamCd = Math.max(0, G.slamCd - dt);
    G.axe.slamCd = Math.max(0, G.axe.slamCd - dt);
    if (G.slamPending) {
      G.slamPending.t -= dt;
      G.alt = Math.max(0, G.alt - dt * CFG.FLY_FALL * 4);
      if (G.slamPending.t <= 0) {
        var p = G.slamPending; G.slamPending = null;
        this.resolveSlam(G.hammer, p.nx, p.ny);
      }
    }
    if (G.axe.slamPending) {
      G.axe.slamPending.t -= dt;
      G.alt = Math.max(0, G.alt - dt * CFG.FLY_FALL * 4);
      if (G.axe.slamPending.t <= 0) {
        var p2 = G.axe.slamPending; G.axe.slamPending = null;
        this.resolveSlam(G.axe, p2.nx, p2.ny);
      }
    }
  };
  P.resolveSlam = function (w, nx, ny) {
    var G = this.G;
    w = w || G.hammer;
    G.alt = 0; G.flying = false;
    G.flash = Math.max(G.flash, 0.8); G.shake = Math.max(G.shake, 0.72);
    var seed = Math.floor(this.rng() * 99999);
    G.shockwaves.push({ nx: nx, ny: ny, t: 0, life: 0.62, r: CFG.SLAM_RADIUS, seed: seed, w: w.type });
    G.cracks.push({ nx: nx, ny: ny, seed: seed, age: 0 });
    if (G.cracks.length > 5) G.cracks.shift();
    this.addFx({ type: 'skyBolt', nx: nx, ny: ny, life: 0.45, t: 0, seed: seed });
    this.addFxRing(nx, ny, 0.03, CFG.SLAM_RADIUS * 1.18, 0.62, 'rgba(190,238,255,', 8);
    this.addFxRing(nx, ny, 0.02, CFG.SLAM_RADIUS * 0.82, 0.5, 'rgba(255,255,255,', 4);
    this.addFxRing(nx, ny, 0.02, CFG.SLAM_RADIUS * 0.5, 0.36, 'rgba(110,200,255,', 3);
    this.addFxBurst(nx, ny, 26, '#a8ecff');
    // v4: 파편(shard) · 먼지(dust) · 잔류 전기 아크(arc)
    this.addFxShard(nx, ny, 8, '#bfe9ff');
    this.addFxDust(nx, ny + 0.02, 4);
    this.addFxArc(nx, ny - 0.02, 0.18, '#d9f6ff');
    this.addFxArc(nx, ny - 0.02, 0.14, '#fff2b8');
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
        this.damageEnemy(e, CFG.SLAM_DMG, 'slam', w.type);
        hits++;
      }
    }
    // ── 쌍수 동시 내려찍기: 다른 무기가 0.3초 안에 가까운 곳에 내려찍으면 쌍둥이 충격파! ──
    var ls = G._lastSlam, dual = false;
    if (ls && ls.w !== w.type && (G.t - ls.t) <= CFG.DUAL_SLAM_WINDOW) {
      var dd = hypot((ls.nx - nx) * G.W, (ls.ny - ny) * G.H);
      if (dd <= 0.45 * G.H) dual = true;
    }
    G._lastSlam = { w: w.type, t: G.t, nx: nx, ny: ny };
    if (dual) {
      G.dualSlamT = 0.9; G.dualSlamCount++;
      G.flash = Math.max(G.flash, 1); G.shake = Math.max(G.shake, 1);
      var mx = (nx + ls.nx) / 2, my = (ny + ls.ny) / 2 - 0.04;
      G.shockwaves.push({ nx: mx, ny: my, t: 0, life: 0.8, r: CFG.DUAL_SLAM_RADIUS, seed: seed + 501, w: 'dual' });
      this.addFxRing(mx, my, 0.03, CFG.DUAL_SLAM_RADIUS * 1.15, 0.7, 'rgba(255,238,170,', 9);
      this.addFxRing(mx, my, 0.03, CFG.DUAL_SLAM_RADIUS * 0.8, 0.6, 'rgba(170,240,255,', 6);
      this.addFxBurst(mx, my, 34, '#fff2b8');
      // v4: 쌍둥이 충격파 — 날아가는 금빛/청백 파편 + 먼지 + 번개 아크
      this.addFxShard(mx, my, 14, '#ffe9a8');
      this.addFxShard(mx, my, 8, '#a8ecff');
      this.addFxDust(mx, my + 0.03, 5);
      this.addFxArc(mx, my, 0.22, '#fff2b8');
      this.addFxArc(mx, my, 0.2, '#a8ecff');
      this.addFxFloat(mx, my - 0.14, '💥 쌍둥이 충격파!!', '#fff3bf');
      this.addScore(CFG.DUAL_SLAM_SCORE);
      this.emit('dualSlam', { nx: mx, ny: my, count: G.dualSlamCount });
    }
    this.emit('slamStrike', { hits: hits, nx: nx, ny: ny, w: w.type, dual: dual });
    this.addScore(hits ? 20 * hits : 0);
    return hits;
  };

  /* ── 💥 궁극기 「천둥 심판」 ────────────────────────────────
     v4: 브롤스타즈식 느린 충전 — 액티브 공격 적중 1회당 +3~4, 콤보 보너스 최대 +1, 격파 +2.
     (빔/던지기 연속 26회 · 내려찍기/저장 발사 연속 21회 → 100% 완충) */
  P.isUltReady = function () {
    var G = this.G;
    return G.ult >= CFG.ULT_MAX && !G.ultCast;
  };
  P.gainUlt = function (src, killed) {
    var G = this.G;
    var base = CFG.ULT_GAIN[src];
    if (!base) return 0;                       // 액티브 공격 외에는 충전 없음
    if (G.ult >= CFG.ULT_MAX) return 0;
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
    if (G.ultCast) return false;
    if (G.ult < CFG.ULT_MAX) {
      this.emit('ultNotReady', { ult: Math.floor(G.ult) });
      return false;
    }
    var i, k, e;
    G.ult = 0; G.ultCount++;
    G.hitstop = Math.max(G.hitstop, CFG.ULT_HITSTOP);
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
    var extraX = [0.16, 0.84, 0.5, 0.32, 0.68, 0.24, 0.76, 0.42, 0.58];
    for (k = 0; cols.length < CFG.ULT_MIN_PILLARS; k++) {
      cols.push({ nx: extraX[k % extraX.length], ny: 0.58 + ((k % 3) - 1) * 0.05, t0: 0.08 + cols.length * 0.055, life: 0.52, seed: seed + 500 + cols.length * 53, width: 9, enemyId: null, impact: false });
    }
    var cast = { t: 0, life: CFG.ULT_CAST_T, seed: seed, cols: cols, blastT: CFG.ULT_BLAST_T, blastR: 0.88, cx: cx, cy: cy, hits: 0, dmg: CFG.ULT_DMG };
    G.ultCast = cast;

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

  /* ── 무기 업데이트 (해머/액스 공용) ─────────────────────── */
  P.updateWeapon = function (w, dt) {
    var G = this.G, hand = this.weaponHand(w);
    var hx = hand.nx, hy = hand.ny;
    // 오프라인 쌍수: 가상 손 하나를 사이에 두고 해머는 오른쪽, 액스는 왼쪽에 나란히 쥔다
    var anchorHand = hand;
    if (G.camMode !== 1 && G.slot === 'both') {
      anchorHand = { nx: clamp(hand.nx + (w.type === 'axe' ? -0.11 : 0.11), 0.08, 0.92), ny: hand.ny, palm: 0, tilt: null };
    }
    var fit = w.fit = this.computeWeaponFit(w);
    var sc = fit.scale;
    if (w === G.hammer) G.hammerFit = fit; else G.axeFit = fit;
    var baseAngle = w.type === 'axe' ? -0.28 : 0.32;
    var camTilt = G.camMode === 1 && hand.palm > 0.03 && hand.tilt !== null && hand.tilt !== undefined;
    if (camTilt) {
      // 손 기울기(손목→중지MCP)에 무기 자루를 맞춘다(위쪽 -y = 손가락 방향), ±0.95rad 제한
      // v4: 손을 거꾸로 뒤집으면(머리 아래) 무기도 아래로 기울도록 넓은 한계(±2.35rad) — 기존 ±0.95
      var ta = clamp(hand.tilt + Math.PI / 2 + (w.type === 'axe' ? -0.05 : 0.05), -2.35, 2.35);
      w.holdAngle = (w.holdAngle === undefined || w.holdAngle === null) ? ta : lerp(w.holdAngle, ta, 1 - Math.exp(-dt * 14));
      baseAngle = w.holdAngle;
    } else {
      w.holdAngle = undefined;
    }
    var rest = this.anchorAt(anchorHand, baseAngle, sc);
    var targetNx = rest.nx, targetNy = rest.ny;
    var i, k, e, tgt, ln;
    switch (w.state) {
      case 'hidden': break;
      case 'summoning':
        w.t += dt;
        ln = hypot((targetNx - w.fromNx) * G.W, (targetNy - w.fromNy) * G.H);
        w.dur = clamp(ln / (1.25 * G.H), CFG.SUMMON_T * 0.7, CFG.SUMMON_T * 1.4);
        k = Math.min(1, w.t / w.dur);
        var arcS = Math.sin(k * Math.PI) * 0.08 * (w.fromNx < 0 ? 1 : (w.fromNx > 1 ? -1 : 0));
        w.nx = lerp(w.fromNx, targetNx, k * k) + arcS;
        w.ny = lerp(w.fromNy, targetNy, k * k) - Math.sin(k * Math.PI) * 0.07;
        w.angle = (1 - k) * 8.5 + baseAngle + G.t * 2;
        w.trail.push({ nx: w.nx, ny: w.ny }); if (w.trail.length > 20) w.trail.shift();
        if (k < 1) {
          // ── 액티브 판정: 소환 비행 중 경로 위의 적 타격 ──
          var ax = w.fromNx * G.W, ay = w.fromNy * G.H;
          if (w.trail.length > 1) { ax = w.trail[w.trail.length - 2].nx * G.W; ay = w.trail[w.trail.length - 2].ny * G.H; }
          var bx = w.nx * G.W, by = w.ny * G.H;
          for (i = 0; i < G.enemies.length; i++) {
            e = G.enemies[i];
            if (e.dead || w.hitSet[e.id]) continue;
            var ex = e.nx * G.W, ey = e.ny * G.H;
            if (segDist(ex, ey, ax, ay, bx, by) <= (CFG.COLLIDE_R + (e.def ? e.def.rad : 0.055)) * G.H) {
              w.hitSet[e.id] = 1;
              this.damageEnemy(e, CFG.SUMMON_DMG, 'summon', w.type);
              this.addFxBurst(e.nx, e.ny, 10, '#9fe8ff');
              G.shake = Math.max(G.shake, 0.2);
            }
          }
        } else if (!w.arrived) {
          w.arrived = true;
          this.emit('summonArrive', { w: w.type });
        } else {
          // 손 옆에서 멈춰 대기(호버): 공격 판정 없음
          w.nx = targetNx + Math.sin(G.t * 4.5) * 0.008;
          w.ny = targetNy + Math.cos(G.t * 3.7) * 0.006;
          w.angle = baseAngle + Math.sin(G.t * 3) * 0.05;
        }
        break;
      case 'held':
        w.nx = targetNx; w.ny = targetNy;
        w.angle = baseAngle + Math.sin(G.t * 3 + (w.type === 'axe' ? 1.4 : 0)) * 0.05;
        break;
      case 'flying':
        w.t += dt;
        tgt = this.findEnemyById(w.targetId);
        if (tgt) { w.tx = tgt.nx; w.ty = tgt.ny; }
        var prevNx = w.nx, prevNy = w.ny;
        k = Math.min(1, w.t / w.dur);
        w.nx = lerp(w.fromNx, w.tx, k);
        w.ny = lerp(w.fromNy, w.ty, k) - Math.sin(k * Math.PI) * CFG.THROW_ARC;
        w.spin += dt * 22; w.angle = w.spin;
        w.trail.push({ nx: w.nx, ny: w.ny }); if (w.trail.length > 14) w.trail.shift();
        // ── 액티브 판정: 던져져 날아가는 동안 경로 위의 적 타격 ──
        var pax = prevNx * G.W, pay = prevNy * G.H, pbx = w.nx * G.W, pby = w.ny * G.H;
        for (i = 0; i < G.enemies.length; i++) {
          e = G.enemies[i];
          if (e.dead || w.hitSet[e.id]) continue;
          var fx2 = e.nx * G.W, fy2 = e.ny * G.H;
          if (segDist(fx2, fy2, pax, pay, pbx, pby) <= (CFG.THROW_HIT_R + (e.def ? e.def.rad : 0.055) * 0.7) * G.H) {
            w.hitSet[e.id] = 1;
            this.damageEnemy(e, CFG.THROW_DMG, 'throw', w.type);
            this.addFxBurst(e.nx, e.ny, 14, '#ffe6a8');
            this.addFxRing(e.nx, e.ny, 0.02, 0.16, 0.36, 'rgba(255,230,170,', 4);
            G.shake = Math.max(G.shake, 0.28);
          }
        }
        if (k >= 1) {
          w.nx = clamp(tgt && !tgt.dead ? tgt.nx : w.tx, 0.1, 0.9);
          w.ny = clamp((tgt && !tgt.dead ? tgt.ny : w.ty) + 0.025, 0.26, 0.78);
          w.angle = 0.14; w.plantedAge = 0; w.state = 'planted'; w.trail = []; w.targetId = null;
          this.emit('clangLand', { w: w.type });
          this.addFxRing(w.nx, w.ny - 0.01, 0.02, 0.16, 0.42, 'rgba(160,232,255,', 3.8);
          G.shake = Math.max(G.shake, 0.2);
        }
        break;
      case 'planted':
        // 땅에 꽂혀 정지 — 데미지 0 (액티브 판정 없음)
        w.plantedAge += dt;
        break;
    }
    // v4: 모션 블러 — 최근 무기 자세 샘플을 링 버퍼에 기록 (렌더가 잔상 궤적을 그린다)
    if (w.state === 'hidden') {
      if (w.smear.length) w.smear.length = 0;
      w.smearT = 0;
    } else {
      w.smearT = (w.smearT || 0) + dt;
      if (w.smearT >= 0.012) {
        w.smearT = 0;
        w.smear.unshift({ nx: w.nx, ny: w.ny, angle: w.angle || 0 });
        if (w.smear.length > CFG.SMEAR_SAMPLES) w.smear.pop();
      }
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
  P.spawnZoneById = function (id) {
    var Z = CFG.SPAWN_ZONES;
    for (var i = 0; i < Z.length; i++) if (Z[i].id === id) return Z[i];
    return Z[0];
  };
  // v4: 지금 적이 가장 적은 방향(구역)을 골라 사방에서 번가아 나타난다
  P.pickSpawnZone = function () {
    var G = this.G, Z = CFG.SPAWN_ZONES, i;
    var counts = {};
    for (i = 0; i < G.enemies.length; i++) { var ez = G.enemies[i].zone; if (ez) counts[ez] = (counts[ez] || 0) + 1; }
    var minC = 1e9, cand = [];
    for (i = 0; i < Z.length; i++) {
      var c = counts[Z[i].id] || 0;
      if (c < minC) { minC = c; cand = [Z[i]]; }
      else if (c === minC) cand.push(Z[i]);
    }
    return cand[Math.floor(this.rng() * cand.length) % cand.length];
  };
  P.spawnEnemy = function (type, opt) {
    var G = this.G, r = this.rng;
    opt = opt || {};
    var def = ENEMIES[type] || ENEMIES.runner;
    // v4: 웨이브 스케일 — 체력 +16%/웨이브, 공격력 +6%/웨이브, 이동·전진 속도 +5%/웨이브
    var wmult = 1 + CFG.WAVE_HP_MULT * (G.wave - 1);
    var hp = Math.round(def.hp * wmult);
    var dmg = Math.round(def.dmg * (1 + CFG.WAVE_DMG_MULT * (G.wave - 1)));
    var smult = 1 + CFG.WAVE_SPD_MULT * (G.wave - 1);
    var zone = null, nx, ny;
    if (opt.nx === undefined && opt.ny === undefined) {
      // v4: 사방 포위 — 정해진 구역이 없으면 가장 한산한 가장자리 구역을 골라 등장
      zone = opt.zone ? this.spawnZoneById(opt.zone) : this.pickSpawnZone();
      nx = zone.nx + (r() - 0.5) * 0.06;
      ny = zone.ny + (r() - 0.5) * 0.04;
    } else { nx = opt.nx; ny = opt.ny; }
    var e = {
      id: G.nextId++, kind: 'enemy', type: def.type, name: def.name, def: def,
      nx: clamp(nx, CFG.ENEMY_X_MIN, CFG.ENEMY_X_MAX),
      ny: clamp(ny, CFG.ENEMY_Y_MIN, CFG.ENEMY_Y_MAX),
      hp: hp, maxHp: hp, vx: (r() < 0.5 ? -1 : 1) * def.speed * smult, dir: 1,
      adv: def.adv * smult, lineY: def.lineY, dmg: dmg, scale: def.scale, rad: def.rad,
      // v4: 사방 포위 — 플레이어(손)를 향한 원형 접근 링(맴돌기 + 공격 반경)
      ring: def.boss ? CFG.BOSS_RING : (def.flying ? CFG.DRONE_RING : CFG.ATK_RING),
      zone: zone ? zone.id : null,
      flying: !!def.flying, boss: !!def.boss,
      age: 0, phase: r() * 6.28, atkCd: 1.5, fireCd: def.fireCd ? def.fireCd * (0.6 + r() * 0.5) : 0,
      stun: 0, hitT: 0, kb: 0, dead: false
    };
    e.dir = e.vx < 0 ? -1 : 1;
    G.enemies.push(e);
    // v4: 가장자리 위협 표시 — 어느 방향에서 오는지 미리 보여 준다(화면 밖 기습 없음)
    if (zone) {
      G.threats.push({ nx: e.nx, ny: e.ny, zone: zone.id, type: e.type, boss: !!e.boss, t: 0, life: CFG.THREAT_T, seed: e.id * 37 + 11 });
      if (G.threats.length > CFG.MAX_THREATS) G.threats.shift();
      this.addFxDust(e.nx, e.ny + 0.05, e.boss ? 4 : 2);
    }
    this.emit('enemySpawn', { type: e.type, name: e.name, boss: e.boss, zone: e.zone || '' });
    if (e.boss) this.emit('bossSpawn', { name: e.name });
    return e;
  };
  // v4: 다음 스폰까지 걸리는 시간 — 웨이브가 오를수록 짧아진다(최소 0.7초 × 0.8~1.2)
  P.spawnDelay = function () {
    var G = this.G;
    var base = Math.max(CFG.SPAWN_MIN, CFG.SPAWN_BASE - G.wave * CFG.SPAWN_WAVE_STEP);
    return base * (0.8 + this.rng() * 0.4);
  };
  P.updateSpawn = function (dt) {
    var G = this.G;
    G.spawnT -= dt;
    var cap = Math.min(CFG.MAX_ENEMIES, CFG.ENEMY_CAP_BASE + Math.floor(G.wave / 2));
    if (G.spawnT <= 0 && G.enemies.length < cap) {
      this.spawnEnemy(this.pickEnemyType());
      G.spawnT = this.spawnDelay();
    }
  };
  P.updateEnemies = function (dt) {
    var G = this.G, i, e;
    // v4: 플레이어 기준점 = 손(가상 손 · AR 실제 손). 적들은 사방에서 이 점을 향해 물려든다.
    var pnx = clamp(G.hand.nx, CFG.ENEMY_X_MIN, CFG.ENEMY_X_MAX);
    var pny = clamp(G.hand.ny, CFG.ENEMY_Y_MIN, CFG.ENEMY_Y_MAX);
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
      // ── v4: 360° 사방 포위 이동 — 플레이어 중심 극좌표로 접근 + 링 주변 맴돌기 ──
      var ox = (e.nx - pnx) * G.W, oy = (e.ny - pny) * G.H;
      var d = hypot(ox, oy) || 1;
      var ux = ox / d, uy = oy / d;
      var ringFrac = e.ring || (e.flying ? CFG.DRONE_RING : CFG.ATK_RING);
      var ringPx = ringFrac * G.H;
      var strafePx = Math.abs(e.vx) * G.W;                 // 접선(맴돌기) 속도 px/s
      var strafeSgn = e.vx < 0 ? -1 : 1;
      var ang = Math.atan2(oy, ox);
      var nd = d;
      if (nd > ringPx && e.adv > 0) nd = Math.max(ringPx, nd - e.adv * G.H * dt);
      if (strafePx > 0.01) {
        var dAng = strafeSgn * strafePx * dt / Math.max(nd, ringPx * 0.8, 24);
        ang += dAng;
        e.spinAng = (e.spinAng || 0) + dAng;
      }
      var tx = pnx * G.W + Math.cos(ang) * nd;
      var ty = pny * G.H + Math.sin(ang) * nd;
      e.nx = clamp(tx / G.W, CFG.ENEMY_X_MIN, CFG.ENEMY_X_MAX);
      e.ny = clamp(ty / G.H, CFG.ENEMY_Y_MIN, CFG.ENEMY_Y_MAX);
      e.dir = (pnx >= e.nx) ? 1 : -1;                      // 플레이어가 있는 쪽으로 공격 방향
      if (e.flying) {
        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = (e.def.fireCd || 1.85) * (0.85 + this.rng() * 0.3);
          G.shots.push({
            id: G.nextId++, type: 'enemyBolt', nx: e.nx, ny: e.ny + 0.02,
            tx: clamp(G.hand.nx, 0.15, 0.85), ty: clamp(G.hand.ny - 0.03, 0.22, 0.76),
            t: 0, dur: e.def.shotDur || 0.85, dmg: e.dmg
          });
          this.emit('enemyShoot', { type: e.type });
        }
      } else {
        var ox2 = (e.nx - pnx) * G.W, oy2 = (e.ny - pny) * G.H;
        var d2 = hypot(ox2, oy2) || 1;
        if (d2 <= ringPx + 4 && e.atkCd <= 0) {
          e.atkCd = e.boss ? CFG.BOSS_ATK_CD : CFG.ATK_CD;
          this.emit('enemyAttack', { type: e.type });
          this.addFxSlash(clamp(e.nx + e.dir * 0.05, 0.05, 0.95), e.ny + 0.01, e.dir);
          if (G.alt < CFG.AIR_DODGE) this.hurt(e.dmg, e.type);
          else this.emit('dodged', { type: e.type });
          // 공격 뒤 한 걸음 물러남 (링 바깥으로 0.03 화면높이)
          var pu = 0.03 * G.H;
          e.nx = clamp(e.nx + (ox2 / d2) * pu / G.W, CFG.ENEMY_X_MIN, CFG.ENEMY_X_MAX);
          e.ny = clamp(e.ny + (oy2 / d2) * pu / G.H, CFG.ENEMY_Y_MIN, CFG.ENEMY_Y_MAX);
          e.stun = 0.25;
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
      if (k >= 1) {
        G.shots.splice(i, 1);
        this.addFxRing(s.tx, s.ty, 0.01, 0.1, 0.28, 'rgba(255,140,110,', 2.5);
        this.addFxBurst(s.tx, s.ty, 6, '#ff9c7a');
        if (G.alt < CFG.AIR_DODGE) this.hurt(s.dmg || 9, 'drone');
        else this.emit('dodged', { type: 'drone' });
      }
    }
  };
  P.fixShots = function () {
    var G = this.G;
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i];
      if (s.fromNx === undefined) { s.fromNx = s.nx; s.fromNy = s.ny; }
    }
  };

  /* ── 데미지 / 격파 / 점수 ─────────────────────────────── */
  P.damageEnemy = function (e, dmg, src, wType) {
    var G = this.G;
    if (!e || e.dead) return false;
    e.hp -= dmg; e.hitT = 0.22;
    if (src !== 'slam' && src !== 'ult') e.stun = Math.max(e.stun || 0, src === 'throw' ? 0.3 : 0.16);
    G.combo++; G.comboT = CFG.COMBO_T;
    if (G.combo > G.bestCombo) G.bestCombo = G.combo;
    var mult = 1 + Math.min(1.5, G.combo * 0.04);
    this.addScore(Math.round(dmg * 0.8 * mult));
    G.dmgLog.push({ t: G.t, src: src, dmg: dmg, type: e.type, w: wType || null });
    if (G.dmgLog.length > 260) G.dmgLog.shift();
    this.emit('hit', { type: e.type, src: src, dmg: dmg, combo: G.combo, w: wType || null });
    this.addFxFloat(e.nx, e.ny - 0.09, '-' + dmg + (G.combo >= 3 ? ' x' + G.combo : ''), src === 'ult' ? '#fff2b8' : (src === 'slam' ? '#bfeeff' : (src === 'throw' ? '#ffe2a0' : '#a8ecff')));
    var killed = e.hp <= 0;
    if (killed) this.killEnemy(e);
    if (src !== 'ult') this.gainUlt(src, killed);   // 액티브 공격 적중·격파에만 궁극기 충전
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
    this.addFxShard(e.nx, e.ny, e.boss ? 10 : 5, e.boss ? '#d59aff' : '#9fe8ff');
    this.addFxDust(e.nx, e.ny + 0.03, 2);
    this.addFxArc(e.nx, e.ny, 0.16, '#bfeeff');
    G.shake = Math.max(G.shake, e.boss ? 0.6 : 0.3);
    this.emit('enemyDown', { type: e.type, name: e.name, boss: e.boss });
    for (var i = G.enemies.length - 1; i >= 0; i--) if (G.enemies[i] === e) G.enemies.splice(i, 1);
    if (G.kills % CFG.WAVE_KILLS === 0) {
      G.wave++;
      this.addScore(150);
      G.hp = Math.min(CFG.HP_MAX, G.hp + CFG.WAVE_HEAL);
      this.emit('wave', { wave: G.wave });
      if (G.wave % CFG.BOSS_EVERY === 0) {
        G.enemies.length = 0;
        this.spawnEnemy('boss', { zone: 'top' });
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
    return '⚡ 썬더 해머 AR ⚡\n' +
      '점수 ' + G.score + '점 · 웨이브 ' + G.wave + ' · 격파 ' + G.kills + ' · 최고 콤보 ' + G.bestCombo + '!\n' +
      '🤏 레고손으로 썬더 해머를 부르고 ✊ 잡고 👉 번개! 🚀 날아서 ⚡ 내려찍기 충격파! 💥 궁극기 천둥 심판!\n' +
      '🤝 양손 쌍수: 왼손 스톰 액스 · 오른손 썬더 해머! ⚡ 하늘 번개 저장 → 🔥 발사 · 🌀 회전 비행!' +
      ' 🎤 레고손에서 "스톰" → 스톰 액스 · "묠" → 썬더 해머 소환!';
  };

  /* ── 현재 손 제스처 상태 뱃지 ────────────────────────────── */
  P.badgeWeapon = function () {
    var G = this.G, i, w;
    for (i = 0; i < G.weapons.length; i++) { w = G.weapons[i]; if (w.charging) return w; }
    for (i = 0; i < G.weapons.length; i++) { w = G.weapons[i]; if (w.state === 'held' && w.storedCharge >= CFG.CHARGE_MAX) return w; }
    if (G.camMode === 1) {
      if (G.handDetectedL && !G.handDetected) return G.axe;
      if (G.axe.state === 'held' && G.hammer.state !== 'held') return G.axe;
      return G.hammer;
    }
    if (G.slot === 'left') return G.axe;
    if (G.slot === 'both') {
      if (G.hammer.state !== 'held' && G.axe.state === 'held') return G.axe;
      if (G.hammer.state === 'held' && G.axe.state === 'held') return G.hammer;
      return G.hammer;
    }
    return G.hammer;
  };
  P.getStateBadge = function () {
    var G = this.G, hm = this.badgeWeapon(), ax = G.axe, h2 = G.hammer;
    var air = G.alt >= CFG.AIR_MIN || G.flying;
    var qPct = Math.floor(hm.storedCharge / CFG.CHARGE_MAX * 100);
    var dual = G.slot === 'both' && G.camMode !== 1 && G.axe.state === 'held' && G.hammer.state === 'held';
    var tag = dual ? '🤝 쌍수! ' : '';
    var phase = 'lego', text = tag + '🤏 레고손 → ✊ 잡기 → 👉 번개';
    if (G.slamPending || ax.slamPending) {
      phase = 'slam'; text = '⚡ 내려찍는 중…!';
    } else if (hm.charging) {
      phase = 'charge'; text = '⚡ ' + (hm.type === 'axe' ? '액스' : '해머') + ' 하늘 번개 저장 중… ' + qPct + '%';
    } else if (hm.state === 'held' && hm.storedCharge >= CFG.CHARGE_MAX) {
      if (air) { phase = 'slam'; text = '⚡ ' + (hm.type === 'axe' ? '액스' : '해머') + ' 저장 완료! 👉 발사 · ⚡ 내려찍기!'; }
      else { phase = 'fire'; text = '⚡ 번개 저장 완료! 👉 내밀거나 🔥 발사!'; }
    } else if (hm.state === 'summoning') {
      phase = (hm.t >= hm.dur) ? 'grab' : 'lego';
      text = '🤏 레고손 소환! → ✊ 잡기!';
    } else if (hm.state === 'flying') {
      phase = 'thrust'; text = '💨 던진 ' + (hm.type === 'axe' ? '스톰 액스' : '썬더 해머') + ' 비행 중!';
    } else if (hm.state === 'held') {
      if (air) { phase = 'slam'; text = tag + '🚀 공중! → ⚡ 내려찍기 충격파!'; }
      else if (hm.storedCharge > 0) { phase = 'fire'; text = '⚡ 번개 저장 ' + qPct + '% → 👉 발사!'; }
      else { phase = 'thrust'; text = tag + '✊ 장착! → ⚡ 저장 · 🌀 회전 비행 · 👉 번개'; }
    } else if (hm.state === 'planted') {
      phase = 'lego'; text = '망치 꽂힘(데미지 0) → 🤏 레고손 재소환';
    } else if (air) {
      phase = 'fly'; text = '🚀 공중 부양! → ⚡ 내려찍기';
    } else {
      phase = 'lego'; text = tag + '🤏 레고손 → ✊ 잡기 → 👉 번개';
    }
    return { phase: phase, air: air, hammer: hm.state, text: text };
  };

  /* ── FX (v4: 파티클 상한을 CFG.MAX_FX 로 제한 — Android 경량 유지) ────────── */
  P.addFx = function (f) { this.G.fx.push(f); if (this.G.fx.length > CFG.MAX_FX) this.G.fx.shift(); };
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
  // v4: 반짝이는 부서진 파편(shard) · 짧은 전기 아크(arc) · 먼지 연기(dust)
  P.addFxShard = function (nx, ny, n, color) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * 6.283, sp = 0.22 + this.rng() * 0.52;
      this.addFx({ type: 'shard', nx: nx, ny: ny, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - 0.28, rot: this.rng() * 6.28, vr: (this.rng() - 0.5) * 18, life: 0.4 + this.rng() * 0.32, t: 0, color: color || '#bfe9ff', size: 2.2 + this.rng() * 2.4 });
    }
  };
  P.addFxArc = function (nx, ny, life, color) {
    var a = this.rng() * 6.283, r = 0.05 + this.rng() * 0.075;
    this.addFx({ type: 'arc', nx: nx, ny: ny, nx2: nx + Math.cos(a) * r * 0.62, ny2: ny + Math.sin(a) * r, life: life || 0.16, t: 0, seed: Math.floor(this.rng() * 99999), color: color || '#a9e8ff' });
  };
  P.addFxDust = function (nx, ny, n, color) {
    for (var i = 0; i < n; i++) {
      var a = this.rng() * 6.283, sp = 0.04 + this.rng() * 0.1;
      this.addFx({ type: 'dust', nx: nx + (this.rng() - 0.5) * 0.06, ny: ny, vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp * 0.8, r: 0.028 + this.rng() * 0.028, life: 0.38 + this.rng() * 0.26, t: 0, color: color || 'rgba(186,206,220,' });
    }
  };
  // v4: 번개 빔 잔광(모션 블러) — 빔이 사라진 뒤에도 잠시 여운을 남긴다
  P.addBeamGlow = function (b) {
    var G = this.G;
    if (!b) return;
    G.beamGlows.push({ nx: b.nx, ny: b.ny, dx: b.dx, dy: b.dy, len: b.len, kind: b.kind, q: b.q || 0, t: 0, life: CFG.BEAM_GLOW_T + (b.kind === 'charged' ? 0.12 * (b.q || 0) : 0) });
    if (G.beamGlows.length > CFG.BEAM_GLOW_MAX) G.beamGlows.shift();
  };
  P.updateFx = function (dt) {
    var G = this.G;
    for (var i = G.fx.length - 1; i >= 0; i--) {
      var f = G.fx[i];
      f.t += dt;
      if (f.t >= f.life + (f.delay || 0)) { G.fx.splice(i, 1); continue; }
      if (f.type === 'spark') {
        f.nx += f.vx * dt; f.ny += f.vy * dt; f.vy += 0.6 * dt;
      } else if (f.type === 'shard') {
        f.nx += f.vx * dt; f.ny += f.vy * dt; f.vy += 1.15 * dt; f.rot += f.vr * dt;
      } else if (f.type === 'dust') {
        f.nx += f.vx * dt; f.ny += f.vy * dt; f.vx *= Math.pow(0.15, dt); f.vy *= Math.pow(0.2, dt);
      }
    }
    for (var th = G.threats.length - 1; th >= 0; th--) {
      G.threats[th].t += dt;
      if (G.threats[th].t >= G.threats[th].life) G.threats.splice(th, 1);
    }
    for (var bg = G.beamGlows.length - 1; bg >= 0; bg--) {
      G.beamGlows[bg].t += dt;
      if (G.beamGlows[bg].t >= G.beamGlows[bg].life) G.beamGlows.splice(bg, 1);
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
    var G = this.G, i;
    dt = Math.max(0, Math.min(0.05, dt || 0));
    G.t += dt;
    var frozen = false;
    if (G.hitstop > 0) { G.hitstop = Math.max(0, G.hitstop - dt); frozen = true; }
    if (G.arBackdrop !== G.camMode) {
      var sp = dt * 3.4;
      G.arBackdrop = G.camMode > G.arBackdrop ? Math.min(G.camMode, G.arBackdrop + sp) : Math.max(G.camMode, G.arBackdrop - sp);
    }
    G.flash = Math.max(0, G.flash - dt * 2.3);
    G.shake = Math.max(0, G.shake - dt * 1.9);
    G.hurtT = Math.max(0, G.hurtT - dt);
    for (i = 0; i < G.weapons.length; i++) {
      var ww = G.weapons[i];
      ww.beamCd = Math.max(0, ww.beamCd - dt);
      ww.poseSlamT = Math.max(0, ww.poseSlamT - dt);
    }
    G.beamCd = G.hammer.beamCd;
    G.poseLegoT = Math.max(0, G.poseLegoT - dt);
    G.poseThrustT = Math.max(0, G.poseThrustT - dt);
    G.poseThrowT = Math.max(0, G.poseThrowT - dt);
    G.poseSlamT = Math.max(0, G.poseSlamT - dt);
    G.poseFireT = Math.max(0, G.poseFireT - dt);
    G.dualSlamT = Math.max(0, G.dualSlamT - dt);
    G.legoReadyT = Math.max(0, (G.legoReadyT || 0) - dt);
    // 번개 빔 수명 (동시 발사 목록 + legacy 단일 빔)
    if (G.beams && G.beams.length) {
      for (i = G.beams.length - 1; i >= 0; i--) {
        var bb = G.beams[i];
        bb.t -= dt;
        if (bb.t <= 0) G.beams.splice(i, 1);
      }
    }
    if (G.beam && !G.beam._inList) {
      G.beam.t -= dt;
      if (G.beam.t <= 0) G.beam = null;
    } else if (G.beam && G.beam.t <= 0) {
      G.beam = (G.beams && G.beams.length) ? G.beams[G.beams.length - 1] : null;
    }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) { if (G.combo > 0) this.emit('comboEnd', { combo: G.combo }); G.combo = 0; } }

    this.updateHand(dt);
    this.updateCharge(dt);
    this.updateSpin(dt);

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
      if (G.t - G.lastHurt > CFG.REGEN_DELAY) G.hp = Math.min(CFG.HP_MAX, G.hp + CFG.REGEN_RATE * dt);
    }
    if (!frozen) {
      for (i = 0; i < G.weapons.length; i++) this.updateWeapon(G.weapons[i], dt);
      this.updateSlam(dt);
    }
    this.checkHandSlam(dt);
    this.updateUltimate(dt);
    this.updateFx(dt);
  };

  MPTH.Game = Game;
  MPTH.CFG = CFG;
  MPTH.ENEMIES = ENEMIES;
})(typeof window !== 'undefined' ? window : globalThis);
