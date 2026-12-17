import * as THREE from 'three';
import { U } from '../core/uniforms';

export interface CurtainWallOpts {
  color: string;
  roughness?: number;
  metalness?: number;
  floorH?: number;
  colW?: number;
  centerX: number;
  centerZ: number;
  circumference?: number;
  nightColor?: string;
  nightStrength?: number;
  litFraction?: number;
  mullionColor?: string;
  tintDark?: string;
  emissiveBase?: string;
  emissiveBaseIntensity?: number;
}

/**
 * Glass curtain-wall material: procedural floor/mullion grid in world space, PBR reflections,
 * and random office lights at night. Works for any shape of tower (world-space cylindrical mapping).
 */
export function createCurtainWallMaterial(opts: CurtainWallOpts): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color, roughness: opts.roughness ?? 0.2, metalness: opts.metalness ?? 0.55,
    emissive: opts.emissiveBase ?? '#000000', emissiveIntensity: opts.emissiveBaseIntensity ?? 0,
    envMapIntensity: 0.7, side: THREE.DoubleSide,
  });
  const local = {
    uCenter: { value: new THREE.Vector2(opts.centerX, opts.centerZ) },
    uCirc: { value: opts.circumference ?? 150 },
    uFloorH: { value: opts.floorH ?? 3.6 },
    uColW: { value: opts.colW ?? 2.1 },
    uNightColor: { value: new THREE.Color(opts.nightColor ?? '#ffd79a') },
    uNightStrength: { value: opts.nightStrength ?? 2.4 },
    uLitFraction: { value: opts.litFraction ?? 0.42 },
    uMullionColor: { value: new THREE.Color(opts.mullionColor ?? '#565b63') },
    uTintDark: { value: new THREE.Color(opts.tintDark ?? '#10202e') },
  };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = U.night;
    shader.uniforms.uDusk = U.dusk;
    shader.uniforms.uCenter = local.uCenter;
    shader.uniforms.uCirc = local.uCirc;
    shader.uniforms.uFloorH = local.uFloorH;
    shader.uniforms.uColW = local.uColW;
    shader.uniforms.uNightColor = local.uNightColor;
    shader.uniforms.uNightStrength = local.uNightStrength;
    shader.uniforms.uLitFraction = local.uLitFraction;
    shader.uniforms.uMullionColor = local.uMullionColor;
    shader.uniforms.uTintDark = local.uTintDark;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vCWWPos;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
vCWWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vCWWPos;
uniform float uNight;
uniform float uDusk;
uniform vec2 uCenter;
uniform float uCirc;
uniform float uFloorH;
uniform float uColW;
uniform vec3 uNightColor;
uniform float uNightStrength;
uniform float uLitFraction;
uniform vec3 uMullionColor;
uniform vec3 uTintDark;
float njCWHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec2 rel = vCWWPos.xz - uCenter;
  float ang = atan(rel.x, rel.y);
  float u = ang * (uCirc / 6.2831853);
  float v = vCWWPos.y;
  vec2 cell = vec2(u / uColW, v / uFloorH);
  vec2 id = floor(cell);
  vec2 f = fract(cell);
  float fx = min(f.x, 1.0 - f.x);
  float fy = min(f.y, 1.0 - f.y);
  float mull = max(smoothstep(0.065, 0.0, fx), smoothstep(0.11, 0.0, fy));
  float win = smoothstep(0.055, 0.105, fx) * smoothstep(0.09, 0.15, fy);
  float slab = smoothstep(0.06, 0.0, fy);
  vec2 hid = floor(mod(id, vec2(97.0, 211.0)));
  float rnd = njCWHash(hid);
  float rnd2 = njCWHash(hid + 13.7);
  vec3 floorGlass = mix(uTintDark, diffuseColor.rgb, 0.72 + 0.28 * njCWHash(hid + 5.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, floorGlass, (1.0 - mull) * 0.72);
  diffuseColor.rgb = mix(diffuseColor.rgb, uMullionColor, mull * 0.62);
  gCWWin = (1.0 - mull) * (1.0 - slab) * 0.95;
  gCWSlab = slab;
  gCWLit = step(1.0 - uLitFraction * 0.72, rnd) * (0.55 + 0.45 * rnd2);
  vec3 cwLight = mix(uNightColor, vec3(0.62, 0.78, 1.0), step(0.72, rnd2) * 0.65);
  gCWLight = cwLight;
}`)
      .replace('void main() {', /* glsl */ `float gCWWin = 0.0; float gCWSlab = 0.0; float gCWLit = 0.0; vec3 gCWLight = vec3(1.0);
void main() {`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.62, gCWSlab * 0.8);
roughnessFactor = mix(roughnessFactor, 0.14, gCWWin * 0.65);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
float cwNight = smoothstep(0.08, 0.5, uNight);
totalEmissiveRadiance += gCWLight * gCWLit * gCWWin * cwNight * uNightStrength * 0.5;
totalEmissiveRadiance += diffuseColor.rgb * uDusk * 0.18 * (1.0 - cwNight);`);
  };
  mat.customProgramCacheKey = () => 'nj-curtain-wall-v1';
  return mat;
}

/** Lobed / tapered tower generator (rounded triangular plan). Polar radius depends on height and angle. */
export function createLobedTowerGeometry(opts: {
  radiusBottom: number; radiusTop: number; height: number; lobes?: number; bulge?: number; levels?: number; segments?: number; power?: number;
  profile?: (t: number) => number; twist?: number;
}): THREE.BufferGeometry {
  const { radiusBottom, radiusTop, height, lobes = 3, bulge = 0.14, levels = 30, segments = 96, twist = 0 } = opts;
  const pos: number[] = []; const idx: number[] = [];
  for (let j = 0; j <= levels; j++) {
    const t = j / levels;
    const prof = opts.profile ? opts.profile(t) : (1 - Math.pow(t, 1.25));
    const R = radiusTop + (radiusBottom - radiusTop) * prof;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2 + twist * t;
      const r = R * (1 + bulge * Math.cos(lobes * a));
      pos.push(Math.sin(a) * r, t * height, Math.cos(a) * r);
    }
  }
  for (let j = 0; j < levels; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, b = a + 1, c = a + segments + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}
