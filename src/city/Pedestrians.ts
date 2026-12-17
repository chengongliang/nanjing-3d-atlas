import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';
import type { RoadPath } from './Roads';

export interface PedestrianAnchor { x: number; z: number; r: number; }
export interface PedestrianCapsule { ax: number; az: number; bx: number; bz: number; r: number; }
export interface PedestrianOptions {
  maxPedestrians?: number;
  hotspotRadius?: number;
  capsules?: PedestrianCapsule[];
}
export interface PedestrianResult {
  group: THREE.Group;
  pedestrianCount: number;
  umbrellaCount: number;
  routeCount: number;
  routeLength: number;
  update(dt: number): void;
  setRain(amount: number): void;
}

interface RunPoint { x: number; z: number; y: number; }
interface Run { points: RunPoint[]; cum: number[]; total: number; width: number; c: number; }
interface Walker {
  run: Run; s: number; dir: 1 | -1; offset: number; speed: number;
  color: THREE.Color; scale: number; phase: number;
}

const CLOTHES = [
  '#2f3a46', '#6d3b34', '#3c5a48', '#b0a38c', '#3d4f6b', '#8c5a4b', '#d0c7b5',
  '#574b3c', '#a23e36', '#456b7a', '#d6a45c', '#e4dfd4', '#7c4a60', '#405a5d',
];
const UMBRELLAS = ['#1f2832', '#27384b', '#7b2f33', '#b08a39', '#3d4b3f', '#6a6a68', '#a45a3f', '#2d4558'];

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

