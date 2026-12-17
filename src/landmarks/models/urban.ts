import * as THREE from 'three';
import { ll } from '../../config';
import { U, standard, glowMat, addBox, addCylinder, addSphere, addCone, addSign, buildHall, createHipRoof, createRadialRoof, addTree, createArcCanopy, addTree as tree, makeInstancedSpheres } from '../kit';
import { createCurtainWallMaterial, createLobedTowerGeometry } from '../glass';
import type { BuildContext, LandmarkBuildResult } from '../types';

function archPlane(w: number, h: number, material: THREE.Material): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(s, 16), material);
}

// ---------------------------------------------------------------------------
// 紫峰大厦 (Zifeng Tower, 450 m)
// ---------------------------------------------------------------------------
export function buildZifeng(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.77806, 32.06247);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'zifeng-tower'; g.position.set(x, ground, z);

  const glass = createCurtainWallMaterial({ color: '#7c9fbe', roughness: 0.16, metalness: 0.62, floorH: 3.55, colW: 2.25, centerX: x, centerZ: z, circumference: 172, nightColor: '#ffd99c', nightStrength: 2.1, litFraction: 0.36, mullionColor: '#5a6772', tintDark: '#142838' });
  const glassDark = createCurtainWallMaterial({ color: '#54748f', roughness: 0.15, metalness: 0.66, floorH: 3.8, colW: 2.5, centerX: x, centerZ: z, circumference: 190, nightColor: '#ffce8f', nightStrength: 2.0, litFraction: 0.4, mullionColor: '#4e5c66', tintDark: '#0e1f2e' });
  const podGlass = createCurtainWallMaterial({ color: '#8397a9', roughness: 0.2, metalness: 0.5, floorH: 4.3, colW: 3.0, centerX: x, centerZ: z, circumference: 260, nightColor: '#ffdba8', nightStrength: 2.0, litFraction: 0.46, mullionColor: '#66727c', tintDark: '#15242f' });
  const finMat = standard('#c5d0d9', { roughness: 0.32, metalness: 0.62 });
  const white = standard('#dfe5ea', { roughness: 0.4, metalness: 0.35 });
  const ledBlue = glowMat('#a9ccff', '#6fa8ff', 3.6, 0.45, { roughness: 0.3, metalness: 0.2 });
  const ledWarm = glowMat('#ffe4ba', '#ffca82', 3.0, 0.28, { roughness: 0.3, metalness: 0.2 });
  const beacon = glowMat('#ff5646', '#ff2a1c', 6.0, 0.9, { roughness: 0.4 });

  addBox(g, 108, 15, 86, podGlass, 0, 7.5, 0);
  addBox(g, 86, 13, 68, podGlass, 0, 21.5, 0);
  addBox(g, 66, 11, 54, podGlass, 0, 33.5, 0);
  addBox(g, 112, 1.1, 90, finMat, 0, 15.2, 0);
  addBox(g, 90, 1.0, 72, finMat, 0, 28.1, 0);
  addBox(g, 70, 1.0, 58, finMat, 0, 39.2, 0);
  addBox(g, 109, 0.32, 87, ledWarm, 0, 15.85, 0);
  addBox(g, 87, 0.28, 69, ledWarm, 0, 28.7, 0);
  addBox(g, 38, 1.0, 12, white, 0, 12.2, 46);
  for (const sx of [-16, -5.5, 5.5, 16]) addCylinder(g, 0.55, 0.65, 12, 10, finMat, sx, 6, 49.5);
  addBox(g, 38.4, 0.25, 12.4, ledWarm, 0, 12.78, 46);

  const TOWER_Y = 42, TOWER_H = 358;
  const RB = 31, RT = 16.5, BULGE = 0.16, LOBES = 3;
  const profile = (t: number) => Math.pow(1 - t, 1.06);
  const radiusAt = (t: number) => RT + (RB - RT) * profile(t);
  const towerGeo = createLobedTowerGeometry({ radiusBottom: RB, radiusTop: RT, height: TOWER_H, lobes: LOBES, bulge: BULGE, levels: 54, segments: 100, profile });
  const tower = new THREE.Mesh(towerGeo, glass);
  tower.position.y = TOWER_Y; tower.castShadow = true; tower.receiveShadow = true; g.add(tower);
  const skirt = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: RB + 2.2, radiusTop: RB, height: 4.0, lobes: LOBES, bulge: BULGE, levels: 2, segments: 90 }), glassDark);
  skirt.position.y = TOWER_Y - 1.2; g.add(skirt);
  for (let i = 0; i < 18; i++) {
    const t = 0.045 + i * 0.052;
    const r = radiusAt(t) * 1.04;
    const belt = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: r, radiusTop: r, height: 0.95, lobes: LOBES, bulge: BULGE, levels: 1, segments: 84 }), finMat);
    belt.position.y = TOWER_Y + t * TOWER_H; g.add(belt);
  }
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 22; i++) {
      const t = 0.01 + (i / 22) * 0.965;
      const r = radiusAt(t) * (1 + BULGE * Math.cos(LOBES * angle)) + 0.45;
      pts.push(new THREE.Vector3(Math.sin(angle) * r, TOWER_Y + t * TOWER_H, Math.cos(angle) * r));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.62, 6, false), ledBlue);
    g.add(tube);
  }
  for (let k = 0; k < 3; k++) {
    const angle = (k / 3) * Math.PI * 2 + Math.PI / 3;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = 0.08 + (i / 14) * 0.84;
      const r = radiusAt(t) * (1 + BULGE * Math.cos(LOBES * angle)) + 0.3;
      pts.push(new THREE.Vector3(Math.sin(angle) * r, TOWER_Y + t * TOWER_H, Math.cos(angle) * r));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.26, 5, false), ledWarm);
    g.add(tube);
  }
  const crown = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: 17.2, radiusTop: 11.5, height: 14, lobes: LOBES, bulge: BULGE, levels: 8, segments: 72 }), glassDark);
  crown.position.y = TOWER_Y + TOWER_H; g.add(crown);
  const crownRing = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: radiusAt(1) * 1.1, radiusTop: radiusAt(1) * 1.1, height: 1.25, lobes: LOBES, bulge: BULGE, levels: 1, segments: 72 }), ledWarm);
  crownRing.position.y = TOWER_Y + TOWER_H - 1.3; g.add(crownRing);
  const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(9, 12, 3.2, 24), finMat); crownCap.position.y = 417.6; g.add(crownCap);
  addCylinder(g, 2.3, 3.4, 5, 12, white, 0, 421.5, 0);
  addCylinder(g, 0.35, 1.7, 30, 10, finMat, 0, 439, 0);
  addCylinder(g, 0.09, 0.15, 8, 6, white, 0, 454, 0);
  addSphere(g, 0.65, beacon, 0, 448.6, 0, 8, 6);
  addSphere(g, 0.5, beacon, 0, 443, 0, 8, 6);
  addSign(g, '紫峰大厦', 15, 0, 67, 35.2, { vertical: true, fontSize: 96, color: '#ffe8c0', background: 'transparent', letterSpacing: 0.08, padding: 8 });

  return {
    group: g,
    update: (time) => {
      const blink = (Math.sin(time * 2.2) > 0.2) ? 1 : 0.12;
      beacon.emissiveIntensity = 0.9 + blink * 5.0 * U.night.value + (1 - U.night.value) * 0.2;
    },
  };
}

