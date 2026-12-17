import '@fontsource-variable/noto-serif-sc/wght.css';
import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource/ma-shan-zheng/400.css';
import './style.css';
import * as THREE from 'three';
import { SkySystem } from './core/SkySystem';
import { CameraRig } from './core/CameraRig';
import { U } from './core/uniforms';
import { createRainSystem } from './core/Rain';
import { Terrain } from './city/Terrain';
import { buildBuildingLayer } from './city/Buildings';
import { buildRoadLayer } from './city/Roads';
import { buildWaterLayer } from './city/Water';
import { buildNatureLayer } from './city/Nature';
import { buildCityWall } from './city/CityWall';
import { buildCityGates } from './city/CityGates';
import { buildStreetFurniture } from './city/StreetFurniture';
import { buildScenicForest } from './city/ScenicForest';
import { buildTraffic } from './city/Traffic';
import { buildPedestrians } from './city/Pedestrians';
import { buildBikeShare } from './city/BikeShare';
import { buildCyclists } from './city/Cyclists';
import { LandmarkManager } from './landmarks';
import { optimizeLandmarkGeometry } from './landmarks/merge';
import { LANDMARKS } from './landmarks/definitions';
import { AppUI } from './ui/AppUI';
import type { SearchEntry } from './ui/search';
import type { Manifest, RoadData, WaterData, NatureData, WallData, LabelData, Quality, CameraPose } from './types';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const loadingEl = document.getElementById('loading') as HTMLDivElement;
const statusEl = document.getElementById('loadingStatus') as HTMLDivElement;
const progressEl = document.getElementById('loadingProgress') as HTMLDivElement;

const setProgress = (p: number, text: string) => {
  progressEl.style.width = `${Math.round(p * 100)}%`;
  statusEl.textContent = text;
};

