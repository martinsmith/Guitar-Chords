import data from './data/chords.json' with { type: 'json' };

/** Semitones above the root. `required` leaves out the 5th where a voicing may drop it. */
export const QUALITIES = {
	'': { group: 'Major', allowed: [0, 4, 7], required: [0, 4] },
	m: { group: 'Minor', allowed: [0, 3, 7], required: [0, 3] },
	'7': { group: 'Dominant 7th', allowed: [0, 4, 7, 10], required: [0, 4, 10] },
	maj7: { group: 'Major 7th', allowed: [0, 4, 7, 11], required: [0, 4, 11] },
	m7: { group: 'Minor 7th', allowed: [0, 3, 7, 10], required: [0, 3, 10] },
	sus4: { group: 'Suspended', allowed: [0, 5, 7], required: [0, 5] },
	sus2: { group: 'Suspended', allowed: [0, 2, 7], required: [0, 2] },
	add9: { group: 'Add9', allowed: [0, 2, 4, 7], required: [0, 2, 4] },
	'5': { group: 'Power chords', allowed: [0, 7], required: [0, 7] },
	'6': { group: '6th', allowed: [0, 4, 7, 9], required: [0, 4, 9] },
	m6: { group: '6th', allowed: [0, 3, 7, 9], required: [0, 3, 9] },
	dim: { group: 'Diminished', allowed: [0, 3, 6], required: [0, 3, 6] },
	aug: { group: 'Augmented', allowed: [0, 4, 8], required: [0, 4, 8] },
	'7sus4': { group: 'Suspended', allowed: [0, 5, 7, 10], required: [0, 5, 10] },
	m7b5: { group: 'Extended and altered', allowed: [0, 3, 6, 10], required: [0, 3, 6, 10] },
	m9: { group: 'Extended and altered', allowed: [0, 2, 3, 7, 10], required: [0, 2, 3, 10] }
} as const;

export const SLASH_GROUP = 'Slash chords';

/** Library order. Listed explicitly: object keys such as '5' and '7' would otherwise sort first. */
export const GROUPS = [
	'Major',
	'Minor',
	'Dominant 7th',
	'Major 7th',
	'Minor 7th',
	'Suspended',
	'Add9',
	'Power chords',
	'6th',
	'Diminished',
	'Augmented',
	'Extended and altered',
	SLASH_GROUP
] as const;

export function groupOf(chord: ChordData) {
	return chord.bass ? SLASH_GROUP : QUALITIES[chord.quality].group;
}

export type Quality = keyof typeof QUALITIES;
export type Six<T> = [T, T, T, T, T, T];

/** One finger held flat across strings `from`..`to` (string indexes, low E = 0) at an absolute fret.
 * Strings in the span may be fretted higher by other fingers, or muted, but never open. */
export interface Barre {
	fret: number;
	from: number;
	to: number;
}

/** One way to finger a chord. Strings run low E to high E, as on the fretboard and in tab. */
export interface Shape {
	/** Absolute fret per string: 0 is open, null is muted. */
	frets: Six<number | null>;
	/** 1 index, 2 middle, 3 ring, 4 little, 0 none. */
	fingers: Six<number>;
	/** First fret in the diagram window; 1 means it starts at the nut. */
	baseFret: number;
	barres: Barre[];
}

export interface ChordData {
	/** Ids 1-72 come from the original library, so saved selections and presets still work. */
	id: number;
	root: string;
	quality: Quality;
	/** Bass note of a slash chord, such as the B in G/B. */
	bass?: string;
	/** The first shape is the default; the import script refreshes the rest. */
	shapes: Shape[];
}

export interface Chord extends ChordData {
	name: string;
}

export const OPEN_STRINGS: Six<number> = [4, 9, 2, 7, 11, 4]; // E A D G B E as pitch classes, C = 0
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function rootPitch(root: string) {
	return (LETTERS[root[0]] + (root[1] === '#' ? 1 : root[1] === 'b' ? 11 : 0)) % 12;
}

/** The notes a shape sounds from low to high string, as semitones above `root`. */
export function intervals(shape: Shape, root: string) {
	const r = rootPitch(root);
	return shape.frets.flatMap((f, s) => (f === null ? [] : [(OPEN_STRINGS[s] + f - r + 120) % 12]));
}

export const chords: Chord[] = (data as ChordData[]).map((c) => ({ ...c, name: c.root + c.quality + (c.bass ? `/${c.bass}` : '') }));

/** The finger holding a barre: the one on the barre's lowest string that sounds at the barre's fret. */
export function barreFinger({ frets, fingers }: Shape, b: Barre) {
	for (let s = b.from; s <= b.to; s++) if (frets[s] === b.fret) return fingers[s];
	return 0;
}

/** The shape the player picked for a chord, falling back to the default if the pick no longer exists. */
export function shapeOf(chord: Chord, picks: Record<number, number>) {
	return chord.shapes[picks[chord.id]] ?? chord.shapes[0];
}

export interface ChordPreset {
	id: string;
	name: string;
	description: string;
	chordIds: number[];
	icon: string;
}

export const chordPresets: ChordPreset[] = [
	{
		id: 'beginner',
		name: 'Beginner Pack',
		description: 'Perfect for starting out',
		chordIds: [3, 9, 4, 7, 2], // C, G, D, Em, Am
		icon: '🎸'
	},
	{
		id: 'blues',
		name: 'Blues Pack',
		description: 'Classic blues progression',
		chordIds: [10, 13, 14, 12], // A7, D7, E7, C7
		icon: '🎵'
	},
	{
		id: 'major',
		name: 'Major Chords',
		description: 'All major chords',
		chordIds: [1, 3, 4, 6, 8, 9], // A, C, D, E, F, G
		icon: '☀️'
	},
	{
		id: 'minor',
		name: 'Minor Chords',
		description: 'All minor chords',
		chordIds: [2, 5, 7], // Am, Dm, Em
		icon: '🌙'
	},
	{
		id: 'seventh',
		name: '7th Chords',
		description: 'Dominant seventh chords',
		chordIds: [10, 11, 12, 13, 14, 15], // A7, B7, C7, D7, E7, G7
		icon: '🎹'
	}
];

