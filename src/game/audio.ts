import { BPM } from './input';

export function soundtrackIntensity(distance: number, flow: number, boss = false) {
  return Math.min(4, 1 + Math.floor(Math.max(0, distance) / 300) + (flow >= 8 ? 1 : 0) + (boss ? 1 : 0));
}
/** A layered 128 BPM electro soundtrack; all nodes are created after a player gesture. */
export class ChronoAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private noise: AudioBuffer | null = null;
  flow = 1;
  intensity = 1;
  enabled = true;
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (this.context && this.master) this.master.gain.setTargetAtTime(enabled ? 0.2 : 0, this.context.currentTime, 0.03);
  }
  start(reset = false) {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? 0.2 : 0;
      const compressor = this.context.createDynamicsCompressor();
      compressor.threshold.value = -18; compressor.ratio.value = 5;
      this.master.connect(compressor); compressor.connect(this.context.destination);
      this.noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
      const channel = this.noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
    }
    void this.context.resume();
    if (reset) { this.stop(); this.step = 0; this.intensity = 1; this.flow = 1; }
    if (!this.timer) { this.beat(); this.timer = setInterval(() => this.beat(), 60000 / BPM / 4); }
  }
  private note(frequency: number, duration: number, type: OscillatorType, volume: number, slide = frequency) {
    const c = this.context; const master = this.master;
    if (!c || !master || !this.enabled) return;
    const osc = c.createOscillator(); const gain = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(frequency, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), c.currentTime + duration);
    gain.gain.setValueAtTime(0.001, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, volume), c.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain); gain.connect(master); osc.start(); osc.stop(c.currentTime + duration);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  private percussion(duration: number, volume: number, cutoff: number) {
    const c = this.context; const master = this.master;
    if (!c || !master || !this.noise || !this.enabled) return;
    const source = c.createBufferSource(); source.buffer = this.noise;
    const filter = c.createBiquadFilter(); filter.type = 'highpass'; filter.frequency.value = cutoff;
    const gain = c.createGain(); gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    source.connect(filter); filter.connect(gain); gain.connect(master);
    source.start(); source.stop(c.currentTime + duration);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  private beat() {
    const s = this.step; const roots = [55, 65.406, 49, 73.416];
    const root = roots[Math.floor(s / 32) % 4] ?? 55;
    if (s % 4 === 0) this.note(150, 0.19, 'sine', 0.8, 32);
    if (s % 8 === 4) { this.percussion(0.12, 0.22, 1400); this.note(180, 0.09, 'triangle', 0.1, 70); }
    if (s % 2 === 0 || this.intensity >= 3) this.percussion(s % 8 === 6 ? 0.08 : 0.035, 0.045, 6800);
    if (s % 2 === 0) this.note(root * (s % 8 === 6 ? 2 : 1), 0.16, 'sawtooth', s % 4 === 0 ? 0.13 : 0.2);
    if (s % 16 === 0) for (const interval of [0, 3, 7]) this.note(root * 4 * 2 ** (interval / 12), 1.7, 'triangle', 0.045);
    if (this.intensity >= 2 && s % 2 === 1) {
      const arpeggio = [0, 7, 12, 15, 12, 7, 3, 7];
      this.note(root * 4 * 2 ** ((arpeggio[Math.floor(s / 2) % 8] ?? 0) / 12), 0.19, 'triangle', 0.12);
    }
    if (this.intensity >= 3 && s % 4 === 2) {
      const melody = [12, 15, 19, 22, 19, 15, 14, 7];
      this.note(root * 4 * 2 ** ((melody[Math.floor(s / 4) % 8] ?? 12) / 12), 0.3, 'sawtooth', 0.06);
    }
    if (this.intensity >= 4 && s % 32 >= 28) this.percussion(0.06, 0.09, 2000);
    this.step++;
  }
  effect(kind: string, flow = 1) {
    const pitch = 220 * 2 ** (Math.min(flow, 16) / 12);
    if (kind === 'nova') { this.note(90, 0.45, 'sawtooth', 0.6, 30); this.note(1400, 0.5, 'triangle', 0.4, 180); }
    else if (kind === 'death') this.note(220, 0.4, 'sawtooth', 0.4, 25);
    else if (kind === 'gem') this.note(1100, 0.1, 'sine', 0.14, 1600);
    else if (kind === 'parry') this.note(1600, 0.16, 'square', 0.2, 500);
    else this.note(pitch, 0.17, 'triangle', 0.3, pitch * 2);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  destroy() { this.stop(); void this.context?.close(); }
}