async function main() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(U.hazeColor.value.getHex(), U.hazeDensity.value);
  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 2, 100000);
  const sky = new SkySystem(scene, 1536);
  let hour = 16.2;
  sky.setHour(hour);

  // Initial overview pose: from the south-east above the Qinhuai plain, looking
  // across the city toward Purple Mountain and Xuanwu Lake.
  const HOME_POSITION = new THREE.Vector3(4750, 2850, 4700);
  const HOME_TARGET = new THREE.Vector3(-1200, 70, -2350);
  let rig: CameraRig | null = null;
  let autoTime = false;
  // Phones present a large scene on a small, high-DPI, touch-first screen. Start
  // them on the lighter quality profile; the 天时 panel can still switch freely.
  const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  const shortScreen = Math.min(window.innerWidth, window.innerHeight) <= 820;
  const lowMemory = typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
    && ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const initialQuality: Quality = coarsePointer && (shortScreen || lowMemory) ? 'low' : 'balanced';
  let quality: Quality = initialQuality;

  setProgress(0.06, '正在载入舆图数据…');
  const base = import.meta.env.BASE_URL;
  const loadJson = async <T>(name: string): Promise<T> => (await fetch(`${base}data/${name}`)).json();
  const [manifest, terrainBuf, buildingBuf, roads, water, nature, wall, labelsData] = await Promise.all([
    loadJson<Manifest>('manifest.json'),
    fetch(`${base}data/terrain.bin`).then((r) => r.arrayBuffer()),
    fetch(`${base}data/buildings.bin`).then((r) => r.arrayBuffer()),
    loadJson<RoadData>('roads.json'),
    loadJson<WaterData>('water.json'),
    loadJson<NatureData>('nature.json'),
    loadJson<WallData>('wall.json'),
    loadJson<LabelData>('labels.json'),
  ]);

  setProgress(0.16, '正在铺展山川地形…');
  await new Promise((r) => setTimeout(r, 24));
  const terrain = new Terrain(terrainBuf);
  scene.add(terrain.mesh);

  setProgress(0.27, '正在勾勒河道湖泊…');
  await new Promise((r) => setTimeout(r, 20));
  const waterLayer = buildWaterLayer(water, terrain);
  scene.add(waterLayer.group);

  setProgress(0.36, '正在渲染园林绿地…');
  await new Promise((r) => setTimeout(r, 20));
  const natureLayer = buildNatureLayer(nature, terrain);
  scene.add(natureLayer.group);

  setProgress(0.46, '正在铺设城市路网…');
  await new Promise((r) => setTimeout(r, 20));
  const roadLayer = buildRoadLayer(roads, terrain);
  scene.add(roadLayer.group);

  setProgress(0.56, '正在筑起明城墙…');
  await new Promise((r) => setTimeout(r, 20));
  const wallLayer = buildCityWall(wall, terrain);
  scene.add(wallLayer.group);
  const cityGates = buildCityGates(wall.loop, terrain);
  wallLayer.group.add(cityGates.group);

  setProgress(0.62, '正在营造万家楼宇…');
  await new Promise((r) => setTimeout(r, 20));
  const buildingLayer = await buildBuildingLayer(buildingBuf, terrain, manifest.worldBounds, (f) => {
    setProgress(0.62 + f * 0.2, `正在营造万家楼宇… ${Math.round(f * 100)}%`);
  });
  scene.add(buildingLayer.group);

  setProgress(0.84, '正在营造金陵名胜…');
  await new Promise((r) => setTimeout(r, 30));
  // Canvas signs use the Chinese web fonts; make sure they are ready before drawing textures.
  await document.fonts.ready;
  const landmarkManager = new LandmarkManager(terrain);
  await landmarkManager.buildAll((p) => {
    setProgress(0.84 + (p.index / p.total) * 0.12, `正在营造金陵名胜… ${p.def.name}`);
  });
  const mergeStats = optimizeLandmarkGeometry(landmarkManager);
  console.info('[Nanjing3D] landmark geometry merged', mergeStats);
  scene.add(landmarkManager.group);

  const forestAnchors = landmarkManager.runtimes.map((rt) => ({ id: rt.def.id, x: rt.anchorPos.x, z: rt.anchorPos.z }));
  setProgress(0.965, '正在铺染钟山山林…');
  await new Promise((r) => setTimeout(r, 16));
  // Low-quality defaults keep a lighter hillside forest for phones and weak GPUs.
  const scenicForest = buildScenicForest(terrain, roads, buildingBuf, forestAnchors, {
    spacing: initialQuality === 'low' ? 31 : 25,
  });
  scene.add(scenicForest.group);

  setProgress(0.97, '正在点亮街巷灯火…');
  await new Promise((r) => setTimeout(r, 16));
  const streetFurniture = buildStreetFurniture(
    roads, terrain,
    landmarkManager.runtimes.map((rt) => ({ x: rt.anchorPos.x, z: rt.anchorPos.z })),
  );
  // Street trees follow the green layer and lamps follow the road layer; both
  // are instanced, so this stays at four draw calls despite the coverage.
  scene.add(streetFurniture.group);

  setProgress(0.972, '正在放行街巷车流…');
  await new Promise((r) => setTimeout(r, 16));
  const zhongshanling = landmarkManager.runtimes.find((rt) => rt.def.id === 'zhongshanling');
  const streetAnchors = landmarkManager.runtimes.map((rt) => ({ x: rt.anchorPos.x, z: rt.anchorPos.z, r: Math.max(90, (rt.def.pickRadius ?? 80) * 1.15 + 8) }));
  const streetCapsules = zhongshanling ? [{ ax: zhongshanling.anchorPos.x, az: zhongshanling.anchorPos.z, bx: zhongshanling.anchorPos.x, bz: zhongshanling.anchorPos.z + 650, r: 270 }] : [];
  const traffic = buildTraffic(
    roads, roadLayer.majorPaths, terrain,
    streetAnchors,
    {
      maxCars: initialQuality === 'low' ? 800 : 1600,
      hotspotRadius: 520,
      capsules: streetCapsules,
    },
  );
  scene.add(traffic.group);

  setProgress(0.974, '正在铺陈街巷行人…');
  await new Promise((r) => setTimeout(r, 16));
  const pedestrians = buildPedestrians(
    roads, roadLayer.paths, terrain, streetAnchors,
    {
      maxPedestrians: initialQuality === 'low' ? 1000 : 2000,
      hotspotRadius: 300,
      capsules: streetCapsules,
    },
  );
  scene.add(pedestrians.group);

  setProgress(0.9745, '正在摆放共享单车…');
  await new Promise((r) => setTimeout(r, 16));
  const bikeShare = buildBikeShare(
    roads, roadLayer.paths, terrain, streetAnchors,
    { bikesPerHub: initialQuality === 'low' ? 2 : 4, capsules: streetCapsules },
  );
  scene.add(bikeShare.group);

  setProgress(0.9748, '正在放行骑行流线…');
  await new Promise((r) => setTimeout(r, 16));
  const cyclists = buildCyclists(
    roads, roadLayer.paths, terrain, streetAnchors,
    {
      maxCyclists: initialQuality === 'low' ? 300 : 600,
      hotspotRadius: 300,
      capsules: streetCapsules,
    },
  );
  scene.add(cyclists.group);

  // Camera rig
  rig = new CameraRig(camera, canvas, terrain, { position: HOME_POSITION, target: HOME_TARGET });
  rig.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rain = createRainSystem();
  rain.setIntensity(0);
  scene.add(rain.group);
  let rainTarget = 0;
  let rainBlend = 0;

  setProgress(0.975, '正在篆刻舆图界面…');
  await new Promise((r) => setTimeout(r, 30));

  const applyHour = (h: number) => {
    hour = ((h % 24) + 24) % 24;
    sky.setHour(hour);
    ui?.syncHour(hour);
  };

  function applyQuality(q: Quality) {
    quality = q;
    const dpr = q === 'high' ? 1.75 : q === 'balanced' ? 1.25 : 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, dpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    const shadowSize = q === 'high' ? 2048 : q === 'balanced' ? 1536 : 1024;
    sky.setShadowQuality(shadowSize);
    rig?.controls.update();
  }

  let ui: AppUI | null = null;

  const callbacks = {
    setHour: (h: number) => applyHour(h),
    setAutoTime: (on: boolean) => { autoTime = on; },
    setRain: (on: boolean) => {
      rainTarget = on ? 1 : 0;
      if (on && rig) {
        const t = rig.controls.target;
        rain.reset(t, terrain.heightAt(t.x, t.z));
      }
    },
    setLayer: (key: string, on: boolean) => {
      switch (key) {
        case 'landmarks': landmarkManager.group.visible = on; break;
        case 'buildings': buildingLayer.group.visible = on; break;
        case 'roads': roadLayer.group.visible = on; streetFurniture.lampsGroup.visible = on; traffic.group.visible = on; pedestrians.group.visible = on; bikeShare.group.visible = on; cyclists.group.visible = on; break;
        case 'water': waterLayer.group.visible = on; break;
        case 'nature': natureLayer.group.visible = on; streetFurniture.treesGroup.visible = on; scenicForest.group.visible = on; break;
        case 'wall': wallLayer.group.visible = on; break;
        case 'labels': break; // handled by AppUI
      }
    },
    setQuality: (q: Quality) => applyQuality(q),
    flyToLandmark: (rt: import('./landmarks').LandmarkRuntime, duration?: number) => {
      rig?.flyTo(rt.cameraPos, rt.targetPos, { duration: duration ?? 1800 });
    },
    flyToEntry: (entry: SearchEntry) => {
      if (!rig) return;
      const ground = terrain.heightAt(entry.x, entry.z);
      let targetY = ground + 10, dist = 700, az = 30, el = 22;
      switch (entry.type) {
        case 'place': targetY = ground + 25; dist = 2400; el = 30; break;
        case 'peak': targetY = ground + 15; dist = 2600; el = 24; break;
        case 'water': targetY = Math.max(ground, 0.2) + 2; dist = 1200; el = 28; break;
        case 'road': targetY = ground + 4; dist = 520; el = 26; break;
        case 'park': targetY = ground + 10; dist = 1100; el = 26; break;
        case 'poi': targetY = ground + 16; dist = 520; el = 22; break;
      }
      const target = new THREE.Vector3(entry.x, targetY, entry.z);
      const azr = (az * Math.PI) / 180, elr = (el * Math.PI) / 180;
      const pos = new THREE.Vector3(entry.x + Math.sin(azr) * dist, targetY + Math.tan(elr) * dist, entry.z + Math.cos(azr) * dist);
      rig.flyTo(pos, target, { duration: 1700 });
    },
    flyToWorldPoint: (x: number, z: number) => {
      if (!rig) return;
      const ground = terrain.heightAt(x, z);
      const target = new THREE.Vector3(x, ground + 25, z);
      const azr = (32 * Math.PI) / 180, elr = (26 * Math.PI) / 180; const dist = 850;
      rig.flyTo(new THREE.Vector3(x + Math.sin(azr) * dist, target.y + Math.tan(elr) * dist, z + Math.cos(azr) * dist), target, { duration: 1600 });
    },
    flyHome: () => {
      if (!rig) return;
      rig.flyTo(HOME_POSITION, HOME_TARGET, { duration: 1900 });
    },
    getViewPose: () => ({
      position: camera.position.toArray() as [number, number, number],
      target: (rig ? rig.controls.target : HOME_TARGET).toArray() as [number, number, number],
    }),
    flyToView: (position: [number, number, number], target: [number, number, number], duration = 1600) => {
      if (!rig) return;
      rig.cancelFlight();
      rig.flyTo(new THREE.Vector3(...position), new THREE.Vector3(...target), { duration });
    },
  };

  ui = new AppUI({
    manager: landmarkManager, labelsData, terrain, callbacks,
    minimapData: { manifest, roads, water, nature, wall, landmarks: landmarkManager.runtimes.map((rt) => ({ id: rt.def.id, name: rt.def.name, x: rt.anchorPos.x, z: rt.anchorPos.z })) },
    initialQuality,
  });
  applyQuality(initialQuality);
  ui.restoreFromUrl();

  console.log('[Nanjing3D] scene ready', {
    landmarks: landmarkManager.runtimes.length, buildings: buildingLayer.stats, roads: roadLayer.paths.length,
    water: waterLayer.waterPolygons, nature: natureLayer.polygonsIncluded, wall: wallLayer, manifest: manifest.counts, mergeStats,
    streetTrees: streetFurniture.treeCount, streetLamps: streetFurniture.lampCount,
    forestTrees: scenicForest.treeCount, forestBroadleaf: scenicForest.broadleafCount, forestConifers: scenicForest.coniferCount,
    trafficCars: traffic.carCount,
    pedestrians: pedestrians.pedestrianCount,
    cityGates: cityGates.gates.map((g) => g.name),
    bikeShareHubs: bikeShare.hubCount,
    bikeShareBikes: bikeShare.bikeCount,
    cyclists: cyclists.cyclistCount,
  });

  setProgress(1, '金陵已就绪');
  await new Promise((r) => setTimeout(r, 320));
  loadingEl.classList.add('hidden');
  window.setTimeout(() => ui?.toast('拖拽旋转 · 点击地标开始探索，按 / 搜索全城'), 1000);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --------------- click picking on the scene ---------------
  const raycaster = new THREE.Raycaster();
  let downAt: { x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (ev) => { downAt = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!downAt) return;
    const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
    const elapsed = performance.now() - downAt.t;
    downAt = null;
    if (moved > 6 || elapsed > 450) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((ev.clientX - rect.left) / rect.width) * 2 - 1, -(((ev.clientY - rect.top) / rect.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    const hit = landmarkManager.pick(raycaster);
    if (hit) ui?.openLandmark(hit.def.id, true);
  });

  // --------------- render loop ---------------
  let lastTime = performance.now();
  let elapsed = 0;
  const focus = new THREE.Vector3();
  const state = { hour: () => hour, autoTime: () => autoTime, quality: () => quality, rain: () => rainTarget > 0 };
  function tick() {
    const now = performance.now();
    const dt = Math.min(0.06, (now - lastTime) / 1000);
    lastTime = now;
    elapsed += dt;
    U.time.value = elapsed;
    if (autoTime) {
      hour = (hour + dt * 0.07) % 24;
      sky.setHour(hour);
      ui?.syncHour(hour);
    }
    rig!.update(dt);
    focus.copy(rig!.controls.target);
    rainBlend += (rainTarget - rainBlend) * Math.min(1, dt * 2.4);
    U.wet.value = rainBlend * 0.92;
    pedestrians.setRain(rainBlend);
    sky.setCloudiness(0.62 + rainBlend * 0.36);
    sky.update(camera, focus);
    if (rainBlend > 0.01) sky.keyLight.intensity *= 1 - rainBlend * 0.55;
    landmarkManager.update(elapsed, dt, U.night.value);
    streetFurniture.update(U.night.value);
    traffic.update(dt);
    pedestrians.update(dt);
    cyclists.update(dt);
    if (rainBlend > 0.01) {
      rain.update(dt, camera, focus, terrain.heightAt(focus.x, focus.z));
      rain.setIntensity(rainBlend);
    } else {
      rain.setIntensity(0);
    }
    scene.fog!.color.copy(U.hazeColor.value);
    (scene.fog as THREE.FogExp2).density = U.hazeDensity.value * (1 + rainBlend * 1.25);
    renderer.toneMappingExposure = U.exposure.value * (1 - rainBlend * 0.14);
    ui?.update(dt, camera, focus);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();

  // --------------- debug & automation hooks ---------------
  const debug: any = {
    scene, camera, controls: rig.controls, renderer, sky, terrain, buildingLayer, roadLayer, waterLayer, natureLayer, wallLayer,
    landmarkManager, manifest, labelsData, rig, ui, state, applyHour, applyQuality, LANDMARKS,
    streetFurniture, scenicForest, traffic, pedestrians, bikeShare, cyclists, cityGates, rain, uniforms: U,
    setHour: (h: number, auto = false) => { autoTime = auto; ui?.syncAutoTimeState(auto); applyHour(h); if (auto) ui?.syncHour(hour); },
    openLandmark: (id: string) => (ui as any).openLandmark(id, true),
    selectLandmark: (id: string, fly = true) => (ui as any).openLandmark(id, fly),
    startTour: () => (ui as any).startTour(),
    stopTour: () => (ui as any).endTour(false),
    setUiHidden: (hidden: boolean) => (ui as any).setUiHidden(hidden),
    flyHome: () => callbacks.flyHome(),
  };
  (window as any).__nj = debug;
  void LANDMARKS;
}

main().catch((err) => {
  console.error(err);
  statusEl.textContent = `载入失败：${err instanceof Error ? err.message : String(err)}`;
  progressEl.style.width = '100%';
  progressEl.style.background = '#9d2f22';
});
