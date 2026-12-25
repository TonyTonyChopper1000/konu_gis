import maplibregl, { type GeoJSONSource, type LayerSpecification, type Map as Libre, type StyleSpecification } from 'maplibre-gl';
import type { Bounds, LngLat } from '../types';
import type { Basemap, LayerStyle, MapEvents, MapProvider, MapView, PoiKind } from './provider';

const STYLE = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' };
const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const POI: Record<PoiKind, { classes: string[]; color: string; source: string }> = {
  schools: { classes: ['school', 'college', 'university', 'kindergarten'], color: '#2f62b5', source: 'poi' },
  hospitals: { classes: ['hospital', 'clinic', 'doctors'], color: '#a8326e', source: 'poi' },
  metro: { classes: ['railway', 'subway', 'station'], color: '#5b45a8', source: 'poi' },
  workplaces: { classes: ['office', 'commercial', 'company'], color: '#37597d', source: 'poi' },
};
type Listeners = { [K in keyof MapEvents]: Set<MapEvents[K]> };

export class MapLibreProvider implements MapProvider {
  private map!: Libre;
  private on_: Listeners = { move: new Set(), rest: new Set(), resize: new Set(), press: new Set(), hover: new Set(), fail: new Set() };
  private clickable = new Set<string>(); private vector: string | undefined; private firstLabel: string | undefined; private base: { id: string; visibility: string }[] = [];
  private is3d = false; private satellite = false; private font = ['Noto Sans Regular']; private dead = false;

