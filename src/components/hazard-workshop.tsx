import { useState } from 'react';
import { FlaskConical, LoaderCircle, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { hazardIdeaSchema } from '@/game/hazard-concept';

export function HazardWorkshop({ onOpen }: { onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  const [idea, setIdea] = useState('');
  const [concept, setConcept] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function generate() {
    if (busy) return;
    const parsed = hazardIdeaSchema.safeParse({ idea });
    if (!parsed.success) { setError('Describe your hazard in 10–600 characters.'); return; }
    setBusy(true); setError(''); setConcept('');
    try {
      const response = await fetch('/api/public/hazard', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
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
          const event = JSON.parse(line) as { text?: string; error?: string; done?: boolean };
          if (event.text) setConcept(value => value + event.text);
          if (event.error) setError(event.error);
          if (event.done) done = true;
        }
      }
      if (!done) setError(value => value || 'The concept is incomplete. Your idea has been kept.');
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'The workshop is unavailable. Please try again later.'); }
    finally { setBusy(false); }
  }
  return <section className="hazard-workshop" data-game-controls="ignore">
    <Button variant="outline" onClick={() => { if (!open) onOpen(); setOpen(!open); }} aria-expanded={open}><FlaskConical />HAZARD WORKSHOP</Button>
    {open && <div className="workshop-content">
      <div className="section-label"><span>AI /</span> FUTURE LEVEL CONCEPT</div>
      <label htmlFor="hazard-idea">Your hazard idea</label>
      <textarea id="hazard-idea" value={idea} onChange={e => setIdea(e.target.value)} maxLength={600} rows={3} placeholder="A crystal pendulum that splits into shards on the beat…" disabled={busy} />
      <div className="workshop-actions"><span>{idea.length}/600</span><Button onClick={() => void generate()} disabled={busy}>{busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{busy ? 'SHAPING CONCEPT…' : 'DESIGN HAZARD'}</Button></div>
      {error && <p role="alert" className="text-magenta">{error}</p>}
      {concept && <div className="hazard-concept" aria-live="polite"><h3>{busy ? 'Drafting concept' : error ? 'Partial concept' : 'Balanced concept'}</h3><p>{concept}</p></div>}
      <p className="workshop-note">Concept only · not added to your current run</p>
    </div>}
  </section>;
}
