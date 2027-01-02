# ⚡ 미디어파이프 썬더 해머 AR — 웹 AR 빌드 (v3 · 양손 쌍수)

실제 카메라 영상(HTTPS) 위에 **썬더 해머**와 **스톰 액스**, 번개·충격파·어둠의 무리가 나타나고,
**MediaPipe HandLandmarker(0.10.14, numHands: 2)** 가 **양손**의 21개 관절을 실시간 추적해
양손에 각각 무기를 들고 싸우는 핸드 제스처 AR 액션 게임입니다.

> 🤝 **v3 양손 쌍수(DUAL-WIELD)** — **오른손 = 썬더 해머(Thunder Hammer)**, **왼손 = 스톰 액스(Storm Axe)**.
> 두 무기 모두 이 게임만의 오리지널 이름/디자인입니다(타사 고유명사 0건 · 100% 절차적 아트, 외부 이미지 자산 0개).

---

## 🤝 양손 무기 — 실측 손맞춤 크기

| 손 | 무기 | 실측 크기 (손바닥 폭 기준) |
|---|---|---|
| 오른손 ✋ | **썬더 해머** — 룬이 새겨진 단조 강철 망치 | 전체 길이 **4.5 × 손바닥 폭**, 머리 폭 **2.2 × 손바닥 폭** |
| 왼손 🖐 | **스톰 액스** — 초승달 강철 폭풍 칼날 + 유기적 나무/뿌리 자루 + 청록 빛 림 + 가시 망치 등판 | 전체 길이 **5.0 × 손바닥 폭**(더 긴 자루), 머리 폭 **2.4 × 손바닥 폭** |

### 📏 웹에서 조사한 실제 비율 (출처)

**실제 망치/도끼 제품 치수**
- Wargear *War Hammer of the 15th Century* (원손 워해머 레플리카): **전체 길이 38 cm, 머리 폭 18.5 cm, 자루 슬리브 35 mm, 그립 지름 25 mm**, 한손용 자루 약 70 cm 옵션 — https://wargearshop.com/product/war-hammer-of-the-15th-century-reactoplast-metallic
- Celtic Web Merchant *16th century war hammer*: **전체 51.3 cm, 머리 15.24 cm, 그립 11.94 cm** — https://www.celticwebmerchant.com/en-us/products/gothic-war-hammer
- Celtic Web Merchant *16th c. German war hammer*: **전체 48 cm, 머리 20 cm, 그립 33 cm** — https://www.celticwebmerchant.com/en/16th-century-german-war-hammer.html
- Epic Armoury *Warhammer 85 cm* (LARP 2손급): 길이 85 cm, 머리 길이 18.5 cm, 머리 높이 16 cm, 머리 폭 7 cm, 핸들 둘레 10.5 cm(≈지름 3.3 cm) — https://epicarmoury.com/en-us/products/1597-warhammer-85cm
- Cold Steel *War Hammer CS90WHA*: 전체 76.2 cm, 머리 부분 18.7 cm, 타격면 3.8×3.8 cm — http://goknife.co.kr/product_view.html?p_no=12355

**사람 손 실제 치수**
- FAA 인체측정 자료: 손바닥 길이(손목→중지 MCP) 남 50백분위 **11.7 cm**(5% 10.3 / 95% 12.7), 여 **10.6 cm**; 손 길이 남 19.6 cm / 여 17.8 cm — https://hf.tc.faa.gov/hfds/download-hfds/hfds_pdfs/App_B_Tech_Ops_Anthropometrics.pdf
- CDC/NIOSH 3D 손 인체측정: **손 너비(hand breadth) 평균 84.5 mm**(중앙값 85), 손 길이 평균 178.1 mm — https://stacks.cdc.gov/view/cdc/188402/cdc_188402_DS1.pdf
- Polat et al. (18–25세 407명): 손 너비 남 81.0 mm / 여 73.5 mm, 손바닥 길이 남 108.9 mm / 여 97.2 mm — https://dergipark.org.tr/en/download/article-file/890727
- 멕시코 남성 2,613명: 손바닥 폭 평균 **8.77 cm**(중앙값 8.7), 손바닥 길이 평균 10.75 cm — https://nodo.confie.gob.mx/archivos/investigador/articulos/2934.pdf

