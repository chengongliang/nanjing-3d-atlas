import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ll } from '../../config';
import { U, standard, glowMat, addBox, addCylinder, addSphere, addCone, addSign, buildHall, createHipRoof, createRadialRoof, addTree, createArcCanopy, makeInstancedSpheres, BoxBatch, createTextTexture } from '../kit';
import { createCurtainWallMaterial, createLobedTowerGeometry } from '../glass';
import type { BuildContext, LandmarkBuildResult } from '../types';

function quatFromDir(dir: THREE.Vector3): THREE.Quaternion {
  const yaw = Math.atan2(-dir.z, dir.x); const dxz = Math.hypot(dir.x, dir.z); const pitch = Math.atan2(dir.y, dxz);
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
}
function flagShapeMesh(material: THREE.Material, h = 9, w = 4.6): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(0, h); s.quadraticCurveTo(w * 0.45, h * 1.08, w, h * 0.82); s.quadraticCurveTo(w * 0.78, h * 0.45, w * 1.05, 0); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.24, bevelEnabled: false });
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  return m;
}

// ===========================================================================
// 南京长江大桥
// ===========================================================================
export function buildYangtzeBridge(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const northRaw: [number, number][] = [
    [118.729324, 32.120284], [118.72954, 32.120118], [118.729675, 32.12002], [118.729823, 32.119933], [118.731017, 32.119301],
    [118.732451, 32.118622], [118.745322, 32.112162], [118.746322, 32.111675], [118.746561, 32.111525], [118.746813, 32.111314], [118.746999, 32.111117],
  ];
  const northLL: [number, number][] = northRaw.slice().reverse();
  const southLL: [number, number][] = [
    [118.75019, 32.103122], [118.750125, 32.103307], [118.749386, 32.105369], [118.748732, 32.107222], [118.747662, 32.110193],
    [118.747437, 32.110623], [118.747209, 32.11097], [118.74713, 32.111099],
  ];
  const pathLL = [...southLL, ...northLL];
  const pathW = pathLL.map(([lon, lat]) => { const [x, z] = ll(lon, lat); return new THREE.Vector2(x, z); });
  const P0 = pathW[0], P1 = pathW[1], Pn = pathW[pathW.length - 1], Pm = pathW[pathW.length - 2];
  const southBack = P0.clone().sub(P1).normalize(); const northBack = Pn.clone().sub(Pm).normalize();
  const DECK_Y = 24, LOWER_DROP = 9.3;
  // control points with approach ramps down to the existing road network
  const ctrl: THREE.Vector3[] = [];
  const extS2 = P0.clone().add(southBack.clone().multiplyScalar(470)); const extS1 = P0.clone().add(southBack.clone().multiplyScalar(235));
  ctrl.push(new THREE.Vector3(extS2.x, 6.5, extS2.y), new THREE.Vector3(extS1.x, 15.5, extS1.y));
  for (const p of pathW) ctrl.push(new THREE.Vector3(p.x, DECK_Y, p.y));
  const extN1 = Pn.clone().add(northBack.clone().multiplyScalar(230)); const extN2 = Pn.clone().add(northBack.clone().multiplyScalar(460));
  ctrl.push(new THREE.Vector3(extN1.x, 15.5, extN1.y), new THREE.Vector3(extN2.x, 6.5, extN2.y));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
  const totalLen = curve.getLength();
  const N = Math.max(60, Math.round(totalLen / 22));
  const pts = curve.getSpacedPoints(N);
  const tangents: THREE.Vector3[] = [];
  for (let i = 0; i <= N; i++) tangents.push(curve.getTangentAt(i / N).normalize());

  const g = new THREE.Group(); g.name = 'nanjing-yangtze-bridge';
  const batch = new BoxBatch();
  const asphalt = standard('#3b3e43', { roughness: 0.86, metalness: 0.05 });
  const lowerDeckMat = standard('#454950', { roughness: 0.8, metalness: 0.1 });
  const sidewalk = standard('#b9b6ae', { roughness: 0.9 });
  const railing = standard('#cfd3d6', { roughness: 0.5, metalness: 0.3 });
  const steel = standard('#536878', { roughness: 0.5, metalness: 0.55 });
  const concrete = standard('#a5a29b', { roughness: 0.95 });
  const yellow = standard('#d4b339', { roughness: 0.7 });
  const markWhite = standard('#e8e6df', { roughness: 0.7 });
  const poleMat = standard('#4a5158', { roughness: 0.55, metalness: 0.4 });
  const railSteel = standard('#8e969c', { roughness: 0.35, metalness: 0.65 });
  const ledWarm = glowMat('#ffe3b8', '#ffc67a', 2.9, 0.15);
  const lampMat = glowMat('#fff0d4', '#ffd18c', 3.8, 0.35);
  const DECK_W = 22, SIDE_W = 2.7;

  const rightOf = (t: THREE.Vector3) => new THREE.Vector3(-t.z, 0, t.x).normalize();

  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1];
    const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); if (len < 0.01) continue;
    const q = quatFromDir(dir); const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const t = new THREE.Vector3().addVectors(tangents[i], tangents[i + 1]).normalize(); const right = rightOf(t);
    // upper road deck
    batch.add(mid.clone().setY(mid.y - 0.45), q, new THREE.Vector3(len, 0.9, DECK_W), asphalt);
    // sidewalks
    for (const s of [-1, 1]) {
      const p = mid.clone().add(right.clone().multiplyScalar(s * (DECK_W / 2 + SIDE_W / 2))).setY(mid.y + 0.12);
      batch.add(p, q, new THREE.Vector3(len, 0.5, SIDE_W), sidewalk);
      const rail = mid.clone().add(right.clone().multiplyScalar(s * (DECK_W / 2 + SIDE_W - 0.1))).setY(mid.y + 0.87);
      batch.add(rail, q, new THREE.Vector3(len, 1.15, 0.16), railing);
      const led = mid.clone().add(right.clone().multiplyScalar(s * (DECK_W / 2 + SIDE_W + 0.16))).setY(mid.y + 0.3);
      batch.add(led, q, new THREE.Vector3(len, 0.2, 0.22), ledWarm);
    }
    // lane markings: double yellow center + dashed white lanes
    for (const off of [-0.24, 0.24]) {
      const p = mid.clone().add(right.clone().multiplyScalar(off)).setY(mid.y + 0.03);
      batch.add(p, q, new THREE.Vector3(len, 0.06, 0.16), yellow);
    }
    if (i % 2 === 0) {
      for (const off of [-5.5, 5.5]) {
        const p = mid.clone().add(right.clone().multiplyScalar(off)).setY(mid.y + 0.03);
        batch.add(p, q, new THREE.Vector3(6.5, 0.06, 0.17), markWhite);
      }
    }
    // lower railway deck
    batch.add(mid.clone().setY(mid.y - LOWER_DROP - 0.4), q, new THREE.Vector3(len, 0.8, 14.5), lowerDeckMat);
    for (const off of [-3.1, 3.1]) {
      const p = mid.clone().add(right.clone().multiplyScalar(off)).setY(mid.y - LOWER_DROP + 0.08);
      batch.add(p, q, new THREE.Vector3(len, 0.16, 0.18), railSteel);
    }
  }
  // truss: chords, verticals, diagonals
  for (let i = 0; i < N; i++) {
    const a = pts[i], b = pts[i + 1];
    const ta = tangents[i], tb = tangents[i + 1];
    const ra = rightOf(ta), rb = rightOf(tb);
    for (const s of [-1, 1]) {
      const upperA = a.clone().add(ra.clone().multiplyScalar(s * (DECK_W / 2 - 0.25))).setY(a.y - 1.35);
      const upperB = b.clone().add(rb.clone().multiplyScalar(s * (DECK_W / 2 - 0.25))).setY(b.y - 1.35);
      const lowerA = a.clone().add(ra.clone().multiplyScalar(s * 7.3)).setY(a.y - LOWER_DROP - 0.9);
      const lowerB = b.clone().add(rb.clone().multiplyScalar(s * 7.3)).setY(b.y - LOWER_DROP - 0.9);
      batch.addBeam(upperA, upperB, 0.75, steel);
      batch.addBeam(lowerA, lowerB, 0.85, steel);
      batch.addBeam(upperA, lowerA, 0.6, steel);
      if (i % 2 === 0) batch.addBeam(upperA, lowerB, 0.52, steel); else batch.addBeam(lowerA, upperB, 0.52, steel);
    }
  }
  // piers every ~66 m
  for (let i = 4; i < N - 2; i += 3) {
    const p = pts[i]; const t = tangents[i]; const right = rightOf(t);
    const base = Math.max(0, terrain.heightAt(p.x, p.z)) - 2.5; const top = p.y - LOWER_DROP - 1.4; const h = top - base;
    if (h < 3) continue;
    const yaw = Math.atan2(t.x, t.z);
    const center = p.clone().setY(base + h / 2);
    batch.addYaw(center, yaw, 6.5, h, 15.5, concrete);
    // pier cap
    batch.addYaw(p.clone().setY(top + 0.6), yaw, 8.5, 1.4, 18, concrete);
    // water-level footings
    if (p.y > 20) {
      const footBase = Math.max(0, terrain.heightAt(p.x, p.z)) - 1.6;
      const footH = Math.max(2, 1.5 - footBase);
      batch.addYaw(new THREE.Vector3(p.x, footBase + footH / 2, p.z), yaw, 10, footH, 21, concrete);
    }
    void right;
  }
  batch.build(g, { castShadow: true, receiveShadow: true, frustumCulled: false });

  // Street lamps (玉兰灯) along the deck
  const lampPositions: [number, number, number][] = [];
  for (let i = 1; i < N; i += 2) {
    const p = pts[i]; const right = rightOf(tangents[i]);
    for (const s of [-1, 1]) {
      const base = p.clone().add(right.clone().multiplyScalar(s * (DECK_W / 2 + 1.1))).setY(p.y + 0.3);
      if (base.y < 9) continue;
      addCylinder(g, 0.11, 0.15, 7.2, 6, poleMat, base.x, base.y + 3.6, base.z);
      for (const dx of [-0.55, 0, 0.55]) lampPositions.push([base.x + dx * 0.6, base.y + 7.35 + (dx === 0 ? 0.3 : 0), base.z]);
    }
  }
  makeInstancedSpheres(g, lampPositions, 0.3, lampMat);

  // Bridgehead towers (four), yaw-aligned to the bridge
  const nearestIndex = (target: THREE.Vector2) => { let bi = 0, bd = 1e18; for (let i = 0; i <= N; i++) { const d = (pts[i].x - target.x) ** 2 + (pts[i].z - target.y) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; };
  const iS = nearestIndex(P0), iN = nearestIndex(Pn);
  const towerRimGlow = glowMat('#dfeaff', '#97b9ff', 1.6, 0.05, { roughness: 0.55, metalness: 0.2 });
  const towerWindowGlow = glowMat('#ffe2b0', '#ffc77e', 2.6, 0.12, { roughness: 0.35, metalness: 0.2 });
  const flagMat = glowMat('#d0392b', '#e02a14', 1.6, 0.35, { roughness: 0.48, metalness: 0.08 });
  const makeBridgehead = (p: THREE.Vector3, t: THREE.Vector3, side: number, isSouth: boolean): THREE.Group => {
    const right = rightOf(t);
    const gx = p.x + right.x * side * 18.6, gz = p.z + right.z * side * 18.6;
    const tower = new THREE.Group();
    tower.position.set(gx, p.y, gz);
    tower.rotation.y = Math.atan2(t.x, t.z);
    g.add(tower);
    const stone = standard('#bcb9b0', { roughness: 0.85 });
    const stoneDark = standard('#99958c', { roughness: 0.88 });
    const whiteTrim = standard('#d9d5ca', { roughness: 0.8 });
    // plinth (reaches down to the bank)
    addBox(tower, 15, 27, 16, stoneDark, 0, -6.5, 0);
    addBox(tower, 13.4, 29, 14.4, stone, 0, -5.0, 0);
    // shaft
    addBox(tower, 10.4, 27, 10.4, stone, 0, 20, 0);
    // corner pilasters
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(tower, 1.0, 27, 1.0, whiteTrim, sx * 5.05, 20, sz * 5.05);
    // slim cool-white corner lights read as floodlit stonework after dark
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(tower, 0.16, 25.4, 0.16, towerRimGlow, sx * 5.62, 20.2, sz * 5.62);
    // Art-deco window bands with warm light
    for (const sz of [-1, 1]) {
      addBox(tower, 2.0, 17, 0.25, towerWindowGlow, 0, 21.5, sz * 5.28);
      addBox(tower, 1.3, 15, 0.25, towerWindowGlow, -2.9, 21.0, sz * 5.22);
      addBox(tower, 1.3, 15, 0.25, towerWindowGlow, 2.9, 21.0, sz * 5.22);
    }
    for (const sx of [-1, 1]) addBox(tower, 0.25, 16, 1.8, towerWindowGlow, sx * 5.28, 21.5, 0);
    // cornice & observation gallery
    addBox(tower, 13.5, 1.4, 13.5, whiteTrim, 0, 34.2, 0);
    addBox(tower, 12.0, 4.6, 12.0, stone, 0, 37.1, 0);
    addBox(tower, 13.2, 0.9, 13.2, whiteTrim, 0, 39.7, 0);
    // open lantern pavilion
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) addCylinder(tower, 0.28, 0.32, 4.2, 8, whiteTrim, sx * 3.4, 42.1, sz * 3.4);
    addBox(tower, 9.2, 0.7, 9.2, stone, 0, 44.3, 0);
    // Three red flags
    const poleMat2 = standard('#d8d4c9', { roughness: 0.5, metalness: 0.3 });
    for (let k = 0; k < 3; k++) {
      const fx = (k - 1) * 2.9;
      addCylinder(tower, 0.11, 0.15, 17, 6, poleMat2, fx, 52.5, 0);
      const flag = flagShapeMesh(flagMat, 8.8, 4.4);
      flag.position.set(fx, 10.4, 0.0); flag.rotation.y = (k - 1) * 0.28 + Math.PI / 2; flag.rotation.z = 0.03;
      // build flags in local vertical space; pole top is at local y = 61
      flag.position.y = 10.4; flag.scale.setScalar(1.0);
      const holder = new THREE.Group(); holder.position.set(fx, 53.0, 0); holder.rotation.y = (k - 1) * 0.32 + Math.PI / 2; holder.add(flag); flag.position.set(0, 0, 0); tower.add(holder);
      addSphere(tower, 0.3, standard('#e3bc62', { roughness: 0.35, metalness: 0.55 }), fx, 61.2, 0, 8, 6);
    }
    // vertical name plaques
    addSign(tower, '南京长江大桥', 12.5, 0, 22, 5.55, { vertical: true, fontSize: 96, color: '#ffe5b3', background: 'transparent', letterSpacing: 0.04, padding: 6 });
    addSign(tower, '南京长江大桥', 12.5, 0, 22, -5.55, { vertical: true, fontSize: 96, color: '#ffe5b3', background: 'transparent', letterSpacing: 0.04, padding: 6, rotationY: Math.PI });
    void isSouth;
    return tower;
  };
  for (const idx of [iS, iN]) {
    for (const s of [-1, 1]) makeBridgehead(pts[idx], tangents[idx], s, idx === iS);
  }

  // A commuter train crossing the lower deck
  const train = new THREE.Group(); train.userData.dynamic = true; g.add(train);
  const trainBody = standard('#3e6f5b', { roughness: 0.45, metalness: 0.25 });
  const trainStripe = standard('#d8c15c', { roughness: 0.5, metalness: 0.15 });
  const trainGlass = glowMat('#ffdfa6', '#ffcf8a', 2.2, 0.18, { roughness: 0.4 });
  for (let c = 0; c < 4; c++) {
    const x = -c * 20.2 - 30;
    addBox(train, 19.2, 3.1, 3.0, trainBody, x, 2.0, 0);
    addBox(train, 19.2, 0.46, 3.06, trainStripe, x, 2.2, 0);
    addBox(train, 17.2, 0.8, 3.06, trainGlass, x, 3.0, 0);
    addBox(train, 19.4, 0.25, 2.2, standard('#4a4a4a', { roughness: 0.9 }), x, 0.4, 0);
  }
  // CPU-ish cheap: single mesh train plane? keep as is.

  // Road traffic on the upper deck: three instanced batches (tinted bodies,
  // dark mechanical/glass parts, warm headlights) moving along the same deck
  // curve as the bridge. The lower-deck train and these cars use the existing
  // per-frame landmark update hook.
  const paintCar = (g: THREE.BufferGeometry, color: string) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const count = ng.attributes.position.count;
    const arr = new Float32Array(count * 3);
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    ng.deleteAttribute('uv');
    return ng;
  };
  const carPart = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) =>
    paintCar(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);
  const carBodyGeo = mergeGeometries([
    carPart(4.5, 0.55, 1.82, 0, 0.68, 0, '#ffffff'),
    carPart(2.35, 0.5, 1.62, -0.25, 1.2, 0, '#ffffff'),
    carPart(1.2, 0.18, 1.56, 1.55, 0.98, 0, '#ffffff'),
  ], false)!;
  const carPartGeo = mergeGeometries([
    carPart(2.2, 0.28, 1.68, -0.25, 1.25, 0, '#16212b'),
    carPart(4.2, 0.18, 1.86, 0, 0.36, 0, '#1f2327'),
    carPart(0.68, 0.68, 0.24, 1.35, 0.35, 0.86, '#121416'),
    carPart(0.68, 0.68, 0.24, -1.35, 0.35, 0.86, '#121416'),
    carPart(0.68, 0.68, 0.24, 1.35, 0.35, -0.86, '#121416'),
    carPart(0.68, 0.68, 0.24, -1.35, 0.35, -0.86, '#121416'),
  ], false)!;
  const carLightsGeo = mergeGeometries([
    carPart(0.08, 0.2, 0.36, 2.27, 0.74, 0.55, '#ffe9b8'),
    carPart(0.08, 0.2, 0.36, 2.27, 0.74, -0.55, '#ffe9b8'),
  ], false)!;
  const CAR_COLORS = ['#d9d7d0', '#303741', '#7b8894', '#a93c32', '#3d6288', '#c9b27b', '#4d514f', '#bfc3c6'];
  const bridgeCars: { u: number; dir: 1 | -1; lane: number; speed: number }[] = [];
  const lanes = [2.95, 8.0];
  let carSeed = 0;
  for (const lane of lanes) for (const dir of [1, -1] as const) for (let k = 0; k < 6; k++) {
    bridgeCars.push({
      u: (k / 6 + (dir > 0 ? 0.03 : 0.11) + carSeed * 0.013) % 1, dir, lane,
      speed: 11 + ((carSeed * 7) % 9),
    });
    carSeed++;
  }
  const carBodies = new THREE.InstancedMesh(carBodyGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.35 }), bridgeCars.length);
  const carParts = new THREE.InstancedMesh(carPartGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 }), bridgeCars.length);
  const carLights = new THREE.InstancedMesh(carLightsGeo, new THREE.MeshBasicMaterial({ color: '#ffe3ac' }), bridgeCars.length);
  carBodies.name = 'bridge-car-bodies'; carParts.name = 'bridge-car-parts'; carLights.name = 'bridge-car-lights';
  for (let i = 0; i < bridgeCars.length; i++) carBodies.setColorAt(i, new THREE.Color(CAR_COLORS[i % CAR_COLORS.length]));
  if (carBodies.instanceColor) carBodies.instanceColor.needsUpdate = true;
  for (const mesh of [carBodies, carParts, carLights]) {
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; g.add(mesh);
  }
  const carDummy = new THREE.Object3D();
  const updateCars = (dt: number) => {
    for (let i = 0; i < bridgeCars.length; i++) {
      const c = bridgeCars[i];
      c.u = ((c.u + c.dir * c.speed * dt / totalLen) % 1 + 1) % 1;
      const p = curve.getPointAt(c.u); const t = curve.getTangentAt(c.u);
      const right = rightOf(t);
      carDummy.position.set(p.x + right.x * c.lane * c.dir, p.y + 0.02, p.z + right.z * c.lane * c.dir);
      carDummy.rotation.set(0, Math.atan2(-t.z * c.dir, t.x * c.dir), 0);
      carDummy.updateMatrix();
      carBodies.setMatrixAt(i, carDummy.matrix);
      carParts.setMatrixAt(i, carDummy.matrix);
      carLights.setMatrixAt(i, carDummy.matrix);
    }
    carBodies.instanceMatrix.needsUpdate = true;
    carParts.instanceMatrix.needsUpdate = true;
    carLights.instanceMatrix.needsUpdate = true;
  };
  updateCars(0);

  const update = (time: number, dt: number) => {
    const u = ((time * 0.0032) % 1 + 1) % 1;
    const p = curve.getPointAt(u); const t = curve.getTangentAt(u);
    train.position.set(p.x, p.y - LOWER_DROP + 1.1, p.z);
    train.rotation.y = Math.atan2(-t.z, t.x);
    updateCars(dt);
  };

  return { group: g, update };
}

