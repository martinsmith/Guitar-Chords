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

/** 0 = silent, 1 = click, 2 = accent. Count-in always clicks; in play, accent marks a chord change. */
export function clickFor(eighth: number, beatsPerChord: number, metronome: boolean): 0 | 1 | 2 {
	if (eighth % 2) return 0;
	if (eighth < COUNT_IN_EIGHTHS) return eighth === 0 ? 2 : 1;
	if (!metronome) return 0;
	return ((eighth - COUNT_IN_EIGHTHS) / 2) % beatsPerChord === 0 ? 2 : 1;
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
