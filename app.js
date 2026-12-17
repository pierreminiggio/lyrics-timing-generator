const $ = id => document.getElementById(id);
const audio = $('audio'), sheet = $('sheet'), KEY = 'lyrics-timing';
let project = { lines: [] }, recorder = Timing.createRecorder(project), picked = null, recording = false;

const now = () => Math.round(audio.currentTime * 1000);
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify({ project, lyrics: $('lyrics').value, offset: $('offset').value })); }
  catch (e) { /* storage unavailable */ }
};

function render() {
  sheet.replaceChildren(...project.lines.map((line, li) => {
    const row = document.createElement('div');
    row.className = 'line';
    line.syllables.forEach((w, wi) => {
      if (w.first) row.append(Object.assign(document.createElement('span'), { className: 'group' }));
      const el = document.createElement('span');
      el.className = 'syl' + (w.start !== null ? ' timed' : '') +
        (picked && picked.li === li && picked.wi === wi ? ' picked' : '');
      el.textContent = w.text;
      Object.assign(el.dataset, { li, wi });
      row.lastChild.append(el);
    });
    return row;
  }));
  $('editor').hidden = !picked;
  if (picked) {
    const w = project.lines[picked.li].syllables[picked.wi];
    $('selected').textContent = `${w.text}: ${w.start ?? '?'} to ${w.end ?? '?'} ms`;
  }
}

function use(next) {
  project = next; recorder = Timing.createRecorder(project); picked = null; render();
}

const wordAt = e => document.elementFromPoint(e.clientX, e.clientY)?.closest('.syl');

sheet.addEventListener('pointerdown', e => {
  const el = wordAt(e);
  if (!el || e.button !== 0) return;
  e.preventDefault();
  const li = +el.dataset.li, wi = +el.dataset.wi;
  if (audio.paused) picked = { li, wi };
  else { sheet.setPointerCapture(e.pointerId); recorder.press(li, wi, now()); recording = true; picked = null; }
  render();
});
sheet.addEventListener('pointermove', e => {
  const el = recording && wordAt(e);
  if (el) { recorder.move(+el.dataset.li, +el.dataset.wi, now()); render(); }
});
const stop = () => {
  if (!recording) return;
  recorder.release(now()); recording = false; render(); save();
};
['pointerup', 'pointercancel'].forEach(t => sheet.addEventListener(t, stop));
audio.addEventListener('pause', stop);

$('file').onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  audio.src = URL.createObjectURL(f);
  audio.playbackRate = +$('speed').value;
};
$('speed').oninput = e => {
  audio.defaultPlaybackRate = audio.playbackRate = +e.target.value;
  $('speedOut').textContent = e.target.value + 'x';
};
$('load').onclick = () => {
  const timed = project.lines.some(l => l.syllables.some(w => w.start !== null));
  if (timed && !confirm('Replace the lyrics and erase the current timings?')) return;
  use(Timing.parseLyrics($('lyrics').value)); save();
};
$('split').onclick = () => {
  $('lyrics').value = Timing.autoSplit($('lyrics').value, $('lang').value);
};
$('offset').onchange = save;

document.querySelectorAll('[data-delta]').forEach(b => b.onclick = () => {
  Timing.nudge(project.lines[picked.li].syllables[picked.wi], b.dataset.key, +b.dataset.delta);
  render(); save();
});
$('redo').onclick = () => {
  const first = project.lines[picked.li].syllables.find(w => w.start !== null);
  if (first) audio.currentTime = Math.max(0, first.start / 1000 - 2);
  Timing.clearLine(project, picked.li);
  picked = null; render(); save();
};

document.querySelectorAll('[data-export]').forEach(b => b.onclick = () => {
  const type = b.dataset.export, offset = +$('offset').value || 0;
  const text = type === 'json' ? Timing.toJSON(project, offset)
    : type === 'srt' ? Timing.toSRT(project, offset)
    : Timing.toLRC(project, offset, type === 'elrc');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = 'lyrics.' + (type === 'elrc' ? 'lrc' : type);
  a.click();
});

try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) { $('lyrics').value = saved.lyrics; $('offset').value = saved.offset; use(Timing.upgrade(saved.project)); }
} catch (e) { /* nothing saved */ }
