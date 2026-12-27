'use client';
import { useQuery } from '@tanstack/react-query';
import { LAND_KINDS, landChain, unsearchedYears, type LandEntry } from '@/lib/land';
import { ringAreaM2 } from '@/lib/geo';
import { monthOf } from '@/lib/listing-text';
import type { ProjectRecord } from '@/lib/types';

export function useDeeds(of: { project: string } | { parcel: string } | null) {
  const q = of ? new URLSearchParams(of).toString() : '';
  return useQuery({ queryKey: ['land', q], enabled: !!of, staleTime: 60_000, queryFn: async ({ signal }) => { const r = await fetch(`/api/land?${q}`, { signal }), j = (await r.json().catch(() => ({}))) as { entries?: LandEntry[]; error?: string }; if (!r.ok || !j.entries) throw new Error(j.error ?? 'The deed records did not load.'); return j.entries; } });
}
const day = (e: LandEntry) => (e.dated ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(e.dated)) : String(e.year));

const known = (r: ProjectRecord): [string, string][] => [['Survey numbers', r.survey?.text ?? 'Not published'], ['Village', [r.village, r.mandal, r.district].filter(Boolean).join(', ') || 'Not published'], ...r.parcels.slice(0, 6).map((p): [string, string] => [`Survey ${p.survey} on the map`, `About ${(ringAreaM2(p.ring) / 4046.86).toFixed(2)} acres, measured from the outline`]), ['Building permit', r.permit?.number ?? 'No number found'], ['Search years to ask for', 'At least 30, and before 1983 at the sub-registrar office']];
/** Every registered document we hold for this land, oldest first, with the breaks in the chain said out loud. */
export function DeedHistory({ r, onAsk }: { r: ProjectRecord; onAsk?: () => void }) {
  const q = useDeeds({ project: r.id }), all = q.data ?? [], chain = landChain(all.filter((e) => e.kind !== 'certificate')), papers = all.filter((e) => e.kind === 'certificate'), gaps = unsearchedYears(all);
  return (
    <section id="deeds" aria-labelledby="deeds-h" className="scroll-mt-32 border-t border-line py-8" data-testid="deeds"><h2 id="deeds-h" className="text-[1.7rem]">Deed history</h2>
      {q.isError ? <div className="mt-3"><p>{q.error.message}</p><button type="button" className="btn mt-3" onClick={() => void q.refetch()}>Try again</button></div> : !q.data ? <div className="skeleton mt-4 h-24" aria-label="Loading deed history" /> : !all.length ? (
        <div className="mt-3 max-w-[68ch]"><p><b>No deeds loaded for this land yet.</b> That does not mean the title is clear.</p><p className="mt-2 text-ink-2">Sale deeds, mortgages and transfers are held by the Registration and Stamps Department and Bhu Bharati, which do not let us copy them. They appear here once KONU has obtained the certificates{r.survey ? ` for survey ${r.survey.text}` : ''}.</p>
          <h3 className="mt-6 text-lg">What we do know about this land</h3><dl className="mt-2">{known(r).map(([k, v]) => <div key={k} className="grid gap-x-6 border-b border-line py-2.5 sm:grid-cols-[190px_1fr]"><dt className="text-ink-2">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}</dl>{onAsk ? <button type="button" className="btn mt-5" onClick={onAsk}>Ask KONU to get the deeds</button> : null}</div>
      ) : <>
        <p className="mt-1 max-w-[68ch] text-ink-2">{chain.length} {chain.length === 1 ? 'document' : 'documents'} on file, oldest first. Names of owners are not shown. This is not a title opinion.</p>
        <ol className="mt-5 border-l-2 border-line-2 pl-6">{chain.map((e) => <li key={e.id} className="relative pb-6 before:absolute before:-left-[31px] before:top-1.5 before:size-3 before:rounded-full before:border-2 before:border-card before:bg-accent">
          <p className="text-sm text-ink-2">{day(e)}</p><p className="text-lg font-semibold">{LAND_KINDS[e.kind]}</p><p>{[e.docNo && `Document ${e.docNo}`, e.office, `Survey ${e.survey}`, e.extent].filter(Boolean).join(', ')}</p>
          {e.missingEarlier ? <p className="mt-1 text-sm font-medium text-low">It relies on document {e.earlierDoc}, which we do not have.</p> : null}<p className="mt-1 text-[13px] text-ink-2">Source: {e.source}, obtained {monthOf(e.obtained)}</p></li>)}</ol>
        {papers.length ? <div className="max-w-[68ch]"><h3 className="text-lg">Years searched</h3><ul className="mt-1">{papers.map((e) => <li key={e.id}>{e.coversFrom} to {e.coversTo}, certificate {e.docNo}, survey {e.survey}</li>)}</ul>{gaps.length ? <p className="mt-1 font-medium text-low">Not searched: {gaps.map(([a, b]) => (a === b ? a : `${a} to ${b}`)).join(', ')}</p> : null}</div> : <p className="font-medium text-low">No encumbrance certificate is on file, so other documents may exist.</p>}
      </>}</section>
  );
}
