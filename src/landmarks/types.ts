import type * as THREE from 'three';
import type { Terrain } from '../city/Terrain';

export interface BuildContext { terrain: Terrain; }
export interface LandmarkBuildResult {
  group: THREE.Group;
  /** Optional per-frame animation hook. */
  update?: (time: number, dt: number, night: number) => void;
}
export interface ViewSpec {
  /** horizontal distance from target in metres */
  dist: number;
  /** compass-ish azimuth: 0 = camera due south of target, 90 = east, 180 = north, 270 = west */
  az: number;
  /** elevation angle in degrees */
  el: number;
  /** target offset from anchor in local world metres [east, south] */
  targetOffset?: [number, number];
  /** optional absolute target coordinates (takes precedence over targetOffset) */
  targetLonLat?: [number, number];
  /** target height above terrain at target point */
  targetY?: number;
}
export type LandmarkCategory = '古迹' | '山水' | '现代' | '文博';
export interface LandmarkDef {
  id: string;
  name: string;
  en: string;
  category: LandmarkCategory;
  era: string;
  tags: string[];
  summary: string;
  description: string[];
  facts: { label: string; value: string }[];
  lon: number;
  lat: number;
  labelHeight: number;
  elevationOffset?: number;
  pickRadius?: number;
  view: ViewSpec;
  build: (ctx: BuildContext) => LandmarkBuildResult;
  tour?: boolean;
  tourCaption?: string;
  tourHour?: number;
  hidden?: boolean;
}
