import { describe, it, expect } from 'vitest';
import { saveSet, renameSet, deleteSet, parseSets, MAX_SETS } from './hazard-sets';
import type { CustomHazard } from './custom-hazards';
const d: CustomHazard = { name: 'Crystal Pendulum', concept: 'A neon crystal swings in a circle.', counterplay: 'Jump in the safe window.', kind: 'orbit', motion: 'orbit', attack: 'none', color: 'cyan', size: 18, amplitude: 60, periodBeats: 8 };
describe('hazard sets', () => {
  it('saves, renames and deletes a set', () => {
    let sets = saveSet([], 'My Run', [d], 1);
    expect(sets[0]?.name).toBe('My Run');
    sets = renameSet(sets, 'set-1', 'Renamed');
    expect(sets[0]?.name).toBe('Renamed');
    expect(renameSet(sets, 'set-1', '  ')[0]?.name).toBe('Renamed');
    expect(deleteSet(sets, 'set-1')).toEqual([]);
  });
  it('caps the number of saved sets', () => {
    let sets = saveSet([], 'a', [d], 0);
    for (let i = 1; i < 30; i++) sets = saveSet(sets, 'x', [d], i);
    expect(sets).toHaveLength(MAX_SETS);
  });
  it('loads older sets and supplies safe default behavior', () => {
    const old = { name: d.name, concept: d.concept, counterplay: d.counterplay, kind: d.kind, color: d.color, size: d.size, amplitude: d.amplitude, periodBeats: d.periodBeats };
    expect(parseSets([{ id: 'old', name: 'Old set', designs: [old], savedAt: 1 }])[0]?.designs[0]?.motion).toBe('preset');
  });
  it('drops corrupted stored sets', () => {
    expect(parseSets([{ id: 'x', name: 'bad', designs: [{ ...d, kind: 'eval' }], savedAt: 1 }])).toEqual([]);
  });
});
