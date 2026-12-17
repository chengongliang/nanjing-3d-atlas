import * as THREE from 'three';
import earcut from 'earcut';
import type { NatureData } from '../types';
import type { Terrain } from './Terrain';

const KIND_COLORS: string[] = [
  '#3d5b43', // 0 wood
  '#5f7d55', // 1 grass
  '#7b8356', // 2 farmland
  '#58756d', // 3 wetland
  '#b2a383', // 4 sand
  '#85857b', // 5 rock
  '#667652', // 6 scrub
  '#4b7052', // 7 park
  '#5d8a57', // 8 pitch
  '#6c8663', // 9 stadium
  '#5e6f58', // 10 cemetery
];
const KIND_Y: number[] = [0.09, 0.1, 0.1, 0.12, 0.13, 0.11, 0.1, 0.14, 0.16, 0.16, 0.12];

export interface NatureLayerResult { group: THREE.Group; polygonsIncluded: number; polygonsSkippedHills: number; }

/** Flat-shaded park/forest/lawn overlays. Parcels that sit on hills are skipped because terrain shading covers them. */
export function buildNatureLayer(data: NatureData, terrain: Terrain): NatureLayerResult {
  const group = new THREE.Group();
  group.name = 'nature';
  const positions: number[] = []; const colors: number[] = []; const indices: number[] = [];
  const colorCache = KIND_COLORS.map((c) => new THREE.Color(c));
  let included = 0, skipped = 0;
  const hash = (x: number, z: number, k: number) => {
    const s = Math.sin(x * 0.013 + z * 0.021 + k * 7.7) * 43758.5453;
    return s - Math.floor(s);
  };
  for (const [k, outer, holes] of data.polys) {
    if (outer.length < 6) continue;
    // Skip parcels on hills (terrain mesh already carries forest colours).
    let maxH = 0;
    const step = Math.max(2, Math.floor(outer.length / 2 / 8) * 2);
    for (let i = 0; i < outer.length && i < step * 8; i += step) maxH = Math.max(maxH, terrain.heightAt(outer[i], outer[i + 1]));
    if (maxH > 3.2) { skipped++; continue; }
    const coords = outer.slice(); const holeIdx: number[] = [];
    for (const h of holes) { holeIdx.push(coords.length / 2); for (let i = 0; i < h.length; i++) coords.push(h[i]); }
    const tris = earcut(coords, holeIdx, 2);
    if (!tris.length) continue;
    const y = (KIND_Y[k] ?? 0.1) + (hash(coords[0], coords[1], k) - 0.5) * 0.006;
    const base = positions.length / 3;
    const col = colorCache[k] ?? colorCache[1];
    // per-parcel variation
    const varAmt = 0.84 + hash(coords[0] * 0.7, coords[1] * 0.7, k + 3) * 0.28;
    const r = col.r * varAmt, g = col.g * varAmt, b = col.b * varAmt;
    for (let i = 0; i < coords.length; i += 2) {
      positions.push(coords[i], y + terrain.heightAt(coords[i], coords[i + 1]) * 0.0, coords[i + 1]);
      colors.push(r, g, b);
    }
    // Reverse earcut winding so triangles face upward (normals are all +Y).
    for (let ti = 0; ti < tris.length; ti += 3) {
      indices.push(base + tris[ti], base + tris[ti + 2], base + tris[ti + 1]);
    }
    included++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  // Normals all point up; the overlays are flat.
  const normals = new Float32Array(positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'nature-parcels';
  mesh.receiveShadow = true;
  mesh.renderOrder = 0;
  group.add(mesh);
  return { group, polygonsIncluded: included, polygonsSkippedHills: skipped };
}
