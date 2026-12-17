import * as THREE from 'three';
import { ll } from '../../config';
import { U, standard, glowMat, addBox, addCylinder, addSphere, addCone, addSign, buildHall, buildPaifang, buildPagoda, createHipRoof, createRadialRoof, addTree, makeInstancedSpheres, treeMat, BoxBatch } from '../kit';
import type { BuildContext, LandmarkBuildResult } from '../types';

const GREY_ROOF = '#4b4e4f';
const YELLOW_ROOF = '#c79a35';
const RED_WALL = '#a73a2c';

function archPlane(w: number, h: number, mat: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); s.lineTo(-w / 2, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(s, 14), mat);
}
function quatFromDir(dir: THREE.Vector3): THREE.Quaternion {
  const yaw = Math.atan2(-dir.z, dir.x); const dxz = Math.hypot(dir.x, dir.z); const pitch = Math.atan2(dir.y, dxz);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
}
function axisFrame(aLon: number, aLat: number, theta: number) {
  const [ax, az] = ll(aLon, aLat);
  const c = Math.cos(theta), s = Math.sin(theta);
  const toWorld = (lx: number, lz: number): [number, number] => [ax + lx * c + lz * s, az - lx * s + lz * c];
  return { theta, toWorld, c, s };
}
function waterLevel(terrain: { heightAt: (x: number, z: number) => number }, x: number, z: number) {
  return Math.max(0.18, terrain.heightAt(x, z) + 0.28);
}

// ---------------------------------------------------------------------------
// Pleasure boat (画舫) — local +X is the bow
// ---------------------------------------------------------------------------
function buildPleasureBoat(opts: { length?: number; roofColor?: string; hullColor?: string; lantern?: boolean; scale?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const L = opts.length ?? 9;
  const hullMat = standard(opts.hullColor ?? '#5f2b20', { roughness: 0.65, metalness: 0.08 });
  const woodMat = standard('#8f4a2e', { roughness: 0.7 });
  const cream = standard('#e8dcc2', { roughness: 0.8 });
  addBox(g, L, 1.15, 2.7, hullMat, 0, 0.62, 0);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.25, 3.1, 6), hullMat); bow.rotation.z = -Math.PI / 2; bow.position.set(L / 2 + 1.4, 0.72, 0); bow.scale.set(1, 1, 1.05); g.add(bow);
  addBox(g, 2.2, 0.75, 2.5, hullMat, -L / 2 - 0.8, 0.95, 0);
  // cabin
  addBox(g, L * 0.45, 1.65, 2.0, cream, -L * 0.08, 2.0, 0);
  addBox(g, L * 0.4, 0.6, 2.06, standard('#314046', { roughness: 0.35, metalness: 0.25 }), -L * 0.08, 2.25, 0);
  for (const sx of [-L * 0.17, 0, L * 0.17]) addCylinder(g, 0.07, 0.08, 2.1, 6, woodMat, sx, 2.1, 1.06);
  for (const sx of [-L * 0.17, 0, L * 0.17]) addCylinder(g, 0.07, 0.08, 2.1, 6, woodMat, sx, 2.1, -1.06);
  // curved roof canopy
  const roof = createHipRoof({ width: L * 0.52, depth: 2.9, height: 1.15, color: opts.roofColor ?? YELLOW_ROOF, lift: 0.42, ornaments: false, ridgeColor: '#8a6526', metalness: 0.2, roughness: 0.5 });
  roof.position.y = 2.95; g.add(roof);
  // lanterns
  const lanternMat = glowMat('#ffd7a0', '#ffb056', 3.2, 0.18, { roughness: 0.5 });
  const redLantern = glowMat('#ff6b4a', '#ff3b1e', 4.2, 0.35, { roughness: 0.5 });
  addSphere(g, 0.24, lanternMat, L / 2 + 1.4, 2.4, 0, 8, 6);
  addSphere(g, 0.2, redLantern, -L * 0.08, 2.4, 1.26, 8, 6); addSphere(g, 0.2, redLantern, -L * 0.08, 2.4, -1.26, 8, 6);
  addSphere(g, 0.2, redLantern, -L * 0.8, 2.2, 0.7, 8, 6); addSphere(g, 0.2, redLantern, -L * 0.8, 2.2, -0.7, 8, 6);
  g.scale.setScalar(opts.scale ?? 1);
  return g;
}

