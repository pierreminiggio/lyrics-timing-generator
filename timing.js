(function (root) {
  const parseLyrics = text => ({
    lines: text.split('\n').map(l => l.trim()).filter(Boolean).map(l => ({
      words: l.split(/\s+/).map(t => ({ text: t, start: null, end: null }))
    }))
  });

  function createRecorder(project) {
    let cur = null;
    const words = () => project.lines[cur.li].words;
    return {
      press(li, wi, ms) {
        cur = { li, wi };
        Object.assign(words()[wi], { start: ms, end: null });
      },
      move(li, wi, ms) {
        if (!cur || li !== cur.li || wi <= cur.wi) return;
        const from = words()[cur.wi].start;
        const step = Math.max(0, ms - from) / (wi - cur.wi);
        for (let i = cur.wi; i < wi; i++) {
          words()[i].start = Math.round(from + step * (i - cur.wi));
          words()[i].end = Math.round(from + step * (i - cur.wi + 1));
        }
        Object.assign(words()[wi], { start: words()[wi - 1].end, end: null });
        cur.wi = wi;
      },
      release(ms) {
        if (!cur) return;
        const w = words()[cur.wi];
        w.end = Math.max(w.start, ms);
        cur = null;
      }
    };
  }

  const clearLine = (p, li) => p.lines[li].words.forEach(w => { w.start = w.end = null; });

  function nudge(word, key, delta) {
    if (word[key] === null) return;
    let v = Math.max(0, word[key] + delta);
    if (key === 'start' && word.end !== null) v = Math.min(v, word.end);
    if (key === 'end') v = Math.max(v, word.start);
    word[key] = v;
  }

  const shift = (v, offset) => v === null ? null : Math.max(0, v - offset);
  const applied = (p, offset) => ({
    lines: p.lines.map(l => ({
      words: l.words.map(w => ({ text: w.text, start: shift(w.start, offset), end: shift(w.end, offset) }))
    }))
  });
  const timedLines = (p, offset) => applied(p, offset).lines
    .map(l => l.words.filter(w => w.start !== null)).filter(w => w.length);

  const pad = (n, size = 2) => String(n).padStart(size, '0');
  const lrcTime = ms => {
    const cs = Math.round(ms / 10);
    return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
  };
  const srtTime = ms => `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:` +
    `${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
  const lastEnd = words => words[words.length - 1].end ?? words[words.length - 1].start;

  const toLRC = (p, offset, byWord) => timedLines(p, offset).map(words =>
    `[${lrcTime(words[0].start)}]` + (byWord
      ? words.map(w => `<${lrcTime(w.start)}>${w.text}`).join(' ') + ` <${lrcTime(lastEnd(words))}>`
      : words.map(w => w.text).join(' ')) + '\n').join('');

  const toSRT = (p, offset) => timedLines(p, offset).map((words, i) =>
    `${i + 1}\n${srtTime(words[0].start)} --> ${srtTime(lastEnd(words))}\n${words.map(w => w.text).join(' ')}\n`
  ).join('\n');

  const toJSON = (p, offset) => JSON.stringify(applied(p, offset), null, 2);

  const api = { parseLyrics, createRecorder, clearLine, nudge, toLRC, toSRT, toJSON };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Timing = api;
})(this);
