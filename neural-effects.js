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
    waves.push({x, y, at: now, life: powerful ? 1150 : 650,
      radius: powerful ? Math.hypot(width, height) : 105, powerful});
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

  function bolt(from, to, now, life) {
    if (bolts.length >= 22) bolts.shift();
    const points = [from];
    for (let index = 1; index < 11; index++) {
      const fraction = index / 11;
      const sway = (Math.random() - .5) * 45 * Math.sin(fraction * Math.PI);
      points.push({x: from.x + (to.x - from.x) * fraction + sway,
        y: from.y + (to.y - from.y) * fraction - sway});
    }
    points.push(to);
    bolts.push({points, at: now, life});
  }

  function strike(target) {
    if (preference.matches || !tick) return;
    const box = target.getBoundingClientRect();
    const origin = {x: clamp(box.left + box.width / 2, 0, width),
      y: clamp(box.top + box.height / 2, 0, height)};
    const now = performance.now();
    ring(origin.x, origin.y, now, true);
    spark(origin.x, origin.y, now, 42, 205);
    const distributed = [
      {x: width * .14, y: height * .2}, {x: width * .84, y: height * .24},
      {x: width * .14, y: height * .78}, {x: width * .84, y: height * .75},
    ];
    for (const node of distributed) {
      bolt(origin, node, now, 280 + Math.random() * 210);
      spark(node.x, node.y, now, 12, 115);
    }
    const brain = stage.querySelector('.brain-art').getBoundingClientRect();
    if (brain.height && brain.bottom > 0 && brain.top < height && !document.fullscreenElement) {
      const center = {x: brain.left + brain.width / 2, y: brain.top + brain.height / 2};
      bolt(origin, center, now, 560);
      spark(center.x, center.y, now, 28, brain.width * .47);
      ring(center.x, center.y, now);
    }
    stage.classList.remove('neural-hit');
    void stage.offsetWidth;
    stage.classList.add('neural-hit');
    clearTimeout(chargeTimer);
    chargeTimer = setTimeout(() => stage.classList.remove('neural-hit'), 880);
  }

  function tracePointer(event) {
    if (!tick || event.pointerType === 'touch') return;
    const now = performance.now();
    const point = {x: event.clientX, y: event.clientY};
    if (now - lastMove < 48 || Math.hypot(point.x - lastX, point.y - lastY) < 16) return;
    lastMove = now;
    lastX = point.x;
    lastY = point.y;
    ring(point.x, point.y, now);
    spark(point.x, point.y, now, 4, 52);
    const nearest = nodes.reduce((best, node) => distance(node, point) < distance(best, point) ? node : best);
    if (distance(nearest, point) < 150) bolt(point, nearest, now, 195);
  }

  function paint(now) {
    const phase = ((cycle?.currentTime ?? now) % 4000) / 4000;
    const hueShift = phase < .45 ? 42 * phase / .45 :
      phase < .75 ? 42 - (phase - .45) * 80 / .3 : -38 + (phase - .75) * 38 / .25;
    const hue = 198 + hueShift;
    background.clearRect(0, 0, width, height);
    foreground.clearRect(0, 0, width, height);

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
    drawLive(waves, (wave, age) => {
      foreground.strokeStyle = color(hue + 20, (1 - age) * (wave.powerful ? .52 : .32));
      foreground.lineWidth = wave.powerful ? 1.25 : .85;
      foreground.beginPath();
      foreground.arc(wave.x, wave.y, 4 + age * wave.radius, 0, Math.PI * 2);
      foreground.stroke();
    });
    drawLive(bolts, (signal, age) => {
      const [start, ...points] = signal.points;
      foreground.strokeStyle = color(hue + 27, (1 - age) * .72, 83);
      foreground.lineWidth = 1.25;
      foreground.beginPath();
      foreground.moveTo(start.x, start.y);
      for (const point of points) foreground.lineTo(point.x, point.y);
      foreground.stroke();
    });
    drawLive(particles, (particle, age) => {
      const spread = 1 - (1 - age) ** 2;
      const tail = Math.max(0, spread - .045);
      foreground.strokeStyle = color(hue + 42, (1 - age) * .93, 83);
      foreground.lineWidth = 1.55;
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
    waves.length = particles.length = bolts.length = 0;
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
    const button = event.target.closest?.('button, [role="button"], input[type="button"], input[type="submit"]');
    if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') strike(button);
  }, true);
  document.addEventListener('change', event => {
    if (event.target.matches('select')) strike(event.target);
  }, true);
  document.addEventListener('pointermove', tracePointer, {passive: true});
  addEventListener('resize', () => {if (tick) resize()}, {passive: true});
  document.addEventListener('fullscreenchange', () => {if (tick) moveOverlay()});
  preference.addEventListener('change', syncMotion);
  syncMotion();
})();
