#!/usr/bin/env node
// Transforms OpenFreeMap vector tiles into compact runtime datasets for the Nanjing 3D Atlas:
//  - public/data/buildings.bin  (real OSM buildings + procedural urban infill)
//  - public/data/roads.json     (road network ribbons source)
//  - public/data/water.json     (rivers, lakes, ponds + waterway lines)
//  - public/data/nature.json    (parks, forest, grass, farmland, sports pitches...)
//  - public/data/labels.json    (POIs, road labels, water names, places, peaks)
//  - public/data/routes.json    (merged named route polylines for landmark bridges)
//  - public/data/manifest.json  (metadata + counts)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { VectorTile, classifyRings } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import {
  DATA_BBOX, TILE_ZOOM, CENTER, project, worldBounds, tileRange,
} from './lib/config.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const TILES_DIR = path.join(ROOT, 'data', 'tiles', String(TILE_ZOOM));
const OUT_DIR = path.join(ROOT, 'public', 'data');
const Z = TILE_ZOOM;
const N = 2 ** Z;
const WB = worldBounds();
const WIDTH_M = WB.maxX - WB.minX;
const HEIGHT_M = WB.maxZ - WB.minZ;

await fsp.mkdir(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Geometry / utilities
// ---------------------------------------------------------------------------
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toFlat = (ring) => {
  const out = new Array(ring.length * 2);
  for (let i = 0; i < ring.length; i++) { out[i * 2] = r1(ring[i][0]); out[i * 2 + 1] = r1(ring[i][1]); }
  return out;
};
const ringArea = (ring) => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return a / 2;
};
const bboxOf = (ring) => {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [x, z] of ring) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; }
  return [minX, minZ, maxX, maxZ];
};
const centroidOf = (ring) => {
  let x = 0, z = 0;
  for (const p of ring) { x += p[0]; z += p[1]; }
  return [x / ring.length, z / ring.length];
};
const ringLength = (ring, closed = true) => {
  let l = 0;
  for (let i = 1; i < ring.length; i++) l += Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
  if (closed && ring.length > 2) l += Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]);
  return l;
};
const simplifyLine = (pts, tol) => {
  if (pts.length <= 2 || tol <= 0) return pts;
  const sq = tol * tol;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, az] = pts[a], [bx, bz] = pts[b];
    const dx = bx - ax, dz = bz - az; const len2 = dx * dx + dz * dz;
    let maxD = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, pz] = pts[i];
      let t = len2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0; t = clamp(t, 0, 1);
      const ddx = px - (ax + t * dx), ddz = pz - (az + t * dz); const d = ddx * ddx + ddz * ddz;
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > sq) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
};
const simplifyRing = (ring, tol) => {
  if (ring.length <= 5) return ring;
  const closed = [ring[0], ...ring, ring[0]];
  const s = simplifyLine(closed, tol);
  if (s.length < 5) return ring;
  s.pop();
  return s;
};
const cleanRing = (ring) => {
  const out = [];
  for (const p of ring) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.03) out.push(p);
  }
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 0.03) out.pop();
  return out;
};
const pointInRing = (x, z, ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], zi = ring[i][1], xj = ring[j][0], zj = ring[j][1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
};
const pointInPoly = (x, z, rings) => {
  if (!pointInRing(x, z, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) if (pointInRing(x, z, rings[i])) return false;
  return true;
};
const distPointSeg = (px, pz, s) => {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1; const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - s.x1) * dx + (pz - s.z1) * dz) / l2 : 0; t = clamp(t, 0, 1);
  return Math.hypot(px - (s.x1 + t * dx), pz - (s.z1 + t * dz));
};
const hashStr = (str) => {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const hash2 = (a, b) => {
  let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
  return h >>> 0;
};
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
class GridIndex {
  constructor(cell) { this.cell = cell; this.map = new Map(); }
  _add(ix, iy, item) { const k = ix + ',' + iy; let a = this.map.get(k); if (!a) this.map.set(k, a = []); a.push(item); }
  insertBBox(minX, minZ, maxX, maxZ, item) {
    const c = this.cell;
    const x0 = Math.floor(minX / c), x1 = Math.floor(maxX / c), y0 = Math.floor(minZ / c), y1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) this._add(ix, iy, item);
  }
  queryBox(minX, minZ, maxX, maxZ) {
    const c = this.cell, seen = new Set(), out = [];
    const x0 = Math.floor(minX / c), x1 = Math.floor(maxX / c), y0 = Math.floor(minZ / c), y1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) {
      const a = this.map.get(ix + ',' + iy); if (!a) continue;
      for (const it of a) { if (!seen.has(it)) { seen.add(it); out.push(it); } }
    }
    return out;
  }
  queryCircle(x, z, r) { return this.queryBox(x - r, z - r, x + r, z + r); }
}

// ---------------------------------------------------------------------------
// Terrain sampler (for infill exclusion on hills)
// ---------------------------------------------------------------------------
function loadTerrain() {
  const file = path.join(OUT_DIR, 'terrain.bin');
  if (!fs.existsSync(file)) return { heightAt: () => 0, available: false };
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'NJT1') return { heightAt: () => 0, available: false };
  const cols = buf.readUInt32LE(8), rows = buf.readUInt32LE(12);
  const minX = buf.readFloatLE(16), maxX = buf.readFloatLE(20), minZ = buf.readFloatLE(24), maxZ = buf.readFloatLE(28);
  const heights = new Float32Array(buf.buffer, buf.byteOffset + 36, cols * rows);
  const heightAt = (x, z) => {
    let fx = ((x - minX) / (maxX - minX)) * (cols - 1);
    let fy = ((z - minZ) / (maxZ - minZ)) * (rows - 1);
    if (fx < 0 || fy < 0 || fx > cols - 1 || fy > rows - 1) return 0;
    const ix = Math.min(cols - 2, Math.floor(fx)), iy = Math.min(rows - 2, Math.floor(fy));
    const tx = fx - ix, ty = fy - iy;
    const a = heights[iy * cols + ix], b = heights[iy * cols + ix + 1], c = heights[(iy + 1) * cols + ix], d = heights[(iy + 1) * cols + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  };
  return { heightAt, available: true };
}
const terrain = loadTerrain();

