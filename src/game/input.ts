export const TAP_MS = 140;
export const DOUBLE_TAP_MS = 240;
export const NOVA_START_MS = 450;
export const NOVA_END_MS = 580;
export const BEAT_WINDOW_MS = 75;
export const BPM = 128;
export type Gesture = 'tap' | 'double' | 'release';
export type ChargePhase = 'tap' | 'blue' | 'gold' | 'nova' | 'burnout';

export function chargePhase(duration: number): ChargePhase {
  if (duration < TAP_MS) return 'tap';
  if (duration < 300) return 'blue';
  if (duration < NOVA_START_MS) return 'gold';
  if (duration <= NOVA_END_MS) return 'nova';
  return 'burnout';
}
export function onBeat(time: number, origin: number): boolean {
  const beat = 60000 / BPM;
  const phase = ((time - origin) % beat + beat) % beat;
  return Math.min(phase, beat - phase) <= BEAT_WINDOW_MS;
}
export function nextFlow(flow: number, synced: boolean): number {
  return synced ? Math.min(16, flow + 1) : Math.max(1, flow - 1);
}

export class OneButtonInput {
  pressed = false;
  started = 0;
  lastTap = -Infinity;
  constructor(private emit: (gesture: Gesture, duration: number, time: number) => void) {}
  down(time: number) {
    if (this.pressed) return;
    this.pressed = true;
    this.started = time;
  }
  up(time: number) {
    if (!this.pressed) return;
    const duration = time - this.started;
    this.pressed = false;
    if (duration < TAP_MS) {
      if (time - this.lastTap <= DOUBLE_TAP_MS) {
        this.lastTap = -Infinity;
        this.emit('double', duration, time);
      } else {
        this.lastTap = time;
        this.emit('tap', duration, time);
      }
    } else {
      this.lastTap = -Infinity;
      this.emit('release', duration, time);
    }
  }
  cancel() { this.pressed = false; this.lastTap = -Infinity; }
  duration(time: number) { return this.pressed ? time - this.started : 0; }
}