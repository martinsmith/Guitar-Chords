import type { Chord } from '../lib/chords.ts';

const FRETS = 5;
const W = 100; // string span
const H = 120; // fret span
const PAD = 14;
const TOP = 22;
const FINGERS: Record<string, string> = { '1': 'index', '2': 'middle', '3': 'ring', '4': 'little' };
const STRINGS = ['high E', 'B', 'G', 'D', 'A', 'low E'];

/** Data index 0 = high E. Right-handed diagrams put low E on the left; left-handed mirrors that. */
export function ChordDiagram({ chord, lefty, size = 160 }: { chord: Chord; lefty: boolean; size?: number }) {
	const [positions, fingers] = chord.diagram;
	const x = (i: number) => PAD + ((lefty ? i : 5 - i) * W) / 5;
	const fretY = (f: number) => TOP + (f * H) / FRETS;
	const label = positions
		.map((p, i) => `${STRINGS[i]} ${p === 'x' ? 'muted' : p === 'o' ? 'open' : `fret ${p}${fingers[i] ? `, ${FINGERS[fingers[i]]} finger` : ''}`}`)
		.reverse()
		.join('; ');

	return (
		<svg
			className="diagram"
			viewBox={`0 0 ${W + PAD * 2} ${H + TOP + 8}`}
			width={size}
			role="img"
			aria-label={`${chord.name} chord${lefty ? ', left-handed' : ''}: ${label}`}
		>
			<rect x={PAD} y={TOP - 3} width={W} height={4} rx={1.5} className="nut" />
			{Array.from({ length: FRETS }, (_, f) => (
				<line key={f} x1={PAD} x2={PAD + W} y1={fretY(f + 1)} y2={fretY(f + 1)} className="fret" />
			))}
			{positions.map((_, i) => (
				<line key={i} x1={x(i)} x2={x(i)} y1={TOP} y2={fretY(FRETS)} className="string" strokeWidth={0.8 + (i / 5) * 0.9} />
			))}
			{positions.map((p, i) =>
				p === 'x' ? (
					<text key={i} x={x(i)} y={TOP - 9} className="mute">×</text>
				) : p === 'o' ? (
					<circle key={i} cx={x(i)} cy={TOP - 12} r={4} className="open" />
				) : (
					<g key={i}>
						<circle cx={x(i)} cy={fretY(+p - 0.5)} r={8.5} className="dot" />
						<text x={x(i)} y={fretY(+p - 0.5)} className="finger">{fingers[i]}</text>
					</g>
				)
			)}
		</svg>
	);
}