// ---------------------------------------------------------------------------
// Landmark replacement zones: generic OSM buildings / infill are skipped here
// because hand-built landmark models take their place.
// ---------------------------------------------------------------------------
const ZONE_DEFS = [
  ['紫峰大厦', 118.77806, 32.06247, 48],
  ['新街口', 118.778858, 32.043828, 70],
  ['中山陵', 118.84845, 32.06150, 330],
  ['明孝陵', 118.83470, 32.06000, 215],
  ['美龄宫', 118.84070, 32.04920, 85],
  ['灵谷寺', 118.86290, 32.05770, 115],
  ['夫子庙', 118.78380, 32.02210, 215],
  ['老门东', 118.78230, 32.01350, 110],
  ['中华门', 118.77635, 32.01320, 135],
  ['大报恩寺', 118.77860, 32.01100, 100],
  ['总统府', 118.79220, 32.04610, 105],
  ['南京博物院', 118.81990, 32.04230, 115],
  ['南京南站', 118.79280, 31.97120, 200],
  ['南京站', 118.79140, 32.08910, 170],
  ['鸡鸣寺', 118.78990, 32.06300, 105],
  ['阅江楼', 118.74130, 32.09620, 110],
  ['朝天宫', 118.77030, 32.03660, 125],
  ['雨花台', 118.77490, 31.99930, 175],
  ['大屠杀纪念馆', 118.73850, 32.03750, 165],
  ['佛顶宫', 118.73640, 31.91520, 235],
  ['栖霞寺', 118.95300, 32.15350, 140],
  ['紫金山', 118.83720, 32.07260, 110],
  ['奥体中心', 118.71975, 32.01060, 235],
  ['江苏大剧院', 118.70820, 32.01420, 155],
  ['青奥中心', 118.70260, 31.99370, 155],
  ['南京眼', 118.69790, 31.99710, 80],
  ['江南贡院', 118.78548, 32.02309, 75],
  ['静海寺', 118.73970, 32.09400, 45],
  ['渡江胜利纪念馆', 118.72660, 32.07580, 55],
];
const ZONES = ZONE_DEFS.map(([name, lon, lat, r]) => { const [x, z] = project(lon, lat); return { name, x, z, r }; });
const zoneAt = (x, z, extra = 0) => {
  for (const zn of ZONES) if (Math.hypot(x - zn.x, z - zn.z) < zn.r + extra) return zn;
  return null;
};
// A few hand-built compounds replace water features as well as buildings. The
// Laomendong model owns its lanes and courtyards, so OSM canals/ponds beneath
// the 110 m clearing must be dropped instead of drawing blue ribbons through
// the roofs.
const WATER_CLEAR_DEFS = [['老门东', 118.78226, 32.01347, 112]];
const WATER_CLEAR = WATER_CLEAR_DEFS.map(([name, lon, lat, r]) => { const [x, z] = project(lon, lat); return { name, x, z, r }; });
const waterClearAt = (x, z) => WATER_CLEAR.some((zn) => (x - zn.x) * (x - zn.x) + (z - zn.z) * (z - zn.z) < zn.r * zn.r);

// ---------------------------------------------------------------------------
// Ming city wall clearance: OSM buildings and infill must not cut through the
// wall, its crown or the gatehouses (whose platforms are up to ~7.5 m deep).
// A 10 m buffer from the surveyed centreline keeps a small moat-like gap on
// both sides. The wall loop is produced by `npm run data:wall`; if it is not
// present yet (partial rebuild) the clearance pass is simply skipped.
// ---------------------------------------------------------------------------
const WALL_BUFFER = 10;
const WALL_CELL = 120;
const WALL_SEGS = [];
const WALL_GRID = new Map();
const wallGridKey = (gx, gz) => `${gx},${gz}`;
{
  const wallPath = path.join(OUT_DIR, 'wall.json');
  if (!fs.existsSync(wallPath)) {
    console.warn('[geodata] wall.json not found; skipping city-wall building clearance (run npm run data:wall first)');
  } else {
    try {
      const wall = JSON.parse(fs.readFileSync(wallPath, 'utf8'));
      const loop = wall.loop;
      const n = loop.length / 2;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const seg = { x1: loop[i * 2], z1: loop[i * 2 + 1], x2: loop[j * 2], z2: loop[j * 2 + 1] };
        if (Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1) < 0.1) continue;
        const idx = WALL_SEGS.push(seg) - 1;
        const gx0 = Math.floor((Math.min(seg.x1, seg.x2) - WALL_BUFFER) / WALL_CELL);
        const gx1 = Math.floor((Math.max(seg.x1, seg.x2) + WALL_BUFFER) / WALL_CELL);
        const gz0 = Math.floor((Math.min(seg.z1, seg.z2) - WALL_BUFFER) / WALL_CELL);
        const gz1 = Math.floor((Math.max(seg.z1, seg.z2) + WALL_BUFFER) / WALL_CELL);
        for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) {
          const key = wallGridKey(gx, gz);
          let arr = WALL_GRID.get(key);
          if (!arr) WALL_GRID.set(key, arr = []);
          arr.push(idx);
        }
      }
      if (!WALL_SEGS.length) console.warn('[geodata] wall.json has no usable loop; skipping city-wall clearance');
    } catch (e) {
      console.warn('[geodata] failed to read wall.json; skipping city-wall clearance', e);
    }
  }
}
const wallNear = (x, z) => {
  if (!WALL_GRID.size) return false;
  const arr = WALL_GRID.get(wallGridKey(Math.floor(x / WALL_CELL), Math.floor(z / WALL_CELL)));
  if (!arr) return false;
  for (const i of arr) if (distPointSeg(x, z, WALL_SEGS[i]) < WALL_BUFFER) return true;
  return false;
};
const wallClearsRing = (ring) => {
  if (!WALL_GRID.size) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(len / 3));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      if (wallNear(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return true;
    }
  }
  return false;
};

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const PALETTE = [
  '#ddd7c9', '#d4cdbd', '#c9c0ad', '#e5e0d5', '#c1b8a7', '#cfc4b1', // 0-5 warm residential
  '#d9c9b3', '#c7b59c', '#bfae95', '#e7dfd0', '#b9ad9a', '#d7d0c4', // 6-11 warm residential 2
  '#9fb1be', '#8ea5b5', '#7f99ad', '#748fa5', '#aab9c3', '#c1cdd4', // 12-17 cool glass/commercial
  '#8892a0', '#7a8999', '#6f8394', '#8f9da9', '#b3bcc3', '#65798a', // 18-23 cool commercial 2
  '#a9aaa5', '#9b9c97', '#b6b5ae', '#c4c2bb', '#8f908c', '#adaba3', // 24-29 industrial/neutral
];
const PALETTE_RGB = PALETTE.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
const pickPalette = (family, r) => {
  if (family === 'glass') return 12 + Math.floor(r * 12);
  if (family === 'neutral') return 24 + Math.floor(r * 6);
  if (family === 'cool') return 12 + Math.floor(r * 12);
  return Math.floor(r * 12);
};

