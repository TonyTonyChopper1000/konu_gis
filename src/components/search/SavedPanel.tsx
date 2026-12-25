'use client';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import type { ListingCard, SearchResponse } from '@/lib/types';
import { homeName, monthOf, priceText } from '@/lib/listing-text';
import { number } from '@/lib/format-inr';
import { useKept, type SavedSearch } from '@/lib/store';
import { stillUrl } from '@/lib/stills';
import { Panel, Toggle } from '../ui/bits';
import { openHome } from '../listing/HomeCard';

const newest = (s: SavedSearch) => { const q = new URLSearchParams(s.query); q.set('sort', 'newest'); q.set('bounds', s.bounds); q.set('zoom', String(s.zoom)); return `/api/search?${q}`; };
/** Counts homes listed since the search was last opened. It checks while KONU is open; it does not send email. */
export function useAlerts(): Map<string, { total: number; fresh: number }> {
  const searches = useKept((s) => s.searches);
  const r = useQueries({ queries: searches.map((s) => ({ queryKey: ['alert', s.query, s.bounds], staleTime: 300_000, queryFn: async ({ signal }: { signal: AbortSignal }) => { const x = await fetch(newest(s), { signal }); if (!x.ok) throw new Error('alert'); return x.json() as Promise<SearchResponse>; } })) });
  return new Map(searches.map((s, i) => { const d = r[i]?.data; return [s.id, { total: d?.total ?? 0, fresh: s.alerts && d ? d.items.filter((l) => l.listedAt > s.seenAt).length : 0 }]; }));
}
export function SavedPanel({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: (s: SavedSearch) => void }) {
  const { saved, searches, toggleSaved, removeSearch, editSearch } = useKept(), alerts = useAlerts();
  const q = useQuery({ queryKey: ['cards', saved.join()], enabled: open && saved.length > 0, queryFn: async ({ signal }) => ((await (await fetch(`/api/listings?ids=${saved.join()}`, { signal })).json()) as { items: ListingCard[] }).items });
  return (
    <Panel open={open} onClose={onClose} title="Saved">
      <h3 className="text-lg">Searches</h3>{!searches.length ? <p className="mt-1 text-ink-2">Set filters, then choose Save search. New homes that match are marked here.</p> : null}
      <ul className="mt-2">{searches.map((s) => { const a = alerts.get(s.id); return <li key={s.id} className="border-b border-line py-3"><div className="flex items-start justify-between gap-2"><button type="button" className="min-h-11 text-left" onClick={() => { editSearch(s.id, { seenAt: new Date().toISOString() }); onOpen(s); }}><span className="font-semibold">{s.name}</span><span className="block text-sm text-ink-2">{a ? `${number(a.total)} homes` : 'Checking'}{a?.fresh ? <b className="text-accent">, {a.fresh} new since you last looked</b> : ''}</span></button><button type="button" className="icon-btn" aria-label={`Delete ${s.name}`} onClick={() => removeSearch(s.id)}><Trash2 size={17} aria-hidden /></button></div><Toggle on={s.alerts} onChange={(v) => editSearch(s.id, { alerts: v })}><span className="text-sm">Mark new homes</span></Toggle></li>; })}</ul>
      <h3 className="mt-6 text-lg">Homes</h3>{!saved.length ? <p className="mt-1 text-ink-2">Tap the heart on a home to keep it here.</p> : null}
      <ul className="mt-2 grid gap-2">{q.data?.map((l) => <li key={l.id} className="flex items-center gap-3"><button type="button" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left hover:bg-sunk" onClick={(e) => { const img = e.currentTarget.querySelector('img'); onClose(); openHome(l.id, img); }}>{l.photos[0] ? <img src={stillUrl(l.photos[0])} alt="" className="h-16 w-24 rounded-lg bg-sunk object-cover" /> : <span className="h-16 w-24 flex-none rounded-lg bg-sunk" />}<span className="min-w-0"><b className="display block text-lg">{priceText(l)}</b><span className="block truncate text-sm">{homeName(l)}, {l.locality}</span><span className="text-xs text-ink-2">Listed {monthOf(l.listedAt)}</span></span></button><button type="button" className="icon-btn" aria-label="Remove from saved" onClick={() => toggleSaved(l.id)}><Trash2 size={17} aria-hidden /></button></li>)}</ul>
      <p className="mt-6 text-[13px] text-ink-2">Saved in this browser only. KONU does not send alert emails yet.</p>
    </Panel>
  );
}
