'use client';
import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AskResult } from '@/lib/ask';
import { filterChips, without, type Filters } from '@/lib/search-params';
import { PLACES } from '@/lib/places';

const TRY = ['3 BHK villa near Kokapet under 3 crore, morning sun', 'Plots in Mokila under 1.5 crore, HMDA approved', '2 BHK flat for rent, 30 min to HITEC City by car'];
interface Turn { text: string; result?: AskResult; error?: string }

/** Docked beside the results, never on top of them. It proposes filters; the person edits and applies them. */
export function AskPanel({ first, areas, onApply, onClose }: { first: string | null; areas: { id: string; name: string }[]; onApply: (f: Partial<Filters>, area: string | null) => void; onClose: () => void }) {
  const [text, setText] = useState(''), [turns, setTurns] = useState<Turn[]>([]), [busy, setBusy] = useState(false), field = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null), asked = useRef<string | null>(null);
  const ask = async (t: string) => {
    if (!t.trim() || busy) return; setText(''); setBusy(true); setTurns((x) => [...x, { text: t.trim() }]); let last: Partial<Turn>;
    try { const r = await fetch('/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t.trim() }) }), j = (await r.json()) as AskResult & { error?: string }; last = r.ok ? { result: j } : { error: j.error ?? 'That did not work. Try again.' }; } catch { last = { error: 'You seem to be offline. Try again when connected.' }; }
    setTurns((x) => x.map((y, i) => (i === x.length - 1 ? { ...y, ...last } : y))); setBusy(false);
  };
  const askRef = useRef(ask); useEffect(() => { askRef.current = ask; });
  useEffect(() => { if (first && asked.current !== first) { asked.current = first; void askRef.current(first.replace(/^\d+:/, '')); } else field.current?.focus(); }, [first]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [turns]);
  const edit = (i: number, r: AskResult) => setTurns((x) => x.map((y, j) => (j === i ? { ...y, result: r } : y)));
  return (
    <aside aria-label="Ask KONU" className="flex h-full min-h-0 flex-col border-r border-line bg-card" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <header className="flex items-center justify-between py-2 pl-5 pr-2"><h2 className="text-xl">Ask KONU</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close ask"><X size={19} aria-hidden /></button></header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4" aria-live="polite">
        {!turns.length ? <><p>Describe the home. You get filters that you can change before they apply.</p><ul className="mt-3 grid gap-2">{TRY.map((t) => <li key={t}><button type="button" className="w-full rounded-xl bg-sunk px-3.5 py-2.5 text-left text-sm hover:bg-line" onClick={() => void ask(t)}>{t}</button></li>)}</ul></> : null}
        {turns.map((t, i) => {
          const r = t.result, chips = r ? filterChips({ mode: 'buy', ...r.filters }, PLACES) : [], area = r?.area ? areas.find((a) => a.id === r.area) : null, empty = r && !chips.length && !area && !r.filters.mode;
          return (
            <div key={i} className="mb-5"><p className="ml-6 rounded-xl rounded-br-sm bg-accent-soft px-3.5 py-2.5">{t.text}</p>
              {t.error ? <p className="mt-2 text-low">{t.error}</p> : !r ? <div className="skeleton mt-3 h-9 w-3/4" aria-label="Reading" /> : (
                <div className="pop mt-3"><p className="text-sm">{empty ? 'I could not turn that into a filter. Name a place, a type, a size or a budget.' : 'I read this as:'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">{r.filters.mode ? <span className="chip" data-on>{r.filters.mode === 'rent' ? 'To rent' : 'To buy'}</span> : null}{area ? <button type="button" className="chip" aria-label={`Remove ${area.name}`} onClick={() => edit(i, { ...r, area: null })}>Inside {area.name}<X size={14} aria-hidden /></button> : null}{chips.map((c) => <button key={c.label} type="button" className="chip" aria-label={`Remove ${c.label}`} onClick={() => edit(i, { ...r, filters: without({ mode: 'buy', ...r.filters }, c.keys) })}>{c.label}<X size={14} aria-hidden /></button>)}</div>
                  {r.missing.length ? <div className="mt-3 rounded-xl bg-sunk p-3 text-sm"><p className="font-semibold">Not applied</p><ul className="mt-1 grid gap-1">{r.missing.map((m) => <li key={m}>{m}</li>)}</ul></div> : null}
                  {!empty ? <button type="button" className="btn btn-main mt-3 w-full" onClick={() => onApply(r.filters, r.area)}>Apply to the map</button> : null}</div>
              )}</div>
          );
        })}<div ref={end} />
      </div>
      <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void ask(text); }}><textarea ref={field} rows={2} maxLength={400} aria-label="Describe the home" className="field resize-none" placeholder="Type what you want" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(text); } }} /><button type="submit" className="icon-btn bg-accent text-on-accent hover:bg-accent" disabled={busy || !text.trim()} aria-label="Send"><Send size={18} aria-hidden /></button></form>
    </aside>
  );
}
