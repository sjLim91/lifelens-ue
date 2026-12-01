import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FIELD_WILDLIFE_ATLAS, FIELD_WILDLIFE_CLIPS, FIELD_WILDLIFE_FISH_CLIPS } from '../../src/render/field-wildlife-motion.ts';

// Paint onto the bind pose so spots stay attached as the rig moves.
function shadeDeerCoat(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vDeerCoatRest;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvDeerCoatRest = position;');
    shader.fragmentShader = 'varying vec3 vDeerCoatRest;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
#include <color_fragment>
vec3 p = vDeerCoatRest;
float flank = smoothstep(1.18, 1.73, p.y);
float chest = smoothstep(0.48, 1.16, p.z) * (1.0 - smoothstep(2.20, 2.48, p.y));
float muzzle = smoothstep(1.34, 1.72, p.z) * smoothstep(2.05, 2.30, p.y);
vec3 coat = mix(vec3(.36,.205,.104), vec3(.285,.127,.047), flank);
coat = mix(coat, vec3(.60,.46,.29), (1.0-flank)*.45 + chest*.30 + muzzle*.25);
float spine = (1.0-smoothstep(.04,.22,abs(p.x))) * smoothstep(1.86,2.13,p.y);
coat *= 1.0-spine*.21;
float hoof = 1.0-smoothstep(.045,.23,p.y);
coat = mix(coat,vec3(.058,.040,.028),hoof*.94);
float side = smoothstep(.16,.34,abs(p.x));
float torso = smoothstep(-1.0,-.70,p.z) * (1.0-smoothstep(.36,.65,p.z))
  * smoothstep(1.42,1.64,p.y) * (1.0-smoothstep(2.05,2.20,p.y));
vec2 pattern = vec2(p.z*7.3,p.y*10.0);
pattern.x += mod(floor(pattern.y),2.0)*.5;
vec2 spotOffset = fract(pattern)-.5;
float fleck = 1.0-smoothstep(.14,.28,length(spotOffset*vec2(1.,1.23)));
float strands = .97 + .03*sin(p.z*150.0+p.y*220.0);
diffuseColor.rgb = mix(coat,vec3(.72,.58,.38),torso*side*fleck*.85)*strands;
`);
  };
  material.customProgramCacheKey = () => 'LifeLensFieldDeerCoat1';
}

// The auxiliary eye meshes carry legacy standalone transform tracks.
// For field art, rigidly attach them to the head instead of replaying those
// tracks when procedural poses move only the bone rig.
function attachDeerEyes(model) {
  const skinned = model.getObjectByName('LifeLensDeerBody');
  const headBone = skinned?.skeleton?.bones.find(bone => bone.name.endsWith('head_024'));
  if (!headBone) throw Error('Missing deer head bone');
  model.updateMatrixWorld(true);
  const eyes = [];
  model.traverse(node => {
    if (!node.isMesh || node.isSkinnedMesh) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    if (materials.some(material => /(?:eye|eyewai|yandi)_tex/.test(material.name))) eyes.push(node);
  });
  if (eyes.length !== 6) throw Error('Unexpected deer eye mesh count');
  const inverseHead = headBone.matrixWorld.clone().invert();
  for (const [index, eye] of eyes.entries()) {
    const attached = eye.clone(false);
    attached.name = 'LifeLensFieldDeerEye' + index;
    attached.matrix.multiplyMatrices(inverseHead, eye.matrixWorld);
    attached.matrix.decompose(attached.position, attached.quaternion, attached.scale);
    headBone.add(attached);
    eye.visible = false;
  }
}

// Render the same shipped wildlife rigs into small same-origin Canvas2D sheets.
window.bakeFieldWildlife = async (slug, antlers = false) => {
  const { cell: defaultCell, deerCell, directions, frames, anchor, fishAnchor } = FIELD_WILDLIFE_ATLAS;
  const deer = slug === 'deer';
  const cell = deer ? deerCell : defaultCell;
  const supersampling = deer ? 2 : 1;
  const fish = slug === 'freshwater-fish';
  const clipNames = fish ? FIELD_WILDLIFE_FISH_CLIPS : FIELD_WILDLIFE_CLIPS;
  const loaded = await new GLTFLoader().loadAsync('/vendor/wildlife/' + slug + (deer ? '-rigged.glb' : '-mid.glb'));
  const contract = loaded.parser.json.asset.extras.lifelensWildlife ?? loaded.parser.json.asset.extras.lifelensTiger;
  const model = loaded.scene;
  model.traverse(node => {
    if (node.isMesh) {
      node.frustumCulled = false;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      if (materials.some(material => material.name.includes('jiao_tex'))) node.visible = antlers;
      if (deer && node.name === 'LifeLensDeerBody') {
        materials.forEach(shadeDeerCoat);
      }
    }
  });
  if (deer) attachDeerEyes(model);
  const scene = new THREE.Scene();
  scene.add(model, new THREE.HemisphereLight(deer ? 0xfff0db : 0xffe8cc, 0x7a796d, deer ? 1.65 : 2.25));
  const sun = new THREE.DirectionalLight(0xffefd4, deer ? 2.55 : 2.2);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell * supersampling, cell * supersampling);
  renderer.setClearColor(0, 0);
  const camera = new THREE.OrthographicCamera();
  const atlas = document.createElement('canvas');
  atlas.width = cell * directions;
  atlas.height = cell * frames * clipNames.length;
  const ctx = atlas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const mixer = new THREE.AnimationMixer(model);
  const box = new THREE.Box3().setFromObject(model, true);
  const extent = box.getSize(new THREE.Vector3());
  // Keep one scale and pivot for each source, across headings and poses.
  const span = Math.max(extent.x, extent.y, extent.z) * (fish ? 1.45 : 1.65);
  const pivot = fish ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0, 0);
  camera.left = -span / 2;
  camera.right = span / 2;
  const pivotHeight = fish ? fishAnchor : anchor;
  camera.bottom = -span * (1 - pivotHeight);
  camera.top = span * pivotHeight;
  camera.near = .01;
  camera.far = span * 12;
  camera.position.copy(pivot).add(new THREE.Vector3(0, .77, 1).normalize().multiplyScalar(span * 4));
  camera.lookAt(pivot);
  camera.updateProjectionMatrix();
  try {
    for (const [index, key] of clipNames.entries()) {
      mixer.stopAllAction();
      const clip = loaded.animations.find(clip => clip.name === contract.clips[key]?.name);
      if (!clip) throw Error('Missing motion ' + slug + '/' + key);
      const action = mixer.clipAction(clip).reset().play();
      for (let frame = 0; frame < frames; frame++) {
        action.time = clip.duration * frame / frames;
        mixer.update(0);
        for (let direction = 0; direction < directions; direction++) {
          model.rotation.y = -direction * 2 * Math.PI / directions;
          renderer.render(scene, camera);
          ctx.drawImage(renderer.domElement, direction * cell, (index * frames + frame) * cell, cell, cell);
        }
      }
    }
    return { asset: atlas.toDataURL('image/webp', deer ? .94 : .91), source: contract.source_sha256, clips: clipNames };
  } finally {
    mixer.stopAllAction();
    renderer.dispose();
    renderer.forceContextLoss();
  }
};
