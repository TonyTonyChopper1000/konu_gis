'use client';
import { ChevronDown } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';

/** A small panel under a button. The browser's popover gives it Escape, click-away and the top layer. */
export function Drop({ label, name, on, children, width = 320, className = 'chip' }: { label: ReactNode; name: string; on?: boolean; children: (close: () => void) => ReactNode; width?: number; className?: string }) {
  const id = useId(), btn = useRef<HTMLButtonElement>(null), box = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false);
  const close = () => document.getElementById(id)?.hidePopover();
  const place = () => { const b = btn.current!.getBoundingClientRect(), d = box.current!, w = Math.min(width, innerWidth - 24); d.style.width = `${w}px`; d.style.left = `${Math.max(12, Math.min(innerWidth - w - 12, b.left))}px`; d.style.top = `${b.bottom + 8}px`; d.style.maxHeight = `${innerHeight - b.bottom - 24}px`; };
  return (
    <>
      <button ref={btn} type="button" className={className} data-on={on || undefined} aria-expanded={open} aria-haspopup="dialog" popoverTarget={id}>{label}<ChevronDown size={15} aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`} /></button>
      <div ref={box} id={id} popover="auto" role="dialog" aria-label={name} onBeforeToggle={(e) => { if (e.newState === 'open') place(); setOpen(e.newState === 'open'); }} className="pop card fixed m-0 overflow-y-auto border border-line p-4 text-ink shadow-float">{open ? children(close) : null}</div>
    </>
  );
}
