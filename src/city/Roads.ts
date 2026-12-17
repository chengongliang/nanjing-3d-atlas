import * as THREE from 'three';
import { U } from '../core/uniforms';
import type { RoadData } from '../types';
import type { Terrain } from './Terrain';

export interface RoadPath { c: number; bridge: boolean; xz: [number, number][]; length: number; }

/**
 * Insert intermediate points only where long OSM segments would otherwise sag
 * through the terrain. This fixes buried road ribbons without multiplying
 * triangles across the thousands of segments that are already sampled finely.
 */
function densifyAdaptive(pts: [number, number][], yAt: (x: number, z: number) => number): [number, number][] {
  const out: [number, number][] = [pts[0]];
  const addSegment = (a: [number, number], b: [number, number], depth: number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (depth > 0 && len > 34) {
      const ya = yAt(a[0], a[1]), yb = yAt(b[0], b[1]);
      let err = 0;
      for (const t of [0.25, 0.5, 0.75]) {
        const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        err = Math.max(err, Math.abs(yAt(x, z) - (ya + (yb - ya) * t)));
      }
      if (err > 0.16) {
        const m: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        addSegment(a, m, depth - 1);
        addSegment(m, b, depth - 1);
        return;
      }
    }
    out.push(b);
  };
  for (let i = 1; i < pts.length; i++) addSegment(pts[i - 1], pts[i], 5);
  return out;
}

const LANES: Record<number, number> = { 0: 6, 1: 6, 2: 4, 3: 4, 4: 2, 5: 2, 6: 1, 7: 4 };

/** Asphalt shader: lane markings, edge lines, grain and night-time lamp pools. */
function createRoadMaterial(width: number, lanes: number, cls: number): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  const uniforms = { uWidth: { value: width }, uLanes: { value: lanes }, uClass: { value: cls } };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = U.night;
    shader.uniforms.uDusk = U.dusk;
    shader.uniforms.uTime = U.time;
    shader.uniforms.uWet = U.wet;
    shader.uniforms.uWidth = uniforms.uWidth;
    shader.uniforms.uLanes = uniforms.uLanes;
    shader.uniforms.uClass = uniforms.uClass;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
attribute vec2 aUv;
varying vec2 vRoadUv;
varying vec3 vWPos;
varying float vFogDepthRoad;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
vRoadUv = aUv;
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
varying vec2 vRoadUv;
varying vec3 vWPos;
uniform float uNight;
uniform float uDusk;
uniform float uTime;
uniform float uWet;
uniform float uWidth;
uniform float uLanes;
uniform float uClass;
float njRoadHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  float u = clamp(vRoadUv.x, 0.0, 1.0);
  float v = vRoadUv.y;
  float width = uWidth;
  float lanes = max(uLanes, 1.0);
  float xm = (u - 0.5) * width;
  float absX = abs(xm);
  float grain = njRoadHash(floor(vWPos.xz * 0.8)) * 0.28 + njRoadHash(floor(vWPos.xz * 0.12)) * 0.22;
  vec3 asphalt = vec3(0.060, 0.064, 0.075) * (0.82 + grain * 0.55);
  asphalt *= mix(1.0, 0.72, clamp(uWet, 0.0, 1.0));
  // subtle wheel-track darkening
  asphalt *= 0.92 + 0.08 * smoothstep(0.15, 0.5, abs(fract(u * lanes) - 0.5) * 2.0);

  float multi = step(1.5, lanes);
  float edgeLine = smoothstep(0.34, 0.2, abs(absX - (width * 0.5 - 0.55))) * step(3.0, width);
  float q = u * lanes;
  float k = floor(q + 0.5);
  float laneW = width / lanes;
  float distM = abs(q - k) * laneW;
  float isCenter = step(abs(k - lanes * 0.5), 0.01);
  float dash = step(0.4, fract(v / 9.5 + 0.25));
  float divider = smoothstep(0.17, 0.07, distM) * (1.0 - isCenter) * dash * multi;
  // a thin solid edge beside the dashed lane divider for visual richness
  float centreLine = smoothstep(0.25, 0.14, abs(absX - 0.16)) * isCenter * multi;
  vec3 white = vec3(0.78, 0.79, 0.77);
  vec3 yellow = vec3(0.90, 0.66, 0.18);

  diffuseColor.rgb = asphalt;
  diffuseColor.rgb = mix(diffuseColor.rgb, white, clamp(edgeLine * 0.86 + divider * 0.76, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, yellow, centreLine * 0.92);

  float nightLamp = smoothstep(0.5, 0.34, abs(fract(v / 28.0 + 0.18) - 0.5));
  float edgeSide = 1.0 - smoothstep(0.0, 0.2, min(u, 1.0 - u));
  float lampGlow = nightLamp * mix(edgeSide * 0.7, 1.0, 0.3);
  gRoadLine = clamp(edgeLine + divider + centreLine, 0.0, 1.0);
  gRoadLight = vec3(1.0, 0.65, 0.34) * uNight * (lampGlow * 0.55 + 0.035) + vec3(0.72, 0.78, 0.9) * uDusk * 0.06;
  gRoadLight *= 1.0 + clamp(uWet, 0.0, 1.0) * 0.3;
  gRoadWet = uWet;
}`)
      .replace('void main() {', /* glsl */ `float gRoadLine = 0.0; float gRoadWet = 0.0; vec3 gRoadLight = vec3(0.0);
