from pathlib import Path
p=Path('web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def sub(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
sub('  private nearRockTexture=false;', '''  private nearRockTexture=false;
  private rockEpoch='';
  private rockCallback?:()=>void;
  private rockIdle?:number;
  private rockIdleViaBrowser=false;
  private rockRaf?:number;
  private readonly rockReady=new Map<string,HTMLCanvasElement|false>();
  private readonly rockPending=new Map<string,()=>boolean>();''')
sub("  private readonly rockGrain=new URLSearchParams(globalThis.location?.search??'').get('g02stone')==='grain';", """  private readonly stoneMode=new URLSearchParams(globalThis.location?.search??'').get('g02stone');
  private readonly rockGrain=this.stoneMode==='grain'||this.stoneMode==='lazy';
  private readonly deferredRock=this.stoneMode==='lazy';""")
sub('  previewOnReady(cb:()=>void){this.adaptive?.onReady(cb);}', '''  previewOnReady(cb:()=>void){this.adaptive?.onReady(cb);this.rockCallback=cb;}''')
sub('    this.nearRockTexture=this.rockGrain&&this.hasG02Preview&&view.zoom>2.3;',
'''    this.nearRockTexture=this.rockGrain&&this.hasG02Preview&&view.zoom>2.3;
    if(this.deferredRock){
      const epoch=this.nearRockTexture
        ?JSON.stringify([terrain.worldSeed,view.width,view.height,view.centerChunkX,view.centerChunkY]):'';
      if(epoch!==this.rockEpoch){this.rockEpoch=epoch;this.stopRockJobs();}
    }''')
sub("  private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){","  private create(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation,syncRock=false){")
a=s.index('    const rockCoverage=limit(chunk.rockCoverage01??0);')
e=s.index('    const relief=new Float32Array(81);',a)
a2=s.index('      if(exposed&&gxSlope&&gySlope)',e)
e2=s.index('      d[k+3]=255;',a2)
orig=s[a2:e2]
# Remove the in-loop colour operation and run the identical operation on the
# existing clamped buffer once the base has been filled.
s=s[:a2]+s[e2:]
s=s[:a]+s[e:]
anchor='    ctx.putImageData(img,0,0);\n    if(revised)return tex;'
sub(anchor,'''    if(syncRock){
      const paint=this.rockRows(seed,chunk,lookup,elev);
      paint?.(img.data,0,this.size);
    }
'''+anchor)
rk='  paint(\n    ctx:CanvasRenderingContext2D,seed:string,chunk:TerrainChunk,'
assert s.count(rk)==1
s=s.replace(rk,'''  private rockRows(seed:string,chunk:TerrainChunk,lookup:FieldTerrainLookup,elev:GroundElevation){
    const rockCoverage=limit(chunk.rockCoverage01??0);
    const exposed=chunk.waterKind==='None'&&rockCoverage>.38?dryRockClearance(chunk,lookup):null;
    if(!exposed)return null;
    const gxSlope=new Float32Array(81),gySlope=new Float32Array(81),relief=new Float32Array(81);
    const salt=Math.floor(code(seed)*2147483647);
    for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
      const u=x/8,v=y/8,r=.0625, n=y*9+x;
      gxSlope[n]=(elev(chunk.x,chunk.y,u+r,v)-elev(chunk.x,chunk.y,u-r,v))/(2*r);
      gySlope[n]=(elev(chunk.x,chunk.y,u,v+r)-elev(chunk.x,chunk.y,u,v-r))/(2*r);
      relief[n]=fieldTerrainRelief(chunk.x+u-.5,chunk.y+v-.5,lookup,elev);
    }
    return (d:Uint8ClampedArray,start:number,end:number)=>{
      for(let j=start;j<end;j++)for(let i=0;i<this.size;i++){
        const u=(i+.5)/this.size,v=(j+.5)/this.size;
        const x=Math.floor(u*8),y=Math.floor(v*8),fx=u*8-x,fy=v*8-y,n=y*9+x,k=(j*this.size+i)*4;
        const gx=chunk.x+u-.5,gy=chunk.y+v-.5;
        const light=mixField9(relief,n,fx,fy);
'''+orig+'''      }
    };
  }

  private stopRockJobs(){
    this.rockPending.clear();
    if(this.rockIdle!==undefined){
      if(this.rockIdleViaBrowser)window.cancelIdleCallback(this.rockIdle);
      else window.clearTimeout(this.rockIdle);
      this.rockIdle=undefined;
    }
    if(this.rockRaf!==undefined){cancelAnimationFrame(this.rockRaf);this.rockRaf=undefined;}
  }
  private rockDrawReady(){
    if(!this.rockCallback||this.rockRaf!==undefined)return;
    this.rockRaf=requestAnimationFrame(()=>{this.rockRaf=undefined;this.rockCallback?.();});
  }
  private pumpRock(){
    if(this.rockIdle!==undefined||!this.rockPending.size)return;
    const work=(deadline?:IdleDeadline)=>{
      this.rockIdle=undefined;
      const start=performance.now();
      // One short work unit per slice. A timeout may progress one unit even
      // if the browser anticipated no idle time, but never a whole atlas.
      const entry=this.rockPending.entries().next().value;
      if(entry){
        const [key,step]=entry;
        if(!deadline||deadline.didTimeout||deadline.timeRemaining()>1.5){
          if(step())this.rockPending.delete(key);
          (globalThis as any).__g02RockSlices?.push(performance.now()-start);
        }
      }
      this.pumpRock();
    };
    this.rockIdleViaBrowser=typeof window.requestIdleCallback==='function';
    this.rockIdle=this.rockIdleViaBrowser
      ?window.requestIdleCallback(work,{timeout:150})
      :window.setTimeout(()=>work(),20);
  }
  private rememberRock(key:string,image:HTMLCanvasElement|false){
    if(this.rockReady.size>=48){
      const oldest=this.rockReady.keys().next().value;
      if(oldest!==undefined)this.rockReady.delete(oldest);
    }
    this.rockReady.set(key,image);
    if(image)this.rockDrawReady();
    else if(this.rockPending.size<=1)this.rockDrawReady();
  }
  private offerRock(key:string,base:HTMLCanvasElement,seed:string,chunk:TerrainChunk,
    lookup:FieldTerrainLookup,elev:GroundElevation){
    if(this.rockPending.has(key)||this.rockReady.has(key)||this.rockPending.size>=6)return;
    let paint:ReturnType<FieldTerrainCompositor['rockRows']>;
    let img:ImageData|undefined,index=0;
    this.rockPending.set(key,()=>{
      if(!img){
        paint=this.rockRows(seed,chunk,lookup,elev);
        const context=base.getContext('2d');
        if(!paint||!context){this.rememberRock(key,false);return true;}
        try{img=context.getImageData(0,0,this.size,this.size);}
        catch{this.rememberRock(key,false);return true;}
        return false;
      }
      if(index<this.size){
        const end=Math.min(index+4,this.size);
        paint?.(img.data,index,end);index=end;
        return false;
      }
      const canvas=document.createElement('canvas');canvas.width=this.size;canvas.height=this.size;
      const ctx=canvas.getContext('2d');
      if(!ctx){this.rememberRock(key,false);return true;}
      ctx.putImageData(img,0,0);this.rememberRock(key,canvas);return true;
    });
    this.pumpRock();
  }

'''+rk)
sub("    const key=JSON.stringify(rockTier?[seed,chunk.x,chunk.y,...neighbors,'stone-grain']: [seed,chunk.x,chunk.y,...neighbors]);",
"""    const key=JSON.stringify(rockTier&&!this.deferredRock?[seed,chunk.x,chunk.y,...neighbors,'stone-grain']: [seed,chunk.x,chunk.y,...neighbors]);""")
sub('      const created=this.create(seed,chunk,lookup,elev);','      const created=this.create(seed,chunk,lookup,elev,rockTier&&!this.deferredRock);')
sub("    if(this.useV4Terrain&&typeof ctx.transform==='function'){","""    if(rockTier&&this.deferredRock){
      const grainKey=key+'~stone-grain';
      const ready=this.rockReady.get(grainKey);
      if(ready)image=ready;
      else if(ready===undefined)this.offerRock(grainKey,image,seed,chunk,lookup,elev);
    }
    if(this.useV4Terrain&&typeof ctx.transform==='function'){""")
sub('  invalidateProjectedLayer(){','  invalidateProjectedLayer(){\n    if(this.deferredRock){this.rockEpoch="";this.stopRockJobs();}')
# Normal compositor dispose must cancel work and release stored textures.
k='  clear(){'
assert s.count(k)==1
s=s.replace(k,k+'\n    this.stopRockJobs();this.rockReady.clear();this.rockCallback=undefined;')
p.write_text(s)
