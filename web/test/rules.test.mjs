import test from 'node:test';
import assert from 'node:assert/strict';
import { musicRules, noteName, scaleTable } from '../rules.js';

const reading = { latitude: 12.4, longitude: 77.6, altitude: 421, velocity: 27586, visibility: 'daylight' };

test('the rulebook covers every rule that shapes the piece', () => {
  const rules = musicRules(reading, 2);
  assert.ok(rules.length >= 9, `expected at least 9 rules, got ${rules.length}`);
  const names = rules.map((rule) => rule.rule).join(' ');
  for (const word of ['octave', 'tempo', 'chord', 'scale', 'texture', 'loudness', 'orbit']) {
    assert.ok(names.includes(word), `no rule mentions ${word}`);
  }
});

test('every rule shows its input, mapping, result, reason and basis', () => {
  for (const rule of musicRules(reading, 2)) {
    for (const field of ['rule', 'input', 'value', 'mapping', 'now', 'why']) {
      assert.equal(typeof rule[field], 'string', `${rule.rule} has no ${field}`);
      assert.ok(rule[field].length > 3, `${rule.rule} has an empty ${field}`);
    }
    assert.ok(['reading', 'choice'].includes(rule.basis), `${rule.rule} has no honest basis`);
  }
});

test('a rule marked as a choice admits it is a choice', () => {
  const scale = musicRules(reading, 2).find((rule) => rule.rule.includes('scale'));
  assert.equal(scale.basis, 'choice');
  assert.match(scale.why, /mine|chose/i);
});

test('the height rule follows the reading it was given', () => {
  const low = musicRules({ ...reading, altitude: 402 }, 0).find((rule) => rule.rule.includes('octave'));
  const high = musicRules({ ...reading, altitude: 428 }, 0).find((rule) => rule.rule.includes('octave'));
  assert.notEqual(low.now, high.now);
  assert.match(low.value, /402\.0 km/);
});

test('a missing space weather feed is said plainly, not guessed', () => {
  const solar = musicRules(reading, null).find((rule) => rule.rule.includes('texture'));
  assert.match(solar.value, /not asked/);
  assert.match(solar.now, /did not answer/);
});

test('the light rule says what the light is doing', () => {
  const day = musicRules({ ...reading, visibility: 'daylight' }, 0).find((rule) => rule.rule.includes('chord'));
  const night = musicRules({ ...reading, visibility: 'eclipsed' }, 0).find((rule) => rule.rule.includes('chord'));
  assert.match(day.value, /daylight/);
  assert.match(night.value, /dark/);
  assert.notEqual(day.now, night.now);
});

test('note names and the scale table are readable', () => {
  assert.equal(noteName(60), 'C4');
  assert.equal(noteName(69), 'A4');
  const table = scaleTable();
  assert.ok(table.length >= 10);
  assert.ok(table.every((row) => row.place && row.scale));
});
