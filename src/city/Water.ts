import * as THREE from 'three';
import earcut from 'earcut';
import { U } from '../core/uniforms';
import type { WaterData } from '../types';
import type { Terrain } from './Terrain';

const WATER_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vWPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}
`;

const WATER_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
precision highp float;
varying vec3 vWPos;
uniform float uTime;
uniform float uNight;
uniform float uDusk;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uHorizonColor;
uniform vec3 uHazeColor;
uniform float uHazeDensity;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm2(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise2(p); p = p * 2.07 + vec2(13.1, 7.7); a *= 0.5; }
  return v;
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vWPos.xz;
  float t = uTime;
  vec3 viewDir = normalize(cameraPosition - vWPos);
  // Layered analytic ripples -> perturbed normal
  float a1 = sin(p.x * 0.028 + p.y * 0.013 + t * 0.55);
  float a2 = sin(p.x * 0.081 - p.y * 0.061 - t * 0.9 + 1.7);
  float a3 = sin(p.x * 0.17 + p.y * 0.11 + t * 1.5);
  vec2 grad = vec2(0.042 * a1 + 0.022 * a2 + 0.007 * a3, 0.03 * a1 - 0.028 * a2 + 0.009 * a3);
  // fine chop
  vec2 q = p * 0.22 + vec2(t * 0.25, -t * 0.18);
  grad += (vec2(noise2(q), noise2(q + 17.3)) - 0.5) * 0.045;
  vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));

  float rippleMix = fbm2(p * 0.012 + vec2(t * 0.025, t * 0.012));
  vec3 deep = mix(vec3(0.028, 0.085, 0.125), vec3(0.010, 0.020, 0.040), uNight);
  vec3 shallow = mix(vec3(0.085, 0.22, 0.25), vec3(0.028, 0.052, 0.085), uNight);
  vec3 water = mix(deep, shallow, smoothstep(0.28, 0.78, rippleMix));

  float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.5);
  vec3 R = reflect(-viewDir, n);
  vec3 skyRefl = mix(uHorizonColor, uSkyColor, clamp(R.y * 1.15 + 0.08, 0.0, 1.0));
  water = mix(water, skyRefl, clamp(0.08 + fres * 0.88, 0.0, 0.96));

  vec3 L = normalize(uSunDir);
  float sdot = max(dot(R, L), 0.0);
  float sunSpec = pow(sdot, 220.0) * 2.2 + pow(sdot, 28.0) * 0.22;
  water += uSunColor * sunSpec * (1.0 - uNight * 0.88) * (1.0 + uDusk * 1.2);

  vec3 M = normalize(uMoonDir);
  float mdot = max(dot(R, M), 0.0);
  water += vec3(0.72, 0.82, 1.0) * pow(mdot, 180.0) * 1.5 * uNight;

  // City-light shimmer at night
  float glint = smoothstep(0.76, 0.94, fbm2(p * 0.055 + vec2(t * 0.05, -t * 0.035)));
  water += vec3(1.0, 0.58, 0.28) * glint * 0.14 * uNight;

  float dist = length(cameraPosition - vWPos);
  float fogF = 1.0 - exp(-uHazeDensity * uHazeDensity * dist * dist);
  water = mix(water, uHazeColor, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(water, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: U.time, uNight: U.night, uDusk: U.dusk, uSunDir: U.sunDir, uMoonDir: U.moonDir,
      uSunColor: U.sunColor, uSkyColor: U.skyColor, uHorizonColor: U.horizonColor,
      uHazeColor: U.hazeColor, uHazeDensity: U.hazeDensity,
    },
  });
}

export interface WaterLayerResult { group: THREE.Group; waterPolygons: number; triangleCount: number; }

export function buildWaterLayer(data: WaterData, terrain?: Terrain): WaterLayerResult {
  const group = new THREE.Group();
  group.name = 'water';
  const positions: number[] = []; const indices: number[] = [];
  let vbase = 0; let triCount = 0;
  const yByClass = [0.17, 0.18, 0.2, 0.19, 0.2];

  for (const [k, outer, holes] of data.polys) {
    const n = outer.length / 2;
    if (n < 3) continue;
    const holeIdx: number[] = [];
    const coords: number[] = outer.slice();
    for (const h of holes) { holeIdx.push(coords.length / 2); for (let i = 0; i < h.length; i++) coords.push(h[i]); }
    const tris = earcut(coords, holeIdx, 2);
    if (!tris.length) continue;
    // Follow the local ground level so narrow urban rivers are not buried under
    // the DEM (which carries a few metres of urban terrain bias). Lakes and the
    // Yangtze sit near zero and keep the nominal water level.
    let y = yByClass[k] ?? 0.18;
    if (terrain) {
      let cx = 0, cz = 0; const count = outer.length / 2;
      for (let i = 0; i < outer.length; i += 2) { cx += outer[i]; cz += outer[i + 1]; }
      cx /= count; cz /= count;
      y = Math.max(y, terrain.heightAt(cx, cz) + 0.28);
    }
    const base = positions.length / 3;
    for (let i = 0; i < coords.length; i += 2) positions.push(coords[i], y, coords[i + 1]);
    for (let ti = 0; ti < tris.length; ti += 3) indices.push(base + tris[ti], base + tris[ti + 2], base + tris[ti + 1]);
    triCount += tris.length / 3;
  }
  // Waterway lines as ribbons
  const widthByClass = [13, 7.5, 4.2, 2.6, 2.2];
  for (const [k, flat] of data.lines) {
    const n = flat.length / 2;
    if (n < 2) continue;
    const half = (widthByClass[k] ?? 3) / 2;
    const base = positions.length / 3;
    let y = 0.22 + k * 0.004;
    if (terrain) {
      let cx = 0, cz = 0; const count = flat.length / 2;
      for (let i = 0; i < flat.length; i += 2) { cx += flat[i]; cz += flat[i + 1]; }
      cx /= count; cz /= count;
      y = Math.max(y, terrain.heightAt(cx, cz) + 0.22);
    }
    let v = 0;
    for (let i = 0; i < n; i++) {
      const x = flat[i * 2], z = flat[i * 2 + 1];
      if (i > 0) v += Math.hypot(x - flat[(i - 1) * 2], z - flat[(i - 1) * 2 + 1]);
      let nx = 0, nz = 0;
      if (i > 0) { const dx = x - flat[(i - 1) * 2], dz = z - flat[(i - 1) * 2 + 1]; const l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; }
      if (i < n - 1) { const dx = flat[(i + 1) * 2] - x, dz = flat[(i + 1) * 2 + 1] - z; const l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; }
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const w = half * Math.min(2.0, 1 / Math.max(0.5, 0.85 + (i > 0 && i < n - 1 ? 0.15 : 0)));
      positions.push(x + nx * w, y, z + nz * w, x - nx * w, y, z - nz * w);
      if (i < n - 1) indices.push(base + i * 2, base + (i + 1) * 2 + 1, base + i * 2 + 1, base + i * 2, base + (i + 1) * 2, base + (i + 1) * 2 + 1);
    }
    if (v === 0) { /* noop */ }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const mat = createWaterMaterial();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'water-surface';
  mesh.frustumCulled = true;
  mesh.renderOrder = 1;
  group.add(mesh);
  return { group, waterPolygons: data.polys.length, triangleCount: triCount };
}
