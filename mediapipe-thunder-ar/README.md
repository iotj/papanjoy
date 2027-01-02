# ⚡ 썬더 해머 AR — 웹 AR 빌드 (v4 · 양손 쌍수 · 사방 포위 · 음성 소환)

실제 카메라 영상(HTTPS) 위에 **썬더 해머**와 **스톰 액스**, 번개·충격파·어둠의 무리가 나타나고,
**MediaPipe HandLandmarker(0.10.14, numHands: 2)** 가 **양손**의 21개 관절을 실시간 추적해
양손에 각각 무기를 들고 싸우는 핸드 제스처 AR 액션 게임입니다.

> 🤝 **v3 양손 쌍수(DUAL-WIELD)** — **오른손 = 썬더 해머(Thunder Hammer)**, **왼손 = 스톰 액스(Storm Axe)**.
> 두 무기 모두 이 게임만의 오리지널 이름/디자인입니다(타사 고유명사 0건 · 100% 절차적 아트, 외부 이미지 자산 0개).
>
> 🥊 **v4 업데이트** — ① **더 어려운 난이도**: 적 체력·공격력·속도·스폰 주기 전면 상향 + 웨이브 스케일(+16%/웨이브 HP)
> ② **적 더 많게**: 웨이브당 8격파 · 동시 적 최대 10명(4+웨이브/2) ③ **사방 포위**: 화면 가장자리 7방향 스폰 + 가장자리 위협 표시
> ④ **체력 회복 대폭 하향**: 12초 무피격 뒤 0.5/s(기존 6초 뒤 2.5/s) · 웨이브 클리어 +3 HP ⑤ **브롤스타즈식 느린 궁극기**: 적중 1회 +3~4, 콤보 +1 상한, 격파 +2 → 빔 26회/슬램 21회 만에 100%
> ⑥ **🎤 음성 무기 소환**: 레고손 상태에서 "스톰" → 스톰 액스 · "묠" → 썬더 해머 (왼손·오른손 무관 · 1탭 대체 버튼 포함)
> ⑦ **아빠 5종 2D Canvas 그래픽 팁**: 사전 베이크 금속/룬 노이즈 · 바닥 돌 균열 · 파티클(shard·arc·dust) · 사전 베이크 소프트 섀도(shadowBlur 0) · 모션 블러 · 잉크 외곽선/림 라이트/컬러 그레이드(카메라 피드는 그대로 맑게!)
>
> 📛 게임 이름은 **「썬더 해머 AR」** 입니다. 마블 상표 0건 — 음성 명령 매칭기만 한국어 발음 "스톰"/"묠"을 알아듣습니다.
> 🖼️ **외부 이미지 자산 0개** (전부 Canvas2D 절차적 아트).
>
> 📷 **v4 후속(카메라·거울·내려찍기)** — ① **맥북/데스크톱 웹캠 기본 거울**: `facingMode !== 'environment'` 이면 `mirror = true`
> (데스크톱 웹캠은 `getSettings().facingMode` 가 비어 있어도 좌우 반전!) · 후면(`environment`)만 비반전
> ② **🪞 좌우 반전(거울 ON/OFF)** 버튼 · **🔄 카메라 전환**(전면 ↔ 후면, `audio:false`, 카메라 1개 기기는 기존 화면 유지 + 토스트)
> ③ **망치 머리를 아래로 뒤집으면 내려찍기**: 손끝 방향이 위 기준 120° 이상 아래(`CFG.SLAM_TILT_ANGLE = 2.1rad`)면
> 지면·공중 모두에서 즉시 ⚡ 내려찍기 충격파 (기존 급강하 제스처와 함께 동작, 상승 에지 1회).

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

## 💥 궁극기 — 천둥 심판 (v4: 브롤스타즈식 느린 충전)

- **충전(v4)**: 액티브 공격(`summon`·`beam`·`throw`·`slam`·`fire`)이 적에게 적중/격파할 때마다 게이지(0~100%).
  적중 1회당 기본 **+3(`summon`·`beam`·`throw`) / +4(`slam`·`fire`)**, 콤보 보너스는 **최대 +1**, 격파 +2.
  → **빔/던지기 연속 26회**, **내려찍기/저장 발사 연속 21회**를 맞혀야 100% (v3은 5~7회였음).
