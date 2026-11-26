import * as THREE from '../../../../web/node_modules/three/build/three.module.js';

import { makeHydrology, drawReaches, drawShore, drawSmoothShore } from './hydrology.mjs';

import { roundedWater } from './rounded-shore.mjs';

const params = new URLSearchParams(location.search);
const style = params.get('water') ?? 'rounded';
const refined = style !== 'baseline';
const roundedBank = '#718357';
const fixtures = {
  lake: '../g00/coverage/terrain-12345-488.json',
  coast: './shore/coast.json',
  plains: './shore/plains.json'
};
const site = params.get('site') ?? 'lake';
if (!Object.hasOwn(fixtures, site)) throw Error('Unknown replay site');
const input = await (await fetch(fixtures[site])).json();
const status = document.querySelector('#status');
let canvas = document.querySelector('#view');
const picker = document.querySelector('#mode');
const waterKinds = new Set(['Lake', 'Ocean']);
const points = new Map();
const faces = [];
const landCells = new Map();
const links = [];
const chunks = new Map(input.chunks.map(chunk => [`${chunk.x},${chunk.y}`, chunk]));
const view = { x: 0, y: 0, zoom: 1 };
const color = new THREE.Color();

function vertex(chunk, u, v) {
  const x = (chunk.x - input.center[0]) * 16 + u - 8;
  const y = (chunk.y - input.center[1]) * 16 + v - 8;
  const h = chunk.elevationSamples[v * 17 + u];
  const key = `${x},${y}`;
  const existing = points.get(key);
  if (existing) {
    if (Math.abs(existing.h - h) > 1e-6) throw Error('Core seam height mismatch');
    return existing;
  }
  const point = { index: points.size, x: x / 16, y: y / 16, h, py: y / 16 * .77 - (h - .5) * 1.3 };
  points.set(key, point);
  return point;
}

function face(a, b, c, water) {
  const slope = (a.h - b.h) * 18 + (a.h - c.h) * 10;
  const light = Math.max(.68, Math.min(1.28, .93 + slope));
  color.set(water ? '#487785' : '#73864d').multiplyScalar(light);
  faces.push({ points: [a, b, c], water, ink: color.getStyle(), rgb: color.toArray() });
}

for (const chunk of [...input.chunks].sort((a, b) => a.y - b.y || a.x - b.x)) {
  const water = waterKinds.has(chunk.waterKind);
  for (let v = 0; v < 16; v += 2) {
    for (let u = 0; u < 16; u += 2) {
      const a = vertex(chunk, u, v), b = vertex(chunk, u + 2, v);
      const c = vertex(chunk, u + 2, v + 2), d = vertex(chunk, u, v + 2);
      face(a, b, c, water);
      face(a, c, d, water);
      if (!water) landCells.set(`${a.x * 8},${a.y * 8}`, [faces.at(-2).ink, faces.at(-1).ink]);
    }
  }
  const next = chunks.get(`${chunk.downstreamChunkX},${chunk.downstreamChunkY}`);
  const adjacent = next && Math.max(Math.abs(next.x - chunk.x), Math.abs(next.y - chunk.y)) === 1;
  if (chunk.hasDownstream && adjacent && ['River','Stream','Spring'].includes(chunk.waterKind)
      && next.waterKind !== 'None') links.push([vertex(chunk, 8, 8), vertex(next, 8, 8), chunk.waterKind]);
}

function surfaceAt(x, y) {
  const gx = x * 16, gy = y * 16;
  const left = Math.floor(gx / 2) * 2, top = Math.floor(gy / 2) * 2;
  const u = (gx - left) / 2, v = (gy - top) / 2;
  const a = points.get(`${left},${top}`);
  if (u === 0 && v === 0) return a;
  const d = points.get(`${left},${top + 2}`);
  const b = points.get(`${left + 2},${top}`);
  const c = points.get(`${left + 2},${top + 2}`);
  const h = u === 0 ? a.h * (1 - v) + d.h * v
    : v === 0 ? a.h * (1 - u) + b.h * u
    : u >= v ? a.h * (1 - u) + b.h * (u - v) + c.h * v
    : a.h * (1 - v) + c.h * u + d.h * (v - u);
  return { x, y, h, py: y * .77 - (h - .5) * 1.3 };
}
function landInkAt(x, y) {
  const gridX = x * 8, gridY = y * 8;
  const left = Math.floor(gridX), top = Math.floor(gridY);
  return landCells.get(`${left},${top}`)?.[gridX - left >= gridY - top ? 0 : 1] ?? '#728050';
}
const standingWaterFaces = faces.filter(face => face.water);
const deepWater = roundedWater(chunks, input.center, kind => waterKinds.has(kind), surfaceAt);
const withinWater = p => Number.isFinite(p.py) && [...chunks.values()].some(c=>waterKinds.has(c.waterKind)
  && Math.abs(c.x-input.center[0]-p.x)<=.5+1e-9 && Math.abs(c.y-input.center[1]-p.y)<=.5+1e-9);
