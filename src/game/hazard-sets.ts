import { z } from 'zod';
import { customHazardSchema } from './custom-hazards';

export const HAZARD_SETS_KEY = 'chrono-tether-hazard-sets-v1';
export const MAX_SETS = 20;
export const hazardSetSchema = z.object({ id: z.string().min(1).max(40), name: z.string().trim().min(1).max(40), designs: z.array(customHazardSchema).min(1).max(8), savedAt: z.number() });
export type HazardSet = z.infer<typeof hazardSetSchema>;

export function parseSets(raw: unknown): HazardSet[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(v => { const r = hazardSetSchema.safeParse(v); return r.success ? [r.data] : []; }).slice(0, MAX_SETS);
}
export function loadSets(): HazardSet[] {
  try { return parseSets(JSON.parse(localStorage.getItem(HAZARD_SETS_KEY) ?? '[]')); } catch { return []; }
}
export function storeSets(sets: HazardSet[]) { try { localStorage.setItem(HAZARD_SETS_KEY, JSON.stringify(sets)); } catch { /* best effort */ } }
export function saveSet(sets: HazardSet[], name: string, designs: HazardSet['designs'], now = Date.now()): HazardSet[] {
  const set = hazardSetSchema.parse({ id: `set-${now}`, name: name.trim() || `Set ${sets.length + 1}`, designs, savedAt: now });
  return [set, ...sets].slice(0, MAX_SETS);
}
export function renameSet(sets: HazardSet[], id: string, name: string): HazardSet[] {
  const n = name.trim().slice(0, 40); if (!n) return sets;
  return sets.map(s => s.id === id ? { ...s, name: n } : s);
}
export function deleteSet(sets: HazardSet[], id: string) { return sets.filter(s => s.id !== id); }
