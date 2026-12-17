// World coordinate system: x = east (metres), y = up, z = south (metres).
export const CENTER = { lon: 118.81, lat: 32.03 };
export const M_PER_DEG_LAT = 110574.0;
export const M_PER_DEG_LON = 111320.0 * Math.cos((CENTER.lat * Math.PI) / 180);
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export function ll(lon: number, lat: number): [number, number] {
  return [(lon - CENTER.lon) * M_PER_DEG_LON, (CENTER.lat - lat) * M_PER_DEG_LAT];
}
export function llx(lon: number, lat: number): { x: number; z: number } {
  const [x, z] = ll(lon, lat);
  return { x, z };
}
export function toLonLat(x: number, z: number): [number, number] {
  return [CENTER.lon + x / M_PER_DEG_LON, CENTER.lat - z / M_PER_DEG_LAT];
}
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential smoothing. */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutQuint = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const fbm1 = (t: number) => Math.sin(t) * 0.5 + Math.sin(t * 2.13 + 1.7) * 0.25 + Math.sin(t * 4.7 + 0.3) * 0.125;
