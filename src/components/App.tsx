import { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { GROUPS, chordPresets, groupOf, shapeOf, chords as allChords, type Chord } from '../lib/chords.ts';
import {
	addSession,
	BARS,
	BEATS_PER_CHORD,
	clearAll,
	CUSTOM_PACK,
	dayKey,
	defaults,
	formatTime,
	loadHistory,
	loadSettings,
	packChordIds,
	saveSettings,
	setPackChordIds,
	streaks,
	TEMPO,
	type SessionLog,
	type Settings,
	type Theme
} from '../lib/store.ts';
import { BEATS_PER_BAR, strumPatterns } from '../lib/timing.ts';
import { ChordDiagram, FretboardDefs } from './ChordDiagram.tsx';
import { Session } from './Session.tsx';
import { Group, Icon, LargeTitle, Segmented, Switch } from './ui.tsx';

type Tab = 'practice' | 'library' | 'history' | 'settings';
type Update = (patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) => void;

const byId = new Map(allChords.map((c) => [c.id, c]));
const TABS: { id: Tab; label: string }[] = [
	{ id: 'practice', label: 'Practice' },
	{ id: 'library', label: 'Library' },
	{ id: 'history', label: 'History' },
	{ id: 'settings', label: 'Settings' }
];

export default function App() {
	const [settings, setSettings] = useState(loadSettings);
	const [history, setHistory] = useState(loadHistory);
	const [tab, setTab] = useState<Tab>('practice');
	const [audio, setAudio] = useState<AudioContext | null>(null);
	const [leaving, setLeaving] = useState(false);

	useEffect(() => saveSettings(settings), [settings]);
	useEffect(() => document.documentElement.style.setProperty('--tint', settings.accent), [settings.accent]);
	useEffect(() => {
		const system = matchMedia('(prefers-color-scheme: dark)');
		const apply = () => applyTheme(settings.theme, system.matches);
		apply();
		system.addEventListener('change', apply);
		return () => system.removeEventListener('change', apply);
	}, [settings.theme]);

	const update: Update = (patch) => setSettings((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
	const selected = packChordIds(settings).map((id) => byId.get(id)).filter((c): c is Chord => !!c);

	const start = () => {
		// Created inside the tap so iOS allows sound.
		const ctx = new AudioContext();
		ctx.resume();
		setAudio(ctx);
	};

	const closeSession = () => {
		if (leaving) return;
		setLeaving(true);
		setTimeout(() => {
			setAudio(null);
			setLeaving(false);
		}, 220);
	};

	return (
		<>
			<FretboardDefs />
			<main key={tab} className="screen" inert={!!audio}>
				{tab === 'practice' && <PracticeTab settings={settings} chords={selected} update={update} onStart={start} onAdd={() => setTab('library')} />}
				{tab === 'library' && <LibraryTab settings={settings} update={update} />}
				{tab === 'history' && <HistoryTab history={history} />}
				{tab === 'settings' && (
					<SettingsTab
						settings={settings}
						update={update}
						onReset={() => {
							clearAll();
							setSettings(defaults);
							setHistory([]);
						}}
					/>
				)}
			</main>
			<nav className="tabbar" aria-label="Sections" inert={!!audio}>
				{TABS.map((t) => (
					<button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
						<Icon name={t.id} />
						<span>{t.label}</span>
					</button>
				))}
			</nav>
			{audio && (
				<Session
					ctx={audio}
					settings={settings}
					chords={selected}
					onLog={(log) => setHistory(addSession(log))}
					leaving={leaving}
					onClose={closeSession}
					streak={streaks(history.map((h) => dayKey(new Date(h.at))), dayKey(new Date())).current}
				/>
			)}
		</>
	);
}

/** Keep in step with the inline script in index.astro. */
function applyTheme(theme: Theme, systemDark: boolean) {
	const dark = theme === 'dark' || (theme === 'system' && systemDark);
	document.documentElement.dataset.theme = dark ? 'dark' : 'light';
	document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = dark ? '#000000' : '#F2F2F7';
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function PracticeTab({
	settings,
	chords,
	update,
	onStart,
	onAdd
}: {
	settings: Settings;
	chords: Chord[];
	update: Update;
	onStart: () => void;
	onAdd: () => void;
}) {
	const { bpm, bars } = settings;
	const [picking, setPicking] = useState<Chord | null>(null);
	const move = (from: number, to: number) =>
		update((s) => {
			const ids = [...packChordIds(s)];
			ids.splice(to, 0, ...ids.splice(from, 1));
			return setPackChordIds(s, ids);
		});
	const setBpm = (v: number) => update({ bpm: Math.min(TEMPO.max, Math.max(TEMPO.min, v)) });

	/** Collapses the row first, then drops the chord, so the rows below glide up instead of jumping. */
	const remove = (e: React.MouseEvent<HTMLButtonElement>, id: number) => {
		const row = e.currentTarget.closest('li')!;
		const drop = () => update((s) => setPackChordIds(s, packChordIds(s).filter((x) => x !== id)));
		if (row.classList.contains('removing')) return;
		row.classList.add('removing');
		const frames: Keyframe[] = reducedMotion()
			? [{ opacity: 1 }, { opacity: 0 }]
			: [
					{ height: `${row.offsetHeight}px`, opacity: 1, transform: 'none' },
					{ height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, transform: 'translateX(-24px)' }
				];
		row.animate(frames, { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).onfinish = () => flushSync(drop);
	};

	/**
	 * The held row follows the finger and the others slide aside to make room.
	 * The order is only committed on release, in the same frame the transforms are cleared.
	 */
	const drag = (e: React.PointerEvent<HTMLButtonElement>, index: number) => {
		const handle = e.currentTarget;
		const row = handle.closest('li')!;
		const list = row.parentElement!;
		const rows = [...list.querySelectorAll<HTMLElement>(':scope > li.row')];
		const slot = row.offsetHeight;
		const startY = e.clientY;
		let to = index;
		handle.setPointerCapture(e.pointerId);
		row.classList.add('dragging');
		list.classList.add('sorting');
		const onMove = (ev: PointerEvent) => {
			const dy = Math.min((rows.length - 1 - index) * slot, Math.max(-index * slot, ev.clientY - startY));
			row.style.transform = `translateY(${dy}px)`;
			to = index + Math.round(dy / slot);
			rows.forEach((r, j) => {
				if (r === row) return;
				const shift = j > index && j <= to ? -slot : j < index && j >= to ? slot : 0;
				r.style.transform = shift ? `translateY(${shift}px)` : '';
			});
		};
		const onUp = () => {
			handle.removeEventListener('pointermove', onMove);
			row.style.transition = 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1), scale 160ms cubic-bezier(0.23, 1, 0.32, 1), box-shadow 160ms';
			row.style.transform = `translateY(${(to - index) * slot}px)`;
			row.classList.remove('dragging');
			const settle = () => {
				if (to !== index) flushSync(() => move(index, to));
				list.classList.remove('sorting');
				rows.forEach((r) => (r.style.transform = r.style.transition = ''));
			};
			if (reducedMotion()) settle();
			else setTimeout(settle, 200);
		};
		handle.addEventListener('pointermove', onMove);
		handle.addEventListener('pointerup', onUp, { once: true });
		handle.addEventListener('pointercancel', onUp, { once: true });
	};

	return (
		<>
			<LargeTitle title="Practice" />

			<div className="presets" role="group" aria-label="Chord packs">
				{PACKS.map((p) => (
					<button key={p.id} type="button" className="pill" aria-pressed={p.id === settings.pack} onClick={() => update({ pack: p.id })}>
						{p.name}
					</button>
				))}
			</div>

			<Group
				header={`${packName(settings.pack)} (${chords.length})`}
				footer={
					!chords.length
						? 'Add chords from the library, or choose a pack above.'
						: settings.random
							? 'Random order is on, so chords play in a shuffled order.'
							: 'Drag the handle to change the order.'
				}
			>
				<ul className="chord-list">
					{chords.map((c, i) => (
						<li key={c.id} className="row">
							<button type="button" className="remove" aria-label={`Remove ${c.name}`} onClick={(e) => remove(e, c.id)}>
								<Icon name="minus" size={14} />
							</button>
							<ChordDiagram name={c.name} shape={shapeOf(c, settings.shapes)} lefty={settings.lefty} size={46} />
							<span className="grow chord-name">
								{c.name}
								{c.shapes.length > 1 && (
									<button type="button" className="shape-link" onClick={() => setPicking(c)}>
										Shape {c.shapes.indexOf(shapeOf(c, settings.shapes)) + 1} of {c.shapes.length}
									</button>
								)}
							</span>
							<button
								type="button"
								className="grip"
								aria-label={`Move ${c.name}. Use up and down arrow keys`}
								onPointerDown={(e) => drag(e, i)}
								onKeyDown={(e) => {
									const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0);
									if (to !== i && to >= 0 && to < chords.length) {
										e.preventDefault();
										move(i, to);
									}
								}}
							>
								<Icon name="grip" size={20} />
							</button>
						</li>
					))}
					<li className="add-item">
						<button type="button" className="row add" onClick={onAdd}>
							<span className="add-icon">
								<Icon name="plus" size={18} />
							</span>
							Add chords
						</button>
					</li>
				</ul>
			</Group>

			{picking && <ShapePicker chord={picking} settings={settings} update={update} onClose={() => setPicking(null)} />}

			<Group header="Tempo">
				<div className="row tempo">
					<button type="button" className="round" aria-label="Slower" onClick={() => setBpm(bpm - 1)}>
						<Icon name="minus" size={18} />
					</button>
					<output aria-live="polite">
						<strong>{bpm}</strong> BPM
					</output>
					<button type="button" className="round" aria-label="Faster" onClick={() => setBpm(bpm + 1)}>
						<Icon name="plus" size={18} />
					</button>
				</div>
				<div className="row">
					<input type="range" aria-label="Tempo" min={TEMPO.min} max={TEMPO.max} value={bpm} onChange={(e) => setBpm(+e.target.value)} />
				</div>
			</Group>

			<Group header="Beats per chord">
				<div className="row">
					<Segmented label="Beats per chord" options={BEATS_PER_CHORD} value={settings.beatsPerChord} onChange={(v) => update({ beatsPerChord: v })} />
				</div>
			</Group>

			<Group header="Length in bars" footer={`${bars} bars at ${bpm} BPM takes about ${formatTime((bars * BEATS_PER_BAR * 60) / bpm)}.`}>
				<div className="row">
					<Segmented label="Length in bars" options={BARS} value={bars} onChange={(v) => update({ bars: v })} />
				</div>
			</Group>

			<Group>
				<label className="row">
					<span className="grow">Strumming pattern</span>
					<select value={settings.pattern} onChange={(e) => update({ pattern: e.target.value })}>
						{strumPatterns.map((p) => (
							<option key={p.id} value={p.id}>
								{p.name}
							</option>
						))}
					</select>
				</label>
				<Switch label="Metronome" checked={settings.metronome} onChange={(v) => update({ metronome: v })} />
				<Switch label="Random order" checked={settings.random} onChange={(v) => update({ random: v })} />
			</Group>

			<div className="start-bar">
				<button type="button" className="btn-primary" disabled={!chords.length} onClick={onStart}>
					<Icon name="play" size={20} /> {chords.length ? 'Start practice' : 'Add a chord to start'}
				</button>
			</div>
		</>
	);
}

const PACKS = [{ id: CUSTOM_PACK, name: 'Custom Pack' }, ...chordPresets];
const packName = (id: string) => PACKS.find((p) => p.id === id)?.name ?? 'Custom Pack';

/** Bottom sheet listing every shape of a chord. A native dialog gives focus trapping and Esc to close. */
function ShapePicker({ chord, settings, update, onClose }: { chord: Chord; settings: Settings; update: Update; onClose: () => void }) {
	const ref = useRef<HTMLDialogElement>(null);
	const current = shapeOf(chord, settings.shapes);
	useEffect(() => {
		ref.current?.showModal();
		ref.current?.focus(); // the sheet itself, announced by its title, rather than a ringed Done button
	}, []);
	const pick = (i: number) => {
		update((s) => ({ shapes: { ...s.shapes, [chord.id]: i } }));
		ref.current?.close();
	};

	return (
		<dialog ref={ref} className="sheet" tabIndex={-1} aria-labelledby="shape-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
			<header className="sheet-bar">
				<h2 id="shape-title">{chord.name} shapes</h2>
				<button type="button" className="text-button" onClick={() => ref.current?.close()}>
					Done
				</button>
			</header>
			<div className="chord-grid">
				{chord.shapes.map((shape, i) => (
					<button key={i} type="button" className="chord-card" aria-pressed={shape === current} onClick={() => pick(i)}>
						<span className="chord-card-name">Shape {i + 1}</span>
						<ChordDiagram name={`${chord.name} shape ${i + 1}`} shape={shape} lefty={settings.lefty} size={96} />
						{shape === current && (
							<span className="badge" aria-hidden>
								<Icon name="check" size={14} />
							</span>
						)}
					</button>
				))}
			</div>
		</dialog>
	);
}

function LibraryTab({ settings, update }: { settings: Settings; update: Update }) {
	const [query, setQuery] = useState('');
	const groups = useMemo(() => {
		const q = query.trim().toLowerCase();
		const matches = allChords.filter((c) => c.name.toLowerCase().includes(q));
		return GROUPS.map((name) => [name, matches.filter((c) => groupOf(c) === name)] as const).filter(([, list]) => list.length);
	}, [query]);
	const toggle = (id: number) =>
		update((s) => {
			const ids = packChordIds(s);
			return setPackChordIds(s, ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
		});
	const inPack = packChordIds(settings);

	return (
		<>
			<LargeTitle title="Library">
				<label className="search">
					<Icon name="search" size={16} />
					<input type="search" placeholder="Search chords" aria-label="Search chords" value={query} onChange={(e) => setQuery(e.target.value)} />
				</label>
				<p className="subtitle">
					{inPack.length} in {packName(settings.pack)} · tap a chord to add or remove it
				</p>
			</LargeTitle>
			{groups.map(([name, list]) => (
				<section key={name} className="group">
					<h2 className="group-header">{name}</h2>
					<div className="chord-grid">
						{list.map((c) => {
							const on = inPack.includes(c.id);
							return (
								<button key={c.id} type="button" className="chord-card" aria-pressed={on} aria-label={c.name} onClick={() => toggle(c.id)}>
									<span className="chord-card-name">{c.name}</span>
									<ChordDiagram name={c.name} shape={shapeOf(c, settings.shapes)} lefty={settings.lefty} size={96} />
									{on && (
										<span className="badge" aria-hidden>
											<Icon name="check" size={14} />
										</span>
									)}
								</button>
							);
						})}
					</div>
				</section>
			))}
			{!groups.length && <p className="empty">No chords match “{query}”.</p>}
		</>
	);
}

function HistoryTab({ history }: { history: SessionLog[] }) {
	const today = new Date();
	const days = history.map((h) => dayKey(new Date(h.at)));
	const { current, best } = streaks(days, dayKey(today));
	const practiced = new Set(days);
	const week = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i));
	const total = history.reduce((sum, h) => sum + h.seconds, 0);

	return (
		<>
			<LargeTitle title="History" />
			<div className="stats">
				<div className="stat lead">
					<span className="stat-label">Current streak</span>
					<strong>{current}</strong> {current === 1 ? 'day' : 'days'}
				</div>
				<div className="stat">
					<span className="stat-label">Best streak</span>
					<strong>{best}</strong> {best === 1 ? 'day' : 'days'}
				</div>
				<div className="stat">
					<span className="stat-label">Practice time</span>
					<strong>{formatTime(total)}</strong>
				</div>
				<div className="stat">
					<span className="stat-label">Sessions</span>
					<strong>{history.length}</strong>
				</div>
			</div>
			<Group header="Last 7 days">
				<ol className="week">
					{week.map((d) => {
						const on = practiced.has(dayKey(d));
						return (
							<li key={dayKey(d)} className={on ? 'on' : ''}>
								<span className="dot" aria-hidden>
									{on && <Icon name="check" size={14} />}
								</span>
								<span>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
								<span className="sr-only">
									{d.toLocaleDateString(undefined, { weekday: 'long' })}: {on ? 'practised' : 'no practice'}
								</span>
							</li>
						);
					})}
				</ol>
			</Group>
			<Group header="Recent sessions">
				{history.length ? (
					<ul>
						{history.slice(0, 30).map((h) => (
							<li key={h.at} className="row session-row">
								<div className="grow">
									<div>{h.chords.join(' · ')}</div>
									<div className="secondary">
										{new Date(h.at).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
									</div>
								</div>
								<div className="secondary right">
									{formatTime(h.seconds)}
									<br />
									{h.bpm} BPM
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="row secondary">No sessions yet. Finish a session and it will appear here.</p>
				)}
			</Group>
		</>
	);
}

const COLORS = [
	['Blue', '#007AFF'],
	['Indigo', '#5856D6'],
	['Purple', '#AF52DE'],
	['Pink', '#FF2D55'],
	['Red', '#FF3B30'],
	['Orange', '#FF9500'],
	['Green', '#34C759'],
	['Teal', '#30B0C7']
];

const THEMES: readonly Theme[] = ['system', 'light', 'dark'];

function SettingsTab({ settings, update, onReset }: { settings: Settings; update: Update; onReset: () => void }) {
	return (
		<>
			<LargeTitle title="Settings" />
			<Group header="Appearance" footer="System follows your device's light or dark setting.">
				<div className="row">
					<Segmented
						label="Appearance"
						options={THEMES}
						value={settings.theme}
						onChange={(v) => update({ theme: v })}
						format={(v) => v[0].toUpperCase() + v.slice(1)}
					/>
				</div>
			</Group>
			<Group footer="Flips the chord diagrams so the low E string is on the right.">
				<Switch label="Left-handed" checked={settings.lefty} onChange={(v) => update({ lefty: v })} />
			</Group>
			<Group header="Accent colour">
				<div className="row swatches" role="radiogroup" aria-label="Accent colour">
					{COLORS.map(([name, hex]) => (
						<button
							key={hex}
							type="button"
							role="radio"
							aria-checked={settings.accent.toUpperCase() === hex}
							aria-label={name}
							style={{ background: hex }}
							onClick={() => update({ accent: hex })}
						/>
					))}
				</div>
			</Group>
			<Group header="Metronome volume">
				<div className="row">
					<Icon name="mute" size={18} />
					<input
						type="range"
						aria-label="Metronome volume"
						min={0}
						max={1}
						step={0.05}
						value={settings.volume}
						onChange={(e) => update({ volume: +e.target.value })}
					/>
					<Icon name="sound" size={18} />
				</div>
			</Group>
			<Group
				footer={
					<>
						Guitar Practice 2.0 · Chord shapes from{' '}
						<a href="https://openguitarchords.com" target="_blank" rel="noopener">
							Open Guitar Chords
						</a>
					</>
				}
			>
				<button
					type="button"
					className="row destructive"
					onClick={() => confirm('Reset all settings and delete your practice history?') && onReset()}
				>
					Reset settings and history
				</button>
			</Group>
		</>
	);
}
