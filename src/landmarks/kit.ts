import * as THREE from 'three';
import { U } from '../core/uniforms';
import { lerp } from '../config';

export const FONT_SERIF = '"Noto Serif SC Variable", "Noto Serif SC", "Source Han Serif SC", serif';
export const FONT_SANS = '"Noto Sans SC Variable", "Noto Sans SC", sans-serif';
export const FONT_DISPLAY = '"Ma Shan Zheng", "Noto Serif SC Variable", serif';

// ---------------------------------------------------------------------------
// Materials & night lighting registry
// ---------------------------------------------------------------------------
export interface NightGlowEntry { mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial; day: number; night: number; }
export const nightGlows: NightGlowEntry[] = [];

export function updateNightGlows(night: number) {
  for (const g of nightGlows) g.mat.emissiveIntensity = lerp(g.day, g.night, night);
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
export function standard(color: string, opts: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; side?: THREE.Side; flatShading?: boolean; transparent?: boolean; opacity?: number; envMapIntensity?: number } = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([color, opts]);
  const cached = matCache.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    color, roughness: opts.roughness ?? 0.78, metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? '#000000', emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide, flatShading: opts.flatShading ?? false,
    transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1, envMapIntensity: opts.envMapIntensity ?? 0.35,
  });
  matCache.set(key, m);
  return m;
}

/** Glowing material whose emissive intensity ramps up at night. */
export function glowMat(color: string, emissive: string | null = null, night = 3.2, day = 0.12, opts: { roughness?: number; metalness?: number; transparent?: boolean; opacity?: number } = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: opts.roughness ?? 0.45, metalness: opts.metalness ?? 0.1,
    emissive: emissive ?? color, emissiveIntensity: day, transparent: opts.transparent ?? false, opacity: opts.opacity ?? 1,
  });
  nightGlows.push({ mat: m, day, night });
  return m;
}

export function clearCaches() {
  matCache.clear(); nightGlows.length = 0;
}

// ---------------------------------------------------------------------------
// Basic builders
// ---------------------------------------------------------------------------
export function addBox(parent: THREE.Object3D, w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0, rot?: { x?: number; y?: number; z?: number }): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  if (rot) { if (rot.x) m.rotation.x = rot.x; if (rot.y) m.rotation.y = rot.y; if (rot.z) m.rotation.z = rot.z; }
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function addCylinder(parent: THREE.Object3D, rTop: number, rBot: number, h: number, seg: number, material: THREE.Material, x = 0, y = 0, z = 0, rot?: { x?: number; y?: number; z?: number }, openEnded = false): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, openEnded), material);
  m.position.set(x, y, z);
  if (rot) { if (rot.x) m.rotation.x = rot.x; if (rot.y) m.rotation.y = rot.y; if (rot.z) m.rotation.z = rot.z; }
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
export function addSphere(parent: THREE.Object3D, r: number, material: THREE.Material, x = 0, y = 0, z = 0, ws = 12, hs = 8, scale?: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), material);
  m.position.set(x, y, z); if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
export function addCone(parent: THREE.Object3D, r: number, h: number, seg: number, material: THREE.Material, x = 0, y = 0, z = 0, rot?: { x?: number; y?: number; z?: number }): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), material);
  m.position.set(x, y, z);
  if (rot) { if (rot.x) m.rotation.x = rot.x; if (rot.y) m.rotation.y = rot.y; if (rot.z) m.rotation.z = rot.z; }
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}
export function addExtrude(parent: THREE.Object3D, shape: THREE.Shape, depth: number, material: THREE.Material, x = 0, y = 0, z = 0, opts: { bevel?: boolean; rot?: { x?: number; y?: number; z?: number }; curveSegments?: number } = {}): THREE.Mesh {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: opts.bevel ?? false, bevelThickness: 0.15, bevelSize: 0.12, bevelSegments: 2, curveSegments: opts.curveSegments ?? 8,
  });
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rot) { if (opts.rot.x) m.rotation.x = opts.rot.x; if (opts.rot.y) m.rotation.y = opts.rot.y; if (opts.rot.z) m.rotation.z = opts.rot.z; }
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

// ---------------------------------------------------------------------------
// Curved Chinese roofs
// ---------------------------------------------------------------------------
export interface HipRoofOpts {
  width: number; depth: number; height: number;
  ridge?: number; lift?: number; pyramid?: boolean; color?: string; ridgeColor?: string;
  segments?: number; levels?: number; roughness?: number; metalness?: number; ornaments?: boolean;
}

