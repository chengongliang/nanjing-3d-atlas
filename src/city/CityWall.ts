import * as THREE from 'three';
import { U } from '../core/uniforms';
import type { WallData } from '../types';
import type { Terrain } from './Terrain';

export const WALL_HEIGHT = 11.5;
export const WALL_HALF_WIDTH = 4.6;

function wallLightMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: U.night },
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main(){
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      precision highp float; uniform float uNight;
      void main(){
        #include <logdepthbuf_fragment>
        vec3 day = vec3(0.32, 0.27, 0.20);
        vec3 lit = vec3(1.0, 0.68, 0.32) * 2.8;
        gl_FragColor = vec4(mix(day, lit, uNight), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export interface CityWallResult { group: THREE.Group; vertices: number; battlements: number; }

/**
 * Builds the 33.8 km Ming City Wall from the surveyed loop: a battered wall ribbon with a walkway,
 * glowing night-time crown strip and instanced battlements on both edges.
 */
export function buildCityWall(data: WallData, terrain: Terrain, height = WALL_HEIGHT, halfWidth = WALL_HALF_WIDTH): CityWallResult {
  const group = new THREE.Group();
  group.name = 'city-wall';
  const flat = data.loop;
  const n = flat.length / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) pts.push([flat[i * 2], flat[i * 2 + 1]]);
  // compute offsets (closed loop)
  const lefts: [number, number][] = [], rights: [number, number][] = [];
  const tops: number[] = [], grounds: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], pPrev = pts[(i - 1 + n) % n], pNext = pts[(i + 1) % n];
    const d1x = p[0] - pPrev[0], d1z = p[1] - pPrev[1]; const l1 = Math.hypot(d1x, d1z) || 1;
    const d2x = pNext[0] - p[0], d2z = pNext[1] - p[1]; const l2 = Math.hypot(d2x, d2z) || 1;
    const n1x = -d1z / l1, n1z = d1x / l1, n2x = -d2z / l2, n2z = d2x / l2;
    let nx = n1x + n2x, nz = n1z + n2z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const miter = Math.min(1.8, 1 / Math.max(0.55, nx * n1x + nz * n1z));
    const ox = nx * halfWidth * miter, oz = nz * halfWidth * miter;
    const left: [number, number] = [p[0] + ox, p[1] + oz];
    const right: [number, number] = [p[0] - ox, p[1] - oz];
    lefts.push(left); rights.push(right);
    const g = Math.max(terrain.heightAt(left[0], left[1]), terrain.heightAt(right[0], right[1]), terrain.heightAt(p[0], p[1]));
    grounds.push(g); tops.push(g + height);
  }
  const positions: number[] = []; const colors: number[] = []; const indices: number[] = [];
  const baseCol = new THREE.Color('#88816f');
  const topCol = new THREE.Color('#746f63');
  const hash = (i: number) => { const s = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < n; i++) {
    const g = grounds[i], t = tops[i];
    const lx = lefts[i][0], lz = lefts[i][1], rx = rights[i][0], rz = rights[i][1];
    const j1 = hash(i), j2 = hash(i + 40), j3 = hash(i + 90);
    const c = baseCol.clone().multiplyScalar(0.9 + j1 * 0.18);
    const ct = topCol.clone().multiplyScalar(0.9 + j3 * 0.2);
    // four vertices per station: left-bottom, left-top, right-top, right-bottom
    positions.push(lx, g, lz, lx, t, lz, rx, t, rz, rx, g, rz);
    colors.push(c.r, c.g, c.b, c.r * 1.06, c.g * 1.06, c.b * 1.06, ct.r, ct.g, ct.b, c.r, c.g, c.b);
    void j2;
  }
  for (let i = 0; i < n; i++) {
    const a = i * 4, b = ((i + 1) % n) * 4;
    // outer side (left face)
    indices.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
    // top walkway
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    // inner side
    indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.0, flatShading: true, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(geo, mat);
  wall.name = 'wall-ribbon';
  wall.castShadow = true; wall.receiveShadow = true;
  group.add(wall);

  // Glowing crown strips (both edges pull in slightly from the walkway edge)
  for (const side of [-1, 1]) {
    const sp: number[] = []; const si: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], l = lefts[i], r = rights[i];
      const edge = side < 0 ? l : r;
      const dx = edge[0] - p[0], dz = edge[1] - p[1];
      const len = Math.hypot(dx, dz) || 1;
      const fx = p[0] + dx * 0.78, fz = p[1] + dz * 0.78;
      const nx = dx / len * 0.38, nz = dz / len * 0.38;
      const y = tops[i] + 0.05;
      sp.push(fx - nx, y, fz - nz, fx + nx, y, fz + nz);
      if (i < n - 1) {
        const a = i * 2, b = (i + 1) * 2;
        si.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
    const closeA = (n - 1) * 2, closeB = 0;
    si.push(closeA, closeA + 1, closeB + 1, closeA, closeB + 1, closeB);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setIndex(si);
    const strip = new THREE.Mesh(sg, wallLightMaterial());
    strip.name = 'wall-crown-light';
    strip.renderOrder = 2;
    group.add(strip);
  }

  // Battlements (instanced merlons along both edges)
  const merlonGeo = new THREE.BoxGeometry(2.8, 1.9, 1.15);
  const merlonMat = new THREE.MeshStandardMaterial({ color: '#8a8270', roughness: 0.96 });
  const spacings: { x: number; y: number; z: number; rot: number }[] = [];
  const spacing = 5.4;
  let carry = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;
    const nx = -dz / len, nz = dx / len;
    let d = spacing - carry;
    if (d > len) { carry += len; continue; }
    while (d <= len) {
      const t = d / len;
      const x = a[0] + dx * t, z = a[1] + dz * t;
      const g = terrain.heightAt(x, z), top = Math.max(g + height, lerpTop(tops[i], tops[(i + 1) % n], t));
      for (const side of [-1, 1]) {
        const off = halfWidth - 0.62;
        spacings.push({ x: x + nx * side * off, y: top + 0.95, z: z + nz * side * off, rot: -Math.atan2(dz, dx) });
      }
      d += spacing; carry = 0;
    }
    carry = len - (d - spacing);
  }
  const inst = new THREE.InstancedMesh(merlonGeo, merlonMat, spacings.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spacings.forEach((v, idx) => {
    q.setFromAxisAngle(up, v.rot); pos.set(v.x, v.y, v.z);
    m.compose(pos, q, s); inst.setMatrixAt(idx, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.name = 'wall-battlements';
  inst.castShadow = false; inst.receiveShadow = true;
  inst.frustumCulled = false;
  group.add(inst);

  return { group, vertices: n, battlements: spacings.length };
}

function lerpTop(a: number, b: number, t: number) { return a + (b - a) * t; }
