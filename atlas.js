// Map coordinates are fractions of the projected square, positive y down.
const Atlas = (() => {
  const {n,size,xyz,coast,palette}=OCEAN_GRID, stride=n+1, plane=stride*stride;
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const random=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const bytes=b64=>Uint8Array.from(atob(b64),s=>s.charCodeAt(0));
  function reader(b64){
    const src=bytes(b64); let pos=0;
    return ()=>{let v=0,shift=0,b; do{b=src[pos++];v|=(b&127)<<shift;shift+=7}while(b&128);return v};
  }
  const read=reader(xyz), sphere=new Float32Array(3*plane);
  for(let r=0;r<3*stride;r++){
    let p=0,v=0;
    for(let j=0;j<stride;j++){
      const d=read();v+=(d>>>1)^-(d&1);p+=v;sphere[r*stride+j]=p/32767;
    }
  }
  const run=reader(coast), water=new Uint8Array(size*size);
  for(let i=0,s=0;i<water.length;s^=1){
    const end=i+run(); if(s)water.fill(1,i,end);i=end;
  }
  const wet=(x,y)=>x>=0&&x<1&&y>=0&&y<1&&water[Math.floor(y*size)*size+Math.floor(x*size)];
  const rad=Math.PI/180;
  // Project local east and north by differentiating the inverse conformal map.
  function geo(x,y){
    const X=clamp(x)*n,Y=clamp(y)*n,i=Math.min(n-1,X|0),j=Math.min(n-1,Y|0);
    const u=X-i,v=Y-j,off=j*stride+i;
    function at(offset){
      const k=off+offset;
      return (sphere[k]*(1-u)+sphere[k+1]*u)*(1-v)+(sphere[k+stride]*(1-u)+sphere[k+stride+1]*u)*v;
    }
    function dx(offset){
      const k=off+offset;
      return (sphere[k+1]-sphere[k])*(1-v)+(sphere[k+stride+1]-sphere[k+stride])*v;
    }
    const a=at(0),b=at(plane),c=at(2*plane),h=Math.sqrt(a*a+b*b);
    const da=dx(0),db=dx(plane),dc=dx(2*plane);
    const e=a*db-b*da, north=h*h*dc-c*(a*da+b*db),m=Math.sqrt(e*e+north*north)||1;
    return {lon:Math.atan2(b,a)/rad,lat:Math.atan2(c,h)/rad,e:e/m,n:north/m};
  }
  const stops=[[0,'#9d56fa'],[4,'#754bf8'],[8,'#4669ff'],[12,'#299dff'],[16,'#16d7ef'],[19,'#16e3bb'],[22,'#7fe077'],[24.5,'#eed955'],[27,'#ffa32d'],[29,'#ff641e'],[32,'#ff392c']];
  // All palettes are parametrized on [0,32], with 129 drawable colours.
  const palettes={
    day:stops,
    temp:[[0,'#7154ff'],[6,'#318dff'],[11,'#41c9ef'],[16,'#607187'],[21,'#f9b167'],[26,'#ff6843'],[32,'#ff3659']],
    current:[[0,'#43547a'],[4,'#377db1'],[8,'#18c2cd'],[12,'#86e9ba'],[18,'#f4d664'],[24,'#ff893f'],[32,'#ff4663']]
  };
  const makeRamp=stops=>Array.from({length:129},(_,i)=>{
    const val=i/4, b=stops.findIndex(([v])=>val<=v),[t1,c1]=stops[Math.max(b-1,0)],[t2,c2]=stops[b];
    const f=(val-t1)/(t2-t1||1);
    return [1,3,5].map(k=>Math.round(parseInt(c1.slice(k,k+2),16)*(1-f)+parseInt(c2.slice(k,k+2),16)*f));
  });
  const ramps=Object.fromEntries(Object.entries(palettes).map(([key,colors])=>[key,makeRamp(colors)]));
  const css=(col,a)=>'rgba('+col.join(',')+','+a+')';
  const viridis=bytes(palette), lookup=new Map();
  function decode(data){
    const z=new Float32Array(data.length/4);
    for(let i=0,j=0;i<data.length;i+=4,j++){
      const r=data[i],g=data[i+1],b=data[i+2];
      if(data[i+3]<200||Math.max(r,g,b)-Math.min(r,g,b)<12){z[j]=NaN;continue}
      const key=r*65536+g*256+b;
      let q=lookup.get(key);
      if(q===undefined){
        let d=Infinity;
        for(let t=0;t<256;t++){
          const err=(viridis[3*t]-r)**2+(viridis[3*t+1]-g)**2+(viridis[3*t+2]-b)**2;
          if(err<d){d=err;q=t/255}
        }
        if(d>144)q=NaN;
        lookup.set(key,q);
      }
      z[j]=q;
    }
    return z;
  }
  // Bilinear interpolation with periodic longitude and normalized coastal weights.
  function sample(src,lon,lat){
    const {w,h,uo,vo,thetao}=src;
    const x=(lon+180)/360*w-.5,y=clamp((90-lat)/180*h-.5,0,h-1.00001),i=Math.floor(x),j=y|0;
    const fx=x-i,fy=y-j,left=(i+w)%w,right=(left+1)%w;
    let u=0,v=0,t=0,k=0;
    for(let p=0;p<4;p++){
      const idx=(j+(p>>1))*w+((p&1)?right:left);
      if(!Number.isFinite(uo[idx]+vo[idx]+thetao[idx]))continue;
      const f=(p&1?fx:1-fx)*(p&2?fy:1-fy);
      k+=f;u+=f*uo[idx];v+=f*vo[idx];t+=f*thetao[idx];
    }
    if(k<.05)return null;
    return {u:3*u/k-1.5,v:3*v/k-1.5,t:36*t/k-2};
  }
  function seedFor(date){return +date.replace(/-/g,'')}
  // Decorative cover only. A stream function gives divergence-free eddies.
  function texture(seed,N){
    const rnd=random(seed), noise=Float32Array.from({length:65536},()=>2*rnd()-1);
    const f=x=>x*x*x*(x*(x*6-15)+10);
    function val(x,y){
      let i=Math.floor(x),j=Math.floor(y),s=f(x-i),t=f(y-j);
      let a=(j&255)*256,b=((j+1)&255)*256,l=i&255,r=(i+1)&255;
      return (noise[a+l]*(1-s)+noise[a+r]*s)*(1-t)+(noise[b+l]*(1-s)+noise[b+r]*s)*t;
    }
    const a=new Float32Array(N*N);
    for(let y=0,k=0;y<N;y++)for(let x=0;x<N;x++,k++){
      const sx=x/N*11,sy=y/N*11;
      const u=sx+.29*val(sx+13,sy+18)+.086*val(sx*3,sy*3);
      const v=sy+.30*val(sx+52,sy)+.078*val(sx*3+42,sy*3+33);
      a[k]=val(u,v)+.51*val(u*2.27,v*2.27)+.226*val(u*4.65,v*4.65)+.103*val(u*9.66,v*9.66)+.049*val(u*19.3,v*19.3)+.016*val(u*42,v*42);
    }
    return a;
  }
  function field(date,src,N=720,kind='day',normal=null){
    if(!ramps[kind]||(kind!=='day'&&(!normal||!src)))throw Error('缺少对照流场');
    const length=N*N, dx=new Float32Array(length),dy=new Float32Array(length),color=new Uint8Array(length);
    const seed=seedFor(date),a=src?null:texture(seed,N),month=+date.slice(5,7);
    const seasonal=4*Math.sin((month-4)/6*Math.PI);
    let count=0;
    for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
      const x=i/(N-1),y=j/(N-1),k=j*N+i;
      if(!wet(x,y))continue;
      const {lon,lat,e,n}=geo(x,y);
      let vx,vy,temp;
      if(src){
        const p=sample(src,lon,lat);
        if(!p)continue;
        vx=p.u*e+p.v*n; vy=p.u*n-p.v*e;temp=p.t;
        if(kind!=='day'){
          const b=sample(normal,lon,lat);
          if(!b)continue;
          // Keep the selected day's velocity. Only the colour changes.
          temp=kind==='temp'?16+(p.t-b.t)*16/3:Math.hypot(p.u-b.u,p.v-b.v)*40;
        }
      }else{
        const abs=Math.abs(lat-seasonal);
        const zonal= .33*Math.exp(-(((lat+53)/7)**2))-.22*Math.exp(-((abs/12)**2))+.10*Math.cos((abs-42)*.14);
        vx=(a[k+N]-a[k-N])*N*.00265+zonal*e;
        vy=(a[k-1]-a[k+1])*N*.00265+zonal*n;
        temp=29.9-30*Math.pow(Math.sin(Math.min(84,abs)*rad),1.45)+1.45*a[k]+.75*Math.cos(lon*rad*4);
      }
      const speed=Math.sqrt(vx*vx+vy*vy);
      if(speed<.001)continue;
      const rate=(.32+.86*Math.min(1,Math.sqrt(speed*1.9)))/speed;
      dx[k]=vx*rate;dy[k]=vy*rate;color[k]=Math.round(clamp(temp*4,0,128));count++;
    }
    if(count<length*.22)throw new Error('海洋数据覆盖不足');
    return {N,dx,dy,color,seed,date,src,kind};
  }
  function move(F,x,y,out){
    const {N,dx,dy}=F,u=x*(N-1),v=y*(N-1),i=u|0,j=v|0,k=i+j*N;
    if(!wet(x,y)||i>=N-1||j>=N-1||!(dx[k]||dy[k]))return false;
    const a=u-i,b=v-j,c=(1-a)*(1-b),d=a*(1-b),p=(1-a)*b,q=a*b;
    out[0]=dx[k]*c+dx[k+1]*d+dx[k+N]*p+dx[k+N+1]*q;
    out[1]=dy[k]*c+dy[k+1]*d+dy[k+N]*p+dy[k+N+1]*q;
    out[2]=F.color[k];return true;
  }
  function draw(canvas,F,num=76000){
    const c=canvas.getContext('2d'),S=canvas.width,r=random(F.seed+7),step=.00108;
    const a=[0,0,0],b=[0,0,0];
    c.clearRect(0,0,S,S);
    c.lineJoin=c.lineCap='round';
    const inks=ramps[F.kind].map(col=>css(col,1));
    for(let line=0;line<num;line++){
      let x=r(),y=r(); if(!move(F,x,y,a))continue;
      const col=a[2], max=12+Math.floor(41*r()),f=r();
      c.strokeStyle=inks[col];c.globalAlpha=.14+.69*f**3;
      c.lineWidth=S*(.00048+.00077*r()**2);
      c.beginPath();c.moveTo(x*S,y*S);
      for(let j=0;j<max;j++){
        if(!move(F,x+a[0]*step*.5,y+a[1]*step*.5,b))break;
        x+=b[0]*step;y+=b[1]*step;
        if(!move(F,x,y,a))break;
        c.lineTo(x*S,y*S);
        if(F.kind!=='day'&&j%4===3&&j<max-1){
          c.stroke();c.strokeStyle=inks[a[2]];c.beginPath();c.moveTo(x*S,y*S);
        }
      }
      c.stroke();
    }
    c.globalAlpha=1;
  }
  function particles(canvas,F,count){
    const ctx=canvas.getContext('2d'),S=canvas.width, r=random(F.seed+92),v=[0,0,0];
    const p=new Float32Array(count*3),ink=ramps[F.kind].map(rgb=>css(rgb.map(x=>Math.round(x*.77+58)),.69));
    ctx.lineCap='round';
    return function frame(dt){
      ctx.globalCompositeOperation='destination-out';
      ctx.fillStyle='rgba(0,0,0,'+(1-Math.pow(.85,dt))+')';ctx.fillRect(0,0,S,S);
      ctx.globalCompositeOperation='source-over';ctx.lineWidth=.00102*S;
      for(let j=0;j<p.length;j+=3){
        let x=p[j],y=p[j+1];
        if(p[j+2]<=0||!move(F,x,y,v)){
          for(let k=0;k<12;k++){x=r();y=r();if(move(F,x,y,v))break}
          p[j]=x;p[j+1]=y;p[j+2]=15+r()*65;continue;
        }
        const nx=x+dt*v[0]*.00112,ny=y+dt*v[1]*.00112;
        p[j]=nx;p[j+1]=ny;p[j+2]-=dt;
        ctx.strokeStyle=ink[v[2]];ctx.beginPath();ctx.moveTo(S*x,S*y);ctx.lineTo(S*nx,S*ny);ctx.stroke();
      }
    };
  }
  return {geo,wet,sample,decode,stops,palettes,field,draw,particles,random,clamp,move};
})();
