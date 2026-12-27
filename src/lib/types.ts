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
  stampDutyPct: number; transferDutyPct: number; registrationPct: number; sourceName: string;
}

export interface Area { id: string; name: string; mandal: string; kind: 'city' | 'locality'; source: string; ring: LngLat[] }

export interface Building { id: string; name: string; kind: 'tower' | 'club' | 'villa'; floors: number; height: number; blocks: LngLat[][] }
export interface SiteLayout {
  boundary: LngLat[];
  roads: { width: number; path: LngLat[] }[];
  buildings: Building[];
  pools: LngLat[][]; lawns: LngLat[][]; courts: LngLat[][];
}
/** What the builder itself states about approvals. Null when it does not say. */
export interface ProjectLegal { rera: string | null; permit: string | null; survey: string | null; plots: string | null; village: string | null }
export interface Project {
  legal: ProjectLegal;
  id: string; name: string; builder: string; locality: string; status: string; lng: number; lat: number;
  unverified: boolean; note: string | null; source: { name: string; url: string }; checked: string;
  facts: { label: string; value: string }[];
  layout: SiteLayout | null;
}

/** How the pin was placed. 'parcel': on the filed survey numbers. 'filed': the point in the RERA filing. */
export type Position = 'builder' | 'parcel' | 'filed' | 'none';
export interface SourceRef { name: string; url: string; checked: string }
export interface SurveyParcel { gisId: string; survey: string; village: string; ring: LngLat[] }
/** Asking prices read on a property portal, in rupees. perSqft is null when the page contradicts itself. */
export interface AskingRead { low: number; high: number; perSqft: number | null; updated: string; source: SourceRef }
export interface Asking extends AskingRead { possession: string | null; homes: { type: string; sqft: number; price: number }[]; also: AskingRead[] }
export type Near = [place: string, km: number][];
export interface ProjectDetails {
  checked: string; amenities: string[]; travel: [place: string, minutes: number][];
  /** From OpenStreetMap, straight-line distances. */
  near?: { checked: string; schools: Near; hospitals: Near; shops: Near; stations: Near };
  /** Facts from the builder's page, in our words. */
  clubhouse?: string; largest?: string; specs?: [part: string, what: string][]; progress?: { date: string; lines: [where: string, what: string][] };
  /** Reported by a third party, not read from RERA by us. */
  dates?: { source: SourceRef; rows: [day: string, what: string][] };
  /** The builder's own video. It loads from YouTube only when someone plays it. */
  videos?: { id: string; title: string; by: string; /** Real footage, not artist's views. */ filmed?: boolean }[]; /** A disagreement about the land that a buyer should check. */ landNote?: string;
}
/** Everything on record for one real project. */
export interface ProjectRecord {
  id: string; name: string; builder: string | null; locality: string | null; village: string | null; mandal: string | null; district: string | null; pin: string | null;
  status: string | null; note: string | null; hasPlan: boolean; position: Position; lng: number | null; lat: number | null;
  rera: { number: string; onMap: boolean; source: SourceRef } | null;
  permit: { number: string; source: SourceRef } | null;
  survey: { text: string; plots: string | null; source: SourceRef } | null;
  parcels: SurveyParcel[];
  /** The survey parcel that the builder's own map position falls on. */
  under: { survey: string; village: string; agrees: boolean | null } | null;
  gap: number | null;
  asking: Asking | null; details: ProjectDetails | null; homeTypes: string | null;
  sources: SourceRef[];
}
export interface ProjectCard { /** Outlines of its first few survey parcels, for the picture. */ land: LngLat[][]; price: { low: number; high: number; updated: string } | null; homeTypes: string | null; id: string; name: string; builder: string | null; place: string; status: string | null; rera: string | null; survey: string | null; position: Position; hasPlan: boolean; lng: number | null; lat: number | null }
export interface ProjectsResponse { total: number; unplaced: number; items: ProjectCard[]; points: { id: string; name: string; lng: number; lat: number; price: number | null }[] }
