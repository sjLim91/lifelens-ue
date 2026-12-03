from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a="      workerInfo:()=> (fieldRenderer as any)?.terrainPainter.previewStats?.().worker??null,"
b=a+"""
      seamMesh:()=>{
        const t=(fieldRenderer as any).terrainPainter, c=t.projectedLayer.canvas as HTMLCanvasElement;
        const rgba=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
        let bytes='';
        for(let i=0;i<rgba.length;i+=8192)bytes+=String.fromCharCode(...rgba.subarray(i,i+8192));
        return {triangles:t.triangles,width:c.width,height:c.height,b64:btoa(bytes),drawn:[...(t.adaptive?.rendered??[])]};
      },
"""
assert s.count(a)==1
p.write_text(s.replace(a,b,1))

p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
a="""      const pigment=revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)"""
b="""      const pigment=revised && this.adaptive && groundFlowTrial
        ? fieldFlowPigment(gx,gy,salt)
        : revised
        ? 23*terrainPigment(gx*2.6,gy*2.6,salt)"""
assert s.count(a)==1
s=s.replace(a,b,1)
a="    for(let j=0;j<this.size;j++)for(let i=0;i<this.size;i++){"
assert s.count(a)==1
s=s.replace(a,"    const groundFlowTrial=new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='flow';\n"+a,1)
a="// Quarter-chunk cells sample actual Core lattice vertices."
b="""/** World-space pigment rotates each scale differently; no per-chunk phase. */
function fieldFlowPigment(x:number,y:number,salt:number):number{
  const broad=terrainPigment(1.75*x+.39*y,1.90*y-.39*x,salt);
  const fineX=5.8*x+3.1*y+broad*1.7,fineY=8.8*y-3.1*x-broad*1.2;
  const weave=terrainPigment(fineX,fineY,salt^117);
  const tooth=terrainPigment(33*x-13*y+broad*3.3,39*y+13*x,salt^901);
  return 21*broad+20*weave+10*tooth;
}

"""
assert s.count(a)==1
p.write_text(s.replace(a,b+a,1))

p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b,1)
a="    const groundFlowTrial=new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt')==='flow';"
b="""    const groundArt=new URLSearchParams(globalThis.location?.search??'').get('g02GroundArt');
    const groundFlowTrial=groundArt==='flow', groundedMaterial=groundArt==='material'&&!!this.adaptive&&revised;
    const materialGrid=groundedMaterial?new Float32Array(5*5*3):null;
    // Interpolate measured habitat across neighboring chunks, not across arbitrary screen tiles.
    if(materialGrid)for(let iy=0;iy<5;iy++)for(let ix=0;ix<5;ix++){
      const mx=chunk.x+ix/4-.5,my=chunk.y+iy/4-.5;
      const cx=Math.floor(mx),cy=Math.floor(my),fx=smooth(mx-cx),fy=smooth(my-cy);
      for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
        const c=lookup(cx+dx,cy+dy),weight=(dx?fx:1-fx)*(dy?fy:1-fy);
        if(!c||c.waterKind!=='None'||(c.waterFootprintRadiusCells??0)>0)continue;
        const i=(iy*5+ix)*3;
        materialGrid[i]+=limit(c.rockCoverage01??0)*weight;
        materialGrid[i+1]+=limit(c.grassCoverage01??0)*weight;
        materialGrid[i+2]+=weight;
      }
    }"""
