'use client';
import { Box, Columns2, Link2, Pause, Play, Settings2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { SiteLayout } from '@/lib/types';
import { shortPrice, number } from '@/lib/format-inr';
import type { SceneSpec } from '@/lib/scene/spec';
import { clock, daylight, istNow, sunAt, sunHours } from '@/lib/scene/sun';
import { stillUrl } from '@/lib/stills';
import { Drop } from '../ui/Drop';
import type { SceneStats, View } from './SceneCanvas';
import type { Quality } from './world';
import { SitePlan } from './SitePlan';

const SceneCanvas = dynamic(() => import('./SceneCanvas'), { ssr: false });
const PRESETS = [{ label: 'Morning', at: 420 }, { label: 'Noon', at: 720 }, { label: 'Night', at: 1260 }];
const VIEW: Record<View, string> = { aerial: 'Aerial', street: 'Street', walk: 'Walk', balcony: 'Balcony', garden: 'Pool' };
const DAY = 86_400_000; const dayOf = (n: number, year: string) => new Date(Date.UTC(Number(year), 0, 1) + n * DAY).toISOString().slice(0, 10), numberOf = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.UTC(Number(d.slice(0, 4)), 0, 1)) / DAY);
const nice = (d: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d));
export interface SceneLink { view: View; minutes: number; day: string; unit: string }
export function readSceneLink(text: string | null): SceneLink | null { const [v, m, d, u] = text?.split(',') ?? []; return v && v in VIEW && Number(m) >= 0 && Number(m) < 1440 && /^\d{4}-\d\d-\d\d$/.test(d ?? '') && u ? { view: v as View, minutes: Number(m), day: d!, unit: u } : null; }
const canRun3d = () => { try { const g = document.createElement('canvas').getContext('webgl2'); const ok = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext(); return ok; } catch { return false; } };

/** Four pictures of the same model across the day, for devices that cannot run 3D. */
function pictures(spec: SceneSpec): { at: number; src: string }[] {
  if (spec.kind === 'plot') return [{ at: 720, src: stillUrl('plot-2') }, { at: 1110, src: stillUrl('plot-3') }];
  if (spec.kind === 'farm') return [{ at: 720, src: stillUrl('farm-2') }, { at: 1110, src: stillUrl('farm-3') }];
  if (spec.kind === 'office') return [{ at: 720, src: stillUrl('office-1') }, { at: 1260, src: stillUrl('office-3') }];
  const k = spec.kind === 'villa' ? 'villa' : 'tower'; return [[420, '07'], [720, '12'], [1095, '18'], [1260, '21']].map(([at, h]) => ({ at: at as number, src: stillUrl(`scene-${k}-${h}`) }));
}

