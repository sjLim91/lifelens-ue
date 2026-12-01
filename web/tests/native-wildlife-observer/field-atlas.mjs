import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FIELD_WILDLIFE_ATLAS, FIELD_WILDLIFE_CLIPS, FIELD_WILDLIFE_FISH_CLIPS } from '../../src/render/field-wildlife-motion.ts';

// Render the same shipped wildlife rigs into small same-origin Canvas2D sheets.
window.bakeFieldWildlife = async (slug, antlers = false) => {
  const { cell, directions, frames, anchor, fishAnchor } = FIELD_WILDLIFE_ATLAS;
  const fish = slug === 'freshwater-fish';
  const clipNames = fish ? FIELD_WILDLIFE_FISH_CLIPS : FIELD_WILDLIFE_CLIPS;
  const loaded = await new GLTFLoader().loadAsync('/vendor/wildlife/' + slug + '-mid.glb');
  const contract = loaded.parser.json.asset.extras.lifelensWildlife ?? loaded.parser.json.asset.extras.lifelensTiger;
  const model = loaded.scene;
  model.traverse(node => {
    if (node.isMesh) {
      node.frustumCulled = false;
      if ((Array.isArray(node.material) ? node.material : [node.material])
        .some(material => material.name.includes('jiao_tex'))) node.visible = antlers;
    }
  });
  const scene = new THREE.Scene();
  scene.add(model, new THREE.HemisphereLight(0xffe8cc, 0x7a796d, 2.25));
  const sun = new THREE.DirectionalLight(0xffefd4, 2.2);
  sun.position.set(-3, 6, 5);
  scene.add(sun);
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(cell, cell);
  renderer.setClearColor(0, 0);
  const camera = new THREE.OrthographicCamera();
  const atlas = document.createElement('canvas');
  atlas.width = cell * directions;
  atlas.height = cell * frames * clipNames.length;
  const ctx = atlas.getContext('2d');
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
          ctx.drawImage(renderer.domElement, direction * cell, (index * frames + frame) * cell);
        }
      }
    }
    return { asset: atlas.toDataURL('image/webp', .91), source: contract.source_sha256, clips: clipNames };
  } finally {
    mixer.stopAllAction();
    renderer.dispose();
    renderer.forceContextLoss();
  }
};
