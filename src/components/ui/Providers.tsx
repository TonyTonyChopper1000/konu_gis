'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { useKept } from '@/lib/store';

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } } }));
  const theme = useKept((s) => s.theme);
  useEffect(() => { void useKept.persist.rehydrate(); }, []);
  useEffect(() => {
    if (!useKept.persist.hasHydrated()) return;
    const m = matchMedia('(prefers-color-scheme: dark)'), set = () => { document.documentElement.dataset.theme = theme === 'system' ? (m.matches ? 'dark' : 'light') : theme; };
    set(); m.addEventListener('change', set); return () => m.removeEventListener('change', set);
  }, [theme]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
