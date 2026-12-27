'use client';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { boundsOf } from '@/lib/geo';
import { CHECKS, FINDING, MAP_DATE, onRecord, type Finding } from '@/lib/legal';
import { monthOf } from '@/lib/listing-text';
import { DeedHistory } from './DeedHistory';
import type { ProjectRecord, SurveyParcel } from '@/lib/types';

const TONE: Record<Finding, string> = { record: 'bg-accent-soft text-accent', stated: 'bg-sunk text-ink', differs: 'border border-ink-2 text-ink', none: 'border border-line-2 text-ink-2' };

/** What government records and the builder say about a project, then what a buyer still has to check and exactly where. */
export function LegalRecord({ r, onAsk }: { r: ProjectRecord; onAsk?: () => void }) {
  const rows = useMemo(() => onRecord(r, MAP_DATE), [r]);
  return (
    <>
      <section id="legal" aria-labelledby="legal-h" className="scroll-mt-32 border-t border-line py-8" data-testid="legal"><h2 id="legal-h" className="text-[1.7rem]">Legal record</h2><p className="mt-1 max-w-[68ch] text-ink-2">What we found, and where. A record here is not legal clearance.</p>
        <div className="mt-5 grid gap-8">
          <dl>{rows.map((x) => (
            <div key={x.key} className="grid gap-x-6 gap-y-1 border-b border-line py-4 first:pt-0 sm:grid-cols-[170px_minmax(0,1fr)]" data-finding={x.finding}><dt className="text-ink-2">{x.title}</dt>
              <dd className="min-w-0"><div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><b className="break-words text-lg leading-snug">{x.value}</b>{x.key === 'rera' && r.rera ? <CopyText text={r.rera.number} label="Copy RERA number" /> : null}<span className={`rounded-full px-2.5 py-0.5 text-[13px] ${TONE[x.finding]}`}>{FINDING[x.finding]}</span></div>
                <p className="mt-1 max-w-[62ch] text-sm">{x.detail}</p>{x.source && /^\/|telangana\.gov\.in/.test(x.source.url) ? <p className="mt-1 text-[13px] text-ink-2">Source: <a className="underline" href={x.source.url} {...(x.source.url.startsWith('/') ? {} : { target: '_blank', rel: 'noreferrer' })}>{x.source.name}</a>, checked {monthOf(x.source.checked)}</p> : null}</dd></div>))}</dl>
          {r.details?.landNote ? <p className="max-w-[68ch] rounded-card bg-sunk p-4" data-testid="land-note"><b>Check this first.</b> {r.details.landNote}</p> : null}
          {r.parcels.length ? <ParcelMap parcels={r.parcels} at={r.lng !== null && r.lat !== null && r.position === 'builder' ? [r.lng, r.lat] : null} /> : null}
        </div></section>
      <DeedHistory r={r} onAsk={onAsk} />
      <section id="checks" aria-labelledby="checks-h" className="scroll-mt-32 border-t border-line py-8" data-testid="checks"><h2 id="checks-h" className="text-[1.7rem]">Check these before you pay</h2><p className="mt-1 max-w-[68ch] text-ink-2">KONU has not checked these eight for {r.name}. The records sit behind a picture test, a login or a paid request, so they have to be opened by a person.</p>
        <ul className="mt-4 border-t border-line">{CHECKS.map((c) => (
          <li key={c.id} className="border-b border-line"><details className="group"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 [&::-webkit-details-marker]:hidden"><span className="font-semibold group-open:text-accent">{c.title}</span><span className="flex flex-none items-center gap-3 text-sm text-ink-2">Not checked<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" className="transition-transform group-open:rotate-180" aria-hidden><path d="M2.500 5 7 9.500 11.500 5" /></svg></span></summary>
            <div className="grid gap-x-10 gap-y-4 pb-6 xl:grid-cols-[minmax(0,1fr)_260px]"><div><p className="max-w-[62ch]"><b>What it proves.</b> {c.proves}</p><ol className="mt-3 grid max-w-[62ch] list-decimal gap-1.5 pl-5">{c.steps.map((t) => <li key={t}>{t}</li>)}</ol></div>
              <div className="rounded-card bg-sunk p-4 text-sm"><p><b>Ask the seller for</b><br />{c.ask}.</p>{c.bring === 'rera' && r.rera ? <p className="mt-3 flex flex-wrap items-center gap-2"><span>RERA number {r.rera.number}</span><CopyText text={r.rera.number} label={`Copy RERA number for ${c.title}`} /></p> : null}{c.bring === 'survey' ? <p className="mt-3"><b>Search with</b><br />{r.survey ? `Survey ${r.survey.text}` : 'Survey number not published'}{r.village ? `, ${r.village} village` : ''}{r.mandal ? `, ${r.mandal} mandal` : ''}{r.district ? `, ${r.district} district` : ''}</p> : null}<a className="btn mt-4 w-full" href={c.site.url} target="_blank" rel="noreferrer">Open {c.site.name}<ExternalLink size={15} aria-hidden /></a></div></div></details></li>))}</ul>
        <p className="mt-4 max-w-[68ch] text-sm text-ink-2">This is a guide, not legal advice. <a className="underline" href="/sources">Where our records come from</a></p></section>
    </>
  );
}
function CopyText({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false); useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 1800); return () => clearTimeout(t); }, [done]);
  return <button type="button" className="-my-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-accent hover:bg-accent-soft" aria-label={done ? 'Copied' : label} onClick={() => { void navigator.clipboard?.writeText(text).then(() => setDone(true)).catch(() => {}); }}>{done ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{done ? 'Copied' : 'Copy'}</button>;
}
/** The matched parcels as the state map draws them, north up. */
function ParcelMap({ parcels, at }: { parcels: SurveyParcel[]; at: [number, number] | null }) {
  const [w, s, e, n] = boundsOf([...parcels.flatMap((p) => p.ring), ...(at ? [at] : [])]), k = Math.cos((((s + n) / 2) * Math.PI) / 180), W = Math.max((e - w) * k, 1e-5), H = Math.max(n - s, 1e-5), size = 300 / Math.max(W, H), x = (lng: number) => (lng - w) * k * size + 20, y = (lat: number) => (n - lat) * size + 20;
  const metres = W * 111_320, step = [20, 50, 100, 200, 500, 1000, 2000].findLast((m) => m <= metres * 0.5) ?? 20;
  return (
    <figure className="card max-w-[520px] p-3"><svg viewBox={`0 0 ${W * size + 40} ${H * size + 62}`} className="mx-auto max-h-[380px] w-full" role="img" aria-label={`Outlines of survey ${parcels.map((p) => p.survey).join(', ')} in ${parcels[0]!.village}`}>
      {parcels.map((p) => <path key={p.gisId} d={`M${p.ring.map(([a, b]) => `${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join('L')}Z`} fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" strokeLinejoin="round" />)}
      {parcels.length <= 12 ? parcels.map((p) => { const [a, b, c, d] = boundsOf(p.ring); return <text key={p.gisId} x={x((a + c) / 2)} y={y((b + d) / 2) + 4} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)" stroke="var(--card)" strokeWidth="3" paintOrder="stroke">{p.survey}</text>; }) : null}
      {at ? <circle cx={x(at[0])} cy={y(at[1])} r="6" fill="#e00045" stroke="#fff" strokeWidth="2" /> : null}
      <g transform={`translate(20 ${H * size + 48})`} stroke="var(--ink-2)" fill="var(--ink-2)"><path d={`M0 -4V0H${(step / 111_320) * size}V-4`} fill="none" /><text x={(step / 111_320) * size + 7} y="2" fontSize="11" stroke="none">{step >= 1000 ? `${step / 1000} km` : `${step} m`}, north up</text></g>
    </svg><figcaption className="mt-2 text-[13px] text-ink-2">Survey parcels from the state map{at ? '. The red dot is the builder’s own position' : ''}. The project may cover only part of them.</figcaption></figure>
  );
}
