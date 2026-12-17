import { ll } from '../config';
import type { LabelData } from '../types';
import { LANDMARKS } from '../landmarks/definitions';

export type SearchType = 'landmark' | 'road' | 'water' | 'place' | 'poi' | 'peak' | 'park';
export interface SearchEntry {
  id: string; name: string; sub: string; type: SearchType; x: number; z: number;
  landmarkId?: string; haystack: string; priority: number; group: string;
}

const ALIASES: Record<string, string[]> = {
  'zifeng-tower': ['紫峰', '绿地中心', '鼓楼', 'zifeng'],
  'nanjing-museum': ['南博', '南京博物馆', 'museum'],
  'yangtze-bridge': ['长江大桥', '一桥', 'bridge'],
  'nanjing-eye': ['南京之眼', '青奥眼', 'eye bridge'],
  'qingao-center': ['青奥双塔', '国际青年文化中心', 'iycc'],
  'confucius-temple': ['孔庙', '秦淮', '夫子庙秦淮河', '江南贡院', '文德桥', '乌衣巷', '老门东'],
  'zhongshanling': ['中山陵园', '孙中山', '祭堂', '博爱坊'],
  'mingxiaoling': ['明孝陵神道', '石象路', '梅花山', '朱元璋'],
  'xuanwu-lake': ['玄武湖公园', '后湖', '五洲'],
  'nanjing-station': ['南京火车站', '城北站'],
  'nanjing-south-station': ['南京南', '高铁南站', '南站'],
  'jiming-temple': ['鸡鸣寺路', '药师佛塔', '南朝第一寺'],
  'yuejiang-lou': ['阅江楼景区', '狮子山'],
  'zhonghua-gate': ['中华门城堡', '聚宝门', '瓮城'],
  'dabaoen-tower': ['大报恩寺', '琉璃塔', '报恩寺'],
  'olympic-center': ['奥体', '南京奥体'],
  'jiangsu-grand-theatre': ['大剧院', '江苏剧院'],
  'presidential-palace': ['总统府景区', '近代史遗址博物馆', '子超楼', '煦园'],
  'xinjiekou': ['新街口商圈', '孙中山铜像', '德基'],
  'meilinggong': ['美龄宫', '国民政府主席官邸', '项链'],
  'linggusi': ['灵谷寺', '灵谷塔', '无梁殿'],
  'zijin-mountain': ['紫金山', '钟山', '头陀岭', '北高峰', '紫金山顶', 'purple mountain', 'zijin'],
  'yuhuatai': ['雨花台', '雨花台烈士陵园', '烈士纪念碑', '雨花石', '烈士纪念馆'],
  'chaotian-gong': ['朝天宫', '南京市博物馆', '冶城', '大成殿', '棂星门'],
  'nanjing-memorial': ['大屠杀纪念馆', '南京大屠杀纪念馆', '南京大屠杀', '遇难同胞', '国家公祭日', '纪念馆'],
  'laomendong': ['老门东', '老门东历史街区', '箍桶巷', '剪子巷', '老城南'],
  'foding-palace': ['佛顶宫', '牛首山', '佛顶寺', '佛顶塔', '佛顶骨舍利', '舍利'],
  'qixia-temple': ['栖霞寺', '栖霞山', '千佛岩', '舍利塔', '栖霞丹枫', '枫叶'],
};
const TYPE_GROUP: Record<string, string> = { landmark: '名胜地标', place: '城区与地名', road: '道路', water: '水系', poi: '场馆与设施', peak: '山峰', park: '公园景区' };
const PLACE_SUB: Record<string, string> = { city: '城市 / 城区', island: '洲岛', town: '城镇', quarter: '片区', suburb: '近郊', neighbourhood: '街区', village: '乡村', hamlet: '村落' };
const POI_SUB: Record<string, string> = {
  museum: '博物馆', attraction: '景点', college: '高校', hospital: '医院', library: '图书馆', art_gallery: '美术馆', theatre: '剧院',
  stadium: '体育场', sports_centre: '体育中心', town_hall: '公共建筑', place_of_worship: '宗教场所', castle: '历史建筑', gate: '城门',
  railway: '铁路站点', park: '公园', garden: '园林', monument: '纪念碑', theme_park: '主题公园', zoo: '动物园',
};
const ROAD_SUB = ['高速公路', '快速路 / 国道', '主干道', '次干道', '支路'];

