from pathlib import Path
a=Path('repo/web/src/render/field-observer-renderer.ts');s=a.read_text()
n='  const projection=createFieldProjection(view),{tile}=projection;'
assert s.count(n)==1
s=s.replace(n,n+"""
  (globalThis as any).__qaRootedDrawing={zoom:view.zoom,pine:0,oak:0,cedar:0,maxRootError:0};
""")
a.write_text(s)
a=Path('repo/web/src/render/field-asset-atlas.ts');s=a.read_text()
def replace(x,y):
 global s
 assert s.count(x)==1,(x,s.count(x))
 s=s.replace(x,y)
replace('  private started = false;',"""  private qaRooted?:Map<string,{image:HTMLImageElement,rootPx:number[],bounds:number[]}>;
  private started = false;""")
replace('    this.started = true;',"""    this.started = true;
    if((globalThis as any).__qaRootedEnabled){
      void (async()=>{
        const response=await fetch(new URL('rooted-review/rooted-tree-art.json',document.baseURI));
        if(!response.ok)throw Error('rooted atlas manifest unavailable');
        const ledger:{rows:Array<{file:string,name:string,pitch:number,heading:number,variation:number,rootPx:number[],bounds:number[]}>}=await response.json();
        const records=await Promise.all(ledger.rows.map(async r=>{
           const image=new Image();image.src=new URL('rooted-review/'+r.file,document.baseURI).href;
           await image.decode();
           return [r.name+':'+r.variation+':'+r.pitch+':'+r.heading,{image,rootPx:r.rootPx,bounds:r.bounds}] as const;
        }));
        if(!this.disposed){
          this.qaRooted=new Map(records);(globalThis as any).__qaRootedReady=true;this.onReady();
        }
      })();
    }
""")
replace('      ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);','''      const state=(globalThis as any).__qaRootedDrawing;
      const t=Number(state?.zoom??9);
      const level=t<=1.2?52:28;
      if(this.qaRooted&&t<1.8&&(name==='pine'||name==='oak'||name==='cedar')){
        const variation01=Number.isFinite(variation)?variation!:.37;
        const v=variation01>=.5?1:0,heading=[0,45,90][Math.min(2,Math.floor(variation01*3))];
        const groundTree=this.qaRooted.get(name+':'+v+':'+level+':'+heading);
        if(groundTree){
          const {bounds,rootPx,image}=groundTree;
          const side=Math.max(rootPx[0]-bounds[0],bounds[2]-rootPx[0]);
          const scale=Math.min(width/(2*Math.max(1,side)),height/Math.max(1,rootPx[1]-bounds[1]));
          const tx=x+width*.5-rootPx[0]*scale,ty=y+height-rootPx[1]*scale;
          ctx.drawImage(image,tx,ty,192*scale,192*scale);
          state[name]++;
          state.maxRootError=Math.max(state.maxRootError,Math.hypot(tx+rootPx[0]*scale-(x+width*.5),ty+rootPx[1]*scale-(y+height)));
          return true;
        }
      }
      ctx.drawImage(variant??image,sx,sy,sw,sh,x,y,width,height);''')
a.write_text(s)
