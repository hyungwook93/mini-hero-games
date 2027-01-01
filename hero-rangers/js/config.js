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
    blue:   { name: '블루',   animal: '늑대',   assetKey: 'blue_wolf',      power: '번개',   main: '#2575FC', dark: '#1442A8', light: '#CFE6FF', visor: '#131826', accent: '#5CEBFF', belt: '#E4EEF8', ear: 'wolf',    emblem: 'wolf' },
    red:    { name: '레드',   animal: '독수리', assetKey: 'red_eagle',      power: '불꽃',   main: '#E53935', dark: '#9B1B1B', light: '#FFD8D2', visor: '#1B1822', accent: '#FFD23F', belt: '#FFD23F', ear: 'eagle',   emblem: 'eagle' },
    pink:   { name: '핑크',   animal: '토끼',   assetKey: 'pink_rabbit',    power: '점프',   main: '#FF6EB4', dark: '#C8377E', light: '#FFE0F0', visor: '#1C1726', accent: '#6FF0CF', belt: '#FFFFFF', ear: 'rabbit',  emblem: 'rabbit' },
    yellow: { name: '옐로우', animal: '치타',   assetKey: 'yellow_cheetah', power: '스피드', main: '#FFC82E', dark: '#C98A00', light: '#FFF4C2', visor: '#191B24', accent: '#FFF6A8', belt: '#2A2E35', ear: 'cheetah', emblem: 'cheetah' }
  };

  HR.SKIN_ASSET_KEYS = { gb: 'gb_lion', wg: 'wg_white_tiger' };
  HR.ASSET_KEYS = ['blue_wolf', 'red_eagle', 'pink_rabbit', 'yellow_cheetah', 'gb_lion', 'wg_white_tiger'];
  HR.ASSET_STATES = ['idle', 'run_01', 'run_02', 'dash_attack', 'hit', 'victory'];
  HR.ASSET_PARTS = ['helmet', 'chest', 'boots'];
  HR.ASSET_UI = ['profile', 'card', 'hud'];
  HR.MODE1_ASSETS = [
    'obs_cone', 'obs_crate', 'obs_drone',
    'item_part', 'item_booster', 'item_heart', 'item_magnet',
    'boss_idle', 'boss_throw', 'vfx_booster_power'
  ];
  HR.getAssetKey = (hid, sid) => {
    if (sid === 'gb') return 'gb_lion';
    if (sid === 'wg') return 'wg_white_tiger';
    return (HR.HEROES[hid] && HR.HEROES[hid].assetKey) || 'blue_wolf';
  };

  HR.HERO_IDS = ['blue', 'red', 'pink', 'yellow'];
  HR.ICON = { blue: '🐺', red: '🦅', pink: '🐰', yellow: '🐆', robot: '🤖', star: '⭐' };
  HR.ATK = {
    blue: '⚡ 블루 번개 펀치!',
    red: '🔥 레드 이글 파이어!',
    pink: '💖 핑크 스타 링!',
    yellow: '⚡ 옐로우 치타 대시!',
    gb: '🦁 골드 라이온 클로!',
    wg: '🐯 화이트 타이거 클로!',
    robot: '🤖 필살 신수 빔!',
    star: '⭐ 특공대 파워!'
  };

  HR.SKIN_NAME = { basic: '기본 레인저', gb: '검/금 사자', wg: '흰/금 백호', gb_lion: '검/금 사자', wg_white_tiger: '흰/금 백호' };
  HR.getSkinName = s => HR.SKIN_NAME[s] || HR.SKIN_NAME.basic;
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