- **정지 상태 충전 0**: `held`·`planted`·호버·공중 정지는 게이지가 차지 않습니다. 번개 저장(흡수)도 게이지 0.
- **발동**: 100%에서 HUD **💥 천둥 심판** 버튼 / `U` / `Space` → 암전 + 하늘 번개 기둥 6줄 이상 + 전체 180 데미지 + 1.2초 기절 + 초광역 폭발. 게이지 0 리셋.
- 최고 점수·웨이브·콤보·총 격파는 `localStorage` `mpth.v1.*` 4키에 저장(새 키 없음).

## 🎤 음성 무기 소환 (v4 · 왼손·오른손 상관없이)

- **Web Speech API** (`window.SpeechRecognition || window.webkitSpeechRecognition`) · `lang: 'ko-KR'` · `continuous: true` · `interimResults: true`.
- 카메라 `getUserMedia` 는 줄곧 **`audio: false`** — 음성은 별도 Web Speech API 만 씁니다(음성 파일 없음).
- **규칙**: 어느 손이든 **🤏 레고손(소환 대기) 상태**일 때
  - **"스톰"** ("스톰!", "스톰 액스" 등 스톰으로 시작하는 발음) → **스톰 액스**가 그 손으로 날아온다
  - **"묠"** ("묠!", "몰", "멸" 등 묠·몰·멸 발음) → **썬더 해머**가 그 손으로 날아온다
  - 레고손 상태가 아니거나 다른 말이면 아무 일도 일어나지 않는다 (`voiceNoReady` / `voiceIgnored`).
- 레고손 대기 창: `CFG.LEGO_READY_T = 5초` (🤏 버튼/Q 키/AR 레고손 제스처로 전지, AR는 그 손에 `handSide` 로 배정되어 그 손을 향해 날아가 자동 장착).
- **live 상태 필**: `🎤 듣는 중...` / `최근 인식: "스톰" → 스톰 액스 소환!`
- **1탭 대체 버튼**: **"스톰" 소환** · **"묠" 소환** — Web Speech API 가 없는 Pickle 미니앱 WebView·브라우저에서도 100% 플레이·테스트 가능.
- 음성 인식 정규화: 공백·문장부호 제거 후 부분 문자열 판정 (스톰 → axe, 묠/몰/멸 → hammer).

## 🥊 v4 난이도 — 사방 포위 · 적 더 많게 · 낮은 HP 회복

| 항목 | v3 | v4 |
|---|---|---|
| 🗡️ 쉐도우 러너 | 44 HP · 8 dmg · 0.075 | **58 HP · 11 dmg · 0.092** (전진 0.066) |
| 🤖 아머 브루트 | 95 HP · 12 dmg · 0.042 | **130 HP · 16 dmg · 0.054** |
| 🛸 타이탄 드론 | 62 HP · 9 dmg · 0.090 · 2.4s | **78 HP · 12 dmg · 0.112 · 1.85s** (탄속 0.85s) |
| 👑 쉐도우 타이탄 | 320 HP · 16 dmg | **400 HP · 22 dmg** (웨이브 3 = 528 HP) |
| 웨이브 스케일 | +14% HP/웨이브 | **+16% HP · +6% 공격 · +5% 속도 /웨이브** |
| 격파 목표 | 웨이브당 5격파 | **웨이브당 8격파** |
| 동시 적 상한 | 3+(웨이브-1)/2 · 최대 5 | **4+웨이브/2 · 최대 10** |
| 스폰 간격 | 3.4−0.2×웨이브 (최소 1.25s) | **2.2−0.16×웨이브 (최소 0.7s)** |
| 적 근접 공격 주기 | 2.2s (보스 2.4s) | **1.65s (보스 1.9s)** |
| 플레이어 무적 | 0.7s | **0.55s** |
| 패시브 HP 회복 | 6s 뒤 2.5/s | **12s 뒤 0.5/s** |
| 웨이브 클리어 회복 | +8 HP | **+3 HP** |

- **사방 포위(360°)** : `CFG.SPAWN_ZONES` 7방향 — `top`·`upperLeft`·`upperRight`·`left`·`right`·`lowerLeft`·`lowerRight`.
  가장 한산한 방향을 골라 스폰 → 생성 순간 **가장자리 위협 표시**(펄스 링 + 잉크 외곽 셰브론 3겹, `G.threats`, 1.5초)로 미리 예고.
  적은 플레이어(손)를 중심으로 **원형 링(`ATK_RING 0.115 · BOSS 0.15 · DRONE 0.25`)** 으로 접근 → 링 주변을 맴돌며 공격한다.
- **방치(무입력) 시 15초 안에 쓰러짐** (코어 테스트로 검증).

## 📷 v4 후속 — 거울(미러) · 카메라 전환 · 망치 뒤집어 내려찍기

