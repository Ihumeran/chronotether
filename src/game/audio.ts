import { BPM } from './input';

export class ChronoAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  flow = 1;
  enabled = true;
  start() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.14;
      this.master.connect(this.context.destination);
    }
    void this.context.resume();
    if (!this.timer) this.timer = setInterval(() => this.beat(), 60000 / BPM / 2);
  }
  private note(frequency: number, duration: number, type: OscillatorType, volume: number, slide = frequency) {
    const c = this.context;
    const master = this.master;
    if (!c || !master || !this.enabled) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), c.currentTime + duration);
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    osc.connect(gain); gain.connect(master);
    osc.start(); osc.stop(c.currentTime + duration);
  }
  private beat() {
    const bass = [55, 55, 82.41, 55, 65.41, 55, 73.42, 49];
    this.note(bass[this.step % 8] ?? 55, 0.19, 'sawtooth', 0.21);
    if (this.step % 2 === 0) this.note(150, 0.13, 'sine', 0.8, 32);
    this.note(7000, 0.026, 'square', 0.035, 1200);
    if (this.flow >= 4) this.note(220 * 2 ** ((this.step % 5) / 5), 0.22, 'triangle', 0.1);
    if (this.flow >= 8) this.note(440 * 2 ** ((this.step % 3) / 3), 0.3, 'sine', 0.08);
    this.step++;
  }
  effect(kind: string, flow = 1) {
    const pitch = 220 * 2 ** (Math.min(flow, 16) / 12);
    if (kind === 'nova') {
      this.note(90, 0.45, 'sawtooth', 0.8, 30);
      this.note(1400, 0.5, 'triangle', 0.5, 180);
    } else if (kind === 'death') this.note(220, 0.4, 'sawtooth', 0.5, 25);
    else if (kind === 'gem') this.note(1100, 0.1, 'sine', 0.14, 1600);
    else if (kind === 'parry') this.note(1600, 0.16, 'square', 0.3, 500);
    else this.note(pitch, 0.17, 'triangle', 0.35, pitch * 2);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  destroy() { this.stop(); void this.context?.close(); }
}