import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';
import asking from '@data/asking.json';
import near from '@data/nearby.json';
import rera from '@data/rera.json';
import { PageHead } from '@/components/ui/PageHead';
import { projects } from '@/lib/data-files';
import { number } from '@/lib/format-inr';
import { CHECKS, MAP_DATE } from '@/lib/legal';
import { buildRecords, type ReraFile } from '@/lib/register';

export const metadata: Metadata = { title: 'Where our records come from', description: 'Every source behind KONU’s project and land records, when it was read, what it can and cannot tell you, and how to check the rest yourself.', alternates: { canonical: '/sources' } };
// Built once from the same files the database is loaded from. A server-rendered page here would pass the 12-function limit of Vercel's Hobby plan.
export const dynamic = 'force-static';
const day = (d: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d));

export default function Page() {
  const records = buildRecords(projects, rera as unknown as ReraFile), at = (p: string) => records.filter((r) => r.position === p).length;
  const n = { total: records.length, parcel: at('parcel'), filed: at('filed'), none: at('none'), builder: at('builder') }, pinned = n.parcel + n.filed;
  const have = [
    { name: 'TG RERA public project map', url: rera.url, date: rera.fetched, gives: `${number(rera.projects.length)} registered projects: name, RERA number, village, mandal and survey numbers.`, limits: 'It is the map RERA publishes, not the full register, and many registered projects are missing from it. Positions are typed in by applicants and are often wrong, so we check each one. It has no prices, end dates or certificates. We leave out the boundary notes, because they often name private neighbours.' },
    { name: 'Bhu Naksha parcel map, from TGRAC', url: '', id: 'survey-map', date: MAP_DATE, gives: '38,23,192 survey parcels in 10,852 villages, with their outlines and survey numbers.', limits: 'It shows shapes and numbers, not owners. It has no sub-divisions such as 83/1, some villages such as Tellapur have no numbered parcels, and it can sit some metres off. It is not a legal boundary.' },
    { name: 'My Home Constructions project pages', url: 'https://www.myhomeconstructions.com', date: projects[0]!.checked, gives: `${projects.length} projects, finished and under construction: size, towers, floors, permit numbers and master plans.`, limits: 'This is the builder describing its own projects. Some pages disagree with themselves on acres. We traced site layouts from the published plans, so positions are close, not surveyed.' },
    { name: 'Square Yards and NoBroker project pages', url: asking['my-home-vyoma'].source.url, date: asking['my-home-vyoma'].source.checked, gives: `Asking prices for ${Object.keys(asking).length} My Home projects, each with the month the portal gives.`, limits: 'These are asking prices on portals, not the builder’s price list, not registered sale prices and not a quote from KONU. We matched each page to its project by name, and by RERA number where the builder gives one. When a page gives two different rates per sq ft we leave the rate out.' },
    { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', date: near['my-home-vyoma'].checked, gives: 'Schools, hospitals, shops and stations near each My Home project, and the street map.', limits: 'Volunteers add these places, so some are missing or out of date. Distances are straight lines, not road distances.' },
    { name: 'Pictures and video', url: 'https://commons.wikimedia.org', date: near['my-home-vyoma'].checked, gives: 'Satellite views from Esri, photos of the area from Wikimedia Commons with the photographer named, and the builder’s own video on YouTube.', limits: 'We do not copy the builder’s pictures or pictures from search results, because we have no permission to. Area photos show the neighbourhood, not the project.' },
  ];
  const cannot = [
    ['Owner names, pahani and ROR', 'Bhu Bharati does not answer automatic requests from our server. Look up one survey number at a time on its site.'],
    ['Deed history', 'Sale deeds and earlier transfers come from certificates that a person has to request. A project page shows them once KONU has obtained them, with the years that were searched. We do not show the names of private owners.'],
    ['Encumbrances and prohibited land', 'The Registration and Stamps Department site does not answer our server either, and certificates need your own request.'],
    ['RERA certificates and quarterly reports', 'These open only after a person types the characters in a picture. We do not get around that.'],
    ['Court cases', 'There is no reliable public search by survey number. A lawyer has to do this.'],
  ];
  return (
    <><PageHead /><main className="mx-auto max-w-[1180px] px-4 pb-20 lg:px-8">
      <header className="py-10"><h1 className="text-4xl lg:text-5xl">Where our records come from</h1><p className="mt-3 max-w-[64ch] text-lg">Each fact on a project page names its source and the month we read it. If we could not find something, the page says so.</p></header>
      <section aria-labelledby="have" className="border-t border-line py-8"><h2 id="have" className="text-[1.7rem]">What we have</h2><div className="mt-2">{have.map((h) => (
        <article key={h.name} id={'id' in h ? h.id : undefined} className="scroll-mt-20 grid gap-x-10 gap-y-2 border-b border-line py-6 lg:grid-cols-[300px_minmax(0,1fr)]"><div><h3 className="text-xl">{h.url ? <a className="underline decoration-line-2 underline-offset-4" href={h.url} target="_blank" rel="noreferrer">{h.name}<ExternalLink size={14} className="ml-1.5 inline" aria-hidden /></a> : h.name}</h3><p className="mt-1 text-sm text-ink-2">Read on {day(h.date)}</p></div><div className="max-w-[68ch]"><p>{h.gives}</p><p className="mt-2 text-ink-2">{h.limits}</p></div></article>))}</div></section>
      <section aria-labelledby="pins" className="py-8"><h2 id="pins" className="text-[1.7rem]">How a project gets its pin</h2><p className="mt-1 max-w-[68ch] text-ink-2">Of {number(n.total)} real projects, {number(n.builder)} use the builder’s own position. For the rest, a pin has to pass a check.</p>
        <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-3">{([[n.parcel, 'on their survey parcels', 'The filed survey number was found in the filed village on the state map.'], [n.filed, 'at the filed point', 'No parcel match, but the point is inside the mandal named in the filing.'], [n.none, 'without a pin', 'The point is missing or wrong. You can still find these by name or RERA number.']] as const).map(([v, t, d]) => <div key={t}><dt><b className="display text-3xl">{number(v)}</b> <span className="font-semibold">{t}</span></dt><dd className="mt-1 max-w-[36ch] text-ink-2">{d}</dd></div>)}</dl><p className="mt-6"><a className="btn" href="/search">See the {number(pinned + n.builder)} pinned projects</a></p></section>
      <section aria-labelledby="cannot" className="border-t border-line py-8"><h2 id="cannot" className="text-[1.7rem]">What we cannot read for you</h2><dl className="mt-4 grid gap-x-12 gap-y-6 md:grid-cols-2">{cannot.map(([t, d]) => <div key={t}><dt className="font-semibold">{t}</dt><dd className="mt-0.5 max-w-[52ch] text-ink-2">{d}</dd></div>)}</dl></section>
      <section aria-labelledby="papers" className="border-t border-line py-8"><h2 id="papers" className="text-[1.7rem]">Papers to collect before you pay</h2><p className="mt-1 max-w-[68ch] text-ink-2">Every project page has the steps for each of these, with the numbers to search.</p>
        <div className="scroll-x mt-4"><table className="w-full min-w-[640px] border-collapse text-left"><thead><tr className="border-b border-line-2 text-sm text-ink-2"><th className="py-2 pr-6 font-normal">Check</th><th className="py-2 pr-6 font-normal">Ask the seller for</th><th className="py-2 font-normal">Confirm it at</th></tr></thead><tbody>{CHECKS.map((c) => <tr key={c.id} className="border-b border-line align-top"><th scope="row" className="py-3 pr-6 font-semibold">{c.title}</th><td className="max-w-[40ch] py-3 pr-6">{c.ask}</td><td className="py-3"><a className="underline" href={c.site.url} target="_blank" rel="noreferrer">{c.site.name}</a></td></tr>)}</tbody></table></div><p className="mt-5 max-w-[68ch] text-sm text-ink-2">This is a guide, not legal advice. Have a property lawyer read the papers before you sign.</p></section>
      <section aria-labelledby="homes" className="border-t border-line py-8"><h2 id="homes" className="text-[1.7rem]">Homes and prices</h2><p className="mt-1 max-w-[68ch]">KONU has not listed any homes for sale or rent yet, so every price on the site is a portal’s asking price with its source beside it.</p></section>
    </main></>
  );
}
