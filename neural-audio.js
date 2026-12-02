(() => {
  const Audio = window.AudioContext || window.webkitAudioContext;
  const toggle = document.getElementById('siteSound');
  if (!Audio || !toggle) return;

  const root = document.documentElement;
  const narration = document.getElementById('play');
  const settingsKey = 'researchvision-interaction-sound';
  const sources = {
    // CC0 recordings. Transformer by FOSSarts; arc by egomassive from Parabolix.
    // https://freesound.org/people/FOSSarts/sounds/740458/
    // https://freesound.org/people/egomassive/sounds/536741/
    hum: 'audio/transformer-hum.wav',
    zap: 'audio/electric-arc.wav',
  };
  const volume = .68;
  const pulses = new Map();
  const files = new Map();
  let enabled = true, context, master;
  let pointer = null, lastMotion = -Infinity, lastClick = -Infinity;
  try { enabled = localStorage.getItem(settingsKey) !== 'off'; } catch {}

  function quiet() {
    return root.classList.contains('reading-mode') || narration.getAttribute('aria-pressed') === 'true';
  }

  function canPlay() {
    return enabled && context?.state === 'running' && !quiet() && !window.speechSynthesis?.speaking;
  }

  function applyLevel() {
    if (!master) return;
    master.gain.setTargetAtTime(enabled && !quiet() ? volume : 0, context.currentTime, .012);
  }

  function showSetting() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.textContent = enabled ? 'Sound on' : 'Sound off';
  }

  function preload() {
    for (const name of Object.keys(sources)) {
      if (files.has(name)) continue;
      const file = fetch(sources[name]).then(response => {
        if (!response.ok) throw Error('Sound unavailable');
        return response.arrayBuffer();
      }).catch(() => { files.delete(name); return null; });
      files.set(name, {file});
    }
  }

  function unlock() {
    if (!enabled || quiet()) return;
    preload();
    if (!context) {
      try { context = new Audio(); } catch { return; }
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
    }
    if (context.state !== 'running') return context.resume().catch(() => {});
  }

  async function clip(name) {
    const entry = files.get(name);
    if (!entry || !context) return null;
    entry.buffer ||= entry.file.then(bytes => bytes && context.decodeAudioData(bytes)).catch(() => {
      if (files.get(name) === entry) files.delete(name);
      return null;
    });
    return entry.buffer;
  }

  function play(buffer, {duration, gain, offset = 0, from = 0, to = from, lift = 1}) {
    if (!buffer || !canPlay()) return null;
    const span = Math.min(duration, buffer.duration - offset);
    if (span < .025) return null;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const envelope = context.createGain();
    const panner = context.createStereoPanner?.();
    source.buffer = buffer;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(gain, now + Math.min(.018, span * .22));
    envelope.gain.linearRampToValueAtTime(gain * lift, now + span * .82);
    envelope.gain.linearRampToValueAtTime(0, now + span);
    source.connect(envelope);
    if (panner) {
      panner.pan.setValueAtTime(from, now);
      panner.pan.linearRampToValueAtTime(to, now + span);
      envelope.connect(panner).connect(master);
    } else envelope.connect(master);
    source.start(now, offset, span);
    source.onended = () => { source.disconnect(); envelope.disconnect(); panner?.disconnect(); };
    return () => {
      const stop = context.currentTime;
      envelope.gain.cancelAndHoldAtTime?.(stop);
      envelope.gain.setTargetAtTime(0, stop, .008);
      try { source.stop(stop + .025); } catch {}
    };
  }

  async function preview(name, options) {
    const at = performance.now();
    await unlock();
    const buffer = await clip(name);
    if (performance.now() - at < 200) play(buffer, options);
  }

  function finishPulse(id) {
    const pulse = pulses.get(id);
    pulses.delete(id);
    pulse?.stop?.();
    return pulse;
  }

  async function followPulse(data) {
    if (!enabled || quiet()) return;
    const pulse = {stop:null};
    pulses.set(data.id, pulse);
    await unlock();
    const buffer = await clip('hum');
    const elapsed = Math.max(0, performance.now() - data.at);
    if (pulses.get(data.id) !== pulse || elapsed >= data.life) return;
    const pan = data.from + (data.to - data.from) * (elapsed / data.life);
    pulse.stop = play(buffer, {
      duration: (data.life - elapsed) / 1000, offset: elapsed / 1000,
      from: pan, to: data.to, gain: .44, lift: 1.45,
    });
  }

  document.addEventListener('researchvision:pulse', event => {
    const data = event.detail;
    if (data.phase === 'depart') {
      followPulse(data);
    } else {
      const pulse = finishPulse(data.id);
      if (pulse && data.phase === 'arrive') preview('zap', {duration:.22, gain:.48, from:data.to});
    }
  });

  showSetting();
  toggle.hidden = false;
  if (enabled) preload();
  document.addEventListener('researchvision:reading', applyLevel);
  new MutationObserver(applyLevel).observe(narration, {attributes:true,attributeFilter:['aria-pressed']});
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(settingsKey, enabled ? 'on' : 'off'); } catch {}
    showSetting();
    applyLevel();
    if (enabled) preview('zap', {duration:.17, gain:.39});
    else for (const id of pulses.keys()) finishPulse(id);
  });

  document.addEventListener('pointerdown', event => {
    if (toggle.contains(event.target)) return;
    unlock();
    pointer = event.pointerType === 'mouse' ? {x:event.clientX, y:event.clientY} : null;
  }, {passive:true});

  document.addEventListener('click', event => {
    if (!event.isTrusted || toggle.contains(event.target) || event.target.closest?.('select,option')) return;
    lastClick = performance.now();
    const control = event.target.closest?.('button, [role="button"], input[type="button"], input[type="submit"]');
    if (control && root.classList.contains('neural-effects-ready')) return;
    preview('zap', {duration:.12, gain:.32});
  }, true);

  document.addEventListener('change', event => {
    if (event.target.matches('select') && !root.classList.contains('neural-effects-ready')) {
      preview('zap', {duration:.16, gain:.38});
    }
  }, true);

  document.addEventListener('pointermove', async event => {
    if (!canPlay() || event.pointerType !== 'mouse') return;
    const now = performance.now();
    const next = {x:event.clientX, y:event.clientY};
    if (!pointer) { pointer = next; return; }
    const distance = Math.hypot(next.x - pointer.x, next.y - pointer.y);
    const dragging = Boolean(event.buttons & 1);
    if (distance < (dragging ? 12 : 50) || now - lastMotion < (dragging ? 160 : 220)) return;
    pointer = next;
    lastMotion = now;
    if (now - lastClick < 160 || pulses.size) return;
    const buffer = await clip('hum');
    if (performance.now() - now > 110 || pulses.size) return;
    const pan = Math.max(-.7, Math.min(.7, next.x / innerWidth * 2 - 1));
    play(buffer, {duration:dragging ? .16 : .08, gain:dragging ? .24 : .11, from:pan});
  }, {passive:true});
})();
