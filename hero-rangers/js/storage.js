(function (HR) {
  'use strict';

  const { HEROES, SKIN_PARTS, MAX_STAGE, esc } = HR;

  const LS = {
    list: 'hr2_players',
    localProfiles: 'hr2_local_profiles',
    p: 'hr2_p_',
    sound: 'hr2_sound',
    gh: 'hr2_gh_cfg',
    mode2Sub: 'hr2_mode2_subtraction'
  };

  const DEF = () => ({
    runBest: 0,
    runTotal: 0,
    runStage: 0,
    cardBest: 0,
    cardTotal: 0,
    quizStage: 0,
    gb: false,
    wg: false,
    parts: { gb: [], wg: [] },
    hero: 'blue',
    skin: 'basic',
    selectedSkin: 'basic',
    tutorials: []
  });

  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (_) { return null; }
  }

  function lsSet(k, v) {
    try { localStorage.setItem(k, v); } catch (_) {}
  }

  function lsRemove(k) {
    try { localStorage.removeItem(k); } catch (_) {}
  }

  function sanitizeNameList(val) {
    if (!Array.isArray(val)) return [];
    const out = [];
    const seen = new Set();
    for (const item of val) {
      if (typeof item !== 'string') continue;
      const name = item.trim().slice(0, 8);
      if (name && !seen.has(name)) {
        seen.add(name);
        out.push(name);
      }
    }
    return out;
  }

  function getList() {
    try { return sanitizeNameList(JSON.parse(lsGet(LS.list))); } catch (_) { return []; }
  }

  function setList(l) {
    lsSet(LS.list, JSON.stringify(sanitizeNameList(l)));
  }

  function getLocalProfiles() {
    const raw = lsGet(LS.localProfiles);
    if (raw === null) {
      const legacy = getList();
      if (legacy.length) setLocalProfiles(legacy);
      return legacy;
    }
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        setLocalProfiles([]);
        return [];
      }
      return sanitizeNameList(parsed);
    } catch (_) {
      setLocalProfiles([]);
      return [];
    }
  }

  function setLocalProfiles(l) {
    lsSet(LS.localProfiles, JSON.stringify(sanitizeNameList(l)));
  }

  function addLocalProfile(name) {
    const l = getLocalProfiles().filter(n => n !== name);
    l.unshift(name);
    setLocalProfiles(l.slice(0, 10));
    const all = getList().filter(n => n !== name);
    all.unshift(name);
    setList(all.slice(0, 30));
  }

  function removeLocalProfile(name) {
    setLocalProfiles(getLocalProfiles().filter(n => n !== name));
    setList(getList().filter(n => n !== name));
    lsRemove(LS.p + name);
  }

  function normalizePlayer(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const d = Object.assign(DEF(), src);
    d.runBest = Math.max(0, +d.runBest || 0);
    d.runTotal = Math.max(0, +d.runTotal || 0);
    d.runStage = Math.max(0, Math.min(MAX_STAGE, Math.floor(+d.runStage || 0)));
    d.cardBest = Math.max(0, +d.cardBest || 0);
    d.cardTotal = Math.max(0, +d.cardTotal || 0);
    d.quizStage = Math.max(0, Math.min(MAX_STAGE, Math.floor(+d.quizStage || 0)));

    const validIds = new Set(SKIN_PARTS.map(sp => sp.id));
    const mapOld = arr => Array.isArray(arr)
      ? [...new Set(arr.map(id => (id === 'legs' || id === 'wings' ? 'final' : id)).filter(id => validIds.has(id)))]
      : [];
    const p = d.parts && typeof d.parts === 'object' && !Array.isArray(d.parts) ? d.parts : {};
    d.parts = {
      gb: mapOld(p.gb),
      wg: mapOld(p.wg)
    };
    SKIN_PARTS.forEach(sp => {
      if (d.runStage >= sp.stage && !d.parts.gb.includes(sp.id)) d.parts.gb.push(sp.id);
      if (d.quizStage >= sp.stage && !d.parts.wg.includes(sp.id)) d.parts.wg.push(sp.id);
    });
    d.gb = !!(d.gb || d.runStage >= MAX_STAGE || d.parts.gb.length >= SKIN_PARTS.length);
    d.wg = !!(d.wg || d.quizStage >= MAX_STAGE || d.parts.wg.length >= SKIN_PARTS.length);
    if (d.gb) {
      d.runStage = MAX_STAGE;
      d.parts.gb = SKIN_PARTS.map(x => x.id);
    }
    if (d.wg) {
      d.quizStage = MAX_STAGE;
      d.parts.wg = SKIN_PARTS.map(x => x.id);
    }
    d.tutorials = Array.isArray(d.tutorials) ? [...new Set(d.tutorials.filter(t => typeof t === 'string'))] : [];
    if (!HEROES[d.hero]) d.hero = 'blue';
    const chosenSkin = d.skin || d.selectedSkin || 'basic';
    d.skin = (chosenSkin === 'gb' && d.gb) || (chosenSkin === 'wg' && d.wg) ? chosenSkin : 'basic';
    d.selectedSkin = d.skin;
    return d;
  }

  function loadPlayer(name) {
    if (typeof name !== 'string' || !name) return DEF();
    let d = {};
    try {
      const parsed = JSON.parse(lsGet(LS.p + name));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) d = parsed;
    } catch (_) {
      d = {};
    }
    return normalizePlayer(d);
  }

  const state = { name: '', d: DEF() };

  function save(skipPush) {
    if (state.name) lsSet(LS.p + state.name, JSON.stringify(state.d));
    if (!skipPush && HR.sync && HR.sync.schedulePush) HR.sync.schedulePush();
  }

  const NM = () => esc(state.name || '꼬마');

  // Device-wide options (persisted in localStorage; default: subtraction ON)
  HR.opts = {
    get mode2Subtraction() { return lsGet(LS.mode2Sub) !== '0'; },
    set mode2Subtraction(v) { lsSet(LS.mode2Sub, v ? '1' : '0'); }
  };

  HR.LS = LS;
  HR.DEF = DEF;
  HR.P = state;
  HR.NM = NM;
  HR.storage = {
    lsGet, lsSet, lsRemove,
    getList, setList,
    getLocalProfiles, setLocalProfiles, addLocalProfile, removeLocalProfile,
    normalizePlayer, loadPlayer, save
  };
})(window.HR = window.HR || {});
