from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts');s=p.read_text()
a='type DrawItem={depth:number;name:FieldSpriteName|null;x:number;y:number;w:number;h:number;'
assert s.count(a)==1
s=s.replace(a,a+'shade?:{x:number;y:number};')
a='        put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);'
assert s.count(a)==1
s=s.replace(a,"""        const item=put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
        if(item&&['pine','cedar','oak','bush'].includes(name))item.shade={x:gx,y:gy};
""")
a="  const people=items.filter(item=>item.name==='citizen_f'||item.name==='citizen_m')"
assert s.count(a)==1
s=s.replace(a,"""
  if(new URLSearchParams(location.search).get('qaCastDepth')==='1'){
    let casts=0,shadowPatches=0,moved=0;
    const dryNear=(a:number,b:number)=>{
      for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
        const t=terrainLookup(Math.floor(a)+i,Math.floor(b)+j);
        if(!t||t.waterKind!=='None'||(t.waterFootprintRadiusCells??0)>0)return false;
      }
      return true;
    };
    const px=(a:number,b:number,h:number)=>screen(a-.5,b-.5,h);
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    if(view.zoom>=2.3){
      for(const item of items){
        if(casts>=18)break;
        if(!item.shade||item.x<0||item.y<0||item.x>=width||item.y>height)continue;
        const {x,y}=item.shade;
        const source=sampleGrid(x*span,y*span);
        if(source===null||!dryNear(x,y))continue;
        const canopyH=Math.min(.62,item.h/(1.30*tile)*.72);
        const points:Array<{t:number;h:number}>=[], pxs=[];
        // The virtual light projects existing artwork only. Follow the actual
        // mesh y until the ray intersects. Never create a world object.
        let available=true;
        for(let j=0;j<=14;j++){
          const t=j*.048,a=x+t*.81,b=y+t*.59;
          const h=sampleGrid(a*span,b*span);
          if(h===null||!dryNear(a,b)){available=false;break;}
          points.push({t,h});
          if(canopyH+source-t*.97<=h)break;
        }
        if(!available||points.length<4)continue;
        for(let j=0;j<points.length;j++){
          const {t}=points[j],trail=j/(points.length-1);
          const half=(.022+.118*Math.sin(Math.PI*trail))*Math.min(1,item.w/(.72*tile));
          const a=x+t*.81,b=y+t*.59;
          const leftX=a-.59*half,leftY=b+.81*half,rightX=a+.59*half,rightY=b-.81*half;
          const l=sampleGrid(leftX*span,leftY*span),r=sampleGrid(rightX*span,rightY*span);
          if(l===null||r===null||!dryNear(leftX,leftY)||!dryNear(rightX,rightY)){available=false;break;}
          pxs.push({l:px(leftX,leftY,l),r:px(rightX,rightY,r)});
        }
        if(!available||pxs.length!==points.length)continue;
        const relief=Math.max(...points.map(p=>p.h))-Math.min(...points.map(p=>p.h));
        if(relief>.018)moved++;
        const last=points[points.length-1];
        const a=px(x,y,source),end=px(x+last.t*.81,y+last.t*.59,last.h);
        if(Math.hypot(a.x-end.x,a.y-end.y)<12)continue;
        const g=ctx.createLinearGradient(a.x,a.y,end.x,end.y);
        g.addColorStop(0,'rgba(22,30,27,.04)');g.addColorStop(.52,'rgba(22,30,27,.25)');g.addColorStop(1,'rgba(22,30,27,0)');
        ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(pxs[0].l.x,pxs[0].l.y);
        for(const q of pxs)ctx.lineTo(q.l.x,q.l.y);
        for(let j=pxs.length-1;j>=0;j--)ctx.lineTo(pxs[j].r.x,pxs[j].r.y);
        ctx.closePath();ctx.fill();casts++;shadowPatches+=pxs.length;
      }
    }
    (globalThis as any).__qaTreeCast={casts,shadowPatches,moved};
  }
"""+a)
p.write_text(s)
