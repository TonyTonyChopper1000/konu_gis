'use client';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { SceneStage } from '../scene/SceneStage';

/** On large screens, once the scene is on, scrolling this section moves the camera from the air to the street to the door. Touching the scene takes over. */
export function ScrollScene(p: ComponentProps<typeof SceneStage>) {
  const track = useRef<HTMLDivElement>(null), pathRef = useRef<number | null>(null), [on, setOn] = useState(false);
  const open = (live: boolean) => { p.onOpen?.(live); if (live && !p.link && matchMedia('(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)').matches) setOn(true); };
  useEffect(() => {
    if (!on || !track.current) return; let kill = () => {}, dead = false; const el = track.current, scroller = el.closest('[data-scroller]') as HTMLElement | null;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (dead) return; gsap.registerPlugin(ScrollTrigger);
      const t = ScrollTrigger.create({ trigger: el, scroller: scroller ?? undefined, start: 'top 80px', end: 'bottom bottom', onUpdate: (s) => { if (s.isActive) pathRef.current = s.progress; }, onToggle: (s) => { if (!s.isActive) pathRef.current = null; } }); kill = () => t.kill();
    });
    return () => { dead = true; kill(); };
  }, [on]);
  return <div ref={track} style={on ? { height: '210vh' } : undefined}><div className={on ? 'sticky top-[72px]' : ''}><SceneStage {...p} pathRef={pathRef} onOpen={open} /></div></div>;
}
