'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls, Line } from '@react-three/drei';
import { Bloom, DepthOfField, EffectComposer, GodRays, LUT, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { LookupTexture, ToneMappingMode } from 'postprocessing';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import type { LngLat } from '@/lib/types';
import { inRing } from '@/lib/geo';
import { centreOf, type SceneSpec } from '@/lib/scene/spec';
import { occludersOf, villaHeight, type Sun } from '@/lib/scene/sun';
import { buildWorld, QUALITY, type Quality, type World } from './world';
import { lightFor, SkyBaker } from './sky';
import { inset } from './geometry';

export type View = 'aerial' | 'street' | 'walk' | 'balcony' | 'garden';
export interface SceneStats { fps: number; calls: number; triangles: number; textures: number; geometries: number }

interface Props {
  spec: SceneSpec; sun: Sun; view: View; quality: Quality; paused: boolean; still?: boolean; reduced: boolean; selected: string;
  onSelect(id: string): void; onReady(): void; onLost(): void; onStats?(s: SceneStats): void; captureRef?: { current: (() => string) | null };
  /** 0 to 1 along the scroll path (aerial, street, close up). Null hands the camera back to the person. */
  pathRef?: { current: number | null };
}

/** Camera place and target for each view, from the size of the chosen building. */
export function viewpoint(spec: SceneSpec, view: View, id: string): { eye: [number, number, number]; at: [number, number, number] } {
  const h = spec.homes.find((x) => x.id === id), t = spec.towers.find((x) => x.id === id) ?? spec.towers[0], reach = Math.max(...spec.boundary.map((p) => Math.hypot(...p)));
  const [x, y] = h ? [h.x, h.y] : t ? centreOf(t.blocks.flat()) : [0, 0], z = -y, f = h && h.rot === 2 ? -1 : 1, big = !h && t ? t.height : 0;
  if (view === 'aerial') return h && spec.kind !== 'farm' ? { eye: [x + 34, 27, z + f * 44], at: [x, 2, z] } : { eye: [reach * 0.95, reach * (big ? 0.95 : 0.7), reach * 1.35], at: [0, big * 0.3, 0] };
  if (view === 'garden') { const p = spec.pools[0]; if (p) { const c = centreOf(p); return { eye: [c[0] - 15, 2.6, -c[1] + 9.5], at: [c[0] + 3, 1.3, -c[1] - 1] }; } if (h) return { eye: [x - 13, 2.4, z + f * 15], at: [x + 1, 2.4, z] }; }
  if (h) {
    const m = h.built;
    if (view === 'street') return { eye: [x + 8.6 * f, 2.1, z + f * 17.6], at: [x - 0.3 * f, m ? 3.7 : 0.9, z + f * 2] };
    if (view === 'walk') return { eye: [x + 1.8 * f, 1.65, z + f * 13], at: [x + 1.2 * f, 1.8, z + f * 5] };
    return { eye: [x + 2.7 * f, m ? 5.6 : 1.7, z + f * 3], at: [x + 4.5 * f, m ? 4.8 : 1.6, z + f * 12] };
  }
  const south = Math.min(...t!.blocks.flat().map((p) => p[1]));
  if (view === 'street') return { eye: [x + big * 0.42 + 18, 3.4, -south + big * 0.62 + 24], at: [x, big * 0.42, z] };
  if (view === 'walk') return { eye: [x + 7, 1.7, -south + 17], at: [x, 6, z] };
  return { eye: [x, big * 0.62, -south + 2.4], at: [x + 30, big * 0.4, -south + 80] };
}

function Stage(p: Props) {
  const { gl, scene, camera, size, invalidate } = useThree();
  const controls = useRef<CameraControls>(null);
  const [world, setWorld] = useState<World | null>(null);
  const baker = useRef<SkyBaker | null>(null), csm = useRef<CSM | null>(null), clock = useRef(0), frames = useRef(0), acc = useRef({ t: 0, n: 0 });
  const sunMesh = useMemo(() => new THREE.Mesh(new THREE.SphereGeometry(26, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff', fog: false, transparent: true })), []);
  const light = useMemo(() => lightFor(p.sun.altitude), [p.sun]);
  const q = QUALITY[p.quality];

  // Build the world for this scene and quality; free every GPU resource when it changes or unmounts.
  useLayoutEffect(() => {
    const w = buildWorld(p.spec, p.quality), sky = new SkyBaker(gl, p.quality === 'low' ? 1024 : 2048);
    const shadows = new CSM({ camera, parent: scene, cascades: q.cascades, maxFar: p.spec.kind === 'project' || p.spec.kind === 'tower' ? 520 : 210, mode: 'practical', shadowMapSize: q.shadow, shadowBias: -0.00012, lightNear: 1, lightFar: 1400, lightMargin: 260 });
    shadows.fade = true;
    for (const l of shadows.lights) l.shadow.normalBias = 0.05;
    for (const m of w.materials) { shadows.setupMaterial(m.material); m.patch?.(); }
    scene.add(w.group); baker.current = sky; csm.current = shadows; frames.current = 0;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the world is a GPU object that can only exist after mount
    setWorld(w);
    return () => { scene.remove(w.group); w.dispose(); sky.dispose(); shadows.remove(); shadows.dispose(); for (const l of shadows.lights) l.dispose(); scene.environment = null; scene.background = null; csm.current = null; baker.current = null; };
  }, [p.spec, p.quality, gl, scene, camera, q.cascades, q.shadow]);
  useEffect(() => () => { sunMesh.geometry.dispose(); (sunMesh.material as THREE.Material).dispose(); }, [sunMesh]);

  useLayoutEffect(() => { csm.current?.updateFrustums(); invalidate(); }, [size, world, invalidate]);

  /* eslint-disable react-hooks/immutability -- three.js scene objects are changed in place by design */
  useLayoutEffect(() => {
    const s = csm.current, b = baker.current; if (!s || !b || !world) return;
    scene.environment = b.bake(p.sun); scene.background = b.target.texture; scene.environmentIntensity = light.env;
    scene.fog = new THREE.FogExp2(light.fog.getHex(THREE.LinearSRGBColorSpace), p.spec.kind === 'project' ? 0.0006 : 0.0011); (scene.fog as THREE.FogExp2).color.copy(light.fog);
    const d = new THREE.Vector3(...p.sun.dir), moon = p.sun.altitude < -1; if (moon) d.set(-0.45, 0.75, 0.4).normalize();
    s.lightDirection.copy(d).negate(); for (const l of s.lights) { l.color.copy(moon ? new THREE.Color('#8fa9d6') : light.sun); l.intensity = moon ? 0.1 : light.sunPower; }
    gl.toneMappingExposure = light.exposure; world.setLight(p.sun, light, b.target.texture);
    sunMesh.position.copy(camera.position).addScaledVector(new THREE.Vector3(...p.sun.dir), 1300); sunMesh.visible = p.sun.altitude > -1.2; (sunMesh.material as THREE.MeshBasicMaterial).color.copy(light.sun).multiplyScalar(9);
    invalidate();
  }, [p.sun, light, world, gl, scene, camera, sunMesh, invalidate, p.spec.kind]);

  const boxes = useMemo(() => occludersOf(p.spec).map((o) => ({ ring: inset(o.ring, -0.45), height: o.height })), [p.spec]);
  const inside = (x: number, y: number, z: number) => boxes.some((b) => y < b.height && inRing([x, -z], b.ring));
  const last = useRef(new THREE.Vector3());

  useEffect(() => {
    const c = controls.current; if (!c) return;
    const v = viewpoint(p.spec, p.view, p.selected), walk = p.view === 'walk' || p.view === 'balcony';
    c.minDistance = walk ? 0.05 : 3; c.maxDistance = walk ? 0.05 : 620; c.maxPolarAngle = walk ? Math.PI * 0.88 : Math.PI / 2 - 0.02; c.minPolarAngle = walk ? 0.25 : 0; c.smoothTime = 0.55; c.draggingSmoothTime = 0.12;
    const at = walk ? new THREE.Vector3(...v.at).sub(new THREE.Vector3(...v.eye)).normalize().multiplyScalar(0.05).add(new THREE.Vector3(...v.eye)).toArray() : v.at;
    last.current.set(...v.eye); void c.setLookAt(...v.eye, ...(at as [number, number, number]), !p.still && !p.reduced && frames.current > 3); invalidate();
  }, [p.view, p.spec, p.selected, p.still, p.reduced, world, invalidate]);

  // Walk with the arrow keys or WASD, held inside the site and out of the walls.
  const keys = useRef(new Set<string>());
  useEffect(() => {
    if (p.view !== 'walk') return; const held = keys.current;
    const on = (e: KeyboardEvent) => { if (/^(Arrow|[wasd]$)/i.test(e.key) && !(e.target as HTMLElement).closest('input,select,textarea,[role=slider]')) { held.add(e.key.toLowerCase()); e.preventDefault(); } }, off = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
    window.addEventListener('keydown', on); window.addEventListener('keyup', off); return () => { held.clear(); window.removeEventListener('keydown', on); window.removeEventListener('keyup', off); };
  }, [p.view]);

  const { captureRef, pathRef } = p;
  const stops = useMemo(() => (['aerial', 'street', p.spec.homes.length ? 'walk' : 'balcony'] as const).map((v) => viewpoint(p.spec, v, p.selected)), [p.spec, p.selected]);
  useFrame((_, dt) => {
    if (!world) return; const d = Math.min(dt, 0.05); if (!p.reduced) clock.current += d; world.update(p.still ? 12.4 : clock.current);
    const c = controls.current, k = keys.current, along = pathRef?.current ?? null;
    if (c && along !== null) { const u = Math.max(0, Math.min(1, along)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(u)), f = u - i, e = f * f * (3 - 2 * f), A = stops[i]!, B = stops[i + 1]!, mix = (a: number, b: number) => a + (b - a) * e; c.minDistance = 0.05; void c.setLookAt(mix(A.eye[0], B.eye[0]), mix(A.eye[1], B.eye[1]), mix(A.eye[2], B.eye[2]), mix(A.at[0], B.at[0]), mix(A.at[1], B.at[1]), mix(A.at[2], B.at[2]), !p.reduced); }
    if (c && k.size) { const f = (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0), s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), turn = (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0); if (turn) void c.rotate(turn * d * 1.5, 0, false); const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; dir.normalize(); const move = dir.clone().multiplyScalar(f).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(s)).multiplyScalar(d * 3.4), next = c.getTarget(new THREE.Vector3()).add(move); if (!inside(next.x, 1.7, next.z)) void c.moveTo(next.x, next.y, next.z, false); }
    if (camera.position.y < world.height(camera.position.x, camera.position.z) + 0.6) camera.position.y = world.height(camera.position.x, camera.position.z) + 0.6;
    if (p.view !== 'walk' && p.view !== 'balcony' && inside(camera.position.x, camera.position.y, camera.position.z)) camera.position.copy(last.current); else last.current.copy(camera.position);
    sunMesh.position.copy(camera.position).addScaledVector(new THREE.Vector3(...p.sun.dir), 1300);
    camera.updateMatrixWorld(); csm.current?.update();
  }, -1);
  /* eslint-enable react-hooks/immutability */
  // After the frame is drawn: signal readiness and report measured numbers.
  useFrame((s, dt) => {
    if (!world) return; frames.current++; if (frames.current === (p.still ? 4 : 2)) p.onReady();
    if (captureRef && !captureRef.current) captureRef.current = () => gl.domElement.toDataURL('image/jpeg', 0.86);
    acc.current.t += dt; acc.current.n++;
    if (acc.current.n >= 45) { p.onStats?.({ fps: acc.current.n / acc.current.t, calls: s.gl.info.render.calls, triangles: s.gl.info.render.triangles, textures: s.gl.info.memory.textures, geometries: s.gl.info.memory.geometries }); acc.current = { t: 0, n: 0 }; }
    s.gl.info.reset();
    if (p.still && frames.current < 6) invalidate();
  }, q.effects ? 2 : 1);
  useFrame((s) => { if (!q.effects) s.gl.render(s.scene, s.camera); }, q.effects ? -2 : 0.5);

  const outline = useMemo((): [number, number, number][] | null => {
    const h = p.spec.homes.find((x) => x.id === p.selected), t = p.spec.towers.find((x) => x.id === p.selected);
    const close = (r: LngLat[], y: number): [number, number, number][] => [...r, r[0]!].map(([x, n]) => [x, y, -n]);
    if (h) return close(inset(h.plot, 0.1), 0.3); if (!t) return null;
    const pts = t.blocks.flat(), xs = pts.map((k) => k[0]), ys = pts.map((k) => k[1]), a = Math.min(...xs) - 2, b = Math.max(...xs) + 2, c = Math.min(...ys) - 2, d = Math.max(...ys) + 2; return close([[a, c], [b, c], [b, d], [a, d]], 0.4);
  }, [p.spec, p.selected]);
  const pick = (id: string) => (e: ThreeEvent<MouseEvent>) => { if (e.delta > 5) return; e.stopPropagation(); p.onSelect(id); };
  const lut = useMemo(() => grade(), []); useEffect(() => () => lut.dispose(), [lut]);
  const rays = q.effects && p.sun.altitude > 0.5 && p.sun.altitude < 16 && p.view !== 'aerial';

  return (
    <>
      <CameraControls ref={controls} makeDefault azimuthRotateSpeed={0.7} polarRotateSpeed={0.7} dollySpeed={0.7} truckSpeed={1.2} />
      <primitive object={sunMesh} dispose={null} />
      {p.spec.homes.map((h) => <mesh key={h.id} position={[h.x, h.built ? villaHeight(h.floors) / 2 : 0.4, -h.y]} onClick={pick(h.id)}><boxGeometry args={[14, h.built ? villaHeight(h.floors) : 0.8, 18]} /><meshBasicMaterial visible={false} /></mesh>)}
      {p.spec.towers.map((t) => { const [x, y] = centreOf(t.blocks.flat()); return <mesh key={t.id} position={[x, t.height / 2, -y]} onClick={pick(t.id)}><boxGeometry args={[20, t.height, 20]} /><meshBasicMaterial visible={false} /></mesh>; })}
      {outline && !p.still ? <Line points={outline} color="#f4024c" lineWidth={2.5} /> : null}
      {q.effects && world ? (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={p.spec.towers.length ? 5 : 1.8} intensity={2.6} distanceFalloff={1} quality={p.quality === 'high' ? 'medium' : 'performance'} halfRes={p.quality !== 'high'} />
          {rays ? <GodRays sun={sunMesh} samples={48} density={0.95} decay={0.93} weight={0.22} exposure={0.22} clampMax={0.75} /> : <></>}
          {p.view === 'garden' ? <DepthOfField target={viewpoint(p.spec, p.view, p.selected).at} worldFocusRange={45} bokehScale={1.2} height={480} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={1.6} luminanceSmoothing={0.35} intensity={0.55} />
          <ToneMapping mode={ToneMappingMode.AGX} />
          <LUT lut={lut} />
          <Vignette offset={0.32} darkness={0.34} />
          <SMAA />
        </EffectComposer>
      ) : null}
    </>
  );
}

/** Colour grade as a 3D table: a little contrast, warmer highlights, slightly cooler shadows. */
function grade() {
  const N = 24, d = new Uint8Array(N * N * N * 4); let i = 0; const s = (x: number) => x + (x * x * (3 - 2 * x) - x) * 0.38;
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    let [x, y, z] = [r, g, b].map((v) => s(v / (N - 1))) as [number, number, number]; const l = 0.3 * x + 0.59 * y + 0.11 * z; [x, y, z] = [x, y, z].map((v) => l + (v - l) * 1.05) as [number, number, number];
    x += 0.022 * l - 0.004; y += 0.006 * l; z += 0.012 * (1 - l) - 0.02 * l; for (const v of [x, y, z, 1]) d[i++] = Math.max(0, Math.min(255, Math.round(v * 255)));
  }
  const t = new LookupTexture(d as never, N); t.type = THREE.UnsignedByteType; t.needsUpdate = true; return t;
}

export default function SceneCanvas(p: Props) {
  const q = QUALITY[p.quality], [dpr] = useState(() => (typeof window === 'undefined' ? 1 : window.devicePixelRatio));
  return (
    <Canvas shadows="percentage" frameloop={p.still ? 'demand' : p.paused ? 'never' : 'always'} dpr={Math.min(dpr, q.dpr)} camera={{ fov: 42, near: 0.35, far: 2400, position: [60, 50, 80] }}
      gl={{ antialias: !q.effects, powerPreference: 'high-performance', preserveDrawingBuffer: true, toneMapping: q.effects ? THREE.NoToneMapping : THREE.AgXToneMapping }}
      onCreated={({ gl }) => { gl.info.autoReset = false; gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); p.onLost(); }, { once: true }); }}
      aria-label={`3D view of ${p.spec.title}`} role="img">
      <Stage {...p} />
    </Canvas>
  );
}
