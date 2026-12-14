// Labels are registered to the Spilhaus square in thousandths of its side.
// Each entry gives name, x, y, angle, curve in em, and optional reveal scale.
const MapNames=(()=>{
  const sites={
    land:[
      ['北美洲',87,154],['南美洲',108,539],['欧洲',358,250],
      ['非洲',377,375],['亚洲',522,157],['大洋洲',638,516],['南极洲',495,590],
      ['格陵兰岛',259,176,-10,0,1.9],['马达加斯加岛',458,430,60,0,3.15],
      ['新几内亚岛',707,516,7,0,2.7],
    ],
    ocean:[
      ['北冰洋',311,112,-12,.11],['大西洋',223,355,20,.10],
      ['印度洋',528,426,-11,-.15],['太平洋',755,687,-17,.14],
      ['南大洋',493,683,1,-.26],
      ['南海',710,358,-14,0,1.8],['阿拉伯海',489,335,-6,0,2.2],
      ['孟加拉湾',569,324,7,0,2.2],['加勒比海',54,357,26,0,2.1],
      ['地中海',356,309,0,.08,2.4],['挪威海',308,209,-28,0,2.5],
      ['白令海',960,680,8,0,2.4],['菲律宾海',797,451,-10,.09,2.1],
      ['珊瑚海',684,565,12,0,2.1],['塔斯曼海',625,590,-11,0,2.45],
      ['罗斯海',536,612,-18,0,3.5],['威德尔海',434,616,22,0,3.5],
    ]
  };
  const paths=new Map();
  const clamp=v=>Math.min(1,Math.max(0,v));
  function draw(ctx,side,{zoom=1,px=0,py=0,pin=null,poster=false,avoid=[]}={}){
    const compact=side<510, unit=side/1000;
    const visible=[];
    for(const [kind,items] of Object.entries(sites)){
      const sea=kind==='ocean';
      for(const [name,ax,ay,angle=0,bend=0,reveal=1] of items){
        if(zoom<reveal)continue;
        const detail=reveal>1;
        const x=side*(.5+px+zoom*(ax/1000-.5)),y=side*(.5+py+zoom*(ay/1000-.5));
        const angleRad=angle*Math.PI/180;
        const base=sea?Math.max(15,Math.min(26,30*unit)):Math.max(12,Math.min(20,23*unit));
        const size=poster?(sea?26:21)*unit:base*Math.min(1,side/280)*(detail ? .78 : 1)*(1+.22*Math.log2(zoom/reveal));
        const advance=size*(detail?1.05:sea?(compact?1.1:1.34):(compact?1.025:1.25));
        const half=(name.length-1)*advance*.5+size*.53;
        const hw=Math.abs(Math.cos(angleRad))*half+Math.abs(Math.sin(angleRad))*size*.55;
        const hh=Math.abs(Math.sin(angleRad))*half+Math.abs(Math.cos(angleRad))*size*.55;
        const edge=Math.min(x-hw,side-x-hw,y-hh,side-y-hh);
        if(edge<0)continue;
        const overlaps=b=>Math.abs(b.x-x)<b.hw+hw+3&&Math.abs(b.y-y)<b.hh+hh+3;
        if(visible.some(overlaps)||avoid.some(overlaps))continue;
        visible.push({name,x,y,hw,hh});
        let opacity=clamp(edge/Math.min(12,size))*(detail?clamp((zoom-reveal)*5):1);
        // Leave the point under inspection visible, even when it is on the lettering.
        if(pin){
          const dx=(pin.x-ax/1000)*side*zoom,dy=(pin.y-ay/1000)*side*zoom;
          const dist=Math.hypot(Math.max(0,Math.abs(dx)-hw),Math.max(0,Math.abs(dy)-hh));
          opacity*=.14+.86*clamp((dist-6)/13);
        }
        ctx.save();ctx.translate(x,y);ctx.rotate(angleRad);
        ctx.globalAlpha=opacity*(detail ? .88 : sea ? .98 : .91);
        ctx.fillStyle=sea?'#edfffc':'#e7d9be';
        ctx.strokeStyle=sea?'rgba(1,10,21,.84)':'rgba(3,7,11,.86)';
        ctx.lineJoin='round';ctx.lineCap='round';
        const pixelRatio=Math.hypot(ctx.getTransform().a,ctx.getTransform().b);
        ctx.shadowColor='#010812';ctx.shadowBlur=pixelRatio*size*(sea ? .22 : .1);
        for(let i=0;i<name.length;i++){
          const ch=name[i],q=i-(name.length-1)*.5;
          const [cx,cy,d]=Lettering[kind][ch],key=kind+ch;
          if(!paths.has(key))paths.set(key,new Path2D(d));
          const glyph=paths.get(key);
          ctx.save();ctx.translate(q*advance,bend*q*q*size);
          ctx.rotate(Math.atan(2*bend*q*size/advance)*.6);
          ctx.scale(size/1000,-size/1000);ctx.translate(-cx,-cy);
          ctx.lineWidth=sea?134:90;
          ctx.stroke(glyph);
          ctx.shadowBlur=0;
          ctx.fill(glyph);
          ctx.restore();
        }
        ctx.restore();
      }
    }
    return visible;
  }
  return {sites,draw};
})();
