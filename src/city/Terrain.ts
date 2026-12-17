import * as THREE from 'three';
import type { TerrainRaw } from '../types';

export class Terrain {
  readonly raw: TerrainRaw;
  readonly mesh: THREE.Mesh;
  private readonly cols: number;
  private readonly rows: number;

  constructor(buffer: ArrayBuffer) {
    const dv = new DataView(buffer);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== 'NJT1') throw new Error('Invalid terrain.bin');
    const cols = dv.getUint32(8, true), rows = dv.getUint32(12, true);
    const minX = dv.getFloat32(16, true), maxX = dv.getFloat32(20, true);
    const minZ = dv.getFloat32(24, true), maxZ = dv.getFloat32(28, true);
    const baseElevation = dv.getFloat32(32, true);
    const heights = new Float32Array(buffer, 36, cols * rows);
    this.cols = cols; this.rows = rows;
    this.raw = { cols, rows, minX, maxX, minZ, maxZ, baseElevation, heights };
    this.mesh = this.buildMesh();
  }

  heightAt(x: number, z: number): number {
    const { cols, rows, minX, maxX, minZ, maxZ, heights } = this.raw;
    const fx = ((x - minX) / (maxX - minX)) * (cols - 1);
    const fy = ((z - minZ) / (maxZ - minZ)) * (rows - 1);
    if (fx < 0 || fy < 0 || fx > cols - 1 || fy > rows - 1) return 0;
    const ix = Math.min(cols - 2, Math.floor(fx));
    const iy = Math.min(rows - 2, Math.floor(fy));
    const tx = fx - ix, ty = fy - iy;
    const i = iy * cols + ix;
    const a = heights[i], b = heights[i + 1], c = heights[i + cols], d = heights[i + cols + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  private buildMesh(): THREE.Mesh {
    const { cols, rows, minX, maxX, minZ, maxZ, heights } = this.raw;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const indices = new Uint32Array((cols - 1) * (rows - 1) * 6);
    const width = maxX - minX, depth = maxZ - minZ;

    const cUrban = new THREE.Color('#6e7068');
    const cLowGreen = new THREE.Color('#5a6f57');
    const cForest1 = new THREE.Color('#486449');
    const cForest2 = new THREE.Color('#34533f');
    const cForest3 = new THREE.Color('#3d5745');
    const cHigh = new THREE.Color('#556654');
    const tmp = new THREE.Color();
    const hash = (x: number, z: number) => {
      const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const n2 = (x: number, z: number) => {
      const xi = Math.floor(x), zi = Math.floor(z);
      const xf = x - xi, zf = z - zi;
      const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
      const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
      return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
    };

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = minX + (c / (cols - 1)) * width;
        const z = minZ + (r / (rows - 1)) * depth;
        const h = heights[i];
        positions[i * 3] = x; positions[i * 3 + 1] = h; positions[i * 3 + 2] = z;

        // Local slope for shading variation.
        const hL = heights[r * cols + Math.max(0, c - 1)];
        const hR = heights[r * cols + Math.min(cols - 1, c + 1)];
        const hU = heights[Math.max(0, r - 1) * cols + c];
        const hD = heights[Math.min(rows - 1, r + 1) * cols + c];
        const slope = Math.min(1, Math.hypot(hR - hL, hD - hU) / 28);
        const noise = n2(x * 0.0018 + 3.1, z * 0.0018 + 7.7) * 0.6 + n2(x * 0.008, z * 0.008) * 0.4;

        if (h < 0.6) tmp.copy(cUrban);
        else if (h < 9) tmp.copy(cUrban).lerp(cLowGreen, THREE.MathUtils.smoothstep(h, 0.6, 9));
        else if (h < 55) tmp.copy(cLowGreen).lerp(cForest1, THREE.MathUtils.smoothstep(h, 9, 55));
        else if (h < 160) tmp.copy(cForest1).lerp(cForest2, THREE.MathUtils.smoothstep(h, 55, 160));
        else if (h < 300) tmp.copy(cForest2).lerp(cForest3, THREE.MathUtils.smoothstep(h, 160, 300));
        else tmp.copy(cForest3).lerp(cHigh, THREE.MathUtils.smoothstep(h, 300, 430));
        // Subtle patchwork + slope shading.
        const shade = 0.9 + noise * 0.2 - slope * 0.1;
        tmp.multiplyScalar(shade);
        colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
      }
    }

    let p = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        indices[p++] = a; indices[p++] = d; indices[p++] = b;
        indices[p++] = b; indices[p++] = d; indices[p++] = e;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.98, metalness: 0, envMapIntensity: 0.2 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}
