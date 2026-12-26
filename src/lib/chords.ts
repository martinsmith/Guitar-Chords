import data from './data/chords.json' with { type: 'json' };

/** Semitones above the root. `required` leaves out the 5th where a voicing may drop it. Order sets the library groups. */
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
	aug: { group: 'Augmented', allowed: [0, 4, 8], required: [0, 4, 8] }
} as const;

export type Quality = keyof typeof QUALITIES;
export type Six<T> = [T, T, T, T, T, T];

/** One finger held flat across strings `from`..`to` (string indexes, low E = 0) at an absolute fret. */
export interface Barre {
	fret: number;
	from: number;
	to: number;
}

/** Strings run low E to high E, as on the fretboard and in tab. */
export interface ChordShape {
	/** Legacy id from the original library, kept so saved selections and presets still work. */
	id: number;
	root: string;
	quality: Quality;
	/** Absolute fret per string: 0 is open, null is muted. */
	frets: Six<number | null>;
	/** 1 index, 2 middle, 3 ring, 4 little, 0 none. */
	fingers: Six<number>;
	/** First fret in the diagram window; 1 means it starts at the nut. */
	baseFret: number;
	barres: Barre[];
}

export interface Chord extends ChordShape {
	name: string;
}

export const OPEN_STRINGS: Six<number> = [4, 9, 2, 7, 11, 4]; // E A D G B E as pitch classes, C = 0
const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function rootPitch(root: string) {
	return (LETTERS[root[0]] + (root[1] === '#' ? 1 : root[1] === 'b' ? 11 : 0)) % 12;
}

/** The distinct notes a shape sounds, as semitones above its root. */
export function intervals(chord: ChordShape) {
	const root = rootPitch(chord.root);
	return new Set(chord.frets.flatMap((f, s) => (f === null ? [] : [(OPEN_STRINGS[s] + f - root + 120) % 12])));
}

export const chords: Chord[] = (data as ChordShape[]).map((c) => ({ ...c, name: c.root + c.quality }));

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

