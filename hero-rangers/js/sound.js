(function (HR) {
  'use strict';

  const SOUND_KEY = 'hr2_sound';
  let AC = null;
  let soundOn = true;
  try {
    soundOn = localStorage.getItem(SOUND_KEY) !== '0';
  } catch (_) {}

  function ac() {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
    } catch (_) {}
    return AC;
  }

  function tone(freq, dur, o = {}) {
    if (!soundOn) return;
    const a = ac();
    if (!a) return;
    const t0 = a.currentTime + (o.delay || 0);
    const os = a.createOscillator();
    const g = a.createGain();
    os.type = o.type || 'square';
    os.frequency.setValueAtTime(freq, t0);
    if (o.slide) os.frequency.exponentialRampToValueAtTime(o.slide, t0 + dur);
    const v = o.vol || 0.1;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    os.connect(g);
    g.connect(a.destination);
    os.start(t0);
    os.stop(t0 + dur + 0.05);
  }

  function noise(dur, o = {}) {
    if (!soundOn) return;
    const a = ac();
    if (!a) return;
    const t0 = a.currentTime + (o.delay || 0);
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource();
    src.buffer = buf;
    const fl = a.createBiquadFilter();
    fl.type = 'lowpass';
    fl.frequency.value = o.freq || 800;
    const g = a.createGain();
    g.gain.value = o.vol || 0.15;
    src.connect(fl);
    fl.connect(g);
    g.connect(a.destination);
    src.start(t0);
  }

  const MN = m => 440 * Math.pow(2, (m - 69) / 12);

  const sfx = {
    click() { tone(660, .06, { type: 'triangle', vol: .12 }); },
    jump() { tone(420, .16, { slide: 840, vol: .07 }); },
    jump2() { tone(620, .18, { slide: 1300, vol: .07 }); tone(900, .1, { delay: .05, type: 'triangle', vol: .05 }); },
    coin() { tone(988, .07, { vol: .07 }); tone(1319, .22, { delay: .07, vol: .07 }); },
    ding() { tone(784, .18, { type: 'triangle', vol: .14 }); tone(1568, .24, { delay: .03, type: 'sine', vol: .08 }); },
    part() { [64, 67, 72, 76, 79].forEach((m, i) => tone(MN(m), .2, { delay: i * .07, type: 'triangle', vol: .11 })); },
    hit() { tone(300, .35, { type: 'sawtooth', slide: 80, vol: .09 }); noise(.2, { freq: 500, vol: .15 }); },
    boom() { noise(.35, { freq: 1000, vol: .28 }); tone(180, .3, { slide: 50, vol: .09 }); },
    transform() {
      [60, 64, 67, 72, 76, 79, 84, 88].forEach((m, i) => tone(MN(m), .14, { delay: i * .06, vol: .07 }));
      tone(MN(96), .6, { delay: .5, type: 'triangle', vol: .12 });
      noise(.5, { delay: .45, freq: 3000, vol: .08 });
    },
    match() { [72, 76, 79, 84].forEach((m, i) => tone(MN(m), .25, { delay: i * .06, type: 'triangle', vol: .11 })); },
    miss() { tone(392, .15, { type: 'triangle', vol: .09 }); tone(330, .22, { delay: .13, type: 'triangle', vol: .09 }); },
    zap() { tone(1400, .22, { type: 'sawtooth', slide: 200, vol: .05 }); noise(.15, { freq: 3500, vol: .07 }); },
    whoosh() { noise(.4, { freq: 1600, vol: .12 }); tone(300, .3, { type: 'triangle', slide: 900, vol: .05 }); },
    win() { [[72, 0], [76, .12], [79, .24], [84, .36], [79, .52], [84, .64]].forEach(([m, d]) => tone(MN(m), .2, { delay: d, vol: .07 })); },
    fanfare() {
      [[67, 0, .12], [67, .14, .12], [67, .28, .12], [72, .42, .45], [69, .9, .14], [72, 1.05, .14], [76, 1.2, .14], [79, 1.35, .8]].forEach(([m, d, l]) => {
        tone(MN(m), l, { delay: d, vol: .08 });
        tone(MN(m - 12), l, { delay: d, type: 'triangle', vol: .08 });
      });
      noise(.6, { delay: 1.35, freq: 5000, vol: .05 });
    },
    over() { [67, 64, 60].forEach((m, i) => tone(MN(m), .25, { delay: i * .18, type: 'triangle', vol: .1 })); }
  };

  function updSoundBtns() {
    document.querySelectorAll('.sndBtn').forEach(b => {
      b.textContent = soundOn ? '🔊' : '🔇';
    });
  }

  function initSoundBtns() {
    updSoundBtns();
    document.querySelectorAll('.sndBtn').forEach(b => {
      b.addEventListener('click', () => {
        soundOn = !soundOn;
        try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (_) {}
        updSoundBtns();
        ac();
        sfx.click();
      });
    });
  }

  HR.ac = ac;
  HR.sfx = sfx;
  HR.initSoundBtns = initSoundBtns;
})(window.HR = window.HR || {});
