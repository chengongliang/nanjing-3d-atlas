import * as THREE from 'three';
import { ll } from '../config';
import type { Terrain } from '../city/Terrain';
import { LANDMARKS } from './definitions';
import { updateNightGlows } from './kit';
import type { LandmarkDef, LandmarkBuildResult } from './types';

export interface LandmarkRuntime {
  def: LandmarkDef;
  index: number;
  group: THREE.Group;
  build: LandmarkBuildResult;
  /** label / anchor point above the landmark */
  labelPos: THREE.Vector3;
  /** ground anchor of the landmark */
  anchorPos: THREE.Vector3;
  /** world ray-pick sphere */
  pickCenter: THREE.Vector3;
  pickRadius: number;
  /** computed viewpoint */
  cameraPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  visible: boolean;
}

export interface LandmarkProgress { index: number; total: number; def: LandmarkDef; }

function deg(d: number) { return (d * Math.PI) / 180; }

export class LandmarkManager {
  readonly group = new THREE.Group();
  readonly runtimes: LandmarkRuntime[] = [];
  private updaters: ((time: number, dt: number, night: number) => void)[] = [];
  private terrain: Terrain;

  constructor(terrain: Terrain) {
    this.terrain = terrain;
    this.group.name = 'landmarks';
  }

  async buildAll(onProgress?: (p: LandmarkProgress) => void | Promise<void>, onError?: (def: LandmarkDef, err: unknown) => void) {
    for (let i = 0; i < LANDMARKS.length; i++) {
      const def = LANDMARKS[i];
      await onProgress?.({ index: i, total: LANDMARKS.length, def });
      // let the browser paint the loading progress between heavy builds
      await new Promise((r) => setTimeout(r, 0));
      try {
        const t0 = performance.now();
        const build = def.build({ terrain: this.terrain });
        build.group.name = `landmark:${def.id}`;
        build.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.frustumCulled = false; } });
        this.group.add(build.group);
        const rt = this.makeRuntime(def, i, build);
        this.runtimes.push(rt);
        if (build.update) {
          const fn = build.update;
          this.updaters.push((time, dt, night) => fn(time, dt, night));
        }
        const ms = performance.now() - t0;
        if (ms > 150) console.info(`[Nanjing3D] landmark ${def.id} built in ${ms.toFixed(0)}ms`);
      } catch (err) {
        console.error(`[Nanjing3D] failed to build landmark ${def.id}`, err);
        onError?.(def, err);
      }
    }
  }

  private makeRuntime(def: LandmarkDef, index: number, build: LandmarkBuildResult): LandmarkRuntime {
    const [ax, az] = ll(def.lon, def.lat);
    const ground = this.terrain.heightAt(ax, az);
    const anchorPos = new THREE.Vector3(ax, ground, az);
    const labelPos = new THREE.Vector3(ax, ground + def.labelHeight + (def.elevationOffset ?? 0), az);
    // view target
    let tx: number, tz: number;
    if (def.view.targetLonLat) { const [x, z] = ll(def.view.targetLonLat[0], def.view.targetLonLat[1]); tx = x; tz = z; }
    else { tx = ax + (def.view.targetOffset?.[0] ?? 0); tz = az + (def.view.targetOffset?.[1] ?? 0); }
    const ty = this.terrain.heightAt(tx, tz) + (def.view.targetY ?? 0);
    const targetPos = new THREE.Vector3(tx, ty, tz);
    const d = def.view.dist, azr = deg(def.view.az), elr = deg(def.view.el);
    const cameraPos = new THREE.Vector3(tx + Math.sin(azr) * d, ty + Math.tan(elr) * d, tz + Math.cos(azr) * d);
    const minY = this.terrain.heightAt(cameraPos.x, cameraPos.z) + 16;
    if (cameraPos.y < minY) cameraPos.y = minY;
    return {
      def, index, group: build.group, build, labelPos, anchorPos, targetPos, cameraPos,
      pickCenter: targetPos.clone(),
      pickRadius: def.pickRadius ?? Math.max(55, def.labelHeight * 0.85),
      visible: true,
    };
  }

  update(time: number, dt: number, night: number) {
    updateNightGlows(night);
    for (const u of this.updaters) u(time, dt, night);
  }

  setVisible(visible: boolean) { this.group.visible = visible; }

  setOneVisible(id: string, visible: boolean) {
    const rt = this.runtimes.find((r) => r.def.id === id);
    if (rt) { rt.group.visible = visible; rt.visible = visible; }
  }

  byId(id: string): LandmarkRuntime | undefined { return this.runtimes.find((r) => r.def.id === id); }

  /** Ray-pick against the simple world-space spheres of each landmark. */
  pick(raycaster: THREE.Raycaster): LandmarkRuntime | null {
    let best: LandmarkRuntime | null = null; let bestDist = Infinity;
    const ray = raycaster.ray;
    for (const rt of this.runtimes) {
      if (!rt.visible || !rt.group.visible) continue;
      const distToCenter = ray.distanceSqToPoint(rt.pickCenter);
      if (distToCenter > rt.pickRadius * rt.pickRadius) continue;
      // nearest sphere entry along the ray (approx): projection distance minus sphere chord
      const proj = new THREE.Vector3().subVectors(rt.pickCenter, ray.origin).dot(ray.direction);
      if (proj < 0) continue;
      const chord = Math.sqrt(Math.max(0, rt.pickRadius * rt.pickRadius - distToCenter));
      const entry = proj - chord;
      if (entry < bestDist) { bestDist = entry; best = rt; }
    }
    return best;
  }
}
