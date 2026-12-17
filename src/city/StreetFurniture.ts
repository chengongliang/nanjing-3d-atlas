import * as THREE from 'three';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';

export interface StreetFurnitureResult {
  group: THREE.Group;
  treesGroup: THREE.Group;
  lampsGroup: THREE.Group;
  treeCount: number;
  lampCount: number;
  update(night: number): void;
}

interface Anchor { x: number; z: number; }
interface Options {
  hotspotRadius?: number;
  innerRadius?: number;
  treeSpacing?: number;
  lampSpacing?: number;
  minorInner?: number;
  maxTrees?: number;
  maxLamps?: number;
  classes?: number[];
}

const TREE_PALETTE = ['#819b5c', '#769252', '#8ea566', '#9bab6d', '#6d8b4f', '#94a561', '#a5ae72'];
const TREE_CLASSES = new Set([1, 2, 3, 4]); // trunk, primary, secondary and tertiary streets

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

class PointGrid {
  private cells = new Map<string, [number, number][]>();
  constructor(private readonly cell: number, private readonly minDist: number) {}
  private key(ix: number, iz: number) { return `${ix},${iz}`; }
  free(x: number, z: number) {
    const ix = Math.floor(x / this.cell), iz = Math.floor(z / this.cell);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const list = this.cells.get(this.key(ix + dx, iz + dz));
      if (!list) continue;
      for (const [px, pz] of list) if (Math.hypot(x - px, z - pz) < this.minDist) return false;
    }
    return true;
  }
  add(x: number, z: number) {
    const key = this.key(Math.floor(x / this.cell), Math.floor(z / this.cell));
    const list = this.cells.get(key);
    if (list) list.push([x, z]); else this.cells.set(key, [[x, z]]);
  }
}

/** Walk a polyline with a stable spacing across vertices rather than resetting per segment. */
function walkPolyline(pts: [number, number][], spacing: number, phase: number, cb: (x: number, z: number, tx: number, tz: number) => void) {
  let carry = phase;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    let d = carry;
    while (d < len) {
      const t = d / len;
      cb(ax + dx * t, az + dz * t, dx / len, dz / len);
      d += spacing;
    }
    carry = d - len;
  }
}

/**
 * Instanced street trees and street lamps along trunk / primary / secondary
 * roads in the neighbourhood of the hand-built landmarks. Keeping the detail
 * as four instanced draw calls lets the rest of the city stay light while the
 * streets stop looking like empty ribbons.
 */
