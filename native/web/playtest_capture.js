// Emscripten --pre-js. Keep the offline playtest a single HTML file.
Module['playtestReplay'] = (() => {
  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Optional local replay');
  const help = document.createElement('p');
  help.textContent = 'Record a fresh run from your selected start. Download up to ten minutes of game inputs to replay locally. Changing rooms or restarting ends the recording. Nothing is uploaded.';
  const record = document.createElement('button');
  record.id = 'record-replay';
  record.type = 'button';
  record.textContent = 'Restart and record replay';
  const save = document.createElement('button');
  save.id = 'download-replay';
  save.type = 'button';
  save.textContent = 'Stop and download replay';
  save.disabled = true;
  const status = document.createElement('p');
  status.id = 'replay-status';
  status.setAttribute('role', 'status');
  status.textContent = 'Recording is off.';
  panel.append(help, record, document.createTextNode(' '), save, status);
  document.querySelector('main').append(panel);

  const reasons = ['', 'recording', 'download', 'run changed', 'time limit'];
  record.onclick = () => {
    if (!Module['_ngp_start_capture']?.()) {
      status.textContent = 'Wait for the room to load, then try again.';
      return;
    }
    Module.canvas.focus();
  };
  save.onclick = () => Module['_ngp_download_capture']();
  return {
    state(code) {
      record.disabled = true;
      save.disabled = false;
      save.textContent = code === 1 ? 'Stop and download replay' : 'Download replay';
      status.textContent = code === 1 ? 'Recording this run locally.' : code === 4 ?
        'Ten-minute limit reached. Your replay is ready.' : 'Recording stopped. Your replay is ready.';
    },
    save(frames, level, revision, start, reason, final) {
      const inputs = [];
      for (const mask of frames) {
        const last = inputs[inputs.length - 1];
        if (last && last[0] === mask) ++last[1];
        else inputs.push([mask, 1]);
      }
      const replay = { version: 1, level, seed: 1, options: { jumpMode: 'fixed' }, inputs,
        capture: { revision, ticks: frames.length, stop: reasons[reason], final } };
      if (start) replay.start = start;
      const link = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(replay)], { type: 'application/json' }));
      link.href = url;
      link.download = level + '.playtest-replay.json';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      record.disabled = false;
      status.textContent = 'Replay exported with ' + frames.length + ' ticks. You can save it again until you start a new recording.';
    },
  };
})();
