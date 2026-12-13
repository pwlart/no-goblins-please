// The film studies as a development tool: "Causeway run" and "Evening greeting", two 24 s clocks the page drives like any scene.
// The tool owns what belongs to a film only: the timeline and its clock text, the cue buttons ("hold a frame") and the quarter-speed
// switch. The clock itself, and the drawing, stay with the page; the tool asks for a seek and answers `speed()`.
(() => {
  'use strict';
  const hint = 'Focus the scene and press Space to pause or resume. Drag the timeline to study a pose.';
  const labels = {run: 'Sprint', knife: 'Knives', spear: 'Spear', grenade: 'Grenade', burst: 'Impact'};
  // The second a film starts from: the greeting at 6 s; the run at its first sprint, or at its first knife when motion is reduced.
  const runStart = () => VesperAction.cues.find(c => c.kind === (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'knife' : 'run')).time;
  const scenes = {
    action: {kind: 'film', track: 'action', restart: 'Restart crossing', hint, start: runStart,
      intro: 'A courier races along the viaduct as the night watch breaks into sparks.',
      stage: 'A cyan courier runs and throws knives, a spear and a grenade at airborne enemies.', opponent: 'Night watch'},
    greeting: {kind: 'film', track: 'greeting', restart: 'Restart crossing', hint, thread: 'gold', start: () => 6,
      intro: 'At the evening bell, a courier crosses the viaduct to greet its keeper.',
      stage: 'A cyan courier and an amber bell-keeper greet each other on a stone viaduct.', opponent: 'Bell-keeper'}
  };

  function start(services, signal) {
    const {id} = services, options = {signal};
    const slider = id('scrub'), clock = id('film-clock'), time = id('time'), slow = id('slow'), cues = id('cues');
    const buttons = [];
    let active = null;   // the film scene that is showing, or null
    const hide = () => { clock.hidden = slow.hidden = cues.hidden = true; };
    hide();
    for (const [i, c] of VesperAction.cues.entries()) {
      const btn = document.createElement('button'), number = document.createElement('span');
      btn.type = 'button'; btn.className = 'cue'; btn.dataset.cue = c.kind;
      number.setAttribute('aria-hidden', 'true'); number.textContent = String(i + 1).padStart(2, '0');
      btn.append(number, labels[c.kind]); btn.addEventListener('click', () => services.seek(c.time), options);
      buttons.push(btn); cues.append(btn);
    }
    slider.addEventListener('input', () => services.seek(Number(slider.value)), options);
    slow.addEventListener('click', () => {
      slow.setAttribute('aria-pressed', String(slow.getAttribute('aria-pressed') !== 'true'));
      services.schedule();
    }, options);
    return {
      enter(key) { active = key; clock.hidden = slow.hidden = false; cues.hidden = key !== 'action'; },
      leave() { active = null; hide(); },
      // The film slow switch: a quarter of the rate, for a film only (the switch is out of sight in a game scene).
      speed: () => active && slow.getAttribute('aria-pressed') === 'true' ? .25 : 1,
      show(status) {
        if (status.kind !== 'film') return;
        const stamp = '00:' + status.time.toFixed(2).padStart(5, '0');
        slider.value = String(status.time); time.textContent = stamp; slider.setAttribute('aria-valuetext', stamp);
      },
      available(ok) { slider.disabled = slow.disabled = !ok; for (const btn of buttons) btn.disabled = !ok; },
      stop() { for (const btn of buttons) btn.remove(); buttons.length = 0; active = null; hide(); slow.setAttribute('aria-pressed', 'false'); slider.disabled = slow.disabled = false; }
    };
  }
  globalThis.VesperShell?.register({name: 'studies', scenes, start});
})();