const hydrology = makeHydrology(chunks, input.center, kind => waterKinds.has(kind), links, surfaceAt, landInkAt);
for (const face of faces) {
  if (face.water) face.shoreInk = hydrology.tint(...face.points);
}
window.auditHydrology = () => ({
  refined, site, style,
  roundedRings: deepWater.length,
  roundedValid: deepWater.every(loop => loop.every(withinWater)),
  shoreBands: hydrology.bands.length,
  strips: hydrology.strips.length,
  shoreBandsValid: hydrology.bands.every(band=>band.points.every(withinWater)),
  triangles: faces.length, waterFaces: standingWaterFaces.length,
  shoreEdges: hydrology.boundaries.length, links: links.map(([a,b]) => [[a.x,a.y],[b.x,b.y]]),
  reaches: hydrology.reaches.map(reach => ({
    width: reach.width, start: reach.samples[0], end: reach.samples.at(-1),
    count: reach.samples.length, finite: reach.samples.every(p => Number.isFinite(p.py))
  }))
});

let draw, dispose, pick, dimensions, gpu = null, contextLosses = 0, edgeFallbacks = 0, visibleCanvasFaces = null;
const boundarySamples = [...points.values()].filter(p =>
  Number.isInteger(p.x + .5) || Number.isInteger(p.y + .5));
function canvasPick(x, y) {
  for (let i = faces.length - 1; i >= 0; i--) {
    const points = faces[i].points;
    const weights = interpolate(x, y, points);
    if (weights) return hit(points, weights);
  }
  return null;
}
function scale() {
  return Math.min(canvas.width, canvas.height) / 4.8 * view.zoom;
}
function screen(p) {
  const s = scale();
  return [canvas.width / 2 + (p.x - view.x) * s, canvas.height / 2 + (p.py - view.y) * s];
}
function interpolate(x, y, points) {
  const [[ax, ay], [bx, by], [cx, cy]] = points.map(screen);
  const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
  if (Math.abs(det) < 1e-9) return null;
  const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
  const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
  const w = 1 - u - v;
  return Math.min(u, v, w) >= -1e-8 ? [u, v, w] : null;
}
function hit(points, weights) {
  return ['x', 'y', 'h'].map(key => points.reduce((sum, p, i) => sum + p[key] * weights[i], 0));
}
function appendClipPolygon(ctx, vertices, positive) {
  const loop = vertices.map(screen);
  const area = loop.reduce((total, [x, y], i) => {
    const [nextX, nextY] = loop[(i + 1) % loop.length];
    return total + x * nextY - y * nextX;
  }, 0);
  if ((area > 0) !== positive) loop.reverse();
  ctx.moveTo(...loop[0]);
  for (const point of loop.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
}
function canvasBackend() {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const projectedX = new Float64Array(points.size);
  const projectedY = new Float64Array(points.size);
  draw = () => {
    const s = scale();
    const originX = canvas.width / 2 - view.x * s;
    const originY = canvas.height / 2 - view.y * s;
    for (const point of points.values()) {
      projectedX[point.index] = originX + point.x * s;
      projectedY[point.index] = originY + point.py * s;
    }
    visibleCanvasFaces = 0;
    ctx.fillStyle = '#131e17';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const face of faces) {
      const [a, b, c] = face.points;
      const ax = projectedX[a.index], bx = projectedX[b.index], cx = projectedX[c.index];
      const ay = projectedY[a.index], by = projectedY[b.index], cy = projectedY[c.index];
      // Retain a pixel of safety for antialiasing and the outline stroke.
      if (Math.max(ax, bx, cx) < -1 || Math.min(ax, bx, cx) > canvas.width + 1
          || Math.max(ay, by, cy) < -1 || Math.min(ay, by, cy) > canvas.height + 1) continue;
      visibleCanvasFaces++;
      ctx.beginPath();
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath();
      const ink = face.water && refined ? (style === 'rounded' ? roundedBank : style === 'smooth' ? '#376b7d' : face.shoreInk) : face.ink;
      ctx.fillStyle = ink;
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = .55;
      ctx.stroke();
    }
    if (style === 'natural') drawShore(ctx, hydrology.bands, screen);
    if (style === 'smooth') drawSmoothShore(ctx, hydrology.strips, screen);
    if (style === 'rounded') {
      drawSmoothShore(ctx, hydrology.strips, screen, roundedBank);
      ctx.save();
      ctx.beginPath();
      for (const face of standingWaterFaces) appendClipPolygon(ctx, face.points, true);
      ctx.clip();
      ctx.beginPath();
      for (const loop of deepWater) appendClipPolygon(ctx, loop, true);
      ctx.fillStyle = '#376b7d';
      ctx.filter = `blur(${Math.max(1, s * .028)}px)`;
      ctx.fill('evenodd');
      ctx.restore();
    }
    if (refined) {
      // Hide river paint where the standing-water surface already represents the confluence.
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      // Subtract standing water; add back the shoreline transition so an
      // observed inlet meets the blue body without a gap in the visual paint.
      if (style === 'rounded') {
        for (const loop of deepWater) appendClipPolygon(ctx, loop, false);
      } else {
        for (const face of standingWaterFaces) appendClipPolygon(ctx, face.points, false);
      }
      if (style === 'natural') {
        for (const band of hydrology.bands) appendClipPolygon(ctx, band.points, true);
      } else if (style === 'smooth') {
        for (const strip of hydrology.strips) appendClipPolygon(ctx, strip.points, true);
      }
      ctx.clip(style === 'rounded' ? 'evenodd' : 'nonzero');
      drawReaches(ctx, hydrology.reaches, screen, s);
      ctx.restore();
      return;
    }
    ctx.strokeStyle = '#7dbdcc';
    ctx.lineWidth = 1;
    for (const [a, b] of links) {
      ctx.beginPath(); ctx.moveTo(...screen(a)); ctx.lineTo(...screen(b)); ctx.stroke();
    }
  };
  pick = canvasPick;
  dispose = () => {};
}

