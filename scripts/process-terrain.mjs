#!/usr/bin/env node
// Builds the compact heightmap used at runtime from Terrarium DEM tiles.
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import {
  DATA_BBOX, BASE_ELEVATION, DEM_ZOOM, DEM_SOURCE, USER_AGENT, worldBounds, project,
} from './lib/config.mjs';

const root = path.resolve(import.meta.dirname, '..');
const outFile = path.join(root, 'public', 'data', 'terrain.bin');
const COLS = Number(process.env.TERRAIN_COLS || 600);
const wb = worldBounds();
const widthM = wb.maxX - wb.minX;
const heightM = wb.maxZ - wb.minZ;
const ROWS = Math.round(((COLS - 1) * (heightM / widthM)) + 1);

const n = 2 ** DEM_ZOOM;
const x0f = ((DATA_BBOX.west + 180) / 360) * n;
const x1f = ((DATA_BBOX.east + 180) / 360) * n;
const y0f = ((1 - Math.asinh(Math.tan((DATA_BBOX.north * Math.PI) / 180)) / Math.PI) / 2) * n;
const y1f = ((1 - Math.asinh(Math.tan((DATA_BBOX.south * Math.PI) / 180)) / Math.PI) / 2) * n;
const tx0 = Math.floor(x0f), tx1 = Math.floor(x1f);
const ty0 = Math.floor(y0f), ty1 = Math.floor(y1f);

const tiles = new Map();
let downloaded = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let tx = tx0; tx <= tx1; tx++) {
  for (let ty = ty0; ty <= ty1; ty++) {
    const file = path.join(root, 'data', 'dem', String(tx), `${ty}.png`);
    if (!fsSync.existsSync(file)) {
      const url = `${DEM_SOURCE}/${DEM_ZOOM}/${tx}/${ty}.png`;
      let ok = false;
      for (let attempt = 1; attempt <= 4 && !ok; attempt++) {
        try {
          const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
          downloaded++; ok = true;
        } catch (err) { console.warn(`[terrain] dem ${tx}/${ty}: ${err.message}`); await sleep(500 * attempt); }
      }
      if (!ok) throw new Error(`missing DEM tile ${tx}/${ty}`);
    }
    const png = PNG.sync.read(await fs.readFile(file));
    tiles.set(`${tx}/${ty}`, png);
  }
}

function sampleRaw(lon, lat) {
  const xf = ((lon + 180) / 360) * n;
  const yf = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const tx = Math.floor(xf), ty = Math.floor(yf);
  const png = tiles.get(`${tx}/${ty}`);
  if (!png) return 0;
  const px = (xf - tx) * png.width;
  const py = (yf - ty) * png.height;
  const ix = Math.min(png.width - 2, Math.max(0, Math.floor(px)));
  const iy = Math.min(png.height - 2, Math.max(0, Math.floor(py)));
  const fx = Math.min(1, Math.max(0, px - ix));
  const fy = Math.min(1, Math.max(0, py - iy));
  const get = (x, y) => {
    const i = (y * png.width + x) * 4;
    return png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
  };
  const a = get(ix, iy), b = get(ix + 1, iy), c = get(ix, iy + 1), d = get(ix + 1, iy + 1);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

const heights = new Float32Array(COLS * ROWS);
let minH = Infinity, maxH = -Infinity, maxAt = null, baseSum = 0, hillCells = 0;
for (let r = 0; r < ROWS; r++) {
  const z = wb.minZ + (r / (ROWS - 1)) * heightM;
  const lat = DATA_BBOX.north - (r / (ROWS - 1)) * (DATA_BBOX.north - DATA_BBOX.south);
  for (let c = 0; c < COLS; c++) {
    const lon = DATA_BBOX.west + (c / (COLS - 1)) * (DATA_BBOX.east - DATA_BBOX.west);
    const raw = sampleRaw(lon, lat);
    // Normalize so the urban plain sits at y≈0 while hills (Purple Mountain, etc.) rise naturally.
    let h = raw - BASE_ELEVATION;
    h = h > 0 ? h : 0;
    heights[r * COLS + c] = h;
    if (h < minH) minH = h;
    if (h > maxH) { maxH = h; maxAt = [lon.toFixed(4), lat.toFixed(4), raw.toFixed(1)]; }
    baseSum += raw;
    if (h > 10) hillCells++;
  }
}

// Assemble binary: header + float32 heights
const headerSize = 4 + 4 * 4 + 5 * 4; // magic, version, cols, rows, minX,maxX,minZ,maxZ, baseElevation
const buf = Buffer.alloc(headerSize + heights.byteLength);
buf.write('NJT1', 0, 4, 'ascii');
buf.writeUInt32LE(1, 4);
buf.writeUInt32LE(COLS, 8);
buf.writeUInt32LE(ROWS, 12);
buf.writeFloatLE(wb.minX, 16);
buf.writeFloatLE(wb.maxX, 20);
buf.writeFloatLE(wb.minZ, 24);
buf.writeFloatLE(wb.maxZ, 28);
buf.writeFloatLE(BASE_ELEVATION, 32);
Buffer.from(heights.buffer, heights.byteOffset, heights.byteLength).copy(buf, headerSize);
await fs.mkdir(path.dirname(outFile), { recursive: true });
await fs.writeFile(outFile, buf);
const meta = {
  source: 'AWS Terrain Tiles (Mapzen Terrarium), zoom 13',
  generatedAt: new Date().toISOString(),
  cols: COLS, rows: ROWS, bounds: wb, baseElevation: BASE_ELEVATION,
  minHeight: minH, maxHeight: maxH, maxAt, averageRawElevation: +(baseSum / heights.length).toFixed(2),
  bytes: buf.length,
};
await fs.writeFile(path.join(root, 'data', 'terrain-meta.json'), JSON.stringify(meta, null, 2));
console.log(`[terrain] ${COLS}x${ROWS} grid, ${(buf.length / 1048576).toFixed(2)} MB, max height ${maxH.toFixed(1)}m at ${maxAt}, tiles ${tiles.size} (downloaded ${downloaded})`);
