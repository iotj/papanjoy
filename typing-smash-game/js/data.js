/* ============================================================
   타자 스매시: 번개 키보드 — 데이터 (낱말·문장·설정·별점 기준)
   외부 URL 0건 · 100% 오프라인
   ============================================================ */
(function (root) {
  'use strict';
  const TS = root.TS = root.TS || {};

  const LANGS = [
    { id: 'ko', label: '한글', short: 'KO' },
    { id: 'en', label: 'English', short: 'EN' }
  ];

  const LEVELS = [
    { id: 'word', label: '초급', sub: '낱말', desc: '짧고 신나는 낱말', kind: 'word' },
    { id: 'short', label: '중급', sub: '짧은 문장', desc: '리듬 타는 짧은 문장', kind: 'sentence' },
    { id: 'long', label: '고급', sub: '긴 문장', desc: '스피드 콤보 긴 문장', kind: 'sentence' }
  ];

  // 난이도별 운석 낙하·스폰·동시 등장 설정
  // 2027-01-02 "운석 너무 빨리 떨어져" 피드백 → 낙하 속도 약 38~45% 완화(긴 문장일수록 더 천천히),
  // 스폰 간격은 여유 있게 늘리고 동시 등장 운석은 낱말 3 · 문장 2개로 제한.
  const LEVEL_CFG = {
    word: { maxActive: 3, spawnMult: 1.0, travelBase: 6.8, travelPerChar: 0.3, minTravel: 6.0 },
    short: { maxActive: 2, spawnMult: 1.25, travelBase: 8.2, travelPerChar: 0.2, minTravel: 7.4 },
    long: { maxActive: 2, spawnMult: 1.5, travelBase: 9.4, travelPerChar: 0.145, minTravel: 9.0 }
  };

  const MODES = [
    { id: 'smash', label: '운석 방어', icon: '☄️', desc: '떨어지는 단어를 번개로 스매시!' },
    { id: 'race', label: '60초 타수 레이스', icon: '⏱️', desc: '1분 동안 최고 타수에 도전!' }
  ];

  const WORDS = {
    ko: {
      word: [
        '공룡', '티라노', '트리케라', '랩터', '화석', '익룡', '브라키오', '공룡알',
        '번개', '천둥', '망치', '번개망치', '히어로', '방패', '성검', '슈퍼파워', '토르', '묠니르', '아스가르드', '번쩍', '폭풍', '우렁찬',
        '운석', '우주선', '은하수', '별똥별', '로켓', '우주복', '행성', '태양', '달빛', '지구', '화성', '목성', '토성', '블랙홀', '성운', '혜성',
        '떡볶이', '김밥', '치킨', '피자', '라면', '아이스크림', '만두', '붕어빵', '사과', '수박', '초콜릿', '냉면', '돈까스',
        '학교', '급식', '수학', '체육', '친구', '칠판', '연필', '공책', '방학', '숙제', '종소리', '도서관',
        '드래곤', '마법사', '기사단', '로봇', '질주', '모험', '웃음', '행복', '용기', '도전', '승리', '반짝'
      ],
      short: [
        '번개가 번쩍 내리쳤다!', '운석을 향해 달려가자!', '오늘 급식은 떡볶이다!', '공룡이 하늘을 바라본다',
        '망치를 힘껏 던졌다!', '우주선이 별을 향해 날았다', '천둥소리가 산을 울렸다', '친구와 함께라면 즐거워!',
        '로켓 엔진에 불이 붙었다', '별똥별이 밤하늘을 가른다', '슈퍼히어로가 나타났다!', '드래곤이 크게 포효했다!',
        '도서관에서는 조용히 하자', '체육 시간이 제일 신난다!', '수학 문제를 척척 풀었다', '방패로 운석을 막아 냈다!',
        '연필로 공책에 쑥쑥 적었다', '토르가 망치를 하늘로 날렸다', '우주 끝에는 무엇이 있을까?', '오늘도 학교에서 웃음이 활짝!',
        '용감한 기사가 성을 지킨다', '반짝이는 별을 세어 보았다', '떡볶이와 김밥은 최고의 궁합!', '아이스크림이 녹고 있어!'
      ],
      long: [
        '비가 쏟아지는 밤에도 우리는 웃으며 별을 향해 달렸다',
        '번개 망치는 하늘을 가르고 천둥소리가 온 우주에 울려 퍼졌다',
        '운석이 떨어지는 순간 친구들은 서로의 손을 꼭 잡고 함성을 질렀다',
        '작은 공룡 한 마리가 탄력을 받아 높은 절벽 위로 폴짝 뛰어올랐다',
        '우주선 창밖에는 은하수가 흐르고 별똥별이 조용히 미끄러졌다',
        '용감한 토르는 번개 망치를 힘차게 휘둘러 거대한 운석을 산산조각 냈다',
        '오늘 급식에는 떡볶이와 김밥과 아이스크림이 나와서 모두 신이 났다',
        '연필 끝에서 반짝이는 아이디어가 쏟아져 나와 공책이 가득 찼다',
        '드래곤은 날개를 펼치고 하늘 높이 올라가 커다란 불꽃을 뿜어냈다',
        '체육 시간에 달리기를 한 친구는 결승선을 통과하며 크게 웃었다',
        '천둥이 치고 비가 내려도 용감한 기사는 성문 앞을 지켜 냈다',
        '별을 세다 잠이 든 나는 꿈속에서 번개를 타고 은하수를 달렸다',
        '행운은 준비된 사람에게 찾아온다는 말을 믿고 매일 연습했다',
        '로켓이 하늘로 솟구치는 모습을 보며 우리는 함께 크게 소리쳤다'
      ]
    },
    en: {
      word: [
        'thunder', 'lightning', 'meteor', 'comet', 'rocket', 'galaxy', 'planet', 'star', 'moon', 'space',
        'storm', 'power', 'hammer', 'shield', 'magic', 'dragon', 'hero', 'robot', 'school', 'lunch',
        'pizza', 'cookie', 'tiger', 'dolphin', 'volcano', 'rainbow', 'dinosaur', 'friend', 'happy', 'smile',
        'ocean', 'jungle', 'island', 'castle', 'knight', 'thunderbolt', 'cosmic', 'orbit', 'laser', 'speed',
        'quick', 'smash', 'spark', 'bolt', 'cloud', 'flash', 'flame', 'giant', 'quest', 'puzzle',
        'ticket', 'forest', 'river', 'pencil', 'music', 'soccer', 'wizard', 'spirit', 'trophy', 'victory'
      ],
      short: [
        'Thunder shakes the sky!', 'The meteor is coming!', 'Grab your hammer now!', 'Dinosaurs love rainy days.',
        'Space is full of bright stars.', 'The rocket blasts off fast!', 'I am the thunder hero!', 'Watch out for the comet!',
        'Lightning hits the shield!', 'Our school lunch is pizza.', 'The dragon flies at night.', 'Jump higher than a rainbow!',
        'Robots never stop learning.', 'The moon smiles at us.', 'Smash the words with power!', 'Every star has a story.',
        'Keep calm and type fast!', 'The brave knight guards the gate.', 'Cookies are best with cold milk.', 'What is hiding in the cosmos?',
        'Thunderbolts light up the valley.', 'A tiny comet waves hello!'
      ],
      long: [
        'Lightning flashes across the night sky and everyone cheers!',
        'The brave little dinosaur leaps over the volcano in one bound.',
        'Space explorers count every shooting star before midnight.',
        'Grab your hammer and smash the meteors before they land!',
        'A clever robot repairs the spaceship with a single spark.',
        'Thunder rolls over the mountains while the dragon flies home.',
        'Practice a little every day and your fingers will fly like lightning!',
        'The school library is quiet except for the turning of pages.',
        'Three heroes shared one pizza after winning the big game.',
        'When the storm finally passed, a bright rainbow filled the valley.',
        'Keep your eyes on the word and your hands on the keyboard.',
        'The comet returns once every hundred years to say hello.'
      ]
    }
  };

  const CONFIG = {
    smashShield: 100,
    shieldHit: 20,
    waveSeconds: 20,
    waveSpeedStep: 0.035,
    maxWaveSpeedUp: 0.3,
    spawnBase: 3.2,
    spawnWaveStep: 0.075,
    spawnMin: 1.7,
    maxActiveMax: 4,
    raceDuration: 60,
    comboStep: 0.1,
    comboMaxSteps: 20,
    smashStar1: 8,
    smashStar2: 18,
    raceStars: { ko: [120, 220], en: [100, 180] }
  };

  TS.data = { LANGS, LEVELS, LEVEL_CFG, MODES, WORDS, CONFIG };
  TS.langLabel = function (id) { const l = LANGS.find(x => x.id === id); return l ? l.label : id; };
  TS.levelInfo = function (id) { return LEVELS.find(x => x.id === id) || LEVELS[0]; };
})(typeof window !== 'undefined' ? window : globalThis);
