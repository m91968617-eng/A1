/**
 * Procedural commercial-grade Web Audio API sound engine for Neon Ascent.
 * Generates layered engine harmonics, brake screech, metallic collisions,
 * coin chime streaks, hydraulic fuel pickup, jet boost whoosh, UI clicks,
 * and victory / game-over cues with independent Master / SFX / Engine volumes.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private brakeSource: AudioBufferSourceNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private engineEnabled = true;
  private masterVolume = 0.75;
  private sfxVolume = 0.85;
  private engineVolume = 0.7;

  private coinStreak = 0;
  private lastCoinTime = 0;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master bus with soft dynamics limiter so layered impacts never clip
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;
      compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume * 0.45;
      this.masterGain.connect(compressor);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 0;
      this.engineBus.connect(this.masterGain);

      // Shared white-noise buffer for brake screech, boost whoosh & impact crunch
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.2);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Layered engine synthesizer
      this.engineOsc = this.ctx.createOscillator();
      this.engineSub = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 360;
      this.engineFilter.Q.value = 2.1;

      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 64;
      this.engineSub.type = 'triangle';
      this.engineSub.frequency.value = 32;

      this.engineOsc.connect(this.engineFilter);
      this.engineSub.connect(this.engineFilter);
      this.engineFilter.connect(this.engineBus);
      this.engineOsc.start();
      this.engineSub.start();

      // Continuous looping brake-tire hiss channel (silent until braking at speed)
      const brakeSource = this.ctx.createBufferSource();
      brakeSource.buffer = this.noiseBuffer;
      brakeSource.loop = true;
      this.brakeFilter = this.ctx.createBiquadFilter();
      this.brakeFilter.type = 'bandpass';
      this.brakeFilter.frequency.value = 1450;
      this.brakeFilter.Q.value = 3.2;
      this.brakeGain = this.ctx.createGain();
      this.brakeGain.gain.value = 0;
      brakeSource.connect(this.brakeFilter);
      this.brakeFilter.connect(this.brakeGain);
      this.brakeGain.connect(this.sfxGain);
      brakeSource.start();
      this.brakeSource = brakeSource;
    } catch {
      this.ctx = null;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.masterVolume * 0.45,
        this.ctx.currentTime,
        0.025,
      );
    }
  }

  public setEngineEnabled(enabled: boolean): void {
    this.engineEnabled = enabled;
    if (!enabled && this.engineBus && this.ctx) {
      this.engineBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public setVolumes(master: number, sfx: number, engine: number): void {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.engineVolume = Math.max(0, Math.min(1, engine));
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume * 0.45,
        now,
        0.025,
      );
    }
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.025);
    }
  }

  public updateEngine(
    rpmRatio: number,
    throttleAbs: number,
    active: boolean,
    voice: 'ev' | 'ice' | 'heavy' | 'rocket',
    brakingGrounded = false,
    speedKmh = 0,
  ): void {
    if (!this.ctx || !this.engineOsc || !this.engineSub || !this.engineBus || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || !this.engineEnabled || this.muted || this.engineVolume <= 0.01) {
      this.engineBus.gain.setTargetAtTime(0, now, 0.06);
      if (this.brakeGain) this.brakeGain.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    const r = Math.max(0, Math.min(1.25, rpmRatio));
    let baseFreq = 54 + r * 148;
    let cutoff = 280 + throttleAbs * 560 + r * 420;
    let wave: OscillatorType = 'sawtooth';

    if (voice === 'ev') {
      wave = 'sine';
      baseFreq = 128 + r * 310;
      cutoff = 620 + throttleAbs * 780 + r * 520;
    } else if (voice === 'heavy') {
      wave = 'sawtooth';
      baseFreq = 38 + r * 92;
      cutoff = 210 + throttleAbs * 340 + r * 240;
    } else if (voice === 'rocket') {
      wave = 'triangle';
      baseFreq = 92 + r * 240;
      cutoff = 480 + throttleAbs * 920 + r * 600;
    }

    this.engineOsc.type = wave;
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.035);
    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.045);

    const targetGain = (0.065 + throttleAbs * 0.14 + r * 0.055) * this.engineVolume;
    this.engineBus.gain.setTargetAtTime(targetGain, now, 0.04);

    // Braking screech / tire scrub audio
    if (this.brakeGain && this.brakeFilter) {
      const scrub = brakingGrounded && speedKmh > 12 ? Math.min(0.16, (speedKmh - 12) * 0.0028) : 0;
      this.brakeGain.gain.setTargetAtTime(scrub, now, 0.04);
      this.brakeFilter.frequency.setTargetAtTime(1150 + Math.min(900, speedKmh * 10), now, 0.05);
    }
  }

  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playCoin(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.coinStreak = now - this.lastCoinTime < 0.75 ? Math.min(8, this.coinStreak + 1) : 0;
    this.lastCoinTime = now;

    const root = 690 + this.coinStreak * 62;
    const notes = [root, root * 1.498];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      const t = now + idx * 0.032;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(idx === 0 ? 0.14 : 0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playFuel(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [330, 440, 660];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f * 0.9, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.12);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  public playImpact(strength: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.15, strength / 12));

    // Low metallic thump
    const osc = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(128, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    g1.gain.setValueAtTime(0.28 * norm, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g1);
    g1.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);

    // Filtered crunch noise layer
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(520 + norm * 900, now);
      filt.Q.value = 1.4;
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.22 * norm, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(filt);
      filt.connect(g2);
      g2.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.14);
    }
  }

  public playStunt(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.048;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playAbility(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Rising energy synth sweep
    const osc = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.24);
    g1.gain.setValueAtTime(0.14, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g1);
    g1.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);

    // Jet whoosh filtered noise
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(420, now);
      filt.frequency.exponentialRampToValueAtTime(2200, now + 0.28);
      filt.Q.value = 1.1;
      const g2 = this.ctx.createGain();
      g2.gain.setValueAtTime(0.24, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      src.connect(filt);
      filt.connect(g2);
      g2.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.38);
    }
  }

  public playVictory(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const fanfare = [392.0, 523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playGameOver(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 220.0, 146.83];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const filt = this.ctx!.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 540 - idx * 140;
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.32);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(filt);
      filt.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public dispose(): void {
    try {
      this.engineOsc?.stop();
      this.engineSub?.stop();
      this.brakeSource?.stop();
      this.ctx?.close().catch(() => {});
    } catch {
      // ignore
    }
    this.engineOsc = null;
    this.engineSub = null;
    this.brakeSource = null;
    this.brakeGain = null;
    this.brakeFilter = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.engineBus = null;
    this.engineFilter = null;
    this.noiseBuffer = null;
    this.ctx = null;
  }
}
