import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';
import type { RoadPath } from './Roads';

export interface TrafficAnchor { x: number; z: number; r: number; }
export interface TrafficCapsule { ax: number; az: number; bx: number; bz: number; r: number; }
export interface TrafficOptions {
  maxCars?: number;
  hotspotRadius?: number;
  capsules?: TrafficCapsule[];
}
export interface TrafficResult {
  group: THREE.Group;
  carCount: number;
  update(dt: number): void;
}

interface RunPoint { x: number; z: number; y: number; }
interface Run { points: RunPoint[]; cum: number[]; total: number; width: number; }
interface Candidate {
  run: Run; s: number; dir: 1 | -1; lane: number; speed: number;
  color: THREE.Color; scale: number;
}

const CAR_COLORS = ['#e8e6df', '#d7dade', '#9a9ea3', '#4c5157', '#202327', '#3f6a9e', '#9e2f2a', '#d1b14a', '#4b8b7a', '#c1c4c7', '#6d7d91'];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function colored(geo: THREE.BufferGeometry, color: string) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const count = g.attributes.position.count;
  const values = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) { values[i * 3] = c.r; values[i * 3 + 1] = c.g; values[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  g.deleteAttribute('uv');
  return g;
}
function boxPart(w: number, h: number, d: number, x: number, y: number, z: number, color: string) {
  return colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
}

/** Low-poly sedan built from coloured boxes: body, dark glass + wheel skids, and lights. */
function carGeometry() {
  const body = mergeGeometries([
    boxPart(1.9, 0.58, 4.35, 0, 0.75, 0, '#ffffff'),
    boxPart(1.74, 0.52, 2.3, 0, 1.25, -0.15, '#ffffff'),
  ], false)!;
  const detail = mergeGeometries([
    boxPart(0.02, 0.34, 1.85, 0.884, 1.27, -0.15, '#202a34'),
    boxPart(0.02, 0.34, 1.85, -0.884, 1.27, -0.15, '#202a34'),
    boxPart(1.5, 0.32, 0.03, 0, 1.26, 1.0, '#202a34'),
    boxPart(1.5, 0.32, 0.03, 0, 1.26, -1.3, '#202a34'),
    boxPart(0.22, 0.5, 3.55, 0.88, 0.3, 0, '#14171a'),
    boxPart(0.22, 0.5, 3.55, -0.88, 0.3, 0, '#14171a'),
  ], false)!;
  const lights = mergeGeometries([
    boxPart(0.3, 0.14, 0.05, 0.62, 0.82, 2.19, '#fff4d6'),
    boxPart(0.3, 0.14, 0.05, -0.62, 0.82, 2.19, '#fff4d6'),
    boxPart(0.3, 0.14, 0.05, 0.62, 0.82, -2.19, '#ff3524'),
    boxPart(0.3, 0.14, 0.05, -0.62, 0.82, -2.19, '#ff3524'),
  ], false)!;
  return { body, detail, lights };
}

function sampleRun(run: Run, s: number) {
  const cum = run.cum;
  let lo = 0, hi = cum.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= s) lo = mid; else hi = mid;
  }
  const a = run.points[lo], b = run.points[hi];
  const seg = cum[hi] - cum[lo] || 1;
  const t = Math.max(0, Math.min(1, (s - cum[lo]) / seg));
  const tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, tx, tz };
}

/**
 * Instanced vehicle traffic on trunk / primary / secondary roads around the
 * landmarks. Each route is clipped to avoid landmark clearings and off-road
 * stretches; cars loop along their runs with three instanced draw calls.
 */
