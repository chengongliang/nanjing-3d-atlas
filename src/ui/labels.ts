import * as THREE from 'three';
import type { LabelData } from '../types';
import type { Terrain } from '../city/Terrain';
import type { LandmarkManager, LandmarkRuntime } from '../landmarks';
import { LANDMARKS } from '../landmarks/definitions';

export interface Rect { x: number; y: number; w: number; h: number; }
const SERIF = '"Noto Serif SC Variable", "Noto Serif SC", serif';
const SANS = '"Noto Sans SC Variable", "Noto Sans SC", sans-serif';

// ---------------------------------------------------------------------------
// DOM labels for landmarks
// ---------------------------------------------------------------------------
interface LabelItem { rt: LandmarkRuntime; el: HTMLButtonElement; width: number; height: number; }
export class LandmarkLabels {
  private items: LabelItem[] = [];
  private _rects: Rect[] = [];
  private activeId: string | null = null;

  constructor(container: HTMLElement, manager: LandmarkManager, onSelect: (id: string) => void) {
    for (const rt of manager.runtimes) {
      const def = rt.def;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lm-label';
      btn.dataset.id = def.id;
      btn.dataset.cat = def.category;
      btn.setAttribute('aria-label', `查看 ${def.name}`);
      btn.innerHTML = `<span class="lm-cat-dot" aria-hidden="true"></span><span class="lm-name">${def.name}</span>`;
      btn.addEventListener('click', (ev) => { ev.stopPropagation(); onSelect(def.id); });
      btn.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      container.appendChild(btn);
      this.items.push({ rt, el: btn, width: 100, height: 27 });
    }
    // measure once fonts are ready; refresh lazily in update
  }

  setActive(id: string | null) {
    this.activeId = id;
    for (const it of this.items) it.el.classList.toggle('is-active', it.rt.def.id === id);
  }

  get visibleRects(): Rect[] { return this._rects; }

  update(camera: THREE.PerspectiveCamera, width: number, height: number, opts: { visible: boolean; mobile: boolean; tourActive: boolean }) {
    this._rects = [];
    const show = opts.visible && !opts.tourActive;
    if (!show) {
      for (const it of this.items) { it.el.classList.add('is-hidden'); it.el.tabIndex = -1; it.el.setAttribute('aria-hidden', 'true'); }
      return;
    }
    const v = new THREE.Vector3();
    interface Cand { it: LabelItem; x: number; y: number; dist: number; score: number; }
    const cands: Cand[] = [];
    for (const it of this.items) {
      const rt = it.rt;
      v.copy(rt.labelPos).project(camera);
      if (v.z < -1 || v.z > 1) { it.el.classList.add('is-hidden'); continue; }
      const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height;
      const dist = camera.position.distanceTo(rt.labelPos);
      const heightFactor = Math.max(0.38, Math.min(1, camera.position.y / 1100));
      const maxDist = Math.min(32000, 12000 + rt.def.labelHeight * 26) * heightFactor;
      const safeTop = opts.mobile ? 134 : 92;
      if (x < -20 || x > width + 20 || y < safeTop || y > height - 8 || dist > maxDist) { it.el.classList.add('is-hidden'); continue; }
      if (it.width <= 0 || it.width > 400 || it.width === 100) { const w = it.el.offsetWidth; if (w > 0) it.width = w; }
      const h = it.el.offsetHeight || it.height;
      const halfW = (it.width > 0 ? it.width : 96) / 2 + 4;
      if (x - halfW < 4 || x + halfW > width - 4) { it.el.classList.add('is-hidden'); continue; }
      const score = rt.def.labelHeight * 2.4 - dist * 0.55 + (opts.mobile ? rt.def.labelHeight * 0.8 : 0);
      cands.push({ it, x, y, dist, score });
    }
    cands.sort((a, b) => {
      if (a.it.rt.def.id === this.activeId) return -1;
      if (b.it.rt.def.id === this.activeId) return 1;
      return b.score - a.score;
    });
    const placed: Rect[] = [];
    const overlap = (r: Rect) => placed.some((p) => !(r.x + r.w < p.x || r.x > p.x + p.w || r.y + r.h < p.y || r.y > p.y + p.h));
    const maxCount = opts.mobile ? 8 : 22;
    let count = 0;
    for (const c of cands) {
      const w = Math.min(260, c.it.width || 96), h = 28;
      const rect: Rect = { x: c.x - w / 2 - 4, y: c.y - h - 4, w: w + 8, h: h + 6 };
      const isActive = c.it.rt.def.id === this.activeId;
      if (!isActive && (overlap(rect) || count >= maxCount)) { c.it.el.classList.add('is-hidden'); continue; }
      c.it.el.classList.remove('is-hidden');
      c.it.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      c.it.el.style.zIndex = isActive ? '4' : String(Math.round(3000 - c.dist));
      placed.push(rect); count++;
    }
    for (const it of this.items) {
      const hidden = it.el.classList.contains('is-hidden');
      it.el.tabIndex = hidden ? -1 : 0;
      if (hidden) it.el.setAttribute('aria-hidden', 'true'); else it.el.removeAttribute('aria-hidden');
    }
    this._rects = placed;
  }
}

