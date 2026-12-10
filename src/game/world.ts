import Matter from 'matter-js';
import { endlessHazards, levelHazards, levelInfo, makeHazard, random, type Hazard } from './obstacles';
import { customHazards, type CustomHazard } from './custom-hazards';
export { random };
export type { Hazard };

export const MODES = [
  { name: 'Odyssey', subtitle: 'CAMPAIGN SECTORS', code: '01', icon: 'orbit' },
  { name: 'The Tower', subtitle: 'ENDLESS ASCENT', code: '02', icon: 'tower' },
  { name: 'Rhythm Rush', subtitle: 'BEAT-SYNCED RUN', code: '03', icon: 'wave' },
  { name: 'One-Button Duel', subtitle: 'LOCAL · 2 PLAYERS', code: '04', icon: 'duel' },
  { name: 'Level Run', subtitle: '50 HANDCRAFTED TRIALS', code: '05', icon: 'levels' },
  { name: 'Design Your Own Thoughts', subtitle: 'AI · ENDLESS ODYSSEY', code: '06', icon: 'sparkles' },
] as const;
export const BIOMES = ['NEON FOUNDRY', 'ZERO-G OBSERVATORY', 'INVERT SPIRE', 'VOID CORE'];
export const PERKS = [
  { name: 'Triple Tether', description: '3× anchor reach', id: 'tether' },
  { name: 'Explosive Parry', description: 'Reflections cause a blast', id: 'parry' },
  { name: 'Auto-Magnet', description: 'Attract nearby gems', id: 'magnet' },
  { name: 'Time-Dilating Glider', description: 'Slow time while gliding', id: 'glider' },
  { name: 'Chain Lightning', description: 'Slingshots strike drones', id: 'lightning' },
] as const;
export type TileKind = 'floor' | 'platform' | 'phase' | 'piston' | 'cracked' | 'rail' | 'gate';
export interface Tile { body: Matter.Body; x: number; y: number; w: number; h: number; kind: TileKind; phase: number; }
export interface Anchor { x: number; y: number; }
export interface Gem { x: number; y: number; taken: boolean; }
export interface Chunk { index: number; tiles: Tile[]; anchors: Anchor[]; gems: Gem[]; hazards: Hazard[]; }
export function makeChunk(index: number, mode: number, level = 1, designs: readonly CustomHazard[] = []): Chunk {
  const x = index * 1000;
  const tiles: Tile[] = [];
  const add = (px: number, py: number, w: number, h: number, kind: TileKind, phase = 0) => {
    const body = Matter.Bodies.rectangle(px + w / 2, py + h / 2, w, h, { isStatic: true, friction: 0, label: kind });
    tiles.push({ body, x: px, y: py, w, h, kind, phase });
  };
  if (mode === 1) {
    const base = 510 - index * 510;
    add(x, base + 55, 1000, 70, 'floor');
    for (let j = 0; j < 6; j++) add(80 + (j % 2) * 350, base - j * 95, 200, 15, 'platform');
    return { index, tiles, anchors: Array.from({ length: 6 }, (_, j) => ({ x: 270 + (j % 2) * 220, y: base - j * 110 - 120 })), gems: Array.from({ length: 12 }, (_, j) => ({ x: 160 + (j % 2) * 350, y: base - j * 48 - 50, taken: false })), hazards: [] };
  }
  if (mode === 4 && index > levelInfo(level).chunks) {
    add(x, 520, 1000, 130, 'floor');
    return { index, tiles, anchors: [], gems: [], hazards: [] };
  }
  add(x, 520, 690, 130, 'floor');
  add(x + 810, 520, 190, 130, 'floor');
  add(x + 720, 415, 110, 16, 'platform');
  if (index > 0) {
    add(x + 240, 420 - random(index) * 80, 150, 18, index % 3 === 0 ? 'phase' : 'platform', index % 2);
    add(x + 540, 455, 75, 65, index % 4 === 0 ? 'piston' : 'cracked');
    if (mode !== 5 && index % 5 === 0) add(x + 440, 245, 18, 200, 'gate', index % 2);
    if (index % 3 === 0) add(x + 90, 200, 240, 12, 'rail');
  } else add(550, 418, 145, 18, 'platform');
  const anchors = [{ x: x + 410, y: 205 - random(index + 2) * 65 }, { x: x + 765, y: 245 }];
  const gems = Array.from({ length: 7 }, (_, j) => ({ x: x + 325 + j * 45, y: 310 - Math.sin(j / 6 * Math.PI) * 70, taken: false }));
  const spike = (px: number) => makeHazard('spike', px, 520, 0, px);
  const hazards: Hazard[] = mode === 5 ? customHazards(index, designs) : index === 0 ? [] : [spike(x + 180), spike(x + 630)];
  const advanced = mode === 4 ? levelHazards(index, level) : mode === 0 || mode === 2 ? endlessHazards(index, mode) : [];
  // New signature traps replace the old spike/drone pack, never stack on top.
  if (advanced.length) hazards.splice(0, hazards.length, ...advanced);
  return { index, tiles, anchors, gems, hazards };
}