// ===========================================================================
// 南京眼步行桥
// ===========================================================================
export function buildNanjingEye(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const a = ll(118.7035, 31.9980), b = ll(118.6938, 31.9962);
  const A = new THREE.Vector2(a[0], a[1]), B = new THREE.Vector2(b[0], b[1]);
  const center = A.clone().add(B).multiplyScalar(0.5);
  const axis = B.clone().sub(A); const L = axis.length(); axis.normalize();
  const yaw = Math.atan2(axis.x, axis.y);
  const g = new THREE.Group(); g.name = 'nanjing-eye'; g.position.set(center.x, terrain.heightAt(center.x, center.y) + 0.2, center.y); g.rotation.y = yaw;
  // local: +Z along bridge axis, +X right (lateral)
  const deckY = 8.5, half = L / 2;
  const white = standard('#eef1f2', { roughness: 0.34, metalness: 0.35 });
  const whiteDam = standard('#e4e8ea', { roughness: 0.45, metalness: 0.3 });
  const deckMat = standard('#d8d6cf', { roughness: 0.62, metalness: 0.12 });
  const sideMat = standard('#9aa4a8', { roughness: 0.6, metalness: 0.25 });
  const ringMat = glowMat('#eaf4ff', '#5fa8ff', 1.5, 0.03, { roughness: 0.28, metalness: 0.35 });
  const ledRing = new THREE.MeshStandardMaterial({ color: '#bfe5ff', emissive: '#7bc4ff', emissiveIntensity: 0.2, roughness: 0.3, metalness: 0.2 });
  ledRing.toneMapped = false;
  const ledWarm = glowMat('#ffe3b8', '#ffc67a', 2.8, 0.15);

  // Deck ribbon along an S-curve
  const deckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, deckY, -half), new THREE.Vector3(-14, deckY, -half * 0.55), new THREE.Vector3(0, deckY, 0),
    new THREE.Vector3(14, deckY, half * 0.55), new THREE.Vector3(0, deckY, half),
  ]);
  const NS = 80; const dpts = deckCurve.getSpacedPoints(NS);
  const pos: number[] = [], idx: number[] = [], cpos: number[] = [], cidx: number[] = [];
  const width = 8.4;
  for (let i = 0; i < NS; i++) {
    const p = dpts[i], q = dpts[i + 1]; const dir = q.clone().sub(p); dir.y = 0; dir.normalize(); const right = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      const w = p.clone().addScaledVector(right, s * width / 2); pos.push(w.x, w.y, w.z);
    }
    if (i < NS - 1) { const a0 = i * 2; idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); }
  }
  const deckGeo = new THREE.BufferGeometry(); deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); deckGeo.setIndex(idx); deckGeo.computeVertexNormals();
  const deck = new THREE.Mesh(deckGeo, new THREE.MeshStandardMaterial({ color: '#d6d3cc', roughness: 0.65, metalness: 0.1, side: THREE.DoubleSide })); deck.receiveShadow = true; g.add(deck);
  // deck edge beams and railings along the curve
  // edge curves
  const lPts: THREE.Vector3[] = [], rPts: THREE.Vector3[] = [];
  for (let i = 0; i <= NS; i++) {
    const u = i / NS; const p = deckCurve.getPointAt(u); const dir = deckCurve.getTangentAt(u); dir.y = 0; dir.normalize(); const right = new THREE.Vector3(-dir.z, 0, dir.x);
    lPts.push(new THREE.Vector3(p.x + right.x * (width / 2 + 0.1), p.y + 1.0, p.z + right.z * (width / 2 + 0.1)));
    rPts.push(new THREE.Vector3(p.x - right.x * (width / 2 + 0.1), p.y + 1.0, p.z - right.z * (width / 2 + 0.1)));
  }
  const railL = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lPts), 80, 0.09, 5, false), white);
  const railR = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rPts), 80, 0.09, 5, false), white); g.add(railL, railR);
  for (let i = 0; i <= NS; i += 6) {
    const u = i / NS; const p = deckCurve.getPointAt(u); const dir = deckCurve.getTangentAt(u); dir.y = 0; dir.normalize(); const right = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) addCylinder(g, 0.07, 0.09, 1.1, 6, white, p.x + right.x * s * (width / 2 + 0.1), p.y + 0.55, p.z + right.z * s * (width / 2 + 0.1), { y: 0, z: 0 }, true);
  }
  // glowing deck edge strips
  for (const arr of [lPts, rPts]) {
    const pts2 = arr.map((p) => new THREE.Vector3(p.x, p.y - 0.85, p.z));
    for (let i = 0; i < pts2.length - 1; i++) {
      const dir = pts2[i + 1].clone().sub(pts2[i]); const len = dir.length();
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.16), ledWarm);
      m.position.copy(pts2[i]).addScaledVector(dir, 0.5); m.quaternion.copy(quatFromDir(dir)); g.add(m);
    }
  }

  // V-shaped piers
  for (const z of [-half * 0.62, 0, half * 0.62]) {
    const curveX = deckCurve.getPointAt((z + half) / L);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, deckY + 1, 10), whiteDam);
      leg.position.set(curveX.x + s * 5.2, (deckY - 1.2) / 2 - 0.5, z); leg.rotation.z = s * 0.3; g.add(leg);
    }
    addBox(g, 15, 0.8, 3.0, whiteDam, curveX.x, deckY - 0.9, z);
  }

  // Two giant rings with cables
  const ringR = 37, ringCenters = [-half * 0.24, half * 0.24];
  const cables: [THREE.Vector3, THREE.Vector3][] = [];
  ringCenters.forEach((zc, ri) => {
    const side = ri === 0 ? -1 : 1;
    const cx = side * 2.5, cy = 32, tilt = side * 0.18;
    const ringGroup = new THREE.Group(); ringGroup.position.set(cx, cy, zc); ringGroup.rotation.y = tilt; g.add(ringGroup);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 2.05, 18, 96), ringMat); ring.castShadow = true; ringGroup.add(ring);
    const led = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.1, 0.8, 8, 96), ledRing); led.position.z = 0.2; ringGroup.add(led);
    const led2 = new THREE.Mesh(new THREE.TorusGeometry(ringR - 0.1, 0.8, 8, 96), ledRing); led2.position.z = -0.2; ringGroup.add(led2);
    // cables from upper part of ring down to deck
    for (let i = 0; i < 9; i++) {
      const ang = Math.PI * (0.18 + (i / 8) * 0.64); // upper arc
      const lp = new THREE.Vector3(Math.cos(ang) * ringR, Math.sin(ang) * ringR, 0).applyEuler(new THREE.Euler(0, tilt, 0)).add(new THREE.Vector3(cx, cy, zc));
      const targetZ = zc + (i - 4) * 5.5 * (ri === 0 ? -1 : 1) * 1.4;
      const tp = new THREE.Vector3(side * 0 + 3.6 * Math.sign(Math.cos(ang) || 1), deckY, targetZ);
      cables.push([lp, tp]);
    }
    // inner secondary ring for depth
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(ringR - 3.3, 0.55, 8, 72), white); ring2.position.z = side * -0.6; ringGroup.add(ring2);
  });
  for (const [a2, b2] of cables) {
    const dir = new THREE.Vector3().subVectors(b2, a2); const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 5), white);
    m.position.copy(a2).addScaledVector(dir, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); g.add(m);
  }
  // lamp posts on deck
  const lampPts: [number, number, number][] = [];
  for (let i = 6; i < NS; i += 8) {
    const u = i / NS; const p = deckCurve.getPointAt(u); const dir = deckCurve.getTangentAt(u); dir.y = 0; dir.normalize(); const right = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      const bx = p.x + right.x * s * 4.55, bz = p.z + right.z * s * 4.55;
      addCylinder(g, 0.06, 0.09, 4.2, 6, white, bx, p.y + 2.1, bz);
      lampPts.push([bx, p.y + 4.35, bz]);
    }
  }
  makeInstancedSpheres(g, lampPts, 0.2, ledWarm);
  // plazas at both ends
  for (const p of [new THREE.Vector3(0, 0, -half - 16), new THREE.Vector3(0, 0, half + 16)]) {
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(34, 35, 0.8, 40), standard('#c7c2b7', { roughness: 0.93 })); plaza.position.set(p.x, 0.2, p.z); g.add(plaza);
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 0.35, 40), standard('#4d7954', { roughness: 0.95 })); lawn.position.set(p.x, 0.72, p.z); g.add(lawn);
    for (let i = 0; i < 8; i++) { const a2 = (i / 8) * Math.PI * 2; addTree(g, p.x + Math.cos(a2) * 28, 0.5, p.z + Math.sin(a2) * 28, 9 + (i % 3), i % 2 ? '#40684a' : '#d38a6a', i % 3 === 0 ? 1 : 0); }
  }
  const update = (time: number) => {
    const n = U.night.value;
    ledRing.emissiveIntensity = 0.15 + n * (3.8 + 0.9 * Math.sin(time * 1.1));
    const c = new THREE.Color().setHSL(0.58 + 0.1 * Math.sin(time * 0.25), 0.85, 0.62);
    ledRing.emissive.copy(c);
  };
  return { group: g, update };
}

