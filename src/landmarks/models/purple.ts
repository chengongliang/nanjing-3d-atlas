import * as THREE from 'three';
import { ll } from '../../config';
import {
  U, standard, glowMat, addBox, addCylinder, addSphere, addCone, addSign, buildHall, buildPaifang, createHipRoof,
  createRadialRoof, addTree, buildPagoda, buildStonePathMesh, makeInstancedSpheres,
} from '../kit';
import { createCurtainWallMaterial } from '../glass';
import type { BuildContext, LandmarkBuildResult } from '../types';

const BLUE_ROOF = '#2c5c8f';
const YELLOW_ROOF = '#c59a35';
const WHITE_STONE = '#dedad0';
const RED_WALL = '#a23b2b';

function archShape(w: number, h: number, mat: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(s, 14), mat);
}
function axisFrame(aLon: number, aLat: number, sLon: number, sLat: number) {
  const [ax, az] = ll(aLon, aLat);
  const [sx, sz] = ll(sLon, sLat);
  const theta = Math.atan2(sx - ax, sz - az);
  const c = Math.cos(theta), s = Math.sin(theta);
  const toWorld = (lx: number, lz: number): [number, number] => [ax + lx * c + lz * s, az - lx * s + lz * c];
  return { theta, toWorld, c, s };
}
function localPoint(frame: ReturnType<typeof axisFrame>, wx: number, wz: number): [number, number] {
  const dx = wx, dz = wz;
  return [dx * frame.c - dz * frame.s, dx * frame.s + dz * frame.c];
}

