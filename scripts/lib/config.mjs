// Shared geographic configuration for the Nanjing 3D Atlas data pipeline.
export const BBOX = {
  west: 118.58,
  south: 31.86,
  east: 119.04,
  north: 32.20,
};
export const CENTER = {
  lon: 118.81,
  lat: 32.03,
};
export const TILE_ZOOM = 14;
export const DEM_ZOOM = 13;
export const BASE_ELEVATION = 12.0;
export const M_PER_DEG_LAT = 110574.0;
export const M_PER_DEG_LON = 111320.0 * Math.cos((CENTER.lat * Math.PI) / 180);
export const TILE_SOURCE = 'https://tiles.openfreemap.org/planet';
export const DEM_SOURCE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
export const USER_AGENT = 'Nanjing3DAtlas/0.1 (local non-commercial city visualization; OSM data)';

/** Project WGS84 lon/lat to local world metres. x = east, z = south. */
export function project(lon, lat) {
  return [(lon - CENTER.lon) * M_PER_DEG_LON, (CENTER.lat - lat) * M_PER_DEG_LAT];
}
export function unproject(x, z) {
  return [CENTER.lon + x / M_PER_DEG_LON, CENTER.lat - z / M_PER_DEG_LAT];
}
export function lonLatToTile(lon, lat, z) {
  const n = 2 ** z;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n,
  );
  return [x, y];
}
export function tileRange(bbox, z) {
  const [x0, y1] = lonLatToTile(bbox.west, bbox.south, z);
  const [x1, y0] = lonLatToTile(bbox.east, bbox.north, z);
  return { x0, x1, y0, y1, count: (x1 - x0 + 1) * (y1 - y0 + 1) };
}
export function tileToLonLat(x, y, z) {
  const n = 2 ** z;
  const lon = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return [lon, lat];
}
export function tileAlignedBBox(z = TILE_ZOOM) {
  const r = tileRange(BBOX, z);
  const n = 2 ** z;
  const lonW = (r.x0 / n) * 360 - 180;
  const lonE = ((r.x1 + 1) / n) * 360 - 180;
  const latN = (Math.atan(Math.sinh(Math.PI * (1 - (2 * r.y0) / n))) * 180) / Math.PI;
  const latS = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (r.y1 + 1)) / n))) * 180) / Math.PI;
  return { west: lonW, east: lonE, north: latN, south: latS, ...r };
}
export const DATA_BBOX = tileAlignedBBox();
export function worldBounds() {
  const [minX, minZ] = project(DATA_BBOX.west, DATA_BBOX.north); // north-west => min x, min z
  const [maxX, maxZ] = project(DATA_BBOX.east, DATA_BBOX.south);
  return { minX, maxX, minZ, maxZ };
}
