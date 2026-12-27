'use client';
import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { Box, Layers, LocateFixed, Minus, PenTool, Plus, Satellite, Sun as SunIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Area, ClusterPin, LngLat, ListingCard, Project, ProjectsResponse, SearchResponse } from '@/lib/types';
import { boundsOf, decodeRing, toLngLat } from '@/lib/geo';
import { POI_KINDS, type MapProvider, type MapView, type PoiKind } from '@/lib/map/provider';
import type { Weights } from '@/lib/search-params';
import { circle, PLACES, reachMetres } from '@/lib/places';
import type { Filters } from '@/lib/search-params';
import { clock, daylight, istNow, sunAt } from '@/lib/scene/sun';
import { useKept, useUi } from '@/lib/store';
import { Toggle } from '../ui/bits';
import { DrawTool, outline, OUTLINE_STYLE } from './DrawTool';
import { Anchored, BuildingUnits, HomePreview, ParcelInfo, ProjectInfo, RecordInfo } from './MapCards';
import { NAMES_FROM, Pins } from './Pins';
import { toParcel, useParcels, type Parcel } from './useParcels';
import { getRecord } from '../property/Overlays';
import { shortPrice } from '@/lib/format-inr';
import { useProjects } from './useProjects';

const POI_NAME: Record<PoiKind, string> = { schools: 'Schools and colleges', hospitals: 'Hospitals and clinics', metro: 'Metro and rail stations', workplaces: 'Offices' };
const REACH = [{ type: 'fill' as const, paint: { 'fill-color': '#2f62b5', 'fill-opacity': 0.06 } }, { type: 'line' as const, paint: { 'line-color': '#2f62b5', 'line-width': 2, 'line-dasharray': [2, 2] } }];
/** Registered projects: small sky-blue squares would hide each other, so they are dots until there is room for names. */
const REGISTER = [
  { type: 'circle' as const, clickable: true, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 2.6, 11, 4.2, 15, 7], 'circle-color': '#1f6fa6', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } },
  { type: 'symbol' as const, clickable: true, minzoom: 12.8, layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 0.8], 'text-anchor': 'top', 'text-max-width': 9, 'text-optional': true }, paint: { 'text-color': '#12263a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.8 } },
];
const PICKED_LAND = [{ type: 'fill' as const, paint: { 'fill-color': '#2f62b5', 'fill-opacity': 0.16 } }, { type: 'line' as const, paint: { 'line-color': '#2f62b5', 'line-width': 2.4 } }];
const NONE: LngLat[] = [];
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

