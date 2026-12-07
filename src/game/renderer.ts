import { chargePhase } from './input';
import { ChronoEngine, type Racer } from './engine';
import { random, type Tile } from './world';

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
      for (const hazard of chunk.hazards) if (!hazard.dead) {
        c.fillStyle = p.magenta; c.strokeStyle = p.magenta; c.shadowColor = p.magenta; c.shadowBlur = 14;
        if (hazard.kind === 'spike') {
          for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(hazard.x + i * 14 - 7, hazard.y); c.lineTo(hazard.x + i * 14, hazard.y - 22); c.lineTo(hazard.x + i * 14 + 7, hazard.y); c.closePath(); c.fill(); }
        } else {
          c.save(); c.translate(hazard.x, hazard.y); c.rotate(Math.sin(t) * 0.2);
          c.strokeRect(-16, -10, 32, 20); c.fillRect(-4, -3, 8, 6); c.beginPath(); c.moveTo(-28, -3); c.lineTo(-16, 0); c.lineTo(-28, 5); c.moveTo(28, -3); c.lineTo(16, 0); c.lineTo(28, 5); c.stroke(); c.restore();
        }
        c.shadowBlur = 0;
      }
    }
    // Simulated ghost racers follow repeatable alternate routes.
    for (let i = 0; i < 4; i++) {
      const gx = ready ? 610 + i * 105 : racer.body.position.x + 120 + i * 100 + Math.sin(t * 0.4 + i) * 160;
      const gy = ready ? 380 - i * 33 : game.mode === 1 ? racer.body.position.y - i * 60 : 455 - Math.max(0, Math.sin(gx / 170 + i)) * (150 + i * 25);
      c.globalAlpha = 0.16 - i * 0.02; c.strokeStyle = i % 2 === 0 ? p.cyan : p.magenta; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(gx - 65, gy + 10); c.quadraticCurveTo(gx - 25, gy + 18, gx, gy); c.stroke();
      this.diamond(gx, gy, 9); c.stroke();
      if (i === 0 && !ready) { c.font = '8px "IBM Plex Mono", monospace'; c.fillStyle = p.cyan; c.fillText('PHANTOM_01', gx - 22, gy - 20); }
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