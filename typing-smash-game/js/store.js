/* ============================================================
   타자 스매시: 번개 키보드 — 기록 저장 (localStorage typingSmash.v1.*)
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};
  const P = 'typingSmash.v1.';

  const KEYS = {
    prefix: P,
    cpm: function (lang) { return P + 'bestCpm.' + lang; },
    score: function (mode, lang) { return P + 'bestScore.' + mode + '.' + lang; },
    settings: P + 'settings',
    games: P + 'games'
  };

  const DEFAULTS = { lang: 'ko', level: 'word', sound: true };
  const LANGS = ['ko', 'en'];
  const LEVELS = ['word', 'short', 'long'];

  function sanitizeSettings(s) {
    const out = { lang: DEFAULTS.lang, level: DEFAULTS.level, sound: DEFAULTS.sound };
    if (!s || typeof s !== 'object') return out;
    if (LANGS.indexOf(s.lang) >= 0) out.lang = s.lang;
    if (LEVELS.indexOf(s.level) >= 0) out.level = s.level;
    if (typeof s.sound === 'boolean') out.sound = s.sound;
    return out;
  }

  class Store {
    constructor(storage) {
      this.storage = storage || null;
    }
    _get(k) {
      try { return this.storage ? this.storage.getItem(k) : null; } catch (e) { return null; }
    }
    _set(k, v) {
      try { if (this.storage) { this.storage.setItem(k, String(v)); return true; } } catch (e) { }
      return false;
    }
    _int(k) {
      const v = parseInt(this._get(k), 10);
      return isFinite(v) && v > 0 ? v : 0;
    }
    getBestCpm(lang) { return this._int(KEYS.cpm(lang)); }
    getBestScore(mode, lang) { return this._int(KEYS.score(mode, lang)); }
    getGames() { return this._int(KEYS.games); }

    getSettings() {
      const raw = this._get(KEYS.settings);
      if (!raw) return sanitizeSettings(null);
      try { return sanitizeSettings(JSON.parse(raw)); } catch (e) { return sanitizeSettings(null); }
    }
    saveSettings(s) {
      const clean = sanitizeSettings(s);
      this._set(KEYS.settings, JSON.stringify(clean));
      return clean;
    }

    /** 게임 결과를 기록에 반영하고 어떤 기록이 새로 깨졌는지 알려 준다 */
    submitResult(res) {
      const prevBestCpm = this.getBestCpm(res.lang);
      const prevBestScore = this.getBestScore(res.mode, res.lang);
      const newBestCpm = res.cpm > prevBestCpm;
      const newBestScore = res.score > prevBestScore;
      if (newBestCpm) this._set(KEYS.cpm(res.lang), Math.round(res.cpm));
      if (newBestScore) this._set(KEYS.score(res.mode, res.lang), Math.round(res.score));
      this._set(KEYS.games, this.getGames() + 1);
      return {
        newBestCpm: newBestCpm,
        newBestScore: newBestScore,
        prevBestCpm: prevBestCpm,
        prevBestScore: prevBestScore,
        bestCpm: Math.max(prevBestCpm, Math.round(res.cpm)),
        bestScore: Math.max(prevBestScore, Math.round(res.score))
      };
    }
  }

  TS.Store = Store;
  TS.KEYS = KEYS;
  TS.SETTINGS_DEFAULTS = DEFAULTS;
})(typeof window !== 'undefined' ? window : globalThis);
