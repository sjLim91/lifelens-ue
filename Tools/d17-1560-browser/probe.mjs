import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve,sep} from 'node:path';
import {StringDecoder} from 'node:string_decoder';
import {setTimeout as delay} from 'node:timers/promises';
import {pin, specs, verifyFixtures, workStatus} from './generate.mjs';

const origin='http://127.0.0.1:4194', app=origin+'/?view=2.5d';
const viewport={width:390,height:844,deviceScaleFactor:1,mobile:true};
const hash=b=>createHash('sha256').update(b).digest('hex');
const core=pin.source;
const scaffold=[16,400,357,336];
const pins={
 'runtime/lifelens_core.js':'d2b43cb7030e966efac0f446633de821274716400ad12ab0983fc97692752642',
 'runtime/lifelens_core.wasm':pin.wasm,
 'field/dwell-land.webp':'c9153bce5c69ad937692534fcd9f2ae74ad3c154e76379c8de0d529e6ad6a24d',
 'field/site.webp':'63d26f1d8b28fa8a5258ac8bb9a6c7165bf21950e8e1ecd3f65441b0dd17e4ac',
};
const fontTargets = [
 ['title','.human-trace-heading strong',null], ['state','.trace-Facility',null], ['material',':scope > p',null],
];
const allStrings=['쉼터','원시 저장소','모인 자재 13 / 필요 13','모인 자재 6 / 필요 6',
 '모인 자재 2 / 필요 13','건축 1단계 · 정원 4명',...specs.flatMap(s=>[workStatus(s,'candidate'),workStatus(s,'baseline')])];
const expectedHangul = text => Array.from(text.normalize('NFC')).filter(c=>/\p{Script=Hangul}/u.test(c))
 .map(c=>c.codePointAt(0));