  async mount(el: HTMLElement, view: MapView, o: { dark: boolean; label: string }) {
    const style = await this.style(o.dark); if (this.dead) return;
    this.map = new maplibregl.Map({ container: el, style, center: [view.lng, view.lat], zoom: view.zoom, pitch: view.pitch ?? 0, bearing: view.bearing ?? 0, minZoom: 8, maxZoom: 20, maxPitch: 70, attributionControl: false, fadeDuration: 120, dragRotate: true, clickTolerance: 5, trackResize: false });
    this.map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    this.map.getCanvas().setAttribute('aria-label', o.label);
    this.map.on('move', () => this.emit('move'));
    this.map.on('moveend', (e) => { const q = e as unknown as { quiet?: boolean; sized?: boolean }; if (!q.sized) this.emit('rest', q.quiet ? 'app' : 'person'); });
    this.map.on('click', (e) => { if (e.originalEvent.target !== this.map.getCanvas()) return; const hit = this.hit(e.point); this.emit('press', hit ? { ...hit, at: [e.lngLat.lng, e.lngLat.lat] } : null, [e.lngLat.lng, e.lngLat.lat], { x: e.point.x, y: e.point.y }); });
    let last = 0; this.map.on('mousemove', (e) => { if (e.originalEvent.timeStamp - last < 40 || this.map.isMoving()) return; last = e.originalEvent.timeStamp; const hit = e.originalEvent.target === this.map.getCanvas() ? this.hit(e.point) : null; this.map.getCanvas().style.cursor = hit ? 'pointer' : ''; this.emit('hover', hit ? { ...hit, at: [e.lngLat.lng, e.lngLat.lat] } : null); });
    this.map.on('mouseout', () => this.emit('hover', null));
    let bad = 0; this.map.on('error', () => { if (++bad === 12 && !this.map.areTilesLoaded()) this.emit('fail'); });
    await new Promise<void>((done, no) => { const t = setTimeout(() => no(new Error('The map did not start.')), 20_000); this.map.once('style.load', () => { clearTimeout(t); done(); }); });
    for (const l of this.map.getStyle().layers) if (l.type !== 'symbol' && l.type !== 'background' && !['imagery', 'homes-3d'].includes(l.id)) this.base.push({ id: l.id, visibility: (l.layout as { visibility?: string } | undefined)?.visibility ?? 'visible' });
  }
  private async style(dark: boolean): Promise<StyleSpecification> {
    let s: StyleSpecification;
    try { const r = await fetch(dark ? STYLE.dark : STYLE.light, { signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(String(r.status)); s = (await r.json()) as StyleSpecification; }
    catch { // The outlines and pins still work on a plain ground when the street map is down.
      this.on_.fail.forEach((f) => f());
      return { version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'ground', type: 'background', paint: { 'background-color': dark ? '#0d1826' : '#eef6fc' } }] };
    }
    const label = s.layers.findIndex((l) => l.type === 'symbol');
    this.vector = Object.keys(s.sources).find((k) => s.sources[k]!.type === 'vector'); this.firstLabel = s.layers[label]?.id;
    const font = (s.layers[label] as { layout?: { 'text-font'?: string[] } } | undefined)?.layout?.['text-font']; if (Array.isArray(font)) this.font = font;
    // Tint the grey basemap so it sits with the white and sky blue page.
    if (!dark) for (const l of s.layers) { if (l.type === 'background') l.paint = { 'background-color': '#f7fbfe' }; if (l.id === 'water' && l.type === 'fill') l.paint = { ...l.paint, 'fill-color': '#b9dff5' }; if (/park|wood|landcover/.test(l.id) && l.type === 'fill') l.paint = { ...l.paint, 'fill-color': '#dcefe2', 'fill-opacity': 0.7 }; }
    s.sources.imagery = { type: 'raster', tiles: [IMAGERY], tileSize: 256, maxzoom: 18, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' };
    const extra: LayerSpecification[] = [{ id: 'imagery', type: 'raster', source: 'imagery', layout: { visibility: 'none' } }];
    s.layers.splice(1, 0, ...extra);
    if (this.vector) s.layers.splice(s.layers.findIndex((l) => l.type === 'symbol'), 0, { id: 'homes-3d', type: 'fill-extrusion', source: this.vector, 'source-layer': 'building', minzoom: 13.5, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': dark ? '#33475e' : '#e3edf5', 'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13.5, 0, 14.6, ['coalesce', ['get', 'render_height'], 7]], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.92 } });
    return s;
  }
  private emit<K extends keyof MapEvents>(k: K, ...a: Parameters<MapEvents[K]>) { for (const f of this.on_[k]) (f as (...x: Parameters<MapEvents[K]>) => void)(...a); }
  private hit(p: { x: number; y: number }) {
    const layers = [...this.clickable].filter((l) => this.map.getLayer(l)); if (!layers.length) return null;
    const f = this.map.queryRenderedFeatures([[p.x - 6, p.y - 6], [p.x + 6, p.y + 6]], { layers })[0];
    return f ? { layer: f.source, properties: f.properties as Record<string, unknown>, id: f.id } : null;
  }
  on<K extends keyof MapEvents>(k: K, fn: MapEvents[K]) { this.on_[k].add(fn); return () => { this.on_[k].delete(fn); }; }
  destroy() { this.dead = true; for (const s of Object.values(this.on_)) s.clear(); this.map?.remove(); }
  getView() { const c = this.map.getCenter(); return { lng: c.lng, lat: c.lat, zoom: this.map.getZoom(), pitch: this.map.getPitch(), bearing: this.map.getBearing() }; }
  getBounds(insets: { bottom?: number } = {}): Bounds {
    if (!insets.bottom) { const b = this.map.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; }
    const { width, height } = this.size(), h = Math.max(80, height - insets.bottom), pts = [[0, 0], [width, 0], [0, h], [width, h]].map(([x, y]) => this.unproject(x!, y!));
    return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
  }
  overlay() { return this.map.getCanvasContainer(); }
  size() { const c = this.map.getContainer(); return { width: c.clientWidth, height: c.clientHeight }; }
  moveTo(v: Partial<MapView>, o: { ms?: number; quiet?: boolean } = {}) { const c = this.map.getCenter(); this.map.easeTo({ center: [v.lng ?? c.lng, v.lat ?? c.lat], zoom: v.zoom ?? this.map.getZoom(), pitch: v.pitch ?? this.map.getPitch(), bearing: v.bearing ?? this.map.getBearing(), duration: o.ms ?? 450 }, { quiet: o.quiet }); }
  fit(b: Bounds, o: { padding?: number; ms?: number; maxZoom?: number; pitch?: number; bearing?: number } = {}) { this.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: o.padding ?? 48, duration: o.ms ?? 700, maxZoom: o.maxZoom ?? 17, pitch: o.pitch ?? this.map.getPitch(), bearing: o.bearing ?? this.map.getBearing() }); }
  zoomBy(n: number) { this.map.easeTo({ zoom: this.map.getZoom() + n, duration: 220 }); }
  stop() { this.map.stop(); }
  resize() { this.map.resize({ sized: true }); this.emit('resize'); }
  project(at: LngLat) { return this.map.project(at); }
  unproject(x: number, y: number): LngLat { const p = this.map.unproject([x, y]); return [p.lng, p.lat]; }

  setGeo(id: string, data: GeoJSON.FeatureCollection | null, layers: LayerStyle[] = []) {
    const src = this.map.getSource<GeoJSONSource>(id);
    if (src && data) { src.setData(data); layers.forEach((l, i) => { for (const [k, v] of Object.entries(l.paint ?? {})) this.map.setPaintProperty(`${id}-${i}`, k as never, v as never); }); return; }
    if (src) { for (const l of this.map.getStyle().layers) if ('source' in l && l.source === id) { this.map.removeLayer(l.id); this.clickable.delete(l.id); } this.map.removeSource(id); return; }
    if (!data) return;
    this.map.addSource(id, { type: 'geojson', data });
    layers.forEach((l, i) => {
      const key = `${id}-${i}`, { clickable, layout, ...rest } = l; if (clickable) this.clickable.add(key);
      const top = l.type === 'symbol' || l.type === 'circle' || l.type === 'fill-extrusion';
      this.map.addLayer({ id: key, source: id, ...rest, layout: l.type === 'symbol' ? { 'text-font': this.font, ...layout } : (layout ?? {}) } as unknown as LayerSpecification, top ? undefined : this.firstLabel);
    });
  }
  setBasemap(name: Basemap) { this.satellite = name === 'satellite'; if (this.map.getLayer('imagery')) this.map.setLayoutProperty('imagery', 'visibility', this.satellite ? 'visible' : 'none'); for (const l of this.base) if (this.map.getLayer(l.id)) this.map.setLayoutProperty(l.id, 'visibility', this.satellite ? 'none' : (l.visibility as 'visible')); this.set3d(this.is3d); }
  set3d(on: boolean) { this.is3d = on; if (this.map.getLayer('homes-3d')) this.map.setLayoutProperty('homes-3d', 'visibility', on && !this.satellite ? 'visible' : 'none'); }
  setSun(azimuth: number, altitude: number) { const up = Math.max(0, altitude), low = 1 - Math.min(1, up / 30); this.map.setLight({ anchor: 'map', position: [1.5, azimuth, Math.min(88, 90 - up)], color: altitude <= 0 ? '#8fa3cf' : `rgb(255, ${Math.round(255 - low * 70)}, ${Math.round(250 - low * 130)})`, intensity: altitude <= 0 ? 0.15 : 0.42 }); }
  setPoi(kind: PoiKind, on: boolean) {
    const id = `poi-${kind}`; if (!this.vector) return; if (!on) { for (const k of [id, `${id}-name`]) if (this.map.getLayer(k)) this.map.removeLayer(k); return; }
    if (this.map.getLayer(id)) return; const { classes, color, source } = POI[kind], filter = ['any', ['in', ['get', 'class'], ['literal', classes]], ['in', ['get', 'subclass'], ['literal', classes]]] as never;
    this.map.addLayer({ id, type: 'circle', source: this.vector, 'source-layer': source, minzoom: 11, filter, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 16, 6], 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    this.map.addLayer({ id: `${id}-name`, type: 'symbol', source: this.vector, 'source-layer': source, minzoom: 14.5, filter, layout: { 'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']], 'text-font': this.font, 'text-size': 11, 'text-offset': [0, 0.9], 'text-anchor': 'top', 'text-max-width': 9 }, paint: { 'text-color': color, 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
  }
  setDrawing(on: boolean) { for (const h of ['dragPan', 'doubleClickZoom', 'boxZoom', 'dragRotate'] as const) { if (on) this.map[h].disable(); else this.map[h].enable(); } this.map.getCanvas().style.cursor = on ? 'crosshair' : ''; }
}
