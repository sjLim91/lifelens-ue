# QA-only: compare a structure-following terrain material; do not patch Core.
from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def put(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
put("    const relief=new Float32Array(81);","""    const relief=new Float32Array(81);
    const strata=radial&&new URLSearchParams(location.search).get('g02material')==='strata';
    const levels=strata?new Float32Array(81):undefined;
    const slopes=strata?new Float32Array(81):undefined;
    // Verify on the authoritative height sampler without changing the mesh or
    // using a separate set of terrain coordinates for textures and picking.
    if(levels&&slopes){
      const worldHeight=(gx:number,gy:number)=>{
        const x=Math.floor(gx+.5),y=Math.floor(gy+.5);
        for(const ox of gx===x-.5?[0,-1]:[0])for(const oy of gy===y-.5?[0,-1]:[0]){
          if(lookup(x+ox,y+oy))return elev(x+ox,y+oy,gx-x-ox+.5,gy-y-oy+.5);
        }
        return undefined;
      };
      const step=.125;
      for(let y=0;y<=8;y++)for(let x=0;x<=8;x++){
        const gx=chunk.x-.5+x/8,gy=chunk.y-.5+y/8;
        const h=worldHeight(gx,gy)??0;
        levels[y*9+x]=h;
        const dx=(worldHeight(gx+step,gy)??h)-(worldHeight(gx-step,gy)??h);
        const dy=(worldHeight(gx,gy+step)??h)-(worldHeight(gx,gy-step)??h);
        slopes[y*9+x]=Math.hypot(dx,dy)/(2*step);
      }
    }""")
put("      let pigment=stock;","""      let pigment=stock,material=0,lamina=0;""")
put("          pigment=stock*(1-exposure)+(32*broad+19*medium+5*terrainPigment(gx*42,gy*42,salt^901))*exposure;", """          pigment=stock*(1-exposure)+(32*broad+19*medium+5*terrainPigment(gx*42,gy*42,salt^901))*exposure;
          if(levels&&slopes){
            const interp=(a:Float32Array)=>
              (a[n]*(1-fx)+a[n+1]*fx)*(1-fy)+(a[n+9]*(1-fx)+a[n+10]*fx)*fy;
            const slope=interp(slopes);
            material=exposure*smooth((slope-.055)/.145)*(.58+.42*smooth((medium+.26)/.46));
            if(material>0){
              const h=interp(levels);
              const phase=h*32+broad*.85+medium*.38;
              const envelope=.55+.45*terrainPigment(gx*2.1,gy*2.1,salt^291);
              lamina=(Math.tanh(2.4*Math.sin(phase*2*Math.PI))*6+
                Math.sin(phase*4*Math.PI+1.1)*2.2)*envelope;
            }
          }""")
put("      d[k]=(r+light+pigment)*waterWeight+bankR*silt;", "      d[k]=(r+light+pigment+material*(12+lamina))*waterWeight+bankR*silt;")
put("      d[k+1]=(g+light+pigment*.87)*waterWeight+bankG*silt;", "      d[k+1]=(g+light+pigment*.87+material*(-9+lamina))*waterWeight+bankG*silt;")
put("      d[k+2]=(b+light*.8+pigment*.65)*waterWeight+bankB*silt;", "      d[k+2]=(b+light*.8+pigment*.65+material*(1+lamina))*waterWeight+bankB*silt;")
p.write_text(s)