interface Props { spec: SceneSpec; layout?: SiteLayout | null; pathRef?: { current: number | null }; link?: SceneLink | null; autoOpen?: boolean; onOpen?: (open: boolean) => void; onEnquire?: () => void; linkPath: string; tall?: boolean }
export function SceneStage({ spec, layout, pathRef, link, autoOpen, onOpen, onEnquire, linkPath, tall }: Props) {
  const box = useRef<HTMLDivElement>(null), captureRef = useRef<(() => string) | null>(null), slow = useRef(0), [today] = useState(istNow);
  const [mode, setMode] = useState<'still' | 'live' | 'pictures'>('still'), [ready, setReady] = useState(false), [why, setWhy] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(link?.minutes ?? (layout ? 660 : 540)), [day, setDay] = useState(link?.day ?? today.day), [playing, setPlaying] = useState(false), [view, setView] = useState<View>(link?.view ?? 'aerial'), [unit, setUnit] = useState(link?.unit && [...spec.homes, ...spec.towers].some((x) => x.id === link.unit) ? link.unit : spec.focus), [card, setCard] = useState(false);
  const [quality, setQuality] = useState<Quality>('high'), [auto, setAuto] = useState(true), [seen, setSeen] = useState(true), [awake, setAwake] = useState(true), [stats, setStats] = useState<SceneStats | null>(null), [reduced, setReduced] = useState(false), [told, setTold] = useState('');
  const [before, setBefore] = useState<{ src: string; label: string } | null>(null), [split, setSplit] = useState(50);
  const sun = useMemo(() => sunAt(day, minutes, spec.lat, spec.lng), [day, minutes, spec]), light = useMemo(() => daylight(day, spec.lat, spec.lng), [day, spec]);
  const hours = useMemo(() => sunHours(spec, unit, day), [spec, unit, day]), home = spec.homes.find((h) => h.id === unit), tower = spec.towers.find((t) => t.id === unit), year = day.slice(0, 4), up = sun.altitude > 0;
  const live = mode === 'live';

  const open = useCallback(() => {
    if (!canRun3d()) { setWhy('This device cannot show the 3D scene.'); setMode('pictures'); onOpen?.(false); return; }
    const small = matchMedia('(max-width: 1023px)').matches, memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8; setQuality(memory <= 4 ? 'low' : small ? 'medium' : 'high'); setMode('live'); onOpen?.(true);
  }, [onOpen]);
  const started = useRef(false); useEffect(() => { const t = setTimeout(() => { setReduced(matchMedia('(prefers-reduced-motion: reduce)').matches); if ((autoOpen || link) && !started.current) { started.current = true; open(); } }, 0); return () => clearTimeout(t); }, [autoOpen, link, open]);
  useEffect(() => { const io = new IntersectionObserver((e) => setSeen(!!e[0]?.isIntersecting), { rootMargin: '80px' }); io.observe(box.current!); const v = () => setAwake(!document.hidden); document.addEventListener('visibilitychange', v); return () => { io.disconnect(); document.removeEventListener('visibilitychange', v); }; }, []);
  useEffect(() => { if (!playing || !seen || !awake) return; let f = 0, last = performance.now(), acc = 0; const step = (t: number) => { acc += t - last; last = t; if (acc > 60) { const d = (acc / 1000) * 60; acc = 0; setMinutes((m) => (m + d) % 1440); } f = requestAnimationFrame(step); }; f = requestAnimationFrame(step); return () => cancelAnimationFrame(f); }, [playing, seen, awake]);
  const onStats = useCallback((s: SceneStats) => { setStats(s); (window as unknown as { konuScene?: SceneStats }).konuScene = s; if (!auto) return; slow.current = s.fps < 27 ? slow.current + 1 : 0; if (slow.current >= 2) { slow.current = 0; setQuality((q) => (q === 'high' ? 'medium' : 'low')); } }, [auto]);
  const time = (m: number) => { setPlaying(false); setMinutes(m); }, go = (v: View) => { if (pathRef) pathRef.current = null; setBefore(null); setView(v); };
  const views: View[] = ['aerial', 'street', 'walk', 'balcony', ...(spec.pools.length ? ['garden' as const] : [])], when = `${nice(day)}, ${clock(minutes)}`;
  const sky = (() => { const p = (m: number) => `${((m / 1439) * 100).toFixed(1)}%`; const { sunrise: a, sunset: b } = light; return `linear-gradient(90deg,#17203a 0,#17203a ${p(a - 50)},#c9c3ea ${p(a)},#8fc4e6 ${p(a + 80)},#8fc4e6 ${p(b - 80)},#c9c3ea ${p(b)},#17203a ${p(b + 50)},#17203a 100%)`; })();
  const pics = pictures(spec), pic = pics.reduce((x, y) => (Math.abs(y.at - minutes) < Math.abs(x.at - minutes) ? y : x));
  useEffect(() => { if (!told) return; const t = setTimeout(() => setTold(''), 2200); return () => clearTimeout(t); }, [told]);

  const still: ReactNode = layout ? <div className="absolute inset-0 bg-sunk p-3"><SitePlan layout={layout} sun={sun} name={spec.title} selected={mode === 'pictures' ? unit : undefined} onSelect={mode === 'pictures' ? (id) => { setUnit(id); setCard(true); } : undefined} /></div>
    : <>{(mode === 'pictures' ? pics : [pics.find((x) => x.at === 720)!]).map((x) => <img key={x.src} src={x.src} alt={x === pic || mode !== 'pictures' ? `${spec.title}, 3D picture at ${clock(x.at)}` : ''} loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${mode === 'pictures' && x !== pic ? 'opacity-0' : ''}`} />)}</>;
  return (
    <section aria-label="3D scene" data-testid="scene" data-mode={mode} data-ready={ready}>
      <div ref={box} className={`relative overflow-hidden rounded-card bg-sunk ${tall ? 'h-[min(74dvh,820px)] min-h-[420px]' : 'aspect-[16/10] min-h-[360px] w-full'}`} onPointerDown={() => { if (pathRef) pathRef.current = null; }}>
        {still}
        {live ? <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? '' : 'opacity-0'}`}><SceneCanvas key={quality} spec={spec} sun={sun} view={view} quality={quality} paused={!seen || !awake} reduced={reduced} selected={unit} pathRef={pathRef} captureRef={captureRef} onSelect={(id) => { setUnit(id); setCard(true); }} onReady={() => setReady(true)} onLost={() => { setWhy('The 3D scene stopped on this device.'); setMode('pictures'); setReady(false); }} onStats={onStats} /></div> : null}
        {before ? <div className="absolute inset-0 z-10"><img src={before.src} alt={`The same view at ${before.label}`} className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} /><span className="on-scene absolute left-3 top-16 px-3 py-1.5 text-sm">{before.label}</span><span className="on-scene absolute right-3 top-16 px-3 py-1.5 text-sm">{when}</span><i aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 bg-white" style={{ left: `${split}%` }}><b className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#12263a] shadow-float"><Columns2 size={16} /></b></i><input type="range" min={0} max={100} value={split} aria-label="Move the divider between the two times" onChange={(e) => setSplit(Number(e.target.value))} className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" /></div> : null}
        {mode === 'still' ? <button type="button" className="btn btn-main absolute bottom-4 left-4 shadow-float" onClick={open}><Box size={18} aria-hidden />{layout ? 'Open the site in 3D' : 'See the sun move in 3D'}</button> : null}
        {live && !ready ? <p role="status" className="on-scene absolute bottom-4 left-4 px-4 py-2.5 text-sm">Building the scene</p> : null}
        {live && ready ? (
          <><div className="absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-2"><div className="on-scene scroll-x flex p-1" role="radiogroup" aria-label="Camera">{views.map((v) => <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => go(v)}>{VIEW[v]}</button>)}</div>
            <div className="on-scene flex flex-none p-1"><button type="button" className="!px-2" aria-label={before ? 'Stop comparing' : 'Compare two times'} title={before ? 'Stop comparing' : 'Compare two times'} aria-pressed={!!before} onClick={() => { if (before) { setBefore(null); return; } const src = captureRef.current?.(); if (src) { if (pathRef) pathRef.current = null; setPlaying(false); setBefore({ src, label: when }); setSplit(50); setMinutes((minutes + 360) % 1440); } }}><Columns2 size={17} aria-hidden /></button>
              <button type="button" className="!px-2" aria-label="Copy a link to this view" title="Copy a link to this view" onClick={async () => { try { await navigator.clipboard.writeText(`${location.origin}${linkPath}?scene=${view},${Math.round(minutes)},${day},${unit}#three-d`); setTold('Link copied'); } catch { setTold('Could not copy'); } }}><Link2 size={17} aria-hidden /></button>
              <Drop name="3D quality" className="flex items-center gap-1 !px-2" width={250} label={<><Settings2 size={17} aria-hidden /><span className="sr-only">3D quality</span></>}>{(close) => <div>{(['auto', 'high', 'medium', 'low'] as const).map((q) => <button key={q} type="button" className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 hover:bg-sunk" aria-pressed={q === 'auto' ? auto : !auto && quality === q} onClick={() => { setAuto(q === 'auto'); if (q !== 'auto') setQuality(q); setBefore(null); close(); }}><span className="capitalize">{q}{q === 'auto' ? ` (now ${quality})` : ''}</span>{(q === 'auto' ? auto : !auto && quality === q) ? <span aria-hidden>✓</span> : null}</button>)}<button type="button" className="min-h-11 w-full rounded-lg px-2 text-left hover:bg-sunk" onClick={() => { setMode('pictures'); setReady(false); setWhy(null); close(); }}>Use pictures instead</button>{stats ? <p className="mt-1 border-t border-line px-2 pt-2 text-[13px] text-ink-2">{Math.round(stats.fps)} frames a second, {number(stats.triangles)} triangles, {stats.calls} draw calls</p> : null}</div>}</Drop></div></div>
            {view === 'walk' ? <p className="on-scene pointer-events-none absolute bottom-3 right-3 px-3 py-1.5 text-[13px] max-sm:hidden">Drag to look, arrow keys to walk</p> : null}</>) : null}
        {card && (home || tower) ? <div className="card pop absolute bottom-3 left-3 z-20 w-64 p-4 shadow-float" data-testid="unit-card"><button type="button" className="icon-btn absolute right-0 top-0" aria-label="Close" onClick={() => setCard(false)}><X size={16} aria-hidden /></button><p className="display pr-8 text-xl">{home?.name ?? tower?.name}</p>{home ? <><p className="mt-0.5 text-sm">{number(home.areaSqyd)} sq yd land, {home.facing} facing</p><p className="text-sm">{home.available ? 'Available' : 'Taken'} (demo data)</p>{home.price ? <p className="display mt-1 text-lg">{shortPrice(home.price)}</p> : null}</> : <p className="mt-0.5 text-sm">{tower!.floors} floors, about {Math.round(tower!.height)} m tall</p>}<p className="mt-1 text-sm">{hours} hours of direct sun on {nice(day)}</p>{onEnquire ? <button type="button" className="btn mt-3 w-full" onClick={onEnquire}>Ask about it</button> : null}</div> : null}
        <p role="status" className={told ? 'on-scene pop absolute left-1/2 top-16 z-30 -translate-x-1/2 px-3 py-2 text-sm' : 'sr-only'}>{told}</p>
      </div>
      {mode !== 'still' ? (
        <div className="mt-3 grid gap-2">
          {mode === 'pictures' ? <p className="text-sm" role="status">{why ?? 'Showing pictures.'} {layout ? 'The plan shows where shadows fall at the chosen time.' : 'These pictures show the same model at set times of day.'} <button type="button" className="link" onClick={open}>Try 3D</button></p> : null}
          <div className="flex items-center gap-3"><button type="button" className="icon-btn border border-line-2 bg-card" aria-label={playing ? 'Pause the day' : 'Play the whole day'} title={playing ? 'Pause' : 'Play the day'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}</button>
            <input type="range" className="day flex-1" style={{ '--sky': sky } as React.CSSProperties} min={0} max={1439} step={5} value={Math.round(minutes)} aria-label="Time of day" aria-valuetext={clock(minutes)} onChange={(e) => time(Number(e.target.value))} /><output className="display w-14 text-right text-xl" data-testid="clock">{clock(minutes)}</output></div>
          <div className="scroll-x flex gap-2 pb-1">{[...PRESETS.slice(0, 2), { label: 'Golden hour', at: Math.round((light.sunset - 25) / 5) * 5 }, ...PRESETS.slice(2)].map((p) => <button key={p.label} type="button" className="chip flex-none" aria-pressed={Math.abs(minutes - p.at) < 3} onClick={() => time(p.at)}>{p.label}</button>)}<span className="w-2 flex-none" />{[{ label: '21 June', d: `${year}-06-21` }, { label: '21 December', d: `${year}-12-21` }].map((x) => <button key={x.label} type="button" className="chip flex-none" aria-pressed={day === x.d} onClick={() => setDay(x.d)}>{x.label}</button>)}<button type="button" className="chip flex-none" onClick={() => { const n = istNow(); setDay(n.day); time(n.minutes); }}>Now</button></div>
          <label className="grid grid-cols-[auto_1fr_auto] items-center gap-3 text-sm"><span className="text-ink-2">Date</span><input type="range" className="range" min={0} max={364} value={Math.min(364, numberOf(day))} aria-valuetext={nice(day)} onChange={(e) => setDay(dayOf(Number(e.target.value), year))} /><output className="w-28 text-right font-semibold">{nice(day)}</output></label>
          <p className="text-sm" data-testid="sun">{up ? `The sun is ${Math.round(sun.altitude)}° above the horizon.` : 'The sun is below the horizon, so there is no direct sunlight.'} {home?.name ?? tower?.name} gets <b>{hours} hours</b> of direct sun on {nice(day)}. Sunrise {clock(light.sunrise)}, sunset {clock(light.sunset)}.</p>
        </div>) : null}
      <p className="mt-2 text-[13px] text-ink-2">{spec.honesty} Sun position is calculated for this location. Sun hours count shade from the buildings in the model only.</p>
    </section>
  );
}
