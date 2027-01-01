(function (HR) {
  'use strict';

  const { INK, SKIN_PARTS, ASSET_KEYS, ASSET_STATES, ASSET_PARTS, ASSET_UI, getAssetKey, f2 } = HR;
  let UID = 0;
  const _svgCache = {};
  const IMGC = {};
  const ASSET_CACHE = {};
  const _fbRegistry = {};
  let _fbSeq = 0;

  /* =====================================================================
     RASTER ASSET PATHS & PRELOADER (./assets/...) WITH SAFE SVG FALLBACK
     ===================================================================== */
  const POSE_TO_STATE = {
    idle: 'idle',
    run1: 'run_01',
    run_01: 'run_01',
    run2: 'run_02',
    run_02: 'run_02',
    jump: 'run_01',
    attack: 'dash_attack',
    dash_attack: 'dash_attack',
    hit: 'hit',
    victory: 'victory'
  };

  function spriteUrl(key, state) {
    const st = POSE_TO_STATE[state] || 'idle';
    return `./assets/sprites/${key}/${st}.png`;
  }

  function partUrl(partType, key) {
    return `./assets/parts/${partType}_${key}.png`;
  }

  function vfxUrl(key) {
    return `./assets/vfx/vfx_${key}.png`;
  }

  function uiUrl(uiType, key) {
    return `./assets/ui/${uiType}_${key}.png`;
  }

  function titleLogoUrl() {
    return './assets/ui/logo_title.png';
  }

  function preloadAsset(url) {
    if (ASSET_CACHE[url]) return ASSET_CACHE[url];
    const entry = { img: null, status: 'loading', url };
    ASSET_CACHE[url] = entry;
    if (typeof Image === 'undefined') {
      entry.status = 'fail';
      return entry;
    }
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { entry.status = 'ok'; };
    im.onerror = () => {
      entry.status = 'fail';
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[HeroRangers Asset] Failed to load, using vector fallback:', url);
      }
    };
    im.src = url;
    entry.img = im;
    return entry;
  }

  function preloadCharacter(key) {
    if (!key) return;
    ASSET_STATES.forEach(st => preloadAsset(spriteUrl(key, st)));
    preloadAsset(vfxUrl(key));
    (ASSET_UI || ['profile', 'card', 'hud']).forEach(u => preloadAsset(uiUrl(u, key)));
    ASSET_PARTS.forEach(pt => preloadAsset(partUrl(pt, key)));
  }

  let _bgQueueStarted = false;
  function preloadPriority(hid, sid) {
    const activeKey = getAssetKey(hid, sid);
    preloadAsset(titleLogoUrl());
    // 1. Immediately preload all 6 characters' idle.png for character/skin selection
    (ASSET_KEYS || []).forEach(k => preloadAsset(spriteUrl(k, 'idle')));
    // 2. Immediately preload active character's remaining sprites, VFX, and UI icons
    ASSET_STATES.forEach(st => { if (st !== 'idle') preloadAsset(spriteUrl(activeKey, st)); });
    preloadAsset(vfxUrl(activeKey));
    preloadAsset(uiUrl('profile', activeKey));
    preloadAsset(uiUrl('hud', activeKey));
    // 3. Lazily trickle-load remaining characters' UI cards, parts, and VFX on idle
    if (_bgQueueStarted) return;
    _bgQueueStarted = true;
    const rest = (ASSET_KEYS || []).filter(k => k !== activeKey);
    const schedule = typeof requestIdleCallback === 'function'
      ? fn => requestIdleCallback(fn, { timeout: 2500 })
      : fn => setTimeout(fn, 1200);
    let idx = 0;
    const next = () => {
      if (idx >= rest.length) return;
      const k = rest[idx++];
      preloadAsset(uiUrl('profile', k));
      preloadAsset(uiUrl('card', k));
      preloadAsset(uiUrl('hud', k));
      preloadAsset(vfxUrl(k));
      ASSET_PARTS.forEach(pt => preloadAsset(partUrl(pt, k)));
      schedule(next);
    };
    schedule(next);
  }

  function preloadAll() {
    (ASSET_KEYS || []).forEach(preloadCharacter);
  }

  function getAssetImg(url) {
    const entry = preloadAsset(url);
    if (entry.status === 'ok' && entry.img && entry.img.complete && entry.img.naturalWidth > 0) {
      return entry.img;
    }
    return null;
  }

  function getSpriteImg(hid, sid, state) {
    return getAssetImg(spriteUrl(getAssetKey(hid, sid), state));
  }

  function getVfxImg(hid, sid) {
    return getAssetImg(vfxUrl(getAssetKey(hid, sid)));
  }

  function _onImgError(el) {
    if (!el) return;
    const url = el.getAttribute('src') || '';
    if (ASSET_CACHE[url]) ASSET_CACHE[url].status = 'fail';
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[HeroRangers Asset] DOM image fallback triggered:', url);
    }
    const fid = el.dataset.fb;
    const fn = _fbRegistry[fid];
    if (fn && el.parentNode) {
      el.outerHTML = fn();
    }
  }

  function assetImgHTML(url, alt, cls, fallbackFn) {
    const entry = ASSET_CACHE[url];
    if (entry && entry.status === 'fail') return fallbackFn();
    const fid = 'fb' + (++_fbSeq);
    _fbRegistry[fid] = fallbackFn;
    if (_fbSeq > 300) {
      const oldest = 'fb' + (_fbSeq - 300);
      delete _fbRegistry[oldest];
    }
    return `<img class="asset-img ${cls || ''}" src="${url}" alt="${alt}" decoding="async" data-fb="${fid}" onerror="window.HR&&HR.art&&HR.art._onImgError(this)">`;
  }

  function activeHeroHTML(hid, sid, pose = 'idle', cls = '') {
    const key = getAssetKey(hid, sid);
    return assetImgHTML(spriteUrl(key, pose), key, 'sprite-img ' + cls, () => activeHeroSVG(hid, sid, { pose }));
  }

  function profileHTML(hid, sid = 'basic', cls = '') {
    const key = getAssetKey(hid, sid);
    return assetImgHTML(uiUrl('profile', key), key + ' profile', 'profile-img ' + cls, () => heroFaceSVG(hid, sid));
  }

  function hudHTML(hid, sid = 'basic', cls = '') {
    const key = getAssetKey(hid, sid);
    return assetImgHTML(uiUrl('hud', key), key + ' hud', 'hud-img ' + cls, () => heroFaceSVG(hid, sid));
  }

  function cardHTML(hid, sid = 'basic', cls = '') {
    const key = getAssetKey(hid, sid);
    return assetImgHTML(uiUrl('card', key), key + ' card', 'card-img ' + cls, () => activeHeroSVG(hid, sid));
  }

  function titleLogoHTML(cls = '') {
    return assetImgHTML(
      titleLogoUrl(),
      '미니 선호특공대',
      'title-logo-img ' + cls,
      () => '<div class="logo outline"><span class="a">미니</span> <span class="b">선호</span> <span class="c">특공</span><span class="d">대</span></div>'
    );
  }

  function partIconHTML(partId, hid, sid, cls = '') {
    const key = getAssetKey(hid, sid);
    const map = { head: 'helmet', helmet: 'helmet', body: 'chest', chest: 'chest', rarm: 'chest', larm: 'chest', final: 'boots', boots: 'boots' };
    const pt = map[partId] || 'helmet';
    return assetImgHTML(partUrl(pt, key), pt, 'part-img ' + cls, () => '🧩');
  }

  function starPath(cx, cy, R, r, n = 5) {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n;
      const q = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + f2(cx + Math.cos(a) * q) + ',' + f2(cy + Math.sin(a) * q);
    }
    return d + 'Z';
  }

  /* =====================================================================
     DESIGN SYSTEM PALETTES (6 DISTINCT RANGER FORMS)
     - Basic 4: blue (Wolf), red (Eagle), pink (Rabbit), yellow (Cheetah)
     - Special 2: gb (Black & Gold Lion), wg (White & Gold White Tiger)
     ===================================================================== */
  const FORMS = {
    blue: {
      id: 'blue', animal: 'wolf',
      armor: '#2575FC', armorHi: '#5CA4FF', armorDk: '#1442A8',
      suit: '#1E2538', trim: '#FFFFFF', accent: '#5CEBFF', visor: '#101624',
      visorRim: '#FFFFFF', boot: '#2575FC', bootTrim: '#FFFFFF', glove: '#1E2538'
    },
    red: {
      id: 'red', animal: 'eagle',
      armor: '#E53935', armorHi: '#FF6B5B', armorDk: '#9B1B1B',
      suit: '#261D26', trim: '#F5C433', accent: '#FFE14D', visor: '#171522',
      visorRim: '#F5C433', boot: '#D92B2B', bootTrim: '#F5C433', glove: '#E53935'
    },
    pink: {
      id: 'pink', animal: 'rabbit',
      armor: '#FF7EC3', armorHi: '#FFB3DC', armorDk: '#D44890',
      suit: '#3A2E46', trim: '#FFFFFF', accent: '#6FF0CF', visor: '#1D1829',
      visorRim: '#FFFFFF', boot: '#FF7EC3', bootTrim: '#FFFFFF', glove: '#FFFFFF'
    },
    yellow: {
      id: 'yellow', animal: 'cheetah',
      armor: '#FFC82E', armorHi: '#FFE57A', armorDk: '#C98A00',
      suit: '#22242E', trim: '#FFFFFF', accent: '#FFF6A8', visor: '#161822',
      visorRim: '#FFC82E', boot: '#FFC82E', bootTrim: '#22242E', glove: '#22242E'
    },
    gb: {
      id: 'gb', animal: 'lion',
      armor: '#12131A', armorHi: '#2C2F3E', armorDk: '#090A0E',
      suit: '#1A1C24', trim: '#F5C433', accent: '#FFE47A', visor: '#0C0D12',
      visorRim: '#F5C433', boot: '#12131A', bootTrim: '#F5C433', glove: '#12131A',
      goldDk: '#B8860B'
    },
    wg: {
      id: 'wg', animal: 'tiger',
      armor: '#FFFFFF', armorHi: '#FFFFFF', armorDk: '#D9E2EC',
      suit: '#2A2E35', trim: '#F5C433', accent: '#68F2FF', visor: '#1C2029',
      visorRim: '#F5C433', boot: '#FFFFFF', bootTrim: '#F5C433', glove: '#FFFFFF',
      silver: '#D9E2EC'
    }
  };

  function resolveFormKey(hid, sid) {
    if (sid === 'gb') return 'gb';
    if (sid === 'wg') return 'wg';
    return FORMS[hid] ? hid : 'blue';
  }

  /* ================= 1. ANIMAL EMBLEMS (CHEST) ================= */
  function partEmblem(animal, c) {
    const O = `stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"`;
    if (animal === 'wolf') {
      return `
        <path d="M-9,-7 L-6,-12 L-2,-7 L2,-7 L6,-12 L9,-7 L10,1 L0,10 L-10,1Z" fill="${c.suit}" ${O}/>
        <path d="M-7,-3 L-2,-1 L-6,1Z M7,-3 L2,-1 L6,1Z" fill="${c.accent}"/>
        <path d="M-3,4 L0,7 L3,4" fill="none" stroke="${c.trim}" stroke-width="1.5" stroke-linecap="round"/>`;
    }
    if (animal === 'eagle') {
      return `
        <path d="M0,-6 L5,-9 L14,-5 L10,2 L12,6 L4,4 L0,10 L-4,4 L-12,6 L-10,2 L-14,-5 L-5,-9Z" fill="${c.trim}" ${O}/>
        <path d="M0,-8 L3,-3 L0,2 L-3,-3Z" fill="#FFF3B0" stroke="${INK}" stroke-width="1"/>`;
    }
    if (animal === 'rabbit') {
      return `
        <ellipse cx="-4.5" cy="-9" rx="2.6" ry="6.2" transform="rotate(-10 -4.5 -9)" fill="#fff" ${O}/>
        <ellipse cx="4.5" cy="-9" rx="2.6" ry="6.2" transform="rotate(10 4.5 -9)" fill="#fff" ${O}/>
        <circle cx="0" cy="1" r="8.2" fill="#fff" ${O}/>
        <circle cx="-3" cy="0" r="1.4" fill="${INK}"/><circle cx="3" cy="0" r="1.4" fill="${INK}"/>
        <ellipse cx="0" cy="2.6" rx="1.5" ry="1.1" fill="#FF6EB4"/>`;
    }
    if (animal === 'cheetah') {
      return `
        <circle cx="-6.5" cy="-7" r="3" fill="${c.armor}" ${O}/><circle cx="6.5" cy="-7" r="3" fill="${c.armor}" ${O}/>
        <path d="M-9,-4 Q0,-10 9,-4 L8,4 L0,10 L-8,4Z" fill="${c.armorHi}" ${O}/>
        <path d="M-4,-1 L-3,6 M4,-1 L3,6" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
        <circle cx="-4" cy="-1.5" r="1.3" fill="${INK}"/><circle cx="4" cy="-1.5" r="1.3" fill="${INK}"/>
        <path d="M-2,3 L0,5 L2,3Z" fill="${INK}"/>`;
    }
    if (animal === 'lion') {
      return `
        <path d="${starPath(0, 0, 12.5, 9, 8)}" fill="${c.trim}" ${O}/>
        <path d="M-6,-4 L-4,-8 L0,-5 L4,-8 L6,-4 L6,3 L0,8 L-6,3Z" fill="#FFF3B0" stroke="${INK}" stroke-width="1.4"/>
        <path d="M-4,-1 L-1,0 L-4,1Z M4,-1 L1,0 L4,1Z" fill="${INK}"/>
        <path d="M-2,3 L0,5 L2,3Z" fill="${INK}"/>`;
    }
    // tiger (White Tiger)
    return `
      <path d="M-9,-6 L-6,-10 L-2,-7 L2,-7 L6,-10 L9,-6 L9,3 L0,10 L-9,3Z" fill="#FFFFFF" ${O}/>
      <path d="M-3,-6 L0,-2 L3,-6 M-8,0 L-4,1 M8,0 L4,1 M-6,4 L-3,4 M6,4 L3,4" stroke="${c.trim}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <circle cx="-3.5" cy="-1" r="1.3" fill="${c.accent}" stroke="${INK}" stroke-width=".7"/>
      <circle cx="3.5" cy="-1" r="1.3" fill="${c.accent}" stroke="${INK}" stroke-width=".7"/>`;
  }

  /* ================= 2. HELMET PART (EARS/CREST/MANE + VISOR) ================= */
  function partHelmet(c, pose = 'idle', sil = false) {
    const S = sil
      ? `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`
      : `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    if (sil) {
      return `<g transform="translate(10 0)">
        <circle cx="50" cy="36" r="28" fill="#DCD6EA" ${S}/>
        <rect x="27" y="25" width="46" height="16" rx="8" fill="#E9E4F5" ${S}/>
        <text x="50" y="42" font-size="22" text-anchor="middle" fill="#8D82A8" font-family="Jua,sans-serif">?</text>
      </g>`;
    }

    const a = c.animal;
    let decoBack = '';
    let decoFront = '';
    let visor = '';

    if (a === 'wolf') {
      decoBack = `
        <path d="M25,26 L18,-2 L43,14Z" fill="${c.armor}" ${S}/>
        <path d="M75,26 L82,-2 L57,14Z" fill="${c.armor}" ${S}/>
        <path d="M26,21 L23,6 L37,15Z" fill="${c.suit}"/>
        <path d="M74,21 L77,6 L63,15Z" fill="${c.suit}"/>`;
      visor = `
        <path d="M23,28 L50,36 L77,28 L73,46 Q50,56 27,46Z" fill="${c.visor}" ${S}/>
        <path d="M24,28 L50,35 L76,28" fill="none" stroke="${c.trim}" stroke-width="3" stroke-linecap="round"/>
        <path d="M31,34 L45,38 L33,40Z" fill="#fff" opacity=".35"/>`;
      decoFront = `
        <path d="M44,18 L50,25 L56,18 L50,21Z" fill="${c.accent}" stroke="${INK}" stroke-width="1.5"/>
        <path d="M22,36 L27,48 L35,54 L28,56 L20,46Z" fill="${c.trim}" stroke="${INK}" stroke-width="2"/>
        <path d="M78,36 L73,48 L65,54 L72,56 L80,46Z" fill="${c.trim}" stroke="${INK}" stroke-width="2"/>`;
    } else if (a === 'eagle') {
      decoBack = `
        <path d="M32,14 L22,-6 L42,6 L50,-10 L58,6 L78,-6 L68,14Z" fill="${c.armor}" ${S}/>
        <path d="M22,26 L8,14 L24,36Z M78,26 L92,14 L76,36Z" fill="${c.trim}" ${S}/>`;
      visor = `
        <path d="M22,27 L50,37 L78,27 L72,47 L50,54 L28,47Z" fill="${c.visor}" ${S}/>
        <path d="M22,27 L50,36 L78,27" fill="none" stroke="${c.trim}" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M44,44 L50,53 L56,44Z" fill="${c.trim}" stroke="${INK}" stroke-width="2"/>`;
      decoFront = `
        <path d="M43,16 L50,26 L57,16 L50,12Z" fill="${c.accent}" stroke="${INK}" stroke-width="1.8"/>`;
    } else if (a === 'rabbit') {
      decoBack = `
        <ellipse cx="34" cy="-2" rx="9" ry="24" transform="rotate(-11 34 -2)" fill="${c.armor}" ${S}/>
        <ellipse cx="66" cy="-2" rx="9" ry="24" transform="rotate(11 66 -2)" fill="${c.armor}" ${S}/>
        <ellipse cx="34" cy="-1" rx="4.5" ry="16" transform="rotate(-11 34 -1)" fill="#FFE6F3"/>
        <ellipse cx="66" cy="-1" rx="4.5" ry="16" transform="rotate(11 66 -1)" fill="#FFE6F3"/>`;
      visor = `
        <rect x="24" y="27" width="52" height="21" rx="10.5" fill="${c.visor}" ${S}/>
        <rect x="27" y="29" width="46" height="17" rx="8.5" fill="none" stroke="${c.trim}" stroke-width="2.2"/>
        <ellipse cx="36" cy="34" rx="7" ry="2.6" fill="#fff" opacity=".55"/>`;
      decoFront = `
        <circle cx="50" cy="18" r="4.2" fill="${c.accent}" stroke="${INK}" stroke-width="1.8"/>
        <ellipse cx="31" cy="50" rx="4" ry="2.3" fill="#FFB3DC"/>
        <ellipse cx="69" cy="50" rx="4" ry="2.3" fill="#FFB3DC"/>`;
    } else if (a === 'cheetah') {
      decoBack = `
        <circle cx="25" cy="15" r="11" fill="${c.armor}" ${S}/>
        <circle cx="75" cy="15" r="11" fill="${c.armor}" ${S}/>
        <circle cx="25" cy="15" r="5" fill="${c.suit}"/>
        <circle cx="75" cy="15" r="5" fill="${c.suit}"/>`;
      visor = `
        <path d="M23,28 Q50,35 77,28 L73,46 Q50,55 27,46Z" fill="${c.visor}" ${S}/>
        <path d="M26,31 L42,35 M74,31 L58,35" stroke="${c.accent}" stroke-width="2.8" stroke-linecap="round"/>`;
      decoFront = `
        <circle cx="42" cy="16" r="2.5" fill="${c.suit}"/><circle cx="58" cy="16" r="2.5" fill="${c.suit}"/>
        <circle cx="50" cy="13" r="2.8" fill="${c.suit}"/><circle cx="34" cy="21" r="2.1" fill="${c.suit}"/><circle cx="66" cy="21" r="2.1" fill="${c.suit}"/>
        <path d="M36,46 L39,55 M64,46 L61,55" stroke="${c.suit}" stroke-width="2.5" stroke-linecap="round"/>`;
    } else if (a === 'lion') {
      // Black & Gold Lion mane framing helmet
      decoBack = `
        <path d="M14,38 L6,22 L20,18 L18,2 L34,8 L50,-8 L66,8 L82,2 L80,18 L94,22 L86,38 L92,50 L76,56 L24,56 L8,50Z" fill="${c.trim}" ${S}/>
        <path d="M22,22 L21,6 L37,14Z M78,22 L79,6 L63,14Z" fill="${c.armor}" ${S}/>`;
      visor = `
        <path d="M24,28 L50,36 L76,28 L72,46 Q50,55 28,46Z" fill="${c.visor}" stroke="${c.trim}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M32,37 L44,40 L34,42Z M68,37 L56,40 L66,42Z" fill="${c.accent}"/>`;
      decoFront = `
        <path d="M44,17 L50,25 L56,17 L50,13Z" fill="${c.trim}" stroke="${INK}" stroke-width="1.8"/>`;
    } else {
      // White & Gold White Tiger
      decoBack = `
        <path d="M24,24 L19,0 L42,13Z" fill="#FFFFFF" ${S}/>
        <path d="M76,24 L81,0 L58,13Z" fill="#FFFFFF" ${S}/>
        <path d="M25,19 L24,7 L36,14Z M75,19 L76,7 L64,14Z" fill="${c.trim}"/>`;
      visor = `
        <path d="M24,28 L50,35 L76,28 L72,46 Q50,55 28,46Z" fill="${c.visor}" stroke="${c.trim}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M28,36 Q50,42 72,36" fill="none" stroke="${c.accent}" stroke-width="2.6" stroke-linecap="round"/>`;
      decoFront = `
        <path d="M43,12 L50,20 L57,12 M47,20 L50,25 L53,20" fill="none" stroke="${c.trim}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M22,34 L30,36 M22,42 L29,43 M78,34 L70,36 M78,42 L71,43" stroke="${c.trim}" stroke-width="2.5" stroke-linecap="round"/>`;
    }

    // Pose expression overlay on visor
    let expr = '';
    if (pose === 'hit') {
      expr = `
        <path d="M33,35 L43,40 L33,45 M67,35 L57,40 L67,45" fill="none" stroke="#FFE14D" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M84,12 L94,4 L90,16 L98,16 L86,24" fill="#FFE14D" stroke="${INK}" stroke-width="1.8"/>`;
    } else if (pose === 'attack' || pose === 'victory') {
      expr = `<path d="M31,34 L45,38 L33,41Z M69,34 L55,38 L67,41Z" fill="${c.accent}" opacity=".9"/>`;
    }

    return `<g transform="translate(10 0)">
      ${decoBack}
      <circle cx="50" cy="36" r="28" fill="${c.armor}" ${S}/>
      <path d="M28,22 Q50,12 72,22" fill="none" stroke="${c.armorHi}" stroke-width="3" stroke-linecap="round" opacity=".7"/>
      <path d="M36,56 Q50,62 64,56 L60,62 Q50,66 40,62Z" fill="${c.trim}" stroke="${INK}" stroke-width="2"/>
      ${visor}
      ${decoFront}
      ${expr}
    </g>`;
  }

  /* ================= 3. CHEST ARMOR & BELT ================= */
  function partChestArmor(c, sil = false) {
    const S = sil
      ? `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`
      : `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const bodyFill = sil ? '#DCD6EA' : c.armor;
    const suitFill = sil ? '#CFC7E2' : c.suit;
    const trimFill = sil ? '#E6E0F2' : c.trim;
    const accFill = sil ? '#E9E4F5' : c.accent;

    let extraDecal = '';
    if (!sil && c.animal === 'tiger') {
      extraDecal = `<path d="M36,75 L44,78 M84,75 L76,78 M36,88 L43,89 M84,88 L77,89" stroke="${c.trim}" stroke-width="2.4" stroke-linecap="round"/>`;
    } else if (!sil && c.animal === 'cheetah') {
      extraDecal = `<path d="M36,72 L45,80 L38,88 M84,72 L75,80 L82,88" fill="none" stroke="${c.suit}" stroke-width="2.5" stroke-linecap="round"/>`;
    }

    return `<g>
      <rect x="51" y="56" width="18" height="10" rx="3" fill="${suitFill}" ${S}/>
      <path d="M33,64 L87,64 L83,104 L37,104Z" fill="${suitFill}" ${S}/>
      <path d="M31,64 Q60,58 89,64 L84,96 Q60,104 36,96Z" fill="${bodyFill}" ${S}/>
      <path d="M39,69 L81,69 L77,92 Q60,98 43,92Z" fill="${trimFill}" opacity="${sil ? '.5' : '.22'}"/>
      ${extraDecal}
      <g transform="translate(60 80)">${sil ? '<circle r="10" fill="#E6E0F2" stroke="#8D82A8" stroke-width="2"/>' : partEmblem(c.animal, c)}</g>
      <!-- Belt & Glowing Buckle -->
      <rect x="34" y="96" width="52" height="9" rx="4" fill="${trimFill}" ${S}/>
      <path d="M52,95 L68,95 L65,107 L60,110 L55,107Z" fill="${suitFill}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M55,97 L65,97 L63,104 L60,106 L57,104Z" fill="${accFill}"/>
    </g>`;
  }

  /* ================= 4. ARMS & SHOULDERS ================= */
  function armPoseTransforms(pose) {
    if (pose === 'run1')    return { l: 'rotate(38 33 70)',  r: 'rotate(-42 87 70)' };
    if (pose === 'run2')    return { l: 'rotate(-38 33 70)', r: 'rotate(42 87 70)' };
    if (pose === 'jump')    return { l: 'rotate(55 33 70)',  r: 'rotate(-135 87 70)' };
    if (pose === 'attack')  return { l: 'rotate(45 33 70)',  r: 'rotate(-92 87 70) translate(0 4)' };
    if (pose === 'hit')     return { l: 'rotate(75 33 70)',  r: 'rotate(-70 87 70)' };
    if (pose === 'victory') return { l: 'rotate(142 33 70)', r: 'rotate(-138 87 70)' };
    return { l: 'rotate(12 33 70)', r: 'rotate(-12 87 70)' };
  }

  function partSingleArm(side, c, pose = 'idle', sil = false) {
    const isLeft = side === 'left'; // viewer's left = character's right arm (rarm)
    const S = sil
      ? `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`
      : `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const tr = armPoseTransforms(pose)[isLeft ? 'l' : 'r'];
    const sx = isLeft ? 28 : 92;
    const ax = isLeft ? 19 : 86;
    const gx = isLeft ? 24 : 96;
    const armFill = sil ? '#DCD6EA' : c.suit;
    const padFill = sil ? '#CFC7E2' : c.armor;
    const trimFill = sil ? '#E6E0F2' : c.trim;
    const gloveFill = sil ? '#DCD6EA' : c.glove;

    let shoulder = `<ellipse cx="${sx}" cy="68" rx="12" ry="9" fill="${padFill}" ${S}/>`;
    if (!sil && c.animal === 'eagle') {
      shoulder = isLeft
        ? `<path d="M36,64 L12,56 L18,74 L35,74Z" fill="${c.trim}" ${S}/>`
        : `<path d="M84,64 L108,56 L102,74 L85,74Z" fill="${c.trim}" ${S}/>`;
    } else if (!sil && (c.animal === 'lion' || c.animal === 'tiger')) {
      shoulder = `<ellipse cx="${sx}" cy="68" rx="13" ry="9.5" fill="${c.trim}" ${S}/><circle cx="${sx}" cy="68" r="4" fill="${c.armor}"/>`;
    }

    let claws = '';
    if (!sil && c.animal === 'lion') {
      claws = `<path d="M${gx - 5},107 L${gx - 8},114 M${gx},108 L${gx},116 M${gx + 5},107 L${gx + 8},114" stroke="${c.trim}" stroke-width="2.6" stroke-linecap="round"/>`;
    } else if (!sil && c.animal === 'tiger') {
      claws = `<path d="M${ax + 2},86 L${ax + 12},88 M${ax + 2},92 L${ax + 12},94" stroke="${c.trim}" stroke-width="2.2" stroke-linecap="round"/>`;
    }

    return `<g transform="${tr}">
      <rect x="${ax}" y="68" width="14" height="30" rx="7" fill="${armFill}" ${S}/>
      <rect x="${ax - 1}" y="82" width="16" height="14" rx="5" fill="${padFill}" ${S}/>
      <rect x="${ax - 1}" y="91" width="16" height="4" rx="2" fill="${trimFill}"/>
      <circle cx="${gx}" cy="101" r="8.5" fill="${gloveFill}" ${S}/>
      ${claws}
      ${shoulder}
    </g>`;
  }

  /* ================= 5. LEGS & BOOTS ================= */
  function legPoseTransforms(pose) {
    if (pose === 'run1')    return { l: 'rotate(34 48 104)',  r: 'rotate(-36 72 104)' };
    if (pose === 'run2')    return { l: 'rotate(-34 48 104)', r: 'rotate(36 72 104)' };
    if (pose === 'jump')    return { l: 'rotate(24 48 104) translate(0 -5)', r: 'rotate(-28 72 104) translate(0 -8)' };
    if (pose === 'attack')  return { l: 'rotate(28 48 104)',  r: 'rotate(-22 72 104)' };
    if (pose === 'hit')     return { l: 'rotate(-16 48 104)', r: 'rotate(18 72 104)' };
    if (pose === 'victory') return { l: 'rotate(10 48 104)',  r: 'rotate(-10 72 104)' };
    return { l: '', r: '' };
  }

  function partLegs(c, pose = 'idle', sil = false) {
    const S = sil
      ? `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`
      : `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const tr = legPoseTransforms(pose);
    const suitFill = sil ? '#CFC7E2' : c.suit;
    const bootFill = sil ? '#DCD6EA' : c.boot;
    const trimFill = sil ? '#E6E0F2' : c.bootTrim;

    const leg = (x, fx, isLeft) => {
      let extra = '';
      if (!sil && c.animal === 'eagle') {
        const wx = isLeft ? x - 6 : x + 18;
        extra = `<path d="M${wx},124 L${wx + (isLeft ? -8 : 8)},116 L${wx + (isLeft ? -3 : 3)},128Z" fill="${c.trim}" stroke="${INK}" stroke-width="1.8"/>`;
      } else if (!sil && c.animal === 'rabbit') {
        extra = `<rect x="${fx - 1}" y="131" width="24" height="5" rx="2.5" fill="${c.accent}" stroke="${INK}" stroke-width="1.6"/>`;
      }
      return `
        <rect x="${x}" y="102" width="15" height="24" rx="5" fill="${suitFill}" ${S}/>
        <rect x="${x - 1}" y="114" width="17" height="14" rx="5" fill="${bootFill}" ${S}/>
        <rect x="${x + 1}" y="114" width="13" height="4.5" rx="2" fill="${trimFill}"/>
        <rect x="${fx}" y="124" width="22" height="12" rx="6" fill="${bootFill}" ${S}/>
        ${extra}`;
    };

    return `<g>
      <g transform="${tr.l}">${leg(41, 36, true)}</g>
      <g transform="${tr.r}">${leg(64, 62, false)}</g>
    </g>`;
  }

  /* ================= 6. WINGS / AURA BACK LAYER ================= */
  function partWings(c, pose = 'idle', sil = false) {
    const S = sil
      ? `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`
      : `stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"`;
    const fill = sil ? '#CFC7E2' : c.trim;
    if (c.animal === 'tiger') {
      const w = `<path d="M34,76 C12,64 -2,46 2,26 C12,35 22,38 30,42 C20,46 15,52 17,58 C24,57 30,60 33,65Z" fill="${fill}" ${S}/>`;
      return w + `<g transform="translate(120 0) scale(-1 1)">${w}</g>`;
    }
    if (c.animal === 'lion') {
      const f = `<path d="M34,74 L8,44 L16,80 L4,84 L28,92Z" fill="${fill}" ${S}/>`;
      return f + `<g transform="translate(120 0) scale(-1 1)">${f}</g>`;
    }
    if (c.animal === 'eagle' && (pose === 'jump' || pose === 'attack' || pose === 'victory')) {
      const ew = `<path d="M34,74 L4,46 L14,68 L6,76 L28,84Z" fill="#FF8A1F" stroke="${INK}" stroke-width="2.5"/>`;
      return ew + `<g transform="translate(120 0) scale(-1 1)">${ew}</g>`;
    }
    return '';
  }

  /* ================= COMPOSED RANGER SVGs ================= */
  function buildRangerSVG(formKey, o = {}) {
    const pose = o.pose || 'idle';
    const key = `${formKey}_${pose}_${o.w || ''}`;
    if (_svgCache[key]) return _svgCache[key];
    const c = FORMS[formKey] || FORMS.blue;
    const W = o.w ? ` width="${o.w}" height="${Math.round(o.w * 154 / 120)}"` : '';
    const lean = pose === 'attack' ? 'rotate(8 60 88)' : (pose === 'hit' ? 'rotate(-10 60 88)' : '');
    let fxOverlay = '';
    if (pose === 'attack') {
      fxOverlay = `<path d="M98,66 L118,62 L106,72 L120,76 L98,78Z" fill="${c.accent}" stroke="${INK}" stroke-width="1.5" opacity=".9"/>`;
    } else if (pose === 'victory') {
      fxOverlay = `
        <path d="${starPath(14, 24, 7, 3)}" fill="${c.accent}" stroke="${INK}" stroke-width="1.2"/>
        <path d="${starPath(106, 20, 8, 3.5)}" fill="#FFE14D" stroke="${INK}" stroke-width="1.2"/>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -14 120 156"${W}>
      <g transform="${lean}">
        ${partWings(c, pose, false)}
        ${partLegs(c, pose, false)}
        ${partSingleArm('left', c, pose, false)}
        ${partSingleArm('right', c, pose, false)}
        ${partChestArmor(c, false)}
        ${partHelmet(c, pose, false)}
        ${fxOverlay}
      </g>
    </svg>`;
    _svgCache[key] = svg;
    return svg;
  }

  function heroSVG(id, o = {}) {
    return buildRangerSVG(resolveFormKey(id, 'basic'), o);
  }

  function robotSVG(hid, sid, o = {}) {
    return buildRangerSVG(resolveFormKey(hid, sid), o);
  }

  function activeHeroSVG(hid, sid, o = {}) {
    return buildRangerSVG(resolveFormKey(hid, sid), o);
  }

  function heroFaceSVG(id, sid = 'basic') {
    const fk = resolveFormKey(id, sid);
    const key = 'face_' + fk;
    if (_svgCache[key]) return _svgCache[key];
    const c = FORMS[fk];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="8 -14 104 94">${partHelmet(c, 'idle', false)}</svg>`;
    _svgCache[key] = svg;
    return svg;
  }

  /* ================= 5-PART MODULAR ASSEMBLY & COMBINE SVG ================= */
  function robotAssemblySVG(hid, sid, unlocked, o = {}) {
    const fk = resolveFormKey(hid, sid);
    const c = FORMS[fk];
    const set = unlocked === 'all' ? new Set(SKIN_PARTS.map(p => p.id)) : new Set(unlocked || []);
    const has = id => set.has(id);
    const cls = id => o.combine ? ` class="c-part-${id}"` : '';
    const hasFinal = has('final');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -14 120 156">
      <g${cls('wings')} opacity="${hasFinal ? '1' : '.52'}">${partWings(c, 'idle', !hasFinal)}</g>
      <g${cls('legs')} opacity="${hasFinal ? '1' : '.52'}">${partLegs(c, 'idle', !hasFinal)}</g>
      <g${cls('rarm')} opacity="${has('rarm') ? '1' : '.52'}">${partSingleArm('left', c, 'idle', !has('rarm'))}</g>
      <g${cls('larm')} opacity="${has('larm') ? '1' : '.52'}">${partSingleArm('right', c, 'idle', !has('larm'))}</g>
      <g${cls('body')} opacity="${has('body') ? '1' : '.52'}">${partChestArmor(c, !has('body'))}</g>
      <g${cls('head')} opacity="${has('head') ? '1' : '.52'}">${partHelmet(c, 'idle', !has('head'))}</g>
    </svg>`;
  }

  /* ================= CHARACTER / SKIN VFX PALETTES ================= */
  function skinFX(hid, sid) {
    const fk = resolveFormKey(hid, sid);
    if (fk === 'gb') return { type: 'lion', c1: '#F5C433', c2: '#12131A', glow: 'rgba(245,196,51,' };
    if (fk === 'wg') return { type: 'tiger', c1: '#FFFFFF', c2: '#F5C433', glow: 'rgba(255,244,180,' };
    if (fk === 'red') return { type: 'eagle', c1: '#FF6B3D', c2: '#FFE14D', glow: 'rgba(255,107,61,' };
    if (fk === 'pink') return { type: 'rabbit', c1: '#FF7EC3', c2: '#6FF0CF', glow: 'rgba(255,126,195,' };
    if (fk === 'yellow') return { type: 'cheetah', c1: '#FFD23F', c2: '#FFF6A8', glow: 'rgba(255,210,63,' };
    return { type: 'wolf', c1: '#5CEBFF', c2: '#2575FC', glow: 'rgba(92,235,255,' };
  }

  /* ================= VILLAIN, ITEMS & WORLD ART ================= */
  function villainSVG(mood = 'n', o = {}) {
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const W = o.w ? ` width="${o.w}" height="${o.w}"` : '';
    let eyes, mouth;
    if (mood === 'n') {
      eyes = `<circle cx="40" cy="43" r="6.5" fill="#FF5A7A"/><circle cx="60" cy="43" r="6.5" fill="#FF5A7A"/><circle cx="42" cy="41" r="2.2" fill="#fff"/><circle cx="62" cy="41" r="2.2" fill="#fff"/><path d="M31,32 L46,37 M69,32 L54,37" stroke="#FF5A7A" stroke-width="3.5" stroke-linecap="round"/>`;
      mouth = `<path d="M41,52 L45,55.5 L49,52 L53,55.5 L57,52 L59,54" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    } else if (mood === 'h') {
      eyes = `<path d="M34,38 L44,43 L34,48 M66,38 L56,43 L66,48" fill="none" stroke="#FFE14D" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      mouth = `<ellipse cx="50" cy="53" rx="5" ry="3.8" fill="#fff"/>`;
    } else {
      eyes = `<path d="M34,37 L45,48 M45,37 L34,48 M55,37 L66,48 M66,37 L55,48" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>`;
      mouth = `<path d="M43,55 Q50,50 57,55" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>`;
    }
    const horns = o.boss ? `<path d="M26,28 L16,6 L38,20Z" fill="#FFD23F" ${S}/><path d="M74,28 L84,6 L62,20Z" fill="#FFD23F" ${S}/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${W}>${horns}
<line x1="50" y1="20" x2="50" y2="9" stroke="${INK}" stroke-width="3"/><circle cx="50" cy="8" r="5.5" fill="#FF5A5A" ${S}/>
<circle cx="12" cy="54" r="8" fill="#B58CFF" ${S}/><circle cx="88" cy="54" r="8" fill="#B58CFF" ${S}/>
<rect x="24" y="70" width="52" height="13" rx="6" fill="#6B45C9" ${S}/>
<circle cx="35" cy="88" r="8" fill="#5A5A66" ${S}/><circle cx="35" cy="88" r="3" fill="#D0D0D8"/><circle cx="65" cy="88" r="8" fill="#5A5A66" ${S}/><circle cx="65" cy="88" r="3" fill="#D0D0D8"/>
<rect x="18" y="18" width="64" height="56" rx="22" fill="#9B6BFF" ${S}/>
<rect x="26" y="28" width="48" height="32" rx="12" fill="#3A2A66" stroke="${INK}" stroke-width="2"/>
${eyes}${mouth}<circle cx="31" cy="66" r="2.6" fill="#FFE14D"/><circle cx="69" cy="66" r="2.6" fill="#6FF0CF"/>
<path d="M24,26 Q30,21 38,21" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".6"/></svg>`;
  }

  function boxSVG() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="180" height="180">
<rect x="3" y="3" width="54" height="54" rx="9" fill="#F2A65A" stroke="${INK}" stroke-width="3.5"/>
<rect x="9" y="9" width="42" height="42" rx="5" fill="none" stroke="#C97A35" stroke-width="3"/>
<path d="M12,12 L48,48 M48,12 L12,48" stroke="#C97A35" stroke-width="4" stroke-linecap="round"/>
<circle cx="30" cy="30" r="10" fill="#FFE14D" stroke="${INK}" stroke-width="2.5"/><rect x="28" y="23" width="4" height="9" rx="2" fill="${INK}"/><circle cx="30" cy="36" r="2.2" fill="${INK}"/>
<path d="M8,8 Q14,5 22,6" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round" opacity=".7"/></svg>`;
  }

  function heartSVG(on) {
    return `<svg viewBox="0 0 24 22" class="${on ? '' : 'off'}"><path d="M12,21 C4,15 1,11 1,6.5 C1,3 3.5,1 6.5,1 C9,1 11,2.5 12,4.5 C13,2.5 15,1 17.5,1 C20.5,1 23,3 23,6.5 C23,11 20,15 12,21Z" fill="${on ? '#FF4F7B' : '#D6D0E3'}" stroke="${INK}" stroke-width="2"/>${on ? '<ellipse cx="7" cy="6" rx="2.5" ry="1.6" fill="#fff" opacity=".8"/>' : ''}</svg>`;
  }

  function mathIconSVG() {
    return `<svg viewBox="0 0 120 120" style="text-shadow:none">
<rect x="12" y="14" width="96" height="92" rx="22" fill="#FFFDF4" stroke="${INK}" stroke-width="4.5"/>
<rect x="22" y="24" width="34" height="32" rx="9" fill="#FFE14D" stroke="${INK}" stroke-width="3"/>
<path d="M39,32 V48 M31,40 H47" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
<rect x="64" y="24" width="34" height="32" rx="9" fill="#FF8CC6" stroke="${INK}" stroke-width="3"/>
<path d="M73,40 H89" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
<rect x="22" y="64" width="76" height="30" rx="10" fill="#6FF0CF" stroke="${INK}" stroke-width="3"/>
<text x="60" y="80" font-size="17" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${INK}" font-family="Jua,sans-serif" style="text-shadow:none">1 + 2 = 3</text>
<path d="${starPath(104, 16, 11, 4.8)}" fill="#FFE14D" stroke="${INK}" stroke-width="2.5"/>
</svg>`;
  }

  function genCity(seed, count, minH, maxH, minW, maxW) {
    let r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const arr = [];
    let x = 0;
    for (let i = 0; i < count; i++) {
      const w = minW + rnd() * (maxW - minW);
      const h = minH + rnd() * (maxH - minH);
      arr.push({ x, w, h, roof: Math.floor(rnd() * 4), wc: rnd() });
      x += w + 4 + rnd() * 16;
    }
    return { arr, len: x };
  }

  const CITY_FAR = genCity(7, 24, 70, 180, 40, 80);
  const CITY_NEAR = genCity(13, 20, 50, 130, 46, 90);

  function citySVGMain() {
    const W = 1200;
    const H = 300;
    let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">`;
    const layer = (L, col, win, base, sc) => {
      for (let k = 0; k * L.len * sc < W + 200; k++) {
        for (const b of L.arr) {
          const x = k * L.len * sc + b.x * sc;
          const w = b.w * sc;
          const h = b.h * sc * 1.15;
          const y = base - h;
          s += `<rect x="${f2(x)}" y="${f2(y)}" width="${f2(w)}" height="${f2(h + 40)}" rx="8" fill="${col}"/>`;
          if (b.roof === 1) s += `<circle cx="${f2(x + w / 2)}" cy="${f2(y)}" r="${f2(w * .3)}" fill="${col}"/>`;
          if (b.roof === 2) s += `<rect x="${f2(x + w / 2 - 2)}" y="${f2(y - 22)}" width="4" height="22" fill="${col}"/><circle cx="${f2(x + w / 2)}" cy="${f2(y - 24)}" r="5" fill="#FF8C8C"/>`;
          if (win) {
            for (let wy = y + 14; wy < base - 14; wy += 22) {
              for (let wx = x + 9; wx < x + w - 16; wx += 18) {
                s += `<rect x="${f2(wx)}" y="${f2(wy)}" width="9" height="11" rx="3" fill="${win}"/>`;
              }
            }
          }
        }
      }
    };
    layer(CITY_FAR, '#B9D6F5', null, 262, 1.3);
    layer(CITY_NEAR, '#8AB1E6', '#FFF3A8', 272, 1.15);
    s += `<rect x="0" y="262" width="${W}" height="40" fill="#7BD859"/><rect x="0" y="262" width="${W}" height="6" fill="#9BE878"/></svg>`;
    return s;
  }

  function cloudSVG() {
    return `<svg viewBox="0 0 120 60"><g fill="#fff"><circle cx="35" cy="38" r="20"/><circle cx="60" cy="28" r="26"/><circle cx="88" cy="38" r="18"/><rect x="30" y="38" width="62" height="20" rx="10"/></g></svg>`;
  }

  function sunSVG() {
    let rays = '';
    for (let i = 0; i < 12; i++) {
      rays += `<path d="M47,8 L50,-6 L53,8Z" fill="#FFE47A" transform="rotate(${i * 30} 50 50)"/>`;
    }
    return `<svg viewBox="-10 -10 120 120">${rays}<circle cx="50" cy="50" r="34" fill="#FFE14D" stroke="#FFB300" stroke-width="4"/><circle cx="40" cy="47" r="3.5" fill="${INK}"/><circle cx="60" cy="47" r="3.5" fill="${INK}"/><path d="M41,58 Q50,66 59,58" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/><ellipse cx="33" cy="56" rx="4" ry="2.5" fill="#FF9E7A"/><ellipse cx="67" cy="56" rx="4" ry="2.5" fill="#FF9E7A"/></svg>`;
  }

  function img(key, fn) {
    if (!IMGC[key]) {
      const i = new Image();
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(fn());
      IMGC[key] = i;
    }
    return IMGC[key];
  }

  const ready = i => i && i.complete && i.naturalWidth > 0;

  HR.art = {
    FORMS, partHelmet, partChestArmor, partSingleArm, partLegs, partWings, partEmblem,
    spriteUrl, partUrl, vfxUrl, uiUrl, titleLogoUrl, preloadAsset, preloadCharacter, preloadPriority, preloadAll,
    getAssetImg, getSpriteImg, getVfxImg, _onImgError,
    activeHeroHTML, profileHTML, hudHTML, cardHTML, titleLogoHTML, partIconHTML,
    heroSVG, heroFaceSVG, activeHeroSVG, robotSVG, robotAssemblySVG,
    villainSVG, boxSVG, heartSVG, mathIconSVG, citySVGMain, cloudSVG, sunSVG,
    skinFX, CITY_FAR, CITY_NEAR, IMGC, img, ready
  };
})(window.HR = window.HR || {});