// ---------------------------------------------------------------------------
// 新街口 · 孙中山铜像
// ---------------------------------------------------------------------------
export function buildXinjiekou(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.778858, 32.043828);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'xinjiekou'; g.position.set(x, ground, z);
  const stone = standard('#c4bdb0', { roughness: 0.86 });
  const darkStone = standard('#8f897d', { roughness: 0.9 });
  const bronze = standard('#47705f', { roughness: 0.55, metalness: 0.55, emissive: '#0f2e24', emissiveIntensity: 0.2 });
  const green = standard('#3f6d4b', { roughness: 0.95 });
  const warm = glowMat('#ffdca8', '#ffc47a', 3.0, 0.2);

  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(29, 30, 0.65, 64), stone); plaza.position.y = 0.32; plaza.receiveShadow = true; g.add(plaza);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(24, 0.55, 6, 64), standard('#8d877b', { roughness: 0.85 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.72; g.add(ring);
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(16.5, 16.5, 0.35, 48), green); lawn.position.y = 0.75; g.add(lawn);
  const flower = new THREE.Mesh(new THREE.TorusGeometry(12.5, 1.1, 6, 48), standard('#b34d3a', { roughness: 0.9 })); flower.rotation.x = Math.PI / 2; flower.position.y = 0.98; g.add(flower);
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(27.5, 0.18, 5, 80), warm); glowRing.rotation.x = Math.PI / 2; glowRing.position.y = 0.72; g.add(glowRing);

  addBox(g, 6.4, 0.7, 6.4, darkStone, 0, 1.1, 0);
  addBox(g, 5.2, 2.2, 5.2, stone, 0, 2.55, 0);
  addBox(g, 4.2, 0.5, 4.2, darkStone, 0, 3.9, 0);
  const fig = new THREE.Group(); fig.position.set(0, 4.15, 0); g.add(fig);
  addCylinder(fig, 1.15, 1.45, 2.6, 10, bronze, 0, 1.3, 0);
  addBox(fig, 1.85, 1.7, 1.15, bronze, 0, 3.35, 0);
  addBox(fig, 2.25, 0.5, 1.25, bronze, 0, 4.2, 0);
  addSphere(fig, 0.52, bronze, 0, 5.02, 0, 12, 10);
  addCylinder(fig, 0.24, 0.3, 0.6, 8, bronze, 0, 4.55, 0);
  addCylinder(fig, 0.22, 0.26, 1.25, 8, bronze, 1.1, 3.75, 0.35, { z: -0.95 });
  addCylinder(fig, 0.22, 0.26, 1.25, 8, bronze, -1.1, 3.75, 0.35, { z: 0.95 });
  addBox(fig, 1.25, 0.22, 0.3, bronze, 0, 3.25, 0.95);
  const lampPts: [number, number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2; const r = 26;
    addCylinder(g, 0.11, 0.15, 7.5, 6, standard('#3e444c', { roughness: 0.5, metalness: 0.5 }), Math.sin(a) * r, 4.2, Math.cos(a) * r);
    lampPts.push([Math.sin(a) * r, 8.1, Math.cos(a) * r]);
  }
  makeInstancedSpheres(g, lampPts, 0.38, warm);

  // Paving inlays, benches, planters and low bollards turn the traffic island
  // into a civic plaza. Everything reuses materials already present in this
  // landmark, so the added detail does not create new draw-call batches.
  const curb = new THREE.Mesh(new THREE.CylinderGeometry(30.6, 31.4, 0.24, 72), darkStone);
  curb.position.y = 0.12; curb.receiveShadow = true; g.add(curb);
  for (const r of [18.4, 21.8]) {
    const inlay = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 4, 80), darkStone);
    inlay.rotation.x = Math.PI / 2; inlay.position.y = 0.7; g.add(inlay);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.1;
    addBox(g, 0.2, 0.04, 6.2, darkStone, Math.sin(a) * 20.2, 0.73, Math.cos(a) * 20.2, { y: a });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    const x = Math.sin(a) * 20, z = Math.cos(a) * 20;
    addBox(g, 2.3, 0.16, 0.58, darkStone, x, 1.0, z, { y: a });
    addBox(g, 2.3, 0.52, 0.1, stone, x + Math.sin(a) * 0.31, 1.31, z + Math.cos(a) * 0.31, { y: a });
    for (const s of [-1, 1]) addBox(g, 0.26, 0.34, 0.52, stone, x + Math.cos(a) * s * 0.82, 0.82, z - Math.sin(a) * s * 0.82, { y: a });
    const px = Math.sin(a) * 22.6, pz = Math.cos(a) * 22.6;
    addBox(g, 3.5, 0.26, 0.98, stone, px, 0.78, pz, { y: a });
    addBox(g, 3.2, 0.48, 0.66, green, px, 1.14, pz, { y: a });
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.05;
    const x = Math.sin(a) * 28.7, z = Math.cos(a) * 28.7;
    addCylinder(g, 0.13, 0.16, 0.82, 6, darkStone, x, 1.05, z);
    addSphere(g, 0.16, darkStone, x, 1.5, z, 6, 4);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.47;
    const x = Math.sin(a) * 27.6, z = Math.cos(a) * 27.6;
    addCylinder(g, 0.09, 0.13, 1.25, 6, bronze, x, 1.27, z);
    addSphere(g, 0.19, warm, x, 1.98, z, 8, 6);
  }
  const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(3.9, 0.14, 5, 48), stone);
  plinthRing.rotation.x = Math.PI / 2; plinthRing.position.y = 0.72; g.add(plinthRing);
  addBox(g, 1.9, 0.62, 0.07, bronze, 0, 2.7, 2.64);
  return { group: g };
}

