"""Generate the projection and coast lookup for the standalone browser renderer.
Usage: python tools/build_grid.py path/to/world_map.gpkg
Requires PROJ >= 9.6, numpy, pillow, geopandas, matplotlib.
"""
from pathlib import Path
import os,sys,base64
import numpy as np
from PIL import Image,ImageDraw
import geopandas as gp
from matplotlib import colormaps
if os.getenv('OCEAN_PROJ_LIB'):
    import ctypes as c
    lib=c.CDLL(os.environ['OCEAN_PROJ_LIB'])
    lib.proj_create.argtypes=[c.c_void_p,c.c_char_p]
    lib.proj_create.restype=c.c_void_p
    proj=lib.proj_create(None,b'+proj=spilhaus +ellps=WGS84')
    assert proj
    lib.proj_trans_generic.argtypes=[c.c_void_p,c.c_int]+[c.c_void_p,c.c_size_t,c.c_size_t]*4
    lib.proj_trans_generic.restype=c.c_size_t
    def inverse(x,y):
        x,y=np.ascontiguousarray(x,'d').copy(),np.ascontiguousarray(y,'d').copy()
        lib.proj_trans_generic(proj,-1,x.ctypes.data,8,x.size,y.ctypes.data,8,y.size,None,0,0,None,0,0)
        return np.degrees(x),np.degrees(y)
else:
    from pyproj import Proj
    p=Proj('+proj=spilhaus +ellps=WGS84')
    def inverse(x,y):return p(x,y,inverse=True)
root=Path(__file__).resolve().parents[1]
def encoded(buf):
    return base64.b64encode(buf).decode('ascii')
# PROJ Spilhaus projection, default WGS84 orientation.
H=11802000
N=192
def project(t):
    lon,lat=inverse(*np.meshgrid(t,-t))
    # The numerical inverse can fail at the four singular corners on land.
    for k in range(1,14):
        bad=~np.isfinite(lat)
        if not bad.any():break
        i,j=np.nonzero(bad)
        lon[bad],lat[bad]=inverse(t[j]*(1-k/200),-t[i]*(1-k/200))
    assert np.isfinite(lat).all()
    r=np.cos(np.deg2rad(lat))
    return np.array([np.cos(np.deg2rad(lon))*r,np.sin(np.deg2rad(lon))*r,np.sin(np.deg2rad(lat))])
sphere=project(np.linspace(-H,H,N+1))
# Second differences compress the smooth XYZ grid, including across 180 degrees.
cart=np.rint(sphere*32767).astype(np.int32)
d=np.diff(np.pad(cart,((0,0),(0,0),(2,0))),n=2,axis=2).ravel()
def varints(values):
    b=bytearray()
    for i in values.tolist():
        while i>127:b.append(128|(i&127));i>>=7
        b.append(i)
    return encoded(b)
xyz=varints((d<<1)^(d>>31))
W=14400
img=Image.new('1',(W,W//2))
draw=ImageDraw.Draw(img)
def paint(ls):
    verts=np.asarray(ls.coords)[:,:2]
    draw.polygon([tuple(v) for v in (verts+[180,-90])*[W/360,-W/360]],fill=1)
for geom in gp.read_file(sys.argv[1],layer='countries').geometry:
    for poly in getattr(geom,'geoms',[geom]):
        if not poly.is_empty:paint(poly.exterior)
mask=np.asarray(img)
S=2304
flat=np.zeros((S,S),np.uint8)
def ix(x):return np.clip(x.astype(int),0,N-1)
xx=(np.arange(S)+.5)*N/S
i=ix(xx)
sx=sphere[:,:,i]*(1-(xx-i))+sphere[:,:,i+1]*(xx-i)
for k,y in enumerate(xx):
    j=int(y)
    x,y,z=sx[:,j]*(1-(y-j))+sx[:,j+1]*(y-j)
    a=(W/2+np.arctan2(y,x)*W/(2*np.pi)).astype(int)%W
    b=(W/4-np.arctan2(z,np.hypot(x,y))*W/(2*np.pi)).astype(int)
    # Natural Earth is clipped at the geographic poles. The south pole is land.
    flat[k]=(1-mask[b,a])*(b<W*179/360)
runs=np.diff(np.r_[0,np.flatnonzero(np.diff(np.r_[0,flat.ravel()])),S*S])
# The first run is land, even if it has length zero.
coast=varints(runs)
rgb=encoded(np.rint(colormaps['viridis'](np.arange(256))[:,:3]*255).astype('uint8').tobytes())
(root/'assets'/'grid.js').write_text(f'// Generated with tools/build_grid.py. Natural Earth / PROJ.\nconst OCEAN_GRID={{n:{N},size:{S},coast:"{coast}",xyz:"{xyz}",palette:"{rgb}"}};\n')
print(len(xyz), len(coast), flat.mean())
if os.environ.get('GRID_PREVIEW'):
    Image.fromarray(flat*255).resize((700,700)).save(os.environ['GRID_PREVIEW'])
    for pt in [(.29,.65),(.58,.4),(.72,.365),(.76,.55),(.17,.375),(.63,.75),(.4,.6),(.9,.39),(.6,.89)]:
        print(pt,inverse(np.array([(pt[0]*2-1)*H]),np.array([(1-pt[1]*2)*H])))
