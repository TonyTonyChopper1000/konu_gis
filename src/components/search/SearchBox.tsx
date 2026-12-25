'use client';
import { Building2, MapPin, MessageCircleQuestion, Search } from 'lucide-react';
import { useId, useState } from 'react';
import type { Area, Project } from '@/lib/types';

type Option = { key: string; label: string; note: string; icon: typeof MapPin; go: () => void };
/** One field for both: pick a place, or write what you want and ask. */
export function SearchBox({ areas, projects, onArea, onProject, onAsk }: { areas: Area[]; projects: Project[]; onArea: (a: Area) => void; onProject: (p: Project) => void; onAsk: (t: string) => void }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), id = useId(), t = text.trim().toLowerCase();
  const hit = (s: string) => s.toLowerCase().includes(t);
  const options: Option[] = [
    ...areas.filter((a) => hit(a.name)).slice(0, t ? 6 : 7).map((a) => ({ key: a.id, label: a.name, note: a.kind === 'city' ? 'Whole city' : 'Locality', icon: MapPin, go: () => onArea(a) })),
    ...(t ? projects.filter((p) => hit(p.name) || hit(p.builder)).slice(0, 5).map((p) => ({ key: p.id, label: p.name, note: 'Real project', icon: Building2, go: () => onProject(p) })) : []),
    ...(t.length > 2 ? [{ key: 'ask', label: `Ask for “${text.trim()}”`, note: '', icon: MessageCircleQuestion, go: () => onAsk(text.trim()) }] : []),
  ];
  const choose = (o: Option | undefined) => { if (!o) return; o.go(); setText(''); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); };
  const cur = Math.min(at, options.length - 1);
  return (
    <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden />
      <input className="field !rounded-full !pl-10" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={open && options[cur] ? `${id}-${cur}` : undefined} aria-label="Search a place, or describe the home" placeholder="Try “3 BHK villa near Kokapet under 3 crore”" value={text}
        onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setAt(e.target.value.trim().split(/\s+/).length > 2 ? 99 : 0); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(Math.min(options.length - 1, cur + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, cur - 1)); } if (e.key === 'Enter') { e.preventDefault(); choose(options[cur]); } if (e.key === 'Escape') setOpen(false); }} />
      {open && options.length ? <ul id={id} role="listbox" className="card pop absolute inset-x-0 top-full z-50 mt-2 max-h-[60dvh] overflow-y-auto border border-line p-1.5 shadow-float">{options.map((o, i) => <li key={o.key} id={`${id}-${i}`} role="option" aria-selected={i === cur} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ${i === cur ? 'bg-sunk' : ''}`} onPointerDown={(e) => e.preventDefault()} onPointerMove={() => setAt(i)} onClick={() => choose(o)}><o.icon size={17} className="flex-none text-accent" aria-hidden /><span className="min-w-0 flex-1 truncate">{o.label}</span><span className="text-sm text-ink-2">{o.note}</span></li>)}</ul> : null}
    </div>
  );
}
