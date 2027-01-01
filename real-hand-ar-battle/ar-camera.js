/* ============================================================================
   ar-camera.js — 웹 단독(HTTPS) AR 빌드 전용 카메라 + 손 인식 어댑터 (RHAB)
   - 실제 카메라(getUserMedia) 영상을 캔버스 뒤에 깔고, MediaPipe Tasks Vision
     HandLandmarker(0.10.14)로 손 21개 관절을 실시간 추적해 **화면 위에 뼈대·관절
     마커**를 그린다. 손바닥 중심 좌표와 제스처를 게임 엔진에 넘긴다.
   - 손 모양 → 게임 동작:
       ✊ 주먹        → 썬더 해머 소환/회수/강타 (fist)
       👉 손 뻗기(검지) → 해머 던지기 / 조명탄 (point → throw)
       ✋ 손바닥 펴기   → 편안히 편 대기 자세 (open — 손에서 번개가 나가지 않음)
       👊 두 손 모으기  → 하늘 번개 강타 궁극기 (ult)
       🤏 핀치(집기)    → 채집 · 먹이 주기 (pinch → gather)
   - 카메라 켜기/끄기·후면(비반전)/전면(좌우 반전)·GPU→CPU 폴백·더블클릭 가드·
     오류 표시까지 v3 카메라 아키텍처를 그대로 계승.
   - 미니앱(오프라인)에는 이 파일이 포함되지 않는다 (getUserMedia 없음).
   ========================================================================== */