// ===========================================================================
// 中山陵
// ===========================================================================
export function buildZhongshanling(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  // 博爱坊 → 祭堂 axis (622 m, climbing from ~77 m to ~144 m).
  // Local +Z points south (from the memorial hall back to Bo'ai Arch), so the
  // halls face the approaching visitor and the axis climbs toward negative Z.
  const [ax, az] = ll(118.8486466, 32.0587677);
  const [tx, tz] = ll(118.8482884, 32.0643828);
  const theta = Math.atan2(ax - tx, az - tz);
  const c0 = Math.cos(theta), s0 = Math.sin(theta);
  const toWorld = (lx: number, lz: number): [number, number] => [ax + lx * c0 + lz * s0, az - lx * s0 + lz * c0];
  const root = new THREE.Group(); root.name = 'zhongshanling'; root.position.set(ax, 0, az); root.rotation.y = theta;
  const gy = (lx: number, lz: number) => { const [wx, wz] = toWorld(lx, lz); return terrain.heightAt(wx, wz); };
  const white = standard('#ddd8ce', { roughness: 0.86 });
  const darkOpen = standard('#1e2833', { roughness: 0.78 });
  const warm = glowMat('#8a5a2c', '#ffc27a', 2.4, 0.03, { roughness: 0.55 });
  const pathLamps: [number, number, number][] = [];
  const warmPane = (hall: THREE.Group, w: number, h: number, x: number, y: number, z: number) => addBox(hall, w, h, 0.07, warm, x, y, z);

  // ---- 博爱坊 ----
  const paifang = buildPaifang({ width: 22, height: 13.5, bays: 3, columnColor: '#d9d3c6', beamColor: '#cfc8ba', roofColor: BLUE_ROOF, columnRadius: 0.62, roofHeight: 1.45, baseColor: '#c6bfb0', plaque: '博愛', plaqueColors: { background: '#1e4a80', border: '#d7b56a', color: '#f7e3ad' } });
  paifang.position.set(0, gy(0, 0), 0); root.add(paifang);

  // ---- 墓道 paving ----
  for (let z = -14; z >= -238; z -= 8) {
    const y = gy(0, z);
    addBox(root, 11, 0.35, 8.25, standard('#c9c4b9', { roughness: 0.92 }), 0, y + 0.12, z);
    addBox(root, 2.0, 0.12, 8.25, standard('#b7b2a7', { roughness: 0.92 }), 0, y + 0.35, z);
    for (const s of [-1, 1]) addBox(root, 0.22, 0.06, 7.95, warm, s * 5.15, y + 0.43, z);
  }
  for (let z = -14; z >= -238; z -= 16) for (const s of [-1, 1]) {
    const x = s * 6.2;
    pathLamps.push([x, gy(x, z) + 0.55, z]);
  }

  // ---- 陵门 ----
  const lingmenZ = -255;
  const lingmen = buildHall({ width: 27, depth: 11, wallHeight: 6.8, platformHeight: 1.6, wallColor: '#e8e4db', columnColor: '#d4cec2', roofColor: BLUE_ROOF, roofHeight: 5.8, overhang: 2.0, columns: 6, lift: 1.8, friezeColor: '#2c4b6c', doorColor: '#1d2834', windowColor: '#223446', roofRoughness: 0.38, roofMetalness: 0.3, steps: true });
  lingmen.position.set(0, gy(0, lingmenZ), lingmenZ); root.add(lingmen);
  for (const dx of [-7.4, 7.4]) { const a = archShape(3.1, 4.6, darkOpen); a.position.set(dx, 1.6 + 0.15, 5.56); lingmen.add(a); }
  addSign(lingmen, '天下為公', 1.0, 0, 1.6 + 6.8 * 0.8, 5.95, { fontSize: 96, color: '#f4dfa8', background: '#1e3d63', border: '#cba860', padding: 24, letterSpacing: 0.08 });
  for (const s of [-1, 1]) warmPane(lingmen, 1.9, 3.2, s * 7.4, 3.48, 5.66);
  warmPane(lingmen, 2.2, 3.2, 0, 3.5, 5.68);
  for (const s of [-1, 1]) warmPane(lingmen, 2.1, 1.9, s * 10.26, 5.54, 5.66);
  for (const s of [-1, 1]) pathLamps.push([s * 15.5, gy(s * 15.5, lingmenZ + 8) + 0.6, lingmenZ + 8]);

  // ---- 碑亭 ----
  const beitingZ = -382;
  const beiting = buildHall({ width: 16, depth: 16, wallHeight: 7.2, platformHeight: 1.8, wallColor: '#e6e1d7', columnColor: '#d4cec2', roofColor: BLUE_ROOF, roofHeight: 6.4, overhang: 2.2, doubleEave: true, columns: 6, lift: 1.9, friezeColor: '#2c4b6c', doorColor: '#23303f', windowColor: '#23303f', roofRoughness: 0.38, roofMetalness: 0.3, steps: true });
  beiting.position.set(0, gy(0, beitingZ), beitingZ); root.add(beiting);
  // stele inside
  addBox(beiting, 3.4, 5.0, 1.0, standard('#b9b4aa', { roughness: 0.85 }), 0, 1.8 + 2.5, 0.5);
  addSign(beiting, '碑亭', 0.85, 0, 1.8 + 7.2 * 0.82, 8.5, { fontSize: 92, color: '#f4dfa8', background: '#1e3d63', border: '#cba860', padding: 22 });
  for (const s of [-1, 1]) for (const k of [0.22, 0.38]) warmPane(beiting, 1.2, 1.8, s * 16 * k, 5.98, 8.14);
  warmPane(beiting, 2.2, 3.4, 0, 3.82, 8.16);
  for (const s of [-1, 1]) warmPane(beiting, 1.5, 1.1, s * 2.39, 13.32, 5.39);
  for (const s of [-1, 1]) pathLamps.push([s * 10, gy(s * 10, beitingZ + 10) + 0.6, beitingZ + 10]);

  // ---- 392-step stairway compressed into 30 broad terraces + side balustrades ----
  const stairStart = -432, stairEnd = -604;
  const stairN = 30;
  const stepDepth = (stairStart - stairEnd) / stairN;
  const startH = gy(0, stairStart), endH = gy(0, stairEnd);
  for (let i = 0; i < stairN; i++) {
    const z = stairStart - (i + 0.5) * stepDepth;
    const top = startH + ((endH - startH) * (i + 1)) / stairN + 0.32;
    const c = 0.86 + ((i * 7) % 5) * 0.018;
    const mat = standard('#d9d4ca', { roughness: 0.9 });
    addBox(root, 34, 5.0, stepDepth + 0.15, mat, 0, top - 2.5, z);
    // side balustrades
    for (const side of [-1, 1]) {
      addBox(root, 0.62, 1.25, stepDepth + 0.2, white, side * 17.45, top + 0.55, z);
      if (i % 2 === 0) addBox(root, 0.95, 2.15, 0.95, white, side * 17.45, top + 1.0, z);
      if (i % 2 === 0) pathLamps.push([side * 17.45, top + 2.27, z]);
      addBox(root, 0.24, 0.07, stepDepth * 0.86, warm, side * 17.45, top + 1.21, z);
    }
    void c;
  }
  // landings
  addBox(root, 54, 2.0, 12, white, 0, gy(0, -420) - 0.7, -422);
  addBox(root, 46, 5.0, 10, white, 0, startH + (endH - startH) * 0.52 - 2.3, -516);
  addBox(root, 66, 4.0, 22, white, 0, endH - 1.6, stairEnd - 7);
  // wide bottom stairs
  for (let i = 0; i < 4; i++) addBox(root, 23 + i * 2, 0.45, 2.2, white, 0, gy(0, lingmenZ) + 0.25 + (3 - i) * 0.34, lingmenZ + 10.5 + i * 1.5);

  // ---- 祭堂 (main memorial hall) ----
  const jitangZ = -621;
  const jitang = buildHall({ width: 35, depth: 24, wallHeight: 13, platformHeight: 3.4, wallColor: '#e9e5dc', columnColor: '#d3cdc1', roofColor: BLUE_ROOF, roofHeight: 11.5, overhang: 3.3, doubleEave: true, columns: 8, lift: 2.8, friezeColor: '#2b4766', doorColor: '#1b2532', windowColor: '#1f2e3f', roofRoughness: 0.32, roofMetalness: 0.32, steps: true });
  jitang.position.set(0, gy(0, jitangZ), jitangZ); root.add(jitang);
  for (const dx of [-8.6, 8.6]) { const a = archShape(4.0, 6.8, darkOpen); a.position.set(dx, 3.4 + 0.15, 12.07); jitang.add(a); }
  addSign(jitang, '天地正氣', 1.25, 0, 3.4 + 13 * 0.74, 12.45, { fontSize: 104, color: '#f5e0a9', background: '#1c3a63', border: '#cba85e', padding: 26, letterSpacing: 0.08 });
  for (const s of [-1, 1]) warmPane(jitang, 2.0, 4.2, s * 8.6, 6.15, 12.16);
  warmPane(jitang, 2.6, 5.4, 0, 6.9, 12.18);
  for (const s of [-1, 1]) warmPane(jitang, 2.5, 3.3, s * 13.3, 10.94, 12.16);
  for (const s of [-1, 1]) warmPane(jitang, 2.4, 1.8, s * 5.24, 23.94, 8.03);
  for (const s of [-1, 1]) pathLamps.push([s * 22, gy(s * 22, stairEnd - 7) + 0.6, stairEnd - 7]);
  for (const s of [-1, 1]) pathLamps.push([s * 22, gy(s * 22, jitangZ + 17) + 0.6, jitangZ + 17]);
  // 墓室 (behind the hall) — white granite dome
  const domeZ = -656;
  const domeY = gy(0, domeZ) + 0.5;
  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(13, 14.5, 7, 24), standard('#ddd9d0', { roughness: 0.86 })); domeBase.position.set(0, domeY + 3.5, domeZ); root.add(domeBase);
  const dome = addSphere(root, 12.6, standard('#e0dcd3', { roughness: 0.82 }), 0, domeY + 7.2, domeZ, 24, 14, [1, 0.72, 1]);
  addCylinder(root, 1.3, 2.2, 4.5, 10, standard('#d1c9b7', { roughness: 0.7 }), 0, domeY + 16.4, domeZ);

  // ---- cypress forest, rows along the spirit way ----
  const rng = (() => { let s = 1234567; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const coniferCols = ['#2f5a40', '#365f45', '#2b523b', '#3b6348'];
  const addPine = (lx: number, lz: number, h: number, col?: string) => addTree(root, lx, gy(lx, lz) - 0.3, lz, h, col ?? coniferCols[Math.floor(rng() * coniferCols.length)], 1);
  for (let z = -18; z >= -238; z -= 13) {
    for (const side of [-1, 1]) {
      addPine(side * (9.5 + rng() * 1.2), z + (rng() - 0.5) * 2, 13 + rng() * 5);
      addPine(side * (18 + rng() * 5), z - 4 + rng() * 8, 14 + rng() * 7);
    }
  }
  // forest on both flanks of the stairs and hall
  for (let i = 0; i < 170; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const lx = side * (30 + rng() * 125);
    const lz = 20 - rng() * 770;
    // keep clearings around the gate, pavilion and top plaza
    if (Math.abs(lx) < 34 && lz < -230 && lz > -650) continue;
    addPine(lx, lz, 11 + rng() * 11);
  }
  // Some broadleaf maples for variety
  for (let i = 0; i < 30; i++) {
    const side = rng() < 0.5 ? -1 : 1; const lx = side * (24 + rng() * 80); const lz = 10 - rng() * 260;
    addTree(root, lx, gy(lx, lz) - 0.2, lz, 8 + rng() * 6, rng() < 0.5 ? '#48724d' : '#8a6a3a', 0);
  }
  for (const s of [-1, 1]) pathLamps.push([s * 12, gy(s * 12, 4) + 0.55, 4]);
  makeInstancedSpheres(root, pathLamps, 0.3, warm);
  return { group: root };
}

// ===========================================================================
// 明孝陵
// ===========================================================================
function stoneAnimal(kind: string, mat: THREE.Material, pedestalMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // pedestal
  addBox(g, 2.5, 0.9, 3.5, pedestalMat, 0, 0.45, 0);
  const y0 = 0.9;
  const body = (rx: number, ry: number, rz: number, y: number, z = 0) => addSphere(g, 1, mat, 0, y, z, 8, 6, [rx, ry, rz]);
  const leg = (x: number, z: number, h: number, r = 0.28) => addCylinder(g, r * 1.08, r, h, 6, mat, x, y0 + h / 2, z);
  if (kind === 'elephant') {
    body(1.05, 1.0, 1.55, y0 + 2.15); addSphere(g, 0.72, mat, 0, y0 + 2.35, 1.45, 8, 6);
    for (const sx of [-0.62, 0.62]) for (const sz of [-1.0, 1.0]) leg(sx, sz, 1.35, 0.32);
    addCylinder(g, 0.14, 0.26, 2.1, 6, mat, 0, y0 + 1.2, 1.95, { x: 0.4 }); addCylinder(g, 0.18, 0.22, 0.6, 6, mat, 0, y0 + 0.95, 2.25, { x: -0.5 });
    for (const sx of [-0.8, 0.8]) addSphere(g, 0.5, mat, sx, y0 + 2.0, 0.9, 6, 5, [0.4, 1, 0.9]);
  } else if (kind === 'camel') {
    body(0.85, 0.85, 1.45, y0 + 2.15); addSphere(g, 0.52, mat, 0, y0 + 2.95, -0.35, 6, 5, [1.5, 1.0, 0.9]); addSphere(g, 0.5, mat, 0, y0 + 2.85, 0.45, 6, 5, [1.4, 0.9, 0.85]);
    for (const sx of [-0.5, 0.5]) for (const sz of [-1.0, 1.0]) leg(sx, sz, 1.5, 0.22);
    addCylinder(g, 0.24, 0.34, 1.75, 6, mat, 0, y0 + 2.55, 1.5, { x: 0.36 }); addSphere(g, 0.48, mat, 0, y0 + 3.42, 1.85, 6, 5, [0.8, 0.9, 1.2]);
  } else if (kind === 'horse') {
    body(0.72, 0.8, 1.35, y0 + 2.05); addSphere(g, 0.46, mat, 0, y0 + 2.72, -0.36, 6, 5, [1.7, 1.0, 0.95]);
    for (const sx of [-0.45, 0.45]) for (const sz of [-1.0, 1.0]) leg(sx, sz, 1.35, 0.18);
    addCylinder(g, 0.25, 0.38, 1.5, 6, mat, 0, y0 + 2.55, 1.1, { x: 0.55 }); addSphere(g, 0.36, mat, 0, y0 + 3.3, 1.65, 6, 5, [0.8, 1.1, 1.5]);
  } else if (kind === 'lion') {
    body(0.68, 0.78, 0.98, y0 + 1.95); addSphere(g, 0.66, mat, 0, y0 + 2.75, 0.68, 7, 6, [1, 1, 0.9]); addSphere(g, 0.46, mat, 0, y0 + 2.78, 1.15, 6, 5, [0.95, 0.95, 0.85]);
    for (const sx of [-0.42, 0.42]) { leg(sx, 0.65, 1.1, 0.22); leg(sx, -0.62, 1.05, 0.24); }
    addSphere(g, 0.34, mat, 0, y0 + 2.15, 1.15, 6, 5, [1.2, 1, 1]);
  } else if (kind === 'qilin') {
    body(0.68, 0.76, 1.2, y0 + 2.0); addSphere(g, 0.42, mat, 0, y0 + 2.66, 0.3, 6, 5, [1.5, 0.9, 0.85]);
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.82, 0.82]) leg(sx, sz, 1.25, 0.18);
    addCylinder(g, 0.22, 0.32, 1.25, 6, mat, 0, y0 + 2.45, 1.25, { x: 0.3 }); addSphere(g, 0.4, mat, 0, y0 + 3.08, 1.56, 6, 5, [0.9, 1, 1.2]);
    addCone(g, 0.16, 0.8, 6, mat, 0, y0 + 3.65, 1.45, { x: -0.25 }); addCone(g, 0.14, 0.7, 6, mat, 0.22, y0 + 3.58, 1.35, { x: -0.2, z: -0.3 }); addCone(g, 0.14, 0.7, 6, mat, -0.22, y0 + 3.58, 1.35, { x: -0.2, z: 0.3 });
  } else {
    body(0.72, 0.8, 1.25, y0 + 2.0);
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.85, 0.85]) leg(sx, sz, 1.25, 0.2);
    addSphere(g, 0.44, mat, 0, y0 + 2.75, 0.4, 6, 5, [1.5, 0.85, 0.9]); addCylinder(g, 0.2, 0.32, 1.1, 6, mat, 0, y0 + 2.45, 1.2, { x: 0.35 }); addSphere(g, 0.35, mat, 0, y0 + 3.05, 1.5, 6, 5, [0.85, 1, 1.2]);
  }
  g.scale.setScalar(0.95);
  return g;
}
function stoneOfficial(mat: THREE.Material, pedestalMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 2.2, 0.9, 2.2, pedestalMat, 0, 0.45, 0);
  addCylinder(g, 0.62, 0.9, 2.5, 8, mat, 0, 2.15, 0);
  addBox(g, 1.15, 1.25, 0.72, mat, 0, 3.9, 0);
  addSphere(g, 0.38, mat, 0, 4.85, 0, 8, 6);
  addCylinder(g, 0.2, 0.26, 1.2, 6, mat, 0.8, 4.0, 0.3, { z: -0.35 });
  addCylinder(g, 0.2, 0.26, 1.2, 6, mat, -0.8, 4.0, 0.3, { z: 0.35 });
  g.scale.setScalar(1.05);
  return g;
}

