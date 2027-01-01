(function (HR) {
  'use strict';

  const { $, HEROES, LS, P, sfx, GH_DEFAULT } = HR;
  const { lsGet, lsSet, getList, setList, getLocalProfiles, normalizePlayer, loadPlayer } = HR.storage;

  const DEFAULT_CFG = Object.assign({ repo: '', branch: 'main', path: 'records.json', token: '', enabled: true }, GH_DEFAULT || {});
  const GH = { status: 'off', msg: '오프라인 / 미설정', timer: null, busy: false, queued: false };

  function getGhCfg() {
    try {
      const saved = JSON.parse(lsGet(LS.gh)) || {};
      return {
        repo: (saved.repo || DEFAULT_CFG.repo || '').trim(),
        branch: (saved.branch || DEFAULT_CFG.branch || 'main').trim(),
        path: (saved.path || DEFAULT_CFG.path || 'records.json').trim(),
        token: (saved.token || '').trim(),
        enabled: saved.enabled !== false
      };
    } catch (_) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function setGhCfg(cfg) {
    lsSet(LS.gh, JSON.stringify({
      repo: (cfg.repo || DEFAULT_CFG.repo || '').trim(),
      branch: (cfg.branch || DEFAULT_CFG.branch || 'main').trim(),
      path: (cfg.path || DEFAULT_CFG.path || 'records.json').trim(),
      token: (cfg.token || '').trim(),
      enabled: cfg.enabled !== false
    }));
  }

  function isGhReady(cfg) {
    return !!(cfg && cfg.enabled !== false && cfg.repo && cfg.repo.includes('/') && cfg.token);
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
    const skin = l.skin !== 'basic' ? l.skin : r.skin;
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
      skin,
      selectedSkin: skin,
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
    if (!cfg.enabled) { setGhStatus('off', '동기화 OFF (로컬 저장)'); return false; }
    if (!isGhReady(cfg)) { setGhStatus('off', '오프라인 / 토큰 미설정'); return false; }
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
      if (manual && HR.ui) HR.ui.toast('⚠️ 불러오기 실패 (토큰/설정을 확인해 주세요)', 1800);
      return false;
    }
  }

  async function push(manual, retry) {
    const cfg = getGhCfg();
    if (!cfg.enabled) { setGhStatus('off', '동기화 OFF (로컬 저장)'); return false; }
    if (!isGhReady(cfg)) { setGhStatus('off', '오프라인 / 토큰 미설정'); return false; }
    if (!navigator.onLine) { setGhStatus('off', '오프라인 (로컬 저장됨)'); return false; }
    if (GH.busy && !retry) { GH.queued = true; return false; }
    GH.busy = true;
    setGhStatus('sync', '동기화 중...');
    try {
      const remote = await ghFetchFile(cfg);
      if (remote.exists && remote.data) mergeRemoteRecords(remote.data);
      const payload = exportAllRecords();
      const body = {
        message: `Sync mini-sunho-rangers records (${new Date().toISOString()})`,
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
    if (!isGhReady(cfg)) return;
    clearTimeout(GH.timer);
    GH.timer = setTimeout(() => { push(false); }, 1200);
  }

  function encodeSharePayload(cfg) {
    return toB64(JSON.stringify({
      repo: cfg.repo,
      branch: cfg.branch,
      path: cfg.path,
      token: cfg.token,
      enabled: cfg.enabled !== false
    }));
  }

  function decodeSharePayload(raw) {
    if (!raw || typeof raw !== 'string') return null;
    let code = raw.trim();
    const m = code.match(/[#?&]sync=([^&#\s]+)/);
    if (m) code = decodeURIComponent(m[1]);
    try {
      const obj = JSON.parse(fromB64(code));
      if (!obj || typeof obj !== 'object') return null;
      return {
        repo: String(obj.repo || DEFAULT_CFG.repo || '').trim(),
        branch: String(obj.branch || DEFAULT_CFG.branch || 'main').trim(),
        path: String(obj.path || DEFAULT_CFG.path || 'records.json').trim(),
        token: String(obj.token || '').trim(),
        enabled: obj.enabled !== false
      };
    } catch (_) {
      return null;
    }
  }

  function importSyncFromUrl() {
    try {
      const raw = (location.hash || '') + (location.search || '');
      if (!/[#?&]sync=/.test(raw)) return false;
      const parsed = decodeSharePayload(raw);
      if (!parsed || !parsed.token) return false;
      setGhCfg(parsed);
      if (history && history.replaceState) {
        history.replaceState(null, '', location.pathname);
      }
      setGhStatus('ok', '연동 링크 적용됨 ✓');
      setTimeout(() => {
        if (HR.ui) HR.ui.toast('✅ 동기화 설정이 자동 적용되었어요!', 2000);
      }, 300);
      return true;
    } catch (_) {
      return false;
    }
  }

  function updToggleUI(on) {
    const btn = $('#ghToggle');
    if (!btn) return;
    btn.classList.toggle('on', !!on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.textContent = on ? '🟢 온라인 동기화 ON' : '⚪ 온라인 동기화 OFF';
  }

  function openModal() {
    const cfg = getGhCfg();
    $('#ghRepo').value = cfg.repo || DEFAULT_CFG.repo;
    $('#ghBranch').value = cfg.branch || DEFAULT_CFG.branch;
    $('#ghPath').value = cfg.path || DEFAULT_CFG.path;
    $('#ghToken').value = cfg.token || '';
    updToggleUI(cfg.enabled);
    if (!cfg.enabled) setGhStatus('off', '동기화 OFF (로컬 저장)');
    else setGhStatus(GH.status, isGhReady(cfg) ? GH.msg : '오프라인 / 토큰 미설정');
    $('#ghModal').classList.remove('hidden');
  }

  function saveForm(overrideEnabled) {
    const prev = getGhCfg();
    const enabled = overrideEnabled !== undefined ? !!overrideEnabled : prev.enabled;
    const cfg = {
      repo: $('#ghRepo').value.trim() || DEFAULT_CFG.repo,
      branch: $('#ghBranch').value.trim() || DEFAULT_CFG.branch,
      path: $('#ghPath').value.trim() || DEFAULT_CFG.path,
      token: $('#ghToken').value.trim(),
      enabled
    };
    setGhCfg(cfg);
    updToggleUI(cfg.enabled);
    if (!cfg.enabled) setGhStatus('off', '동기화 OFF (로컬 저장)');
    else if (isGhReady(cfg)) setGhStatus('ok', '설정 저장됨 ✓');
    else setGhStatus('off', '오프라인 / 토큰 미설정');
    return cfg;
  }

  async function copyShareLink() {
    const cfg = saveForm();
    if (!cfg.token) {
      if (HR.ui) HR.ui.toast('⚠️ 먼저 GitHub Token을 입력해 주세요', 1800);
      return;
    }
    const code = encodeSharePayload(cfg);
    const baseUrl = location.protocol === 'file:' ? '' : (location.origin + location.pathname);
    const shareText = baseUrl ? `${baseUrl}#sync=${encodeURIComponent(code)}` : `#sync=${encodeURIComponent(code)}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareText);
        if (HR.ui) HR.ui.toast('📋 연동 링크 복사 완료! 다른 기기에 붙여넣으세요', 2200);
        return;
      }
    } catch (_) {}
    prompt('아래 연동 링크를 복사해 다른 기기 브라우저에 열어 주세요:', shareText);
  }

  function pasteShareConfig() {
    const input = prompt('다른 기기에서 복사한 연동 링크(또는 설정 코드)를 붙여넣어 주세요:');
    if (!input) return;
    const parsed = decodeSharePayload(input);
    if (!parsed) {
      if (HR.ui) HR.ui.toast('⚠️ 올바른 연동 링크/코드가 아니에요', 1800);
      return;
    }
    setGhCfg(parsed);
    openModal();
    if (HR.ui) HR.ui.toast('✅ 설정 붙여넣기 완료! 기록을 불러올게요', 1800);
    pull(false);
  }

  function initSyncUI() {
    importSyncFromUrl();
    $('#btnGhSettings').onclick = () => { sfx.click(); openModal(); };
    const subBtn = $('#optSubToggle');
    const syncSubBtn = () => {
      const on = HR.opts.mode2Subtraction;
      subBtn.classList.toggle('on', on);
      subBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      subBtn.textContent = on ? '➖ 모드 2 뺄셈 문제 ON' : '➕ 모드 2 덧셈만 출제 (뺄셈 OFF)';
    };
    subBtn.onclick = () => { sfx.click(); HR.opts.mode2Subtraction = !HR.opts.mode2Subtraction; syncSubBtn(); };
    syncSubBtn();
    $('#ghClose').onclick = () => { sfx.click(); $('#ghModal').classList.add('hidden'); };
    $('#ghToggle').onclick = () => {
      sfx.click();
      const cur = getGhCfg();
      const next = saveForm(!cur.enabled);
      if (next.enabled && isGhReady(next)) pull(false);
    };
    $('#ghSave').onclick = () => {
      sfx.click();
      const c = saveForm();
      if (HR.ui) HR.ui.toast(isGhReady(c) ? '💾 GitHub 설정 저장 완료!' : '💾 설정이 저장되었어요', 1400);
    };
    $('#ghPull').onclick = () => { sfx.click(); saveForm(); pull(true); };
    $('#ghPush').onclick = () => { sfx.click(); saveForm(); push(true); };
    $('#ghCopyLink').onclick = () => { sfx.click(); copyShareLink(); };
    $('#ghPasteLink').onclick = () => { sfx.click(); pasteShareConfig(); };
  }

  HR.sync = { pull, push, schedulePush, initSyncUI };
})(window.HR = window.HR || {});
