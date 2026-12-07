import { describe, expect, it } from 'vitest';
import { OneButtonInput, chargePhase, nextFlow, onBeat, type Gesture } from './input';

describe('one-button precision rules', () => {
  const collect = () => {
    const events: { gesture: Gesture; duration: number }[] = [];
    const input = new OneButtonInput((gesture, duration) => events.push({ gesture, duration }));
    return { input, events };
  };
  it('a press shorter than 140ms is a tap', () => {
    const { input, events } = collect(); input.down(1000); input.up(1139);
    expect(events).toEqual([{ gesture: 'tap', duration: 139 }]);
  });
  it('140ms begins a charged release rather than a tap', () => {
    const { input, events } = collect(); input.down(1000); input.up(1140);
    expect(events).toEqual([{ gesture: 'release', duration: 140 }]);
  });
  it('two taps within 240ms invert once', () => {
    const { input, events } = collect(); input.down(1000); input.up(1050); input.down(1230); input.up(1290);
    expect(events.map(e => e.gesture)).toEqual(['tap', 'double']);
  });
  it('taps more than 240ms apart are separate', () => {
    const { input, events } = collect(); input.down(1000); input.up(1050); input.down(1240); input.up(1291);
    expect(events.map(e => e.gesture)).toEqual(['tap', 'tap']);
  });
  it('the white-hot supernova window is exactly 450–580ms', () => {
    expect(chargePhase(449)).toBe('gold'); expect(chargePhase(450)).toBe('nova');
    expect(chargePhase(580)).toBe('nova'); expect(chargePhase(581)).toBe('burnout');
  });
  it('rhythm sync includes ±75ms around the beat and excludes 76ms', () => {
    expect(onBeat(1075, 1000)).toBe(true); expect(onBeat(1076, 1000)).toBe(false);
    expect(onBeat(1393.75, 1000)).toBe(true); expect(onBeat(1392.75, 1000)).toBe(false);
  });
  it('flow cannot exceed 16x or drop below 1x', () => {
    expect(nextFlow(16, true)).toBe(16); expect(nextFlow(1, false)).toBe(1);
    expect(nextFlow(7, true)).toBe(8);
  });
  it('repeated keydown events do not restart the charge clock', () => {
    const { input, events } = collect(); input.down(1000); input.down(1250); input.up(1500);
    expect(events).toEqual([{ gesture: 'release', duration: 500 }]);
  });
});