function walkerGeometry() {
  const clothes = mergeGeometries([
    boxPart(0.42, 0.66, 0.24, 0, 1.13, 0, '#ffffff'),
    boxPart(0.11, 0.5, 0.15, 0.275, 1.1, 0, '#ffffff'),
    boxPart(0.11, 0.5, 0.15, -0.275, 1.1, 0, '#ffffff'),
  ], false)!;
  const details = mergeGeometries([
    boxPart(0.16, 0.74, 0.18, 0.11, 0.42, 0, '#2a2f38'),
    boxPart(0.16, 0.74, 0.18, -0.11, 0.42, 0, '#2a2f38'),
    boxPart(0.18, 0.12, 0.28, 0.11, 0.08, 0.04, '#1f1c19'),
    boxPart(0.18, 0.12, 0.28, -0.11, 0.08, 0.04, '#1f1c19'),
    colored(new THREE.IcosahedronGeometry(0.17, 0).scale(0.95, 1.12, 0.95).translate(0, 1.62, 0), '#d6aa86'),
    boxPart(0.3, 0.15, 0.27, 0, 1.73, -0.01, '#2a211c'),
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
  const tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, tx, tz };
}

/**
 * Instanced pedestrians on the sidewalks of trunk / primary / secondary /
 * tertiary / minor roads around the landmarks. Two meshes (clothing + body
 * details) keep the whole crowd at two draw calls.
 */
export function buildPedestrians(
  roads: RoadData, paths: RoadPath[], terrain: Terrain, anchors: PedestrianAnchor[], opts: PedestrianOptions = {},
): PedestrianResult {
  const maxPeople = opts.maxPedestrians ?? 2000;
  const hotspot = opts.hotspotRadius ?? 380;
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
    if (path.bridge || path.c < 1 || path.c > 4) continue;
    const pts = path.xz;
    if (pts.length < 2) continue;
    const width = roads.widths[path.c] ?? 8;
    const lift = 0.1 + (7 - path.c) * 0.008;
    let run: RunPoint[] = [];
    let cum: number[] = [];
    let prev: RunPoint | null = null;
    const flush = () => {
      if (run.length >= 3 && cum[cum.length - 1] >= 24) {
        runs.push({ points: run, cum, total: cum[cum.length - 1], width, c: path.c });
        totalLength += cum[cum.length - 1];
      }
      run = []; cum = []; prev = null;
    };
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.01) continue;
      const n = Math.max(1, Math.ceil(len / 8));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (!nearHotspot(x, z) || excluded(x, z)) { flush(); continue; }
        const y = terrain.heightAt(x, z) + lift;
        if (!Number.isFinite(y)) { flush(); continue; }
        const p: RunPoint = { x, z, y };
        if (run.length && prev) cum.push(cum[cum.length - 1] + Math.hypot(x - prev.x, z - prev.z));
        else cum.push(0);
        run.push(p);
        prev = p;
      }
    }
    flush();
  }

  const group = new THREE.Group();
  group.name = 'pedestrians';
  if (!runs.length) return { group, pedestrianCount: 0, umbrellaCount: 0, routeCount: 0, routeLength: 0, update: () => undefined, setRain: () => undefined };

  const spacing = Math.max(18, Math.min(110, (totalLength * 2) / maxPeople));
  const rnd = rng(20261219);
  const walkers: Walker[] = [];
  for (const run of runs) {
    if (walkers.length >= maxPeople * 2) break;
    const half = run.width / 2;
    for (const dir of [1, -1] as const) {
      const phase = rnd() * spacing;
      for (let s = phase; s < run.total; s += spacing) {
        if (walkers.length >= maxPeople * 2) break;
        const offset = half + (dir > 0 ? 0.95 + rnd() * 0.35 : 1.45 + rnd() * 0.35);
        const child = rnd() < 0.08;
        walkers.push({
          run, s, dir, offset, speed: 0.95 + rnd() * 0.8,
          color: new THREE.Color(CLOTHES[Math.floor(rnd() * CLOTHES.length)]),
          scale: child ? 0.62 + rnd() * 0.12 : 0.92 + rnd() * 0.14,
          phase: rnd() * Math.PI * 2,
        });
      }
    }
  }
  if (walkers.length > maxPeople) {
    for (let i = walkers.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [walkers[i], walkers[j]] = [walkers[j], walkers[i]];
    }
    walkers.length = maxPeople;
  }

  const geos = walkerGeometry();
  const clothesMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const detailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
  const count = walkers.length;
  const clothes = new THREE.InstancedMesh(geos.clothes, clothesMat, count);
  const details = new THREE.InstancedMesh(geos.details, detailMat, count);
  const umbrellaGeo = mergeGeometries([
    colored(new THREE.ConeGeometry(0.78, 0.32, 8, 1, true).translate(0, 2.18, 0), '#ffffff'),
    colored(new THREE.CylinderGeometry(0.022, 0.03, 1.12, 5).translate(0.04, 1.55, 0), '#24282c'),
  ], false)!;
  const umbrellaMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.02, side: THREE.DoubleSide });
  const umbrellas = new THREE.InstancedMesh(umbrellaGeo, umbrellaMat, count);
  umbrellas.name = 'pedestrian-umbrellas';
  clothes.name = 'pedestrian-clothes';
  details.name = 'pedestrian-details';
  for (let i = 0; i < count; i++) clothes.setColorAt(i, walkers[i].color);
  if (clothes.instanceColor) clothes.instanceColor.needsUpdate = true;
  const urng = rng(20261223);
  const hasUmbrella: boolean[] = [];
  let umbrellaCount = 0;
  for (let i = 0; i < count; i++) {
    const on = urng() < 0.8;
    hasUmbrella.push(on);
    if (on) umbrellaCount++;
    umbrellas.setColorAt(i, new THREE.Color(UMBRELLAS[Math.floor(urng() * UMBRELLAS.length)]));
  }
  if (umbrellas.instanceColor) umbrellas.instanceColor.needsUpdate = true;
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < count; i++) umbrellas.setMatrixAt(i, zeroMatrix);
  umbrellas.instanceMatrix.needsUpdate = true;
  umbrellas.visible = false;
  for (const mesh of [clothes, details, umbrellas]) {
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }

  const dummy = new THREE.Object3D();
  const umbDummy = new THREE.Object3D();
  let rainAmount = 0;
  let time = 0;
  const update = (dt: number) => {
    time += dt;
    for (let i = 0; i < count; i++) {
      const w = walkers[i];
      w.s += w.speed * dt;
      if (w.s >= w.run.total) w.s %= w.run.total;
      const q = w.dir > 0 ? w.s : w.run.total - w.s;
      const smp = sampleRun(w.run, q === w.run.total ? 0 : q);
      const rx = -smp.tz, rz = smp.tx;
      const bob = Math.abs(Math.sin(time * 4.6 + w.phase)) * 0.035;
      dummy.position.set(smp.x + rx * w.offset * w.dir, smp.y + 0.02 + bob, smp.z + rz * w.offset * w.dir);
      const yaw = Math.atan2(smp.tx * w.dir, smp.tz * w.dir);
      dummy.rotation.set(0, yaw + Math.sin(time * 2.2 + w.phase) * 0.045, 0);
      dummy.scale.setScalar(w.scale);
      dummy.updateMatrix();
      clothes.setMatrixAt(i, dummy.matrix);
      details.setMatrixAt(i, dummy.matrix);
      if (umbrellas.visible && hasUmbrella[i]) {
        umbDummy.position.copy(dummy.position);
        umbDummy.rotation.set(Math.sin(time * 1.7 + w.phase) * 0.035, yaw, Math.sin(time * 2.3 + w.phase) * 0.06);
        umbDummy.scale.setScalar(w.scale);
        umbDummy.updateMatrix();
        umbrellas.setMatrixAt(i, umbDummy.matrix);
      }
    }
    clothes.instanceMatrix.needsUpdate = true;
    details.instanceMatrix.needsUpdate = true;
    if (umbrellas.visible) umbrellas.instanceMatrix.needsUpdate = true;
  };
  update(0);

  const setRain = (amount: number) => {
    rainAmount = Math.max(0, Math.min(1, amount));
    umbrellas.visible = rainAmount > 0.05;
  };
  void rainAmount;

  return { group, pedestrianCount: count, umbrellaCount, routeCount: runs.length, routeLength: Math.round(totalLength), update, setRain };
}
