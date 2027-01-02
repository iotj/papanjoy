/* ============================================================
   타자 스매시: 번개 키보드 — 핵심 게임 로직 (DOM·Canvas 무관)
   운석 방어(스매시) · 60초 타수 레이스 · 한글 자모 단위 접두 매칭
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};

  const C = TS.data.CONFIG;
  const LV = TS.data.LEVEL_CFG;

  // ── 한글 자모 분해 (조합 중인 '공ㄹ'도 '공룡'의 접두로 인정) ─────
  const CHO_BASE = 0x1100, JUNG_BASE = 0x1161, JONG_BASE = 0x11A7;
  const COMPAT = {};
  (function buildCompat() {
    const cho = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
    for (let i = 0; i < cho.length; i++) COMPAT[cho.charCodeAt(i)] = CHO_BASE + i;
    const jung = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
    for (let i = 0; i < jung.length; i++) COMPAT[jung.charCodeAt(i)] = JUNG_BASE + i;
  })();

  function norm(s) { return String(s == null ? '' : s).normalize('NFC'); }
  function lower(s) { return s.toLowerCase(); }

  function toUnits(str) {
    const out = [];
    const s = norm(str);
    for (const ch of s) {
      const c = ch.codePointAt(0);
      if (c >= 0xAC00 && c <= 0xD7A3) {
        const off = c - 0xAC00;
        out.push(CHO_BASE + Math.floor(off / 588));
        out.push(JUNG_BASE + Math.floor((off % 588) / 28));
        const jong = off % 28;
        if (jong) out.push(JONG_BASE + jong);
      } else if (c >= 0x1100 && c <= 0x11FF) {
        out.push(c);
      } else if (c >= 0x3131 && c <= 0x318E) {
        out.push(COMPAT[c] !== undefined ? COMPAT[c] : c);
      } else if (c >= 65 && c <= 90) {
        out.push(c + 32); // 영문 대소문자 무시
      } else {
        out.push(c);
      }
    }
    return out;
  }

  /** typed 가 target 의 접두인가 (자모 단위 · 영문 대소문자 무시) */
  function isPrefix(target, typed) {
    const t = toUnits(target), v = toUnits(typed);
    if (v.length > t.length) return false;
    for (let i = 0; i < v.length; i++) if (v[i] !== t[i]) return false;
    return true;
  }

  /** 두 문자열이 같은가 (NFC · 영문 대소문자 무시) */
  function sameText(a, b) {
    return lower(norm(a)) === lower(norm(b));
  }

  /** target 과 typed 가 앞에서부터 몇 글자까지 똑같은지 (완성된 글자 수) */
  function commonChars(target, typed) {
    const t = norm(target), v = norm(typed);
    const tt = lower(t), vv = lower(v);
    let i = 0;
    while (i < tt.length && i < vv.length && tt[i] === vv[i]) i++;
    return i;
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ── 문제 덱 (한 바퀴 다 쓰면 다시 섞어서, 직전 문제는 바로 안 나옴) ──
  class Deck {
    constructor(items, rng) {
      this.items = items.slice();
      this.rng = rng || Math.random;
      this.pool = [];
      this.last = null;
    }
    refill() {
      const p = shuffle(this.items.slice(), this.rng);
      if (p.length > 1 && p[p.length - 1] === this.last) {
        const t = p[p.length - 1]; p[p.length - 1] = p[0]; p[0] = t;
      }
      this.pool = p;
    }
    next(conflict) {
      if (!this.pool.length) this.refill();
      let idx = -1;
      if (conflict) {
        for (let i = this.pool.length - 1; i >= 0; i--) {
          if (!conflict(this.pool[i])) { idx = i; break; }
        }
      }
      if (idx < 0) idx = this.pool.length - 1;
      const item = this.pool.splice(idx, 1)[0];
      this.last = item;
      return item;
    }
  }

  class Engine {
    constructor(opts) {
      opts = opts || {};
      this.rng = opts.rng || Math.random;
      this.store = opts.store || null;
      this.onEvent = null;
      this._events = [];
      this.state = 'idle';
      this.mode = 'smash';
      this.lang = 'ko';
      this.level = 'word';
      this.reset();
    }

    reset() {
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.comboMult = 1;
      this.elapsed = 0;
      this.duration = C.raceDuration;
      this.timeLeft = C.raceDuration;
      this.shield = C.smashShield;
      this.wave = 1;
      this.smashed = 0;
      this.completed = 0;
      this.completedChars = 0;
      this.correctKeys = 0;
      this.errorKeys = 0;
      this.meteors = [];
      this.input = '';
      this.lockedId = null;
      this.valid = true;
      this.target = '';
      this.deck = null;
      this.nextId = 1;
      this.spawnTimer = 0.5;
      this.result = null;
      this.finalCpm = 0;
      this.reason = null;
    }

    emit(type, data) {
      const e = Object.assign({ type: type }, data || {});
      this._events.push(e);
      if (this.onEvent) { try { this.onEvent(e); } catch (err) { } }
      return e;
    }
    drainEvents() { return this._events.splice(0, this._events.length); }

    // ── 시작 ─────────────────────────────────────────────
    start(opts) {
      opts = opts || {};
      this.mode = opts.mode === 'race' ? 'race' : 'smash';
      this.lang = opts.lang === 'en' ? 'en' : 'ko';
      this.level = (opts.level === 'short' || opts.level === 'long') ? opts.level : 'word';
      this.reset();
      if (this.mode === 'race') {
        this.duration = (opts.duration > 0) ? opts.duration : C.raceDuration;
        this.timeLeft = this.duration;
      }
      const bank = TS.data.WORDS[this.lang][this.level];
      this.deck = new Deck(bank, this.rng);
      this.state = 'playing';
      this.emit('start', { mode: this.mode, lang: this.lang, level: this.level });
      if (this.mode === 'race') {
        this.target = this.deck.next(null);
        this.emit('target', { text: this.target });
      }
      return this;
    }

    pause() {
      if (this.state !== 'playing') return false;
      this.state = 'paused';
      this.emit('pause');
      return true;
    }
    resume() {
      if (this.state !== 'paused') return false;
      this.state = 'playing';
      this.emit('resume');
      return true;
    }
    abort() {
      if (this.state === 'playing' || this.state === 'paused') {
        this.state = 'idle';
        this.emit('abort');
      }
    }

    // ── 파생 값 ──────────────────────────────────────────
    maxActive() {
      const base = LV[this.level].maxActive;
      return Math.min(C.maxActiveMax, base + Math.floor((this.wave - 1) / 2));
    }
    spawnInterval() {
      const raw = Math.max(C.spawnMin, (C.spawnBase - (this.wave - 1) * C.spawnWaveStep) * LV[this.level].spawnMult);
      return raw;
    }
    comboMultiplier(combo) {
      const c = combo == null ? this.combo : combo;
      return 1 + Math.min(Math.max(0, c - 1), C.comboMaxSteps) * C.comboStep;
    }
    accuracy() {
      const total = this.correctKeys + this.errorKeys;
      return total > 0 ? Math.round((this.correctKeys / total) * 100) : 100;
    }
    cpm() {
      if (this.state === 'over') return this.finalCpm;
      if (this.elapsed <= 0.25) return 0;
      return this.computeCpm();
    }
    computeCpm() {
      if (this.mode === 'race') {
        // 초반 8초는 분모를 8초로 두어 순간적으로 치솟는 값을 부드럽게 보여 준다 (60초 종료 시에는 정확한 평균)
        const sec = Math.max(this.elapsed, 8);
        return Math.round(this.completedChars / (sec / 60));
      }
      if (this.elapsed <= 0.25) return 0;
      const sec = Math.max(this.elapsed, 1.5);
      return Math.round(this.correctKeys / (sec / 60));
    }
    stars() {
      let s = 1;
      if (this.mode === 'race') {
        const th = C.raceStars[this.lang] || C.raceStars.ko;
        const cpm = (this.state === 'over') ? this.finalCpm : this.cpm();
        if (cpm >= th[0]) s++;
        if (cpm >= th[1]) s++;
      } else {
        if (this.smashed >= C.smashStar1) s++;
        if (this.smashed >= C.smashStar2) s++;
      }
      return s;
    }
    lockedMeteor() {
      if (this.lockedId == null) return null;
      for (const m of this.meteors) if (m.id === this.lockedId) return m;
      return null;
    }

    // ── 시간 진행 ────────────────────────────────────────
    tick(dt) {
      if (this.state !== 'playing') return;
      dt = Math.max(0, Math.min(0.25, dt || 0));
      if (dt <= 0) return;
      this.elapsed += dt;

      if (this.mode === 'race') {
        this.timeLeft = Math.max(0, this.duration - this.elapsed);
        if (this.timeLeft <= 0) this.finish('time');
        return;
      }

      // 웨이브 상승
      const nw = 1 + Math.floor(this.elapsed / C.waveSeconds);
      if (nw > this.wave) {
        this.wave = nw;
        this.emit('wave', { wave: this.wave });
      }

      // 운석 생성
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        if (this.meteors.length < this.maxActive()) {
          this.spawnMeteor();
          this.spawnTimer = this.spawnInterval();
        } else {
          this.spawnTimer = 0.25; // 자리 나면 바로
        }
      }

      // 운석 이동
      let hit = null;
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.t += dt;
        m.y = m.t / m.travel;
        m.x = Math.max(0.04, Math.min(0.96, m.x0 + Math.sin(m.t * m.swayFreq + m.swayPhase) * m.sway));
        m.rot += dt * m.spin;
        if (m.y >= 1) {
          this.meteors.splice(i, 1);
          hit = hit || [];
          hit.push(m);
        }
      }
      if (hit) {
        for (const m of hit) {
          this.shield = Math.max(0, this.shield - C.shieldHit);
          this.combo = 0;
          this.comboMult = 1;
          this.emit('shieldHit', { id: m.id, text: m.text, shield: this.shield, x: m.x });
        }
        this._updateMatch();
        if (this.shield <= 0) { this.finish('shield'); return; }
      }
    }

    spawnMeteor() {
      const active = this.meteors.map(m => m.text).map(lower);
      const text = this.deck.next(function (w) {
        const lw = lower(w);
        return active.some(function (a) { return a.indexOf(lw) === 0 || lw.indexOf(a) === 0; });
      });
      const lv = LV[this.level];
      const chars = text.length;
      let travel = lv.travelBase + chars * lv.travelPerChar;
      const waveUp = Math.min(C.maxWaveSpeedUp, (this.wave - 1) * C.waveSpeedStep);
      travel = Math.max(lv.minTravel, travel / (1 + waveUp));

      const sentence = this.level !== 'word';
      // 기존 운석과 가로로 겹치지 않게 x 선택
      let x0 = 0.5, bestX = x0, bestGap = -1;
      for (let tries = 0; tries < 10; tries++) {
        const cand = sentence
          ? 0.3 + this.rng() * 0.4
          : 0.12 + this.rng() * 0.76;
        let gap = 1;
        for (const m of this.meteors) gap = Math.min(gap, Math.abs(m.x0 - cand));
        if (gap > bestGap) { bestGap = gap; bestX = cand; }
        if (gap >= (sentence ? 0.3 : 0.2)) { x0 = cand; break; }
        x0 = bestX;
      }
      const m = {
        id: this.nextId++,
        text: text,
        chars: chars,
        sentence: sentence,
        t: 0,
        y: 0,
        travel: travel,
        x0: x0,
        x: x0,
        sway: sentence ? 0.012 + this.rng() * 0.012 : 0.018 + this.rng() * 0.022,
        swayFreq: 1.1 + this.rng() * 1.2,
        swayPhase: this.rng() * Math.PI * 2,
        spin: (this.rng() - 0.5) * 0.7,
        rot: this.rng() * Math.PI * 2
      };
      this.meteors.push(m);
      this.emit('spawn', { id: m.id, text: m.text, x: m.x, y: 0, travel: m.travel, sentence: m.sentence });
      return m;
    }

    // ── 입력 매칭 ────────────────────────────────────────
    _isValidValue(val) {
      if (val === '') return true;
      if (this.mode === 'race') return isPrefix(this.target, val);
      for (const m of this.meteors) if (isPrefix(m.text, val)) return true;
      return false;
    }

    _updateMatch() {
      const prev = this.lockedId;
      if (this.mode === 'race') {
        this.valid = isPrefix(this.target, this.input);
        return;
      }
      if (this.input === '') {
        this.lockedId = null; this.valid = true;
        if (prev !== null) this.emit('lock', { id: null });
        return;
      }
      let locked = null;
      if (this.lockedId != null) {
        for (const m of this.meteors) if (m.id === this.lockedId) { locked = m; break; }
        if (locked && !isPrefix(locked.text, this.input)) locked = null;
      }
      if (!locked) {
        for (const m of this.meteors) {
          if (isPrefix(m.text, this.input) && (!locked || m.y > locked.y)) locked = m;
        }
      }
      this.lockedId = locked ? locked.id : null;
      this.valid = !!locked;
      if (locked && prev !== locked.id) this.emit('lock', { id: locked.id });
      if (!locked && prev !== null) this.emit('lock', { id: null });
    }

    setInput(raw) {
      const val = norm(raw);
      if (val === this.input) return;
      if (this.state !== 'playing') return;

      const prev = this.input;
      const wasValid = this.valid;
      const delta = val.length - prev.length;

      this.input = val;
      this._updateMatch();
      const nowValid = this.valid;

      if (nowValid) {
        if (delta > 0) this.correctKeys += delta;
      } else {
        if (delta > 0) this.errorKeys += delta;
        else if (delta === 0) this.errorKeys += 1;
        else if (wasValid) this.errorKeys += 1;
      }

      if (nowValid && delta > 0) this.emit('key', { correct: true });
      if (!nowValid) {
        // 잘못된 글자: 되돌리기(백스페이스)로 줄어든 경우는 조용히
        if (delta > 0 || delta === 0 || wasValid) this.emit('error', { input: val });
        return;
      }

      // 정확히 맞으면 처리
      if (this.mode === 'race') {
        if (sameText(this.target, val)) this.completeTarget();
      } else if (this.level === 'word') {
        this._tryAutoSmash();
      }
    }

    _tryAutoSmash() {
      let pick = null;
      for (const m of this.meteors) {
        if (!sameText(m.text, this.input)) continue;
        if (!pick || m.id === this.lockedId || (pick.id !== this.lockedId && m.y > pick.y)) pick = m;
      }
      if (!pick) return false;
      this.smashMeteor(pick);
      return true;
    }

    submit() {
      if (this.state !== 'playing') return false;
      if (this.mode === 'smash') {
        if (this.input === '') return false;
        let pick = null;
        for (const m of this.meteors) {
          if (!sameText(m.text, this.input)) continue;
          if (!pick || m.id === this.lockedId || (pick.id !== this.lockedId && m.y > pick.y)) pick = m;
        }
        if (pick) { this.smashMeteor(pick); return true; }
        this.emit('error', { input: this.input, submit: true });
        return false;
      }
      if (sameText(this.target, this.input)) { this.completeTarget(); return true; }
      if (this.input !== '') this.emit('error', { input: this.input, submit: true });
      return false;
    }

    smashMeteor(m) {
      const idx = this.meteors.indexOf(m);
      if (idx < 0) return false;
      this.meteors.splice(idx, 1);
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = this.comboMultiplier(this.combo);
      this.comboMult = mult;
      const len = m.text.replace(/\s+/g, '').length;
      const altitude = 1 + (1 - Math.max(0, Math.min(1, m.t / m.travel))) * 0.5;
      const points = Math.round((8 + len * 6) * mult * altitude);
      this.score += points;
      this.smashed += 1;
      this.input = '';
      this.lockedId = null;
      this.valid = true;
      this.emit('smash', {
        id: m.id, text: m.text, x: m.x, y: Math.min(1, m.y), points: points,
        combo: this.combo, mult: mult, altitude: altitude
      });
      if (this.combo > 1 && this.combo % 5 === 0) this.emit('comboMilestone', { combo: this.combo });
      return true;
    }

    completeTarget() {
      const text = this.target;
      const len = text.length;
      this.completed += 1;
      this.completedChars += len;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      const mult = this.comboMultiplier(this.combo);
      this.comboMult = mult;
      const points = Math.round((8 + text.replace(/\s+/g, '').length * 6) * mult);
      this.score += points;
      this.input = '';
      this.valid = true;
      this.emit('complete', { text: text, points: points, combo: this.combo, mult: mult, index: this.completed });
      if (this.combo > 1 && this.combo % 5 === 0) this.emit('comboMilestone', { combo: this.combo });
      this.target = this.deck.next(null);
      this.emit('target', { text: this.target });
    }

    // ── 종료 ─────────────────────────────────────────────
    finish(reason) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.reason = reason;
      if (this.mode === 'race') this.timeLeft = Math.max(0, this.duration - this.elapsed);
      this.finalCpm = this.computeCpm();
      const res = {
        mode: this.mode,
        lang: this.lang,
        level: this.level,
        reason: reason,
        score: Math.round(this.score),
        cpm: this.finalCpm,
        accuracy: this.accuracy(),
        completed: this.mode === 'race' ? this.completed : this.smashed,
        smashed: this.smashed,
        completedRace: this.completed,
        maxCombo: this.maxCombo,
        stars: this.stars(),
        wave: this.wave,
        elapsed: Math.round(this.elapsed * 10) / 10,
        duration: this.duration
      };
      if (this.store) {
        try {
          const saved = this.store.submitResult(res);
          res.newBestCpm = saved.newBestCpm;
          res.newBestScore = saved.newBestScore;
          res.prevBestCpm = saved.prevBestCpm;
          res.prevBestScore = saved.prevBestScore;
          res.bestCpm = saved.bestCpm;
          res.bestScore = saved.bestScore;
        } catch (e) { }
      }
      this.result = res;
      this.emit('over', { result: res, reason: reason });
    }
  }

  TS.util = { toUnits, isPrefix, sameText, commonChars, shuffle, norm };
  TS.Deck = Deck;
  TS.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
