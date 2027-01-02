/* ============================================================================
   ar-camera.js — 웹 단독(HTTPS) AR 빌드 전용 카메라 + 양손 인식 어댑터 (MPTH v4)
   - 실제 카메라(getUserMedia) 영상을 캔버스 뒤에 깔고, MediaPipe Tasks Vision
     HandLandmarker(0.10.14)로 양손(최대 2손, numHands: 2)의 21개 관절을 실시간 추적해
     화면 위에 뼈대·관절 마커를 그린다.
   - ── 양손 쌍수(DUAL-WIELD) v3 ─────────────────────────────────────────────
       · 오른손(right, physical) → 썬더 해머    · 왼손(left, physical) → 스톰 액스
       · 각 손의 손목[0]→중지MCP[9] 길이(palm)와 손 기울기(tilt)를 게임 엔진에 넘겨
         실제 손에 맞는 무기 크기·각도로 장착된다.
       · 손이 추적되면 그 손의 무기가 자동 장착(held) → 진짜 카메라 AR 에서는
         가짜(카툰) 손을 그리지 않는다. 실제 손만 보인다.
       · 왼손·오른손은 각자 독립적으로 번개 저장(위로) · 발사(내밀기) · 회전 비행(원) ·
         급강하 내려찍기(아래로) 가 동작한다.
   - ── 손 방향(handedness) 판정과 미러 로직 ─────────────────────────────────
       MediaPipe handedness 는 '미러된 셀피 입력'을 가정하고 라벨을 준다.
       detectForVideo(video) 에는 카메라의 미러되지 않은 원본 프레임이 들어가므로
       라벨을 한 번 뒤집어(physicalHandFromLabel) 실제 손을 판정한다 — 전면·후면 공통.
       화면 표시만 전면 카메라(user)일 때 scaleX(-1) 미러 + 손 좌표 x→1-x 미러를 한다.
       그래서 전면 셀피 화면에서는 사용자의 실제 왼손이 화면 왼쪽에 (거울처럼) 보이며
       그 손이 스톰 액스를, 실제 오른손이 화면 오른쪽에서 썬더 해머를 든다.
   - ── 기존 손 제스처 6종 (손마다 독립 상태) ─────────────────────────────────
       🤏 레고손(C자) / ✊ 주먹 / 👉 검지 가리키기·손 확 밀기 / 💨 빠른 스윙 후 펴기 /
       🚀 손을 위로 확 올리기 / ⚡ 공중에서 아래로 내리치기
   - v3 카메라 아키텍처: 후면 비반전 / 전면 scaleX(-1) + 뼈대 반전 일치 ·
     GPU→CPU 자동 폴백 · camBusy 중복 클릭 가드 · playsInline/muted/autoplay ·
     오류 메시지 표시 · #arDock z-index 45 · 시작 화면 📷 AR 카메라로 바로 시작.
   - ── v4 추가: 거울(미러) 기본값 · 카메라 전환 · 거울 토글 ─────────────────────
       · 데스크톱/맥북 웹캠은 getSettings().facingMode 가 비어 있다 → facingMode !== 'environment'
         이면 기본 거울 모드(mirror = true)로 좌우 반전한다. 후면(environment) 카메라만 비반전.
       · 🔄 카메라 전환: 전면(user) ↔ 후면(environment) 스트림을 audio:false 로 다시 열어 교체.
         카메라가 하나뿐인 기기에서는 새 스트림을 정리하고 기존 화면을 그대로 둔 채 짧은 토스트.
       · 🪞 좌우 반전(거울 ON/OFF): 수동 토글 — 표시 좌표·뼈대·손 기울기만 반전하고
         physicalHandFromLabel(왼손=스톰 액스 · 오른손=썬더 해머)은 미러와 무관하게 유지된다.
   - 미니앱(오프라인)에는 이 파일이 포함되지 않는다 (getUserMedia 없음).
   ========================================================================== */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.MPTH) return;
  var MPTH = window.MPTH;
  function app() { return MPTH.app || null; }

  // MediaPipe Tasks Vision (CDN — 첫 로드 시 인터넷 필요)
  var CDN_VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
  var WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
  var MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  var SIDES = ['left', 'right'];

  // 손 21개 관절 연결 (손목 0 → 엄지 1-4, 검지 5-8, 중지 9-12, 약지 13-16, 소지 17-20)
  var HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]
  ];
  var FINGER_COLORS = ['#ffd76a', '#7fe8ff', '#8fe06a', '#ff9ad0', '#b89cff'];
  // 왼손(스톰 액스)은 청록 계열, 오른손(썬더 해머)은 하늘 계열 강조
  var SIDE_ACCENT = { left: '#7bfcf0', right: '#9fe0ff' };
  var FINGER_NAMES = ['엄지', '검지', '중지', '약지', '소지'];

  function fingerOf(i) {
    if (i === 0) return 3;
    if (i <= 4) return 0;
    if (i <= 8) return 1;
    if (i <= 12) return 2;
    if (i <= 16) return 3;
    return 4;
  }

  function newHandState() {
    return {
      has: false, pose: '', lastPose: '', lastGesture: '',
      hist: [],
      lastEv: { lego: -9999, grab: -9999, thrust: -9999, throw: -9999, jump: -9999, slam: -9999 },
      px: 0.5, py: 0.5, palm: 0, tilt: 0
    };
  }

  var S = {
    camOn: false, handsReady: false, stream: null, landmarker: null,
    lastVideoTime: -1, busy: false,
    camBusy: false, handsLoading: false, delegate: '', gpuError: '',
    lastError: null, lastStatus: '',
    lastGesture: '', lastPose: '', hasHand: false, handCount: 0,
    loopStarted: false, mirrored: false, showSkeleton: true, lastLm: null, lastPalm: null,
    // v4: 거울 — 자동값(autoMirror) + 사용자 수동 토글(mirrorOverride: null|true|false) · 현재 facing('user'|'environment'|'')
    autoMirror: true, mirrorOverride: null, facing: '',
    perHand: { left: newHandState(), right: newHandState() },
    lastFrameT: 0
  };

  var el = {};

  function injectStyle() {
    var css = '' +
      // 기본(후면 environment)은 그대로, 전면(user) 카메라일 때만 좌우 반전
      '#arVideo{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;display:none;background:#000;transform:none;}' +
      'body.ar-camera-user #arVideo{transform:scaleX(-1);}' +
      'body.ar-camera-on #arVideo{display:block;}' +
      'html.ar-camera-on,body.ar-camera-on{background:transparent !important;}' +
      'body.ar-camera-on #view{background:transparent !important;z-index:1;}' +
      '#arHandCanvas{position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;display:none;background:transparent;}' +
      'body.ar-camera-on #arHandCanvas{display:block;}' +
      '#arDock{position:fixed;right:10px;top:calc(70px + env(safe-area-inset-top,0px));z-index:45;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;font-family:Pretendard,-apple-system,sans-serif;}' +
      '#arDock[hidden]{display:none !important;}' +
      '#arDock>*{pointer-events:auto;}' +
      '#arCamBtn{min-height:44px;padding:0 14px;border-radius:99px;border:1px solid rgba(150,220,255,.5);background:rgba(8,18,28,.84);color:#eaf6ff;font-weight:700;font-size:13px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.4);}' +
      '#arCamBtn.is-on{background:linear-gradient(180deg,#2f8fb0,#1b5a7a);border-color:#9fe0ff;}' +
      '#arCamBtn[disabled]{opacity:.55;}' +
      '#arSkelBtn{min-height:38px;padding:0 12px;border-radius:99px;border:1px solid rgba(127,232,255,.45);background:rgba(8,18,28,.8);color:#bff2ff;font-weight:700;font-size:12px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}' +
      '#arSkelBtn.is-off{opacity:.55;}' +
      // v4: 🔄 카메라 전환 · 🪞 좌우 반전(거울) 버튼
      '#arFlipBtn,#arMirrorBtn{min-height:44px;padding:0 12px;border-radius:99px;border:1px solid rgba(150,220,255,.45);background:rgba(8,18,28,.82);color:#eaf6ff;font-weight:700;font-size:12px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 12px rgba(0,0,0,.35);}' +
      '#arMirrorBtn.is-on{background:linear-gradient(180deg,#2f8fb0,#1b5a7a);border-color:#9fe0ff;color:#eafcff;}' +
      '#arFlipBtn[disabled],#arMirrorBtn[disabled]{opacity:.55;}' +
      '#arStatus{max-width:168px;padding:4px 9px;border-radius:12px;background:rgba(8,18,28,.78);border:1px solid rgba(150,220,255,.25);color:#c4d8e6;font-size:10px;line-height:1.35;text-align:right;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);}' +
      // 상태 뱃지(bottom 258px) 위에 뜨도록 300px (겹침 없음)
      '#arGesture{position:fixed;left:50%;bottom:calc(300px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:45;padding:7px 16px;border-radius:99px;background:rgba(8,18,28,.86);border:1px solid rgba(130,220,255,.8);color:#d9f4ff;font-weight:800;font-size:15px;opacity:0;transition:opacity .22s;pointer-events:none;white-space:nowrap;font-family:Jua,Pretendard,sans-serif;}' +
      '#arGesture.show{opacity:1;}' +
      '@media (min-width:760px){#arGesture{bottom:calc(252px + env(safe-area-inset-bottom,0px));}}' +
      '#btnStartAR{margin-top:8px;width:100%;min-height:50px;border-radius:18px;font-family:Jua,Pretendard,sans-serif;font-size:17px;color:#eaf7ff;background:linear-gradient(180deg,#2f8fb0,#1b5a7a 60%,#133f57);border:1px solid rgba(150,220,255,.6);box-shadow:0 6px 20px rgba(60,160,220,.34),inset 0 2px 0 rgba(255,255,255,.25);}' +
      '#btnStartAR:active{transform:scale(.97);}' +
      '#btnStartAR[disabled]{opacity:.55;}' +
      // AR 모드에서는 손으로 무기가 정해지므로 오프라인 손 선택 칩을 숨긴다
      'body.ar-camera-on #btnSlot{display:none;}' +
      '';
    var st = document.createElement('style');
    st.id = 'arStyle';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function injectUI() {
    var video = document.createElement('video');
    video.id = 'arVideo';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.setAttribute('autoplay', '');
    video.setAttribute('muted', '');
    video.playsInline = true;
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    document.body.insertBefore(video, document.body.firstChild);
    el.video = video;

    var hc = document.createElement('canvas');
    hc.id = 'arHandCanvas';
    document.body.appendChild(hc);
    el.handCanvas = hc;
    sizeHandCanvas();

    var dock = document.createElement('div');
    dock.id = 'arDock';
    dock.hidden = true;
    dock.innerHTML = '<button id="arCamBtn" type="button" aria-label="카메라 켜기">📷 카메라 AR</button>' +
      '<button id="arFlipBtn" type="button" aria-label="전면/후면 카메라 전환">🔄 카메라 전환</button>' +
      '<button id="arMirrorBtn" type="button" aria-label="좌우 반전(거울 모드) 토글" aria-pressed="true">🪞 좌우 반전 · 거울 ON</button>' +
      '<button id="arSkelBtn" type="button" aria-label="손 뼈대 표시 토글">✋ 손 뼈대 ON</button>' +
      '<div id="arStatus">📷 카메라를 켜면 실제 손 위에 썬더 해머(오른손)·스톰 액스(왼손)가 나타나요!</div>';
    document.body.appendChild(dock);
    el.dock = dock;
    var g = document.createElement('div');
    g.id = 'arGesture';
    g.textContent = '';
    document.body.appendChild(g);

    el.btn = document.getElementById('arCamBtn');
    el.skelBtn = document.getElementById('arSkelBtn');
    el.flipBtn = document.getElementById('arFlipBtn');
    el.mirrorBtn = document.getElementById('arMirrorBtn');
    el.status = document.getElementById('arStatus');
    el.gesture = document.getElementById('arGesture');
    el.btn.addEventListener('click', function () {
      if (S.camBusy) return;
      if (S.camOn) disableCamera(); else enableCamera();
    });
    if (el.flipBtn) el.flipBtn.addEventListener('click', function () { flipCamera(); });
    if (el.mirrorBtn) el.mirrorBtn.addEventListener('click', function () { toggleMirror(); });
    if (el.skelBtn) el.skelBtn.addEventListener('click', function () {
      S.showSkeleton = !S.showSkeleton;
      el.skelBtn.textContent = '✋ 손 뼈대 ' + (S.showSkeleton ? 'ON' : 'OFF');
      el.skelBtn.className = S.showSkeleton ? '' : 'is-off';
      if (!S.showSkeleton) clearHandCanvas();
    });
    if (window.addEventListener) window.addEventListener('resize', sizeHandCanvas);

    var ss = document.getElementById('startScreen');
    var anchor = document.getElementById('btnStart');
    if (anchor) anchor.addEventListener('click', showDock);
    if (ss) {
      var sb = document.createElement('button');
      sb.id = 'btnStartAR';
      sb.type = 'button';
      sb.className = 'start-btn-ar';
      sb.textContent = '📷 AR 카메라로 바로 시작';
      sb.setAttribute('aria-label', 'AR 카메라를 켜고 바로 시작');
      sb.addEventListener('click', startWithCamera);
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(sb, anchor.nextSibling);
      else ss.appendChild(sb);
      el.startAR = sb;
    }
  }

  function sizeHandCanvas() {
    var hc = el.handCanvas; if (!hc) return;
    var w = window.innerWidth || 360, h = window.innerHeight || 640;
    hc.width = w; hc.height = h;
  }
  function clearHandCanvas() {
    var hc = el.handCanvas; if (!hc) return;
    try { var c = hc.getContext('2d'); if (c) c.clearRect(0, 0, hc.width, hc.height); } catch (e) {}
    S.lastLm = null;
  }

  function setStatus(txt) { S.lastStatus = txt; if (el.status) el.status.textContent = txt; }
  function showDock() { if (el.dock) el.dock.hidden = false; }
  function toastMsg(text, cls) {
    try { var a = app(); if (a && a.toast) a.toast(text, cls || 'warn', 4200); } catch (e) {}
  }
  function flashGesture(text) {
    if (!el.gesture) return;
    el.gesture.textContent = text;
    el.gesture.className = 'show';
    clearTimeout(S._gt);
    S._gt = setTimeout(function () { if (el.gesture) el.gesture.className = ''; }, 950);
  }
  function sendFrame(active, x, y, gesture, hands, side, palm, tilt) {
    var a = app();
    if (a && a.handFrame) {
      try {
        var h = active ? { active: true, x: x, y: y, gesture: gesture || '', mirrored: S.mirrored, hands: hands || 1, hand: side || 'right' } : { active: false, hand: side || 'right' };
        if (active) { h.palm = palm || 0; h.tilt = tilt; }
        a.handFrame(h);
      } catch (e) {}
    }
  }
  function fire(name, opt, hand) {
    var a = app();
    if (a && a.gesture) { try { a.gesture(name, opt || null, hand || undefined); } catch (e) {} }
  }

  /* ------------------------------ v4: 거울 · 카메라 판정 ------------------------------ */
  // facingMode/라벨 → { mode, mirror }. facingMode !== 'environment' 이면 기본 거울(mirror=true) —
  // 맥북·데스크톱 웹캠은 facingMode 가 비어 있어도 거울처럼 좌우 반전된다. 후면(environment)만 비반전.
  function facingInfo(settings, label) {
    settings = settings || {}; label = label || '';
    var fm = settings.facingMode;
    var mode = '';
    if (fm === 'user' || fm === 'front') mode = 'user';
    else if (fm === 'environment') mode = 'environment';
    else if (/front|user|전면/i.test(label)) mode = 'user';
    else if (/back|rear|environment|후면/i.test(label)) mode = 'environment';
    var mirror = (mode === 'environment') ? false : true;
    return { mode: mode, mirror: mirror };
  }
  function applyMirrorClass() {
    // CSS 클래스명 ar-camera-user 는 '지금 화면을 좌우 반전(거울) 중'이라는 뜻으로 쓴다.
    if (S.mirrored) document.body.classList.add('ar-camera-user');
    else document.body.classList.remove('ar-camera-user');
  }
  function updateMirrorBtn() {
    if (!el.mirrorBtn) return;
    el.mirrorBtn.textContent = '🪞 좌우 반전 · 거울 ' + (S.mirrored ? 'ON' : 'OFF');
    el.mirrorBtn.classList.toggle('is-on', !!S.mirrored);
    el.mirrorBtn.setAttribute('aria-pressed', S.mirrored ? 'true' : 'false');
  }
  // 수동 거울 토글 — 화면 표시 좌표·뼈대·손 기울기만 반전. 물리적 손(handedness)은 그대로.
  function toggleMirror() {
    S.mirrorOverride = !S.mirrored;
    S.mirrored = S.mirrorOverride;
    applyMirrorClass();
    updateMirrorBtn();
    clearHandCanvas();
    flashGesture('🪞 좌우 반전(거울) ' + (S.mirrored ? 'ON' : 'OFF'));
    if (S.camOn) setStatus('🪞 좌우 반전(거울) ' + (S.mirrored ? 'ON' : 'OFF') + ' — 손은 실제 손 그대로(왼손 스톰 액스 · 오른손 썬더 해머)!');
    return S.mirrored;
  }

  /* ------------------------------ 카메라 ------------------------------ */
  function startWithCamera() {
    showDock();
    try { if (MPTH.audio && MPTH.audio.unlock) MPTH.audio.unlock(); } catch (e) {}
    var a = app();
    try { if (a && a.start) a.start(); } catch (e) {}
    if (!S.camOn && !S.camBusy) enableCamera();
  }

  async function enableCamera() {
    if (S.camOn || S.camBusy) return;
    S.camBusy = true;
    if (el.btn) el.btn.disabled = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('이 브라우저/환경에서는 카메라를 열 수 없어요. 폭풍 초원 배경 + 터치/키보드로 플레이!');
        var a0 = app(); try { if (a0 && a0.setARBackdrop) a0.setARBackdrop(0, true); } catch (e) {}
        return;
      }
      setStatus('카메라 권한을 요청하는 중…');
      var stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e1) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (e2) {
          var nm2 = (e2 && e2.name) ? e2.name : '오류';
          var msg2 = (e2 && e2.message) ? e2.message : '';
          S.lastError = { stage: 'getUserMedia', name: nm2, message: msg2 };
          setStatus('카메라를 열 수 없어요 (' + nm2 + (msg2 ? ': ' + msg2 : '') + '). 폭풍 초원 배경 + 터치 조작으로 전환했어요.');
          toastMsg('📷 카메라를 열 수 없어요 (' + nm2 + '). 초원 배경으로 진행합니다.', 'warn');
          var a1 = app(); try { if (a1 && a1.setARBackdrop) a1.setARBackdrop(0, true); } catch (e) {}
          return;
        }
      }
      S.stream = stream;
      try {
        el.video.playsInline = true;
        el.video.muted = true;
        el.video.autoplay = true;
        el.video.setAttribute('playsinline', '');
        el.video.setAttribute('webkit-playsinline', '');
        el.video.setAttribute('muted', '');
        el.video.setAttribute('autoplay', '');
        el.video.srcObject = stream;
        await el.video.play();
        var track = stream.getVideoTracks && stream.getVideoTracks()[0];
        var settings = (track && track.getSettings) ? (track.getSettings() || {}) : {};
        var label = (track && track.label) || '';
        // v4: 데스크톱/맥북 웹캠(facingMode undefined)도 거울 모드로! — facingMode !== 'environment' → mirror=true
        var finfo = facingInfo(settings, label);
        S.facing = finfo.mode; S.autoMirror = finfo.mirror; S.mirrorOverride = null;
        S.mirrored = !!finfo.mirror;
        applyMirrorClass();
        updateMirrorBtn();
      } catch (e3) {
        var nm3 = (e3 && e3.name) ? e3.name : '오류';
        var msg3 = (e3 && e3.message) ? e3.message : String(e3 || '');
        S.lastError = { stage: 'play', name: nm3, message: msg3 };
        setStatus('카메라 화면을 시작하지 못했어요 (' + nm3 + (msg3 ? ': ' + msg3 : '') + '). 초원 배경으로 전환합니다.');
        toastMsg('📷 카메라 화면 시작 실패 (' + nm3 + (msg3 ? ': ' + msg3 : '') + ')', 'warn');
        stopStream();
        document.body.classList.remove('ar-camera-user');
        S.mirrored = false;
        return;
      }
      S.camOn = true;
      document.body.classList.add('ar-camera-on');
      var rootEl = document.documentElement;
      if (rootEl && rootEl.classList) rootEl.classList.add('ar-camera-on');
      sizeHandCanvas();
      if (el.btn) { el.btn.textContent = '📷 카메라 끄기'; el.btn.classList.add('is-on'); }
      var a2 = app(); try { if (a2 && a2.setARBackdrop) a2.setARBackdrop(1); } catch (e) {}
      if (S.handsReady) setHandsReadyStatus();
      else setStatus('손 인식 모델을 불러오는 중… (첫 로드에 인터넷 필요)');
      initHands();
    } finally {
      S.camBusy = false;
      if (el.btn) el.btn.disabled = false;
    }
  }

  function stopStream() {
    try { if (S.stream) S.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    S.stream = null;
  }

  // v4: 🔄 카메라 전환 (전면 ↔ 후면) — audio:false 로 반대 방향 스트림을 다시 열어 교체.
  //  카메라가 하나뿐인 기기(데스크톱 웹캠 등)면 같은 카메라가 다시 잡히므로 → 새 스트림 정리 +
  //  기존 화면 유지 + 짧은 토스트. (기존 스트림은 새 스트림이 확인되기 전까지 끊지 않는다)
  async function flipCamera() {
    if (S.camBusy) return false;
    if (!S.camOn) { toastMsg('📷 먼저 카메라를 켜 주세요', 'warn'); return false; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toastMsg('🔄 이 환경에서는 카메라를 전환할 수 없어요', 'warn'); return false; }
    S.camBusy = true;
    if (el.btn) el.btn.disabled = true;
    if (el.flipBtn) el.flipBtn.disabled = true;
    var want = (S.facing === 'user') ? 'environment' : 'user';
    try {
      var stream = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: want }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e1) {
        stream = null;
      }
      if (!stream) {
        toastMsg('🔄 ' + (want === 'user' ? '전면' : '후면') + ' 카메라를 열 수 없어요 — 지금 화면 유지', 'warn');
        return false;
      }
      var track = stream.getVideoTracks && stream.getVideoTracks()[0];
      var settings = (track && track.getSettings) ? (track.getSettings() || {}) : {};
      var label = (track && track.label) || '';
      var info = facingInfo(settings, label);
      var curTrack = (S.stream && S.stream.getVideoTracks) ? S.stream.getVideoTracks()[0] : null;
      var curSet = (curTrack && curTrack.getSettings) ? (curTrack.getSettings() || {}) : {};
      var curId = curSet.deviceId || (curTrack && curTrack.label) || '';
      var newId = settings.deviceId || label || '';
      // 같은 카메라뿐인 기기 → 기존 화면 유지
      if ((curId && newId && curId === newId) || (info.mode === S.facing && info.mode !== '')) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        toastMsg('🔄 이 기기에는 다른 카메라가 없어요 — 지금 화면 유지', 'warn');
        if (S.camOn) setStatus((S.facing === 'user' ? '전면' : (S.facing === 'environment' ? '후면' : '현재')) + ' 카메라만 사용할 수 있어요 — 지금 화면을 유지합니다.');
        return false;
      }
      // 새 스트림 확인 → 교체
      var oldStream = S.stream;
      S.stream = stream;
      el.video.srcObject = stream;
      await el.video.play();
      if (oldStream) { try { oldStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
      S.facing = info.mode; S.autoMirror = info.mirror; S.mirrorOverride = null;
      S.mirrored = !!info.mirror;
      applyMirrorClass();
      updateMirrorBtn();
      resetHandTracking();
      S.lastVideoTime = -1;
      clearHandCanvas();
      flashGesture('🔄 ' + (S.facing === 'user' ? '전면' : '후면') + ' 카메라로 전환!');
      if (S.handsReady) setHandsReadyStatus(); else setStatus('카메라를 전환했어요 — 손 인식 모델 준비 중…');
      return true;
    } catch (e) {
      toastMsg('🔄 카메라 전환에 실패했어요 — 지금 화면 유지', 'warn');
      return false;
    } finally {
      S.camBusy = false;
      if (el.btn) el.btn.disabled = false;
      if (el.flipBtn) el.flipBtn.disabled = false;
    }
  }

  function resetHandTracking() {
    S.lastGesture = ''; S.lastPose = ''; S.hasHand = false; S.handCount = 0;
    S.lastLm = null; S.lastPalm = null;
    S.perHand.left = newHandState(); S.perHand.right = newHandState();
    sendFrame(false, 0, 0, '', 0, 'left');
    sendFrame(false, 0, 0, '', 0, 'right');
  }

  function disableCamera() {
    if (S.camBusy) return;
    stopStream();
    S.camOn = false;
    document.body.classList.remove('ar-camera-on');
    document.body.classList.remove('ar-camera-user');
    var rootEl = document.documentElement;
    if (rootEl && rootEl.classList) rootEl.classList.remove('ar-camera-on');
    S.mirrored = false; S.facing = ''; S.mirrorOverride = null;
    if (el.video) { try { el.video.srcObject = null; } catch (e) {} }
    if (el.btn) { el.btn.textContent = '📷 카메라 AR'; el.btn.classList.remove('is-on'); }
    clearHandCanvas();
    resetHandTracking();
    var a = app(); try { if (a && a.setARBackdrop) a.setARBackdrop(0, true); } catch (e) {}
    setStatus('카메라 꺼짐 — 폭풍 초원 배경 + 터치/키보드 조작.');
  }

  /* ------------------------------ 손 인식 ------------------------------ */
  function loadVisionModule() {
    if (typeof window.__AR_IMPORT_VISION__ === 'function') return window.__AR_IMPORT_VISION__();
    return import(CDN_VISION);
  }

  function setHandsReadyStatus() {
    if (!S.camOn) return;
    var tag = S.delegate === 'CPU' ? ' (CPU 모드)' : '';
    setStatus('✋ 양손을 카메라에 보여주세요' + tag + ' — 오른손 썬더 해머 · 왼손 스톰 액스! 손을 위로⚡저장 · 내밀어👉발사 · 원🌀회전 · 망치 뒤집어⚡내려찍기 · 100%면 💥천둥 심판!');
  }

  function createLandmarker(vision, fileset, delegate) {
    return vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5
    });
  }

  async function initHands() {
    if (S.handsReady || S.handsLoading) return;
    S.handsLoading = true;
    try {
      var vision = await loadVisionModule();
      var FilesetResolver = vision && vision.FilesetResolver, HandLandmarker = vision && vision.HandLandmarker;
      if (!FilesetResolver || !HandLandmarker) throw new Error('vision bundle missing');
      var fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      var lm = null;
      S.delegate = '';
      try {
        lm = await createLandmarker(vision, fileset, 'GPU');
        S.delegate = 'GPU';
      } catch (gpuErr) {
        S.gpuError = (gpuErr && gpuErr.message) || String(gpuErr || 'GPU delegate failed');
        if (window.console && console.warn) console.warn('[ar-camera.js] HandLandmarker GPU delegate failed → CPU fallback', gpuErr);
        lm = await createLandmarker(vision, fileset, 'CPU');
        S.delegate = 'CPU';
      }
      S.landmarker = lm;
      S.handsReady = true;
      setHandsReadyStatus();
      if (!S.loopStarted) { S.loopStarted = true; requestAnimationFrame(handsLoop); }
    } catch (err) {
      S.handsReady = false;
      S.delegate = '';
      S.lastError = { stage: 'initHands', name: (err && err.name) || 'Error', message: (err && err.message) || String(err || '') };
      if (S.camOn) setStatus('손 인식 모델을 불러오지 못했어요(오프라인?). 카메라 배경 + 터치 버튼/키보드로 조작하세요.');
      if (window.console && console.warn) console.warn('[ar-camera.js] hands init failed', err);
    } finally {
      S.handsLoading = false;
    }
  }

  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0); return Math.sqrt(dx * dx + dy * dy + dz * dz); }

  // 손 랜드마크 → 손 모양 분류: 'open' | 'fist' | 'lego' | 'point' | ''
  function classify(lm) {
    if (!lm || lm.length < 21) return '';
    var scale = dist(lm[0], lm[9]) || 0.1;
    var idxExt = dist(lm[8], lm[0]) > dist(lm[6], lm[0]) * 1.12;
    var midExt = dist(lm[12], lm[0]) > dist(lm[10], lm[0]) * 1.12;
    var ringExt = dist(lm[16], lm[0]) > dist(lm[14], lm[0]) * 1.12;
    var pinkExt = dist(lm[20], lm[0]) > dist(lm[18], lm[0]) * 1.12;
    var extCount = (idxExt ? 1 : 0) + (midExt ? 1 : 0) + (ringExt ? 1 : 0) + (pinkExt ? 1 : 0);
    var pinchD = dist(lm[4], lm[8]) / scale;
    if (extCount >= 3) return 'open';
    if (extCount === 1 && idxExt) return pinchD <= 0.95 ? 'lego' : 'point';
    if (extCount === 0) return pinchD >= 0.62 ? 'lego' : 'fist';
    return '';
  }

  function palmCenter(lm) {
    return { x: (lm[0].x + lm[9].x) / 2, y: (lm[0].y + lm[9].y) / 2 };
  }

  /* ── MediaPipe handedness → 실제(physical) 손 ───────────────────────────
     MediaPipe 의 handedness 라벨은 '미러된 셀피 프레임'을 가정한다.
     detectForVideo 에는 카메라의 미러되지 않은 원본 프레임이 들어가므로 라벨을
     한 번 뒤집는다(전면·후면 동일). 화면 미러(전면 scaleX(-1))는 좌표에만 적용된다. */
  function physicalHandFromLabel(label) {
    var s = String(label || '').toLowerCase();
    var h = s.indexOf('left') >= 0 ? 'left' : (s.indexOf('right') >= 0 ? 'right' : '');
    if (!h) return '';
    return h === 'left' ? 'right' : 'left';
  }
  function handednessLabel(hd) {
    if (!hd) return '';
    var cats = hd.categories || hd;
    if (cats && cats.length) {
      var best = null, i;
      for (i = 0; i < cats.length; i++) if (!best || (cats[i].score || 0) > (best.score || 0)) best = cats[i];
      if (best) return best.categoryName || best.category || best.displayName || '';
    }
    return '';
  }
  // 검출된 최대 2손을 실제 손(left/right)으로 배정.
  // 1순위: MediaPipe handedness → 물리적 손으로 변환.
  // handedness 가 없으면: 한 손은 오른손(썬더 해머), 두 손은 화면 위치(왼쪽=왼손)로 근사.
  function assignHands(lms, handednesses) {
    var out = { left: null, right: null }, items = [], i;
    for (i = 0; i < lms.length && i < 2; i++) {
      var label = handednessLabel(handednesses && handednesses[i]);
      var phys = physicalHandFromLabel(label);
      items.push({ lm: lms[i], idx: i, phys: phys });
    }
    // 라벨이 있는 손 먼저 배정 (같은 손이 중복이면 한 명만)
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.phys && !out[it.phys]) { out[it.phys] = it; it.assigned = true; }
    }
    // 남은 손(라벨 없음/중복)은 비어 있는 쪽으로
    for (i = 0; i < items.length; i++) {
      var it2 = items[i];
      if (it2.assigned) continue;
      if (!out.left && !out.right) {
        // 한 손뿐: 오른손 썬더 해머 기본
        out.right = it2; it2.assigned = true;
      } else if (!out.left && out.right) {
        out.left = it2; it2.assigned = true;
      } else if (!out.right && out.left) {
        out.right = it2; it2.assigned = true;
      }
    }
    return out;
  }

  // 손 하나의 화면 좌표 · 손바닥 길이(palm, 화면 높이 대비) · 손 기울기(tilt, rad) · 손 모양
  function handGeometry(lm) {
    var cw = el.handCanvas ? el.handCanvas.width : (window.innerWidth || 360);
    var ch = el.handCanvas ? el.handCanvas.height : (window.innerHeight || 640);
    var vx = (lm[9].x - lm[0].x) * cw, vy = (lm[9].y - lm[0].y) * ch;
    var spanPx = Math.sqrt(vx * vx + vy * vy);
    var palm = spanPx / (ch || 1);
    var tilt = Math.atan2(vy, S.mirrored ? -vx : vx);
    var c = palmCenter(lm);
    var px = S.mirrored ? 1 - c.x : c.x, py = c.y;
    return { px: px, py: py, palm: palm, tilt: tilt, pose: classify(lm), scale: dist(lm[0], lm[9]) || 0.1 };
  }

  // 제스처 라벨 (열린 손바닥 open 은 대기 자세 — 라벨 없음)
  var GESTURE_LABEL = {
    lego_hand: '🤏 레고손! 무기 소환!', grab: '✊ 잡기!',
    thrust: '👉 번개 발사!', throw: '💨 던지기!', jump_fly: '🚀 점프 비행!', slam: '⚡ 내려찍기!',
    ult: '💥 천둥 심판!!'
  };

  /* ------------------------------ 손 뼈대 그리기 ------------------------------ */
  function drawSkeleton(ctx, lm, W, H, mirrored, side) {
    if (!ctx) return false;
    if (!lm || lm.length < 21) { ctx.clearRect(0, 0, W, H); return false; }
    var pts = [], i;
    for (i = 0; i < 21; i++) {
      var p = lm[i];
      var nx = mirrored ? 1 - p.x : p.x;
      pts.push({ x: nx * W, y: p.y * H });
    }
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (var pass = 0; pass < 2; pass++) {
      for (var c = 0; c < HAND_CONNECTIONS.length; c++) {
        var ai = HAND_CONNECTIONS[c][0], bi = HAND_CONNECTIONS[c][1];
        var a = pts[ai], b = pts[bi];
        ctx.strokeStyle = pass === 0 ? 'rgba(4,14,22,0.85)' : FINGER_COLORS[fingerOf(bi)];
        ctx.lineWidth = pass === 0 ? 10 : 5;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    var palmIdx = [0, 5, 9, 13, 17];
    ctx.fillStyle = side === 'left' ? 'rgba(123,252,240,0.16)' : 'rgba(127,232,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(pts[palmIdx[0]].x, pts[palmIdx[0]].y);
    for (i = 1; i < palmIdx.length; i++) ctx.lineTo(pts[palmIdx[i]].x, pts[palmIdx[i]].y);
    ctx.closePath(); ctx.fill();
    for (i = 0; i < 21; i++) {
      var q = pts[i];
      var isTip = (i === 4 || i === 8 || i === 12 || i === 16 || i === 20);
      var rr = isTip ? 8 : (i === 0 ? 9 : 4.8);
      ctx.fillStyle = 'rgba(4,14,22,0.92)';
      ctx.beginPath(); ctx.arc(q.x, q.y, rr + 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = isTip ? '#ffffff' : FINGER_COLORS[fingerOf(i)];
      ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, Math.PI * 2); ctx.fill();
      if (isTip) {
        ctx.strokeStyle = FINGER_COLORS[fingerOf(i)]; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(q.x, q.y, rr + 3.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.font = '700 11px Pretendard, -apple-system, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tips = [4, 8, 12, 16, 20];
    for (i = 0; i < tips.length; i++) {
      var tp = pts[tips[i]];
      var tx = Math.max(22, Math.min(W - 22, tp.x));
      var ty = Math.max(16, tp.y - 18);
      var label = FINGER_NAMES[i];
      var tw = ctx.measureText ? ctx.measureText(label).width : 24;
      ctx.fillStyle = 'rgba(4,14,22,0.78)';
      if (ctx.fillRect) ctx.fillRect(tx - tw / 2 - 5, ty - 8, tw + 10, 16);
      ctx.fillStyle = FINGER_COLORS[i];
      ctx.fillText(label, tx, ty + 0.5);
    }
    var wr = pts[0];
    var wx = Math.max(46, Math.min(W - 46, wr.x));
    var wy = Math.min(H - 18, wr.y + 24);
    ctx.font = '800 13px Pretendard, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(4,14,22,0.82)';
    if (ctx.fillRect) ctx.fillRect(wx - 46, wy - 11, 92, 22);
    ctx.fillStyle = SIDE_ACCENT[side] || '#bff2ff';
    ctx.fillText(side === 'left' ? '왼손 🖐 스톰 액스' : '오른손 ✋ 썬더 해머', wx, wy + 0.5);
    ctx.restore();
    return true;
  }

  /* ------------------------------ 시간 기반 제스처 인식 (손마다 독립) ------------------------------ */
  function emitEvent(side, name, opt, now) {
    var hs = S.perHand[side];
    if (now - hs.lastEv[name] < 250) return false;
    hs.lastEv[name] = now;
    hs.lastGesture = name;
    S.lastGesture = name;
    flashGesture((side === 'left' ? '🖐 액스 · ' : '✋ 해머 · ') + (GESTURE_LABEL[name] || ''));
    fire(name, opt, side);
    return true;
  }

  function detectTemporal(side, pose, px, py, scale, lm, now) {
    var hs = S.perHand[side];
    var hist = hs.hist;
    hist.push({ t: now, x: px, y: py, scale: scale, pose: pose });
    while (hist.length > 1 && now - hist[0].t > 620) hist.shift();
    var prev = hist.length > 1 ? hist[hist.length - 2] : null;
    var prevPose = hs.lastPose;
    var W = el.handCanvas ? el.handCanvas.width : 390, H = el.handCanvas ? el.handCanvas.height : 844;

    // 1) 🤏 레고손 (C자)
    if (pose === 'lego' && prevPose !== 'lego') emitEvent(side, 'lego_hand', null, now);
    // 2) ✊ 잡기
    if (pose === 'fist' && prevPose !== 'fist') emitEvent(side, 'grab', null, now);
    // 3-a) 👉 검지로 가리키기 — 손끝 방향으로 번개 빔/저장 번개 발사
    if (pose === 'point' && prevPose !== 'point') {
      var c = palmCenter(lm);
      var tipx = S.mirrored ? 1 - lm[8].x : lm[8].x;
      var dx = (tipx - px) * W, dy = (lm[8].y - c.y) * H;
      if (Math.sqrt(dx * dx + dy * dy) > 6) emitEvent(side, 'thrust', { dx: dx, dy: dy }, now);
      else emitEvent(side, 'thrust', null, now);
    }
    // 3-b) 손을 카메라 쪽으로 확 밀기(손 크기 급확대) → 발사/빔
    if (pose !== 'point' && now - hs.lastEv.thrust > 500) {
      var minS = scale;
      for (var i = hist.length - 1; i >= 0 && now - hist[i].t <= 340; i--) {
        if (now - hist[i].t >= 70 && hist[i].scale < minS) minS = hist[i].scale;
      }
      if (minS > 0 && scale / minS >= 1.32 && now - hs.lastEv.lego > 300) emitEvent(side, 'thrust', null, now);
    }
    // 4) 💨 빠른 손 스윙 후 펴기 → 던지기
    //    (스윙은 손을 쥐고 있던 자세에서의 이동만 인정 — 자세가 바뀌며 들어오는 이동을 스윙으로 오인하지 않게)
    var swingVx = 0, swingVy = 0, peak = 0;
    if (prev && pose === 'open' && prevPose !== 'open' && now - hs.lastEv.throw > 450) {
      for (var k = hist.length - 2; k >= 1; k--) {
        var dt = (hist[k].t - hist[k - 1].t) / 1000;
        if (dt <= 0) continue;
        if (now - hist[k].t > 340) break;
        if (hist[k].pose === 'open' || hist[k - 1].pose === 'open') continue;
        var vx = (hist[k].x - hist[k - 1].x) * W, vy = (hist[k].y - hist[k - 1].y) * H;
        var sp = Math.sqrt(vx * vx + vy * vy) / dt;
        if (sp > peak) { peak = sp; swingVx = vx; swingVy = vy; }
      }
      if (peak > H * 1.5) emitEvent(side, 'throw', { dx: swingVx, dy: swingVy }, now);
    }
    // 5) 🚀 손을 화면 위로 확 올리기 → 점프·비행
    if (now - hs.lastEv.jump > 650) {
      var enteredTop = prev && prev.y >= 0.2 && py < 0.2;
      var fastUp = prev && (prev.y - py) / Math.max(1, (now - prev.t) / 1000) > 0.9 && py < 0.44;
      if (enteredTop || fastUp) emitEvent(side, 'jump_fly', null, now);
    }
    // 6) ⚡ 공중에서 손을 아래로 확 내리치기 → 충격파
    if (prev && now - hs.lastEv.slam > 600 && py > prev.y) {
      var vdt = (now - prev.t) / 1000;
      if (vdt > 0) {
        var vdown = (py - prev.y) / vdt;
        var wasHigh = false;
        for (var h = hist.length - 1; h >= 0 && now - hist[h].t <= 220; h--) if (hist[h].y < 0.52) wasHigh = true;
        if (vdown > 1.1 && wasHigh && py > 0.42) emitEvent(side, 'slam', null, now);
      }
    }
    hs.lastPose = pose;
  }

  function handsLoop() {
    requestAnimationFrame(handsLoop);
    if (!S.camOn || !S.handsReady || !S.landmarker || S.busy) return;
    var v = el.video;
    if (!v || v.readyState < 2) return;
    var now = performance.now();
    if (v.currentTime === S.lastVideoTime) return;
    S.lastVideoTime = v.currentTime;
    S.busy = true;
    try {
      var res = S.landmarker.detectForVideo(v, now);
      var lms = (res && res.landmarks) || [];
      var hds = (res && (res.handedness || res.handednesses)) || [];
      var map = assignHands(lms, hds);
      var count = (map.left ? 1 : 0) + (map.right ? 1 : 0);
      // --- 손 뼈대 오버레이 (양손) ---
      var hc = el.handCanvas;
      if (hc) {
        var hx = hc.getContext ? hc.getContext('2d') : null;
        if (S.showSkeleton && hx) {
          hx.clearRect(0, 0, hc.width, hc.height);
          if (map.left) drawSkeleton(hx, map.left.lm, hc.width, hc.height, S.mirrored, 'left');
          if (map.right) drawSkeleton(hx, map.right.lm, hc.width, hc.height, S.mirrored, 'right');
        }
      }
      S.hasHand = count > 0; S.handCount = count;
      for (var si = 0; si < SIDES.length; si++) {
        var side = SIDES[si];
        var item = map[side];
        var hs = S.perHand[side];
        if (item) {
          var lm = item.lm;
          var geo = handGeometry(lm);
          hs.has = true; hs.px = geo.px; hs.py = geo.py; hs.palm = geo.palm; hs.tilt = geo.tilt;
          S.lastLm = lm; S.lastPalm = { x: geo.px, y: geo.py };
          S.lastPose = geo.pose || S.lastPose;
          sendFrame(true, geo.px, geo.py, geo.pose, count, side, geo.palm, geo.tilt);
          if (geo.pose) detectTemporal(side, geo.pose, geo.px, geo.py, geo.scale, lm, now);
          else {
            hs.hist.push({ t: now, x: geo.px, y: geo.py, scale: geo.scale, pose: '' });
            while (hs.hist.length > 1 && now - hs.hist[0].t > 620) hs.hist.shift();
            hs.lastPose = '';
          }
          S.lastFrameT = now;
        } else {
          hs.has = false; hs.pose = ''; hs.lastPose = ''; hs.lastGesture = ''; hs.hist = [];
          sendFrame(false, 0, 0, '', count, side);
        }
      }
    } catch (e) { /* 인식 프레임 오류는 무시 */ }
    S.busy = false;
  }

  // 개발자 콘솔/테스트용: AR.simulate('lego_hand', 0.5, 0.6) / AR.trigger('slam', null, 'left')
  window.AR = {
    state: S,
    HAND_CONNECTIONS: HAND_CONNECTIONS,
    FINGER_COLORS: FINGER_COLORS,
    physicalHandFromLabel: physicalHandFromLabel,
    assignHands: assignHands,
    handGeometry: handGeometry,
    toggleCamera: function () { if (S.camOn) disableCamera(); else enableCamera(); },
    enableCamera: enableCamera,
    disableCamera: disableCamera,
    // v4: 거울 · 카메라 전환
    facingInfo: facingInfo,
    flipCamera: flipCamera,
    toggleMirror: toggleMirror,
    setMirror: function (v) { S.mirrorOverride = !!v; S.mirrored = !!v; applyMirrorClass(); updateMirrorBtn(); clearHandCanvas(); return S.mirrored; },
    startWithCamera: startWithCamera,
    classifyLandmarks: classify,
    drawSkeleton: drawSkeleton,
    tickHands: handsLoop,
    // 손 모양 프레임을 직접 넣어 게임 엔진 손 위치/모양 동기화 (hand: 'left'|'right')
    simulate: function (pose, x, y, hand) {
      hand = hand === 'left' ? 'left' : 'right';
      if (pose) {
        S.perHand[hand].lastPose = pose;
        sendFrame(true, x === undefined ? 0.5 : x, y === undefined ? 0.62 : y, pose, 1, hand, 0.18, -Math.PI / 2);
        S.perHand[hand].lastGesture = pose;
        S.lastGesture = pose; S.lastPose = pose;
      } else {
        S.perHand[hand].lastGesture = '';
        sendFrame(false, 0, 0, '', 0, hand);
      }
    },
    // 제스처 이벤트를 직접 발동 (테스트/개발용) — hand: 'left'|'right'|undefined
    trigger: function (name, opt, hand) {
      if (hand) S.perHand[hand].lastGesture = name;
      S.lastGesture = name;
      flashGesture(GESTURE_LABEL[name] || '');
      fire(name, opt || null, hand || undefined);
      return true;
    }
  };

  function boot() {
    injectStyle();
    injectUI();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