export function buildMingXiaoling(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const outer = new THREE.Group(); outer.name = 'ming-xiaoling';
  // Core axis: from 宝顶 (north) through 方城明楼 to 文武方门 (south)
  const frame = axisFrame(118.8347, 32.0608, 118.8352, 32.0580);
  const [ax, az] = ll(118.8347, 32.0608);
  const core = new THREE.Group(); core.position.set(ax, 0, az); core.rotation.y = frame.theta; outer.add(core);
  const gy = (lx: number, lz: number) => { const [wx, wz] = frame.toWorld(lx, lz); return terrain.heightAt(wx, wz); };
  const stone = standard('#c8c1b4', { roughness: 0.88 });
  const stoneDark = standard('#a39c90', { roughness: 0.9 });
  const darkOpen = standard('#1d1915', { roughness: 0.85 });
  const red = standard(RED_WALL, { roughness: 0.82 });
  const tileCap = standard('#4b4a47', { roughness: 0.72 });
  const whiteBal = standard('#d6d0c3', { roughness: 0.86 });

  // Helper for red enclosure wall with grey tile cap
  const wall = (x: number, z: number, w: number, d: number, h = 4.4, m: THREE.Material = red) => {
    addBox(core, w, h, d, m, x, gy(0, 0) * 0 + (gy(x, z) + h / 2), z);
    addBox(core, w + 0.4, 0.42, d + 0.4, tileCap, x, gy(x, z) + h + 0.2, z);
  };
  void wall;

  // ---- 方城明楼 ----
  const fz = 0;
  const fy = gy(0, fz);
  const fang = new THREE.Group(); fang.position.set(0, fy, fz); core.add(fang);
  // massive stone base with central arched tunnel
  for (const sx of [-1, 1]) addBox(fang, 17, 16, 28, stone, sx * 15.5, 8, 0);
  addBox(fang, 14, 8, 28, stoneDark, 0, 12, 0);
  addBox(fang, 48.6, 0.8, 29, whiteBal, 0, 16.5, 0);
  // tunnel interior + arch rings
  addBox(fang, 14, 0.3, 28, standard('#6d685f', { roughness: 0.95 }), 0, 0.2, 0);
  for (const sz of [1, -1]) {
    const arch = archShape(14, 8, darkOpen); arch.position.set(0, 0.25, sz * 14.04); if (sz < 0) arch.rotation.y = Math.PI; fang.add(arch);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7.15, 0.65, 6, 24, Math.PI), stoneDark); ring.position.set(0, 8.25, sz * 14.2); fang.add(ring);
  }
  // top balustrade
  for (const sx of [-1, 1]) addBox(fang, 0.55, 1.3, 29, whiteBal, sx * 24.05, 17.5, 0);
  without: for (let i = -2; i <= 2; i++) { addBox(fang, 14.2, 1.3, 0.55, whiteBal, 0, 17.5, i * 5.8); break without; }
  // 明楼 on top
  const minglou = buildHall({ width: 37, depth: 17, wallHeight: 9.5, platformHeight: 0.9, wallColor: '#a13a2a', columnColor: '#8e2e22', roofColor: YELLOW_ROOF, roofHeight: 7.2, overhang: 2.4, doubleEave: true, columns: 8, lift: 2.1, friezeColor: '#6d2b1f', doorColor: '#4a2118', windowColor: '#4a2118', roofRoughness: 0.38, roofMetalness: 0.3, baseColor: '#cdc6b8' });
  minglou.position.set(0, 17.0, 0); fang.add(minglou);
  addSign(minglou, '明孝陵', 1.45, 0, 0.9 + 9.5 * 0.76, 8.95, { fontSize: 110, color: '#f5dea6', background: '#54251a', border: '#d3b063', padding: 26, letterSpacing: 0.12 });

  // ---- 宝顶 (wooded tumulus) ----
  const by = gy(0, -78);
  const moundMat = new THREE.MeshStandardMaterial({ color: '#35583f', roughness: 0.98 });
  const mound = addSphere(core, 39, moundMat, 0, by - 2.5, -80, 20, 12, [1, 0.55, 1]);
  addCylinder(core, 41, 42.5, 3.2, 32, stoneDark, 0, by + 1.1, -80);
  const ringTop = new THREE.Mesh(new THREE.TorusGeometry(41, 0.85, 6, 48), stone); ringTop.rotation.x = Math.PI / 2; ringTop.position.set(0, by + 2.9, -80); core.add(ringTop);
  // trees on the tumulus
  const rng = (() => { let s = 987654321; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  for (let i = 0; i < 36; i++) {
    const a = rng() * Math.PI * 2, rad = Math.sqrt(rng()) * 34;
    const lx = Math.cos(a) * rad, lz = -80 + Math.sin(a) * rad * 0.9;
    const localY = by + 2.5 + Math.sqrt(Math.max(0, 1 - (rad / 39) ** 2)) * 18;
    addTree(core, lx, localY, lz, 9 + rng() * 6, rng() < 0.5 ? '#365f44' : '#2f553d', 0);
  }
  void mound;

  // ---- 内红门 ----
  const innerGateZ = 34;
  const ig = new THREE.Group(); ig.position.set(0, gy(0, innerGateZ), innerGateZ); core.add(ig);
  addBox(ig, 38, 5.6, 3.0, red, 0, 2.8, 0);
  addBox(ig, 38.8, 0.7, 3.8, tileCap, 0, 5.8, 0);
  for (const dx of [-9.5, 0, 9.5]) { const a = archShape(4.2, 4.4, darkOpen); a.position.set(dx, 0.12, 1.55); ig.add(a); }

  // ---- 享殿 ----
  const xdZ = 66;
  const xd = buildHall({ width: 56, depth: 25, wallHeight: 11.0, platformHeight: 2.2, wallColor: '#a63c2b', columnColor: '#8f2e22', roofColor: YELLOW_ROOF, roofHeight: 10.0, overhang: 2.9, doubleEave: true, columns: 12, lift: 2.6, friezeColor: '#6e2b1f', doorColor: '#482018', windowColor: '#482018', roofRoughness: 0.38, roofMetalness: 0.3, baseColor: '#cfc8ba' });
  xd.position.set(0, gy(0, xdZ), xdZ); core.add(xd);
  addSign(xd, '享殿', 1.3, 0, 2.2 + 11.0 * 0.76, 13.0, { fontSize: 110, color: '#f5dea6', background: '#54251a', border: '#d3b063', padding: 26 });
  // stone incense burner / platform in front
  addBox(core, 7, 0.9, 3.2, stone, 0, gy(0, xdZ + 22) + 0.45, xdZ + 22);
  addSphere(core, 1.35, stoneDark, 0, gy(0, xdZ + 22) + 2.1, xdZ + 22, 10, 8, [1, 1.15, 1]);
  addCylinder(core, 0.5, 0.7, 1.0, 8, stoneDark, 0, gy(0, xdZ + 22) + 1.2, xdZ + 22);

  // ---- 碑亭 ----
  const btZ = 108;
  const bt = buildHall({ width: 19, depth: 19, wallHeight: 8.2, platformHeight: 1.9, wallColor: '#aa3f2d', columnColor: '#8f2e22', roofColor: YELLOW_ROOF, roofHeight: 7.2, overhang: 2.3, doubleEave: true, columns: 6, lift: 2.0, friezeColor: '#6e2b1f', doorColor: '#482018', windowColor: '#482018', roofRoughness: 0.38, roofMetalness: 0.3, baseColor: '#cfc8ba' });
  bt.position.set(0, gy(0, btZ), btZ); core.add(bt);
  addBox(bt, 3.8, 5.6, 1.2, standard('#b9b3a8', { roughness: 0.85 }), 0, 1.9 + 2.8, 0.8);

  // ---- 文武方门 ----
  const wfZ = 140;
  const wf = new THREE.Group(); wf.position.set(0, gy(0, wfZ), wfZ); core.add(wf);
  addBox(wf, 44, 6.4, 10, red, 0, 3.2, 0);
  // yellow hip roof on top
  const gateRoof = createHipRoof({ width: 50, depth: 15, height: 4.7, color: YELLOW_ROOF, lift: 1.6, ornaments: true, metalness: 0.28, roughness: 0.4 });
  gateRoof.position.y = gy(0, wfZ) + 6.4; gateRoof.position.set(0, 6.4, 0); wf.add(gateRoof);
  for (const dx of [-12, 0, 12]) { const a = archShape(5.0, 5.2, darkOpen); a.position.set(dx, 0.12, 5.06); wf.add(a); }
  // set wf y properly (group children already local)
  // red enclosure walls around courtyard
  addBox(core, 1.6, 4.6, 114, red, 26.5, gy(26.5, 80) + 2.3, 82);
  addBox(core, 1.6, 4.6, 114, red, -26.5, gy(-26.5, 80) + 2.3, 82);
  addBox(core, 54, 0.5, 2.2, tileCap, 26.5, gy(26.5, 80) + 4.85, 82);
  addBox(core, 54, 0.5, 2.2, tileCap, -26.5, gy(-26.5, 80) + 4.85, 82);
  // front connecting walls from 方城 to 内红门 and 享殿
  for (const sx of [-1, 1]) {
    addBox(core, 1.6, 4.6, 34, red, sx * 26.5, gy(sx * 26.5, 17) + 2.3, 17);
    addBox(core, 54, 0.5, 2.2, tileCap, sx * 26.5, gy(sx * 26.5, 17) + 4.85, 17);
  }
  addBox(core, 1.6, 4.6, 26, red, 29.5, gy(29.5, 146) + 2.3, 146);
  addBox(core, 1.6, 4.6, 26, red, -29.5, gy(-29.5, 146) + 2.3, 146);
  // central stone path
  for (let z = 22; z <= 134; z += 8) {
    addBox(core, 9, 0.28, 8.2, stone, 0, gy(0, z) + 0.16, z);
  }

  // ---- 金水桥 ----
  const jqZ = 160;
  const jqY = gy(0, jqZ);
  addBox(core, 46, 0.35, 10, standard('#3a6e7c', { roughness: 0.2, metalness: 0.3 }), 0, jqY + 0.28, jqZ);
  for (const dx of [-9, 0, 9]) {
    addBox(core, 5.2, 0.65, 12.5, whiteBal, dx, jqY + 1.05, jqZ);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.45, 6, 14, Math.PI), stone); arch.rotation.y = Math.PI / 2; arch.position.set(dx, jqY + 0.75, jqZ); core.add(arch);
  }
  // stone 棂星门 / 望柱 in front
  for (const sx of [-13, -4.5, 4.5, 13]) addBox(core, 0.75, 4.2, 0.75, whiteBal, sx, gy(sx, 172) + 2.1, 172);

  // trees around courtyards and slope
  const treePositions: [number, number, number, string][] = [
    [-20, 22, 12, '#3c6448'], [20, 22, 12, '#3c6448'], [-20, 50, 11, '#456f50'], [20, 50, 11, '#456f50'],
    [-20, 92, 12, '#3d664a'], [20, 92, 12, '#3d664a'], [-20, 122, 11, '#446e4f'], [20, 122, 11, '#446e4f'],
    [-38, 147, 13, '#3a6246'], [38, 147, 13, '#3a6246'], [-42, 75, 14, '#3a6246'], [42, 75, 14, '#3a6246'],
    [-40, 36, 13, '#3d664a'], [40, 36, 13, '#3d664a'], [-32, 185, 11, '#416948'], [32, 185, 11, '#416948'],
    [-8, 152, 12, '#b2623e'], [9, 150, 11, '#c08b3f'], [-6, 125, 11, '#b2623e'], [7, 92, 12, '#c4923f'],
  ];
  for (const [lx, lz, h, col] of treePositions) addTree(core, lx, gy(lx, lz) - 0.2, lz, h, col, 0);
  for (let i = 0; i < 45; i++) {
    const side = rng() < 0.5 ? -1 : 1; const lx = side * (42 + rng() * 70); const lz = 185 - rng() * 280;
    addTree(core, lx, gy(lx, lz) - 0.3, lz, 10 + rng() * 8, rng() < 0.65 ? '#3a6246' : '#4d7752', rng() < 0.3 ? 1 : 0);
  }

  // ---- 石象路 (Sacred Way) at its real OSM alignment ----
  const wayLL: [number, number][] = [
    [118.8377027, 32.049451], [118.837664, 32.0494628], [118.8373303, 32.0495342], [118.8367376, 32.0498184],
    [118.8362709, 32.050023], [118.8358363, 32.0501935], [118.8351497, 32.0504049], [118.8341413, 32.0506826],
    [118.8339096, 32.0507463], [118.8334372, 32.0508813], [118.8315789, 32.0514327], [118.8314218, 32.0515679],
  ];
  const wayPts = wayLL.map(([lon, lat]) => ll(lon, lat));
  // resample polyline by arc length so animals and trees are evenly spaced
  const cum: number[] = [0];
  for (let i = 1; i < wayPts.length; i++) cum.push(cum[i - 1] + Math.hypot(wayPts[i][0] - wayPts[i - 1][0], wayPts[i][1] - wayPts[i - 1][1]));
  const total = cum[cum.length - 1];
  const sampleAt = (s: number) => {
    s = Math.max(0, Math.min(total, s)); let i = 1; while (i < cum.length && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / Math.max(0.001, cum[i] - cum[i - 1]);
    const a = wayPts[i - 1], b = wayPts[i];
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / (cum[i] - cum[i - 1]), dz: (b[1] - a[1]) / (cum[i] - cum[i - 1]) };
  };
  const resampled: [number, number][] = []; for (let s = 0; s <= total; s += 8) { const q = sampleAt(s); resampled.push([q.x, q.z]); }
  outer.add(buildStonePathMesh(resampled, 7.5, terrain, '#c8c1b4', 0.22, 0.9));
  const animalMat = standard('#aaa59a', { roughness: 0.92 });
  const pedestalMat = standard('#9b958a', { roughness: 0.93 });
  const kinds = ['lion', 'xiezhi', 'camel', 'elephant', 'qilin', 'horse', 'horse'];
  kinds.forEach((kind, idx) => {
    const s = total * (0.09 + idx * 0.125);
    const q = sampleAt(s);
    const nx = -q.dz, nz = q.dx; // left normal
    for (const side of [-1, 1]) {
      const gx = q.x + nx * side * 6.4, gz = q.z + nz * side * 6.4;
      const a = stoneAnimal(kind, animalMat, pedestalMat);
      a.position.set(gx, terrain.heightAt(gx, gz) + 0.12, gz);
      // face inward across the path
      a.rotation.y = Math.atan2(-nx * side, -nz * side);
      outer.add(a);
    }
  });
  // trees along the Sacred Way (mix of green, ginkgo gold and maple red for autumn)
  const wayTreeCols = ['#3d6549', '#3e664a', '#c3923f', '#c3923f', '#b05d3c', '#a64f34', '#4a7452'];
  for (let s = 10; s < total - 8; s += 13) {
    const q = sampleAt(s);
    for (const side of [-1, 1]) {
      const off = 11 + rng() * 7;
      const gx = q.x - q.dz * side * off, gz = q.z + q.dx * side * off;
      addTree(outer, gx, terrain.heightAt(gx, gz) - 0.25, gz, 10 + rng() * 7, wayTreeCols[Math.floor(rng() * wayTreeCols.length)], 0);
    }
  }
  // 翁仲路 connector: from west end of Sacred Way north to the mausoleum gate
  const westEnd = wayPts[wayPts.length - 1];
  const gateWorld = frame.toWorld(0, 172);
  const connector: [number, number][] = [westEnd, [westEnd[0] - 160, westEnd[1] - 190], [gateWorld[0] - 60, gateWorld[1] + 80], gateWorld];
  outer.add(buildStonePathMesh(connector, 5.5, terrain, '#bdb6a8', 0.2, 0.92));
  for (let i = 0; i < 4; i++) {
    const t = 0.25 + i * 0.16;
    const p = connector[1]; void p;
    const qx = westEnd[0] + (gateWorld[0] - westEnd[0]) * t - 18, qz = westEnd[1] + (gateWorld[1] - westEnd[1]) * t;
    for (const side of [-1, 1]) {
      const o = stoneOfficial(animalMat, pedestalMat); o.position.set(qx + side * 4.6, terrain.heightAt(qx + side * 4.6, qz) + 0.15, qz); o.rotation.y = side * Math.PI / 2; outer.add(o);
    }
  }
  for (let i = 0; i < 40; i++) {
    const t = rng(); const cx = westEnd[0] + (gateWorld[0] - westEnd[0]) * t, cz = westEnd[1] + (gateWorld[1] - westEnd[1]) * t;
    const side = rng() < 0.5 ? -1 : 1; const off = 10 + rng() * 16;
    const gx = cx + side * off, gz = cz + (rng() - 0.5) * 20;
    addTree(outer, gx, terrain.heightAt(gx, gz) - 0.2, gz, 9 + rng() * 7, wayTreeCols[Math.floor(rng() * wayTreeCols.length)], 0);
  }
  // 梅花山 plum blossom drift south of the core
  const plumCols = ['#d98aa6', '#e6a6b8', '#c66d8f', '#efc1cb', '#d27a67'];
  for (let i = 0; i < 55; i++) {
    const gx = gateWorld[0] + (rng() - 0.5) * 280, gz = gateWorld[1] + 20 + rng() * 140;
    addTree(outer, gx, terrain.heightAt(gx, gz) - 0.2, gz, 5.5 + rng() * 4, plumCols[Math.floor(rng() * plumCols.length)], 0);
  }
  return { group: outer };
}

