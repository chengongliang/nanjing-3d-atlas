#!/usr/bin/env node
// Assembles the Nanjing Ming City Wall loop from OSM wall ways + short reconstructed connectors
// across sections where the wall is no longer extant/mapped.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { project } from './lib/config.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const src = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'overpass', 'wall-ways.json'), 'utf8'));
const ways = new Map(src.ways.map((w) => [String(w.id), w.coords]));
const defs = [
  ['1375349667', 0], ['1375349668', 0], ['1375349669', 0], ['1375349670', 0], ['1375349671', 0],
  ['1375349672', 0], ['1375349673', 0], ['1375349674', 0], ['1375349675', 0], ['1375349676', 0],
  ['1375349677', 0], ['1375349678', 0], ['1375349679', 0], ['1375349680', 0], ['1375349681', 0],
  ['1375349682', 0], ['1375349683', 0], ['1375349684', 0], ['1375349685', 0], ['1375349686', 0],
  ['1375349687', 0], ['95918075', 0], ['237044575', 0],
  ['__connect_taipingmen', 1],
  ['223953633', 1], ['89637542', 1],
  ['__connect_biaoying', 1],
  ['1375349658', 0],
  ['__connect_guanghua', 1],
  ['1497591591', 0], ['1375349661', 0], ['1375349662', 0],
  ['__connect_yuhua', 1],
  ['91997603', 0],
  ['__connect_sw', 1],
];
const connectors = {
  // 太平门 -> 中山门 (short missing link along the lake / city wall line)
  __connect_taipingmen: [[118.8045965, 32.0621675], [118.80620, 32.06120], [118.8075670, 32.0600573]],
  // 中山门以南 -> 标营门/光华门方向
  __connect_biaoying: [[118.8189533, 32.025438], [118.8175367, 32.0246751]],
  // 光华门 -> 通济门 -> 东水关 (reconstructed alignment through the surviving gate sites)
  __connect_guanghua: [[118.8126675, 32.0237896], [118.81160, 32.02470], [118.8105600, 32.0255300], [118.80650, 32.02640], [118.80260, 32.02730], [118.7993200, 32.0277300], [118.79650, 32.02680], [118.7931805, 32.0250904]],
  // 武定门 -> 雨花门
  __connect_yuhua: [[118.7894313, 32.0117597], [118.78860, 32.01070], [118.78750, 32.0100000], [118.7872090, 32.0100064]],
  // 中华门 -> 长干门 -> 集庆门 -> 水西门 (the south-west wall no longer exists above ground)
  __connect_sw: [[118.7769689, 32.0138992], [118.77580, 32.01420], [118.77420, 32.01290], [118.77180, 32.01210], [118.76930, 32.01270], [118.76700, 32.01510], [118.76480, 32.01800], [118.76350, 32.02050], [118.7632100, 32.0212000], [118.76360, 32.02380], [118.76400, 32.02620], [118.7642850, 32.0279760]],
};
const lonlat = [];
for (const [id, reversed] of defs) {
  let coords;
  if (id.startsWith('__')) coords = connectors[id];
  else {
    const raw = ways.get(id);
    if (!raw) throw new Error(`Missing wall way ${id}`);
    coords = reversed ? raw.slice().reverse() : raw;
  }
  for (const p of coords) {
    const last = lonlat[lonlat.length - 1];
    if (last && Math.hypot((p[0] - last[0]) * 94000, (p[1] - last[1]) * 111000) < 0.8) continue;
    lonlat.push(p);
  }
}
// close the loop
if (lonlat.length > 1) {
  const first = lonlat[0], last = lonlat[lonlat.length - 1];
  if (Math.hypot((first[0] - last[0]) * 94000, (first[1] - last[1]) * 111000) < 1) lonlat.pop();
}
// light simplification to keep the file compact (0.6 m tolerance) + convert to world metres
const projectPts = lonlat.map(([lon, lat]) => project(lon, lat));
function simplify(pts, tol) {
  if (pts.length <= 3) return pts;
  const sq = tol * tol, keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz; let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = pts[i]; let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0; t = Math.max(0, Math.min(1, t));
      const ddx = px - (ax + t * dx), ddz = pz - (az + t * dz), d = ddx * ddx + ddz * ddz;
      if (d > md) { md = d; mi = i; }
    }
    if (md > sq) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const closed = [...projectPts, projectPts[0]];
const simp = simplify(closed, 0.6);
if (simp.length > 1 && Math.hypot(simp[0][0] - simp[simp.length - 1][0], simp[0][1] - simp[simp.length - 1][1]) < 0.05) simp.pop();
let length = 0, minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
for (let i = 0; i < simp.length; i++) {
  const a = simp[i], b = simp[(i + 1) % simp.length];
  length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  minX = Math.min(minX, a[0]); maxX = Math.max(maxX, a[0]); minZ = Math.min(minZ, a[1]); maxZ = Math.max(maxZ, a[1]);
}
const out = {
  source: 'OpenStreetMap wall ways (ODbL) + reconstructed connectors across non-extant sections',
  generatedAt: new Date().toISOString(),
  lengthMeters: Math.round(length),
  loop: simp.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10]),
  bounds: { minX, maxX, minZ, maxZ },
  reconstructedLinks: Object.keys(connectors),
};
await fsp.mkdir(path.join(ROOT, 'public', 'data'), { recursive: true });
await fsp.writeFile(path.join(ROOT, 'public', 'data', 'wall.json'), JSON.stringify(out));
console.log(`[wall] ${simp.length} vertices, length ${(length / 1000).toFixed(2)} km, bounds x ${Math.round(minX)}..${Math.round(maxX)}, z ${Math.round(minZ)}..${Math.round(maxZ)}`);
