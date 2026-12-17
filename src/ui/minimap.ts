import * as THREE from 'three';
import type { Manifest, NatureData, RoadData, WallData, WaterData } from '../types';

export interface MinimapLandmark { id: string; name: string; x: number; z: number; }
export interface MinimapData { manifest: Manifest; roads: RoadData; water: WaterData; nature: NatureData; wall: WallData; landmarks: MinimapLandmark[]; }

const SIZE = 440;
// Regional window covering the main city and all current landmarks (x east, z south)
const BOUNDS = { minX: -12400, maxX: 14200, minZ: -14200, maxZ: 13200 };

function makeMapper() {
  const w = BOUNDS.maxX - BOUNDS.minX, h = BOUNDS.maxZ - BOUNDS.minZ;
  const pad = 16; const scale = Math.min((SIZE - pad * 2) / w, (SIZE - pad * 2) / h);
  const offX = (SIZE - w * scale) / 2, offY = (SIZE - h * scale) / 2;
  return {
    scale,
    x: (wx: number) => offX + (wx - BOUNDS.minX) * scale,
    y: (wz: number) => offY + (wz - BOUNDS.minZ) * scale,
    invX: (px: number) => (px - offX) / scale + BOUNDS.minX,
    invY: (py: number) => (py - offY) / scale + BOUNDS.minZ,
  };
}