const allHangul = [...new Set(allStrings.flatMap(expectedHangul))];
const nameKey = s => s.trim().toLowerCase();
function fontconfig(env){
 const r=spawnSync('fc-list',['--format','%{postscriptname}\t%{family}\t%{index}\t%{charset}\n'],
  {encoding:'utf8',timeout:8000,maxBuffer:4*1024*1024,env});
 if(r.error||r.status!==0)throw Error('FONTCONFIG_UNVERIFIED: '+(r.error?.message??r.status));
 const faces=r.stdout.trim().split('\n').flatMap(row=>{
  const [name,family,index,charset]=row.split('\t');
  if(!name||!charset)return [];
  const ranges=charset.trim().split(/\s+/).map(x=>x.split('-').map(c=>parseInt(c,16)));
  assert(ranges.every(r=>r.length<=2&&r.every(Number.isFinite)),'Invalid Fontconfig charset');
  return [{ps:nameKey(name),family,index,ranges}];
 });
 assert(faces.length,'FONTCONFIG_UNVERIFIED: empty inventory');
 return faces;
}
function chromeEnvironment(input){
 const env=Object.fromEntries(['PATH','HOME','TMPDIR','LANG','LC_ALL'].filter(k=>input[k]).map(k=>[k,input[k]]));
 if(input.D17_ISOLATED_FONT_ROOT){
  assert(input.RUNNER_TEMP,'Missing official runner temporary root');
  const root=resolve(input.D17_ISOLATED_FONT_ROOT);
  assert(dirname(root)===resolve(input.RUNNER_TEMP)&&/^d17-font\.[A-Za-z0-9]+$/.test(basename(root)),
   'Unverified isolated font root');
  for(const [k,v] of [['XDG_DATA_HOME',join(root,'unpacked/usr/share')],['XDG_CACHE_HOME',join(root,'cache')]]){
   assert.equal(input[k],v,'Invalid scoped '+k);env[k]=v;
  }
 }
 return env;
}
const covers=(face,cp)=>face.ranges.some(([lo,hi])=>cp>=lo&&cp<=(hi??lo));
function fontInventory(){
 const faces=fontconfig(chromeEnvironment(process.env));
 const matches=faces.filter(f=>allHangul.every(c=>covers(f,c))).map(({ps,family,index})=>({ps,family,index}));
 return {scope:'OS font inventory only; does not accept pixels or screen',required:allHangul.length,count:faces.length,matches};
}
function glyphProof(text,usage,faces){
 const textPoints=expectedHangul(text), unique=[...new Set(textPoints)];
 assert(textPoints.length&&Array.isArray(usage),'PLATFORM_FONTS_UNVERIFIED');
 const rows=usage.filter(r=>!r.isCustomFont&&Number.isSafeInteger(r.glyphCount)&&r.glyphCount>0&&r.postScriptName)
  .map(r=>({r,faces:faces.filter(f=>f.ps===nameKey(r.postScriptName))}));
 // Conservatively check all cmap matches to a PostScript name, not generic family names.
 const accepts=(matches,cp)=>matches.length>0&&matches.every(f=>covers(f,cp));
 const missing=unique.filter(cp=>!rows.some(row=>accepts(row.faces,cp))).map(cp=>'U+'+cp.toString(16).toUpperCase());
 const proven=rows.filter(row=>unique.some(cp=>accepts(row.faces,cp))).reduce((n,row)=>n+row.r.glyphCount,0);
 return {text,required:textPoints.length,proven,missing,usage,pass:missing.length===0&&proven>=textPoints.length};
}
function renderedLabel(selector,text){
 const detail=document.querySelector('dialog[open] .mobile-modal-traces .human-trace-detail');
 const node=detail?.querySelector(selector);
 if(!node||node.textContent.replace(/\s+/g,' ').trim()!==text)return null;
 const box=node.getBoundingClientRect();
 if(!box.width||!box.height||getComputedStyle(node).visibility!=='visible')return null;
 const picks=[[.3,.5],[.5,.5],[.7,.5]];
 const visible=picks.some(([u,v])=>{
  const x=box.left+box.width*u,y=box.top+box.height*v;
  if(x<0||x>=innerWidth||y<0||y>=innerHeight)return false;
  const hit=document.elementFromPoint(x,y);return hit===node||node.contains(hit);
 });
 return visible?node:null;
}
async function actualPlatformFonts(send,session,labels,faces){
 await send('DOM.enable',{},session);await send('CSS.enable',{},session);await send('DOM.getDocument',{depth:0},session);
 const ready=await send('Runtime.evaluate',{expression:'document.fonts.ready.then(() => true)',returnByValue:true,awaitPromise:true},session);
 assert(!ready.exceptionDetails&&ready.result?.value===true,'Fonts not ready');
 const evidence={};
 for(const [key,selector,constText] of fontTargets){
  const text=constText??labels[key];
  const response=await send('Runtime.evaluate',{expression:'('+renderedLabel.toString()+')('+JSON.stringify(selector)+','+JSON.stringify(text)+')',
   returnByValue:false},session);
  const objectId=response.result?.objectId;
  assert(!response.exceptionDetails&&objectId,'Visible actual facility label not found: '+key);
  try{
   const {nodeId}=await send('DOM.requestNode',{objectId},session);
   assert(nodeId>0,'Actual facility label has no CDP node: '+key);
   const {fonts}=await send('CSS.getPlatformFontsForNode',{nodeId},session);
   evidence[key]=glyphProof(text,fonts,faces);
  }finally{await send('Runtime.releaseObject',{objectId},session);}
 }
 return evidence;
}
const closeEnough=(a,b)=>Math.abs(a-b)<=.85;
function atSameFoot(op,ring) {
 return closeEnough(op.x,ring.x)&&closeEnough(op.y,ring.y);
}
function compareShape(a,b){
 assert(closeEnough(a.ring.x,b.ring.x)&&closeEnough(a.ring.y,b.ring.y),
   'two actual shelter anchors do not register');
 assert.deepEqual([a.canvas.w,a.canvas.h,a.roi.x,a.roi.y,a.roi.w,a.roi.h],
   [b.canvas.w,b.canvas.h,b.roi.x,b.roi.y,b.roi.w,b.roi.h]);
 const ap=Buffer.from(a.roi.base64,'base64'),bp=Buffer.from(b.roi.base64,'base64');
 assert.equal(ap.length,a.roi.w*a.roi.h*4);assert.equal(bp.length,ap.length);
 const deltas=b.witness.map(({x,y,alpha})=>{
  assert(Number.isInteger(x)&&Number.isInteger(y)&&alpha>=160);
  assert(x>=a.roi.x&&x<a.roi.x+a.roi.w&&y>=a.roi.y&&y<a.roi.y+a.roi.h);
  const off=4*((y-a.roi.y)*a.roi.w+x-a.roi.x);
  const rgbA=[...ap.subarray(off,off+3)],rgbB=[...bp.subarray(off,off+3)];
  return {x,y,alpha,rgbA,rgbB,delta:Math.max(...rgbA.map((v,i)=>Math.abs(v-rgbB[i])))};
 });
 assert(deltas.length>=12,'not enough authored opaque upper-frame witnesses');
 assert(deltas.filter(p=>p.delta>=12).length>=Math.ceil(deltas.length/3),
   'actual canvas lacks a visible scaffold-vs-terrain difference at authored opaque witnesses');
 return deltas;
}
function readFrames(onFrame){
 const decoder=new StringDecoder('utf8');let pending='';
 return chunk=>{
  pending+=decoder.write(chunk);assert(pending.length<16*1024*1024,'CDP frame exceeds limit');
  for(let i;(i=pending.indexOf('\0'))>=0;){
   const frame=pending.slice(0,i);pending=pending.slice(i+1);
   if(frame)onFrame(JSON.parse(frame));
  }
 };
}
function checkSandbox(body,rows){
 const yes=k=>rows.some(([label,value])=>label.toLowerCase()===k&&/^yes$/i.test(value));
 assert(body.includes('You are adequately sandboxed.')&&yes('pid namespaces')&&yes('seccomp-bpf sandbox'),
  'SANDBOX_UNVERIFIED');
}
function probe(){
 // Read these exact product writes back through a detached scratch canvas
 // before wrapping any draw calls. Blink stores the stroke width as float32
 // (2.4 returns 2.4000000953674316) and serializes colors canonically.
 const sample=document.createElement('canvas').getContext('2d');
 if(!sample)throw Error('Canvas oracle calibration unavailable');
 sample.lineWidth=2.4;
 sample.strokeStyle='#f6e9b1';
 sample.fillStyle='rgba(127, 103, 64, .32)';
 const calibration=Object.freeze({width:sample.lineWidth,stroke:sample.strokeStyle,ground:sample.fillStyle});
 const state={n:0,ring:null,ground:[],sprites:[],bitmaps:0,paused:false,calibration};
 window.d17ShelterProbe=state;
 let ellipse=null;
 const p=CanvasRenderingContext2D.prototype, clear=p.clearRect, begin=p.beginPath, ell=p.ellipse,
  fill=p.fill,stroke=p.stroke,draw=p.drawImage;
 const valid=c=>c.canvas.id==='worldCanvas';
 const point=(ctx,x,y)=>{
  const m=ctx.getTransform();return {x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f};
 };
 p.clearRect=function(...v){
  if(valid(this)){state.n++;state.ring=null;state.ground=[];state.sprites=[];state.bitmaps=0;ellipse=null;}
  return clear.apply(this,v);
 };
 p.beginPath=function(...v){if(valid(this))ellipse=null;return begin.apply(this,v);};
 p.ellipse=function(x,y,...v){if(valid(this))ellipse=point(this,x,y);return ell.call(this,x,y,...v);};
 p.fill=function(...v){
  if(valid(this)&&ellipse&&this.fillStyle===calibration.ground)
   state.ground.push(ellipse);
  return fill.apply(this,v);
 };
 p.stroke=function(...v){
  if(valid(this)&&ellipse&&this.strokeStyle===calibration.stroke&&this.lineWidth===calibration.width)state.ring=ellipse;
  return stroke.apply(this,v);
 };
 p.drawImage=function(img,...v){
  const result=draw.call(this,img,...v);
  if(!valid(this))return result;
  state.bitmaps++;
  if(!(img instanceof HTMLImageElement)||![4,8].includes(v.length))return result;
  const name=new URL(img.src,location.href).pathname.split('/').at(-1);
  if(!['dwell-land.webp','dwell-early.webp','site.webp','site.svg','hut.webp','hut.svg'].includes(name))return result;
  const [left,top,w,h]=v.slice(-4), crop=v.length===8?v.slice(0,4):null;
  const base=point(this,left,top),end=point(this,left+w,top+h);
  const m=this.getTransform();
  state.sprites.push({name,crop,rect:[base.x,base.y,end.x-base.x,end.y-base.y],
    rotated:Math.abs(m.b)+Math.abs(m.c)>.00001,alpha:this.globalAlpha,...point(this,left+w/2,top+h),img});
  return result;
 };
 if(location.pathname!=='/'||location.search!=='?view=2.5d')return;
 // Use the actual app pause button before the first tick; do not alter Date,
 // output, WASM, Core speed or state from an injected override.
 let openingMenu=false,openingWorld=false,pauseRequested=false;
 const watch=new MutationObserver(()=>{
  const b=document.querySelector('dialog[open] .mobile-world-controls button[title="일시정지"]');
  if(b){
   if(b.disabled)return;
   if(b.getAttribute('aria-pressed')==='true'){state.paused=true;watch.disconnect();return;}
   if(!pauseRequested){pauseRequested=true;b.click();}return;
  }
  const settings=[...document.querySelectorAll('dialog[open] .mobile-menu-grid button')]
   .find(el=>el.querySelector('strong')?.textContent.trim()==='월드 설정');
  if(settings&&!openingWorld){openingWorld=true;settings.click();return;}
  const menu=[...document.querySelectorAll('.mobile-navigation button')].find(el=>el.textContent.trim()==='메뉴');
  if(menu&&!openingMenu&&!document.querySelector('dialog[open]')){openingMenu=true;menu.click();}
 });
 watch.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','aria-pressed','open']});
}
function collectPaint(stage) {
 const c=document.querySelector('#worldCanvas'), state=window.d17ShelterProbe;
 if(!c||!state?.ring||!state.bitmaps||!state.paused||document.querySelector('dialog[open]'))return false;
 const ring=state.ring, close=(a,b)=>Math.abs(a-b)<=.85;
 const near=p=>close(p.x,ring.x)&&close(p.y,ring.y);
 const parts=state.sprites.filter(near);
 const ground=state.ground.filter(near);
 const strong=parts.filter(p=>p.name==='dwell-land.webp'&&!p.rotated&&p.alpha>0&&p.crop?.join(',')==='16,400,357,336');
 const full=parts.filter(p=>p.name==='dwell-early.webp'&&!p.rotated&&p.alpha>0&&p.crop?.join(',')==='23,25,343,316');
 if(stage==='work'?strong.length!==1||parts.length!==1||ground.length!==0:
  stage==='completed'?full.length!==1||parts.length!==1||ground.length!==0:
  parts.length!==0||ground.length!==1)return false;
 const rect=c.getBoundingClientRect();
 if(!c.width||!c.height||!rect.width||!rect.height||innerWidth!==390||innerHeight!==844)return false;
 const x=Math.floor(ring.x-96),y=Math.floor(ring.y-164),w=192,h=172;
 if(x<0||y<0||x+w>c.width||y+h>c.height)return false;
 const bytes=c.getContext('2d').getImageData(x,y,w,h).data;
 let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
 const witness=[];
 if(stage==='work'){
  const s=strong[0], [sx,sy,sw,sh]=s.crop,[dx,dy,dw,dh]=s.rect;
  const art=document.createElement('canvas');art.width=sw;art.height=sh;
  const ctx=art.getContext('2d');ctx.drawImage(s.img,sx,sy,sw,sh,0,0,sw,sh);
  const pixels=ctx.getImageData(0,0,sw,sh).data, seen=new Set();
  for(let v=.17;v<=.66;v+=.045)for(let u=.18;u<=.82;u+=.045){
   const a=pixels[4*(Math.floor(v*sh)*sw+Math.floor(u*sw))+3];
   const wx=Math.floor(dx+dw*u),wy=Math.floor(dy+dh*v), key=wx+':'+wy;
   if(a>=160&&wx>=x&&wx<x+w&&wy>=y&&wy<y+h&&!seen.has(key)){seen.add(key);witness.push({x:wx,y:wy,alpha:a});}
  }
 }
 return {ring,ground,parts:parts.map(({img,...s})=>s),frame:state.n,bitmaps:state.bitmaps,
  canvas:{w:c.width,h:c.height,css:{left:rect.left,top:rect.top,w:rect.width,h:rect.height}},
  roi:{x,y,w,h,base64:btoa(raw)},witness};
}

