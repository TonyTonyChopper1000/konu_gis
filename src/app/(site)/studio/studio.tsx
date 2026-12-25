'use client';
import dynamic from 'next/dynamic';
import { useMemo } from 'react';
import type { SceneSpec } from '@/lib/scene/spec';
import { sunAt } from '@/lib/scene/sun';
import type { View } from '@/components/scene/SceneCanvas';
import type { Quality } from '@/components/scene/world';

const SceneCanvas = dynamic(() => import('@/components/scene/SceneCanvas'), { ssr: false });
const mark = (k: string, v: unknown) => { (window as unknown as Record<string, unknown>)[k] = v; };
export function Studio({ spec, view, minutes, day, quality }: { spec: SceneSpec; view: View; minutes: number; day: string; quality: Quality }) {
  const sun = useMemo(() => sunAt(day, minutes, spec.lat, spec.lng), [day, minutes, spec]);
  return <div style={{ position: 'fixed', inset: 0 }}><SceneCanvas spec={spec} sun={sun} view={view} quality={quality} paused={false} still reduced selected={spec.focus} onSelect={() => {}} onReady={() => mark('sceneReady', true)} onLost={() => mark('sceneLost', true)} onStats={(s) => mark('sceneStats', s)} /></div>;
}