// ---------------------------------------------------------------------------
// 2D canvas labels (roads, waters, districts, peaks, selected POIs)
// ---------------------------------------------------------------------------
type LabelKind = 'city' | 'island' | 'town' | 'quarter' | 'suburb' | 'water' | 'road' | 'peak' | 'park' | 'poi';
interface LabelCandidate {
  name: string; kind: LabelKind; x: number; y: number; z: number; priority: number; maxDist: number; minDist: number;
  size: number; family: string; weight: number; fill: string; halo: string; italic: boolean; letter: number; text: string;
}

const LANDMARK_NAMES = new Set(LANDMARKS.map((l) => l.name));
const isLandmarkLike = (name: string) => LANDMARKS.some((l) => l.name === name || l.name.includes(name) || name.includes(l.name));

function buildCandidates(data: LabelData, terrain: Terrain): LabelCandidate[] {
  const out: LabelCandidate[] = [];
  const add = (c: Omit<LabelCandidate, 'y'> & { yOverride?: number }) => {
    const y = c.yOverride !== undefined ? c.yOverride : terrain.heightAt(c.x, c.z) + 8;
    const { yOverride, ...rest } = c;
    out.push({ ...rest, y });
  };
  // Cities / islands / towns / quarters
  const order: Record<string, number> = { city: 0, island: 1, town: 2, quarter: 3, suburb: 4 };
  const places = (data.places as [string, string, number, number, number][]).filter((p) => p[1] in order && p[0] !== '南京市' && p[0] !== '南京');
  for (let i = places.length - 1; i >= 0; i--) if (isLandmarkLike(places[i][0])) places.splice(i, 1);
  places.sort((a, b) => (order[a[1]] - order[b[1]]) || ((a[4] ?? 9) - (b[4] ?? 9)) || a[0].length - b[0].length);
  let placeCount = 0;
  for (const [name, type, x, z, rank] of places) {
    if (placeCount++ > 64) break;
    const isCity = type === 'city'; const isIsland = type === 'island';
    const conf: Record<string, { size: number; priority: number; maxDist: number; fill: string }> = {
      city: { size: 15, priority: 92, maxDist: 27000, fill: '#2d2a24' },
      island: { size: 14, priority: 84, maxDist: 23000, fill: '#365a57' },
      town: { size: 13, priority: 66, maxDist: 17000, fill: '#3c372e' },
      quarter: { size: 12, priority: 54, maxDist: 12000, fill: '#494236' },
      suburb: { size: 11.5, priority: 46, maxDist: 9000, fill: '#514a3d' },
    };
    const c = conf[type];
    add({ name, text: name, kind: type as LabelKind, x, z, priority: c.priority - (rank ?? 5) * 0.3, maxDist: c.maxDist, minDist: 80, size: c.size, family: SERIF, weight: isCity || isIsland ? 700 : 600, fill: c.fill, halo: 'rgba(246,239,225,0.88)', italic: false, letter: isCity ? 3 : 2 });
  }
  // Waters
  const waterSet = new Set<string>();
  for (const [name, kind, x, z] of data.waters) {
    if (!name || name.length > 9 || waterSet.has(name)) continue;
    if (isLandmarkLike(name)) continue;
    waterSet.add(name);
    add({ name, text: name, kind: 'water', x, z, priority: 58, maxDist: 12000, minDist: 60, size: 11.5, family: SERIF, weight: 600, fill: '#2f6072', halo: 'rgba(244,240,228,0.85)', italic: true, letter: 1.5 });
  }
  // Peaks
  for (const [name, elev, x, z] of data.peaks) {
    add({ name, text: `▲ ${name}`, kind: 'peak', x, z, yOverride: elev + 2, priority: 76, maxDist: 30000, minDist: 100, size: 11, family: SERIF, weight: 600, fill: '#7a5f36', halo: 'rgba(246,239,224,0.8)', italic: false, letter: 1 });
  }
  // Parks
  for (const [name, x, z] of data.parks) {
    if (!name || name.length > 14) continue;
    if (isLandmarkLike(name)) continue;
    add({ name, text: name, kind: 'park', x, z, priority: 44, maxDist: 16000, minDist: 60, size: 11.5, family: SERIF, weight: 600, fill: '#3d684b', halo: 'rgba(244,240,225,0.82)', italic: false, letter: 1 });
  }
  // Roads — dedupe by name, keep biggest occurrence
  const roadBy = new Map<string, [number, number, number, number, number]>();
  for (const [name, cls, x, z, angle, length] of data.roads) {
    if (!name || name.length > 10 || cls > 4 || isLandmarkLike(name)) continue;
    const cur = roadBy.get(name);
    if (!cur || length > cur[4]) roadBy.set(name, [cls, x, z, angle, length]);
  }
  const roads = [...roadBy.entries()].sort((a, b) => a[1][0] - b[1][0] || b[1][4] - a[1][4]).slice(0, 130);
  for (const [name, [cls, x, z]] of roads) {
    const conf = [
      { size: 12, priority: 38, maxDist: 12000, fill: '#4b4436' },
      { size: 11.5, priority: 37, maxDist: 10000, fill: '#504837' },
      { size: 11, priority: 35, maxDist: 8000, fill: '#594f3d' },
      { size: 10.5, priority: 32, maxDist: 5600, fill: '#625845' },
      { size: 10, priority: 28, maxDist: 3600, fill: '#6a604b' },
    ][cls];
    add({ name, text: name, kind: 'road', x, z, yOverride: terrain.heightAt(x, z) + 15, priority: conf.priority, maxDist: conf.maxDist, minDist: 70, size: conf.size, family: SANS, weight: 500, fill: conf.fill, halo: 'rgba(246,240,227,0.76)', italic: false, letter: 1.5 });
  }
  // Selected POIs
  const poiKeywords = /大学|学院|医院|图书馆|美术馆|博物院|博物馆|大剧院|剧院|体育|会展|机场|火车站|南京站|南京南站|纪念馆|音乐台|总统府|朝天宫|静海寺/;
  const poiKinds: Record<string, number> = { museum: 64, college: 52, hospital: 46, library: 45, art_gallery: 43, theatre: 42, stadium: 42, sports_centre: 36, attraction: 40 };
  const seenPoi = new Set<string>();
  const pois = (data.pois as [string, string, number, number, number, string][]).filter((p) => (p[1] in poiKinds) && p[0].length <= 10 && poiKeywords.test(p[0]) && !isLandmarkLike(p[0]) && !seenPoi.has(p[0]) && seenPoi.add(p[0]));
  pois.sort((a, b) => (poiKinds[b[1]] - poiKinds[a[1]]) || a[0].length - b[0].length);
  for (const [name, kind, , x, z] of pois.slice(0, 34)) {
    add({ name, text: name, kind: 'poi', x, z, priority: 34, maxDist: 4200, minDist: 50, size: 11, family: SERIF, weight: 600, fill: '#4e4639', halo: 'rgba(245,239,226,0.8)', italic: false, letter: 1 });
  }
  return out;
}

