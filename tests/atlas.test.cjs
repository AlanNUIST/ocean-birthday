// Built-in Node test runner. No external dependencies or network calls.
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const source=['assets/grid.js','atlas.js','marine.js'].map(x=>readFileSync(join(__dirname,'..',x),'utf8')).join('\n');
const {A,M,G}=vm.runInThisContext(source+';({A:Atlas,M:Marine,G:OCEAN_GRID})');
const approx=(a,b,tol=.01)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
test('Spilhaus inverse agrees with PROJ, including a Southern Ocean control point',()=>{
  const p=A.geo(.5,.5);approx(p.lon,66.94970198);approx(p.lat,-49.56371678);
  const q=A.geo(.4,.6);approx(q.lon,-29.74743);approx(q.lat,-59.26278);
  const r=A.geo(.87,.5);approx(r.lon,141.308);approx(r.lat,30.067);
  assert.equal(A.wet(.495,.60),0);assert.equal(A.wet(.40,.60),1);
});
test('Local velocity rotation points east and north on both sides of Antarctica',()=>{
  for(let [x,y] of [[.17,.375],[.4,.6],[.63,.75],[.58,.4],[.87,.5]]){
    const p=A.geo(x,y),east=A.geo(x+.0001*p.e,y+.0001*p.n),north=A.geo(x+.0001*p.n,y-.0001*p.e);
    assert.ok(east.lon>p.lon&&north.lat>p.lat);approx(north.lon,p.lon,.003);approx(east.lat,p.lat,.003);
  }
});
test('WMTS endpoints and color reversal handle land and transparency',()=>{
  let u=new URL(M.url('2000-02-29','vo',1));assert.equal(u.searchParams.get('TIME'),'2000-02-29');
  assert.match(u.searchParams.get('LAYER'),/P1D-m_202311\/vo$/);assert.equal(u.searchParams.get('STYLE'),'cmap:viridis,range:-1.5/1.5');
  let colors=Buffer.from(G.palette,'base64'),arr=[];
  for(let j of [0,96,128,195,255])arr.push(...colors.subarray(j*3,j*3+3),255);
  const v=A.decode(arr.concat([245,245,245,255,32,145,142,0]));
  [0,96,128,195,255].forEach((n,i)=>approx(v[i],n/255,.005));
  assert.ok(isNaN(v[5])&&isNaN(v[6]));
});
test('Samples wrap across the antimeridian and ignore missing cells',()=>{
  const f={w:2,h:2,uo:[0,1,0,1],vo:[.5,.5,.5,.5],thetao:[0,0,1,1]};
  for(let lon of [-180,180,0]){const p=A.sample(f,lon,0);approx(p.u,0);approx(p.v,0);approx(p.t,16)}
  f.uo[0]=NaN;approx(A.sample(f,0,0).u,.5);assert.equal(A.sample(f,-90,45),null);
});
test('Date-seeded covers repeat, change by date and remain separate from measurements',()=>{
  let F=A.field('1993-06-25',null,130);
  assert.deepEqual(F.dx,A.field('1993-06-25',null,130).dx);
  assert.notDeepEqual(F.dx,A.field('1993-06-26',null,130).dx);
  assert.equal(F.src,null);
  const f={w:2,h:2,uo:[.6,.6,.6,.6],vo:[.5,.5,.5,.5],thetao:[.5,.5,.5,.5]};
  const V=A.field('2000-02-29',f,201),p=[];
  assert.equal(A.move(V,.4,.6,p),true);assert.equal(p[2],64);assert.ok(p[0]>0&&p[1]<0);
  assert.equal(A.move(V,.495,.60,p),false);f.uo.fill(NaN);
  assert.throws(()=>A.field('2000-02-29',f,90),/覆盖不足/);
});
test('Loads six consistent tiles in the right hemispheres and reuses the date',async()=>{
  const calls=[],progress=[];
  global.fetch=async url=>{
    const u=new URL(url);calls.push(u);
    const col=Number(u.searchParams.get('TILECOL')),key=u.searchParams.get('LAYER').split('/').pop();
    const val=({uo:112,vo:128,thetao:165})[key]+col*22;
    return {ok:true,headers:new Map([['Content-Type','image/png']]),blob:async()=>new Blob([String(val)])};
  };
  const original=URL.createObjectURL;
  URL.createObjectURL=b=>b;
  global.Image=class {
    async decode(){this.naturalWidth=this.naturalHeight=256;this.val=Number(await this.src.text())}
  };
  global.document={createElement(){return {getContext(){return {drawImage(im){this.val=im.val},getImageData(){
    const palette=Buffer.from(G.palette,'base64'),rgb=palette.subarray(this.val*3,this.val*3+3);
    const data=new Uint8ClampedArray(256*256*4);
    for(let j=0;j<256*200;j++)data.set([...rgb,255],4*j);
    return {data};
  }}}}}};
  try{
    const signal=new AbortController().signal;
    const f=await M.loadDay('2001-01-01',signal,i=>progress.push(i));
    assert.equal(calls.length,6);assert.equal(progress.at(-1),6);
    approx(f.uo[0],112/255);approx(f.uo[256],134/255);
    assert.ok(Number.isNaN(f.vo.at(-1)));
    assert.equal(await M.loadDay('2001-01-01',signal,()=>{}),f);
    assert.equal(calls.length,6);
  }finally{URL.createObjectURL=original}
});
const letteringSource=['assets/lettering.js','names.js'].map(x=>readFileSync(join(__dirname,'..',x),'utf8')).join('\n');
const {N,L}=vm.runInThisContext(letteringSource+';({N:MapNames,L:Lettering})');
test('All anchors match the land mask and use glyphs from their own typeface',()=>{
  for(const [kind,places] of Object.entries(N.sites)){
    const main=places.filter(place=>!place[5]);
    assert.equal(main.length,kind==='land'?7:5);
    for(const [name,x,y] of places){
      assert.equal(A.wet(x/1000,y/1000),Number(kind==='ocean'),name);
      for(const ch of name)assert.match(L[kind][ch][2],/^M/,ch);
    }
  }
  assert.notEqual(L.land['洋'][2],L.ocean['洋'][2]);
});
test('Geographic controls for labels in Spilhaus coordinates',()=>{
  const controls={'北美洲':[-94,50],'南美洲':[-59,-14.6],'欧洲':[26.3,53.4],'非洲':[20,9.8],
    '亚洲':[96.3,44.9],'大洋洲':[131.3,-24.7],'南极洲':[67.4,-86.2],
    '大西洋':[-33,24.1],'北冰洋':[151.6,88.1],'太平洋':[-167,8.1],'印度洋':[76.3,-18.1],
    '南大洋':[-105.1,-63],'南海':[114,14]};
  for(const [name,[lon,lat]] of Object.entries(controls)){
    const [,x,y]=[...N.sites.land,...N.sites.ocean].find(p=>p[0]===name);
    const p=A.geo(x/1000,y/1000);
    approx(p.lon,lon,.15);approx(p.lat,lat,.15);
  }
});
test('The full map stays legible and regional labels follow the viewport and avoid controls',()=>{
  const original=global.Path2D;
  global.Path2D=class {};
  const noop=()=>{};
  const context={save:noop,restore:noop,rotate:noop,translate:noop,scale:noop,stroke:noop,fill:noop,
    getTransform:()=>({a:1,b:0})};
  try{
    for(const side of [240,366,675,1690]){
      assert.equal(N.draw(context,side,{poster:side===1690}).length,12);
    }
    const camera={zoom:2.7,px:-.47,py:.1};
    const sea=N.draw(context,688,camera).find(s=>s.name==='南海');
    approx(sea.x,688*(.5-.47+2.7*.21));
    approx(sea.y,688*(.5+.1-2.7*.142));
    const blocked=N.draw(context,688,{...camera,avoid:[sea]});
    assert.ok(!blocked.some(s=>s.name==='南海'));
    assert.ok(blocked.some(s=>s.name==='菲律宾海'));
  }finally{
    if(original===undefined)delete global.Path2D;else global.Path2D=original;
  }
});