void main() {`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.56, gRoadWet * 0.75);
roughnessFactor = mix(roughnessFactor, 0.55, gRoadLine * 0.3);`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
totalEmissiveRadiance += gRoadLight;`);
  };
  mat.customProgramCacheKey = () => `nj-road-${cls}`;
  return mat;
}

class RibbonBuilder {
  pos: number[] = []; uv: number[] = []; idx: number[] = [];
  add(points: [number, number][], halfWidth: number, yAt: (x: number, z: number) => number, uScale = 1) {
    const n = points.length;
    if (n < 2) return;
    const base = this.pos.length / 3;
    const leftPts: [number, number][] = [];
    const rightPts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const p = points[i];
      let nx = 0, nz = 0;
      if (i > 0) {
        const dx = p[0] - points[i - 1][0], dz = p[1] - points[i - 1][1];
        const len = Math.hypot(dx, dz) || 1;
        nx += -dz / len; nz += dx / len;
      }
      if (i < n - 1) {
        const dx = points[i + 1][0] - p[0], dz = points[i + 1][1] - p[1];
        const len = Math.hypot(dx, dz) || 1;
        nx += -dz / len; nz += dx / len;
      }
      let nl = Math.hypot(nx, nz) || 1;
      nx /= nl; nz /= nl;
      // miter scale, limited to avoid huge spikes at sharp turns / tile seams
      let miter = 1;
      if (i > 0 && i < n - 1) {
        const dx = p[0] - points[i - 1][0], dz = p[1] - points[i - 1][1];
        const len = Math.hypot(dx, dz) || 1;
        const inNx = -dz / len, inNz = dx / len;
        const dot = Math.max(0.4, nx * inNx + nz * inNz);
        miter = Math.min(2.0, 1 / dot);
      }
      const ox = nx * halfWidth * miter, oz = nz * halfWidth * miter;
      leftPts.push([p[0] + ox, p[1] + oz]);
      rightPts.push([p[0] - ox, p[1] - oz]);
    }
    let v = 0;
    for (let i = 0; i < n; i++) {
      const p = points[i];
      if (i > 0) v += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]);
      const [lx, lz] = leftPts[i], [rx, rz] = rightPts[i];
      this.pos.push(lx, yAt(lx, lz), lz, rx, yAt(rx, rz), rz);
      this.uv.push(0, v, uScale, v);
    }
    for (let i = 0; i < n - 1; i++) {
      const l0 = base + i * 2, r0 = l0 + 1, l1 = l0 + 2, r1 = l0 + 3;
      this.idx.push(l0, r1, r0, l0, l1, r1);
    }
  }
}

export interface RoadLayerResult {
  group: THREE.Group;
  paths: RoadPath[];
  /** named anchors for traffic / effects */
  majorPaths: RoadPath[];
}

export function buildRoadLayer(data: RoadData, terrain: Terrain): RoadLayerResult {
  const group = new THREE.Group();
  group.name = 'roads';
  const labels = data.classes;
  const widths = data.widths;
  const builders = new Map<number, RibbonBuilder>();
  const sidewalkBuilder = new RibbonBuilder();
  const paths: RoadPath[] = [];
  const majorPaths: RoadPath[] = [];
  const pillarData: { x: number; z: number; y: number; h: number; w: number; rot: number }[] = [];

  const getBuilder = (c: number) => {
    let b = builders.get(c);
    if (!b) { b = new RibbonBuilder(); builders.set(c, b); }
    return b;
  };

  for (const [c, bridgeFlag, flat] of data.items) {
    const isDrivable = c <= 7;
    const isRail = c === 10;
    const isPath = c === 8 || c === 9;
    const bridge = bridgeFlag === 1;
    const pts: [number, number][] = [];
    for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
    if (pts.length < 2) continue;
    let length = 0;
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (length < 0.5) continue;
    const width = widths[c] ?? 6;
    const half = width / 2;

    if (isDrivable) {
      const yOffset = 0.26 + (7 - c) * 0.012;
      let bridgeY = 0;
      if (bridge) {
        let midX = 0, midZ = 0;
        for (const p of pts) { midX += p[0]; midZ += p[1]; }
        midX /= pts.length; midZ /= pts.length;
        bridgeY = Math.max(7.6, terrain.heightAt(midX, midZ) + 5.5) + (2 - c) * 0.02;
      }
      const yAt = bridge ? () => bridgeY : (x: number, z: number) => terrain.heightAt(x, z) + yOffset;
      const meshPts = bridge ? pts : densifyAdaptive(pts, yAt);
      getBuilder(c).add(meshPts, half, yAt, 1);
      paths.push({ c, bridge, xz: pts, length });
      if (c <= 4) majorPaths.push({ c, bridge, xz: pts, length });
      if (!bridge && c >= 1 && c <= 5) {
        const swY = (x: number, z: number) => terrain.heightAt(x, z) + 0.1 + (7 - c) * 0.008;
        sidewalkBuilder.add(meshPts, half + 2.4, swY, 1);
      }
      if (bridge && c <= 6) {
        // Support pillars every ~46 m for elevated sections.
        let sincePillar = 0;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
          let traveled = 0;
          while (traveled + (46 - sincePillar) <= segLen) {
            traveled += 46 - sincePillar;
            const t = traveled / segLen;
            const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
            const ground = Math.max(0, terrain.heightAt(x, z));
            const h = bridgeY - ground - 0.3;
            if (h > 1.2) pillarData.push({ x, z, y: ground + h / 2, h, w: Math.max(2.4, width * 0.46), rot: -Math.atan2(b[1] - a[1], b[0] - a[0]) });
            sincePillar = 0;
          }
          sincePillar += segLen - traveled;
          if (sincePillar >= 46) sincePillar = sincePillar % 46;
        }
      }
    } else if (isPath || isRail) {
      const yOff = isRail ? 0.24 : 0.5;
      let bridgeY = 0;
      if (bridge) {
        let midX = 0, midZ = 0; for (const p of pts) { midX += p[0]; midZ += p[1]; } midX /= pts.length; midZ /= pts.length;
        bridgeY = isRail ? 9.5 : Math.max(4.2, terrain.heightAt(midX, midZ) + 2.5);
      }
      const yAt = bridge ? () => bridgeY : (x: number, z: number) => terrain.heightAt(x, z) + yOff;
      const meshPts = bridge ? pts : densifyAdaptive(pts, yAt);
      getBuilder(c).add(meshPts, half, yAt, 1);
      paths.push({ c, bridge, xz: pts, length });
    }
  }

  // Build meshes for each class using its own material.
  for (const [c, builder] of builders) {
    if (!builder.idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(builder.pos, 3));
    geo.setAttribute('aUv', new THREE.Float32BufferAttribute(builder.uv, 2));
    const normals = new Float32Array(builder.pos.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setIndex(builder.idx);
    geo.computeBoundingSphere();
    let mat: THREE.Material;
    if (c <= 7) {
      mat = createRoadMaterial(widths[c] ?? 6, LANES[c] ?? 2, c);
    } else if (c === 10) {
      mat = new THREE.MeshStandardMaterial({ color: '#3b3a3b', roughness: 0.72, metalness: 0.35 });
    } else {
      mat = new THREE.MeshStandardMaterial({ color: c === 8 ? '#b6a98f' : '#8f866f', roughness: 1, metalness: 0 });
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `road-${labels[c] ?? c}`;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    // Ground roads & rails are drawn; paths slightly above grass overlays.
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  // Sidewalks
  if (sidewalkBuilder.idx.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sidewalkBuilder.pos, 3));
    const normals = new Float32Array(sidewalkBuilder.pos.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setIndex(sidewalkBuilder.idx);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ color: '#9d978b', roughness: 0.96, metalness: 0 });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWet = U.wet;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', /* glsl */ `#include <common>
uniform float uWet;`)
        .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
diffuseColor.rgb *= mix(1.0, 0.68, clamp(uWet, 0.0, 1.0));`)
        .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.58, clamp(uWet, 0.0, 1.0) * 0.65);`);
    };
    mat.customProgramCacheKey = () => 'nj-sidewalk-wet';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'sidewalks';
    mesh.receiveShadow = true;
    mesh.renderOrder = 0;
    group.add(mesh);
  }

  // Bridge pillars (instanced boxes)
  if (pillarData.length) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({ color: '#9a978f', roughness: 0.9, metalness: 0.02 });
    const inst = new THREE.InstancedMesh(geo, mat, pillarData.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3();
    pillarData.forEach((p, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
      s.set(3.0, p.h, p.w);
      pos.set(p.x, p.y, p.z);
      m.compose(pos, q, s);
      inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.name = 'bridge-pillars';
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;
    group.add(inst);
  }

  return { group, paths, majorPaths };
}
