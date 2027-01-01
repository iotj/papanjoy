/* ============================================================================
   리얼 핸드 AR 배틀 — UI · 입력 · 게임 루프 (오프라인 미니앱 완전 동작)
   - 카메라/MediaPipe 는 웹 AR 빌드의 ar-camera.js 만 건드린다 (이 파일엔 없음).
   - 입력: 화면 드래그(가상 손) · 큰 제스처 버튼(터치) · 키보드(R/J/E/C) · 프롭 탭 채집.
   ========================================================================== */
(function (root) {
  'use strict';
  var RHAB = root.RHAB = root.RHAB || {};
  var game = null, ctx = null, canvas = null, dpr = 1, W = 390, H = 844;
  var lastTs = 0, running = false, hudT = 0, selectedMode = 'thunder', toastTimer = 0;
  var CFG = RHAB.CFG;

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function safeStorage() { try { return root.localStorage || null; } catch (e) { return null; } }

  /* ── 토스트 ─────────────────────────────────────────────── */
  function toast(text, cls, ms) {
    var el = $('toast'); if (!el) return;
    el.textContent = text;
    el.className = 'show' + (cls ? ' ' + cls : '');
    try { clearTimeout(toastTimer); } catch (e) {}
    toastTimer = setTimeout(function () { if (el) el.className = ''; }, ms || 2300);
  }

  /* ── 화면 전환 ──────────────────────────────────────────── */
  function showScreen(name) {
    var start = $('startScreen'), over = $('overScreen'), hud = $('hud');
    start.hidden = name !== 'start'; start.classList.toggle('hidden', name !== 'start');
    over.hidden = name !== 'over'; over.classList.toggle('hidden', name !== 'over');
    var inGame = name === null;
    if (hud) { hud.classList.toggle('hidden', !inGame); hud.setAttribute('aria-hidden', inGame ? 'false' : 'true'); }
    document.body.classList.toggle('in-game', inGame);
    if (name === 'start') refreshTitle();
  }
  function refreshTitle() {
    var G = game.G, best = $('bestLine');
    if (best) best.textContent = '최고 점수 ' + G.records.bestThunder + ' · 최고 생존 ' + G.records.bestDays + '일 · 누적 격파 ' + G.records.totalWins;
    var b = $('btnStart');
    if (b) b.innerHTML = selectedMode === 'dino' ? '<i>🦖</i> 공룡섬 생존 시작' : '<i>⚡</i> 썬더 배틀 시작';
    var p1 = $('btnPickThunder'), p2 = $('btnPickDino');
    if (p1) p1.classList.toggle('on', selectedMode === 'thunder');
    if (p2) p2.classList.toggle('on', selectedMode === 'dino');
  }

  /* ── HUD ────────────────────────────────────────────────── */
  function setWidth(id, pct) { var el = $(id); if (el) el.style.width = clamp(pct, 0, 100).toFixed(1) + '%'; }
  function updateHud() {
    if (!game) return;
    var G = game.G;
    setWidth('hpFill', G.hp / CFG.HP_MAX * 100); var hpT = $('hpTxt'); if (hpT) hpT.textContent = '❤️ ' + Math.ceil(G.hp);
    setWidth('ultFill', G.ult / CFG.ULT_MAX * 100); var ultT = $('ultTxt'); if (ultT) ultT.textContent = '👊 ' + Math.round(G.ult) + '%';
    var sv = $('scoreVal'); if (sv) sv.textContent = G.score;
    var dino = G.mode === 'dino';
    var t;
    t = $('chipWave'); if (t) t.textContent = '🌊 웨이브 ' + G.wave;
    t = $('chipKills'); if (t) t.textContent = '💥 ' + G.kills + ' 격파';
    t = $('chipDay'); if (t) t.textContent = (G.nightOn ? '🌙 ' : '🌅 ') + G.day + '일차';
    t = $('chipWood'); if (t) t.innerHTML = '🪵 ' + G.wood + ' <em>→🧨</em>';
    t = $('chipStone'); if (t) t.innerHTML = '🪨 ' + G.stone + ' <em>→🔥</em>';
    t = $('chipFlare'); if (t) t.textContent = '🧨 ' + G.flares;
    t = $('chipCamp'); if (t) t.textContent = '🔥 ' + G.campfires.length;
    var ml = $('modeLabel'); if (ml) ml.textContent = dino ? '공룡섬 생존' : '썬더 배틀';
    var mi = $('btnMode'); if (mi) { var ic = mi.querySelector('i'); if (ic) ic.textContent = dino ? '🦖' : '⚡'; }
    var tl = $('throwLbl'); if (tl) tl.textContent = dino ? '조명탄' : '던지기';
    var cbg = $('chipBg'); if (cbg) cbg.textContent = '🎨 ' + bgName(G.bg);
    var cvl = $('chipVillain'); if (cvl) cvl.textContent = '👹 ' + (G.villain === 'custom' ? G.customVillain.name : villainName(G.villain));
    var hero = game.currentHero();
    var ch = $('chipHero'); if (ch) ch.textContent = hero === 'human' ? '🧑 기본 사람' : '⚡ 번개 전사';
    var bf = $('btnFist'); if (bf) { var bfi = bf.querySelector('i'), bfs = bf.querySelector('span'); if (bfi) bfi.textContent = '✊'; if (bfs) bfs.textContent = hero === 'human' ? '주먹' : '해머'; }
    var bu = $('btnUlt'); if (bu) {
      var bui = bu.querySelector('i'), bus = bu.querySelector('span');
      if (bui) bui.textContent = hero === 'human' ? '🏃' : '👊';
      if (bus) bus.textContent = hero === 'human' ? '회피' : '강타';
      bu.classList.toggle('ultReady', hero !== 'human' && G.ult >= CFG.ULT_MAX);
    }
    document.body.classList.toggle('mode-dino', dino);
    document.body.classList.toggle('mode-thunder', !dino);
  }

  /* ── 배경 · 악당 이름 헬퍼 ─────────────────────────────── */
  function bgName(id) { var L = RHAB.BG_THEMES || []; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i].name; return '밤 소나무 숲'; }
  function villainName(id) { var L = RHAB.VILLAINS || []; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i].name; return '혼합 웨이브'; }

  /* ── 사운드/토스트: 엔진 이벤트 소비 ─────────────────────── */
  var DINO_NAME = { trike: '트리케라톱스', raptor: '벨로시랩터', trex: '티라노사우루스' };
  var ENEMY_NAME = { guard: '아이기스 가드', mech: '크롬 메카', titan: '타이탄 로드', trex: '거대 티라노' };
  function drainEvents() {
    var G = game.G, ev = game.drainFx(), A = RHAB.audio;
    for (var i = 0; i < ev.length; i++) {
      var t = ev[i].type, d = ev[i].data || {};
      try {
        switch (t) {
          case 'summonStart': A.whooshRise(CFG.SUMMON_T); break;
          case 'clang': A.clang(); if (d.source === 'summon') toast('⚡ 썬더 해머 소환! (👉 던지기 · ✊ 강타)', '', 1500); break;
          case 'clangLight': A.clangLight(); break;
          case 'clangLand': A.clangLight(); break;
          case 'swing': A.throwWhoosh(); break;
          case 'throw': A.throwWhoosh(); break;
          case 'recall': A.recallWhoosh(); break;
          case 'plantZap': A.zap(); break;
          case 'ultCharge': A.ultCharge(); toast('👊 두 손에 번개가 모인다… 천둥 강타!!', '', 1200); break;
          case 'ultStrike': A.ultStrike(); break;
          case 'ultDenied': A.deny(); toast('👊 궁극기 충전 중… ' + (d.ult || 0) + '%', '', 1200); break;
          case 'hurt': A.hurt(); break;
          case 'enemyAttack': A.growl(); break;
          case 'enemyDown': A.thunderBoom(); toast('💥 ' + (d.type === 'custom' ? (d.name || '내 악당') : (ENEMY_NAME[d.type] || '적')) + ' 격파!', '', 1300); break;
          case 'bgChange': A.modeBlip(); toast('🎨 배경: ' + bgName(d.id), '', 1500); break;
          case 'villainChange': A.modeBlip(); toast('👹 악당: ' + (d.id === 'custom' ? game.G.customVillain.name : villainName(d.id)), '', 1500); break;
          case 'villainSummon': A.zap(); toast('😈 ' + (d.name || '내 악당') + ' 소환!', '', 1400); break;
          case 'heroChange': A.modeBlip(); toast(d.hero === 'human' ? '🧑 기본 사람! 맨손 주먹 밀치기와 회피로 살아남아요' : '⚡ 번개 전사! 썬더 해머와 천둥 강타!', '', 1700); break;
          case 'shove': A.clangLight(); break;
          case 'shoveMiss': A.throwWhoosh(); break;
          case 'noHammer': A.deny(); toast('🧑 기본 사람은 해머가 없어요 — ✊ 주먹으로 밀쳐내요!', 'warn', 1600); break;
          case 'dodge': A.whooshRise(); toast('🏃 재빨리 피했어요!', '', 1100); break;
          case 'dodgeDenied': A.deny(); break;
          case 'wave': A.chime(); toast('🌊 웨이브 ' + d.wave + '! 적이 더 강해졌어요', '', 1800); break;
          case 'roar': A.roar(); toast('🦖 티라노사우루스가 나타났다!!', 'warn', 1800); break;
          case 'dinoSpawn': if (d.species === 'raptor') A.growl(); break;
          case 'stomp': A.stomp(); break;
          case 'bite': A.chomp(); break;
          case 'chomp': A.chomp(); break;
          case 'tame': A.tame(); toast('💚 트리케라톱스 길들이기 성공! 이제 곁에서 육식 공룡을 함께 공격해요', '', 2400); break;
          case 'untamable': A.deny(); toast('🦖 ' + (DINO_NAME[d.species] || '육식 공룡') + '은(는) 길들일 수 없어요 — 길들이기 0%! 해머·조명탄으로 물리치세요', 'warn', 2000); break;
          case 'chop': A.chop(); break;
          case 'clink': A.clink(); break;
          case 'craftFlare': A.chime(); toast('🧨 조명탄 완성! (👉 던지기 버튼으로 발사)', '', 1400); break;
          case 'campfire': A.chime(); toast('🔥 모닥불 완성! 육식 공룡이 불을 무서워해요', '', 1600); break;
          case 'needResources': A.deny(); toast('재료가 부족해요 — 🤏 채집으로 🪵나무·🪨돌을 모아 보세요', 'warn', 1600); break;
          case 'noFlare': A.deny(); toast('🧨 조명탄이 없어요 — 🪵 나무 2개가 필요해요', 'warn', 1600); break;
          case 'flareLaunch': A.flareLaunch(); break;
          case 'flareBoom': A.flareBoom(); break;
          case 'fireOut': toast('모닥불이 꺼졌어요', '', 1100); break;
          case 'night': A.growl(); toast('🌙 밤이 왔어요 — 육식 공룡이 더 사나워졌어요!', 'warn', 1800); break;
          case 'dawn': A.dawn(); toast('🌅 ' + (d.day || 1) + '일차 아침! 살아남았어요', '', 1800); break;
          case 'dinoDown': A.thunderBoom(); toast('💥 ' + (DINO_NAME[d.species] || '공룡') + ' 격파!', '', 1400); break;
          case 'trikeHit': A.clangLight(); break;
          case 'modeSwitch': A.modeBlip(); break;
          case 'gameOver': A.thunderBoom(); showOver(); break;
          case 'start': break;
        }
      } catch (e) {}
    }
  }

  /* ── 게임 시작/오버 ─────────────────────────────────────── */
  function startGame(mode) {
    mode = (mode === 'dino' || mode === 'thunder') ? mode : selectedMode;
    selectedMode = mode;
    try { RHAB.audio.unlock(); } catch (e) {}
    game.start(mode);
    // 시작 시엔 가상 손을 화면 가운데 아래로
    game.G.hand.tx = 0.5; game.G.hand.ty = 0.64; game.G.hand.nx = 0.5; game.G.hand.ny = 0.64;
    game.drainFx();
    showScreen(null);
    updateHud();
  }
  function toggleMode() {
    var next = game.G.mode === 'dino' ? 'thunder' : 'dino';
    selectedMode = next;
    game.setMode(next);
    game.drainFx();
    game.G.hand.tx = 0.5; game.G.hand.ty = 0.64; game.G.hand.nx = 0.5; game.G.hand.ny = 0.64;
    updateHud();
    toast(next === 'dino' ? '🦖 공룡섬 AR 생존 모드!' : '⚡ 썬더 AR 배틀 모드!', '', 1400);
  }
  function showOver() {
    var G = game.G, rec = G.records, dino = G.mode === 'dino';
    var k = $('overKicker'); if (k) k.textContent = dino ? '🦖 공룡섬 AR 생존' : '⚡ 썬더 AR 배틀';
    var ti = $('overTitle'); if (ti) ti.textContent = dino ? '생존 종료!' : '쓰러졌다!';
    var sub = $('overSub');
    if (sub) sub.textContent = dino
      ? G.days + '일을 버텼어요! 모닥불(🔥)과 조명탄(🧨)으로 육식 공룡을 막아 보세요.'
      : '웨이브 ' + G.wave + '에서 쓰러졌어요. ✊ 해머 소환 → 👉 던지기 → 👊 천둥 강타를 이어서!';
    var stats = $('overStats');
    if (stats) {
      var rows = dino
        ? [['점수', G.score], ['생존 일수', G.days + '일'], ['격파', G.wins], ['최고 생존', rec.bestDays + '일']]
        : [['점수', G.score], ['격파', G.wins], ['웨이브', G.wave], ['최고 점수', rec.bestThunder]];
      var html = '';
      for (var i = 0; i < rows.length; i++) html += '<div><span>' + rows[i][0] + '</span><b>' + rows[i][1] + '</b></div>';
      stats.innerHTML = html;
    }
    var ob = $('overBest');
    if (ob) ob.textContent = '최고 점수 ' + rec.bestThunder + ' · 최고 생존 ' + rec.bestDays + '일 · 누적 격파 ' + rec.totalWins;
    showScreen('over');
  }

  /* ── 입력 ───────────────────────────────────────────────── */
  var drag = { down: false, id: -1, x0: 0, y0: 0, moved: 0 };
  function bindCanvas() {
    function pos(e) { return { x: e.clientX, y: e.clientY, nx: e.clientX / W, ny: e.clientY / H }; }
    canvas.addEventListener('pointerdown', function (e) {
      var p = pos(e);
      drag.down = true; drag.id = e.pointerId; drag.x0 = p.x; drag.y0 = p.y; drag.moved = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (!game.G.started || game.G.over) return;
      game.setHandPos(clamp(p.nx, 0.05, 0.95), clamp(p.ny, 0.18, 0.8));
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.down || e.pointerId !== drag.id) return;
      var p = pos(e);
      drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.x0, p.y - drag.y0));
      if (game.G.started && !game.G.over) game.setHandPos(clamp(p.nx, 0.05, 0.95), clamp(p.ny, 0.18, 0.8));
    });
    function end(e) {
      if (!drag.down || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
      drag.down = false;
      var p = pos(e);
      if (drag.moved < 10 && game.G.started && !game.G.over) game.handleTap(p.nx, p.ny);
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', function () { drag.down = false; });
  }

  function bindButtons() {
    var acts = ['btnFist', 'btnThrow', 'btnUlt', 'btnGather'];
    var map = { btnFist: 'fist', btnThrow: 'throw', btnUlt: 'ult', btnGather: 'gather' };
    acts.forEach(function (id) {
      var el = $(id); if (!el) return;
      var act = map[id];
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { RHAB.audio.unlock(); } catch (err) {}
        el.classList.add('pressed');
        game.gesture(act);
        setTimeout(function () { el.classList.remove('pressed'); }, 170);
      });
    });
  }

  function bindKeyboard() {
    root.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k === 'escape') { closeHelp(); return; }
      if (!game.G.started || game.G.over) {
        if (k === 'enter' || k === ' ') { e.preventDefault(); if (game.G.over) startGame(game.G.mode); else startGame(selectedMode); }
        return;
      }
      if (k === 'r') { if (!e.repeat) game.gesture('fist'); }
      else if (k === 'j' || k === ' ') { e.preventDefault(); if (!e.repeat) game.gesture('throw'); }
      else if (k === 'e') { if (!e.repeat) game.gesture('ult'); }
      else if (k === 'c') { if (!e.repeat) game.gesture('gather'); }
      else if (k === 'm') { if (!e.repeat) toggleMode(); }
    });
  }

  /* ── 배경 · 악당 · 악당 만들기 드로어 ──────────────────── */
  var cv = { name: '다크 킹', body: 'warrior', color: 'purple', weapon: 'shield', boss: false };
  var cvTimer = 0, cvT0 = 0;
  function cvFromGame() {
    var c = game.G.customVillain || RHAB.CUSTOM_DEFAULT;
    cv = { name: c.name || '다크 킹', body: c.body || 'warrior', color: c.color || 'purple', weapon: c.weapon || 'shield', boss: !!c.boss };
    var el = $('cvName'); if (el) el.value = cv.name;
    syncCvControls();
  }
  function syncCvControls() {
    function mark(rowId, attr, test) {
      var row = $(rowId); if (!row) return;
      var bs = row.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', test(bs[i].getAttribute(attr)));
    }
    mark('cvBodyRow', 'data-body', function (v) { return v === cv.body; });
    mark('cvColorRow', 'data-color', function (v) { return v === cv.color; });
    mark('cvWeaponRow', 'data-weapon', function (v) { return v === cv.weapon; });
    mark('cvSizeRow', 'data-size', function (v) { return (v === 'boss') === !!cv.boss; });
    var cn = $('vCustomName'); if (cn) cn.textContent = cv.name && cv.name.trim() ? cv.name.trim() : '내 악당';
  }
  function syncExtraSelection() {
    var G = game.G;
    var bgs = document.querySelectorAll('#bgGrid .opt');
    for (var i = 0; i < bgs.length; i++) bgs[i].classList.toggle('on', bgs[i].getAttribute('data-bg') === G.bg);
    var vs = document.querySelectorAll('#villainGrid .opt');
    for (var j = 0; j < vs.length; j++) vs[j].classList.toggle('on', vs[j].getAttribute('data-villain') === G.villain);
    syncCvControls();
  }
  function drawCvPreview() {
    var cvs = $('cvPreview'); if (!cvs || !cvs.getContext) return;
    var c = cvs.getContext('2d'); if (!c) return;
    var W2 = cvs.width, H2 = cvs.height;
    c.clearRect(0, 0, W2, H2);
    var now = (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000;
    try {
      // 배경 광원
      var g = c.createRadialGradient(W2 / 2, H2 * 0.62, 4, W2 / 2, H2 * 0.62, W2 * 0.5);
      g.addColorStop(0, 'rgba(120,80,220,0.32)'); g.addColorStop(1, 'rgba(8,10,20,0)');
      c.fillStyle = g; c.fillRect(0, 0, W2, H2);
      RHAB.art.drawCustomVillain(c, W2 / 2, H2 - 18, cv.boss ? 0.62 : 0.78, now, cv);
    } catch (e) {}
  }
  function startCvPreview() {
    if (cvTimer) return;
    drawCvPreview();
    cvTimer = setInterval(function () {
      var p = $('panelBuild'), s = $('extraSheet');
      if (!p || p.hidden || !s || s.hidden) return;
      drawCvPreview();
    }, 45);
  }
  function openExtra(tab) {
    var s = $('extraSheet'), b = $('extraBackdrop');
    if (s) { s.hidden = false; s.classList.remove('hidden'); }
    if (b) { b.hidden = false; b.classList.remove('hidden'); }
    cvFromGame();
    syncExtraSelection();
    setExtraTab(tab || 'bg');
    try { RHAB.audio.unlock(); } catch (e) {}
  }
  function closeExtra() {
    var s = $('extraSheet'), b = $('extraBackdrop');
    if (s) { s.hidden = true; s.classList.add('hidden'); }
    if (b) { b.hidden = true; b.classList.add('hidden'); }
  }
  function setExtraTab(tab) {
    var names = ['bg', 'villain', 'build'];
    var ids = { bg: ['tabBg', 'panelBg'], villain: ['tabVillain', 'panelVillain'], build: ['tabBuild', 'panelBuild'] };
    for (var i = 0; i < names.length; i++) {
      var pair = ids[names[i]], tb = $(pair[0]), pn = $(pair[1]);
      var on = names[i] === tab;
      if (tb) { tb.classList.toggle('on', on); tb.setAttribute('aria-selected', on ? 'true' : 'false'); }
      if (pn) { pn.hidden = !on; pn.classList.toggle('hidden', !on); }
    }
    if (tab === 'build') startCvPreview();
  }
  function setCvField(key, val) {
    cv[key] = val;
    syncCvControls();
    game.setCustomVillain(cv);
    game.drainFx();
    drawCvPreview();
  }
  function bindExtra() {
    var b;
    b = $('chipBg'); if (b) b.addEventListener('click', function () { openExtra('bg'); });
    b = $('chipVillain'); if (b) b.addEventListener('click', function () { openExtra('villain'); });
    b = $('btnExtraClose'); if (b) b.addEventListener('click', closeExtra);
    b = $('extraBackdrop'); if (b) b.addEventListener('click', closeExtra);
    b = $('tabBg'); if (b) b.addEventListener('click', function () { setExtraTab('bg'); });
    b = $('tabVillain'); if (b) b.addEventListener('click', function () { setExtraTab('villain'); });
    b = $('tabBuild'); if (b) b.addEventListener('click', function () { setExtraTab('build'); });
    var bgs = document.querySelectorAll('#bgGrid .opt');
    for (var i = 0; i < bgs.length; i++) (function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-bg');
        game.setBackground(id);
        syncExtraSelection();
        closeExtra();
        updateHud();
        drainEvents();
      });
    })(bgs[i]);
    var vs = document.querySelectorAll('#villainGrid .opt');
    for (var j = 0; j < vs.length; j++) (function (el) {
      el.addEventListener('click', function () {
        var id = el.getAttribute('data-villain');
        game.setVillain(id);
        syncExtraSelection();
        closeExtra();
        updateHud();
        drainEvents();
      });
    })(vs[j]);
    var nameEl = $('cvName'); if (nameEl) {
      nameEl.addEventListener('input', function () { setCvField('name', nameEl.value); });
      nameEl.addEventListener('blur', function () { if (!nameEl.value.trim()) { nameEl.value = '다크 킹'; setCvField('name', '다크 킹'); } });
    }
    function bindRow(rowId, attr, fn) {
      var row = $(rowId); if (!row) return;
      row.addEventListener('click', function (e) {
        var t = e.target;
        while (t && t !== row && !t.getAttribute) t = t.parentNode;
        if (!t || t === row || !t.getAttribute(attr)) return;
        fn(t.getAttribute(attr));
      });
    }
    bindRow('cvBodyRow', 'data-body', function (v) { setCvField('body', v); });
    bindRow('cvColorRow', 'data-color', function (v) { setCvField('color', v); });
    bindRow('cvWeaponRow', 'data-weapon', function (v) { setCvField('weapon', v); });
    bindRow('cvSizeRow', 'data-size', function (v) { setCvField('boss', v === 'boss'); });
    b = $('cvSave'); if (b) b.addEventListener('click', function () {
      var ne = $('cvName'); if (ne) cv.name = ne.value;
      var saved = game.setCustomVillain(cv);
      game.setVillain('custom');
      syncExtraSelection();
      updateHud();
      toast('💾 "' + saved.name + '" 저장! 이제 내 악당이 등장해요', '', 1800);
    });
    b = $('cvSpawn'); if (b) b.addEventListener('click', function () {
      var ne2 = $('cvName'); if (ne2) cv.name = ne2.value;
      game.setCustomVillain(cv);
      game.setVillain('custom');
      if (!game.G.started || game.G.over) startGame('thunder');
      var e = game.spawnVillainNow();
      closeExtra();
      updateHud();
      drainEvents();
      if (!e) toast('😈 내 악당 소환 준비 완료!', '', 1400);
    });
  }

  function openHelp() {
    var s = $('helpSheet'), b = $('helpBackdrop');
    if (s) { s.hidden = false; s.classList.remove('hidden'); }
    if (b) { b.hidden = false; b.classList.remove('hidden'); }
  }
  function closeHelp() {
    var s = $('helpSheet'), b = $('helpBackdrop');
    if (s) { s.hidden = true; s.classList.add('hidden'); }
    if (b) { b.hidden = true; b.classList.add('hidden'); }
  }

  function bindUi() {
    var b;
    b = $('btnStart'); if (b) b.addEventListener('click', function () { startGame(selectedMode); });
    b = $('btnPickThunder'); if (b) b.addEventListener('click', function () { selectedMode = 'thunder'; refreshTitle(); });
    b = $('btnPickDino'); if (b) b.addEventListener('click', function () { selectedMode = 'dino'; refreshTitle(); });
    b = $('btnRetry'); if (b) b.addEventListener('click', function () { startGame(game.G.mode); });
    b = $('btnTitle'); if (b) b.addEventListener('click', function () { showScreen('start'); });
    b = $('btnMode'); if (b) b.addEventListener('click', function () { try { RHAB.audio.unlock(); } catch (e) {} toggleMode(); });
    b = $('btnSound'); if (b) b.addEventListener('click', function () {
      var m = RHAB.audio.setMuted(!RHAB.audio.isMuted());
      b.textContent = m ? '🔇' : '🔊';
      try { if (safeStorage()) safeStorage().setItem('rhab.muted.v1', m ? '1' : '0'); } catch (e) {}
    });
    b = $('btnHelp'); if (b) b.addEventListener('click', openHelp);
    b = $('btnHelp2'); if (b) b.addEventListener('click', openHelp);
    b = $('btnHelpClose'); if (b) b.addEventListener('click', closeHelp);
    b = $('helpBackdrop'); if (b) b.addEventListener('click', closeHelp);
    b = $('chipWood'); if (b) b.addEventListener('click', function () { if (game.G.mode === 'dino') game.craftFlare(); });
    b = $('chipStone'); if (b) b.addEventListener('click', function () { if (game.G.mode === 'dino') game.craftCampfire(); });
    b = $('chipHero'); if (b) b.addEventListener('click', function () {
      if (game.G.mode !== 'dino') return;
      game.setHero(game.currentHero() === 'human' ? 'thunder' : 'human');
      updateHud();
      drainEvents();
    });
    try { if (safeStorage() && safeStorage().getItem('rhab.muted.v1') === '1') { RHAB.audio.setMuted(true); var sb = $('btnSound'); if (sb) sb.textContent = '🔇'; } } catch (e) {}
  }

  /* ── 렌더 루프 ──────────────────────────────────────────── */
  function resize() {
    W = root.innerWidth || 390; H = root.innerHeight || 844;
    dpr = Math.min(2, root.devicePixelRatio || 1);
    if (!canvas) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    if (ctx && ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (game) game.setViewport(W, H);
    if (RHAB.renderResetSprites) RHAB.renderResetSprites();
  }
  function loop(ts) {
    if (!running) return;
    var dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    try {
      game.update(dt);
      RHAB.render(ctx, game.G, W, H, dpr);
      drainEvents();
      var G = game.G, heart = false;
      if (G.started && !G.over && G.mode === 'dino') {
        for (var i = 0; i < G.dinos.length; i++) if (G.dinos[i].diet === 'carn' && G.dinos[i].ny > 0.27) { heart = true; break; }
      }
      RHAB.audio.tick(dt, { fire: G.campfires.length > 0, heart: heart });
      hudT += dt;
      if (hudT > 0.08) { hudT = 0; updateHud(); }
    } catch (e) {
      if (root.console && console.error) console.error(e);
      if (game) game.G._lastError = String(e && e.stack || e);
    }
    root.requestAnimationFrame(loop);
  }

  function boot() {
    canvas = $('view');
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }
    game = new RHAB.Game({ storage: safeStorage(), rng: RHAB.art.mulberry32(((Date.now ? Date.now() : 1) & 0x7fffffff) || 7) });
    resize();
    bindCanvas(); bindButtons(); bindKeyboard(); bindUi(); bindExtra();
    cvFromGame();
    root.addEventListener('resize', resize);
    root.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    document.addEventListener('visibilitychange', function () { lastTs = 0; });
    refreshTitle();
    updateHud();
    running = true;
    root.requestAnimationFrame(loop);
    root.addEventListener('pointerdown', function once() { try { RHAB.audio.unlock(); } catch (e) {} root.removeEventListener('pointerdown', once); });
  }

  var app = {
    get game() { return game; },
    get state() { return game ? game.G : null; },
    start: startGame,
    restart: function () { startGame(game.G.mode); },
    toggleMode: toggleMode,
    gesture: function (name) { return game.gesture(name); },
    setHandPos: function (nx, ny) { game.setHandPos(nx, ny); },
    handFrame: function (h) { game.handFrame(h); },
    setARBackdrop: function (v, instant) { game.setARBackdrop(v, instant); },
    toast: toast,
    showOver: showOver,
    openExtra: openExtra, closeExtra: closeExtra, setExtraTab: setExtraTab,
    ui: { updateHud: updateHud, refreshTitle: refreshTitle, openHelp: openHelp, closeHelp: closeHelp, startGame: startGame }
  };
  RHAB.app = app;

  if (typeof document !== 'undefined' && document.getElementById) {
    if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