// ---------------------------------------------------------------------------
// Aggregated extraction state
// ---------------------------------------------------------------------------
const buildings = [];       // {h, mh, r,g,b, seed, flags, rings:[[x,z],...][]}
const roads = [];           // {c:number, b:0|1, p:[[x,z],...]}
const roadLabelLines = new Map(); // name -> [{c, pts}]
const namedRouteLines = new Map(); // name -> [{c, pts}]
const waterPolys = [];      // {k, rings}
const waterLines = [];
const naturePolys = [];     // {k, rings}
const landusePolys = [];    // for infill: {cls, rings, area, bbox, angle}
const waterNamePoints = new Map();
const placePoints = new Map();
const poiPoints = new Map();
const peakPoints = new Map();
const parkNamePoints = new Map();

const ROAD_CLASS = { motorway: 0, trunk: 1, primary: 2, secondary: 3, tertiary: 4, minor: 5, service: 6, bridge: 2, path: 8, track: 9, rail: 10 };
const DRIVABLE = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
const ROAD_WIDTH = [24, 20, 16, 12, 9.5, 7, 4.5, 13, 2.6, 2.4, 3.2]; // half widths derived at runtime
const WATER_CLASS = { river: 0, lake: 1, pond: 2, canal: 3, swimming_pool: 4 };
const WATERWAY_CLASS = { river: 0, canal: 1, stream: 2, ditch: 3, drain: 4 };
const LANDCOVER_KIND = {
  wood: 0, forest: 0, grass: 1, park: 1, garden: 1, recreation_ground: 1, meadow: 1, grassland: 1, village_green: 1,
  farmland: 2, wetland: 3, sand: 4, bare_rock: 5, rock: 5, scrub: 6, heath: 6, shrubbery: 6, flowerbed: 1, golf_course: 1,
};
const LANDUSE_NATURE = { pitch: 8, stadium: 9, cemetery: 10 };
const INFILL_CLASSES = new Set(['residential', 'commercial', 'industrial', 'retail', 'university', 'college', 'school', 'hospital', 'education', 'kindergarten']);
const POI_KEEP = new Set([
  'attraction', 'museum', 'park', 'castle', 'monument', 'railway', 'college', 'university', 'hospital', 'stadium', 'sports_centre',
  'theatre', 'theme_park', 'place_of_worship', 'garden', 'library', 'town_hall', 'art_gallery', 'zoo', 'harbour', 'ferry_terminal',
  'information', 'climbing', 'sally_port', 'gate', 'memorial', 'viewpoint', 'campsite', 'picnic_site', 'swimming_pool',
]);
const POI_PRIORITY = {
  attraction: 10, museum: 10, castle: 9, monument: 9, theme_park: 8, park: 8, railway: 7, college: 7, university: 7, stadium: 7,
  place_of_worship: 7, town_hall: 6, art_gallery: 7, theatre: 6, zoo: 7, hospital: 5, library: 5, garden: 6, sally_port: 6,
  gate: 5, memorial: 8, ferry_terminal: 5, harbour: 5, information: 4, sports_centre: 5, swimming_pool: 3, climbing: 5, viewpoint: 5,
  campsite: 4, picnic_site: 3,
};
const stats = {
  tiles: 0, buildingOsm: 0, buildingOsmSkippedZone: 0, buildingOsmSkippedWall: 0, buildingOsmSkippedSmall: 0,
  buildingInfillSkippedWall: 0,
  roads: 0, waterPolys: 0, waterLines: 0, waterSkippedLandmark: 0, naturePolys: 0, namedRoutes: 0,
};

