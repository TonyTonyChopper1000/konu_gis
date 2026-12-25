'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { useState } from 'react';
import type { CostConfig, Listing } from '@/lib/types';
import { SCORE_KEYS, SCORE_LABEL } from '@/lib/types';
import { emi, landArea, number, shortPrice } from '@/lib/format-inr';
import { homeName, overall, perSqft, possession, priceText } from '@/lib/listing-text';
import type { Weights } from '@/lib/search-params';
import { useKept } from '@/lib/store';
import { stillUrl } from '@/lib/stills';
import { Panel, Toggle } from '../ui/bits';
import { openHome } from '../listing/HomeCard';

type Row = { label: string; text: (l: Listing) => string | null; rank?: (l: Listing) => number | null; best?: 'high' | 'low' };
export function CompareTray({ weights, cost }: { weights: Weights; cost: CostConfig }) {
  const { compare, toggleCompare, clearCompare, unit } = useKept(), [open, setOpen] = useState(false), [diff, setDiff] = useState(false);
  const q = useQuery({ queryKey: ['cards', compare.join()], enabled: compare.length > 0, placeholderData: keepPreviousData, queryFn: async ({ signal }) => ((await (await fetch(`/api/listings?ids=${compare.join()}`, { signal })).json()) as { items: Listing[] }).items });
  if (!compare.length) return null; const items = (q.data ?? []).filter((l) => compare.includes(l.id));
  const rows: Row[] = [
    { label: 'Price', text: priceText, rank: (l) => l.price, best: 'low' }, { label: 'Monthly EMI', text: (l) => (l.mode === 'buy' ? shortPrice(emi(l.price * (1 - cost.downPaymentPct / 100), cost.interestRate, cost.loanYears)) : null) }, { label: 'Price per sq ft', text: (l) => { const p = perSqft(l); return p ? `₹${number(p)}` : null; }, rank: perSqft, best: 'low' },
    { label: 'Overall score', text: (l) => overall(l, weights)?.toFixed(1) ?? null, rank: (l) => overall(l, weights), best: 'high' }, ...SCORE_KEYS.map((k): Row => { const v = (l: Listing) => l.scores.find((s) => s.key === k)?.value ?? null; return { label: SCORE_LABEL[k], text: (l) => v(l)?.toFixed(1) ?? 'Not enough data yet', rank: v, best: 'high' }; }),
    { label: 'Carpet area', text: (l) => (l.carpetSqft ? `${number(l.carpetSqft)} sq ft` : null), rank: (l) => l.carpetSqft, best: 'high' }, { label: 'Super built-up', text: (l) => (l.superSqft ? `${number(l.superSqft)} sq ft` : null) }, { label: 'Land', text: (l) => (l.landSqyd ? landArea(l.landSqyd, unit) : null), rank: (l) => l.landSqyd, best: 'high' },
    { label: 'Facing', text: (l) => l.facing }, { label: 'Floor', text: (l) => (l.floor !== null && l.totalFloors ? `${l.floor} of ${l.totalFloors}` : null) }, { label: 'Possession', text: possession }, { label: 'Approval', text: (l) => l.approval }, { label: 'RERA', text: (l) => (l.reraRegistered === null ? null : l.reraRegistered ? 'Registered (demo)' : 'No') }, { label: 'Parking', text: (l) => (l.parking === null ? null : String(l.parking)), rank: (l) => l.parking, best: 'high' }, { label: 'Locality', text: (l) => l.locality },
  ];
  const shown = rows.filter((r) => items.some((l) => r.text(l) !== null)).filter((r) => !diff || new Set(items.map((l) => r.text(l))).size > 1);
  return (
    <>
      <div className="card slide-up no-print fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center gap-2 p-2 shadow-float" role="region" aria-label="Compare"><ul className="flex min-w-0 flex-1 gap-2">{items.map((l) => <li key={l.id} className="relative">{l.photos[0] ? <img src={stillUrl(l.photos[0])} alt={`${homeName(l)}, ${priceText(l)}`} className="h-11 w-14 rounded-lg bg-sunk object-cover sm:w-16" /> : <span role="img" aria-label={`${homeName(l)}, ${priceText(l)}`} className="grid place-items-center text-[10px] leading-tight text-ink-2 h-11 w-14 rounded-lg bg-sunk object-cover sm:w-16">No picture</span>}<button type="button" aria-label={`Remove ${homeName(l)}`} onClick={() => toggleCompare(l.id)} className="absolute -right-3 -top-3 grid size-8 place-items-center"><span className="grid size-5 place-items-center rounded-full bg-ink text-page"><X size={12} aria-hidden /></span></button></li>)}</ul><button type="button" className="btn btn-plain max-sm:hidden" onClick={clearCompare}>Clear</button><button type="button" className="btn" disabled={items.length < 2} onClick={() => setOpen(true)}>{items.length < 2 ? 'Add one more' : `Compare ${items.length}`}</button></div>
      <Panel open={open} onClose={() => setOpen(false)} title="Compare homes" side="centre" wide>
        <div className="mb-2 max-w-64"><Toggle on={diff} onChange={setDiff}>Differences only</Toggle></div>
        <div className="scroll-x -mx-5 px-5"><table className="w-full min-w-[640px] table-fixed border-separate border-spacing-0 text-left text-sm"><thead><tr><th scope="col" className="sticky left-0 z-10 w-36 bg-page"><span className="sr-only">Fact</span></th>{items.map((l) => <th key={l.id} scope="col" className="min-w-40 p-2 align-top font-normal"><button type="button" className="block w-full text-left" onClick={(e) => { const i = e.currentTarget.querySelector('img'); setOpen(false); openHome(l.id, i); }}>{l.photos[0] ? <img src={stillUrl(l.photos[0])} alt="" className="aspect-[3/2] w-full rounded-lg object-cover" /> : <span className="grid place-items-center text-ink-2 aspect-[3/2] w-full rounded-lg object-cover">No pictures yet</span>}<span className="link mt-2 block">{homeName(l)}</span></button></th>)}</tr></thead>
          <tbody>{shown.map((r) => { const v = items.map((l) => r.rank?.(l) ?? null), n = v.filter((x): x is number => x !== null), top = r.best && n.length > 1 && new Set(n).size > 1 && new Set(items.map((l) => l.mode)).size === 1 ? (r.best === 'high' ? Math.max(...n) : Math.min(...n)) : null; return <tr key={r.label}><th scope="row" className="sticky left-0 border-t border-line bg-page py-2.5 pr-3 font-normal text-ink-2">{r.label}</th>{items.map((l, i) => <td key={l.id} className="border-t border-line p-2.5">{top !== null && v[i] === top ? <span className="inline-flex items-center gap-1.5 font-semibold text-accent">{r.text(l)}<span className="rounded bg-accent-soft px-1.5 text-xs">Best</span></span> : (r.text(l) ?? <span className="text-ink-2">Not recorded</span>)}</td>)}</tr>; })}</tbody></table></div>
        <p className="mt-3 text-[13px] text-ink-2">Best marks the lowest price or the highest score and size in each row. It is not advice.</p>
      </Panel>
    </>
  );
}
