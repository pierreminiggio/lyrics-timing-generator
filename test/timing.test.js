const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../timing.js');

const make = () => T.parseLyrics('one two three\n\n  four ');
const times = l => l.syllables.map(w => [w.start, w.end]);

test('parses lines into untimed syllables, marking word starts', () => {
  const p = T.parseLyrics('hel/lo you\n\n');
  assert.deepEqual(p.lines[0].syllables.map(x => [x.text, x.first, x.start]),
    [['hel', true, null], ['lo', false, null], ['you', true, null]]);
  assert.equal(p.lines.length, 1);
});

test('auto-splits French and English into syllables', () => {
  assert.equal(T.autoSplit('Bonjour la belle table\npeut-être une musique', 'fr'),
    'Bon/jour la bel/le ta/ble\npeut-/ê/tre u/ne mu/si/que');
  assert.equal(T.autoSplit('hello, make the table', 'en'), 'hel/lo, make the ta/ble');
  assert.equal(T.autoSplit('hel/lo', 'en'), 'hel/lo');
});

test('upgrades word timings saved by the previous version', () => {
  const p = T.upgrade({ lines: [{ words: [{ text: 'hi', start: 1, end: 2 }] }] });
  assert.deepEqual(p.lines[0].syllables, [{ text: 'hi', start: 1, end: 2, first: true }]);
});

test('dragging times each syllable and release closes the last one', () => {
  const p = make(), r = T.createRecorder(p);
  r.press(0, 0, 1000); r.move(0, 1, 1500); r.move(0, 2, 2000); r.release(2600);
  assert.deepEqual(times(p.lines[0]), [[1000, 1500], [1500, 2000], [2000, 2600]]);
});

test('syllables jumped over share the time evenly', () => {
  const p = make(), r = T.createRecorder(p);
  r.press(0, 0, 1000); r.move(0, 2, 2000); r.release(2500);
  assert.deepEqual(times(p.lines[0]), [[1000, 1500], [1500, 2000], [2000, 2500]]);
});

test('ignores backward moves, other lines and moves without a press', () => {
  const p = make(), r = T.createRecorder(p);
  r.move(0, 1, 500); r.release(600);
  r.press(0, 1, 1000); r.move(0, 0, 1200); r.move(1, 0, 1300); r.release(1400);
  assert.deepEqual(times(p.lines[0]), [[null, null], [1000, 1400], [null, null]]);
  assert.deepEqual(times(p.lines[1]), [[null, null]]);
});

test('clears a line', () => {
  const p = make(), r = T.createRecorder(p);
  r.press(1, 0, 10); r.release(20); T.clearLine(p, 1);
  assert.deepEqual(times(p.lines[1]), [[null, null]]);
});

test('nudges a timed word, never below zero or past its end', () => {
  const w = { start: 30, end: 100 };
  T.nudge(w, 'start', -50); assert.equal(w.start, 0);
  T.nudge(w, 'start', 500); assert.equal(w.start, 100);
  T.nudge(w, 'end', -500); assert.equal(w.end, 100);
});

const syl = (text, first, start, end) => ({ text, first, start, end });
const timed = () => ({ lines: [
  { syllables: [syl('Hel', true, 61230, 61400), syl('lo', false, 61400, 61700), syl('world', true, 61800, 62345)] },
  { syllables: [syl('skip', true, null, null)] }] });

test('exports LRC by line and by syllable, skipping untimed ones', () => {
  assert.equal(T.toLRC(timed(), 0, false), '[01:01.23]Hello world\n');
  assert.equal(T.toLRC(timed(), 0, true), '[01:01.23]<01:01.23>Hel<01:01.40>lo <01:01.80>world <01:02.35>\n');
});

test('exports SRT with the reaction offset subtracted', () => {
  assert.equal(T.toSRT(timed(), 230), '1\n00:01:01,000 --> 00:01:02,115\nHello world\n');
});

test('exports JSON grouped by word with offset, without altering the project', () => {
  const p = timed();
  const [word] = JSON.parse(T.toJSON(p, 100)).lines[0].words;
  assert.deepEqual([word.text, word.start, word.end], ['Hello', 61130, 61600]);
  assert.deepEqual(word.syllables[1], { text: 'lo', start: 61300, end: 61600 });
  assert.equal(p.lines[0].syllables[0].start, 61230);
});
