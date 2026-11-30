// Reversible presentation changes for paired Chromium captures.
export function correctFootClearance(actor, baseline, measure) {
  const lowest = Math.min(...Object.values(baseline.feet).map(foot => foot.clearance));
  const lift = Math.min(.02, Math.max(0, -lowest));
  if (!lift) return {lift, corrected: baseline.feet};

  const model = actor.model;
  const original = model.position.clone();
  const world = model.getWorldPosition(original.clone());
  world.y += lift;
  model.position.copy(model.parent.worldToLocal(world));
  try {
    return {lift, corrected: measure(actor).feet};
  } finally {
    model.position.copy(original);
    actor.root.updateMatrixWorld(true);
  }
}

export function widenForegroundFoliageSightlines(world) {
  const materials = new Set();
  for (const tree of world.vegetationLayer.actualTrees) {
    for (const level of tree.levels) materials.add(level.foliage.material);
  }
  const restore = [];
  for (const material of materials) {
    const compile = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey;
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      const original = '(1.0-smoothstep(.4, .85, residentSeparation)) * .96';
      if (!shader.fragmentShader.includes(original)) throw Error('Resident foliage shader changed');
      shader.fragmentShader = shader.fragmentShader.replace(
        original, '(1.0-smoothstep(.56, 1.18, residentSeparation)) * .99'
      );
    };
    material.customProgramCacheKey = function () {
      return cacheKey.call(this) + ':resident-sightline-prototype';
    };
    material.needsUpdate = true;
    restore.push(() => {
      material.onBeforeCompile = compile;
      material.customProgramCacheKey = cacheKey;
      material.needsUpdate = true;
    });
  }
  return {materials:materials.size, restore:()=>restore.forEach(reset=>reset())};
}

export async function compareFoliage(qa, widen) {
  const world = qa.world;
  const renderer = qa.renderer.renderer;
  qa.renderer.stop();
  world.update(0);
  const residents = world.residentLayer.group;
  const canvas = document.createElement('canvas');
  canvas.width = renderer.domElement.width;
  canvas.height = renderer.domElement.height;
  const context = canvas.getContext('2d', {willReadFrequently:true});

  function sample() {
    renderer.render(world.scene, world.camera);
    const gl = renderer.getContext();
    gl.finish();
    const renderAndFinishMs = [];
    for (let i = 0; i < 6; i++) {
      const start = performance.now();
      renderer.render(world.scene, world.camera);
      gl.finish();
      renderAndFinishMs.push(performance.now() - start);
    }
    const image = renderer.domElement.toDataURL('image/jpeg', .9);
    context.drawImage(renderer.domElement, 0, 0);
    const visible = context.getImageData(0, 0, canvas.width, canvas.height).data;
    const originalVisibility = residents.visible;
    try {
      residents.visible = false;
      renderer.render(world.scene, world.camera);
      context.drawImage(renderer.domElement, 0, 0);
      const hidden = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let pixels = 0;
      for (let i = 0; i < visible.length; i += 4) {
        const difference = Math.abs(visible[i]-hidden[i]) +
          Math.abs(visible[i+1]-hidden[i+1]) + Math.abs(visible[i+2]-hidden[i+2]);
        if (difference > 15) pixels++;
      }
      return {image, pixels, renderAndFinishMs};
    } finally {
      residents.visible = originalVisibility;
    }
  }

  await renderer.compileAsync(world.scene, world.camera);
  const baseline = sample();
  const {materials, restore} = widen(world);
  try {
    await renderer.compileAsync(world.scene, world.camera);
    return {baseline, candidate:sample(), materials, width:canvas.width, height:canvas.height};
  } finally {
    restore();
  }
}
