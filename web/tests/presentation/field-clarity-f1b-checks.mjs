import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function fieldClarityF1bChecks({test,source,chunk,windowOf}) {
  const {fieldFacilityArt,fieldCoreClearances,fieldDecorativePositionClear,
    fieldCanopyCoversResident,fieldStackedCanopyOpacity,fieldSpriteVisualOcclusion,fieldVisualUnit}=source('render/field-scene-clarity.ts');
  const {paintFieldWorld,FieldObserverRenderer}=source('render/field-observer-renderer.ts');
  const {FIELD_SPRITES}=source('render/field-asset-atlas.ts');

  test('G04/G08 SVG physical facility fallback keeps its actual visible contact without changing normal art',()=>{
    const {FieldSpriteAtlas}=source('render/field-asset-atlas.ts');
    const previousDocument=globalThis.document,previousImage=globalThis.Image;
    delete globalThis.Image;
    let reads=0;
    const pixels=new Uint8ClampedArray(100*80*4);
    for(let y=20;y<76;y++)for(let x=8;x<90;x++)pixels[(y*100+x)*4+3]=255;
    globalThis.document={createElement:()=>({getContext:()=>({
      drawImage(){},getImageData(){reads++;return {data:pixels};},
    })})};
    try{
      const atlas=new FieldSpriteAtlas(()=>{});
      const calls=[],ctx={drawImage:(...args)=>calls.push(args)};
      const physical=['hut','fire','workbench','store','sleeping','furnace','farm','site'];
      for(const name of physical){
        const asset=name==='store'?'storage-shell-authored':name;
        const image={src:'http://local/field/'+asset+'.svg',complete:true,naturalWidth:100,naturalHeight:80};
        atlas.images.set(name,image);
        assert(atlas.draw(ctx,name,20,30,120,100));
        assert(atlas.draw(ctx,name,20,30,120,100));
        const [_bitmap,sx,sy,sw,sh,x,y,w,h]=calls.at(-1);
        assert.deepEqual([sx,sy,sw,sh],[8,20,82,56],name);
        assert.ok(Math.abs(x+w/2-80)<1e-9,name);
        assert.ok(Math.abs(y+h-130)<1e-9,name);
        assert.ok(w>=98.4&&h>=70&&w<=120&&h<=100,name);
        assert.ok(Math.abs(w/h-98.4/70)<1e-9,name);
        atlas.images.set(name,{...image,src:'http://local/field/'+asset+'.webp'});
        assert(atlas.draw(ctx,name,20,30,120,100));
        assert.deepEqual(calls.at(-1).slice(-4),[20,30,120,100],name);
      }
      assert.equal(reads,8,'physical facility bounds measured only upon actual fallback');
      // The authored unlit furnace is already trimmed, and the flag is not a
      // physical facility; these supported paths and the citizen stay unchanged.
      for(const name of ['furnace-off','flag','citizen_m']){
        atlas.images.set(name,{src:'http://local/field/'+name+'.svg',complete:true,naturalWidth:100,naturalHeight:80});
        assert(atlas.draw(ctx,name,20,30,120,100));
        assert.deepEqual(calls.at(-1).slice(1),[20,30,120,100],name);
      }
      assert.equal(reads,8);
      atlas.dispose();
    }finally{
      if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;
      if(previousImage===undefined)delete globalThis.Image;else globalThis.Image=previousImage;
    }
  });
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const physical=['PrimitiveStorage','WorkSurface','SleepingPlace','FirePit',
    'Furnace','CultivatedPlot','Shelter'];
  const expected=['store','workbench','sleeping','fire','furnace','farm','hut'];
  const base={
    kind:'Facility',sourceResidentId:'r1',state:'Operational',progress01:1,
    deliveredMaterialUnits:2,requiredMaterialUnits:2,
    active:true,lit:false,cropPlanted:false,cropGrowth01:0,cropMoisture01:0,
    cropCare01:0,cropHarvestUnits:0,
  };
  const facility=(kind,id='one',x=16,y=16,more={})=>({
    ...base,id:'facility:'+id,facilityKind:kind,gridX:x,gridY:y,...more,
  });
  const resident={
    id:'real-person',name:'실제 주민',sex:'Female',alive:true,hasPosition:true,
    gridX:16,gridY:16,
  };
  const terrain=(traces=[],coverage=0)=>
    ({...windowOf([chunk(0,0,'None',.5,{
      forestCoverage01:coverage,rockCoverage01:coverage,
      shrubCoverage01:coverage,grassCoverage01:coverage,
    })],0,0,'clarity-seed'),humanTraces:{total:traces.length,entries:traces}});
  const makeScene=(window,selectedResidentId=null,civilization={available:false},
    {width=700,height=450,residentCloseup=false,authored=null}={})=>{
    const ops=[],strokeColors=[],buildingDraws=[],ctx={globalAlpha:1};
    for(const name of ['clearRect','fillRect','fillText','strokeText',
      'beginPath','moveTo','lineTo','closePath','fill','stroke','arc',
      'ellipse','strokeRect','quadraticCurveTo']) {
      ctx[name]=(...args)=>{
        if(name==='stroke')strokeColors.push(ctx.strokeStyle);
        return ops.push({name,args,alpha:ctx.globalAlpha});
      };
    }
    const sprites=[];
    const painter={draw:(_ctx,name,x,y,w,h)=>{
      sprites.push({name,x,y,w,h,opacity:ctx.globalAlpha});
      ops.push({name:'sprite',sprite:name,alpha:ctx.globalAlpha});
      return true;
    }};
  const mesh=authored===null?undefined:{useV4Terrain:true,paint:()=>false,
    paintProjectedLayer:(surface,_view,_terrain,draw)=>draw(surface),paintUnderstory(){},paintGlints(){},paintYard(){}};
    if(mesh){
      painter.building=frame=>authored?{...frame,image:{sheet:frame.sheet}}:undefined;
      ctx.drawImage=(image,...rect)=>buildingDraws.push({sheet:image.sheet,src:rect.slice(0,4),dst:rect.slice(4)});
    }
    const result=paintFieldWorld(ctx,{
      width,height,zoom:1,centerChunkX:0,centerChunkY:0,
    },{
      terrain:window,residents:[resident],civilization,centerX:0,centerY:0,zoom:1,
      selectedResidentId,residentCloseup,
    },new ResidentContinuity(),painter,undefined,0,mesh);
    return {ops,sprites,result,strokeColors,buildingDraws};
  };

  test('F1b nearby seeded canopy positions are genuinely dispersed, deterministic and local',()=>{
    const seed='clarity-seed';
    const positions=Array.from({length:5},(_,i)=>({
      x:fieldVisualUnit(seed,0,0,1000+i*4),
      y:fieldVisualUnit(seed,0,0,1001+i*4),
    }));
    assert.ok(positions.every(p=>p.x>=0&&p.x<1&&p.y>=0&&p.y<1));
    const xs=positions.map(p=>p.x),ys=positions.map(p=>p.y);
    assert.ok(Math.max(...xs)-Math.min(...xs)>.48,'canopy clumped on one X point');
    assert.ok(Math.max(...ys)-Math.min(...ys)>.38,'canopy clumped on one Y point');
    assert.deepEqual(positions,Array.from({length:5},(_,i)=>({
      x:fieldVisualUnit(seed,0,0,1000+i*4),
      y:fieldVisualUnit(seed,0,0,1001+i*4),
    })));
    assert.notEqual(fieldVisualUnit(seed,0,0,1000),fieldVisualUnit('other-seed',0,0,1000));
  });

  test('D05 five observed eras select distinct living facilities, and only observed state authorizes fire or crops',()=>{
    const {fieldBuilding}=source('render/field-architecture.ts');
    const pick=(kind,more={},era)=>fieldBuilding(fieldFacilityArt(facility(kind,'x',16,16,more)),era);
    const sheets=new Set();
    for(const era of ['NaturalSurvival','EarlySettlement','AgrarianSettlement','CopperMetallurgy','BronzeTechnology']){
      const cells=['Shelter','PrimitiveStorage','WorkSurface','SleepingPlace'].map(k=>pick(k,{},era));
      assert.equal(new Set(cells.map(c=>c.rect.join(','))).size,4);
      for(const {sheet,rect:[x,y,w,h]} of cells){
        sheets.add(sheet);
        assert(x>=0&&y>=0&&x+w<=768&&y+h<=768);
      }
    }
    assert.equal(sheets.size,5);
    const hut=fieldFacilityArt(facility('Shelter'));
    assert.equal(fieldBuilding(hut,'BronzeTechnology',0).sheet,'early');
    assert.equal(fieldBuilding(hut,'NaturalSurvival',4).sheet,'bronze');
    assert.equal(fieldBuilding(hut,'BronzeTechnology',1).sheet,'settler');
    assert.equal(pick('Shelter',{},'unknown').sheet,'early');
    assert.equal(pick('Shelter',{state:'Planned'}),undefined);
    assert.equal(pick('WorkSurface',{state:'UnderConstruction'}),undefined);
    assert.notDeepEqual(pick('Shelter',{state:'UnderConstruction'}),pick('Shelter',{state:'Ruined'}));
    for(const kind of ['FirePit','Furnace']){
      assert.equal(pick(kind,{lit:true}).emitsLight,true);
      assert(!pick(kind,{lit:true,active:false}).emitsLight);
      assert.deepEqual(pick(kind,{lit:undefined}),pick(kind,{lit:false}));
    }
    assert.equal(pick('CultivatedPlot',{cropPlanted:undefined}),undefined);
    assert.notDeepEqual(pick('CultivatedPlot',{cropPlanted:true,cropGrowth01:.45}),pick('CultivatedPlot'));
  });

  test('G08 actual grade0 bed fiber reinforcement cannot depict a timber beam on stone piers',()=>{
    const actual=facility('SleepingPlace','11',16,16,{
      buildingGrade:0,improvementStep:2,nextComponentMaterial:'Fiber',nextComponentUnits:1,
    });
    const scene=trace=>makeScene(terrain([trace]),null,{available:false},{authored:true});
    const upgrades=s=>s.buildingDraws.filter(d=>d.sheet==='upgrade');
    const original=scene({...actual,improvementStep:0,nextComponentMaterial:undefined,nextComponentUnits:undefined});
    const observed=scene(actual);
    assert.deepEqual(upgrades(observed),[],'bed reinforcement consumed Fiber only, not generic timber supported by stones');
    assert.deepEqual(observed.buildingDraws,original.buildingDraws,'existing base bed size/shape/anchor is unchanged');
    assert.deepEqual(observed.result.markers,original.result.markers);
    const retained=[
      {...actual,buildingGrade:1},
      {...actual,buildingGrade:undefined},
      {...actual,improvementStep:1},
      {...actual,improvementStep:3},
      {...actual,nextComponentMaterial:undefined},
      {...actual,nextComponentUnits:undefined},
      {...actual,nextComponentMaterial:'Wood'},
      {...actual,nextComponentUnits:2},
      {...actual,facilityKind:'Shelter'},
      {...actual,facilityKind:'WorkSurface'},
      {...actual,facilityKind:'PrimitiveStorage'},
    ];
    for(const trace of retained){
      assert.equal(upgrades(scene(trace)).length,1,'other or unknown supported improvement retains old representation');
    }
    assert.deepEqual(upgrades(scene({...actual,active:false})),[]);
    assert.deepEqual(upgrades(scene({...actual,state:'UnderConstruction'})),[]);
    const noArtwork=makeScene(terrain([actual]),null,{available:false},{authored:false});
    assert.deepEqual(noArtwork.buildingDraws,[]);
    assert.equal(noArtwork.sprites.filter(s=>s.name==='sleeping').length,1,'existing safety fallback unchanged');
  });

  test('F1b every operational Core facility kind has truthful different art, only Shelter is hut',()=>{
    assert.deepEqual(physical.map(kind=>fieldFacilityArt(facility(kind,'one',16,16,
      kind==='Furnace'?{lit:true}:{})).sprite),expected);
    assert.equal(fieldFacilityArt(facility('UnknownNewFacility')).groundMark,'Unknown');
    assert.equal(fieldFacilityArt(facility('PrimitiveStorage','planned',16,16,{state:'Planned'})).groundMark,'Planned');
    assert.equal(fieldFacilityArt(facility('Shelter','ruined',16,16,{state:'Ruined'})).groundMark,'Ruined');
    assert.ok(physical.every(kind=>fieldFacilityArt(facility(kind)).clearance>0));
    assert.equal(physical.filter(kind=>fieldFacilityArt(facility(kind)).sprite==='hut').length,1);
  });

  test('D14 only a confirmed active and lit FirePit draws flames; its physical pit remains',()=>{
    const on=facility('FirePit','pit',16,16,{lit:true});
    const off={...on,lit:false};
    const unknown={...on};delete unknown.lit;
    const inactive={...on,active:false};
    const ruined={...off,state:'Ruined'};
    assert.equal(fieldFacilityArt(on).groundMark,undefined);
    for(const it of [off,unknown,inactive]){
      assert.equal(fieldFacilityArt(it).groundMark,'UnlitFirePit');
      const scene=makeScene(terrain([it]));
      assert.ok(!scene.sprites.some(s=>s.name==='fire'));
      assert.deepEqual(scene.result.markers,makeScene(terrain([on])).result.markers);
    }
    assert.equal(fieldFacilityArt(ruined).groundMark,'Ruined');
    assert.ok(makeScene(terrain([on])).sprites.some(s=>s.name==='fire'));
  });

  test('D14 the extinguished Furnace uses separate local art without moving its anchor',()=>{
    const on=facility('Furnace','kiln',16,16,{lit:true});
    const hot=makeScene(terrain([on]));
    const hotImage=hot.sprites.find(sprite=>sprite.name==='furnace');
    assert.ok(hotImage);
    for(const state of [{lit:false},{lit:undefined},{active:false}]){
      const cold=makeScene(terrain([{...on,...state}]));
      assert.ok(!cold.sprites.some(sprite=>sprite.name==='furnace'||sprite.name==='hut'));
      assert.deepEqual(cold.sprites.find(sprite=>sprite.name==='furnace-off'),
        {...hotImage,name:'furnace-off'});
      assert.deepEqual(cold.result.markers,hot.result.markers);
    }
  });

  test('G08 an operational unplanted plot keeps its anchor without drawing the crop atlas',()=>{
    const empty=facility('CultivatedPlot','field');
    const planted={...empty,cropPlanted:true,cropGrowth01:.45};
    assert.equal(fieldFacilityArt(empty).groundMark,'BareCultivatedPlot');
    assert.deepEqual(fieldFacilityArt(planted),{sprite:'farm',size:.34,clearance:.18,cropVisualStage:'developing'});
    const absent={...empty};
    delete absent.cropPlanted;
    for(const trace of [absent,{...empty,cropPlanted:null},{...empty,cropPlanted:'false'},
      {...empty,cropPlanted:true,active:false}]){
      assert.equal(fieldFacilityArt(trace).groundMark,'Unknown');
      assert.equal(makeScene(terrain([trace])).sprites.some(s=>s.name==='farm'),false);
    }
    for(const state of ['Planned','UnderConstruction','Ruined']){
      assert.equal(fieldFacilityArt({...empty,state}).groundMark,state);
    }
    const before=makeScene(terrain([empty])),after=makeScene(terrain([planted]));
    const anchor=scene=>scene.result.markers.filter(m=>m.kind==='trace')
      .map(({id,x,y})=>({id,x,y}));
    assert.deepEqual(anchor(before),anchor(after));
    assert.equal(anchor(before).length,1);
    assert.equal(before.sprites.some(s=>s.name==='farm'),false);
    assert.equal(after.sprites.some(s=>s.name==='farm'),true);
    assert.ok(before.ops.some(op=>op.name==='closePath'),'bare plot needs a painted footprint');
    assert.ok(before.ops.filter(op=>op.name==='fill').length>
      makeScene(terrain([])).ops.filter(op=>op.name==='fill').length);
  });

  test('G06 observed newly sown plot uses the bare atlas cell and the same fallback soil',()=>{
    const empty=facility('CultivatedPlot','seed-bed');
    const seeded={...empty,cropPlanted:true};
    const growing={...seeded,cropGrowth01:.315943};
    const ripe={...seeded,cropGrowth01:1,cropHarvestUnits:7};
    const establishedOnly=[growing,ripe,{...seeded,cropGrowth01:undefined},
      {...seeded,cropHarvestUnits:undefined},{...seeded,cropHarvestUnits:1}];
    const display=(plot,authored)=>makeScene(terrain([plot]),null,{available:false},{authored});
    const bareCell=[406,54,341,252],cropCell=[24,52,337,253];
    const land=scene=>scene.buildingDraws.filter(x=>x.sheet==='land');
    const farm=scene=>scene.sprites.filter(x=>x.name==='farm');
    assert.deepEqual(land(display(seeded,true)).map(x=>x.src),[bareCell],'0/0 sowing must not paint visible leaves');
    assert.deepEqual(land(display(empty,true)).map(x=>x.src),[bareCell]);
    assert.deepEqual(farm(display(seeded,false)),[]);
    assert.deepEqual(display(seeded,false).ops,display(empty,false).ops,'same bare soil when sheet is unavailable');
    for(const trace of establishedOnly){
      assert.deepEqual(land(display(trace,true)).map(x=>x.src),[cropCell]);
      assert.equal(farm(display(trace,false)).length,1);
    }
    assert.equal(fieldFacilityArt({...seeded,active:false}).groundMark,'Unknown');
    assert.equal(fieldFacilityArt({...seeded,state:'Ruined'}).groundMark,'Ruined');
  });

  test('D14 known positive observed crop growth selects only the bounded visual stages',()=>{
    const {fieldBuilding}=source('render/field-architecture.ts');
    const planted=facility('CultivatedPlot','actual-growth',16,16,{cropPlanted:true});
    const original={sheet:'land',rect:[24,52,337,253],height:1.04};
    const staged=[ [.000001,'young'], [.081469,'young'], [.1,'young'], [.100001,'sprout'], [.182401,'sprout'], [.35,'sprout'], [.350001,'developing'], [.471852,'developing'], [.749999,'developing'] ];
    for(const [cropGrowth01,cropVisualStage] of staged){
      const trace={...planted,cropGrowth01};
      const art=fieldFacilityArt(trace);
      assert.equal(art.cropVisualStage,cropVisualStage,String(cropGrowth01));
      assert.deepEqual(fieldBuilding(art),{...original,cropVisualStage});
      assert.deepEqual(fieldCoreClearances(terrain([trace]),[],{available:false},new ResidentContinuity()),fieldCoreClearances(terrain([{...trace,cropGrowth01:1}]),[],{available:false},new ResidentContinuity()));
    }
    for(const cropGrowth01 of [-1,NaN,Infinity,undefined,null,'0.2',.75,1,2]){
      assert.deepEqual(fieldBuilding(fieldFacilityArt({...planted,cropGrowth01})),original);
    }
    for(const cropHarvestUnits of [undefined,null,NaN,Infinity,-1,1,7,'0']){
      assert.deepEqual(fieldBuilding(fieldFacilityArt({...planted,cropGrowth01:.2,cropHarvestUnits})),original);
    }
    const early={...planted,cropGrowth01:.2};
    for(const more of [{cropPlanted:false},{cropPlanted:undefined},{active:false},{active:undefined},{state:'Ruined'},{state:'Planned'},{state:'UnderConstruction'},{facilityKind:'Shelter'}]){
      assert.equal(fieldFacilityArt({...early,...more}).cropVisualStage,undefined);
    }
    assert.deepEqual(fieldBuilding(fieldFacilityArt(planted)),{sheet:'land',rect:[406,54,341,252],height:1.04});
    const display=(trace,authored)=>makeScene(terrain([trace]),null,{available:false},{authored,width:390,height:844});
    const mature={...early,cropGrowth01:1};
    for(const authored of [true,false]){
      const a=display(early,authored),b=display(mature,authored);
      assert.deepEqual(a.result.markers,b.result.markers);
      assert.deepEqual(a.buildingDraws,b.buildingDraws);
      assert.deepEqual(a.sprites,b.sprites);
    }
  });

  test('D14 precomputed native stage imagery is demand-only, bounded and retains original shadow and fallback',()=>{
    const {FieldSpriteAtlas,FIELD_CROP_STAGE_ASSETS}=source('render/field-asset-atlas.ts');
    assert.deepEqual(FIELD_CROP_STAGE_ASSETS,{young:'dwell-land-crop-young.png',sprout:'dwell-land-crop-sprout.png',developing:'dwell-land-crop-developing.png'});
    const beforeDocument=globalThis.document,beforeImage=globalThis.Image;
    const allocations=[];
    class FakeImage {
      constructor(){this.complete=false;this.naturalWidth=0;this.naturalHeight=0;allocations.push(this);}
      set src(url){this.url=url;}
      get src(){return this.url;}
      load(w,h){this.complete=true;this.naturalWidth=w;this.naturalHeight=h;this.onload?.();}
      fail(){this.complete=true;this.onerror?.();}
    }
    globalThis.document={baseURI:'http://local/'};globalThis.Image=FakeImage;
    try{
      let ready=0;const atlas=new FieldSpriteAtlas(()=>ready++);
      const original={sheet:'land',rect:[24,52,337,253],height:1.04};
      const early={...original,cropVisualStage:'young'};
      // Base sheet and one proved stage load concurrently. Base unavailable
      // still uses the existing fallback, even if the stage finishes first.
      assert.equal(atlas.building(early),undefined);
      assert.equal(atlas.building(early),undefined);
      assert.deepEqual(allocations.map(i=>i.src),['http://local/field/dwell-land.webp','http://local/field/dwell-land-crop-young.png']);
      const [image,young]=allocations;young.load(337,253);
      assert.equal(atlas.building(early),undefined);
      image.load(768,768);
      const rendered=atlas.building(early);
      assert.equal(rendered.image,young);assert.deepEqual(rendered.rect,[0,0,337,253]);
      assert.deepEqual(rendered.shadowSource,{image,rect:original.rect});assert.equal(rendered.height,original.height);
      assert.deepEqual(atlas.building(original),{...original,image});
      for(const unsupported of [{...original,cropVisualStage:'invalid'}, {...original,rect:[406,54,341,252],cropVisualStage:'young'}]){
        assert.deepEqual(atlas.building(unsupported),{...unsupported,image});
      }
      assert.equal(allocations.length,2);
      const middle={...original,cropVisualStage:'sprout'};
      assert.deepEqual(atlas.building(middle),{...middle,image});
      assert.deepEqual(atlas.building(middle),{...middle,image});
      const bad=allocations.at(-1);bad.load(336,253); // corrupt/unsupported dimensions
      assert.deepEqual(atlas.building(middle),{...middle,image});assert.equal(atlas.cropStages.get('sprout'),null);
      const late={...original,cropVisualStage:'developing'};
      assert.deepEqual(atlas.building(late),{...late,image});
      const failed=allocations.at(-1);failed.fail();
      assert.deepEqual(atlas.building(late),{...late,image});assert.equal(atlas.cropStages.get('developing'),null);
      assert.equal(allocations.length,4);assert.equal(atlas.cropStages.size,3);assert.equal(ready,2);
      atlas.dispose();assert.equal(atlas.cropStages.size,0);assert.equal(young.onload,null);assert.equal(young.onerror,null);
      const pending=new FieldSpriteAtlas(()=>assert.fail('disposed stage notified'));
      pending.buildings.set('land',image);pending.building(early);const waiting=allocations.at(-1);
      pending.dispose();assert.equal(waiting.onload,null);assert.equal(waiting.onerror,null);waiting.load(337,253);
      assert.equal(pending.cropStages.size,0);
      const invalidBase=new FieldSpriteAtlas(()=>{});invalidBase.buildings.set('land',{complete:true,naturalWidth:0,naturalHeight:0});
      const count=allocations.length;assert.equal(invalidBase.building(early),undefined);assert.equal(allocations.length,count);
      invalidBase.dispose();
    }finally{
      if(beforeDocument===undefined)delete globalThis.document;else globalThis.document=beforeDocument;
      if(beforeImage===undefined)delete globalThis.Image;else globalThis.Image=beforeImage;
    }
  });

  test('G06 newly sown art preserves the existing farm pick width, ground contact and other trace fallback',()=>{
    const width=390,height=844;
    const seeded=facility('CultivatedPlot','pick-seed-bed',16,16,{cropPlanted:true});
    const established={...seeded,cropGrowth01:.315943};
    const view=(trace,authored,residentCloseup)=>makeScene(terrain([trace]),null,{available:false},{width,height,authored,residentCloseup});
    const markerFrom=scene=>scene.result.markers.find(m=>m.id===seeded.id);
    for(const close of [true,false]){
      const original=markerFrom(view(established,true,close));
      const y=Math.round(original.y);
      const pick=(items,x)=>Object.assign(Object.create(FieldObserverRenderer.prototype),{
        canvas:{width,height,getBoundingClientRect:()=>({left:0,top:0,width,height})},
        last:{markers:items},
      }).pickHumanTrace(x,y);
      const inside=original.x+Math.floor(original.radius)-1,outside=original.x+Math.floor(original.radius)+1;
      const other={...original,id:'facility:other',x:outside+60,radius:65};
      assert.equal(pick([original],inside),seeded.id);
      assert.equal(pick([original],outside),null);
      for(const ready of [true,false]){
        const scene=view(seeded,ready,close),marker=markerFrom(scene);
        assert.equal(pick([marker],inside),seeded.id);
        assert.equal(pick([marker],outside),null);
        assert.equal(pick([marker,other],outside),other.id);
        assert.deepEqual(marker,original);
        if(ready){
          const [x,y,w,h]=scene.buildingDraws.find(item=>item.sheet==='land').dst;
          assert.ok(Math.abs(x+w/2-marker.x)<1e-10);
          assert.ok(Math.abs(y+h-marker.y)<1e-10);
        }
      }
    }
  });

  test('G08 linked physical storage draws only its reconciled, already deposited plant food',()=>{
    const {fieldStoredPlantFood}=source('render/field-settlement-illustration.ts');
    const trace=facility('PrimitiveStorage','1',976,-1139),site={id:'1',gridX:976,gridY:-1139,kind:'PrimitiveStorage',state:'Operational',active:true,linkedStorage:'8'};
    const item={item:'RawMaterial',material:'PlantFood',quantity:2},depot={id:'8',gridX:976,gridY:-1139,totalUnits:2,inventory:[item]};
    const check=(f=site,s=depot,time=4160)=>fieldStoredPlantFood(trace,{available:true,minute:4160,facilities:[f],storages:[s]},time);
    assert.equal(check(),2);
    const {paintFieldStoredPlantFood}=source('render/field-settlement-illustration.ts');
    const groups=n=>{const scale=[];const ctx=new Proxy({scale:(x,y)=>scale.push(x)}, {get:(o,k)=>o[k]??(()=>{})});
      paintFieldStoredPlantFood(ctx,20,20,60,n);return scale;};
    assert.equal(groups(2).length,1);assert.ok(groups(2)[0]<groups(3)[0]);
    assert.equal(groups(5).length,2);assert.equal(groups(24).length,4);
    assert.equal(check(site,{...depot,totalUnits:7,inventory:[item,{...item,quantity:3},{...item,material:'Wood',quantity:2}]}),5);
    assert.equal(check(site,{...depot,totalUnits:0,inventory:[]}),0);
    assert.equal(check(site,{...depot,inventory:[{...item,item:'Tool'}]}),0);
    assert.equal(check(site,depot,4161),'stale');assert.deepEqual(groups('stale'),[]);assert.deepEqual(groups(0),[]);
    for(const s of [{...depot,id:'1'},{...depot,gridY:0},{...depot,totalUnits:3},
      {...depot,inventory:[{...item,quantity:-2}]}])assert.equal(check(site,s),undefined);
    for(const f of [{...site,active:false},{...site,state:'UnderConstruction'},{...site,linkedStorage:'0'},
      {...site,id:'2'},{...site,gridX:0}])assert.equal(check(f),undefined);
    assert.equal(check(site,depot,4159),undefined);
  });

  test('G08 material delivery alone does not draw assembled workbench parts',()=>{
    // Natural seed 874213954: facility #2, m1101 / m1711 / m1727.
    // Core delivery can set UnderConstruction even with zero completed work.
    const site=facility('WorkSurface','2',16,16,{
      state:'UnderConstruction',active:false,requiredMaterialUnits:5,
    });
    const render=(progress01,deliveredMaterialUnits)=>makeScene(terrain([
      {...site,progress01,deliveredMaterialUnits},
    ]));
    const early=render(0,1),ready=render(0,5),worked=render(.266915,5);
    const markers=scene=>scene.result.markers.filter(m=>m.kind==='trace')
      .map(({id,x,y})=>({id,x,y}));
    assert.equal(markers(early).length,1);
    assert.deepEqual(markers(early),markers(ready));
    assert.deepEqual(markers(ready),markers(worked));
    const woodParts=scene=>scene.strokeColors.filter(color=>color==='#b3976b');
    for(const scene of [early,ready,render(NaN,5)]){
      assert.ok(scene.ops.some(op=>op.name==='ellipse'),'keep the observed site footprint');
      assert.equal(woodParts(scene).length,0,'no assembled posts without physical work');
      assert.equal(scene.sprites.some(sprite=>sprite.name==='workbench'),false);
    }
    assert.equal(woodParts(worked).length,1,'actual positive work still draws its posts');
  });

  test('only a shelter under construction draws the house frame',()=>{
    const planned=facility('Shelter','planned',16,16,{state:'Planned'});
    const mat=facility('SleepingPlace','mat',8,8,{state:'UnderConstruction'});
    const bench=facility('WorkSurface','bench',24,8,{state:'UnderConstruction'});
    const shelter=facility('Shelter','shelter',16,24,{state:'UnderConstruction'});
    const building=makeScene(terrain([planned,mat,bench,shelter]));
    assert.equal(building.sprites.filter(item=>item.name==='site').length,1);
    assert.equal(building.result.markers.filter(marker=>marker.kind==='trace').length,4);
    const atCenter=trace=>({...trace,gridX:16,gridY:16,progress01:.65});
    const lines=scene=>scene.ops.filter(op=>op.name==='lineTo');
    assert.notDeepEqual(lines(makeScene(terrain([atCenter(mat)]))),
      lines(makeScene(terrain([atCenter(bench)]))));
    assert(lines(makeScene(terrain([atCenter(mat)]))).length
      >lines(makeScene(terrain([{...atCenter(mat),progress01:.2}]))).length);
    const finished=makeScene(terrain([mat,bench,shelter].map(trace=>({...trace,state:'Operational'}))));
    assert.deepEqual(finished.sprites.map(item=>item.name).filter(name=>['sleeping','workbench','hut','site'].includes(name)).sort(),
      ['hut','sleeping','workbench']);
  });

  test('G08 missing work evidence does not bypass the existing facility trace filter',()=>{
    const unknown=facility('Shelter','unknown-work',16,16,{
      state:'UnderConstruction',active:false,progress01:undefined,
      deliveredMaterialUnits:1,requiredMaterialUnits:13,
    });
    for(const authored of [false,true]){
      const scene=makeScene(terrain([unknown]),null,{available:false},{width:390,height:844,authored});
      assert.equal(scene.result.markers.some(m=>m.id===unknown.id),false);
      assert.equal(scene.buildingDraws.some(d=>d.sheet==='land'),false);
      assert.equal(scene.sprites.some(s=>s.name==='site'),false);
    }
  });

  test('G08 shelter delivery is not scaffolding until actual construction work',()=>{
    const width=390,height=844;
    const shelter=facility('Shelter','material-only',16,16,{
      state:'UnderConstruction',active:false,progress01:0,
      deliveredMaterialUnits:1,requiredMaterialUnits:13,
    });
    const withAllMaterials={...shelter,deliveredMaterialUnits:13};
    const worked={...withAllMaterials,progress01:.125};
    const markOf=scene=>scene.result.markers.find(m=>m.kind==='trace'&&m.id===shelter.id);
    for(const authored of [true,false]){
      const render=trace=>makeScene(terrain([trace]),null,{available:false},{width,height,authored});
      const showWorks=render(worked), original=markOf(showWorks);
      assert.ok(original&&Number.isFinite(original.x)&&Number.isFinite(original.y)&&original.radius>0,
        'valid work creates the existing finite shelter trace target');
      assert.equal(showWorks.buildingDraws.some(d=>d.sheet==='land'),authored);
      assert.equal(showWorks.sprites.some(s=>s.name==='site'),!authored);
      for(const trace of [shelter,withAllMaterials]){
        const ground=render(trace);
        assert.equal(ground.buildingDraws.some(d=>d.sheet==='land'),false,
          'materials-only drawing must not blit the authored scaffold');
        assert.equal(ground.sprites.some(s=>s.name==='site'),false,
          'materials-only drawing must not paint the fallback scaffold');
        assert.deepEqual(markOf(ground),original,'materials-only drawing cannot move or resize the trace target');
        assert.equal(fieldFacilityArt(trace).groundMark,'UnderConstruction');
      }
      const operational=render({...worked,state:'Operational',active:true,progress01:1});
      assert.equal(operational.sprites.some(s=>s.name==='hut'),!authored);
      assert.equal(operational.buildingDraws.some(d=>d.sheet==='early'),authored);
      const ruined=render({...worked,state:'Ruined'});
      assert.equal(fieldFacilityArt({...worked,state:'Ruined'}).groundMark,'Ruined');
      assert.equal(ruined.buildingDraws.some(d=>d.sheet==='land'),authored);
    }
    // The pure selector must also be conservative if directly called before validation.
    assert.equal(fieldFacilityArt({...shelter,progress01:undefined}).groundMark,'UnderConstruction');
  });

  test('F1b village renders different actual work sites without duplicating fictional houses',()=>{
    // The atlas sample is a plot with known planted crops. The separate
    // bare/unknown test covers operational plots that cannot show this art.
    const traces=physical.map((kind,i)=>facility(kind,String(i),4+i*3,8+(i%3)*6,
      kind==='CultivatedPlot'?{cropPlanted:true,cropGrowth01:.45}:['FirePit','Furnace'].includes(kind)?{lit:true}:{}));
    const world=terrain(traces,.2);
    const town={available:true,settlements:[{
      id:'real-town',active:true,gridX:23,gridY:26,
    }]};
    const view=makeScene(world,'real-person',town);
    for(const type of [...expected,'flag']){
      assert.ok(view.sprites.some(item=>item.name===type),'missing sprite for '+type);
    }
    assert.equal(view.sprites.filter(item=>item.name==='hut').length,1,
      'fake additional houses remained around actual Core production sites');
    assert.equal(view.result.markers.filter(m=>m.kind==='trace').length,physical.length);
    assert.equal(view.result.markers.filter(m=>m.kind==='settlement').length,1);
    assert.equal(view.result.markers.filter(m=>m.kind==='resident').length,1);
    assert.equal(view.sprites.filter(item=>item.name==='citizen_f').length,1);
    assert.equal(view.sprites.filter(item=>item.name==='flag').length,1);
  });

  test('F1b decorative forest avoids real Core residents and operational facilities',()=>{
    const site=facility('WorkSurface','work',16,16);
    const env=terrain([site],.92);
    const original=JSON.stringify(env);
    const continuity=new ResidentContinuity();
    const reserved=fieldCoreClearances(env,[resident],{available:false},continuity);
    assert.ok(reserved.some(s=>s.category==='facility'&&s.id===site.id));
    assert.ok(reserved.some(s=>s.category==='resident'&&s.id===resident.id));
    assert.equal(fieldDecorativePositionClear(.5,.5,reserved,.17),false);
    assert.equal(fieldDecorativePositionClear(.02,.02,reserved,.015),true);
    const scene=makeScene(env,'real-person');
    assert.equal(JSON.stringify(env),original,'visual clearance mutated authoritative Core ecology');
    assert.ok(scene.result.markers.some(m=>m.id==='real-person'));
    assert.ok(scene.result.markers.some(m=>m.id===site.id));
    assert.ok(scene.sprites.filter(s=>['pine','cedar','oak'].includes(s.name)).length>0,
      'clearing sightlines erased all Core forest coverage');
  });

  test('F1b tree/structure occlusion fades only in front of observed resident',()=>{
    const resident=[{x:125,y:125,selected:false}];
    const sprite={name:'oak',x:128,y:133,w:76,h:108};
    assert.equal(fieldSpriteVisualOcclusion(sprite,resident),.52);
    assert.equal(fieldSpriteVisualOcclusion(sprite,[{...resident[0],selected:true}]),.23);
    assert.equal(fieldSpriteVisualOcclusion({...sprite,y:90},resident),1,
      'a tree behind the resident was incorrectly hidden');
    // Draw items sort by foot y, then x; stable equal anchors paint scenery before residents.
    const selected=[{...resident[0],selected:true}];
    for(const name of ['pine','sleeping']){
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:124.95},selected),1);
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:124},resident),1);
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:125,x:124},selected),1);
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:125,x:125},selected),1);
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:125,x:126},selected),.23);
      assert.equal(fieldSpriteVisualOcclusion({...sprite,name,y:125.05},resident),.52);
    }
    assert.equal(fieldSpriteVisualOcclusion({...sprite,x:350},resident),1);
    assert.equal(fieldSpriteVisualOcclusion({...sprite,name:'flowers'},resident),1);
    const scene=makeScene(terrain([facility('Shelter','s',17,15)],.82),'real-person');
    const project=({x,y,w,h,...rest})=>({x:x+w*.5,y:y+h,w,h,depth:y+h,...rest});
    const person=project(scene.sprites.find(s=>s.name==='citizen_f'));
    const all=scene.sprites.map(project);
    const blocking=all.filter(s=>fieldCanopyCoversResident(s,person));
    assert.ok(blocking.length>=2,'test scene must contain stacked foreground foliage');
    for(const sprite of all.filter(s=>['oak','pine','cedar','bush','hut'].includes(s.name))){
      const ordinary=fieldSpriteVisualOcclusion(sprite,[{...person,selected:true}]);
      const expected=blocking.includes(sprite)
        ? Math.min(ordinary,fieldStackedCanopyOpacity(blocking.length)) : ordinary;
      assert.equal(sprite.opacity,expected,`wrong depth fade for ${sprite.name} at ${sprite.x},${sprite.y}`);
    }
    const lastSprite=scene.ops.map(op=>op.name).lastIndexOf('sprite');
    assert.ok(scene.ops.slice(lastSprite+1).some(op=>op.name==='stroke'),
      'selected resident outline must render over any foreground scenery');
  });

  test('F1b shared foreground always prioritizes the selected resident regardless of iteration order',()=>{
    const tree={name:'oak',x:126,y:133,w:76,h:108};
    const normal={x:118,y:125,selected:false};
    const focused={x:132,y:126,selected:true};
    assert.equal(fieldSpriteVisualOcclusion(tree,[normal,focused]),.23);
    assert.equal(fieldSpriteVisualOcclusion(tree,[focused,normal]),.23);
    assert.equal(fieldSpriteVisualOcclusion(tree,[normal,{...focused,x:500}]),.52,
      'unrelated selection must not fade a tree more strongly');
  });

  test('selected body fades only overlapping foreground foliage',()=>{
    const body={x:100,y:100,w:32,h:55,depth:100};
    const tree={name:'oak',x:125,y:141,w:53,h:78,depth:141};
    assert.equal(fieldCanopyCoversResident(tree,body),true);
    assert.equal(fieldCanopyCoversResident({...tree,depth:99},body),false);
    assert.equal(fieldCanopyCoversResident({...tree,name:'hut'},body),false);
    assert.equal(fieldCanopyCoversResident({...tree,x:180},body),false);
    assert.equal(fieldCanopyCoversResident({...tree,y:210},body),false);
  });

  test('several selected foliage layers share fade without changing isolated trees',()=>{
    assert.equal(fieldStackedCanopyOpacity(0),1);
    assert.equal(fieldStackedCanopyOpacity(1),1);
    for(const n of [2,3,5,12]){
      const alpha=fieldStackedCanopyOpacity(n);
      assert.ok(alpha>0&&alpha<.23);
      assert.ok(Math.abs(Math.pow(1-alpha,n)-.76)<1e-12);
    }
  });

  test('mobile field keeps playback in the menu and observations in the journal',()=>{
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
    const app=readFileSync(resolve(root,'src/App.tsx'),'utf8');
    const controls=readFileSync(resolve(root,'src/ui/observer-controls.tsx'),'utf8');
    assert.doesNotMatch(app,/<ObservationFeedOverlay/);
    assert.doesNotMatch(controls,/className="world-playback"/);
    assert.match(app,/<ObservationFeedPanel/);
    assert.match(app,/onClick=.*setSimulationSpeed/);
  });

  test('F1b only original bundled asset names are loaded; new facility sprite files exist',()=>{
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../public/field');
    const required=['workbench','store','sleeping','furnace','furnace-off','farm','site','flag'];
    for(const sprite of required){
      assert.ok(FIELD_SPRITES.includes(sprite),sprite);
      const content=readFileSync(resolve(root,sprite+'.svg'),'utf8');
      assert.match(content,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      assert.ok(content.length>650);
    }
    assert.equal(FIELD_SPRITES.length,21);
    assert.equal(new Set(FIELD_SPRITES).size,21);
  });
}