change(a,b)
a="      const pigment=revised && this.adaptive && groundFlowTrial"
b="""      let accents:[number,number,number]|null=null;
      if(materialGrid){
        const ux=u*4,vy=v*4,px=Math.floor(ux),py=Math.floor(vy),ax=ux-px,ay=vy-py;
        const read=(k:number)=>{
          const z=(py*5+px)*3+k;
          return (materialGrid[z]*(1-ax)+materialGrid[z+3]*ax)*(1-ay)
            +(materialGrid[z+15]*(1-ax)+materialGrid[z+18]*ax)*ay;
        };
        const dry=smooth((read(2)-.78)/.22),rock=smooth((read(0)-.09)/.34),meadow=smooth((read(1)-.2)/.45);
        if(dry>0){
          const field=terrainPigment(gx*2.4+gy*.53,gy*2.7-gx*.53,salt);
          const aggregate=terrainPigment(gx*15+gy*4+field*2,gy*19-gx*4,salt^491);
          const grain=terrainPigment(gx*38-gy*11,gy*38+gx*11+field*3,salt^7051);
          const grains=smooth((grain-.05)*2.1)-smooth((-.12-grain)*1.8);
          const chips=smooth((Math.abs(aggregate)-.12)*3.2)*rock;
          const earth=dry*(1-meadow*.83)*smooth((-.10-field*.44-aggregate*.68)*4.4);
          const wash=dry*(14*field+rock*(20*aggregate+13*grains)
            +meadow*(11*aggregate+12*grains));
          accents=[wash+earth*5+chips*6,wash*.88-earth*2+chips*5,wash*.67-earth*6+chips*4];
        }
      }
      const pigment=accents?0:revised && this.adaptive && groundFlowTrial"""
change(a,b)
change("      d[k]=(r+light+pigment)*waterWeight+bankR*silt;","      d[k]=(r+light+pigment+(accents?.[0]??0))*waterWeight+bankR*silt;")
change("      d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;","      d[k+1]=(g+light+pigment*.87+(accents?.[1]??0))*waterWeight+bankG*silt;")
change("      d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;","      d[k+2]=(b+light*.8+pigment*.65+(accents?.[2]??0))*waterWeight+bankB*silt;")
p.write_text(s)

p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
s=s.replace("groundArt==='material'","groundArt==='material-v2'",1)
a=s.index('      let accents:[number,number,number]|null=null;')
b=s.index('      // Recede open-water pigment',a)
s=s[:a]+"""      let pigment=0,accentR=0,accentG=0,accentB=0;
      if(revised){
        const broad=terrainPigment(gx*2.6,gy*2.6,salt);
        const mids=terrainPigment(gx*10,gy*10,salt^117);
        const fine=terrainPigment(gx*41,gy*41,salt^901);
        pigment=groundFlowTrial&&this.adaptive?fieldFlowPigment(gx,gy,salt):23*broad+15*mids+8*fine;
        if(materialGrid){
          const ux=u*4,vy=v*4,px=Math.floor(ux),py=Math.floor(vy),ax=ux-px,ay=vy-py;
          const z=(py*5+px)*3;
          const read=(k:number)=>(materialGrid[z+k]*(1-ax)+materialGrid[z+k+3]*ax)*(1-ay)
            +(materialGrid[z+k+15]*(1-ax)+materialGrid[z+k+18]*ax)*ay;
          const dry=smooth((read(2)-.78)/.22),rock=smooth((read(0)-.09)/.34),grass=smooth((read(1)-.2)/.45);
          const grain=fine*Math.abs(fine);
          const stony=dry*rock*(7*mids+34*grain);
          const blades=dry*(1-rock)*grass*(5*mids+23*grain);
          const soil=dry*(1-grass)*smooth((.3-broad*.45-mids*.55)*1.9)*(1-rock*.6);
          // Do not replace the baseline pigment at a threshold. Its weight tapers continuously.
          pigment+=dry*(rock+grass*.5)*(-9*broad)+stony+blades;
          accentR=soil*7+stony*.07;
          accentG=soil*1+blades*.12;
          accentB=-soil*7-stony*.08;
        }
      }
"""+s[b:]
for i,n in enumerate(['accentR','accentG','accentB']):
 a=f"(accents?.[{i}]??0)"
 assert s.count(a)==1
 s=s.replace(a,n,1)
p.write_text(s)
