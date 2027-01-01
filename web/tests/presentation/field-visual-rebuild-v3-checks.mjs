import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export function fieldVisualRebuildV3Checks({test,source,chunk,windowOf}){
  const {fieldWorldGroundColor,fieldShoreDistance,fieldOceanShoreDepth,fieldInlandWaterDepth,FieldTerrainCompositor,paintFieldShore}
    =source('render/field-terrain-compositor.ts');
  const {fieldObservedCampWashes,paintFieldCampGround}
    =source('render/field-settlement-illustration.ts');
  const {paintFieldWorld}=source('render/field-observer-renderer.ts');
  const {ResidentContinuity}=source('runtime/resident-continuity.ts');
  const {drawFieldResident}=source('render/field-resident-presentation.ts');

  test('Legacy vector fallback preserves explicitly observed Fiber wrap structure without synthetic garments',()=>{
    const garment={item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.67,durability:1};
    const base={id:'resident-actual-shape',name:'관찰자',sex:'Male'};
    const draw=(wornGarment,pose='idle',facing='S',mode='vector')=>{
      const calls=[],ctx={};
      for(const fn of ['save','restore','translate','scale','rotate','beginPath',
        'ellipse','fill','stroke','moveTo','lineTo','closePath','quadraticCurveTo','transform']){
        ctx[fn]=(...args)=>calls.push([fn,...args,ctx.fillStyle,ctx.strokeStyle,ctx.lineWidth]);
      }
      const resident={...base,civilization:wornGarment===undefined?undefined:{wornGarment}};
      const original=JSON.stringify(resident);
      let observed;
      const art=mode==='rig'?{rigResidentsEnabled:true,
        drawRigResident:(_ctx,_sex,wrapped)=>{observed=wrapped;return true;}}:
        mode==='loaded'?{drawResidentFrame:(_ctx,_sex,wrapped)=>{observed=wrapped;return true;}}:
        {drawResidentFrame:(_ctx,_sex,wrapped)=>{observed=wrapped;return false;}};
      drawFieldResident(ctx,resident,120,210,65,100,{facing,pose,step:0},art);
      assert.equal(JSON.stringify(resident),original);
      return {calls,observed};
    };
    for(const [pose,facing] of [['idle','S'],['idle','N'],['sleep','SW'],['walk','E']]){
      const neutral=draw(undefined,pose,facing);
      for(const unknown of [null,{...garment,material:'Hide'},{...garment,quantity:0},{...garment,durability:0},{...garment,quality:NaN}]){
        assert.deepEqual(draw(unknown,pose,facing),neutral,'unsupported/invalid/absent garment must preserve neutral fallback');
      }
      const worn=draw(garment,pose,facing);
      assert.equal(worn.observed,true);
      assert.ok(worn.calls.length>neutral.calls.length,'valid worn wrap must have distinct actual vector structure');
      const strands=(colour)=>{
        const i=worn.calls.findIndex(c=>c[0]==='stroke'&&c.at(-2)===colour);
        assert.ok(i>=0,'actual weave strand group is missing');
        const from=worn.calls.findLastIndex((c,j)=>j<i&&c[0]==='beginPath');
        return worn.calls.slice(from+1,i).filter(c=>c[0]==='lineTo');
      };
      assert.equal(strands('#72563b').length,3,'longitudinal fiber structure');
      assert.equal(strands('#e0c394').length,4,'crossing transverse fibers');
      for(const name of ['translate','rotate','transform']){
        assert.equal(worn.calls.filter(c=>c[0]===name).length-neutral.calls.filter(c=>c[0]===name).length,0,
          'material cue must not move the pose or ground point');
      }
      assert.deepEqual(worn,draw(garment,pose,facing),'same observed input and pose must paint deterministically');
      for(const mode of ['rig','loaded']){
        const normal=draw(garment,pose,facing,mode);
        assert.equal(normal.observed,true);
        assert.deepEqual(normal.calls,draw(undefined,pose,facing,mode).calls,'normal atlas path must not enter vector decoration');
      }
    }
  });

  test('Observed fiber wraps show crossed material strands inside their own panels only',()=>{
    const {wardrobe}=source('render/field-figure-costume.ts');
    const previousPath2D=globalThis.Path2D;
    try{
      globalThis.Path2D=class {constructor(d){this.d=d;}};
      const sample=(wrap,row,worn=false,fine=false)=>{
        const panels=[],stack=[],outside=[];let panel;
        const c={save(){stack.push(panel);},restore(){assert.ok(stack.length);panel=stack.pop();},
          translate(){},scale(){},rotate(){},transform(){},clip(path){
            assert.ok(path.d?.startsWith('M'));panel={shape:path.d,strands:[]};panels.push(panel);
          }};
        const b={c,path(d,fill,stroke,width){if(panel)panel.strands.push({d,fill,stroke,width});else outside.push(d);},
          oval(){},gradient(){return '#9d734d';},segment(){}};
        const state={pose:'idle',phase:0,stage:'Adult',female:false,row,wrap,worn,fine};
        const {tunic,hem}=wardrobe(b,{skin:'#e6bb94',hair:'#252a2b'},state);
        tunic([0,-22],[0,0],0,row===0);hem([0,0],0,0,0);
        assert.equal(stack.length,0,'garment clipping leaked into anatomy or later draws');
        assert.equal(panel,undefined);
        if(wrap&&worn)assert.ok(outside.some(d=>d.startsWith('M-4 -16 L-1 -17')),'damage patch must remain above, not inside weave clip');
        if(wrap&&fine)assert.ok(outside.some(d=>d.startsWith('M-8 -21 Q-1 -13')),'fine binding must remain above, not inside weave clip');
        return panels;
      };
      assert.deepEqual(sample(false,0),[],'unobserved wrap must retain neutral original layer');
      for(const [row,worn,fine] of [[0,false,false],[4,false,false],[0,true,false],[0,false,true]]){
        const panels=sample(true,row,worn,fine);
        assert.equal(panels.length,2,'both the diagonal drape and visible apron need fiber structure');
        for(const {strands} of panels){
          const lines=[...new Set(strands.filter(s=>!s.fill&&s.stroke).map(s=>s.d))];
          assert.ok(lines.length>=3,'a gradient or parallel hatch cannot depict crossed woven strands');
          assert.ok(lines.every(d=>(d.match(/M/g)??[]).length>=3),'material construction must repeat across the panel');
        }
        assert.deepEqual(sample(true,row,worn,fine),panels,'same Core garment/pose must paint identically');
      }
    }finally{if(previousPath2D===undefined)delete globalThis.Path2D;else globalThis.Path2D=previousPath2D;}
  });
  test('V3 terrain paints continuously through actual neighboring Core land',()=>{
    const a=chunk(0,0,'None',.53,{forestCoverage01:.83,grassCoverage01:.17});
    const b=chunk(1,0,'None',.49,{forestCoverage01:.14,grassCoverage01:.9});
    const c=chunk(1,1,'None',.53,{forestCoverage01:.2,grassCoverage01:.5});
    const d=chunk(0,1,'None',.59,{forestCoverage01:.6,grassCoverage01:.4});
    const lookup=(x,y)=>[a,b,c,d].find(q=>q.x===x&&q.y===y);
    const left=fieldWorldGroundColor('same-world',0,0,1,.38,lookup);
    const right=fieldWorldGroundColor('same-world',1,0,0,.38,lookup);
    assert.ok(left.every((value,i)=>Math.abs(value-right[i])<1e-7),
      'land still exposes a rectangular chunk edge');
    const top=fieldWorldGroundColor('same-world',0,0,.6,1,lookup);
    const bottom=fieldWorldGroundColor('same-world',0,1,.6,0,lookup);
    assert.ok(top.every((value,i)=>Math.abs(value-bottom[i])<1e-7),
      'adjacent surface rows do not blend');
    assert.notDeepEqual(fieldWorldGroundColor('same-world',0,0,.1,.1,lookup),
      fieldWorldGroundColor('same-world',0,0,.75,.75,lookup));
    assert.deepEqual(fieldWorldGroundColor('same-world',0,0,.25,.25,lookup),
      fieldWorldGroundColor('same-world',0,0,.25,.25,lookup));
  });
  test('Modern dry ground grain is continuous and never changes the protected wet edge',()=>{
    const land=chunk(0,0,'None',.5),second=chunk(0,1,'None',.51);
    const wet=chunk(1,0,'Wetland',.51,{waterFootprintRadiusCells:4});
    const upstream=chunk(-1,0,'None',.52);
    const diagonalDry=chunk(1,1,'None',.52);
    const lookup=(x,y)=>[land,second,wet,upstream,diagonalDry].find(c=>c.x===x&&c.y===y);
    const color=(x,y,u,v,modern=true)=>fieldWorldGroundColor('grain',x,y,u,v,lookup,undefined,modern);
    const baseline=(x,y,u,v)=>color(x,y,u,v,false);
    for(const t of [.02,.08,.2,.5,.8,.92,.98]){
      assert.deepEqual(color(0,0,1,t),baseline(0,0,1,t));
      assert.deepEqual(color(0,0,.35,0),baseline(0,0,.35,0),'not-yet-observed edge');
      assert.deepEqual(color(1,0,t,.44),baseline(1,0,t,.44),'native wetland remained untouched');
      assert.ok(color(0,0,t,1).every((v,k)=>Math.abs(v-color(0,1,t,0)[k])<1e-8),
        'shared dry edge has no texture step');
    }
    assert.notDeepEqual(color(0,0,.44,.51),baseline(0,0,.44,.51));
  });
  test('V3 water is observed, not artificially smeared onto authoritative land',()=>{
    const land=chunk(0,0,'None',.5,{forestCoverage01:.9});
    const water=chunk(1,0,'Ocean',.5);
    const lookup=(x,y)=>[land,water].find(q=>q.x===x&&q.y===y);
    const landEdge=fieldWorldGroundColor('seed',0,0,1,.5,lookup);
    const landInterior=fieldWorldGroundColor('seed',0,0,.99,.5,lookup);
    const waterEdge=fieldWorldGroundColor('seed',1,0,0,.5,lookup);
    assert.ok(Math.abs(landEdge[1]-landInterior[1])<6);
    assert.ok(waterEdge[2]>waterEdge[0]);
    assert.ok(Math.abs(landEdge[1]-waterEdge[1])>12,
      'waterland contrast disappeared into a fictional wetland');
  });
  test('A Core lake footprint colors its center and leaves resident ground dry in the same chunk',()=>{
    const lake=chunk(0,0,'Lake',.5,{waterFootprintRadiusCells:6});
    const terrain={...lake,waterKind:'None',waterFootprintRadiusCells:undefined};
    const lookup=(value)=>(x,y)=>x===0&&y===0?value:undefined;
    const ground=(u,v)=>fieldWorldGroundColor('lake',0,0,u,v,lookup(terrain));
    const painted=(u,v)=>fieldWorldGroundColor('lake',0,0,u,v,lookup(lake));
    assert.notDeepEqual(painted(.5,.5),ground(.5,.5));
    assert.deepEqual(painted(.25,.5),ground(.25,.5));
    assert.deepEqual(painted(.5+6/32,.5),ground(.5+6/32,.5));
  });
  test('Projected water follows the Core channel capsule only inside its owning chunk',()=>{
    const river=chunk(0,0,'Stream',.5,{waterFootprintRadiusCells:2,
      waterFootprintLinear:true,hasDownstream:true,downstreamChunkX:1,downstreamChunkY:0});
    const ground={...river,waterFootprintRadiusCells:undefined};
    const paint=(c,u,v)=>fieldWorldGroundColor('channel',0,0,u,v,(x,y)=>x===0&&y===0?c:undefined);
    assert.notDeepEqual(paint(river,.9,.5),paint(ground,.9,.5));
    assert.deepEqual(paint(river,.9,.61),paint(ground,.9,.61));
    assert.deepEqual(paint(river,.2,.5),paint(ground,.2,.5));
  });
  test('V3 shoreline needs a real Core water-to-land boundary',()=>{
    const lake=chunk(0,0,'Ocean',.5),land=chunk(1,0,'None',.5);
    const noShore=()=>{const calls=[],ctx={};
      for(const fn of ['beginPath','moveTo','lineTo','stroke'])ctx[fn]=(...args)=>calls.push([fn,...args]);
      return {ctx,calls};
    };
    const l=noShore();
    paintFieldShore(l.ctx,lake,()=>undefined,(x,y)=>({x,y}),()=>.5,'seed');
    assert.equal(l.calls.length,0,'unknown edge created unsupported coastline');
    const w=noShore();
    paintFieldShore(w.ctx,lake,(x,y)=>x===0&&y===0?lake:
      x===1&&y===0?land:undefined,(x,y)=>({x,y}),()=>.5,'seed');
    assert.equal(w.calls.filter(x=>x[0]==='stroke').length,1);
    const notWater=noShore();
    paintFieldShore(notWater.ctx,land,()=>lake,(x,y)=>({x,y}),()=>.5,'seed');
    assert.equal(notWater.calls.length,0);
  });
  test('Water mesh shades convex corners and diagonal notches without closing a one-chunk channel',()=>{
    const corner=[true,false,true,false,true,false,false,false];
    assert.ok(fieldShoreDistance(.06,.06,corner)<0);
    assert.ok(fieldShoreDistance(.35,.35,corner)>.30);
    const channel=[true,true,false,false,true,true,true,true];
    for(const v of [0,.1,.5,.9,1])assert.equal(fieldShoreDistance(.5,v,channel),.5);
    const west=[false,false,true,false,false,false,false,false];
    const east=[false,false,false,false,true,false,false,false];
    for(const v of [0,.04,.1,.34,.8,1]){
      assert.equal(fieldShoreDistance(1,v,west),fieldShoreDistance(0,v,east));
    }
    assert.equal(fieldShoreDistance(0,0,Array(8).fill(false)),1);
  });
  test('Ocean pigment bends inside the shoreline and keeps narrow sea passages open',()=>{
    const coast=[true,false,true,false,true,false,false,false];
    for(const variation of [-.5,0,.5]){
      assert.equal(fieldOceanShoreDepth(0,.5,coast,variation),0);
      assert.equal(fieldOceanShoreDepth(.08,.08,coast,variation),0);
      assert.equal(fieldOceanShoreDepth(.5,.5,coast,variation),1);
      assert.equal(fieldOceanShoreDepth(.5,.5,[true,true,false,false,true,true,true,true],variation),1);
    }
    assert.ok(fieldOceanShoreDepth(.13,.5,coast,-.5)>fieldOceanShoreDepth(.13,.5,coast,.5));
  });
  test('Local channel ends fade inside the Core footprint without joining across dry ground',()=>{
    const from=chunk(0,0,'Stream',.5,{
      waterFootprintRadiusCells:1.5,waterFootprintLinear:true,
      hasDownstream:true,downstreamChunkX:1,downstreamChunkY:0,
    });
    assert.equal(fieldInlandWaterDepth(from,.75,.5),1);
    assert.ok(fieldInlandWaterDepth(from,.95,.5)>fieldInlandWaterDepth(from,.99,.5));
    assert.equal(fieldInlandWaterDepth(from,1,.5),0);
    assert.equal(fieldInlandWaterDepth(from,.75,.56),0);
    assert.equal(fieldInlandWaterDepth(chunk(1,0,'None',.5),0,.5),0);
    assert.equal(fieldInlandWaterDepth({...from,downstreamChunkY:1},.75,.75),1);
    const lake=chunk(0,0,'Lake',.5,{waterFootprintRadiusCells:4});
    assert.equal(fieldInlandWaterDepth(lake,.5,.5),1);
    assert.equal(fieldInlandWaterDepth(lake,.7,.5),0);
  });
  test('Projected ground cache reuses exact geometry and misses on camera or terrain changes',()=>{
    const oldDocument=globalThis.document;
    const layer={}; let draws=0,composites=0;
    globalThis.document={createElement:()=>({getContext:()=>layer})};
    try{
      const painter=new FieldTerrainCompositor(true);
      const ctx={drawImage(){composites++}};
      const view={width:360,height:800,zoom:1,centerChunkX:0,centerChunkY:0,panX:0,panZ:0};
      const terrain=windowOf([chunk(0,0,'None',.5)],0,0,'cache');
      const draw=target=>{assert.equal(target,layer);draws++;return 1};
      assert.equal(painter.paintProjectedLayer(ctx,view,terrain,draw),1);
      assert.equal(painter.paintProjectedLayer(ctx,view,{...terrain},draw),1);
      assert.equal(draws,1);
      painter.paintProjectedLayer(ctx,{...view,panX:1},terrain,draw);
      painter.paintProjectedLayer(ctx,{...view,panX:1,zoom:2},terrain,draw);
      painter.paintProjectedLayer(ctx,{...view,panX:1,zoom:2},{...terrain,chunks:[...terrain.chunks]},draw);
      painter.invalidateProjectedLayer();
      painter.paintProjectedLayer(ctx,view,terrain,draw);
      assert.equal(draws,5);
      assert.equal(composites,6);
    }finally{globalThis.document=oldDocument;}
  });
  test('Ground texture keys reuse only the same observed terrain array and seed',()=>{
    const oldDocument=globalThis.document;
    globalThis.document={};
    try{
      const actual=chunk(0,0,'None',.5);
      const river=chunk(1,0,'River',.5,{waterFootprintRadiusCells:1});
      let observed=[actual,river], reads=0, built=0;
      const drawn=[],painter=new FieldTerrainCompositor();
      painter.create=()=>({serial:++built});
      const lookup=(x,y)=>{reads++;return observed.find(c=>c.x===x&&c.y===y);};
      const ctx={drawImage:bitmap=>drawn.push(bitmap.serial)};
      const project=(x,y)=>({x:x*150,y:y*130});
      const paint=(seed,source)=>painter.paint(ctx,seed,actual,lookup,project,()=>.5,source);
      assert.equal(paint('a',observed),true);
      assert.equal(paint('a',observed),true);
      assert.equal(reads,9);
      assert.deepEqual(drawn,[1,1]);
      observed=[actual,{...river,waterFootprintRadiusCells:2}];
      paint('a',observed);
      paint('b',observed);
      paint('b',undefined);
      assert.equal(reads,36);
      assert.deepEqual(drawn,[1,1,2,3,3]);
      painter.clear();
      paint('b',observed);
      assert.equal(reads,45);
      assert.deepEqual(drawn,[1,1,2,3,3,4]);
    }finally{globalThis.document=oldDocument;}
  });
  test('V3 terrain draws one continuous bitmap instead of horizontal raster-strip gaps',()=>{
    const oldDocument=globalThis.document;
    const canvasContext={
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData:()=>{},
      createRadialGradient:()=>({addColorStop:()=>{}}),
    };
    for(const fn of ['beginPath','moveTo','lineTo','stroke','ellipse','fill',
      'quadraticCurveTo','closePath'])canvasContext[fn]=()=>{};
    globalThis.document={createElement:()=>({
      width:80,height:80,getContext:()=>canvasContext,
    })};
    try{
      const actual=chunk(0,0,'None',.5,{grassCoverage01:.6,
        forestCoverage01:.4,rockCoverage01:.2});
      const painter=new FieldTerrainCompositor(),ops=[],ctx={
        drawImage:(...args)=>ops.push(args),
      };
      for(const fn of ['beginPath','moveTo','lineTo','stroke'])
        ctx[fn]=()=>{};
      const result=painter.paint(ctx,'visual-ground',actual,
        (x,y)=>x===0&&y===0?actual:undefined,
        (x,y,h)=>({x:x*180+200,y:y*145+320-(h-.5)*150}),
        ()=>.5);
      assert.equal(result,true);
      assert.equal(ops.length,1,
        'separate height-shifted image slices produced visible horizontal gaps');
      assert.ok(ops[0][3]>100&&ops[0][4]>100);
    }finally{
      if(oldDocument===undefined)delete globalThis.document;
      else globalThis.document=oldDocument;
    }
  });

  test('V3 only real facility positions generate muted occupation ground',()=>{
    const input=[{id:'a',x:100,y:110,kind:'Shelter'},
      {id:'b',x:150,y:112,kind:'FirePit'},
      {id:'c',x:160,y:140,kind:'CultivatedPlot'},
      {id:'broken',x:Infinity,y:0,kind:'WorkSurface'}];
    const actual=fieldObservedCampWashes(input,120);
    assert.equal(actual.length,2);
    assert.ok(actual.every(x=>x.x>=100&&x.x<=150&&x.radius<=120*.47));
    const calls=[],ctx={createRadialGradient:()=>({
      addColorStop:(...args)=>calls.push(['stop',...args]),
    })};
    for(const fn of ['beginPath','ellipse','fill'])ctx[fn]=(...args)=>calls.push([fn,...args]);
    paintFieldCampGround(ctx,input,120);
    assert.equal(calls.filter(x=>x[0]==='ellipse').length,2);
    paintFieldCampGround({}/* Canvas lacking gradients */,input,120);
  });
  test('V3 original twenty field SVGs are all replaced with layered local artwork',()=>{
    const root=resolve(dirname(fileURLToPath(import.meta.url)),'../../public/field');
    const names=['pine','cedar','oak','bush','cliff','rock','flowers',
      'citizen_f','citizen_m','deer','hare','hut','fire','workbench',
      'store','sleeping','furnace','farm','site','flag'];
    for(const name of names){
      const art=readFileSync(resolve(root,name+'.svg'),'utf8');
      assert.ok(art.includes('<svg')&&art.includes('</svg>'),name);
      assert.ok(art.length>2500,name+' is still a placeholder icon');
      assert.ok((art.match(/<path /g)||[]).length>=6,name+' lacks illustrated layers');
      assert.ok(!/https?:\/\//.test(art.replace('http://www.w3.org/2000/svg','')),
        name+' uses an external image/resource');
    }
  });
  test('V3 Core actor/animal/facility counts stay authoritative without generated entities',()=>{
    const land=windowOf([chunk(0,0,'None',.5,{forestCoverage01:.85,
      grassCoverage01:.89,rockCoverage01:.23})],0,0,'strict-core-world');
    land.wildlife={available:true,geographicallyConditioned:true,
      regionalWeatherApplied:true,animals:[]};
    const resident={id:'actual',name:'주민',sex:'Female',alive:true,
      hasPosition:true,gridX:16,gridY:16};
    const prev=JSON.stringify({land,resident});
    const calls=[],ctx={globalAlpha:1};
    for(const fn of ['clearRect','fillRect','beginPath','moveTo','lineTo',
      'closePath','stroke','fill','ellipse','fillText','strokeText','quadraticCurveTo']){
      ctx[fn]=(...args)=>calls.push([fn,...args]);
    }
    const out=paintFieldWorld(ctx,{width:375,height:720,zoom:1,
      centerChunkX:0,centerChunkY:0},
      {terrain:land,residents:[resident],civilization:{available:false},
        centerX:0,centerY:0,zoom:1},
      new ResidentContinuity(),{draw:()=>true});
    assert.equal(out.markers.filter(x=>x.kind==='resident').length,1);
    assert.equal(out.markers.filter(x=>x.kind==='animal').length,0);
    assert.equal(out.markers.filter(x=>x.kind==='trace').length,0);
    assert.equal(JSON.stringify({land,resident}),prev);
    assert.equal(new FieldTerrainCompositor().paint(ctx,'seed',land.chunks[0],
      ()=>undefined,()=>({x:0,y:0}),()=>.5),false);
  });
  test('V3 layered character rig still anchors sleep to actual Core world point',()=>{
    const calls=[],ctx={};
    for(const fn of ['save','restore','translate','scale','rotate','beginPath',
      'ellipse','fill','stroke','moveTo','lineTo','closePath','quadraticCurveTo']){
      ctx[fn]=(...args)=>calls.push([fn,...args]);
    }
    drawFieldResident(ctx,{id:'r-001',name:'관찰자',sex:'Male'},
      120,210,65,100,{facing:'S',pose:'sleep',step:0});
    const translations=calls.filter(x=>x[0]==='translate');
    assert.deepEqual(translations[0],[ 'translate',120,210 ]);
    assert.deepEqual(translations[1],[ 'translate',0,55 ]);
    assert.equal(calls.at(-1)[0],'restore');
  });
}