// ===========================================================================
// 青奥中心（南京国际青年文化中心）
// ===========================================================================
export function buildQingaoCenter(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.7026288, 31.9937305);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'qingao-center'; g.position.set(x, ground, z);
  const glassA = createCurtainWallMaterial({ color: '#8aa6bd', roughness: 0.16, metalness: 0.58, floorH: 3.9, colW: 2.4, centerX: x, centerZ: z, circumference: 160, nightColor: '#e5f0ff', nightStrength: 2.2, litFraction: 0.34, mullionColor: '#6e7c88', tintDark: '#152634' });
  const glassB = createCurtainWallMaterial({ color: '#7f97aa', roughness: 0.17, metalness: 0.6, floorH: 3.8, colW: 2.3, centerX: x + 55, centerZ: z + 40, circumference: 130, nightColor: '#ffe2b4', nightStrength: 2.1, litFraction: 0.4, mullionColor: '#66737d', tintDark: '#13222f' });
  const podGlass = createCurtainWallMaterial({ color: '#8fa6b7', roughness: 0.22, metalness: 0.45, floorH: 4.5, colW: 3.0, centerX: x, centerZ: z, circumference: 420, nightColor: '#ffe0ab', nightStrength: 2.0, litFraction: 0.46, mullionColor: '#7c8b96', tintDark: '#172631' });
  const white = standard('#e4e9ec', { roughness: 0.35, metalness: 0.4 });
  const ledCool = glowMat('#d7eaff', '#9fcaff', 3.2, 0.22);
  const ledWarm = glowMat('#ffe5bd', '#ffc77f', 2.8, 0.16);

  // Podium — flowing low volume with layered terraces
  addBox(g, 176, 14, 92, podGlass, 0, 7, 18);
  addBox(g, 154, 10, 78, podGlass, 6, 19, 14);
  addBox(g, 132, 8, 62, podGlass, 18, 28, 8);
  for (const [yy, w, d, zz] of [[14.6, 180, 96, 18], [24.6, 158, 82, 14], [32.5, 136, 66, 8]] as const) addBox(g, w, 0.8, d, white, yy === 14.6 ? 0 : yy === 24.6 ? 6 : 18, yy, zz);
  addBox(g, 178, 0.25, 94, ledCool, 0, 15.2, 18);
  addBox(g, 156, 0.22, 80, ledWarm, 6, 25.2, 14);
  // sweeping canopy over the entrance (curved shell)
  const canopy = createArcCanopy(120, 44, 11, '#dde4e9', { roughness: 0.35, metalness: 0.4, xSeg: 20, zSeg: 14 });
  canopy.position.set(-18, 25, 52); g.add(canopy);
  for (const cx of [-70, -40, -10, 20]) addCylinder(g, 0.9, 1.2, 26, 10, white, cx, 13, 58);

  // Tower A — taller, twisting
  const TA_H = 310, TA_Y = 32;
  const towerA = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: 29, radiusTop: 13, height: TA_H, lobes: 4, bulge: 0.14, levels: 46, segments: 96, twist: 0.65, profile: (t) => Math.pow(1 - t, 1.1) * (1 - 0.12 * Math.sin(t * Math.PI * 2)) }), glassA);
  towerA.position.set(-34, TA_Y, -8); towerA.castShadow = true; towerA.receiveShadow = true; g.add(towerA);
  // white ribbons around tower A
  for (let i = 0; i < 14; i++) {
    const t = 0.07 + i * 0.064; const hh = TA_Y + t * TA_H;
    const r = 13 + (29 - 13) * Math.pow(1 - t, 1.1) * (1 - 0.12 * Math.sin(t * Math.PI * 2)) * 1.045;
    const band = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: r, radiusTop: r, height: 0.9, lobes: 4, bulge: 0.14, levels: 1, segments: 80, twist: 0.65 * t }), white);
    band.position.set(-34, hh, -8); g.add(band);
  }
  // glowing vertical fins
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * Math.PI * 2 + 0.65 * 0.5;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = 0.04 + (i / 18) * 0.9; const prof = Math.pow(1 - t, 1.1) * (1 - 0.12 * Math.sin(t * Math.PI * 2));
      const r = (13 + 16 * prof) * (1 + 0.14 * Math.cos(4 * (ang + 0.65 * t))) + 0.4;
      const a2 = ang + 0.65 * t;
      pts.push(new THREE.Vector3(-34 + Math.sin(a2) * r, TA_Y + t * TA_H, -8 + Math.cos(a2) * r));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.55, 5, false), ledCool));
  }
  const crownA = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: 14, radiusTop: 5.5, height: 18, lobes: 4, bulge: 0.14, levels: 6, segments: 64, twist: 0.2 }), glassA);
  crownA.position.set(-34, TA_Y + TA_H, -8); g.add(crownA);
  addBox(g, 26, 1.1, 26, white, -34, TA_Y + TA_H + 1.2, -8);
  addCylinder(g, 0.5, 1.3, 18, 8, white, -34, TA_Y + TA_H + 10.5, -8);
  addSphere(g, 0.55, glowMat('#ff4d3d', '#ff2a1c', 5, 0.7), -34, TA_Y + TA_H + 19.8, -8, 8, 6);

  // Tower B — shorter, offset
  const TB_H = 235, TB_Y = 34, BX = 62, BZ = 46;
  const towerB = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: 22, radiusTop: 10, height: TB_H, lobes: 3, bulge: 0.15, levels: 38, segments: 84, twist: -0.45, profile: (t) => Math.pow(1 - t, 1.15) }), glassB);
  towerB.position.set(BX, TB_Y, BZ); towerB.castShadow = true; g.add(towerB);
  for (let i = 0; i < 10; i++) {
    const t = 0.08 + i * 0.09; const r = (10 + 12 * Math.pow(1 - t, 1.15)) * 1.045;
    const band = new THREE.Mesh(createLobedTowerGeometry({ radiusBottom: r, radiusTop: r, height: 0.8, lobes: 3, bulge: 0.15, levels: 1, segments: 64, twist: -0.45 * t }), white);
    band.position.set(BX, TB_Y + t * TB_H, BZ); g.add(band);
  }
  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI * 2; const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = 0.05 + (i / 14) * 0.88; const r = (10 + 12 * Math.pow(1 - t, 1.15)) * (1 + 0.15 * Math.cos(3 * (ang - 0.45 * t))) + 0.35; const a2 = ang - 0.45 * t;
      pts.push(new THREE.Vector3(BX + Math.sin(a2) * r, TB_Y + t * TB_H, BZ + Math.cos(a2) * r));
    }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.45, 5, false), ledWarm));
  }
  addBox(g, 20, 0.9, 20, white, BX, TB_Y + TB_H + 0.8, BZ);
  addCylinder(g, 0.35, 1.0, 12, 8, white, BX, TB_Y + TB_H + 7, BZ);

  // trees around the plaza edges
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) addTree(g, s * (95 + (k % 2) * 14), 0.2, 50 + k * 14, 10 + (k % 3), k % 2 ? '#3f674a' : '#4a7450', 0);
  void ledCool;
  return { group: g };
}

