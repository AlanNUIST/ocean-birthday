"""Preload a public example and GLORYS12 monthly normals for GitHub Pages."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import base64, datetime, hashlib, json, os, re, sys, time, urllib.request

ROOT=Path(__file__).resolve().parents[1]
DAY=datetime.date.fromisoformat(sys.argv[1] if len(sys.argv)>1 else '1993-06-25').isoformat()
KEYS=['uo0','uo1','vo0','vo1','thetao0','thetao1']
BASE='https://wmts.marine.copernicus.eu/teroWmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GLOBAL_MULTIYEAR_PHY_001_030/cmems_mod_glo_phy_my_0.083deg'
NORMAL='-climatology_P1M-m_202311'
DAILY='_P1D-m_202311'

def tile(dataset,date,key):
    var,col=key[:-1],key[-1]
    scale='-2/34' if var=='thetao' else '-1.5/1.5'
    url=(f'{BASE}{dataset}/{var}&TILEMATRIXSET=EPSG:4326@2x&TILEMATRIX=0&TILEROW=0'
         f'&TILECOL={col}&TIME={date}&STYLE=cmap:viridis,range:{scale}&FORMAT=image/png')
    for i in range(2):
        try:
            with urllib.request.urlopen(url,timeout=24) as response:
                data=response.read()
            if data[:8]!=b'\x89PNG\r\n\x1a\n' or len(data)<6000 or data[16:24]!=b'\x00\x00\x02\x00'*2:
                raise ValueError(f'unexpected tile {key} ({len(data)} bytes)')
            return base64.b64encode(data).decode()
        except Exception:
            if i:
                err=sys.exc_info()[1]
                if getattr(err,'code',0)==400:
                    print('WMTS date check',date,key,err.read(320),flush=True)
                raise
            time.sleep(1)

def load(executor,dataset,date):
    futures={key:executor.submit(tile,dataset,date,key) for key in KEYS}
    try:
        result={key:f.result() for key,f in futures.items()}
        print(dataset,date,*(len(v) for v in result.values()),flush=True)
        return result
    except Exception as exc:
        print('Live fallback',dataset,date,exc,flush=True)
        return None

def save(days,urls):
    # Each completed month can be used even if another one times out.
    code='// Copernicus Marine Service, GLORYS12V1, surface WMTS.\n'
    code+='const DAILY_CACHE='+json.dumps(days)+';\nconst CLIMATE_URLS='+json.dumps(urls)+';\n'
    (ROOT/'assets'/'daily.js').write_text(code)

def inspect_calendar(dataset):
    service='https://wmts.marine.copernicus.eu/teroWmts/GLOBAL_MULTIYEAR_PHY_001_030/cmems_mod_glo_phy_my_0.083deg'
    try:
        with urllib.request.urlopen(service+dataset+'?request=GetCapabilities&service=WMTS',timeout=12) as response:
            meta=response.read().decode()
        dates=sorted(set(re.findall(r'20[0-9]{2}-[01][0-9]-[0-3][0-9]T[0-9:.]+Z',meta)))
        print('Calendar',dataset,len(dates),dates[:12],dates[-1:],flush=True)
        print('Time dimension',re.findall('.{0,26}2004-01-.{0,80}',meta)[:2],flush=True)
    except Exception as exc:
        print('Calendar unavailable',exc,flush=True)

def main():
    start=time.monotonic()
    with ThreadPoolExecutor(max_workers=3) as executor:
        example=load(executor,DAILY,DAY)
        days={DAY:example} if example else {}
        urls={}
        save(days,urls)
        if not os.getenv('GITHUB_ACTIONS'):return
        inspect_calendar(NORMAL)
        inspect_calendar(DAILY)
        folder=ROOT/'dist'/'pages'/'climate'
        folder.mkdir(parents=True,exist_ok=True)
        first=int(DAY[5:7])
        for offset in range(12):
            if time.monotonic()-start>163:break
            month=f'{(first-1+offset)%12+1:02}'
            # 2004 indexes the twelve monthly means in the catalogue.
            tiles=load(executor,NORMAL,'2004-'+month+'-16')
            if not tiles:continue
            raw=json.dumps(tiles,separators=(',',':')).encode()
            file=f'{month}.{hashlib.sha256(raw).hexdigest()[:12]}.json'
            (folder/file).write_bytes(raw)
            urls[month]='climate/'+file
            save(days,urls)

if __name__=='__main__':
    main()
