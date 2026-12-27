import { fullPrice, number, shortPrice } from '@/lib/format-inr';
import { monthOf } from '@/lib/listing-text';
import type { Asking as Data, ProjectDetails, ProjectRecord } from '@/lib/types';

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
      {d.travel.length ? <section id="nearby-s" aria-labelledby="near-h" className="scroll-mt-32 border-t border-line py-8"><h2 id="near-h" className="text-[1.7rem]">What is nearby</h2><p className="mt-1 text-ink-2">Travel times are the builder&apos;s own. Check them at the hour you travel.</p><dl className="mt-4 grid gap-x-10 sm:grid-cols-2">{d.travel.map(([n, m]) => <div key={n} className="flex justify-between gap-4 border-b border-line py-2.5"><dt>{n}</dt><dd className="flex-none font-semibold">{m} min</dd></div>)}</dl></section> : null}
      <p className="pb-6 text-[13px] text-ink-2">Source: <a className="underline" href={src.url} target="_blank" rel="noreferrer">{src.name}</a>, read {monthOf(d.checked)}</p></>);
}
