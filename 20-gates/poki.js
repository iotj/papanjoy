/* =========================================================
   Poki SDK adapter — safe fallback when the SDK is blocked or unavailable
   (ad blockers, offline preview, Pickle app / Capacitor WebView).
   Official Poki SDK guide: developers.poki.com (guide › sdk-html5)
   - init() calls back exactly once whether PokiSDK is missing, fails, or hangs.
   - gameplayStart() / gameplayStop() are idempotent (never fire twice in a row).
   - commercialBreak() resolves immediately when the SDK is not usable.
   - No SDK event can fire while a commercial break is in progress.
   - All page input is swallowed while an ad plays.
   - Space / arrow keys never scroll the parent page; wheel is swallowed.
   ========================================================= */
(function () {
  'use strict';
  var listeners = { start: [], end: [] };
  var st = { inited: false, usable: false, loadDone: false, playing: false, inAd: false };

  function call(name, arg) {
    if (!st.usable) return undefined;
    var s = window.PokiSDK;
    if (!s || typeof s[name] !== 'function') return undefined;
    try { return arg === undefined ? s[name]() : s[name](arg); } catch (e) { return undefined; }
  }

  var P = {
    get playing() { return st.playing; },
    get inAd() { return st.inAd; },
    get ready() { return st.inited; },

    onAdStart: function (fn) { if (typeof fn === 'function') listeners.start.push(fn); },
    onAdEnd: function (fn) { if (typeof fn === 'function') listeners.end.push(fn); },

    /* Call once at boot. cb runs exactly once, even when PokiSDK is blocked or never answers. */
    init: function (cb) {
      var done = false;
      function finish(ok) {
        if (done) return;
        done = true;
        st.inited = true;
        st.usable = !!ok;
        try { cb(); } catch (e) {}
      }
      var s = window.PokiSDK;
      if (!s || typeof s.init !== 'function') { finish(false); return; }
      var timer = setTimeout(function () { finish(false); }, 4000);
      try {
        var p = s.init();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            clearTimeout(timer);
            /* nudge the mobile Poki pill down so it never sits on top of the top-right HUD buttons */
            try { if (typeof s.movePill === 'function') s.movePill(0, 96); } catch (e) {}
            finish(true);
          })
           .catch(function () { clearTimeout(timer); finish(false); });
        } else { clearTimeout(timer); finish(true); }
      } catch (e) { clearTimeout(timer); finish(false); }
    },

    /* Call once when loading has finished and the game is playable. */
    loadingFinished: function () {
      if (st.loadDone) return;
      st.loadDone = true;
      call('gameLoadingFinished');
    },

    gameplayStart: function () {
      if (!st.inited || st.inAd || st.playing) return;
      st.playing = true;
      call('gameplayStart');
    },
    gameplayStop: function () {
      if (!st.playing) return;
      st.playing = false;
      if (st.inAd) return;
      call('gameplayStop');
    },

    /* Natural break. Resolves after the break (immediately when the SDK is missing / blocked). */
    commercialBreak: function () {
      if (st.inAd) return Promise.resolve(false);
      if (!st.usable) return Promise.resolve(false);
      st.inAd = true;
      var ended = false;
      function fireStart() {
        for (var i = 0; i < listeners.start.length; i++) { try { listeners.start[i](); } catch (e) {} }
      }
      function fireEnd(shown) {
        if (ended) return !!shown;
        ended = true;
        st.inAd = false;
        for (var i = 0; i < listeners.end.length; i++) { try { listeners.end[i](shown); } catch (e) {} }
        return !!shown;
      }
      try {
        var p = window.PokiSDK.commercialBreak(function () { fireStart(); });
        if (!p || typeof p.then !== 'function') return Promise.resolve(fireEnd(false));
        return p.then(function (r) { return fireEnd(r); }, function () { return fireEnd(false); });
      } catch (e) { return Promise.resolve(fireEnd(false)); }
    }
  };

  /* Swallow every input while an ad plays (capture phase reaches this listener first). */
  ['pointerdown', 'pointerup', 'click', 'dblclick', 'keydown', 'keyup', 'wheel', 'touchstart', 'touchend', 'contextmenu'].forEach(function (t) {
    window.addEventListener(t, function (e) {
      if (st.inAd) { e.stopPropagation(); e.preventDefault(); }
    }, true);
  });

  /* Poki requirement: stop Space / arrow keys from scrolling the parent page, swallow wheel. */
  window.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    var k = ev.key;
    if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ' || k === 'Spacebar') ev.preventDefault();
  });
  window.addEventListener('wheel', function (ev) {
    /* Inside an in-game scroll panel the wheel may scroll that panel (overscroll-behavior:none stops chaining). */
    var t = ev.target;
    while (t && t !== document.body && t !== document.documentElement) {
      if (t.nodeType === 1) {
        var cs = window.getComputedStyle ? window.getComputedStyle(t) : null;
        if (cs && /(auto|scroll)/.test(cs.overflowY + ' ' + cs.overflowX) && (t.scrollHeight > t.clientHeight + 1 || t.scrollWidth > t.clientWidth + 1)) return;
      }
      t = t.parentNode;
    }
    ev.preventDefault();
  }, { passive: false });

  window.PokiAdapter = P;
})();
