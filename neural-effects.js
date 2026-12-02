(() => {
  const root = document.documentElement;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const field = document.createElement('canvas');
  const overlay = document.createElement('canvas');
  field.className = 'neural-field';
  overlay.className = 'neural-sparks';
  for (const canvas of [field, overlay]) canvas.setAttribute('aria-hidden', 'true');
  const background = field.getContext('2d');
  const foreground = overlay.getContext('2d');
  if (!background || !foreground) return;

  const stage = document.querySelector('.brain-stage');
  const particles = [];
  const bolts = [];
  const brainSignals = [];
  let signalId = 0;
  const pointerTrail = [];
  let lastPointerRing = -Infinity;
  let nodes = [];
  let connections = [];
  let width, height, tick, cycle, lastMove = 0, lastX = -100, lastY = -100;
  let chargeTimer;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const color = (hue, alpha, light = 72) => `hsl(${hue} 100% ${light}% / ${alpha})`;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function resize() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    for (const [canvas, context] of [[field, background], [overlay, foreground]]) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    const columns = clamp(Math.round(width / 120), 4, 13);
    const rows = clamp(Math.round(height / 100), 4, 10);
    const spacing = Math.max(width / columns, height / rows);
    nodes = Array.from({length: columns * rows}, (_, index) => ({
      x: (index % columns + .15 + Math.random() * .7) * width / columns,
      y: (Math.floor(index / columns) + .15 + Math.random() * .7) * height / rows,
      phase: Math.random() * Math.PI * 2,
      size: 1.4 + Math.random() * 2.3,
      firedAt: -Infinity, glow: 0
    }));
    connections = nodes.flatMap((node, index) => nodes.slice(index + 1)
      .filter(other => distance(node, other) < spacing * 1.42)
      .map(other => ({from: node, to: other, phase: Math.random(), bend: (Math.random() - .5) * 65})));
  }

  function excite(point, now, burst = false) {
    const reach = burst ? clamp(width * .48, 220, 590) : 138;
    for (const node of nodes) {
      const gap = distance(point, node);
      if (gap > reach || (!burst && now - node.firedAt < 250)) continue;
      node.firedAt = now + (burst ? gap * 1.45 : 0);
    }
  }

  function spark(x, y, now, count, speed) {
    const amount = Math.min(count, 210 - particles.length);
    for (let index = 0; index < amount; index++) {
      const angle = Math.random() * Math.PI * 2;
      const travel = (.25 + Math.random() * .75) * speed;
      particles.push({x, y, at: now, life: 300 + Math.random() * 540,
        dx: Math.cos(angle) * travel, dy: Math.sin(angle) * travel});
    }
  }

  function signalPath(from, to) {
    const points = [from];
    for (let index = 1; index < 11; index++) {
      const fraction = index / 11;
      const sway = (Math.random() - .5) * 45 * Math.sin(fraction * Math.PI);
      points.push({x: from.x + (to.x - from.x) * fraction + sway,
        y: from.y + (to.y - from.y) * fraction - sway});
    }
    points.push(to);
    return points;
  }

  function bolt(from, to, now, life) {
    if (bolts.length >= 22) bolts.shift();
    bolts.push({points: signalPath(from, to), at: now, life});
  }

  function chargeBrain() {
    stage.classList.remove('neural-hit');
    void stage.offsetWidth;
    stage.classList.add('neural-hit');
    clearTimeout(chargeTimer);
    chargeTimer = setTimeout(() => stage.classList.remove('neural-hit'), 1120);
  }

  function dispatchBrainSignal(origin, now) {
    const art = stage.querySelector('.brain-art');
    const brain = (art.getBoundingClientRect().height ? art : stage).getBoundingClientRect();
    const target = {
      x: clamp(brain.left + brain.width / 2, 8, width - 8),
      y: clamp(brain.top + brain.height / 2, 8, height - 8),
    };
    if (brainSignals.length >= 5) publishSignal('cancel', brainSignals.shift());
    const signal = {
      id: ++signalId,
      origin,
      points: signalPath(origin, target),
      target,
      at: now,
      life: clamp(distance(origin, target) * .96, 380, 850),
      arrivalSpread: clamp(brain.width * .47, 65, 170),
    };
    brainSignals.push(signal);
    publishSignal('depart', signal);
  }

  function publishSignal(phase, signal) {
    const {id, at, life, origin, target} = signal;
    const pan = point => clamp(point.x / width * 2 - 1, -.85, .85);
    document.dispatchEvent(new CustomEvent('researchvision:pulse', {
      detail: {phase, id, at, life, from: pan(origin), to: pan(target)}
    }));
  }

  function pointOnSignal(points, fraction) {
    const step = clamp(fraction, 0, 1) * (points.length - 1);
    const index = Math.min(Math.floor(step), points.length - 2);
    const from = points[index], to = points[index + 1], part = step - index;
    return {x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part};
  }

  function strike(target) {
    if (preference.matches || !tick) return;
    const box = target.getBoundingClientRect();
    const origin = {x: clamp(box.left + box.width / 2, 0, width),
      y: clamp(box.top + box.height / 2, 0, height)};
    const now = performance.now();
    spark(origin.x, origin.y, now, 40, 215);
    const distributed = [
      {x: width * .14, y: height * .2}, {x: width * .84, y: height * .24},
      {x: width * .14, y: height * .78}, {x: width * .84, y: height * .75},
    ];
    for (const node of distributed) {
      spark(node.x, node.y, now, 11, 115);
    }
    dispatchBrainSignal(origin, now);
  }

  function tracePointer(event) {
    if (!tick || event.pointerType === 'touch') return;
    const now = performance.now();
    const point = {x: event.clientX, y: event.clientY};
    if (now - lastMove < 50 || Math.hypot(point.x - lastX, point.y - lastY) < 16) return;
    lastMove = now;
    lastX = point.x;
    lastY = point.y;
    if (pointerTrail.length >= 24) pointerTrail.shift();
    pointerTrail.push({...point, at: now});
    if (now - lastPointerRing < 190) return;
    lastPointerRing = now;
    excite(point, now);
    spark(point.x, point.y, now, 3, 64);
    const nearest = nodes.reduce((best, node) => distance(node, point) < distance(best, point) ? node : best);
    if (distance(nearest, point) < 150) bolt(point, nearest, now, 270);
  }

  function drawPointerTrail(now, hue) {
    while (pointerTrail.length && now - pointerTrail[0].at > 510) pointerTrail.shift();
    foreground.save();
    foreground.lineCap = 'round';
    for (let index = 1; index < pointerTrail.length; index++) {
      const from = pointerTrail[index - 1], to = pointerTrail[index];
      if (to.at - from.at > 170 || distance(from, to) > width / 3) continue;
      const glow = (1 - (now - to.at) / 510) ** 2;
      foreground.beginPath();
      foreground.moveTo(from.x, from.y);
      foreground.lineTo(to.x, to.y);
      foreground.strokeStyle = color(hue + 28, glow * .17);
      foreground.lineWidth = 13 * glow + 1;
      foreground.stroke();
      foreground.strokeStyle = color(hue + 50, glow * .84, 86);
      foreground.lineWidth = 2.4 * glow + .5;
      foreground.stroke();
    }
    foreground.restore();
  }

  function paint(now) {
    const phase = ((cycle?.currentTime ?? now) % 4000) / 4000;
    const hueShift = phase < .45 ? 42 * phase / .45 :
      phase < .75 ? 42 - (phase - .45) * 80 / .3 : -38 + (phase - .75) * 38 / .25;
    const hue = 198 + hueShift;
    background.clearRect(0, 0, width, height);
    foreground.clearRect(0, 0, width, height);
    drawPointerTrail(now, hue);

    for (const node of nodes) {
      node.px = node.x + Math.sin(now / 1900 + node.phase) * 5;
      node.py = node.y + Math.cos(now / 2100 + node.phase) * 5;
      const age = (now - node.firedAt) / 740;
      node.glow = age >= 0 && age < 1 ? (1 - age) ** 2 : 0;
    }
    for (const {from, to, phase: offset, bend} of connections) {
      const cx = (from.px + to.px) / 2 + bend;
      const cy = (from.py + to.py) / 2 - bend;
      const strength = Math.max(from.glow, to.glow);
      background.lineWidth = .65 + strength;
      background.strokeStyle = color(hue + 28, .105 + strength * .48);
      background.beginPath();
      background.moveTo(from.px, from.py);
      background.quadraticCurveTo(cx, cy, to.px, to.py);
      background.stroke();
      const signal = (phase + offset) % 1;
      if (signal > .48 && strength < .08) continue;
      const along = strength > .08 ? (now / 660 + offset) % 1 : signal / .48;
      const remaining = 1 - along;
      const dotX = remaining ** 2 * from.px + 2 * remaining * along * cx + along ** 2 * to.px;
      const dotY = remaining ** 2 * from.py + 2 * remaining * along * cy + along ** 2 * to.py;
      background.fillStyle = color(hue + offset * 56, .30 + strength * .59, 84);
      background.beginPath();
      background.arc(dotX, dotY, 1.25 + strength * 1.8, 0, Math.PI * 2);
      background.fill();
    }
    for (const node of nodes) {
      const tone = hue + node.phase * 7;
      const energy = .30 + .14 * Math.sin(phase * Math.PI * 2 + node.phase) + node.glow * .53;
      if (node.size > 2.9 || node.glow > .2) {
        background.strokeStyle = color(tone, .17 + node.glow * .50);
        background.lineWidth = .75;
        background.beginPath();
        for (let arm = 0; arm < 3; arm++) {
          const angle = node.phase + arm * Math.PI * 2 / 3;
          const length = node.size * 3 + node.glow * 7;
          const x = node.px + Math.cos(angle) * length;
          const y = node.py + Math.sin(angle) * length;
          background.moveTo(node.px, node.py);
          background.quadraticCurveTo((node.px + x) / 2 - 4, (node.py + y) / 2 + 3, x, y);
        }
        background.stroke();
      }
      background.fillStyle = color(tone, energy * .21);
      background.beginPath();
      background.arc(node.px, node.py, node.size * 2.9, 0, Math.PI * 2);
      background.fill();
      background.fillStyle = color(tone, energy, 82);
      background.beginPath();
      background.arc(node.px, node.py, node.size, 0, Math.PI * 2);
      background.fill();
    }

    function drawLive(items, draw) {
      for (let index = items.length - 1; index >= 0; index--) {
        const item = items[index];
        const age = (now - item.at) / item.life;
        if (age >= 1) items.splice(index, 1);
        else if (age >= 0) draw(item, age);
      }
    }
    for (let index = brainSignals.length - 1; index >= 0; index--) {
      const signal = brainSignals[index];
      const progress = Math.min(1, (now - signal.at) / signal.life);
      if (progress >= 1) {
        brainSignals.splice(index, 1);
        chargeBrain();
        publishSignal('arrive', signal);
        spark(signal.target.x, signal.target.y, now, 48, signal.arrivalSpread);
        excite(signal.target, now, true);
        continue;
      }
      if (progress < 0) continue;
      const head = pointOnSignal(signal.points, progress);
      const tail = Math.max(0, progress - .38);
      const start = pointOnSignal(signal.points, tail);
      foreground.beginPath();
      foreground.moveTo(start.x, start.y);
      for (let point = 1; point < signal.points.length - 1; point++) {
        const portion = point / (signal.points.length - 1);
        if (portion > tail && portion < progress) {
          foreground.lineTo(signal.points[point].x, signal.points[point].y);
        }
      }
      foreground.lineTo(head.x, head.y);
      foreground.lineJoin = 'round';
      foreground.lineCap = 'round';
      foreground.lineWidth = 12;
      foreground.strokeStyle = color(hue + 26, .22);
      foreground.stroke();
      foreground.lineWidth = 5;
      foreground.strokeStyle = color(hue + 19, .86, 68);
      foreground.stroke();
      foreground.lineWidth = 2;
      foreground.strokeStyle = '#f3ffff';
      foreground.stroke();
      foreground.beginPath();
      foreground.arc(head.x, head.y, 5, 0, Math.PI * 2);
      foreground.fillStyle = '#f3ffff';
      foreground.fill();
    }
    drawLive(bolts, (signal, age) => {
      const [start, ...points] = signal.points;
      foreground.strokeStyle = color(hue + 27, (1 - age) * .90, 84);
      foreground.lineWidth = 1.8;
      foreground.beginPath();
      foreground.moveTo(start.x, start.y);
      for (const point of points) foreground.lineTo(point.x, point.y);
      foreground.stroke();
    });
    drawLive(particles, (particle, age) => {
      const spread = 1 - (1 - age) ** 2;
      const tail = Math.max(0, spread - .045);
      foreground.strokeStyle = color(hue + 42, (1 - age) * .93, 83);
      foreground.lineWidth = 2.4;
      foreground.beginPath();
      foreground.moveTo(particle.x + particle.dx * tail, particle.y + particle.dy * tail);
      foreground.lineTo(particle.x + particle.dx * spread, particle.y + particle.dy * spread);
      foreground.stroke();
    });
    tick = requestAnimationFrame(paint);
  }

  function moveOverlay() {
    (document.fullscreenElement || document.body).append(overlay);
    resize();
  }

  function syncMotion() {
    cancelAnimationFrame(tick);
    tick = 0;
    for (const signal of brainSignals) publishSignal('cancel', signal);
    particles.length = bolts.length = brainSignals.length = 0;
    pointerTrail.length = 0;
    lastPointerRing = -Infinity;
    clearTimeout(chargeTimer);
    stage.classList.remove('neural-hit');
    root.classList.toggle('neural-effects-ready', !preference.matches);
    if (preference.matches) {
      field.remove();
      overlay.remove();
      return;
    }
    if (!field.isConnected) {
      document.querySelector('.aurora').prepend(field);
      moveOverlay();
    }
    if (root.classList.contains('reading-mode')) {
      foreground.clearRect(0, 0, width, height);
      return;
    }
    resize();
    cycle = root.getAnimations().find(animation => animation.animationName === 'heroNeuralCycle');
    tick = requestAnimationFrame(paint);
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    if (tick) {
      const box = event.target.getBoundingClientRect();
      const point = event.detail ? {x:event.clientX,y:event.clientY} :
        {x:box.left+box.width/2,y:box.top+box.height/2};
      excite(point, performance.now(), true);
    }
    const button = event.target.closest?.('button, [role="button"], input[type="button"], input[type="submit"]');
    if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') strike(button);
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches('select') && tick) {
      const box = event.target.getBoundingClientRect();
      excite({x:box.left+box.width/2,y:box.top+box.height/2}, performance.now(), true);
      strike(event.target);
    }
  }, true);
  document.addEventListener('pointermove', tracePointer, {passive: true});
  addEventListener('resize', () => {if (tick) resize()}, {passive: true});
  document.addEventListener('fullscreenchange', () => {if (tick) moveOverlay()});
  preference.addEventListener('change', syncMotion);
  document.addEventListener('researchvision:reading', syncMotion);
  syncMotion();
})();
