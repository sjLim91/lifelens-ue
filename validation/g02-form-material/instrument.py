from pathlib import Path
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
where='    const relief=new Float32Array(81);'
assert s.count(where)==1
s=s.replace(where,'''    // QA only: larger observed landform planes, not a palette applied by
    // distance from the camera. Reduce small pigment on a significant form.
    const formOn=radial&&this.projectedZoom<=1.5
      &&new URLSearchParams(location.search).get('qaformmaterial')==='1';
    const actual=(px:number,py:number):number=>{
      const cx=Math.floor(px+.5),cy=Math.floor(py+.5),c=lookup(cx,cy);
      const hh=c?.elevationSamples;
      if(!c||c.waterKind!=='None'||c.waterFootprintLinear||Number(c.waterFootprintRadiusCells)>0
        ||hh?.length!==289)return NaN;
      const x=(px-cx+.5)*16,y=(py-cy+.5)*16;
      const i=Math.min(15,Math.floor(x)),j=Math.min(15,Math.floor(y)),u=x-i,v=y-j;
      const n=j*17+i;
      return (hh[n]*(1-u)+hh[n+1]*u)*(1-v)+(hh[n+17]*(1-u)+hh[n+18]*u)*v;
    };
    // Two true baselines avoid implying gullies from high-frequency noise.
    // Slope orientation and cross-plane concavity are sampled at world scale.
    const form=new Float32Array(81),slope=new Float32Array(81);
    if(formOn)for(let j=0;j<=8;j++)for(let i=0;i<=8;i++){
      const x=chunk.x+i/8-.5,y=chunk.y+j/8-.5,here=actual(x,y);
      const e=actual(x+.49,y),w=actual(x-.49,y),n=actual(x,y-.49),t=actual(x,y+.49);
      const ee=actual(x+.84,y),ww=actual(x-.84,y),nn=actual(x,y-.84),tt=actual(x,y+.84);
      if(![here,e,w,n,t,ee,ww,nn,tt].every(Number.isFinite))continue;
      const inner=here-(e+w+n+t)/4,outer=here-(ee+ww+nn+tt)/4;
      const n0=j*9+i;
      const shape=inner*.38+outer*.62;
      form[n0]=limit(shape*18,-1,1);
      slope[n0]=limit(((e-w)*.35+(t-n)*.80)*6,-1,1);
    }
    let shapedPixels=0,maxTone=0;
'''+where)
where='      // Recede open-water pigment inside known water and leave a softly'
assert s.count(where)==1
s=s.replace(where,'''      let planeR=0,planeG=0,planeB=0;
      if(formOn){
        let guard=1;
        for(const [dx,dy] of protectedTiles){
          const qx=limit(u-dx)+dx,qy=limit(v-dy)+dy;
          guard=Math.min(guard,smooth((Math.hypot(u-qx,v-qy)-.14)/.50));
        }
        const mix=(a:Float32Array)=>(a[n]*(1-fx)+a[n+1]*fx)*(1-fy)
          +(a[n+9]*(1-fx)+a[n+10]*fx)*fy;
        const f=mix(form),s=mix(slope);
        // Broad planes can span neighboring chunks without repeated swatches.
        // A dim, cooler concavity contrasts a warm windward shoulder.
        const shoulder=smooth((f+.12)/1.04),basin=smooth((-f-.08)/.92);
        const direction=smooth(Math.abs(s)*1.45)*Math.sign(s);
        const amplitude=Math.min(1,shoulder+basin+Math.abs(direction)*.29)*guard;
        pigment*=1-amplitude*.68;
        planeR=(37*shoulder-24*basin-20*direction)*guard;
        planeG=(26*shoulder-17*basin-16*direction)*guard;
        planeB=(11*shoulder+4*basin-9*direction)*guard;
        if(Math.max(Math.abs(planeR),Math.abs(planeG),Math.abs(planeB))>3)shapedPixels++;
        maxTone=Math.max(maxTone,Math.abs(planeR),Math.abs(planeG),Math.abs(planeB));
      }
'''+where)
for a,b in [('r+light+pigment','r+light+pigment+planeR'),('g+light+pigment*.87','g+light+pigment*.87+planeG'),('b+light*.8+pigment*.65','b+light*.8+pigment*.65+planeB')]:
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
where='    ctx.putImageData(img,0,0);'
assert s.count(where)==1
s=s.replace(where,where+'''
    if(formOn&&shapedPixels){
      const g=globalThis as any;
      (g.__qaFormMaterial??={})[chunk.x+':'+chunk.y]={shapedPixels,maxTone};
    }
''')
a="this.radialGround&&this.hasG02Preview&&this.projectedZoom>=2.3"
# Wide experiment enables its own form path, without changing baseline
# radial material at wide zoom. Both arms use identical stock pigment.
s=s.replace("const formOn=radial&&this.projectedZoom<=1.5","const formOn=revised&&chunk.waterKind==='None'&&!chunk.waterFootprintLinear&&!(Number(chunk.waterFootprintRadiusCells)>0)&&this.hasG02Preview&&this.projectedZoom<=1.5")
s=s.replace("const protectedTiles=radial?","const protectedTiles=(radial||formOn)?")
# formOn must precede protectedTiles.
a=s.index("    // QA only: larger"); b=s.index("    const actual=",a)
form=s[a:b]; s=s[:a]+s[b:]
ix=s.index("    const protectedTiles=");s=s[:ix]+form+s[ix:]
a="const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial]);"
assert s.count(a)==1
s=s.replace(a,"const key=JSON.stringify([seed,chunk.x,chunk.y,...neighbors,radial,this.projectedZoom<=1.5&&new URLSearchParams(location.search).get('qaformmaterial')==='1']);")
p.write_text(s)
