import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir='web/dist/runtime';
const js=readFileSync(dir+'/lifelens_core.js');
const wasmBinary=readFileSync(dir+'/lifelens_core.wasm');
globalThis.window=globalThis;
globalThis.document={ currentScript:null };
const {default:create}=await import('data:text/javascript;base64,'+js.toString('base64'));
const module=await create({wasmBinary,locateFile:p=>p});
const core=new module.LifeLensWebClient();
try{
  for(const seed of ['6','9','23']){
    assert(core.newGame(seed,'',4));
    const point=JSON.parse(core.residentsJson()).residents[0];
    const center=[Math.floor(point.gridX/32),Math.floor(point.gridY/32)];
    let closest=null, coolest=null;
    for(let dy=-12;dy<=12;dy++) for(let dx=-12;dx<=12;dx++){
      const weather=JSON.parse(core.dynamicEnvironmentJson(center[0]+dx,center[1]+dy));
      const point={dx,dy,minute:weather.simulationMinute,temperature:weather.airTemperatureC,precipitation:weather.precipitationType};
      if(!coolest||point.temperature<coolest.temperature) coolest=point;
      if(point.precipitation==='Snow'&&(!closest||Math.hypot(dx,dy)<Math.hypot(closest.dx,closest.dy))) closest=point;
    }
    console.log(JSON.stringify({seed,center,closest,coolest}));
  }
}finally{core.delete();}
