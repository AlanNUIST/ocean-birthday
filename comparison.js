// The samples are fixed in the Spilhaus square. Rankings only refer to these points.
// Locations generated with PROJ +proj=spilhaus +ellps=WGS84.
const Comparison=(()=>{
  const stations=[
    ['南海中部',0.71016,0.35846],
    ['吕宋岛以东',0.78156,0.40170],
    ['日本以南',0.86995,0.49832],
    ['日本以东',0.89139,0.54878],
    ['北太平洋中部',0.89357,0.65268],
    ['加利福尼亚外海',0.83612,0.87216],
    ['阿拉斯加湾',0.95498,0.77283],
    ['白令海',0.95547,0.67916],
    ['夏威夷以南',0.77882,0.73048],
    ['赤道西太平洋',0.73197,0.54218],
    ['赤道中太平洋',0.72034,0.72034],
    ['赤道东太平洋',0.65341,0.87460],
    ['秘鲁外海',0.52708,0.95950],
    ['智利外海',0.41618,0.83824],
    ['南太平洋中部',0.61795,0.74084],
    ['珊瑚海',0.68384,0.56467],
    ['塔斯曼海',0.62459,0.58999],
    ['孟加拉湾',0.56908,0.32358],
    ['阿拉伯海',0.48925,0.33544],
    ['赤道印度洋',0.52778,0.37455],
    ['东印度洋',0.58466,0.41552],
    ['马达加斯加以东',0.47248,0.43259],
    ['澳大利亚以西',0.59191,0.48278],
    ['非洲南端外海',0.42095,0.48689],
    ['南印度洋中部',0.52054,0.46793],
    ['墨西哥湾',0.01562,0.28615],
    ['加勒比海',0.05375,0.35749],
    ['北美东岸外海',0.12330,0.27113],
    ['纽芬兰岛以南',0.19127,0.27830],
    ['北大西洋中部',0.22395,0.34153],
    ['冰岛以南',0.26859,0.23845],
    ['挪威海',0.30815,0.20890],
    ['地中海中部',0.35565,0.30942],
    ['赤道大西洋',0.27141,0.43200],
    ['巴西以南外海',0.27712,0.65362],
    ['南大西洋中部',0.32723,0.50165],
    ['西南非洲外海',0.37912,0.46903],
    ['德雷克海峡',0.40955,0.66671],
    ['南大洋',0.39899,0.60030],
    ['凯尔盖朗群岛以南',0.50305,0.51321],
    ['新西兰以南',0.58516,0.60969],
    ['巴伦支海',0.34557,0.17393],
  ];
  const flow=p=>Math.hypot(p.u,p.v);
  function difference(p,b){
    return {temp:p.t-b.t,vector:Math.hypot(p.u-b.u,p.v-b.v)};
  }
  function bearing(p){
    if(flow(p)<.04)return '微弱';
    return ['北','东北','东','东南','南','西南','西','西北'][(Math.round(Math.atan2(p.u,p.v)*4/Math.PI)+8)%8];
  }
  function at(today,normal,x,y){
    if(!Atlas.wet(x,y))return null;
    const {lon,lat}=Atlas.geo(x,y);
    const p=Atlas.sample(today,lon,lat),b=Atlas.sample(normal,lon,lat);
    if(!p||!b)return null;
    return {p,b,...difference(p,b)};
  }
  function ranked(today,normal){
    const valid=[];
    for(const [name,x,y] of stations){
      const pair=at(today,normal,x,y);
      if(pair)valid.push({name,x,y,...pair});
    }
    const warm=valid.filter(p=>p.temp>=.2).sort((a,b)=>b.temp-a.temp)[0];
    const cool=valid.filter(p=>p.temp<=-.2).sort((a,b)=>a.temp-b.temp)[0];
    const current=valid.filter(p=>p.vector>=.04).sort((a,b)=>b.vector-a.vector)[0];
    const temp=[warm,cool].filter(Boolean).sort((a,b)=>Math.abs(b.temp)-Math.abs(a.temp));
    return {temp,current,count:valid.length};
  }
  // Compute on the original regular lon/lat raster, never on the display projection.
  // Spherical cell area for a row is proportional to cos(center latitude).
  function distribution(a,b){
    if(a.w!==b.w||a.h!==b.h)throw Error('参照网格与当天不一致');
    let valid=0,ocean=0,hot=0,cold=0,weak=0,strong=0,mean=0;
    for(let j=0,k=0;j<a.h;j++){
      const area=Math.sin(Math.PI*(j+.5)/a.h);
      for(let i=0;i<a.w;i++,k++){
        if(!Number.isFinite(a.uo[k]+a.vo[k]+a.thetao[k]))continue;
        ocean+=area;
        if(!Number.isFinite(b.uo[k]+b.vo[k]+b.thetao[k]))continue;
        valid+=area;
        const t=36*(a.thetao[k]-b.thetao[k]);
        const d2=9*((a.uo[k]-b.uo[k])**2+(a.vo[k]-b.vo[k])**2);
        mean+=t*area;
        if(t>=1)hot+=area;
        if(t<=-1)cold+=area;
        if(d2<.01)weak+=area;
        if(d2>=.09)strong+=area;
      }
    }
    if(!valid||valid/ocean<.85)throw Error('可对比海域不足');
    const shares=(lo,hi)=>[lo/valid,Math.max(0,1-(lo+hi)/valid),hi/valid];
    return {mean:mean/valid,temp:shares(cold,hot),current:shares(weak,strong)};
  }
  // Match the displayed pair. Statistical calculations always use unrounded values.
  const displayTemp=({p,b})=>Number(p.t.toFixed(1))-Number(b.t.toFixed(1));
  function parts(shares,current){
    // Round the headline first, then apportion the remainder to preserve the total.
    const fixed=current?2:1,other=current?1:2;
    const out=[];
    out[fixed]=current?Math.round(100*shares[2]):100-Math.round(100*(shares[0]+shares[2]));
    out[0]=Math.max(0,Math.min(100-out[fixed],Math.round((100-out[fixed]+100*(shares[0]-shares[other]))/2)));
    out[other]=100-out[fixed]-out[0];
    return out;
  }
  // Try short leaders before searching the spaces between close labels.
  function noteBox(x,y,hw,hh,side,obstacles){
    const dir=x<side*.5?1:-1;
    const fits=(u,v)=>u-hw>=1&&u+hw<=side-1&&v-hh>=1&&v+hh<=side-1&&
      !obstacles.some(r=>Math.abs(u-r.x)<hw+r.hw+3&&Math.abs(v-r.y)<hh+r.hh+3);
    for(const [a,b] of [[-dir,-1],[dir,-1],[-dir,1],[dir,1],[0,-1],[0,1],[-dir,0],[dir,0]]){
      const u=x+(hw+19)*a,v=y+(hh+19)*b;
      if(fits(u,v))return {u,v};
    }
    let best=null,distance=110;
    for(let dy=hh+16;dy<=88;dy+=5)for(let dx=0;dx<=hw+36;dx+=5){
      const d=Math.hypot(dx,dy);
      if(d>=distance)continue;
      for(const a of [dir,-dir])for(const b of [-1,1]){
        const u=x+dx*a,v=y+dy*b;
        if(fits(u,v)){best={u,v};distance=d}
      }
    }
    return best;
  }
  return {stations,flow,bearing,difference,ranked,distribution,at,displayTemp,parts,noteBox};
})();
