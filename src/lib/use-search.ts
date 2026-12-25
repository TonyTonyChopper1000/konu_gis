'use client';
import { create } from 'zustand';
import { useEffect, useMemo } from 'react';
import { parseSearch, searchToQuery, type SearchState } from './search-params';
import { useUi, type Overlay } from './store';

/**
 * The URL is the source of truth. This mirrors it so that opening /property/… on top of the search keeps the
 * search exactly as it was: the mirror only follows the address bar while that shows /search.
 */
const useQueryText = create<{ text: string | null }>()(() => ({ text: null }));
const overlayOf = (path: string): Overlay | null => { const m = path.match(/^\/(property|project)\/([A-Za-z0-9-]+)$/); return m ? { kind: m[1] as Overlay['kind'], id: m[2]! } : null; };

export function useSearch(initial: string): [SearchState, (next: Partial<SearchState> | ((s: SearchState) => Partial<SearchState>), how?: 'push' | 'replace') => void] {
  const text = useQueryText((s) => s.text) ?? initial;
  const state = useMemo(() => parseSearch(new URLSearchParams(text)), [text]);
  useEffect(() => {
    useQueryText.setState({ text: location.pathname === '/search' ? location.search.slice(1) : initial });
    const back = () => {
      if (location.pathname === '/search') useQueryText.setState({ text: location.search.slice(1) });
      useUi.getState().set({ overlay: overlayOf(location.pathname) });
    };
    addEventListener('popstate', back); useUi.getState().set({ host: true }); return () => { removeEventListener('popstate', back); useUi.getState().set({ overlay: null, host: false }); };
  }, [initial]);
  return [state, update];
}
function update(next: Partial<SearchState> | ((s: SearchState) => Partial<SearchState>), how: 'push' | 'replace' = 'push') {
  const now = parseSearch(new URLSearchParams(useQueryText.getState().text ?? ''));
  const text = searchToQuery({ ...now, ...(typeof next === 'function' ? next(now) : next) });
  if (text === useQueryText.getState().text) return;
  useQueryText.setState({ text });
  if (location.pathname === '/search') history[how === 'push' ? 'pushState' : 'replaceState'](null, '', `/search${text ? `?${text}` : ''}`);
}
const depth = () => ((history.state as { konuDepth?: number } | null)?.konuDepth ?? 0);
/** Opens a home or project over the search. On pages without a search underneath it is a normal page load. */
export function openOverlay(o: Overlay) {
  if (!useUi.getState().host) { location.assign(`/${o.kind}/${o.id}`); return; }
  history.pushState({ konuDepth: depth() + 1 }, '', `/${o.kind}/${o.id}`); useUi.getState().set({ overlay: o, selected: null, building: null });
}
/** Back to the search, however many homes were opened on top of each other. */
export function closeOverlay() { const n = depth(); if (n > 0) history.go(-n); else location.assign('/search'); }