// ===========================================================================
// 江苏大剧院
// ===========================================================================
export function buildJiangsuGrandTheatre(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.7080, 32.0142);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'jiangsu-grand-theatre'; g.position.set(x, ground, z);
  const glass = createCurtainWallMaterial({ color: '#a7c0d0', roughness: 0.16, metalness: 0.5, floorH: 4.4, colW: 3.0, centerX: x, centerZ: z, circumference: 460, nightColor: '#ffe4b8', nightStrength: 2.1, litFraction: 0.52, mullionColor: '#cfd8dd', tintDark: '#20333f' });
  const shell = standard('#e9edf0', { roughness: 0.28, metalness: 0.4 });
  const white = standard('#dde4e8', { roughness: 0.4, metalness: 0.3 });
  const ledWarm = glowMat('#ffe6c2', '#ffcb85', 2.7, 0.16);
  const ledCool = glowMat('#d9ecff', '#a4ccff', 3.0, 0.22);
  const stone = standard('#bdb8ad', { roughness: 0.93 });
  const poolStone = standard('#8f8a80', { roughness: 0.9 });
  const poolWater = standard('#2f6c7e', { roughness: 0.14, metalness: 0.35 });

  // plaza and reflecting pools
  addBox(g, 250, 0.3, 190, stone, 0, 0.16, 0);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(28, 29, 0.5, 48), poolStone); pool.position.set(0, 0.4, 34); g.add(pool);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 0.2, 48), poolWater); water.position.set(0, 0.67, 34); g.add(water);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; addCylinder(g, 0.1, 0.24, 2.6 + (i % 3) * 1.1, 6, ledCool, Math.sin(a) * 13, 2.2, 34 + Math.cos(a) * 13); }
  addCylinder(g, 0.3, 0.45, 7.5, 8, ledCool, 0, 4.4, 34);
  addSphere(g, 0.6, ledCool, 0, 8.4, 34, 10, 8);

  // Four "petal" volumes: half-ellipsoid glass shells on stone bases
  const petals: { px: number; pz: number; rx: number; ry: number; rz: number; rot: number; base: number }[] = [
    { px: -55, pz: -22, rx: 34, ry: 24, rz: 46, rot: 0.32, base: 1.6 },
    { px: 55, pz: -22, rx: 34, ry: 24, rz: 46, rot: -0.32, base: 1.6 },
    { px: -52, pz: 42, rx: 30, ry: 20, rz: 38, rot: -0.42, base: 1.6 },
    { px: 52, pz: 42, rx: 30, ry: 20, rz: 38, rot: 0.42, base: 1.6 },
  ];
  petals.forEach((p) => {
    const pg = new THREE.Group(); pg.position.set(p.px, p.base, p.pz); pg.rotation.y = p.rot; g.add(pg);
    addCylinder(pg, 1, 1, 0.8, 30, white, 0, 0.4, 0).scale.set(p.rx * 0.82, 1, p.rz * 0.82);
    // base skirt
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 7, 40, 1, true), shell); skirt.scale.set(p.rx * 0.7, 1, p.rz * 0.78); skirt.position.y = 3.9; pg.add(skirt);
    // dome upper half-ellipsoid
    const domeGeo = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 1.04);
    const dome = new THREE.Mesh(domeGeo, glass); dome.scale.set(p.rx, p.ry, p.rz); dome.position.y = 6.8; dome.castShadow = true; dome.receiveShadow = true; pg.add(dome);
    // white shell ribs along the dome
    for (let i = 0; i < 3; i++) {
      const rr = 1 - i * 0.26;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 64), shell); ring.rotation.x = Math.PI / 2; ring.scale.set(p.rx * rr, p.rz * rr, 1); ring.position.y = 6.8 + p.ry * (i === 0 ? 0.32 : i === 1 ? 0.62 : 0.85) * 0.9; pg.add(ring);
    }
    // glowing base line
    const baseLed = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 64), ledWarm); baseLed.rotation.x = Math.PI / 2; baseLed.scale.set(p.rx * 0.8, p.rz * 0.86, 1); baseLed.position.y = 7.9; pg.add(baseLed);
    // entrance portal towards the central plaza
    addBox(pg, p.rx * 0.36, 6.5, 7, white, 0, 3.6, p.rz * 0.72);
    addBox(pg, p.rx * 0.3, 4.8, 0.5, ledCool, 0, 3.2, p.rz * 0.72 + 3.6);
    // roof crown rib
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.05, 6, 16), white); crown.position.y = 6.8 + p.ry; pg.add(crown);
  });

  // linking colonnade / low lobby around the central courtyard
  for (const s of [-1, 1]) {
    addBox(g, 8, 10, 62, glass, s * 14, 5.1, -10);
    addBox(g, 9.5, 0.7, 64, white, s * 14, 10.5, -10);
    addBox(g, 9.6, 0.2, 64, ledWarm, s * 14, 10.1, -10);
  }
  // trees
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2; const rr = 112 + (i % 3) * 12;
    addTree(g, Math.cos(a) * rr, 0.2, Math.sin(a) * rr * 0.75 + 10, 9 + (i % 4), i % 3 === 0 ? '#be7a4b' : '#3f674a', i % 4 === 0 ? 1 : 0);
  }

  // Formal south approach: a paved processional walk, paired reflecting
  // pools, benches, lit bollards and tree rows. All reuse materials already
  // present in this landmark, so no new draw-call batches are introduced.
  addBox(g, 7.2, 0.06, 34, poolStone, 0, 0.34, 78);
  for (const z of [63, 93]) addBox(g, 34, 0.05, 0.8, poolStone, 0, 0.33, z);
  for (const s of [-1, 1]) {
    const bx = s * 22;
    addBox(g, 8.4, 0.3, 22, poolStone, bx, 0.46, 78);
    addBox(g, 7.6, 0.04, 21.2, poolWater, bx, 0.63, 78);
    for (const jz of [72, 78, 84]) {
      const h = 1.1 + ((jz / 6) % 3) * 0.35;
      addCylinder(g, 0.07, 0.13, h, 6, ledCool, bx, 0.65 + h / 2, jz);
    }
    for (let z = 64; z <= 94; z += 5.5) {
      addCylinder(g, 0.08, 0.12, 1.2, 6, white, s * 4.9, 0.91, z);
      addSphere(g, 0.16, ledCool, s * 4.9, 1.6, z, 8, 6);
    }
    for (const [tx, tz] of [[14.2, 68], [14.2, 82], [14.2, 94], [34, 72], [34, 88]] as const) {
      addTree(g, s * tx, 0.2, tz, 8.2 + (tz % 7) * 0.35, tz === 94 ? '#be7a4b' : '#3f674a', tx > 20 ? 0 : 1);
    }
    for (const bz of [69, 85]) {
      const yaw = s < 0 ? Math.PI / 2 : -Math.PI / 2;
      addBox(g, 2.3, 0.16, 0.58, stone, s * 8.6, 0.98, bz, { y: yaw });
      addBox(g, 2.3, 0.52, 0.1, stone, s * 8.6 - Math.sin(yaw) * 0.31, 1.28, bz - Math.cos(yaw) * 0.31, { y: yaw });
      for (const d of [-1, 1]) addBox(g, 0.26, 0.36, 0.52, stone, s * 8.6 + Math.cos(yaw) * d * 0.82, 0.82, bz - Math.sin(yaw) * d * 0.82, { y: yaw });
    }
  }
  void ledCool; void shell;
  return { group: g };
}

