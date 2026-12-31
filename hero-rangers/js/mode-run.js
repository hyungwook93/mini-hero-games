(function (HR) {
  'use strict';

  const { $, INK, rand, pick, shuffle, HEROES, MAX_STAGE, getAssetKey, getSkinName, P, NM, ac, sfx } = HR;
  const { save } = HR.storage;
  const { activeHeroSVG, activeHeroHTML, profileHTML, hudHTML, robotSVG, villainSVG, heartSVG, skinFX, preloadCharacter, getSpriteImg, getVfxImg, CITY_FAR, CITY_NEAR, IMGC, img, ready } = HR.art;
  const { drawStar, drawHeart, confetti } = HR.fx;

  const rc = $('#runCanvas');
  const rctx = rc.getContext('2d');
  const RV = { w: 800, h: 400, scale: 1, ground: 330 };
  const GRAV = 2300;
  const JV = 840;
  const JV2 = 770;
  const MOVE_SPD = 260;

  const RUN_STAGES = [
    { stage: 1, bossHp: 2, projSpeed: 185, projInterval: 1.55, coinsNeed: 8,  salvoChance: 0.25, label: '1단계 · 물방울 악당' },
    { stage: 2, bossHp: 2, projSpeed: 205, projInterval: 1.38, coinsNeed: 9,  salvoChance: 0.40, label: '2단계 · 별 폭탄 악당' },
    { stage: 3, bossHp: 3, projSpeed: 225, projInterval: 1.25, coinsNeed: 10, salvoChance: 0.50, label: '3단계 · 에너지 악당' },
    { stage: 4, bossHp: 3, projSpeed: 245, projInterval: 1.12, coinsNeed: 11, salvoChance: 0.60, label: '4단계 · 번쩍 악당' },
    { stage: 5, bossHp: 4, projSpeed: 265, projInterval: 1.00, coinsNeed: 12, salvoChance: 0.70, label: '5단계 · 최종 장난감 보스' }
  ];

  const CLOUDS = [
    { x: 100, y: 250, s: 1, sp: .06 },
    { x: 450, y: 300, s: .8, sp: .045 },
    { x: 800, y: 220, s: 1.2, sp: .08 },
    { x: 1150, y: 320, s: .7, sp: .04 },
    { x: 1500, y: 270, s: .9, sp: .055 }
  ];

  let R = null;
  let rafId = 0;
  let lastT = 0;
  const keys = { left: false, right: false };
  const movePointers = { left: new Set(), right: new Set() };

  function syncSpecialBtn() {
    const btn = $('#runSpecial');
    if (!btn) return;
    const show = !!(R && R.specialReady && !R.over && R.transform <= 0 && R.attackBeam <= 0);
    btn.classList.toggle('hidden', !show);
  }

  function clearMovePointers() {
    movePointers.left.clear();
    movePointers.right.clear();
    keys.left = false;
    keys.right = false;
    const lb = $('#runLeft');
    const rb = $('#runRight');
    if (lb) lb.classList.remove('pressed');
    if (rb) rb.classList.remove('pressed');
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = innerWidth;
    const H = innerHeight;
    rc.width = Math.round(W * dpr);
    rc.height = Math.round(H * dpr);
    rc.style.width = W + 'px';
    rc.style.height = H + 'px';
    const s = Math.min(H / 400, W / 520);
    RV.scale = s * dpr;
    RV.w = W / s;
    RV.h = H / s;
    RV.ground = RV.h - Math.max(66, (RV.h - 400) * 0.4 + 66);
    if (R) {
      R.px = Math.max(55, Math.min(RV.w * .56, R.px));
      R.bossX = RV.w - 92;
    }
  }

  function start(stageNum) {
    const st = Math.max(1, Math.min(MAX_STAGE, stageNum || 1));
    const cfg = RUN_STAGES[st - 1];
    HR.ui.show('run');
    resize();
    clearMovePointers();
    preloadCharacter(getAssetKey(P.d.hero, P.d.skin));
    const poses = ['idle', 'run1', 'run2', 'jump', 'attack', 'hit', 'victory'];
    poses.forEach(pose => {
      img(`act_${P.d.hero}_${P.d.skin}_${pose}`, () => activeHeroSVG(P.d.hero, P.d.skin, { w: 300, pose }));
    });
    img('rb_' + P.d.hero + P.d.skin + '_attack', () => robotSVG(P.d.hero, P.d.skin, { w: 300, pose: 'attack' }));
    img('vil_n', () => villainSVG('n', { w: 220, boss: true }));
    img('vil_h', () => villainSVG('h', { w: 220, boss: true }));
    img('vil_k', () => villainSVG('k', { w: 220, boss: true }));

    R = {
      stage: st, cfg, t: 0, dist: 0,
      coins: 0, gauge: 0, coinsNeed: cfg.coinsNeed, specialReady: false,
      hearts: 4, maxHearts: 4, hitInv: 0, specialShield: 0,
      bossHp: cfg.bossHp, bossMaxHp: cfg.bossHp,
      bossX: RV.w - 92, bossY: RV.ground - 135, bossHurt: 0, bossKO: 0, bossWindup: 0,
      transform: 0, attackBeam: 0, giant: 0,
      px: Math.min(135, RV.w * .22), alt: 0, v: 0, jumps: 0,
      projs: [], cns: [], parts: [], texts: [],
      nextProj: 1.0, nextCoin: 1.6,
      shake: 0, flash: 0, over: false, cleared: false, paused: false,
      dustT: 0, started: false
    };

    $('#gIcon').innerHTML = hudHTML(P.d.hero, P.d.skin);
    $('#runStageBadge').textContent = `${st}단계`;
    updHearts();
    updGauge();
    $('#runOver').classList.add('hidden');
    $('#runPaused').classList.add('hidden');
    $('#runHint').classList.remove('hidden');
    $('#gauge').classList.remove('giant');
    syncSpecialBtn();
    lastT = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
    setTimeout(() => HR.ui.toast(`${NM()} 대원, ${cfg.label} 출동! 🚀`, 1800), 200);
  }

  function stop() {
    if (R) R.over = true;
    cancelAnimationFrame(rafId);
    rafId = 0;
    clearMovePointers();
    R = null;
    syncSpecialBtn();
  }

  function loop(now) {
    if (!R || !$('#run').classList.contains('active')) return;
    const dt = Math.min(.05, (now - lastT) / 1000);
    lastT = now;
    if (!R.paused && !HR.ui.isPopOpen()) {
      if (!R.over) update(dt);
      else updParts(dt);
    }
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function jump() {
    if (!R || R.over || R.paused || HR.ui.isPopOpen() || R.transform > 0 || R.attackBeam > 0) return;
    ac();
    if (!R.started) {
      R.started = true;
      $('#runHint').classList.add('hidden');
    }
    if (R.jumps < 2) {
      const g = RV.ground;
      if (R.jumps === 0) {
        R.v = JV;
        sfx.jump();
        for (let i = 0; i < 6; i++) rp(R.px + rand(-15, 15), g, { vx: rand(-80, 80), vy: rand(-120, -30), c: '#fff', s: rand(4, 8), life: .4, max: .4 });
      } else {
        R.v = JV2;
        sfx.jump2();
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2;
          rp(R.px, g - R.alt - 30, { vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, c: pick(['#fff', '#FFE14D', HEROES[P.d.hero].main]), s: 5, life: .4, max: .4, type: 'star' });
        }
      }
      R.jumps++;
    }
  }

  function rp(x, y, o) {
    R.parts.push(Object.assign({ x, y, vx: 0, vy: 0, g: 0, life: .6, max: .6, s: 6, c: '#fff', type: 'dot', rot: 0, vr: rand(-6, 6) }, o));
  }

  function rtext(x, y, txt, c) {
    R.texts.push({ x, y, txt, c, life: 1, max: 1 });
  }

  function spawnBossProjectile() {
    const types = R.stage === 1 ? ['drop', 'orb'] : ['drop', 'star', 'orb'];
    const burstCount = Math.random() < (R.cfg.salvoChance || 0.35) ? 2 : 1;
    const heights = shuffle([34, 86, 138]);
    for (let i = 0; i < burstCount; i++) {
      const kind = pick(types);
      const spd = R.cfg.projSpeed * rand(.92, 1.08) * (i === 1 ? .88 : 1);
      const startX = R.bossX - 42 + i * 38;
      const startY = R.bossY + rand(-12, 26);
      if (kind === 'drop') {
        const targetY = RV.ground - heights[i % heights.length];
        const flightT = Math.max(.85, (startX - R.px) / spd);
        R.projs.push({ kind: 'drop', x: startX, y: startY, vx: -spd, vy: (targetY - startY) / flightT, r: 12, rot: 0, t: 0 });
      } else if (kind === 'star') {
        R.projs.push({ kind: 'star', x: startX, y: RV.ground - 32 - i * 18, vx: -spd * 1.05, vy: -310, r: 13, rot: 0, t: 0, bounce: true });
      } else {
        const baseY = RV.ground - heights[i % heights.length];
        R.projs.push({ kind: 'orb', x: startX, y: baseY, baseY, vx: -spd * .92, vy: 0, r: 12.5, rot: 0, t: Math.random() * 6 });
      }
    }
    sfx.whoosh();
  }

  function spawnArenaCoins() {
    const count = Math.random() < .25 ? 2 : 1;
    const maxX = Math.max(180, RV.w * .54);
    for (let i = 0; i < count; i++) {
      R.cns.push({
        x: rand(70, maxX),
        dy: pick([44, 96, 146]),
        t: Math.random() * 6,
        life: 5.5
      });
    }
  }

  function triggerSpecial() {
    if (!R || R.over || R.paused || HR.ui.isPopOpen() || !R.specialReady || R.transform > 0 || R.attackBeam > 0) return;
    ac();
    R.specialReady = false;
    syncSpecialBtn();
    startTransformCounter();
  }

  function startTransformCounter() {
    R.gauge = R.coinsNeed;
    R.specialReady = false;
    R.transform = .95;
    R.flash = 1;
    sfx.transform();
    updGauge();
    syncSpecialBtn();
    const py = RV.ground - R.alt - 48;
    for (let i = 0; i < 30; i++) {
      const a = i / 30 * Math.PI * 2;
      rp(R.px, py, { vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, c: pick(['#FFE14D', '#fff', '#FF8CC6', '#4FB6FF']), s: rand(6, 11), life: .8, max: .8, type: 'star' });
    }
    // Clear enemy projectiles into sparkly stars
    R.projs.forEach(pr => {
      for (let k = 0; k < 10; k++) rp(pr.x, pr.y, { vx: rand(-220, 220), vy: rand(-220, 220), c: pick(['#FFE14D', '#fff', '#7CCBFF']), s: 6, life: .5, max: .5, type: 'star' });
    });
    R.projs.length = 0;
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
      t.y -= 50 * dt;
      if (t.life <= 0) R.texts.splice(i, 1);
    }
    if (R.flash > 0) R.flash = Math.max(0, R.flash - dt * 1.6);
    if (R.shake > 0) R.shake = Math.max(0, R.shake - dt);
    if (R.bossHurt > 0) R.bossHurt = Math.max(0, R.bossHurt - dt);
    if (R.bossKO > 0) R.bossKO += dt;
  }

  function update(dt) {
    R.t += dt;
    updParts(dt);
    R.bossX = RV.w - 92;
    R.bossY = RV.ground - 135 + Math.sin(R.t * 2.4) * 28;

    // Transform sequence
    if (R.transform > 0) {
      R.transform -= dt;
      if (Math.random() < .6) rp(R.px + rand(-60, 60), RV.ground - R.alt - rand(0, 120), { vx: 0, vy: -60, c: pick(['#FFE14D', '#fff']), s: rand(4, 8), life: .5, max: .5, type: 'star' });
      if (R.transform <= 0) {
        R.giant = 1.35;
        R.attackBeam = 1.15;
        R.gauge = 0;
        R.flash = 1;
        R.shake = .35;
        R.bossHp = Math.max(0, R.bossHp - 1);
        R.bossHurt = .95;
        sfx.zap();
        sfx.boom();
        updGauge();
        $('#gauge').classList.add('giant');
        HR.ui.toast(`${profileHTML(P.d.hero, P.d.skin, 'toast-avatar')} <span>${NM()} 대원, 필살 반격! 💥</span>`, 1500);
        rtext(R.bossX, R.bossY - 58, '명중! -1❤️', '#FF4F7B');
        for (let k = 0; k < 28; k++) {
          rp(R.bossX, R.bossY, { vx: rand(-320, 320), vy: rand(-320, 320), c: pick(['#FFE14D', '#fff', '#FF8CC6', '#7CCBFF']), s: rand(6, 12), life: .8, max: .8, type: 'star' });
        }
      }
      return;
    }

    // Giant robot counter-attack beam active
    if (R.attackBeam > 0) {
      R.dist += 160 * dt;
      R.attackBeam -= dt;
      R.giant = Math.max(0, R.giant - dt);
      if (Math.random() < .7) {
        rp(R.bossX + rand(-30, 30), R.bossY + rand(-30, 30), { vx: rand(-180, 180), vy: rand(-180, 180), c: pick(['#FFE14D', '#fff']), s: rand(5, 9), life: .4, max: .4, type: 'star' });
      }
      if (R.attackBeam <= 0) {
        R.giant = 0;
        R.specialShield = 2.0;
        $('#gauge').classList.remove('giant');
        if (R.bossHp <= 0) {
          stageClear();
          return;
        }
      }
      return;
    }

    if (!R.started) {
      R.dist += 160 * dt;
      return;
    }
    R.dist += 225 * dt;

    // Horizontal movement
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir !== 0) {
      R.px = Math.max(55, Math.min(RV.w * .56, R.px + dir * MOVE_SPD * dt));
    }

    // Vertical physics
    R.v -= GRAV * dt;
    R.alt += R.v * dt;
    if (R.alt <= 0) {
      if (R.v < -500 && R.jumps > 0) {
        for (let i = 0; i < 5; i++) rp(R.px + rand(-20, 20), RV.ground, { vx: rand(-100, 100), vy: rand(-90, -20), c: '#fff', s: rand(4, 7), life: .35, max: .35 });
      }
      R.alt = 0;
      R.v = 0;
      R.jumps = 0;
    }
    if (R.alt === 0) {
      R.dustT -= dt;
      if (R.dustT <= 0) {
        R.dustT = .14;
        rp(R.px - 16, RV.ground - 2, { vx: -40, vy: rand(-30, -8), c: 'rgba(255,255,255,.8)', s: rand(3, 5), life: .32, max: .32 });
      }
    }
    if (R.hitInv > 0) R.hitInv = Math.max(0, R.hitInv - dt);
    if (R.specialShield > 0) R.specialShield = Math.max(0, R.specialShield - dt);

    // Boss projectile spawning
    R.nextProj -= dt;
    if (R.nextProj <= .32 && R.nextProj > 0) R.bossWindup = 1;
    else R.bossWindup = 0;
    if (R.nextProj <= 0) {
      spawnBossProjectile();
      R.nextProj = R.cfg.projInterval * rand(.86, 1.12);
    }

    // Coin spawning (slowed ~45% for steady gauge charge)
    R.nextCoin -= dt;
    if (R.nextCoin <= 0 && R.cns.length < 2) {
      spawnArenaCoins();
      R.nextCoin = 3.4;
    }

    const py = RV.ground - R.alt;
    const pb = { x: R.px - 17, y: py - 62, w: 34, h: 58 };

    // Update projectiles
    for (let i = R.projs.length - 1; i >= 0; i--) {
      const pr = R.projs[i];
      pr.t += dt;
      pr.x += pr.vx * dt;
      pr.rot += dt * 7;
      if (pr.kind === 'star') {
        pr.vy += 900 * dt;
        pr.y += pr.vy * dt;
        if (pr.y > RV.ground - pr.r) {
          pr.y = RV.ground - pr.r;
          pr.vy = -340;
        }
      } else if (pr.kind === 'orb') {
        pr.y = pr.baseY + Math.sin(pr.t * 4.5) * 34;
      } else {
        pr.y += pr.vy * dt;
      }
      if (pr.x < -50 || pr.y > RV.h + 40) { R.projs.splice(i, 1); continue; }

      const dx = Math.max(pb.x, Math.min(pr.x, pb.x + pb.w)) - pr.x;
      const dy = Math.max(pb.y, Math.min(pr.y, pb.y + pb.h)) - pr.y;
      const hitR = pr.r * .72;
      if (dx * dx + dy * dy < hitR * hitR) {
        R.projs.splice(i, 1);
        if (R.specialShield > 0) {
          sfx.coin();
          rtext(pr.x, pr.y - 16, '🛡️ 실드 방어!', '#FFE14D');
          for (let k = 0; k < 10; k++) rp(pr.x, pr.y, { vx: rand(-200, 200), vy: rand(-200, 200), c: pick(['#FFE14D', '#5CEBFF', '#fff']), s: 6, life: .45, max: .45, type: 'star' });
        } else if (R.hitInv <= 0) {
          R.hearts--;
          R.hitInv = 1.6;
          sfx.hit();
          R.shake = .32;
          updHearts(true);
          for (let k = 0; k < 8; k++) rp(R.px, py - 40, { vx: rand(-200, 200), vy: rand(-250, -50), g: 600, c: '#FF4F7B', s: 7, life: .6, max: .6, type: 'heart' });
          if (R.hearts <= 0) { gameOver(); return; }
          HR.ui.toast(pick(['괜찮아! 피할 수 있어! 💪', '힘내요! 코인을 모아 반격! 💖', '점프로 쏙 피해 봐요! 🦘']), 1300);
        }
      }
    }

    // Update coins
    for (let i = R.cns.length - 1; i >= 0; i--) {
      const c = R.cns[i];
      c.t += dt;
      c.life -= dt;
      if (c.life <= 0) { R.cns.splice(i, 1); continue; }
      const cy = RV.ground - c.dy;
      if (c.x > pb.x - 18 && c.x < pb.x + pb.w + 18 && cy > pb.y - 18 && cy < pb.y + pb.h + 18) {
        R.cns.splice(i, 1);
        R.coins++;
        if (!R.specialReady) {
          R.gauge = Math.min(R.coinsNeed, R.gauge + 1);
        }
        sfx.coin();
        rtext(c.x, cy - 20, '⚡ 충전!', '#FFB300');
        for (let k = 0; k < 8; k++) rp(c.x, cy, { vx: rand(-150, 150), vy: rand(-150, 150), c: pick(['#FFE14D', '#fff']), s: 5, life: .4, max: .4, type: 'star' });
        updGauge();
        if (R.gauge >= R.coinsNeed && !R.specialReady) {
          R.specialReady = true;
          $('#gauge').classList.add('giant');
          syncSpecialBtn();
          sfx.win();
          HR.ui.toast('⚡ 충전 100%! [필살기 공격!] 버튼을 눌러 봐!', 1800);
        }
      }
    }
  }

  function stageClear() {
    R.over = true;
    R.cleared = true;
    R.specialReady = false;
    syncSpecialBtn();
    clearMovePointers();
    R.bossKO = .01;
    sfx.boom();
    R.shake = .4;
    for (let k = 0; k < 36; k++) {
      rp(R.bossX, R.bossY, { vx: rand(-350, 350), vy: rand(-380, 180), g: 500, c: pick(['#FFE14D', '#fff', '#B58CFF', '#FF8CC6']), s: rand(6, 13), life: 1.1, max: 1.1, type: 'star' });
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
        <div class="stats">${getSkinName('gb')} 부품 ${P.d.parts.gb.length} / 5 수집 완료!</div>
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

  function updHearts(lost) {
    $('#hearts').innerHTML = Array.from({ length: R.maxHearts }, (_, i) => heartSVG(i < R.hearts)).join('');
    if (lost) {
      const s = $('#hearts').children[R.hearts];
      if (s) s.classList.add('lost');
    }
  }

  function updGauge() {
    const p = R.attackBeam > 0 ? 100 : Math.min(100, R.gauge / R.coinsNeed * 100);
    $('#gFill').style.width = p + '%';
  }

  function gameOver() {
    R.over = true;
    R.specialReady = false;
    syncSpecialBtn();
    clearMovePointers();
    sfx.over();
    $('#gauge').classList.remove('giant');
    setTimeout(() => {
      if (!R || !R.over) return;
      $('#runOverBox').innerHTML = `<div class="pop-art">${activeHeroHTML(P.d.hero, P.d.skin, 'hit')}</div>
        <div class="pop-title">아깝다! <b>${NM()}</b> 대원, 다시 도전! 💪</div>
        <div class="stats">투사체를 피하고 코인을 모으면 거대 로봇으로 반격해요!</div>
        <div class="pop-btns">
          <button type="button" class="btn big go" id="roAgain">🔄 ${R.stage}단계 다시!</button>
          <button type="button" class="btn big soft" id="roHome">🏠</button>
        </div>`;
      $('#runOver').classList.remove('hidden');
      $('#roAgain').onclick = () => { sfx.click(); start(R.stage); };
      $('#roHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
    }, 700);
  }

  function pause() {
    if (!R || R.over || R.paused) return;
    R.paused = true;
    $('#runPaused').classList.remove('hidden');
  }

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
    c.fillStyle = 'rgba(255,255,255,.95)';
    c.beginPath();
    c.arc(0, 0, 22, 0, 7);
    c.arc(28, -12, 28, 0, 7);
    c.arc(58, 0, 20, 0, 7);
    c.fill();
    rr(c, -10, 0, 78, 20, 10);
    c.fill();
    c.restore();
  }

  function drawCity(c, layer, off, col, win) {
    const L = layer.len;
    const g = RV.ground;
    const start = -(off % L);
    for (let base = start; base < RV.w; base += L) {
      for (const b of layer.arr) {
        const x = base + b.x;
        if (x > RV.w || x + b.w < 0) continue;
        const y = g - b.h;
        c.fillStyle = col;
        rr(c, x, y, b.w, b.h + 10, 8);
        c.fill();
        if (b.roof === 1) { c.beginPath(); c.arc(x + b.w / 2, y, b.w * .3, Math.PI, 0); c.fill(); }
        else if (b.roof === 2) { c.fillRect(x + b.w / 2 - 2, y - 20, 4, 20); c.fillStyle = '#FF8C8C'; c.beginPath(); c.arc(x + b.w / 2, y - 22, 5, 0, 7); c.fill(); }
        if (win) {
          c.fillStyle = win;
          for (let wy = y + 12; wy < g - 14; wy += 20) {
            for (let wx = x + 8; wx < x + b.w - 14; wx += 16) { rr(c, wx, wy, 8, 10, 3); c.fill(); }
          }
        }
      }
    }
  }

  function drawCoin(c, x, y, t) {
    const s = Math.abs(Math.cos(t * 4)) * .75 + .25;
    c.save();
    c.translate(x, y + Math.sin(t * 3) * 3);
    c.fillStyle = 'rgba(255,230,80,.35)';
    c.beginPath();
    c.arc(0, 0, 22, 0, 7);
    c.fill();
    c.scale(s, 1);
    const g = c.createLinearGradient(-15, -15, 15, 15);
    g.addColorStop(0, '#FFF6A8');
    g.addColorStop(.5, '#FFD23F');
    g.addColorStop(1, '#E8A000');
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 15, 0, 7);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(2, -8); c.lineTo(-5, 1); c.lineTo(0, 1); c.lineTo(-2, 8); c.lineTo(5, -1); c.lineTo(0, -1); c.lineTo(3, -8);
    c.closePath();
    c.fill();
    c.restore();
  }

  function drawProjectile(c, pr) {
    c.save();
    c.translate(pr.x, pr.y);
    if (pr.kind === 'drop') {
      c.fillStyle = '#4FC3FF';
      c.strokeStyle = INK;
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(-13, 0);
      c.quadraticCurveTo(0, -11, 10, 0);
      c.quadraticCurveTo(0, 11, -13, 0);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.ellipse(1, -3, 3.2, 1.6, -.3, 0, 7);
      c.fill();
    } else if (pr.kind === 'star') {
      drawStar(c, 0, 0, 13.5, 6.2, pr.rot, '#FF9F43', 2.5);
      drawStar(c, 0, 0, 7, 3.2, -pr.rot, '#FFF3A0', 0);
    } else {
      const gr = c.createRadialGradient(-3, -3, 2, 0, 0, 12.5);
      gr.addColorStop(0, '#FFFFFF');
      gr.addColorStop(.4, '#FF7EBB');
      gr.addColorStop(1, '#7B4FFF');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(0, 0, 12.5, 0, 7);
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = INK;
      c.stroke();
    }
    c.restore();
  }

  function drawBoss(c) {
    c.save();
    const hurtShake = R.bossHurt > 0 ? rand(-6, 6) : 0;
    const bx = R.bossX + hurtShake;
    const by = R.bossY;

    // Boss HP bar above boss
    if (R.bossKO <= 0) {
      const bw = 96;
      const bh = 14;
      c.fillStyle = '#fff';
      rr(c, bx - bw / 2, by - 72, bw, bh, 7);
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.stroke();
      const ratio = Math.max(0, R.bossHp / R.bossMaxHp);
      if (ratio > 0) {
        c.fillStyle = '#FF5E7E';
        rr(c, bx - bw / 2 + 2, by - 70, (bw - 4) * ratio, bh - 4, 5);
        c.fill();
      }
      c.font = 'bold 14px Jua, sans-serif';
      c.textAlign = 'center';
      c.fillStyle = INK;
      c.fillText(`😈 HP ${R.bossHp}/${R.bossMaxHp}`, bx, by - 80);
    }

    c.translate(bx, by);
    if (R.bossKO > 0) {
      const k = Math.min(1, R.bossKO);
      c.translate(0, -k * 60);
      c.rotate(k * 9);
      c.scale(Math.max(0, 1 - k), Math.max(0, 1 - k));
    } else if (R.bossWindup > 0) {
      c.scale(1.12, .9);
    }
    const im = R.bossKO > 0 ? IMGC.vil_k : (R.bossHurt > 0 ? IMGC.vil_h : IMGC.vil_n);
    if (ready(im)) c.drawImage(im, -56, -56, 112, 112);
    c.restore();
  }

  function drawPlayer(c) {
    const g = RV.ground;
    const py = g - R.alt;
    const giant = R.giant > 0 || R.attackBeam > 0 || R.transform > 0;
    const sh = Math.max(.35, 1 - R.alt / 300);
    c.fillStyle = 'rgba(0,0,0,.16)';
    c.beginPath();
    c.ellipse(R.px, g + 4, (giant ? 62 : 28) * sh, (giant ? 10 : 6) * sh, 0, 0, 7);
    c.fill();
    if (giant) {
      const fxc = skinFX(P.d.hero, P.d.skin);
      const pr = 1 + Math.sin(R.t * 12) * .08;
      const gr = c.createRadialGradient(R.px, py - 95, 10, R.px, py - 95, 130 * pr);
      gr.addColorStop(0, fxc.glow + '.55)');
      gr.addColorStop(1, fxc.glow + '0)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(R.px, py - 95, 130 * pr, 0, 7);
      c.fill();
      const sp = getSpriteImg(P.d.hero, P.d.skin, 'dash_attack');
      const im = sp || img('rb_' + P.d.hero + P.d.skin + '_attack', () => robotSVG(P.d.hero, P.d.skin, { w: 300, pose: 'attack' }));
      if (sp) c.drawImage(sp, R.px - 96, py - 190, 192, 192);
      else if (ready(im)) c.drawImage(im, R.px - 75, py - 183, 150, 190);
      if (R.attackBeam > 0) {
        const x0 = R.px + 42;
        const y0 = py - 98;
        const x1 = R.bossX;
        const y1 = R.bossY;
        const pulse = 1 + Math.sin(R.t * 45) * .16;
        c.lineCap = 'round';
        [[36 * pulse, fxc.c2, .55], [22 * pulse, fxc.c1, .95], [8, '#FFFFFF', 1]].forEach(([w, col, al]) => {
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
        if (vfxIm) {
          c.save();
          c.globalAlpha = .88;
          c.translate(x1, y1);
          c.rotate(R.t * 5);
          const vs = 120 * pulse;
          c.drawImage(vfxIm, -vs / 2, -vs / 2, vs, vs);
          c.restore();
        }
      }
    } else {
      const isHitPose = R.hitInv > 1.15;
      const isShield = R.specialShield > 0;
      if (!isHitPose && !isShield && R.hitInv > 0 && Math.floor(R.hitInv * 12) % 2 === 0) return;
      let state = 'run_01';
      let pose = 'run1';
      if (R.cleared) { state = 'victory'; pose = 'victory'; }
      else if (isHitPose) { state = 'hit'; pose = 'hit'; }
      else if (R.alt > 4) { state = 'run_01'; pose = 'jump'; }
      else {
        const f = Math.floor(R.t * 7.5) % 2 === 0;
        state = f ? 'run_01' : 'run_02';
        pose = f ? 'run1' : 'run2';
      }
      const sp = getSpriteImg(P.d.hero, P.d.skin, state);
      const im = sp || img(`act_${P.d.hero}_${P.d.skin}_${pose}`, () => activeHeroSVG(P.d.hero, P.d.skin, { w: 300, pose }));
      c.save();
      c.translate(R.px, py);
      if (isShield) {
        const fxc = skinFX(P.d.hero, P.d.skin);
        const pr = 1 + Math.sin(R.t * 14) * .07;
        const sg = c.createRadialGradient(0, -52, 16, 0, -52, 62 * pr);
        sg.addColorStop(0, fxc.glow + '.15)');
        sg.addColorStop(.75, fxc.glow + '.35)');
        sg.addColorStop(1, fxc.glow + '0)');
        c.fillStyle = sg;
        c.beginPath();
        c.arc(0, -52, 62 * pr, 0, 7);
        c.fill();
        c.lineWidth = 3.5;
        c.strokeStyle = fxc.c1;
        c.globalAlpha = .85;
        c.beginPath();
        c.arc(0, -52, 52 * pr, 0, 7);
        c.stroke();
        c.globalAlpha = 1;
        const vfxIm = getVfxImg(P.d.hero, P.d.skin);
        if (vfxIm) {
          c.save();
          c.globalAlpha = .35;
          c.translate(0, -52);
          c.rotate(R.t * 3.5);
          c.drawImage(vfxIm, -54, -54, 108, 108);
          c.restore();
        }
      }
      const tilt = R.alt > 0 ? Math.max(-.26, Math.min(.26, -R.v / 2800)) : 0;
      c.rotate(tilt);
      const bob = R.alt > 0 ? 0 : Math.abs(Math.sin(R.t * 16)) * -4;
      if (sp) {
        c.drawImage(sp, -52, -100 + bob, 104, 104);
      } else if (ready(im)) {
        c.drawImage(im, -39, -96 + bob, 78, 100);
      }
      if (isHitPose) {
        const vfxIm = getVfxImg(P.d.hero, P.d.skin);
        if (vfxIm) {
          c.globalAlpha = .72;
          c.drawImage(vfxIm, -44, -92, 88, 88);
        }
      }
      c.restore();
    }
  }

  function draw() {
    const c = rctx;
    c.setTransform(RV.scale, 0, 0, RV.scale, 0, 0);
    if (!R) return;
    const W = RV.w;
    const H = RV.h;
    const g = RV.ground;
    const d = R.dist;
    c.save();
    if (R.shake > 0) c.translate(rand(-1, 1) * R.shake * 30, rand(-1, 1) * R.shake * 30);

    const sky = c.createLinearGradient(0, 0, 0, g);
    if (R.giant > 0 || R.transform > 0) { sky.addColorStop(0, '#7D6BFF'); sky.addColorStop(1, '#FFD6F2'); }
    else { sky.addColorStop(0, '#5EBEFF'); sky.addColorStop(1, '#D4F3FF'); }
    c.fillStyle = sky;
    c.fillRect(-40, -40, W + 80, g + 42);

    const sx = W - 80;
    const sy = Math.max(80, g - 300);
    c.save();
    c.translate(sx, sy);
    c.rotate(R.t * .3);
    c.fillStyle = 'rgba(255,228,90,.7)';
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      c.beginPath(); c.moveTo(-5, -40); c.lineTo(0, -54); c.lineTo(5, -40); c.fill();
    }
    c.restore();
    c.fillStyle = '#FFE14D'; c.beginPath(); c.arc(sx, sy, 34, 0, 7); c.fill();
    c.lineWidth = 4; c.strokeStyle = '#FFB300'; c.stroke();

    for (const cl of CLOUDS) {
      const span = W + 300;
      const x = ((cl.x - d * cl.sp) % span + span) % span - 150;
      drawCloud(c, x, g - cl.y, cl.s);
    }
    drawCity(c, CITY_FAR, d * .15, '#B4D2F4', null);
    drawCity(c, CITY_NEAR, d * .35, '#86AEE6', '#FFF3A8');

    c.fillStyle = '#E3AE6E'; c.fillRect(-40, g, W + 80, H - g + 40);
    // Scrolling dirt pebbles & track dashes for running speed feel
    c.fillStyle = '#CF9555';
    const offPeb = d % 120;
    for (let x = -offPeb - 20; x < W + 120; x += 120) {
      c.beginPath(); c.ellipse(x + 20, g + 44, 10, 5, 0, 0, 7); c.fill();
      c.beginPath(); c.ellipse(x + 84, g + 68, 7, 4, 0, 0, 7); c.fill();
    }
    c.fillStyle = 'rgba(255,255,255,.45)';
    const offTrack = d % 90;
    for (let x = -offTrack; x < W + 90; x += 90) {
      rr(c, x, g + 26, 36, 5, 2.5); c.fill();
    }
    c.fillStyle = '#7BD859'; c.fillRect(-40, g, W + 80, 18);
    c.fillStyle = '#5DBB3F'; c.fillRect(-40, g + 16, W + 80, 5);
    c.fillStyle = '#9BE878';
    const offGrass = d % 56;
    for (let x = -offGrass; x < W + 56; x += 56) {
      c.beginPath(); c.moveTo(x, g); c.lineTo(x + 6, g - 9); c.lineTo(x + 12, g); c.fill();
    }

    for (const cn of R.cns) drawCoin(c, cn.x, g - cn.dy, cn.t);
    for (const pr of R.projs) drawProjectile(c, pr);
    drawBoss(c);
    drawPlayer(c);

    for (const p of R.parts) {
      c.globalAlpha = Math.min(1, p.life / p.max * 1.5);
      if (p.type === 'star') drawStar(c, p.x, p.y, p.s, p.s * .45, p.rot, p.c);
      else if (p.type === 'heart') drawHeart(c, p.x, p.y, p.s * 2.4, p.c);
      else { c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const t of R.texts) {
      c.globalAlpha = Math.min(1, t.life * 2);
      c.font = 'bold 28px Jua, sans-serif';
      c.lineWidth = 6;
      c.strokeStyle = INK;
      c.strokeText(t.txt, t.x, t.y);
      c.fillStyle = t.c;
      c.fillText(t.txt, t.x, t.y);
    }
    c.globalAlpha = 1;
    c.restore();

    if (R.transform > 0) {
      const cx = R.px;
      const cy = g - R.alt - 60;
      c.save();
      c.translate(cx, cy);
      c.rotate(R.t * 2);
      for (let i = 0; i < 16; i++) {
        c.rotate(Math.PI / 8);
        c.fillStyle = i % 2 ? 'rgba(255,240,120,.55)' : 'rgba(255,255,255,.55)';
        c.beginPath(); c.moveTo(0, 0); c.lineTo(-40, -W); c.lineTo(40, -W); c.fill();
      }
      c.restore();
      const sc = 1 + Math.sin(R.t * 20) * .06;
      c.save();
      c.translate(W / 2, Math.min(H * .32, g - 200));
      c.scale(sc, sc);
      c.font = 'bold 72px Jua, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 12;
      c.strokeStyle = INK;
      c.strokeText('변신!!', 0, 0);
      const tg = c.createLinearGradient(0, -36, 0, 36);
      tg.addColorStop(0, '#FFF6A8');
      tg.addColorStop(1, '#FF8A00');
      c.fillStyle = tg;
      c.fillText('변신!!', 0, 0);
      c.restore();
      drawPlayer(c);
    }
    if (R.flash > 0) { c.fillStyle = `rgba(255,255,255,${R.flash * .85})`; c.fillRect(0, 0, W, H); }
  }

  function bindMoveBtn(el, prop) {
    if (!el) return;
    const set = movePointers[prop];
    const sync = () => {
      keys[prop] = set.size > 0;
      el.classList.toggle('pressed', keys[prop]);
    };
    const onDown = e => {
      e.preventDefault();
      e.stopPropagation();
      set.add(e.pointerId);
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      sync();
      if (R && !R.started) { R.started = true; $('#runHint').classList.add('hidden'); }
    };
    const onMove = e => {
      if (!set.has(e.pointerId)) return;
      e.preventDefault();
    };
    const onUp = e => {
      if (!set.has(e.pointerId)) return;
      e.preventDefault();
      e.stopPropagation();
      set.delete(e.pointerId);
      sync();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('lostpointercapture', onUp);
  }

  function initRunEvents() {
    $('#runPause').onclick = () => { sfx.click(); pause(); };
    $('#rpGo').onclick = () => { sfx.click(); if (R) R.paused = false; $('#runPaused').classList.add('hidden'); };
    $('#rpHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
    $('#runHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
    bindMoveBtn($('#runLeft'), 'left');
    bindMoveBtn($('#runRight'), 'right');
    const jumpBtn = $('#runJump');
    if (jumpBtn) {
      jumpBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        jump();
      });
    }
    const specialBtn = $('#runSpecial');
    if (specialBtn) {
      specialBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        triggerSpecial();
      });
    }
    $('#run').addEventListener('pointerdown', e => {
      if (e.target.closest('button,.overlay,.run-controls')) return;
      e.preventDefault();
      jump();
    });
    document.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (!$('#run').classList.contains('active') || !R) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!e.repeat) jump();
      } else if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        if (!e.repeat) triggerSpecial();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        keys.left = true;
        if (!R.started) { R.started = true; $('#runHint').classList.add('hidden'); }
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        keys.right = true;
        if (!R.started) { R.started = true; $('#runHint').classList.add('hidden'); }
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (R.paused) { R.paused = false; $('#runPaused').classList.add('hidden'); }
        else pause();
      }
    });
    document.addEventListener('keyup', e => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = movePointers.left.size > 0;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = movePointers.right.size > 0;
    });
    document.addEventListener('visibilitychange', () => {
      clearMovePointers();
      if (document.hidden && R && $('#run').classList.contains('active')) pause();
    });
  }

  HR.run = { start, stop, resize, isActive: () => !!R, initRunEvents };
})(window.HR = window.HR || {});
