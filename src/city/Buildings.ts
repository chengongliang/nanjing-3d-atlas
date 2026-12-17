import * as THREE from 'three';
import earcut from 'earcut';
import { U } from '../core/uniforms';
import type { Terrain } from './Terrain';

/** MeshStandardMaterial with procedural facades, flat-shaded normals and night-time window lights. */
export function createBuildingMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.86, metalness: 0.02, flatShading: true, side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = U.night;
    shader.uniforms.uDusk = U.dusk;
    shader.uniforms.uTime = U.time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
attribute float aSeed;
attribute float aStyle;
varying vec3 vWPos;
varying float vSeed;
varying float vStyle;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vSeed = aSeed;
vStyle = aStyle;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec3 vWPos;
varying float vSeed;
varying float vStyle;
uniform float uNight;
uniform float uDusk;
uniform float uTime;
float njHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  vec3 njNW = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
  float njRoof = smoothstep(0.45, 0.85, abs(njNW.y));
  vec2 njTang = normalize(vec2(-njNW.z, njNW.x) + vec2(1e-5));
  float njU = dot(vWPos.xz, njTang);
  float njV = vWPos.y;
  float njGlass = smoothstep(0.5, 1.5, vStyle);
  float njHouse = smoothstep(1.5, 2.5, vStyle);
  float njColW = mix(mix(2.7, 2.0, njGlass), 2.2, njHouse);
  float njFloorH = mix(mix(3.25, 3.6, njGlass), 2.9, njHouse);
  float njSeed = floor(vSeed * 251.0);
  vec2 njCell = vec2(njU / njColW + njSeed * 0.173, njV / njFloorH);
  vec2 njId = floor(njCell);
  vec2 njF = fract(njCell);
  float mx = mix(0.17, 0.105, njGlass);
  float my = mix(0.24, 0.15, njGlass);
  float njWin = smoothstep(mx, mx + 0.055, njF.x) * (1.0 - smoothstep(0.94 - mx, 0.995 - mx, njF.x))
              * smoothstep(my, my + 0.05, njF.y) * (1.0 - smoothstep(0.93 - my, 0.985 - my, njF.y));
  njWin *= 1.0 - njRoof;
  njWin *= smoothstep(1.2, 2.2, njV);
  float njRnd = njHash(njId + vec2(njSeed * 0.37, njSeed * 0.11));
  // Only roughly a quarter of windows are lit at night; the rest stay dark glass.
  float njLit = step(0.79, njRnd);
  float njWarmth = njHash(njId * 1.73 + 5.1);
  vec3 njLightCol = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.48), njWarmth);
  njLightCol = mix(njLightCol, vec3(0.62, 0.78, 1.0), njGlass * step(0.76, njWarmth) * 0.7);
  float njFlicker = 0.88 + 0.12 * sin(uTime * 0.55 + njSeed * 2.1 + njRnd * 20.0);
  float njNightWindow = smoothstep(0.12, 0.55, uNight + (njRnd - 0.5) * 0.22) * njWin * njLit * njFlicker;

  vec3 njGlassCol = mix(vec3(0.055, 0.085, 0.12), diffuseColor.rgb * 0.35, 0.35);
  diffuseColor.rgb = mix(diffuseColor.rgb, njGlassCol, njWin * mix(0.62, 0.86, njGlass));
  vec3 njRoofCol = mix(diffuseColor.rgb, vec3(0.55, 0.53, 0.49), 0.42) * 1.06;
  njRoofCol += vec3(0.04) * njHash(floor(vWPos.xz * 0.08));
  diffuseColor.rgb = mix(diffuseColor.rgb, njRoofCol, njRoof);
  diffuseColor.rgb *= mix(0.86, 1.0, smoothstep(0.0, 14.0, njV));

  gWin = njWin; gRoof = njRoof; gGlass = njGlass; gLightCol = njLightCol; gNightWindow = njNightWindow;
}`)
      .replace('void main() {', /* glsl */ `float gWin = 0.0; float gRoof = 0.0; float gGlass = 0.0; vec3 gLightCol = vec3(1.0); float gNightWindow = 0.0;
void main() {`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, mix(0.32, 0.18, gGlass), gWin * (0.55 + 0.45 * gGlass));
roughnessFactor = mix(roughnessFactor, 0.94, gRoof);`)
      .replace('#include <metalnessmap_fragment>', /* glsl */ `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.55, gWin * gGlass);
metalnessFactor = mix(metalnessFactor, 0.02, gRoof);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
  totalEmissiveRadiance += gLightCol * gNightWindow * (0.3 + 0.55 * gGlass);
totalEmissiveRadiance += gLightCol * gWin * uDusk * 0.10;`);
  };
  mat.customProgramCacheKey = () => 'nj-building-v1';
  return mat;
}

interface ChunkBuilder {
  positions: number[]; colors: number[]; seeds: number[]; styles: number[]; indices: number[];
  count: number;
}

const ringArea = (ring: [number, number][]) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
};

export interface BuildingLayerStats { buildings: number; chunks: number; vertices: number; triangles: number; }

/**
 * Parses buildings.bin and creates one merged mesh per spatial chunk.
 * Walls are extruded from minHeight to height, and roofs are triangulated with earcut.
 */
