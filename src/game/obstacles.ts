import { BPM } from './input';
export function random(seed: number) { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

/** Every moving trap is timed in beats, so the course pulses with the soundtrack. */
export const BEAT = 60000 / BPM;
export type HazardKind = 'spike' | 'drone' | 'saw' | 'laser' | 'crusher' | 'pulse' | 'orbit' | 'flame' | 'sweeper' | 'mine' | 'vortex' | 'shuttle' | 'boss';
export type CustomMotion = 'preset' | 'follow' | 'vertical' | 'horizontal' | 'orbit' | 'hover';
export type CustomAttack = 'none' | 'aimed' | 'radial';
export interface Hazard {
  x: number; y: number; kind: HazardKind; dead: boolean;
  bx: number; by: number; amp: number; beats: number; offset: number; active: boolean; size: number;
  attackCycle?: number;
  custom?: { name: string; color: 'cyan' | 'gold' | 'magenta'; motion: CustomMotion; attack: CustomAttack };
}
export const SIGNATURES: { kind: HazardKind; name: string; hint: string }[] = [
  { kind: 'saw', name: 'BUZZSAW SHAFT', hint: 'Spinning blades rise and fall on the beat' },
  { kind: 'laser', name: 'LASER CURTAIN', hint: 'Beams blink on and off — time your pass' },
  { kind: 'crusher', name: 'PISTON CRUSHER', hint: 'Ceiling blocks slam down every bar' },
  { kind: 'pulse', name: 'SHOCKWAVE CORE', hint: 'Ride between the expanding rings' },
  { kind: 'orbit', name: 'ORBITAL MINEFIELD', hint: 'Mines circle a hidden gravity well' },
  { kind: 'flame', name: 'PLASMA GEYSER', hint: 'Floor vents erupt in columns of fire' },
  { kind: 'sweeper', name: 'SCANNER SWEEP', hint: 'A horizontal beam scans up and down' },
  { kind: 'mine', name: 'HUNTER SWARM', hint: 'Seeker mines chase you — parry them' },
  { kind: 'vortex', name: 'SINGULARITY', hint: 'A black hole drags you towards its core' },
  { kind: 'shuttle', name: 'PRISM SHUTTLE', hint: 'Crystal blocks ram back and forth' },
];
export const TIERS = [
  { suffix: '', twist: 'INTRO' },
  { suffix: ' II', twist: 'OVERCLOCK · FASTER RUNNER' },
  { suffix: ' III', twist: 'DENSITY · DOUBLE TRAPS' },
  { suffix: ' IV', twist: 'HYBRID · PAIRED WITH A RIVAL TRAP' },
  { suffix: ' Ω', twist: 'APEX · EVERYTHING AT ONCE' },
];
export const MAX_LEVEL = 50;
export function levelInfo(level: number) {
  const n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  const sig = SIGNATURES[(n - 1) % SIGNATURES.length] ?? { kind: 'saw' as const, name: 'BUZZSAW SHAFT', hint: 'Time your jump' };
  const tier = Math.floor((n - 1) / SIGNATURES.length);
  const t = TIERS[tier] ?? { suffix: '', twist: 'INTRO' };
  return { level: n, tier, kind: sig.kind, name: sig.name + t.suffix, hint: sig.hint, twist: t.twist, chunks: 3 + Math.floor(n / 6), difficulty: (n - 1) / (MAX_LEVEL - 1) };
}
export function makeHazard(kind: HazardKind, x: number, y: number, difficulty: number, seed: number): Hazard {
  const d = Math.max(0, Math.min(1, difficulty));
  const offset = Math.floor(random(seed) * 8);
  const presets: Record<HazardKind, [number, number, number, number]> = {
    // [base y, amplitude, period in beats, size]
    spike: [y, 0, 1, 31], drone: [y, 0, 1, 31],
    saw: [380, 90 + d * 40, 4, 22], laser: [60, 0, 4, 9], crusher: [70, 0, 8 - d * 2, 34],
    pulse: [y, 150 + d * 70, 4 - d * 2, 10], orbit: [330, 85 + d * 25, 8 - d * 4, 14], flame: [520, 220 + d * 80, 4 - d * 2, 15],
    sweeper: [300, 160, 8 - d * 2, 8], mine: [330, 0.9 + d * 0.7, 1, 18], vortex: [330, 0.00015 + d * 0.0002, 1, 22], shuttle: [360, 65 + d * 25, 4, 24], boss: [260, 0, 8, 36],
  };
  const [by, amp, beats, size] = presets[kind];
  return { x, y: by, bx: x, by, kind, dead: false, amp, beats: Math.max(1, beats), offset, active: true, size };
}
/** Advances a trap's motion. `beatTime` is milliseconds since the music's first beat. */
export function moveHazard(h: Hazard, beatTime: number, target?: { x: number; y: number }) {
  const cycle = (beatTime / BEAT / h.beats + h.offset / 8) % 1;
  const wave = Math.sin(cycle * Math.PI * 2);
  switch (h.kind) {
    case 'saw': h.y = h.by + wave * h.amp; break;
    case 'shuttle': h.x = h.bx + wave * h.amp; break;
    case 'orbit': h.x = h.bx + Math.cos(cycle * Math.PI * 2) * h.amp; h.y = h.by + Math.sin(cycle * Math.PI * 2) * h.amp; break;
    case 'laser': h.active = cycle < 0.5; break;
    case 'flame': h.active = cycle > 0.55 && cycle < 0.95; break;
    case 'crusher': { const slam = cycle < 0.18 ? cycle / 0.18 : cycle < 0.45 ? 1 : Math.max(0, 1 - (cycle - 0.45) / 0.4); h.y = h.by + slam * 370; break; }
    case 'sweeper': h.y = h.by + wave * h.amp; break;
    case 'pulse': h.active = true; break;
    case 'mine': if (target && Math.hypot(target.x - h.x, target.y - h.y) < 360) { const a = Math.atan2(target.y - h.y, target.x - h.x); h.x += Math.cos(a) * h.amp; h.y += Math.sin(a) * h.amp; } break;
    default: break;
  }
  if (h.custom) {
    const motion = h.custom.motion;
    if (motion === 'vertical') h.y = h.by + wave * h.amp;
    if (motion === 'horizontal') h.x = h.bx + wave * h.amp;
    if (motion === 'orbit') { h.x = h.bx + Math.cos(cycle * Math.PI * 2) * h.amp; h.y = h.by + Math.sin(cycle * Math.PI * 2) * h.amp; }
    if (motion === 'hover') h.y = h.by + wave * Math.min(28, h.amp);
    if (motion === 'follow' && target) {
      const followX = target.x - (h.kind === 'boss' ? 110 : 120);
      const followY = Math.max(125, Math.min(450, target.y - (h.kind === 'boss' ? 95 : 55)));
      h.x += (followX - h.x) * (h.kind === 'boss' ? 0.045 : 0.025);
      if (h.kind === 'boss') h.x = Math.max(h.x, target.x - 125);
      h.y += (followY - h.y) * (h.kind === 'boss' ? 0.035 : 0.025);
    }
    h.active = cycle >= 0.5;
  }
  return cycle;
}
/** Ring radius for shockwave cores. */
export function pulseRadius(h: Hazard, beatTime: number) { return ((beatTime / BEAT / h.beats + h.offset / 8) % 1) * h.amp; }
export function hits(h: Hazard, px: number, py: number, beatTime: number): boolean {
  if (h.dead || !h.active) return false;
  switch (h.kind) {
    case 'spike': return Math.hypot(h.x - px, h.y - 18 - py) < 31;
    case 'laser': return Math.abs(px - h.x) < h.size + 11 && py > 60 && py < 520;
    case 'flame': return Math.abs(px - h.x) < h.size + 11 && py > h.by - h.amp && py < h.by;
    case 'crusher': return Math.abs(px - h.x) < h.size + 13 && py < h.y + 30 && py > h.y - 400;
    case 'sweeper': return Math.abs(py - h.y) < h.size + 11 && Math.abs(px - h.x) < 140;
    case 'pulse': { const r = pulseRadius(h, beatTime); return r > 28 && Math.abs(Math.hypot(px - h.x, py - h.y) - r) < h.size + 9; }
    case 'vortex': return Math.hypot(px - h.x, py - h.y) < h.size + 11;
    case 'shuttle': return Math.abs(px - h.x) < h.size + 13 && Math.abs(py - h.y) < h.size + 30;
    default: return Math.hypot(h.x - px, h.y - py) < h.size + 13;
  }
}
/** Energy traps can be dodged with invulnerability but never destroyed. */
export function destructible(kind: HazardKind) { return kind === 'spike' || kind === 'drone' || kind === 'saw' || kind === 'mine' || kind === 'orbit' || kind === 'shuttle'; }

// Leave at least 550 world units between trap centres, plus a clear opening chunk.
const SLOTS = [300, 850];
/** Endless modes unlock a new trap every few chunks and pile more on as you go deeper. */
export function endlessHazards(index: number, mode: number): Hazard[] {
  if (index < 3) return [];
  const unlocked = Math.min(SIGNATURES.length, Math.floor((index - 3) / 3) + 1);
  const count = index < 18 ? 1 : 2;
  const difficulty = Math.min(1, index / 45);
  const out: Hazard[] = [];
  for (let i = 0; i < count; i++) {
    const pick = i === 0 ? unlocked - 1 : Math.floor(random(index * 7 + i) * unlocked);
    let kind = SIGNATURES[pick]?.kind ?? 'saw';
    if (mode === 2 && i === count - 1) kind = 'pulse';
    const slot = SLOTS[i] ?? 300;
    out.push(makeHazard(kind, index * 1000 + slot, 470, difficulty, index * 13 + i));
  }
  return out;
}
export function levelHazards(index: number, level: number): Hazard[] {
  const info = levelInfo(level);
  if (index === 0) return [];
  const prev = SIGNATURES[(level + 4) % SIGNATURES.length]?.kind ?? 'saw';
  const count = info.tier >= 3 ? 2 : 1;
  const out: Hazard[] = [];
  for (let i = 0; i < count; i++) {
    let kind = info.kind;
    if (info.tier >= 3 && i % 2 === 1) kind = prev;
    if (info.tier >= 4 && i === 3) kind = SIGNATURES[Math.floor(random(index + level) * SIGNATURES.length)]?.kind ?? 'saw';
    out.push(makeHazard(kind, index * 1000 + (SLOTS[i] ?? 470), 470, info.difficulty, level * 31 + index * 5 + i));
  }
  return out;
}
