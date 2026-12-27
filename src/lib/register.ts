import type { Asking, LngLat, ProjectDetails, Project, ProjectRecord, SourceRef, SurveyParcel } from './types';

/** data/rera.json, written by scripts/build-rera.py. */
export interface ReraFile {
  source: string; url: string; fetched: string;
  outlines: Record<string, [survey: string, village: string, steps: number[]]>;
  builder: Record<string, string>;
  projects: { rera: string; name: string; survey?: string; locality?: string; village?: string; mandal?: string; district?: string; pin?: string; position: 'parcel' | 'filed' | 'none'; at?: LngLat; parcels?: string[]; parcelVillage?: string; gap?: number }[];
}
/** 'Survey 38 to 41, 45/P' covers 38, 39, 40, 41 and 45. Only the number before a slash or letter is compared. */
export function surveyNumbers(text: string): Set<number> {
  const out = new Set<number>(), t = text.replace(/(\d{1,4})\s*(?:to|-)\s*(\d{1,4})/g, (all, a: string, b: string) => (+b > +a && +b - +a <= 60 ? Array.from({ length: +b - +a + 1 }, (_, i) => +a + i).join(',') : all));
  for (const m of t.matchAll(/(?<![\d/])(\d{1,4})(?!\d)/g)) out.add(Number(m[1]));
  return out;
}
function outline(file: ReraFile, id: string): SurveyParcel | null {
  const o = file.outlines[id]; if (!o) return null; let x = 0, y = 0; const ring: LngLat[] = [];
  for (let i = 0; i < o[2].length; i += 2) { x += o[2][i]!; y += o[2][i + 1]!; ring.push([x / 1e6, y / 1e6]); }
  return { gisId: id, survey: o[0], village: o[1], ring };
}
export const BHU_NAKSHA: Omit<SourceRef, 'checked'> = { name: 'Bhu Naksha parcel map (TGRAC)', url: '/sources#survey-map' };

/** One record per real project. A project known from both the builder and RERA becomes a single record. */
export interface Extras { asking?: Record<string, Asking>; details?: Record<string, ProjectDetails>; near?: Record<string, NonNullable<ProjectDetails['near']>>; more?: Record<string, Partial<ProjectDetails>> }
export function buildRecords(projects: Project[], file: ReraFile, extras: Extras = {}): ProjectRecord[] {
  const register: SourceRef = { name: 'TG RERA public project map', url: file.url, checked: file.fetched }, byNumber = new Map(file.projects.map((r) => [r.rera, r])), used = new Set<string>();
  const known = projects.map((p): ProjectRecord => {
    const r = p.legal.rera ? byNumber.get(p.legal.rera) : undefined; if (r) used.add(r.rera);
    const builder: SourceRef = { ...p.source, checked: p.checked }, under = file.builder[p.id] ? outline(file, file.builder[p.id]!) : null, survey = p.legal.survey ?? r?.survey ?? null;
    const agrees = under && survey ? surveyNumbers(survey).has(Number.parseInt(under.survey, 10)) : null, parcels = [...new Set([...(r?.parcels ?? []), ...(agrees && under ? [under.gisId] : [])])].flatMap((id) => outline(file, id) ?? []);
    return {
      id: p.id, name: p.name, builder: p.builder, locality: p.locality, village: p.legal.village ?? r?.village ?? null, mandal: r?.mandal ?? null, district: r?.district ?? null, pin: r?.pin ?? null, status: p.status, note: p.note, hasPlan: !!p.layout, position: 'builder', lng: p.lng, lat: p.lat,
      rera: p.legal.rera ? { number: p.legal.rera, onMap: !!r, source: r ? register : builder } : null, permit: p.legal.permit ? { number: p.legal.permit, source: builder } : null,
      survey: survey ? { text: survey, plots: p.legal.plots, source: p.legal.survey ? builder : register } : null, parcels,
      under: under ? { survey: under.survey, village: under.village, agrees } : null, gap: null, asking: extras.asking?.[p.id] ?? null, details: extras.details?.[p.id] ? { ...extras.details[p.id]!, near: extras.near?.[p.id], ...extras.more?.[p.id] } : null, homeTypes: p.facts.find((f) => f.label === 'Home types')?.value ?? null, sources: r ? [builder, register] : [builder],
    };
  });
  const rest = file.projects.filter((r) => !used.has(r.rera)).map((r): ProjectRecord => ({
    id: r.rera, name: r.name, builder: null, locality: r.locality ?? null, village: r.village ?? r.parcelVillage ?? null, mandal: r.mandal ?? null, district: r.district ?? null, pin: r.pin ?? null, status: null, note: null, hasPlan: false, position: r.position, lng: r.at?.[0] ?? null, lat: r.at?.[1] ?? null,
    rera: { number: r.rera, onMap: true, source: register }, permit: null, survey: r.survey ? { text: r.survey, plots: null, source: register } : null,
    parcels: (r.parcels ?? []).flatMap((id) => outline(file, id) ?? []), under: null, gap: r.gap ?? null, asking: null, details: null, homeTypes: null, sources: [register],
  }));
  return [...known, ...rest];
}
/** 'Kokapet, Gandipet, Ranga Reddy' without repeats. */
export const placeOf = (r: Pick<ProjectRecord, 'locality' | 'village' | 'mandal' | 'district' | 'builder'>) => (r.builder && r.locality ? r.locality : [r.locality, r.village, r.mandal, r.district].filter((x, i, all): x is string => !!x && all.findIndex((y) => y?.toLowerCase() === x.toLowerCase()) === i).slice(0, 3).join(', '));