// ---------------------------------------------------------------------------
// 南京总统府
// ---------------------------------------------------------------------------
export function buildPresidentialPalace(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.7922, 32.0461);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'presidential-palace'; g.position.set(x, ground, z);

  const stone = standard('#938e84', { roughness: 0.88 });
  const stoneDark = standard('#716d65', { roughness: 0.9 });
  const red = standard('#a83a2c', { roughness: 0.8 });
  const redDark = standard('#7d2b22', { roughness: 0.82 });
  const tile = standard('#4c565f', { roughness: 0.6, metalness: 0.1 });
  const gold = standard('#caa45a', { roughness: 0.4, metalness: 0.4 });
  const darkOpen = new THREE.MeshStandardMaterial({ color: '#1e1713', roughness: 0.85 });
  const lit = glowMat('#ffe0af', '#ffbf72', 2.8, 0.15);

  addBox(g, 74, 0.22, 100, standard('#b3aa9c', { roughness: 0.94 }), 0, 0.11, 4);
  for (const dir of [-1, 1]) {
    const wx = dir * 35.5;
    addBox(g, 1.3, 4.0, 80, red, wx, 2.0, -8);
    addBox(g, 1.9, 0.35, 80, tile, wx, 4.15, -8);
  }
  addBox(g, 72.3, 4.0, 1.3, red, 0, 2.0, -48);
  addBox(g, 72.3, 0.35, 1.9, tile, 0, 4.15, -48);

  const GATE_Z = 46;
  const gate = new THREE.Group(); gate.position.set(0, 0, GATE_Z); g.add(gate);
  addBox(gate, 27, 10.2, 10, stone, 0, 5.1, 0);
  addBox(gate, 29, 0.8, 11.4, stoneDark, 0, 10.55, 0);
  addBox(gate, 29, 0.55, 11, stone, 0, 0.45, 0);
  for (const [aw, ah, ax] of [[4.6, 6.4, 0], [3.2, 5.0, -8.0], [3.2, 5.0, 8.0]] as const) {
    for (const side of [1, -1]) {
      const arch = archPlane(aw, ah, darkOpen); arch.position.set(ax, 0.2, side * 5.06); if (side < 0) arch.rotation.y = Math.PI; gate.add(arch);
    }
    const trim = new THREE.Mesh(new THREE.TorusGeometry(aw / 2 + 0.25, 0.22, 5, 16, Math.PI), standard('#b5afa3', { roughness: 0.85 }));
    trim.position.set(ax, 0.2 + ah - aw / 2, 5.12); gate.add(trim);
  }
  for (const px of [-12.2, -10.2, -5.2, -2.8, 2.8, 5.2, 10.2, 12.2]) addBox(gate, 0.85, 10.0, 0.35, standard('#a39e93', { roughness: 0.86 }), px, 5.1, 5.04);
  addBox(gate, 13.5, 2.6, 7.2, standard('#a39d92', { roughness: 0.86 }), 0, 12.25, 0);
  addBox(gate, 15, 0.45, 8.6, stoneDark, 0, 13.65, 0);
  for (const px of [-5.6, -2.0, 2.0, 5.6]) {
    addCylinder(gate, 0.22, 0.26, 4.4, 8, red, px, 16.0, 3.2);
    addCylinder(gate, 0.22, 0.26, 4.4, 8, red, px, 16.0, -3.2);
  }
  addBox(gate, 12.8, 0.7, 7.0, redDark, 0, 17.6, 0);
  addBox(gate, 14, 0.45, 8.4, tile, 0, 18.0, 0);
  const gateRoof = createHipRoof({ width: 17.5, depth: 11, height: 3.4, color: '#4b5660', lift: 1.1, ornaments: true, ridgeColor: '#3a4249', metalness: 0.15, roughness: 0.55 });
  gateRoof.position.y = 18.2; gate.add(gateRoof);
  addSign(gate, '總統府', 2.05, 0, 12.15, 5.55, { vertical: false, fontSize: 110, color: '#f3d799', background: '#2a221b', border: '#b78f4a', padding: 26, letterSpacing: 0.14 });
  for (let i = 0; i < 3; i++) addBox(gate, 26 - i * 1.5, 0.45, 1.3 + i, stone, 0, 0.22 + (2 - i) * 0.16, 5.3 + i * 0.75);

  const hall = buildHall({ width: 27, depth: 12.5, wallHeight: 6.6, platformHeight: 1.25, wallColor: '#e6dcc8', columnColor: '#a13327', roofColor: '#4a545e', roofHeight: 4.3, overhang: 1.8, columns: 8, steps: true, friezeColor: '#6a3b2c', doorColor: '#5c2a1e', windowColor: '#2f4a50', roofRoughness: 0.55, roofMetalness: 0.12 });
  hall.position.set(0, 0, 8); g.add(hall);
  addSign(hall, '大堂', 1.05, 0, 1.25 + 6.6 - 0.2, 6.55, { vertical: false, fontSize: 96, color: '#f0d391', background: '#2a201a', border: '#b48d4b', padding: 22 });

  const zichaoGlass = createCurtainWallMaterial({ color: '#b7ad9b', roughness: 0.66, metalness: 0.08, floorH: 3.5, colW: 2.9, centerX: x, centerZ: z - 28, circumference: 110, nightColor: '#ffd5a0', nightStrength: 1.4, litFraction: 0.34, mullionColor: '#766f62', tintDark: '#2c3439' });
  const zc = new THREE.Group(); zc.position.set(0, 0, -28); g.add(zc);
  addBox(zc, 36, 14.4, 14, zichaoGlass, 0, 7.2, 0);
  addBox(zc, 38.5, 0.7, 16.5, standard('#b3aa9a', { roughness: 0.85 }), 0, 14.75, 0);
  addBox(zc, 14, 1.2, 4.2, standard('#cfc6b4', { roughness: 0.82 }), 0, 15.4, 0);
  addBox(zc, 16, 0.45, 6, standard('#998c7b', { roughness: 0.85 }), 0, 16.2, 0);
  for (const px of [-6.5, -2.2, 2.2, 6.5]) addCylinder(zc, 0.42, 0.48, 4.8, 10, red, px, 3.9, 7.65);
  addBox(zc, 16, 0.5, 3.6, standard('#a89e8d', { roughness: 0.85 }), 0, 6.2, 7.7);
  addSign(zc, '子超樓', 1.1, 0, 12.2, 7.25, { fontSize: 96, color: '#f0d391', background: '#2a201a', border: '#b48d4b', padding: 22 });
  addCylinder(zc, 0.08, 0.14, 15, 6, standard('#d4d1c9', { roughness: 0.4, metalness: 0.5 }), 3, 23, 0);
  addBox(zc, 4.2, 2.6, 0.08, standard('#c63b2e', { roughness: 0.7 }), 5.15, 29.6, 0);

  const garden = new THREE.Group(); garden.position.set(-23, 0, -10); g.add(garden);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), standard('#2f6472', { roughness: 0.18, metalness: 0.35 })); pond.rotation.x = -Math.PI / 2; pond.scale.set(12.5, 8.5, 1); pond.position.set(-3, 0.3, 0); garden.add(pond);
  const pondRim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.055, 6, 48), stone); pondRim.rotation.x = Math.PI / 2; pondRim.scale.set(12.5, 8.5, 1); pondRim.position.set(-3, 0.34, 0); garden.add(pondRim);
  addSphere(garden, 2.2, stoneDark, -9, 1.4, -4, 7, 5, [1.5, 1, 1.2]);
  addSphere(garden, 1.4, stoneDark, -6.5, 1.0, -5.2, 7, 5, [1.3, 0.9, 1]);
  const pav = new THREE.Group(); pav.position.set(6.5, 0, 5.5); garden.add(pav);
  addCylinder(pav, 4.4, 4.8, 0.6, 6, stone, 0, 0.3, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; addCylinder(pav, 0.18, 0.2, 4.4, 8, red, Math.sin(a) * 3.1, 2.8, Math.cos(a) * 3.1); }
  const pavRoof = createRadialRoof(0.35, 5.6, 2.8, '#c9a03f', { sides: 6, lift: 0.55, metalness: 0.3, roughness: 0.45 });
  pavRoof.position.y = 5.7; pav.add(pavRoof);
  addSphere(pav, 0.45, gold, 0, 8.75, 0, 8, 6);
  addCylinder(pav, 0.12, 0.2, 1.6, 6, gold, 0, 9.45, 0);
  addBox(garden, 11, 0.28, 1.6, stone, -1.5, 1.1, 2.4);
  for (const bx of [-6.2, -2.5, 1.2, 4.2]) addBox(garden, 0.45, 1.2, 1.6, stoneDark, bx, 0.6, 2.4);

  const trees: [number, number, number, string][] = [
    [-29, 31, 11, '#426a4a'], [-30, 20, 9, '#3e6245'], [29, 32, 10, '#456d4c'], [30, 16, 12, '#3e6346'], [24, -15, 9, '#44704f'],
    [-3.5, 22, 9, '#4a7452'], [10, 28, 8, '#3e6647'], [-22, 38, 10, '#497452'], [-14, -2, 8, '#456d4b'], [21, -36, 11, '#3f6749'],
    [-26, -36, 10, '#3e6346'], [11, -42, 10, '#456d4b'], [-19, 1, 9, '#3f6a4c'],
  ];
  for (const [tx, tz, th, tc] of trees) tree(g, tx, 0.2, tz, th, tc, 0);
  const lampPts: [number, number, number][] = [];
  for (const lz of [38, 30, 22, 16]) for (const lx of [-5.5, 5.5]) {
    addCylinder(g, 0.07, 0.11, 3.2, 6, standard('#3c3b38', { roughness: 0.6, metalness: 0.3 }), lx, 1.8, lz);
    lampPts.push([lx, 3.55, lz]);
  }
  makeInstancedSpheres(g, lampPts, 0.22, lit);
  return { group: g };
}

