"""Bundle a public example day for fast first view. No credentials or tracking."""
from concurrent.futures import ThreadPoolExecutor
import base64,datetime,json,sys,time,urllib.request
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
DAY=datetime.date.fromisoformat(sys.argv[1] if len(sys.argv)>1 else '1993-06-25').isoformat()
def tile(key):
    var,col=key[:-1],key[-1]
    scale='-2/34' if var=='thetao' else '-1.5/1.5'
    url=('https://wmts.marine.copernicus.eu/teroWmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER='
         f'GLOBAL_MULTIYEAR_PHY_001_030/cmems_mod_glo_phy_my_0.083deg_P1D-m_202311/{var}'
         f'&TILEMATRIXSET=EPSG:4326@2x&TILEMATRIX=0&TILEROW=0&TILECOL={col}&TIME={DAY}'
         f'&STYLE=cmap:viridis,range:{scale}&FORMAT=image/png')
    for i in range(3):
        try:
            with urllib.request.urlopen(url,timeout=120) as r:buf=r.read()
            if buf[:8]!=b'\x89PNG\r\n\x1a\n' or len(buf)<6000:raise ValueError('unexpected tile')
            print(DAY,key,len(buf),flush=True)
            return key,base64.b64encode(buf).decode()
        except Exception:
            if i==2:raise
            time.sleep(2+i*2)
with ThreadPoolExecutor(max_workers=3) as executor:
    images=dict(executor.map(tile,['uo0','uo1','vo0','vo1','thetao0','thetao1']))
(ROOT/'assets'/'daily.js').write_text('// Copernicus Marine Service, GLORYS12V1, surface WMTS.\nconst DAILY_CACHE='+json.dumps({DAY:images})+';\n')
