import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as THREE from 'three';
import ts from 'typescript';
const directory = mkdtempSync(fileURLToPath(new URL('./compiled-', import.meta.url)));
const compiled = new Set();
function compile(input) {
  const target = join(directory, input.replace(/\.ts$/, '.mjs'));
  if (compiled.has(input)) return target;
  compiled.add(input);
  let code = ts.transpileModule(readFileSync(new URL(`../../src/${input}`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  code = code.replaceAll('import.meta.env.BASE_URL', JSON.stringify('/'));
  code = code.replace(/(from\s+['"])(\.[^'"]+)(['"])/g, (_, start, dependency, end) => {
    compile(join(dirname(input), dependency + '.ts'));
    return start + dependency + '.mjs' + end;
  });
  mkdirSync(dirname(target), {recursive:true});writeFileSync(target, code);return target;
}
const source = input => import(pathToFileURL(compile(input)));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`PASS ${name}`); }
try {
  const { createResidentAppearanceProfile: profile, applyResidentMaterialVariant: material } = await source('render/resident-appearance.ts');
  test('1000 residents have distinct hair, skin and age-appropriate anatomical profiles without default clothes', () => {
    const styles = new Set(), colors = new Set();
    for (let i = 0; i < 1000; i++) {
      const p = profile({ id: `resident-${i}`, ageYears: 25, sex: i % 2 ? 'Male' : 'Female' });
      for (const color of [p.hairColor, p.skinColor]) assert.ok(Number.isInteger(color) && color >= 0 && color <= 0xffffff);
      assert.ok(p.hairStyle >= 0 && p.hairStyle < 8);
      assert.ok(p.widthScale >= .8 && p.widthScale <= 1.22);
      assert.ok(p.heightWorldUnits >= 1.46 && p.heightWorldUnits <= 1.86);
      assert.ok(p.breastVolume >= 0 && p.breastVolume <= .3);
      assert.equal(Object.hasOwn(p,'garmentColor'),false);
      assert.equal(Object.hasOwn(p,'shoeColor'),false);
      styles.add(p.hairStyle); colors.add(p.skinColor);
    }
    assert.equal(styles.size, 8); assert.ok(colors.size >= 5);
  });
  test('identity appearance remains stable across reloads and ordering', () => {
    const resident = { id: 'saved-guid', ageYears: 32, sex: 'Female' };
    const before = profile(resident); profile({ id: 'another' });
    assert.deepEqual(profile(resident), before);
  });
  const {createResidentSkinMaterial,setResidentSkinMaterialQuality,SKIN_QUALITY_NAME}=
    await source('render/resident-surface-material.ts');
  test('Q1 procedural PBR skin retains Core pigment/aging and reduces shader work at a distance',()=>{
    const appearance=profile({id:'q1-skin-identity',sex:'Female',ageYears:71,
      lifeCondition:{appearanceAgeFactor:.85}});
    const material=createResidentSkinMaterial(appearance);
    assert.equal(material.name,SKIN_QUALITY_NAME);
    assert.equal(material.color.getHex(),appearance.skinColor);
    const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',
      fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>'};
    material.onBeforeCompile(shader,{});
    assert(shader.vertexShader.includes('llSkinLocal=position'));
    assert(shader.fragmentShader.includes('llSkinNoise'));
    assert(shader.fragmentShader.includes('roughnessFactor'));
    assert.equal(shader.uniforms.llAge.value,.85);
    const root=new THREE.Group(),body=new THREE.SkinnedMesh(new THREE.BoxGeometry(),material);
    body.name='LifeLensAuthoredAnatomicalBody';root.add(body);
    setResidentSkinMaterialQuality(root,2);assert.equal(shader.uniforms.llQuality.value,1);
    setResidentSkinMaterialQuality(root,11);assert.equal(shader.uniforms.llQuality.value,.5);
    setResidentSkinMaterialQuality(root,40);assert.equal(shader.uniforms.llQuality.value,0);
    assert.equal(material.color.getHex(),appearance.skinColor);
    body.geometry.dispose();material.dispose();
  });
  const { syncResidentAuthoredHair, removeResidentAuthoredHair } =
    await source('render/resident-authored-appearance.ts');
  function headFixture() {
    const model = new THREE.Group();
    const geometry = new THREE.BoxGeometry(.18, .25, .16, 3, 3, 3);
    const count = geometry.getAttribute('position').count;
    const jointIndices = new Uint16Array(count * 4);
    const jointWeights = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) jointWeights[i * 4] = 1;
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(jointIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(jointWeights, 4));
    const mesh = new THREE.SkinnedMesh(
      geometry, new THREE.MeshStandardMaterial({color:0xe0b394}),
    );
    mesh.name = 'SuperHero_Male';
    const bone = new THREE.Bone(); bone.name = 'Head';
    mesh.add(bone);
    mesh.bind(new THREE.Skeleton([bone]));
    model.add(mesh);
    return { model, mesh, bone };
  }
  test('procedural hairstyles generate actual bone-attached silhouette geometry', () => {
    const {model,mesh,bone}=headFixture();
    const sourceVertexCount=mesh.geometry.getAttribute('position').count;
    const output=[];
    for(let style=0;style<8;style++){
      const p={...profile({id:'head-genetics',sex:'Female'}),hairStyle:style};
      assert.equal(syncResidentAuthoredHair(model,p),true);
      const hair=model.getObjectByName('LifeLensResidentAuthoredHair');
      assert.equal(hair?.parent,bone);
      const count=hair.children.length;
      const vertices=hair.children.reduce((sum,o)=>sum+o.geometry.getAttribute('position').count,0);
      assert.ok(vertices>=85);
      assert.ok(hair.children.every(o=>o.userData.residentOwnsGeometry));
      output.push(count);
    }
    assert.ok(new Set(output).size>=5, 'multiple silhouettes, not 8 palette aliases');
    assert.equal(mesh.geometry.getAttribute('position').count,sourceVertexCount);
    bone.rotation.z=0.23;
    model.updateMatrixWorld(true);
    const headHair=model.getObjectByName('LifeLensResidentAuthoredHair');
    assert.equal(headHair?.parent,bone);
    removeResidentAuthoredHair(model);
    assert.equal(model.getObjectByName('LifeLensResidentAuthoredHair'),undefined);
  });
  test('hair stays private to a skeleton, survives genetics refresh, and resists garment recolor', () => {
    const first=headFixture(),second=headFixture();
    const profile1=profile({id:'sibling-A',sex:'Male',
      genetics:{faceShape:.2,hairPigment:.1,heightPotential:.2}});
    const profile2=profile({id:'sibling-B',sex:'Male',
      genetics:{faceShape:.8,hairPigment:.9,heightPotential:.8}});
    syncResidentAuthoredHair(first.model,profile1);
    syncResidentAuthoredHair(second.model,profile2);
    const hair1=first.model.getObjectByName('LifeLensResidentAuthoredHair');
    const hair2=second.model.getObjectByName('LifeLensResidentAuthoredHair');
    assert.notEqual(hair1,hair2);
    assert.notEqual(hair1.parent,hair2.parent);
    const firstColor=hair1.children[0].material.color.getHex();
    assert.notEqual(firstColor,hair2.children[0].material.color.getHex());
    material(first.model,profile1);
    assert.equal(hair1.children[0].material.color.getHex(),firstColor);
    const last=first.model.getObjectByName('LifeLensResidentAuthoredHair');
    syncResidentAuthoredHair(first.model,profile2);
    assert.notEqual(first.model.getObjectByName('LifeLensResidentAuthoredHair'),last);
    assert.equal(second.model.getObjectByName('LifeLensResidentAuthoredHair'),hair2);
    assert.ok(profile2.jawScale>profile1.jawScale);
    assert.ok(profile2.faceLengthScale<profile1.faceLengthScale);
    removeResidentAuthoredHair(first.model);
    removeResidentAuthoredHair(second.model);
  });
  test('unknown or unskinned rigs cannot receive floating invented hair',()=>{
    const model=new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(.2,.3,.2)));
    assert.equal(syncResidentAuthoredHair(model,profile({id:'unknown'})),false);
    assert.equal(model.getObjectByName('LifeLensResidentAuthoredHair'),undefined);
  });
  const { syncResidentAuthoredFace, removeResidentAuthoredFace,
    setResidentFaceDetailVisibility } =
    await source('render/resident-authored-appearance.ts');
  function placeRealEyeLandmark(model, forward=1) {
    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(.08, .025, .005),
      new THREE.MeshStandardMaterial({color:0xffffff}),
    );
    eyes.name='Eyes';
    eyes.position.set(0, .05, forward * .11);
    model.add(eyes);
    return eyes;
  }
  test('A2 face requires an actual identifiable eye landmark; unsupported direction fails closed',()=>{
    const {model}=headFixture();
    const p=profile({id:'no-eyes',sex:'Female'});
    assert.equal(syncResidentAuthoredFace(model,p),false);
    assert.equal(model.getObjectByName('LifeLensResidentAuthoredFace'),undefined);
    placeRealEyeLandmark(model);
    assert.equal(syncResidentAuthoredFace(model,p),true);
    const face=model.getObjectByName('LifeLensResidentAuthoredFace');
    assert.equal(face.children.length,2);
    for(const child of face.children) {
      assert.ok(child.geometry.getAttribute('position').count>4);
      assert.equal(child.userData.residentOwnsGeometry,true);
    }
    removeResidentAuthoredFace(model);
    assert.equal(model.getObjectByName('LifeLensResidentAuthoredFace'),undefined);
  });
  test('A2 independent noses/mouth contours follow parent Head and vary by inherited face shape',()=>{
    const low=headFixture(), high=headFixture();
    placeRealEyeLandmark(low.model);
    placeRealEyeLandmark(high.model);
    const a=profile({id:'same-resident',ageYears:26,
      genetics:{faceShape:0,hairPigment:.3}});
    const b=profile({id:'same-resident',ageYears:26,
      genetics:{faceShape:1,hairPigment:.3}});
    assert.ok(b.noseScale > a.noseScale);
    assert.ok(b.mouthWidthScale > a.mouthWidthScale);
    assert.equal(syncResidentAuthoredFace(low.model,a),true);
    assert.equal(syncResidentAuthoredFace(high.model,b),true);
    const first=low.model.getObjectByName('LifeLensResidentAuthoredFace');
    const second=high.model.getObjectByName('LifeLensResidentAuthoredFace');
    assert.equal(first.parent,low.bone);
    assert.equal(second.parent,high.bone);
    const n1=first.getObjectByName('LifeLensResidentNoseBridge');
    const n2=second.getObjectByName('LifeLensResidentNoseBridge');
    assert.ok(n2.scale.x>n1.scale.x);
    const mouthA=first.getObjectByName('LifeLensResidentMouthContour');
    const mouthB=second.getObjectByName('LifeLensResidentMouthContour');
    assert.notDeepEqual([...mouthA.geometry.getAttribute('position').array],
      [...mouthB.geometry.getAttribute('position').array]);
    setResidentFaceDetailVisibility(low.model,false);
    assert.equal(first.visible,false);
    assert.equal(second.visible,true);
    setResidentFaceDetailVisibility(low.model,true);
    assert.equal(first.visible,true);
    low.bone.rotation.y=.4;low.model.updateMatrixWorld(true);
    assert.equal(first.parent,low.bone);
    removeResidentAuthoredFace(low.model);
    removeResidentAuthoredFace(high.model);
  });
  test('A2 authoritative age transitions grey gradually and change only visual hair length',()=>{
    const adult={id:'age-guid',sex:'Female',ageYears:32,lifeStage:'Adult',
      genetics:{hairPigment:.75,faceShape:.3},lifeCondition:{appearanceAgeFactor:.32}};
    const mid=profile({...adult,ageYears:55,lifeStage:'MiddleAge',
      lifeCondition:{appearanceAgeFactor:.68}});
    const old=profile({...adult,ageYears:81,lifeStage:'Elderly',
      lifeCondition:{appearanceAgeFactor:.95}});
    const young=profile(adult);
    assert.equal(young.seed,mid.seed);
    assert.equal(mid.seed,old.seed);
    assert.notEqual(young.hairColor,old.hairColor);
    const distanceToGrey = (hex) => {
      const c=new THREE.Color(hex),g=new THREE.Color(0xb4b1a6);
      return Math.hypot(c.r-g.r,c.g-g.g,c.b-g.b);
    };
    assert.ok(distanceToGrey(old.hairColor)<distanceToGrey(mid.hairColor));
    assert.ok(distanceToGrey(mid.hairColor)<distanceToGrey(young.hairColor));
    const child=profile({...adult,ageYears:7,lifeStage:'Child'});
    const baby=profile({...adult,ageYears:0,lifeStage:'Baby'});
    assert.ok(baby.hairLengthScale<child.hairLengthScale);
    assert.ok(child.hairLengthScale<young.hairLengthScale);
    const {model}=headFixture();
    const hairSegments=[];
    for(const p of [baby,child,young]) {
      syncResidentAuthoredHair(model,{...p,hairStyle:7});
      const locks=model.getObjectByName('LifeLensResidentAuthoredHair');
      const last=locks.children.at(-1).geometry.getAttribute('position');
      let minY=Infinity;
      for(let i=0;i<last.count;i++) minY=Math.min(minY,last.getY(i));
      hairSegments.push(minY);
    }
    assert.ok(hairSegments[0]>hairSegments[1]);
    assert.ok(hairSegments[1]>hairSegments[2]);
    removeResidentAuthoredHair(model);
  });
  test('A2 old-age creases track actual Core age and refresh without extra bone meshes',()=>{
    const {model}=headFixture();placeRealEyeLandmark(model);
    const younger=profile({id:'aging',ageYears:22,lifeStage:'Adult',
      lifeCondition:{appearanceAgeFactor:.23}});
    const elderly=profile({id:'aging',ageYears:81,lifeStage:'Elderly',
      lifeCondition:{appearanceAgeFactor:.93}});
    syncResidentAuthoredFace(model,younger);
    const previous=model.getObjectByName('LifeLensResidentAuthoredFace');
    assert.equal(previous.children.length,2);
    syncResidentAuthoredFace(model,elderly);
    const aged=model.getObjectByName('LifeLensResidentAuthoredFace');
    assert.equal(aged.children.length,4);
    assert.notEqual(aged,previous);
    assert.equal(previous.parent,null);
    const firstPositions=[...aged.children[0].geometry.getAttribute('position').array];
    syncResidentAuthoredFace(model,elderly);
    const stable=model.getObjectByName('LifeLensResidentAuthoredFace');
    assert.deepEqual([...stable.children[0].geometry.getAttribute('position').array],
      firstPositions);
    removeResidentAuthoredFace(model);
  });
  test('all bare rig vertices are skin, without ID-tinted clothes or shoes', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      0,3,0,
      0,2.0,0,
      0,0.9,0,
      0,0,0,
    ],3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([
      0,0,0,0,
      1,0,0,0,
      1,0,0,0,
      1,0,0,0,
    ],4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([
      1,0,0,0,
      1,0,0,0,
      1,0,0,0,
      1,0,0,0,
    ],4));
    const shared = new THREE.MeshStandardMaterial({ color: 0x77a88d });
    const mesh = new THREE.SkinnedMesh(geometry, shared); mesh.name = 'SuperHero_Male';
    const head = new THREE.Bone(), pelvis = new THREE.Bone(); head.name = 'Head'; pelvis.name = 'pelvis';
    mesh.bind(new THREE.Skeleton([head, pelvis]));
    const root = new THREE.Group(); root.add(mesh);
    const p = profile({ id: 'skin-test' }); material(root, p);
    assert.notEqual(mesh.geometry, geometry); assert.equal(geometry.getAttribute('color'), undefined);
    assert.notEqual(mesh.material, shared); assert.equal(mesh.material.vertexColors, true);
    const colors = mesh.geometry.getAttribute('color');
    const skin = new THREE.Color(p.skinColor);
    for(let i=0;i<4;i++) {
      assert.ok(Math.abs(colors.getX(i)-skin.r)<1e-6);
      assert.ok(Math.abs(colors.getY(i)-skin.g)<1e-6);
      assert.ok(Math.abs(colors.getZ(i)-skin.b)<1e-6);
    }
    assert.equal(mesh.userData.residentOwnsGeometry, true);
  });
  test('scalp follows actual head vertices, with no separate collar geometry', () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,2,0, 0,1.8,0, 0,1.5,0, 0,0,0],3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],4));
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial()); mesh.name='SuperHero_Male';
    const head=new THREE.Bone(), pelvis=new THREE.Bone();head.name='Head';pelvis.name='pelvis';
    mesh.bind(new THREE.Skeleton([head,pelvis]));const root=new THREE.Group();root.add(mesh);
    const p=profile({id:'scalp'});material(root,p);const colors=mesh.geometry.getAttribute('color');
    const hairColor=new THREE.Color(p.hairColor),skinColor=new THREE.Color(p.skinColor);
    assert.ok(Math.abs(colors.getX(0)-hairColor.r)<1e-6);
    assert.ok(Math.abs(colors.getX(2)-skinColor.r)<1e-6);
    assert.equal(root.children.length,1);assert.equal(root.getObjectByName('LifeLensResidentHairVariant'),undefined);
    // A1 deliberately sculpts the cloned HEAD rest mesh. The shared source
    // remains untouched, and reapplying the same phenotype must not drift.
    const sculpted=[...mesh.geometry.getAttribute('position').array];
    assert.notDeepEqual(sculpted,[...geometry.getAttribute('position').array]);
    material(root,p);
    assert.deepEqual([...mesh.geometry.getAttribute('position').array],sculpted);
  });
  test('eyes and eyebrows retain their own phenotype pigments', () => {
    const root = new THREE.Group();
    for (const name of ['Eyes', 'Eyebrows']) { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x77a88d })); mesh.name = name; root.add(mesh); }
    const p = profile({ id: 'face-test' }); material(root,p);
    assert.equal(root.children[0].material.color.getHex(), 0x302720);
    assert.equal(root.children[1].material.color.getHex(), p.hairColor);
  });
  test('phenotype endpoints affect body and pigment independently of identity', () => {
    const resident = { id: 'phenotype', sex: 'Female', ageYears: 30 };
    const low = profile({ ...resident, genetics: { heightPotential:0, buildPotential:0, skinTone:0, hairPigment:0, eyePigment:0, faceShape:0 } });
    const high = profile({ ...resident, genetics: { heightPotential:1, buildPotential:1, skinTone:1, hairPigment:1, eyePigment:1, faceShape:1 } });
    assert.ok(high.heightWorldUnits > low.heightWorldUnits);
    assert.ok(high.widthScale > low.widthScale && high.depthScale > low.depthScale);
    assert.ok(high.headWidthScale > low.headWidthScale);
    for (const key of ['skinColor','hairColor','eyeColor']) assert.notEqual(high[key],low[key]);
    assert.deepEqual(profile({...resident, genetics:{heightPotential:NaN}}), profile(resident));
    assert.equal(profile({...resident, genetics:{heightPotential:2}}).heightWorldUnits, high.heightWorldUnits);
  });
  test('Core sex and life stage visibly change shoulders hips waist jaw and breast silhouette',()=>{
    const common={id:'identical-id',ageYears:28,lifeStage:'Adult',
      genetics:{heightPotential:.5,buildPotential:.5,faceShape:.5,skinTone:.5}};
    const male=profile({...common,sex:'Male'}),female=profile({...common,sex:'Female'});
    assert.ok(male.shoulderScale > female.shoulderScale + .17);
    assert.ok(female.hipScale > male.hipScale + .12);
    assert.ok(female.waistScale < male.waistScale - .10);
    assert.ok(female.breastVolume > .18 && male.breastVolume === 0);
    assert.ok(male.jawScale>female.jawScale);
    const child=profile({...common,sex:'Female',ageYears:7,lifeStage:'Child'});
    const teen=profile({...common,sex:'Female',ageYears:15,lifeStage:'Teen'});
    assert.equal(child.breastVolume,0);
    assert.equal(child.bodyMaturity01,0);
    assert.ok(teen.breastVolume > 0 && teen.breastVolume < female.breastVolume);
    assert.ok(teen.shoulderScale > female.shoulderScale);
  });
  test('unrigged material mesh defaults to skin instead of visually fabricated clothing',()=>{
    const root=new THREE.Group(), mesh=new THREE.Mesh(new THREE.BoxGeometry(.4,.8,.2),
      new THREE.MeshStandardMaterial({color:0x77a88d}));
    mesh.name='UnknownOutfitTexture';root.add(mesh);
    const p=profile({id:'no-clothes',sex:'Female'});
    material(root,p);
    assert.equal(mesh.material.color.getHex(),p.skinColor);
  });
  test('late phenotype updates do not accumulate deformation or depend on animated bone positions', () => {
    const root = new THREE.Group();
    const geometry = new THREE.BoxGeometry(1,2,.4);
    const count=geometry.getAttribute('position').count;
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Uint16Array(count*4),4));
    const weights=new Float32Array(count*4);for(let i=0;i<count;i++)weights[i*4]=1;
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    const bone=new THREE.Bone();bone.name='Head';
    const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());mesh.name='SuperHero_Male';
    mesh.add(bone);mesh.bind(new THREE.Skeleton([bone]));root.add(mesh);
    const p=profile({id:'late',sex:'Female',genetics:{faceShape:1}});
    material(root,p);const first=[...mesh.geometry.getAttribute('position').array];
    bone.position.x=3;root.updateMatrixWorld(true);material(root,p);
    assert.deepEqual([...mesh.geometry.getAttribute('position').array],first);
    assert.equal(geometry.getAttribute('color'),undefined);
    assert.notEqual(mesh.geometry,geometry);
  });
  const {residentVisibleItems,createResidentProp,ResidentInventoryProps,residentCarriedMaterial,residentPouringWater}=await source('render/resident-props.ts');
  test('actual ownership alone never authorizes floating displayed equipment',()=>{
    assert.deepEqual(residentVisibleItems(undefined),[]);
    assert.deepEqual(residentVisibleItems([{item:'DiggingStick',quantity:0},{item:'BronzeAxe',quantity:NaN}]),[]);
    const items=[{item:'SharpFlake',quantity:1},{item:'SimpleContainer',quantity:1},{item:'DiggingStick',quantity:1},{item:'StoneHammer',quantity:2}];
    assert.deepEqual(residentVisibleItems(items),residentVisibleItems([...items].reverse()));
    assert.deepEqual(residentVisibleItems(items),[],'the DTO has no equipped slot');
    assert.deepEqual(residentVisibleItems(items,'DiggingStick'),['DiggingStick']);
    assert.deepEqual(residentVisibleItems(items,'BronzeAxe'),[],'unowned equipment is never rendered');
    assert.deepEqual(residentVisibleItems([{item:'SharpFlake',quantity:1,durability:0}],'SharpFlake'),['SharpFlake']);
    for(const item of ['SharpFlake','SimpleContainer','DiggingStick','StoneHammer','StoneCuttingTool','BronzeAxe','BronzePick','Cordage','FuelBundle','RecordTablet']) {
      const model=createResidentProp(item);const size=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
      assert.ok(size.x>0 && size.y>0 && size.z>0 && size.length()<.8,item);
    }
  });
  test('inventory changes hide consumed props while pooled geometry remains stable',()=>{
    const visual=new THREE.Group(), model=new THREE.Group(),pelvis=new THREE.Bone();pelvis.name='pelvis';model.add(pelvis);visual.add(model);
    const props=new ResidentInventoryProps(visual,model);props.setInventory([{item:'DiggingStick',quantity:1}]);
    let disposed=0;props.root.traverse(o=>{if(o.isMesh)o.geometry.addEventListener('dispose',()=>disposed++);});
    pelvis.position.y=.5;props.update();
    assert.equal(props.root.visible,false,'owned tools do not attach to pelvis');
    assert.equal(props.root.position.y,0,'no equipment transforms update without Core equip evidence');
    const slots=[...props.root.children];props.setInventory([]);assert(!props.root.visible);assert.deepEqual(props.root.children,slots);assert.equal(disposed,0);props.dispose();assert.ok(disposed>0);props.dispose();
  });
  test('carry and pouring visuals require existing resources, never the future gather result',()=>{
    const inventory=[{item:'SimpleContainer',quantity:1},{item:'RawMaterial',material:'Water',quantity:1},{item:'RawMaterial',material:'Wood',quantity:2}];
    const moving={active:true,kind:'Civilization',phase:'Moving',facilityAction:'DeliverMaterial',civilizationMaterial:'Wood'};
    assert.equal(residentCarriedMaterial(inventory,moving),'Wood');
    assert.equal(residentCarriedMaterial([],moving),null);
    assert.equal(residentCarriedMaterial(inventory,{...moving,facilityAction:'None',civilizationIntent:'Gather'}),null,'gathering is not a cargo transfer');
    assert.equal(residentCarriedMaterial(inventory,{...moving,phase:'Interacting'}),'Wood');
    assert.equal(residentCarriedMaterial([{item:'RawMaterial',material:'Wood',quantity:3}],{active:true,kind:'Trade',phase:'Moving'}),null,'trade intent alone cannot equip unspecified cargo');
    assert.equal(residentCarriedMaterial([],{active:true,kind:'Trade',phase:'Moving'}),null);
    const watering={active:true,kind:'Civilization',phase:'Interacting',facilityKind:'CultivatedPlot',facilityAction:'Water'};
    assert.equal(residentPouringWater(inventory,watering),true);
    assert.equal(residentPouringWater(inventory.slice(1),watering),false);
    assert.equal(residentPouringWater([inventory[0]],watering),false);
    assert.equal(residentPouringWater(inventory,{...watering,phase:'Moving'}),false);
  });
  const {syncResidentAuthoredGarment,validWornPrimitiveWrap,AUTHORED_GARMENT_GROUP}=await source('render/resident-authored-garment.ts');
  function torsoFixture() {
    const model=new THREE.Group(), geometry=new THREE.BoxGeometry(.3,.36,.21,3,3,3);
    const n=geometry.getAttribute('position').count;
    const indices=new Uint16Array(n*4),weights=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      indices[i*4]=geometry.getAttribute('position').getY(i)<0?0:1;
      weights[i*4]=1;
    }
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
    geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshStandardMaterial());
    mesh.name='LifeLensAuthoredAnatomicalBody';
    const pelvis=new THREE.Bone();pelvis.name='pelvis';
    const spine=new THREE.Bone();spine.name='spine_03';
    pelvis.add(spine);mesh.add(pelvis);
    mesh.bind(new THREE.Skeleton([pelvis,spine]));model.add(mesh);
    return {model,bone:spine,mesh};
  }
  const wrap={item:'PrimitiveWrap',material:'Fiber',quantity:1,quality:.8,durability:.8};
  test('A3 worn garment needs Core item evidence, never loose resources or mere knowledge',()=>{
    for(const input of [undefined,null,{item:'RawMaterial',material:'Fiber',quantity:9,quality:1,durability:1},
      {...wrap,quantity:0},{...wrap,durability:0},{...wrap,quality:NaN},{...wrap,material:'Hide'}])
      assert.equal(validWornPrimitiveWrap(input),false);
    assert.equal(validWornPrimitiveWrap(wrap),true);
  });
  test('A3 wrap reuses body skin weights and follows its animated skeleton',()=>{
    const {model,bone,mesh}=torsoFixture(), p=profile({id:'a3-self-authored',sex:'Female'});
    assert.equal(syncResidentAuthoredGarment(model,wrap,p),true);
    const group=model.getObjectByName(AUTHORED_GARMENT_GROUP);
    assert.equal(group.parent,model);
    const child=group.getObjectByName('LifeLensPrimitiveFiberWrap');
    assert(child instanceof THREE.SkinnedMesh);
    assert.equal(child.skeleton,mesh.skeleton);
    assert.ok(child.geometry.getAttribute('position').count>20);
    assert.ok(child.geometry.getAttribute('skinWeight'));
    assert.ok(child.geometry.getAttribute('skinIndex'));
    assert.equal(child.geometry.type,'BufferGeometry');
    assert.equal(model.getObjectByName('LifeLensPrimitiveWrapCord'),undefined);
    assert.ok(child.userData.residentOwnsGeometry);
    assert.equal(syncResidentAuthoredGarment(model,{...wrap},p),true);
    assert.equal(model.getObjectByName(AUTHORED_GARMENT_GROUP),group);
    const positions=[...child.geometry.getAttribute('position').array];
    const other=torsoFixture();
    assert.equal(syncResidentAuthoredGarment(other.model,wrap,p),true);
    assert.deepEqual([...other.model.getObjectByName('LifeLensPrimitiveFiberWrap').geometry.getAttribute('position').array],positions);
    let disposed=0;child.geometry.addEventListener('dispose',()=>disposed++);
    assert.equal(syncResidentAuthoredGarment(model,{...wrap,durability:.3},p),true);
    assert.equal(disposed,1);
    assert.equal(syncResidentAuthoredGarment(model,null,p),false);
    assert.equal(model.getObjectByName(AUTHORED_GARMENT_GROUP),undefined);
    assert.equal(syncResidentAuthoredGarment(model,wrap,p),true);
    bone.rotation.z=.2;model.updateMatrixWorld(true);
    assert.equal(model.getObjectByName(AUTHORED_GARMENT_GROUP).parent,model);
    assert.equal(model.getObjectByName('LifeLensPrimitiveFiberWrap').skeleton,mesh.skeleton);
  });
  test('A3 no unsupported rig ever gets a floating garment',()=>{
    const model=new THREE.Group(),p=profile({id:'unrigged'});
    model.add(new THREE.Mesh(new THREE.BoxGeometry(.3,.4,.2),new THREE.MeshStandardMaterial()));
    assert.equal(syncResidentAuthoredGarment(model,wrap,p),false);
    assert.equal(model.getObjectByName(AUTHORED_GARMENT_GROUP),undefined);
  });
  const {loadNativeResidentTemplates,syncNativeResidentBody} = await source('render/resident-native-body.ts');
  const sourceNative = new THREE.Group();
  for (const name of ['NativeResidentBody','NativeResidentHair']) {
    const {mesh} = headFixture();
    if (name === 'NativeResidentHair') mesh.geometry.translate(0,-.04,0);
    mesh.name=name; sourceNative.add(mesh);
  }
  const nativeSourceHair = sourceNative.getObjectByName('NativeResidentHair');
  const originalHair = [...nativeSourceHair.geometry.getAttribute('position').array];
  await loadNativeResidentTemplates({loadAsync:async()=>({scene:sourceNative})});
  test('native growth retains the hair crown and makes the existing lower fringe follow a resident’s life stage across all LODs',()=>{
    const person = { id:'native-stable-id',sex:'Female',genetics:{hairPigment:.67} };
    const adultProfile=profile({...person,ageYears:32,lifeStage:'Adult'});
    const frames = [[12,'Child'],[13,'Teen'],[32,'Adult']].map(([ageYears,lifeStage])=>
      ({...adultProfile,hairLengthScale:profile({...person,ageYears,lifeStage}).hairLengthScale}));
    const fixture = headFixture();
    const geometryByAge = frames.map(p=>{
      assert.equal(syncNativeResidentBody(fixture.model,p),true);
      const native=fixture.model.getObjectByName('LifeLensNativeResident');
      return native.children.map(level=>{
        const hair=level.children.find(mesh=>mesh.name.startsWith('NativeResidentHair'));
        return {points:[...hair.geometry.getAttribute('position').array], indices:[...hair.geometry.index.array],
          color:hair.material.color.getHex(), joint:hair.skeleton.bones[0].name};
      });
    });
    for(let tier=0;tier<3;tier++){
      const [child,teen,adult]=geometryByAge.map(set=>set[tier]);
      assert.equal(child.color,adult.color); assert.equal(teen.color,adult.color);
      assert.equal(child.joint,adult.joint); assert.deepEqual(child.indices,adult.indices);
      assert.deepEqual(teen.indices,adult.indices);
      let shorter=false;
      for(let i=0;i<adult.points.length;i++){
        const y = adult.points[i];
        if(i%3===1 && y < 0){
          assert.ok(child.points[i]>teen.points[i] && teen.points[i]>y);
          shorter = true;
        } else {
          assert.equal(child.points[i],y); assert.equal(teen.points[i],y);
        }
      }
      assert.ok(shorter);
    }
    assert.deepEqual([...nativeSourceHair.geometry.getAttribute('position').array],originalHair);
  });
  console.log(`${passed} character regression checks passed`);
} finally { rmSync(directory,{recursive:true,force:true}); }


