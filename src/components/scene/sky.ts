import * as THREE from 'three';
import { skyFragment } from './shaders';
import type { Sun } from '@/lib/scene/sun';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Colour and strength of the light for a sun height in degrees. */
export function lightFor(altitude: number) {
  const up = step(-0.8, 10, altitude), high = step(2, 32, altitude), day = step(-7, 7, altitude), dusk = step(-12, -1, altitude) * (1 - step(3, 14, altitude));
  return {
    sun: new THREE.Color(1, mix(0.46, 0.95, high), mix(0.2, 0.86, high)), sunPower: up * mix(2.3, 4.6, high),
    night: 1 - day, day,
    fog: new THREE.Color(mix(0.018, mix(0.6, 0.62, high), day) + dusk * 0.12, mix(0.019, mix(0.5, 0.69, high), day) + dusk * 0.03, mix(0.028, mix(0.45, 0.78, high), day)),
    exposure: mix(1.55, mix(1.5, 1.12, high), day), env: mix(1.5, mix(1.05, 0.95, high), day),
  };
}

/** Bakes the sky once per sun position and derives the environment light from it. */
export class SkyBaker {
  readonly target: THREE.WebGLRenderTarget;
  private env: THREE.WebGLRenderTarget | null = null;
  private pmrem: THREE.PMREMGenerator; private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  constructor(private gl: THREE.WebGLRenderer, width = 1024) {
    this.target = new THREE.WebGLRenderTarget(width, width / 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.target.texture.mapping = THREE.EquirectangularReflectionMapping; this.target.texture.colorSpace = THREE.LinearSRGBColorSpace; this.target.texture.wrapS = THREE.RepeatWrapping;
    this.pmrem = new THREE.PMREMGenerator(gl);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { uSun: { value: new THREE.Vector3() }, uClouds: { value: 1 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: skyFragment }));
    this.scene.add(this.quad);
  }
  bake(sun: Sun): THREE.Texture {
    this.quad.material.uniforms.uSun!.value.set(...sun.dir);
    const before = this.gl.getRenderTarget(); this.gl.setRenderTarget(this.target); this.gl.render(this.scene, this.cam); this.gl.setRenderTarget(before);
    const next = this.pmrem.fromEquirectangular(this.target.texture); this.env?.dispose(); this.env = next; return next.texture;
  }
  dispose() { this.target.dispose(); this.env?.dispose(); this.pmrem.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
