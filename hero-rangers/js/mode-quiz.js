(function (HR) {
  'use strict';

  const { $, pick, shuffle, HEROES, HERO_IDS, ATK, MAX_STAGE, QUIZ_MODES, QUIZ_META, MEM_ICONS, getAssetKey, getSkinName, P, NM, ac, sfx } = HR;
  const { save } = HR.storage;
  const { activeHeroHTML, profileHTML, preloadCharacter, spriteUrl, getSpriteImg, villainSVG, skinFX } = HR.art;
  const { fxBurst, confetti, addBolt, addBeam, addProj, addVfxSprite } = HR.fx;

  let Q = null;
  let bossTimer = 0;
  let quizRunTimer = 0;
  let quizRunFrame = 0;
  let quizPoseOverride = '';

  function stopQuizRunLoop() {
    if (quizRunTimer) {
      clearInterval(quizRunTimer);
      quizRunTimer = 0;
    }
  }

  function startQuizRunLoop() {
    stopQuizRunLoop();
    quizRunFrame = 0;
    quizPoseOverride = '';
    setQuizHeroPose('run_01', true);
    quizRunTimer = setInterval(() => {
      if (!$('#quiz').classList.contains('active')) {
        stopQuizRunLoop();
        return;
      }
      if (quizPoseOverride) return;
      quizRunFrame = 1 - quizRunFrame;
      setQuizHeroPose(quizRunFrame === 0 ? 'run_01' : 'run_02', true);
    }, 220);
  }

  function clearTimers() {
    if (!Q) return;
    Q.timeouts.forEach(clearTimeout);
    Q.intervals.forEach(clearInterval);
    Q.timeouts = [];
    Q.intervals = [];
  }

  function qTimeout(fn, ms) {
    const id = setTimeout(fn, ms);
    if (Q) Q.timeouts.push(id);
    return id;
  }

  function qInterval(fn, ms) {
    const id = setInterval(fn, ms);
    if (Q) Q.intervals.push(id);
    return id;
  }

  function waitNoPopup(fn) {
    if (!HR.ui.isPopOpen()) { fn(); return; }
    const id = qInterval(() => {
      if (!HR.ui.isPopOpen()) {
        clearInterval(id);
        fn();
      }
    }, 180);
  }

  function genMath(avoidAns, avoidExpr) {
    let best = null;
    for (let attempt = 0; attempt < 35; attempt++) {
      const add = !HR.opts.mode2Subtraction || Math.random() < .55;
      let a, b, op, ans;
      if (add) {
        ans = 2 + Math.floor(Math.random() * 9);
        a = 1 + Math.floor(Math.random() * (ans - 1));
        b = ans - a;
        op = '+';
      } else {
        a = 2 + Math.floor(Math.random() * 9);
        b = 1 + Math.floor(Math.random() * (a - 1));
        ans = a - b;
        op = '-';
      }
      const expr = `${a}${op}${b}`;
      best = { a, b, op, ans, expr };
      if (ans !== avoidAns && expr !== avoidExpr) return best;
    }
    return best;
  }

  function makeChoices(ans, n = 4) {
    const set = new Set([ans]);
    let guard = 0;
    while (set.size < n && guard++ < 40) {
      const c = ans + pick([-3, -2, -1, 1, 2, 3]);
      if (c >= 1 && c <= 10) set.add(c);
    }
    for (let k = 1; set.size < n && k <= 10; k++) set.add(k);
    return shuffle([...set]);
  }

  function startIntro(stageNum) {
    const st = Math.max(1, Math.min(MAX_STAGE, stageNum || 1));
    clearTimers();
    HR.ui.show('quiz');
    const h = HEROES[P.d.hero];
    const newMode = QUIZ_MODES[st - 1];
    preloadCharacter(getAssetKey(P.d.hero, P.d.skin));
    $('#qheroSvg').innerHTML = activeHeroHTML(P.d.hero, P.d.skin, 'run_01');
    startQuizRunLoop();
    $('#qheroTag').textContent = ATK[P.d.hero];
    $('#bossSvg').className = '';
    $('#bossSvg').innerHTML = villainSVG('n', { boss: true });
    $('#hpFill').style.width = '100%';
    $('#quizScore').textContent = '0';
    $('#quizCombo').classList.add('hidden');
    $('#quizBanner').classList.add('hidden');
    $('#qarena').innerHTML = '';
    $('#quizIntroBox').innerHTML = `
      <div class="pop-title" style="color:#6E5BFF">🚨 ${st}단계 출동! 수학 퀴즈 대결</div>
      <div class="story-cuts">
        <div class="story-cut evil">
          <div class="sc-art">${villainSVG('n', { boss: true })}</div>
          <div class="sc-cap">😈 "크하하! 도시의 에너지를<br>다 훔쳐 갈 테다! ⚡"</div>
        </div>
        <div class="story-cut">
          <div class="sc-art">${activeHeroHTML(P.d.hero, P.d.skin, 'run_01')}</div>
          <div class="sc-cap">🦸 "${NM()} 대원, ${h.name}와 함께<br>${st}단계 부품을 되찾자! 🤖"</div>
        </div>
      </div>
      <div class="pop-text">장난감 악당이 도시의 에너지를 훔쳐 갔어!<br>이번 단계 새 미션: <b>${QUIZ_META[newMode].name}</b> (총 ${st}종 랜덤 출제!)</div>
      <div class="pop-btns">
        <button type="button" class="btn big go" id="qStartGo">🚀 ${st}단계 출동하기!</button>
        <button type="button" class="btn big soft" id="qIntroHome">🏠</button>
      </div>`;
    $('#quizIntro').classList.remove('hidden');
    $('#qStartGo').onclick = () => { ac(); sfx.transform(); $('#quizIntro').classList.add('hidden'); startStage(st); };
    $('#qIntroHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
  }

  function startStage(stageNum) {
    const st = Math.max(1, Math.min(MAX_STAGE, stageNum || 1));
    clearTimers();
    const stageModes = QUIZ_MODES.slice(0, st);
    const newMode = QUIZ_MODES[st - 1];
    const modeCounts = {};
    stageModes.forEach(m => { modeCounts[m] = 0; });

    Q = {
      stage: st,
      stageModes,
      newMode,
      modeCounts,
      maxHp: 5,
      hp: 5,
      score: 0,
      combo: 0,
      boardChecked: new Set(),
      selected: new Set(),
      lastMode: '',
      lastExpr: '',
      lastAns: -1,
      lock: false,
      done: false,
      timeouts: [],
      intervals: [],
      curMode: '',
      curAns: 0
    };

    resetQuestionState();

    $('#qheroSvg').innerHTML = activeHeroHTML(P.d.hero, P.d.skin, 'run_01');
    startQuizRunLoop();
    $('#qheroTag').textContent = ATK[P.d.hero];
    $('#bossSvg').className = '';
    $('#bossSvg').innerHTML = villainSVG('n', { boss: true });
    $('#hpFill').style.width = '100%';
    $('#quizScore').textContent = '0';
    $('#quizCombo').classList.add('hidden');
    $('#quizBanner').classList.add('hidden');
    updHUD();

    // Always run untimed practice for the newly added mode before starting the stage!
    showPracticeIntro(newMode);
  }

  function stop() {
    clearTimers();
    stopQuizRunLoop();
    clearTimeout(bossTimer);
    Q = null;
  }

  function updHUD() {
    if (!Q) return;
    $('#quizScore').textContent = Q.score;
    const doneCnt = Q.maxHp - Q.hp;
    $('#qRoundBadge').textContent = `${Q.stage}단계 · 공격 ${Math.min(doneCnt + 1, Q.maxHp)} / ${Q.maxHp}`;
    const cb = $('#quizCombo');
    if (Q.combo >= 2) { cb.textContent = `🔥 ${Q.combo}콤보! (+25)`; cb.classList.remove('hidden'); }
    else cb.classList.add('hidden');
  }

  function pickNextMode() {
    const modes = Q.stageModes;
    if (modes.length === 1) return modes[0];
    // Exclude previous mode to guarantee no consecutive duplicates
    const nonRepeat = modes.filter(m => m !== Q.lastMode);
    // Prefer modes that have been shown the fewest times this stage
    let minCnt = Infinity;
    nonRepeat.forEach(m => { if (Q.modeCounts[m] < minCnt) minCnt = Q.modeCounts[m]; });
    const leastUsed = nonRepeat.filter(m => Q.modeCounts[m] === minCnt);
    return pick(leastUsed);
  }

  function nextQuestion() {
    if (!Q || Q.done) return;
    clearTimers();
    Q.lock = false;
    updHUD();
    const mode = pickNextMode();
    Q.lastMode = mode;
    Q.curMode = mode;
    Q.modeCounts[mode] = (Q.modeCounts[mode] || 0) + 1;
    renderMode(mode, false);
  }

  function showPracticeIntro(mode) {
    const meta = QUIZ_META[mode];
    $('#qarena').innerHTML = `
      <div class="qmode-tag prac">🌟 ${Q.stage}단계 사전 연습 (시간제한 없음!)</div>
      <div class="pop-title" style="margin:6px 0">새로운 미션이야!<br>먼저 같이 연습해 볼까?</div>
      <div class="qsub"><b>${meta.name}</b><br>${meta.desc}</div>
      <div class="qhint-icons">⏱️ 시간제한 없음 · 👇 힌트 화살표 제공!</div>
      <div class="pop-btns" style="margin-top:6px"><button type="button" class="btn big go" id="qPracStart">👍 연습 시작!</button></div>`;
    $('#qPracStart').onclick = () => { ac(); sfx.click(); renderMode(mode, true); };
  }

  function finishPractice(mode) {
    if (!P.d.tutorials.includes(mode)) {
      P.d.tutorials.push(mode);
      save();
    }
    sfx.win();
    $('#qarena').innerHTML = `
      <div class="qmode-tag prac">🎉 연습 성공!</div>
      <div class="pop-title" style="color:#208B45;margin:12px 0">잘했어! 이제 ${Q.stage}단계 출발! 🚀</div>
      <div class="qsub">${NM()} 대원, 준비됐지? 본 대결이 시작돼요!</div>`;
    qTimeout(() => { if (Q && !Q.done) nextQuestion(); }, 1200);
  }

  function resetQuestionState() {
    clearTimers();
    if (Q) {
      Q.lock = false;
      Q.curAns = 0;
      if (Q.boardChecked) Q.boardChecked.clear();
      if (Q.selected) Q.selected.clear();
    }
    const arena = $('#qarena');
    if (arena) {
      arena.querySelectorAll('.checked,.selected,.active,.ok,.no,.correct,.wrong').forEach(el => {
        el.classList.remove('checked', 'selected', 'active', 'ok', 'no', 'correct', 'wrong');
      });
      arena.innerHTML = '';
    }
  }

  function renderMode(mode, isPrac) {
    if (!Q || Q.done) return;
    resetQuestionState();
    if (mode === 'speed') renderSpeedMode(isPrac);
    else if (mode === 'board') renderBoardMode(isPrac);
    else if (mode === 'sound') renderSoundMode(isPrac);
    else if (mode === 'shell') renderShellMode(isPrac);
    else renderMemoryMode(isPrac);
  }

  function renderSpeedMode(isPrac) {
    const prob = isPrac ? { a: 2, b: 1, op: '+', ans: 3, expr: '2+1' } : genMath(Q.lastAns, Q.lastExpr);
    if (!isPrac) { Q.lastAns = prob.ans; Q.lastExpr = prob.expr; }
    const choices = makeChoices(prob.ans, 4);
    Q.curAns = prob.ans;
    const icons = isPrac ? `<div class="qhint-icons">${'🍎'.repeat(prob.a)} <b>${prob.op}</b> ${'🍎'.repeat(prob.b)} = ?</div>` : '';
    $('#qarena').innerHTML = `
      <div class="qmode-tag ${isPrac ? 'prac' : ''}">${isPrac ? '🌟 연습 · ' : ''}${QUIZ_META.speed.name}</div>
      ${isPrac ? '' : '<div class="qtimer-wrap"><div class="qtimer-fill" id="qTimerFill"></div></div>'}
      <div class="qprompt">${prob.a} ${prob.op} ${prob.b} = <span style="color:#FF4F8B">?</span></div>
      ${icons}
      <div class="qchoices" id="qChoices">${choices.map(v => `<button type="button" class="qchoice" data-v="${v}">${isPrac && v === prob.ans ? '<span class="qhint-arrow">👇 여기야!</span>' : ''}${v}</button>`).join('')}</div>`;
    bindChoiceButtons(prob.ans, isPrac, 'speed');
    if (!isPrac) {
      const dur = 5000;
      const t0 = performance.now();
      qInterval(() => {
        const rem = Math.max(0, dur - (performance.now() - t0));
        const fill = $('#qTimerFill');
        if (fill) { fill.style.width = (rem / dur * 100) + '%'; fill.classList.toggle('low', rem < 2000); }
        if (rem <= 0) {
          clearTimers();
          if (!Q || Q.lock || Q.done) return;
          Q.lock = true;
          Q.combo = 0;
          updHUD();
          sfx.miss();
          HR.ui.toast('⏰ 시간이 다 됐어! 다음 문제로 가자! 💪', 1300);
          qTimeout(nextQuestion, 1100);
        }
      }, 60);
    }
  }

  function renderBoardMode(isPrac) {
    const prob = isPrac ? { a: 1, b: 2, op: '+', ans: 3, expr: '1+2' } : genMath(Q.lastAns, Q.lastExpr);
    if (!isPrac) { Q.lastAns = prob.ans; Q.lastExpr = prob.expr; }
    Q.curAns = prob.ans;
    const choices = makeChoices(prob.ans, 5);
    const icons = isPrac ? `<div class="qhint-icons">${'⭐'.repeat(prob.a)} <b>${prob.op}</b> ${'⭐'.repeat(prob.b)} = ?</div>` : '';
    $('#qarena').innerHTML = `
      <div class="qmode-tag ${isPrac ? 'prac' : ''}">${isPrac ? '🌟 연습 · ' : ''}${QUIZ_META.board.name}</div>
      <div class="qprompt">${prob.a} ${prob.op} ${prob.b} = <span style="color:#208B45">?</span></div>
      ${icons}
      <div class="qboard" id="qBoard">${choices.map(n => `<button type="button" class="qtile" data-v="${n}">${isPrac && n === prob.ans ? '<span class="qhint-arrow">👇 여기야!</span>' : ''}${n}</button>`).join('')}</div>`;
    $('#qBoard').onclick = e => {
      const b = e.target.closest('.qtile');
      if (!b || !Q || Q.lock || Q.done) return;
      ac();
      const v = +b.dataset.v;
      if (v === prob.ans) {
        Q.lock = true;
        Q.selected.add(v);
        b.classList.add('checked');
        if (!b.querySelector('.chk')) b.insertAdjacentHTML('beforeend', '<span class="chk">✅</span>');
        handleCorrect(b, isPrac, 'board');
      } else {
        b.classList.remove('no');
        void b.offsetWidth;
        b.classList.add('no');
        handleWrong(isPrac);
      }
    };
  }

  function renderSoundMode(isPrac) {
    let a = 2, b = 1;
    if (!isPrac) {
      for (let t = 0; t < 25; t++) {
        a = 1 + Math.floor(Math.random() * 4);
        b = 1 + Math.floor(Math.random() * Math.min(4, 9 - a));
        if (a + b !== Q.lastAns && `${a}+${b}` !== Q.lastExpr) break;
      }
      Q.lastAns = a + b;
      Q.lastExpr = `${a}+${b}`;
    }
    const ans = a + b;
    Q.curAns = ans;
    const choices = makeChoices(ans, 4);
    $('#qarena').innerHTML = `
      <div class="qmode-tag ${isPrac ? 'prac' : ''}">${isPrac ? '🌟 연습 · ' : ''}${QUIZ_META.sound.name}</div>
      <div class="qsound-stage">
        <div class="qsnd-box" id="qSndA">🪙<small style="font-size:13px">띠링!</small></div>
        <div class="qsnd-plus">+</div>
        <div class="qsnd-box bell" id="qSndB">🔔<small style="font-size:13px">띵!</small></div>
      </div>
      ${isPrac ? `<div class="qhint-icons">🪙 ${a}번 + 🔔 ${b}번 = ?</div>` : ''}
      <div><button type="button" class="btn soft" id="qReplay" style="font-size:clamp(16px,2.5vw,21px)">🔊 다시 듣기</button></div>
      <div class="qchoices" id="qChoices">${choices.map(v => `<button type="button" class="qchoice" data-v="${v}">${isPrac && v === ans ? '<span class="qhint-arrow">👇 여기야!</span>' : ''}${v}</button>`).join('')}</div>`;
    let playing = false;
    const playSeq = () => {
      if (playing || !Q || Q.done) return;
      playing = true;
      ac();
      let t = 180;
      for (let i = 0; i < a; i++) {
        qTimeout(() => { const el = $('#qSndA'); if (!el) return; sfx.coin(); el.classList.add('pulse'); qTimeout(() => el.classList.remove('pulse'), 260); }, t);
        t += 520;
      }
      t += 380;
      for (let i = 0; i < b; i++) {
        qTimeout(() => { const el = $('#qSndB'); if (!el) return; sfx.ding(); el.classList.add('pulse'); qTimeout(() => el.classList.remove('pulse'), 260); }, t);
        t += 520;
      }
      qTimeout(() => { playing = false; }, t + 120);
    };
    $('#qReplay').onclick = () => { sfx.click(); playSeq(); };
    bindChoiceButtons(ans, isPrac, 'sound');
    qTimeout(playSeq, 250);
  }

  function renderShellMode(isPrac) {
    const prob = isPrac ? { a: 1, b: 1, op: '+', ans: 2, expr: '1+1' } : genMath(Q.lastAns, Q.lastExpr);
    if (!isPrac) { Q.lastAns = prob.ans; Q.lastExpr = prob.expr; }
    const ans = prob.ans;
    Q.curAns = ans;
    const nums = makeChoices(ans, 3);
    const posX = ['4%', '35%', '66%'];
    const slots = [0, 1, 2];
    $('#qarena').innerHTML = `
      <div class="qmode-tag ${isPrac ? 'prac' : ''}">${isPrac ? '🌟 연습 · ' : ''}${QUIZ_META.shell.name}</div>
      <div class="qprompt" style="font-size:clamp(22px,4.6vw,40px)">${prob.a} ${prob.op} ${prob.b} = <b>${ans}</b> 공을 지켜봐!</div>
      <div class="qsub" id="qShellMsg">👀 정답 공이 어디 있는지 잘 봐요!</div>
      <div class="qshells" id="qShells">${nums.map((n, i) => `
        <div class="qshell open ${n === ans ? 'target' : ''}" data-i="${i}" data-v="${n}" style="left:${posX[i]}">
          <div class="ball-cap">⭐</div>
          <div class="ball-num">${n}</div>
        </div>`).join('')}
      </div>`;
    Q.lock = true;
    const shells = () => [...document.querySelectorAll('.qshell')];
    qTimeout(() => {
      shells().forEach(s => s.classList.remove('open'));
      const msg = $('#qShellMsg');
      if (msg) msg.textContent = '🌀 천천히 섞어요! 눈으로 따라가 봐요!';
      const swaps = isPrac ? 2 : 3;
      const stepMs = 980;
      for (let s = 0; s < swaps; s++) {
        qTimeout(() => {
          const i1 = Math.floor(Math.random() * 3);
          const i2 = (i1 + 1 + Math.floor(Math.random() * 2)) % 3;
          const tmp = slots[i1];
          slots[i1] = slots[i2];
          slots[i2] = tmp;
          sfx.whoosh();
          shells().forEach((el, idx) => { el.style.left = posX[slots[idx]]; });
        }, 550 + s * stepMs);
      }
      qTimeout(() => {
        if (!Q || Q.done) return;
        Q.lock = false;
        const msg2 = $('#qShellMsg');
        if (msg2) msg2.textContent = `👇 숫자 ${ans} 공은 어디 있을까? 눌러 봐!`;
        if (isPrac) {
          const tgt = document.querySelector('.qshell.target');
          if (tgt) tgt.insertAdjacentHTML('afterbegin', '<span class="qhint-arrow" style="top:-26px">👇 여기야!</span>');
        }
      }, 550 + swaps * stepMs + 420);
    }, 2000);
    $('#qShells').onclick = e => {
      const el = e.target.closest('.qshell');
      if (!el || !Q || Q.lock || Q.done) return;
      ac();
      const v = +el.dataset.v;
      if (v === ans) {
        Q.lock = true;
        shells().forEach(s => s.classList.add('open'));
        handleCorrect(el, isPrac, 'shell');
      } else {
        el.classList.add('open');
        handleWrong(isPrac);
        if (!isPrac) qTimeout(() => el.classList.remove('open'), 700);
      }
    };
  }

  function renderMemoryMode(isPrac) {
    const icon = pick(MEM_ICONS);
    let isSub = HR.opts.mode2Subtraction, startN = 3, diff = 1, ans = isSub ? 2 : 4;
    if (!isPrac) {
      for (let t = 0; t < 25; t++) {
        isSub = HR.opts.mode2Subtraction && Math.random() < .5;
        if (isSub) {
          startN = 3 + Math.floor(Math.random() * 4);
          diff = 1 + Math.floor(Math.random() * Math.min(3, startN - 1));
          ans = startN - diff;
        } else {
          startN = 2 + Math.floor(Math.random() * 4);
          diff = 1 + Math.floor(Math.random() * Math.min(4, 9 - startN));
          ans = startN + diff;
        }
        const expr = `${startN}${isSub ? '-' : '+'}${diff}`;
        if (ans !== Q.lastAns && expr !== Q.lastExpr) {
          Q.lastAns = ans;
          Q.lastExpr = expr;
          break;
        }
      }
    }
    Q.curAns = ans;
    const choices = makeChoices(ans, 4);
    $('#qarena').innerHTML = `
      <div class="qmode-tag ${isPrac ? 'prac' : ''}">${isPrac ? '🌟 연습 · ' : ''}${QUIZ_META.memory.name}</div>
      <div class="qsub" id="qMemMsg">👀 처음에 ${icon}가 몇 개인지 잘 기억해!</div>
      <div class="qmem-box" id="qMemBox">${Array.from({ length: startN }, (_, i) => `<span class="qmem-item" data-mi="${i}">${icon}</span>`).join('')}</div>
      <div class="qchoices hidden" id="qChoices">${choices.map(v => `<button type="button" class="qchoice" data-v="${v}">${isPrac && v === ans ? '<span class="qhint-arrow">👇 여기야!</span>' : ''}${v}</button>`).join('')}</div>`;
    Q.lock = true;
    qTimeout(() => {
      const box = $('#qMemBox');
      const msg = $('#qMemMsg');
      if (!box || !Q || Q.done) return;
      if (isSub) {
        const items = [...box.querySelectorAll('.qmem-item')];
        for (let i = 0; i < diff; i++) items[items.length - 1 - i].classList.add('gone');
        sfx.whoosh();
        qTimeout(() => {
          if (!Q || Q.done) return;
          box.classList.add('curtain');
          box.innerHTML = `<div class="qmem-curtain"><div class="qmem-msg">🎩 ${icon} <span class="nowrap"><b>${diff}개</b>가</span> 사라졌어!</div><div class="qmem-sub">${isPrac ? `(${startN}개에서 ${diff}개가 뿅!)` : '남은 건 몇 개일까?'}</div></div>`;
          if (msg) msg.textContent = '❓ 남은 건 모두 몇 개일까?';
          $('#qChoices').classList.remove('hidden');
          Q.lock = false;
        }, 700);
      } else {
        sfx.coin();
        box.classList.add('curtain');
        box.innerHTML = `<div class="qmem-curtain"><div class="qmem-msg">🎁 상자 속 <span class="nowrap">${icon}에</span> <span class="nowrap"><b>${diff}개</b>가</span> 더 왔어!</div><div class="qmem-icons"><span>+</span>${Array.from({ length: diff }, () => `<span>${icon}</span>`).join('')}</div></div>`;
        if (msg) msg.textContent = '❓ 모두 합쳐서 몇 개일까?';
        $('#qChoices').classList.remove('hidden');
        Q.lock = false;
      }
    }, 2200);
    bindChoiceButtons(ans, isPrac, 'memory');
  }

  function bindChoiceButtons(ans, isPrac, mode) {
    const wrap = $('#qChoices');
    if (!wrap) return;
    wrap.onclick = e => {
      const b = e.target.closest('.qchoice');
      if (!b || !Q || Q.lock || Q.done) return;
      ac();
      const v = +b.dataset.v;
      if (v === ans) {
        Q.lock = true;
        b.classList.add('ok');
        handleCorrect(b, isPrac, mode);
      } else {
        b.classList.remove('no');
        void b.offsetWidth;
        b.classList.add('no');
        handleWrong(isPrac);
      }
    };
  }

  function setQuizHeroPose(pose, fromLoop) {
    const svgEl = $('#qheroSvg');
    if (!svgEl) return;
    const p = pose || 'run_01';
    if (!fromLoop) {
      quizPoseOverride = (p === 'run_01' || p === 'run_02') ? '' : p;
    }
    const existingImg = svgEl.querySelector('img.sprite-img');
    const url = spriteUrl(getAssetKey(P.d.hero, P.d.skin), p);
    if (existingImg && getSpriteImg(P.d.hero, P.d.skin, p)) {
      if (existingImg.getAttribute('src') !== url) existingImg.src = url;
      return;
    }
    svgEl.innerHTML = activeHeroHTML(P.d.hero, P.d.skin, p);
  }

  function handleWrong(isPrac) {
    sfx.miss();
    setQuizHeroPose('hit');
    const hEl = $('#qhero');
    if (hEl) {
      const hr = hEl.getBoundingClientRect();
      addVfxSprite(hr.left + hr.width / 2, hr.top + hr.height / 2, P.d.hero, P.d.skin, { size: 96, dur: .4 });
    }
    qTimeout(() => setQuizHeroPose('run_01'), 550);
    if (isPrac) { HR.ui.toast('괜찮아! 👇 화살표가 가리키는 답을 눌러 봐!', 1400); return; }
    Q.combo = 0;
    updHUD();
    HR.ui.toast(pick(['아쉬워! 다시 생각해 볼까? 💪', '괜찮아! 천천히 눌러 봐! 💖']), 1200);
  }

  function handleCorrect(el, isPrac, mode) {
    clearTimers();
    sfx.match();
    if (el) {
      const r = el.getBoundingClientRect();
      fxBurst(r.left + r.width / 2, r.top + r.height / 2, 16, ['#FFE14D', '#5FE08A', '#fff', '#FF8CC6'], 280, 'star');
    }
    if (isPrac) { qTimeout(() => finishPractice(mode), 650); return; }
    Q.combo++;
    const bonus = Q.combo >= 2 ? 25 : 0;
    const gain = 50 + bonus;
    Q.score += gain;
    Q.hp = Math.max(0, Q.hp - 1);
    P.d.cardTotal += gain;
    if (Q.score > P.d.cardBest) P.d.cardBest = Q.score;
    save();
    updHUD();
    heroAttack(P.d.hero, false);
    HR.ui.toast(bonus ? `🔥 ${Q.combo}콤보! +${gain}점! ${HR.ui.praise()}` : `⭐ 정답! +50점! ${HR.ui.praise()}`, 1400);
    if (Q.hp <= 0) qTimeout(() => waitNoPopup(finishStage), 950);
    else qTimeout(() => waitNoPopup(nextQuestion), 1150);
  }

  function heroAttack(kind, big) {
    const hero = $('#qhero');
    const atkKey = P.d.skin !== 'basic' ? P.d.skin : kind;
    const tag = $('#qheroTag');
    if (tag) tag.textContent = ATK[atkKey] || ATK[kind];
    setQuizHeroPose('dash_attack');
    if (hero) {
      hero.classList.add('atk-anim');
      qTimeout(() => {
        hero.classList.remove('atk-anim');
        if (Q && !Q.done) setQuizHeroPose('run_01');
      }, 750);
    }
    const A = $('#qhero').getBoundingClientRect();
    const B = $('#bossSvg').getBoundingClientRect();
    const x0 = A.left + A.width * .72;
    const y0 = A.top + A.height * .45;
    const x1 = B.left + B.width / 2;
    const y1 = B.top + B.height * .5;
    let first = true;
    const hit = () => {
      bossHit(first);
      if (first) addVfxSprite(x1, y1, P.d.hero, P.d.skin, { size: big ? 165 : 130, dur: .45 });
      first = false;
    };
    const s = skinFX(P.d.hero, P.d.skin);
    if (big) {
      sfx.zap();
      sfx.transform();
      addBeam(x0, y0, x1, y1, s.c1, s.c2, 1.0);
      qTimeout(hit, 240);
      qTimeout(() => bossHit(false), 650);
      return;
    }
    if (s.type === 'lion' || s.type === 'tiger') {
      sfx.whoosh();
      sfx.zap();
      for (let i = 0; i < 2; i++) {
        addProj({ x0, y0, x1, y1, t: 0, dur: .48, delay: i * .14, type: 'claw', arc: -18 - i * 16, c: s.c1, c2: s.type === 'lion' ? '#F5C433' : '#68F2FF', onHit: hit });
      }
    } else if (kind === 'blue') {
      for (let i = 0; i < 3; i++) qTimeout(() => { addBolt(x0, y0, x1, y1, '#5CEBFF'); sfx.zap(); hit(); }, i * 140);
    } else if (kind === 'red') {
      sfx.whoosh();
      for (let i = 0; i < 3; i++) addProj({ x0, y0, x1, y1, t: 0, dur: .48, delay: i * .12, type: 'fire', arc: -25 - i * 18, c: '#FF6B3D', onHit: hit });
    } else if (kind === 'pink') {
      sfx.whoosh();
      for (let i = 0; i < 4; i++) addProj({ x0, y0, x1, y1, t: 0, dur: .52, delay: i * .09, type: i % 2 ? 'ring' : 'star', wave: 24, arc: -18, c: i % 2 ? '#FF7EC3' : '#6FF0CF', onHit: hit });
    } else {
      for (let i = 0; i < 3; i++) qTimeout(() => { addBolt(x0, y0, x1, y1, '#FFD23F'); sfx.zap(); hit(); }, i * 130);
    }
  }

  function bossHit(updateHP) {
    if (!Q) return;
    const b = $('#bossSvg');
    if (b.classList.contains('ko')) return;
    b.innerHTML = villainSVG('h', { boss: true });
    b.classList.remove('hurt');
    void b.offsetWidth;
    b.classList.add('hurt');
    sfx.boom();
    const r = b.getBoundingClientRect();
    fxBurst(r.left + r.width / 2, r.top + r.height / 2, 10, ['#FFE14D', '#fff', '#B58CFF'], 300);
    if (updateHP) $('#hpFill').style.width = Math.max(0, Q.hp / Q.maxHp * 100) + '%';
    clearTimeout(bossTimer);
    bossTimer = setTimeout(() => {
      if (!b.classList.contains('ko')) {
        b.classList.remove('hurt');
        b.innerHTML = villainSVG('n', { boss: true });
      }
    }, 550);
  }

  function finishStage() {
    if (!Q || Q.done) return;
    Q.done = true;
    HR.ui.toast(`${profileHTML(P.d.hero, P.d.skin, 'toast-avatar')} <span>${NM()} 대원의 최종 필살기!</span>`, 1500);
    heroAttack(P.d.hero, true);
    qTimeout(() => {
      setQuizHeroPose('victory');
      const b = $('#bossSvg');
      clearTimeout(bossTimer);
      b.innerHTML = villainSVG('k', { boss: true });
      b.className = 'ko';
      sfx.boom();
      const r = b.getBoundingClientRect();
      fxBurst(r.left + r.width / 2, r.top + r.height / 2, 40, ['#FFE14D', '#fff', '#B58CFF', '#FF8CC6'], 500, 'star');
    }, 900);
    qTimeout(() => {
      if (!Q) return;
      Q.score += 100;
      P.d.cardTotal += 100;
      if (Q.score > P.d.cardBest) P.d.cardBest = Q.score;
      const prevCleared = P.d.quizStage;
      if (Q.stage > P.d.quizStage) P.d.quizStage = Q.stage;
      save();
      $('#quizScore').textContent = Q.score;
      const st = Q.stage;
      const hasNext = st < MAX_STAGE;
      $('#quizBannerBox').innerHTML = `<div class="ban-stars">⭐⭐⭐</div>
        <div class="ban-title outline" style="color:#FFD23F"><span style="color:#FF7EBB">${NM()} 대원 최고야!</span><br>${st}단계 클리어! 🎉</div>
        <div class="pop-art team" style="width:clamp(180px,40vw,280px);margin-top:6px">${HERO_IDS.map(id => activeHeroHTML(id, 'basic', 'victory')).join('')}</div>
        <div class="bigscore">⭐ ${Q.score}점</div>
        <div class="stats">🎁 악당 격파 보너스 +100 · ${getSkinName('wg')} ${P.d.quizStage} / 5단계 완료!</div>
        ${!P.d.wg ? HR.ui.progressHTML(P.d.quizStage, MAX_STAGE, `${getSkinName('wg')} 출동 대원`, '단계') : ''}
        <div class="pop-btns">
          ${hasNext ? `<button type="button" class="btn big go" id="qbNext">🚀 ${st + 1}단계 출동!</button>` : ''}
          <button type="button" class="btn big ${hasNext ? 'soft' : 'go'}" id="qbAgain">🔄 다시!</button>
          <button type="button" class="btn big soft" id="qbHome">🏠</button>
        </div>`;
      $('#quizBanner').classList.remove('hidden');
      const nb = $('#qbNext');
      if (nb) nb.onclick = () => { sfx.click(); startIntro(st + 1); };
      $('#qbAgain').onclick = () => { sfx.click(); startStage(st); };
      $('#qbHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
      confetti(160);
      sfx.fanfare();
      if (P.d.quizStage > prevCleared) {
        qTimeout(HR.ui.checkUnlocks, 1100);
      }
    }, 1850);
  }

  function initQuizEvents() {
    $('#quizHome').onclick = () => { sfx.click(); HR.ui.goHome(); };
  }

  HR.quiz = { startIntro, startStage, stop, initQuizEvents };
})(window.HR = window.HR || {});
