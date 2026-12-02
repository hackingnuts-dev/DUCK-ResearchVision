(() => {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const toggle = document.getElementById('siteSound');
  if (!Audio || !toggle) return;

  const volume = .68;
  const settingsKey = 'researchvision-interaction-sound';
  let enabled = true;
  try { enabled = localStorage.getItem(settingsKey) !== 'off'; } catch {}
  let context, master, noise, hum, buzz;
  const root = document.documentElement;
  const narration = document.getElementById('play');
  let pointer = null, lastMotion = -Infinity, lastClick = null;
  const tone = {
    click: {start:180, end:87, life:.105, gain:.185, grit:.15, band:2300, flutter:34},
    move: {start:148, end:126, life:.09, gain:.062, grit:.026, band:1450, flutter:42},
    drag: {start:102, end:113, life:.19, gain:.115, grit:.05, band:1080, flutter:27},
    select: {start:142, end:245, life:.17, gain:.138, grit:.06, band:1800, flutter:38},
  };

  function quiet() {
    return root.classList.contains('reading-mode') || narration.getAttribute('aria-pressed') === 'true';
  }

  function applyLevel() {
    if (!master) return;
    master.gain.setTargetAtTime(enabled && !quiet() ? volume : 0, context.currentTime, .012);
  }

  function spectrum(harmonics) {
    return context.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
  }

  function showSetting() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'Sound on' : 'Sound off';
  }

  function unlock() {
    if (!enabled) return;
    if (!context) {
      try { context = new Audio(); } catch { return; }
      master = context.createGain();
      master.gain.value = quiet() ? 0 : volume;
      master.connect(context.destination);
      hum = spectrum([0, 1, .46, .22, .10, .05, .03]);
      buzz = spectrum([0, .47, .73, .57, .36, .25, .11, .095, .05]);
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .22), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== 'running') return context.resume().catch(() => {});
  }

  function sound(kind, strength = 1) {
    if (!enabled || context?.state !== 'running' || quiet() || window.speechSynthesis?.speaking) return;
    const {start, end, life, gain, grit, band, flutter} = tone[kind];
    const now = context.currentTime;
    const pitch = kind === 'select' ? 1 : .96 + Math.random() * .08;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.setPeriodicWave(kind === 'drag' ? hum : buzz);
    oscillator.frequency.setValueAtTime(start * pitch, now);
    oscillator.frequency.exponentialRampToValueAtTime(end * pitch, now + life);
    const contour = Float32Array.from({length:64}, (_, index) => {
      const fraction = index / 63;
      const attack = Math.min(1, fraction * (kind === 'click' ? 18 : 7));
      const release = (1 - fraction) ** (kind === 'click' ? 2.3 : .85);
      const pulses = .78 + .22 * Math.sin(2 * Math.PI * flutter * fraction * life);
      return gain * strength * attack * release * pulses;
    });
    envelope.gain.setValueCurveAtTime(contour, now, life);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(now + life + .015);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };

    const crackle = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const texture = context.createGain();
    crackle.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = band;
    filter.Q.value = 1.2;
    texture.gain.setValueAtTime(grit * strength, now);
    texture.gain.exponentialRampToValueAtTime(.001, now + Math.min(life, kind === 'click' ? .045 : .13));
    crackle.connect(filter).connect(texture).connect(master);
    crackle.start(now);
    crackle.stop(now + life);
    crackle.onended = () => { crackle.disconnect(); filter.disconnect(); texture.disconnect(); };
  }

  function activated(kind) {
    const resumed = unlock();
    if (resumed) resumed.then(() => sound(kind));
    else sound(kind);
  }

  showSetting();
  toggle.hidden = false;
  document.addEventListener('researchvision:reading', applyLevel);
  new MutationObserver(applyLevel).observe(narration, {attributes:true,attributeFilter:['aria-pressed']});
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(settingsKey, enabled ? 'on' : 'off'); } catch {}
    showSetting();
    applyLevel();
    if (enabled) activated('select');
  });

  document.addEventListener('pointerdown', event => {
    if (toggle.contains(event.target)) return;
    unlock();
    pointer = event.pointerType === 'mouse' ? {x: event.clientX, y: event.clientY} : null;
  }, {passive:true});

  document.addEventListener('click', event => {
    if (!event.isTrusted || toggle.contains(event.target) || event.target.closest?.('select,option')) return;
    lastClick = performance.now();
    activated('click');
  }, true);

  document.addEventListener('change', event => {
    if (event.target.matches('select')) activated('select');
  }, true);

  document.addEventListener('pointermove', event => {
    if (!enabled || context?.state !== 'running' || event.pointerType !== 'mouse') return;
    const now = performance.now();
    const next = {x: event.clientX, y: event.clientY};
    if (!pointer) { pointer = next; return; }
    const distance = Math.hypot(next.x - pointer.x, next.y - pointer.y);
    const dragging = Boolean(event.buttons & 1);
    if (distance < (dragging ? 12 : 45) || now - lastMotion < (dragging ? 155 : 180)) return;
    pointer = next;
    lastMotion = now;
    if (lastClick !== null && now - lastClick < 130) return;
    sound(dragging ? 'drag' : 'move', dragging ? 1 : Math.max(.75, Math.min(1.2, distance / 65)));
  }, {passive:true});
})();
