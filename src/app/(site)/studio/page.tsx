import { Studio } from './studio';
import projects from '@data/projects.json';
import type { Project, PropertyType } from '@/lib/types';
import { demoScene, projectScene } from '@/lib/scene/spec';

export const metadata = { title: 'Scene stills', robots: { index: false } };
/** A bare scene with fixed settings. scripts/render-stills.mjs photographs it to make the listing pictures. */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const p = (projects as unknown as Project[]).find((x) => x.id === q.project);
  const spec = (p && projectScene(p)) || demoScene((q.type ?? 'villa') as PropertyType, { id: q.id ?? 'KN-00001', title: 'Demo', price: 2e7, lat: 17.4, lng: 78.35, floors: Number(q.floors ?? 22), facing: q.facing ?? null });
  return <Studio spec={spec} view={(q.view ?? 'street') as never} minutes={Number(q.t ?? 720)} day={q.day ?? '2026-11-20'} quality={(q.q ?? 'high') as never} />;
}
