import * as THREE from 'three';

/**
 * Lightweight screen-covering rain: one LineSegments draw call. Drops live in
 * a volume that automatically adapts to the camera-target distance, so the
 * same particle budget reads well both at street level and in a city view.
 */
export interface RainSystem {
  group: THREE.LineSegments;
  count: number;
  reset(target: THREE.Vector3, groundY: number): void;
  update(dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, groundY: number): void;
  setIntensity(v: number): void;
}

export function createRainSystem(count = 3200): RainSystem {
  const positions = new Float32Array(count * 6);
  const drops = new Float32Array(count * 4); // x, z, y, speed
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  const mat = new THREE.LineBasicMaterial({
    color: '#bfd2e2', transparent: true, opacity: 0,
    depthWrite: false, fog: false, blending: THREE.NormalBlending,
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name = 'rain';
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  let radius = 180;
  let height = 90;
  let volumeCenter: THREE.Vector3 | null = null;

  const spawn = (i: number, target: THREE.Vector3, groundY: number, anywhere: boolean) => {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    drops[i * 4] = target.x + Math.cos(a) * r;
    drops[i * 4 + 1] = target.z + Math.sin(a) * r;
    drops[i * 4 + 2] = groundY + 1 + (anywhere ? Math.random() * height : height * (0.55 + Math.random() * 0.45));
    drops[i * 4 + 3] = 24 + Math.random() * 12;
  };

  const reset = (target: THREE.Vector3, groundY: number) => {
    radius = 180; height = 90;
    volumeCenter = target.clone();
    for (let i = 0; i < count; i++) spawn(i, target, groundY, true);
  };

  const update = (dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3, groundY: number) => {
    if (!mesh.visible) return;
    const dist = camera.position.distanceTo(target);
    radius = Math.min(560, Math.max(130, dist * 0.5));
    height = Math.min(260, Math.max(90, dist * 0.26));
    if (!volumeCenter || volumeCenter.distanceToSquared(target) > 80 * 80) {
      volumeCenter = target.clone();
    }
    const base = groundY + 0.6;
    const length = Math.min(14, Math.max(2.2, dist * 0.008));
    const windX = -0.28, windZ = 0.12;
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      const speed = drops[o + 3];
      drops[o] += windX * speed * dt;
      drops[o + 1] += windZ * speed * dt;
      drops[o + 2] -= speed * dt;
      const dx = drops[o] - target.x, dz = drops[o + 1] - target.z;
      if (drops[o + 2] < base || dx * dx + dz * dz > (radius * 1.05) * (radius * 1.05)) {
        spawn(i, target, groundY, false);
      }
      const x = drops[o], y = drops[o + 2], z = drops[o + 1];
      const p = i * 6;
      positions[p] = x; positions[p + 1] = y; positions[p + 2] = z;
      positions[p + 3] = x - windX * length; positions[p + 4] = y + length * 0.94; positions[p + 5] = z - windZ * length;
    }
    posAttr.needsUpdate = true;
  };

  const setIntensity = (v: number) => {
    mesh.visible = v > 0.01;
    mat.opacity = 0.3 * Math.max(0, Math.min(1, v));
  };

  return { group: mesh, count, reset, update, setIntensity };
}
