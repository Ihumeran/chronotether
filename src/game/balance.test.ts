import { describe, expect, it } from 'vitest';
import { endlessHazards, levelHazards, levelInfo, makeHazard, moveHazard, BEAT } from './obstacles';
import { makeChunk } from './world';
import { soundtrackIntensity } from './audio';
import { addRun, ghostPosition } from './ghosts';
import { hazardIdeaSchema, HAZARD_DESIGN_RULES } from './hazard-concept';

describe('playable progression', () => {
  it('offers 50 distinct progressively harder level combinations', () => {
    const levels = Array.from({ length: 50 }, (_, i) => levelInfo(i + 1));
    expect(new Set(levels.map(level => level.name)).size).toBe(50);
    expect(levelInfo(50).difficulty).toBe(1);
    expect(levelInfo(1).difficulty).toBe(0);
    for (let i = 1; i < levels.length; i++) expect(levels[i]?.difficulty).toBeGreaterThan(levels[i - 1]?.difficulty ?? -1);
  });
  it('never stacks more than two hazards in any course section', () => {
    for (const mode of [0, 2, 4]) for (let index = 0; index < 60; index++) {
      for (const level of mode === 4 ? [1, 10, 20, 30, 40, 50] : [1]) expect(makeChunk(index, mode, level).hazards.length).toBeLessThanOrEqual(2);
    }
  });
  it('leaves the opening section free of traps', () => {
    for (const mode of [0, 2, 4]) expect(makeChunk(0, mode, 50).hazards).toEqual([]);
  });
  it('spaces new traps at least 550 units apart', () => {
    for (let i = 1; i <= 50; i++) for (const hazards of [levelHazards(i, i), endlessHazards(i, 0), endlessHazards(i, 2)]) {
      const sorted = hazards.map(h => h.bx).sort((a, b) => a - b);
      if (sorted.length === 2) expect((sorted[1] ?? 0) - (sorted[0] ?? 0)).toBeGreaterThanOrEqual(550);
    }
  });
  it('keeps laser safe windows at least two beats, even at maximum difficulty', () => {
    const laser = makeHazard('laser', 300, 470, 1, 1);
    expect(laser.beats / 2).toBeGreaterThanOrEqual(2);
    for (const cycle of [0.55, 0.7, 0.9]) {
      moveHazard(laser, (cycle - laser.offset / 8 + 1) * laser.beats * BEAT);
      expect(laser.active).toBe(false);
    }
  });
});
describe('adaptive soundtrack and saved competitors', () => {
  it('adds musical layers at 300m intervals and caps intensity at four', () => {
    expect([0, 299, 300, 600, 900, 5000].map(d => soundtrackIntensity(d, 1))).toEqual([1, 1, 2, 3, 4, 4]);
    expect(soundtrackIntensity(0, 8)).toBe(2);
    expect(soundtrackIntensity(0, 1, true)).toBe(2);
  });
  it('races interpolated recorded positions and ranks faster clears first', () => {
    const run = { distance: 400, cleared: true, frames: 60, date: 1, path: [220, 494, 250, 460] };
    const store = addRun({}, 'L1', { ...run, frames: 120 });
    const ranked = addRun(store, 'L1', run);
    expect(ranked['L1']?.[0]?.frames).toBe(60);
    expect(ghostPosition(run, 0)).toEqual({ x: 220, y: 494, done: false });
    expect(ghostPosition(run, 1.5)).toEqual({ x: 235, y: 477, done: false });
    expect(ghostPosition(run, 3).done).toBe(true);
  });
  it('bounds hazard input and gives the model explicit fairness constraints', () => {
    expect(hazardIdeaSchema.safeParse({ idea: 'A swinging crystal pendulum' }).success).toBe(true);
    expect(hazardIdeaSchema.safeParse({ idea: 'x'.repeat(601) }).success).toBe(false);
    expect(HAZARD_DESIGN_RULES).toContain('Maximum 2 traps per 1000-unit section');
    expect(HAZARD_DESIGN_RULES).toContain('at least 2 beats');
  });
});