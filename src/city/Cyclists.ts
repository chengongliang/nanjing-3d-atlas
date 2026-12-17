import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';
import type { RoadPath } from './Roads';
import { createBikeGeometry, bikeColored, bikeBoxPart } from './BikeGeometry';

export interface CyclistAnchor { x: number; z: number; r: number; }
export interface CyclistCapsule { ax: number; az: number; bx: number; bz: number; r: number; }
export interface CyclistOptions {
  maxCyclists?: number;
  hotspotRadius?: number;
  capsules?: CyclistCapsule[];
}
export interface CyclistResult {
  group: THREE.Group;
  cyclistCount: number;
  routeCount: number;
  routeLength: number;
  update(dt: number): void;
}

interface RunPoint { x: number; z: number; y: number; }
interface Run { points: RunPoint[]; cum: number[]; total: number; width: number; }
interface Rider {
  run: Run; s: number; dir: 1 | -1; lateral: number; speed: number;
  frameColor: THREE.Color; clothColor: THREE.Color; phase: number;
}

const FRAME_COLORS = ['#2f7fb8', '#3c95c6', '#e2b338', '#dd7c35', '#3f9b7a', '#d7d4cb'];
const CLOTHES = ['#2f3a46', '#6d3b34', '#3c5a48', '#b0a38c', '#3d4f6b', '#8c5a4b', '#d0c7b5', '#574b3c', '#a23e36', '#456b7a'];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function riderGeometry() {
  const rotateX = (geo: THREE.BufferGeometry, angle: number) => geo.rotateX(angle);
  // Tintable clothing.
  const clothes = mergeGeometries([
    bikeColored(rotateX(new THREE.BoxGeometry(0.38, 0.58, 0.24), -0.25).translate(0, 1.33, 0.02), '#ffffff'),
    bikeColored(rotateX(new THREE.BoxGeometry(0.11, 0.42, 0.13), -0.85).translate(0.25, 1.3, 0.2), '#ffffff'),
    bikeColored(rotateX(new THREE.BoxGeometry(0.11, 0.42, 0.13), -0.85).translate(-0.25, 1.3, 0.2), '#ffffff'),
  ], false)!;
  const details = mergeGeometries([
    bikeColored(new THREE.BoxGeometry(0.15, 0.58, 0.15).translate(0.12, 0.7, 0.02), '#2a2f38'),
    bikeColored(new THREE.BoxGeometry(0.15, 0.58, 0.15).translate(-0.12, 0.7, 0.02), '#2a2f38'),
    bikeColored(new THREE.IcosahedronGeometry(0.17, 0).scale(0.95, 1.12, 0.95).translate(0, 1.73, 0.06), '#d6aa86'),
    bikeBoxPart(0.3, 0.14, 0.27, 0, 1.84, 0.02, '#2a211c'),
  ], false)!;
  return { clothes, details };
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
  return {
    x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    tx: (b.x - a.x) / seg, tz: (b.z - a.z) / seg,
  };
}

/**
 * Cycling commuters riding along the curb lane of trunk / primary / secondary
 * roads around the landmarks. Four InstancedMeshes (frame, dark parts, rider
 * clothes, rider details) keep the whole layer at four draw calls.
 */
