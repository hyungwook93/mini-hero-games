(function (HR) {
  'use strict';

  const { $, INK, rand, pick } = HR;
  const fx = $('#fx');
  const fctx = fx ? fx.getContext('2d') : null;
  let fxDpr = 1;

  const FX = { parts: [], projs: [], bolts: [], beams: [], vfxSprites: [], running: false, last: 0, rafId: 0 };

  function clearCanvas() {
    if (!fx || !fctx) return;
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.clearRect(0, 0, fx.width, fx.height);
  }

  function fxResize() {
    if (!fx || !fctx) return;
    fxDpr = Math.min(2, window.devicePixelRatio || 1);
    fx.width = Math.round(innerWidth * fxDpr);
    fx.height = Math.round(innerHeight * fxDpr);
    clearCanvas();
  }

  function fxStart() {
    if (!FX.running) {
      FX.running = true;
      FX.last = performance.now();
      FX.rafId = requestAnimationFrame(fxLoop);
    }
  }

  function fxClear() {
    if (FX.rafId) {
      cancelAnimationFrame(FX.rafId);
      FX.rafId = 0;
    }
    FX.running = false;
    FX.parts.length = 0;
    FX.projs.length = 0;
    FX.bolts.length = 0;
    FX.beams.length = 0;
    FX.vfxSprites.length = 0;
    clearCanvas();
  }

  function drawStar(c, x, y, R, r, rot, fill, stroke) {
    c.save();
    c.translate(x, y);
    c.rotate(rot || 0);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const q = i % 2 ? r : R;
      if (i) c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      else c.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.lineWidth = stroke;
      c.strokeStyle = INK;
      c.lineJoin = 'round';
      c.stroke();
    }
    c.restore();
  }

  function drawHeart(c, x, y, s, fill) {
    c.save();
    c.translate(x, y);
    c.scale(s / 20, s / 20);
    c.beginPath();
    c.moveTo(0, 8);
    c.bezierCurveTo(-10, 0, -9, -9, -4, -9);
    c.bezierCurveTo(-2, -9, 0, -7, 0, -5);
    c.bezierCurveTo(0, -7, 2, -9, 4, -9);
    c.bezierCurveTo(9, -9, 10, 0, 0, 8);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();
  }

  function drawShield(c, x, y, s, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s / 20, s / 20);
    c.beginPath();
    c.moveTo(0, -19);
    c.lineTo(17, -12);
    c.bezierCurveTo(17, 6, 10, 15, 0, 20);
    c.bezierCurveTo(-10, 15, -17, 6, -17, -12);
    c.closePath();
    c.fillStyle = '#7CCBFF';
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = INK;
    c.stroke();
    c.restore();
    drawStar(c, x, y, s * .42, s * .19, rot, '#fff');
  }

  function fxBurst(x, y, n, cols, spd = 300, type = 'spark') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = spd * (.3 + Math.random() * .9);
      FX.parts.push({
        type, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        g: 200, drag: .94, life: .5 + Math.random() * .5, max: 1,
        c: pick(cols), s: 4 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - .5) * 10
      });
    }
    fxStart();
  }

  function confetti(n = 150) {
    const W = innerWidth;
    const H = innerHeight;
    const cols = ['#FF5E7E', '#FFD23F', '#4FB6FF', '#5FE08A', '#B67CFF', '#FF9F43', '#FFFFFF', '#FF8CC6'];
    for (let i = 0; i < n; i++) {
      const side = i % 3;
      let x, y, vx, vy;
      if (side === 0) { x = Math.random() * W; y = -20 - Math.random() * H * .4; vx = (Math.random() - .5) * 80; vy = 60 + Math.random() * 120; }
      else if (side === 1) { x = -10; y = H * .85; vx = 200 + Math.random() * W * .6; vy = -(H * .6 + Math.random() * H * .6); }
      else { x = W + 10; y = H * .85; vx = -(200 + Math.random() * W * .6); vy = -(H * .6 + Math.random() * H * .6); }
      FX.parts.push({
        type: Math.random() < .15 ? 'cstar' : 'conf', x, y, vx, vy,
        g: 520, drag: .985, life: 3.2 + Math.random() * 1.8, max: 5,
        c: cols[i % cols.length], s: 8 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - .5) * 12, ph: Math.random() * 6
      });
    }
    fxStart();
  }

  function addBolt(x0, y0, x1, y1, col = '#FFE14D') {
    FX.bolts.push({ x0, y0, x1, y1, life: .32, max: .32, col });
    fxStart();
  }

  function addBeam(x0, y0, x1, y1, c1, c2, dur = .9, onTick) {
    FX.beams.push({ x0, y0, x1, y1, c1, c2, life: dur, max: dur, onTick, acc: 0 });
    fxStart();
  }

  function addProj(p) {
    FX.projs.push(p);
    fxStart();
  }

  function addVfxSprite(x, y, hid, sid, o = {}) {
    const im = HR.art && HR.art.getVfxImg ? HR.art.getVfxImg(hid, sid) : null;
    if (!im) {
      const s = HR.art && HR.art.skinFX ? HR.art.skinFX(hid, sid) : { c1: '#FFE14D', c2: '#fff' };
      fxBurst(x, y, 10, [s.c1, s.c2, '#fff'], 240, 'star');
      return;
    }
    if (FX.vfxSprites.length >= 3) FX.vfxSprites.shift();
    FX.vfxSprites.push({
      im,
      x,
      y,
      size: o.size || 126,
      life: o.dur || .42,
      max: o.dur || .42,
      rot: o.rot || rand(-.3, .3),
      vr: o.vr || rand(-1.2, 1.2),
      scale0: o.scale0 || .5,
      scale1: o.scale1 || 1.2
    });
    fxStart();
  }

  function fxLoop(now) {
    FX.rafId = 0;
    const dt = Math.min(.05, (now - FX.last) / 1000);
    FX.last = now;
    const c = fctx;
    clearCanvas();
    c.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);

    for (let i = FX.projs.length - 1; i >= 0; i--) {
      const p = FX.projs[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt / p.dur;
      const k = Math.min(1, p.t);
      const x = p.x0 + (p.x1 - p.x0) * k;
      const y = p.y0 + (p.y1 - p.y0) * k + Math.sin(k * Math.PI) * (p.arc || 0) + Math.sin(k * Math.PI * 3) * (p.wave || 0) * (1 - k);
      p.spin = (p.spin || 0) + dt * 10;

      if (p.type === 'fire') {
        FX.parts.push({ type: 'spark', x, y, vx: rand(-40, 40), vy: rand(-40, 40), g: -60, drag: .95, life: .35, max: .35, c: pick(['#FFD23F', '#FF8A1F', '#FF5252']), s: rand(5, 10) });
        const gr = c.createRadialGradient(x, y, 2, x, y, 22);
        gr.addColorStop(0, '#FFFFFF');
        gr.addColorStop(.3, '#FFE14D');
        gr.addColorStop(.7, '#FF7A1F');
        gr.addColorStop(1, 'rgba(255,60,30,0)');
        c.fillStyle = gr;
        c.beginPath();
        c.arc(x, y, 22, 0, 7);
        c.fill();
      } else if (p.type === 'wind') {
        c.save();
        c.translate(x, y);
        c.rotate(p.spin);
        c.lineWidth = 5;
        c.lineCap = 'round';
        c.strokeStyle = p.c;
        for (let j = 0; j < 3; j++) { c.beginPath(); c.arc(0, 0, 6 + j * 6, j, j + 2.4); c.stroke(); }
        c.restore();
        if (Math.random() < .5) FX.parts.push({ type: 'spark', x, y, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: .95, life: .4, max: .4, c: p.c, s: 4 });
      } else if (p.type === 'heart') {
        drawHeart(c, x, y, 24, '#FF4F8B');
      } else if (p.type === 'shield') {
        drawShield(c, x, y, 34, Math.sin(p.spin) * .3);
        FX.parts.push({ type: 'spark', x, y, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: .95, life: .4, max: .4, c: '#BDE6FF', s: 6 });
      } else if (p.type === 'star') {
        drawStar(c, x, y, 16, 7, p.spin, p.c, 2.5);
        FX.parts.push({ type: 'spark', x, y, vx: 0, vy: 0, g: 0, drag: 1, life: .35, max: .35, c: p.c, s: 5 });
      } else if (p.type === 'claw') {
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(p.y1 - p.y0, p.x1 - p.x0));
        c.lineCap = 'round';
        [-11, 0, 11].forEach(off => {
          c.lineWidth = 7;
          c.strokeStyle = p.c2 || '#F5C433';
          c.beginPath(); c.moveTo(-22, off); c.quadraticCurveTo(0, off - 6, 20, off); c.stroke();
          c.lineWidth = 3;
          c.strokeStyle = '#FFFFFF';
          c.beginPath(); c.moveTo(-18, off); c.quadraticCurveTo(0, off - 5, 16, off); c.stroke();
        });
        c.restore();
        FX.parts.push({ type: 'star', x, y, vx: rand(-40, 40), vy: rand(-40, 40), g: 0, drag: .94, life: .35, max: .35, c: p.c || '#F5C433', s: 6 });
      } else if (p.type === 'ring') {
        c.save();
        c.translate(x, y);
        c.rotate(p.spin);
        c.lineWidth = 5;
        c.strokeStyle = p.c || '#FF7EC3';
        c.beginPath(); c.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2); c.stroke();
        drawStar(c, 0, 0, 11, 5, -p.spin, '#6FF0CF', 2);
        c.restore();
        FX.parts.push({ type: 'star', x, y, vx: rand(-30, 30), vy: rand(-30, 30), g: 0, drag: .95, life: .35, max: .35, c: '#FFB3DC', s: 5 });
      }

      if (k >= 1) {
        FX.projs.splice(i, 1);
        fxBurst(p.x1, p.y1, 14, [p.c || '#FFD23F', '#fff', '#FFE14D'], 260);
        if (p.onHit) p.onHit();
      }
    }

    for (let i = FX.bolts.length - 1; i >= 0; i--) {
      const b = FX.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { FX.bolts.splice(i, 1); continue; }
      const n = 9;
      const dx = b.x1 - b.x0;
      const dy = b.y1 - b.y0;
      const L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L;
      const ny = dx / L;
      const pts = [[b.x0, b.y0]];
      for (let j = 1; j < n; j++) {
        const t = j / n;
        const o = rand(-22, 22);
        pts.push([b.x0 + dx * t + nx * o, b.y0 + dy * t + ny * o]);
      }
      pts.push([b.x1, b.y1]);
      const a = b.life / b.max;
      c.lineJoin = 'round';
      c.lineCap = 'round';
      [[16, `rgba(255,240,120,${.35 * a})`], [8, b.col], [3, '#FFFFFF']].forEach(([w, col]) => {
        c.lineWidth = w;
        c.strokeStyle = col;
        c.beginPath();
        pts.forEach((p, j) => { if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
        c.stroke();
      });
    }

    for (let i = FX.beams.length - 1; i >= 0; i--) {
      const b = FX.beams[i];
      b.life -= dt;
      if (b.life <= 0) { FX.beams.splice(i, 1); continue; }
      const t = 1 - b.life / b.max;
      const grow = Math.min(1, t * 5);
      const pulse = 1 + Math.sin(now / 40) * .15;
      const ex = b.x0 + (b.x1 - b.x0) * grow;
      const ey = b.y0 + (b.y1 - b.y0) * grow;
      c.lineCap = 'round';
      [[34 * pulse, b.c2, .55], [20 * pulse, b.c1, .95], [7, '#FFFFFF', 1]].forEach(([w, col, al]) => {
        c.globalAlpha = al;
        c.lineWidth = w;
        c.strokeStyle = col;
        c.beginPath();
        c.moveTo(b.x0, b.y0);
        c.lineTo(ex, ey);
        c.stroke();
      });
      c.globalAlpha = .25;
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.beginPath();
      c.moveTo(b.x0, b.y0);
      c.lineTo(ex, ey);
      c.stroke();
      c.globalAlpha = 1;
      b.acc += dt;
      if (grow >= 1 && b.acc > .08) {
        b.acc = 0;
        fxBurst(b.x1, b.y1, 6, [b.c1, b.c2, '#fff'], 320, 'star');
        if (b.onTick) b.onTick();
      }
    }

    for (let i = FX.parts.length - 1; i >= 0; i--) {
      const p = FX.parts[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > innerHeight + 60) { FX.parts.splice(i, 1); continue; }
      const dr = Math.pow(p.drag || 1, dt * 60);
      p.vx *= dr;
      p.vy = p.vy * dr + (p.g || 0) * dt;
      if (p.type === 'conf' || p.type === 'cstar') {
        if (p.vy > 170) p.vy = 170;
        p.ph += dt * 5;
        p.x += p.vx * dt + Math.sin(p.ph) * 30 * dt;
      } else {
        p.x += p.vx * dt;
      }
      p.y += p.vy * dt;
      p.rot = (p.rot || 0) + (p.vr || 0) * dt;
      c.globalAlpha = Math.min(1, p.life / (p.max * .35));
      if (p.type === 'conf') {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.cos(p.ph * 1.3));
        c.fillStyle = p.c;
        c.fillRect(-p.s / 2, -p.s * .3, p.s, p.s * .6);
        c.restore();
      } else if (p.type === 'cstar' || p.type === 'star') {
        drawStar(c, p.x, p.y, p.s, p.s * .45, p.rot, p.c);
      } else {
        c.fillStyle = p.c;
        c.beginPath();
        c.arc(p.x, p.y, p.s * Math.max(.2, p.life / p.max), 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    for (let i = FX.vfxSprites.length - 1; i >= 0; i--) {
      const v = FX.vfxSprites[i];
      v.life -= dt;
      if (v.life <= 0) { FX.vfxSprites.splice(i, 1); continue; }
      const p = 1 - v.life / v.max;
      const sc = v.scale0 + (v.scale1 - v.scale0) * Math.min(1, p * 1.4);
      const al = p < .65 ? 1 : Math.max(0, (1 - p) / .35);
      v.rot += v.vr * dt;
      c.save();
      c.globalAlpha = al;
      c.translate(v.x, v.y);
      c.rotate(v.rot);
      const sz = v.size * sc;
      c.drawImage(v.im, -sz / 2, -sz / 2, sz, sz);
      c.restore();
    }

    if (FX.parts.length || FX.projs.length || FX.bolts.length || FX.beams.length || FX.vfxSprites.length) {
      FX.rafId = requestAnimationFrame(fxLoop);
    } else {
      FX.running = false;
      FX.rafId = 0;
      clearCanvas();
    }
  }

  HR.fx = { fxResize, fxClear, drawStar, drawHeart, fxBurst, confetti, addBolt, addBeam, addProj, addVfxSprite };
})(window.HR = window.HR || {});
