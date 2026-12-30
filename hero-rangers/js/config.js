(function (HR) {
  'use strict';

  HR.$ = s => document.querySelector(s);
  HR.INK = '#2B2140';
  HR.esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  HR.rand = (a, b) => a + Math.random() * (b - a);
  HR.pick = a => a[Math.floor(Math.random() * a.length)];
  HR.f2 = n => +n.toFixed(2);
  HR.shuffle = a => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  HR.HEROES = {
    blue:   { name: '블루',   power: '번개', main: '#3D8BFF', dark: '#1D5FD1', light: '#CFE4FF', visor: '#FFFFFF', belt: '#1D5FD1', ear: 'pointy', emblem: 'bolt',   fur: '#FFF1DE', inner: '#FFB3C7' },
    red:    { name: '레드',   power: '불꽃', main: '#FF5252', dark: '#C62828', light: '#FFD6D1', visor: '#FFE9A8', belt: '#FFD23F', ear: 'sleek',  emblem: 'flame',  fur: '#FFF1DE', inner: '#FFD0A0' },
    pink:   { name: '핑크',   power: '바람', main: '#FF7EBB', dark: '#D9488F', light: '#FFDDEE', visor: '#6FF0CF', belt: '#D9488F', ear: 'long',   emblem: 'heart',  fur: '#FFF6F0', inner: '#FFC0DA' },
    yellow: { name: '옐로우', power: '방패', main: '#FFD23F', dark: '#D9A300', light: '#FFF4C2', visor: '#D6F2FF', belt: '#E8A800', ear: 'round',  emblem: 'shield', fur: '#FFF1DE', inner: '#FFB07A', shoulder: '#7CCBFF' }
  };

  HR.HERO_IDS = ['blue', 'red', 'pink', 'yellow'];
  HR.ICON = { blue: '⚡', red: '🔥', pink: '💨', yellow: '🛡️', robot: '🤖', star: '⭐' };
  HR.ATK = {
    blue: '⚡ 번개 빔!',
    red: '🔥 불꽃 펀치!',
    pink: '💨 회오리 바람!',
    yellow: '🛡️ 방패 돌진!',
    robot: '🤖 로봇 레이저!',
    star: '⭐ 팀 스타 파워!'
  };

  HR.SKIN_NAME = { basic: '기본 로봇', gb: '골드-블랙', wg: '화이트-골드' };
  HR.MAX_STAGE = 5;
  HR.SKIN_PARTS = [
    { id: 'head',  name: '머리(헬멧)',             short: '머리',        stage: 1, icon: '🪖' },
    { id: 'body',  name: '몸통(아머)',             short: '몸통',        stage: 2, icon: '🛡️' },
    { id: 'rarm',  name: '오른팔(무기)',           short: '오른팔',      stage: 3, icon: '💪' },
    { id: 'larm',  name: '왼팔(방패)',             short: '왼팔',        stage: 4, icon: '🦾' },
    { id: 'final', name: '다리 & 날개 최종 코어',  short: '다리 & 날개', stage: 5, icon: '🪽' }
  ];

  HR.QUIZ_MODES = ['speed', 'board', 'sound', 'shell', 'memory'];
  HR.QUIZ_META = {
    speed:  { name: '⚡ 스피드 계산 릴레이',       desc: '시간이 끝나기 전에 정답 숫자를 톡! 눌러요!' },
    board:  { name: '✅ 정답 체크 보드판',         desc: '무작위로 섞인 5개 보기 중에서 정답을 찾아 체크해요!' },
    sound:  { name: '🎵 소리 세고 계산하기',       desc: '띠링(동전)과 띵(종) 소리가 몇 번 울렸는지 더해 봐요!' },
    shell:  { name: '🔮 사라진 숫자 공 찾기',      desc: '정답 숫자가 들어 있는 공이 어디로 가는지 잘 따라가 봐요!' },
    memory: { name: '🧠 몇 개였을까? 기억력 연산', desc: '처음 개수를 기억했다가 사라지거나 늘어난 뒤 개수를 맞혀요!' }
  };
  HR.MEM_ICONS = ['🍎', '⭐', '🍓', '🧸', '🍩', '🎈'];

  HR.GH_DEFAULT = {
    repo: 'hyungwook93/mini-hero-games',
    branch: 'main',
    path: 'records.json'
  };
})(window.HR = window.HR || {});
