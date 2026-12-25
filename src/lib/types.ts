export type LngLat = [number, number];
export type Bounds = [west: number, south: number, east: number, north: number];

export const PROPERTY_TYPES = ['flat', 'villa', 'house', 'plot', 'farmland', 'commercial'] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];
export const TYPE_LABEL: Record<PropertyType, string> = {
  flat: 'Flat', villa: 'Villa', house: 'Independent house', plot: 'Plot', farmland: 'Farmland', commercial: 'Commercial',
};
export const isLand = (t: PropertyType) => t === 'plot' || t === 'farmland';

export const SCORE_KEYS = ['schools', 'commute', 'sunlight', 'flood', 'walk'] as const;
export type ScoreKey = (typeof SCORE_KEYS)[number];
export const SCORE_LABEL: Record<ScoreKey, string> = {
  schools: 'Schools', commute: 'Commute', sunlight: 'Sunlight', flood: 'Flood safety', walk: 'Walkability',
};

/** A score is only shown when every one of these is present. */
export interface Score {
  key: ScoreKey;
  value: number | null;
  reason: string | null;
  method: string | null;
  source: string | null;
  updatedAt: string | null;
}

export interface ListingCard {
  id: string; isDemo: boolean; mode: 'buy' | 'rent'; type: PropertyType; title: string;
  status: 'new' | 'ready' | 'under_construction';
  price: number; bhk: number | null; baths: number | null;
  carpetSqft: number | null; builtupSqft: number | null; superSqft: number | null; landSqyd: number | null;
  sizeSqft: number;
  facing: string | null; floor: number | null; totalFloors: number | null;
  possessionDate: string | null; gated: boolean | null; reraRegistered: boolean | null; approval: string | null;
  locality: string; address: string; buildingId: string | null; buildingName: string | null;
  photos: string[]; listedAt: string; lng: number; lat: number;
  scores: Score[]; overall: number | null; scoresMissing: number;
}

export interface Listing extends ListingCard {
  description: string; ageYears: number | null; parking: number | null;
  furnishing: 'unfurnished' | 'semi' | 'full' | null; areaId: string | null;
  priceHistory: { date: string; price: number }[];
}

export interface PointPin {
  id: string; lng: number; lat: number; price: number; rank: number;
  buildingId: string | null; isNew: boolean; type: PropertyType;
}
export interface ClusterPin { key: string; lng: number; lat: number; count: number; median: number; bounds: Bounds }

export interface Histogram { min: number; max: number; counts: number[] }

export interface SearchResponse {
  total: number;
  median: number | null;
  items: ListingCard[];
  pins: { kind: 'points'; points: PointPin[] } | { kind: 'clusters'; clusters: ClusterPin[] };
  histogram: Histogram | null;
  relax: { filter: string; label: string; total: number }[];
}

export interface CostConfig {
  effectiveDate: string; interestRate: number; loanYears: number; downPaymentPct: number;
  stampDutyPct: number; transferDutyPct: number; registrationPct: number; sourceName: string; sourceUrl: string;
}

export interface Area { id: string; name: string; mandal: string; kind: 'city' | 'locality'; source: string; ring: LngLat[] }

export interface Building { id: string; name: string; kind: 'tower' | 'club' | 'villa'; floors: number; height: number; blocks: LngLat[][] }
export interface SiteLayout {
  boundary: LngLat[];
  roads: { width: number; path: LngLat[] }[];
  buildings: Building[];
  pools: LngLat[][]; lawns: LngLat[][]; courts: LngLat[][];
}
export interface Project {
  id: string; name: string; builder: string; locality: string; status: string; lng: number; lat: number;
  unverified: boolean; note: string | null; source: { name: string; url: string }; checked: string;
  facts: { label: string; value: string }[];
  layout: SiteLayout | null;
}
