(function (HR) {
  'use strict';

  const { $, esc, pick, HEROES, HERO_IDS, ICON, SKIN_NAME, SKIN_PARTS, MAX_STAGE, getAssetKey, getSkinName, P, NM, DEF, ac, sfx } = HR;
  const { getLocalProfiles, addLocalProfile, removeLocalProfile, loadPlayer, save } = HR.storage;
  const { activeHeroHTML, profileHTML, hudHTML, cardHTML, titleLogoHTML, partIconHTML, robotAssemblySVG, spriteUrl, preloadAsset, getSpriteImg, mathIconSVG, citySVGMain, cloudSVG, sunSVG } = HR.art;
  const { confetti, fxClear } = HR.fx;

  let toastTimer = 0;
  const popQ = [];
  let popOpen = false;
  let pickedHeroForNew = 'blue';
  let runPreviewTimer = 0;
  let runPreviewFrame = 0;
  let titleEntered = false;

  function initTitleScreen() {
    titleEntered = false;
    const slot = $('#titleLogoSlot');
    if (slot) slot.innerHTML = titleLogoHTML();
    const screen = $('#titleScreen');
    if (!screen) return;
    const enter = e => {
      if (e) e.preventDefault();
      if (titleEntered) return;
      titleEntered = true;
      ac();
      sfx.click();
      show('main');
      openNameModal();
    };
    screen.onclick = enter;
    screen.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') enter(e);
    };
  }

  function prefersReducedMotion() {
    return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function stopRunPreview() {
    if (runPreviewTimer) {
      clearInterval(runPreviewTimer);
      runPreviewTimer = 0;
    }
  }

  function startRunPreview(selector, hid, sid) {
    stopRunPreview();
    if (prefersReducedMotion()) return;
    const key = getAssetKey(hid, sid);
    preloadAsset(spriteUrl(key, 'run_01'));
    preloadAsset(spriteUrl(key, 'run_02'));
    runPreviewFrame = 0;
    runPreviewTimer = setInterval(() => {
      const imgs = document.querySelectorAll(selector);
      if (!imgs.length) {
        stopRunPreview();
        return;
      }
      runPreviewFrame = 1 - runPreviewFrame;
      const state = runPreviewFrame === 0 ? 'run_01' : 'run_02';
      if (!getSpriteImg(hid, sid, state)) return;
      const url = spriteUrl(key, state);
      imgs.forEach(img => {
        if (img.getAttribute('src') !== url) img.src = url;
      });
    }, 220);
  }

  function toast(msg, ms = 1900) {
    const t = $('#toast');
    t.innerHTML = msg;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  const praise = () => pick([
    `${NM()} 대원, 최고야! 🌟`,
    `${NM()} 대원, 멋져! 💖`,
    `${NM()} 대원, 대단해! 👏`,
    `우와! ${NM()} 대원 짱이야! 🏆`,
    `${NM()} 대원, 잘했어! 👍`
  ]);

  function show(id) {
    fxClear();
    if (id !== 'main') stopRunPreview();
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
    if (id === 'main') renderMain();
  }

  function progressHTML(cur, goal, label, unit = '단계') {
    const p = Math.min(100, Math.round(cur / goal * 100));
    return `<div class="prog">${label ? `<div>🧩 ${label}</div>` : ''}<div class="pbar"><div style="width:${p}%"></div></div><div>${Math.min(cur, goal)} / ${goal} ${unit}</div></div>`;
  }

  function popup(o) {
    popQ.push(o);
    if (!popOpen) nextPop();
  }

  function nextPop() {
    const o = popQ.shift();
    if (!o) { popOpen = false; return; }
    popOpen = true;
    const box = $('#popBox');
    box.className = 'modal ' + (o.cls || '');
    box.innerHTML = `${o.art ? `<div class="pop-art ${o.artCls || ''}">${o.art}</div>` : ''}<div class="pop-title">${o.title}</div>${o.text ? `<div class="pop-text">${o.text}</div>` : ''}<div class="pop-btns"></div>`;
    const bb = box.querySelector('.pop-btns');
    (o.buttons || [{ t: '좋아! 👍', cls: 'go' }]).forEach(b => {
      const e = document.createElement('button');
      e.type = 'button';
      e.className = 'btn big ' + (b.cls || 'go');
      e.innerHTML = b.t;
      e.onclick = () => {
        sfx.click();
        $('#popup').classList.add('hidden');
        setTimeout(nextPop, 120);
        if (b.fn) b.fn();
      };
      bb.appendChild(e);
    });
    $('#popup').classList.remove('hidden');
    if (o.onOpen) o.onOpen();
  }

  function renderNameHeroPick() {
    $('#nameHeroPick').innerHTML = HERO_IDS.map(id => {
      const h = HEROES[id];
      return `<button type="button" class="hero-btn ${pickedHeroForNew === id ? 'sel' : ''}" data-id="${id}" style="--c:${h.main};--cd:${h.dark};--cl:${h.light}">
        <div class="hsvg">${activeHeroHTML(id, 'basic', 'idle')}</div>
        <div class="hname">${ICON[id]} ${h.name}<br><small>${h.animal}</small></div>
      </button>`;
    }).join('');
    if (!$('#nameModal').classList.contains('hidden')) {
      startRunPreview('#nameHeroPick .hero-btn.sel img.sprite-img', pickedHeroForNew, 'basic');
    }
  }

  function openNameModal() {
    const list = getLocalProfiles();
    $('#recentWrap').classList.toggle('hidden', !list.length);
    $('#recent').innerHTML = list.map((n, i) => {
      const d = loadPlayer(n);
      const hid = HEROES[d.hero] ? d.hero : 'blue';
      return `<button type="button" class="rbtn" data-i="${i}"><span class="rh">${profileHTML(hid, d.skin)}</span>${esc(n)}<span class="rdel" data-del="${i}" aria-label="지우기">✖</span></button>`;
    }).join('');
    renderNameHeroPick();
    $('#nameInput').value = '';
    $('#nameClose').classList.toggle('hidden', !P.name);
    $('#nameModal').classList.remove('hidden');
    startRunPreview('#nameHeroPick .hero-btn.sel img.sprite-img', pickedHeroForNew, 'basic');
    if (!list.length && matchMedia('(pointer:fine)').matches) {
      setTimeout(() => $('#nameInput').focus(), 300);
    }
  }

  function startAs(name, isNewCreate) {
    name = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 8);
    if (!name) {
      const b = $('#nameBox');
      b.classList.remove('shake');
      void b.offsetWidth;
      b.classList.add('shake');
      $('#nameInput').focus();
      return;
    }
    const existingRaw = HR.storage.lsGet(HR.LS.p + name);
    addLocalProfile(name);
    P.name = name;
    P.d = loadPlayer(name);
    if (isNewCreate && !existingRaw) {
      P.d.hero = HEROES[pickedHeroForNew] ? pickedHeroForNew : 'blue';
    }
    if (!HEROES[P.d.hero]) P.d.hero = 'blue';
    if (P.d.skin !== 'basic' && !P.d[P.d.skin]) P.d.skin = 'basic';
    save();
    $('#nameModal').classList.add('hidden');
    stopRunPreview();
    $('#nameInput').blur();
    ac();
    sfx.fanfare();
    show('main');
    setTimeout(() => toast(`${NM()} 대원, 반가워! 👋`), 150);
  }

  function initMainDeco() {
    $('#cityBg').innerHTML = citySVGMain();
    $('#sun').innerHTML = sunSVG();
    const c = $('#clouds');
    c.innerHTML = '';
    [[12, 90, 60], [26, 130, 85], [6, 70, 48], [40, 110, 70]].forEach(([top, w, dur], i) => {
      const d = document.createElement('div');
      d.className = 'cloud';
      d.style.top = top + 'vh';
      d.style.width = w + 'px';
      d.style.animationDuration = dur + 's';
      d.style.animationDelay = (-dur * i / 4) + 's';
      d.innerHTML = cloudSVG();
      c.appendChild(d);
    });
    $('#cardIcon').innerHTML = mathIconSVG();
  }

  function renderMain() {
    const hid = HEROES[P.d.hero] ? P.d.hero : 'blue';
    const h = HEROES[hid];
    $('#mainFace').innerHTML = profileHTML(hid, P.d.skin);
    $('#mainName').textContent = P.name || '꼬마';
    $('#sRun').textContent = P.d.runStage;
    $('#sCard').textContent = P.d.quizStage;

    const card = $('#myHeroCard');
    card.style.setProperty('--c', h.main);
    card.style.setProperty('--cd', h.dark);
    card.style.setProperty('--cl', h.light);
    const skinLabel = SKIN_NAME[P.d.skin] || SKIN_NAME.basic;
    const badgeIcon = P.d.skin === 'gb' ? '🦁' : (P.d.skin === 'wg' ? '🐯' : ICON[hid]);
    card.innerHTML = `
      <div class="mh-svg">${activeHeroHTML(hid, P.d.skin, 'idle')}</div>
      <div class="mh-info">
        <div class="mh-name">${badgeIcon} ${h.name} (${h.animal})</div>
        <div class="mh-sub">${NM()} 대원 · ${skinLabel} 장착 중!</div>
      </div>`;

    renderSkins();
    $('#runIcon').innerHTML = activeHeroHTML(hid, P.d.skin, 'run_01');
  }

  function renderSkins() {
    $('#skins').innerHTML = ['basic', 'gb', 'wg'].map(s => {
      if (s === 'basic') {
        return `<button type="button" class="skin-btn ${P.d.skin === 'basic' ? 'sel' : ''}" data-s="basic"><div class="ssvg">${activeHeroHTML(P.d.hero, 'basic', 'idle')}</div><div class="sname">${SKIN_NAME.basic}</div><div class="sprog">언제나 출동!</div></button>`;
      }
      const unlocked = !!P.d[s];
      const parts = P.d.parts && P.d.parts[s] ? P.d.parts[s] : [];
      const stageCleared = s === 'gb' ? P.d.runStage : P.d.quizStage;
      const pct = Math.min(100, Math.round(stageCleared / MAX_STAGE * 100));
      const art = unlocked ? activeHeroHTML(P.d.hero, s, 'idle') : robotAssemblySVG(P.d.hero, s, parts);
      return `<button type="button" class="skin-btn ${P.d.skin === s ? 'sel' : ''} ${unlocked ? '' : 'locked'}" data-s="${s}">
        <span class="sinspect" data-inspect="${s}" title="조립 현황 크게 보기">🔍</span>
        <div class="ssvg">${art}</div>
        ${unlocked ? '' : '<div class="lock">🧩</div>'}
        <div class="sname">${SKIN_NAME[s]}</div>
        <div class="sprog">
          <div>${stageCleared} / ${MAX_STAGE} 단계 (${parts.length} / 5 부품)</div>
          <div class="sbar"><div style="width:${pct}%"></div></div>
        </div>
      </button>`;
    }).join('');
  }

  function partsChecklistHTML(parts, newId, skinKey) {
    const set = new Set(parts || []);
    return `<div class="parts-grid">${SKIN_PARTS.map(sp => {
      const on = set.has(sp.id);
      const pImg = skinKey ? `<div class="part-thumb">${partIconHTML(sp.id, P.d.hero, skinKey)}</div>` : '';
      return `<div class="part-chip ${on ? 'on' : ''} ${newId === sp.id ? 'new' : ''}">${pImg}${on ? '✅' : '⬜'} ${sp.short}<br><small>${sp.stage}단계</small></div>`;
    }).join('')}</div>`;
  }

  function assemblyPop(s) {
    const isRun = s === 'gb';
    const cur = isRun ? P.d.runStage : P.d.quizStage;
    const parts = P.d.parts[s] || [];
    const done = !!P.d[s];
    popup({
      art: done ? cardHTML(P.d.hero, s) : robotAssemblySVG(P.d.hero, s, parts),
      title: `${SKIN_NAME[s]} 현황 (${parts.length}/5)`,
      text: `${done ? '✨ 모든 부품을 모아 출동 대원 완성!' : `${isRun ? '🏃 보스전' : '🔢 수학 퀴즈'}을 클리어해 출동 대원을 해금해요!`}` + progressHTML(cur, MAX_STAGE, '', '단계') + partsChecklistHTML(parts, null, s),
      buttons: [
        ...(done
          ? [{ t: '🚀 바로 출동!', cls: 'go', fn() { equipSkin(s); } }]
          : [{ t: isRun ? '🏃 보스전 하러 가기!' : '🔢 수학 퀴즈 하러 가기!', cls: 'go', fn: () => isRun ? HR.run.start(1) : HR.quiz.startIntro(1) }]),
        { t: '닫기', cls: 'soft' }
      ]
    });
  }

  function openStagePicker(mode) {
    const isRun = mode === 'run';
    const cleared = isRun ? P.d.runStage : P.d.quizStage;
    const nextStage = Math.min(MAX_STAGE, cleared + 1);
    const skinKey = isRun ? 'gb' : 'wg';
    const grid = `<div class="stage-grid">${SKIN_PARTS.map(sp => {
      const st = sp.stage;
      const isClr = st <= cleared;
      const isNext = st === nextStage && !isClr;
      const isLock = st > nextStage;
      const cls = isClr ? 'cleared' : (isNext ? 'next' : 'locked');
      return `<button type="button" class="stage-btn ${cls}" data-st="${st}" ${isLock ? 'disabled' : ''}>
        <span class="st-icon">${isClr ? '⭐' : (isLock ? '🔒' : partIconHTML(sp.id, P.d.hero, skinKey))}</span>
        <b>${st}단계</b>
        <small>${sp.short}</small>
      </button>`;
    }).join('')}</div>`;

    popup({
      art: isRun ? activeHeroHTML(P.d.hero, P.d.skin, 'idle') : mathIconSVG(),
      title: isRun ? '🏃 보스전 단계 선택' : '🔢 수학 퀴즈 단계 선택',
      text: `단계를 클리어하면 로봇 부품을 얻어요!${grid}`,
      onOpen() {
        const box = $('#popBox');
        box.querySelectorAll('.stage-btn:not([disabled])').forEach(btn => {
          btn.onclick = () => {
            sfx.click();
            const st = +btn.dataset.st;
            $('#popup').classList.add('hidden');
            setTimeout(nextPop, 120);
            if (isRun) HR.run.start(st);
            else HR.quiz.startIntro(st);
          };
        });
      },
      buttons: [
        { t: `🚀 ${nextStage}단계 바로 출동!`, cls: 'go', fn: () => isRun ? HR.run.start(nextStage) : HR.quiz.startIntro(nextStage) },
        { t: '닫기', cls: 'soft' }
      ]
    });
  }

  function checkUnlocks() {
    if (!P.name) return;
    const checkSkin = (s, clearedStage) => {
      if (!P.d.parts[s]) P.d.parts[s] = [];
      const newly = [];
      SKIN_PARTS.forEach(sp => {
        if (clearedStage >= sp.stage && !P.d.parts[s].includes(sp.id)) {
          P.d.parts[s].push(sp.id);
          newly.push(sp);
        }
      });
      if (!newly.length) return;
      const completed = !P.d[s] && (P.d.parts[s].length >= SKIN_PARTS.length || clearedStage >= MAX_STAGE);
      if (completed) P.d[s] = true;
      save();
      renderSkins();
      newly.forEach(sp => {
        if (sp.id === 'final' && completed) combinePop(s);
        else partUnlockPop(s, sp, [...P.d.parts[s]]);
      });
    };
    checkSkin('gb', P.d.runStage);
    checkSkin('wg', P.d.quizStage);
  }

  function partUnlockPop(s, sp, partsSnap) {
    const cur = s === 'gb' ? P.d.runStage : P.d.quizStage;
    popup({
      cls: 'unlock',
      art: robotAssemblySVG(P.d.hero, s, partsSnap),
      title: `🧩 ${SKIN_NAME[s]} <b>[${sp.short}]</b> 부품 획득!`,
      text: `${sp.icon} <b>${sp.name}</b>이(가) 조립되었어요! (${partsSnap.length} / 5 부품)` + progressHTML(cur, MAX_STAGE, '', '단계') + partsChecklistHTML(partsSnap, sp.id, s),
      onOpen() { confetti(65); sfx.part(); },
      buttons: [{ t: '멋져! 👍', cls: 'go' }]
    });
  }

  function equipSkin(s) {
    if (s !== 'basic' && !P.d[s]) return;
    P.d.skin = s;
    P.d.selectedSkin = s;
    save();
    renderMain();
    if (HR.run && HR.run.isActive() && $('#gIcon')) {
      $('#gIcon').innerHTML = hudHTML(P.d.hero, s);
    }
    if ($('#main').classList.contains('active') && $('#nameModal').classList.contains('hidden')) {
      startRunPreview('#skins .skin-btn.sel img.sprite-img, #myHeroCard .mh-svg img.sprite-img', P.d.hero, s);
    }
    const avatar = profileHTML(P.d.hero, s, 'toast-avatar');
    toast(`${NM()} 대원, ${avatar} <span>${getSkinName(s)} 장착 완료! 😎</span>`, 1600);
  }

  function combinePop(s) {
    popup({
      cls: 'unlock',
      art: `<div class="combine-stage">${robotAssemblySVG(P.d.hero, s, 'all', { combine: true })}<div class="combine-flash"></div></div>`,
      title: `🎉 축하해! <b>${NM()}</b> 대원,<br>최종 출동 대원 완성!`,
      text: `5개 부품이 하나로! <b>${SKIN_NAME[s]}</b> 출동 준비 완료! ✨`,
      onOpen() { confetti(190); sfx.transform(); setTimeout(() => sfx.fanfare(), 500); },
      buttons: [
        {
          t: '🤖 바로 입기!',
          cls: 'go',
          fn() { equipSkin(s); }
        },
        { t: '좋아! 👍', cls: 'soft' }
      ]
    });
  }

  function goHome() {
    fxClear();
    if (HR.run) HR.run.stop();
    if (HR.quiz) HR.quiz.stop();
    show('main');
  }

  function initUIEvents() {
    $('#nameHeroPick').addEventListener('click', e => {
      const b = e.target.closest('.hero-btn');
      if (!b) return;
      ac();
      sfx.jump();
      pickedHeroForNew = b.dataset.id;
      renderNameHeroPick();
    });
    $('#nameGo').onclick = () => startAs($('#nameInput').value, true);
    $('#nameInput').addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        startAs(e.target.value, true);
      }
    });
    $('#nameClose').onclick = () => { sfx.click(); stopRunPreview(); $('#nameModal').classList.add('hidden'); };
    $('#recent').addEventListener('click', e => {
      const list = getLocalProfiles();
      const del = e.target.closest('[data-del]');
      if (del) {
        e.stopPropagation();
        const n = list[+del.dataset.del];
        if (n !== undefined && confirm(`'${n}' 대원 기록을 이 기기에서 지울까요?`)) {
          removeLocalProfile(n);
          if (P.name === n) { P.name = ''; P.d = DEF(); }
          openNameModal();
        }
        return;
      }
      const b = e.target.closest('.rbtn');
      if (b) startAs(list[+b.dataset.i], false);
    });
    $('#btnRename').onclick = () => { sfx.click(); openNameModal(); };
    $('#skins').addEventListener('click', e => {
      const insp = e.target.closest('[data-inspect]');
      if (insp) { e.stopPropagation(); ac(); sfx.click(); assemblyPop(insp.dataset.inspect); return; }
      const b = e.target.closest('.skin-btn');
      if (!b) return;
      ac();
      const s = b.dataset.s;
      if (s !== 'basic' && !P.d[s]) { sfx.click(); assemblyPop(s); return; }
      sfx.transform();
      equipSkin(s);
    });
    $('#btnRun').onclick = () => { ac(); sfx.click(); stopRunPreview(); HR.run.start(1); };
    $('#btnCard').onclick = () => { ac(); sfx.click(); stopRunPreview(); HR.quiz.startIntro(1); };
  }

  HR.ui = {
    toast, praise, show, progressHTML, popup, isPopOpen: () => popOpen,
    initTitleScreen, openNameModal, openStagePicker, initMainDeco, renderMain, renderSkins, checkUnlocks, goHome, initUIEvents
  };
})(window.HR = window.HR || {});
