import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence, clickFor, positionAt } from './timing.ts';
import { streaks } from './store.ts';
import { QUALITIES, chordPresets, chords, intervals } from './chords.ts';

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

test('chord diagrams play only the notes of their chord, and the ones that define it', () => {
	const problems: string[] = [];
	for (const c of chords) {
		const rules = QUALITIES[c.quality];
		if (!rules) {
			problems.push(`${c.name}: no rule for quality "${c.quality}"`);
			continue;
		}
		const played = intervals(c);
		const wrong = [...played].filter((n) => !(rules.allowed as readonly number[]).includes(n));
		const missing = rules.required.filter((n) => !played.has(n));
		if (wrong.length) problems.push(`${c.name}: plays semitones ${wrong} above the root, which are not in the chord`);
		if (missing.length) problems.push(`${c.name}: never plays semitones ${missing} above the root`);
	}
	assert.deepEqual(problems, []);
});

test('chord shapes are well formed and fit their diagram', () => {
	const problems: string[] = [];
	const ids = new Set<number>();
	for (const { id, name, root, frets, fingers, baseFret, barres } of chords) {
		const bad = (why: string) => problems.push(`${name}: ${why}`);
		if (ids.has(id)) bad(`duplicate id ${id}`);
		ids.add(id);
		if (!/^[A-G][#b]?$/.test(root)) bad(`root "${root}"`);
		if (frets.length !== 6 || fingers.length !== 6) bad('needs 6 strings');
		if (!Number.isInteger(baseFret) || baseFret < 1) bad(`baseFret ${baseFret}`);
		frets.forEach((f, s) => {
			if (f === null || f === 0) {
				if (fingers[s]) bad(`string ${s} has a finger but is not fretted`);
				if (f === 0 && baseFret > 1) bad(`string ${s} is open but the diagram starts at fret ${baseFret}`);
			} else {
				if (f < baseFret || f > baseFret + 4) bad(`fret ${f} is outside the window from fret ${baseFret}`);
				if (![1, 2, 3, 4].includes(fingers[s])) bad(`string ${s} is fretted without a finger`);
			}
		});
		for (const b of barres) {
			const span = frets.slice(b.from, b.to + 1);
			if (b.from >= b.to) bad(`barre ${b.from}-${b.to} spans no strings`);
			if (frets[b.from] !== b.fret || frets[b.to] !== b.fret) bad(`barre at fret ${b.fret} does not press its end strings`);
			if (fingers[b.from] !== fingers[b.to]) bad(`barre at fret ${b.fret} uses two fingers`);
			if (span.some((f) => f === null || f < b.fret)) bad(`barre at fret ${b.fret} crosses an open, muted or lower string`);
		}
	}
	assert.deepEqual(problems, []);
});

test('presets refer to chords that exist', () => {
	for (const p of chordPresets) for (const id of p.chordIds) assert.ok(chords.some((c) => c.id === id), `${p.name}: ${id}`);
});
