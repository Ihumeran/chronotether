import { describe, it, expect, vi } from 'vitest';
import { customHazards, customHazardSchema, enforceIdeaBehavior, makeCustomBoss, type CustomHazard } from './custom-hazards';
import { makeChunk, MODES } from './world';
import { BEAT, hits, moveHazard } from './obstacles';
import { ChronoEngine } from './engine';

const design: CustomHazard = { name: 'Crystal Pendulum', concept: 'A neon crystal swings in a circle around its anchor.', counterplay: 'Jump past during the gold safe window.', kind: 'orbit', motion: 'orbit', attack: 'none', color: 'cyan', size: 18, amplitude: 60, periodBeats: 8 };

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
    for (const kind of customHazardSchema.shape.kind.options.filter(kind => kind !== 'boss')) {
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
  it('preserves explicit boss, following and shooting requests even if the model chooses a weaker preset', () => {
    const interpreted = enforceIdeaBehavior({ ...design, kind: 'saw', motion: 'vertical', attack: 'none' }, 'A boss following me that shoots bolts');
    expect(interpreted.kind).toBe('boss');
    expect(interpreted.motion).toBe('follow');
    expect(interpreted.attack).toBe('aimed');
  });
  it('turns a boss idea into a following enemy instead of a stationary trap', () => {
    const boss = customHazardSchema.parse({ ...design, kind: 'boss', motion: 'follow', attack: 'aimed' });
    expect(customHazards(1, [boss])).toEqual([]);
    const h = makeCustomBoss(boss, 1, { x: 1000, y: 350 });
    moveHazard(h, 3 * BEAT, { x: 1800, y: 300 });
    expect(h.active).toBe(false);
    expect(hits(h, h.x, h.y, 3 * BEAT)).toBe(false);
    moveHazard(h, 5 * BEAT, { x: 1800, y: 300 });
    expect(h.active).toBe(true);
    for (let frame = 0; frame < 90; frame++) moveHazard(h, frame * 1000 / 60, { x: 1800, y: 300 });
    expect(h.x).toBeGreaterThan(1400);
    expect(h.x).toBeLessThan(1800);
    expect(h.y).toBeLessThan(260);
    expect(h.custom?.attack).toBe('aimed');
  });
  it('keeps a following boss and its aimed attack in the real engine', async () => {
    const Matter = (await import('matter-js')).default;
    const engine = new ChronoEngine(() => {});
    vi.spyOn(engine.audio, 'start').mockImplementation(() => {});
    engine.addDesign({ ...design, kind: 'boss', motion: 'follow', attack: 'aimed' });
    engine.press(0, 1000); engine.release(0, 1050);
    engine.player.invulnerable = 5000;
    Matter.Body.setPosition(engine.player.body, { x: 1200, y: 350 });
    engine.update(1100);
    expect(engine.customBoss?.custom?.name).toBe(design.name);
    expect(engine.projectiles).toHaveLength(0);
    const firstX = engine.customBoss?.x ?? 0;
    Matter.Body.setPosition(engine.player.body, { x: 1500, y: 300 });
    engine.update(1117);
    const pursuitX = engine.customBoss?.x ?? 0;
    expect(Math.abs(1500 - 110 - pursuitX)).toBeLessThan(Math.abs(1500 - 110 - firstX));
    engine.frame = 150;
    engine.update(1134);
    expect(engine.projectiles).toHaveLength(1);
    engine.update(1151);
    expect(engine.projectiles).toHaveLength(1);
    engine.destroy();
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
