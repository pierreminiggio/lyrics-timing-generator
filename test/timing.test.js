const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../timing.js');

const make = () => T.parseLyrics('one two three\n\n  four ');
const times = l => l.words.map(w => [w.start, w.end]);

test('parses non-empty lines into untimed words', () => {
  const p = make();
  assert.deepEqual(p.lines.map(l => l.words.map(w => w.text)), [['one', 'two', 'three'], ['four']]);
  assert.deepEqual(times(p.lines[1]), [[null, null]]);
});

test('dragging times each word and release closes the last one', () => {
  const p = make(), r = T.createRecorder(p);
  r.press(0, 0, 1000); r.move(0, 1, 1500); r.move(0, 2, 2000); r.release(2600);
  assert.deepEqual(times(p.lines[0]), [[1000, 1500], [1500, 2000], [2000, 2600]]);
});

test('words jumped over share the time evenly', () => {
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

const timed = () => ({ lines: [{ words: [
  { text: 'Hello', start: 61230, end: 61700 }, { text: 'world', start: 61800, end: 62345 }] },
  { words: [{ text: 'skip', start: null, end: null }] }] });

test('exports LRC by line and by word, skipping untimed words', () => {
  assert.equal(T.toLRC(timed(), 0, false), '[01:01.23]Hello world\n');
  assert.equal(T.toLRC(timed(), 0, true), '[01:01.23]<01:01.23>Hello <01:01.80>world <01:02.35>\n');
});

test('exports SRT with the reaction offset subtracted', () => {
  assert.equal(T.toSRT(timed(), 230), '1\n00:01:01,000 --> 00:01:02,115\nHello world\n');
});

test('exports JSON with offset applied, without altering the project', () => {
  const p = timed();
  assert.equal(JSON.parse(T.toJSON(p, 100)).lines[0].words[0].start, 61130);
  assert.equal(p.lines[0].words[0].start, 61230);
});
