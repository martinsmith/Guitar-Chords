import { barreFinger, type Shape } from '../lib/chords.ts';

const FRETS = 5;
const W = 100; // string span
const H = 120; // fret span
const PAD = 14;
const TOP = 22;
const R = 8.5; // finger dot radius
const SIDE = 9; // room beside the grid for the base-fret label, clear of a barre
const FINGERS = ['', 'index', 'middle', 'ring', 'little'];
const STRINGS = ['low E', 'A', 'D', 'G', 'B', 'high E'];

const stringX = (s: number, lefty: boolean) => PAD + ((lefty ? 5 - s : s) * W) / 5;
const fretY = (f: number) => TOP + (f * H) / FRETS;
const boardId = (lefty: boolean) => (lefty ? 'fretboard-lefty' : 'fretboard');

/** The fret grid every diagram shares. Render once per page; each diagram adds only its own markers.
 * Colours are inline because page selectors don't reach <use> copies; the variables still follow the theme. */
export function FretboardDefs() {
	return (
		<svg className="fretboard-defs" width="0" height="0" aria-hidden>
			<defs>
				{[false, true].map((lefty) => (
					<g key={boardId(lefty)} id={boardId(lefty)}>
						{Array.from({ length: FRETS + 1 }, (_, f) => (
							<line key={f} x1={PAD} x2={PAD + W} y1={fretY(f)} y2={fretY(f)} style={{ stroke: 'var(--tertiary)' }} strokeWidth={1} />
						))}
						{STRINGS.map((_, s) => (
							<line key={s} x1={stringX(s, lefty)} x2={stringX(s, lefty)} y1={TOP} y2={fretY(FRETS)} style={{ stroke: 'var(--secondary)' }} strokeWidth={1.7 - (s / 5) * 0.9} />
						))}
					</g>
				))}
			</defs>
		</svg>
	);
}

/** Right-handed diagrams put low E on the left; left-handed mirrors the strings but not the labels. */
export function ChordDiagram({ name, shape, lefty, size = 160 }: { name: string; shape: Shape; lefty: boolean; size?: number }) {
	const { frets, fingers, baseFret, barres } = shape;
	const x = (s: number) => stringX(s, lefty);
	const y = (fret: number) => fretY(fret - baseFret + 0.5);
	const held = barres.map((b) => barreFinger(shape, b));
	const underBarre = (s: number) => barres.some((b, i) => b.fret === frets[s] && s >= b.from && s <= b.to && fingers[s] === held[i]);
	const label = frets
		.map((f, s) => `${STRINGS[s]} ${f === null ? 'muted' : f === 0 ? 'open' : `fret ${f}${fingers[s] ? `, ${FINGERS[fingers[s]]} finger` : ''}`}`)
		.join('; ');
	const barreLabel = barres.map((b, i) => `; ${FINGERS[held[i]] || 'one'} finger barres fret ${b.fret} from ${STRINGS[b.from]} to ${STRINGS[b.to]}`).join('');

	return (
		<svg
			className="diagram"
			viewBox={`${-SIDE} 0 ${W + PAD * 2 + SIDE * 2} ${H + TOP + 8}`}
			width={size}
			role="img"
			aria-label={`${name} chord${lefty ? ', left-handed' : ''}: ${label}${barreLabel}`}
		>
			<use href={`#${boardId(lefty)}`} />
			{baseFret === 1 ? (
				<rect x={PAD} y={TOP - 3} width={W} height={4} rx={1.5} className="nut" />
			) : (
				<text x={lefty ? PAD + W + R + 2 : PAD - R - 2} y={y(baseFret)} className={`base-fret ${lefty ? 'lefty' : ''}`}>
					{baseFret}
				</text>
			)}
			{barres.map((b, i) => {
				const [x1, x2] = [x(b.from), x(b.to)].sort((a, c) => a - c);
				return (
					<g key={`b${i}`}>
						<rect x={x1 - R} y={y(b.fret) - R} width={x2 - x1 + R * 2} height={R * 2} rx={R} className="dot" />
						<text x={(x1 + x2) / 2} y={y(b.fret)} className="finger">{held[i] || ''}</text>
					</g>
				);
			})}
			{frets.map((f, s) =>
				f === null ? (
					<text key={s} x={x(s)} y={TOP - 9} className="mute">×</text>
				) : f === 0 ? (
					<circle key={s} cx={x(s)} cy={TOP - 12} r={4} className="open" />
				) : underBarre(s) ? null : (
					<g key={s}>
						<circle cx={x(s)} cy={y(f)} r={R} className="dot" />
						<text x={x(s)} y={y(f)} className="finger">{fingers[s] || ''}</text>
					</g>
				)
			)}
		</svg>
	);
}