(function () {
  'use strict';
  if (typeof window === 'undefined' || !window.RHAB) return;
  var RHAB = window.RHAB;
  function app() { return RHAB.app || null; }

  // MediaPipe Tasks Vision (CDN — 첫 로드 시 인터넷 필요)
  var CDN_VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
  var WASM_PATH = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
  var MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  // 손 21개 관절 연결 (손목 0 → 엄지 1-4, 검지 5-8, 중지 9-12, 약지 13-16, 소지 17-20)
  var HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]
  ];
  var FINGER_COLORS = ['#ffd76a', '#7fe8ff', '#8fe06a', '#ff9ad0', '#b89cff'];
  var FINGER_NAMES = ['엄지', '검지', '중지', '약지', '소지'];

  function fingerOf(i) {
    if (i === 0) return 3;
    if (i <= 4) return 0;
    if (i <= 8) return 1;
    if (i <= 12) return 2;
    if (i <= 16) return 3;
    return 4;
  }

  var S = {
    camOn: false, handsReady: false, stream: null, landmarker: null,
    lastVideoTime: -1, busy: false,
    camBusy: false, handsLoading: false, delegate: '', gpuError: '',
    lastError: null, lastStatus: '',
    lastGesture: '', hasHand: false, hasHandPrev: false, handCount: 0,
    loopStarted: false, mirrored: false, showSkeleton: true, lastLm: null, lastPalm: null
  };

  var el = {};

  function injectStyle() {
    var css = '' +
      // 기본(후면 environment)은 그대로, 전면(user) 카메라일 때만 좌우 반전
      '#arVideo{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;z-index:0;display:none;background:#000;transform:none;}' +
      'body.ar-camera-user #arVideo{transform:scaleX(-1);}' +
      'body.ar-camera-on #arVideo{display:block;}' +
      // 카메라 모드: 화면을 덮는 불투명 배경(#view의 배경, body 배경)을 투명하게 → #arVideo가 비친다
      'html.ar-camera-on,body.ar-camera-on{background:transparent !important;}' +
      'body.ar-camera-on #view{background:transparent !important;z-index:1;}' +
      '#arHandCanvas{position:fixed;inset:0;width:100%;height:100%;z-index:2;pointer-events:none;display:none;background:transparent;}' +
      'body.ar-camera-on #arHandCanvas{display:block;}' +
      // 도크는 전체 화면 오버레이(시작 화면 z 40 포함)보다 위에 뜨도록 z-index 45
      '#arDock{position:fixed;right:10px;top:calc(70px + env(safe-area-inset-top,0px));z-index:45;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none;font-family:Pretendard,-apple-system,sans-serif;}' +
      '#arDock[hidden]{display:none !important;}' +
      '#arDock>*{pointer-events:auto;}' +
      '#arCamBtn{min-height:44px;padding:0 14px;border-radius:99px;border:1px solid rgba(150,220,255,.5);background:rgba(8,18,28,.84);color:#eaf6ff;font-weight:700;font-size:13px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,.4);}' +
      '#arCamBtn.is-on{background:linear-gradient(180deg,#2f8fb0,#1b5a7a);border-color:#9fe0ff;}' +
      '#arCamBtn[disabled]{opacity:.55;}' +
      '#arSkelBtn{min-height:38px;padding:0 12px;border-radius:99px;border:1px solid rgba(127,232,255,.45);background:rgba(8,18,28,.8);color:#bff2ff;font-weight:700;font-size:12px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);}' +
      '#arSkelBtn.is-off{opacity:.55;}' +
      '#arStatus{max-width:152px;padding:4px 9px;border-radius:12px;background:rgba(8,18,28,.78);border:1px solid rgba(150,220,255,.25);color:#c4d8e6;font-size:10px;line-height:1.35;text-align:right;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);}' +
      '#arGesture{position:fixed;left:50%;bottom:calc(196px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:45;padding:7px 16px;border-radius:99px;background:rgba(8,18,28,.86);border:1px solid rgba(130,220,255,.8);color:#d9f4ff;font-weight:800;font-size:15px;opacity:0;transition:opacity .22s;pointer-events:none;white-space:nowrap;font-family:Jua,Pretendard,sans-serif;}' +
      '#arGesture.show{opacity:1;}' +
      // 시작 화면 안 카메라 바로 시작 버튼
      '#btnStartAR{margin-top:8px;width:100%;min-height:50px;border-radius:18px;font-family:Jua,Pretendard,sans-serif;font-size:17px;color:#eaf7ff;background:linear-gradient(180deg,#2f8fb0,#1b5a7a 60%,#133f57);border:1px solid rgba(150,220,255,.6);box-shadow:0 6px 20px rgba(60,160,220,.34),inset 0 2px 0 rgba(255,255,255,.25);}' +
      '#btnStartAR:active{transform:scale(.97);}' +
      '#btnStartAR[disabled]{opacity:.55;}';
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
    dock.hidden = true; // 시작 화면에서는 전용 버튼만 보이게 숨김 (게임 입장 후 표시)
    dock.innerHTML = '<button id="arCamBtn" type="button" aria-label="카메라 켜기">📷 카메라 AR</button>' +
      '<button id="arSkelBtn" type="button" aria-label="손 뼈대 표시 토글">✋ 손 뼈대 ON</button>' +
      '<div id="arStatus">📷 카메라를 켜면 실제 배경 위에 숲과 공룡이 나타나요!</div>';
    document.body.appendChild(dock);
    el.dock = dock;
    var g = document.createElement('div');
    g.id = 'arGesture';
    g.textContent = '';
    document.body.appendChild(g);

    el.btn = document.getElementById('arCamBtn');
    el.skelBtn = document.getElementById('arSkelBtn');
    el.status = document.getElementById('arStatus');
    el.gesture = document.getElementById('arGesture');
    el.btn.addEventListener('click', function () {
      if (S.camBusy) return; // 더블클릭 가드
      if (S.camOn) disableCamera(); else enableCamera();
    });
    if (el.skelBtn) el.skelBtn.addEventListener('click', function () {
      S.showSkeleton = !S.showSkeleton;
      el.skelBtn.textContent = '✋ 손 뼈대 ' + (S.showSkeleton ? 'ON' : 'OFF');
      el.skelBtn.className = S.showSkeleton ? '' : 'is-off';
      if (!S.showSkeleton) clearHandCanvas();
    });
    if (window.addEventListener) window.addEventListener('resize', sizeHandCanvas);

    // 시작 화면 안에 "📷 AR 카메라로 바로 시작" 버튼 추가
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
  function sendFrame(active, x, y, gesture, hands) {
    var a = app();
    if (a && a.handFrame) {
      try { a.handFrame(active ? { active: true, x: x, y: y, gesture: gesture || '', mirrored: S.mirrored, hands: hands || 1 } : { active: false, gesture: '' }); } catch (e) {}
    }
  }

  /* ------------------------------ 카메라 ------------------------------ */
  // 시작 화면의 "AR 카메라로 바로 시작": 게임에 입장하고 동시에 카메라를 켠다.
  function startWithCamera() {
    showDock();
    try { if (RHAB.audio && RHAB.audio.unlock) RHAB.audio.unlock(); } catch (e) {}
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
        setStatus('이 브라우저/환경에서는 카메라를 열 수 없어요. 숲 AR 배경 + 터치/키보드로 플레이!');
        var a0 = app(); try { if (a0 && a0.setARBackdrop) a0.setARBackdrop(0, true); } catch (e) {}
        return;
      }
      setStatus('카메라 권한을 요청하는 중…');
      var stream = null, facingUser = false;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (e1) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } catch (e2) {
          var nm2 = (e2 && e2.name) ? e2.name : '오류';
          var msg2 = (e2 && e2.message) ? e2.message : '';
          S.lastError = { stage: 'getUserMedia', name: nm2, message: msg2 };
          setStatus('카메라를 열 수 없어요 (' + nm2 + (msg2 ? ': ' + msg2 : '') + '). 숲 AR 배경 + 터치 조작으로 전환했어요.');
          toastMsg('📷 카메라를 열 수 없어요 (' + nm2 + '). 숲 배경으로 진행합니다.', 'warn');
          var a1 = app(); try { if (a1 && a1.setARBackdrop) a1.setARBackdrop(0, true); } catch (e) {}
          return;
        }
      }
      S.stream = stream;
      try {
        // iOS/Android 인라인 재생 + 무음 명시 (프로퍼티와 속성 둘 다)
        el.video.playsInline = true;
        el.video.muted = true;
        el.video.autoplay = true;
        el.video.setAttribute('playsinline', '');
        el.video.setAttribute('webkit-playsinline', '');
        el.video.setAttribute('muted', '');
        el.video.setAttribute('autoplay', '');
        el.video.srcObject = stream;
        await el.video.play();
        // 후면(environment)이 기본. 전면(user/front)일 때만 좌우 반전 + 뼈대 반전.
        var track = stream.getVideoTracks && stream.getVideoTracks()[0];
        var settings = (track && track.getSettings) ? (track.getSettings() || {}) : {};
        var label = (track && track.label) || '';
        facingUser = (settings.facingMode === 'user' || settings.facingMode === 'front' || /front|user|전면/i.test(label));
        if (facingUser) document.body.classList.add('ar-camera-user');
        else document.body.classList.remove('ar-camera-user');
        S.mirrored = !!facingUser;
      } catch (e3) {
        var nm3 = (e3 && e3.name) ? e3.name : '오류';
        var msg3 = (e3 && e3.message) ? e3.message : String(e3 || '');
        S.lastError = { stage: 'play', name: nm3, message: msg3 };
        setStatus('카메라 화면을 시작하지 못했어요 (' + nm3 + (msg3 ? ': ' + msg3 : '') + '). 숲 AR 배경으로 전환합니다.');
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

  function disableCamera() {
    if (S.camBusy) return;
    stopStream();
    S.camOn = false;
    document.body.classList.remove('ar-camera-on');
    document.body.classList.remove('ar-camera-user');
    var rootEl = document.documentElement;
    if (rootEl && rootEl.classList) rootEl.classList.remove('ar-camera-on');
    S.mirrored = false;
    if (el.video) { try { el.video.srcObject = null; } catch (e) {} }
    if (el.btn) { el.btn.textContent = '📷 카메라 AR'; el.btn.classList.remove('is-on'); }
    clearHandCanvas();
    S.lastGesture = ''; S.hasHand = false; S.hasHandPrev = false; S.handCount = 0;
    sendFrame(false);
    // 즉시 숲 배경으로 복귀 (페이드 중 빈 화면 방지)
    var a = app(); try { if (a && a.setARBackdrop) a.setARBackdrop(0, true); } catch (e) {}
    setStatus('카메라 꺼짐 — 숲 AR 배경 + 터치/키보드 조작.');
  }

  /* ------------------------------ 손 인식 ------------------------------ */
  function loadVisionModule() {
    // 테스트/개발용 훅: window.__AR_IMPORT_VISION__() 로 모듈 로더 대체 가능
    if (typeof window.__AR_IMPORT_VISION__ === 'function') return window.__AR_IMPORT_VISION__();
    return import(CDN_VISION);
  }

  function setHandsReadyStatus() {
    if (!S.camOn) return;
    var tag = S.delegate === 'CPU' ? ' (CPU 모드)' : '';
    setStatus('✋ 손을 카메라에 보여주세요' + tag + ' — ✊해머 · 👉던지기 · 👊두 손 강타 · 🤏채집');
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
        // GPU delegate 실패 시 자동으로 CPU delegate 로 폴백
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

  // 손 랜드마크 → 제스처 분류
  function classify(lm) {
    if (!lm || lm.length < 21) return '';
    var scale = dist(lm[0], lm[9]) || 0.1;
    var idxExt = dist(lm[8], lm[0]) > dist(lm[6], lm[0]) * 1.15;
    var midExt = dist(lm[12], lm[0]) > dist(lm[10], lm[0]) * 1.15;
    var ringExt = dist(lm[16], lm[0]) > dist(lm[14], lm[0]) * 1.15;
    var pinkExt = dist(lm[20], lm[0]) > dist(lm[18], lm[0]) * 1.15;
    var extCount = (idxExt ? 1 : 0) + (midExt ? 1 : 0) + (ringExt ? 1 : 0) + (pinkExt ? 1 : 0);
    var pinchD = dist(lm[4], lm[8]);
    if (pinchD < scale * 0.42 && !midExt && !ringExt) return 'pinch';
    if (extCount >= 3) return 'open'; // 열린 손바닥(open_palm): 대기 자세 — 번개 발사 없음
    if (extCount === 1 && idxExt && !midExt) return 'point';
    if (extCount === 0) return 'fist';
    return '';
  }

  function palmCenter(lm) {
    // 손바닥 중심: 손목(0)과 중지 뿌리(9)의 중간
    return { x: (lm[0].x + lm[9].x) / 2, y: (lm[0].y + lm[9].y) / 2 };
  }

  // 열린 손바닥(open)은 라벨을 띄우지 않는다 — 아무 기술도 나가지 않는 대기 자세.
  var GESTURE_LABEL = { fist: '✊ 썬더 해머!', pinch: '🤏 채집 / 먹이', point: '👉 던지기!', ult: '👊 천둥 강타!!' };

  /* ------------------------------ 손 뼈대 그리기 ------------------------------ */
  // lm: MediaPipe 정규화 랜드마크 21개({x,y,z} 0..1) → 캔버스에 뼈대·관절 마커를 그린다.
  function drawSkeleton(ctx, lm, W, H, mirrored) {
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
    // 1) 연결선: 어두운 테두리 → 손가락 색
    for (var pass = 0; pass < 2; pass++) {
      for (var c = 0; c < HAND_CONNECTIONS.length; c++) {
        var ai = HAND_CONNECTIONS[c][0], bi = HAND_CONNECTIONS[c][1];
        var a = pts[ai], b = pts[bi];
        ctx.strokeStyle = pass === 0 ? 'rgba(4,14,22,0.85)' : FINGER_COLORS[fingerOf(bi)];
        ctx.lineWidth = pass === 0 ? 10 : 5;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    // 2) 손바닥 반투명 채움 (손목–검지–중지–약지–소지 뿌리)
    var palmIdx = [0, 5, 9, 13, 17];
    ctx.fillStyle = 'rgba(127,232,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(pts[palmIdx[0]].x, pts[palmIdx[0]].y);
    for (i = 1; i < palmIdx.length; i++) ctx.lineTo(pts[palmIdx[i]].x, pts[palmIdx[i]].y);
    ctx.closePath(); ctx.fill();
    // 3) 관절 점 21개 (손끝은 크게 + 흰 테두리)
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
    // 4) 손끝 이름 (엄지~소지)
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
    // 5) 손목 배지
    var wr = pts[0];
    var wx = Math.max(36, Math.min(W - 36, wr.x));
    var wy = Math.min(H - 18, wr.y + 24);
    ctx.font = '800 13px Pretendard, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(4,14,22,0.82)';
    if (ctx.fillRect) ctx.fillRect(wx - 32, wy - 11, 64, 22);
    ctx.fillStyle = '#bff2ff';
    ctx.fillText('내 손 ✋', wx, wy + 0.5);
    ctx.restore();
    return true;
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
      // --- 손 뼈대 오버레이 ---
      var hc = el.handCanvas;
      if (hc) {
        var hx = hc.getContext ? hc.getContext('2d') : null;
        if (S.showSkeleton && hx) {
          hx.clearRect(0, 0, hc.width, hc.height);
          for (var k = 0; k < lms.length && k < 2; k++) drawSkeleton(hx, lms[k], hc.width, hc.height, S.mirrored);
        }
      }
      S.hasHand = lms.length > 0; S.handCount = lms.length;
      if (S.hasHand) {
        var lm = lms[0];
        var c = palmCenter(lm);
        var gesture = classify(lm);
        var px = S.mirrored ? 1 - c.x : c.x, py = c.y;
        if (lms.length >= 2) {
          var c1 = palmCenter(lms[1]);
          var W = hc ? hc.width : 390, H = hc ? hc.height : 844;
          var dpx = Math.sqrt(Math.pow((c.x - c1.x) * W, 2) + Math.pow((c.y - c1.y) * H, 2));
          if (dpx < Math.min(W, H) * 0.34) {
            gesture = 'ult'; // 두 손을 가까이 모으면 궁극기
            px = S.mirrored ? 1 - (c.x + c1.x) / 2 : (c.x + c1.x) / 2;
            py = (c.y + c1.y) / 2;
          }
        }
        S.lastLm = lm; S.lastPalm = { x: px, y: py };
        sendFrame(true, px, py, gesture, lms.length);
        if (gesture && gesture !== S.lastGesture && GESTURE_LABEL[gesture]) flashGesture(GESTURE_LABEL[gesture]);
        S.lastGesture = gesture || '';
      } else {
        S.lastLm = null; S.lastPalm = null;
        sendFrame(false);
        S.lastGesture = '';
      }
      S.hasHandPrev = S.hasHand;
    } catch (e) { /* 인식 프레임 오류는 무시 */ }
    S.busy = false;
  }

  // 개발자 콘솔/테스트용: AR.simulate('open', 0.5, 0.6) / AR.drawSkeleton(...)
  window.AR = {
    state: S,
    HAND_CONNECTIONS: HAND_CONNECTIONS,
    FINGER_COLORS: FINGER_COLORS,
    toggleCamera: function () { if (S.camOn) disableCamera(); else enableCamera(); },
    enableCamera: enableCamera,
    disableCamera: disableCamera,
    startWithCamera: startWithCamera,
    classifyLandmarks: classify,
    drawSkeleton: drawSkeleton,
    tickHands: handsLoop,
    simulate: function (g, x, y) {
      if (g) {
        S.lastGesture = g;
        if (GESTURE_LABEL[g]) flashGesture(GESTURE_LABEL[g]);
        sendFrame(true, x === undefined ? 0.5 : x, y === undefined ? 0.62 : y, g, 1);
      } else {
        S.lastGesture = '';
        sendFrame(false);
      }
    }
  };

  function boot() {
    injectStyle();
    injectUI();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