// ---------------------------------------------------------------------------
// Tile loop
// ---------------------------------------------------------------------------
const range = tileRange(DATA_BBOX, Z);
const latFromMercY = (my) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
for (let tx = range.x0; tx <= range.x1; tx++) {
  for (let ty = range.y0; ty <= range.y1; ty++) {
    const file = path.join(TILES_DIR, String(tx), `${ty}.pbf`);
    if (!fs.existsSync(file)) continue;
    const buf = fs.readFileSync(file);
    if (!buf.length) continue;
    stats.tiles++;
    const tile = new VectorTile(new PbfReader(buf));
    const lonW = (tx / N) * 360 - 180, lonE = ((tx + 1) / N) * 360 - 180;
    const latN = latFromMercY(ty / N), latS = latFromMercY((ty + 1) / N);
    const [xW, zN] = project(lonW, latN);
    const [xE, zS] = project(lonE, latS);
    const dx = xE - xW, dz = zS - zN;
    const makeConv = (extent) => (pt) => [xW + (pt.x / extent) * dx, zN + (pt.y / extent) * dz];
    const convertPolyParts = (feature, extent) => {
      const conv = makeConv(extent);
      const raw = feature.loadGeometry();
      let parts;
      try { parts = classifyRings(raw); } catch { return []; }
      const out = [];
      for (const part of parts) {
        const rings = [];
        for (const ring of part) {
          const r = cleanRing(ring.map(conv));
          if (r.length >= 3) rings.push(r);
        }
        if (rings.length && Math.abs(ringArea(rings[0])) > 1) out.push(rings);
      }
      return out;
    };
    const convertLines = (feature, extent) => {
      const conv = makeConv(extent);
      return feature.loadGeometry().map((line) => cleanRing(line.map(conv))).filter((l) => l.length >= 2);
    };
    const L = tile.layers;

    // ------------------------- buildings -------------------------
    if (L.building) {
      const layer = L.building;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 3) continue;
        const p = f.properties;
        if (p.hide_3d) continue;
        for (const rings of convertPolyParts(f, layer.extent)) {
          const outer = rings[0];
          const area = Math.abs(ringArea(outer));
          if (area < 8) { stats.buildingOsmSkippedSmall++; continue; }
          const [cx, cz] = centroidOf(outer);
          // Long, thin structures (malls, interchange canopies, linear sheds) can straddle
          // a landmark clearing while their centroid sits well outside it. Test the whole
          // ring, and also whether a clearing centre falls inside the footprint.
          const clearsLandmark = zoneAt(cx, cz)
            || outer.some(([px, pz]) => zoneAt(px, pz))
            || ZONES.some((zn) => pointInRing(zn.x, zn.z, outer));
          if (clearsLandmark) { stats.buildingOsmSkippedZone++; continue; }
          if (rings.some((ring) => wallClearsRing(ring))) { stats.buildingOsmSkippedWall++; continue; }
          let h = Number(p.render_height) || 0;
          if (h <= 0) h = 4 + (hash2(Math.round(cx), Math.round(cz)) % 700) / 100;
          h = clamp(h, 3, 620);
          let mh = Number(p.render_min_height) || 0;
          if (mh >= h - 1.5) mh = Math.max(0, h - 3);
          const seed = hash2(Math.round(cx * 10), Math.round(cz * 10) ^ Math.round(h * 10));
          let family = h >= 60 ? 'glass' : (seed % 5 === 0 ? 'glass' : 'warm');
          if (h >= 90) family = 'glass';
          // Respect cool-tinted explicit OSM colours by favoring the glass family.
          if (typeof p.colour === 'string' && p.colour.startsWith('#') && p.colour.length === 7) {
            const rr = parseInt(p.colour.slice(1, 3), 16), bb = parseInt(p.colour.slice(5, 7), 16);
            if (bb > rr + 20) family = h >= 25 ? 'glass' : 'cool';
          }
          const pal = PALETTE_RGB[pickPalette(family, (seed % 1000) / 1000)];
          buildings.push({ h, mh, r: pal[0], g: pal[1], b: pal[2], seed, flags: h >= 80 ? 2 : 0, rings });
          stats.buildingOsm++;
        }
      }
    }

    // ------------------------- roads -------------------------
    if (L.transportation) {
      const layer = L.transportation;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 2) continue;
        const p = f.properties;
        const c = ROAD_CLASS[p.class];
        if (c === undefined) continue; // skip construction, transit, raceway, ferry, aerialway...
        if (p.class === 'pier') continue;
        const br = p.brunnel;
        if (br === 'tunnel') continue;
        for (const line of convertLines(f, layer.extent)) {
          const tol = c === 8 || c === 9 ? 0.6 : c === 10 ? 1.0 : 0.45;
          const simp = simplifyLine(line, tol);
          if (simp.length < 2) continue;
          const b = br === 'bridge' ? 1 : 0;
          roads.push({ c, b, p: simp });
          stats.roads++;
        }
      }
    }

    // ------------------------- named road lines / labels / routes -------------------------
    if (L.transportation_name) {
      const layer = L.transportation_name;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        const p = f.properties;
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (!name) continue;
        const isRoute = name === '南京长江大桥' || name === '南京眼步行桥';
        if ((f.type === 2 || f.type === 1) && isRoute) {
          for (const line of convertLines(f, layer.extent)) {
            const arr = namedRouteLines.get(name) || []; arr.push({ c: p.class, pts: simplifyLine(line, 1.2) }); namedRouteLines.set(name, arr);
          }
        }
        if (f.type !== 2) continue;
        const cls = p.class;
        const c = ROAD_CLASS[cls];
        if (c === undefined || c > 5) continue;
        if (!name || name.includes('/') || name.includes(';') || name.includes('；') || name.length > 24) continue;
        if (name.includes('隧道') || name.includes('地下') || name.includes('立交') || name.includes('通道')) continue;
        for (const line of convertLines(f, layer.extent)) {
          if (line.length < 2) continue;
          const simp = simplifyLine(line, 1.2);
          const key = name;
          let arr = roadLabelLines.get(key);
          if (!arr) roadLabelLines.set(key, arr = []);
          arr.push({ c, pts: simp });
        }
      }
    }

    // ------------------------- water polygons & lines -------------------------
    if (L.water) {
      const layer = L.water;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        const p = f.properties;
        const k = WATER_CLASS[p.class] ?? 2;
        if (k === 4) continue; // swimming pools are too small / noisy
        if (f.type === 3) {
          for (const rings of convertPolyParts(f, layer.extent)) {
            const outer = simplifyRing(rings[0], p.class === 'river' ? 1.0 : 0.8);
            if (Math.abs(ringArea(outer)) < 60) continue;
            if (outer.some(([x, z]) => waterClearAt(x, z))) { stats.waterSkippedLandmark++; continue; }
            const holes = rings.slice(1).map((r) => simplifyRing(r, 0.8)).filter((r) => Math.abs(ringArea(r)) > 30);
            waterPolys.push({ k, rings: [outer, ...holes] });
            stats.waterPolys++;
          }
        } else if (f.type === 2) {
          for (const line of convertLines(f, layer.extent)) {
            const simp = simplifyLine(line, 1.2);
            if (simp.some(([x, z]) => waterClearAt(x, z))) { stats.waterSkippedLandmark++; continue; }
            waterLines.push({ k: 3, p: simp });
          }
        }
      }
    }
    if (L.waterway) {
      const layer = L.waterway;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 2) continue;
        const p = f.properties;
        for (const line of convertLines(f, layer.extent)) {
          const simp = simplifyLine(line, 1.5);
          if (simp.length < 2 || ringLength(simp, false) < 25) continue;
          if (simp.some(([x, z]) => waterClearAt(x, z))) { stats.waterSkippedLandmark++; continue; }
          waterLines.push({ k: WATERWAY_CLASS[p.class] ?? 2, p: simp });
          stats.waterLines++;
        }
      }
    }
    if (L.water_name) {
      const layer = L.water_name;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        const p = f.properties;
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (!name) continue;
        const pts = f.loadGeometry(); const pt = pts[0]?.[0]; if (!pt) continue;
        const [wx, wz] = makeConv(layer.extent)(pt);
        const prev = waterNamePoints.get(name);
        const score = (p.class === 'lake' ? 2 : 1) + (name.length > 1 ? 1 : 0);
        if (!prev || score > prev.score) waterNamePoints.set(name, { name, cls: p.class || 'water', x: wx, z: wz, score });
      }
    }

    // ------------------------- landcover / park / landuse -------------------------
    if (L.landcover) {
      const layer = L.landcover;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 3) continue;
        const p = f.properties;
        const k = LANDCOVER_KIND[p.class] ?? LANDCOVER_KIND[p.subclass];
        if (k === undefined) continue;
        for (const rings of convertPolyParts(f, layer.extent)) {
          if (Math.abs(ringArea(rings[0])) < 120) continue;
          const outer = simplifyRing(rings[0], 1.5);
          const holes = rings.slice(1).map((r) => simplifyRing(r, 1.5)).filter((r) => Math.abs(ringArea(r)) > 80);
          naturePolys.push({ k, rings: [outer, ...holes] });
          stats.naturePolys++;
        }
      }
    }
    if (L.park) {
      const layer = L.park;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 3) continue;
        const p = f.properties;
        for (const rings of convertPolyParts(f, layer.extent)) {
          if (Math.abs(ringArea(rings[0])) < 300) continue;
          const outer = simplifyRing(rings[0], 1.5);
          naturePolys.push({ k: 7, rings: [outer, ...rings.slice(1)] });
          stats.naturePolys++;
          const name = typeof p.name === 'string' ? p.name.trim() : '';
          if (name && !parkNamePoints.has(name)) { const [cx, cz] = centroidOf(outer); parkNamePoints.set(name, { name, x: cx, z: cz }); }
        }
      }
    }
    if (L.landuse) {
      const layer = L.landuse;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 3) continue;
        const p = f.properties;
        const cls = p.class;
        for (const rings of convertPolyParts(f, layer.extent)) {
          const area = Math.abs(ringArea(rings[0]));
          const nk = LANDUSE_NATURE[cls];
          if (nk !== undefined && area > 150) {
            naturePolys.push({ k: nk, rings: [simplifyRing(rings[0], 1.5)] });
            stats.naturePolys++;
          }
          if (INFILL_CLASSES.has(cls) && area > 1500) {
            const outer = simplifyRing(rings[0], 1.8);
            const holes = rings.slice(1).map((r) => simplifyRing(r, 1.8)).filter((r) => Math.abs(ringArea(r)) > 100);
            landusePolys.push({ cls, rings: [outer, ...holes], area, bbox: bboxOf(outer) });
          }
        }
      }
    }

    // ------------------------- POIs / places / peaks -------------------------
    if (L.poi) {
      const layer = L.poi;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 1) continue;
        const p = f.properties;
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (!name || name.includes('#')) continue;
        const cls = p.class;
        if (!POI_KEEP.has(cls)) continue;
        const pt = f.loadGeometry()[0]?.[0]; if (!pt) continue;
        const [wx, wz] = makeConv(layer.extent)(pt);
        const priority = (POI_PRIORITY[cls] || 3) * 10 - Math.min(9, Number(p.rank) || 9);
        const prev = poiPoints.get(name);
        if (!prev || priority > prev.priority) poiPoints.set(name, { name, cls, subclass: p.subclass || '', x: wx, z: wz, priority, rank: p.rank ?? 99 });
      }
    }
    if (L.place) {
      const layer = L.place;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 1) continue;
        const p = f.properties;
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (!name) continue;
        const keep = new Set(['city', 'suburb', 'quarter', 'neighbourhood', 'island', 'town', 'village', 'hamlet']);
        if (!keep.has(p.class)) continue;
        const pt = f.loadGeometry()[0]?.[0]; if (!pt) continue;
        const [wx, wz] = makeConv(layer.extent)(pt);
        const key = `${p.class}|${name}`;
        if (!placePoints.has(key)) placePoints.set(key, { name, cls: p.class, x: wx, z: wz, rank: Number(p.rank) || 99 });
      }
    }
    if (L.mountain_peak) {
      const layer = L.mountain_peak;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type !== 1) continue;
        const p = f.properties;
        const name = typeof p.name === 'string' ? p.name.trim() : '';
        if (!name || !p.name) continue;
        const ele = Number(p.ele) || 0;
        const pt = f.loadGeometry()[0]?.[0]; if (!pt) continue;
        const [wx, wz] = makeConv(layer.extent)(pt);
        const prev = peakPoints.get(name);
        if (!prev || ele > prev.ele) peakPoints.set(name, { name, ele, x: wx, z: wz });
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Merge contiguous lines by endpoint proximity (for labels & routes)
// ---------------------------------------------------------------------------
function mergeLines(lines, tol = 9) {
  const pools = lines.map((l) => ({ c: l.c, pts: l.pts.slice() }));
  const merged = [];
  while (pools.length) {
    let cur = pools.pop();
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = pools.length - 1; i >= 0; i--) {
        if (pools[i].c !== cur.c) continue;
        const a = pools[i].pts, b = cur.pts;
        const a0 = a[0], a1 = a[a.length - 1], b0 = b[0], b1 = b[b.length - 1];
        const dEnd = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (dEnd(a1, b0) < tol) cur.pts = [...a, ...b.slice(1)];
        else if (dEnd(a0, b0) < tol) cur.pts = [...a.slice().reverse(), ...b.slice(1)];
        else if (dEnd(a1, b1) < tol) cur.pts = [...a, ...b.slice(0, -1).reverse()];
        else if (dEnd(a0, b1) < tol) cur.pts = [...b, ...a.slice(1)];
        else continue;
        pools.splice(i, 1); changed = true;
      }
    }
    merged.push(cur);
  }
  return merged;
}
const lineLength = (pts) => ringLength(pts, false);
const pointAlong = (pts, frac) => {
  const total = lineLength(pts); let target = total * frac;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (target <= d) {
      const t = d > 0 ? target / d : 0;
      return { x: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, z: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t, angle: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]), segLen: d };
    }
    target -= d;
  }
  const n = pts.length; return { x: pts[n - 1][0], z: pts[n - 1][1], angle: 0, segLen: 0 };
};
const normAngle = (a) => { while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI; return a; };

