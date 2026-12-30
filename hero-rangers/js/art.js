(function (HR) {
  'use strict';

  const { INK, HEROES, SKIN_PARTS, f2 } = HR;
  let UID = 0;
  const _heroCache = {};
  const IMGC = {};

  function starPath(cx, cy, R, r, n = 5) {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + i * Math.PI / n;
      const q = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + f2(cx + Math.cos(a) * q) + ',' + f2(cy + Math.sin(a) * q);
    }
    return d + 'Z';
  }

  function emblem(type) {
    const O = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"`;
    if (type === 'bolt') return `<path d="M2,-9 L-6,1.5 L-0.5,1.5 L-3,9.5 L6.5,-2 L1,-2 L4,-9Z" fill="#FFE14D" ${O}/>`;
    if (type === 'flame') return `<path d="M0,-10 C5,-5 8,-1 7,4 C6,9 -6,9 -7,4 C-8,0 -4,-2 -3,-6 C-2,-3 -1,-3 0,-10Z" fill="#FF8A1F" ${O}/><path d="${starPath(0, 3, 4.6, 2)}" fill="#FFE14D" stroke="${INK}" stroke-width="1"/>`;
    if (type === 'heart') return `<path d="M-4,-2 C-10,-8 -15,-5 -14,-1 C-12,-1 -11,0 -10,2 C-9,2 -7,2 -5,3Z" fill="#fff" ${O}/><path d="M4,-2 C10,-8 15,-5 14,-1 C12,-1 11,0 10,2 C9,2 7,2 5,3Z" fill="#fff" ${O}/><path d="M0,8 C-9,1 -8,-7 -3.5,-7 C-1.5,-7 0,-5 0,-4 C0,-5 1.5,-7 3.5,-7 C8,-7 9,1 0,8Z" fill="#FF3D7F" ${O}/>`;
    if (type === 'shield') return `<path d="M0,-9.5 L8.5,-6 C8.5,3 5,7.5 0,10 C-5,7.5 -8.5,3 -8.5,-6Z" fill="#7CCBFF" ${O}/><path d="${starPath(0, 0, 4.6, 2)}" fill="#fff"/>`;
    return `<path d="${starPath(0, 0, 10, 4.5)}" fill="#FFE14D" ${O}/>`;
  }

  function heroHead(h, o = {}) {
    const M = o.main || h.main;
    const V = o.visor || h.visor;
    const IN = o.inner || h.inner;
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    let ears = '';
    if (h.ear === 'pointy') ears = `<path d="M24,30 L20,0 L44,18Z" fill="${M}" ${S}/><path d="M76,30 L80,0 L56,18Z" fill="${M}" ${S}/><path d="M27,24 L25,9 L37,18Z" fill="${IN}"/><path d="M73,24 L75,9 L63,18Z" fill="${IN}"/>`;
    else if (h.ear === 'sleek') ears = `<path d="M27,28 L5,1 L43,16Z" fill="${M}" ${S}/><path d="M73,28 L95,1 L57,16Z" fill="${M}" ${S}/><path d="M28,22 L15,8 L37,17Z" fill="${IN}"/><path d="M72,22 L85,8 L63,17Z" fill="${IN}"/>`;
    else if (h.ear === 'long') ears = `<ellipse cx="36" cy="6" rx="8.5" ry="22" transform="rotate(-12 36 6)" fill="${M}" ${S}/><ellipse cx="64" cy="6" rx="8.5" ry="22" transform="rotate(12 64 6)" fill="${M}" ${S}/><ellipse cx="36" cy="6" rx="4" ry="15" transform="rotate(-12 36 6)" fill="${IN}"/><ellipse cx="64" cy="6" rx="4" ry="15" transform="rotate(12 64 6)" fill="${IN}"/>`;
    else ears = `<circle cx="24" cy="19" r="12" fill="${M}" ${S}/><circle cx="76" cy="19" r="12" fill="${M}" ${S}/><circle cx="24" cy="19" r="6" fill="${IN}"/><circle cx="76" cy="19" r="6" fill="${IN}"/>`;

    return ears + `<circle cx="50" cy="44" r="30" fill="${M}" ${S}/>
<ellipse cx="50" cy="54" rx="23" ry="18" fill="${h.fur}" stroke="${INK}" stroke-width="1.5" stroke-opacity=".35"/>
<rect x="23" y="22" width="54" height="12" rx="6" fill="${V}" ${S}/><rect x="29" y="24.5" width="14" height="3" rx="1.5" fill="#fff" opacity=".85"/>
<ellipse cx="39.5" cy="51" rx="5.6" ry="7" fill="${INK}"/><circle cx="41.5" cy="48" r="2.4" fill="#fff"/><circle cx="38" cy="54.5" r="1.1" fill="#fff"/>
<ellipse cx="60.5" cy="51" rx="5.6" ry="7" fill="${INK}"/><circle cx="62.5" cy="48" r="2.4" fill="#fff"/><circle cx="59" cy="54.5" r="1.1" fill="#fff"/>
<ellipse cx="31.5" cy="59" rx="4.2" ry="2.6" fill="#FF8FAE" opacity=".75"/><ellipse cx="68.5" cy="59" rx="4.2" ry="2.6" fill="#FF8FAE" opacity=".75"/>
<ellipse cx="50" cy="57.5" rx="2.3" ry="1.6" fill="${INK}"/>
<path d="M44.5,61 Q50,69 55.5,61Z" fill="#FF6B8A" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
  }

  function heroSVG(id, o = {}) {
    const key = id + (o.w || '');
    if (_heroCache[key]) return _heroCache[key];
    const h = HEROES[id];
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const W = o.w ? ` width="${o.w}" height="${Math.round(o.w * 1.34)}"` : '';
    const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -14 100 134"${W}>
<rect x="35" y="97" width="13" height="16" rx="5" fill="${h.dark}" ${S}/><rect x="52" y="97" width="13" height="16" rx="5" fill="${h.dark}" ${S}/>
<rect x="32" y="107" width="17" height="9" rx="4.5" fill="#fff" ${S}/><rect x="51" y="107" width="17" height="9" rx="4.5" fill="#fff" ${S}/>
<ellipse cx="26" cy="85" rx="7" ry="11" transform="rotate(25 26 85)" fill="${h.main}" ${S}/><ellipse cx="74" cy="85" rx="7" ry="11" transform="rotate(-25 74 85)" fill="${h.main}" ${S}/>
<circle cx="22" cy="94" r="5.5" fill="#fff" ${S}/><circle cx="78" cy="94" r="5.5" fill="#fff" ${S}/>
<rect x="29" y="68" width="42" height="36" rx="15" fill="${h.main}" ${S}/>
<rect x="30.5" y="94" width="39" height="6" rx="3" fill="${h.belt}" stroke="${INK}" stroke-width="2"/><rect x="45" y="93" width="10" height="8" rx="2" fill="#FFF3B0" stroke="${INK}" stroke-width="2"/>
${h.shoulder ? `<ellipse cx="32" cy="73" rx="10" ry="6.5" fill="${h.shoulder}" ${S}/><ellipse cx="68" cy="73" rx="10" ry="6.5" fill="${h.shoulder}" ${S}/>` : ''}
<g transform="translate(50 84.5)"><circle r="9.5" fill="#fff" stroke="${INK}" stroke-width="2"/><g transform="scale(.85)">${emblem(h.emblem)}</g></g>
${heroHead(h)}
</svg>`;
    _heroCache[key] = s;
    return s;
  }

  function heroFaceSVG(id) {
    const h = HEROES[id] || HEROES.blue;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 -14 92 92">${heroHead(h)}</svg>`;
  }

  function activeHeroSVG(hid, sid, o = {}) {
    if (sid && sid !== 'basic') return robotSVG(hid, sid, o);
    return heroSVG(hid, o);
  }

  function skinColors(hid, sid) {
    const h = HEROES[hid];
    const u = 'g' + (UID++);
    const gold = `<linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6B0"/><stop offset=".45" stop-color="#FFD23F"/><stop offset="1" stop-color="#D99A00"/></linearGradient>`;
    if (sid === 'gb') return { defs: gold, body: '#2B2B33', dark: '#141418', acc: `url(#${u}a)`, accFlat: '#FFD23F', visor: '#FFD23F', plate: '#18181E', emb: '#33333D', light: '#FFE14D', wings: 'fin' };
    if (sid === 'wg') return { defs: gold + `<linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#F6F2EA"/><stop offset="1" stop-color="#DED6C4"/></linearGradient>`, body: `url(#${u}b)`, dark: '#CFC4AC', acc: `url(#${u}a)`, accFlat: '#FFD23F', visor: '#FFD23F', plate: '#FFFFFF', emb: '#FFFDF6', light: '#FFD23F', wings: 'gold' };
    return { defs: `<linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#AEBBCB"/></linearGradient>`, body: h.main, dark: h.dark, acc: `url(#${u}a)`, accFlat: '#DDE5EE', visor: h.visor, plate: h.light, emb: '#FFFFFF', light: '#FFFFFF', wings: 'fin' };
  }

  function skinFX(hid, sid) {
    if (sid === 'gb') return { c1: '#FFD23F', c2: '#2B2B33', glow: 'rgba(255,210,63,' };
    if (sid === 'wg') return { c1: '#FFFFFF', c2: '#FFD23F', glow: 'rgba(255,240,170,' };
    const m = HEROES[hid].main;
    const r = parseInt(m.slice(1, 3), 16);
    const g = parseInt(m.slice(3, 5), 16);
    const b = parseInt(m.slice(5, 7), 16);
    return { c1: m, c2: '#FFFFFF', glow: `rgba(${r},${g},${b},` };
  }

  function robotSVG(hid, sid, o = {}) {
    const h = HEROES[hid];
    const s = skinColors(hid, sid);
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const W = o.w ? ` width="${o.w}" height="${Math.round(o.w * 152 / 120)}"` : '';
    let back = '';
    if (s.wings === 'gold') {
      const wing = `<path d="M36,74 C14,62 0,44 3,24 C13,33 22,36 31,40 C20,43 15,49 16,55 C24,54 30,57 34,62 C27,64 26,68 27,71Z" fill="${s.acc}" ${S}/><path d="M29,45 C21,47 13,42 8,34 M30,57 C23,59 18,57 14,53" fill="none" stroke="${INK}" stroke-width="2" opacity=".45"/>`;
      back = wing + `<g transform="translate(120 0) scale(-1 1)">${wing}</g>`;
    } else {
      const fin = `<path d="M34,70 L12,44 L19,80Z" fill="${s.acc}" ${S}/>`;
      back = fin + `<g transform="translate(120 0) scale(-1 1)">${fin}</g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -12 120 152"${W}><defs>${s.defs}</defs>${back}
<rect x="40" y="104" width="16" height="22" rx="5" fill="${s.dark}" ${S}/><rect x="64" y="104" width="16" height="22" rx="5" fill="${s.dark}" ${S}/>
<rect x="33" y="121" width="27" height="13" rx="6.5" fill="${s.acc}" ${S}/><rect x="60" y="121" width="27" height="13" rx="6.5" fill="${s.acc}" ${S}/>
<rect x="12" y="70" width="17" height="32" rx="8" fill="${s.body}" ${S}/><rect x="91" y="70" width="17" height="32" rx="8" fill="${s.body}" ${S}/>
<circle cx="20.5" cy="105" r="10" fill="${s.acc}" ${S}/><circle cx="99.5" cy="105" r="10" fill="${s.acc}" ${S}/>
<rect x="50" y="52" width="20" height="12" rx="3" fill="${s.dark}" ${S}/>
<rect x="27" y="60" width="66" height="50" rx="16" fill="${s.body}" ${S}/>
<rect x="39" y="67" width="42" height="30" rx="10" fill="${s.plate}" stroke="${INK}" stroke-width="2.5"/>
<g transform="translate(60 82)"><circle r="11.5" fill="${s.emb}" stroke="${s.acc}" stroke-width="3.5"/><circle r="13.3" fill="none" stroke="${INK}" stroke-width="1.5"/>${emblem(h.emblem)}</g>
<rect x="29" y="99" width="62" height="8" rx="4" fill="${s.acc}" stroke="${INK}" stroke-width="2.5"/>
<circle cx="40" cy="103" r="2.2" fill="${s.light}" stroke="${INK}" stroke-width="1"/><circle cx="80" cy="103" r="2.2" fill="${s.light}" stroke="${INK}" stroke-width="1"/>
<circle cx="26" cy="66" r="13" fill="${s.acc}" ${S}/><circle cx="94" cy="66" r="13" fill="${s.acc}" ${S}/>
<path d="${starPath(26, 66, 5, 2.2)}" fill="${s.light}" opacity=".9"/><path d="${starPath(94, 66, 5, 2.2)}" fill="${s.light}" opacity=".9"/>
<g transform="translate(22 2) scale(.76)">${heroHead(h, { main: s.body, visor: s.visor, inner: s.accFlat })}</g>
</svg>`;
  }

  function robotAssemblySVG(hid, sid, unlocked, o = {}) {
    const h = HEROES[hid];
    const s = skinColors(hid, sid);
    const set = unlocked === 'all' ? new Set(SKIN_PARTS.map(p => p.id)) : new Set(unlocked || []);
    const has = id => set.has(id);
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
    const SL = `stroke="#8D82A8" stroke-width="2.5" stroke-dasharray="4 3" stroke-linejoin="round"`;
    const sil = { body: '#DCD6EA', dark: '#C9C1DC', acc: '#CFC7E2', accFlat: '#CFC7E2', visor: '#E9E4F5', plate: '#D2CAE4', emb: '#E6E0F2', light: '#EFEAF8' };
    const partStyle = id => has(id) ? { c: s, st: S, op: '1' } : { c: sil, st: SL, op: '.58' };
    const cls = id => o.combine ? ` class="c-part-${id}"` : '';
    const hasFinal = has('final');
    const pw = partStyle('final');
    const pl = partStyle('final');
    const pr = partStyle('rarm');
    const pa = partStyle('larm');
    const pb = partStyle('body');
    const ph = partStyle('head');

    let wingsBack = '';
    if (s.wings === 'gold') {
      const wing = `<path d="M36,74 C14,62 0,44 3,24 C13,33 22,36 31,40 C20,43 15,49 16,55 C24,54 30,57 34,62 C27,64 26,68 27,71Z" fill="${pw.c.acc}" ${pw.st}/>`;
      wingsBack = wing + `<g transform="translate(120 0) scale(-1 1)">${wing}</g>`;
    } else {
      const fin = `<path d="M34,70 L12,44 L19,80Z" fill="${pw.c.acc}" ${pw.st}/>`;
      wingsBack = fin + `<g transform="translate(120 0) scale(-1 1)">${fin}</g>`;
    }

    const headInner = has('head')
      ? heroHead(h, { main: s.body, visor: s.visor, inner: s.accFlat })
      : `<circle cx="50" cy="44" r="30" fill="${sil.body}" ${SL}/><rect x="23" y="22" width="54" height="12" rx="6" fill="${sil.visor}" ${SL}/><text x="50" y="54" font-size="24" text-anchor="middle" fill="#8D82A8" font-family="Jua,sans-serif">?</text>`;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -12 120 152"><defs>${s.defs}</defs>
<g${cls('wings')} opacity="${pw.op}">${wingsBack}</g>
<g${cls('legs')} opacity="${pl.op}">
  <rect x="40" y="104" width="16" height="22" rx="5" fill="${pl.c.dark}" ${pl.st}/><rect x="64" y="104" width="16" height="22" rx="5" fill="${pl.c.dark}" ${pl.st}/>
  <rect x="33" y="121" width="27" height="13" rx="6.5" fill="${pl.c.acc}" ${pl.st}/><rect x="60" y="121" width="27" height="13" rx="6.5" fill="${pl.c.acc}" ${pl.st}/>
</g>
<g${cls('rarm')} opacity="${pr.op}">
  <rect x="12" y="70" width="17" height="32" rx="8" fill="${pr.c.body}" ${pr.st}/>
  <circle cx="20.5" cy="105" r="10" fill="${pr.c.acc}" ${pr.st}/>
  <circle cx="26" cy="66" r="13" fill="${pr.c.acc}" ${pr.st}/>
  ${has('rarm') ? `<path d="${starPath(26, 66, 5, 2.2)}" fill="${s.light}" opacity=".9"/>` : ''}
</g>
<g${cls('larm')} opacity="${pa.op}">
  <rect x="91" y="70" width="17" height="32" rx="8" fill="${pa.c.body}" ${pa.st}/>
  <circle cx="99.5" cy="105" r="10" fill="${pa.c.acc}" ${pa.st}/>
  <circle cx="94" cy="66" r="13" fill="${pa.c.acc}" ${pa.st}/>
  ${has('larm') ? `<path d="${starPath(94, 66, 5, 2.2)}" fill="${s.light}" opacity=".9"/>` : ''}
</g>
<g${cls('body')} opacity="${pb.op}">
  <rect x="50" y="52" width="20" height="12" rx="3" fill="${pb.c.dark}" ${pb.st}/>
  <rect x="27" y="60" width="66" height="50" rx="16" fill="${pb.c.body}" ${pb.st}/>
  <rect x="39" y="67" width="42" height="30" rx="10" fill="${pb.c.plate}" ${pb.st}/>
  <rect x="29" y="99" width="62" height="8" rx="4" fill="${pb.c.acc}" ${pb.st}/>
  ${has('body') ? `<circle cx="40" cy="103" r="2.2" fill="${s.light}" stroke="${INK}" stroke-width="1"/><circle cx="80" cy="103" r="2.2" fill="${s.light}" stroke="${INK}" stroke-width="1"/>` : ''}
</g>
<g${cls('wings')} opacity="${pw.op}" transform="translate(60 82)">
  <circle r="11.5" fill="${pw.c.emb}" stroke="${pw.c.acc}" stroke-width="3.5"/>
  <circle r="13.3" fill="none" stroke="${hasFinal ? INK : '#8D82A8'}" stroke-width="1.5"/>
  ${hasFinal ? emblem(h.emblem) : ''}
</g>
<g${cls('head')} opacity="${ph.op}" transform="translate(22 2) scale(.76)">${headInner}</g>
</svg>`;
  }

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
    return `<svg viewBox="0 0 120 120">
<rect x="14" y="16" width="92" height="88" rx="22" fill="#FFFDF4" stroke="${INK}" stroke-width="4.5"/>
<rect x="24" y="26" width="32" height="32" rx="9" fill="#FFE14D" stroke="${INK}" stroke-width="3"/>
<text x="40" y="51" font-size="28" text-anchor="middle" fill="${INK}" font-family="Jua,sans-serif">+</text>
<rect x="64" y="26" width="32" height="32" rx="9" fill="#FF8CC6" stroke="${INK}" stroke-width="3"/>
<text x="80" y="50" font-size="28" text-anchor="middle" fill="${INK}" font-family="Jua,sans-serif">-</text>
<rect x="24" y="64" width="72" height="28" rx="10" fill="#6FF0CF" stroke="${INK}" stroke-width="3"/>
<text x="60" y="86" font-size="22" text-anchor="middle" fill="${INK}" font-family="Jua,sans-serif">1 + 2 = 3</text>
<path d="${starPath(102, 18, 12, 5)}" fill="#FFE14D" stroke="${INK}" stroke-width="2.5"/>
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
    heroSVG, heroFaceSVG, activeHeroSVG, robotSVG, robotAssemblySVG, villainSVG, boxSVG,
    heartSVG, mathIconSVG, citySVGMain, cloudSVG, sunSVG,
    skinFX, CITY_FAR, CITY_NEAR, IMGC, img, ready
  };
})(window.HR = window.HR || {});
