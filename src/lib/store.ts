import { chordPresets } from './chords.ts';

export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
	/** The active pack: CUSTOM_PACK or a preset id. */
	pack: string;
	/** Chord ids per pack. Custom Pack lives only here; a preset appears once its chords are changed. */
	packs: Record<string, number[]>;
	/** Chord id -> index of the shape picked for it; missing means the default shape. */
	shapes: Record<number, number>;
	bpm: number;
	beatsPerChord: number;
	bars: number;
	metronome: boolean;
	random: boolean;
	pattern: string;
	lefty: boolean;
	accent: string;
	volume: number;
	theme: Theme;
}

export interface SessionLog {
	at: string; // ISO timestamp
	seconds: number;
	bars: number;
	bpm: number;
	chords: string[];
}

export const TEMPO = { min: 30, max: 240 };
export const BEATS_PER_CHORD = [2, 4, 8, 16];
export const BARS = [10, 20, 30, 50, 100];

export const CUSTOM_PACK = 'custom';

export const defaults: Settings = {
	pack: CUSTOM_PACK,
	packs: {},
	shapes: {},
	bpm: 90,
	beatsPerChord: 4,
	bars: 20,
	metronome: true,
	random: false,
	pattern: 'downs',
	lefty: false,
	accent: '#007AFF',
	volume: 0.8,
	theme: 'system'
};

/** The chords of the active pack, in practice order. */
export function packChordIds(s: Settings): number[] {
	return s.packs[s.pack] ?? chordPresets.find((p) => p.id === s.pack)?.chordIds ?? [];
}

/** Settings patch that changes the active pack's chords, leaving every other pack as it was. */
export function setPackChordIds(s: Settings, ids: number[]): Partial<Settings> {
	return { packs: { ...s.packs, [s.pack]: ids } };
}

// shortcut: accounts will replace localStorage with a server API; keep all persistence in this file.
const SETTINGS_KEY = 'gp2-settings';
const HISTORY_KEY = 'gp2-history';

function read<T>(key: string): T | null {
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : null;
	} catch {
		return null;
	}
}

/** Settings saved by the v1 (Svelte) app on the same domain, so nobody loses their setup. */
function fromV1(): Partial<Settings> {
	const get = (k: string) => localStorage.getItem(`guitar-practice-${k}`);
	const v1: Partial<Settings> = {};
	const chordIds = read<number[]>('guitar-practice-selected-chords');
	if (chordIds?.length) v1.packs = { [CUSTOM_PACK]: chordIds };
	if (get('tempo')) v1.bpm = Number(get('tempo'));
	if (get('beats-per-chord')) v1.beatsPerChord = Number(get('beats-per-chord'));
	if (get('duration')) v1.bars = Number(get('duration'));
	if (get('metronome')) v1.metronome = get('metronome') === 'true';
	if (get('randomized')) v1.random = get('randomized') === 'true';
	if (get('primary-color')) v1.accent = get('primary-color')!;
	return v1;
}

/** Settings saved before packs had one flat chord list; it becomes the Custom Pack. */
function fromFlatList({ chordIds, ...rest }: Partial<Settings> & { chordIds?: number[] }): Partial<Settings> {
	return chordIds && !rest.packs ? { ...rest, pack: CUSTOM_PACK, packs: { [CUSTOM_PACK]: chordIds } } : rest;
}

export function loadSettings(): Settings {
	const saved = read<Partial<Settings>>(SETTINGS_KEY);
	return { ...defaults, ...(saved ? fromFlatList(saved) : fromV1()) };
}

export function saveSettings(settings: Settings) {
	localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadHistory(): SessionLog[] {
	return read<SessionLog[]>(HISTORY_KEY) ?? [];
}

export function addSession(log: SessionLog): SessionLog[] {
	const history = [log, ...loadHistory()];
	localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
	return history;
}

export function clearAll() {
	localStorage.removeItem(SETTINGS_KEY);
	localStorage.removeItem(HISTORY_KEY);
	Object.keys(localStorage)
		.filter((k) => k.startsWith('guitar-practice-'))
		.forEach((k) => localStorage.removeItem(k));
}

/** Local calendar day, e.g. "2026-12-26". */
export const dayKey = (date: Date) => date.toLocaleDateString('en-CA');

const dayNumber = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / 86_400_000;

/** Current streak counts if the last practice was today or yesterday. */
export function streaks(days: string[], today: string): { current: number; best: number } {
	const nums = [...new Set(days.map(dayNumber))].sort((a, b) => a - b);
	let best = 0;
	let run = 0;
	nums.forEach((n, i) => {
		run = i > 0 && n - nums[i - 1] === 1 ? run + 1 : 1;
		best = Math.max(best, run);
	});
	const last = nums.at(-1);
	const current = last !== undefined && dayNumber(today) - last <= 1 ? run : 0;
	return { current, best };
}

export const formatTime = (total: number) => {
	const seconds = Math.round(total);
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	const s = seconds % 60;
	if (h) return `${h} h ${m} min`;
	if (m) return s ? `${m} min ${s} s` : `${m} min`;
	return `${s} s`;
};
