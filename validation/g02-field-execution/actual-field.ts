import { FieldObserverRenderer } from './src/render/field-observer-renderer';
import { ResidentContinuity } from './src/runtime/resident-continuity';
import { readResidents,readWorldOverview } from './src/runtime/core-response';
import type { CivilizationWorldPayload, DynamicEnvironment, HumanTracesWindowPayload, TerrainWindow } from './src/runtime/core-types';

type Raw={overview:string;residents:string;environment:string;civilization:string;traces:string;};
type Camera={x:number;y:number;radius:number};
type State={camera:Camera;terrain:TerrainWindow;last:number;renderCount:number;};
const canvas=document.querySelector<HTMLCanvasElement>('#worldCanvas')!;
let continuity:ResidentContinuity;
let renderer:FieldObserverRenderer;
let state:State|undefined;
let frameOptions:Pick<Parameters<FieldObserverRenderer['draw']>[0],'worldMinute'|'residents'|'environment'|'civilization'>;
const render=(t:number,force=false)=>{
 if(!state||(!force&&t-state.last<30))return false;
 state.last=t;
 const zoom=1.20+.28*(.5+.5*Math.sin(t/450));
 renderer.draw({
  ...frameOptions,terrain:state.terrain,centerX:state.camera.x,centerY:state.camera.y,
  zoom,panX:0,panZ:0,paused:false,selectedResidentId:null,selectedHumanTraceId:null,selectedSettlementId:null,
 });
 state.renderCount++;
 return true;
};
function update(raw:Raw){
 if(!state)throw Error('관찰 지형이 준비되지 않음');
 const land=state.terrain;
 const traces=JSON.parse(raw.traces) as HumanTracesWindowPayload;
 if(traces.available!==false&&traces.humanTraces)state.terrain={...land,humanTraces:traces.humanTraces,...(traces.wildlife===undefined?{}:{wildlife:traces.wildlife})};
 const world=readWorldOverview(raw.overview);
 frameOptions={
  worldMinute:world.minute,
  residents:continuity.stabilize(readResidents(raw.residents),world.livingResidents),
  environment:JSON.parse(raw.environment) as DynamicEnvironment,
  civilization:JSON.parse(raw.civilization) as CivilizationWorldPayload,
 };
}
function load(raw:Raw, packed:{terrain:string;camera:Camera}){
 renderer?.dispose();
 continuity=new ResidentContinuity();
 renderer=new FieldObserverRenderer(canvas,continuity,()=>{if(state)render(performance.now(),true);});
 state={camera:packed.camera,terrain:JSON.parse(packed.terrain) as TerrainWindow,last:-Infinity,renderCount:0};
 update(raw);render(performance.now(),true);
}
Object.assign(window,{actualField:{load,update,render,stats:()=>({draws:state?.renderCount??0,canvas:[canvas.width,canvas.height]})}});
const path=new URL('test.mjs',document.baseURI).href;
void import(/* @vite-ignore */ path);
