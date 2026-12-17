import * as THREE from 'three';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';
import type { RoadPath } from './Roads';
import { createBikeGeometry } from './BikeGeometry';

export interface BikeAnchor { x: number; z: number; r: number; }
export interface BikeCapsule { ax: number; az: number; bx: number; bz: number; r: number; }
export interface BikeShareOptions {
  bikesPerHub?: number;
  capsules?: BikeCapsule[];
}
export interface BikeHub { x: number; z: number; anchor: number; }
export interface BikeShareResult {
  group: THREE.Group;
  bikeCount: number;
  hubCount: number;
  hubs: BikeHub[];
}

interface Candidate { x: number; z: number; y: number; tx: number; tz: number; c: number; half: number; }

const FRAME_COLORS = ['#2f7fb8', '#3c95c6', '#e2b338', '#dd7c35', '#3f9b7a', '#d7d4cb'];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Shared-bike rows parked on the sidewalks just outside the landmark cores.
 * One small row is placed at the nearest suitable road for each landmark,
 * making the static, two-mesh layer cheap enough for the mobile tier.
 */
export function buildBikeShare(
  roads: RoadData, paths: RoadPath[], terrain: Terrain, anchors: BikeAnchor[], opts: BikeShareOptions = {},
): BikeShareResult {
  const perHub = opts.bikesPerHub ?? 4;
  const capsules = opts.capsules ?? [];
  const group = new THREE.Group();
  group.name = 'bike-share';
  const hubs: BikeHub[] = [];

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
  const nearAny = (x: number, z: number) => {
    for (const a of anchors) {
      const dx = x - a.x, dz = z - a.z;
      if (dx * dx + dz * dz < (a.r + 140) * (a.r + 140)) return true;
    }
    return false;
  };

  const candidates: Candidate[] = [];
  for (const path of paths) {
    if (path.bridge || path.c < 1 || path.c > 4) continue;
    const pts = path.xz;
    if (pts.length < 2) continue;
    const half = (roads.widths[path.c] ?? 8) / 2;
    const lift = 0.1 + (7 - path.c) * 0.008;
    for (let i = 0; i < pts.length - 1; i++) {
      const ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      const n = Math.max(1, Math.ceil(len / 10));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const t = k / n;
        const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (excluded(x, z) || !nearAny(x, z)) continue;
        const y = terrain.heightAt(x, z) + lift;
        if (!Number.isFinite(y)) continue;
        candidates.push({ x, z, y, tx: (bx - ax) / len, tz: (bz - az) / len, c: path.c, half });
      }
    }
  }

  const rnd = rng(20261220);
  const bikes: { x: number; y: number; z: number; yaw: number; color: THREE.Color }[] = [];
  for (let ai = 0; ai < anchors.length; ai++) {
    const a = anchors[ai];
    const eligible: { cand: Candidate; d: number; score: number }[] = [];
    for (const cand of candidates) {
      const dx = cand.x - a.x, dz = cand.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d < a.r + 4 || d > a.r + 120) continue;
      eligible.push({ cand, d, score: d + (cand.c >= 4 ? 14 : 0) + rnd() * 6 });
    }
    eligible.sort((p, q) => p.score - q.score);
    let chosen: Candidate | null = null;
    for (const e of eligible) {
      if (hubs.some((h) => Math.hypot(h.x - e.cand.x, h.z - e.cand.z) < 28)) continue;
      chosen = e.cand; break;
    }
    if (!chosen) continue;
    const c = chosen;
    const nx = -c.tz, nz = c.tx;
    // Park on the sidewalk side that faces the landmark (with a fallback).
    const dot = (a.x - c.x) * nx + (a.z - c.z) * nz;
    const side = Math.abs(dot) > 1.5 ? Math.sign(dot) : (rnd() < 0.5 ? -1 : 1);
    const yaw = Math.atan2(nx * side, nz * side);
    const lateral = c.half + 1.35;
    hubs.push({ x: c.x, z: c.z, anchor: ai });
    for (let i = 0; i < perHub; i++) {
      const along = (i - (perHub - 1) / 2) * 0.68;
      bikes.push({
        x: c.x + c.tx * along + nx * side * lateral,
        y: c.y + 0.012,
        z: c.z + c.tz * along + nz * side * lateral,
        yaw: yaw + (rnd() - 0.5) * 0.06,
        color: new THREE.Color(FRAME_COLORS[Math.floor(rnd() * FRAME_COLORS.length)]),
      });
    }
  }

  if (bikes.length) {
    const geos = createBikeGeometry();
    const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
    const partsMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.15 });
    const frames = new THREE.InstancedMesh(geos.frame, frameMat, bikes.length);
    const parts = new THREE.InstancedMesh(geos.parts, partsMat, bikes.length);
    frames.name = 'bike-frames';
    parts.name = 'bike-parts';
    for (let i = 0; i < bikes.length; i++) frames.setColorAt(i, bikes[i].color);
    if (frames.instanceColor) frames.instanceColor.needsUpdate = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bikes.length; i++) {
      const b = bikes[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, (rnd() - 0.5) * 0.06);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      frames.setMatrixAt(i, dummy.matrix);
      parts.setMatrixAt(i, dummy.matrix);
    }
    frames.instanceMatrix.needsUpdate = true;
    parts.instanceMatrix.needsUpdate = true;
    for (const mesh of [frames, parts]) {
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      group.add(mesh);
    }
  }

  return { group, bikeCount: bikes.length, hubCount: hubs.length, hubs };
}
