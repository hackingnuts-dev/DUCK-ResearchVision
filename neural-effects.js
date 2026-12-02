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
  const waves = [];
  const particles = [];
  const bolts = [];
  const brainSignals = [];
  const bandRipples = [];
  const pointerTrail = [];
  let lastPointerRing = -Infinity;
  const bandStrokes = [[34, .08], [13, .16], [3, .44], [1, .80]];
  const cursor = {x: 0, y: 0, targetX: 0, targetY: 0, presence: 0, active: false};
  let previousFrame;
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
      size: 1.1 + Math.random() * 1.5
    }));
    connections = nodes.flatMap((node, index) => nodes.slice(index + 1)
      .filter(other => distance(node, other) < spacing * 1.42)
      .map(other => ({from: node, to: other, phase: Math.random()})));
  }

  function ring(x, y, now, powerful = false) {
    if (waves.length >= 16) waves.shift();
    waves.push({x, y, at: now, life: powerful ? 1150 : 820,
      radius: powerful ? Math.hypot(width, height) : 142, powerful});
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
    if (brainSignals.length >= 5) brainSignals.shift();
    brainSignals.push({
      points: signalPath(origin, target),
      target,
      at: now,
      life: clamp(distance(origin, target) * .96, 380, 850),
      arrivalSpread: clamp(brain.width * .47, 65, 170),
    });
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
    ring(origin.x, origin.y, now, true);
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

  function rippleBands(event) {
    if (!tick || !event.isTrusted || document.fullscreenElement) return;
    const box = event.target.getBoundingClientRect();
    if (bandRipples.length === 4) bandRipples.shift();
    bandRipples.push({
      x: event.detail ? event.clientX : box.left + box.width / 2,
      y: event.detail ? event.clientY : box.top + box.height / 2,
      at: performance.now(),
    });
  }

  function drawBands(now, phase, hue) {
    const elapsed = previousFrame === undefined ? 16 : Math.min(48, now - previousFrame);
    previousFrame = now;
    const ease = 1 - Math.exp(-elapsed / 83);
    cursor.x += (cursor.targetX - cursor.x) * ease;
    cursor.y += (cursor.targetY - cursor.y) * ease;
    cursor.presence += ((cursor.active ? 1 : 0) - cursor.presence) * ease;
    while (bandRipples.length && now - bandRipples[0].at > 1200) bandRipples.shift();

    const steps = clamp(Math.ceil(width / 24), 26, 84);
    const span = clamp(width * .15, 105, 230);
    const amplitude = clamp(height * .12, 38, 105);
    const palette = background.createLinearGradient(0, height * .15, width, height * .85);
    palette.addColorStop(0, color(hue, .14, 65));
    palette.addColorStop(.28, color(hue + 19, .68, 78));
    palette.addColorStop(.53, color(hue + 40, .84, 88));
    palette.addColorStop(.72, color(hue + 69, .57, 75));
    palette.addColorStop(1, color(hue + 88, .13, 67));

    const reach = Math.hypot(width, height) * .78;
    for (const ripple of bandRipples) {
      const age = (now - ripple.at) / 1200;
      ripple.radius = age * reach;
      ripple.strength = (1 - age) * amplitude * .82;
    }
    background.save();
    background.strokeStyle = palette;
    background.lineCap = 'round';
    background.lineJoin = 'round';
    for (let band = 0; band < 4; band++) {
      const base = height * (.23 + band * .185);
      const phaseOffset = band * .83 + phase * Math.PI * 2;
      background.beginPath();
      for (let sample = 0; sample <= steps; sample++) {
        const fraction = sample / steps;
        const x = fraction * width;
        let y = base + Math.sin(fraction * 5 + phaseOffset) * amplitude * .60
          + Math.sin(fraction * 9 - phaseOffset) * amplitude * .23;
        const dx = (x - cursor.x) / span;
        const dy = (y - cursor.y) / (amplitude * 2);
        if (cursor.presence > .001 && Math.abs(dx) < 2.4 && Math.abs(dy) < 2) {
          const direction = clamp(dy * 2.7 + (band % 2 ? .33 : -.33), -1, 1);
          y += direction * amplitude * 1.5 * cursor.presence * Math.exp(-dx * dx * 2 - dy * dy);
        }
        for (const ripple of bandRipples) {
          const edge = (Math.hypot(x - ripple.x, y - ripple.y) - ripple.radius) / 85;
          if (Math.abs(edge) < 2.4) {
            y += Math.sin(edge * 3.4) * Math.exp(-edge * edge) * ripple.strength;
          }
        }
        if (sample === 0) background.moveTo(x, y);
        else background.lineTo(x, y);
      }
      for (const [size, opacity] of bandStrokes) {
        background.lineWidth = size;
        background.globalAlpha = opacity;
        background.stroke();
      }
    }
    background.restore();
  }

  function tracePointer(event) {
    if (!tick || event.pointerType === 'touch') return;
    if (!cursor.active && cursor.presence < .01) {
      cursor.x = event.clientX;
      cursor.y = event.clientY;
    }
    cursor.targetX = event.clientX;
    cursor.targetY = event.clientY;
    cursor.active = true;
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
    ring(point.x, point.y, now);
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
    drawBands(now, phase, hue);
    drawPointerTrail(now, hue);

    for (const node of nodes) {
      node.px = node.x + Math.sin(now / 1600 + node.phase) * 6;
      node.py = node.y + Math.cos(now / 1820 + node.phase) * 6;
    }
    background.lineWidth = .75;
    for (const {from, to, phase: offset} of connections) {
      background.strokeStyle = color(hue + 28, .16);
      background.beginPath();
      background.moveTo(from.px, from.py);
      background.lineTo(to.px, to.py);
      background.stroke();
      const signal = (phase + offset) % 1;
      if (signal > .78) continue;
      const along = signal / .78;
      const endX = from.px + (to.px - from.px) * along;
      const endY = from.py + (to.py - from.py) * along;
      background.fillStyle = color(hue + offset * 49, .47, 81);
      background.beginPath();
      background.arc(endX, endY, 1.55, 0, Math.PI * 2);
      background.fill();
    }
    for (const node of nodes) {
      let energy = .27 + .17 * Math.sin(phase * Math.PI * 2 + node.phase);
      for (const wave of waves) {
        const elapsed = (now - wave.at) / wave.life;
        const edge = wave.radius * elapsed;
        const delta = Math.abs(distance(node, wave) - edge);
        if (elapsed < 1 && delta < 35) energy += (1 - delta / 35) * (1 - elapsed) * .85;
      }
      background.fillStyle = color(hue + node.phase * 7, clamp(energy, .13, .93));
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
        spark(signal.target.x, signal.target.y, now, 48, signal.arrivalSpread);
        ring(signal.target.x, signal.target.y, now);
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
    drawLive(waves, (wave, age) => {
      const fade = (1 - age) ** 1.6;
      foreground.beginPath();
      foreground.arc(wave.x, wave.y, 5 + age * wave.radius, 0, Math.PI * 2);
      foreground.lineWidth = wave.powerful ? 8 : 5;
      foreground.strokeStyle = color(hue + 20, fade * .2);
      foreground.stroke();
      foreground.lineWidth = wave.powerful ? 2.8 : 2.1;
      foreground.strokeStyle = color(hue + 20, fade * .84, 78);
      foreground.stroke();
      if (!wave.powerful) {
        foreground.beginPath();
        foreground.arc(wave.x, wave.y, 4 + age * wave.radius * .7, 0, Math.PI * 2);
        foreground.lineWidth = 1.1;
        foreground.strokeStyle = color(hue + 46, fade * .5, 82);
        foreground.stroke();
      }
    });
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
    waves.length = particles.length = bolts.length = brainSignals.length = 0;
    bandRipples.length = pointerTrail.length = 0;
    lastPointerRing = -Infinity;
    cursor.active = false;
    cursor.presence = 0;
    previousFrame = undefined;
    clearTimeout(chargeTimer);
    stage.classList.remove('neural-hit');
    root.classList.toggle('neural-effects-ready', !preference.matches);
    if (preference.matches) {
      field.remove();
      overlay.remove();
      return;
    }
    document.querySelector('.aurora').prepend(field);
    moveOverlay();
    cycle = root.getAnimations().find(animation => animation.animationName === 'heroNeuralCycle');
    tick = requestAnimationFrame(paint);
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    rippleBands(event);
    const button = event.target.closest?.('button, [role="button"], input[type="button"], input[type="submit"]');
    if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') strike(button);
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches('select')) strike(event.target);
  }, true);
  document.addEventListener('pointermove', tracePointer, {passive: true});
  root.addEventListener('pointerleave', () => { cursor.active = false; });
  addEventListener('blur', () => { cursor.active = false; });
  addEventListener('resize', () => {if (tick) resize()}, {passive: true});
  document.addEventListener('fullscreenchange', () => {if (tick) moveOverlay()});
  preference.addEventListener('change', syncMotion);
  syncMotion();
})();