// ===========================================================================
// 南京奥体中心
// ===========================================================================
export function buildOlympicCenter(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.7197, 32.01064);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'nanjing-olympic-center'; g.position.set(x, ground, z);
  const white = standard('#e6e9ea', { roughness: 0.36, metalness: 0.4 });
  const silver = standard('#b9c2c7', { roughness: 0.35, metalness: 0.55 });
  const roofMat = standard('#eef1f2', { roughness: 0.4, metalness: 0.35 });
  const redMat = glowMat('#c2392c', '#ff4a36', 0.9, 0.03, { roughness: 0.4, metalness: 0.25 });
  const green = standard('#3f7a4c', { roughness: 0.95 });
  const track = standard('#b04d3a', { roughness: 0.9 });
  const stone = standard('#bdb7ab', { roughness: 0.93 });
  const ledWarm = glowMat('#ffe5bd', '#ffc77f', 2.6, 0.14);

  // Plaza with oval circulation
  addBox(g, 420, 0.3, 330, stone, 0, 0.16, 0);
  const plazaRing = new THREE.Mesh(new THREE.TorusGeometry(152, 9, 8, 96), standard('#989286', { roughness: 0.9 })); plazaRing.rotation.x = Math.PI / 2; plazaRing.scale.set(1.15, 0.9, 1); plazaRing.position.y = 0.35; g.add(plazaRing);

  // Main stadium bowl (elliptical)
  const stadium = new THREE.Group(); stadium.position.set(-20, 0, -6); g.add(stadium);
  const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.05, 27, 80, 1, true), new THREE.MeshStandardMaterial({ color: '#c4ccd1', roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }));
  bowlOuter.scale.set(112, 1, 96); bowlOuter.position.y = 13.5; stadium.add(bowlOuter);
  // seating bowl interior (dark)
  const innerBowl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 22, 80, 1, true), new THREE.MeshStandardMaterial({ color: '#454f56', roughness: 0.8, side: THREE.BackSide })); innerBowl.scale.set(100, 1, 84); innerBowl.position.y = 12; stadium.add(innerBowl);
  // pitch and track
  const pitch = new THREE.Mesh(new THREE.CircleGeometry(1, 64), green); pitch.rotation.x = -Math.PI / 2; pitch.scale.set(68, 52, 1); pitch.position.y = 0.65; stadium.add(pitch);
  const trackRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 72), track); trackRing.rotation.x = -Math.PI / 2; trackRing.scale.set(86, 70, 1); trackRing.position.y = 0.85; stadium.add(trackRing);
  // roof ring canopy
  const roofRing = new THREE.Mesh(new THREE.RingGeometry(0.64, 1, 96), new THREE.MeshStandardMaterial({ color: '#eef1f3', roughness: 0.38, metalness: 0.3, side: THREE.DoubleSide })); roofRing.rotation.x = -Math.PI / 2; roofRing.scale.set(116, 100, 1); roofRing.position.y = 28.5; stadium.add(roofRing);
  // roof ribs radial
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const rib = addBox(stadium, 0.45, 0.45, 34, silver, Math.cos(a) * 77, 28.8, Math.sin(a) * 68);
    rib.rotation.y = -a + Math.PI / 2; rib.rotation.x = 0;
  }
  // glowing roof edge
  const eave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.004, 6, 96), ledWarm); eave.rotation.x = Math.PI / 2; eave.scale.set(116, 100, 1); eave.position.y = 28.4; stadium.add(eave);
  void eave;
  // two inclined red arches
  for (const s of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24; const ang = Math.PI * t;
      pts.push(new THREE.Vector3(s * (60 + 28 * Math.sin(ang)), 2 + 92 * Math.sin(ang), -108 * Math.cos(ang)));
    }
    const archCurve = new THREE.CatmullRomCurve3(pts);
    const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 48, 2.9, 10, false), redMat); arch.castShadow = true; stadium.add(arch);
    const arch2 = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 48, 0.8, 6, false), white);
    arch2.position.y = 4.2; arch2.position.x = s * 6.5; stadium.add(arch2);
    // hangers
    for (let i = 0; i <= 20; i++) {
      const t = 0.12 + (i / 20) * 0.76; const p = archCurve.getPoint(t);
      const dir = new THREE.Vector3(0, 1, 0); const len = Math.max(2, p.y - 28.8); if (len < 3) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 5), white);
      m.position.set(p.x - s * 5.5, 28.8 + len / 2, p.z); m.rotation.z = s * 0.06; stadium.add(m);
    }
  }
  // V-shaped support legs under the arches' ends
  for (const s of [-1, 1]) for (const sz of [-1, 1]) {
    addCylinder(stadium, 2.1, 2.6, 34, 12, white, s * 64 + s * 18, 14, sz * 106, { z: -s * 0.35, x: sz * 0.18 });
  }

  // Indoor arena (体育馆) north-east
  const arena = new THREE.Group(); arena.position.set(142, 0, -121); g.add(arena);
  const arenaBase = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 20, 48), silver); arenaBase.scale.set(48, 1, 42); arenaBase.position.y = 10; arena.add(arenaBase);
  const arenaRoof = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), roofMat); arenaRoof.scale.set(52, 22, 46); arenaRoof.position.y = 20; arena.add(arenaRoof);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const rib = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 24, Math.PI), white); rib.scale.set(52, 22, 46); rib.rotation.y = a; rib.position.y = 20; arena.add(rib); }

  // Aquatics centre (游泳馆) north-west
  const aqua = new THREE.Group(); aqua.position.set(-158, 0, -126); g.add(aqua);
  const aquaBase = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.05, 14, 40), silver); aquaBase.scale.set(54, 1, 34); aquaBase.position.y = 7; aqua.add(aquaBase);
  const aquaRoof = createArcCanopy(112, 50, 14, '#e9edef', { roughness: 0.36, metalness: 0.4, xSeg: 20, zSeg: 16 }); aquaRoof.position.y = 13; aqua.add(aquaRoof);
  const aquaLed = new THREE.Mesh(new THREE.TorusGeometry(1, 0.01, 6, 40), ledWarm); aquaLed.rotation.x = Math.PI / 2; aquaLed.scale.set(54, 34, 1); aquaLed.position.y = 13.4; aqua.add(aquaLed);

  // Tennis centre
  const tennis = new THREE.Group(); tennis.position.set(150, 0, 122); g.add(tennis);
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 10, 28, 1, true), new THREE.MeshStandardMaterial({ color: '#cfd5d8', roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide })); r.scale.set(24, 1, 24); r.position.set(i * 46 - 46, 5, 0); tennis.add(r);
    const d = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), roofMat); d.scale.set(26, 10, 26); d.position.set(i * 46 - 46, 10, 0); tennis.add(d);
  }
  // trees & lamps around plaza
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2; const rr = 168 + (i % 3) * 10;
    const tx = Math.cos(a) * rr * 1.1, tz = Math.sin(a) * rr * 0.84;
    addTree(g, tx, 0.2, tz, 9 + (i % 4), i % 3 === 0 ? '#bd7a4b' : '#3f674a', i % 4 === 0 ? 1 : 0);
  }
  void white;
  return { group: g };
}

