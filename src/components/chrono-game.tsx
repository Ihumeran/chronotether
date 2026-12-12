import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, AudioLines, ChevronRight, CircleDot, Cpu, Crosshair, Ghost, Keyboard, Mouse, Orbit, Radio, Sparkles, Swords, TowerControl, Trophy, Volume2, VolumeX, Pause, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChronoEngine, type Snapshot } from '@/game/engine';
import { ChronoRenderer } from '@/game/renderer';
import { HazardWorkshop } from './hazard-workshop';
import { MODES, PERKS } from '@/game/world';
import { type CustomHazard } from '@/game/custom-hazards';

const initial: Snapshot = {
  status: 'ready', mode: 0, distance: 0, best: 0, flow: 1, score: 0, gems: 0,
  biome: 'NEON FOUNDRY', duration: 0, phase: 'tap', action: 'READY', beat: 0,
  sector: 1, bossHP: 0, perkIndex: 0, perks: [], winner: '',
  progress: { best: [0, 0, 0, 0, 0], totalGems: 0, runs: 0, badges: [], skin: 0, level: 1 },
  level: 1, levelName: '', levelTwist: '', levelHint: '', levelProgress: 0, ghosts: 0, ghostGap: null, ghostRank: 1,
};
const titles = [['NEON', 'FOUNDRY'], ['PLASMA', 'ASCENT'], ['RHYTHM', 'RUSH'], ['PARALLEL', 'WORLDS'], ['LEVEL', 'RUN'], ['YOUR', 'THOUGHTS']];
const modeIcons = [Orbit, TowerControl, AudioLines, Swords, Trophy, Sparkles];

