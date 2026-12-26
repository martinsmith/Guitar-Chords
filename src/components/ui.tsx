import { useEffect, useRef, useState, type ReactNode } from 'react';

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
	return (
		<label className="row">
			<span>{label}</span>
			<input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
		</label>
	);
}

export function Segmented<T extends string | number>({
	label,
	options,
	value,
	onChange,
	format = String
}: {
	label: string;
	options: readonly T[];
	value: T;
	onChange: (v: T) => void;
	format?: (v: T) => string;
}) {
	const index = options.indexOf(value);
	return (
		<div className="segmented" role="radiogroup" aria-label={label} style={{ '--n': options.length, '--i': index } as React.CSSProperties}>
			{index >= 0 && <span className="thumb" aria-hidden />}
			{options.map((o) => (
				<button key={o} type="button" role="radio" aria-checked={o === value} onClick={() => onChange(o)}>
					{format(o)}
				</button>
			))}
		</div>
	);
}

/** iOS large title that collapses into a translucent nav bar once it scrolls out of view. */
export function LargeTitle({ title, children }: { title: string; children?: ReactNode }) {
	const heading = useRef<HTMLHeadingElement>(null);
	const [collapsed, setCollapsed] = useState(false);
	useEffect(() => {
		const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { rootMargin: '-44px 0px 0px 0px' });
		io.observe(heading.current!);
		return () => io.disconnect();
	}, []);
	return (
		<>
			<div className={collapsed ? 'navbar shown' : 'navbar'} aria-hidden>
				{title}
			</div>
			<header className="large-title">
				<h1 ref={heading}>{title}</h1>
				{children}
			</header>
		</>
	);
}

export function Group({ header, footer, children }: { header?: string; footer?: ReactNode; children: ReactNode }) {
	return (
		<section className="group">
			{header && <h2 className="group-header">{header}</h2>}
			<div className="group-body">{children}</div>
			{footer && <p className="group-footer">{footer}</p>}
		</section>
	);
}

const paths = {
	practice: <path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />,
	library: <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />,
	history: <path d="M12 7v5l3 2M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9Z" />,
	settings: (
		<>
			<circle cx="12" cy="12" r="3" />
			<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
		</>
	),
	play: <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" fill="currentColor" />,
	pause: <path d="M7 4h3v16H7zM14 4h3v16h-3z" fill="currentColor" />,
	close: <path d="M6 6l12 12M18 6 6 18" />,
	sound: <path d="M11 5 6 9H3v6h3l5 4V5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />,
	mute: <path d="M11 5 6 9H3v6h3l5 4V5ZM22 9l-6 6M16 9l6 6" />,
	grip: <path d="M4 8h16M4 12h16M4 16h16" />,
	minus: <path d="M6 12h12" />,
	plus: <path d="M12 5v14M5 12h14" />,
	check: <path d="m5 12 5 5 9-10" pathLength={1} />,
	search: <path d="m21 21-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z" />
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths; size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
			{paths[name]}
		</svg>
	);
}
