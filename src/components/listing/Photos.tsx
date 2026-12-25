'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { STILL_VIEW, stillUrl } from '@/lib/stills';

/** Swipe on touch, arrows on a mouse. The arrows never open the home. `onOpen` gets the picture for the opening move. */
export function Photos({ ids, title, eager, onOpen, href, rounded = 'rounded-t-card' }: { ids: string[]; title: string; eager?: boolean; onOpen?: (img: HTMLImageElement | null) => void; href?: string; rounded?: string }) {
  const track = useRef<HTMLDivElement>(null); const [at, setAt] = useState(0); const [near, setNear] = useState(false); const [bad, setBad] = useState<string[]>([]);
  const ok = ids.filter((x) => !bad.includes(x)), show = near ? ok : ok.slice(0, 1);
  const go = (d: number) => { setNear(true); const n = Math.max(0, Math.min(ok.length - 1, at + d)); setAt(n); requestAnimationFrame(() => track.current?.scrollTo({ left: n * track.current.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  return (
    <div className={`group/ph relative aspect-[3/2] overflow-hidden bg-sunk ${rounded}`} onPointerEnter={() => setNear(true)} onTouchStart={() => setNear(true)}>
      {ok.length === 0 ? <div className="grid h-full place-items-center text-sm text-ink-2">No pictures yet</div> : (
        <div ref={track} className="scroll-x flex h-full snap-x snap-mandatory" onScroll={(e) => { const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (i !== at) setAt(i); }}>
          {show.map((id, i) => {
            const img = <img src={stillUrl(id)} alt={`${title}, ${STILL_VIEW[id]?.toLowerCase() ?? 'view'}, 3D picture`} width={1080} height={720} loading={eager && i === 0 ? 'eager' : 'lazy'} fetchPriority={eager && i === 0 ? 'high' : 'auto'} decoding="async" className="h-full w-full object-cover" onError={() => setBad((b) => [...b, id])} />;
            return <a key={id} href={href} tabIndex={-1} aria-hidden={i !== at} className="h-full w-full flex-none snap-start" onClick={(e) => { if (e.metaKey || e.ctrlKey || !onOpen) return; e.preventDefault(); onOpen(e.currentTarget.querySelector('img')); }}>{img}</a>;
          })}
        </div>
      )}
      {ok.length > 1 ? (
        <>
          {[-1, 1].map((d) => (d < 0 ? at > 0 : at < ok.length - 1) ? <button key={d} type="button" onClick={(e) => { e.stopPropagation(); go(d); }} aria-label={d < 0 ? 'Previous picture' : 'Next picture'} className={`absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center opacity-0 transition-opacity focus-visible:opacity-100 group-hover/ph:opacity-100 [@media(hover:hover)]:grid ${d < 0 ? 'left-1' : 'right-1'}`}><span className="grid size-8 place-items-center rounded-full bg-card shadow-lift">{d < 0 ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}</span></button> : null)}
          <span className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1" aria-hidden>{ok.map((id, i) => <i key={id} className={`h-1.5 rounded-full bg-white shadow-[0_0_2px_#0008] transition-[width,opacity] ${i === at ? 'w-4' : 'w-1.5 opacity-70'}`} />)}</span>
        </>
      ) : null}
    </div>
  );
}
