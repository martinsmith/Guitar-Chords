import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence, clickFor, positionAt } from './timing.ts';
import { streaks } from './store.ts';
import { chords } from './chords.ts';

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

// Semitones above the root. The 5th may be left out of four-note chords, so it is allowed but not required.
const QUALITIES: Record<string, { allowed: number[]; required: number[] }> = {
	'': { allowed: [0, 4, 7], required: [0, 4] },
	m: { allowed: [0, 3, 7], required: [0, 3] },
	'7': { allowed: [0, 4, 7, 10], required: [0, 4, 10] },
	maj7: { allowed: [0, 4, 7, 11], required: [0, 4, 11] },
	m7: { allowed: [0, 3, 7, 10], required: [0, 3, 10] },
	sus4: { allowed: [0, 5, 7], required: [0, 5] },
	sus2: { allowed: [0, 2, 7], required: [0, 2] },
	add9: { allowed: [0, 2, 4, 7], required: [0, 2, 4] },
	'5': { allowed: [0, 7], required: [0, 7] },
	'6': { allowed: [0, 4, 7, 9], required: [0, 4, 9] },
	m6: { allowed: [0, 3, 7, 9], required: [0, 3, 9] },
	dim: { allowed: [0, 3, 6], required: [0, 3, 6] },
	aug: { allowed: [0, 4, 8], required: [0, 4, 8] }
};
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const OPEN_STRINGS = [4, 11, 7, 2, 9, 4]; // high E first, the order the diagram data uses

test('chord diagrams play only the notes of their chord, and the ones that define it', () => {
	const problems: string[] = [];
	for (const { name, diagram } of chords) {
		const [positions, fingers] = diagram;
		const [, letter, accidental, quality] = name.match(/^([A-G])([#b]?)(.*)$/)!;
		const rules = QUALITIES[quality];
		if (!rules) {
			problems.push(`${name}: no rule for quality "${quality}"`);
			continue;
		}
		if (positions.length !== 6 || fingers.length !== 6) problems.push(`${name}: needs 6 strings`);
		const root = (LETTERS[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0) + 12) % 12;
		const played = new Set(
			positions.flatMap((p, i) => (p === 'x' ? [] : [(((OPEN_STRINGS[i] + (p === 'o' ? 0 : +p) - root) % 12) + 12) % 12]))
		);
		const wrong = [...played].filter((n) => !rules.allowed.includes(n));
		const missing = rules.required.filter((n) => !played.has(n));
		if (wrong.length) problems.push(`${name}: plays semitones ${wrong} above the root, which are not in the chord`);
		if (missing.length) problems.push(`${name}: never plays semitones ${missing} above the root`);
	}
	assert.deepEqual(problems, []);
});
