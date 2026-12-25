import type { LngLat } from './types';
import { TRAVEL, type Travel } from './search-params';

/** Destinations for the commute filter. Points are approximate centres. */
export const PLACES: { id: string; name: string; at: LngLat }[] = [
  { id: 'hitec-city', name: 'HITEC City', at: [78.3772, 17.4474] },
  { id: 'financial-district', name: 'Financial District', at: [78.3416, 17.4148] },
  { id: 'gachibowli', name: 'Gachibowli', at: [78.3489, 17.4401] },
  { id: 'secunderabad-station', name: 'Secunderabad station', at: [78.5015, 17.4337] },
  { id: 'begumpet', name: 'Begumpet', at: [78.4631, 17.4447] },
  { id: 'airport', name: 'Hyderabad airport', at: [78.4294, 17.2403] },
  { id: 'charminar', name: 'Charminar', at: [78.4747, 17.3616] },
];
export const COMMUTE_NOTE = 'Estimated from straight-line distance and an average speed, with 30% added for road bends. It does not use live traffic.';
/** Straight-line reach in metres. An estimate, not a routed isochrone. */
export const reachMetres = (by: Travel, minutes: number) => ((TRAVEL[by].kmh * 1000) / 60) * minutes / 1.3;

export function circle([lng, lat]: LngLat, metres: number, steps = 64): LngLat[] {
  const dy = metres / 111_320; const dx = dy / Math.cos((lat * Math.PI) / 180);
  return Array.from({ length: steps + 1 }, (_, i) => [lng + dx * Math.cos((2 * Math.PI * i) / steps), lat + dy * Math.sin((2 * Math.PI * i) / steps)] as LngLat);
}