/** Builds a curved four-sided hip (庑殿) or pyramidal (攒尖) roof. Origin: centre of eave plane, ridge rises along +Y. */
export function createHipRoofGeometry(opts: HipRoofOpts): { geometry: THREE.BufferGeometry; swapped: boolean; ridgeLen: number } {
  const { height, lift = Math.max(0.5, Math.min(opts.width, opts.depth) * 0.11), pyramid = false, segments = 10, levels = 6 } = opts;
  const swapped = opts.depth > opts.width * 1.02;
  const W = swapped ? opts.depth : opts.width;
  const D = swapped ? opts.width : opts.depth;
  let ridgeLen = pyramid ? 0 : (opts.ridge ?? Math.max(0, (W - D) * 0.82));
  ridgeLen = Math.max(0, Math.min(W * 0.9, ridgeLen));
  const r = ridgeLen;
  const T = levels, S = segments;
  const pos: number[] = []; const idx: number[] = [];
  const addFace = (side: number) => {
    const base = pos.length / 3;
    for (let j = 0; j <= T; j++) {
      const t = j / T;
      const drop = height * (1 - Math.pow(1 - t, 1.75));
      for (let i = 0; i <= S; i++) {
        const u = -1 + (2 * i) / S;
        const y = height - drop + lift * Math.pow(Math.abs(u), 3.0) * Math.pow(t, 2.15);
        let x = 0, z = 0;
        if (side === 0) { x = u * (r / 2) + (u * W / 2 - u * r / 2) * t; z = (D / 2) * t; }
        else if (side === 1) { x = u * (r / 2) + (u * W / 2 - u * r / 2) * t; z = -(D / 2) * t; }
        else if (side === 2) { x = r / 2 + (W / 2 - r / 2) * t; z = u * (D / 2) * t; }
        else { x = -(r / 2) - (W / 2 - r / 2) * t; z = u * (D / 2) * t; }
        pos.push(x, y, z);
      }
    }
    for (let j = 0; j < T; j++) for (let i = 0; i < S; i++) {
      const a = base + j * (S + 1) + i, b = a + 1, c = a + S + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  };
  addFace(0); addFace(1); addFace(2); addFace(3);
  if (swapped) {
    for (let i = 0; i < pos.length; i += 3) { const x = pos[i], z = pos[i + 2]; pos[i] = z; pos[i + 2] = -x; }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return { geometry: geo, swapped, ridgeLen };
}

export function createHipRoof(opts: HipRoofOpts): THREE.Group {
  const color = opts.color ?? '#b98a32';
  const group = new THREE.Group();
  const { geometry, swapped, ridgeLen } = createHipRoofGeometry(opts);
  const mat = standard(color, { roughness: opts.roughness ?? 0.46, metalness: opts.metalness ?? 0.22, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(geometry, mat);
  roof.castShadow = true; roof.receiveShadow = true;
  group.add(roof);
  const ridgeColor = opts.ridgeColor ?? new THREE.Color(color).multiplyScalar(0.66).getStyle();
  const ridgeMat = standard(ridgeColor, { roughness: 0.5, metalness: 0.3 });
  const lift = opts.lift ?? Math.max(0.5, Math.min(opts.width, opts.depth) * 0.11);
  const topY = opts.height;
  const beamT = Math.max(0.22, Math.min(0.6, opts.height * 0.1));
  if (ridgeLen > 0.1) {
    const beam = addBox(group, ridgeLen + 0.8, beamT, 0.32, ridgeMat, 0, topY + beamT * 0.45, 0);
    if (!swapped) beam.rotation.y = 0;
    if (opts.ornaments !== false) {
      for (const s of [-1, 1]) {
        const ox = s * (ridgeLen / 2 + 0.15), oz = 0;
        const X = swapped ? oz : ox, Z = swapped ? ox : oz;
        const orn = addBox(group, 0.3, beamT * 2.6, 0.38, ridgeMat, X, topY + beamT * 1.5, Z, { z: 0 });
        orn.rotation.y = swapped ? Math.PI / 2 : 0;
        orn.rotation.z = (swapped ? 1 : 1) * -s * 0.32 * (swapped ? -1 : 1);
        addSphere(group, beamT * 0.55, ridgeMat, X + (swapped ? 0 : s * 0.1), topY + beamT * 2.9, Z + (swapped ? s * 0.1 : 0), 6, 5);
      }
    }
  } else {
    // pyramidal roof: stacked finial
    addCylinder(group, beamT * 0.7, beamT * 1.05, beamT * 1.6, 8, ridgeMat, 0, topY + beamT * 0.8, 0);
    addSphere(group, beamT * 0.9, standard('#d9b05a', { roughness: 0.35, metalness: 0.55 }), 0, topY + beamT * 2.2, 0, 8, 6);
    addCone(group, beamT * 0.35, beamT * 2.2, 8, ridgeMat, 0, topY + beamT * 3.6, 0);
  }
  void lift;
  return group;
}

/** Octagonal / polygonal roof for pagodas and pavilions. Origin at eave centre, top rises to +height. */
export function createRadialRoofGeometry(radiusTop: number, radiusBottom: number, height: number, sides = 8, lift = 0.4, levels = 4, rotation = Math.PI / 8): THREE.BufferGeometry {
  const pos: number[] = []; const idx: number[] = [];
  for (let j = 0; j <= levels; j++) {
    const t = j / levels;
    const r = radiusTop + (radiusBottom - radiusTop) * t;
    const drop = height * (1 - Math.pow(1 - t, 1.65));
    const y = height - drop + lift * Math.pow(t, 2.3);
    for (let s = 0; s < sides; s++) {
      const a = rotation + (s / sides) * Math.PI * 2;
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let j = 0; j < levels; j++) for (let s = 0; s < sides; s++) {
    const a = j * sides + s, b = j * sides + ((s + 1) % sides), c = (j + 1) * sides + s, d = (j + 1) * sides + ((s + 1) % sides);
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

export function createRadialRoof(radiusTop: number, radiusBottom: number, height: number, color: string, opts: { sides?: number; lift?: number; metalness?: number; roughness?: number; rotation?: number } = {}): THREE.Mesh {
  const geo = createRadialRoofGeometry(radiusTop, radiusBottom, height, opts.sides ?? 8, opts.lift ?? 0.5, 4, opts.rotation ?? Math.PI / 8);
  const m = new THREE.Mesh(geo, standard(color, { roughness: opts.roughness ?? 0.5, metalness: opts.metalness ?? 0.22, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------------------
// Text signs / plaques
// ---------------------------------------------------------------------------
export interface SignOpts {
  fontSize?: number; color?: string; background?: string; border?: string; fontFamily?: string; weight?: number;
  vertical?: boolean; padding?: number; letterSpacing?: number; bold?: boolean; italic?: boolean;
}
export function createTextTexture(text: string, opts: SignOpts = {}): { texture: THREE.CanvasTexture; aspect: number } {
  const fontSize = opts.fontSize ?? 96;
  const fontFamily = opts.fontFamily ?? FONT_SERIF;
  const weight = opts.weight ?? 700;
  const padding = opts.padding ?? 26;
  const chars = [...text];
  const font = `${weight} ${fontSize}px ${fontFamily}`;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = font;
  const letterSpacing = opts.letterSpacing ?? 0;
  let W: number, H: number;
  if (opts.vertical) {
    W = Math.ceil(fontSize * 1.24 + padding * 2);
    H = Math.ceil(chars.length * fontSize * (1.08 + letterSpacing) + padding * 2 - fontSize * letterSpacing);
  } else {
    const m = chars.reduce((s, c) => s + ctx.measureText(c).width + letterSpacing * fontSize, 0);
    W = Math.ceil(m + padding * 2); H = Math.ceil(fontSize * 1.22 + padding * 2);
  }
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, W, H);
  if (opts.background && opts.background !== 'transparent') {
    const r = Math.min(18, H * 0.12);
    c.fillStyle = opts.background;
    roundRect(c, 2, 2, W - 4, H - 4, r); c.fill();
    if (opts.border) { c.strokeStyle = opts.border; c.lineWidth = Math.max(3, fontSize * 0.045); roundRect(c, 5, 5, W - 10, H - 10, r * 0.8); c.stroke(); }
  }
  c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = opts.color ?? '#f7e4b5';
  if (opts.vertical) {
    chars.forEach((ch, i) => c.fillText(ch, W / 2, padding + fontSize * 0.53 + i * fontSize * (1.08 + letterSpacing)));
  } else {
    let x = padding;
    for (const ch of chars) { const w = c.measureText(ch).width; c.fillText(ch, x + w / 2, H * 0.52); x += w + letterSpacing * fontSize; }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { texture, aspect: W / H };
}
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

export function createSignPlane(text: string, height: number, opts: SignOpts & { opacity?: number; doubleSided?: boolean; emissive?: boolean } = {}): { mesh: THREE.Mesh; width: number } {
  const { texture, aspect } = createTextTexture(text, opts);
  const width = height * aspect;
  const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: opts.doubleSided === false ? THREE.FrontSide : THREE.DoubleSide, opacity: opts.opacity ?? 1, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 5;
  return { mesh, width };
}
export function addSign(parent: THREE.Object3D, text: string, height: number, x: number, y: number, z: number, opts: SignOpts & { rotationY?: number; opacity?: number } = {}): THREE.Mesh {
  const { mesh, width } = createSignPlane(text, height, opts);
  mesh.position.set(x, y, z); mesh.rotation.y = opts.rotationY ?? 0;
  parent.add(mesh);
  void width;
  return mesh;
}

// ---------------------------------------------------------------------------
// Traditional hall / pavilion
// ---------------------------------------------------------------------------
export interface HallOpts {
  width: number; depth: number; wallHeight: number; platformHeight?: number; wallColor?: string; columnColor?: string;
  roofColor?: string; roofHeight?: number; doubleEave?: boolean; overhang?: number; baseColor?: string; steps?: boolean;
  columns?: number; ridge?: number; lift?: number; doorColor?: string; windowColor?: string; friezeColor?: string;
  pyramid?: boolean; roofMetalness?: number; roofRoughness?: number; columnRadius?: number;
}

export function buildHall(opts: HallOpts): THREE.Group {
  const g = new THREE.Group();
  const width = opts.width, depth = opts.depth, wh = opts.wallHeight;
  const platformH = opts.platformHeight ?? 1.0;
  const baseMat = standard(opts.baseColor ?? '#d8d2c5', { roughness: 0.9 });
  const wallMat = standard(opts.wallColor ?? '#efe9dc', { roughness: 0.85 });
  const colMat = standard(opts.columnColor ?? '#9e3327', { roughness: 0.62 });
  const roofColor = opts.roofColor ?? '#c19334';
  const overhang = opts.overhang ?? Math.max(0.9, Math.min(width, depth) * 0.12);
  const roofH = opts.roofHeight ?? Math.max(1.8, depth * 0.5);
  const friezeColor = opts.friezeColor ?? '#2d5558';

  // Platform + front steps
  addBox(g, width + 2.4, platformH, depth + 2.4, baseMat, 0, platformH / 2, 0);
  if (opts.steps !== false) {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const sh = platformH * (1 - i / steps);
      addBox(g, Math.min(width * 0.42, 12), sh, 0.55, baseMat, 0, sh / 2, depth / 2 + 1.2 + 0.28 + i * 0.55);
    }
  }
  // Body
  addBox(g, width, wh, depth, wallMat, 0, platformH + wh / 2, 0);
  // Front columns
  const colCount = opts.columns ?? Math.max(4, Math.round(width / 3.2));
  const colR = opts.columnRadius ?? Math.max(0.16, Math.min(0.34, width * 0.016));
  for (let i = 0; i < colCount; i++) {
    const x = -width / 2 + (i / (colCount - 1)) * width;
    addCylinder(g, colR, colR * 1.08, wh + 0.45, 8, colMat, x, platformH + (wh + 0.45) / 2, depth / 2 + 0.35);
  }
  // Front door + side lattice windows
  const doorH = wh * 0.62, doorW = Math.min(width * 0.24, 3.6);
  addBox(g, doorW, doorH, 0.12, standard(opts.doorColor ?? '#5a2a1e', { roughness: 0.7 }), 0, platformH + doorH / 2 + 0.1, depth / 2 + 0.07);
  const winMat = standard(opts.windowColor ?? '#284a55', { roughness: 0.3, metalness: 0.2 });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      addBox(g, width * 0.12, wh * 0.36, 0.1, winMat, s * (width * (0.22 + k * 0.16)), platformH + wh * 0.58, depth / 2 + 0.06);
    }
  }
  // Frieze under eaves
  addBox(g, width + 0.5, Math.max(0.4, wh * 0.11), depth + 0.5, standard(friezeColor, { roughness: 0.6, metalness: 0.15 }), 0, platformH + wh - 0.12, 0);

  const roofOptsBase: Omit<HipRoofOpts, 'width' | 'depth' | 'height'> = {
    color: roofColor, lift: opts.lift, roughness: opts.roofRoughness ?? 0.45, metalness: opts.roofMetalness ?? 0.22, ornaments: true, pyramid: opts.pyramid,
  };
  const eaveY = platformH + wh + 0.3;
  if (opts.doubleEave) {
    const lowerH = roofH * 0.78;
    const lower = createHipRoof({ ...roofOptsBase, width: width + overhang * 2, depth: depth + overhang * 2, height: lowerH, ridge: opts.ridge });
    lower.position.y = eaveY;
    g.add(lower);
    const upperW = width * 0.68, upperD = depth * 0.66, upperH = wh * 0.46;
    const upperY = eaveY + lowerH * 0.42;
    addBox(g, upperW, upperH, upperD, wallMat, 0, upperY + upperH / 2, 0);
    addBox(g, upperW + 0.4, Math.max(0.35, wh * 0.1), upperD + 0.4, standard(friezeColor, { roughness: 0.6, metalness: 0.15 }), 0, upperY + upperH - 0.1, 0);
    // upper columns
    const upperCols = Math.max(4, Math.round(colCount * 0.7));
    for (let i = 0; i < upperCols; i++) {
      const x = -upperW / 2 + (i / (upperCols - 1)) * upperW;
      addCylinder(g, colR * 0.9, colR * 0.95, upperH + 0.4, 8, colMat, x, upperY + (upperH + 0.4) / 2, upperD / 2 + 0.28);
    }
    for (let k = -1; k <= 1; k += 2) addBox(g, upperW * 0.16, upperH * 0.4, 0.1, winMat, k * upperW * 0.22, upperY + upperH * 0.58, upperD / 2 + 0.06);
    const top = createHipRoof({ ...roofOptsBase, width: upperW + overhang * 1.8, depth: upperD + overhang * 1.8, height: roofH * 0.92, ridge: opts.ridge !== undefined ? opts.ridge * 0.7 : undefined });
    top.position.y = upperY + upperH + 0.28;
    g.add(top);
  } else {
    const roof = createHipRoof({ ...roofOptsBase, width: width + overhang * 2, depth: depth + overhang * 2, height: roofH, ridge: opts.ridge });
    roof.position.y = eaveY;
    g.add(roof);
  }
  // Eave shadow band: a thin dark strip just below the roof edge gives crisp visual separation.
  addBox(g, width + overhang * 1.6, 0.16, depth + overhang * 1.6, standard('#4b3b2a', { roughness: 0.9 }), 0, eaveY - 0.11, 0);
  return g;
}

// ---------------------------------------------------------------------------
// Pagoda
// ---------------------------------------------------------------------------
export interface PagodaOpts {
  tiers: number; baseRadius: number; tierHeight: number; wallColor: string; roofColor: string; spireColor?: string;
  baseColor?: string; roofOverhang?: number; roofHeightFactor?: number; taper?: number; glowWindow?: boolean; baseHeight?: number; balcony?: boolean;
}
export function buildPagoda(opts: PagodaOpts): THREE.Group {
  const g = new THREE.Group();
  const baseH = opts.baseHeight ?? 1.2;
  addCylinder(g, opts.baseRadius * 1.5, opts.baseRadius * 1.65, baseH, 8, standard(opts.baseColor ?? '#c9c2b4', { roughness: 0.92 }), 0, baseH / 2, 0);
  const wallMat = standard(opts.wallColor, { roughness: 0.78 });
  const roofMat = standard(opts.roofColor, { roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
  const trimMat = standard('#9d3728', { roughness: 0.6 });
  const winMat = glowMat('#3c2f20', '#ffb95e', 3.4, 0.25, { roughness: 0.5 });
  let y = baseH;
  let r = opts.baseRadius;
  for (let t = 0; t < opts.tiers; t++) {
    const h = opts.tierHeight * (1 - t * 0.055);
    const rTop = r * (opts.taper ?? 0.92);
    // body
    const body = new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, h, 8, 1, false), wallMat);
    body.position.y = y + h / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
    // corner pillars / trim
    for (let s = 0; s < 8; s++) {
      const a = (s / 8) * Math.PI * 2 + Math.PI / 8;
      addCylinder(g, 0.12, 0.14, h, 6, trimMat, Math.cos(a) * r * 0.96, y + h / 2, Math.sin(a) * r * 0.96);
    }
    // glowing arched windows on 4 cardinal faces
    if (opts.glowWindow !== false) {
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        const rad = r * Math.cos(Math.PI / 8) * 0.985;
        const bx = Math.sin(a) * rad, bz = Math.cos(a) * rad;
        const win = addBox(g, r * 0.34, h * 0.42, 0.12, winMat, bx, y + h * 0.5, bz, { y: a });
        void win;
      }
    }
    // roof
    const eaveR = r * (opts.roofOverhang ?? 1.45);
    const roofH = r * (opts.roofHeightFactor ?? 0.52);
    const roof = createRadialRoof(rTop * 0.62, eaveR, roofH, opts.roofColor, { lift: Math.max(0.25, r * 0.08), metalness: 0.25, roughness: 0.48 });
    roof.position.y = y + h - roofH * 0.55; // overlap slightly with the wall top
    g.add(roof);
    if (opts.balcony) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.1, 6, 8), trimMat);
      ring.rotation.x = Math.PI / 2; ring.rotation.z = Math.PI / 8; ring.position.y = y + h + roofH * 0.15;
      g.add(ring);
    }
    y += h + roofH * 0.42;
    r = rTop * 0.95;
  }
  // Spire
  const spireMat = standard(opts.spireColor ?? '#d6ae58', { roughness: 0.32, metalness: 0.55 });
  const spireBase = y + 0.2;
  addCylinder(g, r * 0.45, r * 0.6, r * 0.5, 8, spireMat, 0, spireBase + r * 0.25, 0);
  for (let i = 0; i < 5; i++) {
    const rr = r * (0.62 - i * 0.09);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, r * 0.055, 6, 12), spireMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = spireBase + r * 0.5 + i * r * 0.24; g.add(ring);
  }
  addCone(g, r * 0.37, r * 2.3, 8, spireMat, 0, spireBase + r * 1.65 + r * 0.5, 0);
  addSphere(g, r * 0.23, spireMat, 0, spireBase + r * 3.05, 0, 8, 6);
  return g;
}

// ---------------------------------------------------------------------------
// Paifang (memorial archway)
// ---------------------------------------------------------------------------
export interface PaifangOpts {
  width: number; height: number; bays?: number; columnColor?: string; roofColor?: string; beamColor?: string;
  plaque?: string; plaqueColors?: SignOpts; columnRadius?: number; roofHeight?: number; baseColor?: string;
}
export function buildPaifang(opts: PaifangOpts): THREE.Group {
  const g = new THREE.Group();
  const bays = opts.bays ?? 3;
  const width = opts.width, H = opts.height;
  const colCount = bays + 1;
  const colMat = standard(opts.columnColor ?? '#dfd8c8', { roughness: 0.85 });
  const beamMat = standard(opts.beamColor ?? opts.columnColor ?? '#c9c2b2', { roughness: 0.8 });
  const roofColor = opts.roofColor ?? '#2e5f8f';
  const colR = opts.columnRadius ?? H * 0.032;
  const bayW = width / bays;
  const xs: number[] = [];
  for (let i = 0; i < colCount; i++) xs.push(-width / 2 + i * bayW);
  xs.forEach((x, i) => {
    const big = bays === 1 || i === 0 || i === colCount - 1 || i === Math.floor(colCount / 2);
    addBox(g, colR * 2.8, H * 0.08, colR * 2.8, standard(opts.baseColor ?? '#c0b9aa', { roughness: 0.95 }), x, H * 0.04, 0);
    addCylinder(g, colR, colR * 1.08, H, 10, colMat, x, H / 2, 0);
    addSphere(g, colR * 1.3, colMat, x, H + colR * 0.8, 0, 8, 6);
    void big;
  });
  // horizontal beams
  const beamH = Math.max(0.35, H * 0.085);
  addBox(g, width + colR * 2, beamH, colR * 1.8, beamMat, 0, H * 0.78, 0);
  addBox(g, width + colR * 3, beamH * 0.72, colR * 1.9, beamMat, 0, H * 0.92, 0);
  // roofs over each bay, with the centre bay slightly taller
  for (let b = 0; b < bays; b++) {
    const cx = -width / 2 + bayW * (b + 0.5);
    const isCenter = bays % 2 === 1 ? b === Math.floor(bays / 2) : false;
    const rw = bayW + colR * 2.5, rh = opts.roofHeight ?? Math.max(0.55, H * 0.12);
    const roof = createHipRoof({ width: rw, depth: 2.2, height: rh * (isCenter ? 1.35 : 1.0), color: roofColor, ornaments: false, lift: rh * 0.35, roughness: 0.45, metalness: 0.2 });
    roof.position.set(cx, H * (isCenter ? 1.02 : 0.985), 0);
    g.add(roof);
  }
  if (opts.plaque) {
    const signH = H * 0.13;
    addSign(g, opts.plaque, signH, 0, H * 0.87, colR * 1.25, { fontSize: 110, letterSpacing: 0.1, padding: 36, background: '#1b3a5c', border: '#c9a45c', color: '#f8e2a8', ...opts.plaqueColors });
  }
  return g;
}

// ---------------------------------------------------------------------------
// Instanced helpers
// ---------------------------------------------------------------------------
export function makeInstancedSpheres(parent: THREE.Object3D, positions: [number, number, number][], radius: number, material: THREE.Material, scale?: [number, number, number]): THREE.InstancedMesh | null {
  if (!positions.length) return null;
  const geo = new THREE.SphereGeometry(radius, 8, 6);
  const inst = new THREE.InstancedMesh(geo, material, positions.length);
  const m = new THREE.Matrix4(); const s = new THREE.Vector3(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  positions.forEach((p, i) => { m.compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion(), s); inst.setMatrixAt(i, m); });
  inst.instanceMatrix.needsUpdate = true; inst.frustumCulled = false;
  parent.add(inst);
  return inst;
}

/** Extract a simple point list for lamps along a polyline at a fixed height. */
export function lampPointsAlong(points: [number, number][], y: number, spacing: number, offset = 0): [number, number, number][] {
  const out: [number, number, number][] = [];
  let carry = spacing * 0.5;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const dx = b[0] - a[0], dz = b[1] - a[1]; const len = Math.hypot(dx, dz); if (len < 0.01) continue;
    const nx = -dz / len, nz = dx / len;
    let d = spacing - carry;
    while (d <= len) {
      const t = d / len;
      out.push([a[0] + dx * t + nx * offset, y, a[1] + dz * t + nz * offset]);
      d += spacing;
    }
    carry = len - (d - spacing);
  }
  return out;
}

export { U, lerp };

// ---------------------------------------------------------------------------
// Vegetation / canopy helpers
// ---------------------------------------------------------------------------
const treeMatCache = new Map<string, THREE.MeshStandardMaterial>();
export function treeMat(color: string) {
  let m = treeMatCache.get(color); if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, flatShading: true }); treeMatCache.set(color, m); } return m;
}
/** Low-poly broadleaf or conifer tree (local origin at trunk base). */
export function addTree(parent: THREE.Object3D, x: number, y: number, z: number, height = 8, color = '#416a49', variant = 0): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = standard('#5a4635', { roughness: 0.95 });
  addCylinder(g, height * 0.035, height * 0.055, height * 0.45, 5, trunkMat, 0, height * 0.225, 0);
  const col = color;
  if (variant === 1) {
    // conifer
    const cone1 = addCone(g, height * 0.24, height * 0.5, 6, treeMat(col), 0, height * 0.48, 0);
    const cone2 = addCone(g, height * 0.18, height * 0.42, 6, treeMat(col), 0, height * 0.72, 0);
    void cone1; void cone2;
  } else {
    const r = height * 0.3;
    addSphere(g, r, treeMat(col), 0, height * 0.64, 0, 6, 4, [1, 0.82, 1]);
    addSphere(g, r * 0.72, treeMat(col), r * 0.55, height * 0.56, r * 0.18, 5, 4, [1, 0.8, 1]);
    addSphere(g, r * 0.66, treeMat(col), -r * 0.48, height * 0.55, -r * 0.22, 5, 4, [1, 0.8, 1]);
    addSphere(g, r * 0.55, treeMat(col), 0, height * 0.84, 0, 5, 4);
  }
  g.position.set(x, y, z);
  g.rotation.y = (x * 0.37 + z * 0.19) % 6.283;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  parent.add(g);
  return g;
}