export async function buildBuildingLayer(
  buffer: ArrayBuffer,
  terrain: Terrain,
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  onProgress?: (fraction: number) => void | Promise<void>,
): Promise<{ group: THREE.Group; stats: BuildingLayerStats }> {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'NJB1') throw new Error('Invalid buildings.bin');
  const count = dv.getUint32(8, true);
  const COLS = 8, ROWS = 7;
  const cellW = (worldBounds.maxX - worldBounds.minX) / COLS;
  const cellD = (worldBounds.maxZ - worldBounds.minZ) / ROWS;
  const builders: ChunkBuilder[] = Array.from({ length: COLS * ROWS }, () => ({ positions: [], colors: [], seeds: [], styles: [], indices: [], count: 0 }));
  const material = createBuildingMaterial();
  let off = 40;
  let totalVerts = 0, totalTris = 0;

  for (let bi = 0; bi < count; bi++) {
    const h = dv.getFloat32(off, true), mh = dv.getFloat32(off + 4, true);
    const color = dv.getUint32(off + 8, true), seed = dv.getUint32(off + 12, true);
    const flags = dv.getUint8(off + 16), ringCount = dv.getUint8(off + 17);
    off += 20;
    const rings: [number, number][][] = [];
    for (let r = 0; r < ringCount; r++) {
      const n = dv.getUint32(off, true); off += 8;
      const ring: [number, number][] = new Array(n);
      for (let k = 0; k < n; k++) { ring[k] = [dv.getFloat32(off, true), dv.getFloat32(off + 4, true)]; off += 8; }
      rings.push(ring);
    }
    if (!rings.length) continue;
    const outer = rings[0];
    let cx = 0, cz = 0;
    for (const p of outer) { cx += p[0]; cz += p[1]; }
    cx /= outer.length; cz /= outer.length;
    const ci = Math.max(0, Math.min(COLS - 1, Math.floor((cx - worldBounds.minX) / cellW)));
    const rr = Math.max(0, Math.min(ROWS - 1, Math.floor((cz - worldBounds.minZ) / cellD)));
    const builder = builders[rr * COLS + ci];
    const baseY = terrain.heightAt(cx, cz) + 0.02;
    const y0 = baseY + mh, y1 = baseY + h;
    if (y1 - y0 < 0.5) continue;
    const cr = (color >> 16) & 255, cg = (color >> 8) & 255, cb = color & 255;
    const style = h >= 64 ? 1 : h <= 9 ? 2 : 0;
    const seedN = ((seed % 10007) / 10007);
    const infill = (flags & 1) !== 0;

    for (let r = 0; r < ringCount; r++) {
      let ring = rings[r];
      const area = ringArea(ring);
      // outer rings CCW, holes CW (in x/z plane)
      const wantPositive = r === 0;
      if ((area > 0) !== wantPositive) ring = ring.slice().reverse();
      const n = ring.length;
      if (n < 3) continue;
      const vBase = builder.positions.length / 3;
      for (let i = 0; i < n; i++) {
        const [x, z] = ring[i];
        builder.positions.push(x, y0, z, x, y1, z);
        builder.colors.push(cr, cg, cb, cr, cg, cb);
        builder.seeds.push(seedN, seedN);
        builder.styles.push(style, style);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const bi0 = vBase + i * 2, bj0 = vBase + j * 2, bi1 = bi0 + 1, bj1 = bj0 + 1;
        builder.indices.push(bi0, bj0, bj1, bi0, bj1, bi1);
      }
    }
    // Roof
    const coords: number[] = []; const holes: number[] = [];
    for (let r = 0; r < ringCount; r++) {
      const ring = rings[r];
      if (r > 0) holes.push(coords.length / 2);
      for (const [x, z] of ring) coords.push(x, z);
    }
    const tris = earcut(coords, holes, 2);
    if (tris.length) {
      const map = new Map<number, number>();
      const vBase = builder.positions.length / 3;
      let next = 0;
      // earcut returns triangles CCW in the x/z plane; reverse them so the roof faces upward.
      for (let t = 0; t < tris.length; t++) {
        const li = tris[t];
        let gi = map.get(li);
        if (gi === undefined) {
          gi = next++;
          map.set(li, gi);
          const x = coords[li * 2], z = coords[li * 2 + 1];
          builder.positions.push(x, y1, z);
          builder.colors.push(cr, cg, cb);
          builder.seeds.push(seedN);
          builder.styles.push(style);
        }
        builder.indices.push(vBase + gi);
      }
      // Reverse the last triangle (three indices) added above.
      const len = builder.indices.length;
      const a = builder.indices[len - 3];
      builder.indices[len - 3] = builder.indices[len - 1];
      builder.indices[len - 1] = a;
    }
    builder.count++;
    if ((bi & 2047) === 2047) {
      onProgress?.((bi + 1) / count);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const group = new THREE.Group();
  group.name = 'buildings';
  let meshCount = 0;
  for (const b of builders) {
    if (!b.indices.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.positions, 3));
    geo.setAttribute('color', new THREE.Uint8BufferAttribute(new Uint8Array(b.colors), 3, true));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(b.seeds, 1));
    geo.setAttribute('aStyle', new THREE.Float32BufferAttribute(b.styles, 1));
    geo.setIndex(new THREE.Uint32BufferAttribute(new Uint32Array(b.indices), 1));
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = `buildings-chunk-${meshCount}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    meshCount++;
    totalVerts += b.positions.length / 3;
    totalTris += b.indices.length / 3;
  }
  onProgress?.(1);
  return { group, stats: { buildings: count, chunks: meshCount, vertices: totalVerts, triangles: totalTris } };
}