// Build route polylines for named bridges
const routesOut = {};
for (const [name, lines] of namedRouteLines) {
  const merged = mergeLines(lines, 12).sort((a, b) => lineLength(b.pts) - lineLength(a.pts));
  routesOut[name] = merged.map((m) => ({ c: m.c, p: toFlat(m.pts) }));
  stats.namedRoutes += merged.length;
}
await fsp.writeFile(path.join(OUT_DIR, 'routes.json'), JSON.stringify(routesOut));

// Road labels
const roadLabels = [];
for (const [name, lines] of roadLabelLines) {
  const merged = mergeLines(lines, 9);
  let best = null, total = 0, bestC = 9;
  for (const m of merged) {
    const len = lineLength(m.pts); total += len;
    if (!best || len > best.len) { best = { len, pts: m.pts }; bestC = m.c; }
  }
  if (!best || total < 140) continue;
  // Prefer higher-class lines when the same name appears on multiple classes.
  bestC = Math.min(...merged.map((m) => m.c));
  const mid = pointAlong(best.pts, 0.5);
  roadLabels.push([name, bestC, r1(mid.x), r1(mid.z), r2(normAngle(mid.angle)), Math.round(total)]);
}
roadLabels.sort((a, b) => a[1] - b[1] || b[5] - a[5]);