/** Curved barrel canopy extruded along X, arcing across Z. Origin at eave level; rise above. */
export function createArcCanopy(width: number, depth: number, rise: number, color: string, opts: { xSeg?: number; zSeg?: number; doubleSided?: boolean; opacity?: number; roughness?: number; metalness?: number } = {}): THREE.Mesh {
  const nx = opts.xSeg ?? 16, nz = opts.zSeg ?? 16;
  const pos: number[] = []; const idx: number[] = [];
  for (let j = 0; j <= nz; j++) {
    const t = j / nz; const z = (t - 0.5) * depth; const arch = Math.sin(Math.PI * t);
    for (let i = 0; i <= nx; i++) {
      const s = i / nx; const x = (s - 0.5) * width;
      const endDrop = 1 - 0.12 * Math.pow(Math.abs(s - 0.5) * 2, 4);
      pos.push(x, rise * arch * endDrop, z);
    }
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mat = standard(color, { roughness: opts.roughness ?? 0.35, metalness: opts.metalness ?? 0.45, side: THREE.DoubleSide, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1 });
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

/** Ribbon path draped over the terrain (world coordinates). */
export function buildStonePathMesh(points: [number, number][], width: number, terrain: { heightAt: (x: number, z: number) => number }, color: string, yOff = 0.16, roughness = 0.9): THREE.Mesh {
  const pos: number[] = []; const idx: number[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    let nx = 0, nz = 0;
    if (i > 0) { const dx = p[0] - points[i - 1][0], dz = p[1] - points[i - 1][1]; const l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; }
    if (i < n - 1) { const dx = points[i + 1][0] - p[0], dz = points[i + 1][1] - p[1]; const l = Math.hypot(dx, dz) || 1; nx += -dz / l; nz += dx / l; }
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const hw = width / 2;
    const lx = p[0] + nx * hw, lz = p[1] + nz * hw, rx = p[0] - nx * hw, rz = p[1] - nz * hw;
    pos.push(lx, terrain.heightAt(lx, lz) + yOff, lz, rx, terrain.heightAt(rx, rz) + yOff, rz);
    if (i < n - 1) { const a = i * 2; idx.push(a, a + 2, a + 1, a, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const normals = new Float32Array(pos.length); for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setIndex(idx); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, standard(color, { roughness, metalness: 0.02, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Collects many static boxes per material and emits one InstancedMesh per material (cheap draw calls). */
export class BoxBatch {
  private batches = new Map<THREE.Material, THREE.Matrix4[]>();
  private readonly unit = new THREE.BoxGeometry(1, 1, 1);
  add(center: THREE.Vector3, quat: THREE.Quaternion, scale: THREE.Vector3, mat: THREE.Material) {
    let arr = this.batches.get(mat); if (!arr) this.batches.set(mat, arr = []);
    const m = new THREE.Matrix4().compose(center, quat, scale); arr.push(m);
  }
  addYaw(center: THREE.Vector3, yaw: number, sx: number, sy: number, sz: number, mat: THREE.Material) {
    this.add(center, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz), mat);
  }
  /** local X runs from a to b. */
  addBeam(a: THREE.Vector3, b: THREE.Vector3, thick: number, mat: THREE.Material, width = thick) {
    const dir = new THREE.Vector3().subVectors(b, a); const len = dir.length(); if (len < 0.01) return;
    const yaw = Math.atan2(-dir.z, dir.x); const dxz = Math.hypot(dir.x, dir.z); const pitch = Math.atan2(dir.y, dxz);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));
    this.add(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(len, thick, width), mat);
  }
  build(parent: THREE.Object3D, opts: { castShadow?: boolean; receiveShadow?: boolean; frustumCulled?: boolean } = {}) {
    for (const [mat, mats] of this.batches) {
      const inst = new THREE.InstancedMesh(this.unit, mat, mats.length);
      for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = opts.castShadow ?? true; inst.receiveShadow = opts.receiveShadow ?? true;
      inst.frustumCulled = opts.frustumCulled ?? false;
      if (!inst.frustumCulled) inst.computeBoundingSphere();
      parent.add(inst);
    }
  }
}
