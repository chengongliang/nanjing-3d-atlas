import * as THREE from 'three';
import type { Terrain } from '../city/Terrain';
import type { LabelData, Quality } from '../types';
import type { LandmarkManager, LandmarkRuntime } from '../landmarks';
import { LANDMARKS, TOUR_LANDMARKS } from '../landmarks/definitions';
import type { LandmarkCategory, LandmarkDef } from '../landmarks/types';
import { LandmarkLabels, MapLabels } from './labels';
import { Minimap, type MinimapData } from './minimap';
import { SearchIndex, type SearchEntry } from './search';
import { formatHour, shichen } from './format';
import { describeHour } from '../core/SkySystem';

export interface AppUICallbacks {
  setHour(hour: number): void;
  setAutoTime(on: boolean): void;
  setRain(on: boolean): void;
  setLayer(key: string, on: boolean): void;
  setQuality(q: Quality): void;
  flyToLandmark(rt: LandmarkRuntime, duration?: number): void;
  flyToEntry(entry: SearchEntry): void;
  flyToWorldPoint(x: number, z: number): void;
  flyHome(): void;
  getViewPose(): ViewPose;
  flyToView(position: [number, number, number], target: [number, number, number], duration?: number): void;
}

export interface AppUIOptions {
  manager: LandmarkManager;
  labelsData: LabelData;
  minimapData: MinimapData;
  terrain: Terrain;
  callbacks: AppUICallbacks;
  initialQuality?: Quality;
}

interface LayerState { landmarks: boolean; buildings: boolean; roads: boolean; water: boolean; nature: boolean; wall: boolean; labels: boolean; }
export interface ViewPose { position: [number, number, number]; target: [number, number, number]; }
const CATEGORIES: LandmarkCategory[] = ['古迹', '山水', '现代', '文博'];
const PRESET_HOURS = [6.4, 12.6, 18.4, 20.6];
const TOUR_STOP_SECONDS = 9.2;
const SEARCH_ICON: Record<string, string> = { landmark: '胜', place: '城', road: '路', water: '水', poi: '馆', peak: '峰', park: '园' };
const LAYER_KEYS: (keyof LayerState)[] = ['landmarks', 'buildings', 'roads', 'water', 'nature', 'wall', 'labels'];

function parseViewParam(raw: string | null): ViewPose | null {
  if (!raw) return null;
  const parts = raw.split(',').map(Number);
  if (parts.length !== 6 || parts.some((n) => !Number.isFinite(n))) return null;
  return { position: [parts[0], parts[1], parts[2]], target: [parts[3], parts[4], parts[5]] };
}

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`[AppUI] missing element #${id}`);
  return e as T;
}
function pad2(n: number) { return String(n).padStart(2, '0'); }

export class AppUI {
  private manager: LandmarkManager;
  private callbacks: AppUICallbacks;
  private labels: LandmarkLabels;
  private mapLabels: MapLabels;
  private minimap: Minimap;
  private search: SearchIndex;

  // DOM
  private than = (() => {
    const cache = new Map<string, HTMLElement>();
    return (id: string) => { let e = cache.get(id); if (!e) { e = el(id); cache.set(id, e); } return e; };
  })();

  // state
  private selectedId: string | null = null;
  private category: '全部' | LandmarkCategory = '全部';
  private hour = 16.2;
  private autoTime = false;
  private rain = false;
  private uiHidden = false;
  private layers: LayerState = { landmarks: true, buildings: true, roads: true, water: true, nature: true, wall: true, labels: true };
  private quality: Quality = 'balanced';
  private searchEntries: SearchEntry[] = [];
  private searchActive = -1;
  private searchTimer: number | undefined;
  private searchOpen = false;
  private toastTimer: number | undefined;
  private mobilePanel: string | null = null;
  private tourActive = false;
  private tourIndex = 0;
  private tourElapsed = 0;
  private tourPaused = false;
  private tourPrev: { hour: number; auto: boolean } | null = null;
  private minimapTimer = 0;
  private lastHourUi = -999;
  private firstSync = true;