// ---------------------------------------------------------------------------
// Procedural urban infill
// ---------------------------------------------------------------------------
const HW = { // half-widths used for road collision; slightly wider than rendered asphalt
  0: 13, 1: 11, 2: 9, 3: 7, 4: 5.5, 5: 4.2, 6: 3.0, 7: 7, 8: 1.6, 9: 1.5,
};
const roadIndex = new GridIndex(160);
let segId = 0;
for (const r of roads) {
  if (r.c > 9) continue;
  const half = (HW[r.c] ?? 4) + 2.2;
  for (let i = 1; i < r.p.length; i++) {
    const [x1, z1] = r.p[i - 1], [x2, z2] = r.p[i];
    const seg = { id: segId++, x1, z1, x2, z2, half, c: r.c };
    roadIndex.insertBBox(Math.min(x1, x2) - half, Math.min(z1, z2) - half, Math.max(x1, x2) + half, Math.max(z1, z2) + half, seg);
  }
}
const roadOrientIndex = new GridIndex(400);
for (const r of roads) {
  if (r.c > 4) continue;
  for (let i = 1; i < r.p.length; i++) {
    const [x1, z1] = r.p[i - 1], [x2, z2] = r.p[i];
    const len = Math.hypot(x2 - x1, z2 - z1); if (len < 8) continue;
    const seg = { id: segId++, x1, z1, x2, z2, len, c: r.c };
    roadOrientIndex.insertBBox(Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2), seg);
  }
}
const waterIndex = new GridIndex(400);
waterPolys.forEach((w, i) => {
  const bb = bboxOf(w.rings[0]); w._id = i; w._bbox = bb;
  waterIndex.insertBBox(bb[0], bb[1], bb[2], bb[3], w);
});
const natureIndex = new GridIndex(350);
naturePolys.forEach((n, i) => {
  const bb = bboxOf(n.rings[0]); n._id = i; n._bbox = bb;
  natureIndex.insertBBox(bb[0], bb[1], bb[2], bb[3], n);
});
const buildingIndex = new GridIndex(140);
const addBuildingCollider = (b) => {
  const [cx, cz] = centroidOf(b.rings[0]);
  let r = 0; for (const [x, z] of b.rings[0]) r = Math.max(r, Math.hypot(x - cx, z - cz));
  const col = { id: buildings.indexOf(b), cx, cz, r: r + 1.0 };
  buildingIndex.insertBBox(cx - col.r, cz - col.r, cx + col.r, cz + col.r, col);
};
// Index all buildings (OSM + already placed infill) with bbox insertion
const colliderIndex = new GridIndex(160);
let colliderId = 0;
for (const b of buildings) {
  const [cx, cz] = centroidOf(b.rings[0]);
  let r = 0; for (const [x, z] of b.rings[0]) r = Math.max(r, Math.hypot(x - cx, z - cz));
  const col = { id: colliderId++, cx, cz, r: r + 0.8 };
  colliderIndex.insertBBox(cx - col.r, cz - col.r, cx + col.r, cz + col.r, col);
}
const polyCache = new Map();
function getWaterFor(x, z, r) { return waterIndex.queryCircle(x, z, r); }
function footprint(angle, w, d, shape) {
  const c = Math.cos(angle), s = Math.sin(angle);
  let local;
  if (shape === 'L') {
    const hw = w / 2, hd = d / 2, aw = w * 0.42, ad = d * 0.55;
    local = [[-hw, -hd], [hw, -hd], [hw, ad - hd], [hw - aw, ad - hd], [hw - aw, hd], [-hw, hd]];
  } else {
    local = [[w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2], [w / 2, -d / 2]];
  }
  return local.map(([lx, lz]) => [lx * c - lz * s, lx * s + lz * c]);
}
function samplesFor(ring, cx, cz) {
  const out = [[cx, cz]];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    out.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  return out;
}
const nearCBD = (x, z) => {
  const c = [[-2830, -1490], [-10130, 4015], [-3020, -3590], [-11325, -5530], [-8520, 2150]];
  for (const [cx, cz] of c) if (Math.hypot(x - cx, z - cz) < 1350) return true;
  return false;
};
function polyAngle(rings, cx, cz) {
  // nearest major road direction first
  const segs = roadOrientIndex.queryBox(cx - 420, cz - 420, cx + 420, cz + 420);
  let best = null, bestD = 420;
  for (const s of segs) { const d = distPointSeg(cx, cz, s); if (d < bestD) { bestD = d; best = s; } }
  if (best) return normAngle(Math.atan2(best.z2 - best.z1, best.x2 - best.x1));
  // fallback: longest edge
  let longest = 0, angle = 0;
  for (const [x, z] of rings[0]) { void x; void z; }
  const ring = rings[0];
  for (let i = 1; i < ring.length; i++) {
    const d = Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]);
    if (d > longest) { longest = d; angle = Math.atan2(ring[i][1] - ring[i - 1][1], ring[i][0] - ring[i - 1][0]); }
  }
  return normAngle(angle);
}
function canPlace(cx, cz, ring, radius) {
  // Landmark exclusion zones
  for (const zn of ZONES) if (Math.hypot(cx - zn.x, cz - zn.z) < zn.r + radius) return false;
  if (Math.hypot(cx, cz) > 19500) return false;
  if (terrain.heightAt(cx, cz) > 12) return false;
  const samples = samplesFor(ring, cx, cz);
  for (const s of samples) if (terrain.heightAt(s[0], s[1]) > 14) return false;
  // roads
  const segs = roadIndex.queryCircle(cx, cz, radius + 28);
  if (segs.length) for (const s of samples) for (const seg of segs) if (distPointSeg(s[0], s[1], seg) < seg.half) return false;
  // water
  for (const w of waterIndex.queryCircle(cx, cz, radius)) {
    const bb = w._bbox; if (cx + radius < bb[0] || cx - radius > bb[2] || cz + radius < bb[1] || cz - radius > bb[3]) continue;
    for (const s of samples) if (pointInPoly(s[0], s[1], w.rings)) return false;
  }
  // nature / parks / pitches / forest
  for (const n of natureIndex.queryCircle(cx, cz, radius)) {
    const bb = n._bbox; if (cx + radius < bb[0] || cx - radius > bb[2] || cz + radius < bb[1] || cz - radius > bb[3]) continue;
    if (n.k === 0 || n.k === 1 || n.k === 2 || n.k === 3 || n.k === 7 || n.k === 8 || n.k === 9 || n.k === 10) {
      for (const s of samples) if (pointInPoly(s[0], s[1], n.rings)) return false;
    }
  }
  // existing buildings & infill
  const cols = colliderIndex.queryCircle(cx, cz, radius + 50);
  for (const c of cols) if (Math.hypot(cx - c.cx, cz - c.cz) < radius + c.r) return false;
  return true;
}