function canvasOracleSelfTest(){
 // The recorder sees the native getter representation, not the JS input.
 class FloatCanvas {
  constructor(id){this.canvas={id};this.lineWidth=1;this.strokeStyle='#000000';this.fillStyle='#000000';}
  get lineWidth(){return this._width;}
  set lineWidth(v){this._width=Math.fround(v);}
  get fillStyle(){return this._fill;}
  set fillStyle(v){this._fill=v==='rgba(127, 103, 64, .32)'?'rgba(127, 103, 64, 0.32)':v;}
  getTransform(){return {a:1,b:0,c:0,d:1,e:0,f:0};}
  clearRect(){} beginPath(){} ellipse(){} fill(){} stroke(){} drawImage(){}
 }
 const w={}, doc={createElement(name){assert.equal(name,'canvas');return {getContext(kind){assert.equal(kind,'2d');return new FloatCanvas('detached-calibration');}};}};
 const run=new Function('window','document','CanvasRenderingContext2D','location','('+probe.toString()+')()');
 run(w,doc,FloatCanvas,{pathname:'/browser-free-test',search:''});
 const ctx=new FloatCanvas('worldCanvas'), state=w.d17ShelterProbe;
 ctx.lineWidth=2.4;assert.equal(ctx.lineWidth,2.4000000953674316);assert.notEqual(ctx.lineWidth,2.4);
 ctx.beginPath();ctx.ellipse(195,370,7,2,0,0,2*Math.PI);ctx.stroke();
 assert.equal(state.ring,null,'wrong ring color is rejected');
 ctx.strokeStyle='#f6e9b1';ctx.lineWidth=2.5;
 ctx.beginPath();ctx.ellipse(195,370,7,2,0,0,2*Math.PI);ctx.stroke();
 assert.equal(state.ring,null,'different width is rejected');
 ctx.lineWidth=2.4;ctx.beginPath();ctx.ellipse(195,370,7,2,0,0,2*Math.PI);ctx.stroke();
 assert.deepEqual(state.ring,{x:195,y:370},'exact same native roundtrip records the genuine stroke');
 ctx.fillStyle='rgba(127, 103, 64, .31)';ctx.fill();assert.equal(state.ground.length,0);
 ctx.fillStyle='rgba(127, 103, 64, .32)';ctx.fill();assert.deepEqual(state.ground,[{x:195,y:370}]);
 ctx.clearRect(0,0,390,784);assert.equal(state.ring,null);assert.equal(state.ground.length,0);
}
function fixtureLabelScopeSelfTest(){
 const scope='dialog[open] .mobile-modal-traces .human-trace-detail';
 const materialText='모인 자재 13 / 필요 13';
 const box={left:40,top:450,width:160,height:20};
 const make=textContent=>({textContent,getBoundingClientRect:()=>box,contains:()=>false});
 const title=make('쉼터'), status=make('자재 모으는 중'), material=make(materialText);
 const nested=make(materialText), other=make(materialText);
 const materialLocator=fontTargets.find(row=>row[0]==='material')[1];
 const fresh={
  '.human-trace-heading strong':title,'.trace-Facility':status,
  ':scope > p':material,'.human-trace-detail > p':null,
 };
 const enclosing={querySelector:s=>fresh[s]??null};
 const doc={querySelector(selector){
  if(selector===scope)return enclosing;
  if(selector===scope+' .human-trace-heading strong')return title;
  if(selector===scope+' .trace-Facility')return status;
  // A single real detail has one child p. A mock nested/other card may
  // have matching text, but neither may satisfy this exact detail locator.
  if(selector===scope+' p')return nested;
  if(selector==='p')return other;
  return null;
 },elementFromPoint(){return doc.topmost;}};
 const run=new Function('document','getComputedStyle','innerWidth','innerHeight','selector','text',
  'return ('+renderedLabel.toString()+')(selector,text)');
 const check=(target,s,t,visibility='visible')=>{doc.topmost=target;return run(doc,()=>({visibility}),390,844,s,t);};
 assert.equal(check(title,'.human-trace-heading strong','쉼터'),title);
 assert.equal(check(status,'.trace-Facility','자재 모으는 중'),status);
 assert.equal(check(material,materialLocator,materialText),material,'the actual detail direct paragraph must resolve');
 assert.equal(check(material,materialLocator,'모인 자재 12 / 필요 13'),null,'wrong amount remains rejected');
 assert.equal(check(nested,materialLocator,materialText),null,'different or hidden facet must not match');
 assert.equal(check(other,materialLocator,materialText),null,'another same-text card must not match');
 assert.equal(check(material,materialLocator,materialText,'hidden'),null,'CSS-hidden text must not count for visible glyph proof');
}
function selfTest(){
 canvasOracleSelfTest();
 fixtureLabelScopeSelfTest();
 const ring={x:195,y:368};
 assert(atSameFoot({x:195.3,y:368.2},ring));assert(!atSameFoot({x:194,y:368},ring));
 assert.doesNotThrow(()=>checkSandbox('You are adequately sandboxed.',[['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]));
 assert.throws(()=>checkSandbox('sandbox disabled',[['PID namespaces','Yes'],['Seccomp-BPF sandbox','Yes']]));
 const rows=[];const append=readFrames(value=>rows.push(value));
 const wire=Buffer.from('{"id":1,"value":"쉼터"}\0{"id":2}\0');for(const x of wire)append(Buffer.of(x));
 assert.deepEqual(rows,[{id:1,value:'쉼터'},{id:2}]);
 const a={ring,canvas:{w:390,h:784},roi:{x:0,y:0,w:4,h:4,base64:Buffer.alloc(64).toString('base64')}};
 const witness=Array.from({length:12},(_,i)=>({x:i%4,y:Math.floor(i/4),alpha:180}));
 const b={...a,roi:{...a.roi,base64:Buffer.alloc(64,24).toString('base64')},witness};
 assert.equal(compareShape(a,b).length,12);assert.throws(()=>compareShape(a,{...a,witness}));
 const bare={PATH:'/runner/bin',HOME:'/runner/home',LANG:'en_US.UTF-8',GITHUB_TOKEN:'unused',XDG_DATA_HOME:'/unverified',RUNNER_TEMP:'/runner/tmp'};
 assert.deepEqual(chromeEnvironment(bare),{PATH:'/runner/bin',HOME:'/runner/home',LANG:'en_US.UTF-8'});
 const root='/runner/tmp/d17-font.Xz78',scoped={...bare,D17_ISOLATED_FONT_ROOT:root,XDG_DATA_HOME:root+'/unpacked/usr/share',XDG_CACHE_HOME:root+'/cache'};
 assert.deepEqual(chromeEnvironment(scoped),{PATH:bare.PATH,HOME:bare.HOME,LANG:bare.LANG,XDG_DATA_HOME:scoped.XDG_DATA_HOME,XDG_CACHE_HOME:scoped.XDG_CACHE_HOME});
 assert.throws(()=>chromeEnvironment({...scoped,D17_ISOLATED_FONT_ROOT:'/unverified/d17-font.Xz78'}));
 assert.throws(()=>chromeEnvironment({...scoped,XDG_CACHE_HOME:'/unverified/cache'}));
 assert.throws(()=>chromeEnvironment({...scoped,RUNNER_TEMP:undefined}));
 const latin={ps:'latin',ranges:[[32,126]]},cjk={ps:'test-cjk',ranges:[[0xac00,0xd7a3]]};
 const cjkAlias={ps:'test-cjk',ranges:[[0,127]]};
 const row=(postScriptName,glyphCount,isCustomFont=false)=>({postScriptName,glyphCount,isCustomFont});
 for(const text of allStrings){
  const n=expectedHangul(text).length;
  assert(glyphProof(text,[row('test-cjk',n)],[latin,cjk]).pass);
  assert(!glyphProof(text,[row('latin',99)],[latin,cjk]).pass);
  assert(!glyphProof(text,[row('test-cjk',n-1)],[latin,cjk]).pass);
  assert(!glyphProof(text,[row('test-cjk',n,true)],[latin,cjk]).pass);
  assert(!glyphProof(text,[row('test-cjk',n)],[latin,cjk,cjkAlias]).pass);
 }
 console.log('D17 transport, raster, environment allowlist and Hangul/no-tofu controls passed (no browser)');
}
async function main(){
 const [browser,fixtureRoot,dist,out,variant]=process.argv.slice(2);
 if(browser==='--self-test'){selfTest();return;}
 if(browser==='--inventory-preflight'){
  const inventory=fontInventory();console.log(JSON.stringify(inventory));
  if(!inventory.matches.length)process.exitCode=1;
  return;
 }
 assert(process.env.GITHUB_ACTIONS==='true'&&process.getuid?.()>0,'Only unprivileged GitHub Actions runner is supported');
 assert(browser?.endsWith('/google-chrome')&&fixtureRoot&&dist&&out&&['baseline','candidate'].includes(variant));
 mkdirSync(out,{recursive:true});
 const fixture=await verifyFixtures(join(dist,'runtime'),fixtureRoot,JSON.parse(readFileSync(join(fixtureRoot,'fixtures.json'))));
 const arms=fixture.arms.map((a,i)=>({...a,spec:specs[i],status:workStatus(specs[i],variant)}));
 const evidence={scope:'#1560 exact Web + e79 public Core in sandboxed mobile-size Chromium (not physical device)',outcome:'STOPPED',
   core,variant,viewport,assets:{},runs:[],errors:[],blockedOrigins:[],coreDeliveries:[]};
 let child,dir,ended,session,wireError,deadline,stderr='',id=0;
 const pending=new Map(), requests=new Map();
 const fail=e=>{wireError??=e;for(const p of pending.values())p.reject(wireError);pending.clear();};
 const wait=async (label,test,budget=9000)=>{
  const end=Date.now()+budget;
  do{if(wireError)throw wireError;if(evidence.errors.length)throw Error(evidence.errors[0]);
   const v=await test();if(v)return v;await delay(85);
  }while(Date.now()<end);
  throw Error('Timed out: '+label);
 };
 const send=(method,params={},sid)=>{
  if(wireError)return Promise.reject(wireError);
  return new Promise((resolve,reject)=>{
   const n=++id, timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout: '+method));},n===1?30000:9000);
   pending.set(n,{resolve(v){clearTimeout(timer);resolve(v);},reject(e){clearTimeout(timer);reject(e);}});
   child.stdio[3].write(JSON.stringify({id:n,method,params,...(sid?{sessionId:sid}:{})})+'\0',err=>{if(err)fail(err);});
  });
 };
 const js=async (expression,awaitPromise=false)=>{
  const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise},session);
  assert(!r.exceptionDetails,'Page evaluation failed: '+JSON.stringify(r.exceptionDetails));
  return r.result.value;
 };
 const tapdom=(selector,predicate='()=>true')=>js(`(()=>{
  const f=${predicate},a=[...document.querySelectorAll(${JSON.stringify(selector)})].filter(e=>!e.disabled&&e.getClientRects().length&&f(e));
  if(a.length!==1)return false;
  a[0].click();return true;
 })()`);
 const capture=async name=>{
  const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},session);
  const png=Buffer.from(shot.data,'base64');assert(png.length>16000&&png.readUInt32BE(16)===390&&png.readUInt32BE(20)===844);
  writeFileSync(join(out,name+'.png'),png);return hash(png);
 };
 try{
  assert.equal(fixture.pin.source,core);
  const distPath=resolve(dist);
  const entries=[...Object.keys(pins),'field/dwell-early.webp'];
  const index=readFileSync(join(distPath,'index.html'),'utf8');
  const currentEntry=index.match(/<script[^>]*\ssrc="(?:\.\/|\/)?(assets\/index-[^"\/]+\.js)"/)?.[1];
  const currentStyle=index.match(/<link[^>]*\shref="(?:\.\/|\/)?(assets\/index-[^"\/]+\.css)"/)?.[1];
  assert(currentEntry&&currentStyle,'candidate entry or stylesheet archive missing');
  for(const key of ['',currentEntry,currentStyle,...entries]){
   const path=key||'index.html',url=new URL(key,origin+'/').href,local=resolve(distPath,path);
   assert(local.startsWith(distPath+sep));
   const disk=readFileSync(local),resp=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(3500)});
   assert.equal(resp.status,200,url);
   const served=Buffer.from(await resp.arrayBuffer());assert.deepEqual(served,disk,path+' served/build mismatch');
   const digest=hash(disk);if(pins[path])assert.equal(digest,pins[path],path);
   evidence.assets[path]=digest;
  }
  dir=mkdtempSync(join(tmpdir(),'lifelens-d17-sandbox-'));
  const env=chromeEnvironment(process.env);
  const faces=fontconfig(env);
  const coverage=faces.filter(f=>allHangul.every(cp=>covers(f,cp))).map(({ps,family,index})=>({ps,family,index}));
  evidence.fontEnvironment={scoped:!!process.env.D17_ISOLATED_FONT_ROOT,required:allHangul.length,coverage};
  assert(coverage.length,'Common Korean glyphs are not available in Chrome test environment');
  child=spawn(browser,['--headless=new','--lang=en-US','--no-first-run','--remote-debugging-pipe',
   '--disable-background-networking','--user-data-dir='+dir,'about:blank'],{env,stdio:['ignore','ignore','pipe','pipe','pipe']});
  let closed=false;
  ended=new Promise(done=>child.once('close',()=>{closed=true;done();}));evidence.browserClosed=()=>closed;
  child.on('error',fail);
  child.stderr.setEncoding('utf8').on('data',s=>{
   stderr=(stderr+s).slice(-5000);
   if(/no usable sandbox|remote debugging .* (?:not allowed|disabled|disallowed).*policy/i.test(stderr))
    fail(Error('Chrome explicitly refused normal sandbox / debugging; no fallback'));
  });
  for(const i of [3,4])child.stdio[i].on('error',fail);
  child.stdio[4].once('end',()=>{if(!closed&&pending.size)fail(Error('Chrome diagnostic pipe ended'));});
  const feed=readFrames(msg=>{
   if(msg.id){
    const p=pending.get(msg.id);pending.delete(msg.id);
    if(msg.error)p?.reject(Error(msg.error.message));else p?.resolve(msg.result);
   }
   if(msg.sessionId!==session)return;
   const q=msg.params??{};
   if(msg.method==='Runtime.exceptionThrown')evidence.errors.push(q.exceptionDetails?.text??'Runtime exception');
   if(msg.method==='Runtime.consoleAPICalled'&&q.type==='error')evidence.errors.push(q.args?.[0]?.value??'Console error');
   if(msg.method==='Page.javascriptDialogOpening')fail(Error('Unexpected dialog; declined'));
   if(msg.method==='Fetch.requestPaused'){
    const external=new URL(q.request.url).origin!==origin;
    const loc=new URL(q.request.url);
    if(external||loc.pathname.startsWith('/runtime-compat/')||loc.pathname.startsWith('/api/runtime/')){evidence.blockedOrigins.push(loc.origin+loc.pathname);
     void send('Fetch.failRequest',{requestId:q.requestId,errorReason:'BlockedByClient'},session).catch(fail);}
    else void send('Fetch.continueRequest',{requestId:q.requestId},session).catch(fail);
   }
   if(msg.method==='Network.responseReceived'&&q.response.url===origin+'/runtime/lifelens_core.wasm'&&
     q.response.status===200&&!q.response.fromDiskCache&&!q.response.fromServiceWorker)evidence.coreDeliveries.push(q.requestId);
   if(msg.method==='Network.requestWillBeSent'&&q.request?.url?.startsWith(origin+'/'))requests.set(q.requestId,q.request.url);
   if(msg.method==='Network.loadingFailed'&&requests.has(q.requestId)&&!q.canceled)
    evidence.errors.push(requests.get(q.requestId)+': '+q.errorText);
  });
  child.stdio[4].on('data',v=>{try{feed(v);}catch(e){fail(e);}});
  evidence.browser=(await send('Browser.getVersion')).product;
  deadline=setTimeout(()=>fail(Error('overall application wall limit')),250000);
  const attestation=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId:session}=await send('Target.attachToTarget',{targetId:attestation.targetId,flatten:true}));
  await send('Page.enable',{},session);
  await send('Page.navigate',{url:'chrome://sandbox/'},session);
  evidence.sandbox=await wait('normal Chrome sandbox',()=>js(`(()=>{
   if(!document.body?.innerText||location.href!=='chrome://sandbox/')return false;
   const rows=[...document.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()));
   return rows.length?{body:document.body.innerText,rows}:false;
  })()`));
  checkSandbox(evidence.sandbox.body,evidence.sandbox.rows);
  await send('Target.closeTarget',{targetId:attestation.targetId});
  
  for(const arm of arms){
   const b=readFileSync(join(fixtureRoot,arm.file));assert.equal(hash(b),arm.sha);
   const {browserContextId}=await send('Target.createBrowserContext',{disposeOnDetach:true});
   const {targetId}=await send('Target.createTarget',{url:'about:blank',browserContextId});
   ({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));
   await send('Page.enable',{},session);await send('Runtime.enable',{},session);await send('Network.enable',{},session);
   await send('Network.setCacheDisabled',{cacheDisabled:true},session);
   await send('Fetch.enable',{patterns:[{urlPattern:'http*',requestStage:'Request'}]},session);
   await send('Emulation.setDeviceMetricsOverride',viewport,session);
   await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1},session);
   const marker=origin+'/runtime/RUNTIME_COMMIT.txt';
   await send('Page.navigate',{url:marker},session);
   await wait('isolated exact runtime origin',()=>js('location.href==='+JSON.stringify(marker)+'&&document.body?.textContent.trim()==='+JSON.stringify(core)));
   const call=(fn,args=[],async=false)=>js('('+fn.toString()+')(...'+JSON.stringify(args)+')',async);
   async function checkpoint(record){
    if(record&&((await indexedDB.databases()).length||localStorage.length||sessionStorage.length))throw Error('Origin not empty');
    const db=await new Promise((ok,bad)=>{
     const q=indexedDB.open('LifeLensContinuingWorld',1);
     q.onupgradeneeded=()=>{if(record)q.result.createObjectStore('checkpoints',{keyPath:'key'});else bad(Error('Existing database absent'));};
     q.onsuccess=()=>ok(q.result);q.onerror=()=>bad(q.error);
    });
    try{
     if(record)await new Promise((ok,bad)=>{
      const t=db.transaction('checkpoints','readwrite');
      t.oncomplete=ok;t.onabort=()=>bad(t.error);t.onerror=()=>bad(t.error);
      t.objectStore('checkpoints').add({...record,savedAtWallMs:Date.now()});
     });
     const row=await new Promise((ok,bad)=>{
      const t=db.transaction('checkpoints','readonly'),g=t.objectStore('checkpoints').get('active-world');
      t.oncomplete=()=>ok(g.result);t.onabort=()=>bad(t.error);t.onerror=()=>bad(t.error);
     });
     if(!row)throw Error('active-world absent');
     const bytes=Uint8Array.from(atob(row.snapshotBase64),x=>x.charCodeAt(0));
     const d=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
     return {seed:row.worldSeed,minute:row.minute,bytes:bytes.length,sha:[...d].map(x=>x.toString(16).padStart(2,'0')).join('')};
    }finally{db.close();}
   }
   const expect={seed:'42',minute:arm.minute,bytes:arm.size,sha:arm.sha};
   assert.deepEqual(await call(checkpoint,[{schemaVersion:1,key:'active-world',worldSeed:'42',minute:arm.minute,
     earthOrigin:null,snapshotBase64:b.toString('base64')}],true),expect);
   await send('Page.addScriptToEvaluateOnNewDocument',{source:'('+probe.toString()+')()'},session);
   const nav=await send('Page.navigate',{url:app},session);assert(!nav.errorText,nav.errorText);
   const clockOk='document.querySelector("#timeLabel")?.textContent.trim()==='+JSON.stringify(arm.clock);
   const ready=()=>wait(arm.label+' actual connected Core with exact paused minute',()=>js(
    'location.href==='+JSON.stringify(app)+'&&!!window.d17ShelterProbe?.paused&&('+clockOk+')&&'+
    '!!document.querySelector("#status")?.textContent.includes("시뮬레이션 코어 연결됨")'),20000);
   const menu=()=>wait('observation menu',()=>tapdom('.mobile-navigation button','e=>e.textContent.trim()==="메뉴"'));
   const card=name=>wait(name,()=>tapdom('dialog[open] .mobile-menu-grid button',
      'e=>e.querySelector("strong")?.textContent.trim()==='+JSON.stringify(name)));
   const close=()=>wait('dismiss current modal',()=>tapdom('dialog[open] button[aria-label="팝업 닫기"]'));
   const closed=()=>wait('modal dismissed',()=>js('!document.querySelector("dialog[open]")'));
   const title=arm.spec.id==='14'?'원시 저장소':'쉼터', complete=arm.label==='operational';
   const material=complete?'건축 1단계 · 정원 4명':'모인 자재 '+arm.spec.amount+' / 필요 '+arm.spec.need;
   const label=title+', '+arm.status+', 이 장소 보기';
   const activity=title+(complete?' · 가동 중':' · 건설 중');
   const amounts=complete?[material]:['진행 '+Math.round(arm.view.trace.progress01*100)+'%','재료 '+arm.spec.amount+'/'+arm.spec.need];
   const labels={title,state:arm.status,material};
   function detailCheck(what,state,amount,aria,noWork){
    const d=document.querySelector('dialog[open] .mobile-modal-traces .human-trace-detail');
    const selected=document.querySelector('dialog[open] .mobile-modal-traces .human-trace-item[aria-pressed="true"]');
    const note=d?.querySelector(':scope > small')?.textContent??'';
    return d?.querySelector('.human-trace-heading strong')?.textContent===what&&
      d.querySelector('.trace-Facility')?.textContent===state&&d.querySelector(':scope > p')?.textContent===amount&&
      (noWork?note==='자재는 도착했지만 건설 작업은 아직 시작되지 않았습니다.':/최근 (?:건설 )?작업/.test(note))&&
      selected?.getAttribute('aria-label')===aria;
   }
   const detail=()=>call(detailCheck,[title,arm.status,material,label,arm.spec.work===0]);
   const touch=async pt=>{
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]},session);
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]},session);
   };
   async function selectList(){
    await close();await closed();await menu();await card('월드 활동');
    await wait('unique actual activity row',()=>tapdom('dialog[open] .world-activity-panel button',
     'e=>e.querySelector("strong")?.textContent.trim()==='+JSON.stringify(activity)+'&&'+
     JSON.stringify(amounts)+'.every(v=>e.textContent.includes(v))'));
    await closed();await menu();await card('생활 흔적');
    const touchPoint=expected=>{
     const rows=[...document.querySelectorAll('dialog[open] .mobile-modal-traces .human-trace-item')].filter(e=>e.getAttribute('aria-label')===expected);
     if(rows.length!==1)return null;
     const e=rows[0];e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();
     const x=r.left+r.width/2,y=r.top+r.height/2;return e.contains(document.elementFromPoint(x,y))?{x,y}:null;
    };
    const p=await wait('Korean list label and genuine touch target',async()=>{
     const v=await call(touchPoint,[label]);if(v)return v;
     await tapdom('dialog[open] .mobile-modal-traces .human-trace-list details:not([open]) > summary');
     return false;
    });
    await touch(p);await wait('correct detail, material and aria-pressed',detail);
    await js('document.querySelector("dialog[open] .mobile-modal-traces .human-trace-detail")?.scrollIntoView({block:"nearest"}); true');
    return p;
   }
   const shot=async suffix=>{
    const fonts=await actualPlatformFonts(send,session,labels,faces);
    const screenshot=await capture(arm.label+'-'+suffix+'-390x844');
    assert(Object.values(fonts).every(p=>p.pass),'Korean rendered glyph coverage missing');
    return {fonts,screenshot};
   };
   await ready();
   const run={label:arm.label,minute:arm.minute,fixture:expect,coreObservation:{
    id:arm.view.id,grid:arm.view.grid,constructionWork:arm.view.site.constructionWork,materials:[arm.spec.amount,arm.spec.need],state:arm.view.site.state}};
   evidence.runs.push(run);
   const first=await selectList();run.selection={listTouch:first,...await shot('selection')};
   if(arm.spec.id==='15'){
    const phase=complete?'completed':arm.spec.work>0?'work':'ground';
    await close();await closed();
    run.paint=await wait(arm.label+' real anchored canvas artwork',()=>call(collectPaint,[phase]));
    run.paint.phase=phase;run.scene=await capture(arm.label+'-scene-390x844');
    if(arm.label==='fully-paid-no-work'||arm.label==='first-actual-work'){
     await menu();await card('생활 흔적');
     await wait('clear selection before canvas tap',()=>tapdom('dialog[open] .human-trace-close'));
     if(await js('!!document.querySelector("dialog[open]")'))await close();
     await closed();
     const target=(ring,canvas)=>{
      const c=document.querySelector('#worldCanvas'),r=c?.getBoundingClientRect();
      if(!r?.width||!r?.height)return null;
      const x=r.left+(ring.x-50*canvas.w/390)*r.width/c.width,y=r.top+(ring.y-35*canvas.h/784)*r.height/c.height;
      return document.elementFromPoint(x,y)===c?{x,y}:null;
     };
     const pt=await wait('unobstructed #1553 canvas anchor',()=>call(target,[run.paint.ring,run.paint.canvas]));
     await touch(pt);await wait('canvas touch selected the same actual facility',detail,5000);
     run.selection.canvasTouch=pt;run.selection.canvasResult=await shot('canvas-touch');
    }
   }
   assert(await js(clockOk),'initial observation changed exact minute');
   assert.deepEqual(await call(checkpoint,[],true),expect);
   const firstNavigation=await js('performance.timeOrigin');
   await send('Page.reload',{ignoreCache:true},session);
   await wait('new document, not pre-reload DOM',()=>js('performance.timeOrigin').then(v=>v!==firstNavigation?v:false));
   await ready();
   run.restore={listTouch:await selectList(),...await shot('restored'),record:await call(checkpoint,[],true)};
   assert.deepEqual(run.restore.record,expect,'same IndexedDB recovery did not preserve exact bytes');
   assert(await js(clockOk),'reload changed exact observation minute');
   await send('Target.disposeBrowserContext',{browserContextId});
  }
  const a=evidence.runs.find(r=>r.label==='fully-paid-no-work'),w=evidence.runs.find(r=>r.label==='first-actual-work');
  evidence.scaffoldRaster=compareShape(a.paint,w.paint);
  assert.deepEqual(evidence.errors,[]);assert.deepEqual(evidence.blockedOrigins,[]);
  evidence.outcome=variant==='candidate'?'PASS_CANDIDATE_BROWSER_FIVE_NATURAL_STATES':'REPRODUCED_BASELINE_OLD_WORDING_FIVE_NATURAL_STATES';
 }catch(e){evidence.failure=e.message;throw e;}
 finally{
  clearTimeout(deadline);
  if(child&&ended){
   if(!evidence.browserClosed()){if(!wireError)void send('Browser.close').catch(()=>{});await Promise.race([ended,delay(1600)]);}
   if(!evidence.browserClosed()){child.kill('SIGTERM');await Promise.race([ended,delay(1600)]);}
   if(evidence.browserClosed())rmSync(dir,{recursive:true,force:true});
   else {evidence.outcome='STOPPED';evidence.failure='Chrome did not close within budget';process.exitCode=1;}
  }
  delete evidence.browserClosed;
  evidence.stderr=stderr;
  writeFileSync(join(out,'shelter-probe.json'),JSON.stringify(evidence,null,2)+'\n');
 }
}
await main();

