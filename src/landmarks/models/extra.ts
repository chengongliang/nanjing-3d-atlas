import * as THREE from 'three';
import { ll } from '../../config';
import {
  standard, glowMat, addBox, addCylinder, addSphere, addCone, addSign, buildHall, buildPaifang, buildPagoda,
  createHipRoof, createRadialRoof, addTree, makeInstancedSpheres, BoxBatch, buildStonePathMesh,
} from '../kit';
import type { BuildContext, LandmarkBuildResult } from '../types';

const YELLOW = '#c79a35';
const GREY_ROOF = '#4b4e4f';
const RED_WALL = '#a73a2c';
const CREAM = '#e7dfd0';

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

interface LocalSite {
  x: number; z: number; c: number; s: number; gy: (lx: number, lz: number) => number;
  toWorld: (lx: number, lz: number) => [number, number];
  root: THREE.Group; outer: THREE.Group;
}
function makeSite(ctx: BuildContext, lon: number, lat: number, theta = 0): LocalSite {
  const terrain = ctx.terrain; const [x, z] = ll(lon, lat); const c = Math.cos(theta), s = Math.sin(theta);
  const root = new THREE.Group(); root.position.set(x, 0, z); root.rotation.y = theta;
  const outer = new THREE.Group(); outer.add(root);
  const toWorld = (lx: number, lz: number): [number, number] => [x + lx * c + lz * s, z - lx * s + lz * c];
  const gy = (lx: number, lz: number) => { const [wx, wz] = toWorld(lx, lz); return terrain.heightAt(wx, wz); };
  return { x, z, c, s, gy, toWorld, root, outer };
}

function path(outer: THREE.Group, site: LocalSite, terrain: BuildContext['terrain'], localPts: [number, number][], width: number, color: string, yOff = 0.16) {
  const worldPts = localPts.map(([lx, lz]) => site.toWorld(lx, lz));
  const m = buildStonePathMesh(worldPts, width, terrain, color, yOff);
  outer.add(m);
  return m;
}

