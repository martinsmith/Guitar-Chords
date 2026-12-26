import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence, clickFor, positionAt } from './timing.ts';
import { streaks } from './store.ts';

test('positionAt: count-in, chord changes, end', () => {
	const at = (beat: number) => positionAt((beat * 60) / 120 + 0.001, 120, 4, 8);
	assert.deepEqual(at(0), { phase: 'countIn', eighth: 0, countdown: 4 });
	assert.equal((at(3) as { countdown: number }).countdown, 1);
	assert.equal(positionAt(-1, 120, 4, 8).phase, 'countIn');
	assert.deepEqual(at(4), { phase: 'play', eighth: 8, beat: 0, bar: 0, chord: 0, beatInChord: 0, eighthInBar: 0 });
	assert.deepEqual(at(9.5), { phase: 'play', eighth: 19, beat: 5, bar: 1, chord: 1, beatInChord: 1, eighthInBar: 3 });
	assert.equal(at(11.9).phase, 'play');
	assert.equal(at(12).phase, 'done');
});

test('clickFor: count-in always clicks, accents chord changes, respects mute', () => {
	assert.deepEqual([0, 1, 2, 4, 6].map((e) => clickFor(e, 2, false)), [2, 0, 1, 1, 1]);
	assert.deepEqual([8, 9, 10, 12].map((e) => clickFor(e, 2, true)), [2, 0, 1, 2]);
	assert.equal(clickFor(8, 2, false), 0);
});

test('buildSequence: cycles in order, random never repeats back-to-back', () => {
	assert.deepEqual(buildSequence(['A', 'D', 'E'], 5, false), ['A', 'D', 'E', 'A', 'D']);
	assert.deepEqual(buildSequence(['A'], 3, true), ['A', 'A', 'A']);
	const seq = buildSequence(['A', 'D'], 50, true);
	assert.equal(seq.length, 50);
	seq.forEach((c, i) => i && assert.notEqual(c, seq[i - 1]));
});

test('streaks: current and best', () => {
	assert.deepEqual(streaks([], '2026-12-26'), { current: 0, best: 0 });
	const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-24', '2026-12-25', '2026-12-25'];
	assert.deepEqual(streaks(days, '2026-12-25'), { current: 2, best: 3 });
	assert.deepEqual(streaks(days, '2026-12-26'), { current: 2, best: 3 });
	assert.deepEqual(streaks(days, '2026-12-27'), { current: 0, best: 3 });
	assert.deepEqual(streaks(['2026-12-31', '2027-01-01'], '2027-01-01'), { current: 2, best: 2 });
});