// ---------------------------------------------------------------------------
// 南京博物院
// ---------------------------------------------------------------------------
export function buildNanjingMuseum(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.8199, 32.0423);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'nanjing-museum'; g.position.set(x, ground, z);
  const stone = standard('#c9c2b5', { roughness: 0.9 });
  const roof = '#2f6a5a';
  const wall = '#eadfc8';

  addBox(g, 128, 0.25, 58, standard('#b8b0a2', { roughness: 0.93 }), 0, 0.13, 29);
  addBox(g, 70, 0.12, 6, standard('#a39c90', { roughness: 0.92 }), 0, 0.26, 29);

  const main = buildHall({
    width: 72, depth: 31, wallHeight: 11.5, platformHeight: 2.3, wallColor: wall, columnColor: '#9d3227',
    roofColor: roof, roofHeight: 9.2, overhang: 3.0, doubleEave: true, columns: 12, lift: 2.3, friezeColor: '#2d4d46',
    doorColor: '#4f2a1e', windowColor: '#25464b', roofRoughness: 0.38, roofMetalness: 0.28, baseColor: '#d6cfc1',
  });
  main.position.set(0, 0, -4); g.add(main);
  addSign(main, '南京博物院', 1.75, 0, 2.3 + 11.5 * 0.74, 31 / 2 + 0.45, { fontSize: 104, color: '#f6dc9e', background: '#1f3d37', border: '#c6a25a', padding: 24, letterSpacing: 0.08 });

  for (const s of [-1, 1]) {
    const wing = buildHall({ width: 31, depth: 20, wallHeight: 8.2, platformHeight: 1.5, wallColor: wall, columnColor: '#9d3227', roofColor: roof, roofHeight: 5.6, overhang: 2.2, columns: 7, lift: 1.5, friezeColor: '#2d4d46', doorColor: '#4f2a1e', roofRoughness: 0.38, roofMetalness: 0.28 });
    wing.position.set(s * 60, 0, 6); g.add(wing);
    addBox(g, 18, 6.2, 12, standard(wall, { roughness: 0.85 }), s * 45.5, 3.1 + 1.2, 4);
    const connRoof = createHipRoof({ width: 20, depth: 14.5, height: 3.4, color: roof, lift: 1.0, ornaments: false, metalness: 0.25, roughness: 0.42 });
    connRoof.position.set(s * 45.5, 10.7, 4); g.add(connRoof);
  }

  const pool = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.8, 0.55, 40), stone); pool.position.set(0, 0.45, 33); g.add(pool);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(8.7, 8.7, 0.2, 40), standard('#2e6a7c', { roughness: 0.15, metalness: 0.35 })); water.position.set(0, 0.67, 33); g.add(water);
  const jetMat = glowMat('#d8efff', '#bfe4ff', 2.3, 0.2);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; addCylinder(g, 0.1, 0.24, 3.4 + (i % 3) * 1.3, 6, jetMat, Math.sin(a) * 4.3, 2.4, 33 + Math.cos(a) * 4.3); }
  addCylinder(g, 0.35, 0.5, 6.5, 8, jetMat, 0, 3.8, 33);
  addSphere(g, 0.65, glowMat('#eaf5ff', '#cfe7ff', 2.0, 0.3), 0, 7.4, 33, 12, 8);

  const treeDefs: [number, number, number, string, number][] = [
    [-68, 2, 15, '#3f684c', 0], [68, 2, 15, '#3f684c', 0], [-70, 28, 12, '#456f51', 0], [70, 28, 12, '#456f51', 0],
    [-50, 42, 11, '#3d6648', 0], [50, 42, 11, '#3d6648', 0], [-38, 14, 10, '#497452', 0], [38, 14, 10, '#497452', 0],
    [-78, 16, 13, '#3e6549', 1], [78, 16, 13, '#3e6549', 1],
  ];
  for (const [tx, tz, th, tc, v] of treeDefs) addTree(g, tx, 0.15, tz, th, tc, v);
  return { group: g };
}

