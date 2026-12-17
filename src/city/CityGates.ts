import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { standard, glowMat, createHipRoofGeometry } from '../landmarks/kit';
import type { Terrain } from './Terrain';

export interface CityGateDef {
  name: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  portals: number[];
  portalWidth: number;
  towerWidth: number;
  towerDepth: number;
  wallHeight: number;
  roofHeight: number;
  doubleEave: boolean;
  barbican?: boolean;
}

export interface CityGateInstance {
  name: string;
  x: number;
  z: number;
  y: number;
  tangent: [number, number];
  snapped: number;
}
export interface CityGatesResult {
  group: THREE.Group;
  gates: CityGateInstance[];
}

/**
 * Six wall gates of the Ming city wall, positioned from surveyed / OSM
 * coordinates (world metres). Each gate is snapped onto the wall centreline.
 * (玄武门 is already modelled as part of the Xuanwu Lake landmark.)
 */
const GATE_DEFS: CityGateDef[] = [
  { name: '解放门', x: -1743.7, z: -3784.3, width: 20, depth: 12.5, portals: [0], portalWidth: 5.6, towerWidth: 13.5, towerDepth: 7.2, wallHeight: 3.8, roofHeight: 3.6, doubleEave: false },
  { name: '中山门', x: 1143, z: -1199.2, width: 34, depth: 15, portals: [-9.2, 0, 9.2], portalWidth: 6.0, towerWidth: 25, towerDepth: 10.5, wallHeight: 5.6, roofHeight: 5.6, doubleEave: true },
  { name: '太平门', x: -200.6, z: -3320.3, width: 28, depth: 14, portals: [0], portalWidth: 6.2, towerWidth: 20, towerDepth: 9.2, wallHeight: 5.0, roofHeight: 5.2, doubleEave: true },
  { name: '神策门（和平门）', x: -2659.0, z: -6691.9, width: 24, depth: 13.5, portals: [0], portalWidth: 5.6, towerWidth: 15, towerDepth: 8.0, wallHeight: 4.2, roofHeight: 4.2, doubleEave: false, barbican: true },
  { name: '标营门', x: 1069.6, z: -349.8, width: 21, depth: 12.5, portals: [0], portalWidth: 5.6, towerWidth: 13.5, towerDepth: 7.2, wallHeight: 3.6, roofHeight: 3.5, doubleEave: false },
  { name: '清凉门', x: -5441.9, z: -2164.5, width: 24, depth: 13.2, portals: [0], portalWidth: 5.8, towerWidth: 16, towerDepth: 7.8, wallHeight: 4.0, roofHeight: 4.0, doubleEave: false },
  { name: '挹江门', x: -6454.4, z: -6491.8, width: 32, depth: 15, portals: [-9.0, 0, 9.0], portalWidth: 6.0, towerWidth: 25, towerDepth: 10.5, wallHeight: 4.8, roofHeight: 4.8, doubleEave: false },
  { name: '仪凤门', x: -6382.5, z: -7041.4, width: 29, depth: 14, portals: [0], portalWidth: 6.4, towerWidth: 21, towerDepth: 9.5, wallHeight: 5.2, roofHeight: 5.4, doubleEave: true },
];

function archGeometry(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
  return new THREE.ShapeGeometry(s, 12);
}

interface Closest { x: number; z: number; tx: number; tz: number; dist: number; }
function snapToLoop(loop: number[], x: number, z: number): Closest | null {
  const n = loop.length / 2;
  let best: Closest | null = null;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ax = loop[i * 2], az = loop[i * 2 + 1], bx = loop[j * 2], bz = loop[j * 2 + 1];
    const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
    if (l2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2));
    const px = ax + vx * t, pz = az + vz * t;
    const dist = Math.hypot(x - px, z - pz);
    if (!best || dist < best.dist) {
      const l = Math.sqrt(l2);
      best = { x: px, z: pz, tx: vx / l, tz: vz / l, dist };
    }
  }
  return best;
}

class GateBatcher {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private gateMatrix = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();

  setGate(x: number, y: number, z: number, yaw: number) {
    this.gateMatrix.makeRotationY(yaw).setPosition(x, y, z);
  }
  private put(geo: THREE.BufferGeometry, mat: THREE.Material, lx: number, ly: number, lz: number, ry = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (g !== geo) geo.dispose();
    this.local.makeRotationY(ry).setPosition(lx, ly, lz);
    this.tmp.multiplyMatrices(this.gateMatrix, this.local);
    g.applyMatrix4(this.tmp);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    let arr = this.buckets.get(mat);
    if (!arr) this.buckets.set(mat, arr = []);
    arr.push(g);
  }
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) {
    this.put(new THREE.BoxGeometry(w, h, d), mat, x, y, z, ry);
  }
  geo(g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) {
    this.put(g, mat, x, y, z, ry);
  }
  build(parent: THREE.Object3D, shadowMats: Set<THREE.Material>) {
    for (const [mat, geos] of this.buckets) {
      const merged = mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = 'city-gate-parts';
      mesh.castShadow = shadowMats.has(mat);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
    }
  }
}

