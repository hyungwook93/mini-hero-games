(function (HR) {
  'use strict';

  const { $, INK, rand, pick, shuffle, HEROES, MAX_STAGE, MODE1_ASSETS, getAssetKey, getSkinName, P, NM, ac, sfx } = HR;
  const { save } = HR.storage;
  const {
    activeHeroSVG, activeHeroHTML, profileHTML, hudHTML, robotSVG, villainSVG,
    heartSVG, skinFX, preloadAsset, preloadCharacter, getAssetImg, getSpriteImg, getVfxImg,
    CITY_FAR, CITY_NEAR, IMGC, img, ready
  } = HR.art;
  const { drawStar, drawHeart, confetti } = HR.fx;

  const rc = $('#runCanvas');
  const rctx = rc.getContext('2d');

  // Virtual coordinate space & 3-lane geometry (updated on resize)
  const RV = { w: 800, h: 420, scale: 1, roadTop: 160, roadBottom: 378, laneH: 72.6, laneY: [196, 269, 342] };

  const MAX_HP = 5;
  const HIT_INV_DUR = 1.5;
  const BOOSTER_DUR = 3.6;
  const BOOSTER_VFX_DUR = 1.15;
  const MAGNET_DUR = 6.0;
  const DRONE_WARN_DUR = 0.95;
  const SAFE_GAP_X = 165;
  const SPAWN_RETRY_DELAY = 0.35;
  const SPECIAL_TRANSFORM_DUR = 0.65;
  const SPECIAL_BEAM_DUR = 1.05;

  const RUN_STAGES = [
    { stage: 1, bossHp: 1, waveDur: 35, scrollSpd: 190, obsInterval: 1.95, doubleChance: 0.00, droneChance: 0.00, itemInterval: 1.85, bossThrowInterval: 2.40, partsNeed: 6, label: '1단계 · 물방울 악당' },
    { stage: 2, bossHp: 1, waveDur: 36, scrollSpd: 210, obsInterval: 1.78, doubleChance: 0.32, droneChance: 0.00, itemInterval: 1.80, bossThrowInterval: 2.22, partsNeed: 7, label: '2단계 · 별 폭탄 악당' },
    { stage: 3, bossHp: 1, waveDur: 37, scrollSpd: 230, obsInterval: 1.65, doubleChance: 0.42, droneChance: 0.00, itemInterval: 1.75, bossThrowInterval: 2.08, partsNeed: 7, label: '3단계 · 에너지 악당' },
    { stage: 4, bossHp: 2, waveDur: 38, scrollSpd: 250, obsInterval: 1.54, doubleChance: 0.45, droneChance: 0.32, itemInterval: 1.70, bossThrowInterval: 1.95, partsNeed: 8, label: '4단계 · 번쩍 악당' },
    { stage: 5, bossHp: 2, waveDur: 40, scrollSpd: 270, obsInterval: 1.42, doubleChance: 0.52, droneChance: 0.42, itemInterval: 1.65, bossThrowInterval: 1.82, partsNeed: 8, label: '5단계 · 최종 장난감 보스' }
  ];

  const CLOUDS = [
    { x: 90,  y: 44, s: .95, sp: .06 },
    { x: 380, y: 66, s: .78, sp: .045 },
    { x: 700, y: 38, s: 1.1, sp: .075 },
    { x: 1020, y: 58, s: .72, sp: .04 },
    { x: 1360, y: 46, s: .88, sp: .055 }
  ];

  let R = null;
  let rafId = 0;
  let lastT = 0;
  const seenGuides = new Set();

  function mode1Url(name) {
    return `./assets/mode1/${name}.png`;
  }

  function getMode1Img(name) {
    return getAssetImg(mode1Url(name));
  }

  function preloadMode1() {
    (MODE1_ASSETS || [
      'obs_cone', 'obs_crate', 'obs_drone',
      'item_part', 'item_booster', 'item_heart', 'item_magnet',
      'boss_idle', 'boss_throw', 'vfx_booster_power'
    ]).forEach(name => preloadAsset(mode1Url(name)));
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = innerWidth;
    const H = innerHeight;
    rc.width = Math.round(W * dpr);
    rc.height = Math.round(H * dpr);
    rc.style.width = W + 'px';
    rc.style.height = H + 'px';
    const s = Math.min(H / 420, W / 540);
    RV.scale = s * dpr;
    RV.w = W / s;
    RV.h = H / s;
    RV.roadTop = Math.round(Math.max(132, RV.h * 0.37));
    RV.roadBottom = Math.round(RV.h - Math.max(24, RV.h * 0.08));
    RV.laneH = (RV.roadBottom - RV.roadTop) / 3;
    RV.laneY = [
      RV.roadTop + RV.laneH * 0.5,
      RV.roadTop + RV.laneH * 1.5,
      RV.roadTop + RV.laneH * 2.5
    ];
    if (R) {
      R.px = Math.max(66, Math.min(138, RV.w * 0.19));
      R.py = RV.laneY[R.targetLane];
      if (R.bossPhase) R.bossX = RV.w - 86;
    }
  }

  function syncSpecialBtn() {
    const btn = $('#runSpecial');
    if (!btn) return;
    const show = !!(R && R.specialReady && !R.over && R.transform <= 0 && R.attackBeam <= 0);
    btn.classList.toggle('hidden', !show);
    if (!show) return;
    const queued = !!(R && R.specialQueued);
    btn.classList.toggle('queued', queued);
    btn.textContent = queued ? '⏳ 필살기 예약됨!' : '⚡ 필살기 공격!';
  }

  function updHearts(lost) {
    $('#hearts').innerHTML = Array.from({ length: R.maxHearts }, (_, i) => heartSVG(i < R.hearts)).join('');
    if (lost) {
      const s = $('#hearts').children[R.hearts];
      if (s) s.classList.add('lost');
    }
  }

  function updGauge() {
    const p = R.attackBeam > 0 ? 100 : Math.min(100, R.gauge / R.partsNeed * 100);
    $('#gFill').style.width = p + '%';
  }

  function updScore() {
    const el = $('#runScore');
    if (el) el.textContent = R ? R.score : 0;
  }

  function updWaveBar() {
    const fill = $('#waveFill');
    const runner = $('#waveRunner');
    const wrap = $('#waveBarWrap');
    const bossFlag = $('#waveBossFlag');
    if (!fill || !runner || !wrap) return;
    const pct = R.bossPhase ? 100 : Math.min(100, Math.max(0, (R.waveT / R.cfg.waveDur) * 100));
    fill.style.width = pct.toFixed(1) + '%';
    runner.style.left = pct.toFixed(1) + '%';
    wrap.classList.toggle('boss-live', !!R.bossPhase);
    if (bossFlag) bossFlag.textContent = R.bossPhase ? '🔥😈' : '😈';
  }

  function guideIconHTML(name, fallbackEmoji, warnBadge) {
    const url = mode1Url(name);
    const badge = warnBadge ? '<span class="guide-warn-badge">!</span>' : '';
    return `<div class="guide-ico"><img src="${url}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span style="display:none">${fallbackEmoji}</span>${badge}</div>`;
  }

  function showStageGuide(st) {
    const overlay = $('#runGuide');
    const box = $('#runGuideBox');
    if (!overlay || !box) return false;
    if (seenGuides.has(st)) return false;

    if (st === 1) {
      box.innerHTML = `
        <h2 class="guide-title">🏃 1단계 출동 안내!</h2>
        <div class="guide-sec avoid">
          <div class="guide-sec-hd">🚫 피하세요!</div>
          <div class="guide-grid">
            <div class="guide-item">${guideIconHTML('obs_cone', '🚧')}<div class="guide-txt"><b>라바콘</b>부딪히지 않게 피해요</div></div>
            <div class="guide-item">${guideIconHTML('obs_crate', '📦')}<div class="guide-txt"><b>상자</b>다른 줄로 쏙 피해요</div></div>
          </div>
        </div>
        <div class="guide-sec eat">
          <div class="guide-sec-hd">✨ 드세요!</div>
          <div class="guide-grid">
            <div class="guide-item">${guideIconHTML('item_part', '⚙️')}<div class="guide-txt"><b>부품</b>부품 모아서 필살기!</div></div>
            <div class="guide-item">${guideIconHTML('item_booster', '⚡')}<div class="guide-txt"><b>부스터</b>장애물 부수는 부스터!</div></div>
            <div class="guide-item">${guideIconHTML('item_heart', '💖')}<div class="guide-txt"><b>하트</b>체력 회복!</div></div>
            <div class="guide-item">${guideIconHTML('item_magnet', '🧲')}<div class="guide-txt"><b>자석</b>부품 끌어당기기!</div></div>
          </div>
        </div>
        <div class="guide-sec ctrl">👆 가고 싶은 줄을 톡! 눌러요</div>
        <button type="button" class="btn big go guide-go-btn" id="guideGoBtn">🚀 출발!</button>
      `;
    } else if (st === 4) {
      box.innerHTML = `
        <h2 class="guide-title">⚡ 4단계 새로운 도전!</h2>
        <div class="guide-sec avoid">
          <div class="guide-sec-hd">🆕 새로 등장하는 위험!</div>
          <div class="guide-grid single">
            <div class="guide-item">${guideIconHTML('obs_drone', '🛸', true)}<div class="guide-txt"><b>미니 드론 등장!</b>노란색 <b>!</b> 경고가 뜨면 빨리 다른 줄로 피해요!</div></div>
            <div class="guide-item"><div class="guide-ico">😈</div><div class="guide-txt"><b>보스 체력 2칸!</b>필살기 공격을 <b>2번</b> 맞히면 물리칠 수 있어요!</div></div>
          </div>
        </div>
        <button type="button" class="btn big go guide-go-btn" id="guideGoBtn">🚀 출발!</button>
      `;
    } else {
      return false;
    }

    seenGuides.add(st);
    R.guideOpen = true;
    overlay.classList.remove('hidden');
    const goBtn = $('#guideGoBtn');
    if (goBtn) {
      goBtn.onclick = () => {
        ac();
        sfx.click();
        overlay.classList.add('hidden');
        if (R) {
          R.guideOpen = false;
          HR.ui.toast(`${NM()} 대원, ${R.cfg.label} 출발! 🚀`, 1500);
        }
      };
    }
    return true;
  }

  function start(stageNum) {
    const st = Math.max(1, Math.min(MAX_STAGE, stageNum || 1));
    const cfg = RUN_STAGES[st - 1];
    HR.ui.show('run');
    resize();
    preloadCharacter(getAssetKey(P.d.hero, P.d.skin));
    preloadMode1();

    const poses = ['idle', 'run1', 'run2', 'attack', 'hit', 'victory'];
    poses.forEach(pose => {
      img(`act_${P.d.hero}_${P.d.skin}_${pose}`, () => activeHeroSVG(P.d.hero, P.d.skin, { w: 300, pose }));
    });
    img('rb_' + P.d.hero + P.d.skin + '_attack', () => robotSVG(P.d.hero, P.d.skin, { w: 300, pose: 'attack' }));
    img('vil_n', () => villainSVG('n', { w: 220, boss: true }));
    img('vil_h', () => villainSVG('h', { w: 220, boss: true }));
    img('vil_k', () => villainSVG('k', { w: 220, boss: true }));

    R = {
      stage: st, cfg, t: 0, dist: 0, waveT: 0, score: 0,
      gauge: 0, partsNeed: cfg.partsNeed, specialReady: false, specialQueued: false,
      hearts: MAX_HP, maxHearts: MAX_HP, hitInv: 0, hitBounce: 0, specialShield: 0,
      booster: 0, magnet: 0, boosterPowerVfx: null,
      targetLane: 1,
      px: Math.max(66, Math.min(138, RV.w * 0.19)),
      py: RV.laneY[1],
      laneFlash: [0, 0, 0],
      ripples: [],
      afterimages: [], afterT: 0,
      obs: [], items: [], warnings: [], parts: [], texts: [],
      nextObs: 1.15, nextItem: 0.9,
      bossPhase: false, bossHp: cfg.bossHp, bossMaxHp: cfg.bossHp,
      bossX: RV.w + 110, bossY: RV.laneY[1], bossTargetLane: 1,
      bossThrow: 0, bossHurt: 0, bossKO: 0, nextBossThrow: 1.25,
      transform: 0, attackBeam: 0,
      shake: 0, flash: 0, dustT: 0,
      over: false, cleared: false, paused: false, guideOpen: false
    };

    $('#gIcon').innerHTML = hudHTML(P.d.hero, P.d.skin);
    $('#runStageBadge').textContent = `${st}단계`;
    updHearts();
    updGauge();
    updScore();
    updWaveBar();
    $('#runOver').classList.add('hidden');
    $('#runPaused').classList.add('hidden');
    $('#runGuide').classList.add('hidden');
    $('#gauge').classList.remove('giant');
    syncSpecialBtn();

    const showedGuide = showStageGuide(st);
    lastT = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    if (!showedGuide) {
      setTimeout(() => HR.ui.toast(`${NM()} 대원, ${cfg.label} 출동! 🚀`, 1600), 180);
    }
  }

  function stop() {
    if (R) R.over = true;
    cancelAnimationFrame(rafId);
    rafId = 0;
    R = null;
    syncSpecialBtn();
  }

  function loop(now) {
    if (!R || !$('#run').classList.contains('active')) return;
    const dt = Math.min(.05, (now - lastT) / 1000);
    lastT = now;
    if (!R.paused && !R.guideOpen && !HR.ui.isPopOpen()) {
      if (!R.over) update(dt);
      else updParts(dt);
    } else if (R.guideOpen) {
      // Keep running legs animated subtly behind the guide overlay
      R.t += dt;
    }
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function setLane(lane, tapX, tapY) {
    if (!R || R.over || R.paused || R.guideOpen || HR.ui.isPopOpen()) return;
    ac();
    const clamped = Math.max(0, Math.min(2, lane));
    if (clamped !== R.targetLane) {
      sfx.jump();
    }
    R.targetLane = clamped;
    R.laneFlash[clamped] = 0.28;
    R.ripples.push({
      x: tapX != null ? tapX : R.px,
      y: tapY != null ? tapY : RV.laneY[clamped],
      r: 10, maxR: 46, life: 0.28, max: 0.28
    });
  }

  function rp(x, y, o) {
    R.parts.push(Object.assign({ x, y, vx: 0, vy: 0, g: 0, life: .55, max: .55, s: 6, c: '#fff', type: 'dot', rot: 0, vr: rand(-6, 6) }, o));
  }

  function rtext(x, y, txt, c) {
    R.texts.push({ x, y, txt, c, life: 1.0, max: 1.0 });
  }

  // Returns Set of lanes occupied by obstacles or drone warnings near xCenter
  function getBlockedLanes(xCenter, halfWin) {
    const blocked = new Set();
    for (const o of R.obs) {
      if (Math.abs(o.x - xCenter) < halfWin) blocked.add(o.lane);
    }
    for (const w of R.warnings) {
      blocked.add(w.lane);
    }
    return blocked;
  }

  // Returns Set of lanes occupied by existing items near xCenter
  function getItemBlockedLanes(xCenter, halfWin) {
    const blocked = new Set();
    for (const it of R.items) {
      if (Math.abs(it.x - xCenter) < halfWin) blocked.add(it.lane);
    }
    return blocked;
  }

  function pushObstacle(kind, lane, fromBoss) {
    const startX = fromBoss ? R.bossX - 36 : RV.w + 56;
    const isDrone = kind === 'drone';
    const spdMul = isDrone ? 1.38 : 1.0;
    R.obs.push({
      kind,
      lane,
      x: startX,
      y: RV.laneY[lane],
      fromY: fromBoss ? R.bossY : RV.laneY[lane],
      dropT: fromBoss ? 0.22 : 0,
      spdMul,
      w: isDrone ? 54 : 46,
      h: isDrone ? 44 : 48,
      t: Math.random() * 6
    });
  }

  function spawnObstacleWave() {
    const spawnX = RV.w + 56;
    const obsBlocked = getBlockedLanes(spawnX, SAFE_GAP_X);
    const itemBlocked = getItemBlockedLanes(spawnX, SAFE_GAP_X);
    const obsOpen = [0, 1, 2].filter(l => !obsBlocked.has(l));
    // Guarantee at least 1 safe lane remains completely open
    const maxCanAdd = Math.max(0, obsOpen.length - 1);
    if (maxCanAdd <= 0) return false;

    // Avoid spawning obstacles on top of existing items within SAFE_GAP_X
    const cleanOpen = obsOpen.filter(l => !itemBlocked.has(l));
    if (!cleanOpen.length) return false;

    const wantTwo = maxCanAdd >= 2 && cleanOpen.length >= 2 && Math.random() < R.cfg.doubleChance;
    const count = wantTwo ? 2 : 1;
    const chosen = shuffle(cleanOpen.slice()).slice(0, count);

    for (const lane of chosen) {
      const canDrone = R.stage >= 4 && Math.random() < R.cfg.droneChance;
      if (canDrone) {
        R.warnings.push({ lane, timer: DRONE_WARN_DUR, maxTimer: DRONE_WARN_DUR, fromBoss: false });
        sfx.whoosh();
      } else {
        pushObstacle(Math.random() < 0.5 ? 'cone' : 'crate', lane, false);
      }
    }
    return true;
  }

  function spawnBossThrow() {
    const spawnX = R.bossX - 36;
    const obsBlocked = getBlockedLanes(spawnX, SAFE_GAP_X + 20);
    const itemBlocked = getItemBlockedLanes(spawnX, SAFE_GAP_X);
    const obsOpen = [0, 1, 2].filter(l => !obsBlocked.has(l));
    const maxCanAdd = Math.max(0, obsOpen.length - 1);
    if (maxCanAdd <= 0) return false;

    // Avoid burying existing items with boss-thrown obstacles
    const cleanOpen = obsOpen.filter(l => !itemBlocked.has(l));
    if (!cleanOpen.length) return false;

    const wantTwo = R.stage > 1 && maxCanAdd >= 2 && cleanOpen.length >= 2 && Math.random() < (R.stage >= 4 ? 0.45 : 0.28);
    const count = wantTwo ? 2 : 1;
    const chosen = shuffle(cleanOpen.slice()).slice(0, count);

    R.bossTargetLane = chosen[0];
    R.bossThrow = 0.55;
    sfx.whoosh();

    for (const lane of chosen) {
      const canDrone = R.stage >= 4 && Math.random() < 0.38;
      if (canDrone) {
        R.warnings.push({ lane, timer: DRONE_WARN_DUR, maxTimer: DRONE_WARN_DUR, fromBoss: true });
      } else {
        pushObstacle(Math.random() < 0.5 ? 'cone' : 'crate', lane, true);
      }
    }
    return true;
  }

  function spawnItem() {
    const spawnX = RV.w + 46;
    const blocked = getBlockedLanes(spawnX, SAFE_GAP_X);
    const itemNear = getItemBlockedLanes(spawnX, 110);
    const candidates = [0, 1, 2].filter(l => !blocked.has(l) && !itemNear.has(l));
    // All 3 lanes occupied in this X window -> defer spawn and retry shortly
    if (!candidates.length) return false;
    const lane = pick(candidates);

    let kind = 'part';
    const r = Math.random();
    if (R.bossPhase) {
      // Keep item_part flowing steadily during boss fight so special gauge always charges
      if (R.hearts < R.maxHearts && r < 0.14) kind = 'heart';
      else if (r < 0.24) kind = 'booster';
      else if (r < 0.32) kind = 'magnet';
      else kind = 'part';
    } else {
      if (R.hearts < R.maxHearts && r < 0.14) kind = 'heart';
      else if (r < 0.28) kind = 'booster';
      else if (r < 0.40) kind = 'magnet';
      else kind = 'part';
    }

    R.items.push({
      kind,
      lane,
      x: spawnX,
      y: RV.laneY[lane],
      t: Math.random() * 6
    });
    return true;
  }

  function activateBooster() {
    R.booster = BOOSTER_DUR;
    R.boosterPowerVfx = { t: 0, dur: BOOSTER_VFX_DUR };
    R.shake = 0.25;
    R.flash = 0.45;
    sfx.transform();
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      rp(R.px, R.py, { vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, c: pick(['#FFE14D', '#5CEBFF', '#FFFFFF', '#FF4F8B']), s: rand(5, 10), life: .55, max: .55, type: 'star' });
    }
  }

  function triggerSpecial() {
    if (!R || R.over || R.paused || R.guideOpen || HR.ui.isPopOpen()) return;
    if (!R.specialReady || R.transform > 0 || R.attackBeam > 0) return;
    ac();
    // If booster is currently active, queue the special to fire automatically when booster ends
    if (R.booster > 0) {
      if (!R.specialQueued) {
        R.specialQueued = true;
        sfx.click();
        syncSpecialBtn();
        rtext(R.px + 20, R.py - 56, '⏳ 필살기 예약됨!', '#5CEBFF');
        HR.ui.toast('⏳ 필살기 예약됨! 부스터가 끝나면 바로 발동해요!', 1500);
      }
      return;
    }
    startSpecialAttack();
  }

  function startSpecialAttack() {
    R.specialReady = false;
    R.specialQueued = false;
    R.gauge = R.partsNeed;
    R.transform = SPECIAL_TRANSFORM_DUR;
    R.flash = 0.85;
    sfx.transform();
    updGauge();
    syncSpecialBtn();

    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2;
      rp(R.px, R.py, { vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, c: pick(['#FFE14D', '#fff', '#FF8CC6', '#4FB6FF']), s: rand(6, 11), life: .75, max: .75, type: 'star' });
    }
    // Clear all active obstacles & warnings into stars
    R.obs.forEach(o => {
      for (let k = 0; k < 8; k++) rp(o.x, o.y, { vx: rand(-200, 200), vy: rand(-200, 200), c: pick(['#FFE14D', '#fff', '#5CEBFF']), s: 6, life: .45, max: .45, type: 'star' });
    });
    R.obs.length = 0;
    R.warnings.length = 0;
  }

  function updParts(dt) {
    for (let i = R.parts.length - 1; i >= 0; i--) {
      const p = R.parts[i];
      p.life -= dt;
      if (p.life <= 0) { R.parts.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (let i = R.texts.length - 1; i >= 0; i--) {
      const t = R.texts[i];
      t.life -= dt;
      t.y -= 48 * dt;
      if (t.life <= 0) R.texts.splice(i, 1);
    }
    for (let i = R.ripples.length - 1; i >= 0; i--) {
      const rp0 = R.ripples[i];
      rp0.life -= dt;
      if (rp0.life <= 0) { R.ripples.splice(i, 1); continue; }
      const p = 1 - rp0.life / rp0.max;
      rp0.r = 10 + (rp0.maxR - 10) * p;
    }
    for (let i = R.afterimages.length - 1; i >= 0; i--) {
      const af = R.afterimages[i];
      af.life -= dt;
      af.x -= 220 * dt;
      if (af.life <= 0) R.afterimages.splice(i, 1);
    }
    for (let i = 0; i < 3; i++) {
      if (R.laneFlash[i] > 0) R.laneFlash[i] = Math.max(0, R.laneFlash[i] - dt);
    }
    if (R.boosterPowerVfx) {
      R.boosterPowerVfx.t += dt;
      if (R.boosterPowerVfx.t >= R.boosterPowerVfx.dur) R.boosterPowerVfx = null;
    }
    if (R.flash > 0) R.flash = Math.max(0, R.flash - dt * 1.8);
    if (R.shake > 0) R.shake = Math.max(0, R.shake - dt);
    if (R.bossHurt > 0) R.bossHurt = Math.max(0, R.bossHurt - dt);
    if (R.bossThrow > 0) R.bossThrow = Math.max(0, R.bossThrow - dt);
    if (R.bossKO > 0) R.bossKO += dt;
  }

  function update(dt) {
    R.t += dt;
    updParts(dt);

    // Smooth lane transition
    const targetY = RV.laneY[R.targetLane];
    R.py += (targetY - R.py) * Math.min(1, 1 - Math.exp(-18 * dt));

    // Special attack transform windup
    if (R.transform > 0) {
      R.transform -= dt;
      if (Math.random() < .6) rp(R.px + rand(-50, 50), R.py + rand(-50, 40), { vx: 0, vy: -70, c: pick(['#FFE14D', '#fff']), s: rand(4, 8), life: .45, max: .45, type: 'star' });
      if (R.transform <= 0) {
        R.attackBeam = SPECIAL_BEAM_DUR;
        R.gauge = 0;
        R.flash = 0.9;
        R.shake = 0.35;
        sfx.zap();
        sfx.boom();
        updGauge();
        $('#gauge').classList.add('giant');

        if (R.bossPhase) {
          R.bossHp = Math.max(0, R.bossHp - 1);
          R.bossHurt = 0.95;
          R.score += 50;
          updScore();
          HR.ui.toast(`${profileHTML(P.d.hero, P.d.skin, 'toast-avatar')} <span>${NM()} 대원, 필살기 명중! 💥</span>`, 1400);
          rtext(R.bossX, R.bossY - 56, '명중! -1❤️', '#FF4F7B');
          for (let k = 0; k < 28; k++) {
            rp(R.bossX, R.bossY, { vx: rand(-300, 300), vy: rand(-300, 300), c: pick(['#FFE14D', '#fff', '#FF8CC6', '#7CCBFF']), s: rand(6, 12), life: .8, max: .8, type: 'star' });
          }
        } else {
          // Used during wave: mega surge forward + score bonus
          R.waveT = Math.min(R.cfg.waveDur, R.waveT + 4.0);
          R.score += 30;
          updScore();
          updWaveBar();
          HR.ui.toast(`${profileHTML(P.d.hero, P.d.skin, 'toast-avatar')} <span>${NM()} 대원, 슈퍼 필살 돌격! ⚡</span>`, 1400);
          rtext(R.px + 60, R.py - 46, '+30 ⚡', '#FFE14D');
        }
      }
      return;
    }

    // Special beam active
    if (R.attackBeam > 0) {
      R.dist += R.cfg.scrollSpd * 1.4 * dt;
      R.attackBeam -= dt;
      if (R.bossPhase && Math.random() < .7) {
        rp(R.bossX + rand(-30, 30), R.bossY + rand(-30, 30), { vx: rand(-180, 180), vy: rand(-180, 180), c: pick(['#FFE14D', '#fff']), s: rand(5, 9), life: .4, max: .4, type: 'star' });
      }
      if (R.attackBeam <= 0) {
        R.specialShield = 1.8;
        $('#gauge').classList.remove('giant');
        if (R.bossPhase && R.bossHp <= 0) {
          stageClear();
          return;
        }
      }
      return;
    }

    // Timers
    if (R.hitInv > 0) R.hitInv = Math.max(0, R.hitInv - dt);
    if (R.hitBounce > 0) R.hitBounce = Math.max(0, R.hitBounce - dt);
    if (R.specialShield > 0) R.specialShield = Math.max(0, R.specialShield - dt);
    if (R.magnet > 0) R.magnet = Math.max(0, R.magnet - dt);

    // Booster timer & reserved special auto-fire
    const wasBoosting = R.booster > 0;
    if (R.booster > 0) {
      R.booster = Math.max(0, R.booster - dt);
      R.afterT -= dt;
      if (R.afterT <= 0) {
        R.afterT = 0.055;
        R.afterimages.push({ x: R.px, y: R.py, life: 0.24, max: 0.24 });
      }
      if (wasBoosting && R.booster <= 0) {
        if (R.specialQueued && R.specialReady) {
          startSpecialAttack();
          return;
        }
      }
    }

    const boostMul = R.booster > 0 ? 1.75 : 1.0;
    const spd = R.cfg.scrollSpd * boostMul;
    R.dist += spd * dt;

    // Running dust particles
    R.dustT -= dt;
    if (R.dustT <= 0) {
      R.dustT = R.booster > 0 ? 0.05 : 0.13;
      rp(R.px - 22, R.py + 22, {
        vx: -spd * 0.35, vy: rand(-22, -4),
        c: R.booster > 0 ? pick(['#FFE14D', '#5CEBFF']) : 'rgba(255,255,255,.78)',
        s: rand(3, 6), life: .3, max: .3
      });
    }

    // Wave progress -> Boss arrival
    if (!R.bossPhase) {
      R.waveT += dt * (R.booster > 0 ? 1.25 : 1.0);
      updWaveBar();
      if (R.waveT >= R.cfg.waveDur) {
        R.bossPhase = true;
        R.bossX = RV.w + 100;
        R.bossY = RV.laneY[1];
        R.bossTargetLane = 1;
        R.nextBossThrow = 1.15;
        updWaveBar();
        sfx.boom();
        R.shake = 0.25;
        HR.ui.toast(`😈 ${R.cfg.label} 등장! 부품을 모아 필살기로 물리쳐요!`, 2100);
      }
    } else {
      // Boss slides in and hovers smoothly toward target lane
      const goalX = RV.w - 86;
      R.bossX += (goalX - R.bossX) * Math.min(1, dt * 4.5);
      const bGoalY = RV.laneY[R.bossTargetLane] + Math.sin(R.t * 3.0) * 10;
      R.bossY += (bGoalY - R.bossY) * Math.min(1, dt * 5.0);

      R.nextBossThrow -= dt;
      if (R.nextBossThrow <= 0) {
        const ok = spawnBossThrow();
        R.nextBossThrow = ok ? R.cfg.bossThrowInterval * rand(0.88, 1.12) : SPAWN_RETRY_DELAY;
      }
    }

    // Normal wave obstacle spawning (stops once boss arrives)
    if (!R.bossPhase) {
      R.nextObs -= dt * (R.booster > 0 ? 1.2 : 1.0);
      if (R.nextObs <= 0) {
        const ok = spawnObstacleWave();
        R.nextObs = ok ? R.cfg.obsInterval * rand(0.86, 1.14) : SPAWN_RETRY_DELAY;
      }
    }

    // Item spawning (continues in boss phase so item_part always spawns!)
    R.nextItem -= dt;
    if (R.nextItem <= 0) {
      const ok = spawnItem();
      R.nextItem = ok
        ? (R.bossPhase ? R.cfg.itemInterval * 0.92 : R.cfg.itemInterval) * rand(0.88, 1.14)
        : SPAWN_RETRY_DELAY;
    }

    // Drone warnings update -> spawn drone when timer reaches 0
    for (let i = R.warnings.length - 1; i >= 0; i--) {
      const w = R.warnings[i];
      w.timer -= dt;
      if (w.timer <= 0) {
        pushObstacle('drone', w.lane, w.fromBoss);
        R.warnings.splice(i, 1);
      }
    }

    // Update obstacles & collisions
    for (let i = R.obs.length - 1; i >= 0; i--) {
      const o = R.obs[i];
      o.t += dt;
      o.x -= spd * o.spdMul * dt;
      if (o.dropT > 0) {
        o.dropT = Math.max(0, o.dropT - dt);
        const p = 1 - o.dropT / 0.22;
        o.y = o.fromY + (RV.laneY[o.lane] - o.fromY) * p - Math.sin(p * Math.PI) * 26;
      } else {
        o.y = RV.laneY[o.lane] + (o.kind === 'drone' ? Math.sin(o.t * 10) * 5 : 0);
      }

      if (o.x < -70) { R.obs.splice(i, 1); continue; }

      const dx = Math.abs(o.x - R.px);
      const dy = Math.abs(o.y - R.py);
      if (dx < 34 && dy < RV.laneH * 0.42) {
        if (R.booster > 0) {
          // Smash obstacle! Debris + +10 score popup
          R.obs.splice(i, 1);
          R.score += 10;
          updScore();
          R.shake = Math.max(R.shake, 0.14);
          sfx.boom();
          rtext(o.x, o.y - 24, '+10 💥', '#FFE14D');
          const debrisCol = o.kind === 'cone' ? '#FF7A2F' : (o.kind === 'crate' ? '#C98A4B' : '#5CEBFF');
          for (let k = 0; k < 12; k++) {
            rp(o.x, o.y, { vx: rand(-180, 260), vy: rand(-220, 120), g: 560, c: k % 3 === 0 ? '#FFE14D' : debrisCol, s: rand(4, 9), life: .55, max: .55, type: k % 2 ? 'star' : 'dot' });
          }
        } else if (R.specialShield > 0) {
          R.obs.splice(i, 1);
          sfx.coin();
          rtext(o.x, o.y - 20, '🛡️ 방어!', '#5CEBFF');
          for (let k = 0; k < 8; k++) rp(o.x, o.y, { vx: rand(-160, 160), vy: rand(-160, 160), c: '#5CEBFF', s: 5, life: .4, max: .4, type: 'star' });
        } else if (R.hitInv <= 0) {
          // Non-stopping bounce hit + 1.5s translucent invincibility
          R.obs.splice(i, 1);
          R.hearts--;
          R.hitInv = HIT_INV_DUR;
          R.hitBounce = 0.38;
          R.shake = 0.28;
          sfx.hit();
          updHearts(true);
          for (let k = 0; k < 8; k++) {
            rp(R.px, R.py - 16, { vx: rand(-180, 180), vy: rand(-220, -40), g: 560, c: '#FF4F7B', s: 6.5, life: .55, max: .55, type: 'heart' });
          }
          if (R.hearts <= 0) { gameOver(); return; }
          HR.ui.toast(pick(['괜찮아! 계속 달려요! 💪', '다른 줄을 톡! 눌러 피해요! 👆', '힘내요! 할 수 있어! 💖']), 1150);
        }
      }
    }

    // Update items & magnet pull
    for (let i = R.items.length - 1; i >= 0; i--) {
      const it = R.items[i];
      it.t += dt;

      if (R.magnet > 0 && it.kind === 'part') {
        const dxM = R.px - it.x;
        const dyM = R.py - it.y;
        const distM = Math.hypot(dxM, dyM);
        if (distM < 340 && distM > 1) {
          const pull = 560 * dt;
          it.x += (dxM / distM) * pull;
          it.y += (dyM / distM) * pull;
        } else {
          it.x -= spd * dt;
          it.y = RV.laneY[it.lane];
        }
      } else {
        it.x -= spd * dt;
        it.y = RV.laneY[it.lane];
      }

      if (it.x < -60) { R.items.splice(i, 1); continue; }

      const dx = Math.abs(it.x - R.px);
      const dy = Math.abs(it.y - R.py);
      if (dx < 38 && dy < RV.laneH * 0.46) {
        R.items.splice(i, 1);
        collectItem(it);
      }
    }
  }

  function collectItem(it) {
    if (it.kind === 'part') {
      R.score += 5;
      updScore();
      if (!R.specialReady) R.gauge = Math.min(R.partsNeed, R.gauge + 1);
      sfx.coin();
      rtext(it.x, it.y - 22, '⚙️ 부품!', '#FFB300');
      for (let k = 0; k < 8; k++) rp(it.x, it.y, { vx: rand(-140, 140), vy: rand(-140, 140), c: pick(['#FFE14D', '#fff']), s: 5, life: .4, max: .4, type: 'star' });
      updGauge();
      if (R.gauge >= R.partsNeed && !R.specialReady) {
        R.specialReady = true;
        $('#gauge').classList.add('giant');
        syncSpecialBtn();
        sfx.win();
        HR.ui.toast('⚡ 충전 100%! [필살기 공격!] 버튼을 눌러요!', 1700);
      }
    } else if (it.kind === 'booster') {
      R.score += 15;
      updScore();
      activateBooster();
    } else if (it.kind === 'heart') {
      if (R.hearts < R.maxHearts) {
        R.hearts++;
        updHearts();
        rtext(it.x, it.y - 22, '💖 +1 체력!', '#FF5E8A');
      } else {
        R.score += 20;
        updScore();
        rtext(it.x, it.y - 22, '💖 +20!', '#FF5E8A');
      }
      sfx.win();
      for (let k = 0; k < 10; k++) rp(it.x, it.y, { vx: rand(-150, 150), vy: rand(-180, -20), g: 380, c: '#FF5E8A', s: 6, life: .55, max: .55, type: 'heart' });
    } else if (it.kind === 'magnet') {
      R.magnet = MAGNET_DUR;
      R.score += 10;
      updScore();
      sfx.jump2();
      rtext(it.x, it.y - 22, '🧲 자석 ON!', '#5CEBFF');
      for (let k = 0; k < 10; k++) rp(it.x, it.y, { vx: rand(-160, 160), vy: rand(-160, 160), c: pick(['#5CEBFF', '#FF6EB4', '#fff']), s: 5.5, life: .45, max: .45, type: 'star' });
    }
  }

  function stageClear() {
    R.over = true;
    R.cleared = true;
    R.specialReady = false;
    R.specialQueued = false;
    R.booster = 0;
    syncSpecialBtn();
    R.bossKO = 0.01;
    sfx.boom();
    R.shake = 0.4;
    for (let k = 0; k < 36; k++) {
      rp(R.bossX, R.bossY, { vx: rand(-340, 340), vy: rand(-360, 180), g: 480, c: pick(['#FFE14D', '#fff', '#B58CFF', '#FF8CC6']), s: rand(6, 13), life: 1.1, max: 1.1, type: 'star' });
    }
    const prevCleared = P.d.runStage;
    if (R.stage > P.d.runStage) P.d.runStage = R.stage;
    save();

    const clearedStage = R.stage;
    setTimeout(() => {
      if (!R || !R.over) return;
      const hasNext = clearedStage < MAX_STAGE;
      $('#runOverBox').innerHTML = `<div class="ban-stars">⭐⭐⭐</div>
        <div class="pop-art">${activeHeroHTML(P.d.hero, P.d.skin, 'victory')}</div>
        <div class="pop-title"><b>${NM()}</b> 대원, ${clearedStage}단계 클리어! 🎉</div>
        <div class="stats">⭐ 점수 ${R.score}점 · ${getSkinName('gb')} 부품 ${P.d.parts.gb.length} / 5 수집!</div>
        ${!P.d.gb ? HR.ui.progressHTML(P.d.runStage, MAX_STAGE, `${getSkinName('gb')} 출동 대원`, '단계') : ''}
        <div class="pop-btns">
          ${hasNext ? `<button type="button" class="btn big go" id="roNext">🚀 ${clearedStage + 1}단계 출동!</button>` : ''}
          <button type="button" class="btn big ${hasNext ? 'soft' : 'go'}" id="roAgain">🔄 다시!</button>
          <button type="button" class="btn big soft" id="roHome">🏠</button>
        </div>`;
      $('#runOver').classList.remove('hidden');
      const nb = $('#roNext');
      if (nb) nb.onclick = () => { sfx.click(); start(clearedStage + 1); };
      $('#roAgain').onclick = () => { sfx.click(); start(clearedStage); };
      $('#roHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
      sfx.win();
      confetti(90);
      if (P.d.runStage > prevCleared) {
        setTimeout(() => HR.ui.checkUnlocks(), 700);
      }
    }, 950);
  }

  function gameOver() {
    R.over = true;
    R.specialReady = false;
    R.specialQueued = false;
    syncSpecialBtn();
    sfx.over();
    $('#gauge').classList.remove('giant');
    setTimeout(() => {
      if (!R || !R.over) return;
      $('#runOverBox').innerHTML = `<div class="pop-art">${activeHeroHTML(P.d.hero, P.d.skin, 'hit')}</div>
        <div class="pop-title">아깝다! <b>${NM()}</b> 대원, 다시 도전! 💪</div>
        <div class="stats">가고 싶은 줄을 톡! 눌러 장애물을 피하고 부품을 모아 봐요!</div>
        <div class="pop-btns">
          <button type="button" class="btn big go" id="roAgain">🔄 ${R.stage}단계 다시!</button>
          <button type="button" class="btn big soft" id="roHome">🏠</button>
        </div>`;
      $('#runOver').classList.remove('hidden');
      $('#roAgain').onclick = () => { sfx.click(); start(R.stage); };
      $('#roHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
    }, 650);
  }

  function pause() {
    if (!R || R.over || R.paused || R.guideOpen) return;
    R.paused = true;
    $('#runPaused').classList.remove('hidden');
  }

  // ==================== DRAWING ====================

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawCloud(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(255,255,255,.92)';
    c.beginPath();
    c.arc(0, 0, 18, 0, 7);
    c.arc(22, -9, 22, 0, 7);
    c.arc(46, 0, 16, 0, 7);
    c.fill();
    rr(c, -8, 0, 62, 16, 8);
    c.fill();
    c.restore();
  }

  function drawCity(c, layer, off, col, win, baseY) {
    const L = layer.len;
    const start = -(off % L);
    for (let base = start; base < RV.w; base += L) {
      for (const b of layer.arr) {
        const x = base + b.x;
        if (x > RV.w || x + b.w < 0) continue;
        const h = b.h * 0.55;
        const y = baseY - h;
        c.fillStyle = col;
        rr(c, x, y, b.w, h + 10, 6);
        c.fill();
        if (win) {
          c.fillStyle = win;
          for (let wy = y + 9; wy < baseY - 10; wy += 16) {
            for (let wx = x + 7; wx < x + b.w - 12; wx += 14) {
              rr(c, wx, wy, 6, 8, 2);
              c.fill();
            }
          }
        }
      }
    }
  }

  function drawRoad(c) {
    const W = RV.w;
    const H = RV.h;
    const top = RV.roadTop;
    const bot = RV.roadBottom;
    const lh = RV.laneH;

    // Top grass shoulder
    c.fillStyle = '#6BD458';
    c.fillRect(-40, top - 16, W + 80, 18);
    c.fillStyle = '#4EAB3E';
    c.fillRect(-40, top - 3, W + 80, 4);

    // 3-lane track surface
    const laneColors = ['#667892', '#5A6C86', '#667892'];
    for (let i = 0; i < 3; i++) {
      const ly = top + i * lh;
      c.fillStyle = laneColors[i];
      c.fillRect(-40, ly, W + 80, lh);

      // Subtle active lane tint
      if (i === R.targetLane) {
        c.fillStyle = 'rgba(255, 255, 255, 0.08)';
        c.fillRect(0, ly, W, lh);
      }

      // Tap highlight feedback
      if (R.laneFlash[i] > 0) {
        const a = (R.laneFlash[i] / 0.28) * 0.36;
        c.fillStyle = `rgba(92, 235, 255, ${a.toFixed(3)})`;
        c.fillRect(0, ly, W, lh);
      }
    }

    // Dashed lane dividers scrolling with R.dist
    c.fillStyle = 'rgba(255, 255, 255, 0.78)';
    const dashStep = 76;
    const dashOff = R.dist % dashStep;
    for (let div = 1; div <= 2; div++) {
      const dy = top + div * lh - 2;
      for (let x = -dashOff - dashStep; x < W + dashStep; x += dashStep) {
        rr(c, x, dy, 38, 4, 2);
        c.fill();
      }
    }

    // Road curb borders
    c.fillStyle = '#FFE14D';
    c.fillRect(-40, top, W + 80, 4);
    c.fillRect(-40, bot - 4, W + 80, 4);

    // Bottom grass / sidewalk area
    c.fillStyle = '#5CC74A';
    c.fillRect(-40, bot, W + 80, H - bot + 40);

    // Tap ripples
    for (const rp0 of R.ripples) {
      c.save();
      c.globalAlpha = (rp0.life / rp0.max) * 0.75;
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(rp0.x, rp0.y, rp0.r, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
  }

  function drawDroneWarnings(c) {
    for (const w of R.warnings) {
      const ly = RV.roadTop + w.lane * RV.laneH;
      const cy = RV.laneY[w.lane];
      const pulse = 0.55 + Math.abs(Math.sin(R.t * 18)) * 0.45;

      // Subtle caution stripe across the lane
      c.save();
      c.fillStyle = `rgba(255, 225, 77, ${(0.18 * pulse).toFixed(3)})`;
      c.fillRect(0, ly + 4, RV.w, RV.laneH - 8);

      // Yellow '!' warning badge on right edge of lane
      const wx = RV.w - 48;
      c.translate(wx, cy);
      const sc = 0.92 + pulse * 0.18;
      c.scale(sc, sc);
      c.fillStyle = '#FFE14D';
      c.strokeStyle = INK;
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(0, -24);
      c.lineTo(24, 18);
      c.lineTo(-24, 18);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = '#D92020';
      c.font = 'bold 26px Jua, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('!', 0, 3);
      c.restore();
    }
  }

  function drawObstacle(c, o) {
    const imgName = o.kind === 'cone' ? 'obs_cone' : (o.kind === 'crate' ? 'obs_crate' : 'obs_drone');
    const im = getMode1Img(imgName);
    const sz = Math.min(RV.laneH * 0.86, o.kind === 'drone' ? 68 : 62);

    c.save();
    // Ground shadow
    c.fillStyle = 'rgba(0,0,0,.24)';
    c.beginPath();
    c.ellipse(o.x, RV.laneY[o.lane] + sz * 0.38, sz * 0.36, 7, 0, 0, Math.PI * 2);
    c.fill();

    c.translate(o.x, o.y);
    if (im) {
      c.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    } else if (o.kind === 'cone') {
      c.fillStyle = '#FF6D24';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, -22); c.lineTo(18, 18); c.lineTo(-18, 18); c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = '#fff';
      c.fillRect(-9, -2, 18, 6);
    } else if (o.kind === 'crate') {
      c.fillStyle = '#D49450';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      rr(c, -21, -21, 42, 42, 6);
      c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-16, -16); c.lineTo(16, 16); c.moveTo(16, -16); c.lineTo(-16, 16); c.stroke();
    } else {
      c.fillStyle = '#4B5E82';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.beginPath(); c.ellipse(0, 0, 24, 15, 0, 0, Math.PI * 2); c.fill(); c.stroke();
      c.fillStyle = '#FF4F7B';
      c.beginPath(); c.arc(-8, 0, 6, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }

  function drawItem(c, it) {
    const map = { part: 'item_part', booster: 'item_booster', heart: 'item_heart', magnet: 'item_magnet' };
    const im = getMode1Img(map[it.kind]);
    const bob = Math.sin(it.t * 5) * 4;
    const sz = Math.min(RV.laneH * 0.78, 54);
    const glowCols = {
      part: 'rgba(255, 225, 77, .38)',
      booster: 'rgba(92, 235, 255, .45)',
      heart: 'rgba(255, 94, 138, .38)',
      magnet: 'rgba(182, 124, 255, .42)'
    };

    c.save();
    c.translate(it.x, it.y + bob);
    c.fillStyle = glowCols[it.kind] || 'rgba(255,255,255,.35)';
    c.beginPath();
    c.arc(0, 0, sz * 0.56, 0, Math.PI * 2);
    c.fill();

    if (im) {
      c.drawImage(im, -sz / 2, -sz / 2, sz, sz);
    } else {
      c.font = 'bold 28px Jua, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const ico = it.kind === 'part' ? '⚙️' : (it.kind === 'booster' ? '⚡' : (it.kind === 'heart' ? '💖' : '🧲'));
      c.fillText(ico, 0, 0);
    }
    c.restore();
  }

  function drawBoss(c) {
    if (!R.bossPhase) return;
    c.save();
    const hurtShake = R.bossHurt > 0 ? rand(-6, 6) : 0;
    const bx = R.bossX + hurtShake;
    const by = R.bossY;

    // Boss HP bar (1 or 2 clear segments)
    if (R.bossKO <= 0) {
      const segW = 38;
      const gap = 6;
      const totalW = R.bossMaxHp * segW + (R.bossMaxHp - 1) * gap + 12;
      const bh = 18;
      const barY = by - 68;

      c.fillStyle = '#fff';
      rr(c, bx - totalW / 2, barY, totalW, bh, 9);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.stroke();

      for (let i = 0; i < R.bossMaxHp; i++) {
        const sx = bx - totalW / 2 + 6 + i * (segW + gap);
        c.fillStyle = i < R.bossHp ? '#FF4772' : '#E3DCEB';
        rr(c, sx, barY + 3, segW, bh - 6, 5);
        c.fill();
      }
      c.font = 'bold 14px Jua, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.lineWidth = 4;
      c.strokeStyle = INK;
      c.strokeText(`😈 HP ${R.bossHp}/${R.bossMaxHp}`, bx, barY - 10);
      c.fillText(`😈 HP ${R.bossHp}/${R.bossMaxHp}`, bx, barY - 10);
    }

    c.translate(bx, by);
    if (R.bossKO > 0) {
      const k = Math.min(1, R.bossKO);
      c.translate(0, -k * 64);
      c.rotate(k * 9);
      c.scale(Math.max(0, 1 - k), Math.max(0, 1 - k));
    }

    const mode1Boss = R.bossThrow > 0 ? getMode1Img('boss_throw') : getMode1Img('boss_idle');
    if (mode1Boss && R.bossKO <= 0) {
      c.drawImage(mode1Boss, -58, -58, 116, 116);
    } else {
      const im = R.bossKO > 0 ? IMGC.vil_k : (R.bossHurt > 0 ? IMGC.vil_h : IMGC.vil_n);
      if (ready(im)) c.drawImage(im, -54, -54, 108, 108);
    }
    c.restore();
  }

  function drawPlayer(c) {
    const px = R.px;
    const bounceY = R.hitBounce > 0 ? -Math.sin((R.hitBounce / 0.38) * Math.PI) * 24 : 0;
    const py = R.py + bounceY;
    const isSpecial = R.attackBeam > 0 || R.transform > 0;
    const isBoost = R.booster > 0;
    const spSize = Math.min(RV.laneH * 1.18, 92);

    // Shadow
    c.fillStyle = 'rgba(0,0,0,.22)';
    c.beginPath();
    c.ellipse(px, R.py + spSize * 0.36, isSpecial ? 42 : 26, 7, 0, 0, Math.PI * 2);
    c.fill();

    // Booster afterimages
    if (R.afterimages.length) {
      const dashSp = getSpriteImg(P.d.hero, P.d.skin, 'dash_attack');
      for (const af of R.afterimages) {
        c.save();
        c.globalAlpha = (af.life / af.max) * 0.42;
        if (dashSp) c.drawImage(dashSp, af.x - spSize / 2, af.y - spSize * 0.56, spSize, spSize);
        c.restore();
      }
    }

    // Magnet aura
    if (R.magnet > 0) {
      c.save();
      const pulse = 1 + Math.sin(R.t * 10) * 0.08;
      c.strokeStyle = 'rgba(92, 235, 255, .75)';
      c.lineWidth = 3;
      c.setLineDash([8, 6]);
      c.beginPath();
      c.arc(px, py, 44 * pulse, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Booster glowing aura (blinks rapidly in final 1.0s to warn of ending)
    if (isBoost) {
      const blinkHide = R.booster <= 1.0 && Math.floor(R.booster * 14) % 2 === 0;
      if (!blinkHide) {
        c.save();
        const pr = 1 + Math.sin(R.t * 22) * 0.1;
        const gr = c.createRadialGradient(px, py, 10, px, py, 64 * pr);
        gr.addColorStop(0, 'rgba(255, 240, 120, .65)');
        gr.addColorStop(.55, 'rgba(92, 235, 255, .48)');
        gr.addColorStop(1, 'rgba(92, 235, 255, 0)');
        c.fillStyle = gr;
        c.beginPath();
        c.arc(px, py, 64 * pr, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#FFE14D';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(px, py, 46 * pr, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }

    // Special beam & aura
    if (isSpecial) {
      const fxc = skinFX(P.d.hero, P.d.skin);
      const pr = 1 + Math.sin(R.t * 14) * .08;
      const gr = c.createRadialGradient(px, py, 10, px, py, 95 * pr);
      gr.addColorStop(0, fxc.glow + '.6)');
      gr.addColorStop(1, fxc.glow + '0)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(px, py, 95 * pr, 0, Math.PI * 2);
      c.fill();

      if (R.attackBeam > 0) {
        const x0 = px + 34;
        const y0 = py - 6;
        const x1 = R.bossPhase ? R.bossX : RV.w + 20;
        const y1 = R.bossPhase ? R.bossY : py - 6;
        const pulse = 1 + Math.sin(R.t * 45) * .16;
        c.lineCap = 'round';
        [[34 * pulse, fxc.c2, .55], [20 * pulse, fxc.c1, .95], [8, '#FFFFFF', 1]].forEach(([w, col, al]) => {
          c.globalAlpha = al;
          c.lineWidth = w;
          c.strokeStyle = col;
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x1, y1);
          c.stroke();
        });
        c.globalAlpha = 1;
        const vfxIm = getVfxImg(P.d.hero, P.d.skin);
        if (vfxIm && R.bossPhase) {
          c.save();
          c.globalAlpha = .88;
          c.translate(x1, y1);
          c.rotate(R.t * 5);
          const vs = 110 * pulse;
          c.drawImage(vfxIm, -vs / 2, -vs / 2, vs, vs);
          c.restore();
        }
      }
    }

    // Character sprite selection (immediate run_01 <-> run_02 from frame 0)
    const isHitPose = R.hitInv > HIT_INV_DUR - 0.42;
    let state = 'run_01';
    let pose = 'run1';
    if (R.cleared) { state = 'victory'; pose = 'victory'; }
    else if (isSpecial || isBoost) { state = 'dash_attack'; pose = 'attack'; }
    else if (isHitPose) { state = 'hit'; pose = 'hit'; }
    else {
      const f = Math.floor(R.t * 8.5) % 2 === 0;
      state = f ? 'run_01' : 'run_02';
      pose = f ? 'run1' : 'run2';
    }

    const sp = getSpriteImg(P.d.hero, P.d.skin, state);
    const im = sp || img(`act_${P.d.hero}_${P.d.skin}_${pose}`, () => activeHeroSVG(P.d.hero, P.d.skin, { w: 300, pose }));

    c.save();
    c.translate(px, py);
    // 1.5s translucent invincibility after hit (without stopping)
    if (!isSpecial && !isBoost && R.hitInv > 0) {
      c.globalAlpha = Math.floor(R.hitInv * 14) % 2 === 0 ? 0.35 : 0.72;
    }

    if (R.specialShield > 0 && !isSpecial) {
      const fxc = skinFX(P.d.hero, P.d.skin);
      c.strokeStyle = fxc.c1;
      c.lineWidth = 3.5;
      c.beginPath();
      c.arc(0, 0, 44, 0, Math.PI * 2);
      c.stroke();
    }

    const bob = (isBoost || isSpecial) ? 0 : Math.abs(Math.sin(R.t * 17)) * -3.5;
    const drawSz = isSpecial ? spSize * 1.25 : spSize;
    if (sp) {
      c.drawImage(sp, -drawSz / 2, -drawSz * 0.56 + bob, drawSz, drawSz);
    } else if (ready(im)) {
      c.drawImage(im, -drawSz * 0.42, -drawSz * 0.56 + bob, drawSz * 0.84, drawSz * 1.05);
    }
    c.restore();
  }

  function drawSpeedLines(c) {
    if (R.booster <= 0) return;
    c.save();
    c.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    c.lineWidth = 3;
    const count = 14;
    for (let i = 0; i < count; i++) {
      const seed = (i * 97 + Math.floor(R.t * 28) * 31) % 1000;
      const y = RV.roadTop - 20 + ((i + 0.5) / count) * (RV.roadBottom - RV.roadTop + 40);
      const x = RV.w - ((R.dist * 1.9 + seed * 1.7) % (RV.w + 220));
      const len = 55 + (seed % 85);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + len, y);
      c.stroke();
    }
    c.restore();
  }

  // "번개파워!" comic explosion VFX (image + full canvas comic fallback)
  function drawBoosterPowerVfx(c) {
    const vfx = R.boosterPowerVfx;
    if (!vfx) return;
    const t = vfx.t;
    const dur = vfx.dur;

    // Scale 0.4 -> 1.15 -> 1.0 -> fade out
    let sc = 1.0;
    let alpha = 1.0;
    if (t < 0.16) {
      const p = t / 0.16;
      sc = 0.4 + (1.15 - 0.4) * (1 - Math.pow(1 - p, 3));
    } else if (t < 0.28) {
      const p = (t - 0.16) / 0.12;
      sc = 1.15 + (1.0 - 1.15) * p;
    } else if (t > dur - 0.30) {
      const p = (t - (dur - 0.30)) / 0.30;
      alpha = Math.max(0, 1 - p);
      sc = 1.0 + p * 0.08;
    }

    const cx = RV.w * 0.5;
    const cy = Math.max(124, RV.roadTop - 6);

    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    c.scale(sc, sc);

    const im = getMode1Img('vfx_booster_power');
    if (im) {
      const w = Math.min(RV.w * 0.58, 340);
      const h = w * (im.naturalHeight / Math.max(1, im.naturalWidth));
      c.drawImage(im, -w / 2, -h / 2, w, h);
    } else {
      // Comic burst speech bubble + lightning + stars + speed lines + skewed "번개파워!"
      const spikes = 16;
      c.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i / (spikes * 2)) * Math.PI * 2;
        const rx = i % 2 === 0 ? 156 : 112;
        const ry = i % 2 === 0 ? 74 : 46;
        const px0 = Math.cos(a) * rx;
        const py0 = Math.sin(a) * ry;
        if (i === 0) c.moveTo(px0, py0);
        else c.lineTo(px0, py0);
      }
      c.closePath();
      c.fillStyle = '#FFE14D';
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = '#FF2E4D';
      c.stroke();
      c.lineWidth = 3;
      c.strokeStyle = '#FFFFFF';
      c.stroke();

      // Speed rays & comic stars
      drawStar(c, -135, -38, 16, 7, R.t * 4, '#FFFFFF', 2.5);
      drawStar(c, 138, -32, 18, 8, -R.t * 4, '#5CEBFF', 2.5);
      drawStar(c, 126, 40, 14, 6, R.t * 5, '#FFE14D', 2);

      // Lightning bolt accents
      c.fillStyle = '#FFF58C';
      c.strokeStyle = '#FF2E4D';
      c.lineWidth = 3;
      [[-124, 18, -1], [122, -4, 1]].forEach(([lx, ly, dir]) => {
        c.save();
        c.translate(lx, ly);
        c.scale(dir, 1);
        c.beginPath();
        c.moveTo(4, -22); c.lineTo(-10, 2); c.lineTo(0, 2); c.lineTo(-6, 22); c.lineTo(12, -4); c.lineTo(2, -4);
        c.closePath();
        c.fill(); c.stroke();
        c.restore();
      });

      // Skewed italic "번개파워!" with layered yellow / red / white outlines & blue gradient
      c.save();
      c.transform(1, -0.06, -0.26, 1, 0, 4);
      c.font = '900 54px Jua, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';

      c.lineWidth = 18;
      c.strokeStyle = '#FFE14D';
      c.strokeText('번개파워!', 0, 0);

      c.lineWidth = 12;
      c.strokeStyle = '#FF2E4D';
      c.strokeText('번개파워!', 0, 0);

      c.lineWidth = 6;
      c.strokeStyle = '#FFFFFF';
      c.strokeText('번개파워!', 0, 0);

      const tg = c.createLinearGradient(0, -28, 0, 28);
      tg.addColorStop(0, '#9BF8FF');
      tg.addColorStop(0.5, '#2584FF');
      tg.addColorStop(1, '#0C3BC9');
      c.fillStyle = tg;
      c.fillText('번개파워!', 0, 0);
      c.restore();
    }
    c.restore();
  }

  function draw() {
    const c = rctx;
    c.setTransform(RV.scale, 0, 0, RV.scale, 0, 0);
    if (!R) return;
    const W = RV.w;
    const H = RV.h;
    const top = RV.roadTop;
    const d = R.dist;

    c.save();
    if (R.shake > 0) c.translate(rand(-1, 1) * R.shake * 26, rand(-1, 1) * R.shake * 26);

    // Sky
    const sky = c.createLinearGradient(0, 0, 0, top);
    if (R.attackBeam > 0 || R.transform > 0) {
      sky.addColorStop(0, '#7D6BFF'); sky.addColorStop(1, '#FFD6F2');
    } else if (R.bossPhase) {
      sky.addColorStop(0, '#5D8BFF'); sky.addColorStop(1, '#FFE0EC');
    } else {
      sky.addColorStop(0, '#5EBEFF'); sky.addColorStop(1, '#D6F4FF');
    }
    c.fillStyle = sky;
    c.fillRect(-40, -40, W + 80, top + 40);

    // Clouds & city skyline
    for (const cl of CLOUDS) {
      const span = W + 260;
      const x = ((cl.x - d * cl.sp) % span + span) % span - 130;
      drawCloud(c, x, Math.min(top - 38, cl.y), cl.s);
    }
    drawCity(c, CITY_FAR, d * .15, '#B4D2F4', null, top - 12);
    drawCity(c, CITY_NEAR, d * .32, '#86AEE6', '#FFF3A8', top - 12);

    // 3-lane track
    drawRoad(c);
    drawSpeedLines(c);
    drawDroneWarnings(c);

    // Depth-sorted lane entities (top lane -> bottom lane)
    for (let lane = 0; lane < 3; lane++) {
      for (const it of R.items) {
        if (it.lane === lane) drawItem(c, it);
      }
      for (const o of R.obs) {
        if (o.lane === lane) drawObstacle(c, o);
      }
      if (R.targetLane === lane) drawPlayer(c);
    }

    drawBoss(c);

    // Particles
    for (const p of R.parts) {
      c.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      if (p.type === 'star') drawStar(c, p.x, p.y, p.s, p.s * .45, p.rot, p.c);
      else if (p.type === 'heart') drawHeart(c, p.x, p.y, p.s * 2.2, p.c);
      else { c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1;

    // Floating score / status texts
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const t of R.texts) {
      c.globalAlpha = Math.min(1, t.life * 2);
      c.font = 'bold 26px Jua, sans-serif';
      c.lineWidth = 6;
      c.strokeStyle = INK;
      c.strokeText(t.txt, t.x, t.y);
      c.fillStyle = t.c;
      c.fillText(t.txt, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();

    // Booster comic explosion overlay ("번개파워!")
    drawBoosterPowerVfx(c);

    // Special transform rays
    if (R.transform > 0) {
      c.save();
      c.translate(R.px, R.py);
      c.rotate(R.t * 2.5);
      for (let i = 0; i < 14; i++) {
        c.rotate(Math.PI / 7);
        c.fillStyle = i % 2 ? 'rgba(255,240,120,.5)' : 'rgba(255,255,255,.5)';
        c.beginPath(); c.moveTo(0, 0); c.lineTo(-34, -W); c.lineTo(34, -W); c.fill();
      }
      c.restore();
    }

    if (R.flash > 0) {
      c.fillStyle = `rgba(255,255,255,${(R.flash * .8).toFixed(3)})`;
      c.fillRect(0, 0, W, H);
    }
  }

  function handleCanvasTap(e) {
    if (!R || R.over || R.paused || R.guideOpen || HR.ui.isPopOpen()) return;
    if (e.target && e.target.closest('button,.overlay,.run-controls')) return;
    e.preventDefault();
    const rect = rc.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * RV.w;
    const vy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * RV.h;
    let lane = 1;
    if (vy < RV.roadTop + RV.laneH) lane = 0;
    else if (vy < RV.roadTop + RV.laneH * 2) lane = 1;
    else lane = 2;
    setLane(lane, vx, vy);
  }

  function initRunEvents() {
    $('#runPause').onclick = () => { sfx.click(); pause(); };
    $('#rpGo').onclick = () => { sfx.click(); if (R) R.paused = false; $('#runPaused').classList.add('hidden'); };
    $('#rpHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
    $('#runHome').onclick = () => { sfx.click(); HR.ui.goHome(); };

    const specialBtn = $('#runSpecial');
    if (specialBtn) {
      specialBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        triggerSpecial();
      });
    }

    $('#run').addEventListener('pointerdown', handleCanvasTap);

    document.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (!$('#run').classList.contains('active') || !R) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) setLane(R.targetLane - 1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        if (!e.repeat) setLane(R.targetLane + 1);
      } else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        if (!e.repeat) {
          if (R.guideOpen) {
            const goBtn = $('#guideGoBtn');
            if (goBtn) goBtn.click();
          } else {
            triggerSpecial();
          }
        }
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (R.paused) { R.paused = false; $('#runPaused').classList.add('hidden'); }
        else pause();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && R && $('#run').classList.contains('active')) pause();
    });
  }

  HR.run = { start, stop, resize, isActive: () => !!R, initRunEvents };
})(window.HR = window.HR || {});