// ---------------------------------------------------------------------------
// 南京南站
// ---------------------------------------------------------------------------
function buildHighSpeedTrain(color = '#eef1f3', stripe = '#2e5f9b', cars = 2): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = standard(color, { roughness: 0.35, metalness: 0.35 });
  const stripeMat = standard(stripe, { roughness: 0.4, metalness: 0.2 });
  const glass = standard('#1e3447', { roughness: 0.12, metalness: 0.55 });
  const lightMat = glowMat('#fff4dd', '#ffe4b5', 3.0, 0.3);
  const len = 24;
  addBox(g, len - 6, 3.1, 3.4, bodyMat, 0, 2.3, 0);
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(1.65, 4.6, 4, 10), bodyMat); nose.rotation.z = Math.PI / 2; nose.position.set(len / 2 - 4.2, 2.3, 0); g.add(nose);
  addBox(g, len - 8, 0.55, 3.44, stripeMat, 0, 2.25, 0);
  addBox(g, len - 12, 0.8, 3.46, glass, 0, 3.1, 0);
  addBox(g, 0.4, 0.7, 2.2, glass, len / 2 - 5.2, 3.3, 0);
  addSphere(g, 0.3, lightMat, len / 2 - 1.8, 2.15, 1.0, 8, 6);
  addSphere(g, 0.3, lightMat, len / 2 - 1.8, 2.15, -1.0, 8, 6);
  for (let c = 1; c < cars; c++) {
    const x0 = -c * (len + 2);
    addBox(g, len, 3.1, 3.4, bodyMat, x0, 2.3, 0);
    addBox(g, len, 0.55, 3.44, stripeMat, x0, 2.25, 0);
    addBox(g, len - 5, 0.8, 3.46, glass, x0, 3.1, 0);
  }
  return g;
}