export function ChronoGame() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<ChronoEngine | null>(null);
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<Snapshot>(initial);
  const [designs, setDesigns] = useState<CustomHazard[]>([]);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const engine = new ChronoEngine(setHud);
    const renderer = new ChronoRenderer(element);
    engineRef.current = engine;
    let frame = 0; let last = 0; let accumulator = 0;
    const loop = (time: number) => {
      if (!last) last = time;
      accumulator += Math.min(time - last, 70); last = time;
      if (accumulator >= 1000 / 60) {
        while (accumulator >= 1000 / 60) { engine.update(time - accumulator + 1000 / 60); accumulator -= 1000 / 60; }
        renderer.draw(engine);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    const observer = new ResizeObserver(() => renderer.resize()); observer.observe(element);
    const keyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, button, [data-game-controls]')) return;
      const duel = engine.mode === 3 && engine.status !== 'ready';
      const player = duel && event.code === 'KeyL' ? 1 : 0;
      if (event.code === 'Space' || duel && (event.code === 'KeyA' || event.code === 'KeyL')) {
        event.preventDefault(); if (!event.repeat) engine.press(player);
      }
    };
    const keyUp = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, button, [data-game-controls]')) return;
      const duel = engine.mode === 3 && engine.status !== 'ready';
      if (event.code === 'Space' || duel && (event.code === 'KeyA' || event.code === 'KeyL')) {
        event.preventDefault(); engine.release(duel && event.code === 'KeyL' ? 1 : 0);
      }
    };
    const pointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0 && !(event.button === 2 && engine.mode === 3)) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('a, input, textarea, button, [data-game-controls]')) return;
      const player = engine.mode === 3 && engine.status !== 'ready' && (event.button === 2 || event.pointerType === 'touch' && event.clientX > innerWidth / 2) ? 1 : 0;
      engine.press(player);
    };
    const pointerUp = (event: PointerEvent) => {
      if (event.target instanceof HTMLElement && event.target.closest('a, input, textarea, button, [data-game-controls]')) return;
      const player = engine.mode === 3 && engine.status !== 'ready' && (event.button === 2 || event.pointerType === 'touch' && event.clientX > innerWidth / 2) ? 1 : 0;
      engine.release(player);
    };
    const visibility = () => { if (document.hidden) engine.pause(); };
    const blur = () => engine.pause();
    const context = (event: MouseEvent) => { if (engine.mode === 3) event.preventDefault(); };
    window.addEventListener('keydown', keyDown); window.addEventListener('keyup', keyUp);
    window.addEventListener('pointerdown', pointerDown); window.addEventListener('pointerup', pointerUp);
    window.addEventListener('pointercancel', pointerUp); window.addEventListener('blur', blur);
    window.addEventListener('contextmenu', context); document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); engine.destroy(); engineRef.current = null;
      window.removeEventListener('keydown', keyDown); window.removeEventListener('keyup', keyUp);
      window.removeEventListener('pointerdown', pointerDown); window.removeEventListener('pointerup', pointerUp);
      window.removeEventListener('pointercancel', pointerUp); window.removeEventListener('blur', blur);
      window.removeEventListener('contextmenu', context); document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  const mode = MODES[hud.mode] ?? MODES[0];
  const title = titles[hud.mode] ?? titles[0];
  const running = hud.status === 'running';
  const launch = () => { const engine = engineRef.current; if (engine) { engine.press(); engine.release(); } };
  const nova = hud.action === 'SUPERNOVA!' || hud.phase === 'nova';
  return (
    <main className="chrono-shell">
      <header className="chrono-header">
        <div className="brand">
          <Crosshair className="brand-mark" strokeWidth={1.4} aria-hidden="true" />
          <div><h1>CHRONO<span>—</span>TETHER</h1><div className="brand-sub">ONE BUTTON. INFINITE MOMENTUM.</div></div>
        </div>
        <div className="header-status" data-game-controls="ignore">
          <Button variant="ghost" size="icon" title={muted ? 'Unmute soundtrack' : 'Mute soundtrack'} aria-label={muted ? 'Unmute soundtrack' : 'Mute soundtrack'} onClick={() => { const enabled = muted; engineRef.current?.audio.setEnabled(enabled); setMuted(!muted); }}>{muted ? <VolumeX /> : <Volume2 />}</Button>
          {running && <Button variant="ghost" size="icon" title="Pause run" aria-label="Pause run" onClick={() => engineRef.current?.pause()}><Pause /></Button>}
          <span className="audio-status"><Radio className="inline mr-2 size-3" />PROCEDURAL AUDIO</span>
          <span className="version-status">V.01.00</span>
          <span><i className="status-dot" />{running ? 'SYSTEM LIVE' : 'SYSTEM READY'}</span>
        </div>
      </header>

      <div className="session-bar">
        <div className="session-name"><span className="session-label">PLAY /</span><Orbit /><span>{mode.name.toUpperCase()}</span><ChevronRight className="text-muted-foreground" /><span className="text-muted-foreground">SECTOR {String(hud.sector).padStart(2, '0')}</span></div>
        <div><Trophy className="inline mr-2 size-3 text-gold" />BEST <span className="text-foreground">{String(hud.best).padStart(5, '0')}</span> m</div>
      </div>

      <section className="game-instrument" aria-label="CHRONO-TETHER game">
        <div className="game-hud" aria-label="Game statistics">
          <div className="hud-stat"><div className="hud-label"><Crosshair />DISTANCE</div><div className="hud-value" data-testid="distance">{String(hud.distance).padStart(5, '0')}<small>m</small></div></div>
          <div className="hud-stat"><div className="hud-label"><Zap />FLOW MULTIPLIER</div><div className="hud-value flow-value">×{hud.flow}<span className="flow-pips">{Array.from({ length: 16 }, (_, i) => <i key={i} className={i < hud.flow ? 'active' : ''} />)}</span></div></div>
          <div className="hud-stat"><div className="hud-label"><Orbit />{hud.bossHP > 0 ? 'BOSS ENCOUNTER' : `SECTOR ${String(hud.sector).padStart(2, '0')} / BIOME`}</div><div className="hud-value hud-biome">{hud.bossHP > 0 ? (hud.sector % 2 ? 'PENDULUM WARDEN' : 'CHRONO-HYDRA') : hud.mode === 1 ? 'PLASMA ASCENT' : hud.mode === 4 ? `LEVEL ${hud.level} / 50` : hud.biome}</div>{hud.bossHP > 0 && <div className="boss-meter">{Array.from({ length: 10 }, (_, i) => <i className={i * 10 < hud.bossHP ? '' : 'empty'} key={i} />)}</div>}</div>
          <div className="hud-stat"><div className="hud-label"><Sparkles />{running ? 'ENERGY COLLECTED' : 'PERSONAL BEST'}</div><div className="hud-value">{running ? String(hud.gems).padStart(3, '0') : String(hud.best).padStart(5, '0')}<small>{running ? 'gems' : 'm'}</small></div></div>
        </div>

        <div className="scene">
          <canvas ref={canvas} aria-label="Neon foundry action platformer. Space, click, or touch to play." />
          <div className="scene-metadata"><span className="live-tag">● LIVE</span><span>SIMULATION / {String(hud.sector).padStart(2, '0')}</span></div>
          <div className="scene-signal"><Activity />60 FPS<span className="text-primary">/</span>128 BPM</div>
          {hud.status === 'ready' && <div className="start-overlay"><div className="start-content">
            <div className="sector-eyebrow">{mode.name.toUpperCase()} / {mode.code}</div>
            <h2 className="sector-title">{title?.[0]}<span>{title?.[1]}</span></h2>
            <p className="sector-caption">{hud.mode === 5 ? 'YOUR IMAGINATION. INFINITE MOMENTUM.' : hud.mode === 3 ? 'TWO RUNNERS. ONE SHARED GRAVITY.' : hud.mode === 2 ? 'FIND THE BEAT. ENTER THE FLOW.' : hud.mode === 1 ? 'THE ONLY WAY IS UP.' : hud.mode === 4 ? `${hud.levelName} · ${hud.levelTwist}` : 'TIME BENDS. MOMENTUM NEVER STOPS.'}</p>
            <Button variant="launch" onClick={launch} aria-label="Start selected game mode"><Zap />{hud.mode === 0 ? 'ENTER THE FOUNDRY' : 'LAUNCH RUN'}<ArrowRight /></Button>
            <span className="start-key">SPACE / CLICK / TAP TO BEGIN</span>
          </div></div>}
          {hud.status === 'cleared' && <div className="start-overlay"><div className="start-content"><div className="sector-eyebrow">LEVEL CLEARED</div><h2 className="sector-title">NEXT<span>LEVEL {String(hud.level).padStart(2, '0')}</span></h2><p className="sector-caption">{hud.levelName} · {hud.levelTwist}</p><Button variant="launch" onClick={launch} aria-label="Next level"><Zap />NEXT LEVEL<ArrowRight /></Button></div></div>}
          {hud.status === 'dead' && <div className="start-overlay"><div className="start-content">
            <div className="sector-eyebrow">{hud.winner || 'SIGNAL LOST'}</div>
            <h2 className="sector-title death-title">RUN<span>TERMINATED</span></h2>
            <div className="death-score"><div><strong>{hud.distance} m</strong><span>DISTANCE</span></div><div><strong>{hud.score.toLocaleString()}</strong><span>SCORE</span></div><div><strong>{hud.gems}</strong><span>GEMS</span></div></div>
            <Button variant="launch" onClick={launch} aria-label="Restart game"><Zap />RUN IT BACK<ArrowRight /></Button><span className="start-key">ONE TAP. ZERO DOWNTIME.</span>
          </div></div>}
          {hud.status === 'paused' && <div className="start-overlay"><div className="start-content"><div className="sector-eyebrow">TIME SUSPENDED</div><h2 className="sector-title">PAUSED</h2><Button variant="launch" onClick={launch} aria-label="Resume game"><ArrowRight />RESUME RUN</Button></div></div>}
          {hud.status === 'upgrade' && <div className="start-overlay"><div className="start-content"><div className="sector-eyebrow">SECTOR COMPLETE</div><h2 className="sector-title">OVERCLOCK</h2><div className="upgrade-orbs">{PERKS.slice((hud.sector - 1) % 3, (hud.sector - 1) % 3 + 3).map((perk, i) => <div className={`upgrade-orb ${i + (hud.sector - 1) % 3 === hud.perkIndex ? 'selected' : ''}`} key={perk.id}><Cpu />{perk.name}<small>{perk.description}</small></div>)}</div><Button variant="launch" onClick={launch} aria-label="Select highlighted upgrade"><Zap />LOCK IN UPGRADE</Button></div></div>}
          {running && hud.action !== 'READY' && hud.duration === 0 && <div className={`run-action ${nova ? 'nova' : ''}`}>{hud.action}</div>}
          {hud.mode === 4 && running && <div className="level-tracker"><span>LEVEL {hud.level} / 50 · {hud.levelName}</span><progress value={hud.levelProgress} max={1} aria-label="Level progress" /></div>}
          <div className="ghost-tag">{hud.mode === 5 ? <><Sparkles />{designs.length} CUSTOM HAZARDS<span className="text-primary">/</span>ENDLESS</> : <><Ghost />GHOST-SYNC<span className="text-primary">/</span>{hud.ghosts} RUNS{hud.ghostGap !== null && <> · PB {hud.ghostGap >= 0 ? '+' : ''}{hud.ghostGap}m · P{hud.ghostRank}</>}</>}</div>
          <div className="input-visualizer" aria-label="Live input timing">
            <div className="input-top"><span>INPUT MONITOR</span><CircleDot className={`size-2 ${hud.duration > 0 ? 'text-primary' : ''}`} /></div>
            <div className="input-readout"><strong className={nova ? 'text-foreground' : hud.phase === 'burnout' ? 'text-magenta' : hud.phase === 'gold' ? 'text-gold' : ''}>{nova ? 'SUPERNOVA!' : hud.duration > 0 ? hud.duration < 140 ? 'TAP' : 'HOLD' : hud.action === 'READY' ? 'AWAITING INPUT' : hud.action === 'GRAVITY INVERT' || hud.action === 'METEOR SLAM' || hud.action === 'TETHER-CUT' || hud.action === 'PHASE-DROP' ? 'DOUBLE-TAP' : 'RELEASE'}</strong><span>{String(hud.duration).padStart(3, '0')}ms</span></div>
            <div className="timing-track" data-phase={hud.phase}><i /><i /><i /><i /></div>
          </div>
        </div>

        <div className="beat-strip"><div className="beat-status"><div className="beat-wave" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} />)}</div><span>{running ? `ELECTRO / INTENSITY ${engineRef.current?.audio.intensity ?? 1}` : 'SYNTH ENGINE STANDBY'}</span></div><span>128 BPM <span className="text-primary mx-2">/</span> {hud.perks.length > 0 ? `${hud.perks.length} OVERCLOCKS` : 'FLOW SYNC ±75ms'}</span></div>
      </section>

      <div className="mode-header"><div className="section-label"><span>01 /</span> SELECT YOUR FREQUENCY</div><div className="mode-hint"><CircleDot />{hud.status === 'ready' ? 'CHOOSE A MODE' : `RUNNING / ${mode.name.toUpperCase()}`}</div></div>
      <div className="mode-grid" aria-label="Game modes">
        {MODES.map((item, i) => { const Icon = modeIcons[i] ?? Orbit; return <Button variant="ghost" onClick={() => engineRef.current?.selectMode(i)} disabled={running || hud.status === 'upgrade'} className={`mode-item ${hud.mode === i ? 'selected' : ''}`} key={item.name} aria-label={`Select ${item.name}`} aria-pressed={hud.mode === i}><Icon className="mode-icon" strokeWidth={1.5} /><span className="mode-code">{item.code}</span><span className="mode-name">{item.name}</span><span className="mode-subtitle">{item.subtitle}</span>{hud.mode === i && <i className="selected-indicator" />}</Button>; })}
      </div>

      <div className="controls-band">
        <div className="control-item"><div className="control-symbol"><Keyboard /></div><div><div className="control-label">TAP</div><div className="control-detail">&lt;140ms / SNAP ACTION</div></div></div>
        <div className="control-item"><div className="control-symbol"><Mouse /></div><div><div className="control-label">HOLD + RELEASE</div><div className="control-detail">CHARGE / KINETIC LAUNCH</div></div></div>
        <div className="control-item"><div className="control-symbol"><CircleDot /></div><div><div className="control-label">DOUBLE-TAP</div><div className="control-detail">&lt;240ms / INVERSION</div></div></div>
        <div className="control-item nova-control"><div className="control-symbol"><Zap className="text-gold" /></div><div><div className="control-label">SUPERNOVA</div><div className="control-detail">450–580ms / PERFECT RELEASE</div></div></div>
      </div>
      <HazardWorkshop customMode={hud.mode === 5} designs={designs} onOpen={() => engineRef.current?.pause()} onDesign={design => {
        const engine = engineRef.current;
        if (!engine) return false;
        engine.pause();
        if (!engine.addDesign(design)) return false;
        setDesigns([...engine.designs]);
        launch();
        return true;
      }} onPlay={() => { const engine = engineRef.current; if (!engine) return; engine.pause(); engine.selectMode(5); launch(); }} onReplay={sets => { const engine = engineRef.current; if (!engine) return false; engine.pause(); if (!engine.loadDesigns(sets)) return false; setDesigns([...engine.designs]); launch(); return true; }} />
      <footer className="chrono-footer"><span className="footer-motto"><Orbit />ONE BUTTON. NO LIMITS.</span>{hud.progress.badges.length > 0 ? <span className="unlocks"><Trophy />{hud.progress.badges.length} BADGES · {hud.progress.skin + 1} TRAILS</span> : <span>BUILT FOR THE FLOW STATE <span className="text-primary mx-2">↗</span></span>}<span>CHRONO-TETHER © 2026</span></footer>
    </main>
  );
}