const INFILL = {
  residential: { spacing: 42, density: 0.72 },
  commercial: { spacing: 37, density: 0.8 },
  industrial: { spacing: 58, density: 0.62 },
  retail: { spacing: 40, density: 0.72 },
  university: { spacing: 52, density: 0.52 },
  college: { spacing: 52, density: 0.52 },
  school: { spacing: 46, density: 0.6 },
  hospital: { spacing: 44, density: 0.62 },
  education: { spacing: 48, density: 0.58 },
  kindergarten: { spacing: 44, density: 0.6 },
};
const infillCounts = {};
function sampleGeometry(cls, rng, cbd) {
  let w, d, h, family, shape = 'rect';
  const R = rng();
  if (cls === 'residential') {
    shape = R < 0.76 ? 'rect' : R < 0.92 ? 'L' : 'rect';
    w = 22 + rng() * 20; d = shape === 'L' ? 16 + rng() * 6 : 12 + rng() * 6;
    const H = rng();
    if (cbd) h = H < 0.22 ? 82 + rng() * 28 : H < 0.58 ? 48 + rng() * 30 : 20 + rng() * 20;
    else h = H < 0.08 ? 80 + rng() * 20 : H < 0.36 ? 45 + rng() * 30 : 18 + rng() * 22;
    family = rng() < 0.18 ? 'glass' : 'warm';
  } else if (cls === 'commercial' || cls === 'retail') {
    shape = R < 0.7 ? 'rect' : R < 0.86 ? 'L' : 'rect';
    w = 20 + rng() * 22; d = 17 + rng() * 14; if (shape === 'L') d = 22 + rng() * 10;
    const H = rng();
    if (cbd) h = H < 0.34 ? 100 + rng() * 75 : H < 0.8 ? 48 + rng() * 48 : 22 + rng() * 24;
    else h = H < 0.10 ? 85 + rng() * 55 : H < 0.45 ? 42 + rng() * 38 : 16 + rng() * 24;
    if (cls === 'retail') h *= 0.75;
    family = rng() < 0.72 ? 'glass' : 'cool';
  } else if (cls === 'industrial') {
    shape = R < 0.86 ? 'rect' : 'L';
    w = 30 + rng() * 32; d = 16 + rng() * 16; h = 8 + rng() * 12; family = 'neutral';
  } else if (cls === 'hospital') {
    shape = R < 0.84 ? 'rect' : 'L'; w = 26 + rng() * 20; d = 18 + rng() * 10; h = 24 + rng() * 36; family = rng() < 0.4 ? 'glass' : 'warm';
  } else if (cls === 'university' || cls === 'college' || cls === 'school' || cls === 'education' || cls === 'kindergarten') {
    shape = R < 0.8 ? 'rect' : 'L'; w = 24 + rng() * 26; d = 13 + rng() * 9; h = 11 + rng() * 18; family = 'warm';
  } else {
    w = 22 + rng() * 18; d = 14 + rng() * 10; h = 12 + rng() * 20; family = 'warm';
  }
  h = Math.max(3.1, Math.round(h / 3.1) * 3.1);
  return { w, d, h, family, shape };
}
const INFILL_MAX = Number(process.env.INFILL_MAX || 45000);
let infillTotal = 0;
const infillStart = Date.now();
const remainByClass = {};
for (const p of landusePolys) {
  const cfg = INFILL[p.cls];
  if (!cfg || p.area < 1600) continue;
  if (terrain.heightAt((p.bbox[0] + p.bbox[2]) / 2, (p.bbox[1] + p.bbox[3]) / 2) > 12) continue;
  if (infillTotal >= INFILL_MAX) break;
  const [minX, minZ, maxX, maxZ] = p.bbox;
  if (maxX - minX < 22 || maxZ - minZ < 22) continue;
  const [pcx, pcz] = centroidOf(p.rings[0]);
  const baseAngle = polyAngle(p.rings, pcx, pcz);
  const seed = hashStr(`${p.cls}|${Math.round(pcx)}|${Math.round(pcz)}|${Math.round(p.area)}`);
  const rng = mulberry32(seed);
  if (rng() > 0.94) continue;
  // local rotated grid
  const c = Math.cos(-baseAngle), s = Math.sin(-baseAngle);
  const transform = (x, z) => [(x - pcx) * c - (z - pcz) * s, (x - pcx) * s + (z - pcz) * c];
  const inv = (lx, lz) => [pcx + lx * c + lz * s, pcz - lx * s + lz * c];
  let lminX = Infinity, lminZ = Infinity, lmaxX = -Infinity, lmaxZ = -Infinity;
  for (const [x, z] of p.rings[0]) { const [lx, lz] = transform(x, z); if (lx < lminX) lminX = lx; if (lx > lmaxX) lmaxX = lx; if (lz < lminZ) lminZ = lz; if (lz > lmaxZ) lmaxZ = lz; }
  const step = cfg.spacing;
  for (let lz = lminZ + step * 0.35; lz <= lmaxZ; lz += step) {
    for (let lx = lminX + step * 0.35; lx <= lmaxX; lx += step) {
      if (infillTotal >= INFILL_MAX) break;
      const r = rng();
      if (r > cfg.density) continue;
      const jx = lx + (rng() - 0.5) * step * 0.42, jz = lz + (rng() - 0.5) * step * 0.42;
      const [wx, wz] = inv(jx, jz);
      if (!pointInPoly(wx, wz, p.rings)) continue;
      // Keep landmark clearings free of procedural fabric as well as OSM buildings;
      // the landmark models supply their own courtyards, streets and precincts.
      if (ZONES.some((zn) => (wx - zn.x) * (wx - zn.x) + (wz - zn.z) * (wz - zn.z) < zn.r * zn.r)) continue;
      const cbd = nearCBD(wx, wz);
      const geo = sampleGeometry(p.cls, rng, cbd);
      const angle = baseAngle + (rng() - 0.5) * 0.14;
      const radius = Math.hypot(geo.w, geo.d) / 2 + 0.6;
      const ring = footprint(angle, geo.w, geo.d, geo.shape).map(([x, z]) => [x + wx, z + wz]);
      if (wallClearsRing(ring)) { stats.buildingInfillSkippedWall++; continue; }
      if (!canPlace(wx, wz, ring, radius)) continue;
      const hue = rng();
      const pal = PALETTE_RGB[pickPalette(geo.family, hue)];
      const bseed = hash2(Math.round(wx * 10), Math.round(wz * 10) ^ (infillTotal + 7));
      buildings.push({ h: geo.h, mh: 0, r: pal[0], g: pal[1], b: pal[2], seed: bseed, flags: 1 | (geo.h >= 80 ? 2 : 0), rings: [ring] });
      const col = { id: colliderId++, cx: wx, cz: wz, r: radius + 0.2 };
      colliderIndex.insertBBox(wx - col.r, wz - col.r, wx + col.r, wz + col.r, col);
      infillTotal++;
      infillCounts[p.cls] = (infillCounts[p.cls] || 0) + 1;
    }
  }
}
stats.buildingInfill = infillTotal;
stats.buildingTotal = buildings.length;
stats.infillMs = Date.now() - infillStart;
stats.landuseCandidates = landusePolys.length;

console.log(`[geodata] tiles ${stats.tiles}, OSM buildings ${stats.buildingOsm} (zone skipped ${stats.buildingOsmSkippedZone}, wall skipped ${stats.buildingOsmSkippedWall}), infill ${stats.buildingInfill} (wall skipped ${stats.buildingInfillSkippedWall}) in ${stats.infillMs}ms`, infillCounts);

