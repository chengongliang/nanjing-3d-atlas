import * as THREE from 'three';
import { U } from './uniforms';
import { clamp, smoothstep } from '../config';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uSunColor;
uniform float uNight;
uniform float uDusk;
uniform float uTime;
uniform float uCloudiness;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise2(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; }
  return v;
}
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float hUp = max(h, 0.0);
  vec3 col = mix(uHorizon, uZenith, pow(hUp, 0.48));
  col = mix(col, uGround, smoothstep(0.0, -0.10, h));

  vec3 sd = normalize(uSunDir);
  vec3 md = normalize(uMoonDir);
  float sdot = max(dot(dir, sd), 0.0);
  float sunVisible = 1.0 - uNight * 0.9;

  // Warm glow around the sun, stronger near the horizon at dawn/dusk.
  float glow = pow(sdot, 160.0) * 1.25 + pow(sdot, 16.0) * 0.38 + pow(sdot, 3.5) * 0.12;
  col += uSunColor * glow * sunVisible * (1.0 + uDusk * 1.5);

  // Sun disc
  float disc = smoothstep(0.99935, 0.99972, sdot);
  col += uSunColor * disc * 7.0 * sunVisible;

  // Moon disc + halo
  float mdot = max(dot(dir, md), 0.0);
  float moonDisc = smoothstep(0.99952, 0.99978, mdot);
  float moonHalo = pow(mdot, 90.0) * 0.32 + pow(mdot, 12.0) * 0.05;
  col += vec3(0.78, 0.86, 1.0) * (moonDisc * 2.2 + moonHalo) * uNight;

  // Stars
  if (uNight > 0.02 && h > 0.0) {
    vec2 sp = dir.xz / (abs(dir.y) + 0.32) * 130.0;
    vec2 sid = floor(sp);
    float sh = hash21(sid);
    vec2 sf = fract(sp) - 0.5;
    float star = smoothstep(0.994, 1.0, sh) * smoothstep(0.32, 0.02, length(sf));
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.4 + sh * 63.0);
    col += vec3(0.82, 0.88, 1.0) * star * uNight * twinkle * smoothstep(0.02, 0.25, h);
  }

  // Clouds: soft layered fbm projected onto a dome plane.
  float cloudMask = smoothstep(0.015, 0.22, h);
  vec2 cp = dir.xz / (h + 0.34);
  vec2 drift = vec2(uTime * 0.008, uTime * 0.0035);
  float n = fbm(cp * 1.15 + drift + vec2(4.2, 1.7));
  float n2 = fbm(cp * 2.7 - drift * 1.4 + vec2(9.1, 3.3));
  float cloud = smoothstep(0.56, 0.83, n * 0.72 + n2 * 0.28);
  cloud *= cloudMask * uCloudiness;
  vec3 cloudDay = mix(vec3(0.93, 0.95, 0.98), vec3(1.0, 0.78, 0.62), uDusk * 0.75);
  vec3 cloudNight = vec3(0.10, 0.13, 0.20);
  vec3 cloudCol = mix(cloudDay, cloudNight, uNight);
  cloudCol += uSunColor * pow(sdot, 4.0) * 0.35 * (1.0 - uNight) * uDusk;
  col = mix(col, cloudCol, cloud * 0.62);

  // Thin band of warm light hugging the horizon on the sun side.
  float az = pow(max(dot(normalize(vec3(dir.x, 0.0001, dir.z)), normalize(vec3(sd.x, 0.0001, sd.z))), 0.0), 5.0);
  col += uSunColor * pow(1.0 - hUp, 5.0) * az * 0.22 * sunVisible;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface TimeState {
  hour: number; altitude: number; day: number; golden: number; night: number; label: string; phase: string; nightMode: boolean;
}

function solarDirection(hour: number, declinationDeg: number): THREE.Vector3 {
  // World axes: x east, y up, z south. Nanjing latitude ~32.03 N.
  const lat = 32.03 * Math.PI / 180;
  const dec = declinationDeg * Math.PI / 180;
  const H = (hour - 12) * 15 * Math.PI / 180;
  const x = -Math.cos(dec) * Math.sin(H);
  const y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const z = Math.sin(lat) * Math.cos(dec) * Math.cos(H) - Math.cos(lat) * Math.sin(dec);
  return new THREE.Vector3(x, y, z).normalize();
}

