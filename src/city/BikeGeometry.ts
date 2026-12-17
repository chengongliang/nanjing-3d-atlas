import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function bikeColored(geo: THREE.BufferGeometry, color: string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const count = g.attributes.position.count;
  const values = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) { values[i * 3] = c.r; values[i * 3 + 1] = c.g; values[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  g.deleteAttribute('uv');
  return g;
}

export function bikeBoxPart(w: number, h: number, d: number, x: number, y: number, z: number, color: string) {
  return bikeColored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}

/**
 * Low-poly shared bicycle, split into a tintable frame and dark mechanical
 * parts (wheels, saddle, pedals). Geometry origin sits on the ground and the
 * bike rolls along local +Z.
 */
export function createBikeGeometry() {
  const frame = mergeGeometries([
    bikeBoxPart(0.055, 0.065, 0.82, 0, 0.78, 0, '#ffffff'),
    bikeBoxPart(0.06, 0.56, 0.06, 0, 0.58, -0.29, '#ffffff'),
    bikeBoxPart(0.06, 0.62, 0.06, 0, 0.6, 0.52, '#ffffff'),
    bikeBoxPart(0.06, 0.06, 0.5, 0, 0.38, -0.15, '#ffffff'),
    bikeBoxPart(0.055, 0.38, 0.055, 0, 0.55, -0.5, '#ffffff'),
    bikeBoxPart(0.56, 0.05, 0.05, 0, 0.98, 0.5, '#ffffff'),
    bikeBoxPart(0.05, 0.22, 0.05, 0, 0.88, 0.5, '#ffffff'),
    bikeBoxPart(0.05, 0.25, 0.05, 0, 0.85, -0.32, '#ffffff'),
    bikeBoxPart(0.34, 0.22, 0.26, 0, 0.86, 0.68, '#ffffff'),
  ], false)!;
  const wheel = (z: number) => {
    const g = new THREE.TorusGeometry(0.33, 0.045, 4, 8);
    g.rotateY(Math.PI / 2);
    g.translate(0, 0.33, z);
    return bikeColored(g, '#191c1f');
  };
  const parts = mergeGeometries([
    wheel(0.62), wheel(-0.62),
    bikeBoxPart(0.22, 0.08, 0.3, 0, 0.96, -0.33, '#1b1b1b'),
    bikeBoxPart(0.28, 0.05, 0.08, 0, 0.38, 0, '#1b1b1b'),
  ], false)!;
  return { frame, parts };
}
