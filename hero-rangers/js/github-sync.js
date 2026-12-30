(function (HR) {
  'use strict';

  const { $, HEROES, LS, P, sfx } = HR;
  const { lsGet, lsSet, getList, setList, getLocalProfiles, normalizePlayer, loadPlayer } = HR.storage;

  const GH = { status: 'off', msg: '오프라인 / 미설정', timer: null, busy: false, queued: false };

  function getGhCfg() {
    try {
      return Object.assign({ repo: '', branch: 'main', path: 'records.json', token: '' }, JSON.parse(lsGet(LS.gh)) || {});
    } catch (_) {
      return { repo: '', branch: 'main', path: 'records.json', token: '' };
    }
  }

  function setGhCfg(cfg) {
    lsSet(LS.gh, JSON.stringify(cfg));
  }

  function isGhConfigured(cfg) {
    return !!(cfg && cfg.repo && cfg.repo.includes('/') && cfg.token);
  }

  function setGhStatus(type, msg) {
    GH.status = type;
    GH.msg = msg;
    const el = $('#ghStatusBadge');
    if (el) {
      el.className = 'gh-status ' + type;
      el.textContent = msg;
    }
  }

  function toB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function fromB64(b64) {
    const bin = atob(b64.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function exportAllRecords() {
    const names = new Set([...getList(), ...getLocalProfiles()]);
    if (P.name) names.add(P.name);
    const players = {};
    names.forEach(name => { players[name] = loadPlayer(name); });
    return { version: 3, updatedAt: new Date().toISOString(), players };
  }

  function mergePlayerRecord(localRaw, remoteRaw) {
    const l = normalizePlayer(localRaw);
    const r = normalizePlayer(remoteRaw);
    return normalizePlayer({
      runBest: Math.max(l.runBest, r.runBest),
      runTotal: Math.max(l.runTotal, r.runTotal),
      runStage: Math.max(l.runStage, r.runStage),
      cardBest: Math.max(l.cardBest, r.cardBest),
      cardTotal: Math.max(l.cardTotal, r.cardTotal),
      quizStage: Math.max(l.quizStage, r.quizStage),
      gb: !!(l.gb || r.gb),
      wg: !!(l.wg || r.wg),
      parts: {
        gb: [...new Set([...l.parts.gb, ...r.parts.gb])],
        wg: [...new Set([...l.parts.wg, ...r.parts.wg])]
      },
      hero: HEROES[l.hero] ? l.hero : r.hero,
      skin: l.skin !== 'basic' ? l.skin : r.skin,
      tutorials: [...new Set([...l.tutorials, ...r.tutorials])]
    });
  }

  function mergeRemoteRecords(remoteJson) {
    if (!remoteJson || typeof remoteJson !== 'object' || !remoteJson.players) return false;
    const allList = getList();
    const names = new Set([...allList, ...Object.keys(remoteJson.players)]);
    names.forEach(name => {
      const local = loadPlayer(name);
      const rem = remoteJson.players[name];
      if (rem) {
        const merged = mergePlayerRecord(local, rem);
        lsSet(LS.p + name, JSON.stringify(merged));
        if (!allList.includes(name)) allList.push(name);
      }
    });
    setList(allList.slice(0, 30));
    if (P.name) P.d = loadPlayer(P.name);
    if (HR.ui) {
      if ($('#main').classList.contains('active')) HR.ui.renderMain();
      if (!$('#nameModal').classList.contains('hidden')) HR.ui.openNameModal();
    }
    return true;
  }

  function ghUrl(cfg) {
    const [owner, repo] = cfg.repo.trim().split('/');
    const path = (cfg.path || 'records.json').replace(/^\/+/, '');
    return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`;
  }

  function ghHeaders(cfg) {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cfg.token.trim()}`,
      'Content-Type': 'application/json'
    };
  }

  async function ghFetchFile(cfg) {
    const url = ghUrl(cfg) + `?ref=${encodeURIComponent(cfg.branch || 'main')}&_=${Date.now()}`;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), 8000) : 0;
    try {
      const opts = { headers: ghHeaders(cfg), cache: 'no-store' };
      if (ctrl) opts.signal = ctrl.signal;
      const res = await fetch(url, opts);
      if (res.status === 404) return { exists: false, sha: null, data: null };
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const j = await res.json();
      const txt = j.content ? fromB64(j.content) : '{}';
      return { exists: true, sha: j.sha, data: JSON.parse(txt) };
    } finally {
      if (tid) clearTimeout(tid);
    }
  }

  async function pull(manual) {
    const cfg = getGhCfg();
    if (!isGhConfigured(cfg)) { setGhStatus('off', '오프라인 / 미설정'); return false; }
    if (!navigator.onLine) { setGhStatus('off', '오프라인 (로컬 저장됨)'); return false; }
    setGhStatus('sync', '동기화 중... (불러오는 중)');
    try {
      const f = await ghFetchFile(cfg);
      if (f.exists && f.data) mergeRemoteRecords(f.data);
      const t = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      setGhStatus('ok', `저장 완료 ✓ (${t})`);
      if (manual && HR.ui) HR.ui.toast('⬇️ GitHub 기록을 불러왔어요!', 1600);
      return true;
    } catch (_) {
      setGhStatus('off', '오프라인 / 연결 실패');
      if (manual && HR.ui) HR.ui.toast('⚠️ 불러오기 실패 (설정을 확인해 주세요)', 1800);
      return false;
    }
  }

  async function push(manual, retry) {
    const cfg = getGhCfg();
    if (!isGhConfigured(cfg)) { setGhStatus('off', '오프라인 / 미설정'); return false; }
    if (!navigator.onLine) { setGhStatus('off', '오프라인 (로컬 저장됨)'); return false; }
    if (GH.busy && !retry) { GH.queued = true; return false; }
    GH.busy = true;
    setGhStatus('sync', '동기화 중...');
    try {
      const remote = await ghFetchFile(cfg);
      if (remote.exists && remote.data) mergeRemoteRecords(remote.data);
      const payload = exportAllRecords();
      const body = {
        message: `Sync hero-rangers records (${new Date().toISOString()})`,
        content: toB64(JSON.stringify(payload, null, 2)),
        branch: (cfg.branch || 'main').trim()
      };
      if (remote.sha) body.sha = remote.sha;
      const res = await fetch(ghUrl(cfg), { method: 'PUT', headers: ghHeaders(cfg), body: JSON.stringify(body) });
      if (res.status === 409 && !retry) {
        GH.busy = false;
        return push(manual, true);
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const t = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      setGhStatus('ok', `저장 완료 ✓ (${t})`);
      if (manual && HR.ui) HR.ui.toast('⬆️ GitHub에 기록을 올렸어요!', 1600);
      GH.busy = false;
      if (GH.queued) { GH.queued = false; schedulePush(); }
      return true;
    } catch (_) {
      GH.busy = false;
      setGhStatus('off', '오프라인 / 동기화 대기');
      if (manual && HR.ui) HR.ui.toast('⚠️ 올리기 실패 (토큰/저장소를 확인해 주세요)', 1800);
      return false;
    }
  }

  function schedulePush() {
    const cfg = getGhCfg();
    if (!isGhConfigured(cfg)) return;
    clearTimeout(GH.timer);
    GH.timer = setTimeout(() => { push(false); }, 1200);
  }

  function openModal() {
    const cfg = getGhCfg();
    $('#ghRepo').value = cfg.repo || '';
    $('#ghBranch').value = cfg.branch || 'main';
    $('#ghPath').value = cfg.path || 'records.json';
    $('#ghToken').value = cfg.token || '';
    setGhStatus(GH.status, isGhConfigured(cfg) ? GH.msg : '오프라인 / 미설정');
    $('#ghModal').classList.remove('hidden');
  }

  function saveForm() {
    const cfg = {
      repo: $('#ghRepo').value.trim(),
      branch: $('#ghBranch').value.trim() || 'main',
      path: $('#ghPath').value.trim() || 'records.json',
      token: $('#ghToken').value.trim()
    };
    setGhCfg(cfg);
    if (isGhConfigured(cfg)) setGhStatus('ok', '설정 저장됨 ✓');
    else setGhStatus('off', '오프라인 / 미설정');
    return cfg;
  }

  function initSyncUI() {
    $('#btnGhSettings').onclick = () => { sfx.click(); openModal(); };
    $('#ghClose').onclick = () => { sfx.click(); $('#ghModal').classList.add('hidden'); };
    $('#ghSave').onclick = () => {
      sfx.click();
      const c = saveForm();
      if (HR.ui) HR.ui.toast(isGhConfigured(c) ? '💾 GitHub 설정 저장 완료!' : '💾 설정이 저장되었어요', 1400);
    };
    $('#ghPull').onclick = () => { sfx.click(); saveForm(); pull(true); };
    $('#ghPush').onclick = () => { sfx.click(); saveForm(); push(true); };
  }

  HR.sync = { pull, push, schedulePush, initSyncUI };
})(window.HR = window.HR || {});