const C = {
  dayZenith: new THREE.Color('#2d6cb0'),
  dayHorizon: new THREE.Color('#b9d5e9'),
  dayGround: new THREE.Color('#8c9aa3'),
  dayHaze: new THREE.Color('#c8dbe7'),
  goldenZenith: new THREE.Color('#42518a'),
  goldenHorizon: new THREE.Color('#f2a16b'),
  goldenGround: new THREE.Color('#8f7768'),
  goldenHaze: new THREE.Color('#e0aa89'),
  nightZenith: new THREE.Color('#040812'),
  nightHorizon: new THREE.Color('#0e1b2f'),
  nightGround: new THREE.Color('#060b13'),
  nightHaze: new THREE.Color('#0c1626'),
  sunWarm: new THREE.Color('#ffd39a'),
  sunHigh: new THREE.Color('#fff4e2'),
  sunLow: new THREE.Color('#ff7a45'),
  moon: new THREE.Color('#9fb7e6'),
};

export class SkySystem {
  readonly dome: THREE.Mesh;
  readonly keyLight: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly ambient: THREE.AmbientLight;
  hour = 18.6;
  state: TimeState = { hour: 18.6, altitude: 0, day: 0, golden: 0, night: 0, label: '', phase: '', nightMode: false };
  private readonly skyMat: THREE.ShaderMaterial;
  private readonly keyDir = new THREE.Vector3();
  private readonly tmpColor = new THREE.Color();
  cloudiness = 0.62;
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();

