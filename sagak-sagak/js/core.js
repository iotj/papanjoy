'use strict';
/* ============================================================
   🌿 사각사각 — core.js
   순수 로직(헤드리스 테스트 가능): 모드 · 도구(필기 5종·종이 3종·모래 4종) ·
   앰비언스 6채널 · 프리셋 · 타이머 · 호흡 4-4-4 · 스트로크 수학 ·
   책상 물건 6종 히트테스트 · 배경 2장 선택 · 저장소(sagak.v1.*)
   ============================================================ */
(function (global) {
  var SG = global.SG = global.SG || {};

  SG.APP_NAME = '사각사각';
  SG.DPR_CAP = 1.5;
  SG.STORAGE_PREFIX = 'sagak.v1.';
  SG.MAX_VOICES = 20;

  /* ---------- 기본 수학 ---------- */
  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) return a; return v < a ? a : v > b ? b : v; }
  function numOr(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clampDpr(dpr) { dpr = numOr(dpr, 1); return Math.max(1, Math.min(SG.DPR_CAP, dpr)); }
  /* 좌표 기반 결정적 해시(0..1) — 그레인을 프레임마다 새로 뽑지 않는다 */
  function hash2(x, y) {
    var h = (Math.imul((x | 0) + 374761393, 668265263) ^ Math.imul((y | 0) + 1274126177, 2246822519)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function panFromX(x, w) {
    if (!(w > 0)) return 0;
    return clamp((clamp(x, 0, w) / w) * 2 - 1, -1, 1) * 0.85;
  }

  /* ---------- 모드 ---------- */
  SG.MODES = [
    { id: 'paper', icon: '✍️', label: '종이', name: '종이 쓰기', hint: '화면을 천천히 그어 보세요' },
    { id: 'sand', icon: '🪨', label: '모래', name: '모래 빗기', hint: '끌어서 결을 새기고, 조약돌을 톡 두드려 보세요' },
    { id: 'tap', icon: '🪵', label: '태핑', name: '나무·도자기 태핑', hint: '찻잔 · 편백 블록 · 대나무 풍경 · 가죽 다이어리 · 유리 구슬 · 조약돌' },
    { id: 'rain', icon: '🌧️', label: '빗소리', name: '창가 빗소리·차 따르기', hint: '프리셋 하나면 바로 분위기가 완성돼요' },
    { id: 'choco', icon: '🍫', label: '초콜릿', name: '초콜릿 먹기', hint: '포일을 벗기고 · 딱 부러뜨리고 · 아삭 베어 물어요' },
    { id: 'berry', icon: '🍊', label: '과일', name: '과일 껍질 까기', hint: '과일을 고르고 껍질을 사각사각 벗겨 속을 꺼내요' },
    { id: 'memory', icon: '🃏', label: '메모리', name: '메모리 카드 맞추기', hint: '같은 그림 두 장을 찾아 짝을 맞혀요' },
    { id: 'film', icon: '📱', label: '필름', name: '핸드폰 필름 붙이기', hint: '먼지를 닦고 · 필름을 붙이고 · 기포를 싹 밀어내요' },
    { id: 'prank', icon: '🤪', label: '장난', name: '장난치는 방', hint: '도구를 고르고 화면을 톡! 어디서든 그 자리에서 터져요' },
    { id: 'catch', icon: '🧺', label: '과일받기', name: '유이 과일 받기', hint: '바구니를 좌우로 움직여 떨어지는 과일을 받아요' },
    { id: 'sled', icon: '🛷', label: '썰매타기', name: '김천 썰매 타기', hint: '좌우로 쌩쌩 달리며 별·코인을 먹고 장애물을 점프로 넘어요' }
  ];

  /* ---------- 메모리 카드 맞추기 (쉬움 4×2 · 보통 4×3 · 도전 4×4 · 마스터 5×4) ---------- */
  SG.MEMORY_LEVELS = [
    { id: 'easy', label: '쉬움', cols: 4, rows: 2, pairs: 4 },
    { id: 'normal', label: '보통', cols: 4, rows: 3, pairs: 6 },
    { id: 'hard', label: '도전', cols: 4, rows: 4, pairs: 8 },
    { id: 'master', label: '마스터', cols: 5, rows: 4, pairs: 10 }
  ];
  SG.memoryLevelById = function (id) {
    for (var i = 0; i < SG.MEMORY_LEVELS.length; i++) if (SG.MEMORY_LEVELS[i].id === id) return SG.MEMORY_LEVELS[i];
    return SG.MEMORY_LEVELS[1];
  };
  SG.MEMORY_ICONS = [
    { id: 'choco', label: '초콜릿', color: '#7a4c2e' },
    { id: 'berry', label: '블루베리', color: '#55699c' },
    { id: 'cup', label: '찻잔', color: '#a87246' },
    { id: 'pencil', label: '연필', color: '#c6943c' },
    { id: 'pebble', label: '조약돌', color: '#8b8272' },
    { id: 'duck', label: '오리', color: '#d9a52e' },
    { id: 'cloud', label: '구름', color: '#7f9bb8' },
    { id: 'maple', label: '단풍', color: '#c2633a' },
    { id: 'star', label: '별', color: '#d9a52e' },
    { id: 'moon', label: '달', color: '#7f8fb8' },
    { id: 'leaf', label: '잎', color: '#5d9c74' },
    { id: 'heart', label: '하트', color: '#d86a7a' }
  ];
  SG.MEMORY = { flipMs: 230, flipBackMs: 250, matchLockMs: 240, missLockMs: 780, matchAnimMs: 460, peekMs: 2000 };
  function memRng(seed) {
    var a = (seed | 0) || 1;
    return function () {
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  SG.newMemoryGame = function (levelId, seed) {
    var L = SG.memoryLevelById(levelId);
    var rnd = memRng(seed || 1);
    var icons = [];
    for (var p = 0; p < L.pairs; p++) {
      var ic = SG.MEMORY_ICONS[p % SG.MEMORY_ICONS.length];
      icons.push(ic.id, ic.id);
    }
    for (var i = icons.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var tmp = icons[i]; icons[i] = icons[j]; icons[j] = tmp;
    }
    var cards = [];
    for (var k = 0; k < icons.length; k++) {
      var found = null;
      for (var m = 0; m < SG.MEMORY_ICONS.length; m++) if (SG.MEMORY_ICONS[m].id === icons[k]) found = SG.MEMORY_ICONS[m];
      cards.push({ icon: icons[k], color: found ? found.color : '#777', state: 'down', anim: null });
    }
    return { level: L.id, label: L.label, cols: L.cols, rows: L.rows, pairs: L.pairs, cards: cards, moves: 0, matched: 0, firstPick: -1, pending: null, lockUntil: 0, startedAt: 0, elapsedMs: 0, done: false, seed: seed || 1, needPeek: true, peeking: false, peekT0: 0, peekMs: SG.MEMORY.peekMs };
  };
  SG.memoryLayout = function (w, h, cols, rows) {
    var gap = Math.max(5, Math.round(Math.min(w, h) * 0.018));
    var maxW = w * 0.92, maxH = h * 0.90;
    var cellW = Math.min((maxW - gap * (cols - 1)) / cols, ((maxH - gap * (rows - 1)) / rows) * 0.80);
    var cellH = cellW / 0.80;
    var gw = cellW * cols + gap * (cols - 1), gh = cellH * rows + gap * (rows - 1);
    var x0 = (w - gw) / 2, y0 = (h - gh) / 2;
    return { x0: x0, y0: y0, cellW: cellW, cellH: cellH, gap: gap, cols: cols, rows: rows, gw: gw, gh: gh };
  };
  SG.memoryCardAt = function (L, x, y) {
    if (x < L.x0 || y < L.y0 || x > L.x0 + L.gw || y > L.y0 + L.gh) return -1;
    var c = Math.floor((x - L.x0) / (L.cellW + L.gap)), r = Math.floor((y - L.y0) / (L.cellH + L.gap));
    if (c < 0 || c >= L.cols || r < 0 || r >= L.rows) return -1;
    var idx = r * L.cols + c;
    /* 카드 사각형 안인지 */
    var cx0 = L.x0 + c * (L.cellW + L.gap), cy0 = L.y0 + r * (L.cellH + L.gap);
    if (x > cx0 + L.cellW || y > cy0 + L.cellH) return -1;
    return idx;
  };
  /* 최고 기록: "시도:밀리초" 문자열 */
  SG.memoryBestKey = function (levelId) { return 'sagak.v1.memBest.' + SG.memoryLevelById(levelId).id; };
  SG.parseBest = function (str) {
    if (!str) return null;
    var p = String(str).split(':');
    if (p.length !== 2) return null;
    var m = Number(p[0]), ms = Number(p[1]);
    if (!isFinite(m) || !isFinite(ms) || m <= 0 || ms < 0) return null;
    return { moves: Math.round(m), ms: Math.round(ms) };
  };
  SG.formatBest = function (best) {
    if (!best) return '기록 없음';
    return SG.fmtTime(best.ms) + ' · ' + best.moves + '번';
  };
  SG.isBetterBest = function (next, prev) {
    if (!prev) return true;
    if (next.moves !== prev.moves) return next.moves < prev.moves;
    return next.ms < prev.ms;
  };
  SG.encodeBest = function (moves, ms) { return Math.round(moves) + ':' + Math.round(ms); };

  /* ---------- 필름(강화유리) 붙이기: ① 먼지 닦기 → ② 필름 붙이기 → ③ 기포 밀어내기 ---------- */
  SG.FILM = { dustCount: 4, bubbles: 7, adhesionMs: 1100, doneShineMs: 1500, wipeTol: 0.085, popTol: 0.055, snapTol: 0.17, startOffX: -0.30, startOffY: 0.15 };
  SG.filmLayout = function (w, h) {
    var ratio = 9 / 17.5;
    var maxH = h * 0.90, maxW = w * 0.60;
    var pw = Math.min(maxW, maxH * ratio);
    var ph = pw / ratio;
    var x0 = Math.round((w - pw) / 2), y0 = Math.round((h - ph) / 2);
    var bez = Math.max(4, Math.round(pw * 0.055));
    return { x0: x0, y0: y0, w: pw, h: ph, r: pw * 0.13, bezel: bez, sx0: x0 + bez, sy0: y0 + bez, sw: pw - bez * 2, sh: ph - bez * 2 };
  };
  SG.filmToNorm = function (L, x, y) {
    return { u: (x - L.sx0) / L.sw, v: (y - L.sy0) / L.sh };
  };
  SG.newFilmState = function (seed) {
    var rnd = memRng((seed | 0) || 7), i;
    var dust = [];
    for (i = 0; i < SG.FILM.dustCount; i++) dust.push({ u: 0.16 + rnd() * 0.68, v: 0.14 + rnd() * 0.72, r: 0.030 + rnd() * 0.016, cleaned: false });
    var bubbles = [];
    for (i = 0; i < SG.FILM.bubbles; i++) bubbles.push({ u: 0.14 + rnd() * 0.72, v: 0.14 + rnd() * 0.72, r: 0.020 + rnd() * 0.022, popped: false });
    return { step: 'dust', dust: dust, cleaned: 0, film: 0, filmT0: 0, filmOff: { x: SG.FILM.startOffX, y: SG.FILM.startOffY }, bubbles: bubbles, popped: 0, stepT0: 0, startedAt: 0, doneAt: 0, elapsedMs: 0, score: 0, combo: 0, seed: (seed | 0) || 7 };
  };
  SG.filmApplyBox = function (L, st) {
    var off = (st && st.filmOff) || { x: 0, y: 0 };
    var fw = L.sw - 6, fh = L.sh - 6;
    return { x: L.sx0 + 3 + off.x * L.sw, y: L.sy0 + 3 + off.y * L.sh, w: fw, h: fh, cx: L.sx0 + L.sw / 2 + off.x * L.sw, cy: L.sy0 + L.sh / 2 + off.y * L.sh };
  };
  SG.filmAligned = function (st) {
    var off = (st && st.filmOff) || { x: 0, y: 0 };
    return Math.sqrt(off.x * off.x + off.y * off.y) <= SG.FILM.snapTol;
  };
  SG.filmDustHit = function (st, n, tol) {
    tol = tol === undefined ? SG.FILM.wipeTol : tol;
    for (var i = 0; i < st.dust.length; i++) {
      var d = st.dust[i];
      if (d.cleaned) continue;
      var du = d.u - n.u, dv = d.v - n.v;
      if (du * du + dv * dv <= (d.r + tol) * (d.r + tol)) return i;
    }
    return -1;
  };
  SG.filmBubbleHit = function (st, n, tol) {
    tol = tol === undefined ? SG.FILM.popTol : tol;
    for (var i = 0; i < st.bubbles.length; i++) {
      var b = st.bubbles[i];
      if (b.popped) continue;
      var du = b.u - n.u, dv = b.v - n.v;
      if (du * du + dv * dv <= (b.r + tol) * (b.r + tol)) return i;
    }
    return -1;
  };

  /* ---------- 과일 껍질 까기 (블루베리 4종 + 귤·사과·키위·바나나·복숭아 5종 = 9종) ----------
     꼭지 똑/뾱! → 빙 둘러(또는 위→아래로) 껍질 벗기기 → 팡!! 톡!! 과육 속 공개 */
  SG.BERRY = { strips: 12, comboMuls: [1, 2, 3, 5], feverAt: 3, wrapDivisor: 9.2, autoFinishAt: 0.78, easyGain: 1.6, rubRadius: 1.62, crownHitScale: 0.78, tapGain: 0.085 };
  SG.BERRY_VARIETIES = [
    /* ── 새 과일 5종: 귤 · 사과 · 키위 · 바나나 · 복숭아 ── */
    { id: 'tangerine', label: '귤', icon: '🍊', kind: 'citrus', r: 1.02, rx: 1.06, ry: 0.94,
      skin: '#f58a1f', skinHi: '#ffc35e', skinLo: '#c4560b', frost: '#fff3da', frostA: 0.55,
      fleshA: '#ffc15a', fleshB: '#ff8a2a', juice: '#ffa63d', pith: '#fff6e6',
      scoreMul: 1, ice: false, strips: 10, wrap: 8.8, rub: 'around', sound: 'citrus',
      crownWord: '똑!', peelWord: '찌이익!', burstWord: '톡! 톡! 팡!', crownHint: '꼭지를 똑!',
      crownInk: '#b3540a', burstInk: '#d05f0a', hint: '꼭지를 똑! · 빙 둘러 벗기면 알맹이가 톡톡!',
      spark: ['#ffb347', '#ff8a2a', '#ffe0a0', '#ffffff', '#ffd257'], droplet: ['#ffb347', '#ff8a2a', '#ffe0a0', '#ffffff'],
      ripple: '255,186,96', ripple2: '255,236,190', crownPitch: 980 },
    { id: 'apple', label: '사과', icon: '🍎', kind: 'apple', r: 1.04, rx: 1.00, ry: 1.00,
      skin: '#d82b2f', skinHi: '#ff7a6e', skinLo: '#8e1218', speck: '#ffe6a8',
      fleshA: '#fff3cf', fleshB: '#f2dca2', juice: '#ffe6a8', pith: '#fff8e2',
      scoreMul: 2, ice: false, strips: 16, wrap: 13.8, rub: 'around', sound: 'apple', spiral: true,
      crownWord: '사각!', peelWord: '서걱! 서걱!', burstWord: '팡! 사각!', crownHint: '꼭지를 딱!',
      crownInk: '#a3161c', burstInk: '#b3232b', hint: '꼭지를 딱! · 빙글빙글 돌려 긴 껍질을 한 줄로!',
      spark: ['#ff7a6e', '#ffe6a8', '#ffffff', '#fff3cf'], droplet: ['#ffd7c2', '#fff3cf', '#ffffff'],
      ripple: '255,196,176', ripple2: '255,238,200', crownPitch: 1120 },
    { id: 'kiwi', label: '키위', icon: '🥝', kind: 'kiwi', r: 1.06, rx: 0.80, ry: 1.00,
      skin: '#9a6b3f', skinHi: '#cfa274', skinLo: '#6b4426', fuzz: '#e8d0a8',
      fleshA: '#a8ea5e', fleshB: '#3f9a3a', juice: '#9ad94a', pith: '#f2ffe0',
      scoreMul: 1, ice: false, strips: 9, wrap: 9.8, rub: 'around', sound: 'kiwi',
      crownWord: '톡!', peelWord: '스윽~', burstWord: '싹! 팡!', crownHint: '꼭지를 톡!',
      crownInk: '#5a4a20', burstInk: '#3f8a2a', hint: '꼭지를 톡! · 빙 둘러 보들보들 벗기면 초록 속!',
      spark: ['#b9f06a', '#7bdc4f', '#f2ffe0', '#ffffff', '#1f3a1a'], droplet: ['#b9f06a', '#7bdc4f', '#f2ffe0'],
      ripple: '168,228,116', ripple2: '240,255,210', crownPitch: 700 },
    { id: 'banana', label: '바나나', icon: '🍌', kind: 'banana', r: 1.08, rx: 0.62, ry: 1.02,
      skin: '#ffd93b', skinHi: '#fff08a', skinLo: '#c99b12', ridge: '#e8b81f',
      fleshA: '#fff6d8', fleshB: '#eed9a4', juice: '#ffe89a', pith: '#fffbe8',
      scoreMul: 1, ice: false, strips: 5, wrap: 2.2, rub: 'down', sound: 'banana',
      crownWord: '똑!', peelWord: '쓰르륵!', burstWord: '쏘옥! 팡!', crownHint: '꼭지를 똑!',
      crownInk: '#8a6a00', burstInk: '#a9810a', hint: '꼭지를 똑! · 위에서 아래로 쭉쭉 벗겨요!',
      spark: ['#fff08a', '#ffd93b', '#fffbe8', '#ffffff'], droplet: ['#fff08a', '#ffd93b', '#fffbe8'],
      ripple: '255,230,130', ripple2: '255,250,220', crownPitch: 760 },
    { id: 'peach', label: '복숭아', icon: '🍑', kind: 'peach', r: 1.02, rx: 0.98, ry: 1.00,
      skin: '#ff9a8a', skinHi: '#ffd0b8', skinLo: '#e05a55', blush: '#ff6f86',
      fleshA: '#ffd98a', fleshB: '#ff9f7a', juice: '#ffb27a', pith: '#fff0d8',
      scoreMul: 3, ice: false, strips: 10, wrap: 10.4, rub: 'around', sound: 'peach',
      crownWord: '톡!', peelWord: '사르르~', burstWord: '팡! 쥬시!', crownHint: '꼭지를 톡!',
      crownInk: '#b0483f', burstInk: '#c0504a', hint: '꼭지를 톡! · 살살 빙 둘러 벗기면 복숭아 살!',
      spark: ['#ffd27a', '#ff9f7a', '#fff3d0', '#ffffff', '#ff8fa0'], droplet: ['#ffd27a', '#ff9f7a', '#fff3d0'],
      ripple: '255,186,166', ripple2: '255,236,206', crownPitch: 820 },
    /* ── 기존 블루베리 4종 (그대로 유지) ── */
    { id: 'classic', label: '일반', icon: '🫐', kind: 'berry', r: 1.00, rx: 1.00, ry: 1.00, skin: '#5b6c9a', skinHi: '#94a9d0', skinLo: '#2f3a5c', frost: '#d5e1f0', frostA: 0.75, fleshA: '#6fe394', fleshB: '#7c5fd9', juice: '#8a68e0', scoreMul: 1, ice: false, strips: 12, wrap: 9.2, rub: 'around', sound: 'berry', crownWord: '뾱!', peelWord: '쫄각!', burstWord: '팡!! 톡!!', crownHint: '꼭지를 뾱!', crownInk: '#3d4a72', burstInk: '#7a4fd0', hint: '꼭지를 뾱! · 빙 둘러 벗기면 젤리 속이 짠!', spark: ['#94a9d0', '#d5e1f0', '#5b6c9a'], droplet: ['#8a68e0', '#6fe394', '#7c5fd9'], ripple: '190,150,240', ripple2: '255,240,255', crownPitch: 860 },
    { id: 'jumbo', label: '점보 킹', icon: '🫐', kind: 'berry', r: 1.28, rx: 1.00, ry: 1.00, skin: '#4d5f95', skinHi: '#8ea3d6', skinLo: '#27325a', frost: '#cfdcee', frostA: 0.70, fleshA: '#63dd8a', fleshB: '#6d52d0', juice: '#7b5bd8', scoreMul: 2, ice: false, strips: 12, wrap: 9.2, rub: 'around', sound: 'berry', crownWord: '뾱!!', peelWord: '쫄각!', burstWord: '팡!! 톡!!', crownHint: '꼭지를 뾱!', crownInk: '#34406e', burstInk: '#7a4fd0', hint: '꼭지를 뾱! · 빙 둘러 벗기면 젤리 속이 짠!', spark: ['#94a9d0', '#d5e1f0', '#5b6c9a'], droplet: ['#7b5bd8', '#63dd8a', '#6d52d0'], ripple: '190,150,240', ripple2: '255,240,255', crownPitch: 860 },
    { id: 'gold', label: '골드 허니', icon: '🫐', kind: 'berry', r: 1.06, rx: 1.00, ry: 1.00, skin: '#c9973a', skinHi: '#f6d67c', skinLo: '#8a5f1e', frost: '#f9e9b8', frostA: 0.65, fleshA: '#ffd257', fleshB: '#f08b3a', juice: '#f5a83c', scoreMul: 3, ice: false, strips: 12, wrap: 9.2, rub: 'around', sound: 'berry', crownWord: '뾱!', peelWord: '쫄각!', burstWord: '팡!! 톡!!', crownHint: '꼭지를 뾱!', crownInk: '#8a5a12', burstInk: '#7a4fd0', hint: '꼭지를 뾱! · 빙 둘러 벗기면 젤리 속이 짠!', spark: ['#f6d67c', '#f9e9b8', '#c9973a'], droplet: ['#f5a83c', '#ffd257', '#f08b3a'], ripple: '190,150,240', ripple2: '255,240,255', crownPitch: 860 },
    { id: 'ice', label: '아이스 서리', icon: '🫐', kind: 'berry', r: 1.10, rx: 1.00, ry: 1.00, skin: '#8fb4d8', skinHi: '#dcf0fb', skinLo: '#567aa6', frost: '#f4fcff', frostA: 0.90, fleshA: '#7fe6ea', fleshB: '#7a76e8', juice: '#8fd8f2', scoreMul: 2, ice: true, strips: 12, wrap: 9.2, rub: 'around', sound: 'berry', crownWord: '사각!', peelWord: '쫄각!', burstWord: '사각!! 팡!!', crownHint: '꼭지를 뾱!', crownInk: '#3b78a8', burstInk: '#2f6fa6', hint: '꼭지를 뾱! · 빙 둘러 벗기면 젤리 속이 짠!', spark: ['#d9f2ff', '#9fd4f2', '#ffffff'], droplet: ['#8fd8f2', '#7fe6ea', '#7a76e8'], ripple: '180,230,250', ripple2: '255,240,255', crownPitch: 1150 }
  ];
  SG.berryVarietyById = function (id) {
    for (var i = 0; i < SG.BERRY_VARIETIES.length; i++) if (SG.BERRY_VARIETIES[i].id === id) return SG.BERRY_VARIETIES[i];
    for (var j = 0; j < SG.BERRY_VARIETIES.length; j++) if (SG.BERRY_VARIETIES[j].id === 'classic') return SG.BERRY_VARIETIES[j];
    return SG.BERRY_VARIETIES[0];
  };
  SG.berryStrips = function (v) { return (v && v.strips) || SG.BERRY.strips; };
  SG.berryWrap = function (v) { return (v && v.wrap) || SG.BERRY.wrapDivisor; };
  SG.berryRub = function (v) { return (v && v.rub) || 'around'; };
  SG.berryLayout = function (w, h, varietyId) {
    var v = SG.berryVarietyById(varietyId);
    var baseR = clamp(Math.min(w, h) * 0.30, 34, 110);
    var R = baseR * v.r;
    var rx = R * (v.rx || 1), ry = R * (v.ry || 1);
    var cx = w * 0.5, cy = h * 0.50 - h * 0.01;
    return {
      cx: cx, cy: cy, R: R, rx: rx, ry: ry, baseR: baseR,
      crownX: cx + R * 0.06, crownY: cy - ry + R * 0.02,
      bowlX: w - baseR * 0.86, bowlY: h - baseR * 0.72, bowlR: baseR * 0.62
    };
  };
  SG.berryCrownHit = function (L, x, y) {
    var dx = x - L.crownX, dy = y - (L.crownY + L.R * 0.06);
    var rr = L.R * (SG.BERRY.crownHitScale || 0.78);
    return (dx * dx + dy * dy) <= rr * rr;
  };
  /* 껍질 벗기기 문지름 판정 — 아주 너그러운 반경(기본 1.62 × 껍질 반지름) */
  SG.berryRubHit = function (L, x, y) {
    var k = SG.BERRY.rubRadius || 1.62;
    var dx = (x - L.cx) / ((L.rx || L.R) * k), dy = (y - L.cy) / ((L.ry || L.R) * k);
    return (dx * dx + dy * dy) <= 1;
  };
  SG.berryBodyHit = function (L, x, y) {
    var rx = L.rx || L.R, ry = L.ry || L.R;
    var dx = (x - L.cx) / rx, dy = (y - L.cy) / ry;
    return (dx * dx + dy * dy) <= 1.06 * 1.06;
  };
  SG.berryComboMul = function (idx) { return SG.BERRY.comboMuls[clamp(idx | 0, 0, SG.BERRY.comboMuls.length - 1)]; };
  SG.newBerryState = function (varietyId, keep) {
    var v = SG.berryVarietyById(varietyId);
    var bowl = keep ? keep.bowl : 0, score = keep ? keep.score : 0, comboIdx = keep ? keep.comboIdx : 0, fever = keep ? keep.fever : 0;
    var bowlList = keep && keep.bowlList ? keep.bowlList.slice() : [];
    return { variety: v.id, crownDone: false, peel: 0, stripsPeeled: 0, phase: 'crown', doneAt: 0, bowl: bowl, bowlList: bowlList, score: score, comboIdx: comboIdx, fever: fever, seed: keep ? keep.seed + 1 : 1 };
  };

  /* ---------- 초콜릿 먹기 (4×2 = 8조각 바 · 포일 벗기기 · 딱 부러뜨리기 · 아삭 베어물기) ---------- */
  SG.CHOCO = { cols: 4, rows: 2, squares: 8, bitesPerSquare: 3, foilColStart: 2, peelCol2: 0.30, peelCol3: 0.85 };
  SG.CHOCO_FLAVORS = [
    { id: 'dark', label: '다크', top: '#633a24', mid: '#47271a', deep: '#2c1610', edge: '#8a5636', sheen: 0.20, crumb: ['#4a2a1a', '#6b3d24', '#2e1810'], fleck: '#d2a872', fleckA: 0.55, almond: 0, bumps: 0, cookie: 0 },
    { id: 'milk', label: '밀크', top: '#9a6642', mid: '#7a4c2e', deep: '#54301c', edge: '#be8c62', sheen: 0.16, crumb: ['#8a5836', '#a5714a', '#5e3a22'], fleck: '#f2d8b0', fleckA: 0.30, almond: 0, bumps: 0, cookie: 0 },
    { id: 'white', label: '화이트', top: '#f8ecd6', mid: '#eddcbe', deep: '#d2bc96', edge: '#fffaf0', sheen: 0.10, crumb: ['#f3e4c8', '#e6d2ac', '#fff6e2'], fleck: '#a98560', fleckA: 0.30, almond: 0, bumps: 0, cookie: 0 },
    { id: 'crunch', label: '크런치', top: '#8f5d38', mid: '#70472b', deep: '#4a2c18', edge: '#b98a5e', sheen: 0.15, crumb: ['#d8a765', '#a06b40', '#f5e0b4'], fleck: '#f5e0b4', fleckA: 0.40, almond: 0, bumps: 1, cookie: 0 },
    { id: 'strawberry', label: '딸기', top: '#e29aa0', mid: '#c97882', deep: '#a15460', edge: '#f6c3c7', sheen: 0.18, crumb: ['#e7a8ad', '#cc8089', '#f6ccd0'], fleck: '#b2384a', fleckA: 0.70, almond: 0, bumps: 0, cookie: 0 },
    { id: 'matcha', label: '말차', top: '#94ae70', mid: '#768f54', deep: '#55683d', edge: '#bdd29c', sheen: 0.14, crumb: ['#a1b87e', '#7b9359', '#607445'], fleck: '#3f6a2e', fleckA: 0.40, almond: 0, bumps: 0, cookie: 0 },
    { id: 'almond', label: '아몬드', top: '#a87349', mid: '#8a5a34', deep: '#654022', edge: '#d0a075', sheen: 0.16, crumb: ['#b08050', '#926238', '#e0c298'], fleck: '#f3e0bd', fleckA: 0.30, almond: 1, bumps: 0, cookie: 0 },
    { id: 'cookie', label: '쿠앤크', top: '#efe7da', mid: '#ddd2c2', deep: '#b4a795', edge: '#fbf7ef', sheen: 0.09, crumb: ['#efe7da', '#3a2a20', '#c9bcab'], fleck: '#33251c', fleckA: 0.90, almond: 0, bumps: 0, cookie: 1 }
  ];
  SG.chocoFlavorById = function (id) {
    for (var i = 0; i < SG.CHOCO_FLAVORS.length; i++) if (SG.CHOCO_FLAVORS[i].id === id) return SG.CHOCO_FLAVORS[i];
    return SG.CHOCO_FLAVORS[0];
  };
  SG.chocoLayout = function (w, h) {
    var C = SG.CHOCO;
    var bw = clamp(Math.min(w * 0.80, h * 0.74, 340), 150, 340);
    var bh = Math.round(bw * 0.60);
    var x0 = Math.round((w - bw) / 2);
    var y0 = Math.round((h - bh) / 2 - h * 0.03);
    return { x0: x0, y0: y0, bw: bw, bh: bh, cw: bw / C.cols, chh: bh / C.rows, cols: C.cols, rows: C.rows };
  };
  SG.chocoCellAt = function (L, x, y) {
    if (x < L.x0 || y < L.y0 || x >= L.x0 + L.bw || y >= L.y0 + L.bh) return null;
    var c = Math.floor((x - L.x0) / L.cw), r = Math.floor((y - L.y0) / L.chh);
    if (c < 0 || c >= L.cols || r < 0 || r >= L.rows) return null;
    return { c: c, r: r, idx: r * L.cols + c, cx: L.x0 + (c + 0.5) * L.cw, cy: L.y0 + (r + 0.5) * L.chh };
  };
  SG.chocoExposed = function (peel, c) {
    if (c < SG.CHOCO.foilColStart) return true;
    if (c === 2) return peel >= SG.CHOCO.peelCol2;
    return peel >= SG.CHOCO.peelCol3;
  };
  SG.chocoFoilLeft = function (L, peel) {
    var xStart = L.x0 + L.bw * 0.5;
    return xStart + clamp(peel, 0, 1) * (L.bw * 0.5);
  };
  SG.chocoFoilHit = function (L, peel, x, y) {
    if (clamp(peel, 0, 1) >= 1) return false;
    var fl = SG.chocoFoilLeft(L, peel);
    return x >= fl - 10 && x <= L.x0 + L.bw + 16 && y >= L.y0 - 14 && y <= L.y0 + L.bh + 14;
  };
  SG.newChocoBar = function (flavorId, seed) {
    var f = SG.chocoFlavorById(flavorId);
    var sq = [];
    for (var i = 0; i < SG.CHOCO.squares; i++) sq.push({ state: 'intact', bites: 0 });
    return { flavor: f.id, peel: 0, squares: sq, bites: 0, eaten: 0, snapped: 0, seed: numOr(seed, 1) };
  };

  SG.prankById = function (id) {
    for (var i = 0; i < SG.PRANK_TOOLS.length; i++) if (SG.PRANK_TOOLS[i].id === id) return SG.PRANK_TOOLS[i];
    return SG.PRANK_TOOLS[0];
  };
  SG.modeById = function (id) {
    for (var i = 0; i < SG.MODES.length; i++) if (SG.MODES[i].id === id) return SG.MODES[i];
    return SG.MODES[0];
  };

  /* ---------- 필기도구 6종 (지우개 포함) ---------- */
  SG.PAPER_TOOLS = [
    { id: 'pencil', label: '연필', color: '#4a423a', width: 2.2, widthVar: 1.4, alpha: 0.82, grain: 0.55, soundDur: 0.15, cutoff: 3200, q: 0.9, gain: 1.0 },
    { id: 'fountain', label: '만년필', color: '#2b3b4e', width: 2.9, widthVar: 1.1, alpha: 0.92, grain: 0.10, soundDur: 0.19, cutoff: 1500, q: 0.7, gain: 0.85 },
    { id: 'brush', label: '붓', color: '#3a312a', width: 15.0, widthVar: 7.0, alpha: 0.30, grain: 0.45, soundDur: 0.26, cutoff: 780, q: 0.5, gain: 0.8 },
    { id: 'marker', label: '사인펜', color: '#37424b', width: 4.2, widthVar: 0.8, alpha: 0.88, grain: 0.05, soundDur: 0.17, cutoff: 2100, q: 0.8, gain: 0.76 },
    { id: 'crayon', label: '크레파스', color: '#5a3d2e', width: 7.4, widthVar: 3.4, alpha: 0.60, grain: 0.95, soundDur: 0.18, cutoff: 1300, q: 0.6, gain: 0.95 },
    { id: 'eraser', label: '지우개', color: '#f1e8d6', width: 26.0, widthVar: 5.0, alpha: 1.0, grain: 0, soundDur: 0.20, cutoff: 620, q: 0.6, gain: 1.0, erase: true }
  ];
  SG.toolById = function (id) {
    for (var i = 0; i < SG.PAPER_TOOLS.length; i++) if (SG.PAPER_TOOLS[i].id === id) return SG.PAPER_TOOLS[i];
    return SG.PAPER_TOOLS[0];
  };
  /* 크레파스 색깔 7종 (빨강·주황·노랑·초록·하늘·보라·갈색 — 기본은 기존 크레파스 갈색) */
  SG.CRAYON_COLORS = [
    { id: 'red', label: '빨강', color: '#c9342e' },
    { id: 'orange', label: '주황', color: '#e07a24' },
    { id: 'yellow', label: '노랑', color: '#d9a81e' },
    { id: 'green', label: '초록', color: '#3f8f4e' },
    { id: 'sky', label: '하늘', color: '#3f8fd0' },
    { id: 'purple', label: '보라', color: '#7a4fa8' },
    { id: 'brown', label: '갈색', color: '#5a3d2e' }
  ];
  SG.crayonColorById = function (id) {
    for (var i = 0; i < SG.CRAYON_COLORS.length; i++) if (SG.CRAYON_COLORS[i].id === id) return SG.CRAYON_COLORS[i];
    for (var j = 0; j < SG.CRAYON_COLORS.length; j++) if (SG.CRAYON_COLORS[j].id === 'brown') return SG.CRAYON_COLORS[j];
    return SG.CRAYON_COLORS[0];
  };

  /* 종이 톤 3종 — 소리의 공명이 조금씩 달라진다 */
  SG.PAPER_TONES = [
    { id: 'ivory', label: '미색 노트', freq: 1.00, air: 1.00, gain: 1.00 },
    { id: 'hanji', label: '한지', freq: 0.88, air: 1.28, gain: 0.96 },
    { id: 'kraft', label: '크라프트', freq: 0.78, air: 0.78, gain: 1.06 }
  ];
  SG.toneById = function (id) {
    for (var i = 0; i < SG.PAPER_TONES.length; i++) if (SG.PAPER_TONES[i].id === id) return SG.PAPER_TONES[i];
    return SG.PAPER_TONES[0];
  };

  /* ---------- 모래 빗기 도구 4종 선택 (손가락 · 나무 갈퀴 · 조개 · 빗살 도장) ---------- */
  SG.SAND_TOOLS = [
    { id: 'finger', label: '손가락', spacing: 44, spanRatio: 0.30, minSpan: 88, maxSpan: 132, lw: 10, lwLight: 4.4, dark: 'rgba(112,84,52,0.30)', light: 'rgba(255,247,228,0.44)', dash: null, base: 0.18 },
    { id: 'rake', label: '나무 갈퀴', spacing: 26, spanRatio: 0.20, minSpan: 52, maxSpan: 104, lw: 3.4, lwLight: 1.9, dark: 'rgba(92,66,38,0.52)', light: 'rgba(255,248,230,0.56)', dash: null, base: 0.24 },
    { id: 'shell', label: '조개', spacing: 18, spanRatio: 0.28, minSpan: 54, maxSpan: 108, lw: 2.8, lwLight: 1.5, dark: 'rgba(104,76,44,0.42)', light: 'rgba(255,249,232,0.56)', dash: null, scallop: true, base: 0.22 },
    { id: 'comb', label: '빗살 도장', spacing: 11, spanRatio: 0.28, minSpan: 55, maxSpan: 110, lw: 2.0, lwLight: 1.2, dark: 'rgba(112,84,52,0.40)', light: 'rgba(255,247,228,0.50)', dash: null, base: 0.26 }
  ];
  SG.sandToolById = function (id) {
    for (var i = 0; i < SG.SAND_TOOLS.length; i++) if (SG.SAND_TOOLS[i].id === id) return SG.SAND_TOOLS[i];
    return SG.SAND_TOOLS[0];
  };
  SG.sandSpan = function (w, h, toolId) {
    var tool = SG.sandToolById(toolId);
    var s = Math.min(w, h) * tool.spanRatio;
    return clamp(Math.round(s / tool.spacing) * tool.spacing, tool.minSpan, tool.maxSpan);
  };
  SG.rakeOffsets = function (span, spacing) {
    spacing = spacing || 13;
    var half = Math.floor((span / spacing) / 2);
    var out = [];
    for (var i = -half; i <= half; i++) out.push(i * spacing);
    return out;
  };
  SG.rakeSegment = function (prev, cur, span, spacing) {
    var dx = cur.x - prev.x, dy = cur.y - prev.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var offs = SG.rakeOffsets(span, spacing);
    var teeth = [];
    if (dist > 0.0001) {
      var ux = dx / dist, uy = dy / dist;
      var px = -uy, py = ux; /* 진행 방향의 수직 */
      for (var i = 0; i < offs.length; i++) {
        var o = offs[i];
        teeth.push({ off: o, x1: prev.x + px * o, y1: prev.y + py * o, x2: cur.x + px * o, y2: cur.y + py * o });
      }
    }
    return { dist: dist, teeth: teeth, px: dist > 0.0001 ? -dy / dist : 0, py: dist > 0.0001 ? dx / dist : 0 };
  };
  SG.sandMetrics = function (speed, pressure, toolId) {
    var tool = SG.sandToolById(toolId);
    var sp = clamp(numOr(speed, 0), 0, 4);
    var p = clamp(numOr(pressure, 0.5), 0.05, 1);
    var base = tool.base || 0.22;
    return {
      tool: tool.id,
      level: Math.round(clamp(base + sp * 0.40 + p * 0.14, 0, 1) * 1000) / 1000,
      cutoff: 1100 + sp * 650 + p * 200,
      dur: 0.20
    };
  };

  /* ---------- 앰비언스 6채널 · 프리셋 3종 ---------- */
  SG.AMBIENCE = [
    { id: 'rain', icon: '🌧️', label: '빗소리', gain: 0.50 },
    { id: 'fire', icon: '🔥', label: '벽난로 장작', gain: 0.46 },
    { id: 'wind', icon: '🍃', label: '부드러운 바람', gain: 0.42 },
    { id: 'stream', icon: '💧', label: '계곡 물소리', gain: 0.46 },
    { id: 'cricket', icon: '🦗', label: '밤 귀뚜라미', gain: 0.34 },
    { id: 'tea', icon: '🍵', label: '따뜻한 차 따르기', gain: 0.44 }
  ];
  SG.ambById = function (id) {
    for (var i = 0; i < SG.AMBIENCE.length; i++) if (SG.AMBIENCE[i].id === id) return SG.AMBIENCE[i];
    return null;
  };

  SG.PRESETS = [
    { id: 'rainy-night', icon: '🌙', label: '비 오는 밤', mix: { rain: 0.80, fire: 0.14, wind: 0.30, stream: 0.10, cricket: 0.00, tea: 0.00 } },
    { id: 'quiet-study', icon: '📖', label: '조용한 서재', mix: { rain: 0.22, fire: 0.40, wind: 0.08, stream: 0.00, cricket: 0.00, tea: 0.35 } },
    { id: 'warm-teahouse', icon: '🫖', label: '따뜻한 찻집', mix: { rain: 0.26, fire: 0.46, wind: 0.00, stream: 0.12, cricket: 0.08, tea: 0.60 } }
  ];
  SG.presetById = function (id) {
    for (var i = 0; i < SG.PRESETS.length; i++) if (SG.PRESETS[i].id === id) return SG.PRESETS[i];
    return null;
  };
  SG.defaultMix = function () {
    var p = SG.presetById('rainy-night'), m = {};
    for (var i = 0; i < SG.AMBIENCE.length; i++) m[SG.AMBIENCE[i].id] = p.mix[SG.AMBIENCE[i].id];
    return m;
  };
  SG.applyPreset = function (id) {
    var p = SG.presetById(id) || SG.PRESETS[0], m = {};
    for (var i = 0; i < SG.AMBIENCE.length; i++) m[SG.AMBIENCE[i].id] = p.mix[SG.AMBIENCE[i].id];
    return { preset: p.id, mix: m };
  };
  /* 사용자가 슬라이더를 직접 만지면 프리셋은 'custom' 이 된다 */
  SG.customMix = function (mix, ch, value) {
    var m = {};
    for (var i = 0; i < SG.AMBIENCE.length; i++) {
      var id = SG.AMBIENCE[i].id;
      m[id] = id === ch ? clamp(value, 0, 1) : clamp(mix && mix[id], 0, 1);
    }
    return { preset: 'custom', mix: m };
  };

  /* ---------- 힐링 타이머 ---------- */
  SG.TIMER_OPTIONS = [5, 10, 15, 0]; /* 0 = 무제한 */
  SG.fmtTime = function (ms) {
    ms = Math.max(0, Math.ceil(numOr(ms, 0) / 1000) * 1000);
    var total = Math.round(ms / 1000);
    var m = Math.floor(total / 60), s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };
  function Timer(minutes) {
    minutes = Number(minutes);
    if (SG.TIMER_OPTIONS.indexOf(minutes) < 0) minutes = 0;
    this.minutes = minutes;
    this.totalMs = minutes > 0 ? minutes * 60000 : 0;
    this.remainingMs = this.totalMs;
    this.running = false;
    this.done = false;
    this.endAt = 0;
  }
  Timer.prototype.start = function (now) {
    now = numOr(now, 0);
    this.running = this.totalMs > 0;
    this.done = false;
    this.remainingMs = this.totalMs;
    this.endAt = now + this.totalMs;
    return this.running;
  };
  Timer.prototype.tick = function (now) {
    if (!this.running) return this.remainingMs;
    now = numOr(now, 0);
    this.remainingMs = Math.max(0, this.endAt - now);
    if (this.remainingMs <= 0) { this.running = false; this.done = true; }
    return this.remainingMs;
  };
  Timer.prototype.stop = function () { this.running = false; this.remainingMs = this.totalMs; };
  SG.Timer = Timer;

  /* ---------- 호흡 4-4-4 ---------- */
  SG.BREATH = { inhale: 4, hold: 4, exhale: 4, cycle: 12, minRing: 0.42 };
  function easeInOut(t) { t = clamp(t, 0, 1); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  SG.breathPhase = function (t) {
    t = Math.max(0, numOr(t, 0));
    var B = SG.BREATH;
    var cycle = Math.floor(t / B.cycle);
    var p = t - cycle * B.cycle;
    if (p < B.inhale) return { phase: 'inhale', label: '들이쉬세요', progress: p / B.inhale, cycle: cycle, ring: lerp(B.minRing, 1, easeInOut(p / B.inhale)) };
    if (p < B.inhale + B.hold) return { phase: 'hold', label: '잠시 멈춤', progress: (p - B.inhale) / B.hold, cycle: cycle, ring: 1 };
    return { phase: 'exhale', label: '내쉬세요', progress: (p - B.inhale - B.hold) / B.exhale, cycle: cycle, ring: lerp(1, B.minRing, easeInOut((p - B.inhale - B.hold) / B.exhale)) };
  };

  /* ---------- 종이 스트로크 수학 ---------- */
  SG.paperMetrics = function (toolId, speed, pressure) {
    var tool = SG.toolById(toolId);
    var p = clamp(numOr(pressure, 0.5), 0.05, 1);
    var sp = clamp(numOr(speed, 0), 0, 4);
    var slow = 1 - Math.min(1, sp / 2.2); /* 천천히 그으면 1 */
    var width = tool.width * (0.68 + 0.52 * p) * (0.82 + 0.30 * slow) + tool.widthVar * slow * p * 0.45;
    var alpha = clamp(tool.alpha * (0.58 + 0.36 * slow + 0.16 * p), 0.05, 1);
    var level = clamp(0.22 + sp * 0.42 + p * 0.16, 0, 1);
    return {
      tool: tool.id, width: Math.round(width * 100) / 100, alpha: Math.round(alpha * 1000) / 1000,
      level: Math.round(level * 1000) / 1000,
      cutoff: tool.cutoff + sp * 700 + p * 220, q: tool.q, grain: tool.grain,
      dur: tool.soundDur
    };
  };
  SG.paperStep = function (prev, cur, dtMs, toolId, pressure) {
    var dx = cur.x - prev.x, dy = cur.y - prev.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var dt = Math.max(1, numOr(dtMs, 16));
    var speed = dist / dt;
    var m = SG.paperMetrics(toolId, speed, pressure);
    return { dist: dist, speed: speed, metrics: m, dx: dx, dy: dy };
  };

  /* ---------- 책상 물건 6종 (정규화 좌표 0..1) ---------- */
  SG.DESK_OBJECTS = [
    { id: 'ceramic', label: '도자기 찻잔', cx: 0.22, cy: 0.36, rx: 0.135, ry: 0.175, pitch: 620, material: 'ceramic', breakWord: '와장창!', spark: ['#fffdf8', '#f0e9dc', '#9fb7c4', '#c7bcaa'] },
    { id: 'hinoki', label: '편백 블록', cx: 0.50, cy: 0.26, rx: 0.130, ry: 0.150, pitch: 315, material: 'wood', breakWord: '쾅! 파사삭!', spark: ['#f4e2b8', '#dfc592', '#c2a26a', '#9a7248'] },
    { id: 'bamboo', label: '대나무 풍경', cx: 0.79, cy: 0.38, rx: 0.110, ry: 0.215, pitch: 520, material: 'bamboo', breakWord: '파사삭!', spark: ['#ddd097', '#bdb57e', '#848a56', '#f0e8c0'] },
    { id: 'leather', label: '가죽 다이어리', cx: 0.22, cy: 0.79, rx: 0.165, ry: 0.155, pitch: 0, material: 'leather', breakWord: '쿵!', spark: ['#84522f', '#6a3f23', '#45261a', '#a55b42'] },
    { id: 'glass', label: '유리 구슬', cx: 0.50, cy: 0.70, rx: 0.105, ry: 0.165, pitch: 2100, material: 'glass', breakWord: '쨍그랑!', spark: ['#eaf6fc', '#b7dcee', '#8fc3dc', '#ffffff'] },
    { id: 'pebble', label: '조약돌', cx: 0.78, cy: 0.80, rx: 0.125, ry: 0.135, pitch: 1250, material: 'stone', breakWord: '뚝! 파사삭!', spark: ['#d9d2c6', '#a79e90', '#8c8272', '#f0e8da'] }
  ];
  /* ---------- 장난 모드 도구 11종 (아이들이 깔깔 웃고 스트레스도 풀리는 장난) ---------- */
  SG.PRANK_TOOLS = [
    { id: 'fart', icon: '💨', label: '방귀', pop: '뿌우웅~', color: '#7d9147' },
    { id: 'duck', icon: '🦆', label: '꽥', pop: '꽥!', color: '#c77f1e' },
    { id: 'feather', icon: '🪶', label: '깃털', pop: '히히히', color: '#a86aa8' },
    { id: 'confetti', icon: '🎉', label: '팡', pop: '팡!', color: '#3f8a5f' },
    { id: 'boing', icon: '🎺', label: '삐뽀', pop: '삐뽀!', color: '#3f74b0' },
    { id: 'punch', icon: '🥊', label: '때리기', pop: '퍽! 팡!', color: '#c2593c' },
    { id: 'tear', icon: '📄', label: '찢기', pop: '찌이익!', color: '#5b7fa6' },
    { id: 'glass', icon: '💥', label: '유리 깨기', pop: '와장창!', color: '#3a7fa0' },
    { id: 'stamp', icon: '🔴', label: '도장', pop: '쾅!', color: '#b03a3a' },
    { id: 'whistle', icon: '📯', label: '호루라기', pop: '삐-익!', color: '#3f8a5f' },
    { id: 'bubblewrap', icon: '🫧', label: '뽁뽁', pop: '뽁! 뽁!', color: '#6a8fc7' }
  ];
  SG.TAP_TOOLS = [
    { id: 'hand', icon: '👋', label: '손으로 탭' },
    { id: 'hammer', icon: '🔨', label: '망치' },
    { id: 'axe', icon: '🪓', label: '도끼' }
  ];
  SG.tapToolById = function (id) {
    for (var i = 0; i < SG.TAP_TOOLS.length; i++) if (SG.TAP_TOOLS[i].id === id) return SG.TAP_TOOLS[i];
    return SG.TAP_TOOLS[0];
  };
  SG.pickDesk = function (nx, ny) {
    for (var i = SG.DESK_OBJECTS.length - 1; i >= 0; i--) {
      var o = SG.DESK_OBJECTS[i];
      var ex = (nx - o.cx) / o.rx, ey = (ny - o.cy) / o.ry;
      if (ex * ex + ey * ey <= 1) return o;
    }
    return null;
  };
  SG.tapPitch = function (id, rnd) {
    rnd = clamp(numOr(rnd, 0.5), 0, 1);
    var o = null;
    for (var i = 0; i < SG.DESK_OBJECTS.length; i++) if (SG.DESK_OBJECTS[i].id === id) o = SG.DESK_OBJECTS[i];
    if (!o) return { kind: 'desk', pitch: 190 + rnd * 30 };
    if (o.id === 'leather') return { kind: 'leather', pitch: 110 + rnd * 20 };
    return { kind: o.id, pitch: o.pitch * (0.94 + rnd * 0.12) };
  };

  /* ---------- 2D / 3D 보기 (의사 3D 원근 투영 · CSS transform 과 같은 수식) ---------- */
  SG.VIEWS = [{ id: '2d', label: '2D' }, { id: '3d', label: '3D' }];
  SG.VIEW3D = { perspective: 1100, rx: 30, ry: 0, scale: 0.88, tiltX: 4, tiltY: 5 };
  SG.viewById = function (id) { return String(id) === '3d' ? '3d' : '2d'; };
  /* 평면(로컬 CSS px) → 화면(scene 기준 px). transform: perspective(P) rotateX(rx) rotateY(ry) scale(s) */
  SG.project3D = function (lx, ly, w, h, p) {
    p = p || SG.VIEW3D;
    var rx = (p.rx || 0) * Math.PI / 180, ry = (p.ry || 0) * Math.PI / 180;
    var P = p.perspective || SG.VIEW3D.perspective, s = p.scale || 1;
    var X = (lx - w / 2) * s, Y = (ly - h / 2) * s;
    var x1 = X * Math.cos(ry), z1 = -X * Math.sin(ry);
    var y2 = Y * Math.cos(rx) - z1 * Math.sin(rx);
    var z2 = Y * Math.sin(rx) + z1 * Math.cos(rx);
    var k = P / (P - z2);
    return { x: w / 2 + x1 * k, y: h / 2 + y2 * k, z: z2, k: k };
  };
  /* 화면(scene 기준 px) → 평면 로컬 좌표 (닫힌 해). 시점 뒤면 null */
  SG.unproject3D = function (sx, sy, w, h, p) {
    p = p || SG.VIEW3D;
    var rx = (p.rx || 0) * Math.PI / 180, ry = (p.ry || 0) * Math.PI / 180;
    var P = p.perspective || SG.VIEW3D.perspective, s = p.scale || 1;
    var dx = sx - w / 2, dy = sy - h / 2;
    var cosa = Math.cos(rx), sina = Math.sin(rx), cosb = Math.cos(ry);
    var tanb = cosb === 0 ? 0 : Math.sin(ry) / cosb;
    var D = 1 + (dy * sina) / (P * cosa) - (dx * tanb * sina * sina) / (P * cosa) - (dx * tanb * cosa) / P;
    if (!(D > 0.0001) || Math.abs(cosb) < 0.0001) return null;
    var W = P / D;
    var X = (dx * W) / (P * cosb);
    var Y = (W * (dy - dx * tanb * sina)) / (P * cosa);
    return { x: X / s + w / 2, y: Y / s + h / 2 };
  };

  /* ---------- 배경 그라데이션 선택(1·2) · 선명도 (공개 빌드: 이미지 없음 · CSS 그라데이션 레이어) ---------- */
  SG.BG_OPTIONS = [
    { id: '1', label: '배경 1' },
    { id: '2', label: '배경 2' }
  ];
  SG.bgById = function (id) {
    for (var i = 0; i < SG.BG_OPTIONS.length; i++) if (SG.BG_OPTIONS[i].id === String(id)) return SG.BG_OPTIONS[i];
    return SG.BG_OPTIONS[0];
  };
  SG.bgLayers = function (clarity, activeId) {
    var c = clamp(numOr(clarity, 35), 0, 100) / 100;
    var active = SG.bgById(activeId).id;
    var opts = {};
    for (var i = 0; i < SG.BG_OPTIONS.length; i++) {
      var id = SG.BG_OPTIONS[i].id;
      opts[id] = { softVisible: id === active, clear: id === active ? c : 0 };
    }
    return { active: active, clear: c, veil: 0.46 - 0.26 * c, options: opts };
  };

  /* ---------- 🧺 과일 받기 (유이 바구니 게임 — 끝없이 이어지는 힐링 도파민) ----------
     아래쪽 유이가 바구니를 들고 서서 위에서 떨어지는 과일을 받는다.
     · 과일 6종(귤·사과·키위·바나나·복숭아·블루베리) + 황금 별(보너스 50점)
     · 통통 도토리: 콤보만 리셋(하트 없음 · 벌점 없음) · 낙엽/물방울: 해 없음
     · 콤보 3 → ×2 · 6 → ×3 · 10 → ×5 · 최고 기록 sagak.v1.catchBest ---------- */
  SG.CATCH = {
    spawnFirstMs: 520, spawnMinMs: 340, spawnBaseMs: 800, spawnDecayPerSec: 7.5,
    fallRate: 0.38, fallRateMax: 0.64, fallRampSec: 40,
    starChance: 0.07, basketHalfRatio: 0.155, basketHalfMin: 44, basketHalfMax: 96
  };
  SG.CATCH_TYPES = [
    { id: 'tangerine', label: '귤', icon: '🍊', kind: 'fruit', points: 10, weight: 22, rMul: 1.00, pitch: 660, word: '톡!', ink: '#c25a0c', spark: ['#ffb347', '#ff8a2a', '#ffe0a0', '#ffffff'] },
    { id: 'apple', label: '사과', icon: '🍎', kind: 'fruit', points: 15, weight: 18, rMul: 1.05, pitch: 760, word: '사각!', ink: '#b3232b', spark: ['#ff7a6e', '#ffe6a8', '#ffffff', '#ffd7c2'] },
    { id: 'kiwi', label: '키위', icon: '🥝', kind: 'fruit', points: 12, weight: 14, rMul: 0.92, pitch: 560, word: '쏙!', ink: '#4a7a1e', spark: ['#b9f06a', '#7bdc4f', '#f2ffe0', '#ffffff'] },
    { id: 'banana', label: '바나나', icon: '🍌', kind: 'fruit', points: 12, weight: 14, rMul: 1.02, pitch: 840, word: '팡!', ink: '#a9810a', spark: ['#fff08a', '#ffd93b', '#fffbe8', '#ffffff'] },
    { id: 'peach', label: '복숭아', icon: '🍑', kind: 'fruit', points: 20, weight: 12, rMul: 1.04, pitch: 900, word: '쏙!', ink: '#b0483f', spark: ['#ffd27a', '#ff9f7a', '#fff3d0', '#ffffff'] },
    { id: 'blueberry', label: '블루베리', icon: '🫐', kind: 'fruit', points: 8, weight: 12, rMul: 0.74, pitch: 1040, word: '톡!', ink: '#3d4a72', spark: ['#94a9d0', '#d5e1f0', '#8a68e0', '#ffffff'] },
    { id: 'star', label: '황금 별', icon: '⭐', kind: 'star', points: 50, weight: 0, rMul: 1.14, pitch: 1320, word: '반짝!', ink: '#b8860b', spark: ['#ffd24a', '#fff3b0', '#ffffff', '#ffb347', '#ffe98a'] },
    { id: 'acorn', label: '도토리', icon: '🌰', kind: 'acorn', points: 0, weight: 10, rMul: 0.86, pitch: 300, word: '통통!', ink: '#7a4f24', spark: ['#c99a62', '#9a6b3f', '#f0d6b0'] },
    { id: 'leaf', label: '낙엽', icon: '🍂', kind: 'leaf', points: 0, weight: 7, rMul: 0.80, pitch: 0, word: '사각', ink: '#9a5a1e', spark: ['#e0a24a', '#c97a2e', '#f6d6a0'] },
    { id: 'drop', label: '물방울', icon: '💧', kind: 'drop', points: 0, weight: 6, rMul: 0.68, pitch: 0, word: '톡', ink: '#2f7fb0', spark: ['#bfe8ff', '#7fc4ee', '#ffffff'] }
  ];
  SG.catchTypeById = function (id) {
    for (var i = 0; i < SG.CATCH_TYPES.length; i++) if (SG.CATCH_TYPES[i].id === id) return SG.CATCH_TYPES[i];
    return SG.CATCH_TYPES[0];
  };
  SG.catchComboMul = function (combo) {
    combo = Math.max(0, combo | 0);
    if (combo >= 10) return 5;
    if (combo >= 6) return 3;
    if (combo >= 3) return 2;
    return 1;
  };
  SG.catchBestKey = 'sagak.v1.catchBest';
  SG.catchLayout = function (w, h) {
    var C = SG.CATCH;
    var half = clamp(w * C.basketHalfRatio, C.basketHalfMin, C.basketHalfMax);
    return {
      w: w, h: h, cx: w * 0.5,
      basketY: h * 0.875, basketHalf: half,
      minX: half + 6, maxX: Math.max(half + 7, w - half - 6),
      itemR: clamp(w * 0.058, 14, 26)
    };
  };
  SG.catchBasketX = function (st, L) { return L.minX + clamp(st.x, 0, 1) * (L.maxX - L.minX); };
  SG.catchSetTarget = function (st, nx) { st.tx = clamp(nx, 0, 1); return st.tx; };
  SG.catchNudge = function (st, d) { st.tx = clamp(st.tx + d, 0, 1); return st.tx; };
  function catchRnd(st) {
    st.rngState = (Math.imul(st.rngState >>> 0, 1664525) + 1013904223) >>> 0;
    return st.rngState / 4294967296;
  }
  SG.newCatchState = function (seed) {
    var sd = ((seed | 0) || 7) >>> 0;
    return {
      score: 0, combo: 0, bestCombo: 0, caught: 0, stars: 0, acorns: 0, leaves: 0, drops: 0,
      items: [], elapsedMs: 0, spawnInMs: SG.CATCH.spawnFirstMs,
      x: 0.5, tx: 0.5, rngState: (Math.imul(sd, 2654435761) >>> 0) || 7, seed: seed || 1
    };
  };
  SG.catchPickType = function (st) {
    var r = catchRnd(st);
    if (r < SG.CATCH.starChance) return 'star';
    var tot = 0, i, t;
    for (i = 0; i < SG.CATCH_TYPES.length; i++) { t = SG.CATCH_TYPES[i]; if (t.weight > 0) tot += t.weight; }
    var pick = catchRnd(st) * tot, acc = 0;
    for (i = 0; i < SG.CATCH_TYPES.length; i++) {
      t = SG.CATCH_TYPES[i]; if (!(t.weight > 0)) continue;
      acc += t.weight;
      if (pick < acc) return t.id;
    }
    return 'tangerine';
  };
  SG.catchMakeItem = function (L, typeId, x, y, vy) {
    var t = SG.catchTypeById(typeId);
    return {
      type: t.id, x: x, y: y, vy: vy, r: L.itemR * t.rMul, rot: 0,
      spin: t.kind === 'leaf' ? 2.4 : (t.kind === 'drop' ? 0 : 1.2),
      swayAmp: t.kind === 'leaf' ? L.itemR * 0.5 : (t.kind === 'drop' ? 0 : L.itemR * 0.10),
      swayF: 2.4, ph: 0, crossed: false
    };
  };
  /* 한 프레임 진행(순수 로직) → 잡음/놓침/통통 이벤트 배열 반환 */
  SG.catchStep = function (st, dtMs, L) {
    var dt = Math.max(0, Math.min(0.05, numOr(dtMs, 16) / 1000));
    var ev = [];
    if (!st || !L || !(L.w > 0)) return ev;
    st.elapsedMs += dt * 1000;
    var k = 1 - Math.exp(-dt * 16);
    st.x += (st.tx - st.x) * k;
    if (Math.abs(st.tx - st.x) < 0.0006) st.x = st.tx;
    var sec = st.elapsedMs / 1000;
    var fallFactor = 1 + Math.min(0.68, (sec / SG.CATCH.fallRampSec) * 0.68);
    st.spawnInMs -= dt * 1000;
    var guard = 0;
    while (st.spawnInMs <= 0 && guard++ < 4) {
      var tid = SG.catchPickType(st);
      var t = SG.catchTypeById(tid);
      var r = L.itemR * t.rMul;
      var margin = r + 10;
      var span = Math.max(1, L.w - margin * 2);
      var x = margin + catchRnd(st) * span;
      var vy = L.h * SG.CATCH.fallRate * (0.86 + catchRnd(st) * 0.28) * fallFactor;
      var it = SG.catchMakeItem(L, tid, x, -r - 6, vy);
      it.ph = catchRnd(st) * 6.283;
      it.spin = (catchRnd(st) - 0.5) * (t.kind === 'fruit' || t.kind === 'star' ? 2.4 : 3.6);
      st.items.push(it);
      ev.push({ kind: 'spawn', type: tid, spawnKind: t.kind });
      st.spawnInMs += Math.max(SG.CATCH.spawnMinMs, SG.CATCH.spawnBaseMs - sec * SG.CATCH.spawnDecayPerSec) * (0.82 + catchRnd(st) * 0.36);
    }
    var bx = SG.catchBasketX(st, L);
    var keep = [];
    for (var i = 0; i < st.items.length; i++) {
      var it2 = st.items[i];
      var def = SG.catchTypeById(it2.type);
      it2.y += it2.vy * dt;
      if (it2.swayAmp) it2.x += Math.cos(sec * it2.swayF + it2.ph) * it2.swayAmp * dt;
      if (it2.x < it2.r + 4) it2.x = it2.r + 4; else if (it2.x > L.w - it2.r - 4) it2.x = L.w - it2.r - 4;
      it2.rot += it2.spin * dt;
      if (!it2.crossed && it2.y >= L.basketY) {
        it2.crossed = true;
        if (Math.abs(it2.x - bx) <= L.basketHalf + it2.r * 0.4) {
          var mulBefore = SG.catchComboMul(st.combo);
          if (def.kind === 'fruit' || def.kind === 'star') {
            st.combo++;
            if (st.combo > st.bestCombo) st.bestCombo = st.combo;
            var mul = SG.catchComboMul(st.combo);
            var gain = Math.round(def.points * mul);
            st.score += gain;
            if (def.kind === 'star') st.stars++; else st.caught++;
            ev.push({ kind: def.kind === 'star' ? 'star' : 'catch', type: def.id, fruit: def.id, points: gain, combo: st.combo, mul: mul, tierUp: mul > mulBefore ? mul : 0, x: it2.x, y: L.basketY });
          } else if (def.kind === 'acorn') {
            st.acorns++; st.combo = 0;
            ev.push({ kind: 'acorn', type: def.id, x: it2.x, y: L.basketY, comboBefore: mulBefore });
          } else if (def.kind === 'leaf') {
            st.leaves++;
            ev.push({ kind: 'leaf', type: def.id, x: it2.x, y: L.basketY });
          } else {
            st.drops++;
            ev.push({ kind: 'drop', type: def.id, x: it2.x, y: L.basketY });
          }
          continue;
        }
      }
      if (it2.y - it2.r > L.h + 10) {
        if (def.kind === 'fruit' || def.kind === 'star') ev.push({ kind: 'miss', type: def.id, x: it2.x });
        continue;
      }
      keep.push(it2);
    }
    st.items = keep;
    return ev;
  };

  /* ---------- 🛷 썰매 타기 (김천 사계절썰매장 다운힐 — 별·코인·부스트·장애물·하트 3) ----------
     썰매가 앞으로 쌩쌩 내려가며 점점 빨라진다.
     · 눈꽃 코인 10 · 황금 별 50 · 부스트 패드 20(+2.2초 가속) · 장애물(눈사람·바위·솔방울 통나무)
     · 점프(0.56초)로 공중에 뜨면 장애물을 넘는다 · 부딪히면 하트 -1, 1.4초 반짝 무적
     · 거리(m) + 보너스 = 점수 · 최고 기록 sagak.v1.sledBest ---------- */
  SG.SLED = { hearts: 3, invulnMs: 1400, jumpMs: 560, jumpClearH: 0.32, boostMs: 2200, boostMul: 1.65, baseSpeed: 9, rampPerSec: 0.34, maxSpeed: 24, progRateDiv: 26, hitTol: 0.092, getTol: 0.108 };
  SG.SLED_TYPES = [
    { id: 'coin', label: '눈꽃 코인', icon: '❄️', kind: 'good', points: 10, rMul: 0.82 },
    { id: 'star', label: '황금 별', icon: '⭐', kind: 'good', points: 50, rMul: 1.05 },
    { id: 'boost', label: '부스트 패드', icon: '🚀', kind: 'boost', points: 20, rMul: 1.30 },
    { id: 'snowman', label: '눈사람', icon: '⛄', kind: 'bad', points: 0, rMul: 1.06 },
    { id: 'rock', label: '바위', icon: '🪨', kind: 'bad', points: 0, rMul: 0.98 },
    { id: 'log', label: '솔방울 통나무', icon: '🪵', kind: 'bad', points: 0, rMul: 1.10 }
  ];
  SG.sledTypeById = function (id) {
    for (var i = 0; i < SG.SLED_TYPES.length; i++) if (SG.SLED_TYPES[i].id === id) return SG.SLED_TYPES[i];
    return SG.SLED_TYPES[0];
  };
  SG.sledBestKey = 'sagak.v1.sledBest';
  SG.sledLayout = function (w, h) {
    var range = Math.max(54, Math.min(w * 0.36, h * 0.44));
    return {
      w: w, h: h, cx: w * 0.5, horizonY: h * 0.30, playerY: h * 0.80,
      range: range, halfTop: range * 0.30, halfBot: range * 1.28
    };
  };
  SG.sledScale = function (prog) { return 0.24 + 0.76 * Math.pow(clamp(prog, 0, 1.3), 1.5); };
  SG.sledY = function (L, prog) { return L.horizonY + (L.playerY - L.horizonY) * Math.pow(Math.max(0, prog), 1.5); };
  SG.sledX = function (L, u, prog) { return L.cx + u * L.range * SG.sledScale(prog); };
  SG.sledPlayerX = function (L, x) { return L.cx + clamp(x, -1, 1) * L.range; };
  SG.sledScore = function (st) { return Math.floor(st.dist) + st.bonus; };
  SG.sledJumpH = function (st) {
    if (!(st.jumpMs > 0)) return 0;
    var u = 1 - st.jumpMs / st.jumpDur;
    return Math.sin(Math.PI * clamp(u, 0, 1));
  };
  SG.newSledState = function (seed) {
    var sd = ((seed | 0) || 3) >>> 0;
    return {
      phase: 'run', hearts: SG.SLED.hearts, dist: 0, bonus: 0, items: [], elapsedMs: 0,
      speed: SG.SLED.baseSpeed, boostMs: 0, jumpMs: 0, jumpDur: SG.SLED.jumpMs,
      invulnMs: 0, hits: 0, stars: 0, coins: 0, boosts: 0, cleared: 0, misses: 0,
      ux: 0, x: 0, nextSpawnDist: 7, rngState: (Math.imul(sd, 2654435761) >>> 0) || 3, seed: seed || 1, doneAt: 0
    };
  };
  SG.sledSetTarget = function (st, ux) { if (st.phase === 'run') st.ux = clamp(ux, -1, 1); return st.ux; };
  SG.sledNudge = function (st, d) { if (st.phase === 'run') st.ux = clamp(st.ux + d, -1, 1); return st.ux; };
  SG.sledJump = function (st) {
    if (!st || st.phase !== 'run') return { ok: false, reason: 'done' };
    if (st.jumpMs > 0) return { ok: false, reason: 'air' };
    st.jumpMs = st.jumpDur;
    return { ok: true };
  };
  SG.sledPickType = function (st, sec) {
    var pBad = sec < 2.4 ? 0 : clamp(0.17 + sec * 0.0045, 0.17, 0.34);
    var r = catchRnd(st);
    if (r < pBad) {
      var bad = ['snowman', 'rock', 'log'];
      return bad[Math.min(2, Math.floor(catchRnd(st) * 3))];
    }
    var r2 = catchRnd(st);
    if (r2 < 0.72) return 'coin';
    if (r2 < 0.86) return 'star';
    return 'boost';
  };
  /* 한 프레임 진행(순수 로직) → 먹음/점프/충돌/게임오버 이벤트 배열 반환 */
  SG.sledStep = function (st, dtMs, L, now) {
    var dt = Math.max(0, Math.min(0.05, numOr(dtMs, 16) / 1000));
    var ev = [];
    if (!st || !L || !(L.w > 0)) return ev;
    if (st.phase !== 'run') { st.jumpMs = Math.max(0, st.jumpMs - dt * 1000); return ev; }
    st.elapsedMs += dt * 1000;
    var sec = st.elapsedMs / 1000;
    var k = 1 - Math.exp(-dt * 15);
    st.x += (st.ux - st.x) * k;
    if (Math.abs(st.ux - st.x) < 0.001) st.x = st.ux;
    if (st.boostMs > 0) st.boostMs = Math.max(0, st.boostMs - dt * 1000);
    var base = Math.min(SG.SLED.maxSpeed, SG.SLED.baseSpeed + sec * SG.SLED.rampPerSec);
    var target = base * (st.boostMs > 0 ? SG.SLED.boostMul : 1);
    st.speed += (target - st.speed) * (1 - Math.exp(-dt * (st.boostMs > 0 ? 9 : 3.2)));
    st.dist += st.speed * dt;
    if (st.jumpMs > 0) st.jumpMs = Math.max(0, st.jumpMs - dt * 1000);
    if (st.invulnMs > 0) st.invulnMs = Math.max(0, st.invulnMs - dt * 1000);
    var guard = 0;
    while (st.dist >= st.nextSpawnDist && guard++ < 3) {
      var tid = SG.sledPickType(st, sec);
      var tdef = SG.sledTypeById(tid);
      var u = (catchRnd(st) * 2 - 1) * 0.86;
      st.items.push({ type: tid, u: u, prog: 0, resolved: false });
      st.nextSpawnDist += Math.max(3.8, 7.8 - sec * 0.05) * (0.82 + catchRnd(st) * 0.36);
      ev.push({ kind: 'spawn', type: tid, spawnKind: tdef.kind });
    }
    var dp = st.speed * dt / SG.SLED.progRateDiv;
    var plX = SG.sledPlayerX(L, st.x);
    var jumpH = SG.sledJumpH(st);
    var tolGet = L.w * SG.SLED.getTol, tolHit = L.w * SG.SLED.hitTol;
    var keep = [];
    for (var i = 0; i < st.items.length; i++) {
      var it = st.items[i];
      it.prog += dp;
      var def = SG.sledTypeById(it.type);
      if (!it.resolved && it.prog >= 0.86) {
        var sc = SG.sledScale(it.prog);
        var ix = L.cx + it.u * L.range * sc;
        var dx = Math.abs(ix - plX);
        if (def.kind === 'good' || def.kind === 'boost') {
          if (dx <= tolGet) {
            it.resolved = true;
            st.bonus += def.points;
            if (it.type === 'coin') st.coins++;
            else if (it.type === 'star') st.stars++;
            else { st.boosts++; st.boostMs = SG.SLED.boostMs; }
            ev.push({ kind: it.type, type: it.type, points: def.points, x: ix, y: SG.sledY(L, it.prog), u: it.u, prog: it.prog });
            continue;
          }
        } else if (dx <= tolHit) {
          if (st.jumpMs > 0 && jumpH >= SG.SLED.jumpClearH) {
            it.resolved = true; st.cleared++; st.bonus += 5;
            ev.push({ kind: 'clear', type: it.type, points: 5, x: ix, y: SG.sledY(L, it.prog) });
          } else if (st.invulnMs <= 0) {
            it.resolved = true;
            st.hearts = Math.max(0, st.hearts - 1); st.hits++;
            st.invulnMs = SG.SLED.invulnMs;
            var over = st.hearts <= 0;
            if (over) { st.phase = 'done'; st.doneAt = numOr(now, st.elapsedMs); }
            ev.push({ kind: 'hit', type: it.type, hearts: st.hearts, over: over, x: ix, y: SG.sledY(L, it.prog) });
            continue;
          }
        }
      }
      if (it.prog >= 1.28) {
        if (def.kind === 'good' || def.kind === 'boost') st.misses++;
        continue;
      }
      keep.push(it);
    }
    st.items = keep;
    return ev;
  };

  /* ---------- 저장소 (sagak.v1.*) ---------- */
  SG.PREF_KEYS = {
    mode: 'sagak.v1.mode', volume: 'sagak.v1.volume', muted: 'sagak.v1.muted',
    bgClarity: 'sagak.v1.bgClarity', bg: 'sagak.v1.bg', healMinutes: 'sagak.v1.healMinutes',
    preset: 'sagak.v1.preset', breath: 'sagak.v1.breath', pen: 'sagak.v1.pen',
    paperTone: 'sagak.v1.paperTone', sandTool: 'sagak.v1.sandTool', view: 'sagak.v1.view',
    prankTool: 'sagak.v1.prankTool', chocoFlavor: 'sagak.v1.chocoFlavor', berryVariety: 'sagak.v1.berryVariety', memoryLevel: 'sagak.v1.memoryLevel',
    tapTool: 'sagak.v1.tapTool',
    filmBest: 'sagak.v1.filmBest', filmCombo: 'sagak.v1.filmCombo', crayonColor: 'sagak.v1.crayonColor',
    catchBest: 'sagak.v1.catchBest', sledBest: 'sagak.v1.sledBest'
  };
  SG.mixKey = function (ch) { return 'sagak.v1.mix.' + ch; };

  SG.defaults = function () {
    return {
      mode: 'paper', volume: 0.8, muted: false, bgClarity: 35, bg: '1', healMinutes: 0,
      preset: 'rainy-night', breath: false, pen: 'pencil', paperTone: 'ivory', sandTool: 'finger', view: '2d', prankTool: 'fart', chocoFlavor: 'dark', berryVariety: 'classic', memoryLevel: 'normal', tapTool: 'hand', filmBest: '', filmCombo: 0, crayonColor: 'brown', catchBest: '', sledBest: '',
      mix: SG.defaultMix()
    };
  };

  function sget(storage, key) {
    try { return storage ? storage.getItem(key) : null; } catch (e) { return null; }
  }
  SG.readPrefs = function (storage) {
    var out = SG.defaults(), d = out, v, i;
    v = sget(storage, SG.PREF_KEYS.mode); if (v) { for (i = 0; i < SG.MODES.length; i++) if (SG.MODES[i].id === v) out.mode = v; }
    v = sget(storage, SG.PREF_KEYS.volume); if (v !== null && v !== '' && isFinite(Number(v))) out.volume = clamp(Number(v), 0, 1);
    v = sget(storage, SG.PREF_KEYS.muted); if (v === '1') out.muted = true; else if (v === '0') out.muted = false;
    v = sget(storage, SG.PREF_KEYS.bgClarity); if (v !== null && v !== '' && isFinite(Number(v))) out.bgClarity = Math.round(clamp(Number(v), 0, 100));
    v = sget(storage, SG.PREF_KEYS.bg); if (v === '1' || v === '2') out.bg = v;
    v = sget(storage, SG.PREF_KEYS.healMinutes); if (v !== null && v !== '' && SG.TIMER_OPTIONS.indexOf(Number(v)) >= 0) out.healMinutes = Number(v);
    v = sget(storage, SG.PREF_KEYS.preset); if (v === 'custom' || SG.presetById(v)) out.preset = v;
    v = sget(storage, SG.PREF_KEYS.breath); if (v === '1') out.breath = true; else if (v === '0') out.breath = false;
    v = sget(storage, SG.PREF_KEYS.pen); if (v) { for (i = 0; i < SG.PAPER_TOOLS.length; i++) if (SG.PAPER_TOOLS[i].id === v) out.pen = v; }
    v = sget(storage, SG.PREF_KEYS.paperTone); if (v) { for (i = 0; i < SG.PAPER_TONES.length; i++) if (SG.PAPER_TONES[i].id === v) out.paperTone = v; }
    v = sget(storage, SG.PREF_KEYS.sandTool); if (v) { for (i = 0; i < SG.SAND_TOOLS.length; i++) if (SG.SAND_TOOLS[i].id === v) out.sandTool = v; }
    v = sget(storage, SG.PREF_KEYS.view); if (v === '2d' || v === '3d') out.view = v;
    v = sget(storage, SG.PREF_KEYS.prankTool); if (v) { for (i = 0; i < SG.PRANK_TOOLS.length; i++) if (SG.PRANK_TOOLS[i].id === v) out.prankTool = v; }
    v = sget(storage, SG.PREF_KEYS.chocoFlavor); if (v) { for (i = 0; i < SG.CHOCO_FLAVORS.length; i++) if (SG.CHOCO_FLAVORS[i].id === v) out.chocoFlavor = v; }
    v = sget(storage, SG.PREF_KEYS.berryVariety); if (v) { for (i = 0; i < SG.BERRY_VARIETIES.length; i++) if (SG.BERRY_VARIETIES[i].id === v) out.berryVariety = v; }
    v = sget(storage, SG.PREF_KEYS.memoryLevel); if (v) { for (i = 0; i < SG.MEMORY_LEVELS.length; i++) if (SG.MEMORY_LEVELS[i].id === v) out.memoryLevel = v; }
    v = sget(storage, SG.PREF_KEYS.tapTool); if (v) { for (i = 0; i < SG.TAP_TOOLS.length; i++) if (SG.TAP_TOOLS[i].id === v) out.tapTool = v; }
    v = sget(storage, SG.PREF_KEYS.filmBest); if (v && /^\d+$/.test(v)) out.filmBest = v;
    v = sget(storage, SG.PREF_KEYS.filmCombo); if (v !== null && v !== '' && isFinite(Number(v))) out.filmCombo = Math.round(clamp(Number(v), 0, 999));
    v = sget(storage, SG.PREF_KEYS.crayonColor); if (v) { for (i = 0; i < SG.CRAYON_COLORS.length; i++) if (SG.CRAYON_COLORS[i].id === v) out.crayonColor = v; }
    v = sget(storage, SG.PREF_KEYS.catchBest); if (v && /^\d+$/.test(v)) out.catchBest = v;
    v = sget(storage, SG.PREF_KEYS.sledBest); if (v && /^\d+$/.test(v)) out.sledBest = v;
    for (i = 0; i < SG.AMBIENCE.length; i++) {
      var ch = SG.AMBIENCE[i].id;
      v = sget(storage, SG.mixKey(ch));
      if (v !== null && v !== '' && isFinite(Number(v))) out.mix[ch] = clamp(Number(v), 0, 1);
    }
    return out;
  };

  SG.writePref = function (storage, name, value) {
    if (!storage) return false;
    var key = SG.PREF_KEYS[name] || name;
    var s;
    if (typeof value === 'boolean') s = value ? '1' : '0';
    else if (typeof value === 'number') s = String(isFinite(value) ? value : 0);
    else s = String(value);
    try { storage.setItem(key, s); return true; } catch (e) { return false; }
  };
  SG.writeMix = function (storage, ch, value) {
    if (!storage) return false;
    try { storage.setItem(SG.mixKey(ch), String(clamp(value, 0, 1))); return true; } catch (e) { return false; }
  };
  SG.writeMixAll = function (storage, mix) {
    for (var i = 0; i < SG.AMBIENCE.length; i++) SG.writeMix(storage, SG.AMBIENCE[i].id, mix[SG.AMBIENCE[i].id]);
  };

  SG.clamp = clamp; SG.numOr = numOr; SG.lerp = lerp; SG.hash2 = hash2; SG.panFromX = panFromX; SG.clampDpr = clampDpr;
})(typeof window !== 'undefined' ? window : globalThis);
