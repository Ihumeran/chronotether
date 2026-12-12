import { useEffect, useState } from 'react';
import { FlaskConical, LoaderCircle, Sparkles, Save, Play, Pencil, Trash2, Check } from 'lucide-react';
import { loadSets, storeSets, saveSet, renameSet, deleteSet, type HazardSet } from '@/game/hazard-sets';
import { Button } from '@/components/ui/button';
import { hazardIdeaSchema } from '@/game/hazard-concept';
import { customHazardSchema, type CustomHazard } from '@/game/custom-hazards';

export function HazardWorkshop({ onOpen, customMode, designs, onDesign, onPlay, onReplay }: { onOpen: () => void; customMode: boolean; designs: readonly CustomHazard[]; onDesign: (design: CustomHazard) => boolean; onPlay: () => void; onReplay: (designs: readonly CustomHazard[]) => boolean }) {
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState('');
  const [concept, setConcept] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);
  const [sets, setSets] = useState<HazardSet[]>([]);
  const [setName, setSetName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  useEffect(() => { setSets(loadSets()); }, []);
  const update = (next: HazardSet[]) => { setSets(next); storeSets(next); };
  async function generate() {
    if (busy) return;
    const parsed = hazardIdeaSchema.safeParse({ idea });
    if (!parsed.success) { setError('Describe your hazard in 10–600 characters.'); return; }
    onOpen(); setBusy(true); setError(''); setConcept(''); setAdded(false);
    try {
      const response = await fetch('/api/public/hazard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...parsed.data, playable: true }) });
      if (!response.ok) throw new Error(await response.text());
      const reader = response.body?.getReader();
      if (!reader) throw new Error('The workshop could not start. Please try again later.');
      const decoder = new TextDecoder(); let pending = ''; let done = false;
      while (true) {
        const chunk = await reader.read(); if (chunk.done) break;
        pending += decoder.decode(chunk.value, { stream: true });
        const lines = pending.split('\n'); pending = lines.pop() ?? '';
        for (const line of lines) {
          if (!line) continue;
          const event = JSON.parse(line) as { text?: string; error?: string; done?: boolean; design?: unknown };
          if (event.text) setConcept(value => value + event.text);
          if (event.error) setError(event.error);
          if (event.design) {
            const design = customHazardSchema.parse(event.design);
            if (!onDesign(design)) throw new Error('Pause your run before adding a new hazard.');
            setConcept(`${design.name}\n${design.concept}\n\nBehavior: ${design.motion} motion · ${design.attack === 'none' ? 'contact only' : `${design.attack} energy bolts`}\nCounterplay: ${design.counterplay}`);
            setAdded(true);
          }
          if (event.done) done = true;
        }
      }
      if (!done) setError(value => value || 'The concept is incomplete. Your idea has been kept.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The workshop is unavailable. Please try again later.'); }
    finally { setBusy(false); }
  }
  return <section className="hazard-workshop" data-game-controls="ignore">
    <Button variant="outline" onClick={() => { if (!open) onOpen(); setOpen(!open); }} aria-expanded={open}><FlaskConical />HAZARD WORKSHOP</Button>
    {(open || customMode) && <div className="workshop-content">
      <div className="section-label"><span>AI /</span> DESIGN YOUR OWN THOUGHTS</div>
      <label htmlFor="hazard-idea">Your hazard idea</label>
      <textarea id="hazard-idea" value={idea} onChange={e => setIdea(e.target.value)} maxLength={600} rows={3} placeholder="A crystal pendulum that splits into shards on the beat…" disabled={busy} />
      <div className="workshop-actions"><span>{idea.length}/600</span><Button onClick={() => void generate()} disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{busy ? 'SHAPING HAZARD…' : 'DESIGN & ADD HAZARD'}</Button></div>
      {error && <p role="alert" className="text-magenta">{error}</p>}
      {concept && <div className="hazard-concept" aria-live="polite"><h3>{busy ? 'Building your hazard' : error ? 'Partial concept' : added ? 'Added — your run has started' : 'Balanced concept'}</h3><p>{concept}</p></div>}
      {designs.length > 0 && <div className="custom-designs"><h3>YOUR HAZARDS · {designs.length}/8</h3><ul>{designs.map((design, i) => <li key={`${design.name}-${i}`}><Sparkles /><span>{design.name}</span></li>)}</ul><Button variant="launch" onClick={onPlay} disabled={busy}>PLAY YOUR THOUGHTS</Button></div>}
      {designs.length > 0 && <div className="workshop-actions"><input aria-label="Set name" value={setName} maxLength={40} onChange={e => setSetName(e.target.value)} placeholder="Name this hazard set" className="set-input" /><Button variant="outline" onClick={() => { update(saveSet(sets, setName, [...designs])); setSetName(''); }}><Save />SAVE SET</Button></div>}
      {sets.length > 0 && <div className="custom-designs"><h3>SAVED SETS · {sets.length}</h3><ul className="saved-sets">{sets.map(set => <li key={set.id}>
        {editing === set.id ? <><input aria-label="New set name" value={draft} maxLength={40} autoFocus onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { update(renameSet(sets, set.id, draft)); setEditing(null); } }} className="set-input" /><Button size="icon" variant="ghost" aria-label="Confirm rename" onClick={() => { update(renameSet(sets, set.id, draft)); setEditing(null); }}><Check /></Button></>
        : <><span className="min-w-0 truncate">{set.name} <small>· {set.designs.length} hazards</small></span><Button size="icon" variant="ghost" aria-label={`Rename ${set.name}`} onClick={() => { setEditing(set.id); setDraft(set.name); }}><Pencil /></Button></>}
        <Button size="icon" variant="ghost" aria-label={`Replay ${set.name}`} disabled={busy} onClick={() => { if (!onReplay(set.designs)) setError('Pause your run before loading a set.'); }}><Play /></Button>
        <Button size="icon" variant="ghost" aria-label={`Delete ${set.name}`} onClick={() => update(deleteSet(sets, set.id))}><Trash2 /></Button>
      </li>)}</ul></div>}
      <p className="workshop-note">Each new idea starts a fresh endless run immediately. Bosses follow you; your latest eight designs rotate through the course.</p>
    </div>}
  </section>;
}
