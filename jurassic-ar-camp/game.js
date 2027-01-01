/* ============================================================================
   game.js — 쥬라기 정글 AR 캠프: 게임 로직 · UI · 입력 · 크루 · 저장
   ========================================================================== */
(function () {
  'use strict';
  const JAR = (window.JAR = window.JAR || {});
  const E = JAR.engine;
  const DEG = Math.PI / 180;
  const TAU = Math.PI * 2;
  const clamp = E.clamp, lerp = E.lerp, smooth = E.smooth, mod = E.mod, fract = E.fract;
  const $ = (id) => document.getElementById(id);

  /* ============================== 데이터 ============================== */
  const TOOLS = [
    { id: 'bag', name: '가방', icon: 'i-bag' },
    { id: 'lighter', name: '라이터', icon: 'i-lighter' },
    { id: 'hammer', name: '망치', icon: 'i-hammer' },
    { id: 'tranq', name: '마취총', icon: 'i-tranq' },
    { id: 'axe', name: '도끼', icon: 'i-axe' },
    { id: 'lantern', name: '랜턴', icon: 'i-lantern' },
    { id: 'egg', name: '공룡알', icon: 'i-egg' }
  ];

  const FOODS = {
    apple: { id: 'apple', name: '사과', em: '🍎', base: 22, heal: 15, desc: '초식 기본 간식 (+22) · 체력 +15' },
    berry: { id: 'berry', name: '정글 베리', em: '🫐', base: 15, heal: 5, fast: true, desc: '빠르게 던지는 유인용 (+15)' },
    banana: { id: 'banana', name: '바나나', em: '🍌', base: 35, heal: 10, desc: '안킬로·파라사우롤로푸스 대호감 (+35)' },
    sweetpotato: { id: 'sweetpotato', name: '구운 고구마', em: '🍠', base: 40, heal: 35, desc: '초식 대호감 (+40) · 체력 +35' },
    goldenMelon: { id: 'goldenMelon', name: '황금 멜론', em: '🍈', base: 55, heal: 25, rare: true, desc: '희귀 보급품! 초식 친밀도 +55' },
    fernLeaf: { id: 'fernLeaf', name: '신선한 양치잎', em: '🌿', base: 30, heal: 5, desc: '스테고·트리케라 선호 (+30)' },
    rawMeat: { id: 'rawMeat', name: '생고기 미끼', em: '🥩', base: 0, meat: true, desc: '육식 전용 유인 · 길들이기 불가' },
    cookedMeat: { id: 'cookedMeat', name: '구운 고기', em: '🍗', base: 0, meat: true, heal: 45, desc: '체력 +45 · 육식 미끼로도 최고' }
  };
  const FOOD_ORDER = ['apple', 'berry', 'banana', 'sweetpotato', 'goldenMelon', 'fernLeaf', 'rawMeat', 'cookedMeat'];

  const SPECIES = {
    // ===== 초식 (길들이기 가능) =====
    ankylo: {
      id: 'ankylo', name: '안킬로사우루스', diet: 'herb', fav: 'banana', em: '🦕', h: 1.25, speed: 0.5, danger: 0,
      r0: [6.5, 13], angle: '꼬리 곤봉 반격 (넉백)', attack: 'herb_counter',
      codex: '비대칭 혹과 갑옷 판이 덮인 등, 끝에 커다란 꼬리 곤봉. 느긋하지만 자극하면 곤봉을 휘둘러 크게 넉백시킨다.'
    },
    trike: {
      id: 'trike', name: '트리케라톱스', diet: 'herb', fav: 'fernLeaf', em: '🦕', h: 2.0, speed: 0.5, danger: 0,
      r0: [7, 14], angle: '세 뿔 반격 (넉백)', attack: 'herb_counter',
      codex: '거대한 프릴과 세 개의 뿔(눈썹 뿔 2 + 코뿔 1). 화나면 뿔로 들이받아 크게 밀쳐낸다.'
    },
    sinocera: {
      id: 'sinocera', name: '시노케라톱스', diet: 'herb', fav: 'apple', em: '🦕', h: 1.9, speed: 0.5, danger: 0,
      r0: [6.5, 13], angle: '코뿔 반격 (넉백)', attack: 'herb_counter',
      codex: '구멍 난 둥근 프릴과 유난히 큰 코뿔이 트레이드마크. 온순하지만 자극하면 코뿔로 반격한다.'
    },
    stego: {
      id: 'stego', name: '스테고사우루스', diet: 'herb', fav: 'fernLeaf', em: '🦕', h: 2.1, speed: 0.45, danger: 0,
      r0: [7, 14], angle: '꼬리 가시 반격 (넉백)', attack: 'herb_counter',
      codex: '등을 따라 두 줄로 선 골판과 꼬리 가시. 골판은 체온 조절용이라는 설도 있다. 양치잎을 좋아한다.'
    },
    para: {
      id: 'para', name: '파라사우롤로푸스', diet: 'herb', fav: 'banana', em: '🦕', h: 1.95, speed: 0.55, danger: 0,
      r0: [6.5, 13], angle: '없음 (온순·겁 많음)', attack: null,
      codex: '뒤로 길게 뻗은 머리 볏이 특징. 밤에는 볏이 은은하게 발광하는 야광 변종이 나타난다. 바나나를 특히 좋아한다.'
    },
    brachio: {
      id: 'brachio', name: '브라키오사우루스', diet: 'herb', fav: 'sweetpotato', em: '🦕', h: 5.6, speed: 0.2, danger: 0,
      r0: [13, 19], angle: '없음 (온순한 거인)', attack: null, ambient: true,
      codex: '정글 원경에 목을 높이 든 거대한 온순한 거인. 실루엣만으로도 분위기를 압도한다. 구운 고구마에 마음을 연다.'
    },
    // ===== 육식 (절대 길들이기 불가) =====
    rex: {
      id: 'rex', name: '티라노사우루스 렉스', diet: 'carn', em: '🦖', h: 3.15, speed: 1.05, danger: 3,
      r0: [12, 18], angle: '포효 충격파 + 덮치기 물기', attack: 'rex_roar', range: 5.2,
      codex: '거대한 두개골과 이빨, 짧은 두 팔. 붉은 파동을 내뿜는 포효 충격파로 넓은 범위를 흔든 뒤 덮쳐 물어버린다.'
    },
    carno: {
      id: 'carno', name: '카르노타우루스', diet: 'carn', em: '🦖', h: 2.6, speed: 1.3, danger: 2,
      r0: [10, 16], angle: '머리 숙인 일직선 박치기 돌진', attack: 'carno_ram', range: 4.8,
      codex: '눈 위 두 뿔과 짧은 앞다리. 머리를 숙이고 일직선으로 박치기 돌진한다 — 맞으면 강한 넉백과 어지럼이 온다.'
    },
    raptor: {
      id: 'raptor', name: '벨로시랩터', diet: 'carn', em: '🦖', h: 1.4, speed: 1.9, danger: 2,
      r0: [6.5, 11], angle: '풀숲 매복 → 측면 점프 3줄 발톱 할퀴기', attack: 'raptor_scratch', range: 4.2, ambush: true,
      codex: '날렵한 몸과 발톱 낫. 풀숲에 숨어 기다렸다가 측면으로 점프해 세 줄 발톱 자국을 남긴다. 반대쪽으로 회피!'
    },
    dilo: {
      id: 'dilo', name: '딜로포사우루스', diet: 'carn', em: '🦖', h: 1.65, speed: 1.15, danger: 1,
      r0: [8, 13], angle: '목깃 펼치고 초록 독액 뱉기 (화면 가림)', attack: 'dilo_spit', range: 10.5, ranged: true,
      codex: '목깃을 활짝 펼치며 초록 독액을 뱉는다. 맞으면 화면이 독액으로 가려지니 🧽 닦기로 닦아내야 한다.'
    },
    baryonyx: {
      id: 'baryonyx', name: '바리오닉스', diet: 'carn', em: '🦖', h: 2.15, speed: 1.55, danger: 2,
      r0: [8, 13], angle: '물가 갈대 급습 (측면 발톱)', attack: 'bary_lunge', range: 4.4, ambush: true, water: true,
      codex: '긴 악어형 주둥이와 커다란 앞발톱. 물웅덩이 갈대에 숨어 기다렸다가 측면으로 급습한다. 반대쪽으로 회피!'
    },
    spino: {
      id: 'spino', name: '스피노사우루스', diet: 'carn', em: '🦖', h: 3.5, speed: 1.25, danger: 4,
      r0: [13, 18], angle: '소용돌이 휩쓸기 (보스)', attack: 'spino_sweep', range: 5.6, boss: true,
      codex: '등에 거대한 돛 지느러미를 세운 보스급 포식자. 꼬리와 앞발로 넓게 휩쓸어 버린다. 회피가 정답, 방패는 절반만 막는다.'
    }
  };
  const SPECIES_ORDER = ['ankylo', 'trike', 'sinocera', 'stego', 'para', 'brachio', 'rex', 'carno', 'raptor', 'dilo', 'baryonyx', 'spino'];
  const EGG_SPECIES = ['ankylo', 'trike', 'sinocera', 'stego'];

  const ATTACKS = {
    rex_roar: { label: '포효 충격파', telegraph: 2.1, dmg: 28, hint: '🛡 방패! 또는 ◀ ▶ 회피!', shield: 0.25, mode: 'any', shake: 26, ring: true },
    bite: { label: '덮치기 물기', telegraph: 1.05, dmg: 12, hint: '🛡 방패 또는 ◀ ▶ 회피!', shield: 0.15, mode: 'any', shake: 14 },
    raptor_scratch: { label: '측면 발톱 할퀴기', telegraph: 1.55, dmg: 14, hint: '반대쪽으로 회피!', shield: 0.35, mode: 'opp', shake: 13, scratch: true },
    carno_ram: { label: '박치기 돌진', telegraph: 1.75, dmg: 20, hint: '◀ ▶ 회피! 정면 충돌 시 넉백+어지럼', shield: 0.6, mode: 'any', shake: 24, dizzy: 4.2, knock: true },
    bary_lunge: { label: '물가 급습', telegraph: 1.5, dmg: 16, hint: '반대쪽으로 회피!', shield: 0.35, mode: 'opp', shake: 18, knock: true },
    dilo_spit: { label: '초록 독액 뱉기', telegraph: 1.85, dmg: 0, hint: '🛡 방패 또는 ◀ ▶ 회피!', shield: 'block', mode: 'spit', shake: 6, venom: true },
    spino_sweep: { label: '소용돌이 휩쓸기', telegraph: 2.2, dmg: 24, hint: '◀ ▶ 회피! 방패는 피해 절반', shield: 0.5, mode: 'any', shake: 28, dizzy: 2.4, knock: true },
    herb_counter: { label: '꼬리/뿔 반격', telegraph: 0.95, dmg: 8, hint: '◀ ▶ 회피! (또는 🛡 방패)', shield: 0.5, mode: 'any', shake: 16, knock: true }
  };

  const CREW = {
    jihun: { name: '지훈', role: '캡틴 · 공룡 덕후', bg: '#1f4d33', accent: '#8fe06a' },
    taemin: { name: '태민', role: '에이스 · 분위기 메이커', bg: '#4d3a1f', accent: '#ffc65c' },
    seoa: { name: '서아', role: '정찰가 · 침착한 눈', bg: '#1f3a4d', accent: '#7fe8ff' }
  };

  const CREW_IDLE = {
    jihun: [
      '초식은 음식으로 친밀도를 100%까지 올리면 동료가 돼. 육식은 절대 안 돼!',
      '파라사우롤로푸스랑 안킬로는 바나나를 제일 좋아해. 밤에 볏이 빛나는 야광 변종도 있다던데…',
      '스테고랑 트리케라는 양치잎, 시노케라톱스는 사과, 브라키오는 구운 고구마를 좋아해.',
      '마취총으로 재운 초식에게 먹이면 친밀도가 1.5배야. 육식은 재워도 길들일 수 없어!',
      '모닥불을 피우면 밤에 육식이 쉽게 다가오지 못하고, 알 부화도 두 배로 빨라져.',
      '방벽을 세워두면 카르노타우루스의 박치기 돌진을 막아줘. 망치로 수리하는 거 잊지 마.'
    ],
    taemin: [
      '쥬라기 정글 캠프에 어서 와! …아, 나도 오늘 처음 왔지만 말야. ㅋㅋ',
      '고기만 있으면 육식도 잠깐 얌전해져. 길들여지진 않는다고? 쩝, 아쉽네.',
      '물웅덩이 쪽은 평화 구역이야. 왼쪽으로 회피해 가면 육식이 공격을 못 해.',
      '황금 멜론은 보급 상자에서 가끔 나와. 한 번 주면 친밀도가 확 오른다니까?'
    ],
    seoa: [
      '바람 소리가 바뀌었어… 뭔가 다가오는 느낌이야.',
      '물웅덩이 옆은 평화 구역. 왼쪽 끝으로 회피하면 안전해.',
      '밤에는 랜턴을 켜. 풀숲에 숨은 눈이 보일 거야.',
      '보급 상자는 시간이 지나면 다시 나타나. 놓치지 마.'
    ]
  };

  /* ============================== 크루 아바타 SVG ============================== */
  function avatarSvg(who, mood) {
    const C = CREW[who] || CREW.jihun;
    const m = mood || 'normal';
    const skin = '#f2c9a0', skinSh = '#d9a97e';
    let hair = '', extra = '';
    if (who === 'jihun') {
      hair = '<path d="M14 30c0-11 7-19 18-19s18 8 18 19c-3-6-8-8-18-8s-15 2-18 8z" fill="#3a2a1c"/>' +
        '<path d="M12 26c2-11 11-18 20-18s18 7 20 18c0 2-2 4-6 3-4-6-8-8-14-8s-10 2-14 8c-4 1-6-1-6-3z" fill="' + C.accent + '"/>' +
        '<path d="M50 25c4 1 8 1 10-1-1 5-5 7-10 5z" fill="' + C.accent + '" opacity=".85"/>';
    } else if (who === 'taemin') {
      hair = '<path d="M15 30c0-11 7-19 17-19s17 8 17 19c-4-5-7-7-14-7-4 0-8-2-11-1-4 2-7 4-9 8z" fill="#1d1a1a"/>' +
        '<path d="M22 12l6-5 3 5 5-6 4 6 6-3-2 8c-6-4-16-4-22 1z" fill="#2b2626"/>';
    } else {
      hair = '<path d="M14 31c0-12 8-20 18-20s18 8 18 20c-2-5-4-7-8-10 2 3 2 5 1 7-3-6-11-10-19-8-5 1-8 5-10 11z" fill="#2a1f1a"/>' +
        '<path d="M42 12c5-3 10 0 11 6-3 4-7 5-11 3z" fill="#2a1f1a"/>' +
        '<path d="M13 27h38" stroke="' + C.accent + '" stroke-width="4" stroke-linecap="round"/>';
    }
    let ey, mo;
    const eN = '<circle cx="25" cy="33" r="2.6" fill="#1a1410"/><circle cx="39" cy="33" r="2.6" fill="#1a1410"/><circle cx="25.8" cy="32.2" r=".9" fill="#fff"/><circle cx="39.8" cy="32.2" r=".9" fill="#fff"/>';
    const eH = '<path d="M21 34q4-5 8 0M35 34q4-5 8 0" fill="none" stroke="#1a1410" stroke-width="2.4" stroke-linecap="round"/>';
    const eS = '<circle cx="25" cy="33" r="4" fill="#fff"/><circle cx="25" cy="33" r="1.9" fill="#1a1410"/><circle cx="39" cy="33" r="4" fill="#fff"/><circle cx="39" cy="33" r="1.9" fill="#1a1410"/>';
    if (who === 'taemin') { // 선글라스
      ey = '<rect x="17" y="29" width="15" height="8" rx="4" fill="#141414"/><rect x="32" y="29" width="15" height="8" rx="4" fill="#141414"/><path d="M31 32h2" stroke="#141414" stroke-width="2"/>' +
        (m === 'happy' || m === 'wink' ? '<path d="M20 30l4 5M41 30l4 5" stroke="#8fe06a" stroke-width="1.6" stroke-linecap="round"/>' : '<path d="M21 31.5l4-1" stroke="#fff" stroke-width="1.4" opacity=".7" stroke-linecap="round"/>');
    } else if (m === 'happy') { ey = eH; }
    else if (m === 'shocked' || m === 'worried') { ey = eS; if (m === 'worried') ey += '<path d="M19 26l8 3M45 26l-8 3" stroke="#1a1410" stroke-width="2" stroke-linecap="round"/>'; }
    else if (m === 'wink') { ey = '<path d="M21 34q4-5 8 0" fill="none" stroke="#1a1410" stroke-width="2.4" stroke-linecap="round"/><circle cx="39" cy="33" r="2.6" fill="#1a1410"/>'; }
    else { ey = eN; }
    if (m === 'happy') mo = '<path d="M25 41q7 7 14 0" fill="none" stroke="#1a1410" stroke-width="2.4" stroke-linecap="round"/><path d="M27 42.5q5 3.5 10 0z" fill="#a33c3c"/>';
    else if (m === 'worried') mo = '<path d="M26 43q3-2 6 0t6 0" fill="none" stroke="#1a1410" stroke-width="2.2" stroke-linecap="round"/>';
    else if (m === 'shocked') mo = '<ellipse cx="32" cy="43" rx="3.4" ry="4.4" fill="#3a1414"/>';
    else if (m === 'wink') mo = '<path d="M27 42q5 4 10-1" fill="none" stroke="#1a1410" stroke-width="2.4" stroke-linecap="round"/>';
    else mo = '<path d="M26 41q6 5 12 0" fill="none" stroke="#1a1410" stroke-width="2.4" stroke-linecap="round"/>';
    if (who === 'seoa') extra = '<circle cx="46" cy="30" r="5" fill="rgba(127,232,255,.35)" stroke="#1a1410" stroke-width="2"/><circle cx="46" cy="30" r="2" fill="#7fe8ff"/>';
    return '<svg class="avatar" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" data-mood="' + m + '" aria-hidden="true">' +
      '<rect width="64" height="64" fill="' + C.bg + '"/>' +
      '<circle cx="32" cy="62" r="20" fill="' + C.accent + '" opacity=".55"/>' +
      '<path d="M18 60c1-9 7-13 14-13s13 4 14 13z" fill="' + C.accent + '"/>' +
      '<circle cx="32" cy="34" r="16" fill="' + skin + '"/>' +
      '<ellipse cx="46.5" cy="35" rx="2.6" ry="4" fill="' + skinSh + '"/>' +
      hair + ey + mo + extra + '</svg>';
  }

  /* ============================== 상태 ============================== */
  let G = null;
  const ui = {};

  function makeTree(bearing, r, kind, size) {
    return { bearing: bearing, r: r, kind: kind || 'tree', size: size || 4.2, hp: 3, maxHp: 3, regrowAt: 0, phase: Math.random() * 6, shake: 0 };
  }
  function newState() {
    return {
      started: false, over: false, t: 0, tod: 0.13, todSpeed: 1 / 210,
      hp: 100, maxHp: 100,
      cam: { yaw: 0, pitch: 0.02, x: 0, px: 0, pz: 0 }, dragYaw: 0, gyro: false, gyroYaw: 0, gyroBase: null, gyroData: null,
      player: { x: 0, z: 0, vx: 0, vz: 0, runToggle: false, bobAmt: 0, bobX: 0, bobY: 0, step: 0, speed: 0, dist: 0, lastStepSign: 1 },
      joy: { active: false, id: null, fwd: 0, strafe: 0, run: false },
      mv: { fwd: 0, strafe: 0, run: false },
      hand: { swing: 0, kind: '', dur: 0.36, item: 'tranq', emoji: '🍎' },
      gate: { bearing: 6, r: 15.3, wx: 1.6, wz: 15.2 },
      footprints: [],
      bgMode: 'jungle', photoImg: null, photoName: '',
      pond: { bearing: -28, r: 10.5, radius: 4.6 },
      fire: { lit: false, fuel: 0, bearing: 0, r: 5.4 },
      fence: { level: 0, hp: 0, maxHp: 120 },
      tools: { darts: 12, wood: 3, eggReady: 1, eggPlaced: null },
      inv: { apple: 5, berry: 4, banana: 2, sweetpotato: 0, goldenMelon: 0, fernLeaf: 3, rawMeat: 2, cookedMeat: 0 },
      selected: 'tranq', selectedFood: 'apple', lantern: false,
      trees: [makeTree(-44, 9.6, 'tree', 4.4), makeTree(42, 9.2, 'berrytree', 3.9), makeTree(-108, 9.8, 'tree', 4.2), makeTree(104, 9.2, 'tree', 4.0)],
      bushes: [
        { bearing: 17, r: 9.0, kind: 'berry', ready: true, regrowAt: 0, phase: 1.2 },
        { bearing: -72, r: 11.8, kind: 'berry', ready: true, regrowAt: 0, phase: 3.1 },
        { bearing: 155, r: 10.0, kind: 'berry', ready: true, regrowAt: 0, phase: 4.4 },
        { bearing: 29, r: 11.4, kind: 'fern', ready: true, regrowAt: 0, phase: 0.6 },
        { bearing: 70, r: 10.6, kind: 'fern', ready: true, regrowAt: 0, phase: 2.2 },
        { bearing: -135, r: 10.6, kind: 'fern', ready: true, regrowAt: 0, phase: 5.0 }
      ],
      crates: [], dinos: [], companions: [], projectiles: [], floaters: [], rings: [], venom: [], scratches: [],
      nextId: 1, nextCrateAt: 14, nextSpawnAt: 3, spawnCount: 0,
      shieldUntil: 0, shieldCdUntil: 0, dodgeUntil: 0, dodgeCdUntil: 0, dodgeDir: 0, dodgeFromX: 0, dodgeToX: 0,
      throwCdUntil: 0, tranqCdUntil: 0, wipeCdUntil: 0, meleeCdUntil: 0,
      dizzyUntil: 0, shakeAmt: 0, tiltAmt: 0, hitFlash: 0,
      rain: 0, rainTarget: 0, rainUntil: 0, rainNextAt: 100,
      arBackdrop: 0, arTarget: 0,
      crew: { who: null, mood: 'normal', until: 0, priority: 0, queue: [], nextIdleAt: 10 },
      goodHint: { text: '', until: 0 },
      stats: { tamed: 0, survived: 0, dodged: 0, blocked: 0, wiped: 0, distracted: 0, refused: 0, hatched: 0, crates: 0, protected: 0 },
      seen: {}, tamedSet: {}, glowSeen: false,
      bagOpen: false, bagTab: 'inv', bagDirty: true, eggOpen: false, helpOpen: false,
      lastHpWarn: -99, lastNight: 0, ctxFn: null, ctxText: '',
      chimeRun: 0, _labels: []
    };
  }

  /* ============================== 월드 좌표 (걸어 다니기) ============================== */
  // 플레이어는 G.player.x/z (m, 캠프 원점 기준) 에 서 있고 G.cam.yaw 로 시선을 돌린다.
  // 정적 오브젝트(나무·덤불·모닥불·웅덩이·게이트·상자·알)는 wx/wz 로 월드에 고정, 매 프레임 플레이어 기준 bearing/r 로 동기화한다.
  function originWorld(bearing, r) { const b = bearing * DEG; return { wx: Math.sin(b) * r, wz: Math.cos(b) * r }; }
  function anchorWorld(o) {
    if (!o) return o;
    if (o.wx == null || o.wz == null || !isFinite(o.wx) || !isFinite(o.wz)) { const w = originWorld(o.bearing || 0, o.r || 0); o.wx = w.wx; o.wz = w.wz; }
    return o;
  }
  function anchorAll() {
    anchorWorld(G.pond); anchorWorld(G.fire); anchorWorld(G.gate);
    for (let i = 0; i < G.trees.length; i++) anchorWorld(G.trees[i]);
    for (let i = 0; i < G.bushes.length; i++) anchorWorld(G.bushes[i]);
    for (let i = 0; i < G.crates.length; i++) anchorWorld(G.crates[i]);
    if (G.tools.eggPlaced) anchorWorld(G.tools.eggPlaced);
  }
  function syncStatics() {
    const px = G.player.x, pz = G.player.z;
    const upd = function (o) {
      if (!o) return;
      if (o.wx == null || o.wz == null) anchorWorld(o);
      const dx = o.wx - px, dz = o.wz - pz;
      o.bearing = Math.atan2(dx, dz) / DEG;
      o.r = Math.sqrt(dx * dx + dz * dz);
    };
    upd(G.pond); upd(G.fire); upd(G.gate);
    for (let i = 0; i < G.trees.length; i++) upd(G.trees[i]);
    for (let i = 0; i < G.bushes.length; i++) upd(G.bushes[i]);
    for (let i = 0; i < G.crates.length; i++) upd(G.crates[i]);
    if (G.tools.eggPlaced) upd(G.tools.eggPlaced);
  }
  // 동적 개체(공룡·동료): 월드 좌표가 원본, bearing/r 은 플레이어 기준 상대값
  function toRel(e) {
    const dx = e.wx - G.player.x, dz = e.wz - G.player.z;
    e.bearing = Math.atan2(dx, dz) / DEG;
    e.r = Math.sqrt(dx * dx + dz * dz);
  }
  function fromRel(e) {
    const b = e.bearing * DEG;
    e.wx = G.player.x + Math.sin(b) * e.r;
    e.wz = G.player.z + Math.cos(b) * e.r;
  }
  // e를 (tx,tz) 쪽으로 최대 stepDist 만큼 이동. 화면 기준 좌우로 dir(1=오른쪽) 갱신.
  function moveWorld(e, tx, tz, stepDist) {
    const dx = tx - e.wx, dz = tz - e.wz;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < 0.0001 || stepDist <= 0) return 0;
    const st = Math.min(dist, stepDist);
    e.wx += dx / dist * st; e.wz += dz / dist * st;
    const yaw = G.cam.yaw;
    const lat = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    if (Math.abs(lat) > 0.001) e.dir = lat > 0 ? 1 : -1;
    return st;
  }
  function clampWorld(x, z) {
    const d = Math.sqrt(x * x + z * z);
    if (d > 40) { x = x / d * 40; z = z / d * 40; }
    return { x: x, z: z };
  }
  function handAction(kind, dur) {
    if (!G || !G.hand) return;
    G.hand.kind = kind || 'use';
    G.hand.swing = 1;
    G.hand.dur = dur || (kind === 'swing' ? 0.4 : kind === 'throw' ? 0.42 : kind === 'shoot' ? 0.3 : 0.34);
  }
  function addFootprint(side, running) {
    const P = G.player, yaw = G.cam.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    G.footprints.push({ wx: P.x + rx * 0.2 * side + fx * 0.12, wz: P.z + rz * 0.2 * side + fz * 0.12, side: side, t: G.t, life: running ? 8 : 6.5, run: !!running });
    if (G.footprints.length > 90) G.footprints.shift();
    audioPlay('step');
  }

  /* ============================== 저장 ============================== */
  function loadSettings() {
    let s = {};
    try { const raw = window.localStorage && window.localStorage.getItem('jac_settings'); if (raw) s = JSON.parse(raw) || {}; } catch (e) {}
    return s;
  }
  function saveSettings() {
    try {
      if (window.localStorage) window.localStorage.setItem('jac_settings', JSON.stringify({ sound: !!(JAR.audio && JAR.audio.isEnabled()), gyro: !!G.gyro }));
    } catch (e) {}
  }
  function loadRecord() {
    try { const raw = window.localStorage && window.localStorage.getItem('jac_record'); if (raw) return JSON.parse(raw) || {}; } catch (e) {}
    return {};
  }
  function saveRecord() {
    try {
      if (!window.localStorage) return;
      const old = loadRecord();
      window.localStorage.setItem('jac_record', JSON.stringify({
        tamedTotal: (old.tamedTotal || 0) + (G._countedTame || 0),
        bestSurvive: Math.max(old.bestSurvive || 0, Math.round(G.stats.survived)),
        hatchedTotal: (old.hatchedTotal || 0) + (G._countedHatch || 0)
      }));
      G._countedTame = 0; G._countedHatch = 0;
    } catch (e) {}
  }

  /* ============================== UI 빌드 ============================== */
  function buildHotbar() {
    const bar = $('hotbar'); if (!bar) return;
    let html = '';
    for (let i = 0; i < TOOLS.length; i++) {
      const t = TOOLS[i];
      html += '<button class="slot" data-tool="' + t.id + '" aria-label="' + t.name + '">' +
        '<svg class="ic"><use href="#' + t.icon + '"/></svg><span class="lbl">' + t.name + '</span>' +
        (t.id === 'tranq' ? '<span class="cnt" data-cnt="darts">0</span>' : '') +
        (t.id === 'egg' ? '<span class="cnt" data-cnt="egg">0</span>' : '') + '</button>';
    }
    html += '<button class="slot food-slot" data-tool="food" aria-label="음식 선택"><span class="em" data-cnt="foodEm">🍎</span><span class="lbl">음식</span><span class="cnt" data-cnt="food">0</span></button>';
    bar.innerHTML = html;
    bar.addEventListener('click', function (ev) {
      const el = ev.target && ev.target.closest ? ev.target.closest('[data-tool]') : null;
      if (!el) return;
      onSlotClick(el.getAttribute('data-tool'));
    });
  }

  function onSlotClick(id) {
    if (!G.started || G.over) return;
    audioPlay('select');
    if (id === 'bag') { openBag(G.bagTab || 'inv'); return; }
    if (id === 'egg') {
      if (G.tools.eggPlaced) { toast('🥚 알이 이미 모닥불 곁에서 부화 중이에요!'); return; }
      if (G.tools.eggReady <= 0) { toast('🥚 공룡알이 없어요. 보급 상자에서 가끔 나와요.'); return; }
      selectTool('egg'); openEggSheet(); return;
    }
    if (id === 'lantern') { selectTool('lantern'); toggleLantern(); return; }
    if (id === 'food') { selectTool('food'); openBag('inv'); return; }
    selectTool(id);
  }

  function selectTool(id) {
    if (id === 'food') { G.selected = 'food'; }
    else if (TOOLS.some(function (t) { return t.id === id; })) G.selected = id;
    else return;
    G.hand.item = G.selected;
    if (G.selected === 'food' && FOODS[G.selectedFood]) G.hand.emoji = FOODS[G.selectedFood].em;
    G.hand.swing = Math.max(G.hand.swing, 0.55); G.hand.kind = G.hand.kind || 'use';
    handAction('use', 0.24);
    G.bagDirty = true;
    updateHUD();
  }

  function setCrewAvatar(who, mood) {
    const el = $('crewAvatar'); if (!el) return;
    el.innerHTML = avatarSvg(who, mood);
  }

  function crewSay(who, text, opts) {
    opts = opts || {};
    const now = G.t, pr = opts.priority == null ? 1 : opts.priority, dur = opts.dur || 4.6;
    const c = G.crew;
    if (now < c.until && pr < c.priority && !opts.force) {
      if (c.queue.length < 3) c.queue.push({ who: who, text: text, mood: opts.mood || 'normal', priority: pr, dur: dur });
      return false;
    }
    // 같은 문장 반복 방지
    if (c.who === who && c.text === text && now < c.until) return false;
    applyCrew(who, text, opts.mood || 'normal', pr, dur);
    return true;
  }
  function applyCrew(who, text, mood, priority, dur) {
    const C = CREW[who] || CREW.jihun;
    const bub = $('crewBubble');
    const nm = $('crewName'), rl = $('crewRole'), tx = $('crewText');
    G.crew.who = who; G.crew.mood = mood; G.crew.priority = priority; G.crew.until = G.t + dur; G.crew.text = text;
    if (nm) nm.textContent = C.name;
    if (rl) rl.textContent = C.role;
    if (tx) tx.textContent = text;
    setCrewAvatar(who, mood);
    if (bub) { bub.hidden = false; try { bub.style.animation = 'none'; void bub.offsetWidth; bub.style.animation = ''; } catch (e) {} }
  }
  function updateCrew(dt) {
    const c = G.crew;
    if (c.who && G.t >= c.until) {
      if (c.queue.length) {
        const q = c.queue.shift();
        applyCrew(q.who, q.text, q.mood, q.priority, q.dur);
      } else {
        c.who = null; c.priority = 0;
        const b = $('crewBubble'); if (b) b.hidden = true;
      }
    }
    // 잡담
    if (G.t > c.nextIdleAt && !c.who && G.started && !G.over) {
      c.nextIdleAt = G.t + 17 + Math.random() * 12;
      const order = ['jihun', 'taemin', 'seoa'];
      const who = order[(Math.random() * 3) | 0];
      const pool = CREW_IDLE[who];
      crewSay(who, pool[(Math.random() * pool.length) | 0], { mood: 'normal', priority: 0, dur: 4.2 });
    }
  }

  let toastTimer = null;
  function toast(text, cls, ms) {
    const el = $('toast'); if (!el) return;
    el.textContent = text;
    el.className = 'toast' + (cls ? ' ' + cls : '');
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { const e2 = $('toast'); if (e2) e2.hidden = true; }, ms || 2800);
  }
  function goodHint(text, dur) {
    G.goodHint = { text: text, until: G.t + (dur || 1.8) };
  }
  function floater(text, color, x, y, size) {
    if (x == null) x = 0.5;
    if (y == null) y = 0.45;
    G.floaters.push({ text: text, color: color || '#fff3d6', x: x, y: y, t: G.t, life: 1.4, size: size || 15 });
  }
  function floaterAtDino(d, text, color) {
    const pj = E.project(d.bearing, d.r, G.cam, E.VIEW.W, E.VIEW.H, E.horizonFor(G.cam, E.VIEW.H));
    if (pj) floater(text, color, clamp(pj.sx / E.VIEW.W, 0.08, 0.92), clamp((pj.gy - 1.6 * pj.s) / E.VIEW.H, 0.12, 0.8));
    else floater(text, color, 0.5, 0.4);
  }
  function ring(x, y, r0, r1, color, life, w) {
    G.rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, t: G.t, life: life || 0.7, w: w || 4 });
  }
  function audioPlay(name) { try { if (JAR.audio) JAR.audio.play(name); } catch (e) {} }

  /* ============================== 가방/도감/알 시트 ============================== */
  function openBag(tab) {
    if (tab) G.bagTab = tab;
    G.bagOpen = true; G.bagDirty = true;
    const s = $('bagSheet'), b = $('bagBackdrop');
    if (s) s.hidden = false; if (b) b.hidden = false;
    renderBag();
  }
  function closeBag() {
    G.bagOpen = false;
    const s = $('bagSheet'), b = $('bagBackdrop');
    if (s) s.hidden = true; if (b) b.hidden = true;
  }
  function renderBag() {
    const body = $('bagBody'); if (!body) return;
    G.bagDirty = false;
    let html = '';
    const tab = G.bagTab;
    const tabs = document.querySelectorAll ? document.querySelectorAll('.tab-btn') : [];
    for (let i = 0; i < tabs.length; i++) {
      const on = tabs[i].getAttribute('data-tab') === tab;
      if (tabs[i].classList) tabs[i].classList.toggle('is-on', on);
    }
    if (tab === 'inv') {
      html += '<h3 class="sec-title">🍎 음식 — 초식에게 던지거나 내가 먹기 (${8}종)</h3><div class="inv-grid">'.replace('${8}', '8');
      for (let i = 0; i < FOOD_ORDER.length; i++) {
        const f = FOODS[FOOD_ORDER[i]], n = G.inv[f.id] || 0;
        html += '<div class="inv-item"><span class="em">' + f.em + '</span><div class="info"><div class="nm">' + f.name + '</div><div class="ds">' + f.desc + '</div></div>' +
          '<span class="qty">×' + n + '</span><div class="inv-btns">' +
          (f.heal ? '<button class="mini-btn" data-act="eat" data-id="' + f.id + '"' + (n <= 0 ? ' disabled' : '') + '>먹기</button>' : '') +
          '<button class="mini-btn amber" data-act="throw" data-id="' + f.id + '"' + (n <= 0 ? ' disabled' : '') + '>던지기</button>' +
          '</div></div>';
      }
      html += '</div>';
      html += '<h3 class="sec-title">🎒 장비·재료</h3><div class="inv-grid">' +
        invItem('🪵', '장작', '도끼로 나무를 베거나 보급 상자에서 획득', G.tools.wood) +
        invItem('💉', '마취 다트', '마취총 탄약 · 초식 수면/육식 기절용', G.tools.darts) +
        invItem('🥚', '공룡알', '모닥불 곁에서 부화 (안킬로·트리케라·시노케라·스테고)', G.tools.eggReady) +
        invItem('🔨', '방벽 Lv.' + G.fence.level, G.fence.level ? ('내구도 ' + Math.round(G.fence.hp) + ' / ' + G.fence.maxHp) : '망치로 설치 (장작 3)', G.fence.level) +
        '</div>';
      if (G.tools.eggPlaced) html += '<p class="ds" style="margin-top:10px">🥚 부화 중: ' + G.tools.eggPlaced.name + ' — ' + Math.round(G.tools.eggPlaced.progress * 100) + '% (모닥불을 피우면 2배속!)</p>';
    } else if (tab === 'friends') {
      html += '<h3 class="sec-title">💚 함께하는 동료 (' + G.companions.length + ')</h3>';
      if (!G.companions.length) {
        html += '<p class="ds">아직 동료가 없어요. 초식 공룡에게 선호 음식을 던져 친밀도를 100%로 올리거나(마취총으로 재우면 1.5배!), 공룡알을 모닥불 곁에서 부화시켜 보세요.<br><b>육식 공룡은 절대 길들일 수 없어요.</b></p>';
      } else {
        for (let i = 0; i < G.companions.length; i++) {
          const c = G.companions[i];
          const sp = SPECIES[c.species];
          const fav = FOODS[sp.fav];
          html += '<div class="friend-card"><span class="em">' + sp.em + '</span><div class="body"><div class="nm">' + c.name +
            ' <span class="tag herb">초식</span>' + (c.baby ? ' <span class="tag glow">아기</span>' : '') + (c.glow ? ' <span class="tag glow">야광 변종</span>' : '') + '</div>' +
            '<div class="ds">' + sp.codex + '<br>좋아하는 음식: ' + fav.em + ' ' + fav.name + (c.baby ? ' · 다 자라려면 먹이 3번(' + c.growth + '/3)' : '') + '</div>' +
            '<div class="bond-bar"><i style="width:' + clamp(c.bond, 0, 100) + '%"></i></div></div></div>';
        }
      }
      if (G.tools.eggPlaced) {
        const ep = G.tools.eggPlaced;
        html += '<h3 class="sec-title">🥚 부화 중</h3><div class="friend-card"><span class="em">🥚</span><div class="body"><div class="nm">' + ep.name + ' 알</div><div class="ds">진행 ' + Math.round(ep.progress * 100) + '% · 모닥불 곁에서 따뜻하게!</div><div class="bond-bar"><i style="width:' + clamp(ep.progress * 100, 0, 100) + '%"></i></div></div></div>';
      }
      html += '<h3 class="sec-title">🥚 가진 알</h3><p class="ds">' + (G.tools.eggReady > 0 ? '공룡알 ×' + G.tools.eggReady + ' — 공룡알 도구를 눌러 부화시킬 종을 고르세요.' : '가진 알이 없어요. 보급 상자에서 가끔 나와요.') + '</p>';
    } else if (tab === 'codex') {
      html += '<h3 class="sec-title">📖 쥬라기 공룡 도감 (' + Object.keys(G.seen).length + ' / ' + SPECIES_ORDER.length + ')</h3>';
      for (let i = 0; i < SPECIES_ORDER.length; i++) {
        const id = SPECIES_ORDER[i], sp = SPECIES[id];
        const met = !!G.seen[id];
        const tamed = !!G.tamedSet[id];
        const fav = sp.diet === 'herb' ? FOODS[sp.fav] : null;
        if (!met) {
          html += '<div class="codex-card not-met"><span class="em">❓</span><div class="body"><div class="nm">??? <span class="tag locked">미발견</span></div><div class="ds">' +
            (sp.diet === 'herb' ? '초식 공룡 — 정글 어딘가에서 만날 수 있어요.' : '육식 공룡 — 위험한 포식자가 숨어 있어요.') + '</div></div></div>';
          continue;
        }
        html += '<div class="codex-card' + (tamed ? ' is-tamed' : '') + '"><span class="em">' + sp.em + '</span><div class="body"><div class="nm">' + sp.name + ' ' +
          (sp.diet === 'herb' ? '<span class="tag herb">초식 · 길들이기 가능</span>' : '<span class="tag carn">육식 · 길들이기 불가</span>') +
          (sp.boss ? ' <span class="tag boss">보스</span>' : '') + (sp.ambient ? ' <span class="tag herb">원경 거인</span>' : '') +
          (tamed ? ' <span class="tag tamed">★ 길들임</span>' : '') + (id === 'para' && G.glowSeen ? ' <span class="tag glow">야광 변종 확인</span>' : '') + '</div>' +
          '<div class="ds">' + sp.codex + '</div>' +
          '<div class="ds" style="margin-top:4px">🍽 식성: ' + (sp.diet === 'herb' ? '초식' : '육식') + ' · 💚 선호 음식: ' + (fav ? fav.em + ' ' + fav.name : '없음 — 고기 미끼로 시선 돌리기') +
          ' · ⚠️ 공격 패턴: ' + sp.angle + '</div>' +
          (sp.diet === 'carn' ? '<div class="locked-note">🔒 길들이기 불가 — 음식을 줘도 친밀도는 0%. 고기 미끼로 시선을 돌리고, 방패·회피로 버텨요.</div>' : '') +
          '</div></div>';
      }
    }
    body.innerHTML = html;
  }
  function invItem(em, nm, ds, qty) {
    return '<div class="inv-item"><span class="em">' + em + '</span><div class="info"><div class="nm">' + nm + '</div><div class="ds">' + ds + '</div></div><span class="qty">' + qty + '</span></div>';
  }

  function onBagBodyClick(ev) {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!t) return;
    const act = t.getAttribute('data-act'), id = t.getAttribute('data-id');
    audioPlay('tap');
    if (act === 'eat') eatFood(id);
    else if (act === 'throw') { G.selected = 'food'; G.selectedFood = id; closeBag(); toast(FOODS[id].em + ' ' + FOODS[id].name + ' 던지기 준비! 공룡을 탭하거나 [던지기] 버튼을 누르세요.'); updateHUD(); }
    G.bagDirty = true; if (G.bagOpen) renderBag();
  }

  function openEggSheet() {
    G.eggOpen = true;
    const list = $('eggList');
    if (list) {
      let html = '';
      for (let i = 0; i < EGG_SPECIES.length; i++) {
        const sp = SPECIES[EGG_SPECIES[i]], fav = FOODS[sp.fav];
        html += '<button class="egg-card" data-egg="' + sp.id + '"><span class="em">🥚</span><div><div class="nm">' + sp.name + '</div><div class="ds">선호 음식 ' + fav.em + ' ' + fav.name + ' · 모닥불 곁에서 24초(불 켜면 12초)</div></div><span class="go">부화 ▶</span></button>';
      }
      list.innerHTML = html;
      list.addEventListener('click', function (ev) {
        const t = ev.target && ev.target.closest ? ev.target.closest('[data-egg]') : null;
        if (!t) return;
        placeEgg(t.getAttribute('data-egg'));
        closeEggSheet();
      });
    }
    const s = $('eggSheet'), b = $('eggBackdrop');
    if (s) s.hidden = false; if (b) b.hidden = false;
  }
  function closeEggSheet() {
    G.eggOpen = false;
    const s = $('eggSheet'), b = $('eggBackdrop');
    if (s) s.hidden = true; if (b) b.hidden = true;
  }
  function placeEgg(speciesId) {
    if (!SPECIES[speciesId] || SPECIES[speciesId].diet !== 'herb') return false;
    if (G.tools.eggPlaced) { toast('🥚 이미 부화 중인 알이 있어요!'); return false; }
    if (G.tools.eggReady <= 0) { toast('🥚 공룡알이 없어요.'); return false; }
    G.tools.eggReady--;
    const sp = SPECIES[speciesId];
    anchorWorld(G.fire);
    G.tools.eggPlaced = { species: speciesId, name: sp.name, wx: G.fire.wx + 0.75, wz: G.fire.wz - 0.9, bearing: 4, r: 6.2, progress: 0, phase: Math.random() * 6 };
    syncStatics();
    handAction('use');
    toast('🥚 ' + sp.name + ' 알을 모닥불 곁에 놓았다! 라이터로 불을 피우면 2배 빠르게 부화해요.', 'good', 3600);
    audioPlay('select');
    G.bagDirty = true;
    crewSay('jihun', '좋아! 알은 따뜻할수록 빨리 깨어. 모닥불을 피워 줘!', { mood: 'happy', priority: 1 });
    updateHUD();
    return true;
  }

  function openHelp() {
    G.helpOpen = true;
    const s = $('helpSheet'), b = $('helpBackdrop');
    if (s) s.hidden = false; if (b) b.hidden = false;
    const gb = $('btnGyro'); if (gb) gb.textContent = '📱 자이로 시선: ' + (G.gyro ? '켜짐' : '꺼짐');
  }
  function closeHelp() {
    G.helpOpen = false;
    const s = $('helpSheet'), b = $('helpBackdrop');
    if (s) s.hidden = true; if (b) b.hidden = true;
  }

  /* ============================== 사진 배경 (내 방/밖 사진) ============================== */
  function downscaleDataUrl(img, maxDim) {
    try {
      if (typeof document === 'undefined' || !document.createElement) return null;
      const iw = img.width || img.naturalWidth || 0, ih = img.height || img.naturalHeight || 0;
      if (!iw || !ih) return null;
      const sc = Math.min(1, maxDim / Math.max(iw, ih));
      const cw = Math.max(1, Math.round(iw * sc)), ch = Math.max(1, Math.round(ih * sc));
      const cv = document.createElement('canvas');
      if (!cv || !cv.getContext) return null;
      cv.width = cw; cv.height = ch;
      const c2 = cv.getContext('2d'); if (!c2 || !c2.drawImage) return null;
      c2.drawImage(img, 0, 0, cw, ch);
      return cv.toDataURL ? cv.toDataURL('image/jpeg', 0.58) : null;
    } catch (e) { return null; }
  }
  function updateBgUI() {
    if (!G) return;
    const st = $('bgStatus');
    if (st) {
      st.textContent = (G.bgMode === 'photo' && G.photoImg)
        ? ('🖼 사진 배경 사용 중' + (G.photoName ? ' · ' + G.photoName : ''))
        : (G.photoImg ? '🌿 정글 배경 사용 중 (불러온 사진은 저장돼 있어요)' : '🌿 정글 배경 사용 중 — 내 방·밖 사진을 불러오면 그 공간에 공룡이 살아요!');
    }
    const bj = $('btnJungleBg'); if (bj && bj.classList) bj.classList.toggle('is-on', G.bgMode !== 'photo');
    const bp = $('btnPhotoBg'); if (bp && bp.classList) bp.classList.toggle('is-on', G.bgMode === 'photo');
    const bc = $('btnClearPhoto'); if (bc) bc.hidden = !G.photoImg;
  }
  function openBg() { if (!G) return; G.bgOpen = true; const s = $('bgSheet'), b = $('bgBackdrop'); if (s) s.hidden = false; if (b) b.hidden = false; updateBgUI(); }
  function closeBg() { if (!G) return; G.bgOpen = false; const s = $('bgSheet'), b = $('bgBackdrop'); if (s) s.hidden = true; if (b) b.hidden = true; }
  function applyPhotoFile(file) {
    if (!G || !file) return false;
    try {
      if (typeof FileReader === 'undefined' || typeof Image === 'undefined') { toast('이 환경에서는 사진을 불러올 수 없어요.', 'warn'); return false; }
      const reader = new FileReader();
      reader.onload = function () {
        const url = String(reader.result || '');
        if (!url) return;
        const img = new Image();
        img.onload = function () {
          if (!G) return;
          G.photoImg = img; G.photoName = (file && file.name) || '내 사진'; G.bgMode = 'photo';
          try {
            const small = downscaleDataUrl(img, 480) || url;
            if (window.localStorage) window.localStorage.setItem('jac_photo', JSON.stringify({ data: small, name: G.photoName }));
          } catch (e) {}
          toast('🖼 내 사진이 배경이 되었어요! 이제 이 공간에 공룡이 살아요.', 'good', 3200);
          audioPlay('chime'); handAction('use', 0.3);
          updateBgUI();
        };
        img.onerror = function () { toast('사진을 불러오지 못했어요. 다른 사진을 골라 주세요.', 'warn'); };
        img.src = url;
      };
      reader.onerror = function () { toast('사진을 읽지 못했어요. 다른 사진으로 해 보세요.', 'warn'); };
      reader.readAsDataURL(file);
      return true;
    } catch (e) { toast('이 환경에서는 사진을 불러올 수 없어요.', 'warn'); return false; }
  }
  function loadPhotoFromStorage() {
    try {
      if (typeof Image === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem('jac_photo'); if (!raw) return;
      const o = JSON.parse(raw); if (!o || !o.data) return;
      const img = new Image();
      img.onload = function () { if (G && !G.photoImg) { G.photoImg = img; G.photoName = o.name || '내 사진'; G.bgMode = 'photo'; updateBgUI(); } };
      img.src = o.data;
    } catch (e) {}
  }
  function setJungleBg() {
    if (!G) return;
    G.bgMode = 'jungle'; audioPlay('tap'); updateBgUI();
    toast(G.photoImg ? '🌿 정글 배경으로 돌아왔어요. (사진은 저장돼 있어요)' : '🌿 정글 배경으로 돌아왔어요.');
  }
  function usePhotoBg() {
    if (!G) return false;
    if (!G.photoImg) { toast('먼저 📷 사진 고르기로 내 사진을 불러와 주세요.'); return false; }
    G.bgMode = 'photo'; audioPlay('tap'); updateBgUI(); toast('🖼 사진 배경으로 전환!'); return true;
  }
  function clearPhoto() {
    if (!G) return;
    G.photoImg = null; G.bgMode = 'jungle'; G.photoName = '';
    try { if (window.localStorage) window.localStorage.removeItem('jac_photo'); } catch (e) {}
    updateBgUI(); toast('🗑 사진 배경을 지웠어요.');
  }

  /* ============================== HUD ============================== */
  let lastChips = '', lastCtxText = '', lastHint = '';
  function updateHUD() {
    if (!G) return;
    if (G.hand) { G.hand.item = G.selected; if (G.selected === 'food' && FOODS[G.selectedFood]) G.hand.emoji = FOODS[G.selectedFood].em; }
    const br = $('btnRun'); if (br && br.classList) br.classList.toggle('is-on', !!(G.player && G.player.runToggle));
    const hpPct = clamp(G.hp / G.maxHp, 0, 1) * 100;
    const fill = $('hpFill'); if (fill) fill.style.width = hpPct.toFixed(1) + '%';
    const num = $('hpNum'); if (num) num.textContent = Math.max(0, Math.round(G.hp));
    const wrap = $('hpNum') && $('hpNum').parentNode; if (wrap && wrap.classList) wrap.classList.toggle('low', G.hp < 35);
    const ti = E.timeInfo(G.tod);
    const ico = $('todIcon'); if (ico) ico.textContent = ti.icon;
    const lab = $('todLabel'); if (lab) lab.textContent = ti.label;

    // 핫바
    const slots = document.querySelectorAll ? document.querySelectorAll('#hotbar .slot') : [];
    for (let i = 0; i < slots.length; i++) {
      const tid = slots[i].getAttribute('data-tool');
      if (slots[i].classList) slots[i].classList.toggle('is-on', (tid === 'food' ? G.selected === 'food' : (G.selected === tid && tid !== 'lantern')) || (tid === 'lantern' && G.lantern));
    }
    const cnts = {
      darts: G.tools.darts, egg: G.tools.eggReady, food: G.inv[G.selectedFood] || 0
    };
    for (const k in cnts) {
      const el = document.querySelector ? document.querySelector('[data-cnt="' + k + '"]') : null;
      if (el) { el.textContent = cnts[k]; if (el.classList) el.classList.toggle('zero', cnts[k] <= 0); }
    }
    const fem = document.querySelector ? document.querySelector('[data-cnt="foodEm"]') : null;
    if (fem) fem.textContent = FOODS[G.selectedFood].em;

    // 방어 버튼 상태
    const shieldOn = G.t < G.shieldUntil, shieldCd = G.t < G.shieldCdUntil && !shieldOn;
    const bs = $('btnShield'); if (bs && bs.classList) { bs.classList.toggle('is-on', shieldOn); bs.classList.toggle('is-cd', shieldCd); }
    const dCd = G.t < G.dodgeCdUntil;
    const dl = $('btnDodgeL'), dr = $('btnDodgeR');
    if (dl && dl.classList) dl.classList.toggle('is-cd', dCd);
    if (dr && dr.classList) dr.classList.toggle('is-cd', dCd);
    const bw = $('btnWipe'); if (bw) bw.hidden = !(G.venom && G.venom.length);

    // 상태 칩
    let chips = '';
    const ti2 = E.timeInfo(G.tod);
    if (G.fire.lit && G.fire.fuel > 0) chips += '<span class="chip fire">🔥 모닥불 ' + Math.ceil(G.fire.fuel) + '초</span>';
    if (G.lantern) chips += '<span class="chip lantern">🏮 랜턴 켜짐</span>';
    if (G.fence.level > 0) chips += '<span class="chip fence">🪵 방벽 Lv.' + G.fence.level + ' ' + Math.round(G.fence.hp) + '/' + G.fence.maxHp + '</span>';
    if (inPeace()) chips += '<span class="chip peace">💧 평화 구역</span>';
    if (G.t < G.dizzyUntil) chips += '<span class="chip dizzy">💫 어지럼!</span>';
    if (G.venom.length) chips += '<span class="chip danger">☠️ 독액 ' + G.venom.length + ' — 닦아내세요!</span>';
    if (ti2.night > 0.5) chips += '<span class="chip">🌙 밤 · 육식 활발</span>';
    if (chips !== lastChips) {
      lastChips = chips;
      const ce = $('statusChips'); if (ce) ce.innerHTML = chips;
    }

    // 공격 힌트 배너
    let hintHtml = null, hintFull = false;
    if (G.t < G.goodHint.until && G.goodHint.text) {
      hintHtml = '<span>' + G.goodHint.text + '</span>';
    } else {
      let hurry = null;
      for (let i = 0; i < G.dinos.length; i++) {
        const d = G.dinos[i];
        if (d.telegraph && d.state === 'telegraph') {
          if (!hurry || d.telegraph.p > hurry.telegraph.p) hurry = d;
        }
      }
      if (hurry) {
        const a = ATTACKS[hurry.telegraph.type];
        let extra = '';
        if (a.mode === 'opp') extra = ' — ' + (hurry.telegraph.side < 0 ? '왼쪽' : '오른쪽') + '에서! 반대쪽으로!';
        hintHtml = '<span>⚠️ ' + hurry.name + ' · ' + a.label + extra + ' <b>' + a.hint + '</b></span>';
        const hf = $('hintFill'); if (hf) hf.style.width = ((1 - hurry.telegraph.p) * 100).toFixed(1) + '%';
      }
    }
    const hb = $('hintBanner');
    if (hb) {
      if (hintHtml) {
        hb.hidden = false;
        if (hb.classList) hb.classList.toggle('good', !!(G.t < G.goodHint.until && G.goodHint.text && !hurry0()));
        if (hintHtml !== lastHint) { lastHint = hintHtml; const ht = $('hintText'); if (ht) ht.innerHTML = hintHtml; const hfill = $('hintFill'); if (hfill && !(G.t < G.goodHint.until)) hfill.style.width = '100%'; }
      } else if (!hb.hidden) { hb.hidden = true; lastHint = ''; }
    }

    // 문맥 행동 버튼
    const ctx = computeCtx();
    const ctxText = ctx ? ctx.text : '';
    const cbtn = $('ctxAction');
    if (cbtn) {
      cbtn.hidden = !ctx;
      if (ctx && ctxText !== lastCtxText) { cbtn.textContent = ctxText; lastCtxText = ctxText; }
      if (!ctx) lastCtxText = '';
    }
    G.ctxFn = ctx ? ctx.fn : null;
  }
  function hurry0() { for (let i = 0; i < G.dinos.length; i++) { const d = G.dinos[i]; if (d.telegraph && d.state === 'telegraph') return true; } return false; }

  function relDir(bearing) {
    const rel = ((bearing - G.cam.yaw / DEG + 540) % 360) - 180;
    const mag = Math.abs(rel);
    if (mag > 125) return '뒤쪽';
    if (rel < -22) return mag > 75 ? '왼쪽 뒤' : '왼쪽';
    if (rel > 22) return mag > 75 ? '오른쪽 뒤' : '오른쪽';
    return '정면';
  }
  function inPeace() {
    const p = G.pond, P = G.player;
    if (!p || !P) return false;
    anchorWorld(p);
    const dx = P.x - p.wx, dz = P.z - p.wz;
    return dx * dx + dz * dz <= (p.radius * 1.02) * (p.radius * 1.02);
  }

  function nearestDino(filter) {
    let best = null, bd = 1e9;
    for (let i = 0; i < G.dinos.length; i++) {
      const d = G.dinos[i];
      if (d.state === 'gone') continue;
      if (filter && !filter(d)) continue;
      // 시야 앞쪽 우선
      const rel = Math.abs(((d.bearing - G.cam.yaw / DEG + 540) % 360) - 180);
      const score = d.r + rel * 0.06;
      if (score < bd) { bd = score; best = d; }
    }
    return best;
  }
  function nearestCompanion() {
    let best = null, bd = 1e9;
    for (let i = 0; i < G.companions.length; i++) {
      const c = G.companions[i], sc = c.r + Math.abs(c.bearing) * 0.03;
      if (sc < bd) { bd = sc; best = c; }
    }
    return best;
  }
  function nearestTree() {
    let best = null, bd = 1e9;
    for (let i = 0; i < G.trees.length; i++) {
      const t = G.trees[i];
      if (t.hp <= 0) continue;
      const rel = Math.abs(((t.bearing - G.cam.yaw / DEG + 540) % 360) - 180);
      if (rel > 80) continue;
      const sc = t.r + rel * 0.04;
      if (sc < bd) { bd = sc; best = t; }
    }
    return best;
  }

  function computeCtx() {
    if (!G.started || G.over) return null;
    const sel = G.selected;
    if (sel === 'lighter') {
      if (!G.fire.lit) return { text: '🔥 모닥불 피우기 (장작 1 · 보유 ' + G.tools.wood + ')', fn: useLighter };
      if (G.fire.fuel < 42) return { text: '🔥 장작 넣기 (보유 ' + G.tools.wood + ')', fn: useLighter };
      return null;
    }
    if (sel === 'hammer') {
      if (G.fence.level === 0) return { text: '🔨 방벽 설치 (장작 3 · 보유 ' + G.tools.wood + ')', fn: useHammer };
      if (G.fence.hp < G.fence.maxHp) return { text: '🔨 방벽 수리 (장작 1 · 보유 ' + G.tools.wood + ')', fn: useHammer };
      if (G.fence.level < 3) return { text: '⬆️ 방벽 강화 Lv.' + (G.fence.level + 1) + ' (장작 2)', fn: useHammer };
      return null;
    }
    if (sel === 'axe') {
      const tr = nearestTree();
      if (tr) return { text: '🪓 나무 베기 (+장작)', fn: function () { chopTree(tr); } };
      return null;
    }
    if (sel === 'tranq') {
      const d = nearestDino();
      if (d) return { text: '🎯 마취총: ' + d.name + ' (다트 ' + G.tools.darts + ')', fn: function () { shootDart(d); } };
      return null;
    }
    if (sel === 'egg') {
      if (!G.tools.eggPlaced && G.tools.eggReady > 0) return { text: '🥚 알 부화시키기 (보유 ' + G.tools.eggReady + ')', fn: openEggSheet };
      return null;
    }
    if (sel === 'food') {
      const d = nearestDino();
      if (d && (G.inv[G.selectedFood] || 0) > 0) return { text: FOODS[G.selectedFood].em + ' ' + FOODS[G.selectedFood].name + ' 던지기: ' + d.name + ' (' + G.inv[G.selectedFood] + '개)', fn: function () { throwFoodAt(G.selectedFood, d); } };
      return null;
    }
    return null;
  }

  /* ============================== 스폰 ============================== */
  function makeDino(speciesId, opts) {
    opts = opts || {};
    const sp = SPECIES[speciesId];
    const r0 = opts.r != null ? opts.r : lerp(sp.r0[0], sp.r0[1], Math.random());
    const viewYaw = G.cam.yaw / DEG;
    let bearing = opts.bearing != null ? opts.bearing : (viewYaw + Math.random() * 200 - 100);
    if (sp.water && opts.bearing == null) bearing = viewYaw - 28 + (Math.random() * 36 - 18);
    const w0 = (opts.wx != null && opts.wz != null) ? { wx: opts.wx, wz: opts.wz }
      : { wx: G.player.x + Math.sin(bearing * DEG) * r0, wz: G.player.z + Math.cos(bearing * DEG) * r0 };
    const d = {
      id: G.nextId++, species: speciesId, name: sp.name, diet: sp.diet,
      bearing: bearing, r: r0, baseR: r0, r0: r0,
      wx: w0.wx, wz: w0.wz, homeX: w0.wx, homeZ: w0.wz, wtX: w0.wx, wtZ: w0.wz, wtUntil: 0, pauseUntil: 0,
      lookAt: false, alertT: 0, grazing: false,
      dir: Math.random() < 0.5 ? -1 : 1, face: 'side', state: 'roam', stateT: 0,
      phase: Math.random() * 6.28, moveAmt: 0.35, speed: sp.speed,
      tranq: 0, tranqT: -9, affinity: 0, bond: 0, baby: false, growth: 0,
      sleepUntil: 0, distractUntil: 0, distractBearing: 0, distractR: 0, distractWx: null, distractWz: null, angryUntil: 0,
      telegraph: null, cooldown: G.t + 2.5 + Math.random() * 3, recoverUntil: 0,
      hitT: 0, glow: false, ambush: false, revealed: false, ambushT: 0,
      attackCount: 0, lastAtk: null, interceptCd: 0, tamed: false, spawnT: G.t
    };
    if (speciesId === 'para' && opts.glow) { d.glow = true; }
    else if (speciesId === 'para' && opts.allowGlow !== false && G.tod > 0.5 && Math.random() < 0.45) d.glow = true;
    if (sp.ambush && opts.ambush) {
      d.ambush = true; d.revealed = false;
      d.state = 'ambush';
      if (sp.water) {
        anchorWorld(G.pond);
        d.wx = G.pond.wx + (Math.random() * 6 - 3); d.wz = G.pond.wz + (Math.random() * 6 - 3);
      } else {
        const side = Math.random() < 0.5 ? -1 : 1;
        const bb = side * (44 + Math.random() * 26), rr = 5.8 + Math.random() * 2.2;
        d.wx = G.player.x + Math.sin(bb * DEG) * rr; d.wz = G.player.z + Math.cos(bb * DEG) * rr;
      }
      d.ambushT = 6.5 + Math.random() * 5.5;
    }
    toRel(d);
    d.homeX = d.wx; d.homeZ = d.wz; d.wtX = d.wx; d.wtZ = d.wz;
    // 도감 등록
    if (!G.seen[speciesId]) {
      G.seen[speciesId] = true;
      if (d.glow) G.glowSeen = true;
      const sp2 = SPECIES[speciesId];
      if (!opts.quiet) crewSay('jihun', '도감에 등록! ' + sp2.name + (d.glow ? ' — 볏이 빛나는 야광 변종이다!' : ' — ' + sp2.codex.split('.')[0] + '.'), { mood: 'happy', priority: 2, dur: 5.2 });
    } else if (d.glow && !G.glowSeen) {
      G.glowSeen = true;
      crewSay('jihun', '저기! 파라사우롤로푸스 야광 변종이야. 볏이 은은하게 빛나… 신기하네!', { mood: 'happy', priority: 2 });
    }
    G.dinos.push(d);
    return d;
  }

  function pickCarnivore() {
    const night = E.timeInfo(G.tod).night;
    const roll = Math.random();
    if (night > 0.5 && roll < 0.10) return 'spino';
    if (roll < 0.26) return 'carno';
    if (roll < 0.5) return 'rex';
    if (roll < 0.72) return 'raptor';
    if (roll < 0.86) return 'baryonyx';
    return 'dilo';
  }
  function pickHerbivore() {
    const roll = Math.random();
    if (roll < 0.22) return 'ankylo';
    if (roll < 0.42) return 'trike';
    if (roll < 0.6) return 'sinocera';
    if (roll < 0.76) return 'stego';
    if (roll < 0.92) return 'para';
    return 'brachio';
  }

  function updateSpawns(dt) {
    const night = E.timeInfo(G.tod).night;
    const wild = G.dinos.filter(function (d) { return d.state !== 'gone'; });
    const herbN = wild.filter(function (d) { return d.diet === 'herb'; }).length;
    const carnN = wild.filter(function (d) { return d.diet === 'carn'; }).length;
    const maxHerb = 4, maxCarn = night > 0.5 ? 3 : 1;
    const hasBrachio = wild.some(function (d) { return d.species === 'brachio'; });
    const viewYaw = G.cam.yaw / DEG;
    if (G.t >= G.nextSpawnAt) {
      G.nextSpawnAt = G.t + 3.5 + Math.random() * 3;
      if (herbN < maxHerb) {
        let sp = pickHerbivore();
        if (sp === 'brachio' && hasBrachio) sp = 'para';
        // 시야 가장자리 너머에서 등장
        makeDino(sp, { r: SPECIES[sp].r0[1] + 0.6, bearing: viewYaw + Math.random() * 180 - 90 });
      } else if (carnN < maxCarn && (night > 0.25 || G.stats.survived > 25 || Math.random() < 0.35)) {
        const sp = pickCarnivore();
        const opts = { r: SPECIES[sp].r0[1] + 0.6, bearing: viewYaw + (Math.random() < 0.5 ? -1 : 1) * (45 + Math.random() * 55) };
        if (SPECIES[sp].ambush && Math.random() < 0.55) opts.ambush = true;
        makeDino(sp, opts);
      }
    }
    // 보급 상자
    if (G.t >= G.nextCrateAt && G.crates.length < 2) {
      G.nextCrateAt = G.t + 38 + Math.random() * 18;
      const b = viewYaw + Math.random() * 190 - 95, rr = 8 + Math.random() * 4.5;
      const w = { wx: G.player.x + Math.sin(b * DEG) * rr, wz: G.player.z + Math.cos(b * DEG) * rr };
      const c = { bearing: b, r: rr, wx: w.wx, wz: w.wz, phase: Math.random() * 6 };
      G.crates.push(c);
      syncStatics();
      crewSay('seoa', '보급 상자 발견! ' + relDir(c.bearing) + ' 쪽이야.', { mood: 'normal', priority: 1, dur: 4.2 });
      audioPlay('crate');
    }
  }

  function findDino(id) { for (let i = 0; i < G.dinos.length; i++) if (G.dinos[i].id === id) return G.dinos[i]; return null; }

  /* ============================== 전투/공격 해석 ============================== */
  function startTelegraph(d, type, side) {
    const A = ATTACKS[type];
    if (!A || d.state === 'sleep') return;
    const sp = SPECIES[d.species];
    d.state = 'telegraph'; d.stateT = 0;
    d.telegraph = { type: type, side: side || 1, p: 0, dur: A.telegraph };
    d.face = 'front';
    d.lastAtk = type;
    if (type === 'raptor_scratch' || type === 'bary_lunge') {
      d.telegraph.side = d.telegraph.side < 0 ? -1 : 1;
      d.bearing = d.telegraph.side * 46 + (Math.random() * 8 - 4);
      d.r = Math.min(d.r, 6.4);
      if (d.wx != null) fromRel(d); // 월드 좌표에도 측면 위치 반영
    }
    if (type === 'rex_roar') { audioPlay('roar'); }
    else if (type === 'dilo_spit') audioPlay('growl');
    else audioPlay('growl');
    // 크루 경고
    const sideTxt = d.telegraph.side < 0 ? '왼쪽' : '오른쪽';
    switch (type) {
      case 'rex_roar': crewSay('jihun', '티라노가 온다! 포효 충격파 — 🛡 방패를 들거나 ◀▶ 옆으로 피해!', { mood: 'shocked', priority: 3, dur: 3.2 }); break;
      case 'carno_ram': crewSay('seoa', '카르노타우루스, 머리 숙이고 돌진해. 옆으로 비켜!', { mood: 'worried', priority: 3, dur: 3 }); break;
      case 'raptor_scratch': crewSay('seoa', '…' + sideTxt + ' 풀숲이 흔들려. 랩터야! 반대쪽으로 피해.', { mood: 'worried', priority: 3, dur: 3 }); break;
      case 'bary_lunge': crewSay('seoa', '물가가 출렁여… 바리오닉스야! ' + sideTxt + '에서 와 — 반대쪽으로!', { mood: 'worried', priority: 3, dur: 3 }); break;
      case 'dilo_spit': crewSay('seoa', '딜로포사우루스가 목깃을 펼쳤어. 🛡 방패 올려!', { mood: 'worried', priority: 3, dur: 3 }); break;
      case 'spino_sweep': crewSay('jihun', '스피노사우루스?! 등 돛이 활짝 폈어 — 회피가 답이야!', { mood: 'shocked', priority: 3, dur: 3.2 }); break;
      case 'herb_counter': crewSay('taemin', '아야! 초식을 자극했어 — 꼬리/뿔이 온다, 비켜!', { mood: 'shocked', priority: 2, dur: 2.8 }); break;
      case 'bite': crewSay('taemin', '붙었어! 방패 들어!', { mood: 'shocked', priority: 3, dur: 2.4 }); break;
      default: break;
    }
  }

  function resolveAttack(d) {
    const atk = d.telegraph;
    if (!atk) return null;
    const A = ATTACKS[atk.type];
    const sp = SPECIES[d.species];
    const now = G.t;
    const shieldActive = now < G.shieldUntil;
    const dodgeActive = now < G.dodgeUntil;
    const dodgeDir = G.dodgeDir;
    const peace = inPeace();
    let dmg = 0, result = 'hit', note = '';

    if (peace) {
      result = 'peace'; note = '💧 평화 구역 — 공격이 멈췄다!';
    } else if (atk.type === 'carno_ram' && G.fence.level > 0 && G.fence.hp > 0) {
      result = 'fence';
      G.fence.hp = Math.max(0, G.fence.hp - 45);
      dmg = 0;
      note = G.fence.hp <= 0 ? '🧱 방벽이 부서졌다! 망치로 수리하자!' : '🧱 방벽이 박치기를 막았다! (' + Math.round(G.fence.hp) + '/' + G.fence.maxHp + ')';
      G.shakeAmt = Math.max(G.shakeAmt, 12);
      audioPlay('hammer');
      floater('🛡 방벽!', '#ffe0a8', 0.5, 0.55, 17);
    } else if (atk.type === 'dilo_spit') {
      if (shieldActive) { result = 'blocked'; note = '🛡 독액을 방패로 막았다!'; audioPlay('block'); G.stats.blocked++; }
      else if (dodgeActive) { result = 'dodged'; note = '💨 독액을 피했다!'; G.stats.dodged++; }
      else { result = 'hit'; addVenom(); note = '☠️ 독액이 화면을 가렸다! 🧽 닦기로 닦아내자!'; G.shakeAmt = Math.max(G.shakeAmt, A.shake); }
    } else if (A.mode === 'opp') {
      if (shieldActive) { result = 'blocked'; dmg = Math.round(A.dmg * A.shield); note = '🛡 방패로 막았다! (피해 ' + dmg + ')'; G.stats.blocked++; }
      else if (dodgeActive && dodgeDir === -atk.side) { result = 'dodged'; note = '💨 ' + (atk.side < 0 ? '오른쪽' : '왼쪽') + '으로 회피 성공!'; G.stats.dodged++; }
      else { result = 'hit'; dmg = A.dmg; note = ''; }
    } else {
      if (dodgeActive) { result = 'dodged'; note = '💨 회피 성공!'; G.stats.dodged++; }
      else if (shieldActive) { result = 'blocked'; dmg = Math.round(A.dmg * (typeof A.shield === 'number' ? A.shield : 0)); note = '🛡 방패로 막았다! (피해 ' + dmg + ')'; G.stats.blocked++; }
      else { result = 'hit'; dmg = A.dmg; note = ''; }
    }

    if (result === 'hit' || (result === 'blocked' && dmg > 0)) {
      if (dmg > 0) { G.hp = Math.max(0, G.hp - dmg); G.hitFlash = 1; G.shakeAmt = Math.max(G.shakeAmt, A.shake); audioPlay('hurt'); floater('-' + dmg + ' ❤️', '#ff8f80', 0.5, 0.32, 20); }
    }
    if (result === 'hit') {
      if (A.scratch) { G.scratches.push({ t: G.t, side: atk.side < 0 ? -1 : 1, life: 4.4 }); audioPlay('scratch'); crewSay('seoa', '발톱에 긁혔다! 반대쪽으로 피해야 해!', { mood: 'worried', priority: 2 }); }
      if (A.venom) audioPlay('splat');
      if (A.dizzy) { G.dizzyUntil = G.t + A.dizzy; }
      if (A.knock) { knockPlayer(atk.side || 1); }
      if (A.ring) { ring(0.5, 0.52, 0.08, 0.75, '#ff5a3a', 0.75, 6); audioPlay('roar'); }
      if (!note) note = '💥 ' + d.name + '의 ' + A.label + '! 피해 ' + dmg;
      if (atk.type === 'rex_roar' || atk.type === 'carno_ram' || atk.type === 'spino_sweep') audioPlay('chomp');
      crewSay('seoa', '맞았어! 체력 확인해.' + (G.hp < 40 ? ' 빨리 회복해야 해!' : ''), { mood: 'worried', priority: 2, dur: 3.2 });
    } else if (result === 'dodged') {
      goodHint('💨 ' + note, 1.5);
      if (Math.random() < 0.7) crewSay('taemin', '방금 그 회피, 예술이었는데? ㅋㅋ', { mood: 'happy', priority: 1, dur: 3 });
    } else if (result === 'blocked') {
      goodHint('🛡 ' + note, 1.5);
      crewSay('jihun', '좋아, 방패 타이밍 완벽했어!' + (dmg > 0 ? ' 피해는 ' + dmg + '.' : ''), { mood: 'happy', priority: 2, dur: 3 });
    } else if (result === 'fence' || result === 'peace') {
      goodHint(note, 1.8);
    }

    if (note && result !== 'hit') floater(note.length > 16 ? note.slice(0, 15) + '…' : note, result === 'blocked' || result === 'dodged' ? '#b8f0ff' : '#ffe0a8', 0.5, 0.3, 16);

    d.telegraph = null; d.face = 'side';
    d.state = sp.diet === 'herb' && d.angryUntil > G.t ? 'angry' : 'recover';
    d.recoverUntil = G.t + (result === 'fence' ? 2.6 : 1.5);
    d.cooldown = G.t + (result === 'fence' ? 4.5 : 2.6 + Math.random() * 2.4);
    if (result === 'peace') { d.state = 'roam'; d.angryUntil = 0; }
    return { result: result, dmg: dmg, note: note };
  }

  function knockPlayer(dir) {
    // 넉백: 플레이어가 옆으로 밀려난다 (월드 이동 + 흔들림 + 기울기)
    const yaw = G.cam.yaw;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const d = dir < 0 ? -1 : 1;
    const pos = clampWorld(G.player.x + rx * d * 1.5, G.player.z + rz * d * 1.5);
    G.player.x = pos.x; G.player.z = pos.z;
    G.cam.px = G.player.x; G.cam.pz = G.player.z;
    G.cam.x = clamp((G.cam.x || 0) * 0.3 + d * 0.7, -1.5, 1.5);
    G.shakeAmt = Math.max(G.shakeAmt, 20);
    G.tiltAmt = 0.06 * (dir || 1);
  }

  function addVenom() {
    const spots = [[0.24, 0.36], [0.76, 0.44], [0.3, 0.62], [0.72, 0.64], [0.5, 0.28], [0.16, 0.5]];
    const n = G.venom.length > 1 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      if (G.venom.length >= 4) break;
      const s = spots[(Math.random() * spots.length) | 0];
      G.venom.push({ x: s[0] + (Math.random() * 0.08 - 0.04), y: s[1] + (Math.random() * 0.06 - 0.03), r: 0.115 + Math.random() * 0.05, wipe: 0, seed: Math.random() * 10 });
    }
    crewSay('seoa', '독액이야! 🧽 닦기로 화면을 닦아!', { mood: 'shocked', priority: 3, dur: 3.2 });
  }

  function wipeVenom() {
    if (!G.venom.length) return false;
    if (G.t < G.wipeCdUntil) return false;
    G.wipeCdUntil = G.t + 0.2;
    let best = null, bi = -1;
    for (let i = 0; i < G.venom.length; i++) {
      const v = G.venom[i];
      if (!best || v.wipe < best.wipe) { best = v; bi = i; }
    }
    if (!best) return false;
    best.wipe = (best.wipe || 0) + 0.5;
    G.stats.wiped++;
    audioPlay('wipe');
    floater('싹싹 🧽', '#c8ffb0', best.x, best.y - 0.05, 15);
    if (best.wipe >= 1) {
      G.venom.splice(bi, 1);
      floater('닦아냈다!', '#c8ffb0', 0.5, 0.4, 17);
      if (!G.venom.length) goodHint('✨ 화면이 깨끗해졌다!', 1.3);
    }
    return true;
  }

  function raiseShield() {
    if (!G.started || G.over) return false;
    if (G.t < G.shieldCdUntil) return false;
    G.shieldUntil = G.t + 1.7; G.shieldCdUntil = G.t + 2.25;
    audioPlay('shield');
    return true;
  }
  function dodge(dir) {
    if (!G.started || G.over) return false;
    if (G.t < G.dodgeCdUntil) return false;
    const d = dir < 0 ? -1 : 1;
    G.dodgeDir = d; G.dodgeUntil = G.t + 0.55; G.dodgeCdUntil = G.t + 0.95;
    G.dodgeFromX = G.cam.x || 0; G.dodgeToX = d * 0.9;
    audioPlay('dodge');
    handAction('use', 0.25);
    return true;
  }

  /* ============================== 도구 사용 ============================== */
  function useLighter() {
    if (!G.started) return false;
    if (!G.fire.lit) {
      if (G.tools.wood < 1) { toast('🪵 장작이 없어요! 도끼로 나무를 베어 보세요.'); return false; }
      G.tools.wood--; G.fire.lit = true; G.fire.fuel = 48;
      audioPlay('fire'); handAction('use'); floater('🔥 점화!', '#ffd08a', 0.5, 0.5, 18); toast('🔥 모닥불 점화! 밤 시야 확보 · 육식 견제 · 알 부화 2배', 'good');
      crewSay('jihun', '모닥불이 활활 타오르네! 밤에 육식이 쉽게 다가오지 못할 거야.', { mood: 'happy', priority: 1 });
      return true;
    }
    if (G.fire.fuel < 42) {
      if (G.tools.wood < 1) { toast('🪵 장작이 없어요!'); return false; }
      G.tools.wood--; G.fire.fuel = Math.min(96, G.fire.fuel + 42);
      audioPlay('fire'); handAction('use'); toast('🪵 장작을 더 넣었다! 모닥불 ' + Math.round(G.fire.fuel) + '초');
      return true;
    }
    toast('🔥 모닥불이 활활 타오르고 있어요.');
    return false;
  }

  function useHammer() {
    if (!G.started) return false;
    const f = G.fence;
    if (f.level === 0) {
      if (G.tools.wood < 3) { toast('🪵 방벽 설치에는 장작 3개가 필요해요 (보유 ' + G.tools.wood + ').'); return false; }
      G.tools.wood -= 3; f.level = 1; f.maxHp = 120; f.hp = 120;
      audioPlay('hammer'); handAction('swing'); toast('🔨 캠프 방벽 설치 완료! 카르노타우루스의 박치기를 막아줘요.', 'good');
      floater('방벽 완성!', '#ffe0a8', 0.5, 0.5, 17);
      return true;
    }
    if (f.hp < f.maxHp) {
      if (G.tools.wood < 1) { toast('🪵 수리에는 장작 1개가 필요해요.'); return false; }
      G.tools.wood -= 1; f.hp = Math.min(f.maxHp, f.hp + 70);
      audioPlay('hammer'); handAction('swing'); toast('🔨 방벽 수리! 내구도 ' + Math.round(f.hp) + '/' + f.maxHp);
      return true;
    }
    if (f.level < 3) {
      if (G.tools.wood < 2) { toast('🪵 방벽 강화에는 장작 2개가 필요해요.'); return false; }
      G.tools.wood -= 2; f.level++; f.maxHp += 40; f.hp = f.maxHp;
      audioPlay('hammer'); handAction('swing'); toast('⬆️ 방벽 강화! Lv.' + f.level + ' (내구도 ' + f.maxHp + ')', 'good');
      return true;
    }
    toast('🪵 방벽이 최고 등급이에요!');
    return false;
  }

  function chopTree(tree) {
    if (!tree) return false;
    if (G.t < G.meleeCdUntil) return false;
    G.meleeCdUntil = G.t + 0.28;
    if (tree.hp <= 0) { toast('🪵 그루터기예요. 잠시 후 다시 자라요.'); return false; }
    tree.hp--; tree.shake = 0.35;
    G.tools.wood++;
    audioPlay('chop'); handAction('swing');
    const pj = E.project(tree.bearing, tree.r, G.cam, E.VIEW.W, E.VIEW.H, E.horizonFor(G.cam, E.VIEW.H));
    if (pj) floater('🪵 +1', '#ffe0a8', clamp(pj.sx / E.VIEW.W, 0.1, 0.9), clamp((pj.gy - 4 * pj.s) / E.VIEW.H, 0.12, 0.7), 17);
    if (tree.hp <= 0) { tree.regrowAt = G.t + 40; tree.shake = 0.8; toast('🌲 나무를 베어냈다! 장작 +1 (잠시 후 다시 자라요)'); }
    else toast('🪵 장작 +1 (장작 ' + G.tools.wood + ')');
    G.bagDirty = true;
    return true;
  }

  function collectBush(b) {
    if (!b) return false;
    if (!b.ready) { toast(b.kind === 'fern' ? '🌿 아직 새 잎이 자라지 않았어요.' : '🫐 아직 열매가 맺히지 않았어요.'); return false; }
    b.ready = false; b.regrowAt = G.t + 26;
    const id = b.kind === 'fern' ? 'fernLeaf' : 'berry';
    G.inv[id] += 2;
    audioPlay('munch'); handAction('use');
    const pj = E.project(b.bearing, b.r, G.cam, E.VIEW.W, E.VIEW.H, E.horizonFor(G.cam, E.VIEW.H));
    if (pj) floater(FOODS[id].em + ' +2', '#d8ffb8', clamp(pj.sx / E.VIEW.W, 0.1, 0.9), clamp((pj.gy - 1.2 * pj.s) / E.VIEW.H, 0.15, 0.75), 17);
    toast(FOODS[id].em + ' ' + FOODS[id].name + ' +2 채집!');
    G.bagDirty = true;
    return true;
  }

  function collectCrate(c) {
    if (!c) return false;
    const i = G.crates.indexOf(c);
    if (i < 0) return false;
    G.crates.splice(i, 1);
    const loot = [];
    const darts = 3 + ((Math.random() * 3) | 0);
    G.tools.darts += darts; loot.push('💉 다트 +' + darts);
    G.tools.wood += 2; loot.push('🪵 장작 +2');
    G.inv.apple += 2; loot.push('🍎 사과 +2');
    G.inv.banana += 1; loot.push('🍌 바나나 +1');
    if (Math.random() < 0.6) { G.inv.cookedMeat += 1; loot.push('🍗 구운 고기 +1'); }
    if (Math.random() < 0.55) { G.inv.sweetpotato += 1; loot.push('🍠 구운 고구마 +1'); }
    if (Math.random() < 0.3) { G.inv.goldenMelon += 1; loot.push('🍈 황금 멜론 +1'); }
    if (Math.random() < 0.2 && G.tools.eggReady < 2) { G.tools.eggReady += 1; loot.push('🥚 공룡알 +1'); }
    G.stats.crates++;
    audioPlay('crate'); handAction('use');
    toast('✨ 보급 상자 획득! ' + loot.join(' · '), 'good', 3800);
    floater('✨ 보급 상자!', '#ffe39a', 0.5, 0.45, 19);
    G.bagDirty = true;
    return loot;
  }

  function eatFood(id) {
    const F = FOODS[id];
    if (!F) return false;
    if ((G.inv[id] || 0) <= 0) { toast(F.name + '이(가) 없어요.'); return false; }
    if (!F.heal) { toast(F.em + ' ' + F.name + '은(는) 미끼예요! 초식·육식에게 던져 보세요.'); return false; }
    G.inv[id]--; G.hp = Math.min(G.maxHp, G.hp + F.heal);
    audioPlay('munch'); handAction('use');
    toast('😋 ' + F.em + ' ' + F.name + ' 냠! 체력 +' + F.heal);
    G.bagDirty = true;
    return true;
  }

  function toggleLantern() {
    G.lantern = !G.lantern;
    audioPlay('select'); handAction('use', 0.28);
    toast(G.lantern ? '🏮 랜턴 켜짐! 어두운 정글과 숨은 매복 공룡을 비춰요.' : '🏮 랜턴 꺼짐.');
    if (G.lantern) {
      for (let i = 0; i < G.dinos.length; i++) {
        const d = G.dinos[i];
        if (d.state === 'ambush' && !d.revealed) {
          d.revealed = true;
          crewSay('seoa', '랜턴빛에 눈이 반짝… 풀숲에 ' + d.name + '이(가) 숨어 있었어!', { mood: 'shocked', priority: 2, dur: 3.4 });
          floater('🔦 매복 발견!', '#ffe9a8', 0.5, 0.4, 18);
        }
      }
    }
    return G.lantern;
  }

  function petCompanion(c) {
    if (!c) c = nearestCompanion();
    if (!c) return false;
    c.bond = Math.min(100, (c.bond || 0) + 4);
    G.hp = Math.min(G.maxHp, G.hp + 2);
    floater('💚 ' + c.name, '#b6f5d0', 0.5, 0.5, 17);
    audioPlay('select'); handAction('use', 0.28);
    return true;
  }

  /* ============================== 음식 / 마취 / 길들이기 ============================== */
  function throwFoodAt(foodId, d) {
    const F = FOODS[foodId];
    if (!F) return false;
    if ((G.inv[foodId] || 0) <= 0) { toast(F.em + ' ' + F.name + '이(가) 없어요.'); return false; }
    if (G.t < G.throwCdUntil) return false;
    if (!d) d = nearestDino();
    if (!d) { toast('던질 대상이 없어요. 공룡을 탭해 주세요.'); return false; }
    G.throwCdUntil = G.t + (F.fast ? 0.18 : 0.32);
    G.inv[foodId]--;
    G.projectiles.push({ kind: 'food', foodId: foodId, emoji: F.em, bearing: d.bearing, r: d.r, t: 0, dur: F.fast ? 0.34 : 0.5, targetId: d.id });
    audioPlay('dodge'); handAction('throw');
    G.bagDirty = true;
    return true;
  }

  function applyFood(d, foodId) {
    const F = FOODS[foodId];
    if (!d || d.state === 'gone' || d.state === 'ambush') return null;
    const sp = SPECIES[d.species];
    if (sp.diet === 'carn') {
      // ★ 육식 공룡은 절대 길들일 수 없다 — 친밀도는 항상 0 ★
      if (F.meat) {
        d.distractUntil = G.t + (foodId === 'cookedMeat' ? 11 : 9);
        d.state = 'distracted'; d.telegraph = null; d.angryUntil = 0;
        d.distractBearing = d.bearing; d.distractR = d.r;
        d.distractWx = d.wx; d.distractWz = d.wz;
        d.affinity = 0;
        G.stats.distracted++;
        audioPlay('munch');
        floaterAtDino(d, '🍖 냠냠!', '#ffe0a8');
        toast('🍖 ' + d.name + '이(가) 고기에 정신이 팔렸다! 지금이 틈이야.', 'good');
        crewSay('taemin', '고기 냄새에 홀렸어! 지금이 틈이라고, 튀어!', { mood: 'happy', priority: 2 });
        return { type: 'distracted', affinity: 0 };
      }
      d.affinity = 0; // 음식으로도 0% — 절대 오르지 않음
      d.hitT = 0.35;
      G.stats.refused++;
      audioPlay('growl');
      floaterAtDino(d, '으르렁! ❌ 길들이기 불가', '#ff9a8a');
      toast('❌ 길들이기 불가 · 육식! ' + d.name + '은(는) 음식으로 절대 길들일 수 없어요.', 'warn', 3400);
      crewSay('taemin', '야! 그건 육식이라니까. 사탕을 줘도 안 길들어져!', { mood: 'wink', priority: 2 });
      if (d.state === 'roam') d.state = 'stalk';
      return { type: 'refused', affinity: 0 };
    }
    // 초식
    let aff = F.base;
    const fav = sp.fav === foodId;
    if (fav) aff = Math.round(F.base * 1.35);
    const asleep = d.state === 'sleep';
    if (asleep) aff = Math.round(aff * 1.5);
    d.affinity = Math.min(100, d.affinity + aff);
    d.hitT = 0.2;
    audioPlay('munch');
    floaterAtDino(d, '+' + aff + ' 💚' + (fav ? ' 선호!' : '') + (asleep ? ' ×1.5' : ''), '#ffb6cf');
    if (d.state === 'angry' || d.angryUntil > G.t) { d.angryUntil = 0; d.telegraph = null; d.state = 'roam'; d.face = 'side'; }
    if (d.affinity >= 100) {
      tameDino(d);
      return { type: 'tamed', affinity: 100 };
    }
    toast('💚 ' + d.name + ' 친밀도 ' + d.affinity + '%' + (fav ? ' (선호 음식!)' : ''));
    if (d.affinity >= 55 && Math.random() < 0.35) crewSay('jihun', '좋아! 거의 다 왔어. 한 번 더 주면 동료가 될 거야!', { mood: 'happy', priority: 1 });
    return { type: 'fed', affinity: d.affinity, gain: aff };
  }

  function tameDino(d) {
    if (!d) return false;
    const sp = SPECIES[d.species];
    if (sp.diet === 'carn') return false; // 절대 불가!
    const idx = G.dinos.indexOf(d);
    if (idx < 0) return false;
    G.dinos.splice(idx, 1);
    const cR = Math.min(d.r, 4.4), cB = d.bearing * DEG;
    const comp = {
      id: G.nextId++, species: d.species, name: sp.name, diet: 'herb', em: sp.em,
      wx: G.player.x + Math.sin(cB) * cR, wz: G.player.z + Math.cos(cB) * cR,
      bearing: d.bearing, r: cR, baseBearing: d.bearing, dir: 1, face: 'side', state: 'tamed',
      phase: d.phase, moveAmt: 0.4, speed: sp.speed, bond: 100, affinity: 100, glow: d.glow || false,
      baby: false, growth: 0, interceptCd: 0, hitT: 0, telegraph: null, tranq: 0, sleepUntil: 0, distractUntil: 0,
      slot: G.companions.length
    };
    G.companions.push(comp);
    G.tamedSet[d.species] = true;
    G.stats.tamed++;
    G._countedTame = (G._countedTame || 0) + 1;
    audioPlay('chime');
    ring(0.5, 0.5, 0.05, 0.5, '#ffd76a', 0.8, 5);
    floater('🎉 동료가 되었다!', '#ffe6a8', 0.5, 0.36, 21);
    toast('🎉 ' + d.name + ' 길들이기 성공! 이제 함께 싸우는 동료예요!', 'good', 3600);
    crewSay('jihun', '해냈어! ' + d.name + '이(가) 이제 우리 동료야!', { mood: 'happy', priority: 3, dur: 3.8 });
    saveRecord();
    G.bagDirty = true;
    return true;
  }

  function shootDart(d) {
    if (!G.started || G.over) return false;
    if (!d) d = nearestDino(function (x) { return x.state !== 'sleep' && x.state !== 'ambush' ? true : x.revealed; }) || nearestDino();
    if (!d) { toast('🎯 조준할 공룡이 없어요.'); return false; }
    if (G.tools.darts <= 0) { toast('💉 마취 다트가 다 떨어졌어요! 보급 상자를 찾아보세요.'); return false; }
    if (G.t < G.tranqCdUntil) return false;
    G.tranqCdUntil = G.t + 0.45;
    G.tools.darts--;
    G.projectiles.push({ kind: 'dart', bearing: d.bearing, r: d.r, t: 0, dur: 0.26, targetId: d.id });
    audioPlay('dart'); handAction('shoot');
    G.bagDirty = true;
    return true;
  }

  function hitDart(d) {
    if (!d || d.state === 'gone') return;
    if (d.state === 'sleep') return;
    const sp = SPECIES[d.species];
    const add = 34 + (d.r < 7 ? 8 : 0);
    d.tranq = Math.min(100, d.tranq + add);
    d.tranqT = G.t; d.hitT = 0.22;
    floaterAtDino(d, '💉 ' + d.tranq + '%', '#9fe8ff');
    if (d.tranq >= 100) sleepDino(d);
    else toast('💉 ' + d.name + ' 수면 게이지 ' + d.tranq + '%');
  }

  function sleepDino(d) {
    const sp = SPECIES[d.species];
    d.state = 'sleep'; d.telegraph = null; d.angryUntil = 0;
    d.sleepUntil = G.t + (sp.diet === 'herb' ? 26 : (sp.boss ? 9 : (d.species === 'rex' ? 11 : 14)));
    d.moveAmt = 0; d.tranq = 100; d.face = 'side'; d.hitT = 0;
    audioPlay('wake');
    floaterAtDino(d, '💤 쿨쿨…', '#bfe6ff');
    toast('😴 ' + d.name + '이(가) 잠들었다!', 'good');
    if (sp.diet === 'herb') crewSay('jihun', '잠깐! 잠든 초식에게 먹이를 주면 친밀도가 1.5배야.', { mood: 'happy', priority: 2 });
    else crewSay('taemin', '좋아, 잠깐 기절! …하지만 육식은 길들일 수 없어. 깨어나면 더 조심하자.', { mood: 'normal', priority: 2 });
  }

  function meleeHit(d, toolId) {
    if (!d || G.t < G.meleeCdUntil) return false;
    G.meleeCdUntil = G.t + 0.35;
    const sp = SPECIES[d.species];
    d.hitT = 0.3;
    audioPlay(toolId === 'hammer' ? 'hammer' : 'chop'); handAction('swing');
    floaterAtDino(d, '💥 타격!', '#ffe0a8');
    if (d.state === 'sleep') { d.sleepUntil = 0; d.tranq = 60; d.state = 'roam'; toast('😳 ' + d.name + '이(가) 놀라서 깼다!'); }
    if (sp.diet === 'herb') {
      d.angryUntil = G.t + 14;
      d.affinity = Math.max(0, d.affinity - 10);
      toast('⚠️ ' + d.name + '을(를) 자극했다! 반격이 온다!', 'warn');
      if (d.state !== 'telegraph') startTelegraph(d, 'herb_counter');
    } else {
      if (d.state === 'roam' || d.state === 'distracted') { d.state = 'stalk'; d.distractUntil = 0; }
      toast('😡 ' + d.name + '의 표적이 되었다!');
    }
    return true;
  }

  /* ============================== 업데이트 ============================== */
  function update(dt) {
    if (!G) return;
    G.t += dt;
    if (!G.started) { updatePlayer(dt); return; }
    G.tod = mod(G.tod + dt * G.todSpeed, 1);
    const ti = E.timeInfo(G.tod);
    const night = ti.night;
    if (night > 0.5 && G.lastNight <= 0.5) {
      crewSay('seoa', '해가 졌어. 랜턴 챙기고 모닥불을 피워!', { mood: 'normal', priority: 2, dur: 3.6 });
      toast('🌙 밤이 찾아왔다… 육식 공룡이 활발해져요!', 'warn', 3200);
    }
    if (night <= 0.5 && G.lastNight > 0.5) {
      crewSay('jihun', '날이 밝았어! 밤을 무사히 버텨냈네.', { mood: 'happy', priority: 2 });
    }
    G.lastNight = night;

    if (G.over) { G.tiltAmt *= 0.9; return; }
    G.stats.survived += dt;

    // --- 비 ---
    if (G.rainTarget > 0 && G.t > G.rainUntil) { G.rainTarget = 0; G.rainNextAt = G.t + 80 + Math.random() * 50; }
    if (G.rainTarget === 0 && G.t > G.rainNextAt) { G.rainTarget = 1; G.rainUntil = G.t + 22 + Math.random() * 10; crewSay('seoa', '비가 온다… 빗소리가 정글을 덮네.', { mood: 'normal', priority: 1 }); }
    G.rain = lerp(G.rain, G.rainTarget, Math.min(1, dt * 0.8));

    // --- 모닥불 ---
    if (G.fire.lit) {
      G.fire.fuel -= dt;
      if (G.fire.fuel <= 0) {
        G.fire.fuel = 0; G.fire.lit = false;
        toast('🪵 모닥불이 꺼졌어요… 라이터로 다시 피우세요.', 'warn');
        crewSay('jihun', '불이 꺼졌어! 밤엔 꼭 챙겨야 해.', { mood: 'worried', priority: 2 });
      }
    }

    // --- 플레이어 이동/시선 ---
    updatePlayer(dt);
    syncStatics();
    // 손 애니메이션 감쇠
    if (G.hand.swing > 0) G.hand.swing = Math.max(0, G.hand.swing - dt / Math.max(0.05, G.hand.dur));
    // 발자국 정리
    if (G.footprints.length) G.footprints = G.footprints.filter(function (f) { return G.t - f.t < f.life; });
    // 평화 구역 진입 알림
    const pzNow = inPeace();
    if (pzNow && !G._wasPeace) { goodHint('💧 평화 구역 — 육식이 공격하지 못해요!', 1.8); audioPlay('select'); }
    G._wasPeace = pzNow;
    // 흔들림/기울기/플래시 감쇠
    G.shakeAmt = Math.max(0, G.shakeAmt - dt * 42);
    G.tiltAmt *= Math.exp(-dt * 6);
    G.hitFlash = Math.max(0, G.hitFlash - dt * 2.2);

    // --- 나무/덤불/알/상자 회복 ---
    for (let i = 0; i < G.trees.length; i++) {
      const tr = G.trees[i];
      if (tr.shake > 0) tr.shake = Math.max(0, tr.shake - dt);
      if (tr.hp <= 0 && G.t >= tr.regrowAt) tr.hp = tr.maxHp;
    }
    for (let i = 0; i < G.bushes.length; i++) {
      const b = G.bushes[i];
      if (!b.ready && G.t >= b.regrowAt) b.ready = true;
    }
    if (G.tools.eggPlaced) {
      const ep = G.tools.eggPlaced;
      const rate = (1 / 24) * (G.fire.lit ? 2 : 1);
      ep.progress = Math.min(1, ep.progress + dt * rate);
      if (ep.progress >= 1) hatchEgg();
    }

    // --- 스폰 ---
    updateSpawns(dt);

    // --- 야생 공룡 AI ---
    for (let i = G.dinos.length - 1; i >= 0; i--) {
      const d = G.dinos[i];
      updateDino(d, dt, night);
      if (d.state === 'gone') G.dinos.splice(i, 1);
    }
    // --- 동료 ---
    for (let i = 0; i < G.companions.length; i++) updateCompanion(G.companions[i], dt);

    // --- 투사체 ---
    for (let i = G.projectiles.length - 1; i >= 0; i--) {
      const pr = G.projectiles[i];
      pr.t += dt;
      // 대상이 살아 있으면 좌표 추적
      const tgt = findDino(pr.targetId);
      if (tgt) { pr.bearing = tgt.bearing; pr.r = tgt.r; }
      if (pr.t >= pr.dur) {
        G.projectiles.splice(i, 1);
        if (pr.kind === 'dart') { const dd = findDino(pr.targetId); if (dd) hitDart(dd); }
        else {
          const dd = findDino(pr.targetId);
          if (dd) applyFood(dd, pr.foodId);
          else {
            // 대상이 사라졌으면 가장 가까운 초식에게? 그냥 허공에 떨어짐
            floater('툭…', '#d8d8c8', clamp(pr.bearing / 180 + 0.5, 0.1, 0.9), 0.55, 14);
          }
        }
      }
    }

    // --- 이펙트 정리 ---
    if (G.floaters.length) G.floaters = G.floaters.filter(function (f) { return G.t - f.t < f.life; });
    if (G.rings.length) G.rings = G.rings.filter(function (r) { return G.t - r.t < r.life; });
    if (G.scratches.length) G.scratches = G.scratches.filter(function (s) { return G.t - s.t < s.life; });

    // --- 크루/힌트/저체력 ---
    updateCrew(dt);
    if (G.hp > 0 && G.hp < 32 && G.t - G.lastHpWarn > 14) {
      G.lastHpWarn = G.t;
      crewSay('taemin', '체력 위험해! 가방에서 구운 고기 먹고 숨 좀 돌려!', { mood: 'shocked', priority: 3, dur: 3.6 });
    }
    // 문맥 버튼 갱신(0.2초마다)
    G._ctxAcc = (G._ctxAcc || 0) + dt;
    if (G._ctxAcc > 0.2) { G._ctxAcc = 0; updateHUD(); if (G.bagOpen && G.bagDirty) renderBag(); }

    // --- 체력 0 ---
    if (G.hp <= 0) gameOver();
  }

  function updatePlayer(dt) {
    const P = G.player, k = G.keys || {}, mv = G.mv;
    // 자이로
    if (G.gyro && G.gyroData) {
      const gam = G.gyroData.gamma || 0;
      if (G.gyroBase == null) G.gyroBase = clamp(gam, -40, 40);
      G.gyroYaw = clamp((gam - G.gyroBase) * 1.1, -35, 35) * DEG;
    } else G.gyroYaw = 0;
    if (!G.started || G.over) {
      G.cam.yaw = G.dragYaw + G.gyroYaw;
      P.bobAmt = lerp(P.bobAmt, 0, Math.min(1, dt * 6));
      P.bobX = 0; P.bobY = 0; P.vx = 0; P.vz = 0;
      G.cam.px = P.x; G.cam.pz = P.z;
      G.arBackdrop = lerp(G.arBackdrop, G.arTarget, Math.min(1, dt * 3));
      return;
    }
    // 키보드 시선 회전 (Q 왼쪽 / E 오른쪽)
    let turn = 0;
    if (k['q']) turn -= 1;
    if (k['e']) turn += 1;
    if (turn) G.dragYaw += turn * 1.85 * dt;
    G.cam.yaw = G.dragYaw + G.gyroYaw;
    G.cam.pitch = clamp(G.cam.pitch, -0.24, 0.42);

    // 이동 입력: 가상 조이스틱 + 키보드(WASD/방향키)
    let fwd = mv.fwd || 0, str = mv.strafe || 0;
    if (k['w'] || k['ArrowUp']) fwd += 1;
    if (k['s'] || k['ArrowDown']) fwd -= 1;
    if (k['a'] || k['ArrowLeft']) str -= 1;
    if (k['d'] || k['ArrowRight']) str += 1;
    const mag = Math.sqrt(fwd * fwd + str * str);
    if (mag > 1) { fwd /= mag; str /= mag; }
    const moving = mag > 0.06;
    const running = moving && !!(P.runToggle || k['Shift'] || mv.run);
    const maxSp = running ? 5.4 : 2.9;
    const yaw = G.cam.yaw;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 정면(+z 기준)
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);  // 오른쪽
    let wvx = (fx * fwd + rx * str) * maxSp;
    let wvz = (fz * fwd + rz * str) * maxSp;
    // 회피: 짧고 빠른 옆걸음
    if (G.t < G.dodgeUntil) {
      const dd = G.dodgeDir || 1;
      wvx += rx * dd * 4.6; wvz += rz * dd * 4.6;
    }
    P.vx = lerp(P.vx, wvx, Math.min(1, dt * 12));
    P.vz = lerp(P.vz, wvz, Math.min(1, dt * 12));
    const pos = clampWorld(P.x + P.vx * dt, P.z + P.vz * dt);
    const mdx = pos.x - P.x, mdz = pos.z - P.z;
    const moved = Math.sqrt(mdx * mdx + mdz * mdz);
    P.x = pos.x; P.z = pos.z;
    P.dist += moved;
    const sp = moved / Math.max(0.0001, dt);
    P.speed = sp;
    // 걷기 바빙(호흡 포함) + 발자국
    const targetBob = sp > 0.35 ? (running ? 1.0 : 0.62) : 0;
    P.bobAmt = lerp(P.bobAmt, targetBob, Math.min(1, dt * 7));
    if (sp > 0.35) {
      P.step += dt * (running ? 10.5 : 7.4) * clamp(sp / (running ? 5.4 : 2.9), 0.5, 1.2);
      const sgn = Math.sin(P.step) >= 0 ? 1 : -1;
      if (sgn !== P.lastStepSign) { P.lastStepSign = sgn; addFootprint(sgn, running); }
    }
    P.bobY = Math.sin(P.step) * (running ? 6.0 : 3.4) * P.bobAmt;
    P.bobX = Math.cos(P.step * 0.5) * (running ? 3.2 : 1.8) * P.bobAmt;
    G.cam.px = P.x; G.cam.pz = P.z;
    // 회피/넉백 시각 기울기(cam.x)는 서서히 복귀
    if (G.t < G.dodgeUntil) G.cam.x = lerp(G.cam.x || 0, G.dodgeToX || 0, Math.min(1, dt * 10));
    else G.cam.x = lerp(G.cam.x || 0, 0, Math.min(1, dt * 5));
    // AR 배경 보간
    G.arBackdrop = lerp(G.arBackdrop, G.arTarget, Math.min(1, dt * 3));
  }

  function dinoRange(d) {
    const sp = SPECIES[d.species];
    if (d.telegraph) {
      const ty = d.telegraph.type;
      if (ty === 'rex_roar') return 4.0;
      if (ty === 'carno_ram') return 3.6;
      if (ty === 'raptor_scratch' || ty === 'bary_lunge') return 2.9;
      if (ty === 'dilo_spit') return Math.min(d.r, 8.5);
      if (ty === 'spino_sweep') return 4.6;
      return 3.4;
    }
    return sp.range || 4.5;
  }

  function pickWander(d, sp, radius) {
    const rad = radius || (sp.ambient ? 8 : 4.5);
    const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * rad;
    d.wtX = d.homeX + Math.cos(a) * rr;
    d.wtZ = d.homeZ + Math.sin(a) * rr;
    d.wtUntil = G.t + 2.5 + Math.random() * 4.5;
    d.pauseUntil = Math.random() < 0.35 ? G.t + 0.8 + Math.random() * 2.4 : 0;
    d.grazing = Math.random() < 0.3;
  }
  function pickHerbLine(d) {
    const lines = {
      para: ['파라사우롤로푸스가 우리를 빤히 봐. 바나나 주면 좋아할 텐데!', '볏이 살랑살랑… 얘는 겁이 많은 친구야.'],
      trike: ['트리케라톱스가 프릴을 바짝 세웠어. 자극하지 말자.', '트리케라톱스는 양치잎을 제일 좋아해!'],
      ankylo: ['안킬로가 꼬리 곤봉을 살랑거려. 바나나로 마음을 열어 봐!'],
      stego: ['스테고의 골판이 햇빛에 반짝여.', '스테고는 양치잎을 좋아한대.'],
      sinocera: ['시노케라톱스가 코뿔을 살짝 들었어. 사과를 좋아한대!'],
      brachio: ['브라키오가 목을 기울여 우리를 내려다봐… 정말 크다.']
    };
    const a = lines[d.species]; return a ? a[(Math.random() * a.length) | 0] : '초식 공룡이 우리를 바라봐.';
  }

  function updateDino(d, dt, night) {
    const sp = SPECIES[d.species];
    if (d.hitT > 0) d.hitT = Math.max(0, d.hitT - dt);
    if (d.state === 'gone') return;
    if (d.wx == null) { fromRel(d); }
    toRel(d);
    if (d.alertT > 0) d.alertT = Math.max(0, d.alertT - dt);

    // 수면 게이지 자연 감소
    if (d.tranq > 0 && d.state !== 'sleep' && G.t - d.tranqT > 3) d.tranq = Math.max(0, d.tranq - dt * 2.5);

    // ===== 잠듦 =====
    if (d.state === 'sleep') {
      d.moveAmt = 0; d.face = 'side';
      if (G.t >= d.sleepUntil) {
        d.tranq = 0; d.state = sp.diet === 'carn' ? 'stalk' : 'roam'; d.cooldown = G.t + 1.2;
        d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0;
        audioPlay('wake');
        floaterAtDino(d, '😳 깼다!', '#ffe0a8');
        toast('😳 ' + d.name + '이(가) 깨어났다!', 'warn');
        if (sp.diet === 'carn') {
          const ax = d.wx - G.player.x, az = d.wz - G.player.z, al = Math.sqrt(ax * ax + az * az) || 1;
          d.wx += ax / al * 1.5; d.wz += az / al * 1.5;
        }
        toRel(d);
      }
      return;
    }

    // ===== 매복 =====
    if (d.state === 'ambush') {
      d.face = 'side'; d.moveAmt = 0;
      if (inPeace()) { d.ambushT = Math.max(d.ambushT, 2.5); }
      d.ambushT -= dt;
      if (d.ambushT <= 0) {
        d.ambush = false; d.state = 'stalk';
        startTelegraph(d, sp.attack, Math.random() < 0.5 ? -1 : 1);
      }
      return;
    }

    // ===== 육식: 모닥불/평화구역 회피 =====
    if (G.fire.wx == null) anchorWorld(G.fire);
    const fireD = Math.sqrt((d.wx - G.fire.wx) * (d.wx - G.fire.wx) + (d.wz - G.fire.wz) * (d.wz - G.fire.wz));
    const fireBlock = G.fire.lit && G.fire.fuel > 0 && fireD < 7.2 && d.state !== 'telegraph';
    const peace = inPeace();

    if (d.state === 'telegraph') {
      d.stateT += dt;
      const el = d.telegraph;
      el.p = clamp(d.stateT / el.dur, 0, 1);
      const targetR = dinoRange(d);
      d.face = 'front';
      if (el.type === 'raptor_scratch' || el.type === 'bary_lunge') {
        // 옆구리로 파고들며 포지션 잡기
        const tb = el.side * 40;
        const tx = G.player.x + Math.sin(tb * DEG) * targetR, tz = G.player.z + Math.cos(tb * DEG) * targetR;
        moveWorld(d, tx, tz, Math.max(2.5, d.speed * 6) * dt * 2.2);
      } else {
        // 플레이어 정면 targetR 거리로 접근/후퇴
        const dx = d.wx - G.player.x, dz = d.wz - G.player.z, dist = Math.sqrt(dx * dx + dz * dz) || 1;
        const step = (dist - targetR) * Math.min(1, dt * 3.2);
        d.wx -= dx / dist * step; d.wz -= dz / dist * step;
      }
      toRel(d);
      d.phase += dt * 9;
      if (el.p >= 1) resolveAttack(d);
      return;
    }

    if (d.state === 'recover') {
      d.moveAmt = 0.25; d.phase += dt * 2;
      if (G.t >= d.recoverUntil) {
        if (sp.diet === 'herb' && d.angryUntil > G.t && d.r < 9) { d.state = 'angry'; }
        else { d.state = sp.diet === 'herb' ? 'roam' : 'stalk'; d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0; }
      }
      return;
    }

    if (d.state === 'angry') {
      d.moveAmt = 0.5; d.phase += dt * 4;
      if (d.angryUntil <= G.t) { d.state = 'roam'; d.face = 'side'; d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0; return; }
      if (d.r > 5.2) {
        d.moveAmt = 0.55; d.phase += dt * 4.4;
        moveWorld(d, G.player.x, G.player.z, 1.15 * dt);
        d.face = 'front';
      } else d.face = 'front';
      toRel(d);
      if (G.t >= d.cooldown && d.r < 7.5 && !peace) {
        if (sp.attack) startTelegraph(d, 'herb_counter');
        else { d.angryUntil = 0; d.state = 'roam'; d.face = 'side'; }
      }
      return;
    }

    if (d.state === 'distracted') {
      d.moveAmt = 0.3; d.phase += dt * (3 + 8 * (Math.sin(G.t * 9) > 0 ? 1 : 0));
      if (d.distractWx != null) moveWorld(d, d.distractWx, d.distractWz, Math.max(0.2, d.r) * Math.min(1, dt * 2));
      d.face = 'side';
      toRel(d);
      if (G.t >= d.distractUntil) {
        d.state = sp.diet === 'carn' ? 'stalk' : 'roam';
        d.cooldown = G.t + 1.5;
        d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0;
        toast('🍖 ' + d.name + '이(가) 고기를 다 먹었다!');
      }
      return;
    }

    // ===== 육식: 스토킹/추격 =====
    if (sp.diet === 'carn') {
      if (peace || fireBlock) {
        // 평화 구역/모닥불: 공격하지 않고 물러난다
        const ax = d.wx - G.player.x, az = d.wz - G.player.z, al = Math.sqrt(ax * ax + az * az) || 1;
        const spd = peace ? 1.8 : 2.2;
        d.wx += ax / al * spd * dt; d.wz += az / al * spd * dt;
        d.state = 'roam'; d.face = 'side'; d.moveAmt = 0.5; d.phase += dt * 4;
        d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0;
        toRel(d);
        return;
      }
      const aggroR = night > 0.5 ? 26 : 16;
      if (d.state === 'roam') {
        // 홈 주변을 배회
        const spd = d.speed * 0.55;
        const pausing = d.pauseUntil && G.t < d.pauseUntil;
        if (!pausing) {
          if (!d.wtUntil || G.t > d.wtUntil) pickWander(d, sp, 5.5);
          const dx = d.wtX - d.wx, dz = d.wtZ - d.wz, dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > 0.3) { moveWorld(d, d.wtX, d.wtZ, spd * dt); d.moveAmt = 0.42; d.phase += dt * 2.2 * (0.6 + spd); }
          else { d.moveAmt = 0.14; d.phase += dt * 0.8; }
        } else { d.moveAmt = 0.12; d.phase += dt * 0.6; }
        d.face = 'side';
        toRel(d);
        if (G.t >= d.cooldown && d.r < aggroR && (night > 0.25 || G.stats.survived > 30 || G.stats.tamed > 0)) {
          d.state = 'stalk';
        }
        if (d.r > 42 || (G.t - d.spawnT > 100 && d.r > 26)) d.state = 'gone';
        return;
      }
      // stalk: 플레이어 추격
      d.face = 'front';
      const chase = d.speed * (night > 0.5 ? 1.75 : 1.45);
      d.moveAmt = 0.8; d.phase += dt * (3 + d.speed * 2.6);
      const rng = sp.range || 4.5;
      if (d.r > rng + 0.4) {
        moveWorld(d, G.player.x, G.player.z, chase * dt);
        d.face = 'front';
      }
      toRel(d);
      if (d.r > 30) { d.state = 'roam'; d.homeX = d.wx; d.homeZ = d.wz; d.wtUntil = 0; d.cooldown = G.t + 3; return; }
      if (d.r <= rng + 0.5 && G.t >= d.cooldown) {
        // 공격 선택
        let type = sp.attack || 'bite';
        d.attackCount++;
        if (d.species === 'rex') type = (d.attackCount % 3 === 0 || d.r < 4.2) ? 'bite' : 'rex_roar';
        else if (d.species === 'carno') type = d.r < 3.6 ? 'bite' : 'carno_ram';
        else if (d.species === 'raptor') type = 'raptor_scratch';
        else if (d.species === 'baryonyx') type = d.r < 3.4 ? 'bite' : 'bary_lunge';
        else if (d.species === 'dilo') type = d.r < 3.2 ? 'bite' : 'dilo_spit';
        if (type === 'raptor_scratch' || type === 'bary_lunge') startTelegraph(d, type, Math.random() < 0.5 ? -1 : 1);
        else if (type === 'dilo_spit') { if (d.r > 10) d.r = 9.5; startTelegraph(d, type, 1); }
        else startTelegraph(d, type, 1);
        toRel(d);
      }
      return;
    }

    // ===== 초식: 호기심·풀 뜯기 배회 =====
    if (d.affinity >= 100) { d.state = 'gone'; return; }
    const foodSelected = G.selected === 'food' && G.inv[G.selectedFood] > 0;
    if (foodSelected && d.r < 16 && d.r > 4.4 && !sp.ambient) {
      // 먹이를 든 플레이어에게 다가옴
      moveWorld(d, G.player.x, G.player.z, 0.85 * (0.6 + d.speed) * dt);
      d.moveAmt = 0.55; d.phase += dt * 2.6;
      d.face = d.r < 8 ? 'front' : 'side';
      toRel(d);
      return;
    }
    // 가까이 가면 고개를 돌려 바라본다 (먹이/호기심 반응)
    if (d.r < 6.8) {
      if (!d.lookAt) {
        d.lookAt = true;
        d.alertT = 1.6;
        if (!d._greeted || G.t - d._greeted > 28) {
          d._greeted = G.t;
          floaterAtDino(d, (d.glow ? '✨ ' : '') + '고개를 돌린다', '#e8f6d0');
          if (sp.ambient) crewSay('jihun', '브라키오사우루스가 우리를 내려다보고 있어… 정말 크다.', { mood: 'happy', priority: 1, dur: 3.6 });
          else crewSay(Math.random() < 0.5 ? 'taemin' : 'jihun', pickHerbLine(d), { mood: 'happy', priority: 1, dur: 3.4 });
        }
      }
      d.face = 'front';
      if (d.r < 2.3 && !sp.ambient && sp.h < 2.2) {
        // 아주 가까이 오면 작은 초식은 살짝 물러섬
        const ax = d.wx - G.player.x, az = d.wz - G.player.z, al = Math.sqrt(ax * ax + az * az) || 1;
        d.wx += ax / al * 0.9 * dt; d.wz += az / al * 0.9 * dt;
        d.moveAmt = 0.42; d.phase += dt * 2.4;
      } else { d.moveAmt = 0.2; d.phase += dt * 1.4; }
      toRel(d);
      return;
    }
    if (d.lookAt && d.r > 9.5) d.lookAt = false;
    d.face = 'side';
    const grazing = d.pauseUntil && G.t < d.pauseUntil;
    if (!grazing) {
      if (!d.wtUntil || G.t > d.wtUntil) pickWander(d, sp, sp.ambient ? 8 : 4.2);
      const dx = d.wtX - d.wx, dz = d.wtZ - d.wz, dist = Math.sqrt(dx * dx + dz * dz);
      const spd = sp.ambient ? 0.36 : (0.34 + d.speed * 0.5);
      if (dist > 0.3) { moveWorld(d, d.wtX, d.wtZ, spd * dt); d.moveAmt = 0.32; d.phase += dt * 1.8 * (0.5 + d.speed); }
      else { d.moveAmt = 0.1; d.phase += dt * 0.8; }
    } else { d.moveAmt = 0.06; d.phase += dt * 0.5; }
    toRel(d);
    if (d.r > 44) d.state = 'gone';
  }

  function updateCompanion(c, dt) {
    const sp = SPECIES[c.species];
    if (c.hitT > 0) c.hitT = Math.max(0, c.hitT - dt);
    if (c.wx == null) fromRel(c);
    toRel(c);
    c.face = 'side';
    // 위협 감지 → 막아서기
    let threat = null;
    for (let i = 0; i < G.dinos.length; i++) {
      const d = G.dinos[i];
      if (d.diet !== 'carn') continue;
      if (d.state === 'telegraph' && d.r < 9.5) { threat = d; break; }
      if (d.state === 'stalk' && d.r < 6.5 && !threat) threat = d;
    }
    if (threat && c.interceptCd < G.t) {
      const tx = lerp(G.player.x, threat.wx, 0.55), tz = lerp(G.player.z, threat.wz, 0.55);
      moveWorld(c, tx, tz, (2.4 + sp.speed) * dt * 1.6);
      c.moveAmt = 0.8; c.phase += dt * 5;
      c.face = 'front';
      toRel(c);
      const near = Math.abs(c.r - threat.r) < 2.4 && Math.abs(((c.bearing - threat.bearing + 540) % 360) - 180) < 18;
      if (near) {
        if (threat.state === 'telegraph') {
          threat.telegraph = null; threat.state = 'recover'; threat.recoverUntil = G.t + 3.0; threat.cooldown = G.t + 5.5; threat.face = 'side';
          c.interceptCd = G.t + 9;
          G.stats.protected++;
          audioPlay('shield');
          floater('🛡 ' + c.name + '이(가) 막아섰다!', '#b8f0ff', 0.5, 0.4, 18);
          goodHint('🛡 ' + c.name + '이(가) 막아섰다!', 1.6);
          toast('🛡 ' + c.name + '이(가) ' + threat.name + ' 앞을 막아섰다!', 'good');
          c.bond = Math.min(100, c.bond + 3);
        } else {
          c.interceptCd = G.t + 4; threat.state = 'roam'; threat.cooldown = G.t + 4; threat.face = 'side';
          threat.homeX = threat.wx; threat.homeZ = threat.wz; threat.wtUntil = 0;
          const ax = threat.wx - G.player.x, az = threat.wz - G.player.z, al = Math.sqrt(ax * ax + az * az) || 1;
          threat.wx += ax / al * 3; threat.wz += az / al * 3;
          toast('🐾 ' + c.name + '이(가) ' + threat.name + '을(를) 쫓아냈다!');
        }
      }
      return;
    }
    // 플레이어 곁을 따라오기 (시선 기준 좌우 슬롯)
    const slotAng = (c.slot % 2 === 0 ? -1 : 1) * (26 + Math.floor(c.slot / 2) * 26);
    const worldAng = (G.cam.yaw / DEG) + slotAng + Math.sin(G.t * 0.4 + c.id) * 5;
    const wantR = 4.3 + (sp.h || 1.6) * 0.42 + Math.sin(G.t * 0.7 + c.id) * 0.25;
    const tx = G.player.x + Math.sin(worldAng * DEG) * wantR;
    const tz = G.player.z + Math.cos(worldAng * DEG) * wantR;
    const dx = tx - c.wx, dz = tz - c.wz, dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > 0.22) {
      const spd = clamp(dist * 2.4, 1.4, 8.5);
      moveWorld(c, tx, tz, spd * dt);
      c.moveAmt = 0.55; c.phase += dt * (2.4 + spd * 0.6);
    } else {
      c.moveAmt = 0.16; c.phase += dt * 1.2;
    }
    toRel(c);
    if (c.glow && c.species === 'para' && Math.random() < dt * 0.15) {
      // 야광 동료 반짝임
      G.rings.push({ x: 0.5, y: 0.5, r0: 0.02, r1: 0.05, color: '#9fffe6', t: G.t, life: 0.6, w: 2 });
    }
  }

  function hatchEgg() {
    const ep = G.tools.eggPlaced;
    if (!ep) return;
    const sp = SPECIES[ep.species];
    G.tools.eggPlaced = null;
    anchorWorld(ep);
    const comp = {
      id: G.nextId++, species: ep.species, name: '아기 ' + sp.name, diet: 'herb', em: sp.em,
      wx: ep.wx, wz: ep.wz, bearing: ep.bearing, r: ep.r, dir: 1, face: 'side', state: 'tamed',
      phase: Math.random() * 6, moveAmt: 0.4, speed: sp.speed, bond: 100, affinity: 100, glow: false,
      baby: true, growth: 0, interceptCd: 0, hitT: 0, telegraph: null, tranq: 0, sleepUntil: 0, distractUntil: 0, slot: G.companions.length
    };
    G.companions.push(comp);
    G.stats.hatched++;
    G._countedHatch = (G._countedHatch || 0) + 1;
    G.seen[ep.species] = true;
    audioPlay('chime');
    ring(0.5, 0.55, 0.04, 0.46, '#ffd76a', 0.8, 5);
    floater('🐣 부화!', '#ffe6a8', 0.5, 0.4, 22);
    toast('🐣 ' + sp.name + ' 부화! 아기 동료가 태어났어요. 먹이를 3번 주면 다 자라요!', 'good', 4000);
    crewSay('jihun', '🐣 알이 깼어! 아기 ' + sp.name + '이 태어났어. 정말 귀엽다…!', { mood: 'happy', priority: 3, dur: 4 });
    saveRecord();
    G.bagDirty = true;
  }

  function gameOver() {
    if (G.over) return;
    G.over = true;
    audioPlay('hurt');
    saveRecord();
    const os = $('overScreen'); if (os) os.hidden = false;
    const st = $('overStats');
    if (st) {
      st.innerHTML = '<span>⏱ 생존 ' + Math.round(G.stats.survived) + '초</span>' +
        '<span>💚 길들인 동료 ' + G.stats.tamed + '</span>' +
        '<span>🐣 부화 ' + G.stats.hatched + '</span>' +
        '<span>💨 회피 ' + G.stats.dodged + '</span>' +
        '<span>🛡 방어 ' + G.stats.blocked + '</span>' +
        '<span>📦 보급 상자 ' + G.stats.crates + '</span>';
    }
    const sm = $('overSummary');
    if (sm) sm.textContent = '정글은 아직 넓어요. 동료와 방벽, 모닥불을 잘 챙기면 더 오래 버틸 수 있어요!';
  }

  /* ============================== 시작/재시작 ============================== */
  function initGameState() {
    const s = loadSettings();
    if (G) {
      G._countedTame = 0; G._countedHatch = 0;
    }
    G = newState();
    G.sound = s.sound !== false;
    G.gyro = !!s.gyro;
    G.keys = {};
    anchorAll();
    G.hand.item = G.selected;
    G.hand.emoji = FOODS[G.selectedFood].em;
    if (JAR.audio) JAR.audio.setEnabled(G.sound !== false);
    lastChips = ''; lastCtxText = ''; lastHint = '';
    const sb = $('btnSound'); if (sb) { sb.classList.toggle('is-off', !G.sound); sb.innerHTML = '<svg class="ic"><use href="#' + (G.sound ? 'i-sound' : 'i-mute') + '"/></svg>'; }
  }

  function startGame() {
    if (!G) initGameState();
    G.started = true; G.over = false;
    const ss = $('startScreen'); if (ss) ss.hidden = true;
    const os = $('overScreen'); if (os) os.hidden = true;
    audioPlay('chime');
    // 초기 생태계: 초식 3 + 원경 브라키오 + 먼 딜로포
    makeDino('para', { bearing: -34, r: 8.2, allowGlow: false, quiet: true });
    makeDino('trike', { bearing: 30, r: 9.6, quiet: true });
    makeDino('ankylo', { bearing: 72, r: 10.8, quiet: true });
    makeDino('brachio', { bearing: -58, r: 17.5, allowGlow: false, quiet: true });
    const dilo = makeDino('dilo', { bearing: -70, r: 14.5, quiet: true });
    dilo.cooldown = G.t + 14;
    G.nextSpawnAt = G.t + 5;
    G.nextCrateAt = G.t + 12;
    crewSay('jihun', '쥬라기 정글 캠프에 온 걸 환영해! 초식은 음식으로, 육식은 절대 길들일 수 없어. 기억해!', { mood: 'happy', priority: 3, dur: 6 });
    G.crew.queue.push({ who: 'taemin', text: '야, 걱정 마. 내가 있잖아… 아, 나도 처음이지만! ㅋㅋ', mood: 'wink', priority: 1, dur: 4.4 });
    updateHUD();
  }

  function restart() {
    closeBag(); closeEggSheet(); closeHelp(); closeBg();
    const oldGyro = G && G.gyro;
    const oldPhoto = G && G.photoImg, oldName = G && G.photoName, oldBg = G && G.bgMode;
    initGameState();
    G.gyro = oldGyro;
    if (oldPhoto) { G.photoImg = oldPhoto; G.photoName = oldName || ''; G.bgMode = oldBg || 'photo'; }
    startGame();
  }

  /* ============================== 입력 ============================== */
  let pointer = { down: false, id: null, x: 0, y: 0, sx: 0, sy: 0, t: 0, moved: 0, multi: false };

  function screenXY(ev) {
    const W = E.VIEW.W, H = E.VIEW.H;
    if (ev.offsetX != null && ev.target && ev.target.id === 'view') return { x: ev.offsetX, y: ev.offsetY };
    const r = ev.target && ev.target.getBoundingClientRect ? ev.target.getBoundingClientRect() : { left: 0, top: 0 };
    return { x: (ev.clientX || 0) - r.left, y: (ev.clientY || 0) - r.top };
  }

  function handleTap(px, py) {
    if (!G.started || G.over) return false;
    syncStatics();
    const W = E.VIEW.W, H = E.VIEW.H;
    const horizonY = E.horizonFor(G.cam, H);
    // 1) 공룡/동료 히트 테스트
    let hit = null, hitScore = 1e9;
    const list = [];
    for (let i = 0; i < G.dinos.length; i++) list.push({ d: G.dinos[i], wild: true });
    for (let i = 0; i < G.companions.length; i++) list.push({ d: G.companions[i], wild: false });
    for (let i = 0; i < list.length; i++) {
      const d = list[i].d;
      if (d.state === 'gone') continue;
      if (d.state === 'ambush' && !d.revealed && !G.lantern) continue;
      const pj = E.project(d.bearing, d.r, G.cam, W, H, horizonY);
      if (!pj) continue;
      const V = JAR.creatures.VIS[d.species] || {};
      const hM = V.h || SPECIES[d.species].h || 1.5;
      const cx = pj.sx, cy = pj.gy - hM * pj.s * 0.5;
      const halfW = Math.max(34, (V.bodyRx || 0.8) * pj.s * 2.2);
      const halfH = Math.max(34, hM * pj.s * 0.68);
      if (px >= cx - halfW && px <= cx + halfW && py >= cy - halfH && py <= cy + halfH) {
        const sc = Math.abs(px - cx) + pj.s * 0.01;
        if (sc < hitScore) { hitScore = sc; hit = d; }
      }
    }
    if (hit) {
      const sel = G.selected;
      if (sel === 'food') { return throwFoodAt(G.selectedFood, hit); }
      if (sel === 'tranq') { return shootDart(hit); }
      if (sel === 'axe' || sel === 'hammer') { return meleeHit(hit, sel); }
      if (sel === 'egg') { toast('🥚 공룡알은 핫바의 공룡알 도구로 부화시켜요.'); return false; }
      // 기본: 바라보기/쓰다듬기
      if (!hit.diet || hit.diet === 'herb' && !hit.wild) { petCompanion(hit); return true; }
      toast('👆 ' + hit.name + ' — 도구를 골라 탭하면 사용! (마취총·음식·도끼·망치)');
      return false;
    }
    // 2) 상자
    for (let i = 0; i < G.crates.length; i++) {
      const c = G.crates[i];
      const pj = E.project(c.bearing, c.r, G.cam, W, H, horizonY);
      if (pj && Math.abs(px - pj.sx) < Math.max(44, pj.s * 0.8) && py > pj.gy - pj.s * 1.6 && py < pj.gy + pj.s * 0.5) return !!collectCrate(c);
    }
    // 3) 덤불
    for (let i = 0; i < G.bushes.length; i++) {
      const b = G.bushes[i];
      const pj = E.project(b.bearing, b.r, G.cam, W, H, horizonY);
      if (pj && Math.abs(px - pj.sx) < Math.max(40, pj.s * 0.9) && py > pj.gy - pj.s * 1.8 && py < pj.gy + pj.s * 0.4) return !!collectBush(b);
    }
    // 4) 나무 (도끼)
    for (let i = 0; i < G.trees.length; i++) {
      const tr = G.trees[i];
      const pj = E.project(tr.bearing, tr.r, G.cam, W, H, horizonY);
      if (pj && Math.abs(px - pj.sx) < Math.max(38, pj.s * 0.9) && py > pj.gy - pj.s * (tr.size || 4.2) * 1.3 && py < pj.gy + pj.s * 0.3) {
        if (G.selected === 'axe') return !!chopTree(tr);
        toast('🪓 도끼를 선택하고 나무를 탭하면 장작을 얻어요.');
        return false;
      }
    }
    // 5) 모닥불
    {
      const pj = E.project(G.fire.bearing, G.fire.r, G.cam, W, H, horizonY);
      if (pj && Math.abs(px - pj.sx) < Math.max(44, pj.s * 1.1) && py > pj.gy - pj.s * 1.8 && py < pj.gy + pj.s * 0.4) {
        if (G.selected === 'lighter') return useLighter();
        toast('🔥 라이터를 선택하고 모닥불을 탭하면 불을 피울 수 있어요.');
        return false;
      }
    }
    // 6) 빈 땅: 음식 선택 중이면 근처 공룡에게
    if (G.selected === 'food') { const d = nearestDino(); if (d) return throwFoodAt(G.selectedFood, d); }
    return false;
  }

  function bindInput() {
    const cv = $('view');
    if (cv && cv.addEventListener) {
      cv.addEventListener('pointerdown', function (ev) {
        if (JAR.audio) JAR.audio.unlock();
        if (pointer.down) return; // 이미 시선 드래그 중이면 무시 (조이스틱은 별도 요소에서 처리)
        const p = screenXY(ev);
        pointer.down = true; pointer.id = ev.pointerId; pointer.sx = p.x; pointer.sy = p.y; pointer.x = p.x; pointer.y = p.y; pointer.t = Date.now(); pointer.moved = 0; pointer.multi = false;
        if (cv.setPointerCapture && ev.pointerId != null) { try { cv.setPointerCapture(ev.pointerId); } catch (e) {} }
      });
      cv.addEventListener('pointermove', function (ev) {
        if (!pointer.down || ev.pointerId !== pointer.id) return;
        const p = screenXY(ev);
        const dx = p.x - pointer.x, dy = p.y - pointer.y;
        pointer.x = p.x; pointer.y = p.y;
        pointer.moved += Math.abs(dx) + Math.abs(dy);
        if (!G.started || G.over) return;
        // 드래그: 시선 회전
        if (ev.pointerType === 'mouse' || pointer.moved > 6) {
          G.dragYaw = G.dragYaw - dx * 0.0072;
          G.cam.pitch = clamp(G.cam.pitch - dy * 0.0034, -0.22, 0.4);
        }
      });
      const endFn = function (ev) {
        if (!pointer.down || ev.pointerId !== pointer.id) return;
        pointer.down = false;
        const dt = Date.now() - pointer.t;
        const p = screenXY(ev);
        if (pointer.moved < 10 && dt < 420 && !pointer.multi) handleTap(p.x, p.y);
        pointer.multi = false;
      };
      cv.addEventListener('pointerup', endFn);
      cv.addEventListener('pointercancel', function () { pointer.down = false; });
    }
    // 키보드: WASD/방향키 이동, Q/E 회전, Shift 달리기, Z/X 회피, Space 방패, F 닦기, B 가방, C 랜턴, R 달리기 토글
    window.addEventListener('keydown', function (ev) {
      if (!G) return;
      const k = ev.key;
      G.keys = G.keys || {};
      const kl = k.length === 1 ? k.toLowerCase() : k;
      G.keys[kl] = true;
      if (!G.started || G.over) return;
      if (kl === ' ') { ev.preventDefault && ev.preventDefault(); raiseShield(); }
      else if (kl === 'z') dodge(-1);
      else if (kl === 'x') dodge(1);
      else if (kl === 'f') wipeVenom();
      else if (kl === 'b') { if (G.bagOpen) closeBag(); else openBag('inv'); }
      else if (kl === 'escape') { closeBag(); closeEggSheet(); closeHelp(); closeBg(); }
      else if (kl === 'c') toggleLantern();
      else if (kl === 'r') toggleRun();
      else if (kl === 'ArrowUp' || kl === 'ArrowDown' || kl === 'ArrowLeft' || kl === 'ArrowRight') { ev.preventDefault && ev.preventDefault(); }
      else if (kl >= '1' && kl <= '8') {
        const idx = parseInt(kl, 10) - 1;
        if (idx < TOOLS.length) onSlotClick(TOOLS[idx].id);
        else onSlotClick('food');
      }
    });
    window.addEventListener('keyup', function (ev) {
      if (!G) return;
      const k = ev.key;
      G.keys = G.keys || {};
      G.keys[k.length === 1 ? k.toLowerCase() : k] = false;
    });
    // 알림/설정 버튼들
    const on = function (id, ev, fn) { const el = $(id); if (el && el.addEventListener) el.addEventListener(ev, fn); };
    on('btnStart', 'click', function () { if (JAR.audio) JAR.audio.unlock(); startGame(); });
    on('btnRetry', 'click', function () { restart(); });
    on('btnSound', 'click', function () {
      G.sound = !G.sound;
      if (JAR.audio) JAR.audio.setEnabled(G.sound);
      saveSettings();
      const sb = $('btnSound'); if (sb) { sb.classList.toggle('is-off', !G.sound); sb.innerHTML = '<svg class="ic"><use href="#' + (G.sound ? 'i-sound' : 'i-mute') + '"/></svg>'; }
      toast(G.sound ? '🔊 소리 켜짐' : '🔇 소리 꺼짐');
    });
    on('btnHelp', 'click', openHelp);
    on('btnHelpClose', 'click', closeHelp);
    on('helpBackdrop', 'click', closeHelp);
    on('btnBagClose', 'click', closeBag);
    on('bagBackdrop', 'click', closeBag);
    on('btnEggClose', 'click', closeEggSheet);
    on('eggBackdrop', 'click', closeEggSheet);
    on('btnShield', 'click', function () { raiseShield(); });
    on('btnDodgeL', 'click', function () { dodge(-1); });
    on('btnDodgeR', 'click', function () { dodge(1); });
    on('btnWipe', 'click', function () { wipeVenom(); });
    on('btnGyro', 'click', function () { toggleGyro(); });
    on('btnRestart', 'click', function () { closeHelp(); restart(); });
    on('btnRun', 'click', toggleRun);
    on('btnBg', 'click', function () { if (G && G.bgOpen) closeBg(); else openBg(); });
    on('btnBgClose', 'click', closeBg);
    on('bgBackdrop', 'click', closeBg);
    on('btnPickPhoto', 'click', function () { const inp = $('photoInput'); if (inp && inp.click) inp.click(); });
    on('photoInput', 'change', function (ev) {
      const inp = ev && ev.target ? ev.target : $('photoInput');
      const f = inp && inp.files && inp.files[0];
      if (f) applyPhotoFile(f);
    });
    on('btnPhotoBg', 'click', usePhotoBg);
    on('btnJungleBg', 'click', setJungleBg);
    on('btnClearPhoto', 'click', clearPhoto);
    bindJoystick();
    on('bagBody', 'click', onBagBodyClick);
    on('ctxAction', 'click', function () { if (G.ctxFn) G.ctxFn(); updateHUD(); });
    const tabs = document.querySelectorAll ? document.querySelectorAll('.tab-btn') : [];
    for (let i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () {
        G.bagTab = tabs[i].getAttribute('data-tab'); G.bagDirty = true; renderBag(); audioPlay('tap');
      });
    }
  }

  function toggleRun() {
    if (!G) return false;
    G.player.runToggle = !G.player.runToggle;
    audioPlay('tap');
    toast(G.player.runToggle ? '🏃 달리기 모드 ON — 더 빠르게! (Shift 누르고 있어도 돼요)' : '🚶 걷기 모드');
    updateHUD();
    return G.player.runToggle;
  }

  // 가상 조이스틱 (왼쪽 아래): 드래그 방향 = 이동, 끝까지 밀면 달리기
  function bindJoystick() {
    const base = $('joyBase'), knob = $('joyKnob');
    if (!base || !base.addEventListener) return;
    const setKnob = function (dx, dy) { if (knob && knob.style) knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)'; };
    const center = function () {
      const r = base.getBoundingClientRect ? base.getBoundingClientRect() : { left: 0, top: 0, width: 120, height: 120 };
      const w = r.width || 120, h = r.height || 120;
      return { x: r.left + w / 2, y: r.top + h / 2, r: Math.max(28, Math.min(w, h) / 2) };
    };
    const apply = function (ev) {
      if (!G) return;
      const c = center();
      const cx = ev.clientX != null ? ev.clientX : (ev.touches && ev.touches[0] ? ev.touches[0].clientX : c.x);
      const cy = ev.clientY != null ? ev.clientY : (ev.touches && ev.touches[0] ? ev.touches[0].clientY : c.y);
      let dx = cx - c.x, dy = cy - c.y;
      const d = Math.sqrt(dx * dx + dy * dy), maxR = c.r * 0.78;
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      setKnob(dx, dy);
      const S = G.joy;
      S.fwd = clamp(-dy / maxR, -1, 1);
      S.strafe = clamp(dx / maxR, -1, 1);
      const push = Math.sqrt(S.fwd * S.fwd + S.strafe * S.strafe);
      S.run = push > 0.93 && S.fwd > 0.55;
      G.mv.fwd = S.fwd; G.mv.strafe = S.strafe; G.mv.run = S.run;
      if (base.classList) base.classList.add('is-active');
      if (ev.preventDefault) ev.preventDefault();
    };
    const end = function (ev) {
      if (!G) return;
      const S = G.joy;
      if (!S.active) return;
      if (ev && ev.pointerId != null && S.id != null && ev.pointerId !== S.id) return;
      S.active = false; S.id = null; S.fwd = 0; S.strafe = 0; S.run = false;
      G.mv.fwd = 0; G.mv.strafe = 0; G.mv.run = false;
      setKnob(0, 0);
      if (base.classList) base.classList.remove('is-active');
    };
    base.addEventListener('pointerdown', function (ev) {
      if (!G || G.over) return;
      const S = G.joy;
      S.active = true; S.id = ev.pointerId != null ? ev.pointerId : null;
      if (base.setPointerCapture && ev.pointerId != null) { try { base.setPointerCapture(ev.pointerId); } catch (e) {} }
      apply(ev);
    });
    base.addEventListener('pointermove', function (ev) {
      if (!G || !G.joy.active) return;
      if (G.joy.id != null && ev.pointerId != null && ev.pointerId !== G.joy.id) return;
      apply(ev);
    });
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
    base.addEventListener('lostpointercapture', end);
  }

  function toggleGyro() {
    G.gyro = !G.gyro;
    saveSettings();
    const gb = $('btnGyro'); if (gb) gb.textContent = '📱 자이로 시선: ' + (G.gyro ? '켜짐' : '꺼짐');
    if (!G.gyro) { G.gyroYaw = 0; toast('📱 자이로 시선 꺼짐'); return; }
    const attach = function () {
      try {
        window.addEventListener('deviceorientation', function (ev) { G.gyroData = { beta: ev.beta, gamma: ev.gamma }; G.gyroBase = null; });
        toast('📱 자이로 시선 켜짐! 기기를 기울여 정글을 둘러보세요.');
      } catch (e) { G.gyro = false; toast('이 기기에서는 자이로를 쓸 수 없어요.'); }
    };
    try {
      if (typeof window !== 'undefined' && window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        Promise.resolve(window.DeviceOrientationEvent.requestPermission()).then(function (res) {
          if (res === 'granted') attach(); else { G.gyro = false; saveSettings(); toast('자이로 권한이 허용되지 않았어요.'); }
        }).catch(function () { G.gyro = false; saveSettings(); });
      } else if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) attach();
      else { G.gyro = false; toast('이 환경에서는 자이로를 지원하지 않아요.'); }
    } catch (e) { G.gyro = false; }
  }

  /* ============================== 제스처(웹 AR 어댑터가 호출) ============================== */
  function gesture(g) {
    if (!G || !G.started || G.over) return false;
    switch (g) {
      case 'palm': return raiseShield();
      case 'fist':
        if (G.venom.length) return wipeVenom();
        if (G.selected === 'hammer') return useHammer();
        if (G.selected === 'axe') { const tr = nearestTree(); if (tr) return chopTree(tr); return meleeHit(nearestDino(), 'axe'); }
        return wipeVenom() || raiseShield();
      case 'pinch':
        if (G.selected === 'food') { const d = nearestDino(); return d ? throwFoodAt(G.selectedFood, d) : false; }
        return shootDart(nearestDino());
      case 'point':
        if (G.companions.length) { petCompanion(nearestCompanion()); }
        { const d = nearestDino(); if (d) { toast('👉 ' + d.name + (d.diet === 'carn' ? ' · 육식(길들이기 불가)!' : ' · 초식')); floater('👉 ' + d.name, '#e8f6d0', 0.5, 0.35, 16); } }
        return true;
      default: return false;
    }
  }

  function setARBackdrop(v, instant) {
    if (!G) return;
    G.arTarget = clamp(v || 0, 0, 1);
    if (instant) G.arBackdrop = G.arTarget; // 카메라 끌 때는 페이드 없이 즉시 정글 배경으로 복귀
  }

  /* ============================== 렌더 루프 ============================== */
  let ctx = null, running = false, lastTs = 0;
  function render() {
    if (!G) return;
    const cv = $('view'); if (!cv) return;
    if (!ctx) {
      try { ctx = cv.getContext ? cv.getContext('2d') : null; } catch (e) { ctx = null; }
      if (!ctx) return;
    }
    // 렌더 직전에도 월드 좌표 → 플레이어 기준 동기화 (테스트/직접 조작 후에도 일관)
    if (G.player) { G.cam.px = G.player.x; G.cam.pz = G.player.z; }
    try { syncStatics(); } catch (e) {}
    E.render(ctx, G, 0);
  }
  function loop(ts) {
    if (!running) return;
    const dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    try {
      update(dt);
      render();
      if (JAR.audio) { const ti = E.timeInfo(G.tod); JAR.audio.tick(ti.night, G.fire.lit && G.fire.fuel > 0, G.rain, G.started); }
    } catch (e) {
      // 런타임 오류가 나도 루프는 계속 (테스트용 보고)
      G._lastError = String(e && e.stack || e);
      if (window.console && console.error) console.error(e);
    }
    if (window.requestAnimationFrame) window.requestAnimationFrame(loop);
  }

  function onResize() {
    const cv = $('view'); if (!cv) return;
    const w = window.innerWidth || 360, h = window.innerHeight || 640;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    E.resize(cv, w, h, dpr);
  }

  /* ============================== 부트 ============================== */
  function boot() {
    initGameState();
    buildHotbar();
    bindInput();
    updateBgUI();
    loadPhotoFromStorage();
    onResize();
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', onResize);
    if (window.requestAnimationFrame) { running = true; window.requestAnimationFrame(loop); }
    updateHUD();
  }

  /* ============================== 익스포트 ============================== */
  const app = {
    boot, update, render, start: startGame, restart, gesture, setARBackdrop,
    selectTool, onSlotClick, useLighter, useHammer, chopTree, collectBush, collectCrate, eatFood, toggleLantern,
    throwFoodAt, applyFood, tameDino, shootDart, hitDart, sleepDino, meleeHit, wipeVenom, raiseShield, dodge,
    placeEgg, hatchEgg, startTelegraph, resolveAttack, makeDino, spawn: makeDino, addVenom, knockPlayer,
    openBag, closeBag, renderBag, openEggSheet, closeEggSheet, closeHelp, crewSay, goodHint, toast, floater,
    petCompanion, findDino, nearestDino, nearestTree, nearestCompanion, computeCtx, updateHUD, handleTap,
    saveSettings, loadRecord, saveRecord, avatarSvg,
    updatePlayer, syncStatics, anchorAll, inPeace, toggleRun, handAction, updateBgUI, applyPhotoFile,
    setJungleBg, usePhotoBg, clearPhoto, loadPhotoFromStorage, openBg, closeBg,
    DATA: { TOOLS, FOODS, FOOD_ORDER, SPECIES, SPECIES_ORDER, EGG_SPECIES, ATTACKS, CREW, CREW_IDLE }
  };
  Object.defineProperty(app, 'state', { get: function () { return G; }, enumerable: true });
  JAR.app = app;

  if (typeof document !== 'undefined' && document.getElementById) {
    if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
