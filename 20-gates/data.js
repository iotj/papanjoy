/* =========================================================
   20개의 관문 v3 — 데이터 (관문 20개 · 피부 12 · 머리스타일 13×색 11 · 옷장 팩 10 · 공용 파츠 · 배경 · 포즈 · 필터 · 이름)
   재화(코인·보석·에너지) 없음. 옷장 팩 이름은 화면에 표시하지 않는다.
   ========================================================= */
'use strict';

const DEFAULT_CHAR = {
  gender: 'f', age: 'teen', theme: 'f_princess', tone: 0,
  skin: 'peach', face: 'round', eyes: 'round', eyeColor: 'brown', lash: 'soft', blush: 'peach', mouth: 'smile',
  hair: 'bob', hairColor: 'brown', bangs: 'see',
  top: 'a', bottom: 'a', outer: 'a', shoes: 'a',
  headwear: 'a', accessory: 'a', prop: 'a', wings: 'a',
  effect: 'petal', zone: 'sakura'
};

/* ---------------- 피부색 12종 (base 스프라이트: base / base_beige / base_<v>) ---------------- */
const SKINS = [
  { v: 'ivory',    name: '맑은 아이보리',  desc: '우윳빛 뽀얀 피부' },
  { v: 'peach',    name: '복숭아빛',      desc: '밝고 화사한 복숭아' },
  { v: 'honey',    name: '내추럴 허니',   desc: '은은한 꿀빛 피부' },
  { v: 'beige',    name: '웜 베이지',     desc: '따뜻한 태닝 베이지' },
  { v: 'tan',      name: '골든 탠',       desc: '빛나는 황금 태닝' },
  { v: 'bronze',   name: '글로우 브론즈', desc: '건강한 구릿빛 피부' },
  { v: 'cocoa',    name: '코코아',        desc: '부드러운 코코아빛' },
  { v: 'olive',    name: '올리브 톤',     desc: '내추럴 올리브빛' },
  { v: 'rose',     name: '로즈 블러시',   desc: '발그레 장밋빛 피부' },
  { v: 'lavender', name: '라벤더 판타지', desc: '신비로운 라벤더빛' },
  { v: 'mint',     name: '민트 판타지',   desc: '몽환적인 민트빛' },
  { v: 'sky',      name: '스카이 판타지', desc: '꿈빛 하늘빛 피부' }
];

/* ---------------- 눈동자 색 7종 (brown 은 기본 눈, 나머지는 eyes_<v> / eyes_cat_<v> 레이어) ---------------- */
const EYE_COLORS = [
  { v: 'brown',  name: '초코 브라운',   desc: '다정한 갈색 눈빛' },
  { v: 'violet', name: '바이올렛',      desc: '신비로운 보랏빛' },
  { v: 'green',  name: '에메랄드 그린', desc: '싱그러운 초록빛' },
  { v: 'blue',   name: '사파이어 블루', desc: '맑고 깊은 파랑' },
  { v: 'amber',  name: '골든 앰버',     desc: '반짝이는 황금빛' },
  { v: 'rose',   name: '로즈 핑크',     desc: '사랑스러운 장밋빛' },
  { v: 'silver', name: '실버 문',       desc: '몽환적인 은빛' }
];

/* ---------------- 머리스타일 (성별별) + 머리색 11종 ---------------- */
const HAIR_STYLES = {
  f: [
    { v: 'bob',      name: '똑단발',        desc: '깔끔하게 툭 잘린 단발' },
    { v: 'cbob',     name: 'C컬 단발',      desc: '끝이 말려 올라간 단발' },
    { v: 'lob',      name: '보브컷',        desc: '어깨선에 닿는 보브' },
    { v: 'twin',     name: '양갈래',        desc: '리본 묶은 트윈테일' },
    { v: 'longwave', name: '웨이브 긴머리', desc: '물결지는 긴 웨이브' },
    { v: 'updo',     name: '업스타일',      desc: '우아하게 올린 번헤어' },
    { v: 'pony',     name: '하이 포니테일', desc: '매끈하게 묶은 포니테일' }
  ],
  m: [
    { v: 'dandy',  name: '댄디 단발',     desc: '단정한 댄디 단발' },
    { v: 'medium', name: '미디엄 단발',   desc: '목덜미까지 오는 중단발' },
    { v: 'comma',  name: '가르마 펌',     desc: '갈라 넘긴 콤마 헤어' },
    { v: 'sporty', name: '스포티 숏컷',   desc: '산뜻한 스포츠 숏컷' },
    { v: 'curly',  name: '컬리 웨이브',   desc: '보송보송한 컬리 웨이브' },
    { v: 'wolf',   name: '울프컷',        desc: '샤기한 레이어드 울프컷' }
  ]
};
const HAIR_COLORS = [
  { v: 'brown',     name: '초코 브라운',  desc: '클래식한 갈색',     back: 0 },
  { v: 'black',     name: '미드나잇 블랙', desc: '시크한 흑발',       back: 0 },
  { v: 'blonde',    name: '골든 블론드',  desc: '햇살 같은 금발',     back: 1 },
  { v: 'platinum',  name: '플래티넘',     desc: '빛나는 은발',       back: 1 },
  { v: 'ash',       name: '애쉬 그레이',  desc: '쿨한 재빛 머리',     back: 0 },
  { v: 'navy',      name: '다크 네이비',  desc: '깊은 밤빛 네이비',   back: 0 },
  { v: 'burgundy',  name: '버건디 와인',  desc: '진한 와인빛',       back: 0 },
  { v: 'rosegold',  name: '로즈골드',     desc: '은은한 장밋빛 금발', back: 1 },
  { v: 'peachpink', name: '피치 핑크',    desc: '달콤한 복숭아 핑크', back: 1 },
  { v: 'lavender',  name: '라벤더 퍼플',  desc: '몽환적인 보랏빛',   back: 1 },
  { v: 'mint',      name: '페퍼민트',     desc: '상큼한 민트빛',     back: 1 }
];

