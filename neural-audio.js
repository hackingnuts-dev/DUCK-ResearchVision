(() => {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const toggle = document.getElementById('siteSound');
  if (!Audio || !toggle) return;

  const volume = .68;
  const settingsKey = 'researchvision-interaction-sound';
  let enabled = true;
  try { enabled = localStorage.getItem(settingsKey) !== 'off'; } catch {}
  let context, master, noise;
  let pointer = null, lastMotion = -Infinity, lastClick = null;
  const tone = {
    click: {start: 950, end: 325, life: .095, gain: .20, grit: .13},
    move: {start: 1300, end: 790, life: .035, gain: .068, grit: .032},
    drag: {start: 250, end: 515, life: .075, gain: .106, grit: .073},
    select: {start: 440, end: 880, life: .13, gain: .17, grit: .072},
  };

  function showSetting() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'Sound on' : 'Sound off';
  }

  function unlock() {
    if (!enabled) return;
    if (!context) {
      try { context = new Audio(); } catch { return; }
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
      noise = context.createBuffer(1, Math.ceil(context.sampleRate * .14), context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    if (context.state !== 'running') return context.resume().catch(() => {});
  }

  function sound(kind, strength = 1) {
    if (!enabled || context?.state !== 'running' || document.documentElement.classList.contains('reading-mode')) return;
    if (document.getElementById('play').getAttribute('aria-pressed') === 'true' || window.speechSynthesis?.speaking) {
      return;
    }
    const {start, end, life, gain, grit} = tone[kind];
    const now = context.currentTime;
    const pitch = kind === 'select' ? 1 : .94 + Math.random() * .12;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = kind === 'click' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(start * pitch, now);
    oscillator.frequency.exponentialRampToValueAtTime(end * pitch, now + life);
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.linearRampToValueAtTime(gain * strength, now + .006);
    envelope.gain.exponentialRampToValueAtTime(.001, now + life);
    oscillator.connect(envelope).connect(master);
    oscillator.start(now);
    oscillator.stop(now + life + .015);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };

    const crackle = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const texture = context.createGain();
    crackle.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = kind === 'drag' ? 980 : 2800;
    filter.Q.value = 1.2;
    texture.gain.setValueAtTime(grit * strength, now);
    texture.gain.exponentialRampToValueAtTime(.001, now + life);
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
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(settingsKey, enabled ? 'on' : 'off'); } catch {}
    showSetting();
    if (enabled) {
      if (master) master.gain.setTargetAtTime(volume, context.currentTime, .015);
      activated('select');
    } else if (master) master.gain.setTargetAtTime(0, context.currentTime, .015);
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
    if (distance < (dragging ? 12 : 45) || now - lastMotion < (dragging ? 95 : 180)) return;
    pointer = next;
    lastMotion = now;
    if (lastClick !== null && now - lastClick < 130) return;
    sound(dragging ? 'drag' : 'move', dragging ? 1 : Math.max(.75, Math.min(1.2, distance / 65)));
  }, {passive:true});
})();
