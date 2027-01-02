'use strict';
/* ============================================================
   🌿 사각사각 — ui.js
   화면 배선: 모드 탭 · 2D/3D 보기 · 배경 1/2 · 선명도/소리 슬라이더 ·
   필기도구 5종·종이 3종·모래 4종·태핑 6종 · 프리셋 3종·믹서 6채널 ·
   힐링 타이머 · 4-4-4 호흡 링 · 3D 포인터 틸트 · 저장(sagak.v1.*)
   · rAF 는 활동 중에만 · 유휴 시 ~10fps·숨김 시 정지
   ============================================================ */
(function (global) {
  var SG = global.SG, doc = global.document, audio = SG.audio;
  var $ = function (id) { return doc.getElementById(id); };
  function qsa(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  var storage = null;
  try { storage = global.localStorage; } catch (e) { storage = null; }
  function nowFn() { return (global.performance && global.performance.now) ? global.performance.now() : Date.now(); }

  var prefs = SG.readPrefs(storage);
  var state = {
    mode: prefs.mode, pen: prefs.pen, tone: prefs.paperTone, sandTool: prefs.sandTool,
    view: prefs.view, bg: prefs.bg, bgClarity: prefs.bgClarity,
    volume: prefs.volume, muted: prefs.muted, preset: prefs.preset, mix: prefs.mix,
    healMinutes: prefs.healMinutes, breath: prefs.breath, prankTool: prefs.prankTool,
    chocoFlavor: prefs.chocoFlavor, berryVariety: prefs.berryVariety, memoryLevel: prefs.memoryLevel,
    tapTool: prefs.tapTool,
    filmBest: prefs.filmBest, filmCombo: prefs.filmCombo, crayonColor: prefs.crayonColor,
    catchBest: prefs.catchBest, sledBest: prefs.sledBest
  };
  var lastSlideSound = 0;

  var renderer = null, party = null;
  var timer = new SG.Timer(state.healMinutes);
  var breathT0 = 0;
  var tickerId = 0;
  var toastTimer = 0;

  /* ---------- rAF 루프 상태 ---------- */
  var rafId = 0, lastDraw = 0, lastInput = 0, lastBadge = 0, wasAnimating = false, resizePending = false;
  var MOTES_MS = 4200;

  /* ---------- 3D 틸트 ---------- */
  var tilt = { rx: SG.VIEW3D.rx, ry: SG.VIEW3D.ry, tx: SG.VIEW3D.rx, ty: SG.VIEW3D.ry, raf: 0 };

  var els = {};
  function bindEls() {
    els.bgRange = $('bgRange'); els.bgPct = $('bgPct');
    els.volRange = $('volRange'); els.volPct = $('volPct');
    els.btnSound = $('btnSound');
    els.scene = $('scene'); els.plane = $('plane');
    els.stage = $('stage'); els.fx = $('fx');
    els.captionTxt = $('captionTxt');
    els.timerBadge = $('timerBadge'); els.timerText = $('timerText');
    els.toast = $('toast');
    els.btnBreath = $('btnBreath');
    els.party = $('party');
    els.chocoBadge = $('chocoBadge'); els.chocoText = $('chocoText');
    els.berryBadge = $('berryBadge'); els.berryText = $('berryText'); els.berryHint = $('berryHint');
    els.tapHint = $('tapHint');
    els.memoryBadge = $('memoryBadge'); els.memoryText = $('memoryText');
    els.filmBadge = $('filmBadge'); els.filmText = $('filmText'); els.filmHint = $('filmHint');
    els.catchBadge = $('catchBadge'); els.catchText = $('catchText');
    els.sledBadge = $('sledBadge'); els.sledText = $('sledText');
    els.crayonRow = $('crayonRow');
  }

  /* ---------- 토스트 ---------- */
  function toast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () { els.toast.classList.remove('show'); toastTimer = 0; }, 2200);
  }

  /* ---------- 배경 그라데이션 2종 + 선명도 ---------- */
  function applyBg() {
    var lay = SG.bgLayers(state.bgClarity, state.bg);
    var bgRoot = $('bg');
    if (bgRoot) bgRoot.setAttribute('data-active', lay.active);
    for (var i = 0; i < SG.BG_OPTIONS.length; i++) {
      var id = SG.BG_OPTIONS[i].id;
      var soft = $('bgSoft' + id), clear = $('bgClear' + id);
      var o = lay.options[id];
      if (soft) soft.style.opacity = o.softVisible ? '1' : '0';
      if (clear) clear.style.opacity = String(o.clear);
    }
    $('bgVeil').style.opacity = String(lay.veil);
    els.bgRange.value = String(state.bgClarity);
    els.bgPct.textContent = state.bgClarity + '%';
    qsa('#bgSeg .seg-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-bg') === state.bg ? 'true' : 'false');
    });
  }
  function setBg(id) {
    id = SG.bgById(id).id;
    if (state.bg === id) { applyBg(); return id; }
    state.bg = id;
    applyBg();
    SG.writePref(storage, 'bg', id);
    toast('배경 ' + id + '로 바꿨어요');
    return id;
  }

  /* ---------- 소리 토글 · 볼륨 ---------- */
  function syncSound() {
    els.btnSound.textContent = state.muted ? '🔕' : '🔔';
    els.btnSound.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
    els.btnSound.setAttribute('aria-label', state.muted ? '소리 켜기' : '소리 끄기');
    els.volRange.value = String(Math.round(state.volume * 100));
    els.volPct.textContent = Math.round(state.volume * 100) + '%';
  }
  function setMuted(m) {
    state.muted = !!m;
    audio.setMuted(state.muted);
    syncSound();
    SG.writePref(storage, 'muted', state.muted);
  }

  /* ---------- 모드 ---------- */
  function setMode(mode, opts) {
    var md = SG.modeById(mode);
    state.mode = md.id;
    if (!opts || !opts.noUnlock) { audio.unlock(); audio.wakeVolume(); }
    els.scene.setAttribute('data-mode', md.id);
    qsa('#tabs .tab').forEach(function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-mode') === md.id ? 'true' : 'false');
    });
    qsa('#bars .bar').forEach(function (b) { b.hidden = b.getAttribute('data-bar') !== md.id; });
    els.captionTxt.textContent = md.icon + ' ' + md.name;
    renderer.setMode(md.id);
    resizeStage();
    syncCrayonRow();
    lastSlideSound = 0;
    updateModeBadges();
    SG.writePref(storage, 'mode', md.id);
    kick();
    return md.id;
  }

  /* ---------- 모드별 배지 · 안내 ---------- */
  function updateModeBadges() {
    els.chocoBadge.hidden = state.mode !== 'choco';
    els.berryBadge.hidden = state.mode !== 'berry';
    els.memoryBadge.hidden = state.mode !== 'memory';
    els.filmBadge.hidden = state.mode !== 'film';
    els.catchBadge.hidden = state.mode !== 'catch';
    els.sledBadge.hidden = state.mode !== 'sled';
    if (state.mode === 'choco') updateChocoBadge();
    if (state.mode === 'berry') updateBerryBadge();
    if (state.mode === 'memory') updateMemoryBadge();
    if (state.mode === 'film') updateFilmBadge();
    if (state.mode === 'catch') updateCatchBadge();
    if (state.mode === 'sled') updateSledBadge();
  }
  function updateChocoBadge() {
    var info = renderer.chocoInfo();
    els.chocoText.textContent = (info.eaten === 0 && info.snapped === 0)
      ? (info.peel < 1 ? '포일을 벗겨 보세요' : '이제 딱 부러뜨려 보세요')
      : ('먹은 조각 ' + info.eaten + '/8 · 한 입 ' + info.bites);
  }
  function updateBerryBadge() {
    var i = renderer.berryInfo();
    els.berryText.textContent = '그릇 ' + i.bowl + '알 · ×' + i.comboMul + ' · ' + i.score + '점' + (i.fever ? ' · 피버!' : '');
    if (els.berryHint) els.berryHint.textContent = SG.berryVarietyById(i.variety).hint;
  }
  function updateCatchBadge() {
    var i = renderer.catchInfo();
    var best = Number(state.catchBest) || 0;
    if (i.score > best) {
      var had = best > 0;
      state.catchBest = String(i.score);
      SG.writePref(storage, 'catchBest', state.catchBest);
      if (had) toast('🧺 새 최고 기록! ' + i.score + '점');
      best = i.score;
    }
    els.catchText.textContent = i.score + '점 · ×' + i.comboMul + (best ? ' · 최고 ' + best : '');
  }
  function updateSledBadge() {
    var i = renderer.sledInfo();
    var best = Number(state.sledBest) || 0;
    if (i.score > best) {
      state.sledBest = String(i.score);
      SG.writePref(storage, 'sledBest', state.sledBest);
      best = i.score;
    }
    var hearts = '';
    for (var h = 0; h < SG.SLED.hearts; h++) hearts += h < i.hearts ? '❤' : '🤍';
    els.sledText.textContent = i.phase === 'done'
      ? ('도착! ' + i.score + '점 · 최고 ' + best)
      : (Math.floor(i.dist) + 'm · ' + i.score + '점 · ' + hearts + (i.boostMs > 0 ? ' · 슝!' : ''));
  }
  function updateTapHint() {
    if (!els.tapHint) return;
    if (state.tapTool === 'hammer') els.tapHint.textContent = '망치로 물건을 쾅! 와장창 부숴 보세요';
    else if (state.tapTool === 'axe') els.tapHint.textContent = '도끼로 물건을 한 방에 콱! 부숴 보세요';
    else els.tapHint.textContent = '물건을 톡 두드려 보세요 — 살아서 살짝 움직여요';
  }
  function readLS(key) { try { return storage ? storage.getItem(key) : null; } catch (e) { return null; } }
  function updateMemoryBadge(now) {
    var i = renderer.memoryInfo(), gm = renderer.memory;
    var tnow = now === undefined ? nowFn() : now;
    if (i.needPeek) { els.memoryText.textContent = '👀 2초 미리보기 준비…'; return; }
    if (i.peeking) {
      var left = Math.max(0, (i.peekT0 + i.peekMs - tnow) / 1000);
      els.memoryText.textContent = '👀 2초 미리보기! ' + left.toFixed(1) + '초';
      return;
    }
    var elapsed = i.done ? i.elapsedMs : (gm.startedAt ? Math.max(0, tnow - gm.startedAt) : 0);
    var best = SG.parseBest(readLS(SG.memoryBestKey(i.level)));
    els.memoryText.textContent = i.done
      ? ('완성! ' + i.moves + '번 · ' + SG.fmtTime(i.elapsedMs) + ' · 최고 ' + SG.formatBest(best))
      : ('시도 ' + i.moves + ' · ' + SG.fmtTime(elapsed) + ' · 최고 ' + SG.formatBest(best));
  }
  function updateFilmBadge() {
    var f = renderer.filmInfo(), txt;
    if (f.step === 'dust') txt = '1단계 · 먼지 닦기 (' + f.cleaned + '/' + f.dustTotal + ')';
    else if (f.step === 'apply') txt = '2단계 · 필름을 화면에 끌어 맞추세요';
    else if (f.step === 'apply2') txt = '2단계 · 스르르륵 붙는 중…';
    else if (f.step === 'bubble') txt = '3단계 · 기포 밀어내기 (' + f.popped + '/' + f.bubbleTotal + ')';
    else txt = '✨ 100% 완벽 밀착! ' + SG.fmtTime(f.elapsedMs) + (state.filmBest ? ' · 최고 ' + SG.fmtTime(Number(state.filmBest)) : '');
    els.filmText.textContent = txt;
    els.filmHint.textContent = f.step === 'dust' ? '화면을 문질러 먼지를 닦아 주세요'
      : f.step === 'apply' ? (f.offX * f.offX + f.offY * f.offY < 0.05 ? '거의 다 왔어요! 놓으면 딱 붙어요' : '필름을 손가락으로 끌어 화면에 맞춰 주세요')
      : f.step === 'apply2' ? '스르르륵… 자기 접착 물결이 내려와요'
      : f.step === 'bubble' ? '기포를 톡 누르거나 슥 밀어서 터뜨려요'
      : '완벽 밀착! 새 필름을 붙이려면 「새 필름」';
  }

  /* ---------- 2D / 3D 보기 ---------- */
  function applyTilt() {
    if (!els.plane) return;
    els.plane.style.setProperty('--rx', tilt.rx.toFixed(2) + 'deg');
    els.plane.style.setProperty('--ry', tilt.ry.toFixed(2) + 'deg');
  }
  function setTiltTarget(nx, ny) {
    tilt.tx = SG.VIEW3D.rx - ny * SG.VIEW3D.tiltX;
    tilt.ty = nx * SG.VIEW3D.tiltY;
    if (state.view !== '3d') return;
    if (!tilt.raf) tilt.raf = global.requestAnimationFrame(stepTilt);
  }
  function stepTilt() {
    tilt.raf = 0;
    if (state.view !== '3d') return;
    var drx = tilt.tx - tilt.rx, dry = tilt.ty - tilt.ry;
    if (Math.abs(drx) < 0.02 && Math.abs(dry) < 0.02) {
      tilt.rx = tilt.tx; tilt.ry = tilt.ty;
      applyTilt();
      return;
    }
    tilt.rx += drx * 0.16;
    tilt.ry += dry * 0.16;
    applyTilt();
    tilt.raf = global.requestAnimationFrame(stepTilt);
  }
  function setView(view, opts) {
    view = SG.viewById(view);
    if (state.view === view) { applyViewUi(); return view; }
    state.view = view;
    els.scene.setAttribute('data-view', view);
    renderer.setView(view);
    tilt.rx = SG.VIEW3D.rx; tilt.ry = SG.VIEW3D.ry; tilt.tx = tilt.rx; tilt.ty = tilt.ry;
    applyTilt();
    applyViewUi();
    SG.writePref(storage, 'view', view);
    if (!opts || !opts.silent) toast(view === '3d' ? '3D 보기 — 기울인 탁자 위에 놓았어요' : '2D 보기 — 반듯한 책상 위예요');
    kick();
    return view;
  }
  function applyViewUi() {
    qsa('#viewSeg .seg-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-view') === state.view ? 'true' : 'false');
    });
  }

  /* ---------- 캔버스 리사이즈 ---------- */
  function resizeStage() {
    var r = els.scene.getBoundingClientRect();
    var w = Math.round(r.width), h = Math.round(r.height);
    if (w < 2 || h < 2) return;
    var dpr = Math.min(global.devicePixelRatio || 1, SG.DPR_CAP);
    renderer.resize(w, h, dpr);
    if (party) party.resize(global.innerWidth || w, global.innerHeight || h, dpr);
  }
  function scheduleResize() {
    if (resizePending) return;
    resizePending = true;
    global.requestAnimationFrame(function () { resizePending = false; resizeStage(); });
  }

  /* ---------- 필기 · 모래 · 태핑 상태 ---------- */
  function syncBars() {
    qsa('#bars .chip[data-pen]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-pen') === state.pen ? 'true' : 'false'); });
    qsa('#crayonRow .swatch').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-crayon') === state.crayonColor ? 'true' : 'false'); });
    qsa('#bars .chip[data-tone]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tone') === state.tone ? 'true' : 'false'); });
    qsa('#bars .chip[data-sand]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sand') === state.sandTool ? 'true' : 'false'); });
    qsa('#bars .chip[data-prank]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-prank') === state.prankTool ? 'true' : 'false'); });
    qsa('#bars .chip[data-choco]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-choco') === state.chocoFlavor ? 'true' : 'false'); });
    qsa('#bars .chip[data-berry]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-berry') === state.berryVariety ? 'true' : 'false'); });
    qsa('#bars .chip[data-memory]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-memory') === state.memoryLevel ? 'true' : 'false'); });
    qsa('#bars .chip[data-taptool]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-taptool') === state.tapTool ? 'true' : 'false'); });
  }
  function syncMix() {
    qsa('.mix-row input[data-ch]').forEach(function (inp) {
      var ch = inp.getAttribute('data-ch');
      inp.value = String(Math.round((state.mix[ch] || 0) * 100));
    });
    syncPresets();
  }
  function syncPresets() {
    qsa('.preset').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-preset') === state.preset ? 'true' : 'false'); });
  }
  function syncTimerChips() {
    qsa('.timer-seg .seg-btn').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-timer')) === state.healMinutes ? 'true' : 'false'); });
  }
  function syncBreath() {
    els.btnBreath.setAttribute('aria-pressed', state.breath ? 'true' : 'false');
  }
  function syncCrayonRow() {
    if (els.crayonRow) els.crayonRow.hidden = state.pen !== 'crayon';
  }

  /* ---------- 힐링 타이머 ---------- */
  function startTicker() {
    if (tickerId) return;
    tickerId = global.setInterval(tickTimer, 250);
  }
  function stopTicker() { if (tickerId) { global.clearInterval(tickerId); tickerId = 0; } }
  function tickTimer() {
    if (!timer.running) { stopTicker(); return; }
    var rem = timer.tick(nowFn());
    els.timerText.textContent = SG.fmtTime(rem);
    if (timer.done) onTimerDone();
  }
  function onTimerDone() {
    stopTicker();
    els.timerBadge.hidden = true;
    els.timerText.textContent = SG.fmtTime(0);
    audio.fadeOut(3.0);
    syncTimerChips();
    toast('힐링 시간이 끝났어요 — 오늘도 수고 많았어요');
  }
  function setTimerMinutes(min) {
    min = Number(min);
    if (SG.TIMER_OPTIONS.indexOf(min) < 0) min = 0;
    state.healMinutes = min;
    SG.writePref(storage, 'healMinutes', min);
    timer = new SG.Timer(min);
    syncTimerChips();
    if (min > 0) {
      timer.start(nowFn());
      els.timerBadge.hidden = false;
      els.timerText.textContent = SG.fmtTime(timer.remainingMs);
      startTicker();
      audio.unlock();
      toast(min + '분 힐링을 시작해요');
    } else {
      stopTicker();
      els.timerBadge.hidden = true;
      toast('타이머 없이 편안하게 들으세요');
    }
  }

  /* ---------- 프레임 루프 ---------- */
  function kick() {
    lastInput = nowFn();
    if (!rafId) rafId = global.requestAnimationFrame(frame);
  }
  function frame(now) {
    rafId = 0;
    if (doc.hidden) return;
    var partyOn = party ? party.active(now) : false;
    var extraAnim = (state.mode === 'memory' && renderer.memoryAnimActive(now)) ||
      (state.mode === 'film' && (renderer.filmAnimActive(now) || renderer.fxActive(now))) ||
      (state.mode === 'berry' && renderer.berry.phase === 'done') ||
      (state.mode === 'choco' && renderer.fxActive(now)) ||
      state.mode === 'catch' || state.mode === 'sled';
    var animating = state.mode === 'rain' || state.mode === 'tap' || renderer.fxActive(now) || (now - lastInput < MOTES_MS) || partyOn || extraAnim;
    if (!animating) {
      if (wasAnimating) {
        wasAnimating = false;
        renderer.drawFx(now, {});
        if (party) party.clear();
      }
      return;
    }
    wasAnimating = true;
    var interval = 33;
    if (state.mode === 'rain') {
      interval = (now - lastInput > 15000) ? 100 : 33; /* 유휴 시 ~10fps 절전 */
    } else if (state.mode === 'tap' && now - lastInput > 12000) {
      interval = 50; /* 살아 움직이는 태평 — 오래 손대지 않으면 살짝 절전 */
    }
    if (now - lastDraw >= interval - 3) {
      lastDraw = now;
      if (state.mode === 'tap') renderer.tapTick(now);
      else if (state.mode === 'catch') {
        var cev = renderer.catchTick(now);
        if (cev.length) handleCatchEvents(cev, now);
        updateCatchBadge();
      } else if (state.mode === 'sled') {
        var sev = renderer.sledTick(now);
        if (sev.length) handleSledEvents(sev, now);
        updateSledBadge();
        var sst2 = renderer.sled;
        if (sst2.phase === 'run' && now - lastSlideSound >= 420) {
          lastSlideSound = now;
          audio.sledSlide({ level: SG.clamp((sst2.speed - 8) / 16, 0, 1), pan: SG.clamp(sst2.x * 0.5, -0.7, 0.7) });
        }
      }
      renderer.drawFx(now, {
        breath: state.mode === 'rain' && state.breath, breathT0: breathT0,
        motes: state.mode !== 'rain' && state.mode !== 'tap' && state.mode !== 'catch' && state.mode !== 'sled'
      });
      if (partyOn) party.tick(now); else if (party && party.items.length) party.clear();
      if (state.mode === 'memory') {
        renderer.memoryTick(now);
        if (renderer.memoryAnimActive(now) || renderer.fxActive(now)) renderer.redrawMemory();
        updateMemoryBadge(now);
      } else if (state.mode === 'film') {
        var ftick = renderer.filmTick(now);
        if (ftick === 'bubble') audio.filmWave({ pan: 0 });
        updateFilmBadge();
      } else if (state.mode === 'berry') {
        if (renderer.berryAutoReset(now)) updateBerryBadge();
      }
    }
    if (!rafId) rafId = global.requestAnimationFrame(frame);
  }

  /* ---------- 포인터 입력 → 사각사각 ---------- */
  var ptr = { active: false, id: null, lastT: 0, lastSound: 0, tapOnly: false };
  function pressureOf(e) {
    if (e.pointerType === 'mouse') return 0.55;
    var p = Number(e.pressure);
    if (!p || p <= 0) p = 0.5;
    return SG.clamp(p, 0.08, 1);
  }
  function paperGap(pen) {
    if (pen === 'brush') return 95;
    if (pen === 'fountain') return 70;
    if (pen === 'marker') return 62;
    if (pen === 'crayon') return 58;
    if (pen === 'eraser') return 65;
    return 55;
  }
  function toLocal(e) {
    var sr = els.scene.getBoundingClientRect();
    var sx = e.clientX - sr.left, sy = e.clientY - sr.top;
    var w = renderer.w, h = renderer.h;
    if (state.view === '3d') {
      var q = SG.unproject3D(sx, sy, w, h, {
        perspective: SG.VIEW3D.perspective, rx: tilt.rx, ry: tilt.ry, scale: SG.VIEW3D.scale
      });
      if (!q) return null;
      return { x: SG.clamp(q.x, 0, w), y: SG.clamp(q.y, 0, h) };
    }
    return { x: SG.clamp(sx, 0, w), y: SG.clamp(sy, 0, h) };
  }
  function localToClient(x, y) {
    var sr = els.scene.getBoundingClientRect();
    if (state.view === '3d') {
      var f = SG.project3D(x, y, renderer.w, renderer.h, {
        perspective: SG.VIEW3D.perspective, rx: tilt.rx, ry: tilt.ry, scale: SG.VIEW3D.scale
      });
      return { x: sr.left + f.x, y: sr.top + f.y };
    }
    return { x: sr.left + x, y: sr.top + y };
  }

  /* ---------- 장난 모드 발사 ---------- */
  function firePrank(kind, pt, client) {
    var r = renderer.prank(kind, pt.x, pt.y, nowFn());
    if (!r) return r;
    var pan = r.pan;
    if (r.kind === 'fart') audio.fart({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'duck') audio.quack({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'tickle') audio.tickle({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'confetti') {
      audio.happyBurst({ pan: pan });
      var c = client || localToClient(pt.x, pt.y);
      party.burst(c.x, c.y, nowFn());
    } else if (r.kind === 'punch') audio.punch({ pitch: r.pitch, pan: pan, x: pt.x });
    else if (r.kind === 'tear') audio.paperTear({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'glass') audio.glassShatter({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'stamp') audio.stampThud({ pan: pan });
    else if (r.kind === 'whistle') audio.whistle({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'bubblewrap') audio.bubbleWrap({ pitch: r.pitch, pan: pan });
    else if (r.kind === 'boing') {
      audio.honk({ pan: pan });
      audio.boing({ pitch: r.pitch, pan: pan });
    }
    kick();
    return r;
  }
  function firePrankAtCenter() {
    var w = renderer.w, h = renderer.h;
    if (!(w > 0 && h > 0)) return;
    var t = nowFn();
    var rx = SG.hash2(Math.round(t) % 9173 + 3, 77), ry = SG.hash2(Math.round(t) % 7919 + 11, 31);
    var pt = { x: w * (0.28 + 0.44 * rx), y: h * (0.30 + 0.40 * ry) };
    firePrank(state.prankTool, pt);
  }

  /* ---------- 초콜릿 · 블루베리 · 메모리 · 필름 이벤트 헬퍼 ---------- */
  function handleMemoryPick(idx, t) {
    var res = renderer.memoryPick(idx, t);
    if (!res.ok) {
      if (res.reason === 'peek') { updateMemoryBadge(t); kick(); }
      return res;
    }
    if (res.kind === 'flip') audio.cardFlip({ pan: res.pan, pitch: res.pitch });
    else if (res.kind === 'match') {
      audio.cardMatch({ pan: res.pan });
      if (res.done) {
        audio.memoryClear({ pan: 0 });
        var key = SG.memoryBestKey(renderer.memory.level);
        var prev = SG.parseBest(readLS(key));
        var cand = { moves: res.moves, ms: res.elapsedMs };
        if (SG.isBetterBest(cand, prev)) {
          try { if (storage) storage.setItem(key, SG.encodeBest(cand.moves, cand.ms)); } catch (e) { /* ignore */ }
          toast('🎉 완성! 새 최고 기록 — ' + SG.formatBest(cand));
        } else toast('🎉 완성! ' + SG.formatBest(cand));
      }
    } else if (res.kind === 'miss') audio.cardMiss({ pan: res.pan });
    updateMemoryBadge(t);
    kick();
    return res;
  }
  function handleBerryBurst(b) {
    if (b.sound === 'berry') audio.berryBurst({ pan: 0, fever: b.fever });
    else audio.fruitBurst({ fruit: b.sound, pan: 0, fever: b.fever });
    if (b.feverStarted) toast('✨ 피버 모드! 점수 두 배!');
    else toast('×' + b.comboMul + ' 콤보! ' + b.bowl + '알째');
    updateBerryBadge();
  }
  function handleCatchEvents(ev, now) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.kind === 'spawn' || e.kind === 'miss') continue;
      var pan = SG.panFromX(e.x, renderer.w);
      if (e.kind === 'catch') {
        var def = SG.catchTypeById(e.type);
        audio.catchPop({ kind: 'fruit', type: e.type, pitch: def.pitch, pan: pan });
        if (e.tierUp) audio.catchCombo({ tier: e.tierUp, pan: pan * 0.5 });
      } else if (e.kind === 'star') {
        audio.catchPop({ kind: 'star', pan: pan });
        if (e.tierUp) audio.catchCombo({ tier: e.tierUp, pan: pan * 0.5 });
      } else if (e.kind === 'acorn') {
        audio.catchPop({ kind: 'acorn', pan: pan });
        if (e.comboBefore > 1) toast('🌰 통통! 도토리에 콤보가 리셋됐어요');
      } else if (e.kind === 'leaf') audio.catchPop({ kind: 'leaf', pan: pan });
      else if (e.kind === 'drop') audio.catchPop({ kind: 'drop', pan: pan });
    }
  }
  function doResetCatch() {
    renderer.resetCatch(nowFn()); updateCatchBadge(); kick();
    toast('🧺 바구니 준비 완료! 과일을 받아 보세요');
  }
  function doSledJump() {
    if (state.mode !== 'sled') return;
    var jr = renderer.sledJump();
    if (jr.ok) {
      audio.unlock();
      audio.sledJump({ pan: SG.clamp(renderer.sled.x * 0.5, -0.7, 0.7) });
      kick();
    }
  }
  function doResetSled() {
    renderer.resetSled(nowFn()); lastSlideSound = 0; updateSledBadge(); kick();
    toast('🛷 출발! 별과 코인을 모으며 내려가요');
  }
  function handleSledEvents(ev, now) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.kind === 'spawn') continue;
      var pan = SG.panFromX(e.x || renderer.w * 0.5, renderer.w);
      if (e.kind === 'coin' || e.kind === 'star') {
        audio.sledGet({ kind: e.kind, pan: pan });
      } else if (e.kind === 'boost') {
        audio.sledBoost({ pan: pan });
        toast('🌈 부스트 패드! 슈우웅 가속!');
      } else if (e.kind === 'hit') {
        audio.sledCrash({ pan: pan });
        if (els.scene) {
          els.scene.classList.remove('bump');
          void els.scene.offsetWidth;
          els.scene.classList.add('bump');
          global.setTimeout(function () { if (els.scene) els.scene.classList.remove('bump'); }, 320);
        }
        if (e.over) {
          audio.sledOver({ pan: 0 });
          var i2 = renderer.sledInfo();
          var prevBest = Number(state.sledBest) || 0;
          toast(i2.score >= prevBest && i2.score > 0 ? '🛷 도착! ' + i2.score + '점 · 신기록이에요!' : '🛷 도착! ' + i2.score + '점 · 「다시 타기」로 한 번 더!');
        } else {
          toast('쿵! 하트 ' + e.hearts + '개 남았어요');
        }
      } else if (e.kind === 'clear') {
        /* 점프 성공: 휙! +5점 */
      }
    }
  }
  function holdBtn(btn, fn) {
    if (!btn) return;
    var timer = 0, delay = 0;
    function stop() {
      if (timer) { global.clearInterval(timer); timer = 0; }
      if (delay) { global.clearTimeout(delay); delay = 0; }
    }
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); audio.unlock(); fn();
      stop();
      delay = global.setTimeout(function () { delay = 0; timer = global.setInterval(fn, 70); }, 280);
    });
    btn.addEventListener('pointerup', stop);
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
    btn.addEventListener('click', function (e) { if (e.detail === 0) { audio.unlock(); fn(); } });
  }
  function handleFilmPop(r) {
    audio.bubblePop({ pan: r.pan, index: r.index });
    if (r.done) {
      audio.filmPerfect({ pan: 0 });
      var best = state.filmBest ? Number(state.filmBest) : 0;
      var isNew = !best || r.elapsedMs < best;
      if (isNew) { state.filmBest = String(Math.round(r.elapsedMs)); SG.writePref(storage, 'filmBest', state.filmBest); }
      state.filmCombo = (state.filmCombo || 0) + 1;
      SG.writePref(storage, 'filmCombo', state.filmCombo);
      toast(isNew ? '✨ 100% 완벽 밀착! 최고 기록!' : '✨ 100% 완벽 밀착! 연속 ' + state.filmCombo + '번째');
    }
    updateFilmBadge();
    kick();
  }

  function onDown(e) {
    if (ptr.active) return;
    e.preventDefault();
    audio.unlock(); audio.wakeVolume();
    kick();
    var pt = toLocal(e);
    if (!pt) return;
    ptr.active = true; ptr.id = e.pointerId; ptr.lastT = nowFn(); ptr.lastSound = 0; ptr.tapOnly = false;
    ptr.chocoMode = null; ptr.foilDone = false; ptr.berryDrag = false; ptr.filmDrag = false; ptr.catchDrag = false; ptr.sledDrag = false;
    try { els.fx.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    var pressure = pressureOf(e);
    var t = ptr.lastT;
    if (state.mode === 'paper') {
      var crayonHex = state.pen === 'crayon' ? SG.crayonColorById(state.crayonColor).color : null;
      renderer.beginStroke(pt.x, pt.y, state.pen, pressure, crayonHex);
    } else if (state.mode === 'sand') {
      var peb = renderer.pebbleAt(pt.x, pt.y);
      if (peb) {
        var pres = renderer.tapSand(pt.x, pt.y);
        ptr.tapOnly = true;
        if (pres) audio.pebbleTap({ pitch: pres.pitch, pan: SG.panFromX(pres.pebble.x, renderer.w) });
      } else {
        renderer.beginRake(pt.x, pt.y);
      }
    } else if (state.mode === 'tap') {
      var hit = renderer.tapDesk(pt.x, pt.y, t, state.tapTool);
      if (hit.shatter) {
        audio.smash({ tool: hit.tool, material: hit.material, kind: hit.kind, pitch: hit.pitch, pan: hit.pan });
      } else {
        audio.tap(hit.kind === 'empty' ? 'desk' : hit.kind, { pitch: hit.pitch, pan: hit.pan });
      }
      if (hit.bump && els.scene) {
        els.scene.classList.remove('bump');
        void els.scene.offsetWidth;
        els.scene.classList.add('bump');
        global.setTimeout(function () { if (els.scene) els.scene.classList.remove('bump'); }, 320);
      }
      kick();
    } else if (state.mode === 'rain') {
      var rr = renderer.tapRain(pt.x, pt.y);
      audio.waterDrop({ pan: rr.pan });
    } else if (state.mode === 'prank') {
      firePrank(state.prankTool, pt, { x: e.clientX, y: e.clientY });
      ptr.lastSound = t;
    } else if (state.mode === 'choco') {
      var ck = renderer.peekChocoAt(pt.x, pt.y);
      if (ck.foil) {
        var pr = renderer.peelFoilTap(pt.x, pt.y);
        ptr.chocoMode = 'foil';
        audio.foilCrinkle({ level: 0.6, pan: pr.pan });
        updateChocoBadge();
      } else if (ck.cell) {
        var sq = renderer.choco.squares[ck.cell.idx];
        if (!SG.chocoExposed(renderer.choco.peel, ck.cell.c)) {
          audio.foilCrinkle({ level: 0.3, pan: SG.panFromX(pt.x, renderer.w) });
          renderer.addPopText(ck.cell.cx, ck.cell.cy - 12, '포일을 먼저 벗겨요', '#5c5c66', 15);
          kick();
        } else if (sq.state === 'intact') {
          var sr = renderer.snapChoco(ck.cell);
          if (sr.ok) { audio.chocoSnap({ pitch: sr.pitch, pan: sr.pan }); kick(); }
        } else if (sq.state === 'snapped') {
          var br = renderer.biteChoco(ck.cell);
          if (br.ok) { audio.chocoBite({ pitch: br.pitch, pan: br.pan, level: br.finished ? 0.9 : 0.7, variant: br.variant, flavor: br.flavor }); kick(); }
        }
        updateChocoBadge();
      }
    } else if (state.mode === 'berry') {
      if (renderer.berry.phase === 'done') {
        renderer.resetBerry(); updateBerryBadge();
      } else if (!renderer.berry.crownDone) {
        var cr = renderer.tapBerryCrown(pt.x, pt.y, t);
        if (cr.ok) {
          if (cr.sound === 'berry') audio.berryCrownSnap({ ice: cr.ice, pitch: cr.pitch, pan: cr.pan });
          else audio.fruitCrownSnap({ fruit: cr.sound, pitch: cr.pitch, pan: cr.pan });
        }
        else renderer.hintBerryCrown(pt.x, pt.y, t);
        updateBerryBadge();
      } else {
        /* 껍질 단계: 톡 두드려도 조금씩 벗겨지고, 끌면 더 빠르게 (쉽게 까기!) */
        var tpr = renderer.tapBerryBody(pt.x, pt.y, t);
        if (tpr.ok) {
          if (tpr.strips > 0) {
            if (tpr.fruit === 'berry') audio.berryPeel({ level: tpr.level, pan: tpr.pan });
            else audio.fruitPeel({ fruit: tpr.fruit, level: tpr.level, pan: tpr.pan });
          }
          if (tpr.done && tpr.burst) handleBerryBurst(tpr.burst);
          updateBerryBadge();
        }
        renderer._berryPrev = { x: pt.x, y: pt.y };
        ptr.berryDrag = true;
      }
    } else if (state.mode === 'catch') {
      renderer.catchSetPointer(pt.x);
      ptr.catchDrag = true;
    } else if (state.mode === 'sled') {
      if (renderer.sled.phase === 'done') { doResetSled(); }
      else { renderer.sledSetPointer(pt.x); ptr.sledDrag = true; }
    } else if (state.mode === 'memory') {
      var midx = renderer.memoryPickAt(pt.x, pt.y);
      if (midx >= 0) handleMemoryPick(midx, t);
    } else if (state.mode === 'film') {
      if (renderer.film.step === 'dust') {
        var wr = renderer.filmWipe(pt.x, pt.y, t);
        if (wr.kind === 'wipe') audio.clothWipe({ pan: wr.pan, level: wr.level });
        updateFilmBadge();
      } else if (renderer.film.step === 'apply') {
        var fg = renderer.filmDragStart(pt.x, pt.y, t);
        ptr.filmDrag = true;
        audio.squeegee({ pan: fg.pan, level: 0.35 });
        updateFilmBadge();
      } else {
        var fres = renderer.filmTap(pt.x, pt.y, t);
        if (fres.kind === 'apply') audio.filmDrop({ pan: fres.pan });
        else if (fres.kind === 'pop') handleFilmPop(fres);
        else if (fres.kind === 'squeeze') audio.squeegee({ pan: fres.pan, level: fres.level });
        updateFilmBadge();
      }
    }
    ptr.lastT = t;
  }

  function onMove(e) {
    kick();
    if (state.view === '3d' && e.pointerType === 'mouse' && !ptr.active) {
      var sr = els.scene.getBoundingClientRect();
      var nx = SG.clamp(((e.clientX - sr.left) / sr.width) * 2 - 1, -1, 1);
      var ny = SG.clamp(((e.clientY - sr.top) / sr.height) * 2 - 1, -1, 1);
      setTiltTarget(nx, ny);
    }
    if (!ptr.active || e.pointerId !== ptr.id) return;
    e.preventDefault();
    var pt = toLocal(e);
    if (!pt) return;
    var t = nowFn(), dt = Math.max(1, t - ptr.lastT);
    var pressure = pressureOf(e);
    if (state.mode === 'paper') {
      var step = renderer.moveStroke(pt.x, pt.y, pressure, dt);
      if (step && step.dist > 0.4 && t - ptr.lastSound >= paperGap(state.pen)) {
        ptr.lastSound = t;
        if (state.pen === 'eraser') audio.eraserRub({ level: step.metrics.level, pan: SG.panFromX(pt.x, renderer.w) });
        else audio.paperStroke({ tool: state.pen, tone: state.tone, level: step.metrics.level, pan: SG.panFromX(pt.x, renderer.w) });
      }
    } else if (state.mode === 'sand' && !ptr.tapOnly) {
      var r = renderer.rakeTo(pt.x, pt.y, pressure, dt);
      if (r) {
        if (r.placed > 0 && t - ptr.lastSound >= 70) {
          ptr.lastSound = t;
          audio.sandSweep({ tool: state.sandTool, level: r.metrics.level, pan: SG.panFromX(pt.x, renderer.w) });
        }
      }
    } else if (state.mode === 'prank' && state.prankTool === 'feather') {
      /* 간지럼 깃털: 끌며 그리면 티글티글 + 반짝반짝 */
      if (t - ptr.lastSound >= 48) {
        ptr.lastSound = t;
        firePrank('feather', pt);
      }
    } else if (state.mode === 'choco' && ptr.chocoMode === 'foil') {
      var pe = renderer.peelFoilStep(pt.x);
      if (pe.delta > 0 && t - ptr.lastSound >= 65) {
        ptr.lastSound = t;
        audio.foilCrinkle({ level: SG.clamp(0.45 + pe.delta * 6, 0, 1), pan: pe.pan });
      }
      if (pe.done && !ptr.foilDone) {
        ptr.foilDone = true;
        renderer.addPopText(pt.x, pt.y - 24, '바스락!', '#7a6a58', 20);
        renderer.addSparkles(pt.x, pt.y, 8, ['#f4f6f9', '#c3cad4', '#ffffff']);
        kick();
      }
      updateChocoBadge();
    } else if (state.mode === 'berry' && ptr.berryDrag) {
      var pr2 = renderer.peelBerry(pt.x, pt.y, t);
      if (pr2.ok) {
        if (pr2.strips > 0) {
          if (pr2.fruit === 'berry') audio.berryPeel({ level: pr2.level, pan: pr2.pan });
          else audio.fruitPeel({ fruit: pr2.fruit, level: pr2.level, pan: pr2.pan });
        }
        if (pr2.done && pr2.burst) handleBerryBurst(pr2.burst);
        updateBerryBadge();
      }
    } else if (state.mode === 'catch' && ptr.catchDrag) {
      renderer.catchSetPointer(pt.x);
    } else if (state.mode === 'sled' && ptr.sledDrag) {
      renderer.sledSetPointer(pt.x);
    } else if (state.mode === 'film') {
      var stp = renderer.film.step;
      if (stp === 'dust') {
        if (t - ptr.lastSound >= 90) {
          ptr.lastSound = t;
          var wr2 = renderer.filmWipe(pt.x, pt.y, t);
          if (wr2.kind === 'wipe') audio.clothWipe({ pan: wr2.pan, level: wr2.level });
          updateFilmBadge();
        }
      } else if (stp === 'apply' && ptr.filmDrag) {
        var fd = renderer.filmDragMove(pt.x, pt.y, t);
        if (fd.kind === 'apply') {
          ptr.filmDrag = false;
          audio.filmDrop({ pan: fd.pan });
          toast('딱! 필름이 화면에 짝 붙었어요');
        } else if (fd.kind === 'drag' && t - ptr.lastSound >= 90) {
          ptr.lastSound = t;
          audio.squeegee({ pan: fd.pan, level: fd.level });
        }
        updateFilmBadge();
      } else if (stp === 'bubble') {
        if (t - ptr.lastSound >= 70) {
          ptr.lastSound = t;
          var fp = renderer.filmPush(pt.x, pt.y, t);
          if (fp.kind === 'pop') handleFilmPop(fp);
          else if (fp.kind === 'squeeze') audio.squeegee({ pan: fp.pan, level: fp.level });
          updateFilmBadge();
        }
      }
    }
    ptr.lastT = t;
  }

  function onUp(e) {
    if (!ptr.active || e.pointerId !== ptr.id) return;
    if (state.mode === 'paper') renderer.endStroke();
    else if (state.mode === 'sand') renderer.endRake();
    ptr.filmDrag = false; ptr.catchDrag = false; ptr.sledDrag = false;
    ptr.active = false; ptr.id = null; ptr.tapOnly = false;
    try { els.fx.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    kick();
  }

  function onLeave(e) {
    if (e.pointerType === 'mouse' && !ptr.active) setTiltTarget(0, 0);
  }

  /* ---------- 이벤트 배선 ---------- */
  function bindEvents() {
    /* 상단: 2D/3D · 배경 1/2 · 소리 */
    qsa('#viewSeg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () { audio.unlock(); setView(b.getAttribute('data-view')); });
    });
    qsa('#bgSeg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () { setBg(b.getAttribute('data-bg')); });
    });
    els.btnSound.addEventListener('click', function () {
      audio.unlock();
      setMuted(!state.muted);
      toast(state.muted ? '소리를 껐어요' : '소리를 켰어요');
    });

    /* 모드 탭 */
    qsa('#tabs .tab').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });

    /* 종이 도구 · 톤 */
    qsa('#bars .chip[data-pen]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.pen = SG.toolById(b.getAttribute('data-pen')).id;
        syncBars(); syncCrayonRow(); SG.writePref(storage, 'pen', state.pen);
        audio.unlock(); kick();
      });
    });
    /* 크레파스 색깔 7종 */
    qsa('#crayonRow .swatch').forEach(function (b) {
      b.addEventListener('click', function () {
        var cc = SG.crayonColorById(b.getAttribute('data-crayon'));
        state.crayonColor = cc.id;
        if (state.pen !== 'crayon') { state.pen = 'crayon'; SG.writePref(storage, 'pen', 'crayon'); }
        syncBars(); syncCrayonRow(); SG.writePref(storage, 'crayonColor', state.crayonColor);
        audio.unlock(); kick();
        toast('🖍️ ' + cc.label + ' 크레파스');
      });
    });
    qsa('#bars .chip[data-tone]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.tone = SG.toneById(b.getAttribute('data-tone')).id;
        syncBars(); SG.writePref(storage, 'paperTone', state.tone);
        audio.unlock(); kick();
      });
    });
    $('btnClearPaper').addEventListener('click', function () {
      renderer.clearPaper();
      toast('새 종이를 폈어요');
      kick();
    });

    /* 모래 도구 · 리셋 */
    qsa('#bars .chip[data-sand]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.sandTool = SG.sandToolById(b.getAttribute('data-sand')).id;
        renderer.setSandTool(state.sandTool);
        syncBars(); SG.writePref(storage, 'sandTool', state.sandTool);
        audio.unlock(); kick();
      });
    });
    $('btnResetSand').addEventListener('click', function () {
      renderer.resetSand();
      toast('모래를 평평하게 고르었어요');
      kick();
    });

    /* 태핑 도구(손·망치·도끼) · 새로 놓기 */
    qsa('#bars .chip[data-taptool]').forEach(function (b) {
      b.addEventListener('click', function () {
        var tt = SG.tapToolById(b.getAttribute('data-taptool'));
        state.tapTool = tt.id; renderer.tapTool = tt.id;
        syncBars(); SG.writePref(storage, 'tapTool', state.tapTool);
        updateTapHint(); audio.unlock(); kick();
        toast(tt.icon + ' ' + tt.label + (tt.id === 'hand' ? ' — 톡톡 두드려요' : ' — 물건을 부숴 보세요!'));
      });
    });
    $('btnResetDesk').addEventListener('click', function () {
      renderer.resetDesk(); toast('책상 위에 물건을 새로 놓았어요'); kick();
    });

    /* 장난 도구 · 치우기 */
    qsa('#bars .chip[data-prank]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.prankTool = SG.prankById(b.getAttribute('data-prank')).id;
        syncBars(); SG.writePref(storage, 'prankTool', state.prankTool);
        audio.unlock();
        firePrankAtCenter();
      });
    });
    $('btnClearPrank').addEventListener('click', function () {
      renderer.clearPrank();
      if (party) party.clear();
      toast('장난 자국을 치웠어요');
      kick();
    });

    /* 초콜릿 종류 · 새 초콜릿 */
    qsa('#bars .chip[data-choco]').forEach(function (b) {
      b.addEventListener('click', function () {
        var f = SG.chocoFlavorById(b.getAttribute('data-choco'));
        state.chocoFlavor = renderer.setChocoFlavor(f.id);
        syncBars(); SG.writePref(storage, 'chocoFlavor', state.chocoFlavor);
        audio.unlock(); audio.foilCrinkle({ level: 0.4, pan: 0 });
        updateChocoBadge(); kick();
        toast('🍫 ' + f.label + ' 초콜릿');
      });
    });
    $('btnResetChoco').addEventListener('click', function () {
      renderer.resetChoco(); updateChocoBadge(); kick();
      toast('새 초콜릿을 열었어요');
    });

    /* 과일 종류 · 새 과일 */
    qsa('#bars .chip[data-berry]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = SG.berryVarietyById(b.getAttribute('data-berry'));
        state.berryVariety = renderer.setBerryVariety(v.id);
        syncBars(); SG.writePref(storage, 'berryVariety', state.berryVariety);
        audio.unlock(); updateBerryBadge(); kick();
        toast(v.icon + ' ' + v.label);
      });
    });
    $('btnResetBerry').addEventListener('click', function () {
      renderer.resetBerry(); updateBerryBadge(); kick();
    });

    /* 메모리 난이도 · 다시 섞기 */
    qsa('#bars .chip[data-memory]').forEach(function (b) {
      b.addEventListener('click', function () {
        var lv = SG.memoryLevelById(b.getAttribute('data-memory'));
        state.memoryLevel = renderer.setMemoryLevel(lv.id);
        syncBars(); SG.writePref(storage, 'memoryLevel', state.memoryLevel);
        audio.unlock(); updateMemoryBadge(); kick();
        toast('🃏 메모리 ' + lv.label + ' (' + lv.cols + '×' + lv.rows + ' · ' + lv.pairs + '쌍)');
      });
    });
    $('btnResetMemory').addEventListener('click', function () {
      renderer.resetMemory(); updateMemoryBadge(); kick();
      toast('카드를 다시 섞었어요');
    });

    /* 새 필름 */
    $('btnResetFilm').addEventListener('click', function () {
      renderer.resetFilm(nowFn()); updateFilmBadge(); kick();
    });

    /* 🧺 과일 받기 · 🛷 썰매 타기 버튼 */
    holdBtn($('btnCatchLeft'), function () { renderer.catchNudge(-0.16); kick(); });
    holdBtn($('btnCatchRight'), function () { renderer.catchNudge(0.16); kick(); });
    $('btnResetCatch').addEventListener('click', function () { doResetCatch(); });
    holdBtn($('btnSledLeft'), function () { renderer.sledNudge(-0.22); kick(); });
    holdBtn($('btnSledRight'), function () { renderer.sledNudge(0.22); kick(); });
    $('btnSledJump').addEventListener('click', function () { doSledJump(); });
    $('btnResetSled').addEventListener('click', function () { doResetSled(); });

    /* 프리셋 · 믹서 */
    qsa('.preset').forEach(function (b) {
      b.addEventListener('click', function () {
        var ap = SG.applyPreset(b.getAttribute('data-preset'));
        state.preset = ap.preset; state.mix = ap.mix;
        audio.unlock();
        audio.applyMix(state.mix);
        syncMix();
        SG.writePref(storage, 'preset', state.preset);
        SG.writeMixAll(storage, state.mix);
        var pd = SG.presetById(state.preset);
        if (pd) toast(pd.icon + ' ' + pd.label + ' 분위기로 맞췄어요');
      });
    });
    qsa('.mix-row input[data-ch]').forEach(function (inp) {
      var ch = inp.getAttribute('data-ch');
      inp.addEventListener('input', function () {
        var v = SG.clamp(Number(inp.value) / 100, 0, 1);
        var cm = SG.customMix(state.mix, ch, v);
        state.mix = cm.mix; state.preset = 'custom';
        audio.unlock();
        audio.setAmbience(ch, v);
        syncPresets();
      });
      inp.addEventListener('change', function () {
        var v = SG.clamp(Number(inp.value) / 100, 0, 1);
        SG.writeMix(storage, ch, v);
        SG.writePref(storage, 'preset', 'custom');
      });
    });

    /* 타이머 · 호흡 */
    qsa('.timer-seg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () { setTimerMinutes(Number(b.getAttribute('data-timer'))); });
    });
    els.btnBreath.addEventListener('click', function () {
      state.breath = !state.breath;
      if (state.breath) breathT0 = nowFn();
      syncBreath();
      SG.writePref(storage, 'breath', state.breath);
      audio.unlock(); kick();
      toast(state.breath ? '4-4-4 호흡 — 링을 따라 숨 쉬어 보세요' : '호흡 안내를 껐어요');
    });

    /* 하단 슬라이더 */
    els.bgRange.addEventListener('input', function () {
      state.bgClarity = Math.round(SG.clamp(Number(els.bgRange.value), 0, 100));
      applyBg();
    });
    els.bgRange.addEventListener('change', function () {
      SG.writePref(storage, 'bgClarity', state.bgClarity);
    });
    els.volRange.addEventListener('input', function () {
      state.volume = SG.clamp(Number(els.volRange.value) / 100, 0, 1);
      audio.setVolume(state.volume);
      els.volPct.textContent = Math.round(state.volume * 100) + '%';
    });
    els.volRange.addEventListener('change', function () {
      SG.writePref(storage, 'volume', state.volume);
    });

    /* 캔버스 포인터 */
    els.fx.addEventListener('pointerdown', onDown);
    els.fx.addEventListener('pointermove', onMove);
    els.fx.addEventListener('pointerup', onUp);
    els.fx.addEventListener('pointercancel', onUp);
    els.fx.addEventListener('pointerleave', onLeave);
    els.fx.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* 어디서든 첫 터치에 오디오 잠금 해제 */
    doc.addEventListener('pointerdown', function () { audio.unlock(); audio.wakeVolume(); }, { capture: true, passive: true });

    /* 리사이즈 · 가시성 */
    if (global.ResizeObserver) {
      try { new global.ResizeObserver(scheduleResize).observe(els.scene); } catch (e) { /* ignore */ }
    }
    global.addEventListener('resize', scheduleResize);
    global.addEventListener('orientationchange', scheduleResize);
    doc.addEventListener('visibilitychange', function () {
      if (!doc.hidden) { lastDraw = 0; kick(); }
    });
  }

  /* ---------- 시작 ---------- */
  function init() {
    bindEls();
    audio.setVolume(state.volume);
    audio.setMuted(state.muted);
    audio.applyMix(state.mix);
    renderer = new SG.Renderer(els.stage, els.fx);
    party = new SG.Party(els.party);
    renderer.view = SG.viewById(state.view);
    renderer.sandTool = state.sandTool;
    renderer.tapTool = state.tapTool;
    renderer.choco = SG.newChocoBar(state.chocoFlavor, 1);
    renderer.berry = SG.newBerryState(state.berryVariety);
    renderer.memory = SG.newMemoryGame(state.memoryLevel, 1);
    els.scene.setAttribute('data-view', state.view);
    els.scene.setAttribute('data-mode', state.mode);
    resizeStage();
    applyTilt();
    applyBg();
    syncSound();
    syncBars();
    syncMix();
    syncTimerChips();
    syncBreath();
    syncCrayonRow();
    applyViewUi();
    updateTapHint();
    bindEvents();
    setMode(state.mode, { noUnlock: true });
    if (timer.totalMs > 0) { els.timerText.textContent = SG.fmtTime(timer.totalMs); }
    global.__sagak = {
      state: state, renderer: renderer, party: party, audio: audio, SG: SG,
      getTimer: function () { return timer; },
      api: { setMode: setMode, setView: setView, setBg: setBg, setMuted: setMuted, setTimerMinutes: setTimerMinutes, firePrank: firePrank }
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