  constructor(scene: THREE.Scene, shadowMapSize = 2048) {
    const geo = new THREE.SphereGeometry(50000, 48, 24);
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color() },
        uHorizon: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunColor: { value: new THREE.Color('#ffffff') },
        uNight: { value: 0 },
        uDusk: { value: 0 },
        uTime: U.time,
        uCloudiness: { value: this.cloudiness },
      },
    });
    this.dome = new THREE.Mesh(geo, this.skyMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    this.dome.matrixAutoUpdate = true;
    this.dome.name = 'sky';
    scene.add(this.dome);

    this.keyLight = new THREE.DirectionalLight('#fff1dd', 2.6);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    const sc = this.keyLight.shadow.camera;
    sc.left = -950; sc.right = 950; sc.top = 950; sc.bottom = -950; sc.near = 50; sc.far = 7000;
    sc.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 2.2;
    this.keyLight.target.position.set(0, 0, 0);
    scene.add(this.keyLight);
    scene.add(this.keyLight.target);

    this.hemi = new THREE.HemisphereLight('#bcd8ef', '#4b453c', 0.75);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight('#aab8cc', 0.12);
    scene.add(this.ambient);

    this.setHour(this.hour);
  }

  setCloudiness(v: number) {
    this.cloudiness = clamp(v, 0, 1);
    this.skyMat.uniforms.uCloudiness.value = this.cloudiness;
  }

  setShadowQuality(size: number) {
    if (this.keyLight.shadow.mapSize.x === size) return;
    this.keyLight.shadow.mapSize.set(size, size);
    this.keyLight.shadow.map?.dispose();
    this.keyLight.shadow.map = null;
  }

  setHour(hour: number): TimeState {
    this.hour = ((hour % 24) + 24) % 24;
    const sunDir = solarDirection(this.hour, 13.0);
    const moonDir = solarDirection(this.hour + 12.4, -6.0);
    this.sunDir.copy(sunDir); this.moonDir.copy(moonDir);
    const alt = sunDir.y;

    const day = smoothstep(-0.02, 0.26, alt);
    const night = 1 - smoothstep(-0.2, 0.06, alt);
    const golden = smoothstep(-0.16, 0.03, alt) * (1 - smoothstep(0.08, 0.36, alt));

    const zenith = C.nightZenith.clone().lerp(C.dayZenith, day).lerp(C.goldenZenith, golden * 0.85);
    const horizon = C.nightHorizon.clone().lerp(C.dayHorizon, day).lerp(C.goldenHorizon, golden * 0.9);
    const ground = C.nightGround.clone().lerp(C.dayGround, day).lerp(C.goldenGround, golden * 0.8);
    const haze = C.nightHaze.clone().lerp(C.dayHaze, day).lerp(C.goldenHaze, golden * 0.8);

    const sunColor = C.sunHigh.clone().lerp(C.sunWarm, clamp(golden * 1.2 + 0.2, 0, 1)).lerp(C.sunLow, clamp(golden * 0.75, 0, 1));

    const su = this.skyMat.uniforms;
    su.uZenith.value.copy(zenith);
    su.uHorizon.value.copy(horizon);
    su.uGround.value.copy(ground);
    su.uSunDir.value.copy(sunDir);
    su.uMoonDir.value.copy(moonDir);
    su.uSunColor.value.copy(sunColor);
    su.uNight.value = night;
    su.uDusk.value = golden;

    U.night.value = night;
    U.dusk.value = golden;
    U.sunDir.value.copy(sunDir);
    U.moonDir.value.copy(moonDir);
    U.sunColor.value.copy(sunColor);
    U.skyColor.value.copy(zenith);
    U.horizonColor.value.copy(horizon);
    U.hazeColor.value.copy(haze);
    U.hazeDensity.value = 0.000042 + golden * 0.000014 + night * 0.000008 + this.cloudiness * 0.000006;
    // Golden hour has almost no direct sun on horizontal surfaces, so lift the
    // ambient fill and exposure to keep the city legible after sundown.
    U.exposure.value = 0.94 + day * 0.1 + golden * 0.28 + night * 0.24;

    // Key light switches from sun to moon below the horizon.
    const useMoon = alt < -0.045;
    const dir = useMoon ? moonDir : sunDir;
    this.keyDir.copy(dir);
    if (useMoon) {
      this.keyLight.color.copy(C.moon);
      this.keyLight.intensity = 0.34 * night;
    } else {
      this.keyLight.color.copy(sunColor);
      this.keyLight.intensity = 2.7 * day + 0.65 * golden * (1 - day * 0.4) + 0.1;
    }
    this.hemi.color.copy(zenith).lerp(horizon, 0.55).lerp(new THREE.Color('#ffffff'), 0.18);
    this.hemi.color.lerp(this.tmpColor.set('#ffd0a4'), golden * 0.32);
    this.hemi.groundColor.copy(ground).lerp(new THREE.Color('#6a5646'), 0.35 * (1 - night) + golden * 0.15);
    this.hemi.intensity = 0.26 + day * 0.5 + golden * 1.25 + night * 0.28;
    this.ambient.intensity = 0.07 + day * 0.06 + golden * 0.18 + night * 0.1;
    this.ambient.color.copy(horizon).lerp(new THREE.Color('#8fa4c8'), night * 0.6);

    const labelInfo = describeHour(this.hour, alt);
    this.state = { hour: this.hour, altitude: alt, day, golden, night, ...labelInfo, nightMode: night > 0.5 };
    return this.state;
  }

  /** Called every frame: keeps sky around the camera and shadow frustum around the focus point. */
  update(camera: THREE.PerspectiveCamera, focus: THREE.Vector3) {
    this.timeDome(camera.position);
    this.keyLight.target.position.copy(focus);
    this.keyLight.position.copy(focus).addScaledVector(this.keyDir, 3000);
    this.keyLight.target.updateMatrixWorld();
  }

  private timeDome(camPos: THREE.Vector3) {
    this.dome.position.copy(camPos);
  }
}

export function describeHour(hour: number, altitude?: number): { label: string; phase: string } {
  const h = ((hour % 24) + 24) % 24;
  const alt = altitude ?? solarDirection(h, 13.0).y;
  let phase = '夜';
  if (alt > 0.45) phase = '晴昼';
  else if (alt > 0.16) phase = '午后';
  else if (alt > -0.02) phase = '暮色';
  else if (alt > -0.16) phase = '蓝调';
  else phase = '夜';
  let label = '';
  if (h < 5) label = '子夜';
  else if (h < 7) label = '破晓';
  else if (h < 11) label = '晨光';
  else if (h < 14) label = '正午';
  else if (h < 17) label = '午后';
  else if (h < 19.2) label = '黄昏';
  else if (h < 22) label = '华灯';
  else label = '夜深';
  const hh = Math.floor(h); const mm = Math.floor((h - hh) * 60);
  return { label: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, phase };
}

export const TIME_PRESETS: { label: string; hour: number; hint: string }[] = [
  { label: '晨', hour: 6.4, hint: '晨雾金陵' },
  { label: '午', hour: 12.6, hint: '晴空万里' },
  { label: '暮', hour: 18.35, hint: '金陵暮色' },
  { label: '夜', hour: 20.6, hint: '灯火阑珊' },
];
