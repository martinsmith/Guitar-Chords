import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence, clickFor, positionAt, strumHighlight } from './timing.ts';
import { CUSTOM_PACK, defaults, loadSettings, packChordIds, setPackChordIds, streaks, type Settings } from './store.ts';
import { GROUPS, QUALITIES, chordPresets, chords, groupOf, intervals, rootPitch, shapeOf } from './chords.ts';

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
	assert.deepEqual([0, 1, 2, 4, 6].map((e) => clickFor(e, 2, false)), ['count-first', '', 'count', 'count', 'count']);
	assert.deepEqual([8, 9, 10, 12].map((e) => clickFor(e, 2, true)), ['accent', '', 'beat', 'accent']);
	assert.equal(clickFor(8, 2, false), '');
});

test('buildSequence: cycles in order, random never repeats back-to-back', () => {
	assert.deepEqual(buildSequence(['A', 'D', 'E'], 5, false), ['A', 'D', 'E', 'A', 'D']);
	assert.deepEqual(buildSequence(['A'], 3, true), ['A', 'A', 'A']);
	const seq = buildSequence(['A', 'D'], 50, true);
	assert.equal(seq.length, 50);
	seq.forEach((c, i) => i && assert.notEqual(c, seq[i - 1]));
});

test('strumHighlight: silent in the count-in, fades in on each beat then decays across the beat, never on the &', () => {
	const at = (eighths: number, bpm = 60) => strumHighlight(((eighths + 8) * 30) / bpm, bpm); // 8 count-in eighths first
	assert.deepEqual(strumHighlight(0, 60), { cell: 0, opacity: 0 });
	assert.deepEqual(at(-0.01), { cell: 0, opacity: 0 });
	assert.equal(at(0).opacity, 0);
	const rising = [0.02, 0.04, 0.06].map((e) => at(e).opacity);
	assert.ok(rising[0] > 0 && rising[0] < rising[1] && rising[1] < rising[2]);
	assert.ok(Math.abs(at(0.06).opacity - 1) < 1e-9, 'full by the end of the 30 ms fade-in at 60 BPM');
	const falling = [0.2, 0.5, 1, 1.5, 1.95].map((e) => at(e).opacity);
	assert.ok(falling.every((v, i) => v < 1 && (i === 0 || v < falling[i - 1])));
	assert.ok(falling[2] > 0.25, 'still clearly visible at the & of the beat');
	assert.ok(falling[4] < 0.1, 'all but gone when the next beat lands');
	assert.deepEqual([0.5, 1, 1.5, 1.95].map((e) => at(e).cell), [0, 0, 0, 0], 'stays on the beat cell, never moves to the &');
	assert.equal(at(2.04).cell, 2);
	assert.ok(at(2.06).opacity > 0.99);
	assert.equal(at(7.5).cell, 6);
	assert.equal(at(8.5).cell, 0);
	assert.ok(at(0.15, 240).opacity > 0.5 && at(1.9, 240).opacity < 0.1, 'attack shrinks with tempo, still spans the beat');
});

test('streaks: current and best', () => {
	assert.deepEqual(streaks([], '2026-12-26'), { current: 0, best: 0 });
	const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-24', '2026-12-25', '2026-12-25'];
	assert.deepEqual(streaks(days, '2026-12-25'), { current: 2, best: 3 });
	assert.deepEqual(streaks(days, '2026-12-26'), { current: 2, best: 3 });
	assert.deepEqual(streaks(days, '2026-12-27'), { current: 0, best: 3 });
	assert.deepEqual(streaks(['2026-12-31', '2027-01-01'], '2027-01-01'), { current: 2, best: 2 });
});

test('every chord shape plays only the notes of its chord, and the ones that define it', () => {
	const problems: string[] = [];
	for (const c of chords) {
		const rules = QUALITIES[c.quality];
		if (!rules) {
			problems.push(`${c.name}: no rule for quality "${c.quality}"`);
			continue;
		}
		const bass = c.bass ? (rootPitch(c.bass) - rootPitch(c.root) + 12) % 12 : undefined;
		const allowed: number[] = [...rules.allowed, ...(bass === undefined ? [] : [bass])];
		c.shapes.forEach((shape, i) => {
			const played = intervals(shape, c.root);
			const wrong = [...new Set(played)].filter((n) => !allowed.includes(n));
			const missing = rules.required.filter((n) => !played.includes(n));
			const at = `${c.name} shape ${i + 1}`;
			if (wrong.length) problems.push(`${at}: plays semitones ${wrong} above the root, which are not in the chord`);
			if (missing.length) problems.push(`${at}: never plays semitones ${missing} above the root`);
			if (bass !== undefined && played[0] !== bass) problems.push(`${at}: lowest note is not the bass ${c.bass}`);
		});
	}
	assert.deepEqual(problems, []);
});

