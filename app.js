'use strict';
const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const small=matchMedia('(max-width:880px)');
const pad=n=>String(n).padStart(2,'0'), defaultDay='1993-06-25';
const now=new Date(),today=[now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
const selected=()=>[$('year').value,pad($('month').value),pad($('day').value)].join('-');
function options(node,from,to,value){
  const list=[];
  for(let i=from;i<=to;i++)list.push(new Option(pad(i),i));
  node.replaceChildren(...list);node.value=String(Math.min(to,value));
}
function syncDate(){
  const y=+$('year').value,m=+$('month').value||6,d=+$('day').value||25;
  options($('month'),1,y===now.getFullYear()?now.getMonth()+1:12,m);
  const month=+$('month').value;
  const limit=month===now.getMonth()+1&&y===now.getFullYear()?now.getDate():new Date(y,month,0).getDate();
  options($('day'),1,limit,d);
  ['yy','mm','dd'].forEach((id,i)=>$(id).textContent=selected().split('-')[i]);
}
options($('year'),1900,now.getFullYear(),1993);
['year','month','day'].forEach(id=>$(id).addEventListener('change',syncDate));
syncDate();
function stars(){
  const el=$('sky'),w=$('stage').clientWidth,h=$('stage').clientHeight,d=Math.min(devicePixelRatio,2);
  el.style.width=w+'px';el.style.height=h+'px';el.width=w*d;el.height=h*d;
  const c=el.getContext('2d'),rand=Atlas.random(426);c.scale(d,d);
  for(let i=0;i<w*h/1200;i++){
    const x=rand()*w,y=rand()*h,v=rand();
    c.fillStyle='rgba(173,214,232,'+(.08+.47*v**5)+')';c.beginPath();c.arc(x,y,.24+.6*v,0,Math.PI*2);c.fill();
  }
  // A few fine survey marks in the empty margins of the projection.
  if(small.matches)return;
  const rect=$('map').getBoundingClientRect(),side=rect.width,cx=rect.left+side*.5,cy=rect.top+side*.55;
  c.lineWidth=.75;
  for(const [r,a,b] of [[.48,3.9,5.70],[.48,1.64,3.08],[.54,4.02,5.68],[.54,1.98,3.19]]){
    c.strokeStyle='rgba(143,187,206,.11)';c.beginPath();c.arc(cx,cy,side*r,a,b);c.stroke();
  }
  for(const [x,y] of [[.042,.085],[.72,.124],[.151,.83],[.957,.905],[.062,.61]]){
    const a=rect.left+x*side,b=rect.top+y*side;
    c.strokeStyle='#9fc9d580';c.beginPath();c.moveTo(a-4,b);c.lineTo(a+4,b);c.moveTo(a,b-4);c.lineTo(a,b+4);c.stroke();
  }
}
let field,animate,exploring=false,paused=reduced,last=0,day=defaultDay,mode='cover',request,timeout,arrivalTimer,exitTimer;
let pos={x:.4,y:.6},zoom=1,px=0,py=0;
let showNames=true,pendingNames=0,pointNote=null;
// Place the point departure in free space, independently of the zoom transform.
function drawNote(ctx,side,obstacles){
  const x=side*(.5+px+zoom*(pos.x-.5)),y=side*(.5+py+zoom*(pos.y-.5));
  if(x<0||x>side||y<0||y>side)return;
  const {text,color}=pointNote;
  ctx.save();
  ctx.font='600 '+(side<500?11:13)+'px Arial, "PingFang SC", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const hw=ctx.measureText(text).width/2+10,hh=side<500?11:13;
  const sign=x<side*.5?1:-1;
  for(const [a,b] of [[-sign,-1],[sign,-1],[-sign,1],[sign,1],[0,-1],[0,1],[-sign,0],[sign,0]]){
    const u=x+(hw+19)*a,v=y+(hh+19)*b;
    if(u-hw<1||u+hw>side-1||v-hh<1||v+hh>side-1)continue;
    if(obstacles.some(r=>Math.abs(u-r.x)<hw+r.hw+3&&Math.abs(v-r.y)<hh+r.hh+3))continue;
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.globalAlpha=.72;ctx.beginPath();
    const dist=Math.hypot(u-x,v-y);
    ctx.moveTo(x+(u-x)*10/dist,y+(v-y)*10/dist);ctx.lineTo(u,v);ctx.stroke();
    ctx.globalAlpha=1;ctx.fillStyle='rgba(5,16,24,.95)';ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(u-hw,v-hh,hw*2,hh*2,hh);
    else ctx.rect(u-hw,v-hh,hw*2,hh*2);
    ctx.fill();ctx.globalAlpha=.66;ctx.stroke();ctx.globalAlpha=1;
    ctx.fillStyle=color;ctx.fillText(text,u,v+.5);
    break;
  }
  ctx.restore();
}
function paintNames(){
  pendingNames=0;
  const layer=$('mapNames');
  layer.hidden=!showNames;
  if(!showNames)return;
  const bounds=$('map').getBoundingClientRect(),side=bounds.width;
  if(!side)return;
  // Floating desktop controls cover parts of the map when panning.
  const avoid=[];
  if(exploring&&!small.matches){
    for(const el of document.querySelectorAll('.nav,.key,#tools')){
      const r=el.getBoundingClientRect();
      avoid.push({x:r.left-bounds.left+r.width/2,y:r.top-bounds.top+r.height/2,
        hw:r.width/2+7,hh:r.height/2+7});
    }
  }
  const resolution=Math.min(3000,Math.round(side*Math.max(2,window.devicePixelRatio||1)));
  if(layer.width!==resolution||layer.height!==resolution)layer.width=layer.height=resolution;
  const ctx=layer.getContext('2d');
  ctx.setTransform(resolution/side,0,0,resolution/side,0,0);
  ctx.clearRect(0,0,side,side);
  const labels=MapNames.draw(ctx,side,{zoom,px,py,pin:exploring?pos:null,avoid});
  if(exploring&&pointNote)drawNote(ctx,side,avoid.concat(labels));
  layer.setAttribute('aria-label',labels.map(site=>site.name).join('、')||'当前范围无地名');
}
function scheduleNames(){
  if(!pendingNames)pendingNames=requestAnimationFrame(paintNames);
}
$('toggleNames').onclick=()=>{
  showNames=!showNames;
  $('toggleNames').setAttribute('aria-pressed',String(showNames));
  $('toggleNames').title=showNames?'隐藏地名':'显示地名';
  scheduleNames();
};
function render(f){
  field=f;
  const stream=$('streams'),glow=$('glow'),m=$('motion');
  if(small.matches){stream.width=stream.height=1260;m.width=m.height=880}
  Atlas.draw(stream,field,small.matches?60000:76000);
  const c=glow.getContext('2d');c.clearRect(0,0,glow.width,glow.height);c.drawImage(stream,0,0,glow.width,glow.height);
  m.getContext('2d').clearRect(0,0,m.width,m.height);
  animate=Atlas.particles(m,field,small.matches?1750:3500);
  if(!reduced)for(let i=0;i<5;i++)animate(1);
}
function tick(t){
  if(!paused&&!document.hidden&&!$('print').open&&!$('about').open&&t-last>=31){
    animate(Math.min(2,(t-last)/33.33));last=t;
  }
  requestAnimationFrame(tick);
}
function pauseUI(){
  const title=paused?'播放流动':'暂停流动';
  $('pause').setAttribute('aria-label',title);$('pause').title=title;
  $('playicon').setAttribute('d',paused?'M8 5l10 7-10 7Z':'M9 6v12m6-12v12');
}
$('pause').onclick=()=>{paused=!paused;pauseUI()};
const sites=[
  [.4,.6,'南大洋','沿着南极洲外围的流线看，太平洋、大西洋和印度洋在这里相连。试着点一点别处的海面。'],
  [.58,.4,'东印度洋','赤道就在北边。这里的海流随季风改变，换一个季节，再来看看流线的走向。'],
  [.87,.5,'日本以南海域','从台湾东侧北上的黑潮在日本南侧转向。沿途的暖水，把热量从低纬带向高纬。'],
  [.63,.75,'南太平洋','这里远离大陆。把地图缩小，试着沿这片海一直向南，回到环绕南极的水域。'],
  [.17,.375,'北大西洋','从这片温暖的海向西，水流通往加勒比海一带。向北看，颜色随海温渐渐变冷。']
];
let index=0,tour=sites,reference=null,layer='day',manuallyPicked=false;
const monthLabel=()=>Number(day.slice(5,7))+' 月';
const layers={
  day:{legend:'近表层位温 °C',ticks:['0','8','16','24','32'],label:'当日洋流'},
  temp:{legend:'海温差 °C',ticks:['−3','−1.5','0','+1.5','+3'],label:'冷暖差异'},
  current:{legend:'海流矢量差 m/s',ticks:['0','0.2','0.4','0.6','0.8'],label:'海流差异'}
};
function legend(){
  const real=mode==='real',spec=layers[layer];
  $('legendTitle').textContent=real?spec.legend:'表层海温示意';
  $('streams').setAttribute('aria-label',real?spec.label+'，流线沿当天海流方向':'艺术示意流线');
  document.querySelector('.bar').style.background='linear-gradient(90deg,'+
    Atlas.palettes[layer].map(([v,color])=>color+' '+v/32*100+'%').join(',')+')';
  document.querySelector('.ticks').replaceChildren(...(real?spec.ticks:['冷','暖']).map(t=>{
    const el=document.createElement('span');el.textContent=t;return el;
  }));
}
function percent(f){return f>0&&f<.005?'<1%':f<1&&f>.995?'>99%':Math.round(f*100)+'%'}
function digest(){
  const current=layer==='current';
  const shares=reference.area[current?'current':'temp'];
  const parts=Comparison.parts(shares,current);
  const labels=current?['<0.1','0.1–0.3','≥0.3']:['偏冷','温差 <1 °C','偏暖'];
  const colors=current?['#45779d','#54cfc9','#ffb566']:['#509ee8','#5b7084','#fc9972'];
  const metric=current?'海流矢量差 ≥ 0.30 m/s':'海温相差至少 1 °C';
  const fraction=current?shares[2]:shares[0]+shares[2];
  const amount=document.createElement('b');amount.textContent=percent(fraction);
  $('summary').replaceChildren(metric+' 的海域约占 ',amount);
  $('shares').querySelectorAll('span').forEach((el,i)=>{
    el.textContent=labels[i]+' '+parts[i]+'%';el.style.setProperty('--dot',colors[i]);
  });
  $('strip').querySelectorAll('i').forEach((el,i)=>{
    el.style.flexGrow=shares[i];el.style.background=colors[i];
  });
  for(const button of $('layers').querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.kind===layer));
  }
}
function choose(i,user=true){
  if(user)manuallyPicked=true;
  index=(i+tour.length)%tour.length;
  const [x,y]=tour[index];pos={x,y};
  fit();describe();
}
function focusHighlight(){
  const pick=layer==='current'?reference.rank.current:reference.rank.temp[0];
  const i=tour.findIndex(site=>site[4]===pick&&pick);
  if(i>=0)choose(i,false);else describe();
}
for(const button of $('layers').querySelectorAll('button')){
  button.onclick=()=>{
    const next=button.dataset.kind;
    if(!reference||next===layer)return;
    const f=Atlas.field(day,field.src,720,next,reference.normal);
    layer=next;render(f);legend();digest();
    if(!manuallyPicked&&zoom===1)focusHighlight();else describe();
  };
}
function pairText(d,highlight){
  const rank=reference.rank;
  const useFlow=layer==='current'||(layer==='day'&&highlight&&highlight===rank.current&&!rank.temp.includes(highlight));
  const story=$('story'),strong=document.createElement('b');
  if(useFlow){
    strong.textContent=d.vector.toFixed(2)+' m/s';
    const change=Comparison.bearing(d.p)!==Comparison.bearing(d.b)&&Math.min(Comparison.flow(d.p),Comparison.flow(d.b))>=.04;
    pointNote={text:'Δv '+strong.textContent,color:'#9ef2de'};
    const extra=change?'常年向'+Comparison.bearing(d.b)+'，当天向'+Comparison.bearing(d.p)+'。':'差值同时反映流速和流向。';
    story.replaceChildren(extra,'海流矢量差约 ',strong,highlight&&highlight===rank.current?'，在 '+rank.count+' 个对比点中最大。':'。');
  }else{
    const near=Math.abs(d.temp)<.2,sign=d.temp>=0?'暖':'冷';
    strong.className=near?'':d.temp>0?'hot':'cold';
    const value=Comparison.displayTemp(d);
    pointNote={text:(value>0?'+':value<0?'−':'')+Math.abs(value).toFixed(1)+' °C',color:near?'#d7e4ec':value>0?'#ffb68e':'#85ceff'};
    strong.textContent=near?'接近常年':(value>0?'高':'低')+'约 '+Math.abs(value).toFixed(1)+' °C';
    const extra=rank.temp.includes(highlight)?'在 '+rank.count+' 个对比点中，这里偏'+sign+'最明显。':
      '海流矢量差约 '+d.vector.toFixed(2)+' m/s。';
    story.replaceChildren(near?'这里的海温':'这里的海温比常年 '+monthLabel(),strong,'。',extra);
  }
  for(const [i,row] of $('pair').querySelectorAll('tbody tr').entries()){
    const p=i===0?d.p:d.b;
    const entries=[p.t.toFixed(1),Comparison.flow(p).toFixed(2),Comparison.bearing(p)];
    row.querySelectorAll('td').forEach((td,j)=>td.textContent=entries[j]);
  }
}
function describe(){
  const {x,y}=pos,{lon,lat}=Atlas.geo(x,y),ocean=Atlas.wet(x,y);
  const p=field.src&&ocean?Atlas.sample(field.src,lon,lat):null;
  const d=reference&&p?Comparison.at(field.src,reference.normal,x,y):null;
  $('pin').hidden=false;$('pin').style.left=x*100+'%';$('pin').style.top=y*100+'%';
  $('region').textContent=index>=0?tour[index][2]:ocean?'海上的一点':'陆地';
  $('counter').hidden=!reference||index<0;
  $('counter').textContent=(index+1)+'/'+tour.length;
  $('coords').textContent=Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+'   ·   '+Math.abs(lon).toFixed(2)+'° '+(lon<0?'W':'E');
  pointNote=null;scheduleNames();
  $('pair').hidden=!d;
  $('stats').hidden=!p||!!d;
  if(d){
    pairText(d,tour[index]?.[4]);return;
  }
  $('story').textContent=!ocean?'这里是陆地。点选有流线的海面，查看这个位置的洋流。':
    p&&reference?'这里缺少常年参照，以下只显示当天的数据。':
    index>=0?tour[index][3]:p?'沿着亮点的方向，看这里的海水正流向何方。':
    mode==='real'?'这个位置没有有效的近表层数据，请换一片海域。':
    mode==='loading'?'正在读取当天的海流和海温，当前流线是艺术预览。':'艺术流线只作意象展示，此处没有可供查询的历史读数。';
  if(p){
    const speed=Comparison.flow(p);
    $('stats').textContent='约 '+p.t.toFixed(1)+' °C　'+(speed<.04?'流速很低':speed.toFixed(2)+' m/s　向'+Comparison.bearing(p));
  }
}
$('next').onclick=()=>choose(index+1);$('prev').onclick=()=>choose(index===-1?tour.length-1:index-1);
function resetComparison(){
  reference=null;layer='day';tour=sites;manuallyPicked=false;
  $('readout').classList.remove('paired');$('compare').hidden=true;
}
function showComparison(normal){
  const rank=Comparison.ranked(field.src,normal),area=Comparison.distribution(field.src,normal);
  const featured=[...new Set([...rank.temp,rank.current].filter(Boolean))];
  const highlights=featured.map(p=>[p.x,p.y,p.name,'',p]);
  const prev=tour[index];
  tour=[...highlights,...sites.filter(s=>!featured.some(p=>Math.hypot(p.x-s[0],p.y-s[1])<.015))];
  index=tour.indexOf(prev);
  reference={normal,rank,area};
  $('dataState').textContent='与 1993–2016 年的 '+monthLabel()+'平均相比';
  $('readout').classList.add('paired');$('compare').hidden=false;$('retry').hidden=true;
  digest();
  if(!manuallyPicked&&zoom===1)focusHighlight();else describe();
}
function status(state,count=0){
  mode=state;
  const data={cover:'艺术预览',loading:'艺术预览',real:'GLORYS12V1 · 日均',early:'艺术演绎',late:'艺术演绎',error:'艺术演绎'};
  $('source').textContent=data[state];
  $('dataState').textContent=({loading:'正在读取日均洋流 '+count+' / 6 · 当前为艺术预览',real:'正在对比常年 '+monthLabel()+'的海洋…',early:'1993 年以前暂无数据 · 艺术演绎，无法对比',late:'超出资料范围 · 艺术演绎，无法对比',error:'当日数据暂不可用 · 艺术演绎，无法对比',cover:''})[state];
  legend();
  $('retry').hidden=state!=='error';$('retry').textContent='重新加载历史数据';
  if(exploring)describe();
}
function cancel(){
  request?.abort();request=null;clearTimeout(timeout);
}
async function query(){
  cancel();
  if(day<'1993-01-01'){status('early');return}
  if(day>'2026-11-03'){status('late');return}
  const controller=request=new AbortController();
  timeout=setTimeout(()=>controller.abort(),90000);
  const normal=Marine.loadNormal(day,controller.signal).catch(()=>null);
  try{
    if(!field.src){
      status('loading');
      const src=await Marine.loadDay(day,controller.signal,k=>{if(controller===request&&!controller.signal.aborted)status('loading',k)});
      if(request!==controller||controller.signal.aborted)throw Error('取消');
      render(Atlas.field(day,src));
    }
    status('real');
    if($('print').open)proof();
    const b=await normal;
    if(request!==controller)return;
    if(!b||controller.signal.aborted)throw Error('参照数据不可用');
    showComparison(b);
  }catch(err){
    if(request!==controller)return;
    controller.abort();
    if(mode==='real'){
      resetComparison();describe();
      $('dataState').textContent='仅显示当天 · 暂未取得常年同月数据';
      $('retry').hidden=false;$('retry').textContent='重试同月对比';
    }else status('error');
  }finally{
    if(request===controller){clearTimeout(timeout);request=null;if($('print').open)proof()}
  }
}
$('retry').onclick=query;
function reveal(){
  clearTimeout(arrivalTimer);$('arrival').classList.add('leaving');
  exitTimer=setTimeout(()=>{$('arrival').hidden=true;$('arrival').classList.remove('leaving')},reduced?0:680);
  document.querySelector('main').inert=false;document.querySelector('header').inert=false;
  $('back').focus({preventScroll:true});
}
$('skip').onclick=reveal;
function enter(ev){
  ev.preventDefault();
  if(exploring||selected()>today)return;
  exploring=true;day=selected();
  clearTimeout(exitTimer);$('arrival').classList.remove('leaving');
  $('arrivalDate').textContent=$('dateTitle').textContent=day.replaceAll('-','.');
  if(!reduced){
    $('arrival').hidden=false;$('skip').focus({preventScroll:true});
    document.querySelector('main').inert=true;document.querySelector('header').inert=true;
  }
  $('stage').className='explore';$('intro').hidden=true;
  $('readout').hidden=$('tools').hidden=false;
  if(field.date!==day||field.src)render(Atlas.field(day,null));
  resetComparison();choose(0,false);query();stars();window.scrollTo(0,0);
  if(!reduced)arrivalTimer=setTimeout(reveal,3650);else reveal();
}
$('birthday').onsubmit=enter;
function home(){
  if(!exploring)return;
  document.querySelector('main').inert=false;document.querySelector('header').inert=false;
  cancel();clearTimeout(arrivalTimer);clearTimeout(exitTimer);exploring=false;
  $('arrival').hidden=$('readout').hidden=$('tools').hidden=$('pin').hidden=true;
  $('intro').hidden=false;$('stage').className='home';fit();resetComparison();status('cover');
  if(field.src||field.date!==defaultDay)render(Atlas.field(defaultDay,null));
  stars();window.scrollTo(0,0);
}
$('home').onclick=$('back').onclick=home;
function apply(){
  const lim=(zoom-1)*.5;
  px=Atlas.clamp(px,-lim,lim);py=Atlas.clamp(py,-lim,lim);
  $('frame').style.transform='translate('+px*100+'%,'+py*100+'%) scale('+zoom+')';
  $('pin').style.scale=1/zoom;$('pin').style.transformOrigin='0 0';
  $('map').style.overflow=zoom>1?'hidden':'visible';
  $('stage').classList.toggle('zoomed',zoom>1);
  scheduleNames();
}
function fit(){zoom=1;px=py=0;apply()}
function scale(next,x=0,y=0){
  const z=Atlas.clamp(next,1,5);
  px=x-(x-px)*z/zoom;py=y-(y-py)*z/zoom;zoom=z;apply();
}
$('more').onclick=()=>scale(zoom*1.38,(pos.x-.5)*zoom+px,(pos.y-.5)*zoom+py);
$('less').onclick=()=>scale(zoom/1.38);$('fit').onclick=fit;
const map=$('map'), touches=new Map();
let drag=false,initial,distance;
function local(e){
  const rect=map.getBoundingClientRect();
  return [(e.clientX-rect.left)/rect.width-.5,(e.clientY-rect.top)/rect.height-.5];
}
map.addEventListener('wheel',e=>{
  if(!exploring)return;e.preventDefault();scale(zoom*Math.exp(-e.deltaY*.0025),...local(e));
},{passive:false});
function span(){
  const [p,q]=Array.from(touches.values());
  return Math.hypot(p[0]-q[0],p[1]-q[1])||.0001;
}
map.onpointerdown=e=>{
  if(!exploring||e.button!==0)return;
  map.setPointerCapture(e.pointerId);initial=local(e);touches.set(e.pointerId,initial);
  drag=touches.size>1;if(drag)distance=span();
};
map.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  const [x,y]=local(e),[a,b]=touches.get(e.pointerId);touches.set(e.pointerId,[x,y]);
  if(touches.size>1){
    const [p,q]=Array.from(touches.values()),d=span();
    scale(zoom*d/distance,(p[0]+q[0])/2,(p[1]+q[1])/2);distance=d;return;
  }
  if(!drag&&Math.hypot(x-initial[0],y-initial[1])<.008)return;
  drag=true;map.classList.add('dragging');px+=x-a;py+=y-b;apply();
};
map.onpointercancel=e=>{touches.delete(e.pointerId);drag=true;map.classList.remove('dragging')};
map.onpointerup=e=>{
  if(!touches.has(e.pointerId))return;
  touches.delete(e.pointerId);map.classList.remove('dragging');
  if(!drag&&exploring){
    const [x,y]=local(e);pos={x:Atlas.clamp(.5+(x-px)/zoom),y:Atlas.clamp(.5+(y-py)/zoom)};
    index=-1;manuallyPicked=true;describe();scheduleNames();
  }
};
window.addEventListener('resize',()=>{stars();fit()});
for(const modal of document.querySelectorAll('dialog')){
  modal.querySelector('.dismiss').onclick=()=>modal.close();
  modal.addEventListener('click',e=>{
    if(e.target!==modal)return;const box=modal.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close();
  });
}
$('info').onclick=()=>$('about').showModal();
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'&&!$('arrival').hidden)reveal();else if(e.key==='Escape')home();
});
// Draw directly from the actual full-resolution field, independent of map zoom.
let exportVersion=0,posterUrl='',encodeTimer;
function prepareDownload(real){
  const id=++exportVersion,link=$('save'),preview=$('printImage');
  clearTimeout(encodeTimer);
  link.removeAttribute('href');
  link.setAttribute('aria-disabled','true');
  $('saveText').textContent='生成中…';
  $('saveHint').textContent='也可以长按或右键保存预览图';
  preview.hidden=true;$('proof').hidden=false;
  // Prepare a real download link before the click. Some webviews drop long data URLs.
  encodeTimer=setTimeout(()=>$('proof').toBlob(blob=>{
    if(id!==exportVersion)return;
    if(!blob){
      $('saveText').textContent='请保存预览图';
      $('saveHint').textContent='请右键保存海报，或换用系统浏览器';
      return;
    }
    if(posterUrl)URL.revokeObjectURL(posterUrl);
    posterUrl=URL.createObjectURL(blob);
    link.download='Ocean-Birthday-'+day+(real?'-GLORYS12':'-Art')+(layer==='day'?'':'-'+layer)+'.png';
    link.href=posterUrl;link.setAttribute('aria-disabled','false');
    $('saveText').textContent='保存 PNG 海报';
    preview.onload=()=>{
      if(id!==exportVersion)return;
      $('proof').hidden=true;preview.hidden=false;
    };
    preview.src=posterUrl;
  },'image/png'),100);
}
function proof(){
  const c=$('proof').getContext('2d'),real=mode==='real';
  c.fillStyle='#03070a';c.fillRect(0,0,1800,2100);
  const r=Atlas.random(514);
  for(let j=0;j<2300;j++){
    c.fillStyle='rgba(185,222,255,'+r()*.52+')';
    c.beginPath();c.arc(r()*1800,r()*2100,r()*1.45,0,Math.PI*2);c.fill();
  }
  c.drawImage($('streams'),55,98,1690,1690);
  c.globalCompositeOperation='screen';c.drawImage($('motion'),55,98,1690,1690);c.globalCompositeOperation='source-over';
  if(showNames){
    c.save();c.translate(55,98);
    MapNames.draw(c,1690,{poster:true});
    c.restore();
  }
  function text(str,x,y,size,color='#f5f6f4',font='Arial, "PingFang SC",sans-serif',max=1540){
    c.fillStyle=color;c.font=size+'px '+font;c.fillText(str,x,y,max);
  }
  const serif='Georgia, "Songti SC", "Noto Serif CJK SC", serif';
  text('潮 生    /    O C E A N    B I R T H D A Y',95,97,23,'#9ae9d4');
  text('T H E   D A Y   Y O U   W E R E   B O R N',1090,220,21,'#a1f2db');
  text(day.replaceAll('-','.'),1080,348,103,'#f4f5f3',serif,625);
  text(real?'你出生那天的海洋':'给你的一片海',1090,426,43,'#f1f6f9',serif);
  text(real?layers[layer].label+'  ·  GLORYS12V1':'艺术演绎  ·  非历史流场',1090,486,26,'#aac1ca');
  if(reference){
    const moving=layer==='current';
    const share=moving?reference.area.current[2]:reference.area.temp[0]+reference.area.temp[2];
    const summary=percent(share)+' 的可比海域'+(moving?'海流矢量差 ≥ 0.30 m/s':'海温相差至少 1 °C');
    text('较 1993–2016 年 '+monthLabel()+'平均',1090,537,25,'#9ae9d4');
    text(summary,1090,582,27,'#e5efef',590);
  }
  const name=$('name').value.trim();
  text(name?'致  '+name:'致  那一天的你',112,1445,36,'#a1f2db',serif,452);
  text('愿你如洋流，',110,1547,55,'#f5f6f4',serif);
  text('自由奔涌，',110,1633,55,'#f5f6f4',serif);
  text('也有归处。',110,1719,55,'#f5f6f4',serif);
  c.fillStyle='#304047';c.fillRect(100,1860,1600,1);
  text('SPILHAUS   /   ONE CONNECTED OCEAN',100,1935,26,'#ccdee4');
  text(real?'Contains modified Copernicus Marine Service information  ·  WMTS':'程序生成的流线与配色，不代表当日海况。',100,2000,24,'#94a8b3');
  text(real?layers[layer].legend:'冷暖示意',1140,1935,28,'#cee1e6');
  const gradient=c.createLinearGradient(1140,0,1700,0);
  for(const [v,hex] of Atlas.palettes[layer])gradient.addColorStop(v/32,hex);
  c.fillStyle=gradient;c.fillRect(1140,1964,560,9);
  (real?layers[layer].ticks:['冷','暖']).forEach((n,i,arr)=>text(n,1140+530*i/(arr.length-1),2010,24,'#9fb5c0'));
  prepareDownload(real);
}
$('poster').onclick=()=>{proof();$('print').showModal()};
$('name').oninput=proof;
$('print').addEventListener('close',()=>{
  exportVersion++;clearTimeout(encodeTimer);
  $('printImage').removeAttribute('src');$('save').removeAttribute('href');
  if(posterUrl){
    const prev=posterUrl;
    setTimeout(()=>URL.revokeObjectURL(prev),30000);
    posterUrl='';
  }
});
$('save').onkeydown=e=>{
  if(e.key===' '&&$('save').hasAttribute('href')){e.preventDefault();$('save').click()}
};
// Synthesize surf locally. Audio starts only after explicit user input.
let audio;
$('sound').onclick=async()=>{
  try{
    if(!audio){
      audio=new (window.AudioContext||window.webkitAudioContext)();
      const buf=audio.createBuffer(1,audio.sampleRate*9,audio.sampleRate),data=buf.getChannelData(0);
      let v=0;for(let j=0;j<data.length;j++){v=.972*v+.09*(Math.random()*2-1);data[j]=v}
      const noise=audio.createBufferSource(),cutoff=audio.createBiquadFilter(),gain=audio.createGain(),lfo=audio.createOscillator(),depth=audio.createGain();
      gain.gain.value=.245;depth.gain.value=.155;lfo.frequency.value=.115;
      cutoff.type='lowpass';cutoff.frequency.value=1020;
      lfo.connect(depth).connect(gain.gain);lfo.start();noise.buffer=buf;noise.loop=true;
      noise.connect(cutoff).connect(gain).connect(audio.destination);noise.start();
    }
    const on=$('sound').getAttribute('aria-pressed')!=='true';
    if(on)await audio.resume();else await audio.suspend();
    $('sound').setAttribute('aria-pressed',String(on));$('sound').title=on?'关闭海浪声':'播放海浪声';
  }catch{$('sound').title='此设备无法播放声音';$('sound').disabled=true}
};
stars();pauseUI();render(Atlas.field(defaultDay,null));paintNames();requestAnimationFrame(tick);
