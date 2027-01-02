import assert from 'node:assert/strict';

export function fieldResidentF2bChecks({test,source,chunk,windowOf}){
  const {fieldResidentAction,fieldLifeStageScale,drawFieldArtifact}
    =source('render/field-resident-actions.ts');
  const {FieldResidentMotion,drawFieldResident}
    =source('render/field-resident-presentation.ts');
  const {paintFieldWorld}=source('render/field-observer-renderer.ts');
  const {shadeFieldRigPixels,fieldGatherClipSlot}=source('render/field-asset-atlas.ts');
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const {figureMotion,cycleFrames}=source('render/field-figure-motion.ts');
  const {fieldFigureCondition}=source('render/field-resident-presentation.ts');
  test('D08 real material preparation for a personal design record braces and inscribes, not a finished tablet',()=>{
    const {gestureFor,sampleGesture}=source('render/field-figure-gesture.ts');
    const id='15171401966717868459',p={kind:'Civilization',active:true,phase:'Interacting',
      civilizationIntent:'Experiment',civilizationExperiment:'RecordArtifact',civilizationTechnique:'None',
      contextActionToken:'5284',civilizationResourceNode:id,civilizationItem:'RecordTablet',
      civilizationMaterial:'Wood',civilizationQuantity:1,durationTicks:7,issuedMinute:112965,
      hasTargetGrid:false,hasObjectTarget:false,facilityId:'0',facilityAction:'None'};
    const give=(material,extra={})=>({alive:true,hasPosition:true,gridX:517,gridY:364,presentation:{...p,civilizationMaterial:material},
      civilization:{inventory:[{item:'RawMaterial',material,quantity:5}],
        invention:{techniques:[{designId:id,reproducible:true}]}},...extra});
    for(const material of ['Wood','Clay']){
      const r=give(material),a=fieldResidentAction(r,517,364);
      assert.deepEqual(a,{pose:'craft',tool:null});
      assert.equal(gestureFor(a.pose,r.presentation),'inscribe');
    }
    for(const delta of [{civilizationIntent:'Idle'},{phase:'Moving'},{active:false},{contextActionToken:'0'},
      {contextActionToken:'18446744073709551616'},{civilizationResourceNode:'99'},{civilizationItem:'RawMaterial'},
      {civilizationQuantity:0},{civilizationMaterial:'Stone'},{hasTargetGrid:true},{hasObjectTarget:true},
      {facilityId:'9'},{durationTicks:0},{civilizationExperiment:'ReadArtifactRecord'}]){
      const r=give('Wood',{presentation:{...p,...delta}});
      assert.equal(fieldResidentAction(r,517,364).pose,'idle');
    }
    for(const extra of [{alive:false},{hasPosition:false},{civilization:undefined},
      {civilization:{inventory:[],invention:{techniques:[{designId:id,reproducible:true}]}}},
      {civilization:{inventory:[{item:'RawMaterial',material:'Wood',quantity:1}],invention:{techniques:[{designId:id,reproducible:false}]}}}])
      assert.equal(fieldResidentAction(give('Wood',extra),517,364).pose,'idle');
    assert.equal(fieldResidentAction(give('Wood'),518,364).pose,'idle');
    const motion=new FieldResidentMotion(),writer=give('Wood',{id:'4'});
    assert.equal(motion.frame(writer,517,364,300).step,0);
    assert.ok(motion.frame(writer,517,364,700).step>0);
    motion.frame({...writer,presentation:{...p,contextActionToken:'0'}},517,364,800);
    assert.equal(motion.frame({...writer,presentation:{...p,contextActionToken:'5285'}},517,364,1000).step,0);
    assert.equal(gestureFor('idle',p),undefined);
    assert.deepEqual(sampleGesture('inscribe',0),sampleGesture('inscribe',1));
    for(let row=0;row<8;row++){
      const frames=[0,.32,.68].map(phase=>figureMotion({pose:'craft',row,phase,gesture:'inscribe',stage:'Adult',female:true,wrap:false}));
      for(const side of ['near','far'])assert.deepEqual(frames[0][side].foot,frames[2][side].foot);
      assert.notDeepEqual(frames[0].near.hand,frames[1].near.hand);
      assert.notDeepEqual(frames[1].near.hand,frames[2].near.hand);
    }
  });
  test('D08 only active personal record study lowers the gaze; no tool, invented tablet or step',()=>{
    const p={kind:'Civilization',active:true,phase:'Interacting',civilizationIntent:'Experiment',
      civilizationExperiment:'ReadArtifactRecord',civilizationTechnique:'None',civilizationItem:'RawMaterial',
      civilizationQuantity:0,hasTargetGrid:false,hasObjectTarget:false,objectId:'0',facilityId:'0',
      facilityAction:'None',targetResidentId:'0',civilizationStorage:'0',artifactTool:null,
      civilizationResourceNode:'15171401966717868459',contextActionToken:'4',durationTicks:7};
    const r={id:'2',alive:true,hasPosition:true,gridX:446,gridY:-917,presentation:p,
      civilization:{invention:{recordCount:1}}};
    const read=v=>fieldResidentAction(v,446,-917);
    assert.deepEqual(read(r),{pose:'readRecord',tool:null});
    for(const delta of [{active:false},{phase:'Moving'},{kind:'Physical'},{civilizationIntent:'Idle'},
      {contextActionToken:'0'},{contextActionToken:'18446744073709551616'},{civilizationResourceNode:'0'},
      {durationTicks:0},{hasTargetGrid:true},{hasObjectTarget:true},{facilityId:'2'},{objectId:'1'},
      {civilizationQuantity:1},{targetResidentId:'3'},{civilizationStorage:'5'},{artifactTool:{}},
      {civilizationItem:'RecordTablet'},{civilizationTechnique:'SharpFlake'}]){
      assert.notEqual(read({...r,presentation:{...p,...delta}}).pose,'readRecord');
    }
    for(const delta of [{hasPosition:false},{alive:false},{id:'0'},{gridX:445},{civilization:undefined},
      {civilization:{invention:{recordCount:0}}}])assert.notEqual(read({...r,...delta}).pose,'readRecord');
    const motion=new FieldResidentMotion();
    const first=motion.frame(r,446,-917,300);
    assert.equal(first.step,0);
    assert.equal(first.breath,new FieldResidentMotion().frame({...r,presentation:undefined},446,-917,300).breath);
    assert.ok(motion.frame(r,446,-917,700).step>0);
    assert.equal(motion.frame({...r,presentation:{...p,contextActionToken:'0',durationTicks:0}},446,-917,800).pose,'idle');
    assert.equal(motion.frame({...r,presentation:{...p,contextActionToken:'20'}},446,-917,1000).step,0);
    for(let row=0;row<8;row++){
      const pose=(action,phase)=>figureMotion({pose:action,row,phase,stage:'Adult',female:false,wrap:false});
      const idle=pose('idle',0),start=pose('readRecord',0),follow=pose('readRecord',.36);
      for(const side of ['near','far']){
        assert.deepEqual(start[side].foot,idle[side].foot);
        assert.deepEqual(follow[side].foot,start[side].foot);
        assert.notDeepEqual(start[side].hand,idle[side].hand);
      }
      assert.notDeepEqual(start.head,follow.head);
    }
  });
  test('D07 verified stationary friction ignition stops only the stale walking tail',()=>{
    const p={kind:'Civilization',active:true,phase:'Interacting',
      civilizationIntent:'Experiment',civilizationExperiment:'FrictionWood',
      civilizationTechnique:'FireMaking',civilizationMaterial:'Wood',civilizationItem:'RawMaterial',
      civilizationQuantity:0,contextActionToken:'123',civilizationResourceNode:'0',
      civilizationStorage:'0',facilityAction:'None',facilityId:'0',targetResidentId:'0',
      hasTargetGrid:false,hasObjectTarget:false,objectId:'0',artifactTool:null,
      issuedMinute:2970,durationTicks:7};
    const r={id:'3',alive:true,hasPosition:true,gridX:428,gridY:-912,sex:'Female',lifeStage:'Adult',ageYears:24};
    const take=(motion,minute,ms,gridY=-912,presentation,extra={})=>
      motion.frame({...r,gridY,presentation,...extra},428,gridY,ms,undefined,[],undefined,undefined,minute,undefined,1);
    const start=(motion,dt=125)=>{
      assert.equal(take(motion,2968,100,-911).pose,'idle');
      assert.equal(take(motion,2969,100+dt).pose,'walk');
      take(motion,2970,100+2*dt);
      return 100+3*dt;
    };
    for(const dt of [125,500]){
      const motion=new FieldResidentMotion(true),time=start(motion,dt);
      for(const offset of [0,33,66,100]){
        const frame=take(motion,2971,time+offset,-912,p);
        assert.equal(frame.pose,'craft');
        assert.equal(frame.ground,undefined);
      }
      assert.equal(take(motion,2972,time+dt,-912,{...p,contextActionToken:'0',durationTicks:0}).pose,'idle');
    }
    for(const delta of [{phase:'Moving'},{active:false},{contextActionToken:'0'},
      {contextActionToken:'18446744073709551616'},{durationTicks:0},{civilizationTechnique:'None'},
      {civilizationExperiment:'ShapeClay'},{civilizationMaterial:'Clay'},{facilityId:'2'},
      {hasTargetGrid:true},{hasObjectTarget:true},{targetResidentId:'4'},{objectId:'2'},{artifactTool:{}},
      {civilizationQuantity:1},{civilizationStorage:'2'},{civilizationResourceNode:'2'},{issuedMinute:2972}]){
      const motion=new FieldResidentMotion(true),time=start(motion);
      assert.equal(take(motion,2971,time,-912,{...p,...delta}).pose,'walk');
    }
    for(const nextMinute of [2970,2972,undefined]){
      const motion=new FieldResidentMotion(true),time=start(motion);
      assert.equal(take(motion,nextMinute,time,-912,p).pose,'walk');
    }
    const arriving=new FieldResidentMotion(true);
    take(arriving,2970,100,-911);
    assert.equal(take(arriving,2971,225,-912,p).pose,'walk');
    const restored=new FieldResidentMotion(true);
    assert.equal(take(restored,2971,100,-912,p).pose,'craft','normal stationary restore has no previous displacement');
  });

  test('D07 verified stationary FirePit ignition stops only the previous movement tail',()=>{
    const p={kind:'Civilization',active:true,phase:'Interacting',
      civilizationIntent:'Craft',civilizationTechnique:'FireMaking',facilityAction:'Ignite',
      facilityKind:'FirePit',facilityId:'8',contextActionToken:'353',durationTicks:6,
      civilizationMaterial:'Unknown',civilizationItem:'RawMaterial',civilizationQuantity:0,
      civilizationResourceNode:'0',civilizationStorage:'0',artifactTool:null,
      hasTargetGrid:true,targetGridX:405,targetGridY:-913,hasObjectTarget:false,
      objectId:'0',targetResidentId:'0',issuedMinute:7635};
    const pit={id:'8',kind:'FirePit',state:'Operational',active:true,lit:false,fuelUnits:2,gridX:405,gridY:-913};
    const r={id:'3',alive:true,hasPosition:true,gridX:406,gridY:-912,sex:'Female',lifeStage:'Adult',ageYears:24};
    const take=(motion,minute,time,gridX=406,presentation,world,extra={})=>
      motion.frame({...r,gridX,presentation,...extra},gridX,-912,time,undefined,[],undefined,world,minute,undefined,1);
    const field=(minute,extra={})=>({available:true,minute,facilities:[pit],...extra});
    const start=(motion,dt)=>{
      take(motion,7634,100,407);
      assert.equal(take(motion,7635,100+dt).pose,'walk');
      return 100+2*dt;
    };
    for(const dt of [125,500]){
      const motion=new FieldResidentMotion(true),t=start(motion,dt);
      for(const offset of [0,33,66,100]){
        const result=take(motion,7636,t+offset,406,p,field(7636));
        assert.equal(result.pose,'work');assert.equal(result.ground,undefined);assert.equal(result.facing,'NW');
      }
      const receipt=take(motion,7637,t+dt,406,{...p,contextActionToken:'0',durationTicks:0,facilityAction:'None'},field(7637));
      assert.equal(receipt.pose,'idle');
    }
    for(const delta of [
      {active:false},{phase:'Moving'},{contextActionToken:'0'},
      {contextActionToken:'18446744073709551616'},{durationTicks:0},
      {civilizationIntent:'Experiment'},{civilizationTechnique:'SimpleContainer'},
      {facilityAction:'Fuel'},{facilityAction:'CollectCharcoal'},{facilityKind:'Furnace'},
      {facilityId:'9'},{hasTargetGrid:false},{targetGridX:404},{targetGridX:405.5},{issuedMinute:7637},{issuedMinute:7635.5},{durationTicks:1.5},{hasObjectTarget:true},{objectId:'4'},{targetResidentId:'2'},{civilizationResourceNode:'2'},{civilizationStorage:'2'},{artifactTool:{}},{civilizationQuantity:1},
    ]){
      const motion=new FieldResidentMotion(true),t=start(motion,125);
      assert.equal(take(motion,7636,t,406,{...p,...delta},field(7636)).pose,'walk');
    }
    for(const world of [
      undefined,field(7636,{available:false}),field(7635),field(7637),
      field(7636,{facilities:[]}),field(7636,{facilities:[{...pit,lit:true}]}),
      field(7636,{facilities:[{...pit,fuelUnits:0}]}),
      field(7636,{facilities:[{...pit,state:'Planned'}]}),
      field(7636,{facilities:[{...pit,active:false}]}),
      field(7636,{facilities:[{...pit,id:'4'}]}),
      field(7636,{facilities:[{...pit,gridX:407}]}),
    ]){
      const motion=new FieldResidentMotion(true),t=start(motion,125);
      assert.equal(take(motion,7636,t,406,p,world).pose,'walk');
    }
    for(const minute of [7635,7637,undefined]){
      const motion=new FieldResidentMotion(true),t=start(motion,125);
      assert.equal(take(motion,minute,t,406,p,field(minute)).pose,'walk');
    }
    const arrival=new FieldResidentMotion(true);
    take(arrival,7635,100,407);
    assert.equal(take(arrival,7636,225,406,p,field(7636)).pose,'walk');
    const restored=new FieldResidentMotion(true);
    assert.equal(take(restored,7636,100,406,p,field(7636)).pose,'work');
  });

  test('D05 visual condition follows only observed mood, health and gestational parent stage',()=>{
    const r={alive:true,lifeStage:'Adult',emotion:{valence:.65},
      pregnancy:{role:'GestationalParent',stage:'ThirdTrimester'}};
    assert.equal(fieldFigureCondition(r).expression,'smile');
    assert.ok(fieldFigureCondition(r).belly>0);
    assert.equal(fieldFigureCondition({...r,alive:false}).belly,0);
    assert.equal(fieldFigureCondition({...r,pregnancy:{...r.pregnancy,role:'Other'}}).belly,0);
    assert.equal(fieldFigureCondition({...r,health:{stage:'Injured'}}).expression,'frown');
    assert.equal(fieldFigureCondition({emotion:{valence:NaN}}).expression,undefined);
    assert.equal(fieldFigureCondition({}).unwell,false);
  });
  const {figureKey,samplePhase}=source('render/field-figure-cache.ts');
  const figure={pose:'idle',row:0,phase:0,stage:'Adult',female:false,wrap:false};
  test('D05 active Field portrait preserves reported shape and iris independently; unknown and invalid are not invented',()=>{
    const {fieldResidentPalette}=source('render/field-resident-presentation.ts');
    const resident={id:'1',ageYears:25,sex:'Male',genetics:{faceShape:.111404,eyePigment:.126782}};
    const a=fieldResidentPalette(resident),b=fieldResidentPalette({...resident,genetics:{...resident.genetics,faceShape:1}});
    assert.equal(a.faceShape,.111404);assert.equal(b.faceShape,1);
    assert.equal(a.iris,b.iris);assert.notEqual(figureKey(a,figure),figureKey(b,figure));
    const eye=fieldResidentPalette({...resident,genetics:{...resident.genetics,eyePigment:.921842}});
    assert.equal(a.faceShape,eye.faceShape);assert.notEqual(a.iris,eye.iris);
    assert.notEqual(figureKey(a,figure),figureKey(eye,figure));
    for(const v of [undefined,NaN,Infinity,-.1,1.1]){
      const t=fieldResidentPalette({...resident,genetics:{faceShape:v,eyePigment:v}});
      assert.equal(t.faceShape,undefined);assert.equal(t.iris,undefined);
    }
    assert.equal(fieldResidentPalette({...resident,genetics:{faceShape:0,eyePigment:0}}).faceShape,0);
    assert.deepEqual(a,fieldResidentPalette(JSON.parse(JSON.stringify(resident))));
  });
  const {gestureFor,sampleGesture}=source('render/field-figure-gesture.ts');
  test('D08 work details never outlive contact, receipt or the accepted action family',()=>{
    const p={kind:'Civilization',active:true,phase:'Interacting',civilizationIntent:'Craft',
      facilityAction:'Harvest',facilityId:'1',facilityKind:'CultivatedPlot',contextActionToken:'77'};
    assert.equal(gestureFor('tend',p),'reap');
    for(const change of [{phase:'Moving'},{active:false},{contextActionToken:'0'},
      {contextActionToken:undefined},{contextActionToken:2},{facilityKind:'Shelter'}])
      assert.equal(gestureFor('tend',{...p,...change}),undefined);
    for(const pose of ['idle','walk','care','sleep','work'])assert.equal(gestureFor(pose,p),undefined);
    const legacy={...p,facilityAction:'None',civilizationIntent:'Experiment',civilizationTechnique:'SharpFlake'};
    assert.equal(gestureFor('craft',legacy),undefined);
    assert.equal(gestureFor('craft',{...legacy,civilizationExperiment:'ShapeClay'}),'shape');
    assert.equal(gestureFor('craft',{...legacy,civilizationIntent:'Craft'}),'knap');
  });
  test('D08 each specialized track closes, keeps both feet planted and changes hand positions',()=>{
    const base={kind:'Civilization',active:true,phase:'Interacting',civilizationIntent:'Craft',
      facilityId:'1',facilityKind:'CultivatedPlot',contextActionToken:'17'};
    const clay={...base,civilizationIntent:'Experiment',civilizationExperiment:'ComposeMaterials',
      civilizationMaterial:'Clay',formingClayBowl:true,hasTargetGrid:false,facilityAction:'None',
      facilityId:'0',civilizationResourceNode:'15171401966717868459'};
    assert.equal(gestureFor('craft',clay),'pottery');
    assert.equal(fieldResidentAction({alive:true,presentation:clay},0,0).pose,'craft');
    for(const missing of [{formingClayBowl:undefined},{civilizationMaterial:'Stone'},
      {phase:'Moving'},{active:false},{contextActionToken:'0'},{civilizationResourceNode:'0'},
      {hasTargetGrid:true},{kind:'KnowledgeTeaching'}]){
      assert.notEqual(gestureFor('craft',{...clay,...missing}),'pottery');
      assert.notEqual(fieldResidentAction({alive:true,presentation:{...clay,...missing}},0,0).pose,'craft');
    }
    const gestures=[['craft','pottery']];
    for(const [pose,actions] of Object.entries({
      tend:['Plant','Water','Harvest','Tend'],build:['Work','Repair','Improve'],
      work:['DeliverMaterial','CollectMetal','LoadSmeltCharge','Fuel','Ignite']
    }))for(const facilityAction of actions)gestures.push([pose,gestureFor(pose,{...base,facilityAction})]);
    for(const civilizationIntent of ['Store','Retrieve'])gestures.push(['work',gestureFor('work',{...base,civilizationIntent})]);
    for(const civilizationExperiment of ['TwistFiber','WeavePrimitiveWrap','ShapeClay','HaftSharpFlake',
      'OrganizeStockpile','FrictionWood','ShapeDiggingStick','StrikeStone','RepairArtifact']){
      const pose=civilizationExperiment==='RepairArtifact'?'work':'craft';
      gestures.push([pose,gestureFor(pose,{...base,civilizationIntent:'Experiment',civilizationExperiment})]);
    }
    for(const parentingAction of ['Feed','Bathe','Comfort','Play']){
      const pose=parentingAction==='Feed'||parentingAction==='Bathe'?'care':'talk';
      gestures.push([pose,gestureFor(pose,{...base,kind:'Parenting',targetResidentId:'2',parentingAction})]);
    }
    const paths=new Set();
    for(const [pose,gesture] of gestures){
      assert.ok(gesture);
      assert.deepEqual(sampleGesture(gesture,0),sampleGesture(gesture,1));
      const path=[];
      for(let row=0;row<8;row++){
        const joints=phase=>figureMotion({...figure,row,pose,gesture,phase});
        const start=joints(0);
        for(let i=0;i<28;i++){
          const frame=joints(i/28);
          for(const side of ['near','far']){
            assert.deepEqual(frame[side].foot,start[side].foot);
            assert.ok(frame[side].hand.every(Number.isFinite));
            path.push(...frame[side].hand);
          }
        }
      }
      paths.add(JSON.stringify(path));
    }
    assert.equal(paths.size,28);
  });
  test('D06 only actual worn fiber changes weave and wear, never an inventory item',()=>{
    const garment={item:'PrimitiveWrap',material:'Fiber',quantity:1,durability:.3,quality:.85};
    const observe=g=>fieldFigureCondition({id:'1',civilization:{inventory:[garment],wornGarment:g}});
    for(const invalid of [undefined,{...garment,durability:0},{...garment,material:'Stone'}]){
      assert.equal(observe(invalid).fine,false);
      assert.equal(observe(invalid).worn,false);
    }
    const fine=observe(garment);
    assert.ok(fine.fine&&fine.worn);
    assert.equal(fine.cut,observe(undefined).cut);
    const key=s=>figureKey({skin:'#b98766',hair:'#39302b'},{...figure,...s});
    assert.notEqual(key(fine),key({...fine,worn:false}));
    assert.notEqual(key(fine),key({...fine,fine:false}));
    assert.notEqual(key({gesture:'shape'}),key({gesture:'twist'}));
  });
  test('D07 walk bridges measured half-second samples without predicting destinations',()=>{
    const tracker=new FieldResidentMotion(true);
    const at=(x,y,t,patch={})=>{
      const r={id:'1',alive:true,hasPosition:true,gridX:x,gridY:y,lifeStage:'Adult',
        presentation:{active:true,phase:'Moving',hasTargetGrid:true,targetGridX:25,targetGridY:10},...patch};
      return tracker.frame(r,x,y,t,undefined,[],undefined,undefined,undefined,undefined,.14);
    };
    assert.equal(at(10,10,0).pose,'idle');
    const start=at(12,10,500),mid=at(12,10,750),late=at(12,10,985);
    assert.deepEqual(start.ground,{x:10,y:10});
    assert.deepEqual(mid.ground,{x:11,y:10});
    assert.deepEqual(mid,at(12,10,750),'pause');
    assert.ok(late.step>mid.step&&mid.step>start.step);
    const turn=at(12,12,985);
    assert.deepEqual(turn.ground,late.ground);
    assert.equal(turn.step,late.step);
    assert.equal(turn.facing,'S');
    assert.deepEqual(at(12,12,1485).ground,{x:12,y:12});
    assert.equal(at(12,12,1550).pose,'idle');
    assert.equal(at(22,12,1600).ground,undefined);
    assert.equal(at(23,12,1700,{lifeStage:'Baby'}).ground,undefined);
    tracker.reset();
    assert.equal(at(24,12,1800).pose,'idle');
  });
  test('D07 destination cannot pull the body off its path before the next sample',()=>{
    const m=new FieldResidentMotion(true);
    const view=(x,y,t)=>m.frame({id:'2',alive:true,hasPosition:true,gridX:x,gridY:y,
      lifeStage:'Adult',presentation:{active:true,phase:'Moving',hasTargetGrid:true,
        targetGridX:3,targetGridY:7}},x,y,t,undefined,[],undefined,undefined,undefined,undefined,.342);
    view(0,0,0);
    view(3,0,500);
    assert.equal(view(3,0,930).facing,'E');
    const last=view(3,0,1000);
    const first=view(0,0,1000);
    assert.equal(first.facing,'W');
    assert.equal(first.displayFacing,'E');
    assert.equal(first.step,last.step);
    assert.deepEqual(first.ground,last.ground);
    assert.deepEqual([40,80,120,160].map(dt=>view(0,0,1000+dt).displayFacing),['NE','N','NW','W']);
    const sole=f=>{
      const rig=figureMotion({...figure,pose:'walk',phase:samplePhase('walk',f.step),
        row:6,track:f.track});
      const leg=rig.near.lift?rig.far:rig.near;
      return [leg.foot[0]-2*leg.footSin,leg.foot[1]+.74*leg.footCos];
    };
    const a=sole(last),b=sole(first);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.001);
    assert.notEqual(figureKey({},first),figureKey({},last));
  });
  test('D07 close zoom scales stride and matches oblique ground displacement within the cadence limit',()=>{
    const {stridePlan,travel}=source('render/field-walk.ts');
    for(const [dx,dy] of [[60,0],[0,-57],[27,49],[-32,-21]]){
      const path={from:{x:0,y:0},start:.25,...stridePlan(dx,dy,500,'Adult')};
      assert.ok(path.cycles<=500/380&&path.track.distance<=58);
      const at=u=>{
        const f=travel(path,{x:dx,y:dy},500*u);
        const rig=figureMotion({...figure,pose:'walk',phase:f.step,track:f.track});
        return [rig.near,rig.far].map(l=>[l.foot[0]+u*dx,l.foot[1]+u*dy*.57,l.lift]);
      };
      let p=at(0);
      for(let i=1;i<=60;i++){
        const next=at(i/60);
        for(let j=0;j<2;j++)if(!next[j][2]&&!p[j][2])
          assert.ok(Math.hypot(next[j][0]-p[j][0],next[j][1]-p[j][1])<.001);
        p=next;
      }
    }
  });
  test('D07 stance cancels forward motion, with alternating toe lift and heel landing',()=>{
    const {footfall,cycleDistance}=source('render/field-walk.ts');
    for(const stage of ['Child','Adult','Elderly']){
      const d=cycleDistance(stage);
      for(const side of [-1,1]){
        const foot=t=>footfall((t+(side===1?0:.5)+1)%1,side,d);
        for(let i=23;i<=77;i++){
          const t=i/100;
          assert.equal(foot(t).lift,0);
          assert.ok(Math.abs(foot(t).reach+d*t-d*.5)<1e-10);
        }
        assert.ok(foot(-.1).pitch>0&&foot(.15).pitch<0);
        assert.ok(foot(-.1).lift>foot(.1).lift);
      }
    }
  });
  test('D05 articulated figures keep two grounded stance points and alternate the lifted foot',()=>{
    for(let row=0;row<8;row++){
      for(const stage of ['Toddler','Child','Teen','Adult','Elderly']){
        const pose=phase=>figureMotion({...figure,row,stage,phase,pose:'walk'});
        const start=pose(0),half=pose(.5);
        assert.ok(start.near.lift+start.far.lift>0);
        assert.equal(start.near.lift,half.far.lift);
        assert.equal(start.far.lift,half.near.lift);
        for(let i=0;i<20;i++){
          const {near,far}=pose(i/20);
          assert.equal(Math.min(near.lift,far.lift),0);
          for(const leg of [near,far])assert.ok(leg.foot.every(Number.isFinite));
        }
      }
    }
  });
  test('G06 working, personal care and social gestures have distinct joint tracks in every view',()=>{
    const poses=['drink','eat','wash','work','build','tend','craft','care','talk','teach','gather'];
    for(let row=0;row<8;row++){
      const paths=poses.map(pose=>JSON.stringify(Array.from({length:cycleFrames(pose)},(_,i)=>{
        const {near,far,head}=figureMotion({...figure,pose,row,phase:i/cycleFrames(pose)});
        return [near.hand,far.hand,head].flat().map(v=>v.toFixed(2));
      })));
      assert.equal(new Set(paths).size,poses.length);
      const reach=gather=>figureMotion({...figure,row,pose:'gather',phase:.25,gather});
      assert.notDeepEqual(reach(0),reach(1));
      assert.notDeepEqual(reach(1),reach(undefined));
    }
  });
  test('D05 cached artwork is keyed by worn layer, material motion, life stage and palette',()=>{
    const palette={skin:'#b98766',hair:'#39302b',trim:'#e1cd98'};
    const base=figureKey(palette,figure);
    for(const change of [{stage:'Elderly'},{row:7},{phase:.5},{pose:'drink'},{wrap:true},
      {gather:0},{carry:true},{female:true}])assert.notEqual(base,figureKey(palette,{...figure,...change}));
    assert.notEqual(base,figureKey({...palette,hairStyle:1},figure));
    for(const pose of ['idle','walk','eat','restLow']){
      assert.equal(samplePhase(pose,-1),0);
      assert.ok(samplePhase(pose,1)<1);
    }
    assert.equal(samplePhase('restLow',.9),0);
  });

  test('Rig tones distinguish skin and hair without tinting neutral fabric or changing coverage',()=>{
    const source=[159,65,39,201, 30,11,8,255, 92,71,55,255, 0,0,0,0];
    const paint=(skin,hair)=>{
      const pixels=new Uint8ClampedArray(source);
      shadeFieldRigPixels(pixels,2,{skin,hair});
      return Array.from(pixels);
    };
    const a=paint('#ad7349','#352514'),b=paint('#efbd8e','#765431');
    assert.ok(a[0]<b[0]&&a[4]<b[4]);
    assert.deepEqual(a.slice(8),b.slice(8));
    for(const sample of [a,b])for(let i=3;i<source.length;i+=4)assert.equal(sample[i],source[i]);
  });

  const {uprightCrown,weaveRigCloth}=source('render/field-rig-detail.ts');
  test('Upright head follows the crown rather than the fixed center of the cell',()=>{
    const data=new Uint8ClampedArray(96*112*4);
    assert.equal(uprightCrown(data),undefined);
    for(let y=19;y<25;y++)for(let x=36;x<44;x++)data.set([24,16,8,255],(y*96+x)*4);
    data.set([30,20,12,255],(11*96+50)*4);
    assert.deepEqual(uprightCrown(data),{x:40,y:19});
  });
  test('Rig dye respects garment coverage, exposed skin and transparent gaps',()=>{
    const data=new Uint8ClampedArray(96*112*4);
    const start=4*(96*53+45);
    data.set([80,49,29,255,80,49,29,255,147,68,31,255,0,0,0,0],start);
    for(const crown of [undefined,{x:46,y:24}]){
      const output=data.slice();
      weaveRigCloth(data,output,crown,{outfit:'#547563',trim:'#ddba95'});
      assert.notDeepEqual(output.slice(start,start+3),data.slice(start,start+3));
      assert.equal(output[start+3],255);
      assert.deepEqual(output.slice(start+7),data.slice(start+7));
    }
  });

  const p=(overrides={})=>({
    active:true,kind:'Civilization',phase:'Interacting',
    civilizationIntent:'Gather',civilizationResourceNode:'real-resource',
    civilizationMaterial:'Wood',hasTargetGrid:true,
    targetGridX:16,targetGridY:16,contextActionToken:'5',...overrides,
  });
  const r=(presentation,overrides={})=>({
    id:'core-resident',name:'관찰 주민',sex:'Female',alive:true,
    hasPosition:true,gridX:16,gridY:16,presentation,...overrides,
  });
  const tool=(overrides={})=>({
    id:'actual-core-tool',designId:'design-1',creatorId:'core-resident',
    createdMinute:10,durability:1,uses:2,repairs:0,
    cutting:1,digging:0,carrying:0,heating:0,
    parts:[{material:'Flint',shape:1,joint:0,size:1},
      {material:'Wood',shape:0,joint:1,size:2}],
    ...overrides,
  });
  function canvas(){
    const calls=[],ctx={globalAlpha:1};
    for(const method of ['clearRect','fillRect','fillText','strokeText',
      'beginPath','moveTo','lineTo','closePath','fill','stroke',
      'arc','ellipse','rect','quadraticCurveTo','save','restore',
      'translate','scale','rotate'])ctx[method]=(...args)=>calls.push({
        method,args,fill:ctx.fillStyle,
      });
    return {ctx,calls};
  }

  test('F2b gather requires live Core resource, near real target and active interaction',()=>{
    assert.equal(fieldResidentAction(r(p()),16,16).pose,'gather');
    for(const bad of [
      {phase:'Moving'},{active:false},{kind:'Physical'},
      {civilizationResourceNode:''},{civilizationMaterial:'Unknown'},
      {hasTargetGrid:false},{targetGridX:50},
    ]){
      assert.equal(fieldResidentAction(r(p(bad)),16,16).pose,'idle',
        'unverified gather site created fake action: '+JSON.stringify(bad));
    }
    assert.equal(fieldResidentAction(r(p(),{alive:false}),16,16).pose,'idle');
  });

  test('F2b exact real tool parts only appear when Core explicitly attaches valid gather artifact',()=>{
    const actual=tool();
    const directive=p({artifactTool:actual});
    const action=fieldResidentAction(r(directive),16,16);
    assert.equal(action.pose,'gather');
    assert.equal(action.tool,actual);
    assert.equal(fieldResidentAction(r(p()),16,16).tool,null,
      'unheld tool was synthesized');
    const forbidden=[
      {contextActionToken:'0'},
      {contextActionToken:'invalid'},
      {artifactTool:tool({durability:.01})},
      {artifactTool:tool({parts:[]})},
      {artifactTool:tool({parts:[{material:'Wood',shape:9,size:2}]})},
      {artifactTool:tool({parts:[{material:'Wood',shape:0,size:0}]})},
    ];
    for(const invalid of forbidden){
      const bad=fieldResidentAction(r(p({...directive,...invalid})),16,16);
      assert.equal(bad.tool,null,'fabricated tool from '+JSON.stringify(invalid));
    }
    assert.equal(fieldResidentAction(r(p({artifactTool:actual,phase:'Moving'})),16,16).tool,null);
    const {ctx,calls}=canvas();
    drawFieldArtifact(ctx,actual);
    assert.ok(calls.some(c=>c.method==='rect'),'Core shaft part was not drawn');
    assert.ok(calls.some(c=>c.fill==='#65716d'),'Core flint tool material was lost');
    assert.equal(calls.at(-1).method,'restore');
    assert.deepEqual(actual,tool(), 'tool part drawing mutated Core artifact');
  });

  test('D08 observed vessel distinguishes the hollow bowl from a solid disc without invented contents',()=>{
    for(const size of [1,2,3]){
      for(const material of ['Clay','Wood','Hide']){
        const a=tool({parts:[{shape:3,joint:0,size,material}]}),f=fieldResidentAction(r(p({artifactTool:a})),16,16);
        assert.equal(f.tool,a);
        const {ctx,calls}=canvas();drawFieldArtifact(ctx,f.tool);
        const mouth=calls.filter(c=>c.method==='ellipse');
        assert.ok(calls.some(c=>c.method==='quadraticCurveTo'),'curved vessel wall missing');
        assert.ok(mouth.some(c=>c.args[2]>c.args[3]*2&&c.args[2]===6*size),'projected open lip missing');
        assert.ok(mouth.every(c=>c.args[2]!==c.args[3]),'a head-on disc is not the field view of a bowl');
        assert.deepEqual(a.parts,[{shape:3,joint:0,size,material}]);
      }
    }
    const flat=tool({parts:[{shape:4,joint:0,size:2,material:'Clay'}]});
    const {ctx,calls}=canvas();drawFieldArtifact(ctx,flat);
    assert.equal(calls.filter(c=>c.method==='ellipse').length,1);
    assert.equal(calls.some(c=>c.method==='quadraticCurveTo'),false,'a plate became a bowl');
    assert.equal(fieldResidentAction(r(p({artifactTool:flat,contextActionToken:'0'})),16,16).tool,null);
  });

  test('F2b building, local crafting, farming and physical needs have separate grounded poses',()=>{
    const build=p({civilizationIntent:'Craft',civilizationResourceNode:undefined,
      facilityId:'built-from-core',facilityKind:'Shelter',facilityAction:'Work'});
    assert.equal(fieldResidentAction(r(build),16,16).pose,'build');
    assert.equal(fieldResidentAction(r({...build,facilityAction:'Repair'}),16,16).pose,'build');
    assert.equal(fieldResidentAction(r({...build,facilityId:'0'}),16,16).pose,'idle');
    assert.equal(fieldResidentAction(r({...build,targetGridX:50}),16,16).pose,'idle');
    const craft=p({civilizationIntent:'Craft',
      civilizationResourceNode:undefined,facilityAction:'None',
      facilityId:'0',hasTargetGrid:false,civilizationTechnique:'RealTechnique'});
    assert.equal(fieldResidentAction(r(craft),16,16).pose,'craft');
    assert.equal(fieldResidentAction(r({...craft,civilizationTechnique:'None'}),16,16).pose,'idle');
    const workspace={...craft,hasTargetGrid:true,facilityId:'work-01',
      facilityKind:'WorkSurface',civilizationTechnique:undefined};
    assert.equal(fieldResidentAction(r(workspace),16,16).pose,'craft');
    for(const action of ['Plant','Water','Tend','Harvest']){
      assert.equal(fieldResidentAction(r({...build,facilityKind:'CultivatedPlot',
        facilityAction:action}),16,16).pose,'tend');
    }
    assert.equal(fieldResidentAction(r({...build,facilityKind:'Shelter',
      facilityAction:'Water'}),16,16).pose,'idle');
    for(const [goal,expected] of [['Sleep','sleep'],['Eat','eat'],
      ['Drink','drink'],['Wash','wash']]){
      const evidence={active:true,phase:'Interacting',kind:'Physical',
        physicalGoal:goal};
      assert.equal(fieldResidentAction(r(evidence),16,16).pose,expected);
      assert.equal(fieldResidentAction(r({...evidence,phase:'Moving'}),16,16).pose,'idle');
    }
    assert.equal(fieldResidentAction(r({active:true,phase:'Interacting',
      kind:'Social',socialIntent:'Talk'}),16,16).pose,'idle');
  });

  test('G06 object-directed consumption cannot depict a contradicted resident contact',()=>{
    // Actual #1707 restored Fridge cases: m483 unpaid remaining 9; m484 paid remaining 8.
    const contact={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Eat',
      hasTargetGrid:true,targetGridX:970,targetGridY:-1130,hasObjectTarget:true,
      objectId:'502',objectKind:'Fridge',directNaturalWaterSource:false,durationTicks:9};
    const actor={id:'3',alive:true,hasPosition:true,gridX:970,gridY:-1130};
    const fridge={id:'502',kind:'Fridge',gridX:970,gridY:-1130,
      reservedById:'3',useDurationTicks:9};
    const pose=(changes={},actorChange={},objectChange={},available=true)=>{
      const res={...actor,...actorChange,presentation:{...contact,...changes}};
      return fieldResidentAction(res,res.gridX,res.gridY,undefined,undefined,
        {available,smartObjects:[{...fridge,...objectChange}]}).pose;
    };
    assert.equal(pose(),'idle');
    assert.equal(pose({}, {}, {reservedById:'2'}),'eat','older reservation cache cannot establish a contradiction');
    assert.equal(pose({}, {}, {reservedById:'0'}),'idle');
    assert.equal(pose({}, {gridX:974}),'idle');
    assert.equal(pose({objectKind:'Sink'}, {}, {kind:'Sink'}),'idle');
    assert.equal(pose({durationTicks:8}),'eat');
    assert.equal(pose({durationTicks:8}, {gridX:974}),'idle');
    assert.equal(pose({durationTicks:8,objectKind:'Sink'}, {}, {kind:'Sink'}),'idle');
    // A once-paid token can still report a cached old reservation. Do not
    // infer failure or another payment from that transient observer sample.
    for(const reservedById of ['0','2']){
      assert.equal(pose({durationTicks:8},{},{reservedById}),'eat');
    }
    assert.equal(pose({durationTicks:8},{},{gridX:971}),'eat','older object position cache is not the resident DTO');
    assert.equal(pose({durationTicks:8},{},{kind:'Sink'}),'eat','do not infer a mismatch from slower world object data');
    for(const [physicalGoal,expected] of [['Drink','drink'],['Wash','wash']]){
      const p={physicalGoal,objectKind:'Sink'},o={kind:'Sink',useDurationTicks:8};
      assert.equal(pose({...p,durationTicks:8},{},{...o,reservedById:'2'}),expected);
      assert.equal(pose({...p,durationTicks:7},{},o),expected);
      assert.equal(pose({...p,durationTicks:7},{gridX:974},o),'idle');
      assert.equal(pose({...p,durationTicks:7,directNaturalWaterSource:true},{},{kind:'Fridge'}),expected);
    }
    assert.equal(pose({durationTicks:8},{},{},false),'eat','unavailable object observation is not a demonstrated contradiction');
    assert.equal(pose({hasObjectTarget:false,hasTargetGrid:false}),'eat','existing local consumption remains');
    assert.equal(pose({durationTicks:8,objectKind:'FutureKind'}),'eat','unknown target kind is not a demonstrated contradiction');
    assert.equal(pose({phase:'Moving'}),'idle');
  });

  test('D09 sleeping pose stops only for a contradicted resident bed target',()=>{
    // Actual #1723 v8 restored Bed first/ongoing Use: m483/m484. A
    // four-cell mismatch or explicitly wrong Fridge cannot be actual sleep;
    // fixed Core cancels those Uses on the next tick. Same-site stale object
    // reservation cache is a different (not proven) contract.
    const base={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Sleep',
      sleepContext:'Exposed',hasTargetGrid:true,targetGridX:1135,targetGridY:561,
      hasObjectTarget:true,objectId:'501',objectKind:'Bed',durationTicks:396};
    const actor={id:'3',alive:true,hasPosition:true,gridX:1135,gridY:561};
    const bed={id:'501',kind:'Bed',gridX:1135,gridY:561,reservedById:'3'};
    function expectPose(expected,changes={},actorChange={},objectChange={},available=true){
      const res={...actor,...actorChange,presentation:{...base,...changes}};
      const world={available,smartObjects:[{...bed,...objectChange}]};
      assert.equal(fieldResidentAction(res,res.gridX,res.gridY,undefined,undefined,world).pose,expected);
      assert.equal(new FieldResidentMotion(true).frame(res,res.gridX,res.gridY,510,
        undefined,undefined,world).pose,expected);
    }
    for(const durationTicks of [396,395]){
      expectPose('sleep',{durationTicks});
      expectPose('idle',{durationTicks},{gridX:1139});
      expectPose('idle',{durationTicks,objectKind:'Fridge'},{},{kind:'Fridge'});
      expectPose('sleep',{durationTicks},{},{reservedById:'2'});
      expectPose('sleep',{durationTicks},{},{reservedById:'0'});
      expectPose('sleep',{durationTicks},{},{gridX:1139,kind:'Fridge'});
      expectPose('sleep',{durationTicks},{},{},false);
    }
    // Existing natural outdoor/shelter and unknown legacy state keep their
    // previous poses; the unobserved target must not invent a contradiction.
    expectPose('sleep',{hasObjectTarget:false,objectKind:'Chair',emergencyFallback:true},
      {gridX:1139},{},false);
    expectPose('sleep',{hasObjectTarget:false,sleepContext:'Protected'},
      {},{},false);
    expectPose('sleep',{hasTargetGrid:false});
    expectPose('sleep',{objectKind:'FutureKind'});
    expectPose('idle',{phase:'Moving'});
    expectPose('idle',{active:false});
  });

  test('F2b life stage uses actual Core stage with safe age fallback and no identity mutation',()=>{
    const stageValues={Baby:.48,Toddler:.61,Child:.79,Teen:.93,
      YoungAdult:1,Adult:1,MiddleAge:.98,Elderly:.94};
    for(const [stage,scale] of Object.entries(stageValues))
      assert.equal(fieldLifeStageScale(r(null,{lifeStage:stage})),scale,stage);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:5})),.79);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:44})),1);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:45})),.98);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:64})),.98);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:65})),.94);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:73})),.94);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:11,lifeStage:'Adult'})),1);
    assert.equal(fieldLifeStageScale(r(null,{ageYears:NaN})),1);
    assert.equal(fieldLifeStageScale(r(null,{lifeStage:'FutureStage',ageYears:3})),1);
  });

  test('F2b hand, knee and mouth action poses render distinctly without invented inventory',()=>{
    const person=r(null,{genetics:{skinTone:.6,hairPigment:.2}});
    const common={facing:'S',step:.26};
    const signatures=new Map();
    for(const pose of ['idle','gather','build','craft','tend','eat','drink','wash']){
      const {ctx,calls}=canvas();
      drawFieldResident(ctx,person,80,120,65,95,{...common,pose});
      assert.equal(calls.at(0).method,'save');
      assert.equal(calls.at(-1).method,'restore');
      assert.ok(calls.length>25,pose);
      signatures.set(pose,JSON.stringify(calls.slice(0,80)));
    }
    assert.notEqual(signatures.get('gather'),signatures.get('build'));
    assert.notEqual(signatures.get('craft'),signatures.get('tend'));
    assert.notEqual(signatures.get('eat'),signatures.get('idle'));
    const {ctx,calls}=canvas();
    drawFieldResident(ctx,person,80,120,65,95,{
      ...common,pose:'gather',tool:tool(),
    });
    assert.ok(calls.some(c=>c.method==='rect'),
      'actual Core-authored artifact not shown in the resident hand');
    const noItem=canvas();
    drawFieldResident(noItem.ctx,person,80,120,65,95,{
      ...common,pose:'gather',tool:null,
    });
    assert.ok(!noItem.calls.some(c=>c.method==='rect'),
      'display generated a tool without Core evidence');
  });

  test('field gather distinguishes edible plants, minerals and fiber',()=>{
    assert.equal(fieldGatherClipSlot('PlantFood'),0);
    for(const material of ['Stone','Flint','CopperOre','TinOre','IronOre']){
      assert.equal(fieldGatherClipSlot(material),1);
    }
    assert.equal(fieldGatherClipSlot('Fiber'),undefined);
  });

  test('field motions preserve the rig identity and never use old artwork during loading',()=>{
    const poses=['idle','walk','gather','tend','work','build','craft','eat','drink','wash','sleep','talk','teach','care'];
    for(const lifeStage of ['Adult','Child','Elderly']){
      for(const civilizationMaterial of ['Fiber','PlantFood','Stone']){
        const person=r(p({civilizationMaterial}),{lifeStage});
        for(const pose of poses){
          const {ctx,calls}=canvas();
          const attempted=[];
          drawFieldResident(ctx,person,80,120,65,95,{facing:'SW',pose,step:.26},{
            rigResidentsEnabled:true,
            drawRigResident:(_ctx,female,wrapped,facing,action,_phase,_width,_height,stage)=>{
              attempted.push([female,wrapped,facing,action,stage]);
              return action==='idle';
            },
            drawResidentFrame:()=>assert.fail('old character artwork appeared'),
          });
          const expected=pose==='idle'||pose==='sleep'?[pose]:[pose,'idle'];
          if(pose==='sleep')assert.ok(calls.some(c=>c.method==='ellipse'&&c.args[0]===0&&c.args[1]===-1),
            'confirmed sleep keeps ground contact, never a standing idle fallback');
          assert.deepEqual(attempted,expected.map(action=>[true,false,'SW',action,lifeStage]));
        }
      }
    }
  });

  test('D05 optional-stage field sleep uses the same existing age variant as Core',()=>{
    const render=(ageYears,lifeStage)=>{
      const resident=r(p(),{ageYears,lifeStage});
      const {ctx}=canvas();
      const draw=[];
      drawFieldResident(ctx,resident,80,120,65,95,{facing:'SW',pose:'sleep',step:0},{
        rigResidentsEnabled:true,
        drawRigResident:(_ctx,female,wrapped,facing,action,_phase,width,height,stage)=>{
          draw.push({female,wrapped,facing,action,width,height,stage});
          return true;
        },
        drawResidentFrame:()=>assert.fail('unexpected legacy artwork'),
      });
      assert.equal(draw.length,1);
      return draw[0];
    };
    for(const [age,stage] of [[0,'Baby'],[1,'Baby'],[2,'Toddler'],[4,'Toddler'],[5,'Child'],
      [12,'Child'],[13,'Teen'],[17,'Teen'],[18,'Adult'],[64,'Adult'],[65,'Elderly'],[69,'Elderly']]){
      assert.deepEqual(render(age,undefined),render(age,stage),`age ${age}`);
    }
    // Ages do not overrule a supplied Core stage, and absent/untrusted age
    // does not turn a neutral compatibility resident into a Baby.
    assert.equal(render(5,'Adult').stage,'Adult');
    assert.equal(render(65,'MiddleAge').stage,'Adult');
    assert.equal(render(65,'FutureStage').stage,'Adult');
    assert.equal(render(5,'constructor').stage,'Adult');
    for(const invalid of [undefined,null,NaN,Infinity,-1,'5'])
      assert.equal(render(invalid,undefined).stage,'Adult');
  });

  test('D05 active field painter matches age-only and explicit body and hit size without changing Gather',()=>{
    const terrain=windowOf([chunk(0,0,'None',.5,{forestCoverage01:0})],0,0,'stage-painter');
    const view={width:700,height:450,centerChunkX:0,centerChunkY:0,zoom:1};
    const sleep={active:true,kind:'Physical',phase:'Interacting',physicalGoal:'Sleep'};
    const paint=(person)=>{
      const {ctx,calls}=canvas();
      let xScale=1,yScale=1;
      const stack=[],painted=[];
      ctx.save=()=>stack.push([xScale,yScale]);
      ctx.restore=()=>{[xScale,yScale]=stack.pop() ?? [1,1];};
      ctx.scale=(x,y)=>{xScale*=x; yScale*=y;};
      const art={draw:()=>true,rigResidentsEnabled:true,
        drawRigResident:(_ctx,female,wrapped,facing,action,step,width,height,stage)=>{
          painted.push({female,wrapped,facing,action,step,stage,
            width:Math.abs(xScale)*width,height:Math.abs(yScale)*height});
          return true;
        },
      };
      const result=paintFieldWorld(ctx,view,{terrain,residents:[person],
        civilization:{available:false},centerX:0,centerY:0,zoom:1,selectedResidentId:person.id,
      },new ResidentContinuity(),art,new FieldResidentMotion(),200);
      const marker=result.markers.find(m=>m.kind==='resident'&&m.id===person.id);
      assert.ok(marker);
      assert.equal(painted.length,1);
      return {body:painted[0],marker,
        tool:calls.some(call=>call.method==='translate'&&call.args[0]===26&&call.args[1]===-56)};
    };
    const boundaries=[[1,'Baby'],[2,'Toddler'],[4,'Toddler'],[5,'Child'],
      [12,'Child'],[13,'Teen'],[17,'Teen'],[18,'YoungAdult'],[24,'YoungAdult'],
      [25,'Adult'],[44,'Adult'],[45,'MiddleAge'],[64,'MiddleAge'],[65,'Elderly']];
    for(const [ageYears,lifeStage] of boundaries){
      const ageOnly=paint(r(sleep,{ageYears}));
      const explicit=paint(r(sleep,{ageYears,lifeStage}));
      assert.equal(ageOnly.body.stage,['YoungAdult','MiddleAge'].includes(lifeStage)?'Adult':lifeStage);
      assert.deepEqual(ageOnly,explicit,`age ${ageYears}: atlas/body/marker parity`);
    }
    const adult=paint(r(sleep,{ageYears:5,lifeStage:'Adult'}));
    for(const lifeStage of ['FutureStage','constructor','',null]){
      assert.deepEqual(paint(r(sleep,{ageYears:5,lifeStage})),adult);
    }
    const gather=paint(r(p({contextActionToken:'284',artifactTool:tool()}),{lifeStage:'Adult'}));
    assert.equal(gather.body.action,'gather');
    assert.equal(gather.tool,true);
    const completed=paint(r(p({contextActionToken:'0',artifactTool:tool()}),{lifeStage:'Adult'}));
    assert.equal(completed.body.action,'idle');
    assert.equal(completed.tool,false);
    const legacy=paint(r(p({contextActionToken:undefined}),{lifeStage:'Adult'}));
    assert.equal(legacy.body.action,'gather');
    assert.equal(legacy.tool,false);
  });

  test('F2b motion state maps active Core actions and retains real movement priority',()=>{
    const tracker=new FieldResidentMotion();
    const person=r(p());
    const idle=tracker.frame(person,16,16,1000);
    assert.equal(idle.pose,'gather');
    const moved=tracker.frame(person,16.6,16,1110);
    assert.equal(moved.pose,'walk');
    assert.equal(tracker.frame(person,16.6,16,1520).pose,'gather');
    tracker.reset();
    const far=tracker.frame(r(p({targetGridX:55})),16,16,1700);
    assert.equal(far.pose,'idle');
  });

  test('F2b real age-scaled field actor preserves Core footpoint and selection',()=>{
    const terrain=windowOf([chunk(0,0,'None',.5,{forestCoverage01:0})],0,0,'stage');
    const {ctx}=canvas();
    const sprites={draw:()=>true};
    const continuity=new ResidentContinuity();
    const draw=(lifeStage)=>{
      const person=r(null,{lifeStage});
      const result=paintFieldWorld(ctx,{
        width:700,height:450,centerChunkX:0,centerChunkY:0,zoom:1,
      },{
        terrain,residents:[person],civilization:{available:false},
        centerX:0,centerY:0,zoom:1,selectedResidentId:person.id,
      },continuity,sprites);
      return result.markers.find(m=>m.kind==='resident');
    };
    const baby=draw('Baby'),adult=draw('Adult'),elder=draw('Elderly');
    assert.ok(baby.radius<adult.radius);
    assert.ok(elder.radius<adult.radius);
    assert.equal(baby.x,adult.x);
    assert.equal(baby.y,adult.y);
    assert.equal(elder.x,adult.x);
  });
}
