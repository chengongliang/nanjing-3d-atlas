import * as THREE from 'three';

/**
 * Uniform objects shared by reference across every custom material.
 * Updating `.value` here instantly updates all shaders that reference them.
 */
export const U = {
  time: { value: 0 },
  night: { value: 0 },
  dusk: { value: 0 },
  sunDir: { value: new THREE.Vector3(0.4, 0.7, 0.55).normalize() },
  moonDir: { value: new THREE.Vector3(-0.4, 0.6, -0.5).normalize() },
  sunColor: { value: new THREE.Color('#fff0d2') },
  skyColor: { value: new THREE.Color('#7fb0d8') },
  horizonColor: { value: new THREE.Color('#dfeaf0') },
  hazeColor: { value: new THREE.Color('#cadbe6') },
  hazeDensity: { value: 0.000048 },
  wet: { value: 0 },
  exposure: { value: 1.0 },
};
export type SharedUniforms = typeof U;
