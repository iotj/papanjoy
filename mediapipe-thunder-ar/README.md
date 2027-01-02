# ⚡ 미디어파이프 썬더 해머 AR — 웹 AR 빌드

실제 카메라 영상(HTTPS) 위에 **썬더 해머**와 번개·충격파·어둠의 무리가 나타나고,
**MediaPipe HandLandmarker(0.10.14)** 가 내 손 21개 관절을 실시간 추적해
손 제스처 6종으로 싸우는 핸드 제스처 AR 액션 게임입니다.

---

## ✋ 손 제스처 6종

| 손 모양 / 동작 | 게임 동작 | 키보드 / 터치 버튼 |
|---|---|---|
| 🤏 **레고손** (엄지·검지를 C자로 반쯤 오므린 손) | 화면 밖/바닥의 **썬더 해머가 번개 꼬리를 달고 손으로 날아옴** (`summoning`) | `Q` / 🤏 레고손 소환 |
| ✊ **잡기** (주먹) | 날아오는/가까운 해머가 **손에서 멈추며 장착** (`held`) | `W` / ✊ 잡기 |
| 👉 **앞으로 내밀기** (검지로 가리키기 또는 손을 카메라 쪽으로 확 밀기) | 내민 방향으로 **굵은 직선 번개 빔** 발사 — 악당 데미지 + 스파크 | `E` / 👉 앞으로 번개 |
| 💨 **던지기** (빠른 손 스윙 후 펴기) | 그 방향으로 해머가 **회전하며 날아가 악당 타격** 후 땅에 꽂힘(`planted`). 다시 레고손으로 소환 가능 | `R` / 💨 던지기 |
| 🚀 **점프 / 비행** (손을 화면 위로 확 올리기) | 하늘로 날아오름 — 공중 부양 + 번개 오라 + 구름 패럴랙스 + 고도 게이지 | `J` / 🚀 점프 비행 |
| ⚡ **내려찍기 충격파** (공중에서 손을 아래로 확 내리치기) | 거대 원형 푸른 **충격파 폭발** + 카메라 쉐이크 + 땅 균열 + 광역 넉백·대폭 데미지 | `S` / ⚡ 내려찍기 |

### 🛑 핵심 규칙 — "망치가 가만히 있으면 악당 피 안 닳아"
- 망치가 **손에 들고 가만히 있거나(`held` 정지), 바닥에 꽂혀 있거나(`planted`), 공중에 정지해 있거나, 레고손 소환 후 손옆에서 멈춘 상태**에는 악당과 겹쳐 있어도 **데미지 0**입니다.
- 오직 **소환 비행 중 / 던져 날아가는 중 / 앞으로 내밀어 번개 발사 중 / 공중 내려찍기 충격파** 같은 **액티브 공격 판정**일 때만 악당 HP가 닳습니다.
- `tests/mediapipe-thunder-ar/test-core.js`의 정지 상태 딜 0 검증 + 15초 랜덤 플레이 불변식 테스트로 확인합니다.

## 👹 악당 웨이브 + 보스

- 🗡️ **쉐도우 러너** · 🤖 **아머 브루트** · 🛸 **타이탄 드론**(상공에서 번개탄) · 👑 **쉐도우 타이탄**(웨이브 3마다 보스)
- 5격파마다 웨이브 상승, 점수·콤보·최고 콤보, 최고 기록은 `localStorage`의 `mpth.v1.*` 키에 저장, 게임 오버 화면에서 **📋 공유 문구 복사**(`execCommand('copy')`).

## 🎨 연출 · UI

- 밤 폭풍 초원 배경(오프라인) · 굵고 번쩍이는 번개 볼트 · 금속 망치 회전 궤적 · 내려찍기 충격파 링 + 땅 균열 + 파편 · 화면 섬광/쉐이크
- **Web Audio 절차적 사운드**(외부 음원 0개): 망치 소환 웅— / 쇳소리 CLANG 잡기 / 찌직 번개 발사 / 휙 던지기 / 쾅—! 내려찍기 충격파 천둥
- 모바일 390×844 · 데스크톱 1280×800 반응형, 현재 손 제스처 상태 뱃지(🤏 레고손 → ✊ 잡기 → 👉 번개 / 🚀 공중 → ⚡ 충격파), 가로 넘침 0

## 📦 파일 구성