interface Props {
  view: MapView; dark: boolean; small: boolean; hidden: boolean; register: ProjectsResponse['points'] | null; data: SearchResponse | null; items: ListingCard[]; weights: Weights; filters: Filters;
  area: Area | null; draw: string | null; projects: Project[]; drawing: boolean; bottomInset: number; project: string | null; setProject: (id: string | null) => void;
  onReady: (m: MapProvider) => void; onRest: (m: MapProvider) => void; onFail: () => void; onDrawn: (r: LngLat[]) => void; onDrawing: (v: boolean) => void; onFly: (p: Project, m: MapProvider) => void;
}
export function MapStage(p: Props) {
  const el = useRef<HTMLDivElement>(null), [map, setMap] = useState<MapProvider | null>(null), [slowStart, setSlow] = useState(false), first = useRef(p.view), cb = useRef(p); useEffect(() => { cb.current = p; });
  const { selected, building } = useUi(), visit = useKept.getState().visit;
  const [parcel, setParcel] = useState<Parcel | null>(null), [parcelAt, setParcelAt] = useState<LngLat>([0, 0]), [menu, setMenu] = useState(false), [records, setRecords] = useState(true), [sites, setSites] = useState(true), [poi, setPoi] = useState<PoiKind[]>([]), [satellite, setSatellite] = useState(false), [tilt, setTilt] = useState(false), [note, setNote] = useState<string | null>(null);
  const [now] = useState(() => istNow()), [minutes, setMinutes] = useState(() => { const { minutes: m } = istNow(); return m > 400 && m < 1040 ? m : 960; });
  const { setProject } = p;

  useEffect(() => {
    let live = true, m: MapProvider | null = null; const slow = setTimeout(() => setSlow(true), 6000);
    void import('@/lib/map/maplibre').then(async ({ MapLibreProvider }) => {
      if (!live || !el.current) return; m = new MapLibreProvider(); const mine = m; mine.on('fail', () => cb.current.onFail());
      await mine.mount(el.current, first.current, { dark: p.dark, label: 'Map of property projects. Use the arrow keys to move and plus or minus to zoom.' }); if (!live) return;
      setMap(mine); setSlow(false); cb.current.onReady(mine);
    }).catch((e) => { console.error(e); if (live) cb.current.onFail(); }).finally(() => clearTimeout(slow));
    return () => { live = false; clearTimeout(slow); m?.destroy(); setMap(null); };
  }, [p.dark]);

  useEffect(() => {
    if (!map) return; let t = 0; const was = map.size(); let area = was.width * was.height;
    const ro = new ResizeObserver(() => { map.resize(); clearTimeout(t); t = window.setTimeout(() => { const s = map.size(), a = s.width * s.height; if (a > 0 && Math.abs(a - area) / Math.max(1, area) > 0.08) cb.current.onRest(map); if (a > 0) area = a; }, 250); });
    ro.observe(el.current!); const offs = [map.on('rest', (by) => { if (by === 'person') cb.current.onRest(map); })];
    offs.push(map.on('press', (hit, at) => {
      const ui = useUi.getState(); if (!hit) { ui.set({ selected: null, building: null }); setParcel(null); setProject(null); return; }
      if (hit.layer === 'dots') { const b = String(hit.properties.building); ui.set(b ? { building: b, selected: null } : { selected: String(hit.properties.id), building: null }); setParcel(null); setProject(null); }
      else if (hit.layer.startsWith('project') || hit.layer.startsWith('register')) { setProject(String(hit.properties.id)); setParcel(null); ui.set({ selected: null, building: null }); }
      else if (hit.layer.startsWith('parcel')) { const x = toParcel(Number(hit.properties.v), Number(hit.properties.i)); setParcel(x); setParcelAt(at); setProject(null); ui.set({ selected: null, building: null }); }
    }), map.on('hover', (hit) => { if (hit?.layer === 'dots' && !hit.properties.building) useUi.getState().set({ hovered: String(hit.properties.id) }); else if (useUi.getState().hovered && !document.querySelector('.pill:hover, article:hover')) useUi.getState().set({ hovered: null }); }));
    return () => { clearTimeout(t); ro.disconnect(); offs.forEach((f) => f()); };
  }, [map, setProject]);

  const sun = useMemo(() => sunAt(now.day, minutes, 17.42, 78.38), [now.day, minutes]);
  const parcelState = useParcels(map, records && !p.hidden, parcel); useProjects(map, p.projects, sites, tilt ? sun : null);
  useEffect(() => { if (map) { map.set3d(tilt); map.setSun(sun.azimuth, sun.altitude); } }, [map, tilt, sun]);
  useEffect(() => { map?.setBasemap(satellite ? 'satellite' : 'street'); }, [map, satellite]);
  useEffect(() => { if (map) for (const k of POI_KINDS) map.setPoi(k, poi.includes(k)); }, [map, poi]);
  useEffect(() => { if (!map || p.drawing) { map?.setGeo('outline', empty, OUTLINE_STYLE); return; } const r = p.draw ? decodeRing(p.draw) : p.area?.ring; map.setGeo('outline', r ? outline([r]) : empty, OUTLINE_STYLE); }, [map, p.area, p.draw, p.drawing]);
  const to = PLACES.find((x) => x.id === p.filters.commuteTo); useEffect(() => { map?.setGeo('reach', to ? outline([circle(to.at, reachMetres(p.filters.commuteBy ?? 'car', p.filters.commuteMax ?? 30))]) : empty, REACH); }, [map, to, p.filters.commuteBy, p.filters.commuteMax]);
  useEffect(() => { if (selected) visit(selected); }, [selected, visit]);
  // One card at a time: choosing a home closes a parcel or project card.
  const [lastPick, setLastPick] = useState<string | null>(null); const pick = selected ?? building; if (pick !== lastPick) { setLastPick(pick); if (pick) { setParcel(null); if (p.project) setProject(null); } }

  const known = p.items.find((l) => l.id === selected), point = p.data?.pins.kind === 'points' ? p.data.pins.points.find((x) => (selected ? x.id === selected : x.buildingId === building)) : undefined, at: LngLat | null = known ? [known.lng, known.lat] : point ? [point.lng, point.lat] : null;
  const inSearch = useMemo(() => new Set(p.data?.pins.kind === 'points' ? p.data.pins.points.map((x) => x.id) : []), [p.data]); const project = p.projects.find((x) => x.id === p.project);
  const close = useCallback(() => { useUi.getState().set({ selected: null, building: null }); setParcel(null); setProject(null); }, [setProject]);
  const cluster = (c: ClusterPin) => { if (!map) return; const [w, s, e, n] = c.bounds, { lng, lat } = { lng: (w + e) / 2, lat: (s + n) / 2 }, z = map.getView().zoom; if (e - w < 1e-4 && n - s < 1e-4) map.moveTo({ lng, lat, zoom: Math.min(17, z + 2.5) }); else map.fit(c.bounds, { padding: 70, maxZoom: Math.max(z + 1.4, 12) }); };
  const locate = () => { setNote('Finding you'); if (!navigator.geolocation) { setNote('This browser cannot share a location.'); return; } navigator.geolocation.getCurrentPosition((g) => { setNote(null); map?.moveTo({ lng: g.coords.longitude, lat: g.coords.latitude, zoom: 14 }, { ms: 900 }); }, (e) => setNote(e.code === 1 ? 'Location is blocked for this site. Allow it in the browser, or search for a place.' : 'Your location could not be found. Search for a place instead.'), { timeout: 9000 }); };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 6000); return () => clearTimeout(t); }, [note]);
  const chosen = useQuery({ queryKey: ['record', p.project], enabled: !!p.project, queryFn: ({ signal }) => getRecord(p.project!, signal) }), record = p.project ? chosen.data : undefined;
  const named = useMemo(() => new Set(p.projects.map((x) => x.id)), [p.projects]);
  useEffect(() => { map?.setGeo('register', { type: 'FeatureCollection', features: (p.register ?? []).filter((x) => !named.has(x.id)).map((x) => ({ type: 'Feature', properties: { id: x.id, name: x.name }, geometry: { type: 'Point', coordinates: [x.lng, x.lat] } })) }, REGISTER); }, [map, p.register, named]);
  useEffect(() => { map?.setGeo('chosen-land', record?.parcels.length ? outline(record.parcels.map((x) => x.ring)) : empty, PICKED_LAND); }, [map, record]);
  const prices = useMemo(() => new Map((p.register ?? []).flatMap((x): [string, number][] => (x.price ? [[x.id, x.price]] : []))), [p.register]);
  const siteSpots = useMemo(() => p.projects.map((x): LngLat => [x.lng, x.lat]), [p.projects]);
  const light = daylight(now.day, 17.42, 78.38);
  const zoomed = map ? map.getView().zoom : 0;
  return (
    <div className="absolute inset-0" data-testid="map" data-ready={!!map}>
      <div ref={el} className="!absolute inset-0 bg-sunk" />
      {!map ? <div className="absolute inset-0 grid place-items-center text-sm text-ink-2" role="status">{slowStart ? 'The map is slow to load. The list still works.' : 'Loading the map'}</div> : (
        <>
          <Pins map={map} pins={p.data?.pins ?? null} hidden={p.hidden || p.drawing} keepClear={sites ? siteSpots : NONE} onCluster={cluster} />
          <ProjectPins map={map} prices={prices} projects={sites && !p.drawing ? p.projects : []} active={p.project} onPick={(x) => { close(); setProject(x.id); if (map.getView().zoom < 14.4) { if (x.layout) map.fit(boundsOf(x.layout.boundary.map((q) => toLngLat(q, [x.lng, x.lat]))), { padding: 60, ms: 1300, maxZoom: 16.6 }); else map.moveTo({ lng: x.lng, lat: x.lat, zoom: 15 }, { ms: 1100 }); } }} />
          {p.drawing ? <DrawTool map={map} start={p.draw ? decodeRing(p.draw) : null} onCancel={() => p.onDrawing(false)} onDone={p.onDrawn} /> : (
            <div className="absolute right-3 top-3 z-20 flex flex-col items-end gap-2 max-lg:top-[124px]">
              <div className="card flex w-[60px] flex-col overflow-hidden">{!p.small ? <><Tool label="Zoom in" onClick={() => map.zoomBy(1)}><Plus size={19} aria-hidden /></Tool><Tool label="Zoom out" onClick={() => map.zoomBy(-1)}><Minus size={19} aria-hidden /></Tool></> : null}<Tool label="Go to my location" onClick={locate}><LocateFixed size={19} aria-hidden /></Tool></div>
              <div className="card flex flex-col overflow-hidden"><Tool text="Draw" label={p.draw ? 'Edit the drawn area' : 'Draw an area'} on={!!p.draw} onClick={() => { close(); p.onDrawing(true); }}><PenTool size={19} aria-hidden /></Tool><Tool text="Layers" label="Map layers" on={menu} onClick={() => setMenu(!menu)}><Layers size={19} aria-hidden /></Tool><Tool text="Satellite" label="Satellite" on={satellite} onClick={() => setSatellite(!satellite)}><Satellite size={19} aria-hidden /></Tool><Tool text="3D" label="3D buildings" on={tilt} onClick={() => { const on = !tilt; setTilt(on); const z = map.getView().zoom; map.moveTo({ pitch: on ? 52 : 0, bearing: on ? -20 : 0, zoom: on && z < 14.2 ? 14.2 : z }, { ms: 800 }); }}><Box size={19} aria-hidden /></Tool></div>
              {menu ? <div className="card pop w-72 p-4 shadow-float" role="group" aria-label="Map layers"><Toggle on={records} onChange={setRecords}>Survey numbers</Toggle><Toggle on={sites} onChange={setSites}>Real projects and site plans</Toggle><hr className="my-2 border-line" />{POI_KINDS.map((k) => <Toggle key={k} on={poi.includes(k)} onChange={(v) => setPoi(v ? [...poi, k] : poi.filter((x) => x !== k))}>{POI_NAME[k]}</Toggle>)}<p className="text-[13px] text-ink-2">From OpenStreetMap. Zoom in to see them.</p><hr className="my-2 border-line" /><Toggle disabled on={false} onChange={() => {}}>Flood risk <small className="block text-ink-2">Not enough data yet</small></Toggle><Toggle disabled on={false} onChange={() => {}}>HMDA masterplan <small className="block text-ink-2">Coming soon</small></Toggle></div> : null}
            </div>
          )}
          {tilt && !p.drawing ? <div className="card pop absolute bottom-9 left-3 z-20 w-64 px-4 py-2.5 max-lg:bottom-[calc(var(--sheet,120px)+44px)]"><div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><SunIcon size={16} aria-hidden />Sun and shadows</span><b className="display text-base">{clock(minutes)}</b></div><input type="range" className="range" aria-label="Time of day" aria-valuetext={clock(minutes)} min={Math.round(light.sunrise)} max={Math.round(light.sunset)} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} /></div> : null}
          {records && !p.drawing && parcelState !== 'off' && (parcelState === 'zoom' ? zoomed > 12.4 : parcelState !== 'none') && !tilt ? <p className="pointer-events-none absolute bottom-9 left-3 z-10 rounded-full bg-card/95 px-3 py-1 text-[13px] text-ink-2 shadow-lift max-lg:hidden" role="status">{{ zoom: 'Zoom in for survey records', loading: 'Loading survey records', ready: zoomed >= 15.4 ? 'Tap a survey number for its record' : 'Survey boundaries shown. Zoom in for numbers', failed: 'Survey records did not load. Move the map to try again', none: '', off: '' }[parcelState]}</p> : null}
          {note ? <p role="status" className="card pop absolute left-1/2 top-3 z-30 w-max max-w-[80%] -translate-x-1/2 px-4 py-2.5 text-sm max-lg:top-[124px]">{note}</p> : null}
          {!p.hidden && at && selected ? <Anchored key={selected} map={map} at={at} small={p.small} onClose={close} label="Selected home"><HomePreview id={selected} known={known} weights={p.weights} /></Anchored> : null}
          {!p.hidden && at && building && !selected ? <Anchored key={building} map={map} at={at} small={p.small} onClose={close} label="Homes in this building"><BuildingUnits id={building} inSearch={inSearch} /></Anchored> : null}
          {!p.hidden && parcel ? <Anchored key={parcel.key} map={map} at={parcelAt} small={p.small} onClose={close} label="Survey record"><ParcelInfo p={parcel} /></Anchored> : null}
          {!p.hidden && project ? <Anchored key={project.id} map={map} at={[project.lng, project.lat]} small={p.small} onClose={close} label={project.name}><ProjectInfo p={project} onFly={() => { setTilt(true); p.onFly(project, map); }} /></Anchored> : null}
          {!p.hidden && !project && record && record.lng !== null && record.lat !== null ? <Anchored key={record.id} map={map} at={[record.lng, record.lat]} small={p.small} onClose={close} label={record.name}><RecordInfo r={record} /></Anchored> : null}
        </>
      )}
    </div>
  );
}

