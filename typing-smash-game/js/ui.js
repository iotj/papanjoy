/* ============================================================
   타자 스매시: 번개 키보드 — 화면·입력·HUD·결과·공유
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS;
  const $ = function (id) { return document.getElementById(id); };
  const docEl = document.documentElement;

  // ── 저장소 (localStorage 접근이 막혀도 게임은 계속) ─────────
  let storage = null;
  try { storage = root.localStorage; storage.getItem('typingSmash.v1.settings'); } catch (e) { storage = null; }
  const store = new TS.Store(storage);

  const sound = new TS.Sound();
  const renderer = new TS.Renderer($('fx'));
  const engine = new TS.Engine({ rng: Math.random, store: store });

  let settings = store.getSettings();
  sound.setEnabled(settings.sound);

  let screen = 'title';          // 'title' | 'play' | 'result'
  let lastMode = 'smash';
  let shareText = '';
  let lastTs = 0;
  let lastErrAt = 0;
  let toastTimer = 0;
  let shakeTimer = 0;
  let promptKey = '';
  let viewCache = { w: 0, h: 0, dpr: 0 };
  const hudCache = {};

  // ── DOM ──────────────────────────────────────────────────
  const el = {
    app: $('app'), fx: $('fx'),
    title: $('titleScreen'), play: $('playLayer'), pause: $('pauseLayer'), result: $('resultScreen'),
    langSeg: $('langSeg'), levelSeg: $('levelSeg'), modeSeg: $('modeSeg'),
    langVal: $('langVal'), levelVal: $('levelVal'),
    recScore: $('recScore'), recCpm: $('recCpm'), btnSound: $('btnSound'),
    hudTop: $('hudTop'), hudSub: $('hudSub'), hudScore: $('hudScore'), hudCombo: $('hudCombo'),
    hudComboN: $('hudComboN'), hudComboC: $('hudComboC'),
    shieldBox: $('shieldBox'), shieldBar: $('shieldBar'), shieldFill: $('shieldFill'),
    timerBox: $('timerBox'), hudTimer: $('hudTimer'),
    hudWave: $('hudWave'), hudCpm: $('hudCpm'), hudAcc: $('hudAcc'),
    dock: $('dock'), promptKind: $('promptKind'), promptLine: $('promptLine'),
    typeForm: $('typeForm'), input: $('typeInput'), btnFire: $('btnFire'),
    btnPause: $('btnPause'), btnResume: $('btnResume'), btnQuit: $('btnQuit'),
    resStars: $('resStars'), resTitle: $('resTitle'), resSub: $('resSub'),
    resScore: $('resScore'), resNewScore: $('resNewScore'),
    resCpm: $('resCpm'), resNewCpm: $('resNewCpm'), resAcc: $('resAcc'),
    resCountLbl: $('resCountLbl'), resCount: $('resCount'), resCombo: $('resCombo'),
    resMeta: $('resMeta'), btnRetry: $('btnRetry'), btnHome: $('btnHome'), btnCopy: $('btnCopy'),
    shareBox: $('shareBox'), copyToast: $('copyToast')
  };
  el.input.setAttribute('maxlength', '140');

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function setText(node, key, value) {
    if (hudCache[key] === value) return;
    hudCache[key] = value;
    node.textContent = value;
  }
  function levelLabel(level) {
    const lv = TS.levelInfo(level);
    return lv.label + ' · ' + lv.sub;
  }

  // ── 화면 전환 ────────────────────────────────────────────
  function show(node, on) { node.classList.toggle('hidden', !on); }

  // ── 뷰포트(모바일 키보드 대응) ────────────────────────────
  function syncViewport() {
    const vv = root.visualViewport;
    const h = vv ? vv.height : root.innerHeight;
    const top = vv ? vv.offsetTop : 0;
    docEl.style.setProperty('--app-h', Math.round(h) + 'px');
    docEl.style.setProperty('--app-top', Math.round(top) + 'px');
  }

  function layoutCanvas() {
    const w = el.app.clientWidth || root.innerWidth || 1;
    const h = el.app.clientHeight || root.innerHeight || 1;
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    if (viewCache.w !== w || viewCache.h !== h || viewCache.dpr !== dpr) {
      viewCache = { w: w, h: h, dpr: dpr };
      renderer.resize(w, h, dpr);
    }
    if (root.innerWidth >= 760) docEl.setAttribute('data-wide', ''); else docEl.removeAttribute('data-wide');
    if (screen === 'play' || screen === 'result') {
      const top = el.hudSub.getBoundingClientRect().bottom + 2;
      const bottom = el.dock.getBoundingClientRect().top - 4;
      renderer.setView({ left: 0, top: Math.max(84, top), right: w, bottom: Math.max(top + 120, bottom) });
    } else {
      renderer.setView({ left: 0, top: 64, right: w, bottom: h - 6 });
    }
  }

  function onViewportChange() {
    syncViewport();
    layoutCanvas();
  }

  // ── 타이틀 ───────────────────────────────────────────────
  function applySettings() {
    const langBtns = el.langSeg.querySelectorAll('.segBtn');
    for (let i = 0; i < langBtns.length; i++) {
      const on = langBtns[i].dataset.lang === settings.lang;
      langBtns[i].classList.toggle('on', on);
      langBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const lvBtns = el.levelSeg.querySelectorAll('.levelBtn');
    for (let i = 0; i < lvBtns.length; i++) {
      const on = lvBtns[i].dataset.level === settings.level;
      lvBtns[i].classList.toggle('on', on);
      lvBtns[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    el.langVal.textContent = settings.lang === 'en' ? 'English' : '한글';
    el.levelVal.textContent = levelLabel(settings.level);
    el.btnSound.textContent = settings.sound ? '🔊' : '🔇';
    el.btnSound.setAttribute('aria-pressed', settings.sound ? 'true' : 'false');
    el.btnSound.classList.toggle('off', !settings.sound);
    updateRecords();
  }

  function updateRecords() {
    const lang = settings.lang;
    const bestScore = Math.max(store.getBestScore('smash', lang), store.getBestScore('race', lang));
    const bestCpm = store.getBestCpm(lang);
    el.recScore.textContent = fmt(bestScore);
    el.recCpm.innerHTML = fmt(bestCpm) + '<small>타/분</small>';
  }

  el.langSeg.addEventListener('click', function (ev) {
    const btn = ev.target.closest ? ev.target.closest('.segBtn') : null;
    if (!btn) return;
    settings.lang = btn.dataset.lang === 'en' ? 'en' : 'ko';
    settings = store.saveSettings(settings);
    sound.click();
    applySettings();
  });

  el.levelSeg.addEventListener('click', function (ev) {
    const btn = ev.target.closest ? ev.target.closest('.levelBtn') : null;
    if (!btn) return;
    settings.level = btn.dataset.level;
    settings = store.saveSettings(settings);
    sound.click();
    applySettings();
  });

  el.modeSeg.addEventListener('click', function (ev) {
    const btn = ev.target.closest ? ev.target.closest('.modeBtn') : null;
    if (!btn) return;
    sound.click();
    startGame(btn.dataset.mode);
  });

  el.btnSound.addEventListener('click', function () {
    settings.sound = !settings.sound;
    settings = store.saveSettings(settings);
    sound.setEnabled(settings.sound);
    if (settings.sound) { sound.resume(); sound.click(); }
    applySettings();
  });

  // ── 게임 시작 ────────────────────────────────────────────
  function setScreen(next) {
    screen = next;
    el.app.setAttribute('data-screen', next);
  }

  function focusInput() {
    if (screen !== 'play') return;
    try { el.input.focus({ preventScroll: true }); } catch (e) { try { el.input.focus(); } catch (e2) { } }
  }

  function modeUI() {
    const isSmash = engine.mode === 'smash';
    show(el.shieldBox, isSmash);
    show(el.timerBox, !isSmash);
    show(el.hudWave, isSmash);
    const sentence = engine.level !== 'word';
    el.dock.classList.toggle('sentence', sentence);
    const needFire = isSmash && sentence;
    show(el.btnFire, needFire);
    el.promptKind.textContent = isSmash
      ? (sentence ? '☄️ 운석의 문장을 다 치고 Enter · 발사!' : '☄️ 떨어지는 단어를 입력하면 자동 스매시!')
      : '⏱️ 지금 칠 문제 — 다 치면 바로 다음 문제로!';
    el.input.placeholder = sentence ? '문장을 입력…' : '여기에 입력…';
    el.hudWave.textContent = '웨이브 ' + engine.wave;
    promptKey = '';
  }

  function startGame(mode) {
    lastMode = mode === 'race' ? 'race' : 'smash';
    sound.resume();
    engine.start({ mode: lastMode, lang: settings.lang, level: settings.level });
    show(el.title, false);
    show(el.result, false);
    show(el.pause, false);
    show(el.play, true);
    setScreen('play');
    el.dock.classList.remove('err', 'errShake');
    el.input.value = '';
    hudCache.score = null;
    modeUI();
    syncViewport();
    layoutCanvas();
    renderPrompt(true);
    focusInput();
    requestAnimationFrame(function () { layoutCanvas(); focusInput(); });
    sound.start();
  }

  function goTitle() {
    if (engine.state === 'playing' || engine.state === 'paused') engine.abort();
    show(el.play, false);
    show(el.result, false);
    show(el.pause, false);
    show(el.title, true);
    setScreen('title');
    updateRecords();
    layoutCanvas();
  }

  function doPause() {
    if (screen !== 'play' || engine.state !== 'playing') return;
    engine.pause();
    show(el.pause, true);
    sound.pause();
    try { el.input.blur(); } catch (e) { }
  }
  function doResume() {
    if (engine.state !== 'paused') return;
    engine.resume();
    show(el.pause, false);
    sound.click();
    focusInput();
    lastTs = 0;
  }

  el.btnPause.addEventListener('click', function () { doPause(); });
  el.btnResume.addEventListener('click', function () { doResume(); });
  el.btnQuit.addEventListener('click', function () { sound.click(); goTitle(); });
  el.btnRetry.addEventListener('click', function () { sound.click(); startGame(lastMode); });
  el.btnHome.addEventListener('click', function () { sound.click(); goTitle(); });

  // ── 입력 ─────────────────────────────────────────────────
  function onInput(e) {
    if (screen !== 'play' || engine.state !== 'playing') return;
    engine.setInput(el.input.value);
    if (engine.input !== el.input.value) el.input.value = engine.input;
    drain();
    if (engine.state === 'playing') {
      el.dock.classList.toggle('err', !engine.valid && engine.input.length > 0);
    }
    void e;
  }
  el.input.addEventListener('input', onInput);
  el.input.addEventListener('compositionend', function () {
    // 일부 모바일 IME는 compositionend 뒤에 input이 한 번 더 온다 — 중복이면 setInput이 무시한다
  });

  el.typeForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (screen !== 'play' || engine.state !== 'playing') return;
    engine.submit();
    if (engine.input !== el.input.value) el.input.value = engine.input;
    drain();
    focusInput();
  });

  // 빈 곳을 눌러도 입력칸으로 포커스가 돌아오게
  el.play.addEventListener('pointerdown', function (ev) {
    if (screen !== 'play') return;
    const t = ev.target;
    if (t && t.closest && t.closest('button')) return;
    if (t === el.input) return;
    ev.preventDefault();
    focusInput();
  }, { passive: false });

  function flashError(e) {
    const now = (root.performance ? performance.now() : Date.now());
    if (now - lastErrAt < 60) return;
    lastErrAt = now;
    sound.error();
    el.dock.classList.remove('errShake');
    void el.dock.offsetWidth;
    el.dock.classList.add('err', 'errShake');
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(function () { el.dock.classList.remove('errShake'); }, 360);
    if (navigator && typeof navigator.vibrate === 'function' && settings.sound) {
      try { navigator.vibrate(16); } catch (err) { }
    }
    void e;
  }

  // ── 엔진 이벤트 처리 ─────────────────────────────────────
  function drain() {
    const evs = engine.drainEvents();
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i];
      switch (e.type) {
        case 'key': sound.key(); break;
        case 'spawn': if (engine.mode === 'smash') sound.spawn(); break;
        case 'lock': if (e.id != null) sound.lock(); break;
        case 'error': flashError(e); renderer.push(e, engine); break;
        case 'smash': sound.smashing(e.combo); renderer.push(e, engine); break;
        case 'complete': sound.smashing(e.combo); renderer.push(e, engine); break;
        case 'shieldHit': sound.hurt(); renderer.push(e, engine); break;
        case 'wave': sound.wave(); renderer.push(e, engine); break;
        case 'comboMilestone': sound.combo(e.combo); renderer.push(e, engine); break;
        case 'over': renderer.push(e, engine); showResult(e.result); break;
        default: break;
      }
    }
  }

  // ── HUD · 프롬프트 ───────────────────────────────────────
  function renderPrompt(force) {
    if (screen !== 'play') return;
    const e = engine;
    let targetText = '', matched = 0, hint = '';
    if (e.mode === 'race') {
      targetText = e.target;
      matched = TS.util.commonChars(targetText, e.input);
    } else if (e.level === 'word') {
      const m = e.lockedMeteor();
      if (m) { targetText = m.text; matched = TS.util.commonChars(m.text, e.input); }
      else hint = e.meteors.length ? '떨어지는 단어를 입력하세요!' : '운석이 오고 있어요…';
    } else {
      const m = e.lockedMeteor();
      if (m) { targetText = m.text; matched = TS.util.commonChars(m.text, e.input); }
      else hint = e.meteors.length ? '운석의 문장을 입력하고 Enter · 발사!' : '운석이 오고 있어요…';
    }
    const key = targetText ? (e.mode + '|' + e.level + '|' + targetText + '|' + matched + '|' + (e.valid ? '1' : '0')) : ('hint|' + hint);
    if (!force && key === promptKey) return;
    promptKey = key;
    if (!targetText) {
      el.promptLine.innerHTML = '<span class="promptHint">' + esc(hint) + '</span>';
    } else {
      const typed = targetText.slice(0, matched);
      const rest = targetText.slice(matched);
      el.promptLine.innerHTML = '<span class="pTyped">' + esc(typed) + '</span><span class="pRest">' + esc(rest) + '</span>';
    }
  }

  function updateHud() {
    if (screen !== 'play') return;
    const e = engine;
    const C = TS.data.CONFIG;
    setText(el.hudScore, 'score', fmt(e.score));
    setText(el.hudComboN, 'comboN', '×' + (e.combo > 0 ? e.comboMultiplier(e.combo).toFixed(1) : '0'));
    setText(el.hudComboC, 'comboC', '콤보 ' + e.combo);
    const hot = e.combo >= 3;
    if (hudCache.hot !== hot) { hudCache.hot = hot; el.hudCombo.classList.toggle('hot', hot); }
    if (e.mode === 'smash') {
      const pct = Math.round((e.shield / C.smashShield) * 100);
      if (hudCache.shield !== pct) {
        hudCache.shield = pct;
        el.shieldFill.style.width = pct + '%';
        el.shieldBar.setAttribute('aria-valuenow', String(pct));
        el.shieldBox.classList.toggle('low', pct <= 40);
      }
      setText(el.hudWave, 'wave', '웨이브 ' + e.wave);
    } else {
      const sec = Math.max(0, Math.ceil(e.timeLeft));
      setText(el.hudTimer, 'timer', String(sec));
      const low = sec <= 10;
      if (hudCache.low !== low) { hudCache.low = low; el.timerBox.classList.toggle('low', low); }
    }
    setText(el.hudCpm, 'cpm', String(e.cpm()));
    setText(el.hudAcc, 'acc', e.accuracy() + '%');
    el.dock.classList.toggle('err', e.input.length > 0 && !e.valid && e.state === 'playing');
    renderPrompt(false);
  }

  // ── 결과 ─────────────────────────────────────────────────
  function buildShareText(res) {
    const lv = TS.levelInfo(res.level);
    const lang = res.lang === 'en' ? 'English' : '한글';
    const modeName = res.mode === 'race' ? '⏱️ 60초 타수 레이스' : '☄️ 운석 방어';
    const stars = '★★★'.slice(0, res.stars) + '☆☆☆'.slice(0, 3 - res.stars);
    const lines = [
      '⌨️⚡ 타자 스매시: 번개 키보드',
      modeName + ' · ' + lang + ' · ' + lv.label + ' ' + lv.sub,
      '🏆 ' + fmt(res.score) + '점 · ⚡ ' + fmt(res.cpm) + '타/분 · 🎯 정확도 ' + res.accuracy + '% · 🔥 최대 콤보 ' + res.maxCombo,
      '⭐ 별점 ' + stars + ' (' + res.stars + '/3)',
      '너도 도전해 봐! 번개처럼 빠른 손가락 만들기 ⚡'
    ];
    return lines.join('\n');
  }

  function showResult(res) {
    if (screen === 'result') return;
    setScreen('result');
    try { el.input.blur(); } catch (e) { }
    show(el.pause, false);
    const isSmash = res.mode === 'smash';
    const lv = TS.levelInfo(res.level);

    el.resTitle.textContent = isSmash ? (res.reason === 'shield' ? '쉴드가 뚫렸어요!' : '게임 끝!') : '타임 업!';
    let sub;
    if (res.stars >= 3) sub = isSmash ? '완벽한 번개 스매시! 운석들이 도망갔어요 ⚡' : '번개처럼 빠르고 정확했어요! 최고의 타자!';
    else if (res.stars === 2) sub = isSmash ? '번쩍번쩍 실력이에요! 웨이브 ' + res.wave + '까지 버텼어요' : '정말 잘 쳤어요! 조금만 더 빠르면 별 3개!';
    else sub = isSmash ? '웨이브 ' + res.wave + '까지 버텼어요! 다음엔 더 높이 날아 봐요' : '좋은 시작이에요! 매일 연습하면 손가락이 번개처럼 빨라져요';
    el.resSub.textContent = sub;

    // 별
    const starEls = el.resStars.querySelectorAll('span');
    for (let i = 0; i < starEls.length; i++) {
      starEls[i].classList.toggle('on', i < res.stars);
      starEls[i].style.animationDelay = (0.15 + i * 0.16) + 's';
    }
    el.resStars.setAttribute('aria-label', '별점 ' + res.stars + '점 (3점 만점)');

    el.resScore.textContent = fmt(res.score);
    el.resCpm.innerHTML = fmt(res.cpm) + '<small>타/분</small>';
    el.resAcc.textContent = res.accuracy + '%';
    el.resCountLbl.textContent = isSmash ? '맞춘 운석' : '맞춘 문제';
    el.resCount.textContent = String(res.completed);
    el.resCombo.textContent = String(res.maxCombo);
    el.resMeta.textContent = (res.lang === 'en' ? 'English' : '한글') + ' · ' + lv.label + ' ' + lv.sub + ' · ' + (isSmash ? '운석 방어' : '60초 레이스');
    show(el.resNewScore, !!res.newBestScore);
    show(el.resNewCpm, !!res.newBestCpm);

    shareText = buildShareText(res);
    el.shareBox.value = shareText;
    show(el.shareBox, false);
    el.copyToast.classList.add('hidden');
    el.btnCopy.textContent = '📋 공유 문구 복사';

    el.result.classList.remove('popIn');
    void el.result.offsetWidth;
    el.result.classList.add('popIn');
    show(el.result, true);
    layoutCanvas();
    sound.over(res);
    updateRecords();
  }

  function showToast(msg, ok) {
    el.copyToast.textContent = msg;
    el.copyToast.classList.toggle('bad', !ok);
    el.copyToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.copyToast.classList.add('hidden'); }, 2600);
  }

  function copyViaExecCommand(text) {
    let ok = false;
    let ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) { }
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    }
    try { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); } catch (e) { }
    return !!ok;
  }

  function copyShare() {
    let ok = false;
    if (root.TSApp) root.TSApp.lastCopyAttempt = { text: shareText, at: Date.now() };
    try { ok = copyViaExecCommand(shareText); } catch (e) { ok = false; }
    if (ok) {
      show(el.shareBox, false);
      el.btnCopy.textContent = '✅ 복사 완료!';
      showToast('복사 완료! 친구에게 붙여넣어 보내 보세요 ⚡', true);
    } else {
      el.shareBox.value = shareText;
      show(el.shareBox, true);
      try { el.shareBox.focus(); el.shareBox.select(); } catch (e) { }
      showToast('복사가 막혔어요. 아래 문구를 길게 눌러 직접 복사해 주세요!', false);
    }
    sound.click();
  }
  el.btnCopy.addEventListener('click', copyShare);

  // ── 키보드 단축키 ────────────────────────────────────────
  root.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (screen === 'play') {
        if (engine.state === 'playing') doPause();
        else if (engine.state === 'paused') doResume();
        ev.preventDefault();
      }
      return;
    }
    if (ev.key === 'Enter' && screen === 'result') {
      if (ev.target && ev.target.tagName === 'BUTTON') return;
      ev.preventDefault();
      startGame(lastMode);
    }
  });

  // ── 백그라운드로 가면 자동 일시정지 ───────────────────────
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && screen === 'play' && engine.state === 'playing') doPause();
  });

  // ── 첫 터치에서 오디오 깨우기 ─────────────────────────────
  root.addEventListener('pointerdown', function () {
    if (settings.sound) sound.resume();
  }, true);

  root.addEventListener('resize', onViewportChange);
  if (root.visualViewport) {
    root.visualViewport.addEventListener('resize', onViewportChange);
    root.visualViewport.addEventListener('scroll', onViewportChange);
  }
  if (typeof ResizeObserver !== 'undefined') {
    try {
      const ro = new ResizeObserver(function () { layoutCanvas(); });
      ro.observe(el.dock);
      ro.observe(el.hudSub);
    } catch (e) { }
  }

  // ── 메인 루프 ────────────────────────────────────────────
  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0;
    lastTs = ts;
    if (engine.state === 'playing') {
      if (dt > 0) engine.tick(dt);
      drain();
    }
    if (screen === 'play') updateHud();
    renderer.render(engine, ts / 1000, dt);
    requestAnimationFrame(frame);
  }

  // ── 시작 ─────────────────────────────────────────────────
  applySettings();
  syncViewport();
  layoutCanvas();
  requestAnimationFrame(frame);

  // 테스트·디버그용 핸들
  root.TSApp = {
    engine: engine, store: store, sound: sound, renderer: renderer,
    get settings() { return settings; },
    get screen() { return screen; },
    get shareText() { return shareText; },
    startGame: startGame, goTitle: goTitle, doPause: doPause, doResume: doResume,
    retry: function () { startGame(lastMode); },
    copyShare: copyShare, layoutCanvas: layoutCanvas, syncViewport: syncViewport,
    buildShareText: buildShareText
  };
})(window);
