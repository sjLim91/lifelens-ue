import assert from 'node:assert/strict';

export function fieldResidentF2aChecks({test,source,chunk,windowOf}) {
  const {fieldHeading,fieldResidentPalette,FieldResidentMotion,
    drawFieldResident}=source('render/field-resident-presentation.ts');
  const {paintFieldWorld,FieldObserverRenderer}=source('render/field-observer-renderer.ts');
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const r=(id='resident-alpha',o={})=>({
    id,name:'관찰 주민',alive:true,sex:'Female',
    hasPosition:true,gridX:16,gridY:16,...o,
  });
  const motionFrame=(motion,resident,x,y,t)=>motion.frame(resident,x,y,t);

  test('G06 live construction delivery faces its actual site only with a still-unpaid input',()=>{
    // Natural seed 874213954, m841 resident 2, construction site 1; m842: 2 -> 3 Wood.
    const p={active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Craft',
      facilityAction:'DeliverMaterial',facilityKind:'PrimitiveStorage',facilityId:'1',contextActionToken:'36',
      durationTicks:4,issuedMinute:840,civilizationMaterial:'Wood',civilizationItem:'RawMaterial',
      civilizationQuantity:1,hasTargetGrid:true,targetGridX:976,targetGridY:-1139};
    const q={material:'Wood',required:4,delivered:2};
    const f={id:'1',kind:p.facilityKind,state:'UnderConstruction',gridX:976,gridY:-1139,requirements:[q]};
    const inv={inventory:[{item:'RawMaterial',material:'Wood',quantity:1}]};
    const see=(extra={},site=f,civilization=inv,minute=841,worldTime=841)=>{
      const resident=r('2',{gridX:977,gridY:-1140,civilization,presentation:{...p,...extra}});
      return new FieldResidentMotion(true).frame(resident,977,-1140,10,undefined,undefined,undefined,
        {available:true,minute:worldTime,facilities:[site]},minute);
    };
    assert.equal(see().pose,'work');assert.equal(see().facing,'SW');
    for(const extra of [{contextActionToken:'0'},{facilityId:'3'},{civilizationQuantity:2},{durationTicks:0},
      {targetGridX:986},{civilizationMaterial:'Fiber'},{issuedMinute:842}])assert.equal(see(extra).facing,'S');
    assert.equal(see({},f,{inventory:[]}).facing,'S');
    assert.equal(see({},{...f,state:'Operational'}).facing,'S');
    assert.equal(see({},{...f,requirements:[{...q,delivered:4}]}).facing,'S');
    assert.equal(see({},f,inv,842,841).facing,'S');
  });

  test('G06 designated toilet escort keeps stride and only poses at its active Core site',()=>{
    // Actual v8 replay, m805952/953/978 for #1 and m806259 for #3.
    const site={id:'1',kind:'DugPit',gridX:1010,gridY:-1185,active:true};
    const live={available:true,sanitationSites:[site]};
    const sample=(id,gridX,gridY,contextActionToken)=>r(id,{gridX,gridY,presentation:{
      active:true,kind:'Parenting',phase:'Interacting',parentingAction:'ToiletAssist',
      sanitationSiteId:'1',hasTargetGrid:true,targetGridX:gridX,targetGridY:gridY,
      targetResidentId:'5',contextActionToken,durationTicks:4,
    }});
    const far=sample('1',1004,-1177,'8426'), step=sample('1',1005,-1177,'8426');
    const adjacent=sample('1',1010,-1184,'8426'), at=sample('3',1010,-1185,'8433');
    const frame=(motion,actor,time,objects)=>motion.frame(actor,actor.gridX,actor.gridY,
      time,{x:actor.gridX,y:actor.gridY},undefined,objects);
    assert.equal(frame(new FieldResidentMotion(),far,1000,live).pose,'idle');
    assert.equal(frame(new FieldResidentMotion(),adjacent,1000,live).pose,'idle');
    const motion=new FieldResidentMotion();
    frame(motion,far,1000,live);
    assert.equal(frame(motion,step,1080,live).pose,'walk');
    const local=new FieldResidentMotion();
    assert.equal(frame(local,at,1000,live).pose,'care');
    for(const objects of [undefined,{available:false,sanitationSites:[site]},
      {available:true,sanitationSites:[]},{available:true,sanitationSites:[{...site,active:false}]},
      {available:true,sanitationSites:[{...site,gridY:-1186}]}]){
      assert.equal(frame(local,at,1010,objects).pose,'idle');
    }
    for(const sanitationSiteId of ['0',undefined]){
      const legacy={...far,presentation:{...far.presentation,sanitationSiteId}};
      assert.equal(frame(new FieldResidentMotion(),legacy,1000,undefined).pose,'care');
    }
    const feeding={...far,presentation:{...far.presentation,parentingAction:'Feed'}};
    assert.equal(frame(new FieldResidentMotion(),feeding,1000,undefined).pose,'care');
  });

  test('G06 stationary parenting only preempts stride on consecutive authoritative contact frames',()=>{
    const site={id:'1',kind:'DugPit',gridX:1010,gridY:-1185,active:true};
    const live={available:true,sanitationSites:[site]};
    const run=(tracker,minute,t,gridX,gridY,patch={},childPatch={},objects=live)=>{
      const actor=r('3',{gridX,gridY,presentation:{
        active:true,kind:'Parenting',phase:'Interacting',parentingAction:'ToiletAssist',
        sanitationSiteId:'1',hasTargetGrid:true,targetGridX:gridX,targetGridY:gridY,
        targetResidentId:'5',contextActionToken:'8433',durationTicks:4,...patch,
      }});
      const child=childPatch===null?undefined:r('5',{gridX,gridY,...childPatch});
      return tracker.frame(actor,gridX,gridY,t,{x:gridX,y:gridY},
        undefined,objects,undefined,minute,child).pose;
    };
    const seq=()=>{const tracker=new FieldResidentMotion(true);
      run(tracker,806258,1000,1010,-1184);
      assert.equal(run(tracker,806259,1060,1010,-1185),'walk');return tracker;};
    const exact=seq();
    assert.equal(run(exact,806259,1070,1010,-1185),'walk'); // same Core observation
    assert.equal(run(exact,806260,1120,1010,-1185),'care');
    assert.equal(run(exact,806261,1180,1009,-1185),'walk');
    for(const patch of [{contextActionToken:'18446744073709551616'},
      {contextActionToken:'0'},{contextActionToken:'8434'},{contextActionToken:undefined},
      {durationTicks:0},{active:false},{phase:'Moving'},{sanitationSiteId:'0'}]){
      assert.equal(run(seq(),806260,1120,1010,-1185,patch),'walk');
    }
    for(const child of [null,{alive:false},{hasPosition:false},{id:'6'},{gridY:-1184}]){
      assert.equal(run(seq(),806260,1120,1010,-1185,{},child),'walk');
    }
    for(const world of [{available:false,sanitationSites:[site]},
      {available:true,sanitationSites:[]},{available:true,sanitationSites:[{...site,active:false}]}]){
      assert.equal(run(seq(),806260,1120,1010,-1185,{},{},world),'walk');
    }
    const backwards=seq();
    assert.equal(run(backwards,806259,1090,1010,-1185),'walk');
    assert.equal(run(backwards,806260,1080,1010,-1185),'walk'); // stale draw clock
    assert.equal(run(seq(),806258,1120,1010,-1185),'walk'); // stale Core minute
    assert.equal(run(seq(),806261,1120,1010,-1185),'walk'); // missing intervening Core sample
  });

  test('G06 field meal pose waits for the actual reserved Fridge first tick only',()=>{
    const {fieldResidentAction}=source('render/field-resident-actions.ts');
    const presentation={active:true,kind:'Physical',phase:'Interacting',
      physicalGoal:'Eat',hasObjectTarget:true,objectKind:'Fridge',objectId:'500',
      hasTargetGrid:true,targetGridX:16,targetGridY:16,durationTicks:9};
    const fridge={id:'500',kind:'Fridge',reservedById:'3',gridX:16,gridY:16,useDurationTicks:9};
    const actor=(p={},inventory=[])=>r('3',{presentation:{...presentation,...p},civilization:{inventory}});
    const pose=(a,o={})=>fieldResidentAction(a,16,16,undefined,undefined,
      {available:true,smartObjects:[{...fridge,...o}]}).pose;
    assert.equal(pose(actor()),'idle','prepared failed debit is not a meal');
    assert.equal(pose(actor({},[{item:'RawMaterial',material:'PlantFood',quantity:1}])),
      'idle','pre-debit positive control also has not taken the first bite');
    assert.equal(pose(actor({durationTicks:8})),'eat','a real debit consumed the last unit');
    // The resident DTO can be newer than the matching Fridge reservation.
    assert.equal(pose(actor(),{reservedById:'0'}),'idle','one tick before the first bite');
    assert.equal(pose(actor({durationTicks:8}),{reservedById:'0'}),'eat','paid last unit');
    assert.equal(pose(actor(),{reservedById:'4'}),'eat','cannot infer a stage for another owner');
    assert.equal(pose(actor(),{reservedById:undefined}),'eat','unknown owner is not an empty reservation');
    assert.equal(pose(actor({phase:'Idle',active:false})),'idle','failure/finish ends existing pose');
    assert.equal(pose(actor({hasObjectTarget:false,emergencyFallback:true})),'eat','unrelated emergency path');
    assert.equal(pose(actor({durationTicks:undefined})),'eat','missing legacy timing is unchanged');
    assert.equal(pose(actor(),{id:'other'}),'eat','do not infer a stage from the wrong object');
    assert.equal(pose(actor(),{gridX:17}),'eat','do not use timing from a different contact');
  });

  test('G06 field drinking waits for the reserved Sink debit, not the stock count',()=>{
    // Controlled Core seed 874213954 m483: dry and paid reservations have the
    // same visible contact. The last water disappears only in the paid m484 arm.
    const p={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Drink',
      hasObjectTarget:true,objectKind:'Sink',objectId:'501',hasTargetGrid:true,
      targetGridX:970,targetGridY:-1130,durationTicks:4,directNaturalWaterSource:false};
    const sink={id:'501',kind:'Sink',reservedById:'3',gridX:970,gridY:-1130,useDurationTicks:4};
    const actor=(change={},inventory=[])=>r('3',{gridX:970,gridY:-1130,
      presentation:{...p,...change},civilization:{inventory}});
    const view=(a,change={},available=true)=>new FieldResidentMotion().frame(a,970,-1130,1000,
      undefined,undefined,{available,smartObjects:[{...sink,...change}]});
    assert.equal(view(actor()).pose,'idle','dry attempt has not drunk');
    assert.equal(view(actor({},[{item:'RawMaterial',material:'Water',quantity:1}])).pose,'idle');
    // m480/481 observation remains cached when Core enters the first unpaid
    // Sink use at m483; m484 then consumes the one real unit of water.
    assert.equal(view(actor(),{reservedById:'0'}).pose,'idle');
    assert.equal(view(actor({durationTicks:3}),{reservedById:'0'}).pose,'drink');
    assert.equal(view(actor({directNaturalWaterSource:undefined}),{reservedById:'0'}).pose,'drink');
    assert.equal(view(actor({directNaturalWaterSource:true}),{reservedById:'0'}).pose,'drink');
    const paid=view(actor({durationTicks:3}));
    assert.equal(paid.pose,'drink','last unit consumed, valid ongoing use');
    assert.equal(paid.tool,null);
    assert.equal(view(actor({phase:'Idle',active:false})).pose,'idle');
    assert.equal(view(actor({phase:'Moving'})).pose,'idle');
    assert.equal(view(actor({durationTicks:undefined})).pose,'drink','unknown legacy timing');
    assert.equal(view(actor({hasObjectTarget:false,directNaturalWaterSource:true})).pose,'drink');
    assert.equal(view(actor({hasObjectTarget:false,emergencyFallback:true})).pose,'drink');
    for(const patch of [{id:'7'},{kind:'Fridge'},{gridX:969},{reservedById:'4'},{useDurationTicks:0}])
      assert.equal(view(actor(),patch).pose,'drink','do not infer first use from unrelated facts');
    assert.equal(view(actor(),{},false).pose,'drink');
    // One payment boundary drives both the rig and the resident card.
    const {residentStatusText}=source('ui/resident-status.ts');
    const label=(a,obj=sink)=>residentStatusText(a,[a],{available:true,smartObjects:[obj]});
    const first='세면대에서 물 마시기 시도 중';
    assert.equal(label(actor()),first);
    assert.equal(label(actor({},[{item:'RawMaterial',material:'Water',quantity:1}])),first);
    assert.equal(label(actor({phase:'Moving'})),'세면대로 물 마시러 이동 중');
    const ongoing=actor({durationTicks:3});
    assert.equal(label(ongoing),'세면대에서 물 마시는 중');
    assert.equal(label(ongoing,{...sink,reservedById:'2'}),first);
    assert.equal(label(ongoing,{...sink,gridY:-1129}),first);
    assert.equal(label(actor({durationTicks:undefined})),first);
    assert.equal(residentStatusText(ongoing,[ongoing]),first);
    assert.equal(label(actor({physicalGoal:'Wash'})),'세면대에서 씻기 시도 중');
    assert.equal(label(actor({hasObjectTarget:false,directNaturalWaterSource:true})),'물가에서 마시는 중');
    assert.equal(label(actor({hasObjectTarget:false,emergencyFallback:true})),'소지한 물을 마시는 중');
    assert.equal(label(actor({objectId:'0'})),'소지한 물을 마시는 중');
  });

  test('G06 field Sink wash waits for first debit and starts motion at paid contact',()=>{
    // Retained control on seed 874213954: actor #3, Sink #500, m483–484.
    const p={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Wash',
      hasObjectTarget:true,objectKind:'Sink',objectId:'500',hasTargetGrid:true,
      targetGridX:1135,targetGridY:561,durationTicks:8,directNaturalWaterSource:false};
    const sink={id:'500',kind:'Sink',reservedById:'3',gridX:1135,gridY:561,useDurationTicks:8};
    const actor=(change={},inventory=[],y=561)=>r('3',{gridX:1135,gridY:y,
      presentation:{...p,...change},civilization:{inventory}});
    const view=(motion,a,t,change={},available=true)=>motion.frame(a,1135,a.gridY,t,
      undefined,undefined,{available,smartObjects:[{...sink,...change}]});
    const start=()=>new FieldResidentMotion(true);
    const dry=start(),wet=start();
    const water=[{item:'RawMaterial',material:'Water',quantity:1}];
    // Arriving and reserving a Sink is not the paid physical interaction.
    const approach=actor({phase:'Moving'},water,562);
    view(wet,approach,1000);
    assert.equal(view(wet,actor({},water),1070).pose,'idle');
    assert.equal(view(wet,actor({},water),1360).pose,'idle');
    assert.equal(view(dry,actor(),1070).pose,'idle');
    // The real m480 object window still reports an unreserved sink at m483.
    assert.equal(view(start(),actor({},water),1300,{reservedById:'0'}).pose,'idle');
    assert.equal(view(start(),actor({durationTicks:7}),1400,{reservedById:'0'}).pose,'wash');
    assert.equal(view(start(),actor(),1300,{id:'99',reservedById:'0'}).pose,'wash');
    assert.equal(view(start(),actor(),1300,{gridX:1136,reservedById:'0'}).pose,'wash');
    assert.equal(view(dry,actor({phase:'Idle',active:false}),1420,{reservedById:'0'}).pose,'idle');
    const paid=actor({durationTicks:7});
    const first=view(wet,paid,1420);
    assert.deepEqual({pose:first.pose,step:first.step,facing:first.facing},
      {pose:'wash',step:0,facing:'N'});
    assert.equal(view(wet,actor({durationTicks:6}),1650).step,230/1150);
    assert.equal(view(start(),paid,1950).step,0,'restored use starts where observation starts');
    assert.equal(view(wet,actor({phase:'Idle',active:false}),2000,{reservedById:'0'}).pose,'idle');

    // No inference from different/missing objects or unreported legacy clocks;
    // existing non-Sink motions are unaffected.
    for(const patch of [{id:'99'},{kind:'Fridge'},{gridX:1136},{reservedById:'4'},{useDurationTicks:0}])
      assert.equal(view(start(),actor(),1420,patch).pose,'wash');
    assert.equal(view(start(),actor({durationTicks:undefined}),1420).pose,'wash');
    assert.equal(view(start(),actor(),1420,{},false).pose,'wash');
    assert.equal(view(start(),actor({hasObjectTarget:false,directNaturalWaterSource:true}),1420).pose,'wash');
    assert.equal(view(start(),actor({hasObjectTarget:false,emergencyFallback:true}),1420).pose,'wash');
  });

  test('F2a eight compass facings follow actual grid-space vectors without changing Core coordinates',()=>{
    const points=[[1,0,'E'],[1,1,'SE'],[0,1,'S'],[-1,1,'SW'],
      [-1,0,'W'],[-1,-1,'NW'],[0,-1,'N'],[1,-1,'NE']];
    for(const [dx,dy,expected] of points){
      assert.equal(fieldHeading(dx,dy),expected);
      assert.equal(fieldHeading(dx*2,dy*2),expected);
    }
    assert.equal(fieldHeading(0,0),null);
    assert.equal(fieldHeading(NaN,1),null);
  });

  test('G06 tending faces its current named planted plot without changing the action or overriding travel',()=>{
    // Exact natural v4 seed 12345, m4936, actor 4, valid token 227.
    const sample=r('4',{gridX:-763,gridY:-571,presentation:{
      active:true,kind:'Civilization',phase:'Interacting',civilizationIntent:'Craft',
      facilityAction:'Tend',facilityId:'7',facilityKind:'CultivatedPlot',
      contextActionToken:'227',issuedMinute:4935,durationTicks:8,hasTargetGrid:true,
      targetGridX:-762,targetGridY:-572,
    }});
    const plot={id:'7',kind:'CultivatedPlot',state:'Operational',active:true,cropPlanted:true,gridX:-762,gridY:-572};
    const current={available:true,minute:4936,facilities:[plot]};
    const frame=(tracker,actor=sample,world=current,t=100)=>tracker.frame(
      actor,actor.gridX,actor.gridY,t,undefined,undefined,undefined,world,4936);
    const original=JSON.stringify([sample,current]);
    const exact=frame(new FieldResidentMotion());
    assert.equal(exact.pose,'tend');assert.equal(exact.facing,'NE');assert.equal(exact.tool,null);
    const plotWorld=patch=>({...current,facilities:[{...plot,...patch}]});
    for(const world of [{available:false,minute:4936,facilities:[plot]},
      {...current,minute:4934},{...current,minute:4937},{...current,facilities:[]},
      plotWorld({id:'8'}),plotWorld({kind:'Shelter'}),plotWorld({gridX:-761}),
      plotWorld({active:false}),plotWorld({state:'UnderConstruction'}),plotWorld({cropPlanted:false})]){
      assert.equal(frame(new FieldResidentMotion(),sample,world).facing,'S');
    }
    const alter=patch=>({...sample,presentation:{...sample.presentation,...patch}});
    for(const patch of [{contextActionToken:'0'},{contextActionToken:'18446744073709551616'},
      {durationTicks:0},{active:false},{hasTargetGrid:false},{targetGridX:NaN},
      {facilityAction:'Plant'},{facilityAction:'Harvest'}]){
      assert.notEqual(frame(new FieldResidentMotion(),alter(patch)).facing,'NE');
    }
    assert.equal(frame(new FieldResidentMotion(),alter({phase:'Moving'})).pose,'idle');
    const far={...sample,gridX:-764};
    assert.equal(frame(new FieldResidentMotion(),far).facing,'S');
    const tracker=new FieldResidentMotion(true);
    frame(tracker,{...sample,gridX:-764,presentation:{active:false}},current,40);
    assert.equal(frame(tracker,sample,current,100).pose,'walk');
    assert.equal(frame(tracker,sample,current,450).pose,'tend');
    assert.equal(frame(tracker,sample,current,450).facing,'NE');
    const complete=frame(tracker,alter({facilityAction:'None',contextActionToken:'0'}),current,900);
    assert.equal(complete.pose,'idle');
    assert.equal(complete.facing,'E');
    assert.equal(JSON.stringify([sample,current]),original);
  });

  test('G06 a live gather faces its real Core target without moving the resident',()=>{
    // Actual seed 1, resident #4 at m556 (Clay, token 15).
    const gather={active:true,kind:'Civilization',phase:'Interacting',
      civilizationIntent:'Gather',civilizationMaterial:'Clay',
      civilizationResourceNode:'7679697336274348749',contextActionToken:'15',
      durationTicks:5,hasTargetGrid:true,targetGridX:1165,targetGridY:-1072};
    const clay=r('4',{gridX:1166,gridY:-1071,presentation:gather});
    const original=JSON.stringify(clay);
    const sample=(changes={},actor=clay,x=1166,y=-1071)=>motionFrame(
      new FieldResidentMotion(),{...actor,presentation:{...gather,...changes}},x,y,1000);
    const frame=sample();
    assert.equal(frame.pose,'gather');
    assert.equal(frame.facing,'NW');
    assert.equal(frame.tool,null);
    assert.equal(sample({targetGridX:1166,targetGridY:-1071}).facing,'S');
    assert.equal(sample({hasTargetGrid:false}).facing,'S');
    assert.equal(sample({targetGridY:NaN}).facing,'S');
    assert.equal(sample({targetGridX:1180}).facing,'S');
    assert.equal(sample({contextActionToken:undefined}).facing,'S');
    assert.equal(sample({contextActionToken:'bad'}).facing,'S');
    assert.equal(sample({contextActionToken:'0'}).pose,'idle');
    assert.equal(sample({durationTicks:0}).facing,'S');
    assert.equal(sample({}, {...clay,hasPosition:false}).facing,'S');
    assert.equal(sample({}, clay, 1167).facing,'S');
    assert.equal(JSON.stringify(clay),original);
  });

  test('G06 live Flint interaction replaces the final approach stride immediately',()=>{
    // Exact public Core, seed 874213955, resident #4 at m740 → m741.
    const gather={active:true,kind:'Civilization',phase:'Interacting',
      civilizationIntent:'Gather',civilizationMaterial:'Flint',
      civilizationResourceNode:'4772333126620043357',contextActionToken:'36',
      durationTicks:5,hasTargetGrid:true,targetGridX:-712,targetGridY:-144};
    const contact=r('4',{gridX:-713,gridY:-144,presentation:gather});
    const from={...contact,gridX:-714,presentation:{...gather,phase:'Moving'}};
    const original=JSON.stringify(contact);
    for(const bridge of [false,true]){
      const tracker=new FieldResidentMotion(bridge);
      const draw=(actor,ms)=>tracker.frame(actor,actor.gridX,actor.gridY,ms);
      draw(from,1000);
      const arrival=draw(contact,1090);
      assert.equal(arrival.pose,'gather');
      assert.equal(arrival.facing,'E');
      assert.equal(arrival.tool,null);
      assert.equal(draw(contact,1300).pose,'gather');
      const finished={...contact,presentation:{...gather,contextActionToken:'0'}};
      assert.equal(draw(finished,1310).pose,'idle','stale approach must not return');
      assert.equal(draw({...finished,gridY:-143},1330).pose,'walk','new displacement still walks');
      tracker.reset();
      for(const unconfirmed of [{contextActionToken:'0'},{contextActionToken:undefined},
        {durationTicks:0},{hasTargetGrid:false},{civilizationResourceNode:undefined},
        {targetGridX:-703}]){
        tracker.reset();
        draw(from,1000);
        const invalid={...contact,presentation:{...gather,...unconfirmed}};
        assert.equal(draw(invalid,1090).pose,'walk','unconfirmed contact cannot cancel a step');
      }
    }
    assert.equal(JSON.stringify(contact),original);
  });

  test('F2a identity palette is stable and genetics-based, without global randomness or Core writes',()=>{
    const first=r('life-guid-001',{genetics:{hairPigment:.05,skinTone:.07,
      buildPotential:.02,heightPotential:.95}});
    const second=r('life-guid-002',{genetics:{hairPigment:.91,skinTone:.92,
      buildPotential:.96,heightPotential:.1}});
    const sourceBefore=JSON.stringify(first);
    const p=fieldResidentPalette(first),q=fieldResidentPalette(second);
    assert.deepEqual(p,fieldResidentPalette(first));
    assert.notEqual(p.skin,q.skin);
    assert.notEqual(p.hair,q.hair);
    assert.notDeepEqual(p,q);
    assert.equal(JSON.stringify(first),sourceBefore);
    assert.ok(p.build>=.9&&p.build<=1.15);
    assert.ok(p.height>=.92&&p.height<=1.11);
    assert.ok(p.outfit.startsWith('#') && p.skinShadow.startsWith('#'));
    assert.notDeepEqual(fieldResidentPalette(r('life-guid-123')),
      fieldResidentPalette(r('life-guid-456')));
  });

  test('F2a an intent/target alone never fabricates walking or body displacement',()=>{
    const motion=new FieldResidentMotion();
    const target={active:true,kind:'Physical',phase:'Moving',
      hasTargetGrid:true,targetGridX:22,targetGridY:16};
    const person=r('walk-test',{presentation:target});
    const original=JSON.stringify(person);
    const first=motionFrame(motion,person,16,16,1000);
    assert.equal(first.facing,'E');
    assert.equal(first.pose,'idle');
    assert.equal(first.step,0);
    assert.equal(motionFrame(motion,person,16,16,1200).pose,'idle');
    assert.equal(JSON.stringify(person),original);
  });

  test('F2a genuine observed movement produces bounded steps then stops at the Core location',()=>{
    const motion=new FieldResidentMotion();
    const person=r('walker');
    motionFrame(motion,person,16,16,1000);
    const frame=motionFrame(motion,person,16.6,16,1100);
    assert.equal(frame.pose,'walk');
    assert.equal(frame.facing,'E');
    assert.equal(frame.step,0);
    assert.equal(motionFrame(motion,person,16.6,16,1220).pose,'walk');
    assert.equal(motionFrame(motion,person,16.6,16,1500).pose,'idle');
    assert.equal(motionFrame(motion,person,16.6,16,5000).pose,'idle');
    // A fast-forward or position refresh jump has no interpolated fake steps.
    const fast=motionFrame(motion,person,30,30,5050);
    assert.equal(fast.pose,'idle');
    assert.equal(motionFrame(motion,person,30,30,5070).pose,'idle');
    motion.reset();
    assert.equal(motion.size,0);
    assert.equal(motionFrame(motion,person,50,50,5100).pose,'idle');
  });

  test('G06 only the explicit walk bridge carries a genuine step across a fresh observation',()=>{
    const base=new FieldResidentMotion();
    const opted=new FieldResidentMotion(true);
    const p=r('g06-walker',{presentation:{active:true,kind:'Physical',phase:'Moving',
      hasTargetGrid:true,targetGridX:26,targetGridY:16}});
    for(const motion of [base,opted]){
      assert.equal(motionFrame(motion,p,16,16,1000).pose,'idle');
      assert.equal(motionFrame(motion,p,17,16,1500).pose,'walk');
    }
    assert.equal(motionFrame(base,p,17,16,1950).pose,'idle');
    assert.equal(motionFrame(opted,p,17,16,1950).pose,'walk');
    assert.equal(motionFrame(base,p,18,16,2000).step,0);
    assert.ok(motionFrame(opted,p,18,16,2000).step>0);
    assert.equal(motionFrame(opted,p,18,16,2551).pose,'idle');
    assert.equal(motionFrame(opted,p,23,16,2560).pose,'idle');

    const arrived=new FieldResidentMotion(true);
    motionFrame(arrived,p,25,16,3000);
    assert.equal(motionFrame(arrived,p,26,16,3500).pose,'walk');
    assert.equal(motionFrame(arrived,p,26,16,3950).pose,'idle');
  });

  test('D02 a truly relocated Core Baby does not produce an independent adult gait',()=>{
    // Actual #1248 seed 874213954, m806290→806291. In the Core,
    // caregiver #3 transports Baby #5; there is no Baby-issued goal.
    const track=new FieldResidentMotion();
    const baby=r('5',{lifeStage:'Baby',gridX:1002,gridY:-1178,
      presentation:{active:false,kind:'None',phase:'Idle',contextActionToken:'0'}});
    const mother=r('3',{lifeStage:'Adult',gridX:1002,gridY:-1178,
      presentation:{active:true,kind:'Parenting',phase:'Interacting',parentingAction:'ToiletAssist',
        targetResidentId:'5',sanitationSiteId:'1',contextActionToken:'8433'}});
    for(const actor of [baby,mother])motionFrame(track,actor,1002,-1178,1000);
    const lifted={...baby,gridY:-1177};
    assert.equal(motionFrame(track,lifted,1002,-1177,1060).pose,'idle');
    assert.equal(motionFrame(track,{...mother,gridY:-1177},1002,-1177,1060).pose,'walk');
    assert.equal(motionFrame(track,lifted,1002,-1177,1080).step,0);
    const sleeping={...lifted,gridY:-1176,presentation:{active:true,kind:'Physical',
      physicalGoal:'Sleep',phase:'Interacting',hasTargetGrid:true,targetGridX:1002,targetGridY:-1176,durationTicks:5}};
    assert.equal(motionFrame(track,sleeping,1002,-1176,1120).pose,'sleep');
    assert.equal(motionFrame(track,{...sleeping,presentation:{active:false}},1002,-1176,1180).pose,'idle');
    for(const lifeStage of ['Toddler','Child',undefined]){
      const control=r(String(lifeStage),{lifeStage});
      const controlTracker=new FieldResidentMotion();
      motionFrame(controlTracker,control,16,16,1000);
      assert.equal(motionFrame(controlTracker,{...control,gridX:17},17,16,1060).pose,'walk');
    }
  });

  test('F2a visible rig settles at the Core sleep arrival and waking has no leftover stride',()=>{
    const tracker=new FieldResidentMotion();
    // Actual release 9e486f2e Core, seed 2, #2 at m1588 and m1589.
    const awake=r('2',{name:'Hyunwoo',sex:'Male',gridX:520,gridY:1133,
      presentation:{active:true,kind:'Physical',phase:'Moving',physicalGoal:'Sleep',
        hasTargetGrid:true,targetGridX:520,targetGridY:1134,issuedMinute:-1}});
    const asleep={...awake,gridY:1134,presentation:{...awake.presentation,phase:'Interacting'}};
    const sourceBefore=JSON.stringify([awake,asleep]);
    const contact=(actor,x,y,ms)=>tracker.frame(actor,x,y,ms);
    assert.equal(contact(awake,520,1133,1000).pose,'idle');
    const arrival=contact(asleep,520,1134,1090);
    assert.equal(arrival.pose,'sleep');
    assert.equal(arrival.facing,'S');
    assert.equal(arrival.woodCargo,undefined);
    const rig=[],translates=[];
    const paint=new Proxy({translate:(...p)=>translates.push(p)},{
      get:(object,key)=>object[key]??(()=>{}),
    });
    drawFieldResident(paint,asleep,21,34,60,86,arrival,{rigResidentsEnabled:true,
      drawRigResident:(_ctx,_female,_wrapped,direction,pose)=>{rig.push([direction,pose]);return true;}});
    assert.deepEqual(rig,[['S','sleep']]);
    assert.deepEqual(translates,[[21,34]]);
    assert.equal(contact(asleep,520,1134,1150).pose,'sleep');
    const woken={...asleep,presentation:{...asleep.presentation,active:false}};
    assert.equal(contact(woken,520,1134,1170).pose,'idle');
    assert.equal(contact({...woken,gridY:1135},520,1135,1190).pose,'walk');
    assert.equal(JSON.stringify([awake,asleep]),sourceBefore);

    const stale=new FieldResidentMotion();
    stale.frame(awake,520,1133,1000);
    assert.equal(stale.frame({...awake,gridY:1134},520,1134,1060).pose,'walk');
    assert.equal(stale.frame(asleep,520,1134,1090).pose,'sleep');
    assert.equal(stale.frame(woken,520,1134,1110).pose,'idle');

    const unrelated=new FieldResidentMotion();
    unrelated.frame(awake,520,1133,1000);
    assert.equal(unrelated.frame({...asleep,presentation:{...asleep.presentation,active:false}},
      520,1134,1090).pose,'walk');
  });

  test('D-02 actual Wash contact wins over a stale stride and releases directly to idle',()=>{
    // Natural Core seed 12345, resident 3: m321 Moving, m323–325
    // Interacting at the reported shore contact, m326 stationary Idle.
    const moving=r('3',{gridX:-781,gridY:-559,presentation:{active:true,
      phase:'Moving',kind:'Physical',physicalGoal:'Wash',durationTicks:4,
      contextActionToken:'0',hasTargetGrid:true,targetGridX:-781,targetGridY:-560}});
    const washing={...moving,gridY:-560,presentation:{...moving.presentation,
      phase:'Interacting',durationTicks:3}};
    const idle={...washing,presentation:{active:false,phase:'Idle',kind:'None'}};
    const tracker=new FieldResidentMotion();
    tracker.frame(moving,-781,-558,1000);
    assert.equal(tracker.frame(moving,-781,-559,1050).pose,'walk');
    const arrival=tracker.frame(washing,-781,-560,1120);
    assert.equal(arrival.pose,'wash');
    assert.equal(arrival.facing,'N');
    assert.equal(arrival.woodCargo,undefined);
    const rig=[],positions=[];
    const paint=new Proxy({translate:(...p)=>positions.push(p)},{
      get:(object,key)=>object[key]??(()=>{}),
    });
    drawFieldResident(paint,washing,21,34,60,86,arrival,{rigResidentsEnabled:true,
      drawRigResident:(_ctx,_female,_wrapped,direction,pose)=>{rig.push([direction,pose]);return true;}});
    assert.deepEqual(rig,[['N','wash']]);
    assert.deepEqual(positions,[[21,34]]);
    assert.equal(tracker.frame(washing,-781,-560,1170).pose,'wash');
    assert.equal(tracker.frame(idle,-781,-560,1260).pose,'idle');
    assert.equal(tracker.frame({...idle,gridY:-559},-781,-559,1300).pose,'walk');

    // These cannot override a real recent observation of movement.
    for(const unconfirmed of [
      {...washing,presentation:{...washing.presentation,phase:'Moving'}},
      {...washing,presentation:{...washing.presentation,active:false}},
      {...washing,presentation:{...washing.presentation,durationTicks:0}},
      {...washing,presentation:{...washing.presentation,hasTargetGrid:false}},
      {...washing,presentation:{...washing.presentation,targetGridY:-561}},
      {...washing,gridY:-559},
      {...washing,hasPosition:undefined},
    ]){
      const unconfirmedTracker=new FieldResidentMotion();
      unconfirmedTracker.frame(moving,-781,-559,1000);
      assert.equal(unconfirmedTracker.frame(unconfirmed,-781,-560,1100).pose,'walk');
    }
  });

  test('G06 Wash begins at observed contact rather than at the global clock phase',()=>{
    // Exact contact/footpoints: e335, seed 874213954, resident #2, m706–707.
    const approach=r('2',{gridX:979,gridY:-1167,presentation:{
      active:true,kind:'Physical',phase:'Moving',physicalGoal:'Wash',durationTicks:4,
      hasTargetGrid:true,targetGridX:979,targetGridY:-1168,directNaturalWaterSource:true,
    }});
    const wash={...approach,gridY:-1168,presentation:{...approach.presentation,
      phase:'Interacting',durationTicks:3}};
    const idle={...wash,presentation:{active:false,kind:'None',phase:'Idle'}};
    for(const now of [1150,1725,2210]){
      const motion=new FieldResidentMotion(true);
      motion.frame(approach,979,-1167,now-80);
      const first=motion.frame(wash,979,-1168,now);
      assert.deepEqual({pose:first.pose,step:first.step,facing:first.facing},
        {pose:'wash',step:0,facing:'N'});
      const same=motion.frame(wash,979,-1168,now+300);
      assert.equal(same.step,300/1150);
      assert.deepEqual(motion.frame(wash,979,-1168,now+300),same);
      const nextTick={...wash,presentation:{...wash.presentation,durationTicks:2}};
      assert.equal(motion.frame(nextTick,979,-1168,now+600).step,600/1150);
      assert.equal(motion.frame(idle,979,-1168,now+660).pose,'idle');
      assert.equal(motion.frame({...idle,gridY:-1167},979,-1167,now+700).pose,'walk');
      motion.reset();
      const restored={...wash,presentation:{...wash.presentation,durationTicks:1}};
      assert.equal(motion.frame(restored,979,-1168,now-340).step,0);
    }
  });

  test('F2a Core-reported sleep/work pose is not inferred from idle or unsupported behavior',()=>{
    const sleep=r('sleep',{presentation:{active:true,phase:'Interacting',
      kind:'Physical',physicalGoal:'Sleep'}});
    const work=r('work',{presentation:{active:true,phase:'Interacting',
      kind:'Civilization',civilizationIntent:'Craft',facilityAction:'Work',
      facilityId:'real-facility',hasTargetGrid:true,targetGridX:5,targetGridY:5}});
    const absent=r('nope',{presentation:{active:false,phase:'Interacting',
      kind:'Civilization'}});
    const tracker=new FieldResidentMotion();
    assert.equal(tracker.frame(sleep,5,5,100).pose,'sleep');
    assert.equal(tracker.frame(work,5,5,100).pose,'build');
    assert.equal(tracker.frame(absent,5,5,100).pose,'idle');
    tracker.prune([sleep]);
    assert.equal(tracker.size,1);
  });

  test('G06 active FirePit ignition faces only its in-range Core target',()=>{
    // Natural seed 42: #1 m12571, token 441, operational FirePit #11
    // lies NW of the actor. m12572 settles/ignites and has no active pose.
    const p={active:true,kind:'Civilization',phase:'Interacting',
      civilizationIntent:'Craft',civilizationTechnique:'FireMaking',
      facilityAction:'Ignite',facilityId:'11',facilityKind:'FirePit',
      hasTargetGrid:true,targetGridX:-583,targetGridY:-1043,
      contextActionToken:'441',issuedMinute:12570,durationTicks:6};
    const pit={id:'11',kind:'FirePit',state:'Operational',active:true,
      lit:false,fuelUnits:2,gridX:-583,gridY:-1043};
    const actor=(change={},pos={})=>r('1',{gridX:-582,gridY:-1042,
      ...pos,presentation:{...p,...change}});
    const draw=(motion,resident,at=1000,world={available:true,minute:12571,facilities:[pit]},
      minute=12571,x=resident.gridX,y=resident.gridY)=>motion.frame(resident,x,y,at,
      undefined,undefined,undefined,world,minute);
    const start=()=>new FieldResidentMotion(true);
    const m=start();
    assert.deepEqual(draw(m,actor()),{facing:'NW',pose:'work',step:1000/1400,tool:null});
    for(const invalid of [
      {id:'12'},{kind:'Furnace'},{gridY:-1044},{state:'Planned'},
      {active:false},{lit:true},{fuelUnits:0},
    ]) {
      assert.equal(draw(start(),actor(),1000,{available:true,minute:12571,
        facilities:[{...pit,...invalid}]}).facing,'S');
    }
    for(const invalid of [
      {contextActionToken:'0'},{contextActionToken:undefined},{issuedMinute:12451},
      {facilityAction:'Fuel'},{civilizationTechnique:'CopperSmelting'},
    ]) assert.equal(draw(start(),actor(invalid)).facing,'S');
    assert.equal(draw(start(),actor({},{gridX:-581})).facing,'S','authoritative actor out of range');
    assert.equal(draw(start(),actor(),1000,undefined,12571,-581,-1042).facing,'S','drawn footpoint out of range');
    assert.equal(draw(start(),actor(),1000,{available:true,minute:12569,facilities:[pit]}).facing,'S');
    assert.equal(draw(start(),actor(),1000,{available:false,minute:12571,facilities:[pit]}).facing,'S');
    const approach=start();
    draw(approach,actor({phase:'Moving'},{gridX:-580}),930);
    const backStep=draw(approach,actor({phase:'Moving'},{gridX:-579}),1000);
    assert.equal(backStep.pose,'walk');
    assert.equal(backStep.facing,'E','actual walking still wins over target direction');
    const done=draw(m,actor({facilityAction:'None',contextActionToken:'0',durationTicks:0}),1060,
      {available:true,minute:12572,facilities:[{...pit,lit:true}]},12572);
    assert.equal(done.pose,'idle');
    assert.equal(done.facing,'S','completion does not resume the temporary work direction');
  });

  test('G06 Hunt posture requires live exact nearby prey and a pending interaction',()=>{
    const {residentHuntPrey}=source('render/resident-hunt-presentation.ts');
    const {resolveResidentSemanticMotion}=source('render/resident-semantic-motion.ts');
    const presentation={active:true,kind:'Civilization',phase:'Interacting',
      civilizationIntent:'Hunt',civilizationResourceNode:'18446744073709551615',
      contextActionToken:'5',hasTargetGrid:true,targetGridX:17,targetGridY:16};
    const resident=r('hunter',{presentation});
    const prey={id:'0:0:'+presentation.civilizationResourceNode,species:'Hare',gridX:17,gridY:16};
    const motion=new FieldResidentMotion();
    assert.equal(residentHuntPrey(resident,[prey]),prey);
    assert.deepEqual(motion.frame(resident,16,16,0,undefined,[prey]),
      {facing:'E',pose:'huntWatch',step:0,tool:null});
    const resolve=(p,nearbyHuntPrey,moving=false)=>
      resolveResidentSemanticMotion(p,{moving,nearbyResident:false,nearbyHuntPrey});
    assert.equal(resolve(presentation,true),'huntWatch');
    assert.equal(resolve(presentation,false),'idle');
    assert.equal(resolve(presentation,true,true),'walk');
    for(const specimen of [undefined,{...prey,id:'0:0:4'},{...prey,id:'-0:0:'+presentation.civilizationResourceNode},{...prey,id:'0:00:'+presentation.civilizationResourceNode},{...prey,species:'Tiger'},
      {...prey,gridY:18},{...prey,gridX:Infinity}])
      assert.equal(motion.frame(resident,16,16,1400,undefined,[specimen].filter(Boolean)).pose,'idle');
    assert.equal(residentHuntPrey(resident,[prey,{...prey,id:'-1:1:'+presentation.civilizationResourceNode}]),undefined);
    assert.equal(residentHuntPrey(resident,[{...prey,id:presentation.civilizationResourceNode}]),undefined);
    for(const change of [{active:false},{phase:'Moving'},{civilizationIntent:'Explore'},
      {contextActionToken:'0'}, {contextActionToken:'18446744073709551616'},
      {hasTargetGrid:false},{targetGridX:20}])
      assert.equal(motion.frame({...resident,presentation:{...presentation,...change}},
        16,16,1400,undefined,[prey]).pose,'idle');
    assert.equal(resolve({...presentation,civilizationIntent:'Explore'},true),'idle');
    assert.equal(motion.frame(resident,15,16,1500,undefined,[prey]).pose,'walk');
    assert.equal(motion.frame(resident,15,16,2200,undefined,[prey]).pose,'idle');
    const {ctx,calls}=visualContext();
    const rigCalls=[];
    drawFieldResident(ctx,resident,100,200,46,62,{facing:'E',pose:'huntWatch',step:.5},
      {rigResidentsEnabled:true,drawRigResident:(_ctx,_female,_wrap,facing,pose)=>{
        rigCalls.push([facing,pose]);return true;
      }});
    assert.deepEqual(rigCalls,[['E','idle']]);
    assert.ok(calls.some(c=>c.name==='transform' && c.args[3]<.85
      && c.args[4]===0 && c.args[5]===0),'Hunt stance must lower the same grounded body');
  });

  test('G06 private field rest is limited to a confirmed actual sanitation contact',()=>{
    const presentation={active:true,kind:'Physical',phase:'Interacting',
      physicalGoal:'UseToilet',hasTargetGrid:true,targetGridX:16,targetGridY:16,durationTicks:1};
    const emergency={...presentation,emergencyFallback:true};
    const designated={...presentation,designatedSanitationSite:true,sanitationSiteId:'17'};
    const facility={...presentation,hasObjectTarget:true,objectId:'9',objectKind:'Toilet'};
    const site={id:'17',active:true,kind:'DesignatedArea',gridX:16,gridY:16};
    const toilet={id:'9',kind:'Toilet',gridX:16,gridY:16,reservedById:'adult'};
    const snapshot={available:true,sanitationSites:[site],smartObjects:[toilet]};
    const frame=(p,snap=undefined,x=16,at={})=>new FieldResidentMotion()
      .frame(r('adult',{presentation:p,...at}),x,16,2000,undefined,undefined,snap);
    const rest={facing:'S',pose:'restLow',step:0,tool:null};
    assert.deepEqual(frame(emergency),rest);
    assert.deepEqual(frame(designated,snapshot),rest);
    assert.deepEqual(frame(designated,{available:true,sanitationSites:[{...site,kind:'DugPit'}]}),rest);
    assert.deepEqual(frame(facility,snapshot),rest);
    for(const bad of [
      frame(presentation), frame({...emergency,active:false}),frame({...emergency,phase:'Moving'}),
      frame({...emergency,durationTicks:0}),frame({...emergency,durationTicks:NaN}),
      frame({...emergency,hasTargetGrid:false}),frame({...emergency,targetGridX:NaN}),
      frame({...emergency,targetGridX:17}),frame(emergency,undefined,19),
      frame(emergency,undefined,16,{gridX:17}),frame(emergency,undefined,16,{alive:false}),
      frame(designated),frame(designated,{...snapshot,available:false}),
      frame(designated,{available:true,sanitationSites:[{...site,active:false}]}),
      frame(designated,{available:true,sanitationSites:[{...site,id:'22'}]}),
      frame(designated,{available:true,sanitationSites:[{...site,gridX:17}]}),
      frame(facility),frame({...facility,objectKind:'Sink'},snapshot),
      frame(facility,{available:true,smartObjects:[{...toilet,reservedById:'other'}]}),
      frame(facility,{available:true,smartObjects:[{...toilet,id:'8'}]}),
      frame(facility,{available:true,smartObjects:[{...toilet,gridX:20}]}),
    ]) assert.equal(bad.pose,'idle');
    // An observed final one-cell step must not hide the only active minute.
    for(const [contact,objects] of [[emergency,undefined],[designated,snapshot],[facility,snapshot]]){
      const motion=new FieldResidentMotion();
      const arrive=r('adult',{presentation:contact});
      const from={...arrive,gridX:15,presentation:{...contact,phase:'Moving'}};
      motion.frame(from,15,16,1000,undefined,undefined,objects);
      const pose=motion.frame(arrive,16,16,1060,undefined,undefined,objects);
      assert.equal(pose.pose,'restLow');
      assert.equal(pose.step,0);
      assert.equal(pose.facing,'E','keep actual arrival heading');
      const idle={...arrive,presentation:{active:false,phase:'Idle',kind:'None'}};
      assert.equal(motion.frame(idle,16,16,1120).pose,'idle','the pose must not outlive Core');
      assert.equal(motion.frame({...idle,gridX:17},17,16,1180).pose,'walk','next displacement still walks');
    }
    for(const [invalid,objects] of [[presentation,undefined],[designated,undefined],
      [facility,{available:true,smartObjects:[{...toilet,reservedById:'other'}]}],
      [{...emergency,durationTicks:0},undefined],[{...emergency,targetGridX:17},undefined]]){
      const motion=new FieldResidentMotion(), arrive=r('adult',{presentation:invalid});
      motion.frame({...arrive,gridX:15},15,16,1000,undefined,undefined,objects);
      assert.equal(motion.frame(arrive,16,16,1060,undefined,undefined,objects).pose,'walk',
        'unverified contact cannot cancel an actual observed step');
    }
    const motion=new FieldResidentMotion(), live=r('adult',{presentation:emergency});
    assert.deepEqual(motion.frame(live,16,16,3000),rest);
    assert.deepEqual(motion.frame(live,16,16,80000),rest,'no wall-clock action or repetitive gesture');
    assert.equal(motion.frame({...live,presentation:{...emergency,durationTicks:0}},16,16,3000).pose,'idle',
      'fresh authoritative state can exit the posture even in a frozen frame');
  });

  test('G06 private posture stays on the same footpoint and never falls back to unrelated artwork',()=>{
    const resident=r('adult');
    const {ctx,calls}=visualContext(), draws=[];
    drawFieldResident(ctx,resident,100,200,46,62,{facing:'S',pose:'restLow',step:0},
      {rigResidentsEnabled:true,drawRigResident:(_ctx,_female,_wrap,facing,pose)=>{
        draws.push([facing,pose]);return false;
      },drawResidentFrame:()=>{throw Error('wrong fallback artwork');}});
    assert.deepEqual(draws,[['S','idle']]);
    assert.ok(calls.some(c=>c.name==='scale' && c.args[0]===1 && c.args[1]===.76));
    assert.deepEqual(calls.filter(c=>c.name==='translate').map(c=>c.args),[[100,200]]);
    assert.equal(calls.at(-1).name,'restore');
  });

  test('G06 portable repair requires the exact live local token and owned physical instance',()=>{
    const artifact={id:'123',designId:'456',durability:.01,parts:[{material:'Flint'}]};
    const presentation={active:true,kind:'Civilization',phase:'Interacting',
      civilizationIntent:'Experiment',civilizationExperiment:'RepairArtifact',
      contextActionToken:'18446744073709551615',civilizationResourceNode:artifact.id,
      civilizationMaterial:'Flint',hasTargetGrid:false,facilityAction:'None',facilityId:'0'};
    const repairer=r('repairer',{presentation,civilization:{invention:{artifacts:[artifact]}}});
    const {residentPortableRepair}=source('render/resident-portable-repair.ts');
    const draw=(resident,t=1000)=>new FieldResidentMotion().frame(resident,16,16,t);
    assert.ok(residentPortableRepair(repairer));
    assert.equal(draw(repairer).pose,'work');
    assert.equal(draw(repairer).tool,null,'repair is not equipment or prop authority');
    for(const mutation of [
      {active:false},{phase:'Moving'},{phase:'Idle'},{civilizationIntent:'Craft'},
      {civilizationExperiment:undefined},{civilizationExperiment:'ComposeMaterials'},
      {civilizationExperiment:'ReadArtifactRecord'},{civilizationExperiment:'HeatWithArtifact'},
      {contextActionToken:'0'},{contextActionToken:'18446744073709551616'},
      {civilizationResourceNode:artifact.designId},{civilizationResourceNode:'999'},
      {civilizationMaterial:'Stone'},{hasTargetGrid:true,targetGridX:16,targetGridY:16},
      {hasObjectTarget:true},{facilityId:'19'},{facilityAction:'Repair'},
    ]){
      const other={...repairer,presentation:{...presentation,...mutation}};
      assert.equal(residentPortableRepair(other),false);
      if(mutation.civilizationIntent!=='Craft')assert.equal(draw(other).pose,'idle');
    }
    for(const other of [{...repairer,alive:false},{...repairer,civilization:undefined},
      {...repairer,civilization:{invention:{artifacts:[{...artifact,durability:NaN}]}}},
      {...repairer,civilization:{invention:{artifacts:[{...artifact,parts:[]}]}}}]){
      assert.equal(residentPortableRepair(other),false);
      assert.equal(draw(other).pose,'idle');
    }
    const tracking=new FieldResidentMotion();
    assert.equal(tracking.frame(repairer,16,16,1110).pose,'work');
    assert.equal(tracking.frame(repairer,16.5,16,1200).pose,'walk');
    assert.equal(tracking.frame(repairer,16.5,16,2000).pose,'work');
    assert.equal(tracking.frame({...repairer,presentation:{...presentation,contextActionToken:'0'}},16.5,16,2100).pose,'idle');
    const {ctx,calls}=visualContext(), draws=[];
    drawFieldResident(ctx,repairer,100,200,46,62,draw(repairer),
      {rigResidentsEnabled:true,drawRigResident:(_ctx,_female,_wrap,_facing,pose)=>{
        draws.push(pose);return true;
      }});
    assert.deepEqual(draws,['work']);
    assert.deepEqual(calls.filter(c=>c.name==='translate').map(c=>c.args),[[100,200]]);
  });

  test('D14 plant food travels with a paid-inventory Store attempt, not a completed deposit',()=>{
    // Public c1ff5c12, seed 874213954/gen4: real resident #1, m4906→4907,
    // followed by m4930→4931 settlement (5→3 owned, 1→3 deposited).
    const p={active:true,kind:'Civilization',phase:'Moving',civilizationIntent:'Store',
      civilizationItem:'RawMaterial',civilizationMaterial:'PlantFood',civilizationQuantity:2,
      facilityAction:'None',civilizationStorage:'1',contextActionToken:'179',issuedMinute:4905,
      durationTicks:3,hasTargetGrid:true,targetGridX:976,targetGridY:-1139};
    const world={available:true,minute:4906,storages:[{id:'1',gridX:976,gridY:-1139}]};
    const resident=(gridX,gridY=-1132,extra={},quantities=[4,1])=>r('1',{gridX,gridY,
      lifeStage:'Adult',sex:'Male',presentation:{...p,...extra},civilization:{inventory:
        quantities.map(quantity=>({item:'RawMaterial',material:'PlantFood',quantity}))}});
    const at=(m,a,minute,t,w=world,x=a.gridX)=>m.frame(a,x,a.gridY,t,undefined,undefined,undefined,w,minute);
    const travel=new FieldResidentMotion(true),first=resident(984),next=resident(983);
    assert.equal(at(travel,first,4906,1000).plantFoodCargo,undefined,'issued intent alone');
    const frame=at(travel,next,4907,1080);
    assert.equal(frame.pose,'walk');
    assert.equal(frame.plantFoodCargo,true,'real same-token step and verified inventory');
    assert.equal(at(travel,next,4907,1100).plantFoodCargo,true,'same sample during walk pulse');
    assert.equal(at(travel,next,4908,1120).plantFoodCargo,true,'same proven task on a bridged walk frame');
    assert.equal(at(travel,next,4908,1800).plantFoodCargo,undefined,'no load after the common walk pose ends');
    const stationary=new FieldResidentMotion(true);at(stationary,first,4905,1000);
    assert.equal(at(stationary,first,4906,1080).plantFoodCargo,undefined,'stationary intent is still not a step');
    for(const [after,minute] of [[resident(983,-1132,{phase:'Waiting'}),4908],
      [resident(983,-1132,{contextActionToken:'180'}),4908],
      [resident(983,-1132,{contextActionToken:'0'}),4908],[resident(983,-1132,{},[1]),4908],
      [resident(983),4909]]) {
      const track=new FieldResidentMotion(true);at(track,first,4906,1000);at(track,next,4907,1080);
      assert.equal(at(track,after,minute,1160).plantFoodCargo,undefined,'release, replaced task, short inventory, or skipped clock');
    }
    const settle=new FieldResidentMotion(true);
    at(settle,resident(977,-1137),4930,4000);
    const done=resident(977,-1138,{contextActionToken:'0',phase:'Interacting',durationTicks:0,issuedMinute:4930},[3]);
    assert.equal(at(settle,done,4931,4080).plantFoodCargo,undefined,'remaining owned food is not in-transit');
    for(const [other,when,w,displayX] of [
      [resident(983,-1132,{contextActionToken:'180'}),4907,world,983],
      [resident(983,-1132,{civilizationMaterial:'Water'}),4907,world,983],
      [resident(983,-1132,{civilizationIntent:'Retrieve'}),4907,world,983],
      [resident(983,-1132,{durationTicks:0}),4907,world,983],
      [resident(983,-1132,{},[1]),4907,world,983],
      [next,4906,world,983],[next,4904,world,983],[next,4907,world,983.5],
      [next,4907,{...world,minute:4904},983],[next,4907,{...world,minute:4908},983],
      [next,4907,{...world,minute:undefined},983],
      [next,4907,{available:true,storages:[{id:'1',gridX:976,gridY:-1138}]},983],
      [resident(970),4907,world,970],
    ]){
      const m=new FieldResidentMotion(true);at(m,first,4906,1000);
      assert.equal(at(m,other,when,1080,w,displayX).plantFoodCargo,undefined);
    }
    for(const [ready,hasGrip] of [[true,true],[true,false],[false,true]]){
      const {ctx,calls}=visualContext();
      drawFieldResident(ctx,next,80,120,52,66,frame,{rigResidentsEnabled:true,
        drawRigResident:(_c,_f,_w,_dir,pose,_phase,_width,_height,_age,_mat,_palette,detail)=>{
          if(pose==='walk'){assert.equal(detail.carry,true);if(hasGrip)detail.grip([9,-58]);}
          return ready;
        }});
      assert.equal(calls.some(c=>c.name==='fill'&&c.fillStyle==='#648448'),ready&&hasGrip);
      assert.deepEqual(calls.find(c=>c.name==='translate').args,[80,120]);
    }
  });

  test('G06 field shows Wood cargo only over actual movement under the same verified Store token',()=>{
    const p={active:true,kind:'Civilization',phase:'Moving',civilizationIntent:'Store',
      civilizationMaterial:'Wood',civilizationItem:'RawMaterial',civilizationQuantity:3,civilizationStorage:'42',
      contextActionToken:'5',issuedMinute:480,hasTargetGrid:true,targetGridX:25,targetGridY:16};
    const resident=r('carrier',{presentation:p,civilization:{inventory:[
      {item:'RawMaterial',material:'Wood',quantity:3},
    ]}});
    const cargoWorld={available:true,storages:[{id:'42',gridX:25,gridY:16,totalUnits:0,inventory:[]}]};
    const at=(m,r,x,t,world=cargoWorld,minute=481)=>m.frame(r,x,16,t,undefined,undefined,undefined,world,minute);
    const motion=new FieldResidentMotion();
    assert.equal(at(motion,resident,16,1000).woodCargo,undefined);
    const active=at(motion,resident,16.5,1120);
    assert.equal(active.pose,'walk');
    assert.equal(active.woodCargo,true);
    assert.equal(at(motion,resident,16.5,1200).woodCargo,true,'existing travel pulse can persist');
    assert.equal(at(motion,resident,16.5,1500).woodCargo,undefined,'no stale motion');
    assert.equal(at(motion,resident,20,1520).woodCargo,undefined,'teleport is not cargo travel');
    const wrongArms=[
      [{...resident,presentation:{...p,contextActionToken:'6'}},cargoWorld,481],
      [{...resident,presentation:{...p,contextActionToken:'0'}},cargoWorld,481],
      [{...resident,presentation:{...p,phase:'Interacting'}},cargoWorld,481],
      [{...resident,presentation:{...p,civilizationIntent:'Retrieve'}},cargoWorld,481],
      [{...resident,presentation:{...p,civilizationQuantity:4}},cargoWorld,481],
      [{...resident,presentation:{...p,civilizationMaterial:'Stone'}},cargoWorld,481],
      [{...resident,presentation:{...p,civilizationItem:'FuelBundle'}},cargoWorld,481],
      [{...resident,civilization:{inventory:[{item:'Other',material:'Wood',quantity:9}]}},cargoWorld,481],
      [resident,{available:true,storages:[{...cargoWorld.storages[0],id:'43'}]},481],
      [resident,{available:true,storages:[{...cargoWorld.storages[0],gridX:26}]},481],
      [resident,{available:false,storages:cargoWorld.storages},481],
      [resident,cargoWorld,479],
    ];
    for(const [other,world,minute] of wrongArms){
      const candidate=new FieldResidentMotion();
      at(candidate,resident,16,1000);
      const next=at(candidate,other,16.5,1120,world,minute);
      assert.equal(next.pose,'walk');
      assert.equal(next.woodCargo,undefined);
    }
    const painted=[];
    for(const atlasReady of [true,false]){
      const {ctx,calls}=visualContext();
      drawFieldResident(ctx,resident,80,120,52,66,active,{rigResidentsEnabled:true,
        drawRigResident:(_ctx,_female,_wrap,_facing,pose)=>{painted.push(pose);return atlasReady;}});
      assert.deepEqual(calls.find(c=>c.name==='translate').args,[80,120],'do not move resident footpoint');
      assert.equal(calls.some(c=>c.name==='fillRect'&&c.fillStyle==='#684733'),atlasReady,
        'no detached cargo on a frame whose real body could not paint');
    }
    assert.deepEqual(painted,['walk','walk','idle']);
  });

  test('G08 field carries real Wood only while walking under an active construction delivery token',()=>{
    // Seed 874213954, v4 public Core, resident 2 at m800→801, pending token 35.
    const p={active:true,kind:'Civilization',phase:'Moving',civilizationIntent:'Craft',
      facilityAction:'DeliverMaterial',facilityId:'1',facilityKind:'PrimitiveStorage',
      civilizationMaterial:'Wood',civilizationItem:'RawMaterial',civilizationQuantity:2,civilizationStorage:'0',
      contextActionToken:'35',issuedMinute:795,hasTargetGrid:true,targetGridX:976,targetGridY:-1139};
    const site={id:'1',kind:'PrimitiveStorage',state:'Planned',gridX:976,gridY:-1139,
      requirements:[{material:'Wood',required:4,delivered:0},{material:'Fiber',required:2,delivered:0}]};
    const world={available:true,facilities:[site]};
    const resident=r('2',{gridX:982,gridY:-1151,presentation:p,civilization:{inventory:[
      {item:'RawMaterial',material:'Wood',quantity:3},
    ]}});
    const at=(m,x,t,patch={},w=world,minute=801,override={})=>m.frame(
      {...resident,gridX:x,presentation:{...p,...patch},...override},x,-1151,t,
      undefined,undefined,undefined,w,minute);
    const motion=new FieldResidentMotion();
    assert.equal(at(motion,982,1000).woodCargo,undefined,'a token alone is not travel');
    const moving=at(motion,981,1120);
    assert.equal(moving.pose,'walk');
    assert.equal(moving.woodCargo,true);
    const {ctx,calls}=visualContext();
    drawFieldResident(ctx,resident,80,120,52,66,moving,{rigResidentsEnabled:true,drawRigResident:()=>true});
    assert(calls.some(c=>c.name==='fillRect'&&c.fillStyle==='#684733'),'existing cargo silhouette paints');
    assert.equal(at(motion,980,1170,{phase:'Interacting'}).woodCargo,undefined,'arrival stops the overlay even during a final stride');
    for(const patch of [
      {active:false},{phase:'Idle'},{contextActionToken:'0'},{contextActionToken:'36'},
      {contextActionToken:'18446744073709551616'},{issuedMinute:802},
      {facilityAction:'Work'},{facilityAction:'None'},{facilityId:'0'},{facilityId:'2'},
      {facilityKind:'Shelter'},{civilizationIntent:'Experiment'},
      {civilizationQuantity:0},{civilizationQuantity:4},{civilizationQuantity:2.5},
      {civilizationMaterial:'Fiber'},{civilizationItem:'FuelBundle'},
      {hasTargetGrid:false},{targetGridX:975},
    ]) {
      const m=new FieldResidentMotion();
      at(m,982,1000);
      assert.equal(at(m,981,1120,patch).woodCargo,undefined,JSON.stringify(patch));
    }
    const disqualifiedSite=[
      {state:'Operational'},{state:'Ruined'},{gridY:-1140},{kind:'Shelter'},{id:'2'},
      {requirements:[]},{requirements:[{material:'Wood',required:4,delivered:4}]},
    ];
    for(const nextWorld of [undefined,{available:false,facilities:[site]},{available:true,facilities:[]},
      ...disqualifiedSite.map(patch=>({available:true,facilities:[{...site,...patch}]}))]){
      const m=new FieldResidentMotion();
      at(m,982,1000);
      assert.equal(at(m,981,1120,{},nextWorld??{available:true}).woodCargo,undefined);
    }
    for(const override of [{alive:false},{hasPosition:false},{lifeStage:'Baby'},
      {civilization:{inventory:[{item:'RawMaterial',material:'Wood',quantity:1}]}}]){
      const m=new FieldResidentMotion();
      at(m,982,1000);
      assert.equal(at(m,981,1120,{},world,801,override).woodCargo,undefined);
    }
    const staleMotion=new FieldResidentMotion();
    at(staleMotion,982,1000);
    assert.equal(at(staleMotion,970,1110).woodCargo,undefined,'teleport is not cargo travel');
    const completed=new FieldResidentMotion();
    at(completed,982,1000);
    assert.equal(at(completed,981,1120).woodCargo,true);
    assert.equal(at(completed,981,1140,{}, {...world,facilities:[{...site,state:'Operational'}]}).woodCargo,
      undefined,'the site no longer qualifies even without a new position sample');
  });

  test('G06 shows paid-input copper furnace cargo only on actual same-directive steps',()=>{
    // Exact deployed Core seed121221 v4 m487/494, actor #1, Furnace #2. At
    // m499 inventory is paid and the charge token disappears. No browser grant.
    const p={active:true,kind:'Civilization',phase:'Moving',civilizationIntent:'Craft',
      facilityAction:'LoadSmeltCharge',facilityId:'2',facilityKind:'Furnace',
      civilizationTechnique:'CopperSmelting',civilizationMaterial:'CopperOre',
      civilizationItem:'RawMaterial',civilizationQuantity:2,contextActionToken:'1',
      durationTicks:5,issuedMinute:480,hasTargetGrid:true,targetGridX:-954,targetGridY:-157};
    const inventory=[
      {item:'RawMaterial',material:'CopperOre',quantity:2},
      {item:'RawMaterial',material:'Charcoal',quantity:2},
    ];
    const site={id:'2',kind:'Furnace',state:'Operational',active:true,
      gridX:-954,gridY:-157,lit:false,oreUnits:0,fuelUnits:0};
    const world={available:true,facilities:[site]};
    const actor=(y,patch={},override={})=>r('1',{gridX:-953,gridY:y,
      presentation:{...p,...patch},civilization:{inventory},...override});
    const at=(m,y,t,minute,patch={},w=world,override={},x=-953)=>
      m.frame(actor(y,patch,override),x,y,t,undefined,undefined,undefined,w,minute);

    const motion=new FieldResidentMotion();
    assert.equal(at(motion,-150,1000,487).copperChargeCargo,undefined,'a planned token is not travel');
    assert.equal(at(motion,-150,1030,488).copperChargeCargo,undefined,'no observed displacement');
    const moving=at(motion,-151,1120,489);
    assert.equal(moving.pose,'walk');
    assert.equal(moving.copperChargeCargo,true);
    assert.equal(moving.woodCargo,undefined);
    assert.equal(at(motion,-151,1170,490).copperChargeCargo,true,'existing short real-step pulse');
    assert.equal(at(motion,-151,1500,491).copperChargeCargo,undefined,'stale step expires');
    const settled=new FieldResidentMotion();
    at(settled,-150,1000,487);
    assert.equal(at(settled,-151,1120,489).copperChargeCargo,true);
    assert.equal(at(settled,-152,1170,499,{phase:'Interacting',facilityAction:'None',
      facilityId:'0',contextActionToken:'0',durationTicks:0},world,{civilization:{inventory:[]}}).copperChargeCargo,undefined);

    for(const change of [
      {phase:'Idle'},{active:false},{civilizationIntent:'Gather'},{contextActionToken:'0'},
      {contextActionToken:'9'},{contextActionToken:'18446744073709551616'},
      {facilityAction:'Ignite'},{facilityAction:'CollectMetal'},{facilityId:'3'},
      {facilityKind:'FirePit'},{civilizationTechnique:'TinSmelting'},{civilizationMaterial:'TinOre'},
      {civilizationItem:'CraftedTool'},{civilizationQuantity:0},{civilizationQuantity:1},
      {civilizationQuantity:2.5},{civilizationQuantity:3},{hasTargetGrid:false},
      {targetGridX:-955},{durationTicks:0},{issuedMinute:490},
    ]){
      const m=new FieldResidentMotion();
      at(m,-150,1000,487);
      assert.equal(at(m,-151,1120,489,change).copperChargeCargo,undefined,JSON.stringify(change));
    }
    for(const change of [
      {active:false},{state:'Planned'},{gridX:-955},{lit:true},
      {oreUnits:2},{fuelUnits:2},{id:'3'},{kind:'FirePit'},
    ]){
      const m=new FieldResidentMotion();
      at(m,-150,1000,487);
      assert.equal(at(m,-151,1120,489,{}, {available:true,facilities:[{...site,...change}]}).copperChargeCargo,undefined);
    }
    for(const change of [
      {alive:false},{hasPosition:false},{lifeStage:'Baby'},{civilization:undefined},
      {civilization:{inventory:[inventory[0]]}},
      {civilization:{inventory:[{...inventory[0],quantity:1},inventory[1]]}},
    ]){
      const m=new FieldResidentMotion();
      at(m,-150,1000,487);
      assert.equal(at(m,-151,1120,489,{},world,change).copperChargeCargo,undefined);
    }
    for(const [next,minute,renderX] of [[-151,487,-953],[-151,486,-953],
      [-159,489,-953],[-151,489,-951]]){
      const m=new FieldResidentMotion();
      at(m,-150,1000,487);
      assert.equal(at(m,next,1120,minute,{},world,{},renderX).copperChargeCargo,undefined);
    }
    for(const atlasReady of [true,false]){
      const {ctx,calls}=visualContext();
      drawFieldResident(ctx,actor(-151),80,120,52,66,moving,
        {rigResidentsEnabled:true,drawRigResident:()=>atlasReady});
      assert.deepEqual(calls.find(c=>c.name==='translate').args,[80,120],'real footpoint stays fixed');
      assert.equal(calls.some(c=>c.name==='fill'&&c.fillStyle==='#8e684b'),atlasReady);
      assert.equal(calls.some(c=>c.name==='fill'&&c.fillStyle==='#393a34'),atlasReady);
    }
  });

  function visualContext(){
    const calls=[];
    const ctx={globalAlpha:1};
    for(const name of ['save','restore','translate','scale','rotate','transform',
      'clearRect','fillRect','fillText','strokeText','beginPath','moveTo',
      'lineTo','quadraticCurveTo','closePath','fill','stroke','arc',
      'ellipse','strokeRect']) ctx[name]=(...args)=>calls.push({
        name,args,fillStyle:ctx.fillStyle,strokeStyle:ctx.strokeStyle,
      });
    return {ctx,calls};
  }

  test('F2a actual front/back/side and walking/working/sleeping art use different poses',()=>{
    const x=r('art-guid',{genetics:{skinTone:.6,hairPigment:.2}});
    const palette=fieldResidentPalette(x);
    const actions=['idle','walk','work','sleep'];
    const views={};
    for(const facing of ['N','NE','E','SE','S','SW','W','NW']){
      const {ctx,calls}=visualContext();
      drawFieldResident(ctx,x,70,95,50,75,{facing,pose:'idle',step:0});
      const faceMarks=calls.filter(c=>c.name==='ellipse'&&c.args[2]<4);
      views[facing]={
        faceMarks:faceMarks.length,
        ellipse:calls.filter(c=>c.name==='ellipse').length,
        translate:calls.filter(c=>c.name==='translate').length,
      };
      assert.equal(calls[0].name,'save');
      assert.equal(calls.at(-1).name,'restore');
      assert.ok(calls.some(c=>c.fillStyle===palette.outfit));
      assert.ok(calls.some(c=>c.fillStyle===palette.hair));
    }
    assert.ok(views.N.faceMarks<views.S.faceMarks,
      'back and front are still the same face icon');
    assert.ok(views.E.faceMarks<views.S.faceMarks,
      'profile must not have two forward eyes');
    for(const pose of actions){
      const {ctx,calls}=visualContext();
      drawFieldResident(ctx,x,70,95,50,75,{facing:'S',pose,step:.3});
      assert.ok(calls.length>20,pose);
      assert.equal(calls.at(-1).name,'restore');
    }
  });

  test('F2a live field renderer draws unique Core actor not a duplicated decorative citizen sprite',()=>{
    const terrain=windowOf([chunk(0,0,'None',.5,{forestCoverage01:0})],
      0,0,'live-characters');
    const resident=r('render-test',{gridX:16,gridY:16});
    const {ctx,calls}=visualContext();
    const drawn=[];
    const painter={draw:(_ctx,name)=>{drawn.push(name);return true;}};
    const continuity=new ResidentContinuity();
    const motion=new FieldResidentMotion();
    const options={
      terrain,residents:[resident],civilization:{available:false},
      centerX:0,centerY:0,zoom:1,selectedResidentId:resident.id,
    };
    const before=JSON.stringify(options);
    const first=paintFieldWorld(ctx,{
      width:700,height:450,zoom:1,centerChunkX:0,centerChunkY:0,
    },options,continuity,painter,motion,1000);
    assert.equal(first.result,undefined);
    assert.equal(first.markers.filter(m=>m.kind==='resident').length,1);
    assert.equal(first.sprites.citizen_f,1);
    assert.equal(drawn.includes('citizen_f'),false,
      'full actor portrait was drawn instead of individual F2 puppet');
    assert.ok(calls.some(c=>c.name==='scale'));
    assert.equal(JSON.stringify(options),before,'field motion mutated Core observation');
    const selectedRing=calls.filter(c=>c.name==='stroke');
    assert.ok(selectedRing.length>=1);
  });

  test('D05 field sleep separates a ground-only sleeper, painted prone rig and a same-cell standing resident',()=>{
    const {ctx}=visualContext();
    const canvas={width:390,height:844,getContext:()=>ctx,
      getBoundingClientRect:()=>({left:0,top:0,width:390,height:844})};
    const renderer=new FieldObserverRenderer(canvas,new ResidentContinuity(),()=>{});
    try {
      const resident=r('sleep-atlas-contact',{name:'Hayun',sex:'Male',lifeStage:'Adult',
        genetics:{heightPotential:1}});
      const neighbor=r('same-cell-neighbor',{name:'Yerin',sex:'Female',lifeStage:'Adult'});
      const terrain=windowOf([chunk(0,0,'None',.5)],0,0,'sleep-rig-fallback');
      const options={terrain,civilization:{available:false},centerX:0,centerY:0,zoom:6.1,
        paused:true,residentCloseup:true,selectedResidentId:resident.id};
      const sleep={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Sleep',
        hasTargetGrid:true,targetGridX:16,targetGridY:16};
      const poses=[];
      let sleepReady=false;
      renderer.atlas.drawRigResident=(_ctx,female,_wrapped,facing,pose)=>{
        if(!female)poses.push([pose,facing]);
        return pose==='idle'||(pose==='sleep'&&sleepReady);
      };
      const show=(presentation, others=[])=>{
        poses.length=0;
        renderer.resetMotion();
        renderer.draw({...options,residents:[{...resident,presentation},...others]});
        return renderer.last.markers.find(marker=>marker.id===resident.id);
      };
      const standing=show(undefined);
      const palette=fieldResidentPalette(resident);
      // An opaque pixel in the unwrapped male S idle cell (44, 24),
      // mapped by the same sprite transform as the real renderer.
      const idleTop=[
        standing.x+(standing.bodyHeight/1.27/80)*(100*palette.build)*(44/96-.5),
        standing.y+6+(standing.bodyHeight/118)*palette.height*153*(24-95)/112,
      ];
      assert.equal(renderer.pickResident(...idleTop),resident.id);
      const fallback=show(sleep);
      assert.deepEqual(poses,[['sleep','S']],'never draw upright for a known sleeper');
      assert.equal(fallback.bodyHeight,0,'missing sleep body has only ground selection');
      assert.deepEqual([fallback.x,fallback.y,fallback.radius],[standing.x,standing.y,standing.radius]);
      assert.equal(renderer.pickResident(...idleTop),null,'no invisible upper-body target');
      assert.equal(renderer.pickResident(fallback.x,fallback.y),resident.id,'ground remains selectable');
      show(sleep,[neighbor]);
      const neighborMarker=renderer.last.markers.find(marker=>marker.id===neighbor.id);
      assert.deepEqual([neighborMarker.x,neighborMarker.y],[fallback.x,fallback.y],'both residents occupy the same observed tile');
      assert.ok(neighborMarker.bodyHeight>0,'unrelated awake body keeps its height');
      assert.equal(renderer.pickResident(...idleTop),neighbor.id,'do not give the awake neighbor upper-body tap to the invisible sleeper');
      assert.equal(renderer.pickResident(fallback.x,fallback.y),resident.id,'same-cell ground tie keeps its existing order');

      sleepReady=true;
      const prone=show(sleep);
      assert.deepEqual(poses,[['sleep','S']]);
      assert.equal(renderer.pickResident(...idleTop),null,'space above the painted prone rig is empty');
      assert.equal(renderer.pickResident(prone.x,prone.y),resident.id,'ground contact is still selectable');
      assert.equal(prone.x,standing.x);
      assert.equal(prone.y,standing.y);
      assert.equal(prone.radius,standing.radius);
      assert.equal(prone.bodyHeight,standing.bodyHeight*.42,'0.42 applies only after prone art was actually painted');
      const low=[prone.x,prone.y-prone.radius-6];
      assert.equal(renderer.pickResident(...low),resident.id,'painted lower posture is selectable above the ground-only radius');
      show(sleep,[neighbor]);
      assert.equal(renderer.pickResident(...idleTop),neighbor.id,
        'a standing neighbor now owns the tap above the actual lying resident');
      const approach=show({...sleep,phase:'Moving'});
      assert.equal(approach.bodyHeight,standing.bodyHeight,'approach is not a lying pose');
    } finally {renderer.dispose();}
  });

  test('F2a renderer lifecycle resets actor motion on new world and does not change field selection',()=>{
    const {ctx}=visualContext();
    const canvas={
      width:700,height:450,
      getContext:()=>ctx,
      getBoundingClientRect:()=>({left:0,top:0,width:700,height:450}),
    };
    const renderer=new FieldObserverRenderer(canvas,new ResidentContinuity(),()=>{});
    try {
      const terrain=windowOf([chunk(0,0,'None',.5)],0,0,'motion-seed');
      renderer.draw({terrain,residents:[r('actor')],civilization:{available:false},
        centerX:0,centerY:0,zoom:1,selectedResidentId:'actor'});
      const p=source('render/field-projection.ts').createFieldProjection({
        width:700,height:450,zoom:1,centerChunkX:0,centerChunkY:0,
      }).gridPoint(16,16,.5);
      assert.equal(renderer.pickResident(p.x,p.y-8),'actor');
      renderer.resetMotion();
      assert.equal(renderer.pickResident(p.x,p.y-8),'actor');
    } finally {renderer.dispose();}
  });
}