  constructor(opts: AppUIOptions) {
    this.manager = opts.manager; this.callbacks = opts.callbacks;
    this.search = new SearchIndex(opts.labelsData);
    this.labels = new LandmarkLabels(el('labelLayer'), opts.manager, (id) => this.openLandmark(id, true));
    this.mapLabels = new MapLabels(el('mapLabels') as HTMLCanvasElement, opts.labelsData, opts.terrain);
    this.minimap = new Minimap(el('minimap') as HTMLCanvasElement, opts.minimapData, (x, z) => this.onMinimapPick(x, z));
    this.quality = opts.initialQuality ?? 'balanced';
    this.buildLandmarkList();
    this.bindControls();
    this.bindSearch();
    this.bindKeyboard();
    this.syncHour(16.2);
    this.setQualityLabel(this.quality);
    for (const b of document.querySelectorAll<HTMLButtonElement>('#qualitySeg button')) b.classList.toggle('active', b.dataset.quality === this.quality);
    this.updateAllLayersLabel();
    // The minimap window spans ~27 km across. A 5 km scale bar is 34 CSS pixels.
    el('scaleText').textContent = '5 km'; el('scaleLine').style.width = '34px';
  }

  // ------------------------------------------------------------------ shareable state
  /** Restore landmark, camera pose, hour, render quality and hidden layers from the URL. */
  restoreFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const hourRaw = params.get('h');
    if (hourRaw !== null) {
      const h = Number(hourRaw);
      if (Number.isFinite(h)) {
        const value = ((h % 24) + 24) % 24;
        this.callbacks.setHour(value);
        this.syncHour(value, true);
      }
    }
    const q = params.get('q');
    if (q === 'low' || q === 'balanced' || q === 'high') this.applyQualityUi(q);
    if (params.get('rain') === '1') {
      this.rain = true;
      (el('rainToggle') as HTMLInputElement).checked = true;
      this.callbacks.setRain(true);
    }
    const hidden = new Set((params.get('hide') ?? '').split(',').map((s) => s.trim()).filter(Boolean));
    for (const key of LAYER_KEYS) {
      const on = !hidden.has(key);
      if (this.layers[key] !== on) {
        this.layers[key] = on;
        (el(`layer-${key}`) as HTMLInputElement).checked = on;
        this.callbacks.setLayer(key, on);
      }
    }
    this.updateAllLayersLabel();

