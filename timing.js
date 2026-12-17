(function (root) {
  const lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);
  const parseLyrics = text => ({
    lines: lines(text).map(l => ({
      syllables: l.split(/\s+/).flatMap(word => word.split('/').filter(Boolean)
        .map((t, i) => ({ text: t, first: i === 0, start: null, end: null })))
    }))
  });

  const V = 'aeiouyàâäéèêëîïôöùûüœæ';
  const ONSET = /^([bcdfgkptv][rl]|ch|ph|th|gn|sh)$/i;

  function splitRun(run, lang) {
    const groups = [...run.matchAll(new RegExp(`[${V}]+`, 'gi'))];
    const last = groups[groups.length - 1];
    // English: a final "e" is usually silent, except in "-le" (ta-ble)
    if (lang === 'en' && groups.length > 1 && last[0].toLowerCase() === 'e' &&
        last.index === run.length - 1 && run[last.index - 1].toLowerCase() !== 'l') groups.pop();
    const cuts = [0];
    for (let i = 1; i < groups.length; i++) {
      const from = groups[i - 1].index + groups[i - 1][0].length, to = groups[i].index;
      const onset = ONSET.test(run.slice(to - 2, to)) && to - from >= 2 ? 2 : 1;
      cuts.push(to - onset);
    }
    return cuts.map((c, i) => run.slice(c, cuts[i + 1])).join('/');
  }

  // Words already containing "/" were split by hand and are left alone
  const autoSplit = (text, lang) => text.split('\n').map(line => line.split(' ').map(word =>
    word.includes('/') ? word : word.replace(/\p{L}+/gu, run => splitRun(run, lang)).replace(/-(?=\p{L})/gu, '-/')
  ).join(' ')).join('\n');

  const upgrade = project => ({
    lines: project.lines.map(l => l.syllables ? l : { syllables: l.words.map(w => ({ ...w, first: true })) })
  });

  function createRecorder(project) {
    let cur = null;
    const syls = () => project.lines[cur.li].syllables;
    return {
      press(li, wi, ms) {
        cur = { li, wi };
        Object.assign(syls()[wi], { start: ms, end: null });
      },
      move(li, wi, ms) {
        if (!cur || li !== cur.li || wi <= cur.wi) return;
        const from = syls()[cur.wi].start;
        const step = Math.max(0, ms - from) / (wi - cur.wi);
        for (let i = cur.wi; i < wi; i++) {
          syls()[i].start = Math.round(from + step * (i - cur.wi));
          syls()[i].end = Math.round(from + step * (i - cur.wi + 1));
        }
        Object.assign(syls()[wi], { start: syls()[wi - 1].end, end: null });
        cur.wi = wi;
      },
      release(ms) {
        if (!cur) return;
        const w = syls()[cur.wi];
        w.end = Math.max(w.start, ms);
        cur = null;
      }
    };
  }

  const clearLine = (p, li) => p.lines[li].syllables.forEach(w => { w.start = w.end = null; });

  function nudge(word, key, delta) {
    if (word[key] === null) return;
    let v = Math.max(0, word[key] + delta);
    if (key === 'start' && word.end !== null) v = Math.min(v, word.end);
    if (key === 'end') v = Math.max(v, word.start);
    word[key] = v;
  }

  const shift = (v, offset) => v === null ? null : Math.max(0, v - offset);
  const applied = (p, offset) => p.lines.map(l =>
    l.syllables.map(x => ({ ...x, start: shift(x.start, offset), end: shift(x.end, offset) })));
  const timedLines = (p, offset) => applied(p, offset)
    .map(l => l.filter(x => x.start !== null)).filter(l => l.length);
  const join = syls => syls.map((x, i) => (i && x.first ? ' ' : '') + x.text).join('');

  const pad = (n, size = 2) => String(n).padStart(size, '0');
  const lrcTime = ms => {
    const cs = Math.round(ms / 10);
    return `${pad(Math.floor(cs / 6000))}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
  };
  const srtTime = ms => `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:` +
    `${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
  const lastEnd = syls => syls[syls.length - 1].end ?? syls[syls.length - 1].start;

  const toLRC = (p, offset, bySyllable) => timedLines(p, offset).map(syls =>
    `[${lrcTime(syls[0].start)}]` + (bySyllable
      ? join(syls.map(x => ({ ...x, text: `<${lrcTime(x.start)}>${x.text}` }))) + ` <${lrcTime(lastEnd(syls))}>`
      : join(syls)) + '\n').join('');

  const toSRT = (p, offset) => timedLines(p, offset).map((syls, i) =>
    `${i + 1}\n${srtTime(syls[0].start)} --> ${srtTime(lastEnd(syls))}\n${join(syls)}\n`
  ).join('\n');

  const toWord = syls => {
    const known = key => syls.map(x => x[key]).filter(v => v !== null);
    return {
      text: join(syls), start: known('start')[0] ?? null, end: known('end').pop() ?? null,
      syllables: syls.map(({ text, start, end }) => ({ text, start, end }))
    };
  };
  const toJSON = (p, offset) => JSON.stringify({
    lines: applied(p, offset).map(syls => ({
      words: syls.reduce((words, x) => {
        if (x.first) words.push([]);
        words[words.length - 1].push(x);
        return words;
      }, []).map(toWord)
    }))
  }, null, 2);

  const api = { parseLyrics, autoSplit, upgrade, createRecorder, clearLine, nudge, toLRC, toSRT, toJSON };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Timing = api;
})(this);
