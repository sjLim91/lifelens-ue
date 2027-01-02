import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function fieldObserverF0F1Checks({test,source,chunk,windowOf}) {
  const {createFieldProjection}=source('render/field-projection.ts');
  const {paintFieldWorld,FieldObserverRenderer}=source('render/field-observer-renderer.ts');
  const {FieldWildlifeMotion}=source('render/field-wildlife-motion.ts');
  test('field wildlife follows independent Core tracks with bounded travel and stationary behavior',()=>{
    const motion=new FieldWildlifeMotion();
    const deer={id:'d1',species:'Deer',sex:'Female',gridX:10,gridY:4,ageDays:400,behavior:'Roam'};
    const wolf={...deer,id:'w1',species:'Wolf',behavior:'Rest'};
    assert.equal(motion.frame(deer,0).clip,'idle');
    assert.equal(motion.frame(wolf,0).clip,'rest');
    const target={...deer,gridX:11,behavior:'Flee'};
    assert.equal(motion.frame(target,100).clip,'run');
    const mid=motion.frame(target,180);
    assert(mid.gridX>10 && mid.gridX<11);
    assert.equal(mid.direction,6);
    assert.equal(motion.frame(wolf,180).gridX,10);
    assert.equal(motion.frame({...target,behavior:'Drink'},500).clip,'drink');
    assert.equal(motion.frame({...target,gridX:25},600).gridX,25);
    assert.equal(motion.frame({...target,gridX:25},600).clip,'idle');
    motion.retain([wolf]);
    assert.equal(motion.frame(deer,650).gridX,10);
    assert.equal(motion.frame({...wolf,id:'f1',species:'FreshwaterFish',behavior:'Swim'},700).clip,'idle');
  });
  test('fish uses authored idle unless an observed one-cell cardinal swim is active',()=>{
    const motion=new FieldWildlifeMotion();
    const fish={id:'fish-1',species:'FreshwaterFish',sex:'Female',gridX:10,gridY:4,ageDays:75,behavior:'Swim'};
    assert.equal(motion.frame(fish,0).clip,'idle');
    assert.equal(motion.frame(fish,80).clip,'idle');
    const east={...fish,gridX:11};
    assert.equal(motion.frame(east,100).clip,'swim');
    const midway=motion.frame(east,300);
    assert.equal(midway.gridX,10.5);
    assert.equal(midway.clip,'swim');
    assert.equal(motion.frame(east,500).clip,'idle');
    const diagonal={...east,gridX:12,gridY:5};
    assert.deepEqual([motion.frame(diagonal,600).gridX,motion.frame(diagonal,600).gridY,motion.frame(diagonal,600).clip],[12,5,'idle']);
    const skip={...diagonal,gridX:14};
    assert.equal(motion.frame(skip,700).gridX,14);
    assert.equal(motion.frame(skip,700).clip,'idle');
    const pause={...skip,gridX:15};
    assert.equal(motion.frame(pause,800,true).gridX,15);
    assert.equal(motion.frame(pause,800,true).clip,'idle');
    motion.reset();
    assert.equal(motion.frame(fish,900).clip,'idle');
    const {wildlifeVisualStepContinuous,wildlifeRigClip}=source('render/wildlife-motion.ts');
    assert.equal(wildlifeRigClip('FreshwaterFish','Swim',0,1),'idle');
    assert.equal(wildlifeRigClip('FreshwaterFish','Swim',.005,1),'idle');
    assert.equal(wildlifeRigClip('FreshwaterFish','Swim',Infinity,1),'idle');
    assert.equal(wildlifeRigClip('FreshwaterFish','Swim',1,1),'swim');
    assert.equal(wildlifeVisualStepContinuous(2,2,2,'FreshwaterFish'),false);
    assert.equal(wildlifeVisualStepContinuous(-2,0,2,'FreshwaterFish'),true);
    assert.equal(wildlifeVisualStepContinuous(4,0,2,'FreshwaterFish'),false);
    assert.equal(wildlifeVisualStepContinuous(2,2,2,'Deer'),true);
  });
  test('field wildlife starts at the new position when a world reuses an animal identity',()=>{
    const motion=new FieldWildlifeMotion();
    const deer={id:'d1',species:'Deer',sex:'Female',gridX:10,gridY:4,ageDays:400,behavior:'Roam'};
    assert.equal(motion.frame(deer,0).gridX,10);
    motion.reset();
    const first=motion.frame({...deer,gridX:11},100);
    assert.equal(first.gridX,11,'the first frame must not interpolate from the previous world');
    assert.equal(first.clip,'idle');
  });
  const {FieldSpriteAtlas,FIELD_SPRITES}=source('render/field-asset-atlas.ts');
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const {WORLD_GRID_CONTRACT}=source('runtime/lifelens-contract.ts');
  const view={width:700,height:450,zoom:1,centerChunkX:0,centerChunkY:0,panX:0,panZ:0};
  const resident={id:'core-resident',name:'현재 주민',alive:true,sex:'Female',
    hasPosition:true,gridX:16,gridY:16};
  const env=(opts={})=>windowOf([chunk(0,0,'None',.5,opts)],0,0,'field-art-seed');
  const options=(terrain,overrides={})=>({
    terrain,residents:[resident],civilization:{available:false},
    centerX:0,centerY:0,zoom:1,selectedResidentId:resident.id,...overrides,
  });
  const fakeCtx=()=>{
    const ops=[];
    const ctx={};
    for(const op of ['clearRect','fillRect','fillText','strokeText','beginPath',
      'moveTo','lineTo','closePath','fill','stroke','arc','ellipse','strokeRect',
      'quadraticCurveTo','drawImage'])ctx[op]=(...args)=>ops.push([op,...args]);
    ctx.strokeText=(...args)=>ops.push(['strokeText',...args,ctx.font,ctx.lineWidth]);
    ctx.measureText=(label)=>{
      const em=Number.parseFloat(ctx.font.slice(5));
      return {actualBoundingBoxLeft:label.length*em/2,
        actualBoundingBoxRight:label.length*em/2,actualBoundingBoxAscent:em*.88,
        actualBoundingBoxDescent:em*.12};
    };
    return {ctx,ops};
  };
  const paint=(terrain,overrides={},camera=view)=>{
    const {ctx,ops}=fakeCtx(),drawn=[];
    const sprites={draw:(_ctx,name,x,y,w,h)=>{
      drawn.push({name,x,y,w,h});return true;
    }};
    const result=paintFieldWorld(ctx,camera,options(terrain,overrides),
      new ResidentContinuity(),sprites);
    return {result,drawn,ops};
  };

  test('F0 field uses aligned grid axes with observed Core height and invertible camera',()=>{
    const p=createFieldProjection({...view,panX:1.5,panZ:-1.2});
    const point=p.project(.23,-.37,.65);
    const inverse=p.inverse(point.x,point.y,.65);
    assert.ok(Math.abs(inverse.x-1.84)<1e-8);
    assert.ok(Math.abs(inverse.z+2.96)<1e-8);
    const a=p.project(0,0,.5),b=p.project(1,0,.5),c=p.project(0,1,.5);
    assert.ok(b.x>a.x&&Math.abs(b.y-a.y)<1e-9,'Core X stays horizontal');
    assert.ok(c.y>a.y&&Math.abs(c.x-a.x)<1e-9,'Core Y stays vertical');
    assert.ok(p.tile>100,'camera remains a tiny map instead of close-up field');
    const elevated=p.project(.1,.2,.8);
    const low=p.project(.1,.2,.2);
    assert.ok(elevated.y<low.y,'Core elevation was flattened');
    assert.ok(createFieldProjection({...view,width:340,height:700}).tile>80,
      'mobile field view is too zoomed out');
  });

  test('F1 original forest, cliffs, grass and bushes respond to observed Core ecology',()=>{
    const rich=env({forestCoverage01:.91,rockCoverage01:.86,
      shrubCoverage01:.9,grassCoverage01:.7});
    const barren=env({forestCoverage01:0,rockCoverage01:0,
      shrubCoverage01:0,grassCoverage01:0});
    const first=paint(rich),second=paint(rich),empty=paint(barren);
    const count=(x,names)=>x.drawn.filter(d=>names.includes(d.name)).length;
    assert.ok(count(first,['pine','cedar','oak'])>=3,'forest cover did not make any readable woodland');
    assert.ok(count(first,['rock'])>=1,'Core rock cover did not draw any grounded rock scenery');
    assert.equal(count(first,['cliff']),0,'flat Core elevation fabricated an impossible cliff');
    assert.ok(count(first,['bush'])>=2);
    assert.equal(count(empty,['pine','cedar','oak','cliff','bush','flowers']),0);
    assert.deepEqual(first.drawn,second.drawn,'art placement must be deterministic from world seed');
    assert.equal(first.result.chunks,1);
    assert.ok(first.result.tile>100);
  });

  test('F1 close field has flowers only with grass habitat and not a fake resource',()=>{
    const grass=paint(env({grassCoverage01:.9,forestCoverage01:.22}));
    const bare=paint(env({grassCoverage01:.0,forestCoverage01:.22}));
    assert.ok(grass.drawn.some(x=>x.name==='flowers'));
    assert.ok(!bare.drawn.some(x=>x.name==='flowers'));
    assert.ok(grass.result.markers.every(m=>m.kind!=='resource'),
      'decorative flowers became invented harvestable nodes');
  });

  test('F0 actual Core resident, facility and settlement are drawn/selectable at their grid point',()=>{
    const trace={id:'facility:real',kind:'Facility',gridX:6,gridY:6,
      sourceResidentId:resident.id,facilityKind:'FirePit',
      state:'Operational',progress01:1,deliveredMaterialUnits:2,
      requiredMaterialUnits:2,active:true,lit:true,
      cropPlanted:false,cropGrowth01:0,cropMoisture01:0,
      cropCare01:0,cropHarvestUnits:0};
    const terrain={...env(),humanTraces:{total:1,entries:[trace]}};
    const {ctx}=fakeCtx();
    const canvas={width:700,height:450,
      getContext:kind=>kind==='2d'?ctx:null,
      getBoundingClientRect:()=>({left:10,top:20,width:700,height:450})};
    const renderer=new FieldObserverRenderer(canvas,new ResidentContinuity(),()=>{});
    try {
      renderer.draw(options(terrain,{civilization:{available:true,
        settlements:[{id:'real-settlement',active:true,gridX:23,gridY:23}]}}));
      const p=createFieldProjection(view);
      const residentPoint=p.gridPoint(16,16,.5);
      assert.equal(renderer.pickResident(residentPoint.x+10,residentPoint.y+12),resident.id);
      const fire=p.gridPoint(6,6,.5);
      assert.equal(renderer.pickHumanTrace(fire.x+10,fire.y+20),trace.id);
      const settlement=p.gridPoint(23,23,.5);
      assert.equal(renderer.pickSettlement(settlement.x+10,settlement.y+20),'real-settlement');
      assert.equal(renderer.pickResident(-800,-900),null);
      assert.equal(renderer.pickHumanTrace(-800,-900),null);
      const ground=renderer.groundPointAtClient(residentPoint.x+10,residentPoint.y+20);
      assert.ok(ground && Number.isFinite(ground.x) && Number.isFinite(ground.z));
    } finally {renderer.dispose();}
  });

  test('F0 field selected resident label uses the same Korean name as the observer panel',()=>{
    const named={...resident,name:'Jiho'};
    const suffix={...resident,id:'descendant',name:'Jiho2'};
    for (const [selected,expected] of [[named,'지호'],[suffix,'지호2']]) {
      const {ops,result}=paint(env(),{residents:[selected],selectedResidentId:selected.id});
      assert(ops.some(op=>op[0]==='fillText' && op[1]===expected));
      assert(!ops.some(op=>op[0]==='fillText' && op[1]===selected.name));
      assert(result.markers.some(marker=>marker.kind==='resident' && marker.id===selected.id));
    }
    assert.equal(named.name,'Jiho');
    assert.equal(suffix.name,'Jiho2');
  });

  test('selected resident label keeps its visible size at high pixel ratios',()=>{
    for(const ratio of [1,1.5,2]){
      const {ops,drawn}=paint(env(),{pixelRatio:ratio,worldMinute:1320});
      const label=ops.find(op=>op[0]==='strokeText'&&op[1]===resident.name);
      const fill=ops.find(op=>op[0]==='fillText'&&op[1]===resident.name);
      const body=drawn.find(draw=>draw.name==='citizen_f');
      assert.ok(label&&fill&&body);
      assert.equal(label[2],body.x+body.w*.5);
      assert.deepEqual(label.slice(1,4),fill.slice(1,4));
      assert.deepEqual([Number.parseFloat(label[4].slice(5))/ratio,label[5]/ratio,(body.y-label[3])/ratio],[12,3,7]);
    }
  });

  test('D17 selected ground ring respects the body without hiding the foreground selection arc',()=>{
    const render=(selected)=>{
      const {ctx}=fakeCtx(),events=[];
      let path;
      ctx.ellipse=(...v)=>{path=v;};
      ctx.stroke=()=>{if(ctx.strokeStyle==='#fff2af')events.push(path.slice(5,7));};
      const art={draw:(_ctx,name)=>{if(name==='citizen_f')events.push('body');return true;}};
      paintFieldWorld(ctx,view,options(env(),{selectedResidentId:selected}),new ResidentContinuity(),art);
      return events;
    };
    assert.deepEqual(render(resident.id),[[Math.PI,Math.PI*2],'body',[0,Math.PI]]);
    assert.deepEqual(render('absent'),['body']);
  });

  test('D17 selected ground ring and resident touch geometry stay fixed in CSS space',()=>{
    for(const zoom of [.6,1,3.6]){
      let reference;
      for(const ratio of [1,1.5,2]){
        const camera={...view,width:390*ratio,height:844*ratio,zoom};
        const {ctx}=fakeCtx();
        let ellipse,ring;
        ctx.ellipse=(...values)=>{ellipse=values;};
        ctx.stroke=()=>{if(ctx.strokeStyle==='#fff2af')ring=[...ellipse.slice(0,4),ctx.lineWidth];};
        const {markers}=paintFieldWorld(ctx,camera,options(env(),{pixelRatio:ratio,zoom}),
          new ResidentContinuity(),{draw:()=>true});
        const marker=markers.find(m=>m.kind==='resident'&&m.id===resident.id);
        assert.ok(ring&&marker);
        const picker=Object.assign(Object.create(FieldObserverRenderer.prototype),{
          canvas:{...camera,getBoundingClientRect:()=>({width:390,height:844,left:13,top:17})},
          last:{markers},
        });
        const css=[...ring,marker.x,marker.y,marker.radius,marker.bodyHeight].map(x=>x/ratio);
        reference??=css;
        for(let i=0;i<css.length;i++)assert.ok(Math.abs(css[i]-reference[i])<1e-7,
          'selection geometry in CSS pixels must stay equal at '+ratio+'x (component '+i+')');
        const [, , , , ,mx,my,r,h]=reference;
        for(const [dx,dy,expected] of [[r-.1,0,resident.id],[r+.1,0,null],
          [0,-h-r+.1,resident.id],[0,-h-r-.1,null],[0,r-.1,resident.id],[0,r+.1,null]])
          assert.equal(picker.pickResident(13+mx+dx,17+my+dy),expected);
      }
    }
  });

  test('D17 visible facility and settlement retain ordinary CSS hit regions at high density',()=>{
    const trace={id:'facility:real',kind:'Facility',facilityKind:'FirePit',state:'Operational',
      gridX:12,gridY:12,active:true,lit:true,progress01:1,deliveredMaterialUnits:2,requiredMaterialUnits:2};
    const terrain={...env(),humanTraces:{total:1,entries:[trace]}};
    const site={id:'settlement:real',active:true,gridX:23,gridY:23};
    for(const zoom of [.6,1,3.6]){
      let reference;
      for(const ratio of [1,1.5,2]){
        const camera={...view,width:390*ratio,height:844*ratio,zoom};
        const {result:{markers}}=paint(terrain,{zoom,pixelRatio:ratio,
          civilization:{available:true,settlements:[site]}},camera);
        const picker=Object.assign(Object.create(FieldObserverRenderer.prototype),{
          canvas:{...camera,getBoundingClientRect:()=>({width:390,height:844,left:0,top:0})},
          last:{markers},
        });
        const select=[['trace',trace.id,'pickHumanTrace'],['settlement',site.id,'pickSettlement']];
        const current=select.map(([kind,id])=>{
          const m=markers.find(m=>m.kind===kind&&m.id===id);
          assert.ok(m);return [m.x/ratio,m.y/ratio,m.radius/ratio];
        });
        reference??=current;
        select.forEach(([,id,method],i)=>{
          const [x,y,r]=reference[i];
          current[i].forEach((v,k)=>assert.ok(Math.abs(v-reference[i][k])<1e-7,'CSS target '+id+' / '+ratio));
          assert.equal(picker[method](x+r-.1,y),id);
          assert.equal(picker[method](x+r+.1,y),null);
        });
      }
    }
  });

  test('G04 visible selected resident name stays inside panned canvas without moving selection',()=>{
    const {createFieldProjection}=source('render/field-projection.ts');
    const selected={...resident,name:'Seoyun'};
    for(const ratio of [1,2]){
      const camera={...view,width:390*ratio,height:784*ratio,zoom:3.6};
      const projection=createFieldProjection(camera);
      const point=projection.gridPoint(selected.gridX,selected.gridY,.5);
      const units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      const sample=(x,y,id=selected.id)=>{
        const destination={...camera,panX:(point.x-x)*units/projection.tile,
          panZ:(point.y-y)*units/(projection.tile*projection.depth)};
        const {ops,result,drawn}=paint(env(),{residents:[selected],selectedResidentId:id,pixelRatio:ratio},destination);
        const body=drawn.find(o=>o.name==='citizen_f');
        const marker=result.markers.find(o=>o.id===selected.id);
        assert.ok(body&&marker);
        assert.ok(Math.abs(marker.x-x)<1e-8);
        assert.ok(Math.abs(marker.y-(y-6*ratio))<1e-8);
        return {label:ops.find(o=>o[0]==='strokeText'&&o[1]==='서윤'),body};
      };
      for(const x of [8*ratio,camera.width-8*ratio]){
        const {label,body}=sample(x,camera.height*.63);
        const extent=(12+1.5)*ratio; // mock Korean ink width plus outline
        assert.ok(label[2]-extent>=0 && label[2]+extent<=camera.width);
        assert.ok(Math.abs(label[3]-(body.y-7*ratio))<1e-8);
      }
      const top=sample(camera.width*.5,23*ratio);
      assert.ok(top.label[3]-top.body.y-top.body.h>=0,'label falls below the visible ground anchor');
      assert.ok(top.label[3]+3*ratio<camera.height);
      const center=sample(camera.width*.5,camera.height*.5);
      assert.ok(Math.abs(center.label[2]-camera.width*.5)<1e-8);
      assert.ok(Math.abs(center.label[3]-(center.body.y-7*ratio))<1e-8);
      const outside=sample(-12*ratio,camera.height*.63);
      assert.ok(outside.label[2]<0,'offscreen resident does not acquire an edge badge');
      assert.equal(sample(camera.width*.5,camera.height*.5,'missing').label,undefined);
    }
  });

  test('D06 an active observed DugPit has quiet ground art without becoming a pick target',()=>{
    const site={id:'1',kind:'DugPit',gridX:8,gridY:10,active:true};
    const terrain=env({forestCoverage01:0});
    const run=(objects,camera={})=>{
      const {ctx,ops}=fakeCtx();
      ctx.save=()=>{};ctx.restore=()=>{};
      ctx.stroke=()=>ops.push(['groundStroke',ctx.strokeStyle]);
      const art={draw:()=>true};
      const result=paintFieldWorld(ctx,{...view,...camera},options(terrain,{worldObjects:objects}),
        new ResidentContinuity(),art);
      return {marks:ops.filter(x=>x[0]==='groundStroke'&&x[1]==='rgba(86,65,45,.58)'),markers:result.markers};
    };
    const baseline=run({available:true,sanitationSites:[]});
    const offscreen=Array.from({length:128},(_,i)=>({...site,id:String(100+i),gridX:96+i}));
    const active=run({available:true,sanitationSites:[...offscreen,site]});
    assert.equal(active.marks.length,1);
    assert.deepEqual(active.markers,baseline.markers);
    assert.equal(baseline.marks.length,0);
    for(const invalid of [{...site,active:false},{...site,kind:'DesignatedArea'},
      {...site,gridX:NaN},{...site,gridX:96}]){
      const control=run({available:true,sanitationSites:[invalid]});
      assert.equal(control.marks.length,0);
      assert.deepEqual(control.markers,baseline.markers);
    }
    assert.equal(run({available:false,sanitationSites:[site]}).marks.length,0);
    assert.equal(run({available:true,sanitationSites:[site]},{panX:1000}).marks.length,0);
  });

  test('F1 wildlife is shown only for actual observed Core animals, never generated monsters',()=>{
    const t=env({forestCoverage01:.45});
    t.wildlife={available:true,geographicallyConditioned:true,regionalWeatherApplied:true,
      animals:[{id:'real-deer',species:'Deer',sex:'Male',gridX:8,gridY:8,ageDays:12}]};
    const actual=paint(t);
    assert.equal(actual.drawn.filter(d=>d.name==='deer').length,1);
    assert.equal(actual.result.markers.filter(m=>m.kind==='animal').length,1);
    const empty=paint(env({forestCoverage01:.45}));
    assert.ok(!empty.drawn.some(x=>x.name==='deer'));
    assert.equal(empty.result.markers.filter(m=>m.kind==='animal').length,0);
  });

  test('G07 pause settles wildlife travel at the newest observed ground anchor',()=>{
    // Exact natural seed 77 hare endpoints, m2399→2400. Flat fixture
    // terrain isolates the marker invariant from elevation.
    const hare={id:'25:32:1704075738371588097',species:'Hare',sex:'Female',
      ageDays:41,behavior:'Flee',gridX:823,gridY:1036};
    const moved={...hare,gridX:821,gridY:1035};
    const rest={...hare,id:'rest-control',behavior:'Rest',gridX:815,gridY:1032};
    const scene=windowOf([chunk(25,32,'None',.5)],25,32,'77');
    const vp={...view,centerChunkX:25,centerChunkY:32};
    const history=new FieldWildlifeMotion(),ctx=fakeCtx().ctx;
    const art={draw:()=>true,drawWildlife:()=>true};
    const frame=(animal,time,paused,motion=history)=>{
      const terrain={...scene,wildlife:{available:true,animals:[animal,rest]}};
      const marks=paintFieldWorld(ctx,vp,options(terrain,{centerX:25,centerY:32,
        residents:[],paused}),new ResidentContinuity(),art,undefined,time,undefined,motion).markers;
      return [marks.find(x=>x.id===hare.id),marks.find(x=>x.id===rest.id)];
    };
    const [old,stationary]=frame(hare,0,false);
    assert(old&&stationary);
    assert.deepEqual(frame(moved,100,false)[0],old);
    const [cruise,stationaryCruise]=frame(moved,160,false);
    const [actual,stationaryActual]=frame(moved,0,true,new FieldWildlifeMotion());
    assert(actual);
    assert.notDeepEqual(cruise,old);assert.notDeepEqual(cruise,actual);
    assert.deepEqual(stationaryCruise,stationary);
    assert.deepEqual(frame(moved,160,true),[actual,stationaryActual]);
    assert.deepEqual(frame(moved,200,true),[actual,stationaryActual]);
    assert.deepEqual(frame(moved,220,false),[actual,stationaryActual]);
    assert.deepEqual(stationaryActual,stationary);
  });

  test('F1 original transparent SVG field assets exist and are independent of external services',()=>{
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../public/field');
    const authored=['pine','cedar','oak','bush','cliff','rock','flowers',
      'citizen_f','citizen_m','deer','hare','hut','fire',
      'workbench','store','sleeping','furnace','furnace-off','farm','site','flag'];
    assert.deepEqual([...FIELD_SPRITES].sort(),authored.sort());
    for(const name of FIELD_SPRITES) {
      const content=readFileSync(resolve(root,name+'.svg'),'utf8');
      assert.ok(content.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'),name);
      assert.ok(content.includes('</svg>'),name);
      assert.ok(content.length>650,'incomplete authored image '+name);
      assert.ok(!/https?:\/\//.test(content.replace('http://www.w3.org/2000/svg','')),
        'asset refers to remote paid dependency '+name);
    }
  });

  test('D14 storage uses original neutral art with the existing crop, pivot and a truthful local fallback',()=>{
    const loaded=[];
    const NativeImage=globalThis.Image, nativeDoc=globalThis.document;
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../public/field');
    const render=(atlas)=>{const {ctx,ops}=fakeCtx();assert.equal(atlas.draw(ctx,'store',11,23,153,129),true);return ops[0];};
    globalThis.Image=class {complete=true;naturalWidth=512;set src(value){this.url=value;loaded.push(this);}get src(){return this.url;}};
    globalThis.document={baseURI:'https://example.test/lifelens-ue/'};
    try {
      const atlas=new FieldSpriteAtlas(()=>{});atlas.warm();
      const image=loaded.find(x=>x.src.endsWith('/storage-shell-authored.webp'));
      assert.ok(image);
      assert.deepEqual(render(atlas),['drawImage',image,119,208,261,219,11,23,153,129]);
      assert.ok(loaded.some(x=>x.src.endsWith('/pine.webp')));
      assert.ok(!loaded.some(x=>/\/store\.(webp|svg)$/.test(x.src)));
      image.onerror();
      assert.ok(image.src.endsWith('/storage-shell-authored.svg'));
      assert.deepEqual(render(atlas),['drawImage',image,11,23,153,129]);
      assert.equal(image.onerror,null);
      const webp=readFileSync(resolve(root,'storage-shell-authored.webp'));
      const original=readFileSync(resolve(root,'storage-shell-authored.svg'),'utf8');
      assert.equal(webp.toString('ascii',8,12),'WEBP');
      assert.match(original,/Timber posts, empty raised plank floor/);
      atlas.dispose();
    } finally {
      if(NativeImage===undefined)delete globalThis.Image;else globalThis.Image=NativeImage;
      if(nativeDoc===undefined)delete globalThis.document;else globalThis.document=nativeDoc;
    }
  });

  test('F0 field atlas does not allocate GPU contexts, retries or images per resident',()=>{
    const atlas=new FieldSpriteAtlas(()=>{});
    const ctx=fakeCtx().ctx;
    assert.equal(atlas.draw(ctx,'pine',0,0,44,90),false);
    assert.equal(atlas.draw(ctx,'pine',0,0,44,90),false);
    atlas.dispose();
    assert.equal(atlas.draw(ctx,'pine',0,0,44,90),false);
  });
}
