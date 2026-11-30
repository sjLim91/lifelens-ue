#!/usr/bin/env node
// Verify the existing native resident fixture with Chromium CDP.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {correctFootClearance, widenForegroundFoliageSightlines, compareFoliage} from './resident-presentation-prototype.mjs';

const url=process.argv[2],browser=process.argv[3]||'google-chrome',
  output=resolve(process.argv[4]||'field-visual-review.png');
if(!url||!/^https?:\/\//.test(url))throw Error('usage: native-resident-audit-browser URL CHROMIUM OUTPUT.json');
const profile=mkdtempSync(join(tmpdir(),'lifelens-field-v3-'));
const chrome=spawn(browser,[
  '--headless=new','--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--no-first-run','--remote-allow-origins=*','--remote-debugging-port=0',
  `--user-data-dir=${profile}`,'about:blank',
],{stdio:'ignore'});
let socket,sequence=0;
const pending=new Map(),errors=[],sleep=ms=>new Promise(r=>setTimeout(r,ms));
const send=(method,params={})=>new Promise((res,rej)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);rej(Error(method+' timeout'));},45000);
  pending.set(id,{res:x=>{clearTimeout(timeout);res(x);},
    rej:e=>{clearTimeout(timeout);rej(e);}});
  socket.send(JSON.stringify({id,method,params}));
});
try{
  const deadline=Date.now()+80000;
  let port;
  while(Date.now()<deadline){
    try{port=Number(readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);
      if(port>0)break;}catch{}
    if(chrome.exitCode!==null)throw Error('Chrome closed before field QA');
    await sleep(200);
  }
  assert(port,'Chrome debugging port unavailable');
  const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab=tabs.find(t=>t.type==='page');
  assert(tab?.webSocketDebuggerUrl,'no browser target');
  socket=new WebSocket(tab.webSocketDebuggerUrl);
  socket.addEventListener('message',event=>{
    const msg=JSON.parse(event.data);
    if(msg.id!==undefined){
      const p=pending.get(msg.id);if(!p)return;pending.delete(msg.id);
      if(msg.error)p.rej(Error(msg.error.message));else p.res(msg.result);
    } else if(msg.method==='Runtime.exceptionThrown'){
      errors.push(msg.params?.exceptionDetails?.text??'runtime error');
    } else if(msg.method==='Runtime.consoleAPICalled' && msg.params.type==='error'){
      const message=msg.params.args.map(arg=>arg.value??arg.description??'').join(' ');
      if(message.includes('THREE.WebGLProgram: Shader Error'))errors.push(message);
    }
  });
  await Promise.race([
    new Promise((res,rej)=>{socket.addEventListener('open',res,{once:true});
      socket.addEventListener('error',rej,{once:true});}),
    sleep(12000).then(()=>{throw Error('WebSocket timeout');}),
  ]);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1000,height:760,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url});

  const evaluate=async expression=>{
    const response=await send('Runtime.evaluate',{awaitPromise:true,returnByValue:true,expression});
    if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
    return response.result.value;
  };
  async function until(expression) {
    const deadline=Date.now()+90000;
    while(Date.now()<deadline){
      const value=await evaluate(expression);
      if(value) return value;
      await sleep(300);
    }
    throw Error('Timed out: '+expression);
  }
  if(!new URL(url).pathname.endsWith('/fixture.html')){
    const qa='window.__nativeResidentObserver';
    await until(`${qa}?.store.getSnapshot().runtime.status==='ready'`);
    await evaluate(`(()=>{const q=${qa};q.actions.setSimulationSpeed(0);q.actions.createWorld('77');q.actions.setSimulationSpeed(0);})()`);
    await until(`(()=>{const q=${qa},a=q.sample().actors;return q.store.getSnapshot().terrain?.worldSeed==='77'&&a.length===4&&a.every(x=>x.native);})()`);
    const before=await evaluate(`${qa}.sample()`);
    assert.equal(before.actors.filter(row=>row.sex==='Female').length,2);
    assert.equal(before.actors.filter(row=>row.sex==='Male').length,2);
    assert(before.actors.every(row=>row.version==='MakeHuman-native-v1'&&row.visible));
    const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(shot.data,'base64'));
    await evaluate(`${qa}.actions.setSimulationSpeed(1)`);
    await until(`${qa}.sample().minute>${before.minute}`);
    const frames=await evaluate(`(async()=>{
      const q=${qa}, world=q.world;
      const {setNativeResidentLOD}=await import('/src/render/resident-native-body.ts');
      const cachedVertices=new WeakMap();
      function inspectFeet(actor) {
        const level=actor.model.getObjectByName('LifeLensNativeResident')?.children.find(child=>child.visible);
        const body=level?.children.find(child=>child.name==='LifeLensAuthoredAnatomicalBody'||child.name.startsWith('NativeResidentBody:'));
        if(!body?.isSkinnedMesh) return null;
        const geometry=body.geometry;
        let indices=cachedVertices.get(geometry);
        if(!indices) {
          indices={l:[],r:[]};
          const joints=geometry.getAttribute('skinIndex'), weights=geometry.getAttribute('skinWeight');
          const footBones={l:new Set(['foot_l','ball_l','ball_leaf_l']),r:new Set(['foot_r','ball_r','ball_leaf_r'])};
          for(let i=0;i<joints.count;i++) {
            const influence={l:0,r:0};
            for(let k=0;k<4;k++) {
              const name=body.skeleton.bones[joints.getComponent(i,k)]?.name;
              for(const side of ['l','r']) if(footBones[side].has(name)) influence[side]+=weights.getComponent(i,k);
            }
            for(const side of ['l','r']) if(influence[side]>=.5) indices[side].push(i);
          }
          cachedVertices.set(geometry,indices);
        }
        actor.root.updateMatrixWorld(true);
        body.skeleton.update();
        const point=actor.root.position.clone();
        const feet={};
        for(const side of ['l','r']){
          let sample=null;
          for(const index of indices[side]){
            body.getVertexPosition(index,point).applyMatrix4(body.matrixWorld);
            const ground=world.sampleGroundHeight(point.x,point.z);
            const clearance=point.y-ground;
            if(!sample || clearance<sample.clearance) sample={point:point.toArray(),ground,clearance};
          }
          feet[side]=sample;
        }
        return {level:level.name,feet};
      }
      function compareDistances(actor) {
        const levels=actor.model.getObjectByName('LifeLensNativeResident').children;
        const visibility=levels.map(level=>level.visible);
        try {
          return [4,12,25].map(distance=>{
            setNativeResidentLOD(actor.model,distance);
            const original=inspectFeet(actor);
            const correction=(${correctFootClearance})(actor,original,inspectFeet);
            return {distance,...original,...correction};
          });
        } finally {
          levels.forEach((level,index)=>{level.visible=visibility[index];});
        }
      }
      const started=performance.now(), rows=[];
      while(rows.length<96 && performance.now()-started<32000){
        const timestamp=await new Promise(requestAnimationFrame);
        const sample=q.sample();
        rows.push({timeMs:timestamp,minute:sample.minute,actors:sample.actors.map(actor=>{
          const live=world.residentLayer.actors.get(actor.id);
          const started=performance.now();
          const contact=inspectFeet(live);
          const measured=performance.now();
          const {lift,corrected}=(${correctFootClearance})(live,contact,inspectFeet);
          const finished=performance.now();
          return {...actor,contact,lift,corrected,
            measureMs:measured-started, correctionAndRecheckMs:finished-measured,
            ...(rows.length<6 ? {distances:compareDistances(live)} : {})};
        })});
        if(rows.length>=20 && sample.minute>=${before.minute+40}) break;
      }
      q.actions.setSimulationSpeed(0);
      return rows;
    })()`);
    const after=await evaluate(`${qa}.sample()`);
    writeFileSync(output,JSON.stringify({seed:'77',before,after,frames,errors},null,2)+'\n');
    assert(frames.length>1 && after.minute>before.minute);
    assert.deepEqual(after.actors.map(row=>row.id).sort(),before.actors.map(row=>row.id).sort());
    assert(after.actors.every(row=>row.native && row.coreGrid.every(Number.isFinite)));
    const contacts=frames.flatMap(frame=>frame.actors.flatMap(actor=>Object.values(actor.contact?.feet??{})));
    assert(contacts.length && contacts.every(contact=>contact && Number.isFinite(contact.clearance)));
    const pairs=frames.flatMap(frame=>frame.actors.flatMap(actor=>actor.distances??[]));
    assert(pairs.length>=24,'expected at least two matched four-resident frames');
    for(const pair of pairs){
      const expected={4:'near',12:'mid',25:'far'}[pair.distance];
      assert.equal(pair.level,'NativeResidentLOD:'+expected);
      assert(Object.values(pair.feet).every(foot=>foot&&Number.isFinite(foot.clearance)));
      assert(Object.values(pair.corrected).every(foot=>foot.clearance>=-1e-5));
    }
    const foliage=await evaluate(`(${compareFoliage})(${qa},${widenForegroundFoliageSightlines})`);
    assert(foliage.materials>0);
    for(const variant of ['baseline','candidate']){
      const {image}=foliage[variant];
      writeFileSync(output.replace(/\.json$/,`-foliage-${variant}.jpg`),Buffer.from(image.split(',')[1],'base64'));
      delete foliage[variant].image;
    }
    assert.deepEqual(errors,[]);
    writeFileSync(output,JSON.stringify({seed:'77',before,after,frames,foliage,errors},null,2)+'\n');
  } else {
    await until('window.nativeReady===true');
    const adults=await evaluate('nativeQA.sample()');
    assert.equal(adults.length,2);
    for(const row of adults){
      assert(row.native && row.sameSkeleton && row.uv && row.texture);
      assert.equal(row.version,'MakeHuman-native-v1');
      assert(row.tiers[0].triangles>row.tiers[1].triangles && row.tiers[1].triangles>row.tiers[2].triangles);
      assert(row.bounds.min[1]>=-.01);
    }
    if(process.argv[5]==='sleep-support'){
      const report=await evaluate(`(async()=>{
        const {layer,facts}=nativeQA;
        const {WORLD_GRID_CONTRACT:grid}=await import('/src/runtime/lifelens-contract.ts');
        const span=grid.gridCellsPerChunk;
        const entries=[{id:'mat',kind:'Facility',facilityKind:'SleepingPlace',state:'Operational',gridX:span/2,gridY:span/2}];
        const samples=[];
        for(const [sex,ageYears,lifeStage] of [['Female',30,'Adult'],['Male',4,'Child'],['Female',16,'Teen'],['Male',80,'Elderly']]){
          for(const bedding of [false,true]){
            const terrain={available:true,worldSeed:'native-slope-review',centerChunkX:0,centerChunkY:0,
              chunks:[{x:0,y:0,waterKind:'None',elevation01:.012,
                elevationSamples:Array.from({length:289},(_,i)=>.004+.016*(i%17)/16)}],
              humanTraces:{entries:bedding?entries:[]}};
            const resident={...facts[0],id:sex+'-'+ageYears+'-'+bedding,sex,ageYears,lifeStage,
              gridX:span/2,gridY:span/2,
              presentation:{active:true,kind:'Physical',physicalGoal:'Sleep',phase:'Interacting',
                hasTargetGrid:true,targetGridX:span/2,targetGridY:span/2}};
            layer.setResidents([resident],terrain,0,0);
            const actor=layer.actors.get(resident.id);
            const initial=actor.root.position.toArray();
            for(let frame=0;frame<300&&!actor.sleepMotion.resting;frame++)layer.update(1/60);
            actor.root.updateMatrixWorld(true);
            const row=nativeQA.sample().find(row=>row.id===resident.id);
            samples.push({sex,ageYears,lifeStage,bedding,body:row.bounds,native:row.native,
              resting:actor.sleepMotion.resting,initial,position:actor.root.position.toArray(),
              support:actor.sleepSupportHeightWorldUnits});
          }
        }
        return samples;
      })()`);
      assert.equal(report.length,8);
      for(const row of report){
        assert(row.native && row.resting,JSON.stringify(row));
        assert.deepEqual(row.position,row.initial);
        const clearance=row.body.min[1]-row.position[1]-row.support;
        assert(clearance>=0 && clearance<=.018,JSON.stringify(row));
      }
      assert.deepEqual(errors,[]);
      writeFileSync(output,JSON.stringify({report,errors},null,2)+'\n');
    }else if(process.argv[5]==='wardrobe'){
      const states=[];
      for(const state of ['base','owned','worn','removed']){
        const {front,side,residents,shaderErrors}=await evaluate(`nativeQA.wardrobe(${JSON.stringify(state)})`);
        assert.equal(residents.length,2);
        for(const row of residents){
          assert.deepEqual(row.worn,Array(3).fill(state==='worn'));
          assert(row.sameSkeleton && !row.overlay);
        }
        assert.equal(shaderErrors,0);
        if(state==='worn'){
          for(const [view,data] of Object.entries({front,side}))
            writeFileSync(output.replace(/\.json$/,`-${view}.png`),Buffer.from(data.split(',')[1],'base64'));
        }
        states.push({state,residents,shaderErrors});
      }
      assert.deepEqual(errors,[]);
      writeFileSync(output,JSON.stringify({states,errors},null,2)+'\n');
    }else if(['walk','actions','sleep'].includes(process.argv[5])){
      const walk=await evaluate(`(async()=>{
        const {layer,facts}=nativeQA;
        const {fieldSleepSideRows}=await import('/src/render/field-asset-atlas.ts');
        const sleepAtlas=${process.argv[5]==='sleep'};
        const actionAtlas=${process.argv[5]==='actions'};
        const {fieldRigActionClips}=await import('/src/render/field-rig-actions.ts');
        const fiberWrap=${process.argv[7]==='wrap'};
        const {WORLD_GRID_CONTRACT:g}=await import('/src/runtime/lifelens-contract.ts');
        const source={...facts[${process.argv[6]==='male'?1:0}],gridX:g.gridCellsPerChunk*.35,gridY:g.gridCellsPerChunk*.5};
        const stages={baby:['Baby',.7],toddler:['Toddler',3],child:['Child',9],teen:['Teen',15],elderly:['Elderly',78]};
        const stage=stages[${JSON.stringify(process.argv[8]??'adult')}];
        if(stage) [source.lifeStage,source.ageYears]=stage;
        const chunks=[-1,0,1].map(x=>({x,y:0,waterKind:'None',elevation01:.02+.012*x,
          elevationSamples:Array.from({length:289},(_,i)=>.02+.012*(x+(i%17)/16))}));
        const terrain={available:true,worldSeed:'walk-slope-fixture',centerChunkX:0,centerChunkY:0,chunks};
        layer.setSimulationSpeed(1);
        layer.setResidents([source],terrain,0,0);
        layer.rebasePresentation();
        const moving={...source,gridX:g.gridCellsPerChunk*.8};
        layer.setResidents([moving],terrain,0,0);
        const actor=layer.actors.get(source.id);
        const entry=performance.getEntriesByType('resource').find(item=>new URL(item.name).pathname.endsWith('/three.js'));
        const THREE=await import(entry.name);
        const spriteRenderer=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
        spriteRenderer.setSize(96,112);
        spriteRenderer.setClearColor(0,0);
        const spriteScene=new THREE.Scene();
        // Warm, matte lighting for the illustrated field. This setup is only
        // used during the atlas bake, and never attached to the live 3D scene.
        spriteScene.add(new THREE.HemisphereLight(0xffe0bd,0x746758,2.65));
        const light=new THREE.DirectionalLight(0xffe9ce,1.85);
        light.position.set(-3,5,6);
        spriteScene.add(light);
        const {bastWeaveGLSL}=await import('/src/render/resident-fiber-cloth.ts');
        function applyFieldPalette(root){
          const restore=[];
          const seen=new Set();
          root.traverse(object=>{
            const material=object.material;
            if(!material?.userData.observerBasicClothing||seen.has(material))return;
            seen.add(material);
            const compile=material.onBeforeCompile,cacheKey=material.customProgramCacheKey;
            object.geometry.computeBoundingBox();
            const bounds=object.geometry.boundingBox;
            const restCenter=(bounds.min.x+bounds.max.x)*.5;
            const restHeight=bounds.max.y-bounds.min.y;
            material.onBeforeCompile=function(shader,renderer){
              compile.call(this,shader,renderer);
              const top=shader.uniforms.llClothTop,bottom=shader.uniforms.llClothBottom;
              if(!top||!bottom)throw Error('Field walk bake requires the native cloth uniforms');
              top.value=new THREE.Color(fiberWrap?'#a19375':'#684c38');
              bottom.value=new THREE.Color(fiberWrap?'#918267':'#63483b');
              const colorLine='diffuseColor.rgb = mix(diffuseColor.rgb, llCloth, vLlBasicClothing.x);';
              if(fiberWrap){
                // Tarkhan's surviving bodice motivates the V and pleats.
                // Rest-space coordinates keep these on the body during bends.
                shader.uniforms.llBodiceRest={value:new THREE.Vector3(restCenter,bounds.min.y,restHeight)};
                shader.vertexShader=shader.vertexShader.replace('#include <common>',
                  '#include <common>\\nuniform vec3 llBodiceRest;\\nvarying vec2 vLlBodiceRest;');
                shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
                  '#include <begin_vertex>\\nvLlBodiceRest=(position.xy-llBodiceRest.xy)/llBodiceRest.z;');
                shader.fragmentShader='varying vec2 vLlBodiceRest;\\n'+shader.fragmentShader;
                shader.fragmentShader=shader.fragmentShader.replace(colorLine,[
                  'float cloth=vLlBasicClothing.x*llFiberCoverage(vLlBodiceRest);',
                  'vec3 fieldCloth=llCloth*llFiberBodice(vLlBodiceRest);',
                  '#ifdef USE_MAP',
                  'fieldCloth*=llBastWeave(vMapUv);',
                  '#endif',
                  'diffuseColor.rgb=mix(diffuseColor.rgb,fieldCloth,cloth);'
                ].join('\\n'));
              }else{
                shader.fragmentShader=shader.fragmentShader.replace(colorLine,colorLine+
                  '\\n#ifdef USE_MAP\\nfloat llFieldFiber=sin(vMapUv.x*410.0+vMapUv.y*119.0)*sin(vMapUv.y*287.0-vMapUv.x*33.0);diffuseColor.rgb*=1.0+llFieldFiber*.075*vLlBasicClothing.x;\\n#endif');
              }
              shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
                'outgoingLight*=mix(.77,1.0,smoothstep(0.0,.47,abs(dot(normal,normalize(vViewPosition)))));\\n#include <opaque_fragment>');
            };
            material.customProgramCacheKey=()=>cacheKey.call(material)+':field-earth-palette';
            material.needsUpdate=true;
            restore.push(()=>{
              material.onBeforeCompile=compile;
              material.customProgramCacheKey=cacheKey;
              material.needsUpdate=true;
            });
          });
          return ()=>restore.forEach(reset=>reset());
        }
        const camera=new THREE.OrthographicCamera();
        const atlas=document.createElement('canvas');atlas.width=96*(sleepAtlas?1:actionAtlas?4*fieldRigActionClips.length:13);atlas.height=112*8;
        const atlasContext=atlas.getContext('2d');
        const baked=new Map();
        let spritePivot;
        // The torso cloth uses the skinned body material. Only the loose
        // cloth below the waist needs a separate surface.
        const ringSize=32;
        const ringCount=4;
        const garmentGeometry=new THREE.BufferGeometry();
        const garmentPositions=new Float32Array(ringCount*(ringSize+1)*3);
        const garmentUVs=new Float32Array(ringCount*(ringSize+1)*2);
        const garmentIndices=[];
        for(let ring=0;ring<ringCount;ring++)for(let i=0;i<=ringSize;i++){
          const a=ring*(ringSize+1)+i;
          garmentUVs.set([i/ringSize,ring/(ringCount-1)],a*2);
          if(ring===ringCount-1||i===ringSize)continue;
          const next=a+ringSize+1;
          garmentIndices.push(a,a+1,next,a+1,next+1,next);
        }
        garmentGeometry.setAttribute('position',new THREE.BufferAttribute(garmentPositions,3));
        garmentGeometry.setAttribute('uv',new THREE.BufferAttribute(garmentUVs,2));
        garmentGeometry.setIndex(garmentIndices);
        const garmentMaterial=new THREE.MeshStandardMaterial({
          color:fiberWrap?0xa19375:0x684c38,roughness:1,side:THREE.DoubleSide
        });
        garmentMaterial.onBeforeCompile=shader=>{
          shader.vertexShader='varying vec2 vGarmentUV;\\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\\nvGarmentUV=uv;');
          shader.fragmentShader=(fiberWrap?bastWeaveGLSL:'')+'varying vec2 vGarmentUV;\\n'+shader.fragmentShader;
          shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
            '#include <color_fragment>\\n'+
            'float fold=sin(vGarmentUV.x*62.8319+.6*sin(vGarmentUV.y*12.0));'+
            'float weave=sin(vGarmentUV.x*410.0)*sin(vGarmentUV.y*287.0);'+
            'float waist=(1.0-smoothstep(.11,.16,vGarmentUV.y));'+
            (fiberWrap?'diffuseColor.rgb*=llBastWeave(vGarmentUV)*(1.0+fold*.055)*(1.0-waist*.24);'
              :'diffuseColor.rgb*=(1.0+fold*.055+weave*.055)*(1.0-waist*.24);'));
        };
        const garment=new THREE.Mesh(garmentGeometry,garmentMaterial);
        garment.frustumCulled=false;
        function fitTunic(height,heading){
          const joints=actor.procedural.rig.joints;
          const position=name=>joints.get(name).getWorldPosition(new THREE.Vector3());
          const hip=position('pelvis'),spine=position('spine');
          const left=position('leftThigh'),right=position('rightThigh');
          const drape=fiberWrap?.60:.49;
          const leftHem=left.clone().lerp(position('leftCalf'),drape);
          const rightHem=right.clone().lerp(position('rightCalf'),drape);
          const thighs=left.clone().lerp(right,.5);
          const hem=leftHem.clone().lerp(rightHem,.5);
          const lateral=new THREE.Vector3(Math.cos(heading),0,-Math.sin(heading));
          const forward=new THREE.Vector3(Math.sin(heading),0,Math.cos(heading));
          const span=leftHem.clone().sub(rightHem);
          const shapes=[
            {center:hip.clone().lerp(spine,.18),width:height*.103,depth:height*.087},
            {center:hip.clone().lerp(thighs,.52),width:height*.124,depth:height*.105},
            {center:thighs.clone().lerp(hem,.5),width:height*.125+Math.abs(span.dot(lateral))*.18,
              depth:height*.083+Math.abs(span.dot(forward))*.28},
            {center:hem,width:height*.112+Math.abs(span.dot(lateral))*.42,
              depth:height*.074+Math.abs(span.dot(forward))*.47},
          ];
          for(const [ring,{center,width,depth}] of shapes.entries())for(let i=0;i<=ringSize;i++){
            const angle=i*2*Math.PI/ringSize;
            const fold=1+.032*Math.sin(angle*7+ring*.45);
            const point=center.clone().addScaledVector(lateral,Math.cos(angle)*width*fold)
              .addScaledVector(forward,Math.sin(angle)*depth*fold);
            if(ring===ringCount-1)point.y+=height*(.012*Math.cos(angle)+.004*Math.sin(angle*5));
            garmentPositions.set(point.toArray(),(ring*(ringSize+1)+i)*3);
          }
          garmentGeometry.attributes.position.needsUpdate=true;
          garmentGeometry.computeVertexNormals();
        }
        function bakeFrame(bin,phase,sleeping=false){
          const root=actor.root,parent=root.parent,base=root.position,heading=root.rotation.y;
          const height=root.scale.y;
          camera.top=height*.63;camera.bottom=-height*.63;
          camera.right=camera.top*96/112;camera.left=-camera.right;camera.updateProjectionMatrix();
          spriteScene.add(root);
          root.updateMatrixWorld(true);
          // The male outfit follows the skinned legs separately, using the
          // existing knee-length cloth coverage on the body.
          if(source.sex==='Female'&&!sleeping){
            fitTunic(height,heading);
            spriteScene.add(garment);
          }
          const restorePalette=applyFieldPalette(root);
          try{
            for(let direction=0;direction<8;direction++){
              const row=sleeping?fieldSleepSideRows[direction]:direction;
              const angle=heading+row*Math.PI/4+(sleeping?Math.PI/8:0);
              camera.position.set(base.x+Math.sin(angle)*2,base.y+height*1.2,base.z+Math.cos(angle)*2);
              camera.lookAt(base.x,base.y+height*.51,base.z);
              camera.updateMatrixWorld(true);
              const pivot=base.clone().project(camera);
              spritePivot=[(pivot.x+1)*48,(1-pivot.y)*56];
              spriteRenderer.render(spriteScene,camera);
              atlasContext.drawImage(spriteRenderer.domElement,bin*96,direction*112);
            }
          }finally{restorePalette();garment.removeFromParent();parent.add(root);}
          baked.set(bin,phase);
        }
        function poseSideSleeper(){
          const joints=actor.procedural.rig.joints;
          const at=name=>joints.get(name).getWorldPosition(new THREE.Vector3());
          const up=new THREE.Vector3(0,1,0);
          const pelvis=at('pelvis');
          const axis=at('head').sub(pelvis).setY(0).normalize();
          const across=new THREE.Vector3().crossVectors(axis,up);
          function aim(name,child,target){
            const bone=joints.get(name);
            const from=at(child).sub(at(name)).normalize();
            const delta=new THREE.Quaternion().setFromUnitVectors(from,target.normalize());
            const parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
            bone.quaternion.premultiply(parent.clone().invert().multiply(delta).multiply(parent));
            bone.updateWorldMatrix(false,true);
          }
          const curl=source.lifeStage==='Baby' ? 1.35
            : source.lifeStage==='Toddler' ? .95
            : source.lifeStage==='Child' ? .45 : 0;
          for(const [side,sign] of [['left',-1],['right',1]]){
            const kneeLift=(sign===1?1.05:.7)+curl;
            aim(side+'Thigh',side+'Calf',axis.clone().negate().addScaledVector(up,kneeLift));
            aim(side+'Calf',side+'Foot',axis.clone().negate().addScaledVector(up,-1.35-curl));
          }
          function restArm(side,target,front){
            const shoulder=at(side+'Arm');
            const elbow=at(side+'Forearm');
            const upper=shoulder.distanceTo(elbow);
            const lower=elbow.distanceTo(at(side+'Hand'));
            const direction=target.sub(shoulder);
            const reach=Math.max(Math.abs(upper-lower)+.002,Math.min(direction.length(),upper+lower-.002));
            direction.normalize();
            const bend=axis.clone().negate().addScaledVector(front,.5).addScaledVector(up,-.45);
            bend.addScaledVector(direction,-bend.dot(direction)).normalize();
            const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
            const upperDirection=direction.clone().multiplyScalar(along)
              .addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
            aim(side+'Arm',side+'Forearm',upperDirection);
            aim(side+'Forearm',side+'Hand',shoulder.clone().addScaledVector(direction,reach).sub(at(side+'Forearm')));
            const wrist=side+'Hand';
            joints.get(wrist).quaternion.copy(actor.procedural.rig.rest.get(wrist));
            joints.get(wrist).updateWorldMatrix(false,true);
          }
          // Roll around the hips, then seat the lowest skinned point on the
          // original support plane. The atlas still pivots at the Core root.
          const {root,visual,model}=actor;
          const orient=root.getWorldQuaternion(new THREE.Quaternion());
          function rotateOnSupport(rotationAxis,angle){
            const pivot=at('pelvis');
            const rotation=new THREE.Quaternion().setFromAxisAngle(rotationAxis,angle);
            visual.quaternion.premultiply(orient.clone().invert().multiply(rotation).multiply(orient));
            root.updateMatrixWorld(true);
            visual.position.add(root.worldToLocal(pivot).sub(root.worldToLocal(at('pelvis'))));
            root.updateMatrixWorld(true);
          }
          rotateOnSupport(axis,1.12);
          const body=model.getObjectByName('LifeLensAuthoredAnatomicalBody');
          const point=new THREE.Vector3();
          const indices=body.geometry.attributes.skinIndex;
          const weights=body.geometry.attributes.skinWeight;
          const region=[];
          for(let i=0;i<indices.count;i++){
            let dominant=0;
            for(let j=1;j<4;j++)if(weights.getComponent(i,j)>weights.getComponent(i,dominant))dominant=j;
            const name=body.skeleton.bones[indices.getComponent(i,dominant)].name.toLowerCase();
            if(name==='pelvis'||name==='spine_01')region.push('hip');
            else if(/^spine_0[23]$|^clavicle/.test(name))region.push('trunk');
            else if(/arm|hand|thumb|index|pinky|ring|middle/.test(name))region.push(name.endsWith('_l')?'leftArm':'rightArm');
            else if(/thigh|calf|foot|ball/.test(name))region.push(name.endsWith('_l')?'leftLeg':'rightLeg');
            else region.push('other');
          }
          function surfaces(){
            body.updateWorldMatrix(true,true);
            body.skeleton.update();
            const low={hip:Infinity,trunk:Infinity,leftArm:Infinity,rightArm:Infinity,leftLeg:Infinity,rightLeg:Infinity,other:Infinity};
            for(let i=0;i<indices.count;i++){
              body.getVertexPosition(i,point).applyMatrix4(body.matrixWorld);
              low[region[i]]=Math.min(low[region[i]],point.y);
            }
            return low;
          }
          const front=up.clone().applyAxisAngle(axis,1.12).setY(0).normalize();
          for(let i=0;i<3;i++){
            let low=surfaces();
            const pitch=THREE.MathUtils.clamp((low.hip-low.trunk)/(root.scale.y*.23),-.27,.27);
            rotateOnSupport(across,pitch);
            low=surfaces();
            const contact=Math.min(low.hip,low.trunk);
            const height=root.scale.y;
            restArm('left',at('head').addScaledVector(axis,-height*.095)
              .addScaledVector(front,height*.10).setY(contact+height*.047),front);
            restArm('right',at('spine').addScaledVector(axis,height*.10)
              .addScaledVector(front,height*.16).setY(contact+height*.055),front);
            low=surfaces();
            for(const side of ['left','right']){
              for(const [regionName,bone,child] of [['Arm','Arm','Forearm'],['Leg','Thigh','Calf']]){
                const clearance=contact-low[side+regionName];
                if(clearance<=.002)continue;
                aim(side+bone,side+child,at(side+child).sub(at(side+bone)).addScaledVector(up,clearance*.95));
              }
            }
          }
          const fingerAxis=new THREE.Vector3(1,0,0);
          for(const side of ['left','right'])joints.get(side+'Hand').traverse(bone=>{
            if(/^(index|middle|ring|pinky)_0[23]_/.test(bone.name))bone.rotateOnAxis(fingerAxis,.24);
          });
          for(let i=0;i<3;i++){
            const low=surfaces();
            const torso=Math.min(low.hip,low.trunk);
            for(const [regionName,bone,child] of [
              ['leftArm','leftArm','leftForearm'],['rightArm','rightArm','rightForearm'],
              ['leftLeg','leftThigh','leftCalf'],['rightLeg','rightThigh','rightCalf'],
              ['other','neck','head'],
            ]){
              const gap=torso-low[regionName];
              if(gap>.004)
                aim(bone,child,at(child).sub(at(bone)).addScaledVector(up,gap*1.5));
            }
          }
          const contact=surfaces();
          const support=Math.min(...Object.values(contact));
          visual.position.y+=(root.getWorldPosition(point).y+.004-support)/root.scale.y;
          root.updateMatrixWorld(true);
          const ground=root.getWorldPosition(point).y;
          const seated=surfaces();
          return Object.fromEntries(Object.entries(seated).map(([name,y])=>[name,y-ground]));
        }
        if(sleepAtlas){
          layer.setResidents([source],terrain,0,0);
          layer.rebasePresentation();
          layer.update(1/60);
          actor.procedural.beforeMotion();
          actor.lifeShape.beforeMotion();
          actor.sleepMotion.update(true,10,0,actor.root.scale.y,actor.mixer,actor.uniqueActions);
          if(!actor.sleepMotion.resting)throw Error('Native sleeper did not settle');
          const contact=poseSideSleeper();
          bakeFrame(0,0,true);
          garmentGeometry.dispose();
          garmentMaterial.dispose();
          spriteRenderer.dispose();
          return {clips:{sleep:'ResidentSleepMotion with side-lying rest pose'},contact,spritePivot,sprite:atlas.toDataURL('image/png')};
        }
        if(actionAtlas){
          layer.setResidents([source],terrain,0,0);
          layer.rebasePresentation();
          layer.update(1/60);
          const clips={};
          for(const [index,key] of fieldRigActionClips.entries()){
            actor.procedural.beforeMotion();
            actor.lifeShape.beforeMotion();
            actor.mixer.stopAllAction();
            const action=actor.actions.get(key);
            if(!action||action.getClip().name==='Idle_Loop')throw Error('Missing action clip '+key);
            clips[key]=action.getClip().name;
            action.reset().play();
            for(let frame=0;frame<4;frame++){
              const phase=(frame+.5)/4;
              action.time=action.getClip().duration*phase;
              actor.mixer.update(0);
              bakeFrame(index*4+frame,phase);
            }
          }
          garmentGeometry.dispose();
          garmentMaterial.dispose();
          spriteRenderer.dispose();
          return {clips,spritePivot,sprite:atlas.toDataURL('image/png')};
        }
        const samples=[];
        let image;
        for(let frame=0;frame<150;frame++){
          layer.update(1/60);
          const feet=Object.fromEntries(['left','right'].map(side=>{
            const state=actor.procedural.footPlant[side];
            const ankle=actor.procedural.rig.joints.get(side+'Foot').getWorldPosition(actor.root.position.clone());
            return [side,{planted:state.planted,weight:state.weight,anchor:state.anchor.toArray(),ankle:ankle.toArray()}];
          }));
          samples.push({frame,action:actor.active,root:actor.root.position.toArray(),pelvisDrop:actor.procedural.pelvisDrop,feet});
          if(frame===40)image=nativeQA.render();
          const action=actor.actions.get('walk');
          if(actor.active==='walk'&&action&&action.getEffectiveWeight()>.9){
            const phase=action.time/action.getClip().duration;
            const bin=Math.min(7,Math.floor(phase*8));
            if(!baked.has(bin))bakeFrame(bin,phase);
          }
        }
        layer.rebasePresentation();
        const cleared=Object.values(actor.procedural.footPlant).every(state=>!state.planted&&!state.weight);
        if(actor.active!=='idle')throw Error('Walking fixture did not settle into idle');
        bakeFrame(8,0);
        // Sample the same composed fiber-gather clip used by the 3D renderer.
        // This is atlas authoring, so it neither synthesizes nor advances a Core action.
        actor.procedural.beforeMotion();
        actor.lifeShape.beforeMotion();
        actor.mixer.stopAllAction();
        const gathering=actor.actions.get('gatherFiber');
        if(!gathering||gathering.getClip().name==='Idle_Loop')throw Error('Fiber gathering clip unavailable');
        gathering.reset().play();
        for(let i=0;i<4;i++){
          const phase=(i+.5)/4;
          gathering.time=gathering.getClip().duration*phase;
          actor.mixer.update(0);
          bakeFrame(9+i,phase);
        }
        garmentGeometry.dispose();
        garmentMaterial.dispose();
        spriteRenderer.dispose();
        return {samples,cleared,image,spritePivot,gatherClip:gathering.getClip().name,sprite:atlas.toDataURL('image/png'),baked:[...baked].sort((a,b)=>a[0]-b[0])};
      })()`);
      if(process.argv[5]!=='walk'){
        const {sprite,...report}=walk;
        assert.equal(Object.keys(report.clips).length,process.argv[5]==='sleep'?1:9);
        if(process.argv[5]==='sleep'){
          assert(Object.values(report.contact).every(height=>Number.isFinite(height)&&height>=0));
          assert(report.contact.hip<=.035&&report.contact.trunk<=.035);
        }
        assert.deepEqual(errors,[]);
        writeFileSync(output.replace(/\.json$/,'-atlas.png'),Buffer.from(sprite.split(',')[1],'base64'));
        writeFileSync(output,JSON.stringify({...report,errors},null,2)+'\n');
      }else{
        assert(walk.cleared);
        const frames=walk.samples.filter(frame=>frame.action==='walk');
        assert(frames.length>12);
        for(const side of ['left','right']){
          assert(frames.some(frame=>frame.feet[side].planted));
          assert(frames.some(frame=>!frame.feet[side].planted));
        }
        const {image,sprite,...result}=walk;
        assert.equal(result.baked.length,13,'expected walk, idle and four fiber-gather phases');
        writeFileSync(output.replace(/\.json$/,'.png'),Buffer.from(image.split(',')[1],'base64'));
        writeFileSync(output.replace(/\.json$/,'-atlas.png'),Buffer.from(sprite.split(',')[1],'base64'));
        assert.deepEqual(errors,[]);
        writeFileSync(output,JSON.stringify({...result,errors},null,2)+'\n');
      }
    }else{
      const lods=[];
      for(const [index,distance] of [4,12,25].entries()){
        const rows=await evaluate(`nativeQA.lod(${distance})`);
        assert(rows.every(row=>row.tiers.findIndex(tier=>tier.visible)===index));
        lods.push({distance,rows});
      }
      const stages=[];
      for(const [sex,age,stage] of [['Female',.3,'Baby'],['Male',5,'Child'],['Female',16,'Teen'],['Male',80,'Elderly']]){
        const rows=await evaluate(`nativeQA.stage(...${JSON.stringify([sex,age,stage])})`);
        assert(rows.length && rows.every(row=>row.native && row.sameSkeleton && Number.isFinite(row.bounds.min[1])));
        stages.push({sex,age,stage,rows});
      }
      assert.deepEqual(errors,[]);
      writeFileSync(output,JSON.stringify({adults,lods,stages,fixtureFloorY:-.012,errors},null,2)+'\n');
    }
  }
}catch(error){console.error(error);process.exitCode=1;}
finally{
  socket?.close();
  chrome.kill('SIGTERM');
  await sleep(400);
  if(chrome.exitCode===null) chrome.kill('SIGKILL');
  rmSync(profile,{recursive:true,force:true});
}