**→ 게임에 적용한 비율 (코드 상수 `CFG.PALM_WIDTH_RATIO` / `HAMMER_FIT` / `AXE_FIT`)**
- 손바닥 폭 = **0.80 × 손바닥 길이(손목→중지 MCP)** — 8.5 cm ÷ 10.7 cm ≈ 0.79
- 썬더 해머: **머리 폭 = 2.2 × 손바닥 폭**(18.5 ÷ 8.5 ≈ 2.18), **전체 길이 = 4.5 × 손바닥 폭**(38 ÷ 8.5 ≈ 4.5), 그립 지름 2.5–3.3 cm ≈ 0.3–0.4 × 손바닥 폭
- 스톰 액스: **머리 폭 = 2.4 × 손바닥 폭**, **전체 길이 = 5.0 × 손바닥 폭** — 해머보다 자루가 0.5 × 손바닥 폭 더 길다
- 도형 비율도 맞춤: `drawHammer` 머리 폭 58 : 전체 길이 118 = **0.4915** ≈ 2.2 : 4.5 = 0.4889 / `drawStormAxe` 머리 폭 67 : 전체 길이 140 = **0.4786** ≈ 2.4 : 5.0 = 0.480

### 🎯 AR 카메라 동적 크기 맞춤 (`engine.js` `computeWeaponFit`)
- MediaPipe 손 21관절에서 **손바닥 길이 `palm = |landmark[0](손목) − landmark[9](중지 MCP)|`**(화면 높이 대비)와 **손 기울기 `tilt = atan2(dy, dx)`** 를 매 프레임 `handFrame` 으로 엔진에 넘깁니다.
- 엔진은 `palm × 0.80 = 손바닥 폭` → 무기 전체 길이 = `비율 × 손바닥 폭 × 화면높이` 로 `scale` 을 계산합니다(해머·액스 각각 그 손의 실측값).
- **화면 잘림 방지**: 최대 길이 해머 44% · 액스 50% (화면 높이 대비), 손이 화면 가장자리면 위/아래 남은 공간만큼도 제한(`clamped`), 최소 크기 하한 있음.
- **그립 고정**: 무기 도형의 그립 중심(`GRIP_Y = 7`)이 실제 손바닥 중심에 정확히 닿도록 `anchorAt` 이 원점을 보정하고, 손 기울기에 따라 무기를 `±0.95 rad` 범위로 기울입니다(`weaponGrip` 으로 검증).
- 오프라인(미니앱)은 손 실측이 없으므로 기본 비율(해머 0.122% · 액스 0.108% × 화면 높이)로 그립 중심을 가상 손에 맞춥니다.

### 🪞 손 방향(handedness) 판정과 미러 로직 (`ar-camera.js`)
- MediaPipe `HandLandmarker` 의 **handedness 라벨은 "미러된 셀피 입력"을 가정**하고 나옵니다.
- `detectForVideo(video)` 에는 **카메라의 미러되지 않은 원본 프레임**이 들어가므로, `physicalHandFromLabel()` 이 라벨을 **한 번 뒤집어** 실제 손을 판정합니다(전면·후면 동일).
  - 라벨 `Left` → 실제 **오른손(썬더 해머)** / 라벨 `Right` → 실제 **왼손(스톰 액스)**
- **화면 표시 미러는 전면 카메라(`facingMode: user`)일 때만** `#arVideo { transform: scaleX(-1) }` + 손 좌표·뼈대 `x → 1-x` 로 적용합니다.
  - 전면 셀피 화면 = 거울처럼 보이므로 **실제 왼손이 화면 왼쪽**에 나타나 스톰 액스를, **실제 오른손이 화면 오른쪽**에서 썬더 해머를 듭니다.
  - 후면 카메라는 미러 없음 — 라벨 뒤집기만 적용하므로 어느 카메라에서도 "화면에서 사용자의 실제 왼손 = 스톰 액스, 실제 오른손 = 썬더 해머"가 유지됩니다.
