'use client';
import { GitCompareArrows, Heart, Share2 } from 'lucide-react';
import { memo, useState } from 'react';
import type { ListingCard } from '@/lib/types';
import { badges, homeName, keyFacts, mainArea, overall, priceText, scoreTone, scoreWord, whyRanked } from '@/lib/listing-text';
import type { Weights } from '@/lib/search-params';
import { COMPARE_MAX, useKept, useUi } from '@/lib/store';
import { openOverlay } from '@/lib/use-search';
import { Photos } from './Photos';

export function openHome(id: string, img: HTMLImageElement | null) {
  const r = img?.getBoundingClientRect(); useKept.getState().visit(id);
  openOverlay({ kind: 'property', id, from: r && img ? { src: img.currentSrc || img.src, x: r.x, y: r.y, w: r.width, h: r.height } : undefined });
}
export async function share(path: string, title: string): Promise<'shared' | 'copied' | 'failed'> {
  const url = `${location.origin}${path}`;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title, url }); return 'shared'; } await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
export function CardActions({ l, tone = '' }: { l: ListingCard; tone?: string }) {
  const saved = useKept((s) => s.saved.includes(l.id)), inTray = useKept((s) => s.compare.includes(l.id)), full = useKept((s) => s.compare.length >= COMPARE_MAX); const { toggleSaved, toggleCompare } = useKept.getState(); const [told, setTold] = useState('');
  return (
    <div className={`flex ${tone}`}>
      <button type="button" className="icon-btn" aria-pressed={saved} aria-label={saved ? 'Saved. Remove' : 'Save this home'} title={saved ? 'Saved' : 'Save'} onClick={() => toggleSaved(l.id)}><Heart size={19} className={saved ? 'fill-accent text-accent' : ''} aria-hidden /></button>
      <button type="button" className="icon-btn" aria-pressed={inTray} disabled={!inTray && full} aria-label={inTray ? 'In compare. Remove' : full ? 'Compare is full' : 'Add to compare'} title={full && !inTray ? 'Compare holds four homes' : 'Compare'} onClick={() => toggleCompare(l.id)}><GitCompareArrows size={19} className={inTray ? 'text-accent' : ''} strokeWidth={inTray ? 2.6 : 2} aria-hidden /></button>
      <button type="button" className="icon-btn relative" aria-label="Share this home" title="Share" onClick={async () => { const r = await share(`/property/${l.id}`, l.title); setTold(r === 'copied' ? 'Link copied' : r === 'failed' ? 'Could not copy' : ''); setTimeout(() => setTold(''), 1800); }}><Share2 size={18} aria-hidden /><span role="status" className={told ? 'pop absolute bottom-full right-0 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-page' : 'sr-only'}>{told}</span></button>
    </div>
  );
}
export function ScoreChip({ value, missing }: { value: number | null; missing: number }) {
  if (value === null) return <span className="text-sm text-ink-2">No score yet</span>;
  return <span className="inline-flex items-baseline gap-1.5 rounded-full bg-sunk px-2.5 py-1 text-sm" title={missing ? `${missing} of 5 scores have no data yet` : 'From 5 scores'}><b className={`display text-base ${scoreTone(value)}`}>{value.toFixed(1)}</b><span className="text-ink-2">{scoreWord(value)}</span></span>;
}

export const HomeCard = memo(function HomeCard({ l, weights, eager, explain }: { l: ListingCard; weights: Weights; eager?: boolean; explain?: boolean }) {
  const hot = useUi((s) => s.hovered === l.id || s.selected === l.id), unit = useKept((s) => s.unit), visited = useKept((s) => s.visited.includes(l.id)); const set = useUi.getState().set;
  const area = mainArea(l, unit), tags = badges(l), score = overall(l, weights);
  return (
    <article id={`home-${l.id}`} data-hot={hot || undefined} onPointerEnter={(e) => { if (e.pointerType === 'mouse') set({ hovered: l.id }); }} onPointerLeave={() => set({ hovered: null })} onFocus={() => set({ hovered: l.id })} onBlur={() => set({ hovered: null })}
      className="card group relative flex flex-col outline-2 outline-offset-2 outline-transparent transition-[outline-color] [contain-intrinsic-size:auto_420px] [content-visibility:auto] data-hot:outline-ink">
      <div className="relative">
        <Photos ids={l.photos} title={l.title} eager={eager} href={`/property/${l.id}`} onOpen={(img) => openHome(l.id, img)} />
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex gap-1.5">{l.isDemo ? <span className="rounded-md bg-ink/85 px-2 py-0.5 text-xs font-medium text-page">Demo data</span> : null}{tags.map((t) => <span key={t} className="rounded-md bg-card px-2 py-0.5 text-xs font-medium">{t}</span>)}</div>
      </div>
      <div className="flex flex-1 flex-col px-4 pb-1.5 pt-3">
        <div className="flex items-start justify-between gap-3"><p className="display text-[1.45rem]">{priceText(l)}</p><ScoreChip value={score} missing={l.scoresMissing} /></div>
        <h3 className="mt-1 font-sans text-[15px] font-semibold leading-snug tracking-normal"><a href={`/property/${l.id}`} className="after:absolute after:inset-x-0 after:bottom-12 after:top-[60%]" onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); openHome(l.id, e.currentTarget.closest('article')?.querySelector('img') ?? null); }}>{homeName(l)}{area ? `, ${area.value} ${area.kind}` : ''}</a></h3>
        <p className="truncate text-sm text-ink-2">{l.buildingName ? `${l.buildingName}, ` : ''}{l.locality}{visited ? ' (viewed)' : ''}</p>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm">{keyFacts(l).map((f) => <li key={f}>{f}</li>)}</ul>
        {explain ? <p className="mt-2 text-[13px] text-ink-2">{whyRanked(l, weights)}</p> : null}
        <div className="relative z-10 -mx-2.5 mt-auto flex justify-end pt-1"><CardActions l={l} /></div>
      </div>
    </article>
  );
});