// ---------------------------------------------------------------------------
// Write buildings binary
// ---------------------------------------------------------------------------
const headerSize = 40;
const buildingRecSize = 20;
let ringsTotal = 0, pointsTotal = 0;
for (const b of buildings) { ringsTotal += b.rings.length; for (const r of b.rings) pointsTotal += r.length; }
const totalBytes = headerSize + buildings.length * buildingRecSize + ringsTotal * 8 + pointsTotal * 8;
const out = Buffer.alloc(totalBytes);
out.write('NJB1', 0, 4, 'ascii');
out.writeUInt32LE(1, 4);
out.writeUInt32LE(buildings.length, 8);
out.writeUInt32LE(0, 12);
out.writeFloatLE(WB.minX, 16); out.writeFloatLE(WB.maxX, 20); out.writeFloatLE(WB.minZ, 24); out.writeFloatLE(WB.maxZ, 28);
out.writeUInt32LE(1, 32); out.writeUInt32LE(0, 36);
let off = headerSize;
for (const b of buildings) {
  const color = ((b.r & 255) << 16) | ((b.g & 255) << 8) | (b.b & 255);
  out.writeFloatLE(b.h, off); off += 4;
  out.writeFloatLE(b.mh || 0, off); off += 4;
  out.writeUInt32LE(color >>> 0, off); off += 4;
  out.writeUInt32LE(b.seed >>> 0, off); off += 4;
  out.writeUInt8(b.flags & 255, off); off += 1;
  out.writeUInt8(b.rings.length & 255, off); off += 1;
  out.writeUInt16LE(0, off); off += 2;
  for (let ri = 0; ri < b.rings.length; ri++) {
    const ring = b.rings[ri];
    out.writeUInt32LE(ring.length, off); off += 4;
    out.writeUInt8(ri === 0 ? 0 : 1, off); off += 1;
    out.writeUInt8(0, off); out.writeUInt16LE(0, off); off += 3;
    for (const [x, z] of ring) { out.writeFloatLE(x, off); off += 4; out.writeFloatLE(z, off); off += 4; }
  }
}
if (off !== totalBytes) throw new Error(`building binary size mismatch ${off} vs ${totalBytes}`);
await fsp.writeFile(path.join(OUT_DIR, 'buildings.bin'), out);

// ---------------------------------------------------------------------------
// Write JSON datasets
// ---------------------------------------------------------------------------
const roadsJson = { classes: ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'bridge', 'path', 'track', 'rail'], widths: ROAD_WIDTH, items: roads.map((r) => [r.c, r.b, toFlat(r.p)]) };
await fsp.writeFile(path.join(OUT_DIR, 'roads.json'), JSON.stringify(roadsJson));
const waterJson = {
  polys: waterPolys.map((w) => [w.k, toFlat(w.rings[0]), w.rings.slice(1).map(toFlat)]),
  lines: waterLines.map((w) => [w.k, toFlat(w.p)]),
  classes: ['river', 'lake', 'pond', 'canal'],
  lineClasses: ['river', 'canal', 'stream', 'ditch', 'drain'],
};
await fsp.writeFile(path.join(OUT_DIR, 'water.json'), JSON.stringify(waterJson));
const natureJson = { polys: naturePolys.map((n) => [n.k, toFlat(n.rings[0]), n.rings.slice(1).map(toFlat)]), classes: ['wood', 'grass', 'farmland', 'wetland', 'sand', 'rock', 'scrub', 'park', 'pitch', 'stadium', 'cemetery'] };
await fsp.writeFile(path.join(OUT_DIR, 'nature.json'), JSON.stringify(natureJson));
const labelsJson = {
  pois: [...poiPoints.values()].sort((a, b) => b.priority - a.priority).map((p) => [p.name, p.cls, p.priority, r1(p.x), r1(p.z), p.subclass]),
  roads: roadLabels,
  waters: [...waterNamePoints.values()].map((w) => [w.name, w.cls, r1(w.x), r1(w.z)]),
  places: [...placePoints.values()].sort((a, b) => a.rank - b.rank).map((p) => [p.name, p.cls, r1(p.x), r1(p.z), p.rank]),
  peaks: [...peakPoints.values()].filter((p) => p.ele > 20).sort((a, b) => b.ele - a.ele).slice(0, 80).map((p) => [p.name, p.ele, r1(p.x), r1(p.z)]),
  parks: [...parkNamePoints.values()].map((p) => [p.name, r1(p.x), r1(p.z)]),
};
await fsp.writeFile(path.join(OUT_DIR, 'labels.json'), JSON.stringify(labelsJson));

const manifest = {
  name: '金陵 · 南京 3D 城市舆图',
  version: '0.1.0',
  generatedAt: new Date().toISOString(),
  bbox: DATA_BBOX,
  center: CENTER,
  worldBounds: WB,
  tileZoom: Z,
  terrain: { cols: 600, rows: 515, baseElevation: 12 },
  buildingPalette: PALETTE,
  counts: {
    buildings: buildings.length,
    osmBuildings: stats.buildingOsm,
    infillBuildings: stats.buildingInfill,
    roads: roads.length,
    roadLabels: roadLabels.length,
    waterPolygons: waterPolys.length,
    waterLines: waterLines.length,
    naturePolygons: naturePolys.length,
    pois: labelsJson.pois.length,
    waters: labelsJson.waters.length,
    places: labelsJson.places.length,
    peaks: labelsJson.peaks.length,
  },
  files: {
    buildings: 'data/buildings.bin', roads: 'data/roads.json', water: 'data/water.json', nature: 'data/nature.json',
    labels: 'data/labels.json', routes: 'data/routes.json', terrain: 'data/terrain.bin',
  },
  sources: [
    '© OpenMapTiles © OpenFreeMap vector tiles (OpenStreetMap contributors, ODbL)',
    '© OpenStreetMap contributors (city wall & landmark geometries, ODbL)',
    'AWS Terrain Tiles / Mapzen Terrarium (elevation)',
  ],
  notes: [
    'Real building footprints and heights come from OpenStreetMap via OpenFreeMap at zoom 14.',
    'Low/mid-rise infill is procedurally generated inside OSM land-use polygons where OSM building coverage is sparse; it is illustrative urban fabric, not surveyed geometry.',
    'Landmark compounds are hand-built 3D models positioned at surveyed coordinates.',
  ],
};
await fsp.writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
await fsp.writeFile(path.join(ROOT, 'data', 'geodata-meta.json'), JSON.stringify({ stats, infillCounts, generatedAt: manifest.generatedAt }, null, 2));
console.log('[geodata] wrote', {
  buildings: buildings.length, buildingMB: (totalBytes / 1048576).toFixed(2), roads: roads.length,
  waterPolys: waterPolys.length, waterLines: waterLines.length, nature: naturePolys.length,
  pois: labelsJson.pois.length, roadLabels: roadLabels.length, places: labelsJson.places.length,
  routes: Object.fromEntries(Object.entries(routesOut).map(([k, v]) => [k, v.length])),
});