// ---------------------------------------------------------------------------
// 鸡鸣寺
// ---------------------------------------------------------------------------
export function buildJimingTemple(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.7899275, 32.0629615);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'jiming-temple'; g.position.set(x, 0, z);
  const gy = (lx: number, lz: number) => terrain.heightAt(x + lx, z + lz);
  const yellow = '#d9b45e';
  const tile = '#4d4238';
  const red = standard('#a33a2b', { roughness: 0.82 });
  const roofTile = standard(tile, { roughness: 0.6, metalness: 0.1 });
  // terraces
  for (const [tz, tw, td, th] of [[36, 34, 16, 2.2], [12, 42, 22, 2.6], [-22, 40, 26, 2.4], [-48, 28, 18, 1.8]] as const) {
    addBox(g, tw, th, td, standard('#c9c3b6', { roughness: 0.92 }), 0, gy(0, tz) + th / 2 - 0.2, tz);
  }
  // 山门
  const gate = buildHall({ width: 17, depth: 9, wallHeight: 6.2, platformHeight: 1.2, wallColor: yellow, columnColor: '#973226', roofColor: tile, roofHeight: 4.2, overhang: 1.7, columns: 6, lift: 1.3, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.12 });
  gate.position.set(0, gy(0, 36) + 0.3, 36); g.add(gate);
  for (const dx of [-4.6, 4.6]) { const a = archPlane(2.9, 4.4, standard('#1e1713', { roughness: 0.9 })); a.position.set(dx, 1.2 + 0.2, 4.56); gate.add(a); }
  addSign(gate, '古雞鳴寺', 1.05, 0, 1.2 + 6.2 * 0.78, 4.85, { fontSize: 100, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 24, letterSpacing: 0.08 });
  // 大雄宝殿
  const main = buildHall({ width: 30, depth: 17, wallHeight: 9.0, platformHeight: 2.2, wallColor: yellow, columnColor: '#973226', roofColor: tile, roofHeight: 7.2, overhang: 2.4, doubleEave: true, columns: 10, lift: 2.2, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.12, baseColor: '#d6cfc2' });
  main.position.set(0, gy(0, 8) + 0.3, 8); g.add(main);
  addSign(main, '大雄寶殿', 1.25, 0, 2.2 + 9.0 * 0.77, 17 / 2 + 0.4, { fontSize: 104, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 24, letterSpacing: 0.1 });
  // 药师佛塔
  const pagoda = buildPagoda({ tiers: 7, baseRadius: 5.4, tierHeight: 4.9, wallColor: '#d7a849', roofColor: '#4b4038', spireColor: '#d6ae58', baseColor: '#cdc6b9', roofOverhang: 1.48, roofHeightFactor: 0.58, taper: 0.93, baseHeight: 2.2, glowWindow: true });
  pagoda.position.set(25, gy(25, -16) + 0.3, -16); pagoda.rotation.y = 0.12; g.add(pagoda);
  // side halls
  const side1 = buildHall({ width: 22, depth: 12, wallHeight: 7.0, platformHeight: 1.4, wallColor: yellow, columnColor: '#973226', roofColor: tile, roofHeight: 5.2, overhang: 2.0, columns: 6, lift: 1.6, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.12 });
  side1.position.set(-27, gy(-27, -6) + 0.3, -6); side1.rotation.y = Math.PI / 2; g.add(side1);
  const side2 = buildHall({ width: 22, depth: 12, wallHeight: 6.4, platformHeight: 1.2, wallColor: yellow, columnColor: '#973226', roofColor: tile, roofHeight: 5.0, overhang: 2.0, columns: 6, lift: 1.6, friezeColor: '#5d2a1e', doorColor: '#4b2219', windowColor: '#3d2019', roofRoughness: 0.55, roofMetalness: 0.12 });
  side2.position.set(-22, gy(-22, -38) + 0.3, -38); g.add(side2);
  // temple walls
  for (const sx of [-1, 1]) {
    addBox(g, 1.2, 4.0, 54, red, sx * 22, gy(sx * 22, 10) + 2.1, 10);
    addBox(g, 1.8, 0.5, 55, roofTile, sx * 22, gy(sx * 22, 10) + 4.3, 10);
  }
  addBox(g, 45, 4.0, 1.2, red, 0, gy(0, -40) + 2.1, -40);
  addBox(g, 46, 0.5, 1.8, roofTile, 0, gy(0, -40) + 4.3, -40);
  // stairs
  for (let i = 0; i < 6; i++) addBox(g, 14, 1.6, 1.7, standard('#d4cdc0', { roughness: 0.92 }), 0, gy(0, 27 + i * 1.3) + 0.4 + i * 0.22, 27 + i * 1.3);
  // rockery garden and trees
  addSphere(g, 3.2, standard('#9d978b', { roughness: 0.95 }), -10, gy(-10, -26) + 2.2, -26, 8, 6, [1.5, 1.2, 1.1]);
  addSphere(g, 2.1, standard('#a8a296', { roughness: 0.95 }), -6.5, gy(-6.5, -28) + 1.4, -28, 7, 5, [1.2, 1, 1.3]);
  const rng = (() => { let s = 444555; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const cols = ['#355e44', '#3e6649', '#487250', '#b1743e', '#a65838'];
  for (let i = 0; i < 64; i++) {
    const lx = (rng() - 0.5) * 130, lz = (rng() - 0.5) * 130 - 2;
    if (Math.abs(lx) < 28 && lz > -42 && lz < 44) continue;
    addTree(g, lx, gy(lx, lz) - 0.2, lz, 9 + rng() * 8, cols[Math.floor(rng() * cols.length)], rng() < 0.35 ? 1 : 0);
  }
  // warm windows & lanterns
  const lampPos: [number, number, number][] = [];
  for (const [lx, lz] of [[-7, 30], [7, 30], [-7, 20], [7, 20], [11, 10], [-11, 10], [19, -2], [31, -4]]) {
    addCylinder(g, 0.08, 0.12, 3.2, 6, standard('#403c36', { roughness: 0.6, metalness: 0.3 }), lx, gy(lx, lz) + 1.8, lz);
    lampPos.push([lx, gy(lx, lz) + 3.55, lz]);
  }
  makeInstancedSpheres(g, lampPos, 0.22, glowMat('#ffe3b6', '#ffc375', 3.0, 0.16));
  void ground; void createRadialRoof;
  return { group: g };
}

// ---------------------------------------------------------------------------
// 玄武湖
// ---------------------------------------------------------------------------
export function buildXuanwuLake(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const outer = new THREE.Group(); outer.name = 'xuanwu-lake';
  const stone = standard('#c8c1b3', { roughness: 0.92 });
  const stoneDark = standard('#a39c8f', { roughness: 0.93 });
  const white = standard('#ded8cc', { roughness: 0.88 });
  const warm = glowMat('#ffe3b8', '#ffc67a', 3.2, 0.16);
  const redLantern = glowMat('#ff6a49', '#ff3a1d', 4.2, 0.3);

  const ISL: Record<string, [number, number]> = {
    huanzhou: [118.78854, 32.07451], yingzhou: [118.78883, 32.07407], lingzhou: [118.79351, 32.07013],
    liangzhou: [118.78957, 32.07875], cuizhou: [118.79443, 32.07804],
  };
  const islandPos = (key: string): [number, number] => { const [lon, lat] = ISL[key]; return ll(lon, lat); };
  const makeIsland = (key: string): { g: THREE.Group; gy: (lx: number, lz: number) => number; wx: number; wz: number } => {
    const [wx, wz] = islandPos(key);
    const base = Math.max(0.45, terrain.heightAt(wx, wz));
    const g = new THREE.Group(); g.position.set(wx, base, wz); outer.add(g);
    return { g, gy: (lx, lz) => terrain.heightAt(wx + lx, wz + lz) - base, wx, wz };
  };

  // ---- 环洲: rockery + 童子拜观音 + pavilion ----
  {
    const { g, gy } = makeIsland('huanzhou');
    addBox(g, 60, 0.6, 20, stone, 0, 0.25, 0);
    const rockMat = standard('#8f8a80', { roughness: 0.98, flatShading: true });
    addSphere(g, 6.2, rockMat, -8, 4.2, -1, 8, 6, [1.2, 1.5, 0.9]);
    addSphere(g, 4.2, rockMat, -1.5, 2.6, 2, 8, 5, [1.4, 1.0, 1.0]);
    addSphere(g, 3.0, rockMat, -11, 1.8, 3, 7, 5, [1.1, 1.2, 1.2]);
    addSphere(g, 1.7, white, -8.5, 8.3, -0.2, 10, 8, [1, 1.25, 1]);
    addCylinder(g, 0.7, 1.1, 2.6, 8, white, -8.5, 10.2, -0.2);
    addSphere(g, 0.7, white, -8.5, 11.9, -0.2, 10, 8);
    // pavilion
    const pav = new THREE.Group(); pav.position.set(14, gy(14, 0) + 0.35, 0); g.add(pav);
    addCylinder(pav, 4.8, 5.2, 0.6, 6, stone, 0, 0.3, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; addCylinder(pav, 0.18, 0.21, 4.2, 8, standard('#a23327', { roughness: 0.6 }), Math.sin(a) * 3.4, 2.7, Math.cos(a) * 3.4); }
    const pavRoof = createRadialRoof(0.4, 6.0, 2.8, '#c79a35', { sides: 6, lift: 0.5, metalness: 0.25, roughness: 0.45 }); pavRoof.position.y = 5.7; pav.add(pavRoof);
    addSphere(pav, 0.4, standard('#d5ae58', { roughness: 0.35, metalness: 0.5 }), 0, 8.75, 0, 8, 6);
    addSign(pav, '環洲', 0.9, 0, 6.0, 3.7, { fontSize: 100, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 22 });
    const rng = (() => { let s = 777333; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    for (let i = 0; i < 16; i++) { const lx = (rng() - 0.5) * 80, lz = (rng() - 0.5) * 34; if (Math.abs(lx) < 12 && Math.abs(lz) < 8) continue; addTree(g, lx, gy(lx, lz), lz, 8 + rng() * 6, i % 3 === 0 ? '#c48a3d' : '#4a7551', 0); }
  }

  // ---- 樱洲: cherry blossom grove + covered corridor ----
  {
    const { g, gy } = makeIsland('yingzhou');
    // covered walkway along X
    const corridor = new THREE.Group(); corridor.position.set(0, gy(0, 0) + 0.3, 0); g.add(corridor);
    addBox(corridor, 54, 0.35, 4.2, stone, 0, 0.18, 0);
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) addCylinder(corridor, 0.13, 0.16, 3.2, 6, standard('#9c3327', { roughness: 0.6 }), -25 + i * 5.55, 1.85, s * 1.65);
    const corrRoof = createHipRoof({ width: 56, depth: 4.9, height: 1.7, color: GREY_ROOF, lift: 0.6, ornaments: false, metalness: 0.12, roughness: 0.6 });
    corrRoof.position.y = 3.5; corridor.add(corrRoof);
    addSign(corridor, '櫻洲', 0.9, 0, 2.8, 2.3, { fontSize: 100, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 22 });
    const pinks = ['#e5a3b5', '#d98fa5', '#f0c3ce', '#eab6c3', '#dda0b2', '#f3d0d8'];
    const rng = (() => { let s = 111222; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    for (let i = 0; i < 46; i++) {
      const lx = (rng() - 0.5) * 110, lz = (rng() - 0.5) * 44;
      if (Math.abs(lz) < 4.5 && Math.abs(lx) < 30) continue;
      addTree(g, lx, gy(lx, lz), lz, 6 + rng() * 4.5, pinks[Math.floor(rng() * pinks.length)], 0);
    }
    // riverside pavilion
    const pav = new THREE.Group(); pav.position.set(20, gy(20, 14) + 0.4, 14); g.add(pav);
    addCylinder(pav, 3.4, 3.8, 0.5, 6, stone, 0, 0.25, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; addCylinder(pav, 0.14, 0.17, 3.4, 6, standard('#9c3327', { roughness: 0.6 }), Math.sin(a) * 2.4, 2.1, Math.cos(a) * 2.4); }
    const roof = createRadialRoof(0.3, 4.4, 2.1, '#c79a35', { sides: 6, lift: 0.35, metalness: 0.2, roughness: 0.5 }); roof.position.y = 4.6; pav.add(roof);
  }

  // ---- 梁洲: principal pavilion (览胜轩) + garden ----
  {
    const { g, gy } = makeIsland('liangzhou');
    const hall = buildHall({ width: 26, depth: 15, wallHeight: 7.2, platformHeight: 1.6, wallColor: '#e8dfcb', columnColor: '#9a3328', roofColor: YELLOW_ROOF, roofHeight: 6.2, overhang: 2.2, doubleEave: true, columns: 8, lift: 1.9, friezeColor: '#5e2c1f', doorColor: '#4a2219', windowColor: '#3c2019', roofRoughness: 0.4, roofMetalness: 0.3, baseColor: '#cdc6b8' });
    hall.position.set(-4, gy(-4, 0) + 0.35, 0); g.add(hall);
    addSign(hall, '覽勝軒', 1.05, 0, 1.6 + 7.2 * 0.77, 15 / 2 + 0.4, { fontSize: 100, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 22 });
    const pav = new THREE.Group(); pav.position.set(32, gy(32, 12) + 0.4, 12); g.add(pav);
    addCylinder(pav, 3.6, 4.0, 0.5, 6, stone, 0, 0.25, 0);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; addCylinder(pav, 0.15, 0.18, 3.6, 6, standard('#9a3328', { roughness: 0.6 }), Math.sin(a) * 2.6, 2.25, Math.cos(a) * 2.6); }
    const roof = createRadialRoof(0.32, 4.7, 2.3, GREY_ROOF, { sides: 6, lift: 0.4, metalness: 0.15, roughness: 0.55 }); roof.position.y = 4.8; pav.add(roof);
    const rng = (() => { let s = 888111; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    for (let i = 0; i < 38; i++) { const lx = (rng() - 0.5) * 120, lz = (rng() - 0.5) * 66; if (Math.abs(lx + 4) < 23 && Math.abs(lz) < 14) continue; addTree(g, lx, gy(lx, lz), lz, 8 + rng() * 7, i % 4 === 0 ? '#bd7c3d' : '#3f6b4a', i % 5 === 0 ? 1 : 0); }
  }

  // ---- 菱洲: amusement park with a small Ferris wheel ----
  let wheel: THREE.Group | null = null;
  {
    const { g, gy } = makeIsland('lingzhou');
    const wheelGroup = new THREE.Group(); wheelGroup.position.set(-4, gy(-4, 0) + 0.3, -2); wheelGroup.rotation.y = 0.25; g.add(wheelGroup);
    wheel = new THREE.Group(); wheel.userData.dynamic = true; wheelGroup.add(wheel);
    const whiteMetal = standard('#e9edf0', { roughness: 0.35, metalness: 0.4 });
    const frame = new THREE.Group(); wheelGroup.add(frame);
    for (const s of [-1, 1]) {
      addBox(frame, 0.8, 32, 0.8, whiteMetal, s * 9, 14.5, 0, { z: s * 0.24 });
      addBox(frame, 0.7, 33, 0.7, whiteMetal, s * 9, 14.5, 0, { z: -s * 0.24 });
      addBox(frame, 0.8, 1.2, 20, whiteMetal, s * 9, 29.5, 0);
      addBox(frame, 6, 0.8, 0.8, whiteMetal, s * 6.5, 15, 0);
    }
    const R = 19;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.42, 8, 64), whiteMetal); rim.position.set(0, 30, 0); wheel.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 6, 64), whiteMetal); rim2.position.set(0, 30, 0); wheel.add(rim2);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, R, 5), whiteMetal);
      spoke.position.set(Math.cos(a) * R / 2, 30 + Math.sin(a) * R / 2, 0); spoke.rotation.z = a + Math.PI / 2; wheel.add(spoke);
      const cabin = new THREE.Group(); cabin.position.set(Math.cos(a) * (R + 1.1), 30 + Math.sin(a) * (R + 1.1), 0);
      const col = ['#e05a4a', '#e8b14b', '#4d92c9', '#58a77a', '#d886b0'][i % 5];
      addBox(cabin, 2.1, 2.2, 2.3, standard(col, { roughness: 0.6, metalness: 0.1 }), 0, -0.4, 0);
      addBox(cabin, 2.2, 0.4, 2.4, whiteMetal, 0, 0.85, 0);
      const wl = addBox(cabin, 1.4, 0.8, 2.32, glowMat('#fff0d2', '#ffd08a', 2.8, 0.2), 0, 0.1, 0); void wl;
      wheel.add(cabin);
    }
    addBox(wheelGroup, 1.2, 1.2, 22, whiteMetal, 0, 30, 0);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      addTree(g, Math.cos(a) * 46, gy(Math.cos(a) * 46, Math.sin(a) * 34) + 0.1, Math.sin(a) * 34, 8 + (i % 4), i % 3 === 0 ? '#c38a3f' : '#44704c', 0);
    }
    addSign(wheelGroup, '菱洲', 1.0, 0, 8, 11, { fontSize: 100, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 22 });
  }

  // ---- 翠洲: woodland, lawn and pavilion ----
  {
    const { g, gy } = makeIsland('cuizhou');
    const rng = (() => { let s = 333999; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    for (let i = 0; i < 60; i++) { const lx = (rng() - 0.5) * 160, lz = (rng() - 0.5) * 80; addTree(g, lx, gy(lx, lz), lz, 9 + rng() * 9, i % 4 === 0 ? '#b77b3f' : '#3a6347', i % 3 === 0 ? 1 : 0); }
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(24, 25, 0.25, 36), standard('#5b8458', { roughness: 0.96 })); lawn.position.set(8, gy(8, 0) + 0.2, 0); g.add(lawn);
    const pav = new THREE.Group(); pav.position.set(8, gy(8, 0) + 0.4, 0); g.add(pav);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; addCylinder(pav, 0.16, 0.19, 3.8, 6, standard('#e2ddd1', { roughness: 0.7 }), Math.sin(a) * 2.8, 2.1, Math.cos(a) * 2.8); }
    const roof = createRadialRoof(0.32, 4.9, 2.4, '#c79a35', { sides: 6, lift: 0.4, metalness: 0.25, roughness: 0.5 }); roof.position.y = 4.5; pav.add(roof);
  }

  // ---- Causeways / bridges between islands ----
  const deckMat = standard('#c9c2b4', { roughness: 0.9 });
  const railMat = standard('#e2dcd0', { roughness: 0.85 });
  const pierMat = standard('#a8a295', { roughness: 0.93 });
  const causewayLamps: [number, number, number][] = [];
  const addCauseway = (keyA: string, keyB: string, width = 5.6, bend = 0) => {
    const [ax, az] = islandPos(keyA), [bx, bz] = islandPos(keyB);
    const dx = bx - ax, dz = bz - az; const L = Math.hypot(dx, dz);
    const nx = -dz / L, nz = dx / L;
    const mid1: [number, number] = [ax + dx * 0.33 + nx * bend, az + dz * 0.33 + nz * bend];
    const mid2: [number, number] = [ax + dx * 0.66 - nx * bend, az + dz * 0.66 - nz * bend];
    const ctrl = [new THREE.Vector3(ax, 1.0, az), new THREE.Vector3(mid1[0], 2.0, mid1[1]), new THREE.Vector3(mid2[0], 2.0, mid2[1]), new THREE.Vector3(bx, 1.0, bz)];
    const curve = new THREE.CatmullRomCurve3(ctrl); const NS = Math.max(12, Math.round(L / 14));
    const pts = curve.getSpacedPoints(NS);
    const batch = new BoxBatch();
    for (let i = 0; i < NS; i++) {
      const a = pts[i], b = pts[i + 1]; const dir = b.clone().sub(a); const len = dir.length(); if (len < 0.01) continue;
      const q = quatFromDir(dir); const mid = a.clone().add(b).multiplyScalar(0.5);
      batch.add(mid.clone().setY(mid.y - 0.15), q, new THREE.Vector3(len, 0.4, width), deckMat);
      const horiz = new THREE.Vector3(dir.x, 0, dir.z).normalize(); const right = new THREE.Vector3(-horiz.z, 0, horiz.x);
      for (const s of [-1, 1]) {
        const rp = mid.clone().addScaledVector(right, s * (width / 2 - 0.1)).setY(mid.y + 0.85);
        batch.add(rp, q, new THREE.Vector3(len, 0.9, 0.16), railMat);
        const rp2 = mid.clone().addScaledVector(right, s * (width / 2 - 0.1)).setY(mid.y + 0.55);
        batch.add(rp2, q, new THREE.Vector3(len, 0.12, 0.2), railMat);
      }
      if (i % 4 === 1) {
        const top = mid.y - 0.4; const base = Math.max(0, terrain.heightAt(mid.x, mid.z)) - 1.5; const hh = Math.max(1, top - base);
        batch.addYaw(new THREE.Vector3(mid.x, base + hh / 2, mid.z), Math.atan2(dir.x, dir.z), width * 0.75, hh, 2.2, pierMat);
      }
    }
    batch.build(outer, { castShadow: true, receiveShadow: true, frustumCulled: false });
    for (let i = 2; i < NS; i += 5) {
      const p = pts[i]; const dir = pts[i + 1].clone().sub(pts[i - 1]).normalize();
      const right = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      for (const s of [-1, 1]) {
        const bx = p.x + right.x * s * (width / 2 - 0.3), bz = p.z + right.z * s * (width / 2 - 0.3);
        addCylinder(outer, 0.07, 0.11, 3.0, 6, standard('#3f4347', { roughness: 0.6, metalness: 0.3 }), bx, p.y + 1.6, bz);
        causewayLamps.push([bx, p.y + 3.15, bz]);
      }
    }
  };
  addCauseway('huanzhou', 'liangzhou', 5.8, 20);
  addCauseway('huanzhou', 'lingzhou', 5.6, 26);
  addCauseway('liangzhou', 'cuizhou', 5.4, 18);
  addCauseway('lingzhou', 'cuizhou', 5.4, 22);
  addCauseway('huanzhou', 'yingzhou', 5.0, 8);
  // west gate causeway from shore to 环洲 (玄武门 → 环洲)
  {
    const [ax, az] = islandPos('huanzhou');
    const gx = -2607, gz = -4715;
    const ctrl = [new THREE.Vector3(gx, 1.2, gz), new THREE.Vector3((gx + ax) / 2, 2.4, (gz + az) / 2 - 14), new THREE.Vector3(ax, 1.0, az)];
    const curve = new THREE.CatmullRomCurve3(ctrl); const pts = curve.getSpacedPoints(20);
    const batch = new BoxBatch();
    for (let i = 0; i < 20; i++) {
      const a = pts[i], b = pts[i + 1]; const dir = b.clone().sub(a); const len = dir.length(); const q = quatFromDir(dir); const mid = a.clone().add(b).multiplyScalar(0.5);
      batch.add(mid.clone().setY(mid.y - 0.15), q, new THREE.Vector3(len, 0.4, 7), deckMat);
      const h = new THREE.Vector3(dir.x, 0, dir.z).normalize(); const r = new THREE.Vector3(-h.z, 0, h.x);
      for (const s of [-1, 1]) batch.add(mid.clone().addScaledVector(r, s * 3.4).setY(mid.y + 0.85), q, new THREE.Vector3(len, 0.9, 0.16), railMat);
    }
    batch.build(outer, { castShadow: true, receiveShadow: true, frustumCulled: false });
  }
  makeInstancedSpheres(outer, causewayLamps, 0.2, warm);

  // ---- 玄武门 (west gate with a gate tower) ----
  {
    const GX = -2607, GZ = -4715; const gy2 = terrain.heightAt(GX, GZ);
    const gate = new THREE.Group(); gate.position.set(GX, gy2, GZ); gate.rotation.y = Math.PI / 2; outer.add(gate);
    addBox(gate, 38, 10.5, 16, standard('#9e9a90', { roughness: 0.88 }), 0, 5.25, 0);
    addBox(gate, 40, 0.9, 18, standard('#b3aea3', { roughness: 0.86 }), 0, 10.9, 0);
    for (const side of [1, -1]) { const a = archPlane(7, 6.6, standard('#1c1612', { roughness: 0.9 })); a.position.set(0, 0.15, side * 8.06); if (side < 0) a.rotation.y = Math.PI; gate.add(a); }
    const gh = buildHall({ width: 30, depth: 11, wallHeight: 7.0, platformHeight: 1.0, wallColor: '#a83c2d', columnColor: '#8f2e22', roofColor: GREY_ROOF, roofHeight: 5.5, overhang: 2.1, doubleEave: true, columns: 8, lift: 1.8, friezeColor: '#5e2b1f', doorColor: '#4b2219', windowColor: '#3b1d17', roofRoughness: 0.55, roofMetalness: 0.14 });
    gh.position.y = 11.0; gate.add(gh);
    addSign(gh, '玄武門', 1.25, 0, 1.0 + 7.0 * 0.77, 11 / 2 + 0.4, { fontSize: 106, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 24, letterSpacing: 0.12 });
    for (const sx of [-13, -4.5, 4.5, 13]) addBox(gate, 0.72, 2.1, 0.72, white, sx, 12.2, 8.5);
    addBox(gate, 38, 0.9, 12, standard('#b5afa3', { roughness: 0.88 }), 0, 0.45, 0);
  }

  // ---- Boats cruising the lake ----
  const boats: { obj: THREE.Group; cx: number; cz: number; rx: number; rz: number; phase: number; speed: number; dir: number }[] = [];
  const boatDefs: [number, number, number, number, number, number][] = [
    [-2200, -4740, 150, 110, 0.4, 0.055], [-1250, -4220, 150, 170, 2.1, 0.045], [-1750, -5720, 330, 90, 3.2, 0.035],
    [-1150, -4950, 170, 200, 4.4, 0.05], [-1780, -4600, 150, 100, 5.0, 0.06], [-900, -4600, 140, 130, 1.2, 0.042],
  ];
  for (const [cx, cz, rx, rz, phase, speed] of boatDefs) {
    const boat = buildPleasureBoat({ length: 10, scale: 1.15, roofColor: YELLOW_ROOF });
    boat.userData.dynamic = true; outer.add(boat);
    boats.push({ obj: boat, cx, cz, rx, rz, phase, speed, dir: 1 });
  }
  // some moored boats at the west causeway dock
  for (let i = 0; i < 4; i++) { const b = buildPleasureBoat({ length: 9, scale: 1.0 }); b.position.set(-2330 + i * 6, 0.4, -4590 + i * 3.2); b.rotation.y = 0.6 + i * 0.15; outer.add(b); }

  // night lights on the lakeside (moon-like lanterns & pavilion lights)
  const lampPos: [number, number, number][] = [];
  for (const [lon, lat] of Object.values(ISL)) {
    const [wx, wz] = ll(lon, lat); const base = Math.max(0.45, terrain.heightAt(wx, wz));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.3; lampPos.push([wx + Math.cos(a) * 34, base + 3.4, wz + Math.sin(a) * 24]); }
  }
  makeInstancedSpheres(outer, lampPos, 0.26, warm);

  // ---- Lotus fields in the shallow bays around the five islands ----
  const padMats = [
    treeMat('#4a7551'),
    treeMat('#44704c'),
    treeMat('#3f6b4a'),
  ];
  const lotusMat = treeMat('#e6a6b8');
  const lotusRng = (() => { let s = 420071; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  for (const [lon, lat] of Object.values(ISL)) {
    const [cx, cz] = ll(lon, lat);
    for (let c = 0; c < 8; c++) {
      const a = lotusRng() * Math.PI * 2, r = 88 + lotusRng() * 96;
      const bx = cx + Math.cos(a) * r, bz = cz + Math.sin(a) * r;
      if (terrain.heightAt(bx, bz) > 0.12) continue; // only open water, never the island centres
      const n = 8 + Math.floor(lotusRng() * 6);
      for (let i = 0; i < n; i++) {
        const pa = lotusRng() * Math.PI * 2, pr = Math.sqrt(lotusRng()) * 19;
        const px = bx + Math.cos(pa) * pr, pz = bz + Math.sin(pa) * pr;
        if (terrain.heightAt(px, pz) > 0.14) continue;
        const padR = 1.25 + lotusRng() * 1.15;
        addCylinder(outer, padR, padR, 0.06, 8, padMats[Math.floor(lotusRng() * padMats.length)], px, 0.44, pz);
        if (lotusRng() < 0.2) addSphere(outer, 0.34 + lotusRng() * 0.2, lotusMat, px + (lotusRng() - 0.5) * 1.1, 0.75, pz + (lotusRng() - 0.5) * 1.1, 6, 4);
      }
    }
  }

  const update = (time: number) => {
    for (const b of boats) {
      const a = time * b.speed * b.dir + b.phase;
      const x = b.cx + Math.cos(a) * b.rx, z = b.cz + Math.sin(a) * b.rz;
      b.obj.position.set(x, 0.55 + Math.sin(time * 1.3 + b.phase) * 0.06, z);
      b.obj.rotation.y = -a; // tangent of the ellipse
    }
    if (wheel) wheel.rotation.x = time * 0.07;
  };
  void redLantern;
  return { group: outer, update };
}

// ---------------------------------------------------------------------------
// 夫子庙 · 秦淮河 (含 江南贡院明远楼、文德桥、大照壁)
// ---------------------------------------------------------------------------
export function buildConfuciusTemple(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  // Local frame: +X along the Qinhuai toward the east, +Z across the river to the south bank.
  const frame = axisFrame(118.7839704, 32.0223854, 0.505);
  const [ax, az] = ll(118.7839704, 32.0223854);
  const root = new THREE.Group(); root.name = 'confucius-temple'; root.position.set(ax, 0, az); root.rotation.y = frame.theta;
  const gy = (lx: number, lz: number) => { const [wx, wz] = frame.toWorld(lx, lz); return terrain.heightAt(wx, wz); };
  const waterAt = (lx: number, lz: number) => { const [wx, wz] = frame.toWorld(lx, lz); return waterLevel(terrain, wx, wz); };
  const stone = standard('#c7c0b3', { roughness: 0.9 });
  const stoneWhite = standard('#ddd8cd', { roughness: 0.86 });
  const tile = standard(GREY_ROOF, { roughness: 0.62, metalness: 0.12 });
  const darkOpen = standard('#1b1511', { roughness: 0.9 });
  const redWall = standard('#a83c2d', { roughness: 0.82 });
  const goldTile = standard('#c79a35', { roughness: 0.45, metalness: 0.25 });
  const lampRed = glowMat('#b83322', '#e02a14', 1.9, 0.14);

  // ---- 大成殿 ----
  const dcd = buildHall({ width: 30, depth: 18, wallHeight: 10.0, platformHeight: 2.6, wallColor: RED_WALL, columnColor: '#8b2d21', roofColor: YELLOW_ROOF, roofHeight: 8.0, overhang: 2.7, doubleEave: true, columns: 10, lift: 2.3, friezeColor: '#6c2a1e', doorColor: '#4a2118', windowColor: '#431e17', roofRoughness: 0.38, roofMetalness: 0.32, baseColor: '#d7d0c2' });
  dcd.position.set(0, gy(0, 0) + 0.25, 0); root.add(dcd);
  addSign(dcd, '大成殿', 1.25, 0, 2.6 + 10.0 * 0.78, 18 / 2 + 0.42, { fontSize: 110, color: '#f6dfa4', background: '#3b291b', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });
  addBox(root, 44, 0.4, 34, standard('#c2bbad', { roughness: 0.93 }), 0, gy(0, 12) + 0.2, 12);
  // 棂星门 (stone paifang)
  const lingxing = buildPaifang({ width: 25, height: 12.5, bays: 3, columnColor: '#d9d3c7', beamColor: '#cfc8ba', roofColor: '#3d6f79', columnRadius: 0.55, roofHeight: 1.25, baseColor: '#bdb6a8', plaque: '欞星門', plaqueColors: { background: '#21474f', border: '#d1ae65', color: '#f5dfa5' } });
  lingxing.position.set(0, gy(0, 40) + 0.2, 40); root.add(lingxing);
  // 天下文枢坊 (riverside)
  const tianxia = buildPaifang({ width: 20, height: 12.2, bays: 3, columnColor: '#93362a', beamColor: '#a5432f', roofColor: YELLOW_ROOF, columnRadius: 0.55, roofHeight: 1.4, baseColor: '#bdb6a8', plaque: '天下文樞', plaqueColors: { background: '#1e3f68', border: '#d6b566', color: '#f7e3ae' } });
  tianxia.position.set(0, gy(0, 82) + 0.2, 82); root.add(tianxia);

  // east and west long galleries flanking the courtyard
  for (const s of [-1, 1]) {
    const wing = buildHall({ width: 34, depth: 8, wallHeight: 5.4, platformHeight: 0.6, wallColor: '#e6ddc9', columnColor: '#993327', roofColor: GREY_ROOF, roofHeight: 3.6, overhang: 1.4, columns: 8, steps: false, friezeColor: '#5e2b1f', doorColor: '#4a2219', windowColor: '#3c2019', roofRoughness: 0.55, roofMetalness: 0.15 });
    wing.position.set(s * 27, gy(s * 27, 20) + 0.2, 20); wing.rotation.y = s * Math.PI / 2; root.add(wing);
  }

  // courtyard bronze censer, stone guardian lions and eave lanterns
  const bronze = standard('#5e4d36', { roughness: 0.42, metalness: 0.52 });
  const courtY = gy(0, 12) + 0.4;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    addCylinder(root, 0.32, 0.4, 1.75, 8, bronze, Math.cos(a) * 0.95, courtY + 0.88, 26 + Math.sin(a) * 0.95);
  }
  addCylinder(root, 1.2, 1.48, 1.65, 14, bronze, 0, courtY + 2.2, 26);
  addCylinder(root, 1.52, 1.52, 0.32, 16, bronze, 0, courtY + 3.12, 26);
  addCylinder(root, 1.2, 1.2, 0.12, 16, standard('#28211a', { roughness: 0.8 }), 0, courtY + 3.3, 26);
  for (const s of [-1, 1]) addBox(root, 0.2, 0.92, 0.26, bronze, s * 1.32, courtY + 3.85, 26);
  for (const s of [-1, 1]) {
    const lx = s * 11.5, lz = 35, ly = gy(lx, lz);
    addBox(root, 2.3, 0.35, 1.7, stoneWhite, lx, ly + 0.17, lz);
    addBox(root, 1.8, 1.25, 1.15, stoneWhite, lx, ly + 0.97, lz);
    addSphere(root, 0.62, stoneWhite, lx, ly + 1.92, lz - 0.25, 10, 8, [1, 0.95, 1.32]);
    addSphere(root, 0.5, stoneWhite, lx, ly + 2.42, lz + 0.38, 10, 8, [1, 1.15, 1]);
    addSphere(root, 0.34, stoneWhite, lx, ly + 2.85, lz + 0.48, 8, 6);
    for (const dx of [-0.33, 0.33]) {
      addCylinder(root, 0.16, 0.2, 0.9, 7, stoneWhite, lx + dx, ly + 1.78, lz + 0.55);
      addSphere(root, 0.21, stoneWhite, lx + dx, ly + 1.3, lz + 0.68, 7, 5);
    }
    addCylinder(root, 0.13, 0.16, 0.75, 6, stoneWhite, lx, ly + 2.4, lz - 0.7, { x: -0.5 });
  }
  const addEaveLanterns = (obj: THREE.Object3D, xs: number[], y: number, z: number) => {
    for (const lx of xs) {
      addCylinder(obj, 0.03, 0.03, 0.7, 5, darkOpen, lx, y + 0.55, z);
      addSphere(obj, 0.36, lampRed, lx, y, z, 8, 6, [1, 1.25, 1]);
    }
  };
  addEaveLanterns(dcd, [-12.3, -7.5, 7.5, 12.3], 11.7, 10.95);

  // ---- 文德桥 (arched stone bridge across the Qinhuai) ----
  {
    const BX = -43;
    const zStart = 76, zEnd = 146;
    const ctrl = [
      new THREE.Vector3(BX, gy(BX, zStart) + 0.5, zStart), new THREE.Vector3(BX - 1.0, waterAt(BX, 111) + 0.2, 100),
      new THREE.Vector3(BX + 0.6, waterAt(BX, 111) + 0.2, 124), new THREE.Vector3(BX, gy(BX, zEnd) + 0.5, zEnd),
    ];
    const curve = new THREE.CatmullRomCurve3(ctrl); const NS = 26; const pts = curve.getSpacedPoints(NS);
    // raise middle to make a graceful arch
    const wY = waterAt(BX, 111);
    for (let i = 0; i <= NS; i++) {
      const t = i / NS; pts[i].y = Math.max(pts[i].y, gy(BX + (t - 0.5) * 2, 76 + t * 70) + 0.4) + Math.sin(Math.PI * t) * 4.3;
    }
    const batch = new BoxBatch();
    const bDeck = standard('#c9c3b6', { roughness: 0.9 });
    const bRail = standard('#e0dacf', { roughness: 0.85 });
    for (let i = 0; i < NS; i++) {
      const a = pts[i], b = pts[i + 1]; const dir = b.clone().sub(a); const len = dir.length(); const q = quatFromDir(dir); const mid = a.clone().add(b).multiplyScalar(0.5);
      batch.add(mid.clone().setY(mid.y - 0.18), q, new THREE.Vector3(len + 0.1, 0.42, 7.2), bDeck);
      const h = new THREE.Vector3(dir.x, 0, dir.z).normalize(); const r = new THREE.Vector3(-h.z, 0, h.x);
      for (const s of [-1, 1]) {
        batch.add(mid.clone().addScaledVector(r, s * 3.45).setY(mid.y + 0.85), q, new THREE.Vector3(len, 0.9, 0.18), bRail);
        batch.add(mid.clone().addScaledVector(r, s * 3.45).setY(mid.y + 0.42), q, new THREE.Vector3(len, 0.14, 0.22), bRail);
      }
    }
    batch.build(root, { castShadow: true, receiveShadow: true, frustumCulled: false });
    // balusters
    for (let i = 0; i <= NS; i += 2) {
      const p = pts[i]; const dir = pts[Math.min(NS, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); const r = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      for (const s of [-1, 1]) addBox(root, 0.34, 1.35, 0.34, stoneWhite, p.x + r.x * s * 3.45, p.y + 1.15, p.z + r.z * s * 3.45);
    }
    // stone abutments
    addBox(root, 9, 2.0, 5.5, stone, BX, gy(BX, 78) + 0.2, 79);
    addBox(root, 9, 2.0, 5.5, stone, BX, gy(BX, 144) + 0.2, 143);
    void wY;
  }

  // ---- 大照壁 on the south bank ----
  {
    const WZ = 145;
    const wallY = gy(0, WZ);
    addBox(root, 80, 8.8, 2.4, redWall, 0, wallY + 4.4, WZ);
    addBox(root, 82, 0.55, 3.2, standard('#9a9488', { roughness: 0.9 }), 0, wallY + 0.28, WZ);
    addBox(root, 82.5, 0.5, 3.4, goldTile, 0, wallY + 9.05, WZ);
    addBox(root, 80.5, 0.9, 4.2, standard('#b78e33', { roughness: 0.42, metalness: 0.3 }), 0, wallY + 9.55, WZ);
    addSign(root, '秦淮流韻', 3.2, 0, wallY + 4.7, WZ - 1.32, { rotationY: Math.PI, fontSize: 110, color: '#f6d98f', background: 'transparent', letterSpacing: 0.18, padding: 18 });
  }

  // ---- 江南贡院 · 明远楼 ----
  {
    const MX = 163, MZ = 2;
    const baseY = gy(MX, MZ);
    const mg = new THREE.Group(); mg.position.set(MX, baseY, MZ); root.add(mg);
    addBox(mg, 30, 1.6, 30, stone, 0, 0.8, 0);
    const t1 = buildHall({ width: 17, depth: 17, wallHeight: 6.8, platformHeight: 1.2, wallColor: '#d4cbb8', columnColor: '#953128', roofColor: '#434b50', roofHeight: 4.4, overhang: 1.9, columns: 6, lift: 1.4, friezeColor: '#5a2b20', doorColor: '#452018', windowColor: '#3a1d18', roofRoughness: 0.55, roofMetalness: 0.15, baseColor: '#c4bdb0' });
    t1.position.y = 1.6; mg.add(t1);
    // side columns
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCylinder(mg, 0.24, 0.28, 8.6, 8, standard('#953128', { roughness: 0.6 }), sx * 8.1, 1.6 + 1.2 + 4.2, sz * 8.1);
    const t2 = buildHall({ width: 11.5, depth: 11.5, wallHeight: 4.6, platformHeight: 0.1, wallColor: '#d4cbb8', columnColor: '#953128', roofColor: '#434b50', roofHeight: 3.5, overhang: 1.6, columns: 4, lift: 1.2, friezeColor: '#5a2b20', doorColor: '#452018', windowColor: '#3a1d18', roofRoughness: 0.55, roofMetalness: 0.15 });
    t2.position.y = 1.6 + 1.2 + 6.8 + 2.2; mg.add(t2);
    const t3 = buildHall({ width: 7.4, depth: 7.4, wallHeight: 3.8, platformHeight: 0.1, wallColor: '#d4cbb8', columnColor: '#953128', roofColor: '#434b50', roofHeight: 4.6, overhang: 1.5, columns: 4, lift: 1.3, friezeColor: '#5a2b20', doorColor: '#452018', windowColor: '#3a1d18', roofRoughness: 0.55, roofMetalness: 0.15, pyramid: false });
    t3.position.y = t2.position.y + 0.1 + 4.6 + 1.3; mg.add(t3);
    addSign(t3, '明遠樓', 1.05, 0, 0.1 + 3.8 * 0.8, 7.4 / 2 + 0.35, { fontSize: 104, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 24, letterSpacing: 0.12 });
    // 号舍: rows of exam cells north and south
    for (let row = 0; row < 4; row++) {
      for (const s of [-1, 1]) {
        const rz = s * (23 + row * 7.5);
        const cells = new THREE.Group(); cells.position.set(0, 0, rz); mg.add(cells);
        addBox(cells, 64, 2.7, 4.6, standard('#a9a396', { roughness: 0.92 }), 0, 1.35, 0);
        const roof = createHipRoof({ width: 66, depth: 6.2, height: 1.5, color: GREY_ROOF, lift: 0.35, ornaments: false, metalness: 0.1, roughness: 0.65 }); roof.position.y = 2.8; cells.add(roof);
        for (let k = 0; k < 16; k++) addBox(cells, 1.02, 1.8, 0.12, darkOpen, -30 + k * 4, 1.3, s * 2.36);
      }
    }
    // surrounding wall
    for (const sx of [-1, 1]) { addBox(mg, 1.2, 3.4, 56, redWall, sx * 34, 1.7, 0); addBox(mg, 1.8, 0.4, 57, tile, sx * 34, 3.55, 0); }
    addBox(mg, 69, 3.4, 1.2, redWall, 0, 1.7, -56); addBox(mg, 70, 0.4, 1.8, tile, 0, 3.55, -56);
    // front gate
    const ggate = buildPaifang({ width: 15, height: 9.5, bays: 3, columnColor: '#e0dacf', beamColor: '#d1cabd', roofColor: '#3f5f66', columnRadius: 0.4, roofHeight: 1.1, baseColor: '#c1baad', plaque: '江南貢院', plaqueColors: { background: '#1e3d4a', border: '#d0ac62', color: '#f2dda2' } });
    ggate.position.set(0, gy(MX, MZ + 60) - baseY + 0.2, 60); mg.add(ggate);
  }

  // ---- 秦淮河沿岸仿古街肆 ----
  const shopRoofs = [GREY_ROOF, GREY_ROOF, '#514b42', '#3f4a4c'];
  const shopWalls = ['#e9dfca', '#e3d4b8', '#a63b2b', '#d9c8a8'];
  const shopDefs: [number, number, number, number, number][] = [
    // lx, lz, width, depth, rotation (0 faces south, π faces north, ±π/2 faces the main axis)
    [45, 72, 11, 8, 0], [58, 72, 12, 8, 0], [72, 73, 10, 8, 0],
    [-70, 72, 12, 8, 0], [-84, 72, 10, 8, 0],
    [35, 160, 12, 8, Math.PI], [49, 161, 10, 9, Math.PI], [63, 160, 12, 8, Math.PI],
    [-68, 160, 11, 8, Math.PI], [-82, 161, 12, 9, Math.PI],
    // side streets west/east of the temple
    [-62, -36, 11, 8, Math.PI / 2], [-62, -21, 12, 8, Math.PI / 2], [-62, -6, 10, 8, Math.PI / 2], [-62, 9, 12, 8, Math.PI / 2], [-62, 25, 11, 9, Math.PI / 2], [-62, 40, 10, 8, Math.PI / 2],
    [62, -36, 11, 8, -Math.PI / 2], [62, -21, 12, 8, -Math.PI / 2], [62, -6, 10, 8, -Math.PI / 2], [62, 9, 12, 8, -Math.PI / 2], [62, 25, 11, 9, -Math.PI / 2], [62, 40, 10, 8, -Math.PI / 2],
    // row behind the temple, facing the courtyard
    [-40, -48, 12, 8, 0], [-26, -48, 11, 8, 0], [-12, -48, 10, 8, 0], [2, -48, 11, 8, 0], [16, -48, 12, 8, 0], [30, -48, 11, 8, 0],
  ];
  // The historic district extends beyond the temple walls: add staggered outer
  // rows so the precinct reads as a quarter rather than an island in a clearing.
  for (let z = -72, i = 0; z <= 48; z += 15, i++) {
    shopDefs.push([-92, z, 11 + (i % 2), 8, Math.PI / 2]);
    shopDefs.push([92, z + (i % 2 ? 4 : 0), 11 + ((i + 1) % 2), 8, -Math.PI / 2]);
  }
  for (let x = -63; x <= 63; x += 14) shopDefs.push([x, -92, 11, 8, 0]);
  for (let x = -56; x <= 56; x += 14) shopDefs.push([x, -116, 12, 8, 0]);
  const shopLampMat = glowMat('#ffd6a0', '#ffad55', 3.2, 0.16);
  shopDefs.forEach(([lx, lz, w, d, rot], idx) => {
    const sh = buildHall({ width: w, depth: d, wallHeight: idx % 3 === 0 ? 5.2 : 4.0, platformHeight: 0.35, wallColor: shopWalls[idx % shopWalls.length], columnColor: idx % 2 ? '#7f3925' : '#923228', roofColor: shopRoofs[idx % shopRoofs.length], roofHeight: 2.6, overhang: 1.05, doubleEave: idx % 3 === 0, columns: 4, lift: 0.9, steps: false, friezeColor: '#5d2b1e', doorColor: '#4b241a', windowColor: '#39201a', roofRoughness: 0.6, roofMetalness: 0.12 });
    sh.position.set(lx, gy(lx, lz) + 0.25, lz); if (rot) sh.rotation.y = rot; root.add(sh);
    // shop sign & lanterns
    for (const s of [-1, 1]) {
      addCylinder(sh, 0.05, 0.07, 1.6, 5, standard('#3f3a34', { roughness: 0.6 }), s * (w * 0.28), 3.2, d / 2 + 0.7);
      addSphere(sh, 0.24, shopLampMat, s * (w * 0.28), 3.25, d / 2 + 0.9, 8, 6, [1, 1.3, 1]);
    }
  });
  // street trees along the outer lanes behind the new shop rows
  const laneGreens = ['#7a9c5a', '#4d7650', '#c19b3f', '#b8893f'];
  for (const lx of [-108, 108]) {
    for (let z = -84, i = 0; z <= 54; z += 12, i++) {
      addTree(root, lx, gy(lx, z) - 0.2, z, 8 + (i % 3), laneGreens[i % laneGreens.length], 0);
    }
  }
  for (let x = -96; x <= 96; x += 16) {
    addTree(root, x, gy(x, -132) - 0.2, -132, 9 + (((x + 96) / 16) % 3), laneGreens[(x + 96) / 16 % 4], 0);
  }

  // ---- riverbank lantern string & willows ----
  const lanternPos: [number, number, number][] = [];
  for (let lx = -110; lx <= 130; lx += 7) {
    const northBank = lx < -50 ? 77 : 78;
    lanternPos.push([lx, gy(lx, 78) + 4.6, northBank]);
    lanternPos.push([lx, gy(lx, 142) + 4.6, 141]);
  }
  makeInstancedSpheres(root, lanternPos, 0.26, lampRed);
  const rng = (() => { let s = 13579; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  for (let lx = -150; lx <= 170; lx += 16) {
    if (Math.abs(lx + 43) < 8) continue;
    for (const lz of [70, 152]) {
      if (lx > -60 && lx < 30 && lz === 70) continue;
      if (Math.abs(lx) < 42 && lz === 152) continue;
      addTree(root, lx + (rng() - 0.5) * 3, gy(lx, lz) + 0.1, lz + (rng() - 0.5) * 3, 7 + rng() * 4, rng() < 0.6 ? '#7a9c5a' : '#4d7650', 0);
    }
  }
  // street trees and small planted courts between the shop rows
  for (const [lx, lz] of [[-50, -42], [-50, 33], [50, -42], [50, 33], [-37, -33], [37, -33], [-37, 14], [37, 14], [-50, 58], [50, 58]]) {
    addTree(root, lx, gy(lx, lz) + 0.1, lz, 6 + ((lx + lz) % 3 + 3) % 3, (lx + lz) % 2 === 0 ? '#54795a' : '#b58b42', (lx + lz) % 3 === 0 ? 1 : 0);
  }

  // ---- 画舫 on the Qinhuai ----
  const boats: { obj: THREE.Group; z: number; speed: number; offset: number; phase: number }[] = [];
  const riverMidY = waterAt(0, 111) + 0.18;
  const boatDefs: [number, number, number, number][] = [[111, 6, -100, 0.1], [117, 4.3, 60, 0.6], [105, 5.2, -20, 0.25], [114, 3.6, 160, 0.85]];
  for (const [z, speed, offset, phase] of boatDefs) {
    const boat = buildPleasureBoat({ length: 9, scale: 0.86, roofColor: YELLOW_ROOF, hullColor: '#5e2a1f' });
    boat.position.set(offset, riverMidY, z); boat.userData.dynamic = true; root.add(boat);
    boats.push({ obj: boat, z, speed, offset, phase });
  }

  const update = (time: number) => {
    for (const b of boats) {
      const span = 280; const s = ((time * b.speed + b.offset + 140) % (2 * span)); const ping = s <= span ? s : 2 * span - s;
      const x = -140 + ping; const forward = s <= span ? 1 : -1;
      b.obj.position.x = x; b.obj.rotation.y = forward > 0 ? 0 : Math.PI;
      b.obj.position.y = riverMidY + Math.sin(time * 1.5 + b.phase) * 0.05;
    }
  };
  return { group: root, update };
}

// ---------------------------------------------------------------------------
// 中华门瓮城
// ---------------------------------------------------------------------------
export function buildZhonghuaGate(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.77635, 32.01398);
  const ground = Math.max(0.2, terrain.heightAt(x, z));
  const g = new THREE.Group(); g.name = 'zhonghua-gate'; g.position.set(x, ground, z);
  const brick = standard('#8f8b82', { roughness: 0.92 });
  const brickDark = standard('#77736b', { roughness: 0.93 });
  const stone = standard('#c6bfb2', { roughness: 0.9 });
  const darkOpen = standard('#1a1512', { roughness: 0.92 });
  const greyTile = standard('#4a4d4d', { roughness: 0.66, metalness: 0.1 });
  const red = standard('#a13a2b', { roughness: 0.82 });

  // Central gate platform (main rampart, north side)
  addBox(g, 122, 18, 18, brick, 0, 9, 0);
  addBox(g, 124, 0.8, 20, stone, 0, 18.4, 0);
  // barbican outer walls, three courtyards to the south
  const sideX = 47;
  for (const s of [-1, 1]) {
    addBox(g, 13, 14, 92, brick, s * sideX, 7, 55);
    addBox(g, 15, 0.7, 93, stone, s * sideX, 14.35, 55);
  }
  // outer gate wall (south)
  addBox(g, 108, 14, 13, brickDark, 0, 7, 104);
  addBox(g, 110, 0.7, 15, stone, 0, 14.35, 104);
  // two inner cross walls forming three barbicans
  for (const cz of [30, 66]) {
    addBox(g, 81, 14, 9, brick, 0, 7, cz);
    addBox(g, 82, 0.6, 10.5, stone, 0, 14.3, cz);
    for (const side of [1, -1]) {
      const a = archPlane(11, 8.5, darkOpen); a.position.set(0, 0.2, cz + side * 4.56); if (side < 0) a.rotation.y = Math.PI; g.add(a);
    }
  }
  // main gate arches (3 portals) north & south faces
  for (const dx of [-17, 0, 17]) {
    for (const side of [1, -1]) {
      const a = archPlane(9.5, 9.0, darkOpen); a.position.set(dx, 0.2, side * 9.06); if (side < 0) a.rotation.y = Math.PI; g.add(a);
    }
  }
  // outer gate arch
  for (const side of [1, -1]) { const a = archPlane(10, 8.5, darkOpen); a.position.set(0, 0.2, 104 + side * 6.56); if (side < 0) a.rotation.y = Math.PI; g.add(a); }
  // crenellations along all wall tops (instanced merlons)
  const merlons: [number, number, number][] = [];
  for (let mx = -58; mx <= 58; mx += 4.1) { merlons.push([mx, 19.4, 9.4]); merlons.push([mx, 19.4, -9.4]); }
  for (const s of [-1, 1]) { for (let mz = 10; mz <= 100; mz += 4.2) { merlons.push([s * 53.3, 15.3, mz]); merlons.push([s * 40.7, 15.3, mz]); } }
  for (let mx = -53; mx <= 53; mx += 4.2) merlons.push([mx, 15.3, 110.4]);
  const merlonGeo = new THREE.BoxGeometry(2.4, 1.7, 0.7);
  const merlonInst = new THREE.InstancedMesh(merlonGeo, brick, merlons.length * 4);
  let mi = 0; const mtx = new THREE.Matrix4(); const q = new THREE.Quaternion();
  const addMerlon = (px: number, py: number, pz: number, yaw: number, at: number) => { mtx.compose(new THREE.Vector3(px, py, pz), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)); merlonInst.setMatrixAt(at, mtx); };
  for (const [mx, my, mz] of merlons) {
    const alongX = Math.abs(mz) > 8;
    if (alongX) { addMerlon(mx, my, mz + 1.0, 0, mi++); addMerlon(mx, my, mz - 1.0, 0, mi++); }
    else { addMerlon(mx, my, mz, 0, mi++); addMerlon(mx, my, mz, 0, mi++); }
  }
  merlonInst.count = mi; merlonInst.instanceMatrix.needsUpdate = true; merlonInst.frustumCulled = false; g.add(merlonInst);
  // gate tower on the main rampart
  const tower = buildHall({ width: 34, depth: 13, wallHeight: 9.2, platformHeight: 1.2, wallColor: RED_WALL, columnColor: '#8c2d21', roofColor: GREY_ROOF, roofHeight: 6.8, overhang: 2.6, doubleEave: true, columns: 10, lift: 2.2, friezeColor: '#642a1e', doorColor: '#45201a', windowColor: '#3c1c18', roofRoughness: 0.55, roofMetalness: 0.16, baseColor: '#bdb6a9' });
  tower.position.set(0, 18.7, 0); g.add(tower);
  addSign(tower, '中華門', 1.45, 0, 1.2 + 9.2 * 0.76, 13 / 2 + 0.4, { fontSize: 112, color: '#f5dfa5', background: '#3b2a1c', border: '#c9a45a', padding: 26, letterSpacing: 0.14 });
  // inner stairs (visible from aerial view) & museum sheds inside barbican
  for (const s of [-1, 1]) addBox(g, 13, 0.45, 4, stone, s * 34, 5.2, 48);
  // flags on tower corners
  for (const sx of [-1, 1]) {
    addCylinder(g, 0.06, 0.09, 7, 6, standard('#5d5a53', { roughness: 0.6 }), sx * 16, 36.5, 6);
    addBox(g, 3.0, 1.8, 0.08, standard('#c53a2c', { roughness: 0.65 }), sx * 16 + sx * 1.5, 38.8, 6);
  }
  // a few trees & approach paving outside the barbican
  addBox(g, 30, 0.35, 30, stone, 0, 0.2, 128);
  for (let i = 0; i < 10; i++) addTree(g, (i < 5 ? -1 : 1) * (54 + (i % 2) * 8), 0.1, 20 + (i % 5) * 20, 9 + (i % 3), '#40684b', 0);
  void red;
  return { group: g };
}

// ---------------------------------------------------------------------------
// 大报恩寺 · 琉璃塔 (reconstructed glass-and-steel tower)
// ---------------------------------------------------------------------------
export function buildDabaoenTower(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.7786158, 32.0109786);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'dabaoen-tower'; g.position.set(x, ground, z);
  const stone = standard('#c6bfb2', { roughness: 0.92 });
  const white = standard('#dcd8ce', { roughness: 0.86 });
  const baseGlass = new THREE.MeshStandardMaterial({ color: '#b6d1d9', roughness: 0.16, metalness: 0.45, transparent: true, opacity: 0.82 });
  const roofGlass = new THREE.MeshStandardMaterial({ color: '#5b737b', roughness: 0.2, metalness: 0.5, transparent: true, opacity: 0.9 });
  const glowRing = new THREE.MeshStandardMaterial({ color: '#ffe4b2', emissive: '#ffc77b', emissiveIntensity: 0.2, roughness: 0.4 });
  const glowCool = new THREE.MeshStandardMaterial({ color: '#cbe7ff', emissive: '#7fbfff', emissiveIntensity: 0.2, roughness: 0.4 });

  // plaza & ruins
  addBox(g, 110, 0.35, 110, stone, 0, 0.18, 0);
  addBox(g, 46, 1.2, 46, standard('#b3ada0', { roughness: 0.92 }), 0, 0.7, 0);
  // excavated ruins: low brick walls forming squares around tower
  for (const s of [-1, 1]) {
    addBox(g, 30, 1.0, 2.2, standard('#958f84', { roughness: 0.95 }), s * 22, 1.4, 0);
    addBox(g, 2.2, 1.0, 30, standard('#958f84', { roughness: 0.95 }), 0, 1.4, s * 22);
  }
  // main tower: stacked octagonal glass tiers with floating roofs
  const tiers = 9; let y = 1.4; let r = 7.4;
  const innerGlowLights: [number, number, number][] = [];
  for (let t = 0; t < tiers; t++) {
    const h = 8.6 * (1 - t * 0.045);
    const rTop = r * 0.93;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, h, 8, 1, false), baseGlass); body.position.y = y + h / 2; body.castShadow = true; g.add(body);
    // corner columns / light strips
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
      const cx2 = Math.cos(a) * r * 0.95, cz2 = Math.sin(a) * r * 0.95;
      addCylinder(g, 0.12, 0.16, h, 6, glowCool, cx2, y + h / 2, cz2);
    }
    // warm window bands on cardinal faces
    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2;
      const rad = r * Math.cos(Math.PI / 8) * 0.985;
      addBox(g, r * 0.36, h * 0.38, 0.14, glowRing, Math.sin(a) * rad, y + h * 0.52, Math.cos(a) * rad, { y: a });
    }
    // roof
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.58, r * 1.42, r * 0.42, 8, 1, true), roofGlass);
    roof.position.y = y + h + r * 0.1; g.add(roof);
    const eaveRing = new THREE.Mesh(new THREE.TorusGeometry(r * 1.42 * 0.97, 0.16, 6, 8), glowRing); eaveRing.rotation.x = Math.PI / 2; eaveRing.rotation.z = Math.PI / 8; eaveRing.position.y = y + h + r * 0.12; g.add(eaveRing);
    innerGlowLights.push([0, y + h * 0.6, 0]);
    y += h + r * 0.28; r = rTop * 0.94;
  }
  // golden spire
  const spireMat = standard('#d8b25c', { roughness: 0.3, metalness: 0.55 });
  addCylinder(g, r * 0.45, r * 0.65, r * 0.9, 8, spireMat, 0, y + r * 0.45, 0);
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * (0.8 - i * 0.1), r * 0.06, 6, 12), spireMat); ring.rotation.x = Math.PI / 2; ring.position.y = y + r * 0.9 + i * r * 0.28; g.add(ring);
  }
  addCone(g, r * 0.4, r * 2.5, 10, spireMat, 0, y + r * 2.6, 0);
  addSphere(g, r * 0.22, spireMat, 0, y + r * 4.1, 0, 8, 6);
  // temple remains: a low Song-style hall on the west
  const hall = buildHall({ width: 22, depth: 13, wallHeight: 6.2, platformHeight: 1.2, wallColor: '#ded5c2', columnColor: '#953128', roofColor: '#4c5053', roofHeight: 4.4, overhang: 1.8, columns: 6, lift: 1.3, friezeColor: '#5b2b20', doorColor: '#452018', windowColor: '#3a1d18', roofRoughness: 0.55, roofMetalness: 0.12 });
  hall.position.set(-40, 0.3, 16); hall.rotation.y = 0.12; g.add(hall);
  // trees around the plaza
  const rng = (() => { let s = 97531; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  for (let i = 0; i < 28; i++) {
    const a = rng() * Math.PI * 2, rad = 60 + rng() * 18; const tx = Math.cos(a) * rad, tz = Math.sin(a) * rad;
    if (tx < -30 && tz < 28 && tz > 4) continue;
    addTree(g, tx, 0.2, tz, 9 + rng() * 7, rng() < 0.6 ? '#406a4c' : '#4b7753', 0);
  }
  // night illumination rings
  const update = (time: number) => {
    const n = U.night.value;
    const cycle = 0.5 + 0.5 * Math.sin(time * 0.5);
    glowRing.emissiveIntensity = 0.15 + n * (2.0 + 0.6 * cycle);
    glowCool.emissiveIntensity = 0.12 + n * (2.2 - 0.5 * cycle);
    baseGlass.emissive.setRGB(0.05 * n, 0.09 * n, 0.13 * n);
    baseGlass.emissiveIntensity = 0.6 + 1.2 * n;
  };
  void white; void innerGlowLights;
  return { group: g, update };
}
