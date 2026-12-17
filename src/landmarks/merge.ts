import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LandmarkManager } from './index';

interface Bucket { material: THREE.Material; geos: THREE.BufferGeometry[]; }

function canMergeMaterial(mat: THREE.Material): boolean {
  const m = mat as THREE.Material & { map?: unknown; alphaTest?: number; depthWrite?: boolean; opacity?: number; transparent?: boolean };
  if (m.transparent) return false;
  if ((m.opacity ?? 1) < 0.999) return false;
  if (m.map) return false;
  if ((m.alphaTest ?? 0) > 0) return false;
  if (m.depthWrite === false) return false;
  if ((mat as any).vertexColors) return false;
  return true;
}

function prepareGeometry(geo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.clone();
  g.applyMatrix4(matrix);
  let ng: THREE.BufferGeometry = g.index ? g.toNonIndexed() : g;
  if (ng !== g) g.dispose();
  for (const name of Object.keys(ng.attributes)) {
    if (name !== 'position' && name !== 'normal') ng.deleteAttribute(name);
  }
  if (!ng.attributes.normal) ng.computeVertexNormals();
  ng.morphAttributes = {};
  ng.clearGroups();
  return ng;
}

function mergeBucket(bucket: Bucket): THREE.BufferGeometry | null {
  if (!bucket.geos.length) return null;
  if (bucket.geos.length === 1) return bucket.geos[0];
  return mergeGeometries(bucket.geos, false);
}

/** Merge the thousands of little landmark meshes by material to keep draw calls sane. */
export function optimizeLandmarkGeometry(manager: LandmarkManager): { before: number; staticMerged: number; dynamicMerged: number; batches: number; failed: number } {
  const root = manager.group;
  root.updateMatrixWorld(true);
  const insideDynamic = (o: THREE.Object3D): boolean => {
    let p: THREE.Object3D | null = o;
    while (p && p !== root) { if (p.userData.dynamic) return true; p = p.parent; }
    return false;
  };
  const buckets = new Map<string, Bucket>();
  const sources: THREE.Mesh[] = [];
  let before = 0;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as any).isInstancedMesh) return;
    if (Array.isArray(mesh.material)) return;
    const mat = mesh.material as THREE.Material;
    if (!canMergeMaterial(mat)) return;
    if (mesh.renderOrder !== 0) return;
    if (mesh.userData.dynamic || insideDynamic(mesh)) return;
    before++;
    sources.push(mesh);
    let b = buckets.get(mat.uuid);
    if (!b) { b = { material: mat, geos: [] }; buckets.set(mat.uuid, b); }
    b.geos.push(prepareGeometry(mesh.geometry, mesh.matrixWorld));
  });

  const mergedGroup = new THREE.Group(); mergedGroup.name = 'landmarks-merged-static';
  const succeeded = new Set<THREE.Material>();
  let batches = 0, failed = 0;
  for (const b of buckets.values()) {
    let geo: THREE.BufferGeometry | null = null;
    try { geo = mergeBucket(b); } catch (e) { console.warn('[Nanjing3D] static merge failed', e); }
    if (!geo) { failed++; continue; }
    const mesh = new THREE.Mesh(geo, b.material);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
    mergedGroup.add(mesh);
    succeeded.add(b.material);
    batches++;
  }
  let staticRemoved = 0;
  for (const mesh of sources) {
    if (succeeded.has(mesh.material as THREE.Material)) { mesh.parent?.remove(mesh); staticRemoved++; }
  }
  root.add(mergedGroup);

  // Merge the animated sub-trees (boats, trains, ferris wheel) in their own local space.
  const dynamicRoots: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.userData.dynamic) dynamicRoots.push(o); });
  let dynamicMerged = 0;
  for (const dyn of dynamicRoots) {
    dyn.updateWorldMatrix(true, true);
    const inv = dyn.matrixWorld.clone().invert();
    const localBuckets = new Map<string, Bucket>();
    const localSources: THREE.Mesh[] = [];
    const collect = (o: THREE.Object3D) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(mesh as any).isInstancedMesh && !Array.isArray(mesh.material)) {
        const mat = mesh.material as THREE.Material;
        if (canMergeMaterial(mat) && mesh.renderOrder === 0) {
          localSources.push(mesh);
          let b = localBuckets.get(mat.uuid);
          if (!b) { b = { material: mat, geos: [] }; localBuckets.set(mat.uuid, b); }
          const rel = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
          b.geos.push(prepareGeometry(mesh.geometry, rel));
        }
      }
      for (const child of o.children) {
        if (child !== dyn && child.userData.dynamic) continue;
        collect(child);
      }
    };
    collect(dyn);
    const localSucceeded = new Set<THREE.Material>();
    const holder = new THREE.Group(); holder.name = `${dyn.name || 'dynamic'}-merged`;
    dyn.add(holder);
    for (const b of localBuckets.values()) {
      let geo: THREE.BufferGeometry | null = null;
      try { geo = mergeBucket(b); } catch (e) { console.warn('[Nanjing3D] dynamic merge failed', e); }
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, b.material);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      holder.add(mesh); localSucceeded.add(b.material);
    }
    for (const mesh of localSources) {
      if (localSucceeded.has(mesh.material as THREE.Material)) { mesh.parent?.remove(mesh); dynamicMerged++; }
    }
  }
  return { before, staticMerged: staticRemoved, dynamicMerged, batches, failed };
}
