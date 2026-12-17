#!/usr/bin/env node
// Downloads OpenFreeMap vector tiles (OpenMapTiles schema, zoom 14) for the Nanjing extent.
import fs from 'node:fs/promises';
import path from 'node:path';
import { BBOX, TILE_ZOOM, TILE_SOURCE, USER_AGENT, tileRange } from './lib/config.mjs';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'data', 'tiles', String(TILE_ZOOM));
const concurrency = Number(process.env.CONCURRENCY || 12);
const range = tileRange(BBOX, TILE_ZOOM);
const force = process.argv.includes('--force');

async function resolveTemplate() {
  try {
    const res = await fetch(TILE_SOURCE, { headers: { 'user-agent': USER_AGENT } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const meta = await res.json();
    const template = meta.tiles?.[0];
    if (!template) throw new Error('no tile template');
    // Pin the resolved tile path for reproducibility.
    await fs.writeFile(
      path.join(root, 'data', 'tile-source.json'),
      JSON.stringify({ template, fetchedAt: new Date().toISOString(), attribution: '© OpenFreeMap © OpenMapTiles © OpenStreetMap contributors' }, null, 2),
    );
    return template;
  } catch (err) {
    console.warn('[fetch-tiles] metadata failed, falling back to cached/source template:', err.message);
    try {
      const cached = JSON.parse(await fs.readFile(path.join(root, 'data', 'tile-source.json'), 'utf8'));
      return cached.template;
    } catch {
      return `${TILE_SOURCE}/20261122_124456_pt/{z}/{x}/{y}.pbf`;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function downloadTile(template, x, y) {
  const url = template.replace('{z}', TILE_ZOOM).replace('{x}', x).replace('{y}', y);
  const file = path.join(outDir, String(x), `${y}.pbf`);
  if (!force) {
    try {
      const st = await fs.stat(file);
      if (st.size > 0) return { skipped: true, bytes: st.size };
    } catch {}
  }
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
      if (res.status === 404) {
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, Buffer.alloc(0));
        return { empty: true, bytes: 0 };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, buf);
      return { bytes: buf.length };
    } catch (err) {
      lastErr = err;
      await sleep(500 * attempt * attempt + Math.random() * 300);
    }
  }
  throw new Error(`tile ${x}/${y}: ${lastErr?.message}`);
}

const template = await resolveTemplate();
const tasks = [];
for (let x = range.x0; x <= range.x1; x++) for (let y = range.y0; y <= range.y1; y++) tasks.push([x, y]);
console.log(`[fetch-tiles] ${tasks.length} tiles @ z${TILE_ZOOM} (${range.x0}-${range.x1}, ${range.y0}-${range.y1})`);
console.log(`[fetch-tiles] template: ${template}`);

let index = 0, done = 0, skipped = 0, empty = 0, totalBytes = 0, failed = 0;
const started = Date.now();
async function worker() {
  while (index < tasks.length) {
    const [x, y] = tasks[index++];
    try {
      const r = await downloadTile(template, x, y);
      if (r.skipped) skipped++;
      if (r.empty) empty++;
      totalBytes += r.bytes;
    } catch (err) {
      failed++;
      console.error('[fetch-tiles]', err.message);
    }
    done++;
    if (done % 25 === 0 || done === tasks.length) {
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`[fetch-tiles] ${done}/${tasks.length} tiles, ${(totalBytes / 1048576).toFixed(1)} MB downloaded, ${skipped} cached, ${failed} failed (${secs}s)`);
    }
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));
await fs.writeFile(
  path.join(root, 'data', 'tile-fetch.json'),
  JSON.stringify({ zoom: TILE_ZOOM, range, completed: done, skipped, empty, failed, downloadedBytes: totalBytes, finishedAt: new Date().toISOString() }, null, 2),
);
console.log(`[fetch-tiles] done: ${done - failed}/${tasks.length} ok, ${skipped} cached, ${failed} failed, ${(totalBytes / 1048576).toFixed(1)} MB in ${((Date.now() - started) / 1000).toFixed(1)}s`);
if (failed > 0) process.exitCode = 1;
