const LOOKAHEAD = 0.12; // seconds scheduled ahead of the audio clock

/**
 * Sample-accurate click track on the AudioContext clock. The UI reads `elapsed()` from the same clock,
 * so what you see can't drift from what you hear. Pausing suspends the context, which freezes that clock.
 */
export class ClickTrack {
	private start = 0;
	private next = 0;
	private timer = 0;
	private gain: GainNode;

	constructor(
		private ctx: AudioContext,
		private bpm: number,
		private total: number, // eighth notes
		private clickAt: (eighth: number) => 0 | 1 | 2,
		volume: number
	) {
		this.gain = ctx.createGain();
		this.gain.gain.value = volume;
		this.gain.connect(ctx.destination);
	}

	play() {
		this.start = this.ctx.currentTime + 0.15;
		// shortcut: browsers throttle timers in background tabs, so clicks can drop while hidden; fine with the screen awake.
		this.timer = window.setInterval(() => this.schedule(), 25);
		this.schedule();
	}

	private schedule() {
		const step = 30 / this.bpm;
		while (this.next < this.total && this.start + this.next * step < this.ctx.currentTime + LOOKAHEAD) {
			const kind = this.clickAt(this.next);
			if (kind) this.click(this.start + this.next * step, kind === 2);
			this.next++;
		}
	}

	private click(time: number, accent: boolean) {
		const osc = this.ctx.createOscillator();
		const env = this.ctx.createGain();
		osc.frequency.value = accent ? 1500 : 1000;
		env.gain.setValueAtTime(accent ? 1 : 0.6, time);
		env.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
		osc.connect(env).connect(this.gain);
		osc.start(time);
		osc.stop(time + 0.06);
	}

	/** Seconds since the first count-in click, as heard (output latency removed). */
	elapsed() {
		return this.ctx.currentTime - (this.ctx.outputLatency || 0) - this.start;
	}

	pause() {
		return this.ctx.suspend();
	}

	resume() {
		return this.ctx.resume();
	}

	close() {
		clearInterval(this.timer);
		this.ctx.close();
	}
}
