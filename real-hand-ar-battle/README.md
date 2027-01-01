# ✋ 리얼 핸드 AR 배틀: 썬더 & 공룡섬 — 웹 AR 빌드

실제 카메라 영상(HTTPS) 위에 소나무·이끼 바위·썬더 해머·공룡이 나타나고,
**MediaPipe HandLandmarker(0.10.14)** 가 내 손 21개 관절을 실시간 추적해
손 모양만으로 썬더 해머 소환·던지기·궁극기·채집을 쓰는 AR 액션 게임입니다.

---

## ⚡ 두 가지 모드

| 모드 | 내용 |
|---|---|
| ⚡ 썬더 AR 배틀 | **아이기스 가드**(방패 전사) · **크롬 메카**(호버 메카)가 나무·바위 사이를 누비며 습격. 해머와 천둥 강타로 격파 (5격파마다 웨이브 상승) |
| 🦖 공룡섬 AR 생존 | 🍎로 **트리케라톱스** 길들이기(하트 미터 3번), **벨로시랩터·티라노사우루스**(육식, 길들이기 0%)에게서 살아남기. ⚡ **번개 전사**(해머·천둥 강타) 또는 🧑 **기본 사람**(주먹 밀치기·회피·조명탄·모닥불) 중 골라 플레이 (하루/밤 cycle, 생존 일수 기록) |

상단 알약 버튼 하나로 모드를 바로 바꿉니다.

## ✋ 손 제스처 (카메라 AR 모드)

| 손 모양 | 동작 | 키보드/터치 대체 |
|---|---|---|
| ✊ 주먹 | **썬더 해머 소환**(손으로 날아와 CLANG!) · 박힌 해머 회수 · 손에 쥔 채 강타 | `R` / ✊ 해머 |
| 👉 손 뻗기(검지) | 해머 던지기(적/바닥에 박힘, 회수 전까지 번개 지직) · 공룡 모드에선 **조명탄** | `J`·`Space` / 👉 |
| ✋ 손바닥 펴기 | 편안히 편 **대기 자세** — 손에서 번개가 나가지 않고 뼈대만 또렷하게 보여요 | (없음) |
| 👊 두 손 모으기 | 하늘에서 떨어지는 **천둥 강타** 궁극기 (충전 100%, 광역 95 피해) | `E` / 👊 |
| 🤏 핀치(집기) | 트리케라톱스에게 🍎 먹이 주기 · 나무(🪵)/바위(🪨) 채집 | `C` / 🤏 |

- 공룡 모드 자원: `🪵 나무 2 → 🧨 조명탄`, `🪵3 + 🪨2 → 🔥 모닥불` (모닥불 근처에선 육식 공룡이 쫓겨나요)
- 화면 안 **큰 터치 버튼**(썬더 3개: ✊ 해머 · 👉 던지기 · 👊 강타 / 공룡 4개: + 🤏 채집)과 **키보드**로도 똑같이 조작할 수 있고, 화면을 끌면 가상 손이 따라옵니다.

## 🎨 배경 · 👹 악당 · 🛠 악당 만들기 · 🧑 캐릭터 전환

- **🎨 배경** 칩: `밤 소나무 숲`(기본) · `폭풍 폐허 도시` · `붉은 화산 협곡` · `맑은 정글 해변` · `타이탄 우주 제단`. 카메라 AR 중에는 실제 카메라 영상이 그대로 비쳐 배경은 그려지지 않습니다.
- **👹 악당** 칩: `아이기스 가드` · `크롬 메카` · `타이탄 로드`(보랏빛 우주 워로드, 황금 6보석 건틀렛) · `거대 티라노` · `혼합 웨이브` · `내 악당` 중 선택해 등장 악당을 정합니다.
- **🛠 악당 만들기** 탭: 이름 · 몸체(전사/로봇/공룡/타이탄) · 색깔 6종 · 무기/특징(에너지 방패/레이저 포/화염 뿔/황금 건틀렛) · 크기(보통/거대 보스)를 고르고 미리보기를 확인한 뒤 `⚡ 바로 소환!`. 내 악당은 `localStorage`의 `rhab.customVillain.v1`에 저장됩니다.
- **⚡ 번개 전사 ↔ 🧑 기본 사람** (공룡섬 모드 전용 캐릭터 pill): 기본 사람은 갑옷 없는 캐주얼 소매 손으로, 해머 대신 `✊ 주먹` 밀치기와 `🏃 회피`(무적)를 쓰며 채집·먹이·조명탄·모닥불로 살아남습니다. 썬더 배틀에서는 항상 번개 전사입니다.
- 카메라 AR 중에도 터치 버튼/키보드는 그대로 동작합니다.

## 📦 파일 구성

```
real-hand-ar-battle-web/
  index.html      게임 페이지
  style.css       스타일
  js/audio.js     절차적 Web Audio (외부 음원 0개)
  js/art.js       절차적 Canvas2D 아트 (외부 이미지 0개)
  js/engine.js    게임 로직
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
> zip을 풀어 `index.html` 을 더블클릭(`file://`)하면 카메라 없이 숲 배경으로만 동작합니다.

1. 이 zip을 압축 해제합니다.
2. GitHub에서 새 저장소(예: `real-hand-ar-battle`)를 만듭니다.
3. `real-hand-ar-battle-web/` **안의 파일들**(index.html, style.css, js/, ar-camera.js)을
   저장소 **최상위(root)** 에 업로드합니다. (`index.html` 이 저장소 루트에 오게)
   ```bash
   git init
   git add index.html style.css js ar-camera.js README.md
   git commit -m "리얼 핸드 AR 배틀 웹 AR"
   git branch -M main
   git remote add origin https://github.com/<내계정>/real-hand-ar-battle.git
   git push -u origin main
   ```
4. 저장소 **Settings → Pages → Build and deployment** 에서
   **Source: Deploy from a branch**, **Branch: main / (root)** 을 선택하고 Save.
5. 1~2분 뒤 `https://<내계정>.github.io/real-hand-ar-battle/` 에 접속합니다.
6. 시작 화면에서 **📷 AR 카메라로 바로 시작** 을 누르고 카메라 권한을 **허용**합니다.
   (또는 일반 시작 후 우측 상단 **📷 카메라 AR** 버튼)
7. 손을 카메라에 보여주세요. 손 21개 관절 뼈대가 화면에 그려지고, 손 모양으로 기술이 나갑니다.

### 다른 HTTPS 호스팅도 OK
- Netlify Drop (폴더를 끌어다 놓기), Cloudflare Pages, Vercel — 모두 같은 폴더를 그대로 올리면 됩니다.

## 🔧 카메라 아키텍처 (v3 검증 내용)

- `body.ar-camera-on #view { background: transparent !important; z-index: 1; }` — 라이브 카메라 <video> 가 캔버스 뒤에서 비침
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
