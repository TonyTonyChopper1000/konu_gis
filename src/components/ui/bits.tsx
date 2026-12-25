'use client';
import { animate } from 'motion';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

/** Rolls to a new number only when the number really changed. */
export function Rolling({ value, format }: { value: number; format: (n: number) => string }) {
  const el = useRef<HTMLSpanElement>(null), last = useRef(value);
  useEffect(() => {
    const from = last.current; last.current = value; if (from === value || !el.current) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.current.textContent = format(value); return; }
    const a = animate(from, value, { duration: 0.35, ease: [0.22, 0.8, 0.3, 1], onUpdate: (v) => { if (el.current) el.current.textContent = format(Math.round(v)); } });
    return () => { a.stop(); if (el.current) el.current.textContent = format(value); };
  }, [value, format]);
  return <span ref={el}>{format(value)}</span>;
}

/** A modal side panel or sheet on the native dialog: focus stays inside, Escape closes, focus returns. */
export function Panel({ open, onClose, title, side = 'right', children, foot, wide }: { open: boolean; onClose: () => void; title: string; side?: 'right' | 'bottom' | 'centre'; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const box = side === 'right' ? `ml-auto h-dvh w-full ${wide ? 'max-w-[860px]' : 'max-w-[460px]'} slide-r` : side === 'bottom' ? 'mt-auto w-full max-h-[88dvh] rounded-t-[20px] slide-up' : `m-auto w-[calc(100%-32px)] ${wide ? 'max-w-[1080px]' : 'max-w-[520px]'} max-h-[90dvh] rounded-card pop`;
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }} className="fixed inset-0 h-dvh w-screen overflow-hidden" aria-label={title}>
      {open ? (
        <div className="pointer-events-none flex h-full w-full">
          <div className={`pointer-events-auto flex flex-col overflow-hidden bg-page shadow-float ${box}`}>
            <header className="flex items-center justify-between gap-4 border-b border-line py-2 pl-5 pr-2"><h2 className="text-xl">{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`}><X size={20} aria-hidden /></button></header>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
            {foot ? <footer className="border-t border-line bg-card px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{foot}</footer> : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  const move = (d: number) => { const i = options.findIndex((o) => o.id === value), next = options[(i + d + options.length) % options.length]!; onChange(next.id); };
  return (
    <div role="radiogroup" aria-label={label} className="seg" onKeyDown={(e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); move(d); (e.currentTarget.children[(options.findIndex((o) => o.id === value) + d + options.length) % options.length] as HTMLElement).focus(); } }}>
      {options.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === value} tabIndex={o.id === value ? 0 : -1} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}
export const Toggle = ({ on, onChange, children, disabled }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex min-h-11 w-full items-center justify-between gap-4 text-left disabled:text-ink-2">
    <span>{children}</span><span aria-hidden className={`relative h-6 w-10 flex-none rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line-2'} ${disabled ? 'opacity-40' : ''}`}><span className={`absolute left-0.5 top-0.5 size-5 rounded-full bg-card shadow-lift transition-transform ${on ? 'translate-x-4' : ''}`} /></span>
  </button>
);
