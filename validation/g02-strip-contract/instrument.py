from pathlib import Path
q=Path('repo/web/src/runtime/world-session.ts');s=q.read_text()
anchor="      const candidate = stripped ?? qaMark('terrainWindow',()=>this.core.terrainWindow(this.centerX,this.centerY,queryRadius));"
assert s.count(anchor)==1
s=s.replace(anchor,'''      // Diagnostic only. Do not use timing from this run: both paths are executed.
      if(stripped&&trace){
        const full=this.core.terrainWindow(this.centerX,this.centerY,queryRadius);
        const diff=(a:unknown,b:unknown,path:string):string|null=>{
          if(Object.is(a,b))return null;
          if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return path;
          if(Array.isArray(a)!==Array.isArray(b))return path;
          const aa=a as Record<string,unknown>,bb=b as Record<string,unknown>;
          const ak=Object.keys(aa).sort(),bk=Object.keys(bb).sort();
          if(ak.length!==bk.length||ak.some((k,i)=>k!==bk[i]))return path+':keys';
          for(const k of ak){const first=diff(aa[k],bb[k],path+'.'+k);if(first)return first;}
          return null;
        };
        const mismatch=diff(stripped,full,'terrain');
        trace.push({name:'qaStripContract',mismatch,coreKeys:Object.keys(full).sort(),
          chunks:full.chunks.length,bytes:new TextEncoder().encode(JSON.stringify(full)).length});
      }
'''+anchor)
q.write_text(s)