function webglBackend() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  gpu = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  canvas.addEventListener('webglcontextlost', () => { contextLosses++; }, { once: true });
  renderer.setClearColor('#131e17');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 2);
  camera.position.z = 1;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap((face, index) =>
    face.points.flatMap(p => [p.x, -p.py, index / faces.length * .4])), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(faces.flatMap(face =>
    face.points.flatMap(() => face.rgb)), 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);
  const lineGeometry = new THREE.BufferGeometry().setFromPoints(links.flatMap(([a,b]) =>
    [a,b].map(p => new THREE.Vector3(p.x, -p.py, .5))));
  const lineMaterial = new THREE.LineBasicMaterial({ color: '#7dbdcc' });
  scene.add(new THREE.LineSegments(lineGeometry, lineMaterial));
  const ray = new THREE.Raycaster();
  draw = () => {
    if (dimensions !== `${canvas.width},${canvas.height}`) {
      renderer.setSize(canvas.width, canvas.height, false);
      dimensions = `${canvas.width},${canvas.height}`;
    }
    const s = scale();
    camera.left = -canvas.width / (2 * s);
    camera.right = -camera.left;
    camera.top = canvas.height / (2 * s);
    camera.bottom = -camera.top;
    camera.position.set(view.x, -view.y, 1);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  pick = (x, y) => {
    ray.setFromCamera(new THREE.Vector2(x / canvas.width * 2 - 1, 1 - y / canvas.height * 2), camera);
    const first = ray.intersectObject(mesh)[0];
    if (first) {
      const points = faces[first.faceIndex].points;
      const weights = interpolate(x, y, points);
      if (weights) return hit(points, weights);
    }
    // Float32 GPU positions can move exact shared edges by a fraction of a pixel.
    const fallback = canvasPick(x, y);
    if (fallback) edgeFallbacks++;
    return fallback;
  };
  dispose = () => {
    for (const resource of [geometry, material, lineGeometry, lineMaterial]) resource.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
function resize() {
  canvas.width = canvas.clientWidth;
  canvas.height = canvas.clientHeight;
  draw();
}
function select(mode) {
  dispose?.();
  gpu = null;
  visibleCanvasFaces = null;
  const next = canvas.cloneNode();
  canvas.replaceWith(next);
  canvas = next;
  dimensions = '';
  picker.value = mode;
  if (mode === 'canvas') canvasBackend();
  else webglBackend();
  resize();
}
picker.onchange = () => select(picker.value);
addEventListener('resize', resize);
let drag;
document.addEventListener('pointerdown', event => {
  if (event.target !== canvas) return;
  drag = [event.clientX, event.clientY];
  canvas.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove', event => {
  if (!drag) return;
  view.x -= (event.clientX - drag[0]) / scale();
  view.y -= (event.clientY - drag[1]) / scale();
  drag = [event.clientX, event.clientY];
  draw();
});
document.addEventListener('pointerup', event => {
  if (drag && event.target === canvas) {
    const result = pick(event.offsetX, event.offsetY);
    if (result) status.textContent = `로컬 청크 좌표 ${result[0].toFixed(3)}, ${result[1].toFixed(3)} · 높이 ${result[2].toFixed(5)}`;
  }
  drag = null;
});
document.addEventListener('pointercancel', () => { drag = null; });
document.addEventListener('wheel', event => {
  if (event.target !== canvas) return;
  event.preventDefault();
  view.zoom = Math.max(.45, Math.min(4, view.zoom * Math.exp(-event.deltaY * .001)));
  draw();
}, { passive: false });

window.auditView = () => ({ ...view, mode: picker.value, buffer: [canvas.width, canvas.height], visibleCanvasFaces, contextLosses });
window.measure = async (mode, frameCount = 40, minimumMs = 0) => {
  edgeFallbacks = 0;
  Object.assign(view, { x: 0, y: 0, zoom: 1 });
  select(mode);
  const samplePoints = label => faces.filter((_, i) => i % 53 === 0).map(face => {
    const center = hit(face.points, [1/3, 1/3, 1/3]);
    const [x, y] = screen({ x: center[0], py: center[1] * .77 - (center[2] - .5) * 1.3 });
    return x > 1 && y > 1 && x < canvas.width - 1 && y < canvas.height - 1 ? { label, sample: center, picked: pick(x, y) } : null;
  }).filter(Boolean);
  const edges = () => boundarySamples.map(p => ({ p, screen: screen(p) })).filter(({screen:[x,y]}) =>
    x > 1 && y > 1 && x < canvas.width - 1 && y < canvas.height - 1).map(({p,screen:[x,y]}) =>
    ({label:'shared-boundary', sample:[p.x,p.y,p.h], picked:pick(x,y)}));
  const checks = [...samplePoints('default'), ...edges()];
  Object.assign(view, { x: .33, y: -.21, zoom: 1.8 });
  draw();
  checks.push(...samplePoints('pan-and-zoom'), ...edges());
  const times = [], intervals = [];
  let last, firstSample;
  for (let i = 0; i < frameCount || (last - firstSample < minimumMs); i++) {
    const frame = await new Promise(requestAnimationFrame);
    view.x = Math.sin(i * .07) * .19;
    view.zoom = 1 + Math.sin(i * .06) * .12;
    const start = performance.now();
    draw();
    if (i >= 8) {
      firstSample ??= last;
      times.push(performance.now() - start);
      intervals.push(frame - last);
    }
    last = frame;
  }
  Object.assign(view, { x: 0, y: 0, zoom: 1 });
  draw();
  const percentile = (values, p) => [...values].sort((a,b) => a-b)[Math.ceil(p * values.length)-1];
  return { mode, gpu, edgeFallbacks, visibleCanvasFaces, viewport: [innerWidth, innerHeight], buffer: [canvas.width, canvas.height],
    seed: input.seed, minute: input.minute, triangles: faces.length, vertices: points.size, links: links.length,
    submitP50: percentile(times,.5), submitP95: percentile(times,.95),
    samples: intervals.length, elapsedMs: last - firstSample, averageFps: 1000 * intervals.length / (last - firstSample),
    intervalP50: percentile(intervals,.5), intervalP95: percentile(intervals,.95), checks };
};
select(new URLSearchParams(location.search).get('mode')==='webgl' ? 'webgl' : 'canvas');
status.textContent = `시드 ${input.seed} · ${input.minute}분 · 삼각형 ${faces.length.toLocaleString()}개`;