// ===========================================================================
// 阅江楼
// ===========================================================================
export function buildYuejiangLou(ctx: BuildContext): LandmarkBuildResult {
  const terrain = ctx.terrain;
  const [x, z] = ll(118.741324, 32.096168);
  const ground = terrain.heightAt(x, z);
  const g = new THREE.Group(); g.name = 'yuejiang-lou'; g.position.set(x, ground, z);
  const stone = standard('#cbc4b6', { roughness: 0.9 });
  const stoneDark = standard('#a9a295', { roughness: 0.92 });
  const red = standard('#a73b2c', { roughness: 0.82 });
  const tile = standard('#4a4d4c', { roughness: 0.75 });
  const white = standard('#d9d3c8', { roughness: 0.86 });

  // 城台 (stone bastion platform) with balustrades and front stairs
  addBox(g, 46, 7.2, 34, stone, 0, 3.6, 0);
  addBox(g, 48, 0.8, 36, stoneDark, 0, 7.4, 0);
  for (const s of [-1, 1]) {
    for (let i = -3; i <= 3; i++) addBox(g, 0.5, 1.1, 0.5, white, s * 18 + 0, 8.4, i * 4.6);
    addBox(g, 0.45, 0.45, 32, white, s * 18, 9.0, 0);
    addBox(g, 32, 0.45, 0.45, white, s * 18, 9.0, 15.5);
  }
  for (let i = 0; i < 7; i++) addBox(g, 16 - i * 0.6, 0.62, 2.0 + i * 0.6, white, 0, 0.3 + (6 - i) * 0.62, 17 + i * 1.0);
  // stone path leading to the stairs
  addBox(g, 12, 0.3, 34, stoneDark, 0, 0.15, 48);

  // Three stacked storeys with double-eave yellow roofs
  const tierY = 8.3;
  const t1 = buildHall({ width: 31, depth: 19, wallHeight: 7.6, platformHeight: 1.2, wallColor: '#a63a2b', columnColor: '#8d2e22', roofColor: '#c69a34', roofHeight: 6.8, overhang: 2.6, doubleEave: true, columns: 10, lift: 2.1, friezeColor: '#6b2b1f', doorColor: '#482018', windowColor: '#3e1d16', roofRoughness: 0.38, roofMetalness: 0.32, baseColor: '#c8c0b2' });
  t1.position.set(0, tierY, 0); g.add(t1);
  const t1Top = tierY + 1.2 + 7.6 + 6.8 * 0.9;
  // t2 base around tier top
  const t2 = buildHall({ width: 22, depth: 13.5, wallHeight: 5.4, platformHeight: 0.1, wallColor: '#a63a2b', columnColor: '#8d2e22', roofColor: '#c69a34', roofHeight: 5.0, overhang: 2.3, doubleEave: true, columns: 8, lift: 1.9, friezeColor: '#6b2b1f', doorColor: '#482018', windowColor: '#3e1d16', roofRoughness: 0.38, roofMetalness: 0.32, baseColor: '#c8c0b2' });
  t2.position.set(0, 8.3 + 1.2 + 7.6 + 2.8, 0); g.add(t2);
  const t2Y = t2.position.y; const t2Top = t2Y + 5.4 + 5.0 * 0.9;
  const t3 = buildHall({ width: 13, depth: 8.5, wallHeight: 4.4, platformHeight: 0.1, wallColor: '#a63a2b', columnColor: '#8d2e22', roofColor: '#c69a34', roofHeight: 7.0, overhang: 2.0, doubleEave: false, pyramid: true, columns: 6, lift: 2.2, friezeColor: '#6b2b1f', doorColor: '#482018', windowColor: '#3e1d16', roofRoughness: 0.38, roofMetalness: 0.32, baseColor: '#c8c0b2' });
  t3.position.set(0, t2Y + 5.4 + 2.2, 0); g.add(t3);
  // add plaque to top storey front
  addSign(t3, '閱江樓', 1.1, 0, 0.1 + 4.4 * 0.78, 4.55, { fontSize: 108, color: '#f5dea6', background: '#54251a', border: '#d3b063', padding: 26, letterSpacing: 0.12 });
  // red side walls / gallery wing
  for (const s of [-1, 1]) {
    addBox(g, 1.2, 5.2, 28, red, s * 20, tierY + 2.6, 0);
    addBox(g, 1.8, 0.5, 29, tile, s * 20, tierY + 5.35, 0);
  }
  // Fan-shaped bronze incense burner in front & lanterns
  addCylinder(g, 1.4, 1.8, 2.4, 12, standard('#6b5638', { roughness: 0.5, metalness: 0.45 }), 0, 1.2, 23);
  addSphere(g, 1.7, standard('#6b5638', { roughness: 0.5, metalness: 0.45 }), 0, 3.9, 23, 12, 8, [1.2, 0.9, 1.2]);
  const lampPts: [number, number, number][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const lz = 26 + i * 8;
    addCylinder(g, 0.1, 0.14, 4.2, 6, standard('#45423c', { roughness: 0.6, metalness: 0.3 }), s * 9, 2.1, lz);
    lampPts.push([s * 9, 4.5, lz]);
  }
  makeInstancedSpheres(g, lampPts, 0.26, glowMat('#ffe4b9', '#ffc77f', 3.0, 0.18));

  // trees around the hilltop
  const rng = (() => { let s = 24681357; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const cols = ['#355e44', '#3c6549', '#456f50', '#4d7854'];
  for (let i = 0; i < 75; i++) {
    const a = rng() * Math.PI * 2, rad = 36 + rng() * 75;
    const lx = Math.cos(a) * rad, lz = Math.sin(a) * rad;
    if (Math.abs(lx) < 22 && lz > -25 && lz < 30) continue;
    const wy = terrain.heightAt(x + lx, z + lz) - ground;
    addTree(g, lx, wy - 0.25, lz, 9 + rng() * 9, cols[Math.floor(rng() * cols.length)], rng() < 0.4 ? 1 : 0);
  }
  return { group: g };
}