- handedness 가 비어 있는 폴백: 한 손이면 오른손(썬더 해머), 두 손이면 화면 왼쪽=왼손(스톰 액스)으로 근사합니다.
- **실제 손만 보임**: 카메라 AR 모드에서 손이 추적되면 그 손의 무기가 손에 자동 장착(`held`)되고, **가짜(카툰) 손은 엔진 `fakeHandHidden` 플래그 + 렌더 `fakeHandDrawn=false` 로 완전히 그리지 않습니다.** 손이 사라지면 0.35초 뒤 그 손의 무기만 사라집니다.

---

## ✋ v3 손 제스처 (손마다 독립 · 양손 동시)

| 손 동작 | 게임 동작 | 키보드 / 터치 버튼 (오프라인) |
|---|---|---|
| ⚡ **손을 화면 위쪽(위 36% 안)으로 올리기** | 하늘 번개가 무기 머리로 쏟아져 **저장**(`storedCharge` 0→100, 약 1.6초). 저장 중 적 데미지 0 · 궁극기 0 | `C` 꾹 / ⚡ 번개 저장 (길게 누르기) |
| 🔥 **손을 앞으로 내밀기** (검지 가리키기 · 손 확 밀기) — 저장된 번개가 있으면 | **저장 번개 발사**: 저장량 비례 대미지 **22 + 98×q (최대 120)** · 굵기·길이·넉백 비례 · 발사 후 저장 0 | `F` / 🔥 번개 발사 (또는 `E` 앞으로 번개) |
| 👉 내밀기 — 저장이 없으면 | 기존 **번개 빔 26 데미지** | `E` / 👉 앞으로 번개 |
| 🌀 **무기를 든 손으로 원을 그리듯 흔들기** | **회전 비행**: 최근 0.8초 궤적의 누적 회전각 ≥ 240° → 하늘로 비행(구름·속도선·소용돌이·포효) | `G` / 🌀 회전 비행 |
| ⚡ **공중에서 손을 확 아래로 내리기** (+dy 급강하) | **거대 원형 충격파** 68 데미지 + 균열·파편·쉐이크. **양손을 함께 내려찍으면 ⚡ 쌍둥이 충격파!** | `S` / ⚡ 내려찍기 |
| 🤏 레고손 (C자) / ✊ 주먹 / 💨 스윙 후 펴기 / 🚀 위로 확 올리기 | 기존 6 제스처 그대로: 소환 · 잡기 · 던지기 · 점프 비행 (AR·오프라인 공통, 손마다 독립) | `Q` `W` `R` `J` |

### ⚡ 저장 → 발사 수치 (`CFG`)
- `CHARGE_MAX 100`, `CHARGE_RATE 62%/s`(약 1.6초 완충), `CHARGE_ZONE_Y 0.36`(화면 위 36% 안)
- `FIRE_BASE_DMG 22` + `FIRE_BONUS_DMG 98 × q` → q=0.31이면 52, q=1이면 **120**
- `FIRE_KNOCK 0.04 + 0.24×q`(화면 폭 비례 넉백), 기절 `0.2+0.35q`초, 빔 길이 `1.05+0.55q`, 굵기 `0.65+1.35q`
- 저장(흡수)은 **적 데미지 0 · 궁극기 게이지 0** — 오직 `storedCharge` 만 채웁니다. 발사는 액티브 공격이라 궁극기 +14.
- **정지 상태(held 정지·planted·호버·공중 정지)는 저장 중이어도 적과 겹치면 데미지 0** (코어 테스트로 검증).

