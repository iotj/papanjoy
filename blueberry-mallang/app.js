/* 앱 코어 — 캔버스, 입력, 상단바/하단바, 게임 바(다시하기·그만하기), 개수 칩, 힌트, 스냅샷, 언어 */
(function () {
  'use strict';
  var BB = window.BB = window.BB || {};
  BB.stations = BB.stations || {};
  var cv, ctx, wrap, W = 0, H = 0, dpr = 1;
  var pointers = new Map();
  var cur = null, curKey = '';
  var lastT = 0;
  var lang = 'ko';
  var homeOn = false;
  var lastCountTxt = null;
  var ORDER = ['peel', 'squish', 'pop', 'basket', 'wash', 'stack', 'dessert'];
  var NAMES = {
    peel: { ko: '껍질 까기', en: 'Peeling' },
    squish: { ko: '말랑이 꾹꾹이', en: 'Squish' },
    pop: { ko: '톡톡 터트리기', en: 'Pop' },
    basket: { ko: '바구니에 쏙', en: 'Basket' },
    wash: { ko: '블루베리 씻기', en: 'Wash' },
    stack: { ko: '블루베리 쌓기', en: 'Stack' },
    dessert: { ko: '디저트 공방', en: 'Dessert' }
  };
  var SHORT = {
    peel: { ko: '껍질 까기', en: 'Peel' },
    squish: { ko: '말랑이', en: 'Squish' },
    pop: { ko: '톡톡', en: 'Pop' },
    basket: { ko: '바구니', en: 'Basket' },
    wash: { ko: '씻기', en: 'Wash' },
    stack: { ko: '쌓기', en: 'Stack' },
    dessert: { ko: '디저트', en: 'Dessert' }
  };
  var HINTS = {
    peel: { ko: '톡톡 눌러 껍질을 벗겨요', en: 'Tap to peel the skin off' },
    squish: { ko: '꾹 누르고 옆으로 늘려 봐요', en: 'Press and stretch it sideways' },
    pop: { ko: '방울을 톡톡 터트려요', en: 'Tap the bubbles to pop them' },
    basket: { ko: '바구니를 움직여 베리를 받아요', en: 'Move the basket to catch the berries' },
    wash: { ko: '문질러 거품을 내며 씻어요', en: 'Rub to make foam and wash them' },
    stack: { ko: '톡 눌러 베리를 쌓아 올려요', en: 'Tap to stack the berries up' },
    dessert: { ko: '재료를 골라 접시 위에 꾸며요', en: 'Pick toppings and decorate the plate' }
  };

  BB.register = function (key, st) { BB.stations[key] = st; };
  BB.NAMES = NAMES;
  BB.HINTS = HINTS;

  /* 파스텔 크림 배경 */
  BB.paintBg = function (c) {
    var g = c.createRadialGradient(W * 0.5, H * 0.40, Math.min(W, H) * 0.08, W * 0.5, H * 0.54, Math.max(W, H) * 0.82);
    g.addColorStop(0, '#FFFDFA');
    g.addColorStop(0.52, '#FFF9F2');
    g.addColorStop(1, '#F9EDE2');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  };

  function resize() {
    if (!wrap) return;
    var r = wrap.getBoundingClientRect();
    var nw = Math.max(200, r.width), nh = Math.max(200, r.height);
    var nd = Math.min(window.devicePixelRatio || 1, 2.25);
    W = nw; H = nh; dpr = nd;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    BB.W = W; BB.H = H; BB.dpr = dpr; BB.cx = W / 2;
    BB.fieldW = Math.min(W - 28, 860);
    BB.left = W / 2 - BB.fieldW / 2;
    BB.right = W / 2 + BB.fieldW / 2;
    for (var k in BB.stations) {
      if (Object.prototype.hasOwnProperty.call(BB.stations, k)) {
        var st = BB.stations[k];
        if (st._inited && st.layout) st.layout();
      }
    }
  }
  BB.resize = resize;

  function evPos(e) {
    var r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    if (homeOn) return;
    if (e.cancelable) e.preventDefault();
    if (BB.audio) BB.audio.unlock();
    var q = evPos(e);
    var p = { id: e.pointerId, x: q.x, y: q.y, px: q.x, py: q.y, dx: 0, dy: 0, down: true, type: e.pointerType || 'mouse', move: 0 };
    pointers.set(e.pointerId, p);
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    if (cur && cur.down) cur.down(p);
  }

  function onMove(e) {
    if (homeOn) return;
    var q = evPos(e);
    var p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse') {
        p = { id: e.pointerId, x: q.x, y: q.y, px: q.x, py: q.y, dx: 0, dy: 0, down: false, type: 'mouse', move: 0 };
        pointers.set(e.pointerId, p);
      } else {
        return;
      }
    }
    p.px = p.x; p.py = p.y;
    p.x = q.x; p.y = q.y;
    p.dx = p.x - p.px; p.dy = p.y - p.py;
    p.move += Math.sqrt(p.dx * p.dx + p.dy * p.dy);
    if (cur && cur.move) cur.move(p, p.dx, p.dy);
  }

  function onUp(e) {
    var p = pointers.get(e.pointerId);
    if (!p) return;
    var q = evPos(e);
    p.px = p.x; p.py = p.y;
    p.x = q.x; p.y = q.y;
    p.dx = p.x - p.px; p.dy = p.y - p.py;
    if (p.down) {
      p.down = false;
      if (!homeOn && cur && cur.up) cur.up(p);
    }
    if (p.type !== 'mouse') pointers.delete(e.pointerId);
  }

  /* ── 화면 구성(게임 바 · 힌트 · 개수 칩 · 홈) ─────── */
  function updateCount() {
    var chip = document.getElementById('countChip');
    if (!chip) return;
    var txt = '';
    if (!homeOn && cur && cur.count) {
      var v = cur.count();
      if (v != null) txt = String(v);
    }
    if (txt === lastCountTxt) return;
    lastCountTxt = txt;
    if (!txt) {
      chip.classList.add('hidden');
      chip.textContent = '';
    } else {
      chip.textContent = txt;
      chip.classList.remove('hidden');
    }
  }

  function syncChrome() {
    var key = homeOn ? '' : curKey;
    var home = document.getElementById('home');
    if (home) home.classList.toggle('hidden', !homeOn);
    var gb = document.getElementById('gameBar');
    if (gb) gb.classList.toggle('hidden', !key);
    var gn = document.getElementById('gameName');
    if (gn) gn.textContent = key ? (SHORT[key] ? SHORT[key][lang] : NAMES[key][lang]) : '';
    var hint = document.getElementById('hint');
    if (hint) {
      hint.classList.toggle('hidden', !key);
      if (key) hint.textContent = HINTS[key][lang];
      hint.classList.toggle('tray-up', key === 'dessert');
    }
    var tray = document.getElementById('tray');
    if (tray) tray.classList.toggle('hidden', key !== 'dessert');
    if (BB.syncSyrupPal) BB.syncSyrupPal();
    lastCountTxt = null;
    updateCount();
  }

  /* ── 스테이션 전환 ───────────────────────────────── */
  function setStation(key, silent) {
    var st = BB.stations[key];
    if (!st) return;
    var swEl = document.getElementById('stackWin');
    if (swEl) swEl.classList.add('hidden');
    var wwEl = document.getElementById('washWin');
    if (wwEl) wwEl.classList.add('hidden');
    cur = st;
    curKey = key;
    BB.curKey = key;
    homeOn = false;
    if (!st._inited) {
      st._inited = true;
      if (st.reset) st.reset();
    }
    if (st.enter) st.enter();
    var btns = document.querySelectorAll('.stbtn[data-st]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('active', btns[i].getAttribute('data-st') === key);
    }
    try { sessionStorage.setItem('bb.station', key); } catch (e) {}
    if (!silent && BB.audio) BB.audio.click();
    syncChrome();
  }
  BB.setStation = setStation;

  /* 다시하기 — 지금 게임만 처음 상태로 */
  function retryStation() {
    if (homeOn) return;
    if (BB.audio) { BB.audio.unlock(); BB.audio.click(); }
    if (cur && cur.reset) cur.reset();
    lastCountTxt = null;
    updateCount();
  }

  /* 그만하기 — 게임을 멈추고 리셋한 뒤 처음(고르기) 화면으로 */
  function goHome() {
    if (BB.audio) { BB.audio.unlock(); BB.audio.click(); }
    if (cur && cur.reset) cur.reset();
    homeOn = true;
    BB.curKey = null;
    pointers.clear();
    var btns = document.querySelectorAll('.stbtn[data-st]');
    for (var i = 0; i < btns.length; i++) btns[i].classList.remove('active');
    syncChrome();
  }
  BB.retryStation = retryStation;
  BB.goHome = goHome;

  /* 랜덤 — 7개 중 하나를 골라 바로 시작 */
  function playRandom() {
    if (BB.audio) BB.audio.unlock();
    var pool = [];
    for (var i = 0; i < ORDER.length; i++) {
      if (BB.stations[ORDER[i]]) pool.push(ORDER[i]);
    }
    if (!pool.length) return;
    setStation(pool[Math.floor(Math.random() * pool.length)]);
  }
  BB.playRandom = playRandom;

  /* ── 언어 ────────────────────────────────────────── */
  function applyLang() {
    var ko = lang === 'ko';
    var els = document.querySelectorAll('[data-ko]');
    for (var i = 0; i < els.length; i++) els[i].textContent = ko ? els[i].getAttribute('data-ko') : els[i].getAttribute('data-en');
    els = document.querySelectorAll('[data-ko-aria]');
    for (i = 0; i < els.length; i++) els[i].setAttribute('aria-label', ko ? els[i].getAttribute('data-ko-aria') : els[i].getAttribute('data-en-aria'));
    document.documentElement.setAttribute('lang', ko ? 'ko' : 'en');
    var lb = document.getElementById('btnLang');
    if (lb) {
      lb.textContent = ko ? 'EN' : '한글';
      lb.setAttribute('aria-label', ko ? 'Switch to English' : '한국어로 전환');
    }
    BB.lang = lang;
    syncChrome();
  }
  function setLang(l) {
    lang = l === 'en' ? 'en' : 'ko';
    try { localStorage.setItem('bb.lang', lang); } catch (e) {}
    applyLang();
  }

  /* ── 소리 UI ─────────────────────────────────────── */
  function syncSound() {
    if (!BB.audio) return;
    var vb = document.getElementById('btnVol');
    var mb = document.getElementById('btnMute');
    if (vb) vb.setAttribute('data-level', String(BB.audio.getLevel()));
    if (mb) {
      var muted = BB.audio.isMuted();
      mb.classList.toggle('muted', muted);
      var u = document.getElementById('muteUse');
      if (u) u.setAttribute('href', muted ? '#ic-mute' : '#ic-speaker');
    }
  }

  /* ── 스냅샷 ──────────────────────────────────────── */
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function takeSnapshot() {
    if (homeOn || !cur || !cv) return;
    if (BB.audio) BB.audio.shutter();
    var sw = cv.width, sh = cv.height;
    var cropX = 0, cropY = Math.round(sh * 0.04), cropW = sw, cropH = Math.round(sh * 0.86);
    var hint = cur.snap ? cur.snap() : null;
    if (hint) {
      var side = Math.round(Math.min(Math.min(sw, sh), hint.side * dpr));
      cropW = side; cropH = side;
      cropX = Math.round(BB.clamp(hint.x * dpr - side / 2, 0, sw - side));
      cropY = Math.round(BB.clamp(hint.y * dpr - side / 2, 0, sh - side));
    }
    var pad = Math.round(Math.min(cropW, cropH) * 0.045 + 16 * dpr);
    var band = Math.round(74 * dpr);
    var out = document.createElement('canvas');
    out.width = cropW + pad * 2;
    out.height = cropH + pad * 2 + band;
    var c = out.getContext('2d');
    c.fillStyle = '#FFFDF8';
    c.fillRect(0, 0, out.width, out.height);
    c.save();
    c.shadowColor = 'rgba(120,96,104,0.20)';
    c.shadowBlur = 14 * dpr;
    c.shadowOffsetY = 4 * dpr;
    c.drawImage(cv, cropX, cropY, cropW, cropH, pad, pad, cropW, cropH);
    c.restore();
    var y0 = cropH + pad + (pad + band) * 0.34;
    var y1 = cropH + pad + (pad + band) * 0.70;
    var nm = NAMES[curKey] ? NAMES[curKey][lang] : '';
    var txt = (lang === 'ko' ? '블루베리 · ' : 'Blueberry · ') + nm;
    c.fillStyle = '#5E4E82';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = Math.round(25 * dpr) + 'px Jua, Pretendard, sans-serif';
    c.fillText(txt, out.width / 2, y0, out.width - pad);
    c.fillStyle = '#AC9CC4';
    c.font = '500 ' + Math.round(15 * dpr) + 'px Pretendard, sans-serif';
    var d = new Date();
    c.fillText(d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()), out.width / 2, y1);
    var url = null;
    try { url = out.toDataURL('image/png'); } catch (e) { url = null; }
    if (!url) return;
    var img = document.getElementById('snapImg');
    var a = document.getElementById('snapSave');
    var cap = document.getElementById('snapCap');
    if (img) img.src = url;
    if (a) {
      a.href = url;
      a.download = 'blueberry-' + curKey + '.png';
    }
    if (cap) cap.textContent = txt;
    var modal = document.getElementById('snapModal');
    if (modal) modal.classList.remove('hidden');
  }
  function closeSnapshot() {
    var modal = document.getElementById('snapModal');
    if (modal) modal.classList.add('hidden');
  }
  BB.takeSnapshot = takeSnapshot;

  /* ── 메인 루프 ───────────────────────────────────── */
  function frame(now) {
    window.requestAnimationFrame(frame);
    if (!lastT) lastT = now;
    var dt = Math.min(0.034, Math.max(0.001, (now - lastT) / 1000));
    lastT = now;
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    BB.paintBg(ctx);
    if (homeOn || !cur) return;
    if (cur.update) cur.update(dt, now / 1000);
    ctx.save();
    if (cur.draw) cur.draw(ctx);
    ctx.restore();
    updateCount();
  }

  BB.boot = function () {
    cv = document.getElementById('stage');
    if (!cv) return;
    ctx = cv.getContext('2d');
    wrap = document.getElementById('stageWrap');
    BB.ctx = ctx;

    try {
      var sl = localStorage.getItem('bb.lang');
      if (sl === 'en' || sl === 'ko') lang = sl;
    } catch (e) {}

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', function (e) {
      var p = pointers.get(e.pointerId);
      if (p && !p.down && p.type === 'mouse') pointers.delete(e.pointerId);
    });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('blur', function () {
      pointers.forEach(function (p) {
        if (p.down) {
          p.down = false;
          if (!homeOn && cur && cur.up) cur.up(p);
        }
      });
      pointers.clear();
    });

    var vb = document.getElementById('btnVol');
    if (vb) vb.addEventListener('click', function () {
      if (BB.audio) { BB.audio.unlock(); BB.audio.cycleVolume(); }
      syncSound();
    });
    var mb = document.getElementById('btnMute');
    if (mb) mb.addEventListener('click', function () {
      if (BB.audio) { BB.audio.unlock(); BB.audio.toggleMute(); }
      syncSound();
    });
    var sb = document.getElementById('btnSnap');
    if (sb) sb.addEventListener('click', function () { if (BB.audio) BB.audio.unlock(); takeSnapshot(); });
    var lb = document.getElementById('btnLang');
    if (lb) lb.addEventListener('click', function () { setLang(lang === 'ko' ? 'en' : 'ko'); if (BB.audio) BB.audio.click(); });
    var sc = document.getElementById('snapClose');
    if (sc) sc.addEventListener('click', closeSnapshot);
    var sm = document.getElementById('snapModal');
    if (sm) sm.addEventListener('click', function (e) { if (e.target === sm) closeSnapshot(); });

    var stButtons = document.querySelectorAll('.stbtn[data-st]');
    for (var i = 0; i < stButtons.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { setStation(b.getAttribute('data-st')); });
      })(stButtons[i]);
    }
    var hButtons = document.querySelectorAll('.homebtn[data-st]');
    for (i = 0; i < hButtons.length; i++) {
      (function (b) {
        b.addEventListener('click', function () { setStation(b.getAttribute('data-st')); });
      })(hButtons[i]);
    }
    var rb = document.getElementById('btnRetry');
    if (rb) rb.addEventListener('click', retryStation);
    var qb = document.getElementById('btnQuit');
    if (qb) qb.addEventListener('click', goHome);
    var rndb = document.getElementById('btnRandom');
    if (rndb) rndb.addEventListener('click', playRandom);

    if (BB.initTray) BB.initTray();

    var ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(function () { resize(); });
      ro.observe(wrap);
    }
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { window.setTimeout(resize, 120); });

    resize();
    applyLang();
    syncSound();

    var start = 'peel';
    try {
      var ss = sessionStorage.getItem('bb.station');
      if (ss && BB.stations[ss]) start = ss;
    } catch (e) {}
    setStation(start, true);

    window.requestAnimationFrame(frame);
  };
})();
