import * as THREE from 'three';
import { ll } from '../config';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';

export interface ScenicForestResult {
  group: THREE.Group;
  treeCount: number;
  broadleafCount: number;
  coniferCount: number;
}

export interface ForestAnchor { id: string; x: number; z: number; }
export interface ScenicForestOptions {
  spacing?: number;
  minHeight?: number;
  maxTrees?: number;
}

interface Region { x: number; z: number; r: number; minHeight: number; }
interface Exclusion { x: number; z: number; r: number; }
interface Capsule { ax: number; az: number; bx: number; bz: number; r: number; }

const BROADLEAF_COLORS = ['#2f5a3f', '#345f44', '#3a6748', '#426e4b', '#2b513b', '#4b7652', '#557a4b', '#60814f', '#6f8448'];
const AUTUMN_COLORS = ['#a97634', '#b78a3f', '#b5663c', '#9c5a34'];
const CONIFER_COLORS = ['#254a37', '#2b523c', '#315b42', '#365f46', '#234235'];
const TREE_CELL = 10;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function key(ix: number, iz: number) { return `${ix},${iz}`; }

/** Mark every grid cell that intersects the given disc. */
function markDisc(blocked: Set<string>, x: number, z: number, r: number) {
  const ix0 = Math.floor((x - r) / TREE_CELL), ix1 = Math.floor((x + r) / TREE_CELL);
  const iz0 = Math.floor((z - r) / TREE_CELL), iz1 = Math.floor((z + r) / TREE_CELL);
  for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
    const cx = Math.max(ix * TREE_CELL, Math.min(x, (ix + 1) * TREE_CELL));
    const cz = Math.max(iz * TREE_CELL, Math.min(z, (iz + 1) * TREE_CELL));
    if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) blocked.add(key(ix, iz));
  }
}

/**
 * Reserve a corridor along every mapped road (including footpaths and rails)
 * so the instanced hillside woods do not grow through carriageways.
 */
function blockRoads(roads: RoadData, blocked: Set<string>, bbox: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  for (const [cls, , flat] of roads.items) {
    if (flat.length < 4) continue;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < flat.length; i += 2) {
      minX = Math.min(minX, flat[i]); maxX = Math.max(maxX, flat[i]);
      minZ = Math.min(minZ, flat[i + 1]); maxZ = Math.max(maxZ, flat[i + 1]);
    }
    if (maxX < bbox.minX - 30 || minX > bbox.maxX + 30 || maxZ < bbox.minZ - 30 || minZ > bbox.maxZ + 30) continue;
    const radius = Math.max(3.5 + (roads.widths[cls] ?? 6) / 2, 5.5);
    for (let i = 0; i < flat.length - 2; i += 2) {
      const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.2) continue;
      const steps = Math.max(1, Math.ceil(len / 8));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        markDisc(blocked, ax + (bx - ax) * t, az + (bz - az) * t, radius);
      }
    }
  }
}

/** Reserve the footprint of each OSM building (no infill exists on the mountain). */
function blockBuildings(buffer: ArrayBuffer | undefined, blocked: Set<string>, bbox: { minX: number; maxX: number; minZ: number; maxZ: number }) {
  if (!buffer) return;
  const dv = new DataView(buffer);
  if (dv.byteLength < 40) return;
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'NJB1') return;
  const count = dv.getUint32(8, true);
  let off = 40;
  try {
    for (let bi = 0; bi < count; bi++) {
      const ringCount = dv.getUint8(off + 17);
      off += 20;
      let outerMinX = Infinity, outerMaxX = -Infinity, outerMinZ = Infinity, outerMaxZ = -Infinity;
      for (let r = 0; r < ringCount; r++) {
        const n = dv.getUint32(off, true); off += 8;
        for (let k = 0; k < n; k++) {
          const x = dv.getFloat32(off, true), z = dv.getFloat32(off + 4, true); off += 8;
          if (r === 0) {
            outerMinX = Math.min(outerMinX, x); outerMaxX = Math.max(outerMaxX, x);
            outerMinZ = Math.min(outerMinZ, z); outerMaxZ = Math.max(outerMaxZ, z);
          }
        }
      }
      if (!Number.isFinite(outerMinX) || outerMaxX < bbox.minX || outerMinX > bbox.maxX || outerMaxZ < bbox.minZ || outerMinZ > bbox.maxZ) continue;
      const ix0 = Math.floor((outerMinX - 2) / TREE_CELL), ix1 = Math.floor((outerMaxX + 2) / TREE_CELL);
      const iz0 = Math.floor((outerMinZ - 2) / TREE_CELL), iz1 = Math.floor((outerMaxZ + 2) / TREE_CELL);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) blocked.add(key(ix, iz));
    }
  } catch {
    // A truncated buffer should only cost a little forest avoidance, never startup.
  }
}