```
mediapipe-thunder-ar-web/
  index.html      게임 페이지
  style.css       스타일
  js/audio.js     절차적 Web Audio (외부 음원 0개)
  js/art.js       절차적 Canvas2D 아트 (외부 이미지 0개)
  js/engine.js    게임 로직 (액티브 판정 / 정지 상태 딜 0)
  js/render.js    렌더러 (카메라 모드에서 배경 투과)
  js/ui.js        UI·입력·루프
  ar-camera.js    (웹 전용) getUserMedia + MediaPipe HandLandmarker 0.10.14
  README.md       이 문서
```

- 게임 파일에는 외부 이미지·음원·폰트 URL이 전혀 없습니다. 인터넷이 필요한 것은
  `ar-camera.js` 가 손 인식용으로 불러오는 MediaPipe CDN 두 곳뿐입니다:
  - `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs` (+ wasm)
  - `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- CDN 로드에 실패(오프라인)해도 카메라 영상 + 터치/키보드로 게임은 계속 동작합니다.

## 🚀 GitHub Pages 배포 방법 (HTTPS 필수)

> 브라우저는 **HTTPS(또는 localhost)** 에서만 카메라(`getUserMedia`)를 허용합니다.
> zip을 풀어 `index.html` 을 더블클릭(`file://`)하면 카메라 없이 초원 배경으로만 동작합니다.

1. 이 zip을 압축 해제합니다.
2. GitHub에서 새 저장소(예: `mediapipe-thunder-ar`)를 만듭니다.
3. `mediapipe-thunder-ar-web/` **안의 파일들**(index.html, style.css, js/, ar-camera.js)을
   저장소 **최상위(root)** 에 업로드합니다. (`index.html` 이 저장소 루트에 오게)
   ```bash
   git init
   git add index.html style.css js ar-camera.js README.md
   git commit -m "미디어파이프 썬더 해머 AR 웹 AR"
   git branch -M main
   git remote add origin https://github.com/<내계정>/mediapipe-thunder-ar.git
   git push -u origin main
   ```
4. 저장소 **Settings → Pages → Build and deployment** 에서
   **Source: Deploy from a branch**, **Branch: main / (root)** 을 선택하고 Save.
5. 1~2분 뒤 `https://<내계정>.github.io/mediapipe-thunder-ar/` 에 접속합니다.
6. 시작 화면에서 **📷 AR 카메라로 바로 시작** 을 누르고 카메라 권한을 **허용**합니다.
   (또는 일반 시작 후 우측 상단 **📷 카메라 AR** 버튼)
7. 손을 카메라에 보여주세요. 손 21개 관절 뼈대가 그려지고, 손 모양으로 기술이 나갑니다.

### 다른 HTTPS 호스팅도 OK
- Netlify Drop (폴더를 끌어다 놓기), Cloudflare Pages, Vercel — 모두 같은 폴더를 그대로 올리면 됩니다.

## 🔧 카메라 아키텍처 (v3 검증 내용)

- `body.ar-camera-on #view { background: transparent !important; z-index: 1; }` — 라이브 카메라 `<video>` 가 캔버스 뒤에서 비침
- 카메라 모드에서는 매 프레임 `clearRect` 후 하늘·땅 배경을 그리지 않음 → 카메라 영상이 100% 투과
- **후면 카메라(environment)** 는 좌우 반전 없음 / **전면 카메라(user)** 만 `scaleX(-1)` + 손 뼈대 좌표도 함께 반전
- MediaPipe `HandLandmarker` **GPU delegate → 실패 시 CPU 자동 폴백**, `camBusy` 더블클릭 가드,
  `playsInline/muted/autoplay` 프로퍼티·속성 모두 설정, 오류 시 실제 `err.name`·`message` 표시
- 우측 상단 도크(z-index 45): 📷 카메라 켜기/끄기 · ✋ 손 뼈대 ON/OFF · 상태 메시지

## 🩺 문제 해결

- **카메라 권한이 안 떠요**: 주소창 자물쇠 아이콘 → 카메라 허용. Brave 는 실드에서 카메라 차단 여부 확인.
- **손 인식이 안 돼요**: 첫 로드에 인터넷이 필요합니다(MediaPipe CDN). 상태 메시지에 `CPU 모드` 가 보이면 폴백으로 정상 동작 중입니다.
- **손 뼈대가 반대로 보여요**: 전면 카메라는 미러 모드가 자동 적용됩니다. 후면은 그대로(비반전)입니다.
- **화면이 어두워요**: 화면을 터치/클릭하면 오디오가 켜집니다(브라우저 자동재생 정책).