/* ---------------- 공용 추가 파츠 (모든 옷장 팩 어디에나 어울리는 악세사리·등장식) ----------------
   v: 'x:<id>' → 스프라이트 세트 x_f / x_m 의 레이어 n                                 */
const EXTRA_PARTS = {
  f: [
    { key: 'headwear', v: 'x:bigbow',     n: 'head_bigbow',     name: '큰 리본',       desc: '큼직한 새틴 리본' },
    { key: 'headwear', v: 'x:tiara',      n: 'head_tiara',      name: '크리스탈 티아라', desc: '영롱한 반짝 왕관' },
    { key: 'accessory', v: 'x:heartglass', n: 'acc_heartglass', name: '하트 선글라스',  desc: '사랑스러운 하트 렌즈' },
    { key: 'accessory', v: 'x:earring',    n: 'acc_earring',    name: '진주 귀걸이',    desc: '우아한 진주 귀걸이' },
    { key: 'prop', v: 'x:heartbag',        n: 'prop_heartbag',  name: '하트 미니백',    desc: '펄 체인 하트 가방' },
    { key: 'prop', v: 'x:starwand',        n: 'prop_starwand',  name: '별 요술봉',      desc: '반짝이는 별 지팡이' },
    { key: 'wings', v: 'x:angel',          n: 'wings_angel',    name: '천사 날개',      desc: '보송보송 깃털 날개' },
    { key: 'wings', v: 'x:glass',          n: 'wings_glass',    name: '유리 요정 날개',  desc: '영롱한 무지개 날개' }
  ],
  m: [
    { key: 'accessory', v: 'x:heartglass', n: 'acc_heartglass', name: '하트 선글라스',  desc: '사랑스러운 하트 렌즈' },
    { key: 'accessory', v: 'x:earring',    n: 'acc_earring',    name: '진주 귀걸이',    desc: '우아한 진주 귀걸이' },
    { key: 'prop', v: 'x:heartbag',        n: 'prop_heartbag',  name: '하트 미니백',    desc: '펄 체인 하트 가방' },
    { key: 'prop', v: 'x:starwand',        n: 'prop_starwand',  name: '별 요술봉',      desc: '반짝이는 별 지팡이' },
    { key: 'wings', v: 'x:angel',          n: 'wings_angel',    name: '천사 날개',      desc: '보송보송 깃털 날개' },
    { key: 'wings', v: 'x:glass',          n: 'wings_glass',    name: '유리 요정 날개',  desc: '영롱한 무지개 날개' }
  ]
};