export function buildStreetFurniture(roads: RoadData, terrain: Terrain, anchors: Anchor[], opts: Options = {}): StreetFurnitureResult {
  const radius = opts.hotspotRadius ?? 600;
  const inner = opts.innerRadius ?? 68;
  const treeSpacing = opts.treeSpacing ?? 42;
  const lampSpacing = opts.lampSpacing ?? 96;
  const minorInner = opts.minorInner ?? 230;
  const maxTrees = opts.maxTrees ?? 3500;
  const maxLamps = opts.maxLamps ?? 1500;
  const classes = new Set(opts.classes ?? [...TREE_CLASSES]);
  const rnd = rng(20261216);
  const treeGrid = new PointGrid(8, 4.6);
  const lampGrid = new PointGrid(8, 5.0);
  const trees: { x: number; z: number; y: number; trunkH: number; crown: number; color: THREE.Color; lean: number }[] = [];
  const lamps: { x: number; z: number; y: number; height: number }[] = [];

  const nearestAnchor = (x: number, z: number) => {
    let d2 = Infinity;
    for (const a of anchors) {
      const dx = x - a.x, dz = z - a.z, dd = dx * dx + dz * dz;
      if (dd < d2) d2 = dd;
    }
    return Math.sqrt(d2);
  };

  for (const [cls, bridgeFlag, flat] of roads.items) {
    if (bridgeFlag === 1 || !classes.has(cls)) continue;
    const width = roads.widths[cls] ?? 6;
    const half = width / 2;
    // Tertiary streets only join in beyond the immediate landmark grounds, so
    // their trees never grow through the hand-built courtyards and shop rows.
    const innerForClass = cls === 4 ? minorInner : inner;
    const pts: [number, number][] = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
    if (pts.length < 2) continue;

    // Trees: alternate sides so every ~40 m of street gets one tree and both
    // pavements are eventually planted even on long avenues.
    let treeSide = rnd() < 0.5 ? -1 : 1;
    walkPolyline(pts, treeSpacing, rnd() * treeSpacing, (cx, cz, tx, tz) => {
      if (trees.length >= maxTrees) return;
      treeSide = -treeSide;
      const px = -tz, pz = tx;
      const off = half + 1.35 + (rnd() - 0.5) * 0.5;
      const x = cx + px * off * treeSide, z = cz + pz * off * treeSide;
      const d = nearestAnchor(x, z);
      if (d < innerForClass || d > radius) return;
      const y = terrain.heightAt(x, z);
      if (!Number.isFinite(y) || y < 0.8 || y > 18) return;
      if (!treeGrid.free(x, z)) return;
      treeGrid.add(x, z);
      const scale = 0.84 + rnd() * 0.36;
      trees.push({
        x, z, y: y + 0.08,
        trunkH: (3.0 + rnd() * 0.9) * scale,
        crown: (2.0 + rnd() * 0.85) * scale,
        color: new THREE.Color(TREE_PALETTE[Math.floor(rnd() * TREE_PALETTE.length)]),
        lean: (rnd() - 0.5) * 0.16,
      });
    });

    // Warm street lamps: sparser, on alternating kerbs, sharing one head material.
    let lampSide = rnd() < 0.5 ? -1 : 1;
    walkPolyline(pts, lampSpacing, rnd() * lampSpacing, (cx, cz, tx, tz) => {
      if (lamps.length >= maxLamps) return;
      lampSide = -lampSide;
      const px = -tz, pz = tx;
      const off = half + 0.72 + (rnd() - 0.5) * 0.25;
      const x = cx + px * off * lampSide, z = cz + pz * off * lampSide;
      const d = nearestAnchor(x, z);
      if (d < innerForClass - 8 || d > radius) return;
      const y = terrain.heightAt(x, z);
      if (!Number.isFinite(y) || y < 0.8 || y > 18) return;
      if (!lampGrid.free(x, z)) return;
      lampGrid.add(x, z);
      lamps.push({ x, z, y: y + 0.05, height: 6.0 + rnd() * 0.9 });
    });
  }

  const group = new THREE.Group();
  group.name = 'street-furniture';
  const treesGroup = new THREE.Group();
  treesGroup.name = 'street-trees';
  const lampsGroup = new THREE.Group();
  lampsGroup.name = 'street-lamps';
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#574434', roughness: 0.94, metalness: 0.02 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0.0 });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 5);
  const canopyGeo = new THREE.SphereGeometry(1, 6, 4);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, trees.length * 2);
  trunks.name = 'street-tree-trunks';
  canopies.name = 'street-tree-canopies';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    dummy.position.set(t.x, t.y + t.trunkH / 2, t.z);
    dummy.rotation.set(0, i * 1.618, t.lean);
    dummy.scale.set(0.85 + (i % 5) * 0.035, t.trunkH, 0.85 + (i % 5) * 0.035);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + t.trunkH + t.crown * 0.52, t.z);
    dummy.rotation.set(0, i * 1.618, 0);
    dummy.scale.set(t.crown, t.crown * 0.82, t.crown);
    dummy.updateMatrix();
    canopies.setMatrixAt(i * 2, dummy.matrix);
    canopies.setColorAt(i * 2, t.color);

    const side = i % 2 === 0 ? 1 : -1;
    dummy.position.set(t.x + side * t.crown * 0.72, t.y + t.trunkH + t.crown * 0.38, t.z - side * t.crown * 0.3);
    dummy.scale.set(t.crown * 0.62, t.crown * 0.58, t.crown * 0.62);
    dummy.updateMatrix();
    canopies.setMatrixAt(i * 2 + 1, dummy.matrix);
    color.copy(t.color).multiplyScalar(0.88);
    canopies.setColorAt(i * 2 + 1, color);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.castShadow = true; trunks.receiveShadow = true; trunks.frustumCulled = false;
  canopies.castShadow = true; canopies.receiveShadow = true; canopies.frustumCulled = false;
  treesGroup.add(trunks, canopies);

  const poleMat = new THREE.MeshStandardMaterial({ color: '#3f4448', roughness: 0.58, metalness: 0.36 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: '#ffe6c0', roughness: 0.32, metalness: 0.12, emissive: new THREE.Color('#ffc57c'), emissiveIntensity: 0.12 });
  const poleGeo = new THREE.CylinderGeometry(0.065, 0.105, 1, 5);
  const headGeo = new THREE.SphereGeometry(1, 6, 4);
  const poles = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
  const heads = new THREE.InstancedMesh(headGeo, lampHeadMat, lamps.length);
  poles.name = 'street-lamp-poles';
  heads.name = 'street-lamp-heads';
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    dummy.position.set(l.x, l.y + l.height / 2, l.z);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(1, l.height, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.set(l.x, l.y + l.height + 0.16, l.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(0.27, 0.3, 0.27);
    dummy.updateMatrix();
    heads.setMatrixAt(i, dummy.matrix);
  }
  poles.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  poles.castShadow = false; poles.receiveShadow = false; poles.frustumCulled = false;
  heads.castShadow = false; heads.receiveShadow = false; heads.frustumCulled = false;
  lampsGroup.add(poles, heads);
  group.add(treesGroup, lampsGroup);

  return {
    group, treesGroup, lampsGroup, treeCount: trees.length, lampCount: lamps.length,
    update(night: number) {
      const n = Math.max(0, Math.min(1, night));
      lampHeadMat.emissiveIntensity = 0.12 + n * 2.5;
    },
  };
}