export function buildSearchIndex(data: LabelData): SearchEntry[] {
  const entries: SearchEntry[] = [];
  const seen = new Set<string>();
  const landmarkNames = LANDMARKS.map((l) => l.name);
  const isLandmarkLike = (name: string) => landmarkNames.some((n) => n === name || n.includes(name) || name.includes(n));
  const add = (e: Omit<SearchEntry, 'haystack' | 'group'> & { extra?: string; group?: string }) => {
    const key = `${e.type}:${e.name}`;
    if (seen.has(key)) return;
    seen.add(key);
    const haystack = `${e.name} ${e.sub} ${e.extra ?? ''}`.toLowerCase();
    entries.push({ ...e, haystack, group: e.group ?? TYPE_GROUP[e.type] ?? '其他' });
  };
  // landmarks first
  for (const l of LANDMARKS) {
    const [x, z] = ll(l.lon, l.lat);
    add({ id: `landmark:${l.id}`, name: l.name, sub: `${l.category} · ${l.era}`, type: 'landmark', x, z, landmarkId: l.id, priority: 100, extra: `${l.en} ${l.tags.join(' ')} ${l.summary} ${(ALIASES[l.id] ?? []).join(' ')}` });
  }
  // places
  for (const [name, type, x, z, rank] of data.places) {
    if (name === '南京市' || isLandmarkLike(name)) continue;
    add({ id: `place:${name}:${Math.round(x)}:${Math.round(z)}`, name, sub: PLACE_SUB[type] ?? '地名', type: 'place', x, z, priority: 70 - (rank ?? 5) * 4, extra: type });
  }
  // roads (dedupe, keep the longest segment as location)
  const bestRoad = new Map<string, { x: number; z: number; cls: number; len: number }>();
  for (const [name, cls, x, z, , length] of data.roads) {
    if (!name || cls > 6) continue;
    const cur = bestRoad.get(name);
    if (!cur || length > cur.len) bestRoad.set(name, { x, z, cls, len: length });
  }
  for (const [name, r] of bestRoad) if (!isLandmarkLike(name)) add({ id: `road:${name}`, name, sub: ROAD_SUB[Math.min(4, r.cls)] ?? '道路', type: 'road', x: r.x, z: r.z, priority: 45 - r.cls * 4, extra: '道路 街 巷 路 大道' });
  // waters
  for (const [name, kind, x, z] of data.waters) if (!isLandmarkLike(name)) add({ id: `water:${name}:${Math.round(x)}`, name, sub: '湖泊 / 水系', type: 'water', x, z, priority: 50, extra: kind });
  // peaks
  for (const [name, elev, x, z] of data.peaks) if (!isLandmarkLike(name)) add({ id: `peak:${name}`, name, sub: `山峰 · 海拔约 ${Math.round(elev)} 米`, type: 'peak', x, z, priority: 40, extra: '山 峰 岭' });
  // parks
  for (const [name, x, z] of data.parks) if (!isLandmarkLike(name)) add({ id: `park:${name}:${Math.round(x)}`, name, sub: '公园 / 风景区', type: 'park', x, z, priority: 38, extra: '公园 景区 湿地' });
  // POIs
  for (const [name, kind, , x, z] of data.pois) {
    if (!name || name.length > 14 || !(kind in POI_SUB) || kind === 'park' || kind === 'railway' || kind === 'information') continue;
    if (isLandmarkLike(name)) continue;
    add({ id: `poi:${name}:${Math.round(x)}:${Math.round(z)}`, name, sub: POI_SUB[kind], type: 'poi', x, z, priority: kind === 'museum' || kind === 'attraction' ? 36 : 28, extra: `${kind} ${POI_SUB[kind]} ${name}` });
  }
  return entries;
}

export class SearchIndex {
  readonly entries: SearchEntry[];
  constructor(data: LabelData) { this.entries = buildSearchIndex(data); }

  search(query: string, limit = 12): SearchEntry[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const out: { e: SearchEntry; score: number }[] = [];
    for (const e of this.entries) {
      const name = e.name.toLowerCase();
      let score = 0;
      let ok = true;
      for (const t of tokens) {
        if (!e.haystack.includes(t)) { ok = false; break; }
        if (name === t) score += 1400;
        else if (name.startsWith(t)) score += 900;
        else if (name.includes(t)) score += 680;
        else score += 160;
      }
      if (!ok) continue;
      if (q.length > 1 && name.includes(q)) score += 200;
      score += e.priority - Math.min(60, e.name.length * 2);
      if (e.type === 'landmark') score += 180;
      else if (e.type === 'place' || e.type === 'water') score += 30;
      out.push({ e, score });
    }
    out.sort((a, b) => b.score - a.score);
    // keep at most 4 non-landmark entries per group for a balanced dropdown
    const result: SearchEntry[] = [];
    const perGroup = new Map<string, number>();
    for (const { e } of out) {
      const n = perGroup.get(e.type) ?? 0;
      const cap = e.type === 'landmark' ? 6 : e.type === 'poi' ? 3 : 3;
      if (n >= cap) continue;
      perGroup.set(e.type, n + 1);
      result.push(e);
      if (result.length >= limit) break;
    }
    const typeOrder: Record<string, number> = { landmark: 0, place: 1, road: 2, water: 3, poi: 4, peak: 5, park: 6 };
    result.sort((a, b) => (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9));
    return result;
  }
}
