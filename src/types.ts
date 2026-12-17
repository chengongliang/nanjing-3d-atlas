export interface BBox { west: number; east: number; north: number; south: number; x0?: number; x1?: number; y0?: number; y1?: number; }
export interface Manifest {
  name: string; version: string; generatedAt: string;
  bbox: BBox; center: { lon: number; lat: number };
  worldBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  tileZoom: number; buildingPalette: string[];
  counts: Record<string, number>;
  files: Record<string, string>;
  sources: string[]; notes: string[];
}
export interface RoadData { classes: string[]; widths: number[]; items: [number, number, number[]][]; }
export interface WaterData {
  polys: [number, number[], number[][]][];
  lines: [number, number[]][];
  classes: string[]; lineClasses: string[];
}
export interface NatureData { polys: [number, number[], number[][]][]; classes: string[]; }
export interface LabelData {
  pois: [string, string, number, number, number, string][];
  roads: [string, number, number, number, number, number][];
  waters: [string, string, number, number][];
  places: [string, string, number, number, number][];
  peaks: [string, number, number, number][];
  parks: [string, number, number][];
}
export interface WallData { loop: number[]; lengthMeters: number; bounds: { minX: number; maxX: number; minZ: number; maxZ: number }; reconstructedLinks: string[]; }
export interface BuildingSource { height: number; minHeight: number; color: [number, number, number]; seed: number; style: number; infill: boolean; rings: [number, number][][]; }
export interface TerrainRaw {
  cols: number; rows: number; minX: number; maxX: number; minZ: number; maxZ: number; baseElevation: number;
  heights: Float32Array;
}
export type Quality = 'low' | 'balanced' | 'high';
export interface CameraPose { x: number; y: number; z: number; tx: number; ty: number; tz: number; }