export class MapLabels {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private candidates: LabelCandidate[];
  private lastDraw = 0;
  private lastVisible = true;
  private cssW = 0; private cssH = 0;

  constructor(canvas: HTMLCanvasElement, data: LabelData, terrain: Terrain) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.candidates = buildCandidates(data, terrain);
  }

  setVisible(v: boolean) { if (v !== this.lastVisible) { this.lastVisible = v; this.lastDraw = 0; if (!v) this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); } }

  update(camera: THREE.PerspectiveCamera, width: number, height: number, opts: { visible: boolean; reserve?: Rect[]; mobile?: boolean; tourActive?: boolean }) {
    const now = performance.now();
    const force = !this.lastVisible || this.lastVisible !== (opts.visible && !opts.tourActive);
    if (force) this.lastDraw = 0;
    this.lastVisible = opts.visible && !opts.tourActive;
    if (!opts.visible || opts.tourActive) { if (this.lastDraw !== -1) { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); this.lastDraw = -1; } return; }
    if (!force && now - this.lastDraw < 75) return;
    this.lastDraw = now;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (this.cssW !== width || this.cssH !== height) {
      this.cssW = width; this.cssH = height;
      this.canvas.width = Math.max(1, Math.round(width * dpr)); this.canvas.height = Math.max(1, Math.round(height * dpr));
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const v = new THREE.Vector3();
    const occupied: Rect[] = (opts.reserve ?? []).slice();
    interface DrawItem { c: LabelCandidate; x: number; y: number; dist: number; width: number; }
    const items: DrawItem[] = [];
    const safeTop = opts.mobile ? 134 : 92;
    const heightFactor = Math.max(0.42, Math.min(1, camera.position.y / 1400));
    for (const c of this.candidates) {
      if (opts.mobile && (c.kind === 'poi' || (c.kind === 'road' && c.priority < 36))) continue;
      v.set(c.x, c.y, c.z).project(camera);
      if (v.z < -1 || v.z > 1) continue;
      const dist = camera.position.distanceTo(new THREE.Vector3(c.x, c.y, c.z));
      if (dist > c.maxDist * heightFactor || dist < c.minDist) continue;
      const x = (v.x * 0.5 + 0.5) * width, y = (-v.y * 0.5 + 0.5) * height;
      if (x < 54 || x > width - 54 || y < safeTop || y > height - 26) continue;
      // screen-space priority: prefer nearer labels
      const score = c.priority - dist / Math.max(700, c.maxDist) * 22;
      (c as LabelCandidate & { _score?: number })._score = score;
      ctx.font = `${c.italic ? 'italic ' : ''}${c.weight} ${c.size}px ${c.family}`;
      (ctx as any).letterSpacing = `${c.letter}px`;
      const w = ctx.measureText(c.text).width + c.letter * c.text.length;
      items.push({ c, x, y, dist, width: w });
    }
    items.sort((a, b) => ((b.c as any)._score - (a.c as any)._score));
    const overlap = (r: Rect) => occupied.some((p) => !(r.x + r.w < p.x || r.x > p.x + p.w || r.y + r.h < p.y || r.y > p.y + p.h));
    let drawn = 0; const maxLabels = opts.mobile ? 24 : 70;
    for (const it of items) {
      if (drawn >= maxLabels) break;
      const c = it.c;
      const w = it.width, h = c.size + 4;
      const rect: Rect = { x: it.x - w / 2 - 6, y: it.y - h / 2 - 3, w: w + 12, h: h + 6 };
      if (overlap(rect)) continue;
      occupied.push(rect); drawn++;
      const alpha = 1;
      ctx.globalAlpha = alpha;
      ctx.font = `${c.italic ? 'italic ' : ''}${c.weight} ${c.size}px ${c.family}`;
      (ctx as any).letterSpacing = `${c.letter}px`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.strokeStyle = c.halo; ctx.lineWidth = Math.max(2.8, c.size * 0.34);
      ctx.strokeText(c.text, it.x, it.y);
      ctx.fillStyle = c.fill;
      ctx.fillText(c.text, it.x, it.y);
    }
    ctx.globalAlpha = 1;
    (ctx as any).letterSpacing = '0px';
  }
}
