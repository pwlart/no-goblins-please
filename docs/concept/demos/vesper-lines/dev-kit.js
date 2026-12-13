// The development kit: the frame meter and CPU pressure, the scene tuning panel with its numeric fields and the mark counter,
// the depth and glow switches, and the sound library for auditioning single cues. All of it is optional for the game: without this
// tool the page draws with the default settings, depth on and glow on, and measures nothing.
(() => {
  'use strict';
  const cueLabels = {
    'step-stone': 'Footstep on stone', 'throw-knife': 'Knife throw', 'throw-spear': 'Spear throw',
    'throw-grenade': 'Grenade throw', 'blast-grenade': 'Grenade blast', 'hit-moth': 'Glass moth breaking',
    'hit-censer': 'Censer impact', 'break-scarab': 'Scarab shell cracking', 'debris-stone': 'Fragment on paving',
    'enemy-wake': 'Enemy stirring', 'toad-windup': 'Toad warning croak', 'lantern-lift': 'Lantern chain', 'bell-greeting': 'Greeting bell'
  };

  function start(services, signal) {
    const {id} = services, options = {signal};
    const depth = id('depth'), glow = id('glow');
    let stopped = false, auditioned = false;

    // The frame meter. The page tells it when the clock restarts (`reset`) and after each frame (`frame`).
    const meter = VesperFrameHUD.create(id, () => { if (services.world() && services.running()) services.focusStage(); }, options);

    // The tuning panel and its numeric twin.
    const tuning = id('tuning'), panelCanvas = id('tuning-canvas'), numerical = id('numeric-settings');
    const fields = {starDensity: [id('star-density'), 100], orbit: [id('orbital-drift'), 100], decalLimit: [id('decal-limit'), 1], critterDensity: [id('critter-density'), 100]};
    let settings = VesperScene.defaults, panel = null, opening = null, liveMarks = 0;
    function showMarkCount() {
      if (!tuning.open) return;
      const message = liveMarks + ' / ' + settings.decalLimit + ' impact marks on the paving';
      if (id('marks-used').textContent !== message) id('marks-used').textContent = message;
    }
    function showSettings() {
      for (const [key, [input, scale]] of Object.entries(fields)) input.value = String(Math.round(settings[key] * scale));
    }
    function applySettings(next, fromPanel = false) {
      settings = VesperScene.normaliseSettings(next); showSettings();
      if (!fromPanel) panel?.set(settings);
      services.repaint();
    }
    for (const [key, [input, scale]] of Object.entries(fields)) {
      input.addEventListener('input', () => {
        if (Number.isFinite(input.valueAsNumber)) applySettings({...settings, [key]: input.valueAsNumber / scale});
      }, options);
      input.addEventListener('blur', showSettings, options);
    }
    id('reset-settings').addEventListener('click', () => applySettings(VesperScene.defaults), options);
    tuning.addEventListener('toggle', async () => {
      if (!tuning.open) return;
      if (services.world() && services.running()) services.setRunning(false);
      showMarkCount();
      if (panel) { panel.refresh(); return; }
      if (opening) return;
      panelCanvas.hidden = false; id('panel-fault').hidden = true;
      try {
        opening = mountVesperPanel(panelCanvas, settings, next => applySettings(next, true));
        const made = await opening;
        if (stopped) { made.destroy(); return; }
        panel = made; panel.set(settings);
        panelCanvas.dataset.ready = 'true';
        if (tuning.open) panel.refresh();
      } catch (error) {
        console.warn('Dear ImGui could not initialise.', error);
        panelCanvas.hidden = true; id('panel-fault').hidden = false;
        id('panel-fault').textContent = 'The visual panel is unavailable. The numeric controls below adjust the same settings.';
        numerical.open = true;
      } finally { opening = null; }
    }, options);
    showSettings();

    // Depth and glow.
    for (const btn of [depth, glow]) btn.addEventListener('click', () => {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('aria-pressed') !== 'true'));
      services.repaint();
    }, options);

    // The sound library.
    const soundChoice = id('sound-choice');
    for (const [key, label] of Object.entries(cueLabels)) {
      const opt = document.createElement('option'); opt.value = key; opt.textContent = label; soundChoice.append(opt);
    }
    soundChoice.value = 'throw-knife';
    id('audition-sound').addEventListener('click', async () => {
      services.setRunning(false);
      const ready = await services.sound.enable();
      // The tool may have stopped while the sound was unlocking: then nothing plays and nothing is written.
      if (stopped || !ready) return;
      if (services.sound.audition(soundChoice.value)) {
        auditioned = true;
        id('sound-status').textContent = 'Auditioning ' + soundChoice.selectedOptions[0].textContent + '.';
      }
    }, options);

    return {
      view: () => ({depth: depth.getAttribute('aria-pressed') === 'true', glow: glow.getAttribute('aria-pressed') === 'true', settings}),
      marks(count) { liveMarks = count; showMarkCount(); },
      reset({kind, renderable, running, hidden}) { meter.reset(kind === 'play', renderable, running && !hidden); },
      frame({now, workMs}) { if (meter.measuring) meter.sample(now, workMs); },
      available(ok) { depth.disabled = glow.disabled = !ok; },
      stop() {
        stopped = true;
        meter.stop();
        panel?.destroy(); panel = null;
        delete panelCanvas.dataset.ready;
        soundChoice.replaceChildren();
        // What the tool changed on the page goes back to how a fresh page has it: the drawer closed, the fault message gone, depth and glow on.
        tuning.open = false; numerical.open = false; panelCanvas.hidden = false; id('panel-fault').hidden = true;
        id('marks-used').textContent = '';
        for (const btn of [depth, glow]) { btn.setAttribute('aria-pressed', 'true'); btn.disabled = false; }
        if (auditioned) id('sound-status').textContent = '';
      }
    };
  }
  globalThis.VesperShell?.register({name: 'kit', start});
})();
