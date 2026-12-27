'use client';
import { useState } from 'react';
import { COST_CONFIG as C } from '@/lib/costs';
import { fullPrice, number, shortPrice } from '@/lib/format-inr';
import { monthOf } from '@/lib/listing-text';
import type { Asking as Data, ProjectDetails, ProjectRecord } from '@/lib/types';
import { CostPanel } from './parts';

export const range = (a: { low: number; high: number }) => `${shortPrice(a.low)} to ${shortPrice(a.high)}`;
const Src = ({ s }: { s: Data['source'] }) => <a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.name}</a>;
/** What property portals say people are asking. Never KONU's price, and never the builder's price list. */
export function AskingPrices({ a }: { a: Data }) {
  return (
    <section id="price-s" aria-labelledby="price-h" className="scroll-mt-32 border-t border-line py-8" data-testid="asking"><h2 id="price-h" className="text-[1.7rem]">Asking prices</h2>
      <p className="mt-1 max-w-[68ch] text-ink-2">What sellers ask on property portals. The builder publishes no price list, and KONU is not quoting these. Taxes and charges are extra.</p>
      {a.homes.length ? <table className="mt-5 w-full max-w-[560px] border-collapse text-left"><thead><tr className="border-b border-line-2 text-sm text-ink-2">{['Home', 'Size', 'Asking price'].map((h) => <th key={h} scope="col" className="py-2 pr-6 font-normal">{h}</th>)}</tr></thead><tbody>{a.homes.map((h) => <tr key={h.sqft} className="border-b border-line"><th scope="row" className="py-3 pr-6 font-semibold">{h.type}</th><td className="py-3 pr-6">{number(h.sqft)} sq ft</td><td className="py-3 font-semibold">{shortPrice(h.price)}</td></tr>)}</tbody></table> : null}
      <ul className="mt-5 grid gap-3">{[a, ...a.also].map((x) => <li key={x.source.name}><b className="text-lg">{range(x)}</b>{x.perSqft ? <span>, about {fullPrice(x.perSqft)} per sq ft</span> : null}<span className="block text-[13px] text-ink-2">Source: <Src s={x.source} />, its figures for {monthOf(x.updated)}, read {monthOf(x.source.checked)}</span></li>)}</ul>
      {a.possession ? <p className="mt-4">Possession expected {monthOf(a.possession)}, says {a.source.name}. Confirm it on the RERA certificate.</p> : null}
    </section>);
}
export function Living({ d, r }: { d: ProjectDetails; r: ProjectRecord }) {
  const src = r.sources[0]!;
  return (
    <>{d.amenities.length ? <section id="amenities-s" aria-labelledby="amen-h" className="scroll-mt-32 border-t border-line py-8"><h2 id="amen-h" className="text-[1.7rem]">Amenities</h2><ul className="mt-4 grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">{d.amenities.map((x) => <li key={x} className="border-b border-line py-2.5">{x}</li>)}</ul></section> : null}
      {d.travel.length ? <section id="nearby-s" aria-labelledby="near-h" className="scroll-mt-32 border-t border-line py-8"><h2 id="near-h" className="text-[1.7rem]">What is nearby</h2><p className="mt-1 text-ink-2">Travel times are the builder&apos;s own. Check them at the hour you travel.</p><dl className="mt-4 grid gap-x-10 sm:grid-cols-2">{d.travel.map(([n, m]) => <div key={n} className="flex justify-between gap-4 border-b border-line py-2.5"><dt>{n}</dt><dd className="flex-none font-semibold">{m} min</dd></div>)}</dl>{d.near ? <OnMap n={d.near} /> : null}</section> : null}
      <p className="pb-6 text-[13px] text-ink-2">Source: <a className="underline" href={src.url} target="_blank" rel="noreferrer">{src.name}</a>, read {monthOf(d.checked)}</p></>);
}
const KINDS = { schools: 'Schools and colleges', hospitals: 'Hospitals and clinics', shops: 'Shops', stations: 'Metro and rail' } as const;
/** Named places on OpenStreetMap, nearest first. */
function OnMap({ n }: { n: NonNullable<ProjectDetails['near']> }) {
  const kinds = (Object.keys(KINDS) as (keyof typeof KINDS)[]).filter((k) => n[k].length); if (!kinds.length) return null;
  return <div className="mt-8" data-testid="near"><h3 className="text-xl">On the map</h3><p className="mt-1 text-ink-2">Straight-line distances. The road is longer.</p><div className="mt-4 grid gap-x-10 gap-y-7 sm:grid-cols-2">{kinds.map((k) => <div key={k}><h4 className="font-semibold">{KINDS[k]}</h4><dl>{n[k].map(([name, km]) => <div key={name} className="flex justify-between gap-4 border-b border-line py-2"><dt>{name}</dt><dd className="flex-none font-semibold">{km} km</dd></div>)}</dl></div>)}</div><p className="mt-4 text-[13px] text-ink-2">Source: <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, read {monthOf(n.checked)}. It can miss places.</p></div>;
}
const COST = { effectiveDate: C.effective_date, interestRate: C.interest_rate, loanYears: C.loan_years, downPaymentPct: C.down_payment_pct, stampDutyPct: C.stamp_duty_pct, transferDutyPct: C.transfer_duty_pct, registrationPct: C.registration_pct, sourceName: C.source_name, sourceUrl: C.source_url };
/** The monthly payment and government charges for one of the asking prices. */
export function FullCost({ a, building }: { a: Data; building: boolean }) {
  const homes = a.homes.length ? a.homes : [{ type: 'Lowest asking price', sqft: 0, price: a.low }], [at, setAt] = useState(0), h = homes[at] ?? homes[0]!;
  return (
    <section id="cost-s" aria-labelledby="cost-h" className="scroll-mt-32 border-t border-line py-8" data-testid="full-cost"><h2 id="cost-h" className="text-[1.7rem]">Monthly payment and full cost</h2><p className="mt-1 max-w-[68ch] text-ink-2">An estimate from the asking price on {a.source.name}. Change the loan to suit you.</p>
      {homes.length > 1 ? <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Home">{homes.map((x, i) => <button key={x.sqft} type="button" className="chip" data-on={i === at || undefined} aria-pressed={i === at} onClick={() => setAt(i)}>{x.type}, {number(x.sqft)} sq ft</button>)}</div> : null}
      <p className="mb-6 mt-4">{h.type} at <b>{shortPrice(h.price)}</b></p><CostPanel price={h.price} cost={COST} />
      {building ? <p className="mt-5 max-w-[68ch] rounded-card bg-sunk p-4">GST is not in the total above. At 5% on a home still being built, it would add about <b>{shortPrice(h.price * 0.05)}</b>. <a className="underline" href="https://razorpay.com/learn/gst-on-flat-purchase/" target="_blank" rel="noreferrer">See the GST rates</a>. Parking, clubhouse and maintenance charges are not published, so ask for them in writing.</p> : null}
    </section>);
}
/** How far the building work has got, and what each home is built with. */
export function Building({ d, r }: { d: ProjectDetails; r: ProjectRecord }) {
  if (!d.specs) return null; const src = r.sources[0]!;
  return (
    <section id="build-s" aria-labelledby="build-h" className="scroll-mt-32 border-t border-line py-8" data-testid="building"><h2 id="build-h" className="text-[1.7rem]">Building work and materials</h2>
      {d.progress ? <><h3 className="mt-4 text-xl">Progress, {monthOf(d.progress.date)}</h3><Rows rows={d.progress.lines} /></> : null}{d.dates ? <><h3 className="mt-7 text-xl">Dates given to RERA</h3><Rows rows={d.dates.rows} /><p className="mt-2 text-[13px] text-ink-2">Reported by <a className="underline" href={d.dates.source.url} target="_blank" rel="noreferrer">{d.dates.source.name}</a>, read {monthOf(d.dates.source.checked)}. We have not seen the certificate.</p></> : null}<h3 className="mt-7 text-xl">What each home is built with</h3><Rows rows={d.specs} />
      <p className="mt-4 text-[13px] text-ink-2">Source: <a className="underline" href={src.url} target="_blank" rel="noreferrer">{src.name}</a>, read {monthOf(d.checked)}. The signed agreement decides what you get.</p></section>);
}
const Rows = ({ rows }: { rows: [string, string][] }) => <dl className="mt-2">{rows.map(([k, v]) => <div key={k} className="grid gap-x-6 border-b border-line py-2.5 sm:grid-cols-[230px_1fr]"><dt className="text-ink-2">{k}</dt><dd>{v}</dd></div>)}</dl>;
