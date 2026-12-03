import {adaptG01Scene} from './repo/web/src/render/g01-scene-draft-local';
import {mountG01Canvas} from './repo/web/src/render/g01-scene-lifecycle-local';
const ok=(p:unknown,label:string)=>{if(!p)throw Error(label);};
(globalThis as any).probe=async()=>{
 const rows=await fetch('./fixture.json').then(r=>r.json());
 const host=document.createElement('section'),previous=document.createElement('p');
 previous.textContent='기존 화면';host.append(previous);document.body.append(host);
 let callbacks:string[]=[];
 const results=[];
 for(const f of rows){
   const input={...f,centerX:f.x,centerY:f.y};
   const before=JSON.stringify(input),scene=adaptG01Scene(input,{zoom:1,panX:0,panZ:0});
   ok(scene.available,'real scene');
   for(const dims of [[360,800,1],[412,915,2],[915,412,2.5],[1440,900,1]]){
     const [width,height,dpr]=dims; callbacks=[];
     const off=mountG01Canvas(host,scene,false,x=>callbacks.push(x),()=>{throw Error('flag accessed canvas');});
     ok(off.state==='unchanged'&&host.children.length===1&&callbacks.length===0,'default unchanged');
     const active=mountG01Canvas(host,scene,true,x=>callbacks.push(x));
     if(active.state!=='active')throw Error('active missing');
     ok(!active.resize(0,height,dpr),'invalid resize');
     ok(active.resize(width,height,dpr)&&active.draw(),'resize+draw');
     ok(active.canvas.width===Math.round(width*Math.min(dpr,2))&&active.canvas.height===Math.round(height*Math.min(dpr,2)),'backing');
     ok(host.contains(previous)&&host.children.length===2,'previous remains owned by host');
     const g=active.canvas.getContext('2d')!;
     const image=g.getImageData(0,0,active.canvas.width,active.canvas.height);
     let varied=false;
     for(let i=4;i<image.data.length;i+=4)if(image.data[i]!==image.data[0]){varied=true;break;}
     ok(varied,'actual canvas pixels');
     active.canvas.dispatchEvent(new Event('contextlost'));
     ok(callbacks.join(',')==='lost-context'&&host.children.length===1&&host.contains(previous),'controlled fallback');
     active.canvas.dispatchEvent(new Event('contextlost'));
     active.dispose();active.dispose();
     ok(callbacks.length===1&&active.diagnostics().disposed&&active.diagnostics().draws===1,'disposed once');
     ok(!active.draw()&&!active.resize(width,height,dpr)&&active.canvas.width===0,'disposed no future draw');
     results.push({seed:f.seed,viewport:dims,firstDraw:true,retainedPrevious:host.contains(previous),releasedBacking:true});
   }
   callbacks=[];
   const bad=mountG01Canvas(host,scene,true,x=>callbacks.push(x),()=>{const c=document.createElement('canvas');
      c.getContext=(()=>null) as typeof c.getContext;return c;});
   ok(bad.state==='fallback'&&callbacks.join(',')==='canvas-unavailable'&&host.children.length===1,'failed capability');
   ok(before===JSON.stringify(input),'no input mutation across browser cycles');
 }
 return {results,forcedNullContext:rows.length,forcedContextLost:results.length,technicalOnly:true};
};
