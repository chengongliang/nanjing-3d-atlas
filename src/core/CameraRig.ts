import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Terrain } from '../city/Terrain';
import { easeInOutCubic } from '../config';

export interface FlightOptions { duration?: number; onDone?: () => void; }

interface Flight {
  fromPos: THREE.Vector3; fromTarget: THREE.Vector3;
  toPos: THREE.Vector3; toTarget: THREE.Vector3;
  t: number; duration: number; onDone?: () => void;
}

/** OrbitControls plus smooth cinematic flights. */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private terrain: Terrain;
  private flight: Flight | null = null;
  private canvas: HTMLCanvasElement;
  reducedMotion = false;

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, terrain: Terrain, opts: { position: THREE.Vector3; target: THREE.Vector3 }) {
    this.camera = camera; this.canvas = canvas; this.terrain = terrain;
    camera.position.copy(opts.position);
    const controls = new OrbitControls(camera, canvas);
    controls.target.copy(opts.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.maxPolarAngle = Math.PI * 0.486;
    controls.minDistance = 28;
    controls.maxDistance = 38000;
    controls.zoomSpeed = 0.9;
    controls.rotateSpeed = 0.52;
    controls.panSpeed = 0.8;
    controls.screenSpacePanning = false;
    controls.update();
    this.controls = controls;
    const cancel = () => this.cancelFlight();
    canvas.addEventListener('pointerdown', cancel);
    canvas.addEventListener('wheel', cancel, { passive: true });
    canvas.addEventListener('touchstart', cancel, { passive: true });
  }

  get isFlying() { return !!this.flight; }

  flyTo(position: THREE.Vector3, target: THREE.Vector3, opts: FlightOptions = {}) {
    const duration = this.reducedMotion ? 1 : (opts.duration ?? 1700);
    const toPos = position.clone();
    const minY = this.terrain.heightAt(toPos.x, toPos.z) + 12;
    if (toPos.y < minY) toPos.y = minY;
    if (duration <= 1) {
      this.camera.position.copy(toPos);
      this.controls.target.copy(target);
      this.controls.update();
      opts.onDone?.();
      return;
    }
    this.flight = {
      fromPos: this.camera.position.clone(), fromTarget: this.controls.target.clone(),
      toPos, toTarget: target.clone(), t: 0, duration: duration / 1000, onDone: opts.onDone,
    };
    this.controls.enabled = false;
  }

  cancelFlight() {
    if (this.flight) { this.flight = null; this.controls.enabled = true; this.controls.update(); }
  }

  update(dt: number) {
    if (this.flight) {
      const f = this.flight;
      f.t += dt;
      const k = Math.min(1, f.t / f.duration);
      const e = easeInOutCubic(k);
      this.camera.position.lerpVectors(f.fromPos, f.toPos, e);
      // arc slightly upward on long flights and stay above terrain
      const arc = Math.sin(Math.PI * e) * Math.min(900, f.fromPos.distanceTo(f.toPos) * 0.08);
      this.camera.position.y += arc;
      const minY = this.terrain.heightAt(this.camera.position.x, this.camera.position.z) + 8;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
      this.camera.lookAt(this.controls.target);
      if (k >= 1) {
        this.camera.position.copy(f.toPos);
        this.controls.target.copy(f.toTarget);
        this.flight = null;
        this.controls.enabled = true;
        this.controls.update();
        f.onDone?.();
      }
      return;
    }
    this.controls.update();
    // never let the orbit camera sink beneath the terrain
    const minY = this.terrain.heightAt(this.camera.position.x, this.camera.position.z) + 5;
    if (this.camera.position.y < minY) {
      this.camera.position.y = minY;
      this.controls.update();
    }
  }

  /** Current horizontal camera heading in degrees (0 = looking north). */
  headingDeg(): number {
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    return (Math.atan2(dir.x, -dir.z) * 180 / Math.PI + 360) % 360;
  }
}
