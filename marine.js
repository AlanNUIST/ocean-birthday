// Quantised WMTS values are for visualisation only. A day is used only if
// eastward velocity, northward velocity and potential temperature all load.
const Marine=(()=>{
  const path='GLOBAL_MULTIYEAR_PHY_001_030/cmems_mod_glo_phy_my_0.083deg_P1D-m_202311/';
  const climate=path.replace('deg_P1D','deg-climatology_P1M');
  const endpoint='https://wmts.marine.copernicus.eu/teroWmts';
  const keys=['uo','vo','thetao'];
  function url(date,variable,col,res=2,normal=false){
    // Keep the first request just inside the time axis, nearest to the first UTC day.
    if(!normal&&date==='1993-01-01')date+='T06:00:00Z';
    const ranges=variable==='thetao'?'-2/34':'-1.5/1.5';
    return endpoint+'?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER='+(normal?climate:path)+variable+
      '&TILEMATRIXSET=EPSG:4326'+(res===1?'':'@'+res+'x')+
      '&TILEMATRIX=0&TILEROW=0&TILECOL='+col+'&TIME='+date+
      '&STYLE=cmap:viridis,range:'+ranges+'&FORMAT=image/png';
  }
  const memo=new Map(),monthly=new Map();
  async function loadDay(date,signal,progress){
    const bundled=typeof DAILY_CACHE!=='undefined'&&DAILY_CACHE[date];
    return loadGrid(date,signal,progress,false,bundled);
  }
  async function loadNormal(day,signal){
    const month=day.slice(5,7),date='2004-'+month+(month==='01'?'-02':'-01');
    if(monthly.has(date))return monthly.get(date);
    const file=typeof CLIMATE_URLS!=='undefined'&&CLIMATE_URLS[month];
    if(file&&location.protocol!=='file:'){
      try{
        const response=await fetch(file,{signal,credentials:'omit'});
        if(response.ok){
          const data=await response.json();
          if(keys.every(k=>data[k+'0']&&data[k+'1']))return await loadGrid(date,signal,null,true,data);
        }
      }catch(error){if(signal.aborted)throw error}
    }
    return loadGrid(date,signal,null,true,null);
  }
  async function loadGrid(date,signal,progress,normal,pack){
    const cache=normal?monthly:memo;
    if(cache.has(date))return cache.get(date);
    let completed=0;
    async function one(k,col){
      const bundled=pack?.[k+col];
      const img=new Image();
      let objectURL;
      try{
        if(bundled)img.src='data:image/png;base64,'+bundled;
        else{
          const response=await fetch(url(date,k,col,2,normal),{signal,referrerPolicy:'no-referrer',credentials:'omit'});
          if(!response.ok||!response.headers.get('Content-Type')?.startsWith('image/'))throw new Error('无法读取 '+k);
          objectURL=URL.createObjectURL(await response.blob()); img.src=objectURL;
        }
        await img.decode();
        if(![256,512,768].includes(img.naturalWidth)||img.naturalWidth!==img.naturalHeight)throw new Error('图层尺寸异常');
        const c=document.createElement('canvas'),s=c.width=c.height=img.naturalWidth;
        const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
        const arr=Atlas.decode(ctx.getImageData(0,0,s,s).data);
        let count=0,avg=0;
        for(let v of arr)if(Number.isFinite(v)){count++;avg+=v}
        if(count<s*s*.25||count>s*s*.96|| (k!=='thetao'&&Math.abs(avg/count-.5)>.15))throw new Error('无效的地图图层');
        progress?.(++completed);return {arr,s};
      }finally{if(objectURL)URL.revokeObjectURL(objectURL)}
    }
    const tiles=await Promise.all(keys.flatMap(k=>[one(k,0),one(k,1)]));
    const h=tiles[0].s,w=h*2;
    if(!tiles.every(t=>t.s===h))throw new Error('地图分辨率不一致');
    const result={w,h};
    for(const [index,key] of keys.entries()){
      const dest=result[key]=new Float32Array(w*h);
      for(let col=0;col<2;col++){
        const {arr}=tiles[index*2+col];
        for(let i=0;i<h;i++)dest.set(arr.subarray(i*h,(i+1)*h),i*w+col*h);
      }
    }
    if(signal.aborted)throw new Error('已取消');
    if(cache.size>=2)cache.delete(cache.keys().next().value);
    cache.set(date,result);return result;
  }
  return {url,loadDay,loadNormal};
})();
