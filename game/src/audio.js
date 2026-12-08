// SoundBank: every sound is synthesized with WebAudio, no audio files.
// Six sounds: kick, bounce, whistle, crowd cheer, goal horn and UI click.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Create the audio context on the first user gesture. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone({ type = 'sine', freq = 440, freqEnd = null, dur = 0.15, vol = 0.4, when = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.5, vol = 0.3, when = 0, low = 400, high = 2400 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (low + high) / 2;
    bp.Q.value = 0.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  /** Boot thump when a foot meets the ball. */
  kick(power = 1) {
    this._tone({ type: 'sine', freq: 150, freqEnd: 55, dur: 0.12, vol: 0.35 * power + 0.15 });
    this._noise({ dur: 0.06, vol: 0.12 * power, low: 200, high: 900 });
  }

  /** Soft tap when the ball bounces or hits a post. */
  bounce() {
    this._tone({ type: 'triangle', freq: 320, freqEnd: 180, dur: 0.07, vol: 0.18 });
  }

  /** Referee whistle: two blasts for kick-off / full time, one for a goal. */
  whistle(blasts = 2) {
    for (let i = 0; i < blasts; i++) {
      this._tone({ type: 'square', freq: 2350, dur: 0.28, vol: 0.12, when: i * 0.42 });
      this._tone({ type: 'square', freq: 2480, dur: 0.28, vol: 0.08, when: i * 0.42 });
    }
  }

  /** The crowd rises: a swell of filtered noise after a goal. */
  cheer() {
    this._noise({ dur: 1.8, vol: 0.5, low: 500, high: 2600 });
    this._noise({ dur: 1.2, vol: 0.3, when: 0.25, low: 800, high: 3200 });
  }

  /** Goal horn: three rising notes over the cheer. */
  horn() {
    [392, 494, 587].forEach((f, i) => {
      this._tone({ type: 'sawtooth', freq: f, dur: 0.5, vol: 0.14, when: 0.1 + i * 0.16 });
    });
  }

  /** Tiny UI click for menus and restarts. */
  click() {
    this._tone({ type: 'sine', freq: 880, freqEnd: 660, dur: 0.06, vol: 0.15 });
  }
}
