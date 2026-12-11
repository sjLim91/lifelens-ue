import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const read = p => fs.readFileSync(new URL('../../src/'+p,import.meta.url),'utf8');
const moduleUrl = source => 'data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText).toString('base64');
const constants = moduleUrl(read('runtime/generated-core-contract.ts'));
const contract = moduleUrl(read('runtime/lifelens-contract.ts').replace('./generated-core-contract',constants));
const {CameraInput} = await import(moduleUrl(read('input/camera-input.ts').replace('../runtime/lifelens-contract',contract)));
const canvas = new EventTarget();
canvas.style = {};
const call = [];
const input = new CameraInput(canvas, {initialAngle:.1, initialElevation:.8, initialZoom:2,
  maxZoom:4, minZoom:1, onChange:(state,anchor)=>call.push({state,anchor})});
const wheel = (y,x=0) => {
  const e = new Event('wheel',{cancelable:true});
  Object.assign(e,{deltaY:y,deltaX:x,clientX:30,clientY:40});
  canvas.dispatchEvent(e);
  assert.equal(e.defaultPrevented,true);
};
wheel(0,40);
assert.deepEqual(call,[]);
wheel(-16000);
assert.deepEqual(call.at(-1),{state:{angle:.1,elevation:.8,zoom:4},anchor:{x:30,y:40}});
wheel(-100);
assert.equal(call.length,1);
wheel(250);
assert.ok(call.at(-1).state.zoom<4&&call.at(-1).state.zoom>1);
wheel(16000);
assert.equal(call.at(-1).state.zoom,1);
wheel(100);
wheel(0);
assert.equal(call.length,3);
wheel(-.001);
assert.equal(call.length,4);
assert.ok(input.snapshot().zoom>1);
input.dispose();
console.log('PASS actual CameraInput ignores only prevented wheel events that do not change zoom');
