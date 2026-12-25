'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { CostConfig, Histogram, SearchResponse } from '@/lib/types';
import { PROPERTY_TYPES, TYPE_LABEL } from '@/lib/types';
import { emi, number, parseAmount, priceForEmi, shortPrice } from '@/lib/format-inr';
import { FACINGS, TRAVEL, type Filters, type Travel } from '@/lib/search-params';
import { COMMUTE_NOTE, PLACES } from '@/lib/places';
import { Panel, Rolling, Segmented, Toggle } from '../ui/bits';

type Set_ = (p: Partial<Filters>) => void;
const flip = <T,>(list: T[] | undefined, v: T): T[] | undefined => { const n = list?.includes(v) ? list.filter((x) => x !== v) : [...(list ?? []), v]; return n.length ? n : undefined; };
function Pills<T extends string | number>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T[] | undefined; onChange: (v: T[] | undefined) => void }) {
  return <div role="group" aria-label={label} className="flex flex-wrap gap-2">{options.map((o) => <button key={o.id} type="button" className="chip" aria-pressed={!!value?.includes(o.id)} onClick={() => onChange(flip(value, o.id))}>{o.label}</button>)}</div>;
}
const Block = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => <section className="border-b border-line py-5 first:pt-1 last:border-0"><h3 className="mb-3 text-lg">{title}</h3>{children}{note ? <p className="mt-2 text-[13px] text-ink-2">{note}</p> : null}</section>;