test('chord shapes are well formed and fit their diagram', () => {
	const problems: string[] = [];
	const ids = new Set<number>();
	const names = new Set<string>();
	for (const { id, name, root, bass, shapes } of chords) {
		if (ids.has(id)) problems.push(`${name}: duplicate id ${id}`);
		if (names.has(name)) problems.push(`${name}: duplicate name`);
		ids.add(id);
		names.add(name);
		for (const note of [root, ...(bass ? [bass] : [])]) if (!/^[A-G][#b]?$/.test(note)) problems.push(`${name}: note "${note}"`);
		if (!shapes.length) problems.push(`${name}: no shapes`);
		const seen = new Set<string>();
		shapes.forEach(({ frets, fingers, baseFret, barres }, i) => {
			const bad = (why: string) => problems.push(`${name} shape ${i + 1}: ${why}`);
			if (seen.has(String(frets))) bad('same frets as an earlier shape');
			seen.add(String(frets));
			if (frets.length !== 6 || fingers.length !== 6) bad('needs 6 strings');
			if (!Number.isInteger(baseFret) || baseFret < 1) bad(`baseFret ${baseFret}`);
			frets.forEach((f, s) => {
				if (f === null || f === 0) {
					if (fingers[s]) bad(`string ${s} has a finger but is not fretted`);
				} else {
					if (f < baseFret || f > baseFret + 4) bad(`fret ${f} is outside the window from fret ${baseFret}`);
					if (![1, 2, 3, 4].includes(fingers[s])) bad(`string ${s} is fretted without a finger`);
				}
			});
			for (const b of barres) {
				const span = frets.slice(b.from, b.to + 1);
				if (b.from >= b.to) bad(`barre ${b.from}-${b.to} spans no strings`);
				const held = new Set(span.flatMap((f, k) => (f === b.fret ? [fingers[b.from + k]] : [])));
				if (!held.size) bad(`barre at fret ${b.fret} presses no string at that fret`);
				if (held.size > 1) bad(`barre at fret ${b.fret} uses ${held.size} fingers`);
				if (span.some((f) => f !== null && f < b.fret)) bad(`barre at fret ${b.fret} crosses an open or lower string`);
			}
		});
	}
	assert.deepEqual(problems, []);
});

test('presets refer to chords that exist', () => {
	for (const p of chordPresets) for (const id of p.chordIds) assert.ok(chords.some((c) => c.id === id), `${p.name}: ${id}`);
});

test('shapeOf: picked shape, with the default for missing or stale picks', () => {
	const c = chords.find((x) => x.name === 'C')!;
	assert.ok(c.shapes.length > 1);
	assert.equal(shapeOf(c, {}), c.shapes[0]);
	assert.equal(shapeOf(c, { [c.id]: 1 }), c.shapes[1]);
	assert.equal(shapeOf(c, { [c.id]: 99 }), c.shapes[0]);
});

test('library groups: every chord has a listed group, in the intended order', () => {
	assert.equal(GROUPS[0], 'Major');
	for (const c of chords) assert.ok((GROUPS as readonly string[]).includes(groupOf(c)), c.name);
});

test('packs: custom starts empty and is remembered while switching packs', () => {
	assert.equal(defaults.pack, CUSTOM_PACK);
	assert.deepEqual(packChordIds(defaults), []);
	let s: Settings = { ...defaults, ...setPackChordIds(defaults, [3, 9]) };
	s = { ...s, pack: 'blues' };
	assert.deepEqual(packChordIds(s), [10, 13, 14, 12]);
	s = { ...s, ...setPackChordIds(s, [10, 13]) };
	s = { ...s, pack: CUSTOM_PACK };
	assert.deepEqual(packChordIds(s), [3, 9]);
	assert.deepEqual(packChordIds({ ...s, pack: 'blues' }), [10, 13]);
	assert.deepEqual(packChordIds({ ...s, pack: 'beginner' }), [3, 9, 4, 7, 2]);
	assert.deepEqual(packChordIds({ ...s, pack: 'gone' }), []);
});

test('loadSettings: a saved flat chord list becomes the Custom Pack', () => {
	const store = new Map<string, string>();
	const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
	Object.assign(globalThis, { localStorage: ls });
	try {
		assert.deepEqual(packChordIds(loadSettings()), []);
		store.set('gp2-settings', JSON.stringify({ chordIds: [1, 4], bpm: 70 }));
		const old = loadSettings();
		assert.equal(old.pack, CUSTOM_PACK);
		assert.deepEqual(packChordIds(old), [1, 4]);
		assert.equal(old.bpm, 70);
		assert.equal('chordIds' in old, false);
		store.set('gp2-settings', JSON.stringify({ pack: 'blues', packs: { custom: [8] } }));
		assert.deepEqual(packChordIds(loadSettings()), [10, 13, 14, 12]);
		store.clear();
		store.set('guitar-practice-selected-chords', JSON.stringify([2, 5]));
		assert.deepEqual(packChordIds(loadSettings()), [2, 5]);
	} finally {
		delete (globalThis as { localStorage?: unknown }).localStorage;
	}
});