export function buildCyclists(
  roads: RoadData, paths: RoadPath[], terrain: Terrain, anchors: CyclistAnchor[], opts: CyclistOptions = {},
): CyclistResult {
  const maxCyclists = opts.maxCyclists ?? 600;
  const hotspot = opts.hotspotRadius ?? 300;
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
  let totalLength = 0;
  for (const path of paths) {
    if (path.bridge || path.c < 1 || path.c > 3) continue;
    const pts = path.xz;
    if (pts.length < 2) continue;
    const width = roads.widths[path.c] ?? 8;
    const lift = 0.26 + (7 - path.c) * 0.012;
    let run: RunPoint[] = [];
    let cum: number[] = [];
    let prev: RunPoint | null = null;
    const flush = () => {
      if (run.length >= 3 && cum[cum.length - 1] >= 30) {
        runs.push({ points: run, cum, total: cum[cum.length - 1], width });
        totalLength += cum[cum.length - 1];
      }
      run = []; cum = []; prev = null;
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const n = Math.max(1, Math.ceil(len / 9));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!nearHotspot(x, z) || excluded(x, z)) { flush(); continue; }
        const y = terrain.heightAt(x, z) + lift;
        if (!Number.isFinite(y)) { flush(); continue; }
        const p = { x, z, y };
        if (run.length && prev) cum.push(cum[cum.length - 1] + Math.hypot(x - prev.x, z - prev.z));
        else cum.push(0);
        run.push(p); prev = p;
      }
    }
    flush();
  }

  const group = new THREE.Group();
  group.name = 'cyclists';
  if (!runs.length) return { group, cyclistCount: 0, routeCount: 0, routeLength: 0, update: () => undefined };

  const spacing = Math.max(22, Math.min(120, (totalLength * 2) / maxCyclists));
  const rnd = rng(20261221);
  const riders: Rider[] = [];
  for (const run of runs) {
    if (riders.length >= maxCyclists * 2) break;
    const half = run.width / 2;
    for (const dir of [1, -1] as const) {
      const phase = rnd() * spacing;
      for (let s = phase; s < run.total; s += spacing) {
        if (riders.length >= maxCyclists * 2) break;
        riders.push({
          run, s, dir, lateral: Math.max(1.6, half - 1.05 - rnd() * 0.25), speed: 4.2 + rnd() * 2.0,
          frameColor: new THREE.Color(FRAME_COLORS[Math.floor(rnd() * FRAME_COLORS.length)]),
          clothColor: new THREE.Color(CLOTHES[Math.floor(rnd() * CLOTHES.length)]),
          phase: rnd() * Math.PI * 2,
        });
      }
    }
  }
  if (riders.length > maxCyclists) {
    for (let i = riders.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [riders[i], riders[j]] = [riders[j], riders[i]];
    }
    riders.length = maxCyclists;
  }

  const count = riders.length;
  const bike = createBikeGeometry();
  const rider = riderGeometry();
  const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
  const partsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.15 });
  const clothesMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 });
  const detailsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 });
  const frames = new THREE.InstancedMesh(bike.frame, frameMat, count);
  const parts = new THREE.InstancedMesh(bike.parts, partsMat, count);
  const clothes = new THREE.InstancedMesh(rider.clothes, clothesMat, count);
  const details = new THREE.InstancedMesh(rider.details, detailsMat, count);
  frames.name = 'cyclist-frames';
  parts.name = 'cyclist-parts';
  clothes.name = 'cyclist-clothes';
  details.name = 'cyclist-details';
  for (let i = 0; i < count; i++) {
    frames.setColorAt(i, riders[i].frameColor);
    clothes.setColorAt(i, riders[i].clothColor);
  }
  if (frames.instanceColor) frames.instanceColor.needsUpdate = true;
  if (clothes.instanceColor) clothes.instanceColor.needsUpdate = true;
  for (const mesh of [frames, parts, clothes, details]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  const dummy = new THREE.Object3D();
  let time = 0;
  const update = (dt: number) => {
    time += dt;
    for (let i = 0; i < count; i++) {
      const r = riders[i];
      r.s += r.speed * dt;
      if (r.s >= r.run.total) r.s %= r.run.total;
      const q = r.dir > 0 ? r.s : r.run.total - r.s;
      const smp = sampleRun(r.run, q === r.run.total ? 0 : q);
      const rx = -smp.tz, rz = smp.tx;
      dummy.position.set(smp.x + rx * r.lateral * r.dir, smp.y + 0.02, smp.z + rz * r.lateral * r.dir);
      dummy.rotation.set(0, Math.atan2(smp.tx * r.dir, smp.tz * r.dir) + Math.sin(time * 2.5 + r.phase) * 0.04, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      frames.setMatrixAt(i, dummy.matrix);
      parts.setMatrixAt(i, dummy.matrix);
      clothes.setMatrixAt(i, dummy.matrix);
      details.setMatrixAt(i, dummy.matrix);
    }
    frames.instanceMatrix.needsUpdate = true;
    parts.instanceMatrix.needsUpdate = true;
    clothes.instanceMatrix.needsUpdate = true;
    details.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, cyclistCount: count, routeCount: runs.length, routeLength: Math.round(totalLength), update };
}