/** Typed amounts such as "85 L" or "1.45 cr". Applied on Enter or when leaving the field. */
function Money({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const [text, setText] = useState<string | null>(null), [bad, setBad] = useState(false), id = useId();
  const commit = () => { if (text === null) return; if (!text.trim()) { onChange(undefined); setText(null); setBad(false); return; } const n = parseAmount(text); if (n === null) { setBad(true); return; } setBad(false); onChange(n); setText(null); };
  return <div className="flex-1"><label htmlFor={id} className="mb-1 block text-sm text-ink-2">{label}</label><input id={id} className="field" inputMode="text" placeholder="Any" value={text ?? (value === undefined ? '' : shortPrice(value).replace('₹', ''))} aria-invalid={bad} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />{bad ? <p className="mt-1 text-[13px] text-low">Write it like 85 L or 1.45 Cr</p> : null}</div>;
}
export function PriceFilter({ f, set, histogram, cost }: { f: Filters; set: Set_; histogram: Histogram | null; cost: CostConfig }) {
  const [tab, setTab] = useState<'price' | 'emi'>('price'); const lo = histogram?.min ?? 1e5, hi = Math.max(histogram?.max ?? 1e8, lo * 1.01), span = Math.log(hi / lo), STEPS = 200;
  const [drag, setDrag] = useState<{ a?: number; b?: number } | null>(null); const at = (v: number) => Math.round((Math.log(Math.min(hi, Math.max(lo, v)) / lo) / span) * STEPS), val = (s: number) => { const v = lo * Math.exp((s / STEPS) * span), u = 10 ** Math.max(2, Math.floor(Math.log10(v)) - 1); return Math.round(v / u) * u; };
  const a = drag?.a ?? (f.minPrice === undefined ? 0 : at(f.minPrice)), b = drag?.b ?? (f.maxPrice === undefined ? STEPS : at(f.maxPrice)), top = Math.max(1, ...(histogram?.counts ?? [1]));
  const commit = () => { if (!drag) return; const p: Partial<Filters> = {}; if (drag.a !== undefined) p.minPrice = drag.a <= 0 ? undefined : val(drag.a); if (drag.b !== undefined) p.maxPrice = drag.b >= STEPS ? undefined : val(drag.b); setDrag(null); set(p); };
  const monthly = f.maxPrice ? emi(f.maxPrice * (1 - cost.downPaymentPct / 100), cost.interestRate, cost.loanYears) : undefined;
  return (
    <div>
      {f.mode === 'buy' ? <div className="mb-4"><Segmented label="Set a budget by" value={tab} onChange={setTab} options={[{ id: 'price', label: 'Total price' }, { id: 'emi', label: 'Monthly EMI' }]} /></div> : null}
      {tab === 'emi' && f.mode === 'buy' ? <><Money label="Most I can pay each month" value={monthly ? Math.round(monthly) : undefined} onChange={(m) => set({ maxPrice: m === undefined ? undefined : Math.round(priceForEmi(m, cost.interestRate, cost.loanYears, cost.downPaymentPct) / 1e4) * 1e4 })} /><p className="mt-2 text-sm">{f.maxPrice ? `That buys up to ${shortPrice(f.maxPrice)}.` : 'Enter an amount such as 60,000.'}</p><p className="mt-1 text-[13px] text-ink-2">Assumes {cost.interestRate}% a year for {cost.loanYears} years and {cost.downPaymentPct}% paid up front.</p></> : (
        <>
          <div className="flex h-16 items-end gap-px px-3" aria-hidden>{(histogram?.counts ?? Array.from({ length: 28 }, () => 0)).map((n, i, all) => { const s = ((i + 0.5) / all.length) * STEPS; return <i key={i} className={`flex-1 rounded-t-sm transition-[height,background-color] duration-300 ${s >= a && s <= b ? 'bg-accent' : 'bg-line-2'}`} style={{ height: `${n ? 6 + (n / top) * 94 : 2}%` }} />; })}</div>
          <div className="range-pair -mt-3.5"><input type="range" className="range" min={0} max={STEPS} value={a} aria-label="Lowest price" aria-valuetext={a <= 0 ? 'Any' : shortPrice(val(a))} onChange={(e) => setDrag({ ...drag, a: Math.min(Number(e.target.value), b - 2) })} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /><input type="range" className="range" min={0} max={STEPS} value={b} aria-label="Highest price" aria-valuetext={b >= STEPS ? 'Any' : shortPrice(val(b))} onChange={(e) => setDrag({ ...drag, b: Math.max(Number(e.target.value), a + 2) })} onPointerUp={commit} onKeyUp={commit} onBlur={commit} /></div>
          <div className="mt-2 flex gap-3"><Money label="From" value={drag?.a !== undefined ? val(drag.a) : f.minPrice} onChange={(v) => set({ minPrice: v })} /><Money label="Up to" value={drag?.b !== undefined ? val(drag.b) : f.maxPrice} onChange={(v) => set({ maxPrice: v })} /></div>
        </>
      )}
    </div>
  );
}
export const BhkFilter = ({ f, set }: { f: Filters; set: Set_ }) => <Pills label="Bedrooms" options={[1, 2, 3, 4, 5].map((n) => ({ id: n, label: n === 5 ? '5+ BHK' : `${n} BHK` }))} value={f.bhk} onChange={(bhk) => set({ bhk })} />;
export const TypeFilter = ({ f, set }: { f: Filters; set: Set_ }) => <Pills label="Home type" options={PROPERTY_TYPES.map((t) => ({ id: t, label: TYPE_LABEL[t] }))} value={f.type} onChange={(type) => set({ type })} />;
const Num = ({ label, value, onChange, max }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void; max: number }) => { const id = useId(); return <div className="flex-1"><label htmlFor={id} className="mb-1 block text-sm text-ink-2">{label}</label><input id={id} type="number" min={0} max={max} className="field" placeholder="Any" value={value ?? ''} onChange={(e) => { const n = e.target.value === '' ? undefined : Math.floor(Number(e.target.value)); onChange(n === undefined || (n >= 0 && n <= max) ? n : value); }} /></div>; };
function ScoreSlider({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) { const id = useId(); return <div className="py-1.5"><div className="flex justify-between text-sm"><label htmlFor={id}>{label}</label><span className="text-ink-2">{value ? `${value} or more` : 'Any'}</span></div><input id={id} type="range" min={0} max={9} className="range" value={value ?? 0} aria-valuetext={value ? `${value} or more out of 10` : 'Any'} onChange={(e) => onChange(Number(e.target.value) || undefined)} /></div>; }

/** Every filter in one drawer. It edits a draft; the button always says how many homes the draft gives. */
export function FilterDrawer({ open, onClose, value, onApply, countUrl, cost, onDrawReach }: { open: boolean; onClose: () => void; value: Filters; onApply: (f: Filters) => void; countUrl: (f: Filters) => string; cost: CostConfig; onDrawReach: (f: Filters) => void }) {
  const [f, setF] = useState(value), set: Set_ = (p) => setF((x) => ({ ...x, ...p })), clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as Filters;
  const was = useRef(open); useEffect(() => { if (open && !was.current) setF(value); was.current = open; }, [open, value]);
  const [slow, setSlow] = useState(clean), key = JSON.stringify(clean); useEffect(() => { const t = setTimeout(() => setSlow(JSON.parse(key) as Filters), 200); return () => clearTimeout(t); }, [key]);
  const url = countUrl(slow), q = useQuery({ queryKey: ['search', url, 0], enabled: open, placeholderData: keepPreviousData, queryFn: async ({ signal }) => { const r = await fetch(url, { signal }); if (!r.ok) throw new Error('count'); return r.json() as Promise<SearchResponse>; } }), total = q.data?.total;
  const land = f.type?.length && f.type.every((t) => t === 'plot' || t === 'farmland');
  return (
    <Panel open={open} onClose={onClose} title="Filters" foot={<div className="flex items-center justify-between gap-3"><button type="button" className="btn btn-plain -ml-3" onClick={() => setF({ mode: f.mode })}>Clear all</button><button type="button" className="btn btn-main min-w-44" onClick={() => { onApply(clean); onClose(); }}>{total === undefined ? 'Show homes' : <span>Show <Rolling value={total} format={number} /> {total === 1 ? 'home' : 'homes'}</span>}</button></div>}>
      <Block title="Price"><PriceFilter f={f} set={set} histogram={q.data?.histogram ?? null} cost={cost} /></Block>
      <Block title="Home type"><TypeFilter f={f} set={set} /></Block>
      {!land ? <><Block title="Bedrooms"><BhkFilter f={f} set={set} /></Block><Block title="Bathrooms"><div role="group" aria-label="Bathrooms" className="flex flex-wrap gap-2">{[1, 2, 3, 4].map((n) => <button key={n} type="button" className="chip" aria-pressed={f.baths === n} onClick={() => set({ baths: f.baths === n ? undefined : n })}>{n}+</button>)}</div></Block></> : null}
      <Block title="Size in sq ft" note="Compares carpet area where a listing has it, else built-up. Land is converted from sq yd."><div className="flex gap-3"><Num label="From" value={f.minSize} max={1e7} onChange={(minSize) => set({ minSize })} /><Num label="Up to" value={f.maxSize} max={1e7} onChange={(maxSize) => set({ maxSize })} /></div></Block>
      <Block title="Commute" note={COMMUTE_NOTE}>
        <div className="grid gap-3"><select className="field" aria-label="Travel to" value={f.commuteTo ?? ''} onChange={(e) => set(e.target.value ? { commuteTo: e.target.value, commuteBy: f.commuteBy ?? 'car', commuteMax: f.commuteMax ?? 30 } : { commuteTo: undefined, commuteBy: undefined, commuteMax: undefined })}><option value="">Any place</option>{PLACES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          {f.commuteTo ? <><div className="flex flex-wrap gap-2" role="group" aria-label="Travel by">{(Object.keys(TRAVEL) as Travel[]).map((t) => <button key={t} type="button" className="chip" aria-pressed={f.commuteBy === t} onClick={() => set({ commuteBy: t })}>{TRAVEL[t].label}</button>)}</div><label className="text-sm">Up to {f.commuteMax} minutes<input type="range" className="range" min={5} max={90} step={5} value={f.commuteMax ?? 30} onChange={(e) => set({ commuteMax: Number(e.target.value) })} /></label><button type="button" className="btn" onClick={() => { onDrawReach(clean); onClose(); }}>Show this reach on the map</button></> : null}</div>
      </Block>
      <Block title="Lowest scores to accept" note="Out of 10, and higher is always better. A home without that score is left out."><ScoreSlider label="Schools" value={f.minSchools} onChange={(minSchools) => set({ minSchools })} /><ScoreSlider label="Commute" value={f.minCommute} onChange={(minCommute) => set({ minCommute })} /><ScoreSlider label="Sunlight" value={f.minSunlight} onChange={(minSunlight) => set({ minSunlight })} /><ScoreSlider label="Flood safety" value={f.minFlood} onChange={(minFlood) => set({ minFlood })} /></Block>
      <Block title="Facing"><Pills label="Facing" options={FACINGS.map((x) => ({ id: x, label: x }))} value={f.facing} onChange={(facing) => set({ facing })} /></Block>
      {!land ? <><Block title="Possession"><Pills label="Possession" options={[{ id: 'ready' as const, label: 'Ready to move' }, { id: 'under1' as const, label: 'Under 1 year' }, { id: '1to3' as const, label: '1 to 3 years' }]} value={f.possession} onChange={(possession) => set({ possession })} /></Block>
        <Block title="Floor, age and parking"><div className="flex gap-3"><Num label="Lowest floor" value={f.minFloor} max={80} onChange={(minFloor) => set({ minFloor })} /><Num label="Oldest, years" value={f.maxAge} max={60} onChange={(maxAge) => set({ maxAge })} /><Num label="Parking" value={f.parking} max={5} onChange={(parking) => set({ parking: parking || undefined })} /></div></Block>
        <Block title="Furnishing"><Pills label="Furnishing" options={[{ id: 'unfurnished' as const, label: 'Unfurnished' }, { id: 'semi' as const, label: 'Semi-furnished' }, { id: 'full' as const, label: 'Furnished' }]} value={f.furnishing} onChange={(furnishing) => set({ furnishing })} /></Block></> : null}
      <Block title="Paperwork and community"><Pills label="Approval authority" options={(['HMDA', 'GHMC', 'DTCP'] as const).map((x) => ({ id: x, label: x }))} value={f.approval} onChange={(approval) => set({ approval })} /><div className="mt-3"><Toggle on={!!f.rera} onChange={(v) => set({ rera: v || undefined })}>RERA registered</Toggle><Toggle on={!!f.gated} onChange={(v) => set({ gated: v || undefined })}>Gated community</Toggle></div></Block>
    </Panel>
  );
}