const Tool = ({ label, text, on, onClick, children }: { label: string; text?: string; on?: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" className={`icon-btn rounded-none ${text ? '!h-[52px] !w-[60px] content-center gap-0.5' : '!w-[60px]'} ${on ? 'bg-accent-soft text-accent' : ''}`} aria-label={label} title={label} aria-pressed={on} onClick={onClick}>{children}{text ? <span className="text-[11.5px] font-medium leading-none" aria-hidden>{text}</span> : null}</button>;
/** Name labels for real projects. A square label with a building mark, so it never looks like a home for sale. */
function ProjectPins({ map, prices, projects, active, onPick }: { map: MapProvider; prices: Map<string, number>; projects: Project[]; active: string | null; onPick: (p: Project) => void }) {
  const box = useRef<HTMLDivElement>(null), [names, setNames] = useState(() => map.getView().zoom >= NAMES_FROM);
  useEffect(() => { const place = () => { const z = map.getView().zoom >= NAMES_FROM; setNames(z); const placed: { x: number; y: number }[] = [], gap = z ? 150 : 74; box.current?.querySelectorAll<HTMLElement>('[data-at]').forEach((n) => { const [x, y] = n.dataset.at!.split(',').map(Number), q = map.project([x!, y!]), clash = n.dataset.active !== 'true' && placed.some((o) => Math.abs(o.x - q.x) < gap && Math.abs(o.y - q.y) < 30); n.style.visibility = clash ? 'hidden' : ''; if (!clash) placed.push(q); n.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`; }); }; place(); const off = [map.on('move', place), map.on('resize', place)]; return () => off.forEach((f) => f()); }, [map, projects]);
  return createPortal(<div ref={box} className="on-map" role="group" aria-label="Real projects">{projects.map((x) => <div key={x.id} data-at={`${x.lng},${x.lat}`} data-active={active === x.id} className="absolute left-0 top-0" style={{ zIndex: active === x.id ? 25 : 5 }}><button type="button" onClick={() => onPick(x)} aria-label={`${x.name}, ${prices.has(x.id) ? `asking from ${shortPrice(prices.get(x.id)!)}` : 'real project'}. Show the site plan and facts`} className={`pointer-events-auto absolute flex h-7 -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-[7px] border bg-card px-1.5 text-[12.5px] font-semibold shadow-lift before:absolute before:-inset-2 ${active === x.id ? 'border-accent text-accent' : 'border-line-2'}`} style={{ top: 6 }}><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M2 15V5l5-3v13zM8.500 15V7H14v8zM4 6.500v1.500h1.500V6.500zm0 3.500v1.500h1.500V10zm6 -1v1.500h2V9zm0 3v1.500h2V12z" fillRule="evenodd" /></svg>{prices.has(x.id) ? <span className="text-accent">{shortPrice(prices.get(x.id)!)}+</span> : null}{names ? x.name.replace('My Home ', 'MH ') : null}</button></div>)}</div>, map.overlay());
}
