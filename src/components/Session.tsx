import { useEffect, useRef, useState } from 'react';
import { ClickTrack } from '../lib/audio.ts';
import { shapeOf, type Chord } from '../lib/chords.ts';
import { formatTime, type SessionLog, type Settings } from '../lib/store.ts';
import { BEATS_PER_BAR, buildSequence, clickFor, positionAt, strumHighlight, strumPatterns, totalEighths, type Position } from '../lib/timing.ts';
import { ChordDiagram } from './ChordDiagram.tsx';
import { Icon } from './ui.tsx';

interface Props {
	ctx: AudioContext;
	settings: Settings;
	chords: Chord[];
	streak: number;
	leaving: boolean;
	onLog: (log: SessionLog) => void;
	onClose: () => void;
}

export function Session({ ctx, settings, chords, streak, leaving, onLog, onClose }: Props) {
	const { bpm, beatsPerChord, bars, lefty } = settings;
	const totalBeats = bars * BEATS_PER_BAR;
	const [sequence] = useState(() => buildSequence(chords, Math.ceil(totalBeats / beatsPerChord), settings.random));
	const strokes = strumPatterns.find((p) => p.id === settings.pattern)?.strokes;

	const [pos, setPos] = useState<Position>(() => positionAt(0, bpm, beatsPerChord, totalBeats));
	const [paused, setPaused] = useState(false);
	const [muted, setMuted] = useState(!settings.metronome);
	const [summary, setSummary] = useState<SessionLog | null>(null);
	const mutedRef = useRef(muted);
	mutedRef.current = muted;
	const track = useRef<ClickTrack | null>(null);
	const strumBlock = useRef<HTMLLIElement>(null);
	const logged = useRef(false);

	/** Logs the session once, if at least one bar was played. */
	const log = (beats: number) => {
		if (logged.current || beats < BEATS_PER_BAR) return null;
		logged.current = true;
		const entry: SessionLog = {
			at: new Date().toISOString(),
			seconds: Math.round((beats * 60) / bpm),
			bars: Math.floor(beats / BEATS_PER_BAR),
			bpm,
			chords: [...new Set(sequence.slice(0, Math.ceil(beats / beatsPerChord)).map((c) => c.name))]
		};
		onLog(entry);
		return entry;
	};

	const togglePause = () => {
		const t = track.current;
		if (!t || summary) return;
		if (paused) t.resume();
		else t.pause();
		setPaused(!paused);
	};

	useEffect(() => {
		const t = new ClickTrack(ctx, bpm, totalEighths(totalBeats), (e) => clickFor(e, beatsPerChord, !mutedRef.current), settings.volume);
		track.current = t;
		t.play();
		let raf = 0;
		let last = -1;
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const tick = () => {
			const p = positionAt(t.elapsed(), bpm, beatsPerChord, totalBeats);
			const block = strumBlock.current;
			if (block) {
				const h = strumHighlight(t.elapsed(), bpm);
				block.style.setProperty('--x', String(still ? Math.floor(h.x) : h.x));
				block.style.opacity = String(still ? (Math.floor(h.x) % 2 ? 0.35 : 1) : h.opacity);
			}
			if (p.eighth !== last) {
				last = p.eighth;
				setPos(p);
			}
			if (p.phase === 'done') setSummary(log(totalBeats));
			else raf = requestAnimationFrame(tick);
		};
		raf = requestAnimationFrame(tick);

		const lock = navigator.wakeLock?.request('screen').catch(() => null);
		const onHide = () => {
			if (document.hidden && ctx.state === 'running') {
				t.pause();
				setPaused(true);
			}
		};
		document.addEventListener('visibilitychange', onHide);
		return () => {
			cancelAnimationFrame(raf);
			t.close();
			lock?.then((l) => l?.release());
			document.removeEventListener('visibilitychange', onHide);
		};
	}, []);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === ' ' || (e.key === 'Escape' && !paused)) {
				e.preventDefault();
				togglePause();
			} else if (e.key.toLowerCase() === 'm') setMuted((m) => !m);
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	/** Silences the click right away; the sheet takes a moment to slide out. */
	const leave = () => {
		track.current?.pause();
		onClose();
	};

	const end = () => {
		log(pos.phase === 'countIn' ? 0 : pos.beat);
		leave();
	};

	const playing = pos.phase !== 'countIn';
	const index = playing ? Math.min(pos.chord, sequence.length - 1) : 0;
	const current = sequence[index];
	const next = sequence[index + 1];

	if (summary || pos.phase === 'done') {
		return (
			<div className={leaving ? 'session leaving' : 'session'} role="dialog" aria-modal="true" aria-labelledby="done-title">
				<div className="done">
					<span className="done-check" aria-hidden>
						<Icon name="check" size={44} />
					</span>
					<h2 id="done-title">Session complete</h2>
					<p className="secondary">{streak > 0 ? `${streak}-day streak. Keep it going tomorrow.` : 'Nice work.'}</p>
					<dl className="group-body done-stats">
						<div className="row"><dt>Time</dt><dd>{formatTime((totalBeats * 60) / bpm)}</dd></div>
						<div className="row"><dt>Bars</dt><dd>{bars}</dd></div>
						<div className="row"><dt>Tempo</dt><dd>{bpm} BPM</dd></div>
						<div className="row"><dt>Chord changes</dt><dd>{sequence.length - 1}</dd></div>
					</dl>
					<button type="button" className="btn-primary" onClick={leave} autoFocus>
						Done
					</button>
				</div>
			</div>
		);
	}

	return (
		<div className={leaving ? 'session leaving' : 'session'} role="dialog" aria-modal="true" aria-label="Practice session">
			<header className="session-bar">
				<button type="button" className="round" aria-label="End session" onClick={end}>
					<Icon name="close" size={18} />
				</button>
				<span className="secondary" aria-live="off">
					{playing ? `Bar ${pos.bar + 1} of ${bars}` : 'Get ready'}
				</span>
				<button type="button" className="round" aria-label={muted ? 'Unmute metronome' : 'Mute metronome'} aria-pressed={muted} onClick={() => setMuted((m) => !m)}>
					<Icon name={muted ? 'mute' : 'sound'} size={18} />
				</button>
			</header>
			<div className="progress" role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={bars} aria-valuenow={playing ? pos.bar : 0}>
				<span style={{ transform: `scaleX(${playing ? pos.beat / totalBeats : 0})` }} />
			</div>

			<div className="stage">
				<div className="now">
					<h2 className="now-name" aria-live="assertive">{current.name}</h2>
					<ChordDiagram name={current.name} shape={shapeOf(current, settings.shapes)} lefty={lefty} size={280} />
				</div>
				{next && (
					<div className="next" aria-label={`Next chord: ${next.name}`}>
						<span className="secondary">Next</span>
						<strong>{next.name}</strong>
						<ChordDiagram name={next.name} shape={shapeOf(next, settings.shapes)} lefty={lefty} size={88} />
					</div>
				)}
			</div>

			<div className="pulse">
				{playing ? (
					<>
						<ol className="beats" aria-label={`Beat ${pos.beatInChord + 1} of ${beatsPerChord}`}>
							{Array.from({ length: beatsPerChord }, (_, i) => (
								<li key={i} className={i === pos.beatInChord ? 'on' : i < pos.beatInChord ? 'past' : ''} />
							))}
						</ol>
						{strokes && (
							<ol className="strum" aria-hidden>
								<li className="strum-block" ref={strumBlock} />
								{strokes.map((s, i) => (
									<li key={i} className={i !== pos.eighthInBar ? '' : i % 2 ? 'on and' : 'on'}>
										{s === 'D' ? '↓' : s === 'U' ? '↑' : '·'}
										<small>{i % 2 ? '&' : i / 2 + 1}</small>
									</li>
								))}
							</ol>
						)}
					</>
				) : (
					<div key={pos.countdown} className="countdown" aria-live="assertive">
						{pos.countdown}
					</div>
				)}
			</div>

			<div className="session-controls">
				<button type="button" className="play" aria-label={paused ? 'Resume' : 'Pause'} onClick={togglePause}>
					<Icon name={paused ? 'play' : 'pause'} size={30} />
				</button>
			</div>
		</div>
	);
}