/**
 * Instanced forest for the Purple Mountain scenic area. The hand-built
 * mausoleums, temple, palace and summit marker keep their own clearings, while
 * the surrounding slopes receive broadleaf and conifer woods.
 */
export function buildScenicForest(
  terrain: Terrain, roads: RoadData, buildingBuffer: ArrayBuffer | undefined, anchors: ForestAnchor[], opts: ScenicForestOptions = {},
): ScenicForestResult {
  const byId = new Map(anchors.map((a) => [a.id, a]));
  const spacing = opts.spacing ?? 25;
  const maxTrees = opts.maxTrees ?? 24000;
  const baseMinHeight = opts.minHeight ?? 28;
  const regions: Region[] = [];
  const addRegion = (id: string, dx: number, dz: number, r: number, minH = baseMinHeight) => {
    const a = byId.get(id);
    if (a) regions.push({ x: a.x + dx, z: a.z + dz, r, minHeight: minH });
  };
  addRegion('zijin-mountain', 0, 0, 1650);
  addRegion('zhongshanling', 0, 315, 1150);
  addRegion('mingxiaoling', 0, 0, 720);
  addRegion('linggusi', 0, 0, 900);
  addRegion('meilinggong', 0, 0, 650);
  addRegion('foding-palace', 0, 0, 1050, 55);
  addRegion('qixia-temple', 0, 0, 1250, 22);

  const exclusionCircles: Exclusion[] = [];
  const addExclusion = (id: string, r: number) => {
    const a = byId.get(id);
    if (a) exclusionCircles.push({ x: a.x, z: a.z, r });
  };
  addExclusion('zijin-mountain', 150);
  addExclusion('mingxiaoling', 330);
  addExclusion('linggusi', 230);
  addExclusion('meilinggong', 160);
  addExclusion('foding-palace', 300);
  addExclusion('qixia-temple', 210);
  // Xuanwu Lake's five inhabited islands: the terrain itself supplies the
  // shoreline, so only low water-level ground needs filtering. The island
  // centres hold the hand-built pavilions / corridor / Ferris wheel and stay
  // clear, while their outer parks receive the new groves.
  const lakeIslands: [number, number, number, number][] = [
    [118.78854, 32.07451, 300, 1.0],   // 环洲
    [118.78883, 32.07407, 230, 1.0],   // 樱洲
    [118.78957, 32.07875, 300, 1.0],   // 梁洲
    [118.79351, 32.07013, 300, 0.16],  // 菱洲 (low marshy terrain)
    [118.79443, 32.07804, 270, 1.0],   // 翠洲
  ];
  for (const [lon, lat, r, minH] of lakeIslands) {
    const [x, z] = ll(lon, lat);
    regions.push({ x, z, r, minHeight: minH });
    exclusionCircles.push({ x, z, r: 62 });
  }
  // The mausoleum's 600 m axis (Bo'ai Arch → memorial hall) is a capsule, not
  // a circle; its anchor sits at the upper hall and the axis runs south.
  const capsules: Capsule[] = [];
  const zs = byId.get('zhongshanling');
  if (zs) capsules.push({ ax: zs.x, az: zs.z, bx: zs.x, bz: zs.z + 640, r: 255 });

  const group = new THREE.Group();
  group.name = 'scenic-forest';
  const empty: ScenicForestResult = { group, treeCount: 0, broadleafCount: 0, coniferCount: 0 };
  if (!regions.length) return empty;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const r of regions) {
    minX = Math.min(minX, r.x - r.r); maxX = Math.max(maxX, r.x + r.r);
    minZ = Math.min(minZ, r.z - r.r); maxZ = Math.max(maxZ, r.z + r.r);
  }
  const bbox = { minX, maxX, minZ, maxZ };
  const blocked = new Set<string>();
  blockRoads(roads, blocked, bbox);
  blockBuildings(buildingBuffer, blocked, bbox);

  const regionMinHeight = (x: number, z: number) => {
    let minH = Infinity;
    for (const r of regions) if ((x - r.x) ** 2 + (z - r.z) ** 2 <= r.r * r.r) minH = Math.min(minH, r.minHeight);
    return minH;
  };
  const inExclusion = (x: number, z: number) => {
    for (const c of exclusionCircles) if ((x - c.x) ** 2 + (z - c.z) ** 2 <= c.r * c.r) return true;
    for (const c of capsules) {
      const vx = c.bx - c.ax, vz = c.bz - c.az, len2 = vx * vx + vz * vz;
      const t = Math.max(0, Math.min(1, ((x - c.ax) * vx + (z - c.az) * vz) / len2));
      const px = c.ax + vx * t, pz = c.az + vz * t;
      if ((x - px) ** 2 + (z - pz) ** 2 <= c.r * c.r) return true;
    }
    return false;
  };

  const rnd = rng(20261217);
  const trees: { x: number; z: number; y: number; kind: 0 | 1; trunkH: number; crown: number; color: THREE.Color; rot: number }[] = [];
  const cols = Math.ceil((maxX - minX) / spacing), rows = Math.ceil((maxZ - minZ) / spacing);
  outer: for (let iz = 0; iz < rows; iz++) {
    for (let ix = 0; ix < cols; ix++) {
      // Jittered regular grid: even coverage without random bald patches.
      const x = minX + (ix + 0.5 + (rnd() - 0.5) * 0.9) * spacing;
      const z = minZ + (iz + 0.5 + (rnd() - 0.5) * 0.9) * spacing;
      const minH = regionMinHeight(x, z);
      if (!Number.isFinite(minH) || inExclusion(x, z)) continue;
      if (blocked.has(key(Math.floor(x / TREE_CELL), Math.floor(z / TREE_CELL)))) continue;
      const y = terrain.heightAt(x, z);
      if (!Number.isFinite(y) || y < minH) continue;
      if (trees.length >= maxTrees) break outer;
      const conifer = rnd() < (minH < 5 ? 0.14 : 0.24);
      const crown = conifer ? 2.2 + rnd() * 1.4 : 2.8 + rnd() * 2.4;
      const trunkH = conifer ? 1.2 + rnd() * 0.9 : 2.0 + rnd() * 1.6;
      let color: THREE.Color;
      if (conifer) color = new THREE.Color(CONIFER_COLORS[Math.floor(rnd() * CONIFER_COLORS.length)]);
      else if (rnd() < 0.08) color = new THREE.Color(AUTUMN_COLORS[Math.floor(rnd() * AUTUMN_COLORS.length)]);
      else color = new THREE.Color(BROADLEAF_COLORS[Math.floor(rnd() * BROADLEAF_COLORS.length)]);
      trees.push({ x, z, y: y + 0.06, kind: conifer ? 1 : 0, trunkH, crown, color, rot: rnd() * Math.PI * 2 });
    }
  }

  const broadleaf = trees.filter((t) => t.kind === 0);
  const conifers = trees.filter((t) => t.kind === 1);
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 4, 1, true);
  const leafGeo = new THREE.SphereGeometry(1, 6, 3);
  const coneGeo = new THREE.ConeGeometry(1, 1, 6, 1, true);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4b3a2c', roughness: 0.96, metalness: 0 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0 });
  const coneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });
  const dummy = new THREE.Object3D();

  if (trees.length) {
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, trees.length);
    trunks.name = 'forest-trunks';
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      dummy.position.set(t.x, t.y + t.trunkH / 2, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(1, t.trunkH, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
    }
    trunks.instanceMatrix.needsUpdate = true;
    trunks.castShadow = false; trunks.receiveShadow = false; trunks.frustumCulled = false;
    group.add(trunks);
  }
  if (broadleaf.length) {
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, broadleaf.length);
    leaves.name = 'forest-broadleaf';
    for (let i = 0; i < broadleaf.length; i++) {
      const t = broadleaf[i];
      dummy.position.set(t.x, t.y + t.trunkH + t.crown * 0.55, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.crown, t.crown * 0.8, t.crown * 0.95);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      leaves.setColorAt(i, t.color);
    }
    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.castShadow = false; leaves.receiveShadow = false; leaves.frustumCulled = false;
    group.add(leaves);
  }
  if (conifers.length) {
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, conifers.length);
    cones.name = 'forest-conifers';
    for (let i = 0; i < conifers.length; i++) {
      const t = conifers[i];
      const height = 6.0 + t.crown * 1.3;
      dummy.position.set(t.x, t.y + t.trunkH + height / 2, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.crown, height, t.crown);
      dummy.updateMatrix();
      cones.setMatrixAt(i, dummy.matrix);
      cones.setColorAt(i, t.color);
    }
    cones.instanceMatrix.needsUpdate = true;
    if (cones.instanceColor) cones.instanceColor.needsUpdate = true;
    cones.castShadow = false; cones.receiveShadow = false; cones.frustumCulled = false;
    group.add(cones);
  }

  return { group, treeCount: trees.length, broadleafCount: broadleaf.length, coniferCount: conifers.length };
}
