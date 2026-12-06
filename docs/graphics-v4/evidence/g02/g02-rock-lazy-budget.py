from pathlib import Path
p=Path('web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def f(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
f('    return (d:Uint8ClampedArray,start:number,end:number)=>{\n      for(let j=', '    return (d:Uint8ClampedArray,start:number,end:number)=>{\n      let changed=false;\n      for(let j=')
f('            for(let c=0;c<3;c++)d[k+c]+=(bed[c]-d[k+c])*strength*.88;',
'''            for(let c=0;c<3;c++){
              const old=d[k+c];d[k+c]+=(bed[c]-old)*strength*.88;
              if(d[k+c]!==old)changed=true;
            }''')
f('      }\n      }\n    };\n  }\n\n  private stopRockJobs()', '      }\n      }\n      return changed;\n    };\n  }\n\n  private stopRockJobs()')
f('''      // One short work unit per slice. A timeout may progress one unit even
      // if the browser anticipated no idle time, but never a whole atlas.
      const entry=this.rockPending.entries().next().value;
      if(entry){
        const [key,step]=entry;
        if(!deadline||deadline.didTimeout||deadline.timeRemaining()>1.5){
          if(step())this.rockPending.delete(key);
          (globalThis as any).__g02RockSlices?.push(performance.now()-start);
        }
      }''','''      // Run multiple tiny row batches when the browser has a larger idle
      // window. A timed-out callback does not attempt an entire job.
      let units=0;
      while(units<8&&performance.now()-start<2.7
        &&(!deadline||deadline.timeRemaining()>1.5||(deadline.didTimeout&&units===0))){
        const entry=this.rockPending.entries().next().value;
        if(!entry)break;
        const [key,step]=entry;
        if(step())this.rockPending.delete(key);
        units++;
      }
      if(units)(globalThis as any).__g02RockSlices?.push(performance.now()-start);''')
f('    let img:ImageData|undefined,index=0;', '    let img:ImageData|undefined,index=0,changed=false;')
f('        paint?.(img.data,index,end);index=end;', '        changed=!!paint?.(img.data,index,end)||changed;index=end;')
f("      const canvas=document.createElement('canvas');canvas.width=this.size;canvas.height=this.size;", "      if(!changed){this.rememberRock(key,false);return true;}\n      const canvas=document.createElement('canvas');canvas.width=this.size;canvas.height=this.size;")
p.write_text(s)