/**
 * Procedural Ming-style gatehouses added along the surveyed wall loop. All
 * six gates share six merged materials so the whole set costs six draw calls.
 */
export function buildCityGates(loop: number[], terrain: Terrain): CityGatesResult {
  const group = new THREE.Group();
  group.name = 'city-gates';
  const brick = standard('#8b8679', { roughness: 0.93, metalness: 0.0 });
  const stone = standard('#c8c1b3', { roughness: 0.9, metalness: 0.0 });
  const red = standard('#a03a2c', { roughness: 0.82, metalness: 0.03 });
  const roof = standard('#474b4b', { roughness: 0.68, metalness: 0.12, side: THREE.DoubleSide });
  const dark = standard('#1a1512', { roughness: 0.94 });
  const windowWarm = glowMat('#7d5327', '#ffb45a', 1.5, 0.03, { roughness: 0.55 });
  const shadowMats = new Set([brick, stone, red, roof]);
  const batcher = new GateBatcher();
  const gates: CityGateInstance[] = [];

  for (const def of GATE_DEFS) {
    const snap = snapToLoop(loop, def.x, def.z);
    if (!snap) continue;
    const yaw = Math.atan2(-snap.tz, snap.tx);
    const nx = -snap.tz, nz = snap.tx;
    const samples: number[] = [];
    for (const s of [-1, 0, 1]) for (const t of [-0.5, 0, 0.5]) {
      samples.push(terrain.heightAt(snap.x + snap.tx * def.width * t + nx * def.depth * s * 0.5, snap.z + snap.tz * def.width * t + nz * def.depth * s * 0.5));
    }
    const maxG = Math.max(...samples), minG = Math.min(...samples), centerG = terrain.heightAt(snap.x, snap.z);
    const topY = maxG + 12.4;
    const baseBottomY = minG - 2.0;
    const baseH = topY - baseBottomY;
    const groundRel = centerG - baseBottomY + 0.15;
    const towerY = baseH + 0.55;
    const { width: bw, depth: bd, towerWidth: tw, towerDepth: td, wallHeight: wh, roofHeight: rh } = def;

    batcher.setGate(snap.x, baseBottomY, snap.z, yaw);

    // Massive brick gate platform and stone cornice.
    batcher.box(bw, baseH, bd, brick, 0, baseH / 2, 0);
    batcher.box(bw + 0.9, 0.5, bd + 0.9, stone, 0, baseH + 0.25, 0);
    const corniceY = baseH + 0.5;

    // Merlons on the corners and along the front / back rampart edges.
    for (const s of [-1, 1]) {
      for (const z of [-0.28, 0, 0.28]) batcher.box(0.7, 1.35, 1.5, brick, s * (bw / 2 - 0.45), corniceY + 0.675, z * bd);
      for (const x of [-0.41, -0.14, 0.14, 0.41]) batcher.box(1.5, 1.35, 0.7, brick, x * bw, corniceY + 0.675, s * (bd / 2 - 0.42));
    }

    // Gate portals on both long faces (dark arched openings with stone sills).
    const portalH = 8.8;
    for (const px of def.portals) {
      const h = portalH;
      for (const s of [-1, 1]) {
        const ry = s > 0 ? 0 : Math.PI;
        batcher.geo(archGeometry(def.portalWidth, h), dark, px, groundRel, s * (bd / 2 + 0.06), ry);
      }
      batcher.box(def.portalWidth + 1.1, 0.28, bd + 0.8, stone, px, groundRel + 0.02, 0);
    }

    // 神策门 keeps its distinctive outer barbican (瓮城) on the north face.
    if (def.barbican) {
      const bs = nz < 0 ? 1 : -1; // local side facing north (outside the city)
      const barbicanW = Math.min(bw * 0.66, 21);
      const barbicanD = 12.5;
      const outerZ = bd / 2 + barbicanD;
      const wallTop = groundRel + 9.8;
      for (const s of [-1, 1]) {
        const x = s * barbicanW / 2;
        batcher.box(2.2, wallTop, barbicanD, brick, x, wallTop / 2, bs * (bd / 2 + barbicanD / 2));
        batcher.box(2.7, 0.5, barbicanD + 0.4, stone, x, wallTop + 0.25, bs * (bd / 2 + barbicanD / 2));
        for (const d of [2.4, 6.2, 10.0]) batcher.box(1.5, 1.25, 0.7, brick, x, wallTop + 0.5 + 0.625, bs * (bd / 2 + d));
      }
      batcher.box(barbicanW + 2.2, wallTop, 2.8, brick, 0, wallTop / 2, bs * outerZ);
      batcher.box(barbicanW + 2.9, 0.5, 3.4, stone, 0, wallTop + 0.25, bs * outerZ);
      for (const k of [-0.4, -0.2, 0, 0.2, 0.4]) batcher.box(1.7, 1.25, 0.7, brick, k * barbicanW, wallTop + 0.5 + 0.625, bs * (outerZ + 1.05));
      batcher.box(barbicanW - 2.4, 0.2, barbicanD - 0.3, stone, 0, groundRel + 0.06, bs * (bd / 2 + barbicanD / 2));
      batcher.geo(archGeometry(5.4, 8.4), dark, 0, groundRel, bs * (outerZ + 1.46), bs > 0 ? 0 : Math.PI);
      batcher.box(6.4, 0.28, 3.6, stone, 0, groundRel + 0.02, bs * outerZ);
      for (const s of [-1, 1]) batcher.box(0.42, 0.64, 0.42, windowWarm, s * (barbicanW / 2 - 0.8), wallTop - 0.55, bs * (outerZ + 1.3));
    }

    // Gate tower: lower body, columns, frieze and warm lattice windows.
    batcher.box(tw, wh, td, red, 0, towerY + wh / 2, 0);
    const eaveY = towerY + wh + 0.45;
    batcher.box(tw + 1.2, 0.45, td + 1.2, roof, 0, towerY + wh + 0.2, 0);
    for (const s of [-1, 1]) {
      const cols = Math.max(4, Math.round(tw / 3.2));
      for (let i = 0; i < cols; i++) {
        const x = -tw / 2 + (i / (cols - 1)) * tw;
        batcher.box(0.34, wh + 0.4, 0.34, red, x, towerY + (wh + 0.4) / 2, s * (td / 2 + 0.22));
      }
      for (const k of [-0.3, -0.1, 0.1, 0.3]) {
        batcher.box(tw * 0.12, wh * 0.34, 0.06, windowWarm, k * tw, towerY + wh * 0.6, s * (td / 2 + 0.08));
      }
    }
    // Hanging warm lanterns under the four eave corners.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      batcher.box(0.42, 0.64, 0.42, windowWarm, sx * (tw / 2 + 1.1), eaveY - 0.36, sz * (td / 2 + 0.92));
    }

    const addRoof = (width: number, depth: number, height: number, y: number) => {
      const { geometry, ridgeLen } = createHipRoofGeometry({ width, depth, height, lift: Math.max(1.1, Math.min(width, depth) * 0.12), segments: 10, levels: 6 });
      batcher.geo(geometry, roof, 0, y, 0);
      if (ridgeLen > 0.1) batcher.box(ridgeLen + 0.9, 0.4, 0.34, roof, 0, y + height + 0.3, 0);
    };

    if (def.doubleEave) {
      const lowerH = rh * 0.78;
      addRoof(tw + 3.4, td + 3.4, lowerH, eaveY);
      const upperW = tw * 0.64, upperD = td * 0.68, upperH = wh * 0.54;
      const upperY = eaveY + lowerH * 0.42;
      batcher.box(upperW, upperH, upperD, red, 0, upperY + upperH / 2, 0);
      batcher.box(upperW + 0.5, 0.4, upperD + 0.5, roof, 0, upperY + upperH + 0.14, 0);
      for (const s of [-1, 1]) {
        for (const k of [-0.22, 0.22]) batcher.box(upperW * 0.14, upperH * 0.36, 0.06, windowWarm, k * upperW, upperY + upperH * 0.6, s * (upperD / 2 + 0.07));
      }
      addRoof(upperW + 3.0, upperD + 3.0, rh * 0.9, upperY + upperH + 0.32);
    } else {
      addRoof(tw + 3.4, td + 3.4, rh, eaveY);
    }

    gates.push({ name: def.name, x: snap.x, z: snap.z, y: centerG, tangent: [snap.tx, snap.tz], snapped: snap.dist });
  }

  batcher.build(group, shadowMats);
  return { group, gates };
}
