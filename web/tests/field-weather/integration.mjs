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

// The Core publishes minuteOfDay as well as the integer civil hour. Shadows and
// the warm wash must advance over a natural hour instead of jumping as a group.
const calendarAt=m=>({available:true,calendar:{minuteOfDay:m,
  hourOfDay:Math.floor(m/60),minuteOfHour:m%60,daylight01:.9}});
const zone=m=>fieldLightAndWeather({worldMinute:480,environment:calendarAt(m)});
const dirs=[658,659,660,661].map(m=>zone(m).direction);
for(let i=1;i<dirs.length;i++)assert(dirs[i]<dirs[i-1]&&dirs[i-1]-dirs[i]<.005,
  'each actual minute, including the hour boundary, moves the shadow smoothly');
assert(Math.abs(zone(719).direction+zone(721).direction)<1e-10);
assert.equal(zone(719).daylight,.9,'render cannot change observed light intensity');
assert.equal(fieldLightAndWeather({environment:{available:true,calendar:{hourOfDay:10,minuteOfHour:59}}}).direction,zone(659).direction);
assert.equal(fieldLightAndWeather({environment:{available:true,calendar:{hourOfDay:10}}}).direction,lightAt(10).direction);
function wash(m){
 let axis;
 paintFieldAtmosphere({createLinearGradient(...p){axis=p;return {addColorStop(){}};},fillRect(){}},
   390,844,{environment:calendarAt(m)});return axis;
}
const axes=[719,720,721].map(wash);
assert(axes[0][0]<axes[0][2]&&axes[2][0]>axes[2][2]);
assert(Math.abs(axes[1][0]-195)<1e-7&&Math.abs(axes[1][2]-195)<1e-7);
assert(Math.max(...[0,2].map(i=>Math.abs(axes[2][i]-axes[0][i])))<2,
  'no full-width direction swap across noon');
console.log('PASS actual Core minute-light, hour-only fallback and continuous noon wash');

// Track a fixed rain mark away from viewport wrapping in two adjacent frames.
for(const level of [.2,.7,1]) for(const dpr of [1,1.5,2]) {
  const a=frame(rain(level),dpr,412,915,55).strokes[1];
  const b=frame(rain(level),dpr,412,915,110).strokes[1];
  const [dx,dy]=[b[2]-a[2],b[3]-a[3]], [sx,sy]=[a[4]-a[2],a[5]-a[3]];
  assert.ok(Math.abs(sx*dy-sy*dx)<1e-6 && sx*dx+sy*dy>0,
    "rain streak crosses its own direction of travel");
  assert.ok(Math.abs(Math.hypot(sx,sy)-Math.hypot(3.2+4*level,9+9*level))<1e-6);
}
