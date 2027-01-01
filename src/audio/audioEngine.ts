/**
 * Procedural Web Audio synthesizer for Bharat Haul.
 * Synthesizes:
 * - Heavy diesel engine rumble (pitch & lowpass cutoff driven by RPM)
 * - Turbocharger whistle on high throttle & high RPM
 * - Air-brake hiss on heavy deceleration / handbrake release
 * - Iconic multi-tone Indian pressure air horn ("Paam-Paam!")
 * - Turn indicator mechanical relay tick
 * - Coin / cash register chime for rewards, tolls & XP
 * - Police siren / E-Challan alert beep
 * - Metallic collision thud
 * - Subtle rain hiss ambience
 * - Road thud (pothole / speed breaker / rumble), rival vehicle horns, and stray cow moo
 */
import type { TrafficVehicleType } from '../types/game';

class BharatAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private hornNodes: Array<OscillatorNode> = [];
  private hornGain: GainNode | null = null;
  private hornMelodyTimer: number | null = null;
  private hornStepIdx = 0;
  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private volume = 0.72;
  private muted = false;
  private lastBrakeTime = 0;
  private lastThudTime = 0;
  private lastRivalHornTime = 0;
  private lastMooTime = 0;
  private lastGearTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Shared white noise buffer for air brakes, thuds, rain
      const sampleRate = this.ctx.sampleRate;
      const buffer = this.ctx.createBuffer(1, sampleRate * 2, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // Engine rumble (sawtooth + triangle sub-octave through resonant lowpass)
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 42;

      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 21;

      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.001;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // Turbo whistle
      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 950;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0.0001;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.masterGain);
      this.turboOsc.start();

      // Rain ambience loop
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = this.noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 2100;
      rainFilter.Q.value = 0.6;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Horn master gain
      this.hornGain = this.ctx.createGain();
      this.hornGain.gain.value = 0.0;
      this.hornGain.connect(this.masterGain);

      this.initialized = true;
    } catch {
      // Audio unsupported
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.04);
    }
  }

  public updateEngine(rpm: number, throttle: number, active: boolean, rainIntensity: number): void {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain || !this.turboOsc || !this.turboGain || !this.rainGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.15);
      this.turboGain.gain.setTargetAtTime(0, now, 0.1);
      this.rainGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1, (rpm - 650) / 2500));
    const baseFreq = 32 + rpmNorm * 68;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(140 + rpmNorm * 280 + throttle * 160, now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.08 + throttle * 0.065 + rpmNorm * 0.04, now, 0.06);

    // Turbo whistle kicks in above 40% RPM under throttle
    const turboLevel = Math.max(0, rpmNorm - 0.35) * throttle * 0.025;
    this.turboOsc.frequency.setTargetAtTime(900 + rpmNorm * 1400, now, 0.08);
    this.turboGain.gain.setTargetAtTime(turboLevel, now, 0.08);

    // Rain bed
    this.rainGain.gain.setTargetAtTime(rainIntensity * 0.045, now, 0.25);
  }

  public setHorn(on: boolean, style: 'dual_trumpet' | 'musical_indian' = 'dual_trumpet'): void {
    if (!this.initialized || !this.ctx || !this.hornGain) return;
    const now = this.ctx.currentTime;
    if (on && this.hornNodes.length === 0 && this.hornMelodyTimer === null) {
      if (style === 'musical_indian') {
        // Iconic looping Indian musical compressed-air horn melody
        const melody = [392.0, 493.88, 587.33, 493.88, 659.25];
        this.hornStepIdx = 0;
        const playStep = () => {
          if (!this.ctx || !this.hornGain) return;
          const t = this.ctx.currentTime;
          const freq = melody[this.hornStepIdx % melody.length];
          this.hornStepIdx++;

          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 2100;
          filter.Q.value = 2.2;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.13, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.132);
          filter.connect(g);
          g.connect(this.hornGain);

          const osc = this.ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t);
          osc.connect(filter);
          osc.start(t);
          osc.stop(t + 0.14);
        };
        this.hornGain.gain.cancelScheduledValues(now);
        this.hornGain.gain.setValueAtTime(1.0, now);
        playStep();
        this.hornMelodyTimer = window.setInterval(playStep, 140);
      } else {
        // Classic Indian dual-trumpet harmonic air horn chord (bright brassy reed)
        const freqs = [349.2, 440.0, 523.25];
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1850;
        filter.Q.value = 2.5;
        filter.connect(this.hornGain);

        this.hornNodes = freqs.map((f, idx) => {
          const osc = this.ctx!.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.value = f + (idx === 2 ? 2.5 : 0);
          osc.frequency.setValueAtTime(f * 0.96, now);
          osc.frequency.linearRampToValueAtTime(f, now + 0.08);
          osc.connect(filter);
          osc.start();
          return osc;
        });
        this.hornGain.gain.cancelScheduledValues(now);
        this.hornGain.gain.setValueAtTime(0.001, now);
        this.hornGain.gain.linearRampToValueAtTime(0.14, now + 0.045);
      }
    } else if (!on && (this.hornNodes.length > 0 || this.hornMelodyTimer !== null)) {
      if (this.hornMelodyTimer !== null) {
        window.clearInterval(this.hornMelodyTimer);
        this.hornMelodyTimer = null;
      }
      this.hornGain.gain.cancelScheduledValues(now);
      this.hornGain.gain.setTargetAtTime(0.0001, now, 0.035);
      const old = this.hornNodes;
      this.hornNodes = [];
      if (old.length > 0) {
        window.setTimeout(() => {
          old.forEach((o) => {
            try {
              o.stop();
              o.disconnect();
            } catch {
              // already stopped
            }
          });
        }, 150);
      }
    }
  }

  public playAirBrake(): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBrakeTime < 1.2) return;
    this.lastBrakeTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playIndicatorClick(high: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = high ? 920 : 680;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playCoinChime(): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = this.ctx!.createGain();
      const t = now + i * 0.065;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playChallanSiren(): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.linearRampToValueAtTime(990, now + 0.16);
    osc.frequency.linearRampToValueAtTime(660, now + 0.32);
    osc.frequency.linearRampToValueAtTime(990, now + 0.48);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain.gain.setValueAtTime(0.12, now + 0.45);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playCollision(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.28, 0.08 + intensity * 0.2);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(vol, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.8, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.22);
  }

  public playRoadThud(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastThudTime < 0.12) return;
    this.lastThudTime = now;

    const clamped = Math.max(0.15, Math.min(1, intensity));
    const vol = 0.06 + clamped * 0.16;

    // Suspension bounce low thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(92 + clamped * 28, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(vol, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);

    // Tire/gravel crunch burst
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340 + clamped * 260;
    filter.Q.value = 1.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(vol * 0.55, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.12);

    // Metallic cargo chain rattle on deeper potholes / harsh breakers
    if (clamped > 0.35) {
      const clinkFreqs = [1600, 2300];
      clinkFreqs.forEach((cf, idx) => {
        const t = now + idx * 0.032;
        const cSrc = this.ctx!.createBufferSource();
        cSrc.buffer = this.noiseBuffer!;
        const cFilter = this.ctx!.createBiquadFilter();
        cFilter.type = 'bandpass';
        cFilter.frequency.value = cf;
        cFilter.Q.value = 6.0;
        const cGain = this.ctx!.createGain();
        cGain.gain.setValueAtTime(0.001, t);
        cGain.gain.linearRampToValueAtTime(vol * 0.42, t + 0.006);
        cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        cSrc.connect(cFilter);
        cFilter.connect(cGain);
        cGain.connect(this.masterGain!);
        cSrc.start(t);
        cSrc.stop(t + 0.055);
      });
    }
  }

  public playRivalHorn(type: TrafficVehicleType): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastRivalHornTime < 1.2) return;
    this.lastRivalHornTime = now;

    const freqs =
      type === 'bike'
        ? [880]
        : type === 'auto'
        ? [620, 740]
        : type === 'car'
        ? [420, 520]
        : [260, 330]; // bus / truck deep air horn

    // Double honk burst for authentic impatient Indian highway overtake
    const bursts = type === 'bike' ? [0] : [0, 0.22];
    bursts.forEach((offset) => {
      const start = now + offset;
      const dur = type === 'bus' || type === 'truck' ? 0.18 : 0.13;
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = type === 'bike' ? 2400 : 1500;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(type === 'bike' ? 0.055 : 0.08, start + 0.015);
      gain.gain.setValueAtTime(type === 'bike' ? 0.05 : 0.075, start + dur - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      filter.connect(gain);
      gain.connect(this.masterGain!);

      freqs.forEach((f) => {
        const osc = this.ctx!.createOscillator();
        osc.type = type === 'bike' ? 'square' : 'sawtooth';
        osc.frequency.setValueAtTime(f, start);
        osc.connect(filter);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    });
  }

  public playCowMoo(): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMooTime < 1.8) return;
    this.lastMooTime = now;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.linearRampToValueAtTime(172, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(118, now + 0.78);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(360, now);
    formant.frequency.linearRampToValueAtTime(520, now + 0.25);
    formant.frequency.linearRampToValueAtTime(290, now + 0.78);
    formant.Q.value = 3.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.14);
    gain.gain.setValueAtTime(0.095, now + 0.52);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.88);
  }

  public playGearClunk(): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGearTime < 0.12) return;
    this.lastGearTime = now;

    // Short metallic H-gate shifter latch clunk
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.065);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.085, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.032, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.055);
  }

  public stopAllContinuous(): void {
    this.setHorn(false);
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (this.turboGain && this.ctx) {
      this.turboGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }
}

export const audioEngine = new BharatAudioEngine();