    const view = parseViewParam(params.get('view'));
    const lm = params.get('lm');
    if (lm && this.manager.byId(lm)) {
      this.openLandmark(lm, true);
      if (view) {
        this.callbacks.flyToView(view.position, view.target, 0);
        this.syncUrl({ includeView: true });
      }
    } else if (view) {
      this.callbacks.flyToView(view.position, view.target, 0);
    }
  }

  private applyQualityUi(q: Quality) {
    this.quality = q;
    this.callbacks.setQuality(q);
    this.setQualityLabel(q);
    for (const b of document.querySelectorAll<HTMLButtonElement>('#qualitySeg button')) b.classList.toggle('active', b.dataset.quality === q);
  }

  /**
   * Keep the address bar in sync with shareable state. Camera pose is only
   * written when copying a link, so ordinary state edits stay tidy and the
   * last shared pose is preserved until a new landmark is opened.
   */
  private syncUrl(opts: { includeView?: boolean; dropView?: boolean } = {}) {
    if (this.tourActive) return;
    const url = new URL(window.location.href);
    const q = url.searchParams;
    if (this.selectedId) q.set('lm', this.selectedId); else q.delete('lm');
    if (Math.abs(this.hour - 16.2) > 0.005 || opts.includeView) q.set('h', String(Number(this.hour.toFixed(2))));
    else q.delete('h');
    if (this.quality !== 'balanced') q.set('q', this.quality); else q.delete('q');
    if (this.rain) q.set('rain', '1'); else q.delete('rain');
    const hidden = LAYER_KEYS.filter((k) => !this.layers[k]);
    if (hidden.length) q.set('hide', hidden.join(',')); else q.delete('hide');
    if (opts.includeView) {
      const pose = this.callbacks.getViewPose();
      const f = (n: number) => String(Number(n.toFixed(1)));
      q.set('view', [...pose.position.map(f), ...pose.target.map(f)].join(','));
    } else if (opts.dropView) {
      q.delete('view');
    }
    const next = `${url.pathname}${url.search}${url.hash}`.replace(/%2C/gi, ',');
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next !== current) history.replaceState(null, '', next);
  }

  private async copyShareLink() {
    if (this.tourActive) { this.toast('导览中暂不复制链接，请先退出导览'); return; }
    this.syncUrl({ includeView: true });
    const text = window.location.href;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); copied = true; }
    } catch { copied = false; }
    if (!copied) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      ta.remove();
    }
    this.toast(copied ? '已复制当前视角链接' : '复制失败，请手动复制地址栏链接');
  }

  // ------------------------------------------------------------------ list & detail
  private buildLandmarkList() {
    const list = el('landmarkList'); list.textContent = '';
    LANDMARKS.forEach((def, i) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'lm-item'; btn.dataset.id = def.id; btn.dataset.cat = def.category; btn.setAttribute('role', 'listitem');
      btn.setAttribute('aria-label', `${def.name}，${def.category}，${def.era}`);
      const idx = document.createElement('span'); idx.className = 'lm-idx'; idx.textContent = pad2(i + 1);
      const body = document.createElement('span'); body.className = 'lm-body';
      const strong = document.createElement('strong'); strong.textContent = def.name;
      const small = document.createElement('small'); small.textContent = def.tags.slice(0, 3).join(' · ');
      body.append(strong, small);
      const cat = document.createElement('span'); cat.className = 'lm-cat'; cat.textContent = def.category;
      const arrow = document.createElement('span'); arrow.className = 'lm-arrow'; arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '→';
      btn.append(idx, body, cat, arrow);
      btn.addEventListener('click', () => this.openLandmark(def.id, true));
      list.appendChild(btn);
    });
    this.refreshCategory();
  }

  private refreshCategory() {
    const items = Array.from(document.querySelectorAll<HTMLButtonElement>('#landmarkList .lm-item'));
    let count = 0;
    for (const item of items) {
      const show = this.category === '全部' || item.dataset.cat === this.category;
      item.hidden = !show; if (show) count++;
    }
    el('landmarkCount').textContent = `${count} 处`;
  }

  openLandmark(id: string, fly: boolean) {
    const rt = this.manager.byId(id); if (!rt) return;
    if (this.tourActive) return;
    this.selectedId = id; this.labels.setActive(id); this.minimap.setSelected(id);
    const def = rt.def;
    el('detailCategory').textContent = def.category;
    el('detailEra').textContent = def.era;
    el('detailName').textContent = def.name;
    el('detailEn').textContent = def.en;
    const tags = el('detailTags'); tags.textContent = '';
    for (const t of def.tags) { const s = document.createElement('span'); s.textContent = t; tags.appendChild(s); }
    el('detailSummary').textContent = def.summary;
    const desc = el('detailDescription'); desc.textContent = '';
    for (const p of def.description) { const pEl = document.createElement('p'); pEl.textContent = p; desc.appendChild(pEl); }
    const facts = el('detailFacts'); facts.textContent = '';
    for (const f of def.facts) {
      const wrap = document.createElement('div'); wrap.className = 'fact';
      const dt = document.createElement('dt'); dt.textContent = f.label;
      const dd = document.createElement('dd'); dd.textContent = f.value;
      wrap.append(dt, dd); facts.appendChild(wrap);
    }
    const idx = LANDMARKS.indexOf(def);
    el('detailIndex').textContent = `${pad2(idx + 1)} / ${pad2(LANDMARKS.length)}`;
    el('detailPanel').hidden = false; el('panelExplore').hidden = true;
    document.body.classList.add('detail-open');
    this.markListActive();
    if (fly) { this.callbacks.flyToLandmark(rt); this.closeMobilePanels(); this.onMobileOpen('detail'); }
    this.syncUrl({ dropView: true });
  }

  private markListActive() {
    for (const item of document.querySelectorAll<HTMLButtonElement>('#landmarkList .lm-item')) {
      item.classList.toggle('is-active', item.dataset.id === this.selectedId);
    }
  }

  private closeDetail() {
    if (this.tourActive) return;
    el('detailPanel').hidden = true; el('panelExplore').hidden = false;
    document.body.classList.remove('detail-open');
    this.selectedId = null; this.labels.setActive(null); this.minimap.setSelected(null);
    this.markListActive();
    this.syncUrl({ dropView: true });
  }

  private navLandmark(dir: number) {
    if (!this.selectedId) return;
    const filtered = this.category === '全部' ? LANDMARKS : LANDMARKS.filter((l) => l.category === this.category);
    const list = filtered.some((l) => l.id === this.selectedId) ? filtered : LANDMARKS;
    const i = list.findIndex((l) => l.id === this.selectedId); if (i < 0) return;
    const next = list[(i + dir + list.length) % list.length];
    this.openLandmark(next.id, true);
  }

  // ------------------------------------------------------------------ controls
  private bindControls() {
    // category chips
    el('categoryChips').addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('.chip'); if (!btn) return;
      this.category = (btn.dataset.cat as '全部' | LandmarkCategory) ?? '全部';
      for (const chip of document.querySelectorAll<HTMLButtonElement>('#categoryChips .chip')) {
        const active = chip === btn; chip.classList.toggle('active', active); chip.setAttribute('aria-selected', active ? 'true' : 'false');
      }
      this.refreshCategory();
    });
    // detail controls
    el('detailBack').addEventListener('click', () => this.closeDetail());
    el('btnFly').addEventListener('click', () => { if (this.selectedId) { const rt = this.manager.byId(this.selectedId); if (rt) this.callbacks.flyToLandmark(rt); } });
    el('btnPrev').addEventListener('click', () => this.navLandmark(-1));
    el('btnNext').addEventListener('click', () => this.navLandmark(1));
    // time
    const slider = el('timeSlider') as HTMLInputElement;
    slider.addEventListener('input', () => {
      const v = Number(slider.value);
      this.disableAuto();
      this.callbacks.setHour(v); this.syncHour(v, true);
      this.syncUrl();
    });
    for (const preset of document.querySelectorAll<HTMLButtonElement>('.preset')) {
      preset.addEventListener('click', () => {
        const h = Number(preset.dataset.hour); if (!Number.isFinite(h)) return;
        this.disableAuto(); this.callbacks.setHour(h); this.syncHour(h, true);
        this.syncUrl();
      });
    }
    const auto = el('autoTime') as HTMLInputElement;
    auto.checked = false;
    auto.addEventListener('change', () => {
      this.autoTime = auto.checked; this.callbacks.setAutoTime(this.autoTime);
      this.toast(this.autoTime ? '时间开始流转 · 一日看尽金陵' : '时间流转已暂停');
      this.syncUrl();
    });
    const rain = el('rainToggle') as HTMLInputElement;
    rain.checked = false;
    rain.addEventListener('change', () => { this.setRain(rain.checked); });
    // layers
    for (const key of LAYER_KEYS) {
      const input = el(`layer-${key}`) as HTMLInputElement;
      input.addEventListener('change', () => { this.layers[key] = input.checked; this.callbacks.setLayer(key, input.checked); this.updateAllLayersLabel(); this.syncUrl(); });
    }
    el('btnAllLayers').addEventListener('click', () => {
      const allOn = LAYER_KEYS.every((k) => this.layers[k]);
      const target = !allOn;
      for (const key of LAYER_KEYS) {
        this.layers[key] = target; const input = el(`layer-${key}`) as HTMLInputElement; input.checked = target; this.callbacks.setLayer(key, target);
      }
      this.updateAllLayersLabel();
      this.syncUrl();
    });
    // quality
    for (const btn of document.querySelectorAll<HTMLButtonElement>('#qualitySeg button')) {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality as Quality;
        this.applyQualityUi(q);
        this.syncUrl();
      });
    }
    // topbar
    el('btnHome').addEventListener('click', () => this.goHome());
    el('btnTour').addEventListener('click', () => { if (this.tourActive) this.endTour(false); else this.startTour(); });
    el('btnHideUi').addEventListener('click', () => this.setUiHidden(true));
    el('btnShowUi').addEventListener('click', () => this.setUiHidden(false));
    el('btnFullscreen').addEventListener('click', () => this.toggleFullscreen());
    document.addEventListener('fullscreenchange', () => {
      const btn = el('btnFullscreen'); btn.setAttribute('aria-label', document.fullscreenElement ? '退出全屏' : '全屏显示');
    });
    el('minimapHome').addEventListener('click', () => this.goHome());
    // mobile nav
    el('mobileNav').addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-mobile]'); if (!btn) return;
      const action = btn.dataset.mobile;
      if (action === 'tour') { if (this.tourActive) this.endTour(false); else this.startTour(); return; }
      if (action === 'hide') { this.setUiHidden(true); return; }
      this.onMobileOpen(action === 'explore' ? (this.selectedId ? 'detail' : 'explore') : 'controls');
    });
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-close-panel]')) {
      btn.addEventListener('click', () => this.closeMobilePanels());
    }
    // clicking / dragging the scene closes mobile sheets
    (el('scene') as HTMLCanvasElement).addEventListener('pointerdown', () => { if (window.innerWidth <= 900) this.closeMobilePanels(); }, { passive: true });
    // tour hud
    el('tourExit').addEventListener('click', () => this.endTour(false));
    el('tourPrev').addEventListener('click', () => this.tourGo(this.tourIndex - 1));
    el('tourNext').addEventListener('click', () => this.tourGo(this.tourIndex + 1));
    el('tourPause').addEventListener('click', () => this.toggleTourPause());
    el('tourTotal').textContent = pad2(TOUR_LANDMARKS.length);
  }

  private disableAuto() {
    if (!this.autoTime) return;
    this.autoTime = false; (el('autoTime') as HTMLInputElement).checked = false; this.callbacks.setAutoTime(false);
  }

  private updateAllLayersLabel() {
    const allOn = LAYER_KEYS.every((k) => this.layers[k]);
    el('btnAllLayers').textContent = allOn ? '全部关闭' : '全部开启';
  }

  private setQualityLabel(q: Quality) {
    const hint = q === 'high' ? '极致：1.75× 像素比 · 高清阴影' : q === 'low' ? '流畅：1× 像素比 · 基础阴影' : '均衡：1.25× 像素比 · 柔和阴影';
    el('qualityHint').textContent = hint;
  }

  private setRain(on: boolean) {
    this.rain = on;
    (el('rainToggle') as HTMLInputElement).checked = on;
    this.callbacks.setRain(on);
    this.syncUrl();
    this.toast(on ? '烟雨入金陵 · 街巷渐湿' : '雨歇 · 云开见金陵');
  }

  private goHome() {
    this.closeDetail();
    this.closeMobilePanels();
    this.callbacks.flyHome();
    this.toast('回到金陵全景');
  }

  private setUiHidden(hidden: boolean) {
    if (hidden && this.tourActive) return;
    this.uiHidden = hidden; document.body.classList.toggle('ui-hidden', hidden);
    if (hidden) { this.closeSearch(); this.closeMobilePanels(); }
  }

  private toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => this.toast('当前浏览器不支持全屏'));
  }

  private onMobileOpen(name: string) {
    if (window.innerWidth > 900) return;
    if (name === 'explore') { el('detailPanel').hidden = true; el('panelExplore').hidden = false; document.body.classList.remove('detail-open'); }
    if (name === 'detail') { if (!this.selectedId) name = 'explore'; }
    this.mobilePanel = name;
    const panelId: Record<string, string> = { explore: 'panelExplore', detail: 'detailPanel', controls: 'panelControls' };
    const targetId = panelId[name] ?? 'panelExplore';
    for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.classList.toggle('open', p.id === targetId);
    for (const b of document.querySelectorAll<HTMLButtonElement>('#mobileNav button')) {
      b.classList.toggle('active', (b.dataset.mobile === 'explore' && (name === 'explore' || name === 'detail')) || (b.dataset.mobile === 'controls' && name === 'controls'));
    }
  }

  private closeMobilePanels() {
    this.mobilePanel = null;
    for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.classList.remove('open');
    for (const b of document.querySelectorAll<HTMLButtonElement>('#mobileNav button')) b.classList.remove('active');
    el('btnShare').addEventListener('click', () => { void this.copyShareLink(); });
  }

  // ------------------------------------------------------------------ hour
  syncHour(hour: number, force = false) {
    this.hour = hour;
    if (!force && Math.abs(hour - this.lastHourUi) < 0.008) return;
    this.lastHourUi = hour;
    const info = describeHour(hour);
    el('clockTime').textContent = info.label;
    el('clockShichen').textContent = shichen(hour);
    el('timeDesc').textContent = `${shichen(hour)} · ${info.phase}`;
    const slider = el('timeSlider') as HTMLInputElement;
    if (document.activeElement !== slider) slider.value = String(hour);
    for (const p of document.querySelectorAll<HTMLButtonElement>('.preset')) {
      const ph = Number(p.dataset.hour);
      p.classList.toggle('active', Math.abs(ph - hour) < 0.14);
    }
  }

  getHour() { return this.hour; }

  // ------------------------------------------------------------------ search
  private bindSearch() {
    const input = el('searchInput') as HTMLInputElement;
    input.addEventListener('input', () => {
      window.clearTimeout(this.searchTimer);
      this.searchTimer = window.setTimeout(() => this.renderSearch(input.value), 110);
    });
    input.addEventListener('focus', () => { if (input.value.trim()) this.renderSearch(input.value); });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') { ev.preventDefault(); this.moveSearch(1); }
      else if (ev.key === 'ArrowUp') { ev.preventDefault(); this.moveSearch(-1); }
      else if (ev.key === 'Enter') { ev.preventDefault(); this.chooseSearch(this.searchActive >= 0 ? this.searchActive : 0); }
      else if (ev.key === 'Escape') { this.closeSearch(); input.blur(); }
    });
    document.addEventListener('pointerdown', (ev) => {
      if (!(ev.target as HTMLElement).closest('.search-wrap')) this.closeSearch();
    });
    const results = el('searchResults');
    results.addEventListener('pointerdown', (ev) => ev.preventDefault());
    results.addEventListener('click', (ev) => {
      const item = (ev.target as HTMLElement).closest<HTMLButtonElement>('.sr-item'); if (!item) return;
      this.chooseSearch(Number(item.dataset.index));
    });
  }

  private closeSearch() {
    const results = el('searchResults'); results.hidden = true; this.searchOpen = false; this.searchActive = -1;
    (el('searchInput') as HTMLInputElement).setAttribute('aria-expanded', 'false');
  }

  private renderSearch(q: string) {
    const results = el('searchResults');
    this.searchEntries = q.trim() ? this.search.search(q) : [];
    this.searchActive = -1;
    results.textContent = '';
    if (!q.trim()) { this.closeSearch(); return; }
    if (!this.searchEntries.length) {
      const empty = document.createElement('div'); empty.className = 'sr-empty'; empty.textContent = `未找到与“${q.trim()}”相关的地点`;
      results.appendChild(empty); results.hidden = false; this.searchOpen = true;
      (el('searchInput') as HTMLInputElement).setAttribute('aria-expanded', 'true');
      return;
    }
    let lastType = '';
    this.searchEntries.forEach((entry, index) => {
      if (entry.type !== lastType) {
        const g = document.createElement('div'); g.className = 'sr-group'; g.textContent = entry.group; results.appendChild(g); lastType = entry.type;
      }
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'sr-item'; btn.dataset.index = String(index); btn.setAttribute('role', 'option');
      const icon = document.createElement('span'); icon.className = 'sr-ico'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = SEARCH_ICON[entry.type] ?? '点';
      const body = document.createElement('span'); body.className = 'sr-body';
      const name = document.createElement('span'); name.className = 'sr-name'; name.textContent = entry.name;
      const sub = document.createElement('span'); sub.className = 'sr-sub'; sub.textContent = entry.sub;
      body.append(name, sub);
      const go = document.createElement('span'); go.className = 'sr-go'; go.textContent = entry.landmarkId ? '查看 →' : '飞往 →';
      btn.append(icon, body, go);
      results.appendChild(btn);
    });
    results.hidden = false; this.searchOpen = true;
    (el('searchInput') as HTMLInputElement).setAttribute('aria-expanded', 'true');
  }

  private moveSearch(dir: number) {
    if (!this.searchEntries.length) return;
    const n = this.searchEntries.length;
    this.searchActive = (this.searchActive + dir + n) % n;
    for (const item of document.querySelectorAll<HTMLButtonElement>('#searchResults .sr-item')) {
      item.classList.toggle('is-active', Number(item.dataset.index) === this.searchActive);
      if (Number(item.dataset.index) === this.searchActive) item.scrollIntoView({ block: 'nearest' });
    }
  }

  private chooseSearch(index: number) {
    const entry = this.searchEntries[index]; if (!entry) return;
    const input = el('searchInput') as HTMLInputElement;
    input.value = entry.name;
    this.closeSearch();
    input.blur();
    if (entry.landmarkId) { this.openLandmark(entry.landmarkId, true); return; }
    this.closeDetail();
    this.closeMobilePanels();
    this.callbacks.flyToEntry(entry);
    this.toast(`飞往 · ${entry.name}`);
  }

  // ------------------------------------------------------------------ tour
  private startTour() {
    if (this.tourActive) return;
    this.syncUrl({ dropView: true });
    this.tourActive = true; this.tourPrev = { hour: this.hour, auto: this.autoTime };
    if (this.autoTime) this.disableAuto();
    this.closeSearch(); (el('searchInput') as HTMLInputElement).blur(); this.closeMobilePanels(); this.setUiHidden(false);
    document.body.classList.add('tour-active');
    el('btnTour').setAttribute('aria-label', '退出导览');
    el('tourHud').hidden = false;
    this.labels.setActive(null);
    this.tourIndex = 0; this.tourElapsed = 0; this.tourPaused = false;
    this.goTourStop(0);
    this.toast('金陵一日游 · 开始');
  }

  private goTourStop(index: number) {
    if (!this.tourActive) return;
    const n = TOUR_LANDMARKS.length;
    this.tourIndex = ((index % n) + n) % n;
    this.tourElapsed = 0; this.tourPaused = false;
    const def = TOUR_LANDMARKS[this.tourIndex];
    el('tourIndex').textContent = pad2(this.tourIndex + 1);
    el('tourName').textContent = def.name;
    el('tourCaption').textContent = def.tourCaption ?? def.summary;
    el('tourProgress').style.width = '0%';
    this.updateTourPauseUi();
    const rt = this.manager.byId(def.id);
    this.labels.setActive(def.id); this.minimap.setSelected(def.id);
    if (rt) { this.callbacks.setHour(def.tourHour ?? 18.4); this.callbacks.flyToLandmark(rt, 2100); }
  }

  private updateTourPauseUi() {
    const btn = el('tourPause');
    btn.setAttribute('aria-label', this.tourPaused ? '继续导览' : '暂停导览');
    btn.innerHTML = this.tourPaused
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>';
    el('tourState').textContent = this.tourPaused ? '已暂停 · 点击继续' : '自动播放中';
  }

  private toggleTourPause() {
    if (!this.tourActive) return;
    this.tourPaused = !this.tourPaused; this.updateTourPauseUi();
  }

  private tourGo(index: number) { if (!this.tourActive) return; document.body.classList.remove('tour-paused'); this.goTourStop(index); }

  private endTour(completed: boolean) {
    if (!this.tourActive) return;
    this.tourActive = false;
    el('tourHud').hidden = true;
    el('btnTour').setAttribute('aria-label', '开始自动导览');
    document.body.classList.remove('tour-active');
    const prev = this.tourPrev; this.tourPrev = null;
    this.callbacks.setHour(prev ? prev.hour : 16.2);
    if (prev) {
      this.autoTime = prev.auto; (el('autoTime') as HTMLInputElement).checked = prev.auto; this.callbacks.setAutoTime(prev.auto);
    }
    this.syncHour(prev ? prev.hour : 16.2, true);
    this.tourPaused = false;
    this.labels.setActive(this.selectedId); this.minimap.setSelected(this.selectedId);
    if (this.selectedId) el('detailPanel').hidden = false; else el('detailPanel').hidden = true;
    el('panelExplore').hidden = !!(this.selectedId && !el('detailPanel').hidden);
    this.syncUrl();
    this.toast(completed ? '金陵一日游已结束 · 感谢同行' : '已退出导览');
  }

  // ------------------------------------------------------------------ toast / utility
  toast(message: string) {
    const t = el('toast'); t.textContent = message; t.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2400);
  }

  private onMinimapPick(x: number, z: number) {
    let best: LandmarkRuntime | null = null, bd = 700 * 700;
    for (const rt of this.manager.runtimes) {
      const dx = rt.anchorPos.x - x, dz = rt.anchorPos.z - z; const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = rt; }
    }
    if (best) { this.openLandmark(best.def.id, true); }
    else { this.closeDetail(); this.callbacks.flyToWorldPoint(x, z); this.toast('飞往地图所选位置'); }
  }

  // ------------------------------------------------------------------ keyboard
  private bindKeyboard() {
    window.addEventListener('keydown', (ev) => {
      const target = ev.target as HTMLElement;
      const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (this.tourActive) {
        if (ev.key === 'Escape') { ev.preventDefault(); this.endTour(false); return; }
        if (ev.key === 'g' || ev.key === 'G') { ev.preventDefault(); this.endTour(false); return; }
        if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); this.tourGo(this.tourIndex + (ev.key === 'ArrowRight' ? 1 : -1)); return; }
        if (ev.key === ' ' && !typing) { ev.preventDefault(); this.toggleTourPause(); return; }
      }
      if (this.tourActive) return;
      if (typing) return;
      if (ev.key === '/') { ev.preventDefault(); (el('searchInput') as HTMLInputElement).focus(); (el('searchInput') as HTMLInputElement).select(); return; }
      if (ev.key === 'Escape') {
        if (this.uiHidden) { this.setUiHidden(false); return; }
        if (this.searchOpen) { this.closeSearch(); (el('searchInput') as HTMLInputElement).blur(); return; }
        if (this.mobilePanel) { this.closeMobilePanels(); return; }
        if (el('detailPanel').hidden === false) { this.closeDetail(); return; }
      }
      if (ev.key === 'h' || ev.key === 'H') { this.setUiHidden(!this.uiHidden); return; }
      if ((ev.key === 'c' || ev.key === 'C') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); void this.copyShareLink(); return; }
      if ((ev.key === 'r' || ev.key === 'R') && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { this.setRain(!this.rain); return; }
      if (ev.key === 'g' || ev.key === 'G') { if (this.tourActive) this.endTour(false); else this.startTour(); return; }
    });
  }

  // ------------------------------------------------------------------ per-frame update
  update(dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3) {
    // tour timing
    if (this.tourActive) {
      if (!this.tourPaused) {
        this.tourElapsed += dt;
        const p = Math.min(1, this.tourElapsed / TOUR_STOP_SECONDS);
        el('tourProgress').style.width = `${(p * 100).toFixed(1)}%`;
        if (this.tourElapsed >= TOUR_STOP_SECONDS) {
          if (this.tourIndex >= TOUR_LANDMARKS.length - 1) this.endTour(true);
          else this.goTourStop(this.tourIndex + 1);
        }
      }
    }
    // labels
    const w = window.innerWidth, h = window.innerHeight; const mobile = w <= 900;
    const labelsOn = this.layers.labels && !this.uiHidden && !this.tourActive;
    this.labels.update(camera, w, h, { visible: labelsOn && this.layers.landmarks, mobile, tourActive: this.tourActive });
    this.mapLabels.update(camera, w, h, { visible: labelsOn, reserve: this.labels.visibleRects, mobile, tourActive: this.tourActive });
    // minimap + compass (throttled)
    this.minimapTimer += dt;
    if (this.minimapTimer > 0.045) {
      this.minimapTimer = 0;
      if (!mobile && !this.uiHidden && !this.tourActive) this.minimap.update(camera, target);
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      const heading = Math.atan2(dir.x, -dir.z);
      const needle = document.getElementById('compassNeedle');
      if (needle) needle.style.transform = `rotate(${(-heading * 180 / Math.PI).toFixed(1)}deg)`;
    }
  }

  // external hooks
  syncAutoTimeState(on: boolean) { this.autoTime = on; (el('autoTime') as HTMLInputElement).checked = on; }
}
