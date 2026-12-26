'use client';
import { Info } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Area, CostConfig, Listing, Score } from '@/lib/types';
import { SCORE_LABEL } from '@/lib/types';
import { boundsOf } from '@/lib/geo';
import { emi, fullPrice, number, shortPrice } from '@/lib/format-inr';
import { monthOf, scoreTone, scoreWord } from '@/lib/listing-text';
import { Drop } from '../ui/Drop';

export const Section = ({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: string }) => <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-32 border-t border-line py-9 first:border-0"><h2 id={`${id}-h`} className="text-[1.7rem]">{title}</h2>{note ? <p className="mt-1 max-w-[68ch] text-ink-2">{note}</p> : null}<div className="mt-5">{children}</div></section>;
/** Adds a class once, when 40% of the element is on screen. */
export function useSeen<T extends Element>() { const ref = useRef<T>(null), [seen, set] = useState(false); useEffect(() => { const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { set(true); io.disconnect(); } }, { threshold: 0.4 }); if (ref.current) io.observe(ref.current); return () => io.disconnect(); }, []); return [ref, seen] as const; }

export function ScoreDial({ s, size = 76 }: { s: Score; size?: number }) {
  const [ref, seen] = useSeen<HTMLDivElement>(), v = s.value, len = v === null ? 0 : (v / 10) * 0.75;
  return (
    <div ref={ref} className={`relative flex-none ${seen ? 'seen' : ''} ${v === null ? 'text-line-2' : scoreTone(v)}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 80 80" className="h-full w-full rotate-[135deg]" aria-hidden><circle cx="40" cy="40" r="34" fill="none" stroke="var(--line)" strokeWidth="7" strokeLinecap="round" pathLength={1} strokeDasharray="0.75 1" />{v !== null ? <circle className="arc" cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" pathLength={1} style={{ '--len': len } as React.CSSProperties} /> : null}</svg>
      <span className="display absolute inset-0 grid place-items-center text-2xl text-ink">{v === null ? <span className="text-sm text-ink-2">No data</span> : v.toFixed(1)}</span>
    </div>
  );
}
export function ScoreTile({ s }: { s: Score }) {
  return (
    <div className="flex items-start gap-4" data-testid="score">
      <ScoreDial s={s} /><div className="min-w-0 flex-1"><div className="flex items-center"><h3 className="font-sans text-base font-semibold tracking-normal">{SCORE_LABEL[s.key]}</h3>
        {s.value !== null ? <Drop name={`How ${SCORE_LABEL[s.key]} is scored`} className="icon-btn !size-9 text-ink-2 [&>svg:last-child]:hidden" label={<><Info size={16} aria-hidden /><span className="sr-only">How {SCORE_LABEL[s.key]} is scored</span></>}>{() => <dl className="grid gap-3 text-sm"><div><dt className="font-semibold">How it is worked out</dt><dd>{s.method}</dd></div><div><dt className="font-semibold">Source</dt><dd>{s.source}</dd></div><div><dt className="font-semibold">Updated</dt><dd>{s.updatedAt ? monthOf(s.updatedAt) : 'Not recorded'}</dd></div><p className="text-ink-2">0 is poor and 10 is best. A higher flood score means a lower risk.</p></dl>}</Drop> : null}</div>
        {s.value === null ? <p className="text-sm text-ink-2">Not enough data yet</p> : <><p className={`text-sm font-semibold ${scoreTone(s.value)}`}>{scoreWord(s.value)}</p><p className="text-sm">{s.reason}</p></>}</div>
    </div>
  );
}

const Num = ({ label, value, onChange, step, max, unit }: { label: string; value: number; onChange: (n: number) => void; step: number; max: number; unit: string }) => <label className="block text-sm"><span className="flex justify-between"><span className="text-ink-2">{label}</span><b>{unit === '₹' ? shortPrice(value) : `${value}${unit}`}</b></span><input type="range" className="range" min={0} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-valuetext={unit === '₹' ? shortPrice(value) : `${value}${unit}`} /></label>;
/** Monthly payment and everything else a buyer pays, from the dated table and open to change. */
export function CostPanel({ price, cost }: { price: number; cost: CostConfig }) {
  const [down, setDown] = useState(cost.downPaymentPct), [rate, setRate] = useState(cost.interestRate), [years, setYears] = useState(cost.loanYears);
  const loan = price * (1 - down / 100), monthly = emi(loan, rate, Math.max(1, years)), interest = Math.max(0, monthly * Math.max(1, years) * 12 - loan), duty = price * ((cost.stampDutyPct + cost.transferDutyPct) / 100), reg = (price * cost.registrationPct) / 100, all = price + interest + duty + reg;
  const parts = [{ k: 'Up front', v: price - loan, c: 'var(--accent)' }, { k: 'Loan', v: loan, c: 'color-mix(in oklab, var(--accent) 55%, var(--card))' }, { k: 'Interest', v: interest, c: '#7cc0ea' }, { k: 'Stamp and transfer duty', v: duty, c: '#5a6fb5' }, { k: 'Registration', v: reg, c: 'var(--ink-2)' }];
  return (
    <div className="grid gap-8 md:grid-cols-[1fr_260px]"><div><p className="text-ink-2">Monthly EMI</p><p className="display text-4xl" data-testid="emi">{fullPrice(monthly)}</p>
      <div className="mt-5 flex h-7 gap-0.5 overflow-hidden rounded-lg" role="img" aria-label={parts.map((p) => `${p.k} ${shortPrice(p.v)}`).join(', ')}>{parts.map((p) => <i key={p.k} style={{ flexGrow: p.v / all, background: p.c }} className="min-w-[3px] basis-0 transition-[flex-grow] duration-300" />)}</div>
      <dl className="mt-4 grid gap-2">{parts.map((p) => <div key={p.k} className="flex items-center gap-2.5"><i className="size-3 rounded-[4px]" style={{ background: p.c }} aria-hidden /><dt className="flex-1">{p.k}</dt><dd className="font-semibold">{shortPrice(p.v)}</dd></div>)}<div className="mt-1 flex justify-between border-t border-line pt-3"><dt className="font-semibold">Total over {years} years</dt><dd className="display text-xl">{shortPrice(all)}</dd></div></dl></div>
      <div className="grid content-start gap-4"><Num label="Paid up front" value={down} onChange={setDown} step={5} max={90} unit="%" /><Num label="Interest a year" value={rate} onChange={setRate} step={0.05} max={15} unit="%" /><Num label="Loan length" value={years} onChange={(y) => setYears(Math.max(1, y))} step={1} max={30} unit=" years" />
        <p className="text-[13px] text-ink-2">Rates in effect from {monthOf(cost.effectiveDate)}. {cost.sourceName} <a className="underline" href={cost.sourceUrl} target="_blank" rel="noreferrer">See the source</a>.</p></div></div>
  );
}
/** Where the home sits inside its locality. Drawn from the outline we hold, so it needs no map download. */
export function MiniMap({ area, at, name }: { area: Area | null; at: [number, number]; name: string }) {
  const href = `/search?mode=buy&at=${at[1].toFixed(5)},${at[0].toFixed(5)},15.50`;
  const ring = area?.ring, [w, s, e, n] = boundsOf(ring ? [...ring, at] : [[at[0] - 0.01, at[1] - 0.01], [at[0] + 0.01, at[1] + 0.01]]), k = Math.cos((at[1] * Math.PI) / 180), W = (e - w) * k, H = n - s, m = Math.max(W, H) / 100, X = (x: number) => ((x - w) * k) / m, Y = (y: number) => (n - y) / m;
  return <a href={href} className="group block rounded-card bg-sunk p-3 hover:bg-line" aria-label={`Show ${name} on the map`}><svg viewBox={`-6 -6 ${W / m + 12} ${H / m + 12}`} className="mx-auto h-36 w-full" aria-hidden>{ring ? <path d={`${ring.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('')}Z`} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" /> : null}<g transform={`translate(${X(at[0])} ${Y(at[1])})`}><path d="M-7-19h14v14H1.500L0-2l-1.500-3H-7z" fill="var(--brand)" /><path d="M-3-6v-9h6v9z" fill="#fff" /></g></svg><span className="link mt-1 block text-center text-sm">Show on the map</span></a>;
}
export const Unknown = ({ children = 'Not enough data yet' }: { children?: ReactNode }) => <span className="text-ink-2">{children}</span>;
export const areaRows = (l: Listing): [string, string][] => ([['Carpet area', l.carpetSqft], ['Built-up area', l.builtupSqft], ['Super built-up area', l.superSqft]] as const).flatMap(([k, v]) => (v ? [[k, `${number(v)} sq ft`] as [string, string]] : []));