export function buildNanjingSouthStation(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.7928, 31.9712);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'nanjing-south-station'; g.position.set(x, ground, z);

  const glass = createCurtainWallMaterial({ color: '#86a2b7', roughness: 0.2, metalness: 0.52, floorH: 4.6, colW: 3.0, centerX: x, centerZ: z + 22, circumference: 820, nightColor: '#ffe3b2', nightStrength: 2.2, litFraction: 0.5, mullionColor: '#7c8b96', tintDark: '#162a3a' });
  const white = standard('#d9dfe3', { roughness: 0.38, metalness: 0.4 });
  const pale = standard('#edf0f2', { roughness: 0.45, metalness: 0.25 });
  const roofMatColor = '#aebbc4';
  const ridgeGold = '#d3b168';
  const ledWarm = glowMat('#ffe7bf', '#ffc77a', 2.8, 0.18);
  const ledCool = glowMat('#d8e9ff', '#a9ceff', 3.0, 0.25);

  const trackZ = [-54, -43, -32, -21, -10, 1];
  for (const tz of trackZ) {
    addBox(g, 820, 0.35, 7.2, standard('#5c5d60', { roughness: 0.9 }), 0, 0.78, tz);
    for (const dz of [-1.3, 1.3]) addBox(g, 820, 0.2, 0.35, standard('#a7a9ac', { roughness: 0.45, metalness: 0.5 }), 0, 1.08, tz + dz);
  }
  for (const pz of [-48.5, -37.5, -26.5, -15.5, -4.5]) addBox(g, 820, 1.3, 6.8, standard('#bcb8af', { roughness: 0.92 }), 0, 1.45, pz);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const cz = -48.5 + i * 11;
      addBox(g, 235, 0.55, 6.9, pale, side * 252, 15.2, cz);
      addBox(g, 236, 0.18, 0.45, ledCool, side * 252, 15.55, cz + 3.35);
      addBox(g, 236, 0.18, 0.45, ledCool, side * 252, 15.55, cz - 3.35);
      for (const px of [-90, -30, 30, 90]) addBox(g, 0.9, 15, 0.9, white, side * 252 + px, 7.5, cz);
    }
  }

  addBox(g, 398, 34, 64, glass, 0, 17, 25);
  addBox(g, 330, 12, 56, glass, 0, 40, 25);
  for (let i = 0; i <= 24; i++) {
    const fx = -198 + (i / 24) * 396;
    addBox(g, 1.4, 34, 1.1, white, fx, 17, 57.2);
    addBox(g, 1.4, 34, 1.1, white, fx, 17, -7.2);
  }
  addBox(g, 20, 30, 58, pale, -205, 15, 25); addBox(g, 20, 30, 58, pale, 205, 15, 25);
  addBox(g, 190, 1.8, 22, pale, 0, 21, 66);
  addBox(g, 192, 0.35, 1.0, ledWarm, 0, 22.05, 76.4);
  for (const cx of [-88, -58, -28, 0, 28, 58, 88]) addBox(g, 2.0, 21, 2.2, white, cx, 10.5, 74.5);

  const sideRoofL = createHipRoof({ width: 140, depth: 98, height: 19, color: roofMatColor, ridgeColor: ridgeGold, lift: 4.5, ornaments: true, metalness: 0.52, roughness: 0.36 });
  sideRoofL.position.set(-138, 46, 6); g.add(sideRoofL);
  const sideRoofR = sideRoofL.clone(); sideRoofR.position.x = 138; g.add(sideRoofR);
  const centerRoof = createHipRoof({ width: 206, depth: 112, height: 26, color: roofMatColor, ridgeColor: ridgeGold, lift: 6.0, ornaments: true, metalness: 0.52, roughness: 0.34 });
  centerRoof.position.set(0, 47, 6); g.add(centerRoof);
  const upper = createHipRoof({ width: 116, depth: 62, height: 12, color: '#c3ced5', ridgeColor: ridgeGold, lift: 3.2, ornaments: false, metalness: 0.5, roughness: 0.34 });
  upper.position.set(0, 69, 6); g.add(upper);
  addBox(g, 150, 0.45, 0.55, ledWarm, 0, 47.3, 62.5);
  addBox(g, 132, 0.35, 0.45, ledCool, -138, 42.4, 55.2);
  addBox(g, 132, 0.35, 0.45, ledCool, 138, 42.4, 55.2);
  addSign(g, '南京南站', 5.0, 0, 30.5, 58.4, { fontSize: 112, color: '#ffe5ae', background: '#8f2f24', border: '#d9b36a', padding: 34, letterSpacing: 0.1 });
  addSign(g, '南京南站', 4.4, 0, 30.5, -8.4, { fontSize: 112, color: '#ffe5ae', background: '#8f2f24', border: '#d9b36a', padding: 34, letterSpacing: 0.1, rotationY: Math.PI });

  addBox(g, 430, 0.22, 112, standard('#b5aea1', { roughness: 0.94 }), 0, 0.16, 130);
  for (const s of [-1, 1]) {
    addBox(g, 11, 0.3, 82, standard('#4f7753', { roughness: 0.95 }), s * 46, 0.32, 128);
    addBox(g, 3.5, 0.36, 82, standard('#c8c0b2', { roughness: 0.92 }), s * 38, 0.34, 128);
    const fountain = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9, 0.5, 32), standard('#c8c1b5', { roughness: 0.9 })); fountain.position.set(s * 92, 0.52, 112); g.add(fountain);
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(7.8, 7.8, 0.2, 32), standard('#346f80', { roughness: 0.16, metalness: 0.3 })); fw.position.set(s * 92, 0.74, 112); g.add(fw);
    addCylinder(g, 0.14, 0.3, 4.6, 6, glowMat('#d9efff', '#b9e0ff', 2.0, 0.2), s * 92, 3.1, 112);
    for (let k = 0; k < 3; k++) addTree(g, s * 46, 0.25, 102 + k * 24, 11 + (k % 2), '#3f684b', 0);
  }

  const trainA = buildHighSpeedTrain('#f0f2f4', '#2c5f9a', 2); trainA.position.set(-260, 0, -43); trainA.userData.dynamic = true; g.add(trainA);
  const trainB = buildHighSpeedTrain('#eef0f2', '#b33b2e', 2); trainB.position.set(180, 0, -21); trainB.userData.dynamic = true; g.add(trainB);
  const trainC = buildHighSpeedTrain('#f1f3f5', '#c69836', 2); trainC.position.set(40, 0, -54); trainC.rotation.y = Math.PI; trainC.userData.dynamic = true; g.add(trainC);

  return {
    group: g,
    update: (time, dt) => {
      trainA.position.x += dt * 9; if (trainA.position.x > 420) trainA.position.x = -420;
      trainB.position.x -= dt * 14; if (trainB.position.x < -420) trainB.position.x = 420;
      void time;
    },
  };
}