/* 관문 20개 — themed:true 인 관문은 이번 판의 옷장 팩 + 공용 풀에서 선택지 2개를 무작위로 뽑는다 */
const BASE_GATES = [
  { key: 'skin', cat: '피부색', icon: '🎨', crop: 'head', pool: 'skin', opts: [
    { v: 'peach', name: '복숭아빛', desc: '밝고 화사한' },
    { v: 'beige', name: '웜 베이지', desc: '따뜻한 태닝' }
  ]},
  { key: 'face', cat: '얼굴형', icon: '😊', crop: 'head', opts: [
    { v: 'round', name: '둥근 달걀형', desc: '사랑스러운 볼' },
    { v: 'vline', name: '갸름한 V형', desc: '세련된 턱선' }
  ]},
  { key: 'eyes', cat: '눈 모양', icon: '👁️', crop: 'head', opts: [
    { v: 'round', name: '동글 반짝눈', desc: '초롱초롱 반짝' },
    { v: 'cat', name: '고양이 눈', desc: '매혹적인 눈매' }
  ]},
  { key: 'eyeColor', cat: '눈 색', icon: '🌈', crop: 'head', pool: 'eyeColor', opts: [
    { v: 'brown', name: '초코 브라운', desc: '다정한 눈빛' },
    { v: 'violet', name: '바이올렛', desc: '신비로운 보랏빛' }
  ]},
  { key: 'lash', cat: '눈썹·속눈썹', icon: '✏️', crop: 'head', opts: [
    { v: 'soft', name: '부드러운 눈썹', desc: '순수한 인상' },
    { v: 'arched', name: '뚜렷한 아치 눈썹', desc: '또렷한 눈매' }
  ]},
  { key: 'blush', cat: '볼터치·메이크업', icon: '🌸', crop: 'head', opts: [
    { v: 'peach', name: '복숭아 볼터치', desc: '은은하고 발그레' },
    { v: 'pinkglit', name: '핑크 글리터', desc: '반짝이는 별가루' }
  ]},
  { key: 'mouth', cat: '입 모양·표정', icon: '😄', crop: 'head', opts: [
    { v: 'smile', name: '수줍은 미소', desc: '잔잔한 미소' },
    { v: 'open', name: '환한 웃음', desc: '해맑게 활짝' }
  ]},
  { key: 'hair', cat: '헤어스타일', icon: '💇', crop: 'bust', themed: true, pool: 'hair' },
  { key: 'hairColor', cat: '머리 색', icon: '🖌️', crop: 'bust', themed: true, pool: 'hairColor' },
  { key: 'bangs', cat: '앞머리·포인트', icon: '✨', crop: 'head', opts: [
    { v: 'see', name: '시스루 앞머리', desc: '자연스러운 앞머리' },
    { v: 'star', name: '별 브릿지 + 반짝 핀', desc: '포인트 브릿지' }
  ]},
  { key: 'top', cat: '상의', icon: '👚', crop: 'bust', themed: true, pool: 'top' },
  { key: 'bottom', cat: '하의', icon: '👗', crop: 'lower', themed: true, pool: 'bottom' },
  { key: 'outer', cat: '겉옷', icon: '🧥', crop: 'bust', themed: true, pool: 'parts' },
  { key: 'shoes', cat: '신발', icon: '👟', crop: 'feet', themed: true, pool: 'parts' },
  { key: 'headwear', cat: '머리 장식', icon: '👑', crop: 'head', themed: true, pool: 'parts' },
  { key: 'accessory', cat: '액세서리', icon: '👓', crop: 'head', themed: true, pool: 'parts' },
  { key: 'prop', cat: '소품', icon: '👜', crop: 'bust', themed: true, pool: 'parts' },
  { key: 'wings', cat: '등 장식·오라', icon: '🦋', crop: 'full', themed: true, pool: 'parts' },
  { key: 'effect', cat: '최종 이펙트', icon: '💫', crop: 'full', opts: [
    { v: 'petal', name: '벚꽃잎 폭풍', desc: '흩날리는 꽃잎' },
    { v: 'stardust', name: '별가루 반짝임', desc: '쏟아지는 별가루' }
  ]},
  { key: 'zone', cat: '포토존 피날레', icon: '📸', crop: 'bg', opts: [
    { v: 'sakura', name: '벚꽃 정원 포토존', desc: '노을빛 벚꽃 정원' },
    { v: 'palace', name: '별빛 궁전 포토존', desc: '달빛 궁전 테라스' }
  ]}
];

/* 지금 판의 관문 목록 (startRun 때 옵션 순서를 섞어 새로 만든다) */
let GATES = [];

function themePackById(id) {
  const packs = (typeof THEME_PACKS !== 'undefined') ? THEME_PACKS : [];
  return packs.find(function (t) { return t.id === id; }) || packs[0] || null;
}
function themePacksFor(gender) {
  const packs = (typeof THEME_PACKS !== 'undefined') ? THEME_PACKS : [];
  return packs.filter(function (t) { return t.gender === gender; });
}
function extraPartOf(gender, v) {
  const list = EXTRA_PARTS[gender] || [];
  for (const e of list) if (e.v === v) return e;
  return null;
}

/* 파츠(겉옷·신발·머리장식·액세서리·소품·등장식) 공용 풀: 그 성별의 모든 옷장 팩 + 공용 추가 파츠 */
function partPool(key, gender) {
  const out = [], seen = {};
  const push = function (o) { if (seen[o.name]) return; seen[o.name] = 1; out.push(o); };
  for (const p of themePacksFor(gender)) {
    const list = p[key] || [];
    for (let i = 0; i < list.length && i < 2; i++) {
      const o = list[i];
      const opt = { v: 'p:' + p.id + ':' + (i ? 'b' : 'a'), name: o.name, desc: o.desc };
      if (key === 'outer') opt.over = !!o.over;
      push(opt);
    }
  }
  for (const e of (EXTRA_PARTS[gender] || [])) {
    if (e.key === key) push({ v: e.v, name: e.name, desc: e.desc });
  }
  return out;
}

