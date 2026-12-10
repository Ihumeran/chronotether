import { describe, it, expect, vi } from 'vitest';
import { customHazards, customHazardSchema, type CustomHazard } from './custom-hazards';
import { makeChunk, MODES } from './world';
import { BEAT, hits, moveHazard } from './obstacles';
import { ChronoEngine } from './engine';

const design: CustomHazard = { name: 'Crystal Pendulum', concept: 'A neon crystal swings in a circle around its anchor.', counterplay: 'Jump past during the gold safe window.', kind: 'orbit', color: 'cyan', size: 18, amplitude: 60, periodBeats: 8 };

describe('Design Your Own Thoughts', () => {
  it('adds a separate sixth mode with the requested name', () => {
    expect(MODES[5]?.name).toBe('Design Your Own Thoughts');
    expect(MODES).toHaveLength(6);
  });
  it('starts on the same Odyssey terrain with an empty opening section', () => {
    const odyssey = makeChunk(0, 0);
    const custom = makeChunk(0, 5, 1, [design]);
    expect(custom.tiles.map(t => [t.x, t.y, t.w, t.kind])).toEqual(odyssey.tiles.map(t => [t.x, t.y, t.w, t.kind]));
    expect(custom.hazards).toEqual([]);
  });
  it('adds the player-designed trap without stacking base traps, even far into an unlimited run', () => {
    for (const index of [1, 2, 5, 50, 10000]) {
      const chunk = makeChunk(index, 5, 1, [design]);
      expect(chunk.hazards).toHaveLength(1);
      expect(chunk.hazards[0]?.kind).toBe('orbit');
      expect(chunk.hazards[0]?.custom?.name).toBe('Crystal Pendulum');
      expect(chunk.tiles.some(t => t.kind === 'gate')).toBe(false);
    }
  });
  it('rotates additional player ideas through the endless course', () => {
    expect(customHazards(2, [design, { ...design, name: 'Plasma Vent', kind: 'flame' }])[0]?.kind).toBe('flame');
    expect(customHazards(3, [design, { ...design, kind: 'flame' }])[0]?.kind).toBe('orbit');
  });
  it('makes every custom trap nonlethal for at least four beats per cycle', () => {
    for (const kind of customHazardSchema.shape.kind.options) {
      const h = customHazards(1000, [{ ...design, kind }])[0];
      if (!h) throw new Error('Missing generated trap');
      expect(h.beats / 2).toBeGreaterThanOrEqual(4);
      moveHazard(h, 3 * BEAT);
      expect(h.active).toBe(false);
      expect(hits(h, h.x, h.y, 3 * BEAT)).toBe(false);
      moveHazard(h, 5 * BEAT);
      expect(h.active).toBe(true);
    }
  });
  it('rejects generated code and unsafe motion parameters', () => {
    expect(customHazardSchema.safeParse({ ...design, kind: 'eval' }).success).toBe(false);
    expect(customHazardSchema.safeParse({ ...design, size: 1000 }).success).toBe(false);
    expect(customHazardSchema.safeParse({ ...design, periodBeats: 1 }).success).toBe(false);
  });
  it('prepares a playable custom run with no finish line or mismatched ghosts', () => {
    const engine = new ChronoEngine(() => {});
    vi.spyOn(engine.audio, 'start').mockImplementation(() => {});
    expect(engine.addDesign(design)).toBe(true);
    engine.press(0, 1000); engine.release(0, 1050);
    expect(engine.mode).toBe(5);
    expect(engine.status).toBe('running');
    expect(engine.finishX).toBe(Infinity);
    expect(engine.chunks[1]?.hazards[0]?.custom?.name).toBe(design.name);
    expect(engine.ghosts).toEqual([]);
    engine.destroy();
  });
});