### 🌀 회전 비행 판정 (`updateSpin`)
- 무기별 최근 0.8초 위치 히스토리에서 무게중심을 구해 연속 벡터의 **부호 있는 회전각 합 |ΣΔθ| ≥ 240°(4.19 rad)**, 평균 반지름 ≥ 3% 화면 높이, 중심 통과(반지름 < 1.5%) 없음, 순간이동(>28% 높이) 시 리셋 → `doSpinFly`.
- 발동 시 `flying=true`(고도 0→1), 무기·손 소용돌이(`spinFlyT`), 구름 패럴랙스 + 고속 속도선, 비행 중 무기 10% 원근 확대, `spinRoar` SFX.
- 공중에서 손 `+dy` 속도 ≥ 2.2 화면높이/초 → 자동 `doSlam` (버튼/제스처 `slam` 도 동일).

### 🤝 쌍수 동시 내려찍기
- 왼손 액스·오른손 해머가 각각 독립적으로 `slamPending` 을 가집니다. 두 무기가 **0.3초 안에 0.45 화면 높이 이내**에서 내려찍으면 **쌍둥이 충격파**: 반지름 0.42 추가 충격파 링, 금빛·청록 이중 링, 번개 아크 6방향, 화면 섬광/쉐이크, +150점, `dualSlam` 이벤트·배너.
- 오프라인 **손 선택 칩**: `✋ 오른손 해머` → `🖐 왼손 액스` → `🤝 쌍수 동시!` 순환. 쌍수에서는 버튼 한 번으로 두 무기가 함께 소환·저장·발사·내려찍기.
- AR 카메라는 손 개수만큼 자동으로 그 손의 무기가 나타납니다(한 손만 보이면 그 무기만).

## 💥 궁극기 — 천둥 심판 (기존 유지)

- **충전**: 액티브 공격(`summon`·`beam`·`throw`·`slam`·`fire`)이 적에게 적중/격파할 때마다 게이지(0~100%). 기본 +12~14, 콤보 보너스 최대 +8, 격파 +8.
- **정지 상태 충전 0**: `held`·`planted`·호버·공중 정지는 게이지가 차지 않습니다. 번개 저장(흡수)도 게이지 0.
- **발동**: 100%에서 HUD **💥 천둥 심판** 버튼 / `U` / `Space` → 암전 + 하늘 번개 기둥 6줄 이상 + 전체 180 데미지 + 1.2초 기절 + 초광역 폭발. 게이지 0 리셋.
- 최고 점수·웨이브·콤보·총 격파는 `localStorage` `mpth.v1.*` 4키에 저장(새 키 없음).

## 👹 악당 웨이브 + 보스 (기존 유지)

- 🗡️ 쉐도우 러너 · 🤖 아머 브루트 · 🛸 타이탄 드론(상공 번개탄) · 👑 쉐도우 타이탄(3웨이브마다 보스)
- 5격파마다 웨이브 상승, 점수·콤보, 게임 오버 화면 **📋 공유 문구 복사**.

## 📦 파일 구성

```
mediapipe-thunder-ar-web/
  index.html      게임 페이지 (HUD: ❤️체력 · 🚀고도 · ⚡번개 저장 · 💥궁극기 · 손 선택 칩 · 9버튼 3×3)
  style.css       스타일 (모바일 390×844 · 데스크톱 1280×800 9버튼 한 줄)
  js/audio.js     절차적 Web Audio: chargeAbsorb·chargeFull·fireBlast·spinRoar + 기존 효과음
  js/art.js       절차적 Canvas2D 아트: drawHammer · drawStormAxe(신규) 등 (외부 이미지 0)
  js/engine.js    게임 로직: 쌍수 무기 2개 · 실측 손맞춤 · 저장/발사 · 회전 비행 · 쌍둥이 충격파
  js/render.js    렌더러 (카메라 투과 · 무기별 룬 오라 · chargeBolt · 소용돌이 · 가짜 손 숨김)
  js/ui.js        UI·입력·루프 (저장 홀드 버튼 · 손 선택 칩 · C/F/G 키)
  ar-camera.js    (웹 전용) getUserMedia + MediaPipe HandLandmarker 0.10.14 numHands: 2 · handedness/미러
  README.md       이 문서
```