// ---------------------------------------------------------------------------
// 南京站 (north shore of Xuanwu Lake)
// ---------------------------------------------------------------------------
export function buildNanjingStation(ctx: BuildContext): LandmarkBuildResult {
  const [x, z] = ll(118.7914, 32.0891);
  const ground = ctx.terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'nanjing-station'; g.position.set(x, ground, z);

  const glass = createCurtainWallMaterial({ color: '#7f9bae', roughness: 0.18, metalness: 0.5, floorH: 4.4, colW: 3.0, centerX: x, centerZ: z, circumference: 420, nightColor: '#ffdcaa', nightStrength: 2.0, litFraction: 0.5, mullionColor: '#77858e', tintDark: '#152738' });
  const white = standard('#e2e7ea', { roughness: 0.38, metalness: 0.35 });
  const warm = glowMat('#ffe4b8', '#ffc77a', 2.8, 0.18);
  const concrete = standard('#b7b0a3', { roughness: 0.93 });
  const trackDark = standard('#35383a', { roughness: 0.96 });
  const trainBlue = standard('#2f5f8c', { roughness: 0.45, metalness: 0.25 });

  addBox(g, 164, 25, 30, glass, 0, 12.5, 0);
  for (let i = 0; i <= 16; i++) addBox(g, 1.3, 26, 1.0, white, -82 + i * 10.25, 13, 15.6);
  addBox(g, 168, 1.4, 32, white, 0, 25.5, 0);
  const canopy = createArcCanopy(186, 46, 15, '#d6dde2', { roughness: 0.36, metalness: 0.42, xSeg: 22, zSeg: 20 });
  canopy.position.set(0, 26, -1); g.add(canopy);
  const canopy2 = createArcCanopy(150, 34, 9, '#c6ced4', { roughness: 0.38, metalness: 0.4, xSeg: 18, zSeg: 14 });
  canopy2.position.set(0, 28.5, -4); g.add(canopy2);
  for (let i = 0; i <= 10; i++) addBox(g, 0.5, 0.55, 47, white, -90 + i * 18, 41.2, -1);
  addBox(g, 160, 0.2, 28, standard('#b7b0a3', { roughness: 0.93 }), 0, 0.16, 34);
  addBox(g, 74, 1.1, 13, white, 0, 15.8, 21.5);
  addBox(g, 75, 0.28, 0.8, warm, 0, 16.5, 27.8);
  for (const cx of [-30, -10, 10, 30]) addBox(g, 1.5, 15.5, 1.5, white, cx, 7.8, 25.5);
  addSign(g, '南京站', 4.4, 0, 22.2, 15.8, { fontSize: 112, color: '#ffe5ae', background: '#8f2f24', border: '#d9b36a', padding: 34, letterSpacing: 0.1 });

  // ---- Platforms, tracks and high-speed trains behind the head-house ----
  const platformZ = [-28, -46, -64, -82];
  for (const pz of platformZ) {
    addBox(g, 184, 1.1, 7.6, concrete, 0, 0.85, pz);
    const canopy = createArcCanopy(174, 9.2, 2.3, '#c6ced4', { roughness: 0.38, metalness: 0.4, xSeg: 16, zSeg: 8 });
    canopy.position.set(0, 7.0, pz); g.add(canopy);
    for (let px = -84; px <= 84; px += 21) for (const dz of [-3.1, 3.1]) addBox(g, 0.32, 6.2, 0.32, white, px, 4.0, pz + dz);
    addBox(g, 168, 0.08, 0.28, warm, 0, 6.85, pz);
  }
  for (const tz of [-37, -55, -73, -91]) {
    addBox(g, 194, 0.22, 3.6, trackDark, 0, 0.19, tz);
    for (const dz of [-0.78, 0.78]) addBox(g, 194, 0.09, 0.09, white, 0, 0.34, tz + dz);
  }
  const addTrain = (trackZ: number) => {
    for (let c = 0; c < 6; c++) {
      const cx = -55.875 + c * 22.35;
      addBox(g, 22.0, 3.1, 3.0, white, cx, 2.35, trackZ);
      addBox(g, 22.0, 0.42, 3.06, trainBlue, cx, 2.52, trackZ);
      addBox(g, 19.0, 0.68, 3.05, warm, cx, 3.25, trackZ);
      addBox(g, 20.8, 0.45, 2.4, trackDark, cx, 0.68, trackZ);
      addBox(g, 5.0, 0.25, 1.6, concrete, cx, 4.05, trackZ);
    }
  };
  addTrain(-37);
  addTrain(-73);
  // Platform end walls / ramps.
  for (const pz of platformZ) {
    for (const s of [-1, 1]) addBox(g, 2.0, 1.0, 7.8, concrete, s * 92.5, 0.35, pz);
  }
  for (const s of [-1, 1]) { addTree(g, s * 92, 0.2, 8, 13, '#3f684b', 0); addTree(g, s * 100, 0.2, 26, 11, '#456f51', 0); }
  return { group: g };
}
