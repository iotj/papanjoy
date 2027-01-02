/* ============================================================================
   썬더 해머 AR — UI · 입력 · 게임 루프 (오프라인 미니앱 완전 동작)
   - 카메라/MediaPipe 는 웹 AR 빌드의 ar-camera.js 만 건드린다 (이 파일엔 없음).
   - 입력: 화면 드래그(가상 손) · 큰 제스처 버튼 6종(터치) · 키보드(Q/W/E/R/J/S).
   - v4: 🎤 음성 무기 소환(Web Speech API ko-KR) + 1탭 대체 버튼("스톰"/"묠").
   ========================================================================== */
(function (root) {
  'use strict';
  var MPTH = root.MPTH = root.MPTH || {};
  var game = null, ctx = null, canvas = null, dpr = 1, W = 390, H = 844;
  var lastTs = 0, running = false, hudT = 0, toastTimer = 0;
  var CFG = MPTH.CFG;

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
    if (start) { start.hidden = name !== 'start'; start.classList.toggle('hidden', name !== 'start'); }
    if (over) { over.hidden = name !== 'over'; over.classList.toggle('hidden', name !== 'over'); }
    var inGame = name === null;
    if (hud) { hud.classList.toggle('hidden', !inGame); hud.setAttribute('aria-hidden', inGame ? 'false' : 'true'); }
    document.body.classList.toggle('in-game', inGame);
    if (name === 'start') refreshTitle();
  }
  function refreshTitle() {
    if (!game) return;
    var G = game.G, best = $('bestLine');
    if (best) best.textContent = '최고 점수 ' + G.records.bestScore + ' · 최고 웨이브 ' + G.records.bestWave + ' · 최고 콤보 ' + G.records.bestCombo;
  }

  /* ── HUD ────────────────────────────────────────────────── */
  function setWidth(id, pct) { var el = $(id); if (el) el.style.width = clamp(pct, 0, 100).toFixed(1) + '%'; }
  var HINT = { lego: 'btnLego', grab: 'btnGrab', thrust: 'btnThrust', fly: 'btnJump', slam: 'btnSlam', charge: 'btnCharge', fire: 'btnFire', spin: 'btnSpin' };
  function updateHud() {
    if (!game) return;
    var G = game.G, W = G.weapons || [G.hammer];
    setWidth('hpFill', G.hp / CFG.HP_MAX * 100);
    var hpT = $('hpTxt'); if (hpT) hpT.textContent = '❤️ ' + Math.ceil(G.hp);
    setWidth('altFill', G.alt * 100);
    var altT = $('altTxt'); if (altT) altT.textContent = '🚀 고도 ' + Math.round(G.alt * 100) + '%';
    // v3: ⚡ 번개 저장 게이지 (해머·액스 두 무기 / 오프라인 손 선택 반영)
    var chH = G.hammer.storedCharge || 0, chA = G.axe.storedCharge || 0;
    var showBoth = G.camMode === 1 || G.slot === 'both';
    var chMax = Math.max(chH, chA);
    setWidth('chargeFill', chMax / CFG.CHARGE_MAX * 100);
    var chTxt = $('chargeTxt');
    if (chTxt) {
      if (showBoth) chTxt.textContent = '⚡ 해머 ' + Math.floor(chH / CFG.CHARGE_MAX * 100) + '% · 액스 ' + Math.floor(chA / CFG.CHARGE_MAX * 100) + '%';
      else if (G.slot === 'left') chTxt.textContent = '⚡ 액스 저장 ' + Math.floor(chA / CFG.CHARGE_MAX * 100) + '%';
      else chTxt.textContent = '⚡ 번개 저장 ' + Math.floor(chH / CFG.CHARGE_MAX * 100) + '%';
    }
    var chBar = $('chargeBar');
    if (chBar) {
      chBar.classList.toggle('full', chMax >= CFG.CHARGE_MAX);
      chBar.classList.toggle('charging', !!(G.hammer.charging || G.axe.charging));
    }
    var bc = $('btnCharge'); if (bc) bc.classList.toggle('active', !!(G.hammer.charging || G.axe.charging));
    var bf = $('btnFire');
    if (bf) {
      var anyHeldCharge = W.some(function (w) { return w.state === 'held' && w.storedCharge > 0; });
      bf.classList.toggle('ready', anyHeldCharge);
    }
    var bs = $('btnSlot');
    if (bs) {
      var lbl = game.slotLabel();
      bs.textContent = (G.slot === 'both' ? '🤝 ' : (G.slot === 'left' ? '🖐 ' : '✋ ')) + lbl;
      bs.setAttribute('data-slot', G.slot);
    }
    var sv = $('scoreVal'); if (sv) sv.textContent = G.score;
    var t;
    t = $('chipWave'); if (t) t.textContent = '🌊 웨이브 ' + G.wave;
    t = $('chipKills'); if (t) t.textContent = '💥 ' + G.kills + ' 격파';
    t = $('chipCombo'); if (t) t.textContent = G.combo >= 2 ? ('🔥 콤보 x' + G.combo) : '🔥 콤보 0';
    t = $('chipBest'); if (t) t.textContent = '🏆 ' + G.records.bestScore;
    var b = game.getStateBadge();
    var badge = $('stateBadge'), bt = $('badgeText');
    if (badge) badge.setAttribute('data-phase', b.phase);
    if (bt) bt.textContent = b.text;
    var ids = ['btnLego', 'btnGrab', 'btnThrust', 'btnThrow', 'btnJump', 'btnSlam', 'btnCharge', 'btnFire', 'btnSpin'];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]); if (el) el.classList.toggle('hint', ids[i] === HINT[b.phase]);
    }
    // 💥 궁극기 「천둥 심판」 게이지 바 · 전용 버튼
    var ultPct = clamp(G.ult / CFG.ULT_MAX, 0, 1) * 100;
    setWidth('ultFill', ultPct);
    var ultTxt = $('ultTxt'); if (ultTxt) ultTxt.textContent = '💥 천둥 심판 ' + Math.floor(ultPct) + '%';
    var ultBar = $('ultBar'); if (ultBar) ultBar.classList.toggle('full', G.ult >= CFG.ULT_MAX);
    var bu = $('btnUlt');
    if (bu) {
      var ready = G.ult >= CFG.ULT_MAX && !G.ultCast;
      bu.classList.toggle('ready', ready);
      bu.classList.toggle('casting', !!G.ultCast);
      bu.setAttribute('data-ready', ready ? 'true' : 'false');
      bu.setAttribute('aria-label', ready ? '궁극기 천둥 심판 발동 준비 완료' : '궁극기 천둥 심판 게이지 ' + Math.floor(ultPct) + '%');
      var bp = $('ultBtnPct');
      if (bp) bp.textContent = G.ultCast ? '발동!!' : (ready ? 'READY!' : Math.floor(ultPct) + '%');
    }
  }

  /* ── 사운드/토스트: 엔진 이벤트 소비 ─────────────────────── */
  function drainEvents() {
    var ev = game.drainFx(), A = MPTH.audio;
    for (var i = 0; i < ev.length; i++) {
      var t = ev[i].type, d = ev[i].data || {};
      try {
        switch (t) {
          case 'summonStart': A.whooshRise(CFG.SUMMON_T); toast('🤏 레고손! 썬더 해머가 날아온다!', '', 1300); break;
          case 'recall': A.recallWhoosh(); toast('🤏 레고손! 꽂힌 해머를 불러온다!', '', 1300); break;
          case 'summonArrive': A.crackleTick(); toast('✊ 잡아! (해머가 손앞에 멈췄다)', '', 1100); break;
          case 'clang': A.clang(); toast('✊ 썬더 해머 장착! 👉 번개 · 💨 던지기', '', 1400); break;
          case 'alreadyHeld': A.deny(); break;
          case 'grabMiss': A.deny(); toast('✊ 잡을 해머가 없어! 🤏 레고손으로 먼저 불러!', 'warn', 1400); break;
          case 'needHammer': A.deny(); toast('🤏 레고손으로 썬더 해머를 먼저 불러서 ✊ 잡아!', 'warn', 1500); break;
          case 'beam': A.zap(); break;
          case 'throw': A.throwWhoosh(); break;
          case 'clangLand': A.clangLight(); break;
          case 'jumpFly': A.whooshRise(0.4); toast('🚀 하늘로 날아올랐다! ⚡ 내려찍기!', '', 1300); break;
          case 'flyLand': A.modeBlip(); break;
          case 'slamDive': A.whooshRise(0.14); break;
          case 'slamStrike': A.thunderBoom(); A.ultStrike(); toast('⚡ 쾅—! 충격파 폭발!', '', 1200); break;
          case 'ultReady': A.ultimateReady(); toast('💥 천둥 심판 완충!! 아래 💥 버튼 · U · Space!', 'ult', 1900); break;
          case 'ultNotReady': A.deny(); toast('아직 충전 중… (' + Math.floor(d.ult || 0) + '%) 적을 계속 맞혀야 차요!', 'warn', 1300); break;
          case 'ultStrike': A.playUltimate(); toast('💥 천둥 심판!! 모든 악당에게 180 대미지!', 'ult', 1700); break;
          case 'ultBlast': A.thunderBoom(); break;
          case 'needAir': A.deny(); toast('🚀 먼저 점프 비행으로 공중에 떠야 내려찍을 수 있어!', 'warn', 1500); break;
          case 'hit': if (d.src === 'throw') A.clangLight(); break;
          case 'enemyDown': if (d.boss) { A.ultStrike(); } else { A.thunderBoom(); } toast('💥 ' + (d.name || '악당') + ' 격파!', '', 1300); break;
          case 'wave': A.chime(); toast('🌊 웨이브 ' + d.wave + '! 악당이 더 강해졌어요', '', 1600); break;
          case 'bossSpawn': A.roar(); toast('👑 ' + (d.name || '쉐도우 타이탄') + ' 등장!!', 'warn', 1800); break;
          case 'enemyShoot': A.zap(); break;
          case 'enemyAttack': A.growl(); break;
          case 'hurt': A.hurt(); break;
          case 'dodged': break;
          case 'gameOver': A.thunderBoom(); showOver(); break;
          case 'start': break;
          case 'equip': toast((d.side === 'left' ? '🖐 왼손 ' : '✋ 오른손 ') + (d.name || (d.w === 'axe' ? '스톰 액스' : '썬더 해머')) + ' 장착!', '', 1100); break;
          case 'slot': toast((d.slot === 'both' ? '🤝 쌍수 동시! 왼손 액스 + 오른손 해머!' : (d.slot === 'left' ? '🖐 왼손 스톰 액스 선택!' : '✋ 오른손 썬더 해머 선택!')), '', 1300); break;
          case 'chargeStart': A.chargeAbsorb(); toast('⚡ 하늘 번개가 ' + (d.w === 'axe' ? '스톰 액스' : '썬더 해머') + '로 쏟아진다! 저장 중…', '', 1300); break;
          case 'chargeFull': A.chargeFull(); toast('⚡ 번개 저장 100% 완료! 👉 내밀거나 🔥 발사!', 'ult', 1600); break;
          case 'noCharge': A.deny(); toast('⚡ 먼저 번개를 저장하세요! 손을 위로 올리거나 ⚡ 저장 버튼을 누르고 있어요', 'warn', 1500); break;
          case 'fire': A.fireBlast(d.q); if (d.q > 0.7) A.thunderBoom(); toast('🔥 번개 폭발! ' + d.dmg + ' 대미지' + (d.hits > 0 ? ' (' + d.hits + '명 적중)' : ''), 'ult', 1300); break;
          case 'spinFly': A.spinRoar(); toast('🌀 회전 비행! 하늘로 날아오른다! ⚡ 내려찍기!', '', 1400); break;
          case 'dualSlam': A.playUltimate(); toast('⚡ 쌍둥이 충격파!! 왼손 액스 + 오른손 해머!', 'ult', 1800); break;
          case 'voiceSummon': if (A.chargeAbsorb) A.chargeAbsorb(); toast('🎤 "' + (d.w === 'axe' ? '스톰' : '묠') + '" → ' + (d.w === 'axe' ? '스톰 액스' : '썬더 해머') + ' 소환! ✊ 잡아!', 'ult', 1700); break;
          case 'voiceNoReady': A.deny(); toast('🎤 "' + (d.w === 'axe' ? '스톰' : '묠') + '" 을 들었어요 — 먼저 🤏 레고손 자세에서 불러요!', 'warn', 1700); break;
          case 'voiceAlready': break;
          case 'voiceIgnored': break;
          case 'alreadyAir': break;
        }
      } catch (e) {}
    }
  }

  /* ── 게임 시작/오버 ─────────────────────────────────────── */
  function startGame() {
    try { MPTH.audio.unlock(); } catch (e) {}
    game.start();
    game.G.hand.tx = 0.5; game.G.hand.ty = 0.64; game.G.hand.nx = 0.5; game.G.hand.ny = 0.64;
    game.G.handL.tx = 0.5; game.G.handL.ty = 0.64; game.G.handL.nx = 0.5; game.G.handL.ny = 0.64;
    game.setChargeHold(false);
    game.drainFx();
    showScreen(null);
    updateHud();
  }
  function showOver() {
    var G = game.G, rec = G.records;
    var ti = $('overTitle'); if (ti) ti.textContent = '쓰러졌다!';
    var sub = $('overSub');
    if (sub) sub.textContent = '웨이브 ' + G.wave + '에서 쓰러졌어요. 🤏 소환 → ✊ 잡기 → 👉 번개 · 💨 던지기 · 🚀 비행 → ⚡ 충격파! 💥 궁극기는 천둥 심판!';
    var stats = $('overStats');
    if (stats) {
      var rows = [['점수', G.score], ['웨이브', G.wave], ['격파', G.kills], ['최고 콤보', G.bestCombo]];
      var html = '';
      for (var i = 0; i < rows.length; i++) html += '<div><span>' + rows[i][0] + '</span><b>' + rows[i][1] + '</b></div>';
      stats.innerHTML = html;
    }
    var ob = $('overBest');
    if (ob) ob.textContent = '🏆 최고 점수 ' + rec.bestScore + ' · 최고 웨이브 ' + rec.bestWave + ' · 최고 콤보 ' + rec.bestCombo;
    var sb = $('btnShare'); if (sb) sb.textContent = '📋 공유 문구 복사';
    showScreen('over');
  }

  /* ── 공유 문구 복사 (execCommand('copy')) ────────────────── */
  function copyShareText() {
    var text = game.buildShareText();
    app.lastShareText = text;
    app.lastCopyOk = false;
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) {}
      app.lastCopyOk = !!document.execCommand('copy');
    } catch (e) { app.lastCopyOk = false; }
    try { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); } catch (e) {}
    var sb = $('btnShare');
    if (sb) { sb.textContent = app.lastCopyOk ? '✅ 복사됨!' : '📋 공유 문구 다시 복사'; }
    toast(app.lastCopyOk ? '📋 공유 문구를 복사했어요! 친구에게 붙여넣어 보세요' : '📋 공유 문구 준비 완료!', '', 1800);
    return text;
  }

  /* ── 입력 ───────────────────────────────────────────────── */
  var drag = { down: false, id: -1, moved: 0 };
  function bindCanvas() {
    function pos(e) { return { nx: e.clientX / W, ny: e.clientY / H }; }
    canvas.addEventListener('pointerdown', function (e) {
      var p = pos(e);
      drag.down = true; drag.id = e.pointerId; drag.moved = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      if (!game.G.started || game.G.over) return;
      game.setHandPos(clamp(p.nx, 0.05, 0.95), clamp(p.ny, 0.18, 0.8));
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!drag.down || e.pointerId !== drag.id) return;
      var p = pos(e);
      if (game.G.started && !game.G.over) game.setHandPos(clamp(p.nx, 0.05, 0.95), clamp(p.ny, 0.18, 0.8));
    });
    function end(e) {
      if (!drag.down || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
      drag.down = false;
    }
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', function () { drag.down = false; });
  }

  var ACT_BTN = { btnLego: 'lego_hand', btnGrab: 'grab', btnThrust: 'thrust', btnThrow: 'throw', btnJump: 'jump_fly', btnSlam: 'slam', btnFire: 'fire', btnSpin: 'spin_fly', btnUlt: 'ult' };
  function bindButtons() {
    Object.keys(ACT_BTN).forEach(function (id) {
      var el = $(id); if (!el) return;
      var act = ACT_BTN[id];
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { MPTH.audio.unlock(); } catch (err) {}
        el.classList.add('pressed');
        game.gesture(act);
        setTimeout(function () { el.classList.remove('pressed'); }, 170);
      });
    });
    // v3: ⚡ 번개 저장 — 누르고 있는 동안 하늘 번개를 흡수(홀드)
    var bc = $('btnCharge');
    if (bc) {
      var stopCharge = function () { game.setChargeHold(false); bc.classList.remove('active', 'pressed'); };
      bc.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        try { MPTH.audio.unlock(); } catch (err) {}
        bc.classList.add('active', 'pressed');
        game.setChargeHold(true);
      });
      bc.addEventListener('pointerup', stopCharge);
      bc.addEventListener('pointercancel', stopCharge);
      bc.addEventListener('pointerleave', function () { if (game.G.chargeHold) stopCharge(); });
    }
    // v3: 오프라인 손 선택 칩 (오른손 해머 → 왼손 액스 → 쌍수 동시!)
    var bs = $('btnSlot');
    if (bs) bs.addEventListener('click', function (e) {
      e.preventDefault();
      try { MPTH.audio.unlock(); } catch (err) {}
      game.cycleSlot();
    });
  }

  function bindKeyboard() {
    root.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k === 'escape') { closeHelp(); return; }
      if (!game.G.started || game.G.over) {
        if (k === 'enter' || k === ' ') { e.preventDefault(); if (game.G.over) startGame(); else startGame(); }
        return;
      }
      if (e.repeat) return;
      if (k === 'q' || k === '1') game.gesture('lego_hand');
      else if (k === 'w' || k === '2') game.gesture('grab');
      else if (k === 'e' || k === '3') game.gesture('thrust');
      else if (k === 'r' || k === '4') game.gesture('throw');
      else if (k === 'j' || k === '5') game.gesture('jump_fly');
      else if (k === 's' || k === '6') game.gesture('slam');
      else if (k === 'c') { e.preventDefault(); game.setChargeHold(true); var bc = $('btnCharge'); if (bc) bc.classList.add('active'); }
      else if (k === 'f') game.gesture('fire');
      else if (k === 'g') game.gesture('spin_fly');
      else if (k === 'u' || k === ' ') { e.preventDefault(); game.gesture('ult'); }
      else if (k === 'v') { e.preventDefault(); toggleVoice(); }
    });
    root.addEventListener('keyup', function (e) {
      var k = (e.key || '').toLowerCase();
      if (k === 'c') { game.setChargeHold(false); var bc = $('btnCharge'); if (bc) bc.classList.remove('active'); }
    });
    root.addEventListener('blur', function () { if (game) game.setChargeHold(false); });
  }

  /* ── v4: 🎤 음성 무기 소환 (Web Speech API ko-KR) + 1탭 대체 버튼 ──────────
     · 브라우저: SpeechRecognition || webkitSpeechRecognition, lang ko-KR · continuous · interimResults
     · "스톰" → 스톰 액스 · "묠" → 썬더 해머 — 어느 손이든 레고손 상태일 때만!
     · Web Speech API 가 없는 WebView/브라우저에서도 "스톰" 소환 · "묠" 소환 버튼으로 100% 플레이 */
  var voice = { rec: null, on: false, supported: false, lastRaw: '', lastAt: 0, lastKind: null };
  function voiceSR() { return root.SpeechRecognition || root.webkitSpeechRecognition || null; }
  function setVoicePill(text, cls) {
    var p = $('voicePill');
    if (p) { p.textContent = text; p.className = 'voicePill' + (cls ? ' ' + cls : ''); }
  }
  function syncVoiceBtn() {
    var b = $('btnVoice');
    if (!b) return;
    b.setAttribute('aria-pressed', voice.on ? 'true' : 'false');
    b.classList.toggle('is-on', voice.on);
    b.textContent = !voice.supported ? '🎤 음성 미지원' : (voice.on ? '🎤 음성 ON' : '🎤 음성 OFF');
  }
  function voiceHeard(text, isFinal, force) {
    if (!game) return false;
    var raw = String(text || '').trim();
    if (!raw) return false;
    var kind = game.voiceParse(raw);
    voice.lastKind = kind;
    if (!kind) {
      if (isFinal) setVoicePill('최근 인식: "' + raw + '" (소환 명령 아님)', '');
      return false;
    }
    var now = (root.performance && root.performance.now) ? root.performance.now() : Date.now();
    if (!force && raw === voice.lastRaw && now - voice.lastAt < 1200) return false;   // 중간결과·최종결과 중복 방지
    voice.lastRaw = raw; voice.lastAt = now;
    var ok = game.voiceCommand(raw);
    var nm = kind === 'axe' ? '스톰 액스' : '썬더 해머';
    if (!game.G.started || game.G.over) setVoicePill('최근 인식: "' + raw + '"', '');
    else if (ok) setVoicePill('최근 인식: "' + raw + '" → ' + nm + ' 소환!', 'ok');
    else {
      var w = kind === 'axe' ? game.G.axe : game.G.hammer;
      if (w.state === 'summoning' || w.state === 'held') setVoicePill('최근 인식: "' + raw + '" → 이미 ' + nm + ' 소환!', 'ok');
      else setVoicePill('최근 인식: "' + raw + '" → 🤏 레고손 상태에서 불러요', 'warn');
    }
    return ok;
  }
  function startVoice() {
    if (!voice.supported) {
      setVoicePill('🎤 이 브라우저는 음성 인식 미지원 — "스톰"/"묠" 버튼으로 소환!', 'warn');
      return false;
    }
    if (voice.on) return true;
    try {
      var SR = voiceSR();
      var rec = new SR();
      rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
      rec.onresult = function (ev) {
        try {
          var res = (ev && ev.results) || [];
          for (var i = (ev && ev.resultIndex) || 0; i < res.length; i++) {
            var r = res[i]; if (!r) continue;
            var txt = r[0] ? r[0].transcript : '';
            if (!txt || !String(txt).trim()) continue;
            var kind = game ? game.voiceParse(txt) : null;
            if (kind) voiceHeard(txt, !!r.isFinal);
            else {
              var short = String(txt).trim().slice(0, 14);
              setVoicePill(r.isFinal ? ('최근 인식: "' + short + '" (소환 명령 아님)') : ('🎤 듣는 중… "' + short + '"'), r.isFinal ? '' : 'on');
            }
          }
        } catch (e) {}
      };
      rec.onerror = function (ev) {
        var er = (ev && ev.error) ? ev.error : 'error';
        if (er === 'not-allowed' || er === 'service-not-allowed') {
          voice.on = false; syncVoiceBtn();
          setVoicePill('🎤 마이크 권한 필요 — "스톰"/"묠" 버튼은 돼요!', 'warn');
        } else if (er !== 'no-speech' && er !== 'aborted') {
          setVoicePill('🎤 음성 오류(' + er + ') — 버튼 소환 가능', 'warn');
        }
      };
      rec.onend = function () {
        if (voice.on) { try { rec.start(); } catch (e) {} }
        else setVoicePill('🎤 음성 OFF — "스톰"/"묠" 버튼으로 소환', '');
      };
      rec.onspeechstart = function () { if (voice.on) setVoicePill('🎤 듣는 중...', 'on'); };
      voice.rec = rec;
      rec.start();
      voice.on = true;
      syncVoiceBtn();
      setVoicePill('🎤 듣는 중... 레고손에서 "스톰" / "묠"', 'on');
      return true;
    } catch (e) {
      voice.on = false; syncVoiceBtn();
      setVoicePill('🎤 음성을 켤 수 없어요 — "스톰"/"묠" 버튼으로 소환!', 'warn');
      return false;
    }
  }
  function stopVoice() {
    voice.on = false;
    try { if (voice.rec) { var r = voice.rec; voice.rec = null; r.onend = null; r.onresult = null; r.onerror = null; r.stop(); } } catch (e) {}
    syncVoiceBtn();
    setVoicePill('🎤 음성 OFF — "스톰"/"묠" 버튼으로 소환', '');
  }
  function toggleVoice() { if (voice.on) { stopVoice(); return false; } return startVoice(); }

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
    b = $('btnStart'); if (b) b.addEventListener('click', function () { startGame(); });
    b = $('btnRetry'); if (b) b.addEventListener('click', function () { startGame(); });
    b = $('btnTitle'); if (b) b.addEventListener('click', function () { showScreen('start'); });
    b = $('btnShare'); if (b) b.addEventListener('click', function () { copyShareText(); });
    b = $('btnSound'); if (b) b.addEventListener('click', function () {
      var m = MPTH.audio.setMuted(!MPTH.audio.isMuted());
      b.textContent = m ? '🔇' : '🔊';
      try { if (safeStorage()) safeStorage().setItem('mpth.v1.muted', m ? '1' : '0'); } catch (e) {}
    });
    b = $('btnHelp'); if (b) b.addEventListener('click', openHelp);
    b = $('btnHelp2'); if (b) b.addEventListener('click', openHelp);
    b = $('btnHelpClose'); if (b) b.addEventListener('click', closeHelp);
    b = $('helpBackdrop'); if (b) b.addEventListener('click', closeHelp);
    // v4: 🎤 음성 ON/OFF + 1탭 대체 소환 버튼
    b = $('btnVoice'); if (b) b.addEventListener('click', function () { try { MPTH.audio.unlock(); } catch (e) {} toggleVoice(); });
    b = $('btnVoiceStorm'); if (b) b.addEventListener('click', function () { try { MPTH.audio.unlock(); } catch (e) {} voiceHeard('스톰', true, true); });
    b = $('btnVoiceMjo'); if (b) b.addEventListener('click', function () { try { MPTH.audio.unlock(); } catch (e) {} voiceHeard('묠', true, true); });
    try { if (safeStorage() && safeStorage().getItem('mpth.v1.muted') === '1') { MPTH.audio.setMuted(true); var sb = $('btnSound'); if (sb) sb.textContent = '🔇'; } } catch (e) {}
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
    if (MPTH.renderResetSprites) MPTH.renderResetSprites();
  }
  function loop(ts) {
    if (!running) return;
    var dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    try {
      game.update(dt);
      MPTH.render(ctx, game.G, W, H, dpr);
      drainEvents();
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
    game = new MPTH.Game({ storage: safeStorage(), rng: MPTH.art.mulberry32(((Date.now ? Date.now() : 1) & 0x7fffffff) || 7) });
    resize();
    bindCanvas(); bindButtons(); bindKeyboard(); bindUi();
    root.addEventListener('resize', resize);
    root.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
    document.addEventListener('visibilitychange', function () { lastTs = 0; });
    voice.supported = !!voiceSR();
    syncVoiceBtn();
    setVoicePill(voice.supported ? '🎤 음성 OFF — "스톰"/"묠" 버튼 소환 가능' : '🎤 음성 미지원 — "스톰"/"묠" 버튼으로 소환!', '');
    refreshTitle();
    updateHud();
    running = true;
    root.requestAnimationFrame(loop);
    root.addEventListener('pointerdown', function once() { try { MPTH.audio.unlock(); } catch (e) {} root.removeEventListener('pointerdown', once); });
  }

  var app = {
    get game() { return game; },
    get state() { return game ? game.G : null; },
    start: startGame,
    restart: startGame,
    gesture: function (name, opt, hand) { return game.gesture(name, opt, hand); },
    setHandPos: function (nx, ny) { game.setHandPos(nx, ny); },
    handFrame: function (h) { game.handFrame(h); },
    setARBackdrop: function (v, instant) { game.setARBackdrop(v, instant); },
    setSlot: function (s) { return game.setSlot(s); },
    cycleSlot: function () { return game.cycleSlot(); },
    // v4: 🎤 음성 소환 테스트·연동용
    voice: {
      start: startVoice, stop: stopVoice, toggle: toggleVoice, heard: voiceHeard,
      get on() { return voice.on; }, get supported() { return voice.supported; }, get last() { return voice.lastRaw; },
      get lastKind() { return voice.lastKind; }
    },
    copyShareText: copyShareText,
    lastShareText: '',
    lastCopyOk: false,
    toast: toast,
    showOver: showOver,
    ui: { updateHud: updateHud, refreshTitle: refreshTitle, openHelp: openHelp, closeHelp: closeHelp, startGame: startGame }
  };
  MPTH.app = app;

  if (typeof document !== 'undefined' && document.getElementById) {
    if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
