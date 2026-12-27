'use client';
import { Trash2 } from 'lucide-react';
import { useKept } from '@/lib/store';
import { openOverlay } from '@/lib/use-search';
import { Panel } from '../ui/bits';

/** Projects and searches kept in this browser. */
export function SavedProjects({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: (query: string) => void }) {
  const { projects, looks, toggleProject, removeLook } = useKept();
  return (
    <Panel open={open} onClose={onClose} title="Saved">
      <h3 className="text-lg">Projects</h3>{projects.length ? <ul className="mt-1">{projects.map((p) => <li key={p.id} className="flex items-center gap-2 border-b border-line"><button type="button" className="min-h-14 min-w-0 flex-1 py-2 text-left" onClick={() => { onClose(); openOverlay({ kind: 'project', id: p.id }); }}><b className="block truncate">{p.name}</b><span className="block truncate text-sm text-ink-2">{p.place}</span></button><button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => toggleProject(p)}><Trash2 size={17} aria-hidden /></button></li>)}</ul> : <p className="mt-1 text-ink-2">Tap the heart on a project to keep it here.</p>}
      <h3 className="mt-7 text-lg">Searches</h3>{looks.length ? <ul className="mt-1">{looks.map((x) => <li key={x.id} className="flex items-center gap-2 border-b border-line"><button type="button" className="min-h-12 min-w-0 flex-1 truncate py-2 text-left font-semibold" onClick={() => { onClose(); onOpen(x.query); }}>{x.name}</button><button type="button" className="icon-btn" aria-label={`Remove search ${x.name}`} onClick={() => removeLook(x.id)}><Trash2 size={17} aria-hidden /></button></li>)}</ul> : <p className="mt-1 text-ink-2">Set the map and filters, then choose Save search.</p>}
      <p className="mt-7 text-sm text-ink-2">Kept in this browser only.</p>
    </Panel>
  );
}