export class Minimap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement;
  private map = makeMapper();
  private landmarks: MinimapLandmark[];
  private onPick: (x: number, z: number) => void;
  private selectedId: string | null = null;

  constructor(canvas: HTMLCanvasElement, data: MinimapData, onPick: (x: number, z: number) => void) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d')!;
    this.landmarks = data.landmarks; this.onPick = onPick;
    this.bg = document.createElement('canvas'); this.bg.width = SIZE; this.bg.height = SIZE;
    this.drawBackground(data);
    canvas.addEventListener('click', (ev) => {
      const r = canvas.getBoundingClientRect();
      const px = (ev.clientX - r.left) / r.width * SIZE, py = (ev.clientY - r.top) / r.height * SIZE;
      this.onPick(this.map.invX(px), this.map.invY(py));
    });
  }

  setSelected(id: string | null) { this.selectedId = id; }

  private drawBackground(data: MinimapData) {
    const ctx = this.bg.getContext('2d')!;
    const m = this.map;
    const g = ctx.createRadialGradient(SIZE * 0.45, SIZE * 0.4, 40, SIZE * 0.5, SIZE * 0.5, SIZE * 0.75);
    g.addColorStop(0, '#f0e7d4'); g.addColorStop(1, '#dfd2b8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.lineJoin = 'round';
    // water polygons
    for (const [k, outer, holes] of data.water.polys) {
      const n = outer.length / 2; if (n < 3) continue;
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (let i = 0; i < outer.length; i += 2) { minx = Math.min(minx, outer[i]); maxx = Math.max(maxx, outer[i]); minz = Math.min(minz, outer[i + 1]); maxz = Math.max(maxz, outer[i + 1]); }
      if (maxx < BOUNDS.minX || minx > BOUNDS.maxX || maxz < BOUNDS.minZ || minz > BOUNDS.maxZ) continue;
      if ((maxx - minx) * (maxz - minz) < 1400) continue;
      ctx.beginPath();
      for (let i = 0; i < outer.length; i += 2) { const x = m.x(outer[i]), y = m.y(outer[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath();
      for (const hole of holes) {
        if (hole.length < 6) continue;
        for (let i = 0; i < hole.length; i += 2) { const x = m.x(hole[i]), y = m.y(hole[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.closePath();
      }
      ctx.fillStyle = k === 0 ? 'rgba(72, 121, 141, 0.62)' : k === 1 ? 'rgba(82, 135, 155, 0.56)' : 'rgba(86, 138, 156, 0.5)';
      ctx.fill('evenodd');
    }
    // waterways
    ctx.strokeStyle = 'rgba(76, 128, 148, 0.55)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
    for (const [, flat] of data.water.lines) {
      if (flat.length < 4) continue;
      ctx.beginPath();
      for (let i = 0; i < flat.length; i += 2) { const x = m.x(flat[i]), y = m.y(flat[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // large green areas
    const parks: { pts: number[]; area: number }[] = [];
    for (const [k, outer] of data.nature.polys) {
      if (k > 7 && k !== 10) continue;
      const n = outer.length / 2; if (n < 3) continue;
      let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
      for (let i = 0; i < outer.length; i += 2) { minx = Math.min(minx, outer[i]); maxx = Math.max(maxx, outer[i]); minz = Math.min(minz, outer[i + 1]); maxz = Math.max(maxz, outer[i + 1]); }
      if (maxx < BOUNDS.minX || minx > BOUNDS.maxX || maxz < BOUNDS.minZ || minz > BOUNDS.maxZ) continue;
      const area = (maxx - minx) * (maxz - minz);
      if (area > 50000) parks.push({ pts: outer, area });
    }
    parks.sort((a, b) => b.area - a.area);
    ctx.fillStyle = 'rgba(96, 128, 86, 0.18)';
    for (const p of parks.slice(0, 220)) {
      ctx.beginPath();
      for (let i = 0; i < p.pts.length; i += 2) { const x = m.x(p.pts[i]), y = m.y(p.pts[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath(); ctx.fill();
    }
    // roads by class
    const classStyles = [
      { color: 'rgba(156, 112, 72, 0.74)', width: 2.0 }, { color: 'rgba(167, 124, 84, 0.66)', width: 1.7 },
      { color: 'rgba(176, 139, 100, 0.56)', width: 1.35 }, { color: 'rgba(160, 137, 108, 0.48)', width: 1.05 },
      { color: 'rgba(144, 127, 104, 0.4)', width: 0.8 },
    ];
    for (let cls = 0; cls <= 4; cls++) {
      ctx.beginPath(); ctx.strokeStyle = classStyles[cls].color; ctx.lineWidth = classStyles[cls].width;
      for (const [c, , flat] of data.roads.items) {
        if (c !== cls || flat.length < 4) continue;
        let inside = false;
        for (let i = 0; i < flat.length; i += 2) { if (flat[i] > BOUNDS.minX - 500 && flat[i] < BOUNDS.maxX + 500 && flat[i + 1] > BOUNDS.minZ - 500 && flat[i + 1] < BOUNDS.maxZ + 500) { inside = true; break; } }
        if (!inside) continue;
        for (let i = 0; i < flat.length; i += 2) { const x = m.x(flat[i]), y = m.y(flat[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      }
      ctx.stroke();
    }
    // city wall
    if (data.wall.loop.length >= 4) {
      ctx.beginPath();
      for (let i = 0; i < data.wall.loop.length; i += 2) { const x = m.x(data.wall.loop[i]), y = m.y(data.wall.loop[i + 1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
      ctx.closePath();
      ctx.fillStyle = 'rgba(137, 58, 44, 0.055)'; ctx.fill();
      ctx.strokeStyle = 'rgba(126, 45, 33, 0.82)'; ctx.lineWidth = 1.7; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(114, 86, 45, 0.28)'; ctx.lineWidth = 1; ctx.strokeRect(7.5, 7.5, SIZE - 15, SIZE - 15);
    // landmark dots
    for (const lm of this.landmarks) {
      const x = m.x(lm.x), y = m.y(lm.z);
      ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fillStyle = '#8f2b1f'; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, 4.4, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(244, 232, 209, 0.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // graticule ticks
    ctx.strokeStyle = 'rgba(90, 70, 40, 0.18)'; ctx.lineWidth = 0.8;
    for (let i = 0; i <= 4; i++) {
      const v = 24 + i * (SIZE - 48) / 4;
      ctx.beginPath(); ctx.moveTo(v, 8); ctx.lineTo(v, 15); ctx.moveTo(8, v); ctx.lineTo(15, v); ctx.moveTo(v, SIZE - 8); ctx.lineTo(v, SIZE - 15); ctx.moveTo(SIZE - 8, v); ctx.lineTo(SIZE - 15, v); ctx.stroke();
    }
  }

  /** Redraws the camera position and view cone overlay. */
  update(camera: THREE.PerspectiveCamera, target: THREE.Vector3) {
    const ctx = this.ctx; const m = this.map;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(this.bg, 0, 0);
    const cx = Math.max(6, Math.min(SIZE - 6, m.x(camera.position.x)));
    const cy = Math.max(6, Math.min(SIZE - 6, m.y(camera.position.z)));
    // view heading on the map: from camera to orbit target
    let dx = target.x - camera.position.x, dz = target.z - camera.position.z;
    const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
    const halfFov = 23 * Math.PI / 180;
    const range = 150;
    const drawRay = (ang: number, alpha: number) => {
      const c = Math.cos(ang), s = Math.sin(ang);
      const ex = m.x(camera.position.x + (dx * c - dz * s) * range);
      const ey = m.y(camera.position.z + (dx * s + dz * c) * range);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey);
      ctx.strokeStyle = `rgba(157, 47, 34, ${alpha})`; ctx.lineWidth = 1.1; ctx.stroke();
    };
    // wedge fill
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let i = 0; i <= 8; i++) {
      const ang = -halfFov + (i / 8) * halfFov * 2;
      const c = Math.cos(ang), s = Math.sin(ang);
      const ex = m.x(camera.position.x + (dx * c - dz * s) * range);
      const ey = m.y(camera.position.z + (dx * s + dz * c) * range);
      if (i === 0) ctx.lineTo(ex, ey); else ctx.lineTo(ex, ey);
    }
    ctx.closePath(); ctx.fillStyle = 'rgba(157, 47, 34, 0.14)'; ctx.fill();
    drawRay(-halfFov, 0.55); drawRay(halfFov, 0.55);
    // camera marker
    ctx.beginPath(); ctx.arc(cx, cy, 6.2, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(157, 47, 34, 0.32)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 3.2, 0, Math.PI * 2); ctx.fillStyle = '#f6ecd8'; ctx.fill();
    ctx.strokeStyle = '#8f2b1f'; ctx.lineWidth = 1.8; ctx.stroke();
    // selected landmark
    if (this.selectedId) {
      const lm = this.landmarks.find((l) => l.id === this.selectedId);
      if (lm) {
        const x = m.x(lm.x), y = m.y(lm.z);
        ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(195, 160, 91, 0.95)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#9d2f22'; ctx.fill();
        ctx.strokeStyle = '#fff0d2'; ctx.lineWidth = 1.2; ctx.stroke();
      }
    }
    // outer ring vignette
    const ring = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.34, SIZE / 2, SIZE / 2, SIZE * 0.58);
    ring.addColorStop(0, 'rgba(30, 20, 8, 0)'); ring.addColorStop(1, 'rgba(30, 20, 8, 0.22)');
    ctx.fillStyle = ring; ctx.fillRect(0, 0, SIZE, SIZE);
  }
}