- **거울 기본값** (`ar-camera.js` `facingInfo(settings, label)`):
  - `facingMode === 'environment'` → `mirror = false` (후면 카메라 비반전)
  - 그 밖(=`user`/`front`/**비어 있음**) → `mirror = true` — **맥북·데스크톱 웹캠은 `facingMode` 가 `undefined` 라도 거울처럼 좌우 반전**된다.
  - `facingMode` 가 없을 때만 라벨로 보조 판정: `back/rear/후면` → 비반전, `front/user/전면` → 거울.
- **🪞 좌우 반전(거울 ON/OFF) 버튼** (`#arMirrorBtn`): 수동 토글(`mirrorOverride`). 영상 `scaleX(-1)`(body `ar-camera-user`), 손 좌표 `px → 1-px`, 뼈대 드로잉, `handGeometry.tilt` 의 좌우 성분만 반전.
  **`physicalHandFromLabel()`(MediaPipe 라벨 반전 판정)은 거울과 무관** → 왼손 = 스톰 액스 · 오른손 = 썬더 해머 가 항상 유지된다.
- **🔄 카메라 전환 버튼** (`#arFlipBtn`): `S.facing` 의 반대(`user` ↔ `environment`)를 `facingMode: { ideal }` + **`audio: false`** 로 다시 열어 스트림 교체(구 스트림은 새 스트림이 확인된 뒤 정지). 전환 후 `mirrorOverride` 초기화(자동 거울 규칙 재적용) · 손 추적 리셋 · 라벨 `🔄 전면/후면 카메라로 전환!`.
  같은 카메라만 있는 기기(`deviceId`/라벨 동일, 또는 같은 `facing` 모드)에서는 새 스트림을 정리하고 **기존 화면 유지 + 짧은 토스트**(`이 기기에는 다른 카메라가 없어요`).
- **망치 머리 아래 → 내려찍기** (`engine.js`):
  - `hand.tilt = atan2(vy, ±vx)` (손목[0]→중지MCP[9], 화면 y 아래 = +). 위쪽 0° · 아래쪽 180° 로 환산: `fromUp = π/2 + asin(sin(tilt))`.
  - `fromUp ≥ CFG.SLAM_TILT_ANGLE (2.1 rad ≈ 120°)` 이면 `isHeadDown(hand) = true` → `checkHandSlam()` 이 **상승 에지**에서 `doSlam(weapon)`.
  - 공중이 아니어도 바로 내려찍기: 잠깐 떠올라(`G.flying = true`, `G.alt ≥ AIR_MIN`) 즉시 착지 충격파. 왼손 스톰 액스도 동일. 무기 표시 각도 한계도 ±0.95 → ±2.35 rad 로 넓혀 뒤집힌 손에서 무기가 실제로 아래를 향한다.
  - 오프라인(가상 손)은 `tilt = null` → `isHeadDown = false` (오발동 없음).

## 🎨 v4 그래픽 — 아빠(@jhweb)님 5종 2D Canvas 팁

1. **절차적 노이즈(사전 베이크)**: `HAMMER_NOISE`·`AXE_NOISE` 미세 스크래치/스페클을 머리 안쪽에 클리핑해 그림 · 오프라인 숲 바닥에 `GROUND_CRACKS`(돌 균열) + `GROUND_PEBBLES`(자갈) — **카메라 AR 모드에서는 바닥 배경 자체를 그리지 않는다**.
2. **파티클(경량·상한)**: `shard`(날아가는 파편) · `arc`(잠류 전기 아크) · `dust`(먼지 연기) + 기존 `spark` — `CFG.MAX_FX = 150` 상한.
3. **소프트 섀도(사전 베이크)**: `art.drawSoftShadow` — 64×32 라디얼 스프라이트를 한 번 만들어 `drawImage` (헤드리스/미지원은 그라디언트 폴백). **`ctx.shadowBlur` 0건**. 적(아이기스·메카·타이탄) + 오프라인 프롭 아래 적용.
4. **모션 블러**: 무기 스윙/회전 스미어 궤적(`w.smear` 링 버퍼 4샘플) + 번개 빔 잔광(`G.beamGlows`).
5. **컬러 그레이드 + 잉크 외곽선/림 라이트**: 오프라인 전용 쿨섀도→웜하이라이트 그라디언트(카메라 모드에서는 미적용 — **카메라 피드 맑게 유지**), 무기·적·충격파 링에 굵은 잉크 외곽선 + 청록/금빛 림 하이라이트.

### 🔍 v4 아트 웹 검색 참고 (실제 제품/사적 자료 — 이미지 복사 없이 도형 참고만)
- **Viking bearded axe (Skeggøx)**: 아래로 길게 빠지는 "수염(beard)" 칼날 + 뚜렷한 안쪽 곡선, 외날(초승달) 절삭면 · 매끈 반짝이는 베벨 — https://texasmetalmakers.com/products/celtic-knotwork-viking-axe-hand-forged-bearded-battle-axe-with-carved-handle · https://vikingbladecrafts.com/products/hand-forged-viking-bearded-axe-30-urnes-style-knotwork-carved-ashwood
- **Norse knotwork(Urnes) 음각 + 교차 가죽 랩 + 놋쇠 못 + 단조 해머드 텍스처** — https://www.medievalcollectibles.com/product/knotwork-visage-bearded-viking-axe/ · https://relicandreel.com/products/norse-serpent-viking-axe-hand-forged-1075-steel-bearded-axe-rosewood-handle
- **Nordic battle hammer**: 머리 약 120×50×50mm(비율 약 2.4:1) · 한쪽은 도끼날형 타격면, 반대쪽은 직선 스파이크, 머리 위 쐐기 + 룬/매듭 음각 — https://www.norsegarde.com/en-dk/products/handforged-nordic-hammer-valkyrie · https://www.norsegarde.com/en-se/products/handforged-nordic-hammer-odin
- **중세 전투망치(노르웨이 문화역사박물관 소장품)**: 머리·스파이크(tenformet)·자루·가죽 감음 구조 — https://digitaltmuseum.no/0210212027945/stridshammer
- → 반영: 액스 칼날의 수염 실루엣 유지 + 이중선 매듭 음각 + 칼라 아래 교차 가죽 랩·리벳 · 해머 머리 위 쐐기 + 칼라 놋쇠 리벳 · 양 무기 머리 사전 베이크 단조 노이즈.

## 📦 파일 구성

```
mediapipe-thunder-ar-web/
  index.html      게임 페이지 (HUD: ❤️체력 · 🚀고도 · ⚡번개 저장 · 💥궁극기 · 손 선택 칩 · 9버튼 3×3 · 🎤음성 도크)
  style.css       스타일 (모바일 390×844 · 데스크톱 1280×800 9버튼 한 줄)
  js/audio.js     절차적 Web Audio: chargeAbsorb·chargeFull·fireBlast·spinRoar + 기존 효과음
  js/art.js       절차적 Canvas2D 아트: drawHammer · drawStormAxe · drawSoftShadow · 노이즈 테이블 (외부 이미지 0)
  js/engine.js    게임 로직: 쌍수 무기 2개 · 실측 손맞춤 · 저장/발사 · 회전 비행 · 쌍둥이 충격파 · 사방 포위 · 음성 파서
  js/render.js    렌더러 (카메라 투과 · 무기별 룬 오라 · chargeBolt · 소용돌이 · 가짜 손 숨김 · 위협 표시 · 모션 블러)
  js/ui.js        UI·입력·루프 (저장 홀드 버튼 · 손 선택 칩 · C/F/G · 🎤 음성 Web Speech 연동)
  ar-camera.js    (웹 전용) getUserMedia(audio:false) + MediaPipe 0.10.14 numHands: 2 · handedness · 거울 기본값 · 카메라 전환 · 좌우 반전
  README.md       이 문서
```

- **게임 파일에는 외부 이미지·음원·폰트 URL이 전혀 없습니다(외부 이미지 자산 0개).**  
  인터넷이 필요한 것은 `ar-camera.js` 가 손 인식용으로 불러오는 **MediaPipe `0.10.14` CDN 3곳**뿐입니다:
  - `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs` (비전 모듈)
  - `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm` (WASM 런타임 디렉터리)
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task` (손 랜드마크 모델)
- **오프라인 자동 폴백**: 위 CDN 로드에 실패해도(오프라인/방화벽) `ar-camera.js` 는 조용히 실패하고 카메라 영상 + 터치/키보드/음성(지원 시)/1탭 소환 버튼으로 게임은 그대로 동작합니다. 미니앱(오프라인) 빌드는 아예 CDN을 부르지 않고 100% 오프라인입니다.
- **마블 상표 0건**: 게임 파일·UI·문서의 무기 이름은 모두 이 게임 오리지널('썬더 해머'·'스톰 액스')이며 Marvel 고유명사는 한 건도 없습니다. 코드의 한국어 발음 매칭기(voiceParse)만 "스톰"/"묠" 발음을 알아듣습니다.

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
