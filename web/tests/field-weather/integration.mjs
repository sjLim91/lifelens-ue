import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const filename = new URL('../../src/render/field-weather-presentation.ts', import.meta.url);
const source = await readFile(filename, 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
});
const { paintFieldAtmosphere } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

const rain = intensity => ({ available: true, precipitationType: 'Rain', precipitationIntensity01: intensity,
  cloudCover01: .85, calendar: { daylight01: 0, hourOfDay: 22 } });
const snow = intensity => ({ ...rain(intensity), precipitationType: 'Snow' });
const frame = (env, ratio, width=412, height=915, now=1990, minute=1320) => {
  const strokes=[], flakes=[], tints=[];
  const ctx = {
    fillRect(x,y,w,h) { tints.push([this.fillStyle,x,y,w,h]); },
    beginPath() {},
    moveTo(x,y) { this.path=[x,y]; },
    lineTo(x,y) { this.path.push(x,y); },
    stroke() { strokes.push([this.strokeStyle,this.lineWidth,...this.path]); },
    ellipse(x,y,rx,ry,rotation,start,end) { flakes.push([this.fillStyle,x,y,rx,ry,rotation,start,end]); },
    fill() {},
  };
  paintFieldAtmosphere(ctx,width*ratio,height*ratio,{environment:env,worldMinute:minute},now,ratio);
  const css = (values,n) => values.map((v,i) => i>0 && i<=n ? Math.round(v/ratio*1e8)/1e8 : v);
  return { strokes:strokes.map(v=>css(v,5)),flakes:flakes.map(v=>css(v,4)),tints:tints.map(v=>css(v,4)) };
};

for (const [width,height] of [[412,915],[915,412],[1920,1080]]) {
  for (const now of [0,1990,8512]) {
    for (const env of [rain(.55), rain(1), snow(.55), snow(1), rain(0), undefined]) {
      assert.deepEqual(frame(env,2,width,height,now),frame(env,1,width,height,now));
      assert.deepEqual(frame(env,1.5,width,height,now),frame(env,1,width,height,now));
    }
  }
}
const storm=frame(rain(.7),2), snowfall=frame(snow(.7),2);
assert.equal(storm.strokes.length,23);
assert.equal(storm.strokes[0][1],1.1);
assert.equal(storm.flakes.length,0);
assert.equal(snowfall.flakes.length,17);
assert.deepEqual(snowfall.flakes[0].slice(3,5),[1.6,1.6]);
assert.equal(snowfall.strokes.length,0);
assert.equal(frame(rain(1),2,1920,1080).strokes.length,80);
assert.equal(frame(snow(1),2,1920,1080).flakes.length,48);
assert.deepEqual(storm.tints,[
  ['rgba(63, 77, 88, 0.056)',0,0,412,915],
  ['rgba(8, 18, 34, 0.340)',0,0,412,915],
]);
assert.equal(frame(rain(0),2).strokes.length,0);
assert.equal(frame({...rain(1),available:false},2).strokes.length,0);
assert.deepEqual(frame(undefined,2,412,915,1990,720),{strokes:[],flakes:[],tints:[]});
console.log('PASS Core rain/snow shapes, caps, and lighting are CSS-identical at DPR 1/1.5/2');

const { fieldLightAndWeather }=await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
const lightAt=h=>fieldLightAndWeather({worldMinute:h*60});
assert(lightAt(8).direction>0 && lightAt(16).direction<0);
assert(Math.abs(lightAt(12).direction)<1e-9);
assert.equal(lightAt(0).daylight,0);
assert(fieldLightAndWeather({worldMinute:480,environment:{available:true,
  calendar:{hourOfDay:16,daylight01:.6}}}).direction<0);
console.log('PASS field shadow direction follows the observed Core calendar');
