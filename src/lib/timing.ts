export const BEATS_PER_BAR = 4;
export const COUNT_IN_BEATS = 4;
const COUNT_IN_EIGHTHS = COUNT_IN_BEATS * 2;

export type Position =
	| { phase: 'countIn'; eighth: number; countdown: number }
	| {
			phase: 'play' | 'done';
			eighth: number;
			beat: number;
			bar: number;
			chord: number;
			beatInChord: number;
			eighthInBar: number;
	  };

export const totalEighths = (totalBeats: number) => COUNT_IN_EIGHTHS + totalBeats * 2;

/** Where the session is, `elapsed` seconds after the first count-in click. Everything is 8th-note based. */
export function positionAt(elapsed: number, bpm: number, beatsPerChord: number, totalBeats: number): Position {
	const eighth = Math.max(0, Math.floor((elapsed * bpm) / 30));
	if (eighth < COUNT_IN_EIGHTHS) {
		return { phase: 'countIn', eighth, countdown: COUNT_IN_BEATS - Math.floor(eighth / 2) };
	}
	const k = eighth - COUNT_IN_EIGHTHS;
	const beat = Math.floor(k / 2);
	return {
		phase: beat >= totalBeats ? 'done' : 'play',
		eighth,
		beat,
		bar: Math.floor(beat / BEATS_PER_BAR),
		chord: Math.floor(beat / beatsPerChord),
		beatInChord: beat % beatsPerChord,
		eighthInBar: k % (BEATS_PER_BAR * 2)
	};
}

/** '' is silent. The count-in has its own sound and always plays; in play, accent marks a chord change. */
export type Click = '' | 'beat' | 'accent' | 'count' | 'count-first';

export function clickFor(eighth: number, beatsPerChord: number, metronome: boolean): Click {
	if (eighth % 2) return '';
	if (eighth < COUNT_IN_EIGHTHS) return eighth === 0 ? 'count-first' : 'count';
	if (!metronome) return '';
	return ((eighth - COUNT_IN_EIGHTHS) / 2) % beatsPerChord === 0 ? 'accent' : 'beat';
}

const STRUM_CELLS = BEATS_PER_BAR * 2;
const ATTACK = 0.03; // seconds to fade in, shortened at fast tempos
const DECAY = 4; // e-foldings over the rest of the 8th, so it has all but gone when the next strum lands

/**
 * The strum highlight `elapsed` seconds after the first count-in click: which cell (0-7) and how visible it is.
 * It appears at the moment of each strum with a quick fade-in, then dies away like the sound of the strum.
 * The '&' strums are weaker than the downbeats. Nothing shows during the count-in.
 */
export function strumHighlight(elapsed: number, bpm: number) {
	const eighths = (elapsed * bpm) / 30 - COUNT_IN_EIGHTHS;
	if (eighths < 0) return { cell: 0, opacity: 0 };
	const whole = Math.floor(eighths);
	const attack = Math.min(ATTACK * bpm / 30, 0.15); // as a share of the 8th
	const t = eighths - whole;
	const level = t < attack ? t / attack : Math.exp((-DECAY * (t - attack)) / (1 - attack));
	return { cell: whole % STRUM_CELLS, opacity: level * (whole % 2 ? 0.55 : 1) };
}

/** Chord order for the whole session. Random never repeats the same chord twice in a row. */
export function buildSequence<T>(items: T[], slots: number, random: boolean, rand = Math.random): T[] {
	if (!random || items.length < 2) return Array.from({ length: slots }, (_, i) => items[i % items.length]);
	const seq: T[] = [];
	for (let i = 0; i < slots; i++) {
		const options = items.filter((item) => item !== seq[i - 1]);
		seq.push(options[Math.floor(rand() * options.length)]);
	}
	return seq;
}

export type Stroke = 'D' | 'U' | '';
export interface StrumPattern {
	id: string;
	name: string;
	strokes: Stroke[] | null; // 8 eighth-note slots per bar
}

export const strumPatterns: StrumPattern[] = [
	{ id: 'none', name: 'None', strokes: null },
	{ id: 'downs', name: 'Down strums', strokes: ['D', '', 'D', '', 'D', '', 'D', ''] },
	{ id: 'eighths', name: 'Down–up', strokes: ['D', 'U', 'D', 'U', 'D', 'U', 'D', 'U'] },
	{ id: 'folk', name: 'Folk (D DU UDU)', strokes: ['D', '', 'D', 'U', '', 'U', 'D', 'U'] },
	{ id: 'offbeat', name: 'Off-beat (reggae)', strokes: ['', 'U', '', 'U', '', 'U', '', 'U'] }
];
