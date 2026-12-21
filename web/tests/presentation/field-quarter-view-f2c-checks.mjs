import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function fieldQuarterViewF2cChecks({test,source,chunk,windowOf}){
  const {createFieldProjection}=source('render/field-projection.ts');
  const {fieldLightAndWeather,paintFieldAtmosphere}
    =source('render/field-weather-presentation.ts');
  const {paintFieldWorld}=source('render/field-observer-renderer.ts');
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const {FieldFrameLoop}=source('render/field-frame-loop.ts');
  test('D07 frame cadence is display-independent with one queued callback and no burst after a stall',()=>{
    for(const rate of [30,60,90,120,144]){
      const queue=new Map();let id=0,draws=0,enabled=true;
      const host={
        requestAnimationFrame(fn){queue.set(++id,fn);return id;},
        cancelAnimationFrame(n){queue.delete(n);},
      };
      const loop=new FieldFrameLoop(()=>enabled,()=>{draws++;loop.wake();},host);
      const step=now=>{
        assert.equal(queue.size,1);
        const fn=[...queue.values()][0];queue.clear();fn(now);
      };
      loop.wake();loop.wake();
      for(let tick=0;tick<rate*3;tick++)step(10+tick*1000/rate);
      assert.equal(draws,90);
      step(9000);step(9001);assert.equal(draws,91);
      enabled=false;step(9100);loop.wake();
      assert.equal(queue.size,0);assert.equal(draws,91);
      enabled=true;loop.wake();step(9800);assert.equal(draws,92);
      const late=[...queue.values()][0];
      loop.dispose();late(9900);loop.wake();
      assert.equal(queue.size,0);assert.equal(draws,92);
    }
  });

  test('F2d reference field avoids giant diamond tiles and preserves invertible Core height',()=>{
    for(const view of [
      {width:360,height:780,zoom:1,centerChunkX:0,centerChunkY:0,panX:2,panZ:-3},
      {width:900,height:540,zoom:1.7,centerChunkX:-2,centerChunkY:4,panX:0,panZ:0},
    ]){
      const p=createFieldProjection(view),o=p.project(0,0,.5);
      const east=p.project(1,0,.5),south=p.project(0,1,.5);
      assert.ok(east.x>o.x&&Math.abs(east.y-o.y)<1e-7);
      assert.ok(south.y>o.y&&Math.abs(south.x-o.x)<1e-7);
      for(const [x,y,h] of [[-.8,.5,.1],[.25,-.4,.89],[0,0,.5]]){
        const screen=p.project(x,y,h),back=p.inverse(screen.x,screen.y,h);
        assert.ok(Math.abs(back.x-x*8)<1e-7);
        assert.ok(Math.abs(back.z-y*8)<1e-7);
      }
      assert.ok(p.project(.2,-.1,.8).y<p.project(.2,-.1,.2).y);
    }
  });

  test('G02 static field lookup follows the chunk array, not dynamic observations or an equal-sized window',()=>{
    const {fieldStaticTerrain}=source('render/field-static-terrain.ts');
    const coarse=(x,y,elevation01)=>({x,y,elevation01});
    const a=Object.freeze([coarse(1,0,.4),coarse(0,0,.2),coarse(0,1,NaN)]);
    const first=fieldStaticTerrain({chunks:a});
    const refresh=fieldStaticTerrain({chunks:a,wildlife:{},humanTraces:{total:0,entries:[]}});
    assert.equal(first,refresh);
    assert.deepEqual([...first.byId],['0:0','1:0']);
    assert.equal(first.byChunk.get('0:0'),a[1]);
    assert.equal(a[0].x,1);
    assert.ok(Math.abs(first.coreSample(0,0,0,0)-.2)<1e-9);
    const b=a.map((c)=>({...c,elevation01:Number.isNaN(c.elevation01)?NaN:.8}));
    const streamed=fieldStaticTerrain({chunks:b});
    assert.notEqual(streamed,first);
    assert.ok(Math.abs(streamed.coreSample(0,0,0,0)-.8)<1e-9);
    assert.ok(Math.abs(first.coreSample(0,0,0,0)-.2)<1e-9);
  });

  test('G02 offscreen decorative chunks keep every potentially visible silhouette',()=>{
    const {fieldSceneryMayReach}=source('render/field-scenery-visibility.ts');
    const {fieldArtworkWidth}=source('render/field-asset-atlas.ts');
    for(const [name,mature] of [['cedar',4.6],['pine',3.6],['oak',3.2]]){
      const h=mature*.57/.48;
      assert.ok(Math.max(h,fieldArtworkWidth(name,h))<6);
    }
    const shape=Array(289).fill(.4);
    shape[17]=1.12;shape[120]=-.15;
    const bad=[...shape];bad[3]=Number.NaN;
    for(const zoom of [.6,1.05,2.35,3.6]){
      const view={width:555,height:696,zoom,centerChunkX:0,centerChunkY:0,panX:3.26,panZ:-2.2};
      const {project}=createFieldProjection(view),r=150;
      assert.ok(fieldSceneryMayReach(0,0,shape,view.width,view.height,r,project));
      assert.equal(fieldSceneryMayReach(30,25,shape,view.width,view.height,r,project),false);
      assert.ok(fieldSceneryMayReach(30,25,undefined,view.width,view.height,r,project));
      assert.ok(fieldSceneryMayReach(30,25,bad,view.width,view.height,r,project));
      for(let cy=-6;cy<=6;cy++)for(let cx=-6;cx<=6;cx++){
        if(fieldSceneryMayReach(cx,cy,shape,view.width,view.height,r,project))continue;
        for(const dx of [-.5,0,.5])for(const dy of [-.5,0,.5])for(const h of [-.15,.4,1.12]){
          const q=project(cx+dx,cy+dy,h);
          assert.equal(q.x+r>=0&&q.x-r<=view.width&&q.y+r>=0&&q.y-r<=view.height,false);
        }
      }
    }
  });

  test('F2c actual rain/night Core signals produce visual cues, day and unknown weather do not',()=>{
    const ctx={ops:[]};
    for(const name of ['fillRect','beginPath','moveTo','lineTo','stroke','fill','ellipse']){
      ctx[name]=(...args)=>ctx.ops.push([name,...args]);
    }
    const evening={worldMinute:21*60+11,environment:{
      available:true,precipitationType:'Rain',summary:'Rain',
      precipitationIntensity01:.75,cloudCover01:.8,
      calendar:{hourOfDay:21,daylight01:0},
    }};
    assert.ok(fieldLightAndWeather(evening).nightOpacity>.28);
    paintFieldAtmosphere(ctx,350,700,evening,6000);
    assert.ok(ctx.ops.some(x=>x[0]==='fillRect'),'night did not darken the field');
    assert.ok(ctx.ops.some(x=>x[0]==='lineTo'),'Core rain produced no weather strokes');
    const count=ctx.ops.length;
    ctx.ops=[];
    paintFieldAtmosphere(ctx,350,700,evening,6000);
    assert.equal(ctx.ops.length,count,'weather effects must be repeatable for given frame');
    ctx.ops=[];
    paintFieldAtmosphere(ctx,350,700,{
      worldMinute:12*60,environment:{available:true,precipitationType:'None',
        precipitationIntensity01:0,cloudCover01:0,calendar:{daylight01:1}},
    },6000);
    assert.equal(ctx.ops.length,0,'clear noon gained fake rain or night');
    ctx.ops=[];
    paintFieldAtmosphere(ctx,350,700,{worldMinute:12*60,environment:null},6000);
    assert.equal(ctx.ops.length,0,'unknown weather gained fake precipitation');
    ctx.ops=[];
    paintFieldAtmosphere(ctx,350,700,{worldMinute:12*60,environment:{
      available:true,precipitationType:'Snow',precipitationIntensity01:.8,
      calendar:{daylight01:1},
    }},6000);
    assert.ok(ctx.ops.some(x=>x[0]==='ellipse'),'Core snowfall was invisible');

    // Seed 17 v4 minute 30600: cold storm and its adjacent warm rain.
    for(const [environment,expectSnow,expectRain] of [
      [{precipitationType:'Snow',summary:'Storm',precipitationIntensity01:.688235},true,false],
      [{precipitationType:'Rain',summary:'Rain',precipitationIntensity01:.622565},false,true],
      [{summary:'Storm',precipitationIntensity01:.7},false,true],
      [{precipitationType:'None',summary:'Storm',precipitationIntensity01:.7},false,false],
    ]){
      ctx.ops=[];
      paintFieldAtmosphere(ctx,350,700,{worldMinute:30600,
        environment:{available:true,...environment}},6000);
      assert.equal(ctx.ops.some(x=>x[0]==='ellipse'),expectSnow);
      assert.equal(ctx.ops.some(x=>x[0]==='lineTo'),expectRain);
    }
  });

  test('F2c the hare is materially smaller than a resident and deer in one real Core window',()=>{
    const r={id:'live-resident',name:'주민',sex:'Female',alive:true,
      hasPosition:true,gridX:16,gridY:16};
    const t=windowOf([chunk(0,0,'None',.5)],0,0,'scale-check');
    t.wildlife={available:true,geographicallyConditioned:true,
      regionalWeatherApplied:true,animals:[
        {id:'hare',species:'Hare',sex:'Male',ageDays:80,gridX:6,gridY:8},
        {id:'deer',species:'Deer',sex:'Female',ageDays:800,gridX:26,gridY:23},
      ]};
    const ops=[],ctx={globalAlpha:1};
    for(const name of ['clearRect','fillRect','fillText','strokeText','beginPath',
      'moveTo','lineTo','closePath','fill','stroke','ellipse',
      'quadraticCurveTo']){
      ctx[name]=(...args)=>ops.push({name,args});
    }
    const pictures=[];
    const painter={draw:(_ctx,name,x,y,w,h)=>{
      pictures.push({name,x,y,w,h});return true;
    }};
    const opts={terrain:t,residents:[r],civilization:{available:false},
      centerX:0,centerY:0,zoom:1,worldMinute:720,environment:null};
    const before=JSON.stringify(opts);
    const result=paintFieldWorld(ctx,{
      width:360,height:740,zoom:1,centerChunkX:0,centerChunkY:0,
    },opts,new ResidentContinuity(),painter);
    const byName=(name)=>pictures.find(x=>x.name===name);
    assert.ok(byName('hare')&&byName('deer')&&byName('citizen_f'));
    assert.ok(byName('hare').w < byName('citizen_f').w*.45,
      'hare remained human-sized');
    assert.ok(byName('deer').w > byName('hare').w*1.7);
    assert.equal(result.markers.filter(m=>m.kind==='animal').length,2);
    assert.equal(JSON.stringify(opts),before,'presentation changed the Core snapshot');
  });

  test('F2c field mobile HUD uses compact chrome without hiding observer actions',()=>{
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
    const css=readFileSync(resolve(root,'src/ui/observer-shell.css'),'utf8');
    const engine=readFileSync(resolve(root,'src/observer-engine.ts'),'utf8');
    assert.match(css,/field-observer-world \.world-overview-card/);
    assert.match(css,/field-observer-world \.mobile-navigation button/);
    assert.match(engine,/worldMinute: selected.world.minute/);
    assert.match(engine,/environment: selected.environment/);
  });
}
