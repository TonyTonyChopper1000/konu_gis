import type { Bounds, LngLat } from '../types';

/**
 * The one door between the app and a map library. Swap MapLibre by writing another class with these methods.
 * Layer styles use the open Style Specification, which more than one library reads.
 */
export interface MapView { lng: number; lat: number; zoom: number; pitch?: number; bearing?: number }
export interface LayerStyle { type: 'fill' | 'line' | 'circle' | 'symbol' | 'fill-extrusion'; paint?: Record<string, unknown>; layout?: Record<string, unknown>; filter?: unknown[]; minzoom?: number; maxzoom?: number; clickable?: boolean }
export interface MapHit { layer: string; properties: Record<string, unknown>; id: string | number | undefined; at: LngLat }
export type Basemap = 'street' | 'satellite';
export const POI_KINDS = ['schools', 'hospitals', 'metro', 'workplaces'] as const;
export type PoiKind = (typeof POI_KINDS)[number];
export interface MapEvents {
  move: () => void;
  /** The camera came to rest. `by` is 'app' for moves the app asked to keep quiet. */
  rest: (by: 'person' | 'app') => void;
  resize: () => void;
  press: (hit: MapHit | null, at: LngLat, point: { x: number; y: number }) => void;
  hover: (hit: MapHit | null) => void;
  fail: () => void;
}
export interface MapProvider {
  mount(el: HTMLElement, view: MapView, options: { dark: boolean; label: string }): Promise<void>;
  destroy(): void;
  on<K extends keyof MapEvents>(event: K, fn: MapEvents[K]): () => void;
  getView(): Required<MapView>;
  getBounds(insets?: { bottom?: number }): Bounds;
  /** Where buttons that sit on the map go. Drags and scrolls that start on them still move the map. */
  overlay(): HTMLElement;
  size(): { width: number; height: number };
  /** `quiet` moves do not count as the person moving the map. */
  moveTo(view: Partial<MapView>, options?: { ms?: number; quiet?: boolean }): void;
  fit(bounds: Bounds, options?: { padding?: number; ms?: number; maxZoom?: number; pitch?: number; bearing?: number }): void;
  zoomBy(step: number): void;
  stop(): void;
  resize(): void;
  project(at: LngLat): { x: number; y: number };
  unproject(x: number, y: number): LngLat;
  /** Creates or updates a set of layers over one GeoJSON source. Pass null to remove it. */
  setGeo(id: string, data: GeoJSON.FeatureCollection | null, layers?: LayerStyle[]): void;
  setBasemap(name: Basemap): void;
  setPoi(kind: PoiKind, on: boolean): void;
  set3d(on: boolean): void;
  /** Light direction for buildings: compass bearing and height of the sun, both in degrees. */
  setSun(azimuth: number, altitude: number): void;
  setDrawing(on: boolean): void;
}
