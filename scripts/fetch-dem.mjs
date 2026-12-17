#!/usr/bin/env node
// Downloads Mapzen/AWS Terrarium elevation tiles (PNG) covering the Nanjing extent.
import fs from 'node:fs/promises';
import path from 'node:path';
import { BBOX, DEM_ZOOM, DEM_SOURCE, USER_AGENT, tileRange } from './lib/config.mjs';

const root = path.resolve(import.meta.dirname, '..');
const outDir = path.join(root, 'data', 'dem');
const range = tileRange(BBOX, DEM_ZOOM);
const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const tasks = [];
for (let x = range.x0; x <= range.x1; x++) for (let y = range.y0; y <= range.y1; y++) tasks.push([x, y]);
console.log(`[fetch-dem] ${tasks.length} DEM tiles @ z${DEM_ZOOM}`);

let index = 0, done = 0, downloaded = 0, cached = 0, failed = 0;
async function worker() {
  while (index < tasks.length) {
    const [x, y] = tasks[index++];
    const file = path.join(outDir, String(x), `${y}.png`);
    let ok = false;
    if (!force) {
      try { if ((await fs.stat(file)).size > 0) { cached++; ok = true; } } catch {}
    }
    if (!ok) {
      const url = `${DEM_SOURCE}/${DEM_ZOOM}/${x}/${y}.png`;
      let lastErr;
      for (let attempt = 1; attempt <= 4 && !ok; attempt++) {
        try {
          const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = Buffer.from(await res.arrayBuffer());
          await fs.mkdir(path.dirname(file), { recursive: true });
          await fs.writeFile(file, buf);
          downloaded++; ok = true;
        } catch (err) { lastErr = err; await sleep(400 * attempt * attempt); }
      }
      if (!ok) { failed++; console.error(`[fetch-dem] ${x}/${y}: ${lastErr?.message}`); }
    }
    done++;
    if (done % 20 === 0 || done === tasks.length) console.log(`[fetch-dem] ${done}/${tasks.length} (${downloaded} downloaded, ${cached} cached, ${failed} failed)`);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`[fetch-dem] done: ${downloaded} downloaded, ${cached} cached, ${failed} failed`);
if (failed) process.exitCode = 1;
