import { chargePhase } from './input';
import { ChronoEngine, type Racer } from './engine';
import { random, type Tile } from './world';
import { pulseRadius, type Hazard } from './obstacles';
import { ghostPosition } from './ghosts';

export interface Palette { background: string; cyan: string; gold: string; magenta: string; white: string; muted: string; line: string; panel: string; distant: string; sky: string; }
export function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim();
  return { background: token('--background'), cyan: token('--primary'), gold: token('--gold'), magenta: token('--magenta'), white: token('--foreground'), muted: token('--muted-foreground'), line: token('--scene-line'), panel: token('--scene-panel'), distant: token('--scene-distant'), sky: token('--scene-sky') };
}
export class ChronoRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 1000;
  private height = 650;
  private scale = 1;
  private dpr = 1;
  private palette: Palette;
  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    this.ctx = ctx; this.palette = readPalette();
    this.resize();
  }
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(rect.width * this.dpr);
    this.canvas.height = Math.round(rect.height * this.dpr);
    this.scale = rect.height / 650;
    this.width = rect.width / this.scale; this.height = 650;
    this.palette = readPalette();
  }
  draw(game: ChronoEngine) {
    const c = this.ctx; const p = this.palette;
    c.setTransform(this.dpr * this.scale, 0, 0, this.dpr * this.scale, 0, 0);
    c.clearRect(0, 0, this.width, this.height);
    c.fillStyle = p.background; c.fillRect(0, 0, this.width, this.height);
    if (game.mode === 3 && game.status !== 'ready') {
      this.scene(game, game.racers[0] ?? game.player, 0, this.width / 2);
      this.scene(game, game.racers[1] ?? game.player, this.width / 2, this.width / 2);
      c.strokeStyle = p.line; c.lineWidth = 1; c.beginPath(); c.moveTo(this.width / 2, 0); c.lineTo(this.width / 2, this.height); c.stroke();
      c.font = '12px "IBM Plex Mono", monospace'; c.fillStyle = p.cyan; c.fillText('P1 / A', 22, 38); c.fillStyle = p.magenta; c.fillText('P2 / L', this.width / 2 + 22, 38);
    } else this.scene(game, game.player, 0, this.width);
    if (game.flash > 0.01) { c.globalAlpha = game.flash; c.fillStyle = p.white; c.fillRect(0, 0, this.width, this.height); c.globalAlpha = 1; }
  }
  private scene(game: ChronoEngine, racer: Racer, left: number, width: number) {
    const c = this.ctx; const p = this.palette; const t = game.time / 1000;
    const ready = game.status === 'ready';
    const cameraX = ready ? -Math.max(0, (width - 1100) * 0.3) : game.mode === 3 ? Math.max(0, racer.body.position.x - width * 0.3) : game.cameraX;
    const cameraY = game.cameraY;
    c.save(); c.beginPath(); c.rect(left, 0, width, this.height); c.clip(); c.translate(left, 0);
    const sky = c.createLinearGradient(0, 0, 0, 650); sky.addColorStop(0, p.background); sky.addColorStop(0.65, p.sky); sky.addColorStop(1, p.background);
    c.fillStyle = sky; c.fillRect(0, 0, width, 650);
    // The foundry skyline is procedural geometry, with three parallax layers.
    for (let layer = 0; layer < 3; layer++) {
      const factor = 0.08 + layer * 0.08;
      const offset = cameraX * factor;
      for (let i = -1; i < width / 95 + 2; i++) {
        const seed = i + Math.floor(offset / 95) + layer * 51;
        const x = i * 95 - offset % 95;
        const h = 100 + random(seed + 1) * (180 + layer * 25);
        const w = 50 + random(seed + 9) * 50;
        c.fillStyle = layer === 0 ? p.distant : p.panel;
        c.globalAlpha = 0.35 + layer * 0.13;
        c.fillRect(x, 500 - h, w, h + 100);
        c.strokeStyle = p.line; c.lineWidth = 1;
        c.strokeRect(x, 500 - h, w, h + 100);
        c.beginPath(); c.moveTo(x + w * 0.3, 500 - h); c.lineTo(x + w * 0.3, 480); c.stroke();
        for (let j = 0; j < h / 24; j++) {
          c.fillStyle = j % 6 === 0 && layer === 2 ? p.cyan : p.line;
          c.globalAlpha = 0.2;
          c.fillRect(x + 8, 515 - h + j * 24, w * 0.45, 2);
        }
        if (layer === 1) {
          c.strokeStyle = p.line; c.beginPath(); c.moveTo(x + w / 2, 500 - h); c.lineTo(x + w / 2, 460 - h); c.stroke();
          c.globalAlpha = (Math.sin(t * 2 + seed) + 1) * 0.25;
          c.fillStyle = p.magenta; c.fillRect(x + w / 2 - 2, 458 - h, 4, 4);
        }
      }
    }
    c.globalAlpha = 1;
    // Fine atmospheric stars and drifting embers, never decorative glowing blobs.
    for (let i = 0; i < 55; i++) {
      const x = (random(i + 73) * width - cameraX * 0.035 + width * 10) % width;
      const y = random(i + 122) * 490;
      c.fillStyle = i % 9 === 0 ? p.cyan : p.muted;
      c.globalAlpha = 0.12 + random(i + 42) * 0.25;
      c.fillRect(x, y + Math.sin(t * 0.3 + i) * 8, i % 9 === 0 ? 2 : 1, 1);
    }
    c.globalAlpha = 0.15; c.strokeStyle = p.cyan;
    c.beginPath(); c.moveTo(0, 516); c.lineTo(width, 516); c.stroke();
    for (let i = 0; i < 12; i++) {
      const y = 525 + i * i * 1.25;
      c.beginPath(); c.moveTo(0, y); c.lineTo(width, y); c.stroke();
    }
    for (let x = -width; x < width * 2; x += 100) {
      c.beginPath(); c.moveTo(width / 2 + (x - width / 2) * 0.28, 516); c.lineTo(x - cameraX % 100, 650); c.stroke();
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(-cameraX + (Math.random() - 0.5) * game.shake, -cameraY + (Math.random() - 0.5) * game.shake);
    for (const chunk of game.chunks) {
      for (const tile of chunk.tiles) this.tile(tile, game.phase, cameraX, width);
      for (const anchor of chunk.anchors) {
        if (anchor.x < cameraX - 100 || anchor.x > cameraX + width + 100) continue;
        c.save(); c.translate(anchor.x, anchor.y);
        c.strokeStyle = p.cyan; c.lineWidth = 1.4;
        c.globalAlpha = 0.14; this.circle(0, 0, 43 + Math.sin(t * 2) * 3); c.stroke();
        c.globalAlpha = 0.4; c.setLineDash([2, 5]); this.circle(0, 0, 25); c.stroke(); c.setLineDash([]);
        c.globalAlpha = 1; c.rotate(t * 0.3); this.diamond(0, 0, 11); c.stroke();
        c.shadowColor = p.cyan; c.shadowBlur = 14; c.fillStyle = p.cyan; this.diamond(0, 0, 4); c.fill();
        c.shadowBlur = 0; c.restore();
      }
      for (const gem of chunk.gems) if (!gem.taken) {
        c.save(); c.translate(gem.x, gem.y + Math.sin(t * 3 + gem.x) * 3); c.fillStyle = p.gold; c.shadowColor = p.gold; c.shadowBlur = 12;
        this.diamond(0, 0, 5); c.fill(); c.shadowBlur = 0; c.globalAlpha = 0.2; c.strokeStyle = p.gold; this.diamond(0, 0, 9); c.stroke(); c.restore();
      }
      for (const hazard of chunk.hazards) if (!hazard.dead) this.hazard(hazard, game.frame * 1000 / 60);
    }
    if (game.customBoss && !game.customBoss.dead) this.hazard(game.customBoss, game.frame * 1000 / 60);
    for (const [i, run] of game.ghosts.entries()) {
      const g = ghostPosition(run, game.frame);
      if (g.x < cameraX - 100 || g.x > cameraX + width + 100) continue;
      c.save(); c.globalAlpha = g.done ? 0.25 : 0.65;
      c.strokeStyle = i === 0 ? p.gold : p.cyan; c.fillStyle = c.strokeStyle; c.lineWidth = 1.5;
      c.setLineDash([3, 3]); this.diamond(g.x, g.y, 13); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.moveTo(g.x - 35, g.y + 4); c.lineTo(g.x - 15, g.y + 4); c.stroke();
      c.font = '10px "IBM Plex Mono", monospace';
      c.fillText(`${i === 0 ? 'PB' : `SAVED ${i + 1}`} · ${(run.frames / 60).toFixed(1)}s${g.done ? ' / END' : ''}`, g.x - 20, g.y - 25);
      c.restore();
    }
    if (game.mode === 4 && Number.isFinite(game.finishX)) {
      c.strokeStyle = p.gold; c.lineWidth = 4; c.setLineDash([12, 12]);
      c.beginPath(); c.moveTo(game.finishX, 80); c.lineTo(game.finishX, 520); c.stroke(); c.setLineDash([]);
      c.fillStyle = p.gold; c.font = '13px "IBM Plex Mono", monospace'; c.fillText('FINISH', game.finishX - 28, 110);
    }
    c.globalAlpha = 1;
    if (ready) {
      // A tether path previews the opening leap without requiring a splash screen.
      c.strokeStyle = p.cyan; c.globalAlpha = 0.35; c.lineWidth = 1; c.setLineDash([3, 7]);
      c.beginPath(); c.moveTo(220, 493); c.quadraticCurveTo(255, 255, 410, 195); c.quadraticCurveTo(610, 130, 760, 245); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    this.racer(racer, game, game.racers.indexOf(racer) === 1 ? p.magenta : game.progress.skin === 1 ? p.gold : game.progress.skin === 2 ? p.magenta : p.cyan);
    if (game.bossHP > 0) this.boss(game);
    for (const shot of game.projectiles) {
      c.strokeStyle = shot.reflected ? p.cyan : p.magenta; c.lineWidth = 3; c.shadowColor = c.strokeStyle; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(shot.x - shot.vx * 3, shot.y - shot.vy * 3); c.lineTo(shot.x, shot.y); c.stroke(); c.shadowBlur = 0;
    }
    for (const particle of game.particles) {
      c.globalAlpha = particle.life / particle.max;
      c.fillStyle = p[particle.color as keyof Palette] ?? p.cyan;
      c.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    c.globalAlpha = 1;
    if (game.mode === 1 && !ready) {
      c.fillStyle = p.magenta; c.globalAlpha = 0.2; c.fillRect(0, game.plasmaY, width, 700);
      c.globalAlpha = 1; c.strokeStyle = p.magenta; c.lineWidth = 3; c.beginPath();
      for (let x = 0; x <= width; x += 12) { const y = game.plasmaY + Math.sin(x * 0.05 + t * 8) * 5; if (x === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke();
    }
    c.restore();
    // Quiet framing marks, like a live instrument feed.
    c.strokeStyle = p.line; c.lineWidth = 1;
    for (const x of [18, width - 18]) for (const y of [18, 632]) { const dx = x < width / 2 ? 12 : -12; const dy = y < 300 ? 12 : -12; c.beginPath(); c.moveTo(x, y + dy); c.lineTo(x, y); c.lineTo(x + dx, y); c.stroke(); }
    c.restore();
  }
  private hazard(h: Hazard, beatTime: number) {
    const c = this.ctx; const p = this.palette;
    const cycle = (beatTime / (60000 / 128) / h.beats + h.offset / 8) % 1;
    c.save(); c.strokeStyle = h.active ? h.custom ? p[h.custom.color] : p.magenta : p.gold; c.fillStyle = c.strokeStyle;
    c.lineWidth = 2; c.shadowColor = c.strokeStyle; c.shadowBlur = h.active ? 9 : 0;
    if (h.custom) {
      // Player-designed traps stay bright in their own colour; a charging ring shows the safe window.
      const tone = p[h.custom.color];
      c.strokeStyle = tone; c.fillStyle = tone; c.shadowColor = tone; c.shadowBlur = h.active ? 22 : 12; c.lineWidth = 3;
      const ly = Math.max(60, Math.min(h.y, h.by) - h.size - 46);
      const labelX = h.custom.motion === 'follow' ? h.x : h.bx;
      c.font = '600 13px "IBM Plex Mono", monospace'; c.textAlign = 'center';
      c.fillText(h.custom.name.toUpperCase(), labelX, ly, 260);
      c.font = '11px "IBM Plex Mono", monospace';
      c.fillText(h.active ? '▲ ACTIVE — DODGE' : `SAFE · ${Math.max(1, Math.ceil((0.5 - cycle) * h.beats))} BEATS`, labelX, ly + 16);
      if (!h.active) { c.beginPath(); c.arc(h.x, h.y, h.size + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (cycle * 2)); c.stroke(); c.globalAlpha = 0.65; }
      c.translate(h.x, h.y); c.scale(1.5, 1.5); c.translate(-h.x, -h.y); c.lineWidth = 2;
    }
    switch (h.kind) {
      case 'spike':
        for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(h.x + i * 14 - 7, h.y); c.lineTo(h.x + i * 14, h.y - 22); c.lineTo(h.x + i * 14 + 7, h.y); c.closePath(); c.fill(); } break;
      case 'laser':
        c.globalAlpha = h.active ? 0.75 : 0.3; c.setLineDash(h.active ? [] : [5, 8]);
        c.strokeRect(h.x - h.size, 60, h.size * 2, 460); c.setLineDash([]);
        c.globalAlpha = 1; c.fillRect(h.x - 16, 60, 32, 10); c.fillRect(h.x - 16, 510, 32, 10); break;
      case 'flame':
        c.strokeRect(h.x - 20, h.by - 8, 40, 8);
        c.globalAlpha = h.active ? 0.8 : 0.3;
        if (!h.active) c.setLineDash([4, 8]);
        c.strokeRect(h.x - h.size, h.by - h.amp, h.size * 2, h.amp);
        if (h.active) { c.globalAlpha = 0.3; c.fillRect(h.x - h.size, h.by - h.amp, h.size * 2, h.amp); } break;
      case 'crusher':
        c.globalAlpha = 0.3; c.strokeRect(h.x - h.size, 70, h.size * 2, 400); c.globalAlpha = 1;
        c.fillStyle = p.panel; c.fillRect(h.x - h.size, h.y - 400, h.size * 2, 430);
        c.strokeRect(h.x - h.size, h.y - 400, h.size * 2, 430);
        c.fillStyle = p.gold; c.fillRect(h.x - h.size, h.y + 20, h.size * 2, 10); break;
      case 'sweeper':
        c.globalAlpha = 0.3; c.strokeRect(h.x - 140, h.by - h.amp, 280, h.amp * 2);
        c.globalAlpha = 0.85; c.strokeRect(h.x - 140, h.y - h.size, 280, h.size * 2); this.diamond(h.x, h.y, 13); c.fill(); break;
      case 'pulse':
        this.circle(h.x, h.y, pulseRadius(h, beatTime)); c.stroke(); this.diamond(h.x, h.y, 10); c.fill(); break;
      case 'vortex':
        c.globalAlpha = 0.25; this.circle(h.x, h.y, 100); c.stroke(); c.globalAlpha = 1;
        for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(h.x, h.y, h.size + i * 12, cycle * Math.PI * 2 + i, cycle * Math.PI * 2 + i + Math.PI); c.stroke(); }
        c.fillStyle = p.background; this.circle(h.x, h.y, h.size); c.fill(); c.stroke(); break;
      case 'orbit':
        c.globalAlpha = 0.25; c.setLineDash([3, 9]); this.circle(h.bx, h.by, h.amp); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
        this.diamond(h.x, h.y, h.size); c.fill(); break;
      case 'shuttle':
        c.globalAlpha = 0.3; c.setLineDash([5, 7]); c.strokeRect(h.bx - h.amp - h.size, h.by - h.size - 30, (h.amp + h.size) * 2, (h.size + 30) * 2); c.setLineDash([]); c.globalAlpha = 1;
        c.fillStyle = p.panel; c.fillRect(h.x - h.size, h.y - h.size - 30, h.size * 2, (h.size + 30) * 2); c.strokeRect(h.x - h.size, h.y - h.size - 30, h.size * 2, (h.size + 30) * 2); this.diamond(h.x, h.y, 13); c.stroke(); break;
      case 'saw':
        c.translate(h.x, h.y); c.rotate(beatTime * 0.008); c.beginPath();
        for (let i = 0; i < 32; i++) { const angle = i / 32 * Math.PI * 2; const radius = i % 2 ? h.size - 5 : h.size; c.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius); }
        c.closePath(); c.stroke(); this.circle(0, 0, 6); c.fill(); break;
      case 'mine':
        this.circle(h.x, h.y, h.size); c.stroke(); this.diamond(h.x, h.y, 8); c.fill();
        for (let i = 0; i < 4; i++) { const angle = i * Math.PI / 2; c.beginPath(); c.moveTo(h.x + Math.cos(angle) * h.size, h.y + Math.sin(angle) * h.size); c.lineTo(h.x + Math.cos(angle) * (h.size + 8), h.y + Math.sin(angle) * (h.size + 8)); c.stroke(); } break;
      case 'drone':
        c.strokeRect(h.x - 16, h.y - 10, 32, 20); c.fillRect(h.x - 4, h.y - 3, 8, 6); break;
      case 'boss': {
        c.save(); c.translate(h.x, h.y);
        for (let ring = 0; ring < 3; ring++) {
          c.save(); c.rotate(beatTime * 0.0006 * (ring % 2 ? -1 : 1));
          const radius = h.size + ring * 12; c.beginPath();
          for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2; const x = Math.cos(a) * radius; const y = Math.sin(a) * radius; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
          c.stroke(); c.restore();
        }
        this.diamond(0, 0, h.size * 0.55); c.fill();
        c.fillStyle = p.background; this.diamond(0, 0, h.size * 0.25); c.fill();
        c.restore(); break;
      }
    }
    c.restore();
  }
  private tile(tile: Tile, phase: number, cameraX: number, width: number) {
    if (tile.x + tile.w < cameraX - 50 || tile.x > cameraX + width + 50) return;
    const c = this.ctx; const p = this.palette;
    const { x, y, w, h, kind } = tile;
    const inactive = (kind === 'phase' || kind === 'gate') && tile.phase !== phase;
    const color = kind === 'cracked' || kind === 'piston' ? p.gold : kind === 'gate' ? p.magenta : p.cyan;
    c.globalAlpha = inactive ? 0.18 : 1;
    c.fillStyle = p.panel; c.fillRect(x, y, w, h);
    c.strokeStyle = p.line; c.lineWidth = 1; c.strokeRect(x, y, w, h);
    c.strokeStyle = color; c.shadowColor = color; c.shadowBlur = kind === 'floor' ? 6 : 12;
    c.lineWidth = kind === 'gate' ? 3 : 1.5;
    if (inactive) c.setLineDash([5, 5]);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); c.setLineDash([]); c.shadowBlur = 0;
    c.globalAlpha = inactive ? 0.1 : 0.3; c.strokeStyle = p.line;
    if (kind === 'floor') {
      for (let i = 20; i < w; i += 60) { c.beginPath(); c.moveTo(x + i, y + 18); c.lineTo(x + i + 20, y + 18); c.lineTo(x + i + 20, y + 70); c.stroke(); c.fillStyle = p.cyan; c.fillRect(x + i, y + 38, 2, 5); }
    } else if (kind === 'cracked') {
      c.strokeStyle = p.gold; c.beginPath(); c.moveTo(x + w * 0.4, y); c.lineTo(x + w * 0.65, y + h * 0.45); c.lineTo(x + w * 0.3, y + h * 0.65); c.lineTo(x + w * 0.6, y + h); c.stroke();
    } else if (kind === 'gate') {
      c.strokeStyle = p.magenta; c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke();
    }
    c.globalAlpha = 1;
  }
  private racer(r: Racer, game: ChronoEngine, color: string) {
    const c = this.ctx; const p = this.palette; const position = r.body.position;
    const duration = r.input.duration(game.time);
    const phase = chargePhase(duration);
    const chargeColor = phase === 'nova' ? p.white : phase === 'burnout' ? p.magenta : phase === 'gold' ? p.gold : p.cyan;
    if (r.dead) return;
    for (let i = 1; i < r.trail.length; i++) {
      const previous = r.trail[i - 1]; const current = r.trail[i]; if (!previous || !current) continue;
      c.globalAlpha = i / r.trail.length * 0.5;
      c.strokeStyle = color; c.lineWidth = 1 + i / r.trail.length * 6;
      c.beginPath(); c.moveTo(previous.x, previous.y); c.lineTo(current.x, current.y); c.stroke();
    }
    c.globalAlpha = 1;
    if (r.anchor) {
      c.strokeStyle = chargeColor; c.lineWidth = 1.6; c.shadowColor = chargeColor; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(position.x, position.y); c.lineTo(r.anchor.x, r.anchor.y); c.stroke(); c.shadowBlur = 0;
    }
    if (duration > 140) {
      c.strokeStyle = chargeColor; c.lineWidth = 2.5; c.beginPath(); c.arc(position.x, position.y, 27, -Math.PI / 2, -Math.PI / 2 + Math.min(duration / 580, 1) * Math.PI * 2); c.stroke();
      c.strokeStyle = p.line; c.lineWidth = 1; this.circle(position.x, position.y, 32); c.stroke();
      c.fillStyle = chargeColor; c.globalAlpha = 0.7;
      for (let i = 1; i < 22; i++) {
        const x = position.x + i * 15;
        const y = position.y - i * (Math.min(duration / 550, 1.4) * 7 + 6) * game.gravity + i * i * 0.36 * game.gravity;
        this.circle(x, y, 1.5); c.fill();
      }
      c.globalAlpha = 1;
    }
    if (r.shield > game.time || r.invulnerable > game.time) {
      c.strokeStyle = r.invulnerable > game.time ? p.white : p.cyan;
      c.lineWidth = 2; c.globalAlpha = 0.7; this.circle(position.x, position.y, 42 + Math.sin(game.time * 0.02) * 5); c.stroke(); c.globalAlpha = 1;
    }
    if (r.gliding) {
      c.strokeStyle = p.cyan; c.lineWidth = 2; c.globalAlpha = 0.7;
      c.beginPath(); c.moveTo(position.x - 45, position.y + 5); c.quadraticCurveTo(position.x - 25, position.y - 30, position.x, position.y - 17); c.quadraticCurveTo(position.x + 25, position.y - 30, position.x + 45, position.y + 5); c.stroke(); c.globalAlpha = 1;
    }
    c.save(); c.translate(position.x, position.y);
    c.shadowColor = color; c.shadowBlur = 25;
    c.strokeStyle = color; c.lineWidth = 2;
    c.rotate(Math.PI / 4 + Math.sin(game.time * 0.002) * 0.1);
    c.fillStyle = p.background; c.fillRect(-10, -10, 20, 20); c.strokeRect(-10, -10, 20, 20);
    c.fillStyle = duration > 140 ? chargeColor : color; c.fillRect(-4, -4, 8, 8);
    c.shadowBlur = 0; c.restore();
    const beat = ((game.time - game.beatOrigin) % 468.75) / 468.75;
    c.globalAlpha = (1 - beat) * 0.5; c.strokeStyle = color; c.lineWidth = 1; this.circle(position.x, position.y, 18 + beat * 17); c.stroke(); c.globalAlpha = 1;
    if (game.status === 'ready') {
      c.font = '9px "IBM Plex Mono", monospace'; c.fillStyle = p.cyan; c.fillText('YOU', position.x - 10, position.y + 45);
      c.strokeStyle = p.cyan; c.globalAlpha = 0.4; c.beginPath(); c.moveTo(position.x, position.y + 19); c.lineTo(position.x, position.y + 30); c.stroke(); c.globalAlpha = 1;
    }
  }
  private boss(game: ChronoEngine) {
    const c = this.ctx; const p = this.palette;
    c.save(); c.translate(game.bossX, game.bossY);
    c.strokeStyle = p.magenta; c.shadowColor = p.magenta; c.shadowBlur = 18; c.lineWidth = 3;
    for (let j = 0; j < 3; j++) {
      c.save(); c.rotate(game.time * 0.0004 * (j % 2 === 0 ? 1 : -1));
      const r = 45 + j * 27; c.beginPath();
      for (let i = 0; i <= 6; i++) { const angle = i / 6 * Math.PI * 2; const x = Math.cos(angle) * r; const y = Math.sin(angle) * r; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); } c.stroke(); c.restore();
    }
    c.fillStyle = p.gold; this.diamond(0, 0, 19); c.fill(); c.shadowBlur = 0;
    c.fillStyle = p.magenta; c.font = '10px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.fillText(game.sector % 2 === 1 ? 'THE PENDULUM WARDEN' : 'CHRONO-HYDRA', 0, -125); c.restore();
  }
  private circle(x: number, y: number, radius: number) { this.ctx.beginPath(); this.ctx.arc(x, y, radius, 0, Math.PI * 2); }
  private diamond(x: number, y: number, size: number) { const c = this.ctx; c.beginPath(); c.moveTo(x, y - size); c.lineTo(x + size, y); c.lineTo(x, y + size); c.lineTo(x - size, y); c.closePath(); }
}