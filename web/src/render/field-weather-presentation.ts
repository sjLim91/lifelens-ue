import type { DynamicEnvironment } from '../runtime/core-types';

export interface FieldAtmosphere {
  environment?: DynamicEnvironment | null;
  worldMinute?: number;
}
const clamp01=(n:unknown,fallback=0):number=>
  typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(1,n)):fallback;

/**
 * All light and precipitation cues are derived from the observed Core clock
 * and weather, never wall-clock "game time" or generated weather events.
 */
export function fieldLightAndWeather(state:FieldAtmosphere) {
  const env=state.environment?.available ? state.environment : null;
  const minute=Number.isFinite(state.worldMinute)?Number(state.worldMinute):
    Number(env?.simulationMinute??720);
  const minuteOfDay=((minute%1440)+1440)%1440;
  const {minuteOfDay:observedMinute,hourOfDay:hour,minuteOfHour:part}=env?.calendar??{};
  // Older observations may have only an hour. Never mix the current wall
  // clock into a cached or paused Core observation.
  const clockHour=typeof observedMinute==='number'&&Number.isInteger(observedMinute)
    &&observedMinute>=0&&observedMinute<1440 ? observedMinute/60 :
    typeof hour==='number'&&Number.isFinite(hour) ? hour+
      (Number.isInteger(hour)&&typeof part==='number'&&Number.isInteger(part)
        &&part>=0&&part<60 ? part/60 : 0) : minuteOfDay/60;
  const derivedDaylight=Math.max(0,Math.sin((clockHour-6)*Math.PI/12));
  const daylight=clamp01(env?.calendar?.daylight01,derivedDaylight);
  const nightOpacity=Math.max(0,Math.min(.34,(1-daylight)*.34));
  const summary=env?.summary;
  // Storm is a summary, not a precipitation phase. Older runtimes omit the phase.
  const precip=env?.precipitationType??
    (summary==='Snow'?'Snow':summary==='Rain'||summary==='Storm'?'Rain':'None');
  const raining=precip==='Rain';
  const snowing=precip==='Snow';
  const intensity=clamp01(env?.precipitationIntensity01,
    (raining||snowing) ? .4 : 0);
  const cloud=clamp01(env?.cloudCover01);
  const direction=Math.cos((clockHour-6)*Math.PI/12);
  return {daylight,nightOpacity,raining,snowing,intensity,cloud,direction};
}

/**
 * Lightweight Canvas-only screen-space atmosphere. Repeated marks are a
 * visual weather layer; their count does not represent physical raindrops.
 * Missing Core weather produces no precipitation.
 */
export function paintFieldAtmosphere(
  ctx:CanvasRenderingContext2D,width:number,height:number,
  state:FieldAtmosphere,nowMs=0,pixelRatio=1,
):void {
  const v=fieldLightAndWeather(state);
  // Warm low-angle light fades under cloud cover and at night.
  if(v.daylight>0&&typeof ctx.createLinearGradient==='function'){
    const clear=v.daylight*(1-v.cloud);
    const warmth=clear*(.045+.25*(1-v.daylight));
    // Rotate the existing wash through noon rather than flipping both of
    // its endpoints across the whole viewport in one frame.
    const offset=width*.5*v.direction;
    const wash=ctx.createLinearGradient(width*.5-offset,0,width*.5+offset,height);
    wash.addColorStop(0,`rgba(255,212,127,${warmth})`);
    wash.addColorStop(.55,`rgba(249,212,128,${warmth*.24})`);
    wash.addColorStop(1,`rgba(45,90,98,${clear*.06})`);
    ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);
  }
  if(v.cloud>.5 && v.nightOpacity<.4){
    ctx.fillStyle=`rgba(63, 77, 88, ${((v.cloud-.5)*.16).toFixed(3)})`;
    ctx.fillRect(0,0,width,height);
  }
  if(v.nightOpacity>0){
    ctx.fillStyle=`rgba(8, 18, 34, ${v.nightOpacity.toFixed(3)})`;
    ctx.fillRect(0,0,width,height);
  }
  if((!v.raining&&!v.snowing)||v.intensity<=0||width<=0||height<=0)return;
  // Geometry and population are specified in CSS pixels. Convert to the
  // backing surface only at draw time so mobile DPR does not change weather.
  const ratio=Number.isFinite(pixelRatio)&&pixelRatio>0?pixelRatio:1;
  const cssWidth=width/ratio,cssHeight=height/ratio;
  if(v.raining){
    const count=Math.min(80,Math.max(8,Math.floor(cssWidth*cssHeight/11000*v.intensity)));
    ctx.lineWidth=1.1*ratio;
    ctx.strokeStyle='rgba(189, 220, 236, .43)';
    const frame=Math.floor(nowMs/55);
    const travelX=2.7,travelY=13;
    // The streak and its next screen-space position must lie on the same path.
    // Retain the existing intensity-dependent visible length; no wind bearing is inferred.
    const scale=Math.hypot(3.2+v.intensity*4,9+v.intensity*9)/Math.hypot(travelX,travelY);
    for(let i=0;i<count;i++){
      const x=((i*137.63+frame*travelX)%Math.max(1,cssWidth)+cssWidth)%cssWidth*ratio;
      const y=((i*91.47+frame*travelY)%Math.max(1,cssHeight)+cssHeight)%cssHeight*ratio;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+travelX*scale*ratio,y+travelY*scale*ratio);ctx.stroke();
    }
  }else{
    const count=Math.min(48,Math.max(5,Math.floor(cssWidth*cssHeight/15000*v.intensity)));
    const frame=Math.floor(nowMs/150);
    ctx.fillStyle='rgba(244, 251, 253, .72)';
    for(let i=0;i<count;i++){
      const x=((i*131.7+frame*.65)%Math.max(1,cssWidth)+cssWidth)%cssWidth*ratio;
      const y=((i*97.3+frame*2.3)%Math.max(1,cssHeight)+cssHeight)%cssHeight*ratio;
      ctx.beginPath();ctx.ellipse(x,y,1.6*ratio,1.6*ratio,0,0,Math.PI*2);ctx.fill();
    }
  }
}