export function buildTraffic(
  roads: RoadData, paths: RoadPath[], terrain: Terrain, anchors: TrafficAnchor[], opts: TrafficOptions = {},
): TrafficResult {
  const maxCars = opts.maxCars ?? 1100;
  const hotspot = opts.hotspotRadius ?? 520;
  const capsules = opts.capsules ?? [];
  const hotspot2 = hotspot * hotspot;

  const nearHotspot = (x: number, z: number) => {
    for (const a of anchors) {
      const dx = x - a.x, dz = z - a.z;
      if (dx * dx + dz * dz <= hotspot2) return true;
    }
    return false;
  };
  const excluded = (x: number, z: number) => {
    for (const a of anchors) {
      const dx = x - a.x, dz = z - a.z;
      if (dx * dx + dz * dz < a.r * a.r) return true;
    }
    for (const c of capsules) {
      const vx = c.bx - c.ax, vz = c.bz - c.az, l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - c.ax) * vx + (z - c.az) * vz) / l2));
      const px = c.ax + vx * t, pz = c.az + vz * t;
      if ((x - px) ** 2 + (z - pz) ** 2 < c.r * c.r) return true;
    }
    return false;
  };

  const runs: Run[] = [];
  const step = 9;
  let totalLength = 0;
  for (const path of paths) {
    if (path.bridge || path.c < 1 || path.c > 3) continue;
    const pts = path.xz;
    if (pts.length < 2) continue;
    const width = roads.widths[path.c] ?? 12;
    const lift = 0.26 + (7 - path.c) * 0.012;
    let run: RunPoint[] = [];
    let cum: number[] = [];
    let prev: RunPoint | null = null;
    const flush = () => {
      if (run.length >= 3 && cum[cum.length - 1] >= 36) {
        runs.push({ points: run, cum, total: cum[cum.length - 1], width });
        totalLength += cum[cum.length - 1];
      }
      run = []; cum = []; prev = null;
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const n = Math.max(1, Math.ceil(len / step));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!nearHotspot(x, z) || excluded(x, z)) { flush(); continue; }
        const y = terrain.heightAt(x, z) + lift;
        if (!Number.isFinite(y)) { flush(); continue; }
        const p: RunPoint = { x, z, y };
        if (run.length && prev) {
          cum.push(cum[cum.length - 1] + Math.hypot(x - prev.x, z - prev.z));
        } else cum.push(0);
        run.push(p);
        prev = p;
      }
    }
    flush();
  }

  const group = new THREE.Group();
  group.name = 'traffic';
  if (!runs.length) return { group, carCount: 0, update: () => undefined };

  // Two directions; spread the desired fleet across all usable run length.
  const spacing = Math.max(45, Math.min(240, (totalLength * 2) / maxCars));
  const rnd = rng(20261218);
  const candidates: Candidate[] = [];
  for (const run of runs) {
    const half = run.width / 2;
    for (const dir of [1, -1] as const) {
      const phase = rnd() * spacing;
      for (let s = phase; s < run.total; s += spacing) {
        let lane = Math.max(1.3, run.width * 0.15) * (0.85 + (run.width >= 14 && rnd() < 0.5 ? 0.55 : 0));
        if (lane + 1.05 > half) lane = Math.max(1.0, half - 1.25);
        candidates.push({
          run, s, dir, lane, speed: 9 + rnd() * 6.5,
          color: new THREE.Color(CAR_COLORS[Math.floor(rnd() * CAR_COLORS.length)]),
          scale: 0.94 + rnd() * 0.14,
        });
      }
    }
  }
  if (candidates.length > maxCars) {
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
    }
    candidates.length = maxCars;
  }

  const geos = carGeometry();
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.42, flatShading: true });
  const detailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 });
  const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const count = candidates.length;
  const bodies = new THREE.InstancedMesh(geos.body, bodyMat, count);
  const details = new THREE.InstancedMesh(geos.detail, detailMat, count);
  const lights = new THREE.InstancedMesh(geos.lights, lightMat, count);
  bodies.name = 'traffic-bodies';
  details.name = 'traffic-details';
  lights.name = 'traffic-lights';
  for (let i = 0; i < count; i++) bodies.setColorAt(i, candidates[i].color);
  if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  for (const mesh of [bodies, details, lights]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  const dummy = new THREE.Object3D();
  const update = (dt: number) => {
    for (let i = 0; i < count; i++) {
      const c = candidates[i];
      c.s += c.speed * dt;
      if (c.s >= c.run.total) c.s %= c.run.total;
      const q = c.dir > 0 ? c.s : c.run.total - c.s;
      const smp = sampleRun(c.run, q === c.run.total ? 0 : q);
      const rx = -smp.tz, rz = smp.tx;
      const hx = smp.tx * c.dir, hz = smp.tz * c.dir;
      dummy.position.set(smp.x + rx * c.lane * c.dir, smp.y + 0.04, smp.z + rz * c.lane * c.dir);
      dummy.rotation.set(0, Math.atan2(hx, hz), 0);
      dummy.scale.setScalar(c.scale);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      details.setMatrixAt(i, dummy.matrix);
      lights.setMatrixAt(i, dummy.matrix);
    }
    bodies.instanceMatrix.needsUpdate = true;
    details.instanceMatrix.needsUpdate = true;
    lights.instanceMatrix.needsUpdate = true;
  };
  update(0);

  return { group, carCount: count, update };
}
