const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export function shichen(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const idx = Math.floor((h + 1) / 2) % 12;
  return `${SHICHEN[idx]}时`;
}
export function formatHour(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const hh = Math.floor(h); const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
export function periodLabel(hour: number, phase: string): string {
  return `${shichen(hour)} · ${phase}`;
}
export function formatNumber(n: number): string {
  return n.toLocaleString('zh-CN');
}
