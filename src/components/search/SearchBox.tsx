'use client';
import { Building2, MapPin, MessageCircleQuestion, Search } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useId, useState } from 'react';
import type { Area, ProjectCard, ProjectsResponse } from '@/lib/types';

type Option = { key: string; label: string; note: string; icon: typeof MapPin; go: () => void };
/** Pick a place, a project or a RERA number. Once homes are listed (`onAsk`), a sentence can be asked too. */
export function SearchBox({ areas, onArea, onProject, onFind, onAsk }: { areas: Area[]; onArea: (a: Area) => void; onProject: (p: ProjectCard) => void; onFind: (t: string) => void; onAsk?: (t: string) => void }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0), id = useId(), t = text.trim().toLowerCase();
  const find = useDeferredValue(t), found = useQuery({ queryKey: ['find', find], enabled: find.length > 1, staleTime: 300_000, placeholderData: keepPreviousData, queryFn: async ({ signal }) => { const r = await fetch(`/api/projects?bounds=77,15,82,20&find=${encodeURIComponent(find)}`, { signal }); if (!r.ok) throw new Error('No answer'); return r.json() as Promise<ProjectsResponse>; } }), matches = t.length > 1 ? (found.data?.items ?? []) : [], total = found.data?.total ?? 0;
  const hit = (s: string) => s.toLowerCase().includes(t);
  const options: Option[] = [
    ...areas.filter((a) => hit(a.name)).slice(0, t ? 6 : 7).map((a) => ({ key: a.id, label: a.name, note: a.kind === 'city' ? 'Whole city' : 'Locality', icon: MapPin, go: () => onArea(a) })),
    ...matches.slice(0, 5).map((p) => ({ key: p.id, label: p.name, note: p.rera ?? p.place, icon: Building2, go: () => onProject(p) })),
    ...(matches.length && total > 5 ? [{ key: 'all', label: `See all ${total} projects matching “${text.trim()}”`, note: '', icon: Search, go: () => onFind(text.trim()) }] : []),
    ...(!onAsk && t.length > 2 && !found.isFetching && !matches.length ? [{ key: 'all', label: `Look for “${text.trim()}” in the records`, note: '', icon: Search, go: () => onFind(text.trim()) }] : []),
    ...(onAsk && t.length > 2 ? [{ key: 'ask', label: `Ask for “${text.trim()}”`, note: 'Homes', icon: MessageCircleQuestion, go: () => onAsk(text.trim()) }] : []),
  ];
  const choose = (o: Option | undefined) => { if (!o) return; o.go(); setText(''); setOpen(false); (document.activeElement as HTMLElement | null)?.blur(); };
  const cur = Math.min(at, options.length - 1);
  return (
    <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-2" aria-hidden />
      <input className="field !rounded-full !pl-10" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={open && options[cur] ? `${id}-${cur}` : undefined} aria-label={`Search a place, project or RERA number${onAsk ? ', or describe the home' : ''}`} placeholder="Place, project or RERA number" value={text}
        onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setAt(onAsk && e.target.value.trim().split(/\s+/).length > 2 ? 99 : 0); setOpen(true); }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(Math.min(options.length - 1, cur + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, cur - 1)); } if (e.key === 'Enter') { e.preventDefault(); choose(options[cur]); } if (e.key === 'Escape') setOpen(false); }} />
      {open && options.length ? <ul id={id} role="listbox" className="card pop absolute inset-x-0 top-full z-50 mt-2 max-h-[60dvh] overflow-y-auto border border-line p-1.5 shadow-float">{options.map((o, i) => <li key={o.key} id={`${id}-${i}`} role="option" aria-selected={i === cur} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 ${i === cur ? 'bg-sunk' : ''}`} onPointerDown={(e) => e.preventDefault()} onPointerMove={() => setAt(i)} onClick={() => choose(o)}><o.icon size={17} className="flex-none text-accent" aria-hidden /><span className="min-w-0 flex-1 truncate">{o.label}</span><span className="max-w-[45%] flex-none truncate text-sm text-ink-2">{o.note}</span></li>)}</ul> : null}
    </div>
  );
}
