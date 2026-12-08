/** Recorded runs, replayed as ghost racers on the same deterministic course. */
export const SAMPLE_EVERY = 3;
export const MAX_SAMPLES = 4000;
export interface GhostRun { distance: number; cleared: boolean; frames: number; date: number; path: number[]; }
export type GhostStore = Record<string, GhostRun[]>;
export const GHOST_KEY = 'chrono-tether-ghosts-v1';
export function courseKey(mode: number, level: number) { return mode === 4 ? `L${level}` : `m${mode}`; }
/** Better runs first: a cleared level beats any failed one, faster clears beat slower, otherwise farther wins. */
export function compareRuns(a: GhostRun, b: GhostRun) {
  if (a.cleared !== b.cleared) return a.cleared ? -1 : 1;
  if (a.cleared) return a.frames - b.frames;
  return b.distance - a.distance;
}
export function addRun(store: GhostStore, key: string, run: GhostRun, keep = 4): GhostStore {
  const runs = [...(store[key] ?? []), run].sort(compareRuns).slice(0, keep);
  return { ...store, [key]: runs };
}
export function ghostPosition(run: GhostRun, frame: number): { x: number; y: number; done: boolean } {
  const samples = run.path.length / 2;
  if (samples === 0) return { x: 0, y: 0, done: true };
  const f = frame / SAMPLE_EVERY;
  const i = Math.min(samples - 1, Math.floor(f));
  const j = Math.min(samples - 1, i + 1);
  const k = Math.min(1, f - i);
  const x = (run.path[i * 2] ?? 0) * (1 - k) + (run.path[j * 2] ?? 0) * k;
  const y = (run.path[i * 2 + 1] ?? 0) * (1 - k) + (run.path[j * 2 + 1] ?? 0) * k;
  return { x, y, done: f >= samples - 1 };
}
export function loadGhosts(): GhostStore {
  try { const v = JSON.parse(localStorage.getItem(GHOST_KEY) ?? '{}') as unknown; return v && typeof v === 'object' ? v as GhostStore : {}; } catch { return {}; }
}
export function saveGhosts(store: GhostStore) {
  try { localStorage.setItem(GHOST_KEY, JSON.stringify(store)); } catch { /* Storage full or unavailable. */ }
}
