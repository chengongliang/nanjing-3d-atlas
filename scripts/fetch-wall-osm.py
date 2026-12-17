#!/usr/bin/env python3
"""Fetch Nanjing Ming City Wall ways from the OSM API using a narrow corridor of small map chunks.
Caches responses in /tmp and emits data/overpass/wall-ways.json + gates-osm.json.
OSM data (c) OpenStreetMap contributors, ODbL."""
import json, os, sys, time, urllib.request, urllib.error, xml.etree.ElementTree as ET, hashlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path('/tmp/nanjing_osm_chunks'); CACHE.mkdir(exist_ok=True)
OUT = ROOT / 'data' / 'overpass'; OUT.mkdir(parents=True, exist_ok=True)
UA = 'Nanjing3DAtlas/0.1 (local non-commercial visualization; contact: local-user)'

# Approximate wall corridor control points (lon, lat), following gates and wall corners.
PTS = [
 (118.7840,32.0905),(118.7805,32.0860),(118.7810,32.0770),(118.7818,32.0730),
 (118.7850,32.0680),(118.7915,32.0642),(118.7970,32.0615),(118.8030,32.0610),
 (118.8079,32.0600),(118.8130,32.0540),(118.8165,32.0480),(118.8221,32.0408),
 (118.8170,32.0340),(118.8100,32.0280),(118.8020,32.0260),(118.7990,32.0270),
 (118.7945,32.0251),(118.7908,32.0164),(118.7875,32.0099),(118.7815,32.0105),
 (118.7764,32.0140),(118.7710,32.0120),(118.7660,32.0150),(118.7635,32.0240),
 (118.7645,32.0335),(118.7610,32.0410),(118.7590,32.0448),(118.7550,32.0480),
 (118.7523,32.0496),(118.7490,32.0560),(118.7460,32.0640),(118.7430,32.0740),
 (118.7416,32.0887),(118.7460,32.0930),(118.7550,32.0950),(118.7660,32.0950),
 (118.7760,32.0930),(118.7840,32.0905),
]

# densify corridor at ~350 m
corridor=[]
for i in range(len(PTS)-1):
    (x0,y0),(x1,y1)=PTS[i],PTS[i+1]
    n=max(1,int(max(abs(x1-x0)*95000,abs(y1-y0)*111000)/350))
    for k in range(n):
        t=k/n; corridor.append((x0+(x1-x0)*t,y0+(y1-y0)*t))
corridor.append(PTS[-1])

# Deduplicate chunk cells on a 0.015 x 0.015 grid. Each chunk is 0.036 x 0.030 deg.
CELL=0.015; HW=0.018; HH=0.015
cells=set()
for lon,lat in corridor:
    cx=round(lon/CELL)*CELL; cy=round(lat/CELL)*CELL
    # add cell generating this point too
    cells.add((round(cx,4),round(cy,4)))
# keep cells whose bbox intersects corridor bbox (+margin)
cells=sorted(cells)
print(f'corridor points {len(corridor)}, chunks {len(cells)}', flush=True)

def fetch_bbox(bbox, depth=0):
    w,s,e,n=bbox
    key=f'{w:.5f}_{s:.5f}_{e:.5f}_{n:.5f}'
    fn=CACHE/(key+'.osm')
    if fn.exists() and fn.stat().st_size>500:
        return fn.read_bytes(), bbox
    url=f'https://api.openstreetmap.org/api/0.6/map?bbox={w},{s},{e},{n}'
    for attempt in range(4):
        try:
            req=urllib.request.Request(url, headers={'User-Agent':UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                data=r.read()
            fn.write_bytes(data)
            return data, bbox
        except urllib.error.HTTPError as ex:
            body=ex.read().decode('utf-8','ignore')
            if ex.code==400 and 'too many nodes' in body and depth<3:
                # split into 4 quadrants
                mx=(w+e)/2; my=(s+n)/2
                out=[]; ways=[]
                for q in [(w,s,mx,my),(mx,s,e,my),(w,my,mx,n),(mx,my,e,n)]:
                    d,_=fetch_bbox(q, depth+1)
                    p=_extract(d)
                    out.extend(p[0]); ways.extend(p[1])
                return out, (w,s,e,n), ways
            if ex.code in (429,509):
                time.sleep(10*(attempt+1)); continue
            raise RuntimeError(f'{url}: HTTP {ex.code} {body[:120]}')
        except Exception as ex:
            time.sleep(3*(attempt+1))
    raise RuntimeError(f'failed {url}')

def _extract(data):
    root=ET.fromstring(data)
    nodes={nd.get('id'):(float(nd.get('lon')),float(nd.get('lat'))) for nd in root.findall('node')}
    wall=[]; gates=[]
    for w in root.findall('way'):
        tags={t.get('k'):t.get('v') for t in w.findall('tag')}
        coords=[nodes[nd.get('ref')] for nd in w.findall('nd') if nd.get('ref') in nodes]
        if len(coords)<2: continue
        is_wall=(tags.get('barrier')=='city_wall' or tags.get('man_made')=='city_wall' or tags.get('historic')=='citywalls')
        if is_wall:
            wall.append({'id':w.get('id'),'coords':coords,'tags':{k:v for k,v in tags.items() if k in ('barrier','historic','man_made','name','height','embankment','building','material','layer')}})
        if tags.get('historic')=='city_gate' or tags.get('barrier')=='city_gate' or tags.get('tourism')=='attraction' and '门' in tags.get('name',''):
            gates.append({'id':w.get('id'),'coords':coords,'tags':{k:v for k,v in tags.items() if k in ('historic','barrier','name','building','height','tourism','man_made')}})
    return wall, gates

def job(cell):
    cx,cy=cell
    bbox=(round(cx-HW,5),round(cy-HH,5),round(cx+HW,5),round(cy+HH,5))
    try:
        data,bb=fetch_bbox(bbox)
        wall,gates=_extract(data)
        return {'bbox':bbox,'wall':wall,'gates':gates,'bytes':len(data)}
    except Exception as ex:
        print('ERR',cell,ex,flush=True); return {'bbox':bbox,'wall':[],'gates':[],'error':str(ex)}

results=[]; t0=time.time()
with ThreadPoolExecutor(max_workers=2) as ex:
    for i,r in enumerate(ex.map(job, cells)):
        results.append(r)
        print(f'[{i+1}/{len(cells)}] bbox={r["bbox"]} wall={len(r["wall"])} gates={len(r["gates"])} {time.time()-t0:.0f}s', flush=True)
        time.sleep(0.25)

wall_by_id={}; gates_by_id={}; seen_bboxes=set()
for r in results:
    if r['bbox'] in seen_bboxes: continue
    seen_bboxes.add(r['bbox'])
    for w in r['wall']: wall_by_id[w['id']]=w
    for g in r['gates']: gates_by_id[g['id']]=g
out={'generatedAt':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),'source':'OpenStreetMap API map chunks, ODbL','chunks':len(seen_bboxes),'ways':list(wall_by_id.values())}
(OUT/'wall-ways.json').write_text(json.dumps(out,ensure_ascii=False,indent=1))
(OUT/'gates-osm.json').write_text(json.dumps({'ways':list(gates_by_id.values())},ensure_ascii=False,indent=1))
print(f'done: {len(wall_by_id)} wall ways, {len(gates_by_id)} gates, {sum(len(w["coords"]) for w in wall_by_id.values())} points', flush=True)