/** Traditional Jiangnan shop house. depth runs along local X (towards the street), widthZ along the street. */
function shopHouse(parent: THREE.Object3D, site: LocalSite, x: number, z: number, depth: number, widthZ: number, height: number, opts: {
  face: 1 | -1; wall: string; roof: string; twoStory?: boolean; brick?: string; door?: string; shopSign?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const base = site.gy(x, z) - 0.25;
  g.position.set(x, base, z);
  const wallMat = standard(opts.wall, { roughness: 0.88 });
  const brickMat = standard(opts.brick ?? '#8f7d69', { roughness: 0.92 });
  const roofMat = standard(opts.roof, { roughness: 0.7, metalness: 0.08, side: THREE.DoubleSide });
  const woodMat = standard('#573a2a', { roughness: 0.72 });
  const glassMat = standard('#24333a', { roughness: 0.35, metalness: 0.25 });
  const foundation = 1.1;
  addBox(g, depth + 0.25, foundation, widthZ + 0.25, brickMat, 0, foundation / 2, 0);
  addBox(g, depth, height, widthZ, wallMat, 0, foundation + height / 2, 0);
  // timber band and ground-floor shopfront facing the street
  addBox(g, depth + 0.08, 0.32, widthZ + 0.08, woodMat, 0, foundation + height * 0.5, 0);
  const fx = opts.face * (depth / 2 + 0.055);
  const doorW = Math.min(2.4, widthZ * 0.32);
  const doorH = Math.min(2.9, height * 0.52);
  addBox(g, 0.12, doorH, doorW, standard(opts.door ?? '#3e2419', { roughness: 0.75 }), fx, foundation + doorH / 2, widthZ * 0.22);
  addBox(g, 0.1, doorH * 0.82, doorW * 0.8, glassMat, fx, foundation + doorH * 0.58, -widthZ * 0.2);
  addBox(g, 0.14, 0.12, widthZ * 0.78, woodMat, opts.face * (depth / 2 + 0.12), foundation + doorH + 0.25, 0);
  if (opts.twoStory) {
    // lattice windows upstairs + narrow timber balcony
    addBox(g, 0.14, 1.55, widthZ * 0.64, glassMat, fx, foundation + height * 0.7, 0);
    addBox(g, 0.75, 0.14, widthZ * 0.8, woodMat, opts.face * (depth / 2 + 0.4), foundation + height * 0.58, 0);
    for (let k = -2; k <= 2; k++) addBox(g, 0.1, 0.85, 0.1, woodMat, opts.face * (depth / 2 + 0.74), foundation + height * 0.58 + 0.48, k * widthZ * 0.17);
    addBox(g, 0.1, 0.1, widthZ * 0.74, woodMat, opts.face * (depth / 2 + 0.74), foundation + height * 0.58 + 0.9, 0);
  }
  // roof, eave strip, horse-head gables (马头墙)
  const roof = createHipRoof({ width: depth + 1.35, depth: widthZ + 1.35, height: Math.min(2.1, Math.max(1.3, Math.min(depth, widthZ) * 0.28)), color: opts.roof, lift: 0.42, ornaments: false, roughness: 0.68, metalness: 0.1 });
  roof.position.y = foundation + height + 0.25; g.add(roof);
  addBox(g, depth + 1.25, 0.16, widthZ + 1.25, standard('#3a3530', { roughness: 0.85 }), 0, foundation + height + 0.17, 0);
  for (const s of [-1, 1]) {
    addBox(g, depth * 0.92, height * 0.32, 0.22, wallMat, 0, foundation + height + height * 0.16, s * (widthZ / 2 + 0.03));
    addBox(g, depth * 0.6, height * 0.18, 0.24, wallMat, 0, foundation + height + height * 0.4, s * (widthZ / 2 + 0.03));
    addBox(g, depth * 1.0, 0.16, 0.42, standard('#4a4640', { roughness: 0.8 }), 0, foundation + height + height * 0.32, s * (widthZ / 2 + 0.03));
    addBox(g, depth * 0.68, 0.14, 0.44, standard('#4a4640', { roughness: 0.8 }), 0, foundation + height + height * 0.49, s * (widthZ / 2 + 0.03));
  }
  if (opts.shopSign) {
    const sx = opts.face * (depth / 2 + 0.2);
    addSign(g, opts.shopSign, 0.72, sx, foundation + doorH + 0.85, -widthZ * 0.05, { fontSize: 96, color: '#f5ddad', background: '#2f2118', border: '#b58f4f', padding: 26, letterSpacing: 0.08, rotationY: opts.face * Math.PI / 2 });
  }
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// 紫金山 · 头陀岭 (summit lookout)
// ---------------------------------------------------------------------------
export function buildZijinMountain(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.8372, 32.0726);
  const { root, gy, outer } = site; outer.name = 'zijin-mountain';
  const stone = standard('#c6beaf', { roughness: 0.92 });
  const rock = standard('#8f8d82', { roughness: 0.96 });
  const red = standard('#9b3326', { roughness: 0.65 });
  const tile = standard('#474a48', { roughness: 0.62, metalness: 0.1 });
  const gold = standard('#c9a45a', { roughness: 0.35, metalness: 0.55 });
  const baseY = gy(0, 0);

  // Summit terrace and a short stairway climbing from the south.
  addCylinder(root, 15.5, 17.5, 5.0, 28, stone, 0, baseY - 1.6, 0, undefined, false);
  addCylinder(root, 14.5, 15.0, 0.55, 28, standard('#dbd4c6', { roughness: 0.9 }), 0, baseY + 0.72, 0);
  for (let i = 0; i < 7; i++) {
    const lz = 17 + i * 1.3; const y = gy(0, lz);
    addBox(root, 10 - i * 0.7, 0.5, 1.4, stone, 0, y + 0.25 + (6 - i) * 0.1, lz);
  }
  // Path from the terrace down the southern shoulder to the woodland trail.
  path(outer, site, terrain, [[0, 26], [2, 46], [8, 72], [3, 102], [-6, 132]], 3.4, '#b9b0a0', 0.14);

  // Octagonal viewing pavilion (头陀岭).
  const pav = new THREE.Group(); pav.position.set(0, baseY + 1.0, 0); root.add(pav);
  addCylinder(pav, 4.8, 5.0, 0.6, 8, stone, 0, 0.3, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    addCylinder(pav, 0.18, 0.22, 4.4, 8, red, Math.cos(a) * 4.2, 2.6, Math.sin(a) * 4.2);
    addBox(pav, 3.0, 0.32, 0.28, red, Math.cos(a) * 4.2, 0.92, Math.sin(a) * 4.2, { y: -a });
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.15, 0.16, 6, 8), red);
  ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 8; ring.position.y = 4.9; pav.add(ring);
  const roof = createRadialRoof(0.3, 6.7, 3.1, '#444946', { sides: 8, lift: 0.8, metalness: 0.18, roughness: 0.62 });
  roof.position.y = 5.35; pav.add(roof);
  addCylinder(pav, 0.25, 0.42, 1.1, 8, gold, 0, 8.65, 0);
  addSphere(pav, 0.42, gold, 0, 9.5, 0, 8, 6);
  addSign(pav, '頭陀嶺', 0.78, 0, 4.15, 4.35, { fontSize: 96, color: '#f2dfb0', background: '#2d2b25', border: '#b99757', padding: 24, letterSpacing: 0.12 });
  // A wooden rail around the terrace edge.
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    addCylinder(root, 0.07, 0.09, 1.15, 6, standard('#4a3c2e', { roughness: 0.8 }), Math.cos(a) * 14.2, baseY + 1.55, Math.sin(a) * 14.2);
  }
  for (let k = 0; k < 16; k += 4) {
    const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 4) / 16) * Math.PI * 2;
    const mid = (a0 + a1) / 2;
    addBox(root, 11.4, 0.1, 0.12, standard('#4a3c2e', { roughness: 0.8 }), Math.cos(mid) * 14.2, baseY + 2.05, Math.sin(mid) * 14.2, { y: -mid + Math.PI / 2 });
  }
  // Summit stele.
  addBox(root, 2.1, 3.4, 0.9, stone, 7.2, baseY + 2.9, 10.2);
  addBox(root, 2.7, 0.5, 1.5, standard('#aaa397', { roughness: 0.92 }), 7.2, baseY + 1.35, 10.2);
  addSign(root, '紫金山', 1.05, 7.2, baseY + 3.1, 10.68, { fontSize: 108, color: '#3f3a31', padding: 22, letterSpacing: 0.16 });
  addSign(root, '頭陀嶺 · 425m', 0.42, 7.2, baseY + 2.2, 10.68, { fontSize: 72, color: '#5e5648', padding: 20, letterSpacing: 0.06 });

  // Rock outcrops and a forested summit.
  const r = rng(8801);
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2, d = 15 + r() * 26; const lx = Math.cos(a) * d, lz = Math.sin(a) * d;
    addSphere(root, 1.4 + r() * 2.8, rock, lx, gy(lx, lz) + 0.4 + r() * 0.8, lz, 7, 5, [1.5, 0.8 + r() * 0.5, 1.2]);
  }
  const greens = ['#355e44', '#3d684b', '#446f50', '#2f5740', '#4f7652', '#a67a3f', '#9a5a35'];
  for (let i = 0; i < 420; i++) {
    const a = r() * Math.PI * 2, d = 16 + Math.sqrt(r()) * 260; const lx = Math.cos(a) * d, lz = Math.sin(a) * d;
    if (Math.hypot(lx, lz) < 30) continue;
    if (Math.abs(lx) < 5 && lz > 10 && lz < 130) continue;
    addTree(root, lx, gy(lx, lz) - 0.3, lz, 9 + r() * 10, greens[Math.floor(r() * greens.length)], r() < 0.45 ? 1 : 0);
  }
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 朝天宫
// ---------------------------------------------------------------------------
export function buildChaotianGong(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.77033, 32.03658);
  const { root, gy, outer } = site; outer.name = 'chaotian-gong';
  const stone = standard('#c8c0b2', { roughness: 0.92 });
  const stoneLight = standard('#d8d2c5', { roughness: 0.88 });
  const redWall = standard(RED_WALL, { roughness: 0.84 });
  const tileCap = standard('#4b4e4f', { roughness: 0.62, metalness: 0.10 });
  const yellow = '#c79a35';
  const windowWarm = glowMat('#7d5327', '#ffb45a', 1.6, 0.03, { roughness: 0.55 });
  const addWarmWindows = (hall: THREE.Group, width: number, depth: number, wh: number, platformH: number, doubleEave = false, roofHeight = 0) => {
    for (const s of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        addBox(hall, width * 0.095, wh * 0.3, 0.05, windowWarm, s * width * (0.22 + k * 0.16), platformH + wh * 0.58, depth / 2 + 0.135);
      }
    }
    const doorH = wh * 0.62, doorW = Math.min(width * 0.24, 3.6);
    addBox(hall, doorW * 0.72, doorH * 0.82, 0.05, windowWarm, 0, platformH + doorH * 0.45, depth / 2 + 0.15);
    if (doubleEave) {
      const eaveY = platformH + wh + 0.3, lowerH = roofHeight * 0.78;
      const upperW = width * 0.68, upperD = depth * 0.66, upperH = wh * 0.46, upperY = eaveY + lowerH * 0.42;
      for (const s of [-1, 1]) addBox(hall, upperW * 0.13, upperH * 0.32, 0.05, windowWarm, s * upperW * 0.22, upperY + upperH * 0.58, upperD / 2 + 0.11);
    }
  };

  // axis paving and stairs from the palace gate down to the street
  path(outer, site, terrain, [[0, 104], [0, 86], [0, 66], [0, 44], [0, 20], [0, -8], [0, -50]], 10, '#c5bdaf', 0.16);
  addBox(root, 46, 0.3, 20, stone, 0, gy(0, 46) + 0.1, 46);
  addBox(root, 58, 0.3, 28, stone, 0, gy(0, 14) + 0.1, 14);

  // 棂星门 (stone archway)
  const lingxing = buildPaifang({ width: 25, height: 12.5, bays: 3, columnColor: '#d7d1c4', beamColor: '#cec7b9', roofColor: '#3d6f79', columnRadius: 0.55, roofHeight: 1.25, baseColor: '#bdb6a8', plaque: '欞星門', plaqueColors: { background: '#21474f', border: '#d1ae65', color: '#f5dfa5' } });
  lingxing.position.set(0, gy(0, 72) + 0.15, 72); root.add(lingxing);

  // 大成门
  const gate = buildHall({ width: 27, depth: 12, wallHeight: 6.6, platformHeight: 2.0, wallColor: '#b8402f', columnColor: '#8a2b1f', roofColor: yellow, roofHeight: 5.2, overhang: 2.3, columns: 8, lift: 1.8, friezeColor: '#64271b', doorColor: '#4b2118', windowColor: '#3d1b14', roofRoughness: 0.42, roofMetalness: 0.3, baseColor: '#d4cdbf' });
  gate.position.set(0, gy(0, 46) + 0.15, 46); root.add(gate);
  addSign(gate, '朝天宮', 1.35, 0, 2.0 + 6.6 * 0.8, 12 / 2 + 0.42, { fontSize: 112, color: '#f7e1a6', background: '#3b291b', border: '#c9a45a', padding: 26, letterSpacing: 0.16 });
  for (const dx of [-3.9, 3.9]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.8), standard('#1b1410', { roughness: 0.9 })); a.position.set(dx, 2.1, 6.08); gate.add(a); }
  addWarmWindows(gate, 27, 12, 6.6, 2.0);

  // 大成殿
  const dcd = buildHall({ width: 33, depth: 19, wallHeight: 9.4, platformHeight: 2.6, wallColor: '#b33c2c', columnColor: '#8a2b1f', roofColor: yellow, roofHeight: 8.4, overhang: 2.7, doubleEave: true, columns: 11, lift: 2.3, friezeColor: '#64271b', doorColor: '#4a2118', windowColor: '#3d1b14', roofRoughness: 0.4, roofMetalness: 0.32, baseColor: '#d6cfc1' });
  dcd.position.set(0, gy(0, 12) + 0.15, 12); root.add(dcd);
  addSign(dcd, '大成殿', 1.3, 0, 2.6 + 9.4 * 0.78, 19 / 2 + 0.42, { fontSize: 110, color: '#f7e1a6', background: '#3b291b', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });
  for (const dx of [-4.8, 4.8]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 5.8), standard('#1b1410', { roughness: 0.9 })); a.position.set(dx, 2.7, 9.58); dcd.add(a); }
  addWarmWindows(dcd, 33, 19, 9.4, 2.6, true, 8.4);

  // 崇圣殿
  const cheng = buildHall({ width: 25, depth: 13, wallHeight: 7.4, platformHeight: 2.1, wallColor: '#b33c2c', columnColor: '#8a2b1f', roofColor: yellow, roofHeight: 5.8, overhang: 2.1, columns: 8, lift: 1.8, friezeColor: '#64271b', doorColor: '#4a2118', windowColor: '#3d1b14', roofRoughness: 0.42, roofMetalness: 0.28, baseColor: '#d4cdbf' });
  cheng.position.set(0, gy(0, -32) + 0.15, -32); root.add(cheng);
  addSign(cheng, '崇聖殿', 1.1, 0, 2.1 + 7.4 * 0.79, 13 / 2 + 0.42, { fontSize: 106, color: '#f7e1a6', background: '#3b291b', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });
  addWarmWindows(cheng, 25, 13, 7.4, 2.1);

  // 敬一亭 (two small pavilions)
  for (const s of [-1, 1]) {
    const pav = buildHall({ width: 6.2, depth: 6.2, wallHeight: 3.6, platformHeight: 0.9, wallColor: '#b03b2b', columnColor: '#8a2b1f', roofColor: yellow, roofHeight: 3.2, overhang: 1.25, columns: 4, lift: 1.0, pyramid: true, steps: false, friezeColor: '#64271b', doorColor: '#4a2118', windowColor: '#3d1b14', roofRoughness: 0.42, roofMetalness: 0.3, baseColor: '#d4cdbf' });
    pav.position.set(s * 27, gy(s * 27, -10) + 0.15, -10); root.add(pav);
    addWarmWindows(pav, 6.2, 6.2, 3.6, 0.9);
  }
  // side galleries
  for (const s of [-1, 1]) {
    const wing = buildHall({ width: 30, depth: 8, wallHeight: 5.2, platformHeight: 0.6, wallColor: '#e2d9c6', columnColor: '#993327', roofColor: '#4b4e4f', roofHeight: 3.5, overhang: 1.4, columns: 8, steps: false, friezeColor: '#5e2b1f', doorColor: '#4a2219', windowColor: '#3c2019', roofRoughness: 0.55, roofMetalness: 0.15 });
    wing.position.set(s * 32, gy(s * 32, 22) + 0.2, 22); wing.rotation.y = s * Math.PI / 2; root.add(wing);
    addWarmWindows(wing, 30, 8, 5.2, 0.6);
  }

  // courtyard bronze censer, stone guardian lions and eave lanterns
  const bronze = standard('#5e4d36', { roughness: 0.42, metalness: 0.52 });
  const censorY = gy(0, 31);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    addCylinder(root, 0.32, 0.4, 1.75, 8, bronze, Math.cos(a) * 0.95, censorY + 0.88, 31 + Math.sin(a) * 0.95);
  }
  addCylinder(root, 1.2, 1.48, 1.65, 14, bronze, 0, censorY + 2.2, 31);
  addCylinder(root, 1.52, 1.52, 0.32, 16, bronze, 0, censorY + 3.12, 31);
  addCylinder(root, 1.2, 1.2, 0.12, 16, standard('#28211a', { roughness: 0.8 }), 0, censorY + 3.3, 31);
  for (const s of [-1, 1]) addBox(root, 0.2, 0.92, 0.26, bronze, s * 1.32, censorY + 3.85, 31);
  for (const s of [-1, 1]) {
    const lx = s * 9.2, lz = 59, ly = gy(lx, lz);
    addBox(root, 2.3, 0.35, 1.7, stoneLight, lx, ly + 0.17, lz);
    addBox(root, 1.8, 1.25, 1.15, stoneLight, lx, ly + 0.97, lz);
    addSphere(root, 0.62, stoneLight, lx, ly + 1.92, lz - 0.25, 10, 8, [1, 0.95, 1.32]);
    addSphere(root, 0.5, stoneLight, lx, ly + 2.42, lz + 0.38, 10, 8, [1, 1.15, 1]);
    addSphere(root, 0.34, stoneLight, lx, ly + 2.85, lz + 0.48, 8, 6);
    for (const dx of [-0.33, 0.33]) {
      addCylinder(root, 0.16, 0.2, 0.9, 7, stoneLight, lx + dx, ly + 1.78, lz + 0.55);
      addSphere(root, 0.21, stoneLight, lx + dx, ly + 1.3, lz + 0.68, 7, 5);
    }
    addCylinder(root, 0.13, 0.16, 0.75, 6, stoneLight, lx, ly + 2.4, lz - 0.7, { x: -0.5 });
  }
  const redLantern = glowMat('#b83322', '#e02a14', 1.8, 0.12);
  const lanternCord = standard('#3b2e24', { roughness: 0.7 });
  const addEaveLanterns = (obj: THREE.Object3D, xs: number[], y: number, z: number) => {
    for (const lx of xs) {
      addCylinder(obj, 0.03, 0.03, 0.7, 5, lanternCord, lx, y + 0.55, z);
      addSphere(obj, 0.36, redLantern, lx, y, z, 8, 6, [1, 1.25, 1]);
    }
  };
  addEaveLanterns(gate, [-9.5, -5.2, 5.2, 9.5], 8.15, 7.25);
  addEaveLanterns(dcd, [-12, -6.6, 6.6, 12], 11.7, 10.95);
  addEaveLanterns(cheng, [-9.2, -4.8, 4.8, 9.2], 9.1, 7.45);

  // red perimeter walls with grey tile caps
  for (const s of [-1, 1]) {
    addBox(root, 1.0, 4.0, 110, redWall, s * 47, gy(s * 47, 0) + 2.3, 10);
    addBox(root, 1.6, 0.45, 111, tileCap, s * 47, gy(s * 47, 0) + 4.45, 10);
  }
  addBox(root, 95, 4.0, 1.0, redWall, 0, gy(0, -58) + 2.3, -58);
  addBox(root, 96, 0.45, 1.6, tileCap, 0, gy(0, -58) + 4.45, -58);
  for (const s of [-1, 1]) {
    addBox(root, 33, 4.0, 1.0, redWall, s * 31, gy(s * 31, 64) + 2.3, 64);
    addBox(root, 34, 0.45, 1.6, tileCap, s * 31, gy(s * 31, 64) + 4.45, 64);
  }

  // Forecourt paving, side lawns and tree-lined approach: the clearing is a
  // deliberate temple precinct rather than a bare omission in the city fabric.
  const lawn = standard('#4b7351', { roughness: 0.95 });
  addBox(root, 64, 0.18, 38, stone, 0, gy(0, 85) + 0.06, 85);
  for (const s of [-1, 1]) addBox(root, 22, 0.16, 34, lawn, s * 47, gy(s * 47, 86) + 0.06, 86);
  const plazaY = gy(0, 85) + 0.15;
  const addStele = (lx: number, lz: number, text: string) => {
    addBox(root, 3.0, 0.5, 1.6, stone, lx, plazaY + 0.25, lz);
    addBox(root, 2.1, 4.2, 0.56, stoneLight, lx, plazaY + 2.65, lz);
    addBox(root, 2.5, 0.4, 0.75, stone, lx, plazaY + 4.9, lz);
    addBox(root, 1.7, 0.35, 0.4, stoneLight, lx, plazaY + 5.24, lz);
    addSign(root, text, 2.55, lx, plazaY + 2.65, lz + 0.295, { fontSize: 92, color: '#4d3924', padding: 8, vertical: true, letterSpacing: 0.04 });
  };
  addStele(-15, 89, '德配天地');
  addStele(15, 89, '道冠古今');
  const addHuabiao = (lx: number, lz: number) => {
    addBox(root, 2.4, 0.45, 2.4, stone, lx, plazaY + 0.225, lz);
    addBox(root, 1.6, 0.8, 1.6, stoneLight, lx, plazaY + 0.85, lz);
    addCylinder(root, 0.38, 0.5, 7.0, 10, stoneLight, lx, plazaY + 4.75, lz);
    addBox(root, 3.0, 0.3, 0.4, stoneLight, lx, plazaY + 7.35, lz);
    addBox(root, 0.4, 0.3, 3.0, stoneLight, lx, plazaY + 7.75, lz);
    addSphere(root, 0.4, stoneLight, lx, plazaY + 8.35, lz, 8, 6);
    addCone(root, 0.28, 0.9, 8, stoneLight, lx, plazaY + 8.9, lz);
  };
  addHuabiao(-11, 99);
  addHuabiao(11, 99);
  for (const s of [-1, 1]) {
    [-44, -31, -18, -5, 8, 21, 34, 58].forEach((z, i) => {
      addTree(root, s * 22, gy(s * 22, z) - 0.2, z, 8.5 + (i % 3), i % 2 ? '#365e44' : '#c19b3f', i % 3 === 0 ? 1 : 0);
    });
    [-40, -18, 4, 26, 48].forEach((z, i) => {
      addTree(root, s * 53, gy(s * 53, z) - 0.2, z, 9 + (i % 2), i % 2 ? '#3d684b' : '#c19b3f', 0);
    });
    [74, 84, 94, 102].forEach((z, i) => {
      addTree(root, s * 40, gy(s * 40, z) - 0.2, z, 8.5 + (i % 2), i % 2 ? '#c19b3f' : '#3d684b', 0);
    });
  }
  [-36, -18, 0, 18, 36].forEach((lx, i) => {
    addTree(root, lx, gy(lx, -68) - 0.2, -68, 9 + (i % 2), i % 2 ? '#3d684b' : '#b17c31', 0);
  });

  // trees, mostly ginkgo and cypress, and warm courtyard lanterns
  const r = rng(7711);
  const greens = ['#c19b3f', '#b17c31', '#d2b05b', '#365e44', '#3d684b', '#4a7554'];
  for (let i = 0; i < 70; i++) {
    const lx = (r() - 0.5) * 150, lz = (r() - 0.5) * 165 - 2;
    if (Math.abs(lx) < 34 && lz > -46 && lz < 62) continue;
    if (Math.abs(lx) > 45 && Math.abs(lz) < 55) continue;
    addTree(root, lx, gy(lx, lz) - 0.2, lz, 8 + r() * 8, greens[Math.floor(r() * greens.length)], r() < 0.35 ? 1 : 0);
  }
  const lamps: [number, number, number][] = [];
  for (const z of [92, 80, 68, 56, 40, 24, 4, -12]) for (const s of [-1, 1]) {
    addCylinder(root, 0.08, 0.12, 3.4, 6, standard('#403c36', { roughness: 0.6, metalness: 0.3 }), s * 6.5, gy(s * 6.5, z) + 1.9, z);
    lamps.push([s * 6.5, gy(s * 6.5, z) + 3.75, z]);
  }
  makeInstancedSpheres(root, lamps, 0.22, glowMat('#ffe3b6', '#ffc375', 3.0, 0.16));
  void stoneLight;
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 老门东
// ---------------------------------------------------------------------------
export function buildLaomendong(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.78226, 32.01347, 0.06);
  const { root, gy, outer } = site; outer.name = 'laomendong';

  path(outer, site, terrain, [[0, -104], [0, -68], [0, -40], [0, 0], [0, 40], [0, 68], [0, 74]], 7.4, '#b6ad9e', 0.18);
  // cross alleys
  path(outer, site, terrain, [[-32, 18], [0, 18], [32, 18]], 4.2, '#b1a899', 0.18);
  path(outer, site, terrain, [[-30, -24], [0, -24], [30, -24]], 3.8, '#b1a899', 0.18);

  // entrance archway at the north end (double-sided plaque)
  const archW = 18, archH = 12.2;
  const arch = buildPaifang({ width: archW, height: archH, bays: 3, columnColor: '#8f3a2c', beamColor: '#a5432f', roofColor: '#454846', columnRadius: 0.6, roofHeight: 1.4, baseColor: '#bdb6a8' });
  arch.position.set(0, gy(0, -64) + 0.2, -64); root.add(arch);
  addSign(arch, '老門東', 1.35, 0, archH * 0.87, 0.95, { fontSize: 112, color: '#f5dfa5', background: '#1f3345', border: '#c9a45a', padding: 28, letterSpacing: 0.16 });
  addSign(arch, '老門東', 1.35, 0, archH * 0.87, -0.95, { fontSize: 112, color: '#f5dfa5', background: '#1f3345', border: '#c9a45a', padding: 28, letterSpacing: 0.16, rotationY: Math.PI });

  // north forecourt: a small paved square with trees, bollards and benches
  addBox(root, 38, 0.16, 28, standard('#b9b1a3', { roughness: 0.94 }), 0, gy(0, -84) + 0.05, -84);
  const forecourtStone = standard('#9f998d', { roughness: 0.93 });
  for (const [lx, lz, h, color] of [[-14, -93, 8.4, '#b8893f'], [-14, -77, 7.6, '#3f684a'], [14, -93, 7.8, '#3f684a'], [14, -77, 8.8, '#a8763d']] as const) {
    addTree(root, lx, gy(lx, lz) - 0.2, lz, h, color, lx > 0 ? 1 : 0);
  }
  for (const lx of [-5.4, 5.4]) for (const lz of [-97, -88, -79, -70]) {
    addCylinder(root, 0.34, 0.42, 0.85, 8, forecourtStone, lx, gy(lx, lz) + 0.42, lz);
  }
  for (const s of [-1, 1]) {
    addBox(root, 4.6, 0.18, 0.7, standard('#6f5b45', { roughness: 0.75 }), s * 16.5, gy(s * 16.5, -84) + 0.75, -84);
    for (const dz of [-1.8, 1.8]) addBox(root, 0.32, 0.72, 0.5, forecourtStone, s * 16.5 + dz, gy(s * 16.5, -84) + 0.36, -84);
  }

  // rows of shops along both sides of the main street
  const r = rng(2233);
  const walls = ['#e9e1d2', '#e2d6c0', '#d8c9ae', '#ece6da', '#cfc0a8', '#bba993'];
  const roofs = ['#4a4a47', '#4f4e49', '#56514a', '#414442'];
  const signsW = ['茶館', '書坊', '金陵小吃', '雨花石', '糖畫', '秦淮人家', '漢服館', '香鋪'];
  let signIdx = 0;
  for (const side of [-1, 1] as const) {
    let z = -50;
    while (z < 56) {
      const widthZ = 7.2 + r() * 3.2;
      const depth = 6.8 + r() * 1.8;
      const height = (r() < 0.38 ? 7.4 : 5.4) + r() * 0.8;
      const x = side * (9.6 + r() * 0.9 + depth / 2);
      const withSign = r() < 0.34;
      shopHouse(root, site, x, z + widthZ / 2, depth, widthZ - 0.5, height, {
        face: side < 0 ? 1 : -1, wall: walls[Math.floor(r() * walls.length)], roof: roofs[Math.floor(r() * roofs.length)],
        twoStory: height > 6.4, shopSign: withSign ? signsW[signIdx++ % signsW.length] : undefined,
      });
      z += widthZ + 1.2;
    }
    // second row behind the street-front shops
    z = -42;
    while (z < 44) {
      const widthZ = 8 + r() * 4; const depth = 7 + r() * 2; const height = 4.8 + r() * 1.8;
      const x = side * (22 + r() * 3 + depth / 2);
      shopHouse(root, site, x, z + widthZ / 2, depth, widthZ - 1, height, { face: side < 0 ? 1 : -1, wall: walls[Math.floor(r() * walls.length)], roof: roofs[Math.floor(r() * roofs.length)], twoStory: false });
      z += widthZ + 2.2 + r() * 3;
    }
  }
  // Context quarter: two more rows of courtyard houses on each flank, an outer
  // lane, and a southern lane + row closing the axis. Everything stays inside
  // the cleared 110 m zone of the landmark.
  const context = rng(9911);
  let contextHouses = 0;
  const addContextRow = (side: -1 | 1, frontX: number, z0: number, z1: number) => {
    const face: 1 | -1 = side < 0 ? 1 : -1;
    let z = z0;
    while (z < z1 - 5.5) {
      let widthZ = 7.2 + context() * 2.6;
      if (z + widthZ > z1) widthZ = z1 - z;
      if (widthZ < 5.6) break;
      const depth = 6.8 + context() * 1.6;
      const xCenter = frontX - face * depth / 2;
      const zc = z + widthZ / 2;
      if (Math.hypot(Math.abs(xCenter) + depth / 2, Math.abs(zc) + widthZ / 2) < 106) {
        const twoStory = context() < 0.26;
        const height = twoStory ? 6.7 + context() * 0.8 : 4.6 + context() * 1.2;
        shopHouse(root, site, xCenter, zc, depth, widthZ - 0.5, height, {
          face, wall: walls[Math.floor(context() * walls.length)], roof: roofs[Math.floor(context() * roofs.length)], twoStory,
        });
        contextHouses++;
      }
      z += widthZ + 0.9 + context() * 1.0;
    }
  };
  for (const side of [-1, 1] as const) {
    addContextRow(side, side * 48, -50, 58);
    addContextRow(side, side * 60.5, -40, 50);
    path(outer, site, terrain, [[side * 45.6, -58], [side * 45.6, 70]], 4.2, '#b1a899', 0.183);
    path(outer, site, terrain, [[side * 58, -48], [side * 58, 56]], 3.6, '#b1a899', 0.181);
  }
  path(outer, site, terrain, [[-76, 70], [76, 70]], 4.2, '#b1a899', 0.187);
  // southern row facing the new lane, with an opening for the old axis
  for (const [x0, x1] of [[-58, -9], [9, 58]] as const) {
    let x = x0;
    while (x < x1 - 5.5) {
      let widthZ = 8.0 + context() * 2.2;
      if (x + widthZ > x1) widthZ = x1 - x;
      if (widthZ < 5.6) break;
      const depth = 6.8 + context() * 1.4;
      const xc = x + widthZ / 2;
      const zc = 74 + depth / 2;
      if (Math.hypot(Math.abs(xc) + widthZ / 2, Math.abs(zc) + depth / 2) < 106) {
        const twoStory = context() < 0.3;
        const height = twoStory ? 6.8 + context() * 0.8 : 4.7 + context() * 1.2;
        const house = shopHouse(root, site, xc, zc, depth, widthZ - 0.5, height, {
          face: 1, twoStory, wall: walls[Math.floor(context() * walls.length)], roof: roofs[Math.floor(context() * roofs.length)],
        });
        house.rotation.y = Math.PI / 2;
        contextHouses++;
      }
      x += widthZ + 0.9 + context() * 1.0;
    }
  }
  // courtyard trees and potted osmanthus
  const greens = ['#3f684a', '#4b7452', '#5c855d', '#a8763d', '#b8893f', '#9b4a32'];
  for (const [lx, lz] of [[-18, -6], [17, 34], [-24, 40], [22, -39], [-15, 52], [30, 8], [-31, 12], [15, -52]]) {
    addTree(root, lx, gy(lx, lz) - 0.2, lz, 7 + r() * 5, greens[Math.floor(r() * greens.length)], r() < 0.25 ? 1 : 0);
  }
  // back lanes behind the shop rows: scattered courtyard trees soften the block edge
  for (const side of [-1, 1] as const) {
    for (let z = -56, i = 0; z <= 54; z += 10, i++) {
      const lx = side * (36 + (i % 2) * 4 + r() * 2);
      addTree(root, lx, gy(lx, z) - 0.2, z + (r() - 0.5) * 3, 7 + r() * 4, greens[Math.floor(r() * greens.length)], r() < 0.3 ? 1 : 0);
    }
  }
  // orchard rows and back-garden trees behind the context quarter
  for (const side of [-1, 1] as const) {
    for (let z = -44, i = 0; z <= 46; z += 12, i++) {
      const lx = side * (79 + (i % 2) * 4 + context() * 2);
      if (Math.hypot(lx, z) > 101) continue;
      addTree(root, lx, gy(lx, z) - 0.2, z + (context() - 0.5) * 2.5, 6.5 + context() * 4, greens[Math.floor(context() * greens.length)], context() < 0.32 ? 1 : 0);
    }
  }
  for (const lx of [-31, -15, 15, 31]) {
    addTree(root, lx, gy(lx, 90) - 0.2, 90 + (context() - 0.5) * 2, 6.5 + context() * 3.5, greens[Math.floor(context() * greens.length)], context() < 0.35 ? 1 : 0);
  }
  // a small old well and stone benches along the lane
  addCylinder(root, 0.9, 1.0, 0.9, 12, standard('#a9a298', { roughness: 0.95 }), 6, gy(6, 48) + 0.45, 48);
  addCylinder(root, 0.62, 0.62, 0.5, 12, standard('#253c44', { roughness: 0.15, metalness: 0.2 }), 6, gy(6, 48) + 0.7, 48);
  // hanging lanterns and strings of lights
  const lamps: [number, number, number][] = [];
  for (let z = -54; z <= 58; z += 8) for (const s of [-1, 1]) {
    lamps.push([s * 4.5, gy(s * 4.5, z) + 4.3, z]);
    if (Math.abs(z) % 16 === 6) lamps.push([s * 7.6, gy(s * 7.6, z) + 4.7, z]);
  }
  for (let z = -96; z <= -72; z += 8) for (const s of [-1, 1]) lamps.push([s * 4.5, gy(s * 4.5, z) + 4.3, z]);
  for (const s of [-1, 1]) for (let z = -44; z <= 54; z += 14) lamps.push([s * 46.8, gy(s * 46.8, z) + 4.2, z]);
  for (let x = -60; x <= 60; x += 15) if (Math.abs(x) > 6) lamps.push([x, gy(x, 69.2) + 4.1, 69.2]);
  makeInstancedSpheres(root, lamps, 0.24, glowMat('#c9402a', '#e02912', 2.0, 0.14));
  // strings of small lanterns spanning the lane at regular intervals
  const stringLantern = glowMat('#c9402a', '#e02912', 2.0, 0.14);
  const stringMat = standard('#46362a', { roughness: 0.8 });
  for (const z of [-52, -36, -20, -4, 12, 28, 44, 60]) {
    addBox(root, 0.07, 0.07, 9.2, stringMat, 0, gy(0, z) + 5.9, z);
    for (const lx of [-3.2, -1.1, 1.1, 3.2]) addSphere(root, 0.22, stringLantern, lx, gy(0, z) + 5.56, z, 8, 6, [0.95, 1.25, 0.95]);
  }
  outer.userData.contextHouses = contextHouses;
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 雨花台
// ---------------------------------------------------------------------------
export function buildYuhuatai(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.77496, 31.99933);
  const { root, gy, outer } = site; outer.name = 'yuhuatai';
  const stone = standard('#d2ccc0', { roughness: 0.9 });
  const white = standard('#ddd8cd', { roughness: 0.86 });
  const dark = standard('#4a4842', { roughness: 0.85 });
  const bronze = standard('#5a4c39', { roughness: 0.55, metalness: 0.45 });
  const pine = '#335a43'; const pine2 = '#3d684c'; const maple = '#9c4530';

  const baseY = gy(0, 5);
  // south entrance archway
  const arch = buildPaifang({ width: 22, height: 13, bays: 3, columnColor: '#ddd7ca', beamColor: '#d0c9bb', roofColor: '#42595a', columnRadius: 0.6, roofHeight: 1.4, baseColor: '#bdb6a8', plaque: '雨花臺', plaqueColors: { background: '#1f3f4f', border: '#d1ae65', color: '#f5dfa5' } });
  arch.position.set(0, gy(0, 106) + 0.2, 106); root.add(arch);
  path(outer, site, terrain, [[0, 112], [0, 80], [0, 48], [0, 28]], 11, '#c5bdae', 0.16);

  // central memorial plaza
  const plazaY = gy(0, 28);
  addCylinder(root, 27, 27.6, 0.45, 40, standard('#c9c2b5', { roughness: 0.94 }), 0, plazaY + 0.1, 28);
  addCylinder(root, 15, 15.4, 0.6, 32, standard('#d8d2c6', { roughness: 0.9 }), 0, plazaY + 0.45, 28);
  // steps climbing to the monument terrace
  for (let i = 0; i < 8; i++) {
    const lz = 19 - i * 1.35;
    addBox(root, 24, 0.52, 1.45, stone, 0, gy(0, lz) + 0.28 + i * 0.22, lz);
  }
  // monument platform
  const py = gy(0, 5);
  addBox(root, 19, 0.9, 19, stone, 0, py + 0.45, 5);
  addBox(root, 15, 0.9, 15, stone, 0, py + 1.35, 5);
  addBox(root, 11.5, 0.9, 11.5, stone, 0, py + 2.25, 5);
  addBox(root, 7.0, 4.6, 7.0, stone, 0, py + 4.9, 5);
  // obelisk shaft and cap
  const shaftY = py + 7.0;
  const shaftH = 31.5;
  addBox(root, 4.4, shaftH, 4.4, white, 0, shaftY + shaftH / 2, 5);
  addBox(root, 5.0, 0.5, 5.0, white, 0, shaftY + shaftH + 0.2, 5);
  addCone(root, 3.3, 3.4, 4, white, 0, shaftY + shaftH + 2.0, 5, { y: Math.PI / 4 });
  // gilded vertical inscription on the south face
  addSign(root, '雨花台烈士纪念碑', 9.6, 0, shaftY + 21.2, 5 + 2.235, { fontSize: 100, color: '#e3c17c', padding: 22, letterSpacing: 0.02, vertical: true });
  // small gilt medal at the base
  addCone(root, 1.2, 1.8, 8, standard('#c8a35b', { roughness: 0.35, metalness: 0.55 }), 0, py + 3.1, 9.4, { x: Math.PI / 2 });

  // bronze group sculpture on the plaza, in front of the monument
  const plinthY = gy(0, 34);
  addBox(root, 18, 1.3, 5.6, standard('#3d3a34', { roughness: 0.8 }), 0, plinthY + 0.65, 34);
  const figZ = 35.2;
  for (let i = 0; i < 6; i++) {
    const lx = -7.2 + i * 2.9;
    const h = i === 2 || i === 3 ? 4.9 : 4.1;
    addCylinder(root, 0.55, 0.8, h * 0.72, 7, bronze, lx, plinthY + 1.3 + h * 0.36, figZ + (i % 2) * 0.4);
    addSphere(root, 0.5, bronze, lx, plinthY + 1.3 + h * 0.72 + 0.35, figZ + (i % 2) * 0.4, 8, 6);
    addBox(root, 1.7, 0.55, 0.6, bronze, lx, plinthY + 1.3 + h * 0.62, figZ + 0.05);
    if (i % 3 === 0) addCylinder(root, 0.18, 0.22, 2.6, 6, bronze, lx + (i < 3 ? -0.9 : 0.9), plinthY + 1.3 + h * 0.72, figZ, { z: i < 3 ? -0.7 : 0.7 });
  }
  addSign(root, '雨花台烈士群雕', 0.7, 0, plinthY + 0.85, 36.86, { fontSize: 88, color: '#d8c599', padding: 22, letterSpacing: 0.08 });

  // memorial museum, west of the axis
  const mx = -49, mz = -24; const my = gy(mx, mz);
  addBox(root, 36, 0.6, 22, standard('#bdb7aa', { roughness: 0.92 }), mx, my + 0.3, mz);
  for (let i = 0; i < 3; i++) addBox(root, 26, 0.35, 1.3, stone, mx, my + 0.35 + i * 0.32, mz + 12.4 + i * 1.2);
  addBox(root, 32, 11.5, 17, standard('#aaa79f', { roughness: 0.84 }), mx, my + 6.3, mz);
  addBox(root, 36, 0.9, 21, standard('#787770', { roughness: 0.78 }), mx, my + 12.5, mz);
  addBox(root, 27, 4.8, 0.2, standard('#263a42', { roughness: 0.28, metalness: 0.35 }), mx, my + 6.0, mz + 8.61);
  for (let i = -3; i <= 3; i++) addBox(root, 0.7, 10.2, 0.9, white, mx + i * 4.6, my + 6.0, mz + 9.1);
  addSign(root, '雨花台烈士纪念馆', 1.2, mx, my + 11.0, mz + 8.76, { fontSize: 108, color: '#f1e3c4', background: '#3f3b33', border: '#bda36c', padding: 24, letterSpacing: 0.12 });
  path(outer, site, terrain, [[-30, 28], [-42, 16], [-49, 0], [-49, -12]], 5, '#b8b0a2', 0.16);

  // pines, cypresses and a few red maples
  const r = rng(5522);
  for (let i = 0; i < 240; i++) {
    const a = r() * Math.PI * 2, d = 20 + Math.sqrt(r()) * 150;
    const lx = Math.cos(a) * d, lz = Math.sin(a) * d;
    if (Math.abs(lx) < 16 && lz > -6 && lz < 116) continue;
    if (lx > -74 && lx < -26 && lz > -40 && lz < 4) continue;
    const isMaple = r() < 0.16;
    addTree(root, lx, gy(lx, lz) - 0.25, lz, isMaple ? 7 + r() * 4 : 9 + r() * 8, isMaple ? maple : (r() < 0.5 ? pine : pine2), r() < 0.55 ? 1 : 0);
  }
  // a cypress avenue flanking the processional walk up from the south gate
  for (const s of [-1, 1]) {
    for (let z = 56, i = 0; z <= 98; z += 8, i++) {
      addTree(root, s * 10.4, gy(s * 10.4, z) - 0.25, z, 8.4 + (i % 3) * 0.8, i % 2 ? pine : pine2, 1);
    }
  }
  // low grey perimeter wall
  for (const s of [-1, 1]) addBox(root, 1.0, 2.4, 160, standard('#9e998e', { roughness: 0.94 }), s * 64, gy(s * 64, 20) + 1.2, 20);
  void baseY; void dark;
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 侵华日军南京大屠杀遇难同胞纪念馆
// ---------------------------------------------------------------------------
export function buildMemorialHall(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.7385, 32.0375);
  const { root, gy, outer } = site; outer.name = 'nanjing-memorial';
  const granite = standard('#3f3e3a', { roughness: 0.78, metalness: 0.08 });
  const graniteMid = standard('#595750', { roughness: 0.86 });
  const concrete = standard('#8f8d86', { roughness: 0.9 });
  const pale = standard('#d7d2c7', { roughness: 0.86 });
  const glass = standard('#24363d', { roughness: 0.25, metalness: 0.4 });
  const bronze = standard('#6a5a42', { roughness: 0.55, metalness: 0.45 });

  const base = gy(0, 20);
  // wide grey gravel plaza
  path(outer, site, terrain, [[0, 86], [0, 62], [0, 40], [0, 18], [0, -2]], 16, '#9b978e', 0.14);
  addBox(root, 120, 0.35, 28, standard('#a5a198', { roughness: 0.96 }), 0, gy(0, 44) + 0.02, 44);

  // entrance: dark stone wall and gateway
  for (const s of [-1, 1]) {
    addBox(root, 18, 4.6, 1.6, granite, s * 24, gy(s * 24, 76) + 2.3, 76);
    addBox(root, 20, 0.5, 2.4, graniteMid, s * 24, gy(s * 24, 76) + 4.75, 76);
  }
  addSign(root, '侵华日军南京大屠杀遇难同胞纪念馆', 1.15, 0, gy(0, 76) + 5.6, 76.5, { fontSize: 82, color: '#e9dcc3', background: '#2d2b28', border: '#a08b62', padding: 26, letterSpacing: 0.06 });

  // the "300000" wall
  const wallZ = 30; const wallY = gy(0, wallZ);
  addBox(root, 32, 7.4, 1.5, granite, 0, wallY + 3.7, wallZ);
  addBox(root, 34, 0.5, 2.2, graniteMid, 0, wallY + 7.55, wallZ);
  addBox(root, 34, 0.8, 4.0, graniteMid, 0, wallY + 0.4, wallZ);
  addSign(root, '300000', 4.0, 0, wallY + 3.5, wallZ + 0.79, { fontSize: 240, color: '#e6dfd1', padding: 26, letterSpacing: 0.08, weight: 800 });
  addSign(root, '遇難者', 0.82, -11.8, wallY + 6.4, wallZ + 0.8, { fontSize: 92, color: '#c9bd9e', padding: 22, letterSpacing: 0.16 });
  addSign(root, '1937.12.13', 0.60, 11.8, wallY + 6.4, wallZ + 0.8, { fontSize: 92, color: '#c9bd9e', padding: 22, letterSpacing: 0.08 });
  // a low black reflecting pool before the wall
  addBox(root, 28, 0.16, 10, standard('#26363b', { roughness: 0.12, metalness: 0.35 }), 0, wallY - 0.05, 44);
  for (const s of [-1, 1]) addBox(root, 1.0, 0.65, 12, graniteMid, s * 14.5, wallY + 0.3, 44);

  // memorial hall building behind the wall
  const bx = 0, bz = -16; const by = gy(bx, bz);
  addBox(root, 52, 0.8, 26, concrete, bx, by + 0.4, bz);
  addBox(root, 46, 12.0, 20, concrete, bx, by + 6.8, bz);
  addBox(root, 51, 1.1, 24, graniteMid, bx, by + 13.35, bz);
  // dark glazed slit and concrete fins across the facade
  addBox(root, 39, 6.4, 0.25, glass, bx, by + 6.9, bz + 10.12);
  for (let i = -5; i <= 5; i++) addBox(root, 1.2, 10.6, 1.1, pale, bx + i * 4.2, by + 6.2, bz + 10.6);
  addBox(root, 16, 7.0, 0.4, glass, bx, by + 3.7, bz + 10.3);
  addSign(root, '侵华日军南京大屠杀遇难同胞纪念馆', 1.5, bx, by + 11.2, bz + 10.28, { fontSize: 80, color: '#ede1c9', padding: 24, letterSpacing: 0.06 });
  // three steps at the entrance
  for (let i = 0; i < 4; i++) addBox(root, 24, 0.45, 1.4, pale, bx, by + 0.45 + i * 0.4, bz + 14.5 + i * 1.25);

  // "wall of names" to the west, with rows of small stone name tablets
  const wx = -44, wz = 6; const wy = gy(wx, wz);
  addBox(root, 1.6, 6.6, 34, granite, wx, wy + 3.3, wz);
  addBox(root, 2.4, 0.5, 35, graniteMid, wx, wy + 6.75, wz);
  const batch = new BoxBatch(); const tabletMat = standard('#b8b1a2', { roughness: 0.93 });
  for (let row = 0; row < 9; row++) for (let col = 0; col < 32; col++) {
    batch.add(new THREE.Vector3(wx + 0.83, wy + 1.25 + row * 0.55, wz - 15.5 + col * 1.0), new THREE.Quaternion(), new THREE.Vector3(0.10, 0.32, 0.56), tabletMat);
  }
  batch.build(root, { castShadow: false, receiveShadow: true, frustumCulled: false });
  addSign(root, '遇難者名錄', 0.72, wx + 0.86, wy + 5.9, wz, { fontSize: 88, color: '#ddd2b9', padding: 22, letterSpacing: 0.16, rotationY: Math.PI / 2 });

  // peace monument: a pale stone figure on a plinth, east of the axis
  const px = 42, pz = 16; const py = gy(px, pz);
  addCylinder(root, 5.5, 6.0, 1.2, 20, concrete, px, py + 0.6, pz);
  addCylinder(root, 1.7, 2.5, 7.2, 12, pale, px, py + 4.8, pz);
  addSphere(root, 1.15, pale, px, py + 9.1, pz, 12, 8);
  for (const s of [-1, 1]) {
    addCylinder(root, 0.42, 0.55, 5.6, 8, pale, px + s * 1.9, py + 6.9, pz, { z: s * 0.55 });
    addCylinder(root, 0.3, 0.36, 2.8, 8, pale, px + s * 2.8, py + 10.3, pz, { z: s * 0.25 });
  }
  // a small white dove-like wing pair above the shoulders
  addSphere(root, 1.4, pale, px - 1.4, py + 8.6, pz - 0.2, 8, 6, [1.3, 0.28, 0.8]);
  addSphere(root, 1.4, pale, px + 1.4, py + 8.6, pz - 0.2, 8, 6, [1.3, 0.28, 0.8]);
  addSign(root, '和平', 0.95, px, py + 1.0, pz + 6.06, { fontSize: 108, color: '#e8dfca', background: '#45433d', border: '#a3916a', padding: 24, letterSpacing: 0.2 });

  // a low bronze memorial sculpture near the entrance plaza (abstract, respectful)
  const scz = 64; const scy = gy(0, scz);
  addBox(root, 15, 1.0, 4.5, graniteMid, 0, scy + 0.5, scz);
  for (let i = 0; i < 5; i++) {
    const lx = -5.2 + i * 2.6;
    addCylinder(root, 0.36, 0.6, 2.6, 7, bronze, lx, scy + 2.3, scz, { z: (i - 2) * 0.03 });
    addSphere(root, 0.38, bronze, lx, scy + 3.85, scz + 0.1, 8, 6);
  }
  // quiet planted courts: low dark lawn beds, cypress rows and perimeter groves
  const grassBed = standard('#3f5a47', { roughness: 0.96 });
  for (const [lx, lz, w, d] of [[-56, 54, 24, 18], [56, -38, 22, 20], [-54, -40, 20, 16], [58, 54, 20, 18]] as const) {
    addBox(root, w, 0.16, d, grassBed, lx, gy(lx, lz) + 0.05, lz);
  }
  for (const s of [-1, 1]) {
    for (let z = -38, i = 0; z <= 68; z += 9, i++) {
      addTree(root, s * 68, gy(s * 68, z) - 0.3, z, 8.2 + (i % 3) * 0.7, s < 0 ? '#335842' : '#3d6649', 1);
    }
    for (let z = -44, i = 0; z <= 72; z += 12, i++) {
      addTree(root, s * 92, gy(s * 92, z) - 0.3, z, 8.5 + (i % 3), i % 2 ? '#335842' : '#3d6649', 0);
    }
  }
  // sparse pine trees, low walls and a quiet sky
  const r = rng(1937);
  for (let i = 0; i < 130; i++) {
    const lx = (r() - 0.5) * 180, lz = (r() - 0.5) * 150 + 20;
    if (Math.abs(lx) < 34 && lz > -42 && lz < 84) continue;
    if (lx > -62 && lx < -22 && lz > -16 && lz < 30) continue;
    if (lx > 28 && lx < 58 && lz > 2 && lz < 34) continue;
    addTree(root, lx, gy(lx, lz) - 0.3, lz, 8 + r() * 8, r() < 0.55 ? '#335842' : '#3d6649', r() < 0.6 ? 1 : 0);
  }
  for (const s of [-1, 1]) addBox(root, 1.0, 3.2, 120, standard('#75726a', { roughness: 0.93 }), s * 76, gy(s * 76, 20) + 1.6, 20);
  void base;
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 牛首山 · 佛顶宫
// ---------------------------------------------------------------------------
export function buildFodingPalace(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.7364, 31.9152);
  const { root, gy, outer } = site; outer.name = 'foding-palace';
  const white = standard('#d8d0bf', { roughness: 0.82 });
  const cream = standard('#ab9370', { roughness: 0.46, metalness: 0.34 });
  const paleGold = standard('#d7bb7d', { roughness: 0.36, metalness: 0.5 });
  const bronze = standard('#6e5a3e', { roughness: 0.42, metalness: 0.5 });
  const stone = standard('#bdb6a9', { roughness: 0.92 });
  const poolMat = standard('#355f6d', { roughness: 0.12, metalness: 0.35 });
  const pearlGold = standard('#ead8ae', { roughness: 0.34, metalness: 0.4 });
  const warmLamp = glowMat('#e6b56a', '#ffd18a', 2.6, 0.1);

  const baseY = gy(0, -6) + 2.0;
  // massive podium carved into the hill
  addCylinder(root, 52, 60, 18, 40, stone, 0, baseY - 7, -6);
  addCylinder(root, 53, 54, 1.0, 40, standard('#d6cfc0', { roughness: 0.88 }), 0, baseY + 2.2, -6);
  const terraceY = baseY + 2.7;
  // inset terrace paving, gold inlay and the rim balustrade
  addCylinder(root, 45.5, 45.5, 0.10, 48, standard('#c6bda9', { roughness: 0.9 }), 0, terraceY + 0.05, -6);
  addCylinder(root, 37.0, 37.4, 0.06, 48, paleGold, 0, terraceY + 0.13, -6);
  const railAngles: number[] = [];
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    if (Math.abs(a - Math.PI / 2) < 0.25) continue;
    railAngles.push(a);
    addBox(root, 0.3, 1.16, 0.3, white, Math.cos(a) * 51.3, terraceY + 0.58, -6 + Math.sin(a) * 51.3);
  }
  for (let i = 0; i < railAngles.length - 1; i++) {
    const a0 = railAngles[i], a1 = railAngles[i + 1];
    if (a1 - a0 > 0.15) continue;
    const am = (a0 + a1) / 2, chord = 2 * 51.3 * Math.sin((a1 - a0) / 2);
    addBox(root, 0.16, 0.16, chord, white, Math.cos(am) * 51.3, terraceY + 1.12, -6 + Math.sin(am) * 51.3, { y: -am });
  }

  // great dome: a metal-and-glass hemisphere ringed by white columns
  const domeGroup = new THREE.Group(); domeGroup.position.set(0, baseY + 3.0, -12); root.add(domeGroup);
  addCylinder(domeGroup, 34, 36, 8.0, 32, standard('#bfb5a2', { roughness: 0.7, metalness: 0.12 }), 0, 4.0, 0);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    addCylinder(domeGroup, 0.48, 0.6, 9.0, 8, white, Math.cos(a) * 35.2, 4.5, Math.sin(a) * 35.2);
  }
  addCylinder(domeGroup, 37.4, 37.4, 0.8, 48, white, 0, 9.2, 0);
  const domeShape = new THREE.Mesh(new THREE.SphereGeometry(33.5, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), cream);
  domeShape.scale.set(1, 0.62, 1); domeShape.position.y = 9.0; domeShape.castShadow = true; domeShape.receiveShadow = true; domeGroup.add(domeShape);
  // meridian ribs following the dome surface
  for (let i = 0; i < 12; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(33.7, 0.22, 5, 28, Math.PI), paleGold);
    rib.rotation.y = (i / 12) * Math.PI; rib.scale.set(1, 0.62, 1); rib.position.y = 9.0; domeGroup.add(rib);
  }
  // golden finial
  addCylinder(domeGroup, 1.0, 1.6, 3.0, 12, paleGold, 0, 30.2, 0);
  addSphere(domeGroup, 1.5, standard('#e0bb66', { roughness: 0.28, metalness: 0.6 }), 0, 32.2, 0, 12, 8);
  addCone(domeGroup, 0.55, 3.6, 8, paleGold, 0, 35.0, 0);

  // smaller lotus dome in front of the great dome
  const lotus = new THREE.Group(); lotus.position.set(0, baseY + 3.0, 24); root.add(lotus);
  addCylinder(lotus, 20, 22, 6.0, 32, standard('#c9bea7', { roughness: 0.72, metalness: 0.1 }), 0, 3.0, 0);
  const smallDome = new THREE.Mesh(new THREE.SphereGeometry(17.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), paleGold);
  smallDome.scale.set(1, 0.72, 1); smallDome.position.y = 6.0; smallDome.castShadow = true; lotus.add(smallDome);
  // petal fans radiating from the rim, with an opening for the entrance stairs
  const petalLayers = [
    { n: 22, r: 4.7, radius: 20.8, y: 1.5, mat: white, scale: [1.2, 0.32, 0.62] as [number, number, number], tilt: 0.25 },
    { n: 20, r: 4.2, radius: 19.0, y: 2.6, mat: standard('#e2d4b7', { roughness: 0.7 }), scale: [1.12, 0.30, 0.58] as [number, number, number], tilt: 0.4 },
    { n: 18, r: 3.6, radius: 17.4, y: 3.7, mat: pearlGold, scale: [1.05, 0.28, 0.52] as [number, number, number], tilt: 0.55 },
  ];
  for (let layer = 0; layer < petalLayers.length; layer++) {
    const L = petalLayers[layer];
    for (let i = 0; i < L.n; i++) {
      const a = (i / L.n) * Math.PI * 2 + layer * 0.22;
      if (layer < 2 && Math.sin(a) > 0.94) continue;
      const p = addSphere(lotus, L.r, L.mat, Math.cos(a) * L.radius, L.y, Math.sin(a) * L.radius, 8, 6, L.scale);
      p.rotation.y = -a; p.rotation.z = L.tilt;
      if (layer < 2) {
        const tipR = L.radius + L.r * L.scale[0] * Math.cos(L.tilt) * 0.95;
        const tipY = L.y + L.r * L.scale[0] * Math.sin(L.tilt) * 0.95;
        addSphere(lotus, 0.55, paleGold, Math.cos(a) * tipR, tipY, Math.sin(a) * tipR, 6, 4, [0.8, 0.55, 0.8]);
      }
    }
  }
  // gold collar, meridian ribs and finial on the small dome
  addCylinder(lotus, 17.9, 18.3, 0.55, 40, paleGold, 0, 5.55, 0);
  for (let i = 0; i < 14; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(17.62, 0.17, 4, 18, Math.PI), pearlGold);
    rib.rotation.y = (i / 14) * Math.PI; rib.scale.set(1, 0.72, 1); rib.position.y = 6.0; lotus.add(rib);
  }
  addCylinder(lotus, 0.55, 0.8, 1.8, 8, paleGold, 0, 19.2, 0);
  addSphere(lotus, 1.0, standard('#e0bb66', { roughness: 0.28, metalness: 0.6 }), 0, 20.1, 0, 10, 8);
  addCone(lotus, 0.4, 1.8, 8, paleGold, 0, 21.2, 0);
  // entrance portal on the south side of the small dome
  addBox(root, 12, 6.6, 2.0, standard('#423329', { roughness: 0.7 }), 0, baseY + 5.0, 44);
  for (const s of [-1, 1]) addCylinder(root, 0.55, 0.65, 7.2, 10, white, s * 5.0, baseY + 5.6, 45.2);
  addBox(root, 14, 0.9, 4.0, paleGold, 0, baseY + 9.2, 44);
  addSign(root, '佛頂宮', 1.1, 0, baseY + 8.0, 45.04, { fontSize: 108, color: '#f4e0ae', background: '#3a2c1b', border: '#c9a45a', padding: 26, letterSpacing: 0.16 });
  // warm lanterns flanking the entrance
  for (const s of [-1, 1]) {
    addCylinder(root, 0.09, 0.09, 1.0, 6, bronze, s * 6.9, baseY + 8.45, 45.8);
    addSphere(root, 0.42, warmLamp, s * 6.9, baseY + 7.8, 45.8, 8, 6);
  }
  // grand southern stair from the reflecting-pool terrace up to the podium deck
  const stairTopZ = 46.0, stairBottomZ = 64.0, stairSteps = 40;
  const stairBaseY = gy(0, 72) + 0.4;
  const stairTopY = baseY + 2.7;
  const stairBottomY = stairBaseY - 0.5;
  const stairTread = (stairBottomZ - stairTopZ) / stairSteps;
  const stairRise = (stairTopY - stairBaseY) / stairSteps;
  for (let i = 0; i < stairSteps; i++) {
    const z = stairBottomZ - (i + 0.5) * stairTread;
    const top = stairBaseY + (i + 1) * stairRise;
    const width = 22.4 - (i / (stairSteps - 1)) * 3.8;
    addBox(root, width, top - stairBottomY, stairTread + 0.04, stone, 0, (top + stairBottomY) / 2, z);
    for (const s of [-1, 1]) addBox(root, 0.5, 0.95, stairTread + 0.04, white, s * (width / 2 + 0.24), top + 0.475, z);
  }
  for (const s of [-1, 1]) {
    addBox(root, 1.25, 2.3, 1.25, white, s * 12.5, stairBaseY + 0.7, 64.35);
    addSphere(root, 0.52, paleGold, s * 12.5, stairBaseY + 2.05, 64.35, 10, 8);
    addBox(root, 1.25, 2.3, 1.25, white, s * 10.15, stairTopY + 0.75, 45.7);
    addSphere(root, 0.52, paleGold, s * 10.15, stairTopY + 2.1, 45.7, 10, 8);
  }

  // 佛顶塔 east of the domes
  const tower = buildPagoda({ tiers: 9, baseRadius: 4.7, tierHeight: 4.2, wallColor: '#d7c7a6', roofColor: '#755c3f', spireColor: '#e0bb66', baseColor: '#cdc5b5', roofOverhang: 1.46, roofHeightFactor: 0.48, taper: 0.93, baseHeight: 2.6, glowWindow: true });
  tower.position.set(52, gy(52, -26) + 0.3, -26); root.add(tower);
  addBox(root, 17, 2.2, 17, stone, 52, gy(52, -26) + 0.4, -26);

  // reflecting pool and stone plaza on the southern approach
  addBox(root, 40, 0.35, 24, standard('#c9c1b2', { roughness: 0.92 }), 0, gy(0, 72) + 0.1, 72);
  addBox(root, 30, 0.18, 16, poolMat, 0, gy(0, 72) + 0.34, 72);
  for (const s of [-1, 1]) addBox(root, 1.2, 0.6, 18, stone, s * 16, gy(0, 72) + 0.42, 72);
  addBox(root, 32, 0.6, 1.2, stone, 0, gy(0, 72) + 0.42, 80);

  // trees on the hillside
  const r = rng(6033);
  const cols = ['#355e44', '#3d684b', '#4c7654', '#a76a36', '#b8883e', '#96452f'];
  for (let i = 0; i < 240; i++) {
    const a = r() * Math.PI * 2, d = 58 + Math.sqrt(r()) * 150; const lx = Math.cos(a) * d, lz = Math.sin(a) * d + 10;
    if (Math.abs(lx) < 34 && lz > -54 && lz < 90) continue;
    addTree(root, lx, gy(lx, lz) - 0.3, lz, 9 + r() * 9, cols[Math.floor(r() * cols.length)], r() < 0.55 ? 1 : 0);
  }
  void bronze;
  return { group: outer };
}

