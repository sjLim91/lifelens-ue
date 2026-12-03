from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
k='  const resizeObserver = new ResizeObserver(resizeCanvas);'
assert s.count(k)==1
s=s.replace(k,"""  if(new URLSearchParams(location.search).get('g04probe')==='1'){
    (window as any).__g04ContactProbe={
      status:()=>({world:observerStore.getSnapshot().world,ready:!!worldSession&&!!terrain?.available&&!!fieldRenderer,
        mode:effectiveRenderMode,centerX,centerY,zoom,panX:localPanX,panZ:localPanZ,
        canvas:canvas.getBoundingClientRect().toJSON(),buffer:[canvas.width,canvas.height]}),
      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);},
      pose:(z:number,x:number,q:number)=>{zoom=z;localPanX=x;localPanZ=q;drawWorld();},
      read:(x:number,y:number)=>{const r=groundPointAtClient(x,y);return r?{x:r.x+centerX*8,z:r.z+centerY*8}:null;},
      sampleCore:()=>JSON.stringify(terrain?.chunks),
      sprites:()=> (window as any).__g04ContactFrame,
      mappedGround:()=> (fieldRenderer as any)?.terrainPainter.projectedLayer?.canvas.toDataURL('image/png'),
      shadowCpu:()=>{
        const results=[];
        for(let i=0;i<12;i++){drawWorld();results.push((window as any).__g04ContactFrame?.shadowMs??0);}
        return results;
      },
    };
  }
"""+k)
k="      observerStore.setRuntime('ready');\n      startSimulationClock();"
assert s.count(k)==1
s=s.replace(k,"      observerStore.setRuntime('ready');\n      if(new URLSearchParams(location.search).get('g04probe')==='1')setSimulationSpeed(0);\n      startSimulationClock();")
p.write_text(s)
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
k='const facilityHeight:Partial<Record<FieldSpriteName,number>>={'
assert s.count(k)==1
s=s.replace(k,"""// Isolated asset-style study: existing crops stay at the same ground anchor.
const contactCentroids:Partial<Record<FieldSpriteName,number>>={
  pine:.5420,cedar:.5116,oak:.5145,bush:.4743,rock:.4315,cliff:.4728,
};
let contactRamp:HTMLCanvasElement|undefined;
function sceneryContactRamp(){
  if(contactRamp||typeof document==='undefined')return contactRamp;
  const tex=document.createElement('canvas');
  tex.width=72;tex.height=36;
  const stamp=tex.getContext('2d');
  if(!stamp)return undefined;
  stamp.setTransform(1,0,0,.5,0,0);
  const pigment=stamp.createRadialGradient(36,36,0,36,36,35.5);
  pigment.addColorStop(0,'rgba(14,29,23,.24)');
  pigment.addColorStop(.30,'rgba(14,29,23,.20)');
  pigment.addColorStop(.66,'rgba(14,29,23,.063)');
  pigment.addColorStop(1,'rgba(14,29,23,0)');
  stamp.fillStyle=pigment;stamp.fillRect(0,0,72,72);
  return contactRamp=tex;
}
"""+k)
k="  for(const item of items) {"
assert s.count(k)==1
s=s.replace(k,"""  const contactQuery=new URLSearchParams(globalThis.location?.search??'');
  const contactOption=contactQuery.get('g04contact')==='soft';
  const contactMeasure=contactQuery.get('g04probe')==='1';
  const contactArt=contactOption?sceneryContactRamp():undefined;
  const contactRows:Array<readonly unknown[]>=[];
  let contactShadowCpu=0;
"""+k)
k="""      ctx.fillStyle='rgba(15, 31, 25, .20)';
      ctx.beginPath();ctx.ellipse(item.x+item.w*.07,item.y+item.w*.025,
        item.w*(item.resident?.22:.32),Math.max(2,item.w*.075),
        0,0,Math.PI*2);ctx.fill();"""
assert s.count(k)==1
s=s.replace(k,"""      const foot=contactCentroids[item.name];
      const since=contactMeasure&&foot!==undefined?performance.now():0;
      if(contactArt&&foot!==undefined){
        const mirrored=(item.variation??0)>.51&&
          (item.name==='pine'||item.name==='cedar'||item.name==='oak'||item.name==='bush');
        const pivot=mirrored?1-foot:foot;
        const rx=item.w*(item.name==='cliff'?.31:item.name==='rock'?.27:.23);
        const ry=Math.max(2,item.w*(item.name==='cliff'?.065:.058));
        ctx.drawImage(contactArt,item.x+item.w*(pivot-.5)-rx,item.y-item.w*.014-ry,rx*2,ry*2);
      }else{
        ctx.fillStyle='rgba(15, 31, 25, .20)';
        ctx.beginPath();ctx.ellipse(item.x+item.w*.07,item.y+item.w*.025,
          item.w*(item.resident?.22:.32),Math.max(2,item.w*.075),
          0,0,Math.PI*2);ctx.fill();
      }
      if(contactMeasure&&foot!==undefined)contactShadowCpu+=performance.now()-since;""")
k='    result.sprites[item.name]++;\n    if(!drawn){'
assert s.count(k)==1
s=s.replace(k,"""    if(contactMeasure&&contactCentroids[item.name]!==undefined)
      contactRows.push([item.name,item.x,item.y,item.w,item.h,item.variation??null,drawn,opacity]);
"""+k)
k='  // Weather/light is drawn over the world, not over the UI controls.'
assert s.count(k)==1
s=s.replace(k,"""  if(contactMeasure)(globalThis as any).__g04ContactFrame={items:contactRows,shadowMs:contactShadowCpu,option:contactOption,usedRamp:!!contactArt};
"""+k)
p.write_text(s)
