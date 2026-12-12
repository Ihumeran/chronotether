import Matter from 'matter-js';
import { ChronoAudio, soundtrackIntensity } from './audio';
import { OneButtonInput, chargePhase, nextFlow, onBeat, BPM, type Gesture } from './input';
import { BIOMES, MODES, PERKS, makeChunk, type Anchor, type Chunk } from './world';
import { BEAT, destructible, hits, levelInfo, moveHazard, MAX_LEVEL, type Hazard } from './obstacles';
import { MAX_SAMPLES, SAMPLE_EVERY, addRun, courseKey, ghostPosition, loadGhosts, saveGhosts, type GhostRun, type GhostStore } from './ghosts';
import { customHazardSchema, makeCustomBoss, type CustomHazard } from './custom-hazards';

export type GameStatus = 'ready' | 'running' | 'dead' | 'upgrade' | 'paused' | 'cleared';
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }
export interface Projectile { x: number; y: number; vx: number; vy: number; reflected: boolean; life: number; }
export interface Racer {
  body: Matter.Body; input: OneButtonInput; flow: number; gems: number; score: number;
  grounded: boolean; wall: boolean; gliding: boolean; invulnerable: number; shield: number;
  brake: number; slam: boolean; tether: Matter.Constraint | null; anchor: Anchor | null;
  trail: { x: number; y: number }[]; dead: boolean; lastAction: string; actionAt: number;
}
export interface Progress { best: number[]; totalGems: number; runs: number; badges: string[]; skin: number; level: number; }
export interface Snapshot {
  status: GameStatus; mode: number; distance: number; best: number; flow: number; score: number;
  gems: number; biome: string; duration: number; phase: string; action: string; beat: number;
  sector: number; bossHP: number; perkIndex: number; perks: string[]; winner: string;
  progress: Progress; level: number; levelName: string; levelTwist: string; levelHint: string; levelProgress: number;
  ghosts: number; ghostGap: number | null; ghostRank: number;
}
const emptyProgress = (): Progress => ({ best: [0, 0, 0, 0, 0, 0], totalGems: 0, runs: 0, badges: [], skin: 0, level: 1 });
export class ChronoEngine {
  physics = Matter.Engine.create({ gravity: { x: 0, y: 1, scale: 0.0015 }, enableSleeping: false });
  audio = new ChronoAudio();
  status: GameStatus = 'ready';
  mode = 0;
  racers: Racer[] = [];
  chunks: Chunk[] = [];
  particles: Particle[] = [];
  projectiles: Projectile[] = [];
  time = 0;
  beatOrigin = 0;
  readyAt = 0;
  distance = 0;
  sector = 1;
  phase = 0;
  gravity = 1;
  cameraX = 0;
  cameraY = 0;
  shake = 0;
  flash = 0;
  stopUntil = 0;
  bossHP = 0;
  bossX = 0;
  bossY = 270;
  bossShotAt = 0;
  nextBoss = 1000;
  perkIndex = 0;
  perks: string[] = [];
  upgradeAt = 0;
  winner = '';
  plasmaY = 650;
  progress = emptyProgress();
  level = 1;
  frame = 0;
  recording: number[] = [];
  ghosts: GhostRun[] = [];
  ghostStore: GhostStore = {};
  designs: CustomHazard[] = [];
  customBoss: Hazard | null = null;
  private customBossSection = -1;
  addDesign(value: CustomHazard) {
    const parsed = customHazardSchema.safeParse(value);
    if (!parsed.success || this.status === 'running' || this.status === 'upgrade') return false;
    this.designs = [...this.designs.slice(-7), parsed.data];
    this.selectMode(5);
    return true;
  }
  loadDesigns(values: readonly CustomHazard[]) {
    if (this.status === 'running' || this.status === 'upgrade') return false;
    const parsed = values.map(v => customHazardSchema.safeParse(v)).filter(r => r.success).map(r => r.data).slice(-8);
    if (!parsed.length) return false;
    this.designs = parsed;
    this.selectMode(5);
    return true;
  }
  finishX = Infinity;
  private lastHud = 0;
  private readyOffset = 0;
  private selectedMode: number | null = null;
  selectMode(mode: number) {
    if (this.status === 'running' || this.status === 'upgrade') return;
    this.audio.stop(); this.selectedMode = Math.max(0, Math.min(MODES.length - 1, mode));
    this.mode = this.selectedMode; this.level = Math.min(MAX_LEVEL, this.progress.level);
    this.setup(); this.status = 'ready'; this.sendSnapshot();
  }
  constructor(private publish: (snapshot: Snapshot) => void) {
    try {
      const saved = JSON.parse(localStorage.getItem('chrono-tether-v1') ?? 'null') as Partial<Progress> | null;
      if (saved && Array.isArray(saved.best)) { const base = emptyProgress(); this.progress = { ...base, ...saved, best: base.best.map((v, i) => saved.best?.[i] ?? v) }; }
      this.ghostStore = loadGhosts();
    } catch { /* Storage can be unavailable in private browsing. */ }
    this.setup();
    Matter.Events.on(this.physics, 'collisionStart', (event: Matter.IEventCollision<Matter.Engine>) => {
      for (const pair of event.pairs) {
        for (const r of this.racers) {
          const other = pair.bodyA === r.body ? pair.bodyB : pair.bodyB === r.body ? pair.bodyA : null;
          if (!other) continue;
          if (other.label === 'gate') {
            if (r.invulnerable < this.time) this.die(r);
          }
          if (r.slam && other.label === 'cracked') {
            this.burst(other.position.x, other.position.y, 'gold', 25);
            Matter.Composite.remove(this.physics.world, other);
            for (const c of this.chunks) c.tiles = c.tiles.filter(t => t.body !== other);
            Matter.Body.setVelocity(r.body, { x: 7, y: -13 * this.gravity });
            r.slam = false; this.hitStop();
          }
        }
      }
    });
  }
  get player() { const p = this.racers[0]; if (!p) throw new Error('Player not initialized'); return p; }
  private setup() {
    Matter.Composite.clear(this.physics.world, false);
    Matter.Engine.clear(this.physics);
    this.chunks = [];
    this.racers = [];
    this.particles = []; this.projectiles = [];
    this.gravity = 1; this.phase = 0;
    this.physics.gravity.y = 1;
    this.cameraX = 0; this.cameraY = 0;
    this.distance = 0; this.sector = 1; this.perks = [];
    this.nextBoss = 1000; this.bossHP = 0; this.plasmaY = 650;
    this.customBoss = null; this.customBossSection = -1;
    this.winner = ''; this.flash = 0; this.shake = 0;
    this.frame = 0; this.recording = [220, 494];
    this.ghosts = this.mode === 3 || this.mode === 5 ? [] : this.ghostStore[courseKey(this.mode, this.level)] ?? [];
    this.finishX = this.mode === 4 ? (levelInfo(this.level).chunks + 1) * 1000 : Infinity;
    for (let i = 0; i < 3; i++) this.addChunk(i);
    const count = this.mode === 3 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const body = Matter.Bodies.circle(220 + i * 12, 494, 13, { friction: 0, frictionAir: 0.002, restitution: 0, inertia: Infinity, label: 'player', collisionFilter: { group: -1 } });
      const input = new OneButtonInput((g, d, t) => this.gesture(i, g, d, t));
      this.racers.push({ body, input, flow: 1, gems: 0, score: 0, grounded: true, wall: false, gliding: false, invulnerable: 0, shield: 0, brake: 0, slam: false, tether: null, anchor: null, trail: [], dead: false, lastAction: 'READY', actionAt: 0 });
      Matter.Composite.add(this.physics.world, body);
    }
  }
  private addChunk(index: number) {
    const chunk = makeChunk(index, this.mode, this.level, this.designs);
    if (this.mode !== 1) {
      const body = Matter.Bodies.rectangle(index * 1000 + 500, 62, 1000, 30, { isStatic: true, friction: 0, label: 'floor' });
      chunk.tiles.push({ body, x: index * 1000, y: 47, w: 1000, h: 30, kind: 'floor', phase: 0 });
    }
    this.chunks.push(chunk);
    Matter.Composite.add(this.physics.world, chunk.tiles.map(t => t.body));
  }
  press(index = 0, time = performance.now()) {
    if (this.status !== 'ready' && this.status !== 'dead' && this.status !== 'cleared') this.audio.start();
    if (this.status === 'paused') { this.status = 'running'; this.beatOrigin = time; }
    const r = this.racers[index] ?? this.player;
    r.input.down(time);
  }
  release(index = 0, time = performance.now()) { (this.racers[index] ?? this.player).input.up(time); }
  pause() {
    if (this.status === 'running') this.status = 'paused';
    for (const r of this.racers) r.input.cancel();
    this.audio.stop();
    this.sendSnapshot();
  }
  private start(time: number) {
    if (this.mode === 4 && this.status === 'ready') this.level = Math.min(MAX_LEVEL, this.progress.level);
    this.setup(); this.status = 'running'; this.beatOrigin = time;
    this.audio.start(true);
    this.burst(220, 494, 'cyan', 25);
    this.sendSnapshot();
  }
  private gesture(index: number, gesture: Gesture, duration: number, time: number) {
    if (this.status === 'ready' || this.status === 'dead' || this.status === 'cleared') { this.start(time); return; }
    if (this.status === 'upgrade') {
      const perk = PERKS[this.perkIndex];
      if (perk) this.perks.push(perk.id);
      this.status = 'running'; this.sector++; this.bossHP = 0; this.nextBoss += 1000;
      this.burst(this.player.body.position.x, this.player.body.position.y, 'gold', 40);
      this.sendSnapshot(); return;
    }
    if (this.status !== 'running') return;
    const r = this.racers[index]; if (!r || r.dead) return;
    r.flow = nextFlow(r.flow, onBeat(time, this.beatOrigin));
    this.audio.flow = r.flow;
    const p = r.body.position;
    const velocity = r.body.velocity;
    const anchor = this.nearAnchor(r);
    const nova = gesture === 'release' && chargePhase(duration) === 'nova';
    const zeroG = this.sector % 4 === 2;
    let action = '';
    if (gesture === 'double') {
      this.cutTether(r);
      this.phase = 1 - this.phase;
      if (r.wall) {
        Matter.Body.setPosition(r.body, { x: p.x + 90, y: p.y });
        r.invulnerable = time + 600; action = 'WALL-PHASE';
      } else if (r.grounded) {
        r.slam = true; r.invulnerable = time + 350;
        Matter.Body.setPosition(r.body, { x: p.x, y: p.y + 32 * this.gravity });
        Matter.Body.setVelocity(r.body, { x: velocity.x, y: 16 * this.gravity });
        action = 'PHASE-DROP';
      } else if (anchor) {
        r.brake = time + 450; Matter.Body.setVelocity(r.body, { x: 1, y: 0 }); action = 'TETHER-CUT';
      } else {
        r.slam = true; Matter.Body.setVelocity(r.body, { x: 3, y: 22 * this.gravity }); action = 'METEOR SLAM';
      }
      if (this.mode === 3 || this.sector >= 3) {
        this.gravity *= -1; this.physics.gravity.y = this.gravity;
        for (const racer of this.racers) { racer.invulnerable = time + 500; }
        action = 'GRAVITY INVERT';
      }
      this.burst(p.x, p.y, 'magenta', 22);
    } else if (gesture === 'tap') {
      this.phase = 1 - this.phase;
      if (zeroG) {
        r.shield = time + 550; action = 'SONAR PULSE';
        for (const c of this.chunks) for (const h of c.hazards) if (Math.hypot(h.x - p.x, h.y - p.y) < 230) h.dead = true;
      } else if (r.wall) {
        Matter.Body.setVelocity(r.body, { x: 9, y: -12 * this.gravity }); action = 'WALL-KICK';
      } else if (r.grounded) {
        Matter.Body.setVelocity(r.body, { x: Math.max(6, velocity.x), y: -10.5 * this.gravity }); action = 'MICRO-HOP';
      } else if (anchor) {
        this.cutTether(r);
        Matter.Body.setVelocity(r.body, { x: 11, y: -10 * this.gravity }); action = 'QUICK-SNAP';
        this.burst(anchor.x, anchor.y, 'cyan', 15);
      } else {
        r.shield = time + 280;
        Matter.Body.setVelocity(r.body, { x: Math.max(6, velocity.x), y: Math.min(velocity.y * this.gravity, -4) * this.gravity });
        action = 'AIR-PARRY';
      }
    } else {
      const charge = Math.min(duration / 550, 1.4);
      if (r.tether) {
        this.cutTether(r);
        Matter.Body.setVelocity(r.body, { x: 13 + charge * 7, y: -12 * this.gravity }); action = 'ORBIT SLINGSHOT';
        if (this.perks.includes('lightning')) for (const c of this.chunks) for (const h of c.hazards) if (Math.abs(h.x - p.x) < 400) h.dead = true;
      } else if (zeroG) {
        Matter.Body.setVelocity(r.body, { x: 9 + charge * 5, y: -8 * this.gravity }); action = 'HYDRO-THRUSTER';
      } else if (r.wall) {
        Matter.Body.setVelocity(r.body, { x: 14 + charge * 5, y: -8 * this.gravity }); action = 'MAGNETIC BURST';
      } else if (r.grounded) {
        Matter.Body.setVelocity(r.body, { x: 7 + charge * 3, y: -(10 + charge * 10) * this.gravity }); action = 'CHARGED JUMP';
      } else {
        r.gliding = true; r.brake = time + 1800;
        Matter.Body.setVelocity(r.body, { x: 8 + charge * 2, y: -5 * this.gravity }); action = 'AERO-GLIDER';
      }
      if (duration > 580) { r.flow = Math.max(1, r.flow - 2); action = 'BURNOUT'; }
    }
    if (nova) {
      r.invulnerable = time + 950; r.score += 200 * r.flow;
      Matter.Body.setVelocity(r.body, { x: Math.max(16, r.body.velocity.x * 1.3), y: -16 * this.gravity });
      action = 'SUPERNOVA!'; this.flash = 0.65; this.shake = 10; this.hitStop();
      this.burst(p.x, p.y, 'white', 60); this.audio.effect('nova', r.flow);
      if (this.bossHP > 0 && Math.abs(p.x - this.bossX) < 380) this.hitBoss(20);
    } else this.audio.effect(gesture === 'double' ? 'parry' : 'jump', r.flow);
    r.score += 10 * r.flow;
    r.lastAction = action; r.actionAt = time;
    this.sendSnapshot();
  }
  nearAnchor(r: Racer): Anchor | null {
    const p = r.body.position;
    const range = (210 + r.flow * 9) * (this.perks.includes('tether') ? 3 : 1);
    let best: Anchor | null = null; let distance = range;
    for (const c of this.chunks) for (const a of c.anchors) {
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d < distance) { distance = d; best = a; }
    }
    return best;
  }
  private cutTether(r: Racer) {
    if (r.tether) Matter.Composite.remove(this.physics.world, r.tether);
    r.tether = null; r.anchor = null;
  }
  burst(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2; const speed = 1 + Math.random() * 7;
      const life = 25 + Math.random() * 35;
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, max: life, color, size: 1 + Math.random() * 3 });
    }
  }
  private hitStop() { this.stopUntil = this.time + 35; }
  private hitBoss(amount: number) {
    this.bossHP = Math.max(0, this.bossHP - amount);
    this.burst(this.bossX, this.bossY, 'gold', 30); this.hitStop(); this.shake = 8;
    this.audio.effect('parry');
    if (this.bossHP === 0) {
      this.status = 'upgrade'; this.upgradeAt = this.time; this.projectiles = [];
      this.player.score += 1500 * this.player.flow;
      this.unlock('WARDEN BREAKER');
    }
  }
  private unlock(name: string) { if (!this.progress.badges.includes(name)) this.progress.badges.push(name); }
  private die(r: Racer) {
    if (r.dead || this.status !== 'running') return;
    r.dead = true; this.burst(r.body.position.x, r.body.position.y, 'magenta', 45);
    this.cutTether(r); this.shake = 12; this.audio.effect('death');
    if (this.mode === 3 && this.racers.some(p => !p.dead)) {
      const winner = this.racers.findIndex(p => !p.dead);
      this.winner = `PLAYER ${winner + 1} WINS`;
    }
    this.status = 'dead'; this.audio.stop(); this.progress.runs++;
    this.progress.best[this.mode] = Math.max(this.progress.best[this.mode] ?? 0, Math.floor(this.distance));
    this.progress.totalGems += this.racers.reduce((n, p) => n + p.gems, 0);
    if (this.distance >= 100) this.unlock('FIRST CENTURY');
    if (r.flow >= 8) this.unlock('IN THE FLOW');
    if (this.progress.totalGems >= 50) { this.unlock('GOLD RUSH'); this.progress.skin = 1; }
    if (this.progress.totalGems >= 200) { this.unlock('VOID RUNNER'); this.progress.skin = 2; }
    this.saveProgress(); this.recordRun(false);
    this.sendSnapshot();
  }
  private saveProgress() { try { localStorage.setItem('chrono-tether-v1', JSON.stringify(this.progress)); } catch { /* Best effort local persistence. */ } }
  private recordRun(cleared: boolean) {
    if (this.mode === 3 || this.mode === 5 || this.frame < 60) return;
    const run: GhostRun = { distance: Math.floor(this.distance), cleared, frames: this.frame, date: Date.now(), path: this.recording };
    this.ghostStore = addRun(this.ghostStore, courseKey(this.mode, this.level), run, this.mode === 4 ? 3 : 4);
    saveGhosts(this.ghostStore);
  }
  private clearLevel() {
    const r = this.player;
    this.status = 'cleared'; this.audio.stop(); this.progress.runs++;
    r.score += 1000 * this.level;
    this.progress.totalGems += r.gems;
    this.progress.best[4] = Math.max(this.progress.best[4] ?? 0, this.level);
    if (this.level >= this.progress.level) this.progress.level = Math.min(MAX_LEVEL, this.level + 1);
    if (this.level % 10 === 0) this.unlock(`TIER ${this.level / 10} MASTER`);
    if (this.level === MAX_LEVEL) this.unlock('CHRONO LEGEND');
    this.burst(r.body.position.x, r.body.position.y, 'gold', 70); this.flash = 0.5; this.audio.effect('nova', 16);
    this.saveProgress(); this.recordRun(true);
    if (this.level < MAX_LEVEL) this.level++;
    this.sendSnapshot();
  }
  update(time: number) {
    this.time = time;
    if (!this.readyAt) this.readyAt = time;
    if (this.status === 'ready') {
      const held = this.player.input.duration(time);
      const nextMode = this.selectedMode ?? (Math.floor((time - this.readyAt + (held > 140 ? held * 3 : 0)) / 4500) + this.readyOffset) % MODES.length;
      if (nextMode !== this.mode) { this.mode = nextMode; this.setup(); }
    }
    if (this.status === 'upgrade') this.perkIndex = Math.floor((time - this.upgradeAt) / 1300) % 3 + ((this.sector - 1) % 3);
    this.flash *= 0.88; this.shake *= 0.87;
    for (const particle of this.particles) { particle.x += particle.vx; particle.y += particle.vy; particle.vy += 0.03; particle.life--; }
    this.particles = this.particles.filter(p => p.life > 0);
    if (this.status === 'running' && time >= this.stopUntil) this.step();
    if (time - this.lastHud > 50) { this.lastHud = time; this.sendSnapshot(); }
  }
  private step() {
    const time = this.time;
    const zeroG = this.sector % 4 === 2;
    this.physics.gravity.y = this.gravity * (zeroG ? 0.18 : 1);
    for (const chunk of this.chunks) for (const t of chunk.tiles) {
      t.body.isSensor = (t.kind === 'phase' || t.kind === 'gate') && t.phase !== this.phase;
      if (t.kind === 'platform' || t.kind === 'phase') {
        const passing = this.racers.every(r => r.body.velocity.y * this.gravity < 0 || (this.gravity > 0 ? r.body.position.y > t.y + 4 : r.body.position.y < t.y));
        t.body.isSensor = t.body.isSensor || passing;
      }
      if (t.kind === 'piston') {
        const held = this.racers.some(r => r.input.pressed);
        const target = held ? 350 : 455;
        t.y += (target - t.y) * 0.08;
        Matter.Body.setPosition(t.body, { x: t.x + t.w / 2, y: t.y + t.h / 2 });
      }
    }
    const beatTime = this.frame * 1000 / 60;
    this.audio.intensity = soundtrackIntensity(this.distance, this.player.flow, this.bossHP > 0);
    const target = { ...this.player.body.position };
    for (const chunk of this.chunks) for (const h of chunk.hazards) if (!h.dead) {
      moveHazard(h, beatTime, target);
      this.fireCustomAttack(h, beatTime, target);
    }
    this.updateCustomBoss(target, beatTime);
    this.frame++;
    if (this.frame % SAMPLE_EVERY === 0 && this.recording.length < MAX_SAMPLES * 2) this.recording.push(Math.round(target.x), Math.round(target.y));
    for (const r of this.racers) {
      if (r.dead) continue;
      const p = r.body.position;
      const v = r.body.velocity;
      r.grounded = false; r.wall = false;
      for (const chunk of this.chunks) for (const t of chunk.tiles) {
        if (t.body.isSensor) continue;
        if (p.x > t.x - 8 && p.x < t.x + t.w + 8 && (this.gravity > 0 ? Math.abs(p.y + 13 - t.y) < 7 : Math.abs(p.y - 13 - t.y - t.h) < 7)) r.grounded = true;
        if (Math.abs(p.x + 13 - t.x) < 8 && p.y > t.y && p.y < t.y + t.h) r.wall = true;
      }
      if (r.grounded) { r.gliding = false; if (r.slam) { this.burst(p.x, p.y, 'gold', 20); r.slam = false; this.shake = 5; } }
      const duration = r.input.duration(time);
      if (duration > 140 && !r.grounded && !r.tether) {
        const anchor = this.nearAnchor(r);
        if (anchor) {
          r.anchor = anchor;
          r.tether = Matter.Constraint.create({ pointA: anchor, bodyB: r.body, length: Math.hypot(anchor.x - p.x, anchor.y - p.y), stiffness: 0.05, damping: 0.01 });
          Matter.Composite.add(this.physics.world, r.tether);
        } else r.gliding = true;
      }
      if (r.tether) {
        r.tether.length = Math.max(55, r.tether.length - 1.4);
        Matter.Body.applyForce(r.body, p, { x: 0.0028, y: -0.0012 * this.gravity });
      } else if (r.brake < time || r.gliding) {
        const base = this.mode === 2 ? 7.5 : this.mode === 4 ? 5.2 + Math.min(2, levelInfo(this.level).tier * 0.45) : 5.2;
        if (this.mode === 1) {
          const direction = Math.floor(-p.y / 180) % 2 === 0 ? 1 : -1;
          const edgeDirection = p.x > 710 ? -1 : p.x < 70 ? 1 : direction;
          Matter.Body.setVelocity(r.body, { x: edgeDirection * 4, y: v.y });
        } else Matter.Body.setVelocity(r.body, { x: Math.max(base + r.flow * 0.14, v.x * 0.995), y: v.y });
      } else Matter.Body.setVelocity(r.body, { x: v.x * 0.97, y: v.y * 0.1 });
      if (r.gliding && v.y * this.gravity > 2) Matter.Body.setVelocity(r.body, { x: r.body.velocity.x, y: 1.7 * this.gravity });
      if (r.gliding && this.perks.includes('glider')) this.physics.timing.timeScale = 0.65;
      else this.physics.timing.timeScale = 1;
      if (zeroG && duration > 140) Matter.Body.applyForce(r.body, p, { x: 0, y: -0.002 });
      if (r.wall && duration > 140) { Matter.Body.setVelocity(r.body, { x: 0, y: -2 * this.gravity }); this.burst(p.x + 14, p.y, 'gold', 1); }
      r.trail.push({ x: p.x, y: p.y }); if (r.trail.length > 36) r.trail.shift();
      for (const c of this.chunks) {
        for (const gem of c.gems) {
          if (gem.taken) continue;
          const d = Math.hypot(gem.x - p.x, gem.y - p.y);
          if (this.perks.includes('magnet') && d < 190) { gem.x += (p.x - gem.x) * 0.15; gem.y += (p.y - gem.y) * 0.15; }
          if (d < 26) { gem.taken = true; r.gems++; r.score += 50 * r.flow; this.burst(gem.x, gem.y, 'gold', 8); this.audio.effect('gem'); }
        }
        for (const hazard of c.hazards) {
          if (hazard.dead) continue;
          if (hazard.kind === 'vortex') {
            const dx = hazard.x - p.x; const dy = hazard.y - p.y; const d = Math.hypot(dx, dy);
            if (d < 280 && d > 1) Matter.Body.applyForce(r.body, p, { x: dx / d * hazard.amp, y: dy / d * hazard.amp });
          }
          if (hits(hazard, p.x, p.y, beatTime)) {
            if (r.shield > time || r.invulnerable > time || r.slam) {
              if (!destructible(hazard.kind)) continue;
              hazard.dead = true; r.score += 100 * r.flow; this.burst(hazard.x, hazard.y, 'magenta', 20); this.hitStop();
              if (r.slam) Matter.Body.setVelocity(r.body, { x: 8, y: -14 * this.gravity });
            } else this.die(r);
          }
          if (hazard.kind === 'drone' && Math.abs(hazard.x - p.x) < 450 && Math.floor(time / 1600) !== Math.floor((time - 16.67) / 1600)) {
            this.projectiles.push({ x: hazard.x, y: hazard.y, vx: -5, vy: (p.y - hazard.y) / 90, reflected: false, life: 180 });
          }
        }
      }
      const customBoss = this.customBoss;
      if (customBoss && !customBoss.dead && hits(customBoss, p.x, p.y, beatTime)) {
        if (r.shield > time || r.invulnerable > time || r.slam) {
          this.burst(customBoss.x, customBoss.y, customBoss.custom?.color ?? 'cyan', 8);
        } else this.die(r);
      }
      if (this.bossHP > 0 && Math.hypot(p.x - this.bossX, p.y - this.bossY) < 85) {
        if (r.invulnerable > time || r.slam || r.tether) { this.hitBoss(15); r.invulnerable = time + 500; }
        else this.die(r);
      }
      if (p.y > (this.mode === 1 ? this.plasmaY : 800) || p.y < -600 && this.mode !== 1) this.die(r);
      if (r.flow >= 16) this.unlock('PERFECT SYNC');
    }
    Matter.Engine.update(this.physics, 1000 / 60);
    const lead = this.player.body.position;
    if (this.mode === 1) {
      this.cameraX = 0; this.cameraY += (lead.y - 350 - this.cameraY) * 0.08;
      this.distance = Math.max(this.distance, (494 - lead.y) / 10);
      this.plasmaY -= 0.8 + this.distance * 0.001;
      const next = Math.floor(-lead.y / 510) + 2;
      if (!this.chunks.some(c => c.index === next)) this.addChunk(next);
    } else {
      const distance = Math.max(...this.racers.map(r => (r.body.position.x - 220) / 10));
      this.distance = Math.max(this.distance, distance);
      this.cameraX += (Math.max(0, lead.x - 240) - this.cameraX) * 0.1;
      const next = Math.floor(lead.x / 1000) + 2;
      if (!this.chunks.some(c => c.index === next)) this.addChunk(next);
      for (const c of this.chunks.filter(c => c.index < Math.floor(lead.x / 1000) - 1)) {
        Matter.Composite.remove(this.physics.world, c.tiles.map(t => t.body));
      }
      this.chunks = this.chunks.filter(c => c.index >= Math.floor(lead.x / 1000) - 1);
    }
    if (this.mode === 4 && this.status === 'running' && this.player.body.position.x >= this.finishX) this.clearLevel();
    if (this.mode === 5) this.sector = 1 + Math.floor(this.distance / 1000);
    if (this.distance >= this.nextBoss && this.bossHP === 0 && this.mode !== 1 && this.mode !== 4 && this.mode !== 5) {
      this.bossHP = 100; this.bossX = lead.x + 500; this.bossShotAt = time;
    }
    if (this.bossHP > 0) {
      this.bossX += (lead.x + 450 - this.bossX) * 0.03;
      this.bossY = 275 + Math.sin(time * 0.002) * 110;
      if (time - this.bossShotAt > 900) {
        this.bossShotAt = time;
        const angle = Math.atan2(lead.y - this.bossY, lead.x - this.bossX);
        this.projectiles.push({ x: this.bossX, y: this.bossY, vx: Math.cos(angle) * 6, vy: Math.sin(angle) * 6, reflected: false, life: 200 });
      }
    }
    for (const shot of this.projectiles) {
      shot.x += shot.vx; shot.y += shot.vy; shot.life--;
      for (const r of this.racers) {
        const p = r.body.position;
        if (!shot.reflected && Math.hypot(shot.x - p.x, shot.y - p.y) < (r.shield > time ? 65 : 20)) {
          if (r.shield > time || r.invulnerable > time) {
            shot.reflected = true; shot.vx = 10;
            shot.vy = this.bossHP ? (this.bossY - shot.y) / Math.max(1, (this.bossX - shot.x) / 10) : -shot.vy;
            r.score += 100 * r.flow; this.hitStop(); this.shake = 4; this.audio.effect('parry');
            this.burst(shot.x, shot.y, 'cyan', this.perks.includes('parry') ? 30 : 12);
          } else { this.die(r); shot.life = 0; }
        }
      }
      if (shot.reflected && this.bossHP > 0 && Math.hypot(shot.x - this.bossX, shot.y - this.bossY) < 85) { this.hitBoss(this.perks.includes('parry') ? 25 : 10); shot.life = 0; }
      if (shot.reflected) for (const c of this.chunks) for (const h of c.hazards) if (!h.dead && Math.hypot(h.x - shot.x, h.y - shot.y) < 25) { h.dead = true; shot.life = 0; this.burst(h.x, h.y, 'gold', 20); }
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
  }
  private updateCustomBoss(target: { x: number; y: number }, beatTime: number) {
    if (this.mode !== 5) { this.customBoss = null; return; }
    const section = Math.floor(target.x / 1000);
    const design = section >= 1 ? this.designs[(section - 1) % this.designs.length] : undefined;
    if (!design || design.kind !== 'boss') { this.customBoss = null; this.customBossSection = -1; return; }
    if (this.customBossSection !== section || !this.customBoss) {
      this.customBoss = makeCustomBoss(design, section, target);
      this.customBossSection = section;
    }
    moveHazard(this.customBoss, beatTime, target);
    this.fireCustomAttack(this.customBoss, beatTime, target);
  }
  private fireCustomAttack(h: Hazard, beatTime: number, target: { x: number; y: number }) {
    const attack = h.custom?.attack;
    if (!h.active || !attack || attack === 'none') return;
    const cycle = Math.floor(beatTime / (BEAT * h.beats));
    if (h.attackCycle === cycle) return;
    h.attackCycle = cycle;
    if (attack === 'aimed') {
      const angle = Math.atan2(target.y - h.y, target.x - h.x);
      this.projectiles.push({ x: h.x, y: h.y, vx: Math.cos(angle) * 5, vy: Math.sin(angle) * 5, reflected: false, life: 200 });
    } else {
      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2;
        this.projectiles.push({ x: h.x, y: h.y, vx: Math.cos(angle) * 3.5, vy: Math.sin(angle) * 3.5, reflected: false, life: 150 });
      }
    }
  }
  snapshot(): Snapshot {
    const r = this.player;
    const duration = r.input.duration(this.time);
    const beat = ((this.time - this.beatOrigin) % (60000 / BPM)) / (60000 / BPM);
    return { status: this.status, mode: this.mode, distance: Math.floor(this.distance), best: this.progress.best[this.mode] ?? 0,
      flow: r.flow, score: r.score, gems: r.gems, biome: BIOMES[(this.sector - 1) % 4] ?? 'NEON FOUNDRY',
      duration: Math.round(duration), phase: chargePhase(duration), action: duration > 140 ? 'HOLD' : r.lastAction,
      beat, sector: this.sector, bossHP: this.bossHP, perkIndex: this.perkIndex, perks: this.perks, winner: this.winner, progress: this.progress,
      level: this.status === 'ready' ? Math.min(MAX_LEVEL, this.progress.level) : this.level, ...this.levelText(),
      levelProgress: this.mode === 4 && this.finishX < Infinity ? Math.min(1, Math.max(0, (r.body.position.x - 220) / (this.finishX - 220))) : 0,
      ghosts: this.ghosts.length, ghostGap: this.ghostGap(), ghostRank: this.ghostRank() };
  }
  private levelText() {
    const info = levelInfo(this.status === 'ready' ? this.progress.level : this.level);
    return { levelName: info.name, levelTwist: info.twist, levelHint: info.hint };
  }
  /** Metres ahead (+) or behind (−) your personal-best ghost at this exact moment of the run. */
  ghostGap(): number | null {
    const pb = this.ghosts[0];
    if (!pb || this.status === 'ready') return null;
    const g = ghostPosition(pb, this.frame); const p = this.player.body.position;
    return Math.round(this.mode === 1 ? (g.y - p.y) / 10 : (p.x - g.x) / 10);
  }
  ghostRank(): number {
    const p = this.player.body.position;
    return 1 + this.ghosts.filter(run => { const g = ghostPosition(run, this.frame); return this.mode === 1 ? g.y < p.y : g.x > p.x; }).length;
  }
  private sendSnapshot() { this.publish(this.snapshot()); }
  destroy() { this.audio.destroy(); Matter.Events.off(this.physics, 'collisionStart'); Matter.Composite.clear(this.physics.world, false); }
}