// ---------------------------------------------------------------------------
// 栖霞寺
// ---------------------------------------------------------------------------
export function buildQixiaTemple(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain; const site = makeSite(ctx, 118.953, 32.1535);
  const { root, gy, outer } = site; outer.name = 'qixia-temple';
  const stone = standard('#c7c0b2', { roughness: 0.92 });
  const yellowWall = '#d4ae5a';
  const tile = '#474846';
  const red = '#9b3326';

  path(outer, site, terrain, [[0, 96], [0, 74], [0, 48], [0, 22], [0, -8], [0, -50]], 9.5, '#c3bbac', 0.16);
  // 山门
  const gate = buildHall({ width: 19, depth: 9.5, wallHeight: 6.4, platformHeight: 1.6, wallColor: yellowWall, columnColor: '#943226', roofColor: tile, roofHeight: 4.6, overhang: 1.9, columns: 6, lift: 1.5, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.14, baseColor: '#d6cfc2' });
  gate.position.set(0, gy(0, 74) + 0.2, 74); root.add(gate);
  addSign(gate, '棲霞寺', 1.25, 0, 1.6 + 6.4 * 0.78, 9.5 / 2 + 0.42, { fontSize: 108, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });
  for (const dx of [-2.8, 2.8]) { const a = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.0), standard('#1d1612', { roughness: 0.9 })); a.position.set(dx, 1.7, 4.82); gate.add(a); }

  // 天王殿
  const tianwang = buildHall({ width: 23, depth: 12, wallHeight: 6.8, platformHeight: 1.8, wallColor: yellowWall, columnColor: '#943226', roofColor: tile, roofHeight: 5.2, overhang: 2.1, columns: 8, lift: 1.7, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.14, baseColor: '#d6cfc2' });
  tianwang.position.set(0, gy(0, 44) + 0.2, 44); root.add(tianwang);
  addSign(tianwang, '天王殿', 1.1, 0, 1.8 + 6.8 * 0.78, 12 / 2 + 0.42, { fontSize: 106, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });

  // 大雄宝殿
  const main = buildHall({ width: 33, depth: 18, wallHeight: 9.4, platformHeight: 2.4, wallColor: yellowWall, columnColor: '#943226', roofColor: tile, roofHeight: 8.0, overhang: 2.6, doubleEave: true, columns: 11, lift: 2.2, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.52, roofMetalness: 0.15, baseColor: '#d6cfc2' });
  main.position.set(0, gy(0, 10) + 0.2, 10); root.add(main);
  addSign(main, '大雄寶殿', 1.3, 0, 2.4 + 9.4 * 0.78, 18 / 2 + 0.42, { fontSize: 108, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });

  // 藏经楼
  const cang = buildHall({ width: 26, depth: 12.5, wallHeight: 8.6, platformHeight: 1.8, wallColor: yellowWall, columnColor: '#943226', roofColor: tile, roofHeight: 6.2, overhang: 2.2, columns: 8, lift: 1.8, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.14, baseColor: '#d6cfc2' });
  cang.position.set(0, gy(0, -28) + 0.2, -28); root.add(cang);
  addSign(cang, '藏經樓', 1.1, 0, 1.8 + 8.6 * 0.8, 12.5 / 2 + 0.42, { fontSize: 104, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });

  // side halls
  for (const s of [-1, 1]) {
    const side = buildHall({ width: 25, depth: 10, wallHeight: 6.4, platformHeight: 1.2, wallColor: yellowWall, columnColor: '#943226', roofColor: tile, roofHeight: 4.8, overhang: 1.8, columns: 8, lift: 1.6, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.14 });
    side.position.set(s * 30, gy(s * 30, 22) + 0.2, 22); side.rotation.y = s * Math.PI / 2; root.add(side);
  }

  // 舍利塔 (stone pagoda)
  const stupa = buildPagoda({ tiers: 5, baseRadius: 4.2, tierHeight: 3.0, wallColor: '#cbc4b5', roofColor: '#6a6357', spireColor: '#c6b184', baseColor: '#c3bcae', roofOverhang: 1.45, roofHeightFactor: 0.52, taper: 0.94, baseHeight: 2.2, glowWindow: false });
  stupa.position.set(40, gy(40, -8) + 0.3, -8); root.add(stupa);
  addBox(root, 16, 1.2, 16, stone, 40, gy(40, -8) + 0.4, -8);

  // 千佛岩: a rock cliff with many small niches on the west side
  const cliff = standard('#908b80', { roughness: 0.97 });
  const niche = standard('#2c2823', { roughness: 0.92 });
  const gold = glowMat('#c8a256', '#ffc46a', 2.4, 0.1, { roughness: 0.45, metalness: 0.4 });
  addBox(root, 8, 18, 86, cliff, -66, gy(-66, -8) + 6, -8);
  for (let i = 0; i < 18; i++) addSphere(root, 4 + (i % 3), cliff, -61 + (i % 2) * 2, gy(-61, -50 + i * 5) + 1.5 + (i % 3) * 1.6, -50 + i * 5, 7, 5, [0.8, 0.9, 1.0]);
  const rockBatch = new BoxBatch(); const rockMat = standard('#7e7a70', { roughness: 0.96 });
  const figPos: [number, number, number][] = [];
  for (let row = 0; row < 6; row++) for (let col = 0; col < 22; col++) {
    const y = gy(-60, -46 + col * 4) + 2.6 + row * 2.1;
    rockBatch.add(new THREE.Vector3(-61.0, y, -46 + col * 4), new THREE.Quaternion(), new THREE.Vector3(0.5, 1.15, 1.25), niche);
    figPos.push([-60.72, y - 0.05, -46 + col * 4]);
  }
  rockBatch.build(root, { castShadow: false, receiveShadow: true, frustumCulled: false });
  makeInstancedSpheres(root, figPos, 0.36, gold);
  addSign(root, '千佛岩', 1.1, -59.8, gy(-60, -40) + 15.6, -52, { fontSize: 106, color: '#e8d6ae', background: '#3c3021', border: '#b89a60', padding: 24, letterSpacing: 0.14, rotationY: Math.PI / 2 });

  // perimeter walls
  for (const s of [-1, 1]) {
    addBox(root, 1.0, 3.8, 132, standard(red, { roughness: 0.85 }), s * 48, gy(s * 48, 10) + 2.1, 10);
    addBox(root, 1.7, 0.45, 133, standard(tile, { roughness: 0.62, metalness: 0.1 }), s * 48, gy(s * 48, 10) + 4.2, 10);
  }
  addBox(root, 97, 3.8, 1.0, standard(red, { roughness: 0.85 }), 0, gy(0, -58) + 2.1, -58);
  addBox(root, 98, 0.45, 1.7, standard(tile, { roughness: 0.62, metalness: 0.1 }), 0, gy(0, -58) + 4.2, -58);

  // autumn maples, ginkgoes and pines
  const r = rng(4890);
  const cols = ['#9a3d2a', '#ab4f2c', '#bd6b33', '#c8963f', '#d2ab55', '#355e44', '#416b4b'];
  for (let i = 0; i < 220; i++) {
    const lx = (r() - 0.5) * 190, lz = (r() - 0.5) * 190 + 10;
    if (Math.abs(lx) < 42 && lz > -40 && lz < 90) continue;
    if (lx > -72 && lx < -52 && lz > -56 && lz < 40) continue;
    addTree(root, lx, gy(lx, lz) - 0.3, lz, 7 + r() * 9, cols[Math.floor(r() * cols.length)], r() < 0.28 ? 1 : 0);
  }
  // small lanterns by the entrance
  const lamps: [number, number, number][] = [];
  for (const z of [88, 62, 32]) for (const s of [-1, 1]) {
    addCylinder(root, 0.08, 0.11, 3.2, 6, standard('#403c36', { roughness: 0.6, metalness: 0.3 }), s * 6, gy(s * 6, z) + 1.7, z);
    lamps.push([s * 6, gy(s * 6, z) + 3.45, z]);
  }
  makeInstancedSpheres(root, lamps, 0.22, glowMat('#ffe3b6', '#ffc375', 3.0, 0.16));
  return { group: outer };
}
