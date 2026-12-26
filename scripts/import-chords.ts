// Merges the Open Guitar Chords snapshot into src/lib/data/chords.json.
//   node scripts/import-chords.ts          use the snapshot in data/openguitarchords/
//   node scripts/import-chords.ts --fetch  download a fresh snapshot first
// Existing chords keep their id and first shape; their other shapes are refreshed from the snapshot.
// A new chord's first shape is its main entry in chords.json; the explorer file supplies the rest.
// New chords get the next free id. Output is sorted the way the library shows it.
import { readFileSync, writeFileSync } from 'node:fs';
import { GROUPS, QUALITIES, groupOf, rootPitch, type Barre, type ChordData, type Quality, type Shape } from '../src/lib/chords.ts';

const SOURCE = 'https://openguitarchords.com/data/';
const SNAPSHOT = new URL('../data/openguitarchords/', import.meta.url);
const OUTPUT = new URL('../src/lib/data/chords.json', import.meta.url);
const FILES = ['chords.json', 'fretboard-explorer.json'];

interface OgcShape {
	frets: (number | 'x')[];
	fingers: number[];
	baseFret: number;
	barres: Barre[];
}
interface OgcChord extends OgcShape {
	symbol: string;
	root: string;
	quality: string;
}

if (process.argv.includes('--fetch')) {
	for (const file of FILES) {
		const res = await fetch(SOURCE + file);
		if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
		writeFileSync(new URL(file, SNAPSHOT), await res.text());
	}
}

const read = (file: URL) => JSON.parse(readFileSync(file, 'utf8'));
const ogc: OgcChord[] = read(new URL('chords.json', SNAPSHOT)).chords;
const explorer: Record<string, { voicings: OgcShape[] }> = read(new URL('fretboard-explorer.json', SNAPSHOT)).chords;
const existing: ChordData[] = read(OUTPUT);

/** A finger number on an open or muted string means nothing, so it is cleared (and reported). */
const toShape = (symbol: string, { frets, fingers, baseFret, barres }: OgcShape): Shape => {
	const f = frets.map((v) => (v === 'x' ? null : v)) as Shape['frets'];
	const cleared = fingers.flatMap((g, s) => (g && !f[s] ? [s] : []));
	if (cleared.length) console.warn(`${symbol} ${frets.join('-')}: cleared finger on unfretted string ${cleared.join(', ')}`);
	return {
		frets: f,
		fingers: fingers.map((g, s) => (f[s] ? g : 0)) as Shape['fingers'],
		baseFret,
		barres: barres.map(({ fret, from, to }) => ({ fret, from, to }))
	};
};
const same = (a: Shape, b: Shape) => JSON.stringify(a.frets) === JSON.stringify(b.frets);

/** "Gmaj7/B" with root "G" -> quality "maj7", bass "B". */
function parse(c: OgcChord): { quality: Quality; bass?: string } {
	const [suffix, bass] = c.symbol.slice(c.root.length).split('/');
	const quality = (c.quality === 'slash' ? suffix : c.quality === 'major' ? '' : c.quality === 'minor' ? 'm' : c.quality) as Quality;
	if (!(quality in QUALITIES)) throw new Error(`${c.symbol}: unknown quality "${quality}"`);
	return bass ? { quality, bass } : { quality };
}

const nameOf = (c: { root: string; quality: string; bass?: string }) => c.root + c.quality + (c.bass ? `/${c.bass}` : '');
const byName = new Map(existing.map((c) => [nameOf(c), c]));
let nextId = Math.max(...existing.map((c) => c.id)) + 1;

const merged = ogc.map((c): ChordData => {
	const { quality, bass } = parse(c);
	const voicings = (explorer[`${c.root}|${c.quality}`]?.voicings ?? []).map((v) => toShape(c.symbol, v));
	const old = byName.get(nameOf({ root: c.root, quality, bass }));
	const first = old?.shapes[0] ?? toShape(c.symbol, c);
	const shapes = [first, ...voicings.filter((v) => !same(v, first))];
	return { id: old?.id ?? nextId++, root: c.root, quality, ...(bass ? { bass } : {}), shapes };
});

const dropped = existing.filter((c) => !merged.some((m) => m.id === c.id));
if (dropped.length) throw new Error(`Not in the snapshot, so they would be lost: ${dropped.map(nameOf).join(', ')}`);

const qualities = Object.keys(QUALITIES);
merged.sort(
	(a, b) =>
		GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)) ||
		rootPitch(a.root) - rootPitch(b.root) ||
		qualities.indexOf(a.quality) - qualities.indexOf(b.quality) ||
		nameOf(a).localeCompare(nameOf(b))
);

writeFileSync(OUTPUT, `[\n${merged.map((c) => `\t${JSON.stringify(c)}`).join(',\n')}\n]\n`);
const shapes = merged.reduce((n, c) => n + c.shapes.length, 0);
console.log(`${merged.length} chords (${merged.length - existing.length} new), ${shapes} shapes -> src/lib/data/chords.json`);