- 게임 파일에는 외부 이미지·음원·폰트 URL이 전혀 없습니다. 인터넷이 필요한 것은
  `ar-camera.js` 가 손 인식용으로 불러오는 MediaPipe CDN 두 곳뿐입니다:
  - `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs` (+ wasm)
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- CDN 로드에 실패(오프라인)해도 카메라 영상 + 터치/키보드로 게임은 계속 동작합니다.

## 🚀 GitHub Pages 배포 방법 (HTTPS 필수)

> 브라우저는 **HTTPS(또는 localhost)** 에서만 카메라(`getUserMedia`)를 허용합니다.
> zip을 풀어 `index.html` 을 더블클릭(`file://`)하면 카메라 없이 초원 배경 + 손 선택 칩으로 동작합니다.

1. 이 zip을 압축 해제합니다.
2. GitHub에서 새 저장소(예: `mediapipe-thunder-ar`)를 만듭니다.
3. `mediapipe-thunder-ar-web/` **안의 파일들**을 저장소 **최상위(root)** 에 업로드합니다.
4. **Settings → Pages → Build and deployment** → Branch: `main / (root)` → Save.
5. 1~2분 뒤 `https://<내계정>.github.io/mediapipe-thunder-ar/` 접속.
6. 시작 화면에서 **📷 AR 카메라로 바로 시작** → 카메라 권한 허용.
7. 양손을 카메라에 보여주세요. **오른손에는 썬더 해머, 왼손에는 스톰 액스**가 실측 크기로 장착됩니다.

### 다른 HTTPS 호스팅도 OK
- Netlify Drop, Cloudflare Pages, Vercel — 같은 폴더를 그대로 올리면 됩니다.

## 🔧 카메라 아키텍처 (v3 검증 내용)

- `body.ar-camera-on #view { background: transparent !important; z-index: 1; }` — 라이브 카메라 `<video>` 가 캔버스 뒤에서 비침
- 카메라 모드에서는 매 프레임 `clearRect` 후 하늘·땅 배경을 그리지 않음 → 카메라 영상이 100% 투과
- **후면 카메라(environment)** 좌우 반전 없음 / **전면 카메라(user)** 만 `scaleX(-1)` + 손 좌표·뼈대 반전
- MediaPipe `HandLandmarker` **GPU delegate → 실패 시 CPU 자동 폴백**, `numHands: 2`, `camBusy` 더블클릭 가드,
  `playsInline/muted/autoplay` 프로퍼티·속성 모두 설정, 오류 시 실제 `err.name`·`message` 표시
- 우측 상단 도크(z-index 45): 📷 카메라 켜기/끄기 · ✋ 손 뼈대 ON/OFF(양손 뼈대 + 왼손/오른손 라벨) · 상태 메시지
- AR 모드에서는 오프라인 손 선택 칩을 숨기고, 손 감지로 무기가 자동 결정됩니다.

## 🩺 문제 해결

- **카메라 권한이 안 떠요**: 주소창 자물쇠 아이콘 → 카메라 허용. Brave 는 실드에서 카메라 차단 여부 확인.
- **손 인식이 안 돼요**: 첫 로드에 인터넷이 필요합니다(MediaPipe CDN). 상태 메시지에 `CPU 모드` 가 보이면 폴백으로 정상 동작 중입니다.
- **손 뼈대가 반대로 보여요**: 전면 카메라는 미러 모드가 자동 적용됩니다. 후면은 그대로(비반전)입니다. 무기 손(왼손=스톰 액스 / 오른손=썬더 해머)은 handedness 로 판정되므로 미러와 무관하게 유지됩니다.
- **무기가 커요/작아요**: 실제 손바닥 길이에 맞춰 자동으로 커지고 작아집니다(최대 해머 44% · 액스 50% 화면 높이). 손을 카메라 가까이 대면 커지고 멀리 하면 작아집니다.
- **화면이 어두워요**: 화면을 터치/클릭하면 오디오가 켜집니다(브라우저 자동재생 정책).