function gatePool(g, pack) {
  const gender = pack ? pack.gender : 'f';
  if (g.pool === 'skin') return SKINS.map(function (o) { return { v: o.v, name: o.name, desc: o.desc }; });
  if (g.pool === 'hair') return (HAIR_STYLES[gender] || []).map(function (o) { return { v: o.v, name: o.name, desc: o.desc }; });
  if (g.pool === 'hairColor') return HAIR_COLORS.map(function (o) { return { v: o.v, name: o.name, desc: o.desc }; });
  if (g.pool === 'eyeColor') return EYE_COLORS.map(function (o) { return { v: o.v, name: o.name, desc: o.desc }; });
  if (g.pool === 'top') {
    const out = [];
    (pack.top || []).slice(0, 2).forEach(function (o, i) {
      out.push({ v: 'ab'[i], name: o.name, desc: o.desc });
    });
    (pack.top || []).slice(0, 2).forEach(function (o, i) {
      out.push({ v: 'cd'[i], name: o.alt || o.name, desc: (pack.cwName || '포인트') + ' 컬러웨이' });
    });
    return out;
  }
  if (g.pool === 'bottom') return (pack.bottom || []).slice(0, 2).map(function (o, i) { return { v: 'ab'[i], name: o.name, desc: o.desc }; });
  if (g.pool === 'parts') return partPool(g.key, gender);
  return (g.opts || []).map(function (o) { return Object.assign({}, o); });
}

function buildGates(themeId, shuffle) {
  const pack = themePackById(themeId);
  return BASE_GATES.map(function (g) {
    const gg = { key: g.key, cat: g.cat, icon: g.icon, crop: g.crop, themed: !!g.themed, pool: g.pool, opts: [] };
    let pool = gatePool(g, pack);
    if (shuffle) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
    }
    gg.opts = pool.slice(0, Math.min(2, pool.length));
    if (shuffle && gg.opts.length === 2 && Math.random() < 0.5) gg.opts.reverse();
    return gg;
  });
}

const BG_LIST = [
  { v: 'sakura', name: '벚꽃 정원', file: 'bg_sakura.png', feet: { x: 0.500, y: 0.795 } },
  { v: 'palace', name: '별빛 궁전', file: 'bg_palace.png', feet: { x: 0.500, y: 0.822 } },
  { v: 'cloud', name: '파스텔 구름', file: 'bg_cloud.png', feet: { x: 0.500, y: 0.805 } },
  { v: 'runway', name: '하늘길 런웨이', file: 'bg_runway.png', feet: { x: 0.500, y: 0.845 } }
];

const POSES = [
  { v: 'basic', name: '기본', icon: '🧍' },
  { v: 'v', name: '브이', icon: '✌️' },
  { v: 'wave', name: '손인사', icon: '👋' },
  { v: 'hip', name: '손허리', icon: '💁' },
  { v: 'heart', name: '하트 점프', icon: '💖' }
];

const FILTERS = [
  { v: 'none', name: '기본' },
  { v: 'sunset', name: '따뜻한 노을' },
  { v: 'pastel', name: '몽환 파스텔' },
  { v: 'sparkle', name: '반짝임' }
];

const STICKERS = [
  { v: 'none', name: '없음' },
  { v: 'petal', name: '꽃잎' },
  { v: 'stardust', name: '별가루' },
  { v: 'heart', name: '하트' },
  { v: 'rainbow', name: '무지개' }
];

/* 🎲 이름 랜덤 추천 — 감성적인 외국 이름(한글 표기), 성별에 맞게 뽑는다 */
const NAME_IDEAS = {
  f: [
    '루나', '아리아', '클로이', '셀린', '벨라', '소피아', '미아', '엘리', '에바', '로즈',
    '아이리스', '오로라', '밀라', '루비', '스텔라', '플로라', '릴리', '에밀리', '프레이야', '실비아',
    '비비안', '알리스', '시에나', '헤이즐', '카밀라', '노라', '에블린', '아이비', '주디', '루시'
  ],
  m: [
    '레오', '테오', '루카', '노엘', '리암', '올리버', '에단', '마일로', '펠릭스', '휴고',
    '율리안', '아서', '루이스', '엔조', '세바스찬', '아드리안', '에런', '카이', '단테', '로완', '이든', '오스카'
  ]
};