// ===========================================================================
// 灵谷寺 · 灵谷塔
// ===========================================================================
export function buildLinggusi(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.86291, 32.05768);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'linggusi'; g.position.set(x, ground, z);
  const red = standard('#a33a2b', { roughness: 0.82 });
  const tile = standard('#4b4e4e', { roughness: 0.65 });
  const white = standard('#d7d1c6', { roughness: 0.86 });
  const yellow = '#c59a35';
  const addHallLocal = (hall: THREE.Group, lx: number, lz: number) => { hall.position.set(lx, terrain.heightAt(x + lx, z + lz) - ground + 0.2, lz); g.add(hall); };

  // Temple compound (west side)
  const hall1 = buildHall({ width: 27, depth: 15, wallHeight: 8.6, platformHeight: 1.8, wallColor: '#e6dcc4', columnColor: '#a23428', roofColor: yellow, roofHeight: 7.0, overhang: 2.2, doubleEave: true, columns: 8, lift: 2.0, friezeColor: '#6d2d20', doorColor: '#4c2319', windowColor: '#4c2319', roofRoughness: 0.38, roofMetalness: 0.3, baseColor: '#cfc8b9' });
  addHallLocal(hall1, -22, 4);
  addSign(hall1, '靈谷寺', 1.35, 0, 1.8 + 8.6 * 0.76, 7.95, { fontSize: 108, color: '#f5dea6', background: '#54251a', border: '#d3b063', padding: 26 });
  const hall2 = buildHall({ width: 20, depth: 12, wallHeight: 7.2, platformHeight: 1.5, wallColor: '#b84231', columnColor: '#8d2d21', roofColor: '#4b4e4e', roofHeight: 5.5, overhang: 2.0, columns: 6, lift: 1.6, friezeColor: '#55271c', doorColor: '#4a2219', windowColor: '#4a2219', roofMetalness: 0.15, roofRoughness: 0.55 });
  addHallLocal(hall2, -22, -26);
  // red walls & gate
  addBox(g, 1.4, 4.2, 70, red, terrain.heightAt(x - 42, z) - ground + 2.0, 0, -10);
  addBox(g, 1.4, 4.2, 70, red, terrain.heightAt(x + 2, z) - ground + 2.0, 0, -10);
  addBox(g, 45, 4.2, 1.4, red, terrain.heightAt(x - 20, z - 44) - ground + 2.0, 0, -44);
  addBox(g, 47, 0.5, 2.2, tile, terrain.heightAt(x - 42, z) - ground + 4.2, 0, -10);
  addBox(g, 47, 0.5, 2.2, tile, terrain.heightAt(x + 2, z) - ground + 4.2, 0, -10);
  // stone path
  for (let lz = 58; lz >= -36; lz -= 7) addBox(g, 7, 0.3, 7.2, standard('#c7c0b3', { roughness: 0.92 }), terrain.heightAt(x - 22, z + lz) - ground + 0.18, -22, lz);
  // 灵谷塔 (east side, on higher ground)
  const pagoda = buildPagoda({ tiers: 9, baseRadius: 6.1, tierHeight: 5.3, wallColor: '#d7d1c4', roofColor: '#3a5d62', spireColor: '#d8b05a', baseColor: '#c6bfb2', roofOverhang: 1.5, roofHeightFactor: 0.55, taper: 0.93, baseHeight: 2.0, glowWindow: true, balcony: false });
  pagoda.position.set(36, terrain.heightAt(x + 36, z - 10) - ground, -10);
  g.add(pagoda);
  // trees
  const rng = (() => { let s = 332211; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const cols = ['#2e573f', '#365f45', '#3f684b', '#b3763d', '#a85a3a'];
  for (let i = 0; i < 56; i++) {
    const lx = (rng() - 0.5) * 180, lz = (rng() - 0.5) * 150;
    if (Math.abs(lx + 22) < 26 && lz > -48 && lz < 45) continue;
    if (Math.abs(lx - 36) < 14 && Math.abs(lz + 10) < 14) continue;
    addTree(g, lx, terrain.heightAt(x + lx, z + lz) - ground - 0.2, lz, 10 + rng() * 8, cols[Math.floor(rng() * cols.length)], rng() < 0.35 ? 1 : 0);
  }
  void white; void makeInstancedSpheres;
  return { group: g };
}

// ===========================================================================
// 美龄宫
// ===========================================================================
export function buildMeilinggong(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.84075, 32.04915);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'meiling-palace'; g.position.set(x, ground, z);
  const wallGlass = createCurtainWallMaterial({ color: '#cdbb96', roughness: 0.68, metalness: 0.08, floorH: 3.7, colW: 2.8, centerX: x, centerZ: z, circumference: 120, nightColor: '#ffd096', nightStrength: 1.7, litFraction: 0.42, mullionColor: '#e6ddc9', tintDark: '#2a353b' });
  const white = standard('#e3dccf', { roughness: 0.8 });
  const stone = standard('#c2bbae', { roughness: 0.9 });

  // terrace + base
  addBox(g, 66, 1.2, 40, stone, 0, 0.6, 2);
  addBox(g, 40, 10.5, 17, wallGlass, 0, 1.2 + 5.25, 0);
  // white pilasters and cornice
  for (let i = 0; i <= 10; i++) { const px = -19.5 + i * 3.9; addBox(g, 0.75, 10.2, 0.7, white, px, 1.2 + 5.1, 8.6); addBox(g, 0.75, 10.2, 0.7, white, px, 1.2 + 5.1, -8.6); }
  addBox(g, 42, 0.9, 19, white, 0, 12.1, 0);
  // central entrance porch
  addBox(g, 13, 11.8, 6, wallGlass, 0, 1.2 + 5.9, 11.2);
  for (const px of [-5.5, -1.8, 1.8, 5.5]) addCylinder(g, 0.42, 0.46, 11.4, 10, white, px, 1.2 + 5.7, 14.4);
  addBox(g, 15, 0.8, 8.4, white, 0, 13.5, 11.4);
  // grand green glazed roof
  const roof = createHipRoof({ width: 48, depth: 26, height: 9.0, color: '#2e6b55', ridgeColor: '#c9a65c', lift: 2.4, ornaments: true, metalness: 0.35, roughness: 0.36 });
  roof.position.y = 13.9; g.add(roof);
  // roof ridge sign? add subtle plaque
  addSign(g, '美齡宮', 1.2, 0, 14.1, 15.5, { fontSize: 100, color: '#f3d99e', background: '#254a3e', border: '#cda85d', padding: 24, letterSpacing: 0.08 });
  // front staircase & driveway
  for (let i = 0; i < 4; i++) addBox(g, 22 - i * 1.5, 0.38, 1.4 + i * 0.6, stone, 0, 0.95 - i * 0.2, 22 + i * 0.9);
  addBox(g, 80, 0.16, 70, standard('#b7b0a2', { roughness: 0.93 }), 0, 0.1, 30);
  // circular parterre & fountain
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(14, 14, 0.3, 36), standard('#4e7a55', { roughness: 0.95 })); lawn.position.set(0, 0.3, 34); g.add(lawn);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(14, 0.5, 6, 40), stone); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.52, 34); g.add(ring);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, 0.45, 28), stone); pool.position.set(0, 0.55, 34); g.add(pool);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 0.18, 28), standard('#2f6c7a', { roughness: 0.16, metalness: 0.3 })); water.position.set(0, 0.78, 34); g.add(water);
  addCylinder(g, 0.12, 0.26, 3.2, 6, glowMat('#e2f2ff', '#c4e4ff', 2.1, 0.2), 0, 2.4, 34);
  // trees (famous parasol avenue feel)
  const rng = (() => { let s = 555111; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  for (let i = 0; i < 38; i++) {
    const a = rng() * Math.PI * 2, rad = 34 + rng() * 32;
    const lx = Math.cos(a) * rad, lz = Math.sin(a) * rad - 6;
    if (Math.abs(lx) < 28 && lz > -18 && lz < 50) continue;
    addTree(g, lx, terrain.heightAt(x + lx, z + lz) - ground - 0.2, lz, 10 + rng() * 8, rng() < 0.6 ? '#3e6649' : '#4d7752', 0);
  }
  return { group: g };
}
