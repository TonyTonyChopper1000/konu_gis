'use client';
import type { ListingCard } from '@/lib/types';
import { number } from '@/lib/format-inr';
import { homeName, mainArea, overall, perSqft, possession, priceText, scoreTone } from '@/lib/listing-text';
import type { Sort, Weights } from '@/lib/search-params';
import { useKept, useUi } from '@/lib/store';
import { stillUrl } from '@/lib/stills';
import { CardActions, openHome } from '../listing/HomeCard';

const HEAD: [string, Sort | null, Sort | null][] = [['Home', null, null], ['Price', 'priceAsc', 'priceDesc'], ['Per sq ft', 'perSqft', null], ['Area', 'area', null], ['Locality', null, null], ['Facing', null, null], ['Possession', null, null], ['Score', 'score', null], ['', null, null]];
export function HomeTable({ items, weights, sort, onSort }: { items: ListingCard[]; weights: Weights; sort: Sort; onSort: (s: Sort) => void }) {
  const unit = useKept((s) => s.unit);
  return (
    <div className="card overflow-x-auto"><table className="w-full min-w-[980px] border-separate border-spacing-0 text-left text-sm"><thead><tr>{HEAD.map(([h, a, b]) => { const on = sort === a || (b && sort === b); return <th key={h} scope="col" aria-sort={on ? (sort === 'priceDesc' || sort === 'area' || sort === 'score' ? 'descending' : 'ascending') : undefined} className="border-b border-line px-3 font-semibold">{a ? <button type="button" className={`min-h-11 ${on ? 'text-accent' : ''}`} onClick={() => onSort(b && sort === a ? b : a)}>{h}{on ? (sort === 'priceDesc' || sort === 'area' || sort === 'score' ? ' ↓' : ' ↑') : ''}</button> : h || <span className="sr-only">Actions</span>}</th>; })}</tr></thead>
      <tbody>{items.map((l) => { const a = mainArea(l, unit), p = perSqft(l), s = overall(l, weights); return (
        <tr key={l.id} className="hover:bg-sunk" onPointerEnter={() => useUi.getState().set({ hovered: l.id })} onPointerLeave={() => useUi.getState().set({ hovered: null })}>
          <td className="border-b border-line px-3 py-2"><a href={`/property/${l.id}`} className="flex items-center gap-3" onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); openHome(l.id, e.currentTarget.querySelector('img')); }}>{l.photos[0] ? <img src={stillUrl(l.photos[0])} alt="" loading="lazy" width={72} height={48} className="h-12 w-18 rounded-lg object-cover" /> : <span className="h-12 w-18 rounded-lg bg-sunk" />}<span className="link">{homeName(l)}</span></a></td>
          <td className="border-b border-line px-3 font-semibold">{priceText(l)}</td><td className="border-b border-line px-3">{p ? `₹${number(p)}` : <span className="text-ink-2">Not known</span>}</td><td className="border-b border-line px-3">{a ? <>{a.value} <span className="text-ink-2">{a.kind}</span></> : null}</td><td className="border-b border-line px-3">{l.locality}</td><td className="border-b border-line px-3">{l.facing}</td><td className="border-b border-line px-3">{possession(l)}</td><td className={`border-b border-line px-3 font-semibold ${s === null ? '' : scoreTone(s)}`}>{s === null ? <span className="font-normal text-ink-2">No score yet</span> : s.toFixed(1)}</td><td className="border-b border-line px-1"><CardActions l={l} /></td>
        </tr>); })}</tbody></table></div>
  );
}
