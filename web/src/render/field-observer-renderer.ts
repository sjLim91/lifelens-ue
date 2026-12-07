import {fieldRadialGroundEnabled} from './field-ground-pigment';
import {fieldFacilityFallbackEnabled} from './field-facility-fallback';
import {fieldG02Flags,fieldG02DisplayView,fieldG02EdgeUnderlay,fieldG02MotionFlags,fieldG02CanopyScale,fieldG02DryCanopyWeight} from './field-g02-preview';
import {FieldSceneryContact,fieldSceneryContactEnabled} from './field-scenery-contact';
import { formatResidentName } from '../localization/korean';
import type { DynamicEnvironment, Resident, TerrainWindow, WildlifeAnimalObservation } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { ResidentContinuity } from '../runtime/resident-continuity';
import { runtimeDiagnostics } from '../runtime/runtime-diagnostics';
import { visibleHumanTraces } from '../state/human-traces';
import { createTerrainElevationSampler } from './terrain-geometry';
import { shade } from './terrain-presentation';
import { observedRiverLinks } from './isometric-natural-presentation';
import type { IsometricWorldDrawOptions } from './isometric-canvas-world-renderer';
import { createFieldProjection, fieldZoomPanDelta, type FieldView } from './field-projection';
import { fieldDecorationOutsideView } from './field-decoration-culling';
import { cachedObservedTreeView, observedTreeOverlapsDecoration, type ObservedTreeSlot } from './field-observed-tree-slots';
import { fieldArtworkWidth, FieldSpriteAtlas, type FieldSpriteName, type FieldSpritePainter } from './field-asset-atlas';
import { fieldCoreClearances, fieldDecorativePositionClear, fieldFacilityArt, type FacilityTrace, type FieldFacilityGroundMark,
  fieldSpriteVisualOcclusion, fieldVisualUnit } from './field-scene-clarity';
import { drawFieldResident, FieldResidentMotion, type FieldResidentFrame } from './field-resident-presentation';
import { FieldWildlifeMotion, fieldWildlifeSize, type FieldWildlifeFrame } from './field-wildlife-motion';
import { fieldLifeStageScale } from './field-resident-actions';
import { paintFieldAtmosphere } from './field-weather-presentation';
import { fieldConnectedFloorColor, fieldForestDisplayClusters,
  fieldObservedRockFace,fieldVisualSpriteTile,
  fieldContinuousGroundNoise,fieldGroundDetailMarks } from './field-natural-art';
import { paintObservedFieldRiver } from './field-river-presentation';
import { FieldTerrainCompositor, paintFieldShore, sampleFieldMeshElevation } from './field-terrain-compositor';
import { paintFieldCampGround, paintFieldFacilityGroundMark, paintFieldOperationalFootprints, fieldUseGroundIsDry } from './field-settlement-illustration';

export type FieldWorldDrawOptions = IsometricWorldDrawOptions & {
  environment?: DynamicEnvironment | null;
  worldMinute?: number;
  residentCloseup?:boolean;
  pixelRatio?:number;
  fitDistantCanopies?:boolean;
  guardCanopyWater?:boolean;
  paused?:boolean;
  facilityContact?:boolean;
  facilityGround?:boolean;
  campSightline?:boolean;
  observedFireLight?:boolean;
  observedTreeSlots?:boolean;
  observedTreeNode?:string|null;
  observedTreeAudit?:boolean;
  treeCanopySpacing?:boolean;
  treeCanopyGroups?:boolean;
  treeCampClearance?:boolean;
};

export type FieldMarkerKind = 'resident' | 'trace' | 'settlement' | 'animal';
export interface FieldMarker {
  kind: FieldMarkerKind;
  id: string;
  x: number;
  y: number;
  radius: number;
  bodyHeight?:number;
}
export interface FieldPaintResult {
  chunks: number;
  sprites: Record<FieldSpriteName, number>;
  markers: FieldMarker[];
  tile: number;
}
const blankCounts = (): Record<FieldSpriteName,number> => ({
  pine:0,cedar:0,oak:0,bush:0,cliff:0,rock:0,flowers:0,
  citizen_f:0,citizen_m:0,deer:0,hare:0,hut:0,fire:0,
  workbench:0,store:0,sleeping:0,furnace:0,farm:0,site:0,flag:0,
});
const clamp01 = (n: unknown) => Number.isFinite(Number(n)) ? Math.max(0,Math.min(1,Number(n))) : 0;

/** Strictly read-only art for the same Core window used by the regional map. */
const facilityHeight:Partial<Record<FieldSpriteName,number>>={
  hut:1.85,store:1.5,site:1.65,workbench:.74,sleeping:.78,
  fire:.43,furnace:.92,farm:.90,
};

type DrawItem={depth:number;name:FieldSpriteName|null;x:number;y:number;w:number;h:number;
  observedTree?:ObservedTreeSlot;
    marker?:FieldMarker;selected?:boolean;label?:string;
    wildlife?:{animal:WildlifeAnimalObservation;frame:FieldWildlifeFrame};
    resident?:Resident;frame?:FieldResidentFrame;variation?:number;construction?:{state:FieldFacilityGroundMark;trace:FacilityTrace}};

/** One cached list per renderer, containing only decorative positions. */
const fieldDecorationMemo=new WeakMap<FieldTerrainCompositor,{
  terrain:TerrainWindow;key:string;items:readonly DrawItem[];
}>();
// Optional shared raster for the repetitive plant-ground ellipse. Keep geometry,
 // alpha, existing depth order and all non-plant contacts unmodified.
const plantContactStamp=new WeakMap<Document,HTMLCanvasElement>();
function paintCachedPlantContact(ctx:CanvasRenderingContext2D,name:FieldSpriteName,x:number,y:number,w:number):boolean {
  if(name!=='pine'&&name!=='cedar'&&name!=='oak'&&name!=='bush')return false;
  const doc=ctx.canvas?.ownerDocument;
  if(!doc)return false;
  let stamp=plantContactStamp.get(doc);
  if(!stamp){
    const tile=doc.createElement('canvas');tile.width=128;tile.height=64;
    const tc=tile.getContext('2d');if(!tc)return false;
    tc.fillStyle='rgba(15, 31, 25, .20)';
    tc.beginPath();tc.ellipse(64,32,60,28,0,0,Math.PI*2);tc.fill();
    stamp=tile;plantContactStamp.set(doc,tile);
    ctx.canvas.dataset.fieldPlantContact='cached';
  }
  const rx=w*.32,ry=Math.max(2,w*.075);
  const dx=rx*64/60,dy=ry*32/28;
  ctx.drawImage(stamp,x+w*.07-dx,y+w*.025-dy,dx*2,dy*2);
  return true;
}
export function paintFieldWorld(
  ctx: CanvasRenderingContext2D,
  view: FieldView,
  options: FieldWorldDrawOptions,
  continuity: ResidentContinuity,
  art: FieldSpritePainter,
  motion?: FieldResidentMotion,
  nowMs = 0,
  terrainPainter?:FieldTerrainCompositor,
  wildlifeMotion?:FieldWildlifeMotion,
  sceneryContact?:FieldSceneryContact,
  groundPresentation?:CanvasRenderingContext2D,
  cachedPlantContact=false,
): FieldPaintResult {
  const {width,height} = view;
  ctx.clearRect(0,0,width,height);
  const result: FieldPaintResult = {chunks:0,sprites:blankCounts(),markers:[],tile:0};
  const terrain = options.terrain;
  if(!groundPresentation||!terrain?.available||!terrain.chunks.length){
    ctx.fillStyle='#89a885';ctx.fillRect(0,0,width,height);
    if(groundPresentation)delete groundPresentation.canvas.dataset.fieldGroundReady;
  }
  if (!terrain?.available || !terrain.chunks.length) {
    terrainPainter?.invalidateProjectedLayer();
    ctx.fillStyle='#e7eed5';ctx.textAlign='center';ctx.font='15px sans-serif';
    ctx.fillText('현장 관찰 정보를 불러오는 중…',width*.5,height*.5);
    return result;
  }
  const projection=createFieldProjection(view),{tile}=projection;
  // Illustration assets should not balloon with a close observer camera.
  // Ground/picking always use the unmodified authoritative projection tile.
  const spriteTile=fieldVisualSpriteTile(tile,width,height);
  // Screen height of a standing adult, shared by fauna, scenery and facilities.
  const ratio=options.pixelRatio??1;
  const adultHeight=options.residentCloseup
    ? Math.min(width*.33,146*ratio)
    : Math.min(86*ratio,spriteTile*.31);
  result.tile=tile;
  const coreSample=createTerrainElevationSampler(terrain);
  const mesh=terrainPainter?.useV4Terrain===true;
  const chunks=[...terrain.chunks].filter(c=>Number.isFinite(c.x+c.y+c.elevation01))
    .sort((a,b)=>a.y-b.y || a.x-b.x);
  const byChunk=new Map(chunks.map(c=>[c.x+':'+c.y,c] as const));
  const byId=new Set(byChunk.keys());
  const terrainLookup=(x:number,y:number)=>byChunk.get(x+':'+y);
  const coarseSample=(x:number,y:number,u:number,v:number)=>sampleFieldMeshElevation(coreSample,x,y,u,v);
  const sample=mesh
    ?terrainPainter.hasG02Preview
      ?(x:number,y:number,u:number,v:number)=>terrainPainter.previewHeight(terrainLookup(x,y),terrainLookup,u,v)
        ??coarseSample(x,y,u,v)
      :coarseSample
    :coreSample;
  const screen=(x:number,y:number,h:number)=>projection.project(
    x-options.centerX,y-options.centerY,h);
  const visible=(x:number,y:number,r=tile)=>x+r>=0&&x-r<=width&&y+r>=0&&y-r<=height;
  const seed=String(terrain.worldSeed??'0');
  const rand=(x:number,y:number,salt:number)=>fieldVisualUnit(seed,x,y,salt);
  const sampleGrid=(gx:number,gy:number):number|null=>{
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk,cx=Math.floor(gx/span),cy=Math.floor(gy/span);
    if(!byId.has(cx+':'+cy))return null;
    return sample(cx,cy,gx/span-cx,gy/span-cy);
  };
  const drawGround=(ctx:CanvasRenderingContext2D)=>{
    let count=0;
    const poly=(points:Array<{x:number;y:number}>,fill:string)=>{
      ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
      for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
      ctx.closePath();ctx.fill();
    };
    // No black 45° map grid. Every ground patch is projected from Core's
    // actual detailed height lattice at low-cost adaptive display resolution.
    const step=tile<100?8:4;
    for(const chunk of chunks) {
      const center=screen(chunk.x,chunk.y,chunk.elevation01);
      if(!visible(center.x,center.y,tile*1.7))continue;
      count++;
      const water=chunk.waterKind==='Ocean';
      const neighbors={
        west:byChunk.get((chunk.x-1)+':'+chunk.y),
        east:byChunk.get((chunk.x+1)+':'+chunk.y),
        north:byChunk.get(chunk.x+':'+(chunk.y-1)),
        south:byChunk.get(chunk.x+':'+(chunk.y+1)),
      };
      const textured=terrainPainter?.paint(ctx,seed,chunk,
        terrainLookup,screen,coreSample,true)===true;
      if(!textured)for(let iy=0;iy<16;iy+=step)for(let ix=0;ix<16;ix+=step) {
        const u=ix/16,v=iy/16,d=step/16;
        const a=sample(chunk.x,chunk.y,u,v),b=sample(chunk.x,chunk.y,u+d,v);
        const c=sample(chunk.x,chunk.y,u+d,v+d),e=sample(chunk.x,chunk.y,u,v+d);
        const q0=screen(chunk.x+u-.5,chunk.y+v-.5,a);
        const q1=screen(chunk.x+u+d-.5,chunk.y+v-.5,b);
        const q2=screen(chunk.x+u+d-.5,chunk.y+v+d-.5,c);
        const q3=screen(chunk.x+u-.5,chunk.y+v+d-.5,e);
        const slope=Math.max(-.23,Math.min(.23,
          ((a+e)-(b+c))*1.12+((a+b)-(e+c))*.83));
        // Color continuity is derived from actual adjacent Core chunks.
        const base=fieldConnectedFloorColor(chunk,neighbors,u+d*.5,v+d*.5);
        const pigment=fieldContinuousGroundNoise(seed,
          chunk.x+u+d*.5,chunk.y+v+d*.5);
        poly([q0,q1,q2,q3],shade(base,1+slope+pigment*.075));
        // Actual Core elevation differences form gentle land contour shading.
        // Steeper observed surfaces receive a contour edge, not a raised
        // fictional cliff or an additional collision mesh.
        const incline=Math.max(Math.abs(a-c),Math.abs(b-e));
        if(!water&&incline>.042){
          ctx.strokeStyle='rgba(19, 42, 31, .20)';
          ctx.lineWidth=Math.min(2.6,Math.max(.65,tile*.009));
          ctx.beginPath();ctx.moveTo(q1.x,q1.y);ctx.lineTo(q2.x,q2.y);
          ctx.lineTo(q3.x,q3.y);ctx.stroke();
        }
      }
      // Only confirmed Core water boundaries receive a visual shore.
      if(textured&&!mesh)paintFieldShore(ctx,chunk,
        (x,y)=>byChunk.get(x+':'+y),(x,y)=>screen(x,y,.5),sample,seed);
      // Small habitat-dependent strokes replace the large uniform ovals
      // that previously made open ground look like repeated map stickers.
      // The authored terrain texture already contains grass/soil detail.
      // The old V-shaped glyph spray remains only for safe legacy/fake Canvas.
      if(!textured&&!water&&tile>=50){
        const marks=fieldGroundDetailMarks(seed,chunk.x,chunk.y,
          chunk.grassCoverage01,chunk.forestCoverage01,chunk.rockCoverage01);
        const budget=tile<100?Math.ceil(marks.length*.24)
          :tile<190?Math.ceil(marks.length*.44):marks.length;
        for(let i=0;i<budget;i++){
          const mark=marks[i];
          const elevation=sample(chunk.x,chunk.y,mark.u,mark.v);
          const p=screen(chunk.x+mark.u-.5,chunk.y+mark.v-.5,elevation+.001);
          if(!visible(p.x,p.y,9))continue;
          const s=Math.min(9,Math.max(1.4,tile*mark.length));
          ctx.lineWidth=mark.kind==='lichen'?1.5:Math.max(.7,s*.16);
          ctx.strokeStyle=mark.kind==='lichen'
            ?'rgba(170, 166, 139, .31)':mark.kind==='soil'
            ?'rgba(99, 104, 76, .20)':'rgba(177, 208, 129, .40)';
          ctx.beginPath();
          if(mark.kind==='grass'){
            ctx.moveTo(p.x-s*.44,p.y+s*.1);
            ctx.lineTo(p.x+s*mark.rotation*.35,p.y-s*.70);
            ctx.lineTo(p.x+s*.36,p.y+s*.16);
          }else{
            ctx.moveTo(p.x-s*.33,p.y);
            ctx.lineTo(p.x+s*.28,p.y-s*.12);
          }
          ctx.stroke();
        }
      }
    }
    return count;
  };
  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround,groundPresentation):drawGround(ctx);
  // Narrow connected Core water edges; do not draw map-like blue roads.
  if(!mesh)for(const edge of observedRiverLinks(terrain)) {
    const a=screen(edge.from.x,edge.from.y,
      sample(edge.from.x,edge.from.y,.5,.5)+.002);
    const b=screen(edge.to.x,edge.to.y,
      sample(edge.to.x,edge.to.y,.5,.5)+.002);
    if(!visible((a.x+b.x)*.5,(a.y+b.y)*.5,tile))continue;
    if(edge.from.waterFootprintRadiusCells===undefined)paintObservedFieldRiver(ctx,a,b,edge,tile);
  }
  // Render faint inhabited ground only at actual observed facilities, before
  // objects/actors. These washes are environmental paint, not new roads.
  const campAnchors=visibleHumanTraces(terrain)
    .filter(t=>t.kind==='Facility'&&Number.isFinite(t.gridX+t.gridY))
    .flatMap(t=>{
      const h=sampleGrid(t.gridX,t.gridY);
      if(h===null)return [];
      const p=projection.gridPoint(t.gridX,t.gridY,h);
      return [{id:t.id,x:p.x,y:p.y,gridX:t.gridX,gridY:t.gridY,active:t.kind==='Facility'&&t.state==='Operational',kind:t.kind==='Facility'?t.facilityKind??'Unknown':'Unknown'}];
    });
  paintFieldCampGround(ctx,campAnchors,tile);
  if(options.facilityGround===true)paintFieldOperationalFootprints(ctx,campAnchors,terrainLookup,sampleGrid,
    (x,y,h)=>projection.gridPoint(x,y,h));
  // Look through the actual site at wide zoom without hiding a real tree
  // object or clearing a whole patch of Core forest.
  const campSight=options.campSightline===true&&!options.residentCloseup
    ?Math.max(0,Math.min(1,(1.93-view.zoom)/.68)):0;
  const sightSites=campSight>0?campAnchors.filter(a=>a.active&&visible(a.x,a.y,0)
    &&(a.kind==='SleepingPlace'||a.kind==='WorkSurface'||a.kind==='CultivatedPlot'||a.kind==='Furnace'
      ||a.kind==='FirePit'||a.kind==='PrimitiveStorage'||a.kind==='Shelter')).slice(0,24):[];
  const worksiteAnchors=options.treeCampClearance&&!options.residentCloseup
    ?campAnchors.filter(a=>a.active&&visible(a.x,a.y,10)).slice(0,26):[];
  // Index by the unchanged 23-cell test: most trees cannot cover a worksite.
  const worksiteRange=23,worksiteSpan=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const worksiteBuckets=new Map<string,typeof worksiteAnchors>();
  for(const a of worksiteAnchors){
    const minX=Math.floor((a.gridX-worksiteRange)/worksiteSpan),maxX=Math.floor((a.gridX+worksiteRange)/worksiteSpan);
    const minY=Math.floor((a.gridY-worksiteRange)/worksiteSpan),maxY=Math.floor((a.gridY+worksiteRange)/worksiteSpan);
    for(let iy=minY;iy<=maxY;iy++)for(let ix=minX;ix<=maxX;ix++){
      const key=ix+':'+iy, row=worksiteBuckets.get(key);
      if(row)row.push(a);else worksiteBuckets.set(key,[a]);
    }
  }
  let openingsThisPaint=0;
  const localCanopyHeight=(p:{x:number;y:number},h:number,w:number,gx:number,gy:number)=>{
    let height=h;
    const row=worksiteBuckets.get(Math.floor(gx/worksiteSpan)+':'+Math.floor(gy/worksiteSpan));
    if(!row)return h;
    for(const a of row){
      if(Math.abs(a.gridX-gx)>worksiteRange||Math.abs(a.gridY-gy)>worksiteRange)continue;
      const behind=p.y-a.y;
      if(behind<=h*.07||behind>=h||Math.abs(p.x-a.x)>=w*.43)continue;
      height=Math.min(height,Math.max(h*.36,behind*.81));
    }
    return height;
  };
  const canopyScale=fieldG02CanopyScale(options.fitDistantCanopies===true&&!options.residentCloseup,view.zoom);
  const items:DrawItem[]=[];
  const unlitFireIds=new Set<string>();
  const confirmedFire=options.observedFireLight===true&&options.civilization.available===true
   ?(options.civilization.facilities??[]).filter(f=>f.active===true&&f.state==='Operational'
    &&(f.kind==='FirePit'||f.kind==='Furnace')&&typeof f.lit==='boolean'):[];
  const put=(name:FieldSpriteName|null,p:{x:number;y:number},w:number,h:number,
    marker?:FieldMarker,selected=false,label?:string,
    resident?:Resident,frame?:FieldResidentFrame,variation?:number):DrawItem|undefined=>{
    if(!visible(p.x,p.y,Math.max(w,h)))return;
    const item={name,x:p.x,y:p.y,w,h,depth:p.y,marker,selected,label,resident,frame,variation};
    items.push(item);
    if(marker)result.markers.push(marker);
    return item;
  };
  // The real Core resident/facility/animal locations reserve an *observer
  // sightline*, not simulation space. Decorative forest cover must not make
  // a real person's life impossible to watch.
  const floraCacheFlag=terrainPainter?.cacheFlora===true;
  const resourceList=options.civilization.resources;
  const observedView=options.observedTreeSlots&&options.civilization.available===true&&resourceList?.length
    ?cachedObservedTreeView(seed,terrain.chunks,resourceList,terrainLookup,options.observedTreeNode):null;
  const observedTrees=observedView?.slots;
  // Far and ordinary near views show a stable subset of living crowns per
  // resource patch. Every known stump and young tree remains representable.
  // The complete underlying observed slot set is never deleted or rerolled.
  const shownTree=options.treeCanopyGroups
    ?(t:ObservedTreeSlot)=>t.phase!=='standing'||t.ordinal<3:undefined;
  const clearance=fieldCoreClearances(terrain,options.residents,
    options.civilization,continuity);
  // Exact locations and projection affect placement, not the draw order or opacity.
  const memoPainter=terrainPainter?.hasG02Preview&&terrainPainter.cacheDecor?terrainPainter:undefined;
  const decorationKey=memoPainter?JSON.stringify([width,height,view.zoom,view.centerChunkX,
    view.centerChunkY,view.panX,view.panZ,adultHeight,memoPainter.decorationRevision(),
    canopyScale,options.guardCanopyWater===true,campSight,sightSites.map(a=>a.id),observedView?.layoutSignature??null,options.treeCanopyGroups===true,worksiteAnchors.map(a=>a.id),
    shownTree&&observedTrees?[...observedTrees.values()].flat().filter(shownTree).map(t=>t.id):null,
    clearance.map(c=>[c.x,c.y,c.radius])]):'';
  const reuse=memoPainter?fieldDecorationMemo.get(memoPainter):undefined;
  if(reuse?.terrain===terrain&&reuse.key===decorationKey){
    for(const item of reuse.items)items.push(item);
  }else{
    // Forest decoration follows Core canopy coverage but leaves actual working
    // sites readable. The underlying ecology remains untouched.
    // The entire root interval and the longest mature sprite are bounded
    // before generating any decorative noise. World objects use later passes.
    const canCullDecor=terrainPainter?.hasG02Preview===true;
    let decorRadius=0;
    if(canCullDecor){
      const limit=(name:FieldSpriteName,height:number)=>Math.max(height,fieldArtworkWidth(name,height));
      decorRadius=Math.max(
        limit('cedar',fieldTreeVisualHeight('cedar',adultHeight,.38+.19)),
        limit('pine',fieldTreeVisualHeight('pine',adultHeight,.38+.19)),
        limit('oak',fieldTreeVisualHeight('oak',adultHeight,.38+.19)),
        limit('cliff',adultHeight*(.38+.30)*3.8),limit('rock',adultHeight*(.38+.30)),
        limit('bush',adultHeight*(.45+.22)),limit('flowers',adultHeight*.21),
      );
    }
    for(const c of chunks) {
      if(c.waterKind==='Ocean'||c.waterKind==='Lake')continue;
      if(canCullDecor&&fieldDecorationOutsideView(
        screen(c.x-.5,c.y,.5).x,screen(c.x+.5,c.y,.5).x,width,decorRadius,
      ))continue;
      const forest=clamp01(c.forestCoverage01),rock=clamp01(c.rockCoverage01);
      const shrub=clamp01(c.shrubCoverage01),grass=clamp01(c.grassCoverage01);
      const biome=String(c.biome??'');
      const addScenery=(name:FieldSpriteName,u:number,v:number,h:number,drawScale=1)=>{
        const gx=c.x+u,gy=c.y+v;
        if(observedTrees?.size&&(name==='pine'||name==='cedar'||name==='oak')
          &&observedTreeOverlapsDecoration(observedTrees,gx*WORLD_GRID_CONTRACT.gridCellsPerChunk,gy*WORLD_GRID_CONTRACT.gridCellsPerChunk,shownTree))return;
        const radius=(name==='cliff'?.15:name==='rock'?.075:name==='flowers'?.025
          :name==='bush'?.055:.105);
        if(floraCacheFlag){
          // Field x is independent of height. Reuse the existing put() bounds
          // without computing Core height/clearance or a sprite variant offscreen.
          const sx=screen(c.x+u-.5,c.y+v-.5,.5).x;
          const r=Math.max(fieldArtworkWidth(name,h),h);
          if(sx+r<0||sx-r>width)return;
        }
        if(!fieldDecorativePositionClear(gx,gy,clearance,radius))return;
        const worldX=c.x+u-.5,worldY=c.y+v-.5;
        const height01=sample(c.x,c.y,u,v);
        let p=screen(worldX,worldY,height01);
        // A tree crown can be visible when its root (and even the entire
        // ground chunk) is clipped. Keep its root height on the same mesh.
        // Never replace a visible root or alter the visual water surface.
        if(terrainPainter?.hasG02Preview&&terrainPainter.stableOffscreenRoots&&!visible(p.x,p.y,0)){
          const h=terrainPainter.offscreenRootHeight(c,terrainLookup,u,v);
          if(h!==null&&h!==height01){
            const root=screen(worldX,worldY,h);
            if(!visible(root.x,root.y,0))p=root;
          }
        }
        // Stable world-position variation only: camera movement never
        // changes species, hue or silhouette for a decorative plant.
        const variation=fieldVisualUnit(seed,c.x,c.y,
          20000+Math.floor(u*1024)+Math.floor(v*1024)*1031);
        let visualScale=drawScale;
        if(sightSites.length&&(name==='pine'||name==='cedar'||name==='oak')){
          const width=fieldArtworkWidth(name,h)*drawScale;
          const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
          const rootX=gx*span,rootY=gy*span;
          const screensFacility=sightSites.some(a=>{
            if(Math.abs(a.gridX-rootX)>span*.92||Math.abs(a.gridY-rootY)>span*.92)return false;
            const behind=p.y-a.y;
            return Math.abs(a.x-p.x)<width*.37&&behind>h*.12&&behind<h*drawScale*.90;
          });
          // Do not open a canopy whose root itself is on a water footprint.
          if(screensFacility&&fieldUseGroundIsDry(c,rootX,rootY)){
            visualScale=Math.max(drawScale*.60,drawScale*(1-.40*campSight));
            performance.mark('g02-camp-sightline');
          }
        }
        if(worksiteAnchors.length&&(name==='pine'||name==='oak'||name==='cedar')){
          const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
          const rootX=gx*span,rootY=gy*span;
          const fitted=localCanopyHeight(p,h*visualScale,fieldArtworkWidth(name,h)*visualScale,rootX,rootY);
          if(fitted<h*visualScale&&fieldUseGroundIsDry(c,rootX,rootY)){
            visualScale=fitted/h;
            openingsThisPaint++;
          }
        }
        put(name,p,fieldArtworkWidth(name,h)*visualScale,h*visualScale,undefined,false,undefined,undefined,undefined,variation);
      };
      // Cohesive observed-forest canopy groups. No extra ecology or
      // navigational obstacles exist in Core because of these decorations.
      const canopy=floraCacheFlag?cachedFieldCanopy(seed,c.x,c.y,forest,biome):fieldForestDisplayClusters(seed,c.x,c.y,forest,biome);
      const canopyWeight=canopyScale<1&&options.guardCanopyWater&&canopy.length
        ?fieldG02DryCanopyWeight(c.x,c.y,terrainLookup):1;
      const treeScale=1-(1-canopyScale)*canopyWeight;
      for(const tree of canopy) {
        addScenery(tree.name,tree.u,tree.v,fieldTreeVisualHeight(tree.name,adultHeight,tree.sizeFactor),treeScale);
      }
      if(rock>.2) {
        const count=Math.min(4,Math.floor(rock*3)+1);
        for(let i=0;i<count;i++) {
          const u=.16+rand(c.x,c.y,220+i*3)*.68;
          const v=.14+rand(c.x,c.y,221+i*3)*.7;
          const size=adultHeight*(.38+rock*.30);
          // A rock-rich flat plain cannot pretend to be a sheer mountain.
          // Inspect the real surface around this visual rock placement.
          const slopeSamples=[
            sample(c.x,c.y,Math.max(0,u-.1),Math.max(0,v-.1)),
            sample(c.x,c.y,Math.min(1,u+.1),Math.max(0,v-.1)),
            sample(c.x,c.y,Math.max(0,u-.1),Math.min(1,v+.1)),
            sample(c.x,c.y,Math.min(1,u+.1),Math.min(1,v+.1)),
          ];
          const steep=i===0&&fieldObservedRockFace(slopeSamples,rock);
          addScenery(steep?'cliff':'rock',u,v,
            steep?size*3.8:size);
        }
      }
      const bushes=Math.min(4,Math.floor(shrub*4));
      for(let i=0;i<bushes;i++) {
        // Shrubs nestle near observed canopy clusters rather than forming
        // unrelated evenly spaced visual wallpaper.
        const anchor=canopy.length?canopy[i%canopy.length]:null;
        const u=anchor?Math.max(.08,Math.min(.92,anchor.u+(rand(c.x,c.y,350+i*2)-.5)*.31))
          :.13+rand(c.x,c.y,350+i*2)*.74;
        const v=anchor?Math.max(.08,Math.min(.92,anchor.v+(rand(c.x,c.y,351+i*2)-.5)*.32))
          :.13+rand(c.x,c.y,351+i*2)*.74;
        addScenery('bush',u,v,adultHeight*(.45+shrub*.22));
      }
      // Flowers are non-interactable art for actual grass habitat only.
      if(grass>.36 && forest<.67) {
        const count=Math.min(3,Math.floor(grass*3));
        const centerU=.23+rand(c.x,c.y,490)*.54;
        const centerV=.23+rand(c.x,c.y,491)*.54;
        for(let i=0;i<count;i++) {
          const u=Math.max(.08,Math.min(.92,centerU+(rand(c.x,c.y,492+i*2)-.5)*.24));
          const v=Math.max(.08,Math.min(.92,centerV+(rand(c.x,c.y,493+i*2)-.5)*.24));
          addScenery('flowers',u,v,adultHeight*.21);
        }
      }
    }
    if(memoPainter)fieldDecorationMemo.set(memoPainter,{terrain,key:decorationKey,items:items.slice()});
  }
  if(observedTrees)for(const trees of observedTrees.values())for(const tree of trees){
    if(shownTree&&!shownTree(tree))continue;
    const h=sampleGrid(tree.gx,tree.gy);
    if(h===null)continue;
    const p=projection.gridPoint(tree.gx,tree.gy,h);
    const ix=Math.floor(tree.gx/WORLD_GRID_CONTRACT.gridCellsPerChunk),iy=Math.floor(tree.gy/WORLD_GRID_CONTRACT.gridCellsPerChunk);
    const ecology=options.treeCanopySpacing?terrainLookup(ix,iy):undefined;
    const kind=fieldVisualUnit(seed,ix,iy,Math.floor(tree.gx*57+tree.gy*31));
    // Illustration variant only. Core Wood records no individual tree species.
    const name:FieldSpriteName=ecology&&kind<.33?'cedar':ecology&&kind>.67&&String(ecology.biome).includes('Temperate')?'oak':'pine';
    let height=tree.phase==='stump'?adultHeight*.42:tree.phase==='regrowing'
      ?fieldTreeVisualHeight(name,adultHeight,.49)*(.21+.29*Math.sqrt(Math.max(0,Math.min(365,tree.ageDays))/365))
      :fieldTreeVisualHeight(name,adultHeight,.49);
    if(options.treeCanopySpacing&&tree.phase==='standing'&&tree.nearest!==undefined){
      // Preserve the underlying tree count, roots and lifecycle. In dense
      // patches, stop painting giant crowns several times across the same gap.
      const spacingPixels=tile*tree.nearest/WORLD_GRID_CONTRACT.gridCellsPerChunk;
      const allowedWidth=Math.max(adultHeight*.54,spacingPixels*1.55);
      const cap=allowedWidth/fieldArtworkWidth(name,1);
      height=Math.min(height,options.treeCanopyGroups?Math.max(height*.66,cap):cap);
    }
    if(worksiteAnchors.length&&tree.phase==='standing'){
      const fitted=localCanopyHeight(p,height,fieldArtworkWidth(name,height),tree.gx,tree.gy);
      if(fitted<height){height=fitted;openingsThisPaint++;}
    }
    const item=put(name,p,tree.phase==='stump'?adultHeight*.52:fieldArtworkWidth(name,height),height);
    if(item)item.observedTree=tree;
  }
  if(openingsThisPaint>0){
    // One bounded sample instead of retaining a User Timing entry per tree.
    const mark='g02-tree-worksite-opening';
    performance.clearMarks(mark);
    performance.mark(mark,{detail:openingsThisPaint});
  }
  if(observedTrees&&(options.observedTreeNode||options.observedTreeAudit)){
    // Explicit validation only; park a single mark to bound retained data.
    performance.clearMarks('g02-observed-tree-slots');
    const visibleTrees=new Map(items.flatMap(i=>i.observedTree?[[i.observedTree.id,[i.x,i.y] as const] as const]:[]));
    performance.mark('g02-observed-tree-slots',{detail:[...observedTrees.values()].flat()
      .map(t=>({...t,screen:visibleTrees.get(t.id)??null}))});
  }
  for(const trace of visibleHumanTraces(terrain)){
    if(trace.kind!=='Facility' || !Number.isFinite(trace.gridX+trace.gridY))continue;
    const elevation=sampleGrid(trace.gridX,trace.gridY);
    if(elevation===null)continue;
    const p=projection.gridPoint(trace.gridX,trace.gridY,elevation);
    const facilityArt=fieldFacilityArt(trace);
    const name=facilityArt.sprite;
    const height=adultHeight*(facilityArt.groundMark ? .48 : facilityHeight[name]??1);
    const size=facilityArt.groundMark ? adultHeight*1.15 : fieldArtworkWidth(name,height);
    const marker:FieldMarker={kind:'trace',id:trace.id,x:p.x,y:p.y,radius:Math.max(17,size*.36)};
    const item=put(name,p,size,height,marker,trace.id===options.selectedHumanTraceId);
    if(item && facilityArt.groundMark) item.construction={state:facilityArt.groundMark,trace};
    if(item&&trace.facilityKind==='FirePit'&&confirmedFire.some(f=>f.kind==='FirePit'
      &&f.gridX===trace.gridX&&f.gridY===trace.gridY&&f.lit===false))unlitFireIds.add(trace.id);
  }
  for(const settlement of options.civilization.available
    ? options.civilization.settlements??[]:[]){
    if(!settlement.active||!Number.isFinite(settlement.gridX+settlement.gridY))continue;
    const elevation=sampleGrid(settlement.gridX,settlement.gridY);
    if(elevation===null)continue;
    const p=projection.gridPoint(settlement.gridX,settlement.gridY,elevation);
    // A settlement is an administrative site, not an additional physical hut.
    const height=adultHeight*1.16,size=fieldArtworkWidth('flag',height),marker:FieldMarker={
      kind:'settlement',id:settlement.id,x:p.x,y:p.y,radius:Math.max(18,size*.65)};
    put('flag',p,size,height,marker,settlement.id===options.selectedSettlementId);
  }
  // The resident's drawn footpoint and click selection both use the same
  // continuity position, not a decorative/random offset or future target.
  const livingResidents=new Map(options.residents.filter(resident=>resident.alive!==false)
    .map(resident=>[resident.id,resident]));
  for(const resident of options.residents) {
    const pos=continuity.positionFor(resident);
    if(!pos)continue;
    const elevation=sampleGrid(pos.x,pos.y);
    if(elevation===null)continue;
    const p=projection.gridPoint(pos.x,pos.y,elevation);
    const size=(adultHeight/1.35)
      *fieldLifeStageScale(resident);
    const marker:FieldMarker={kind:'resident',id:resident.id,
      x:p.x,y:p.y-6,bodyHeight:size*1.27,radius:15+size*.22};
    const selected=resident.id===options.selectedResidentId;
    const label=selected?formatResidentName(resident.name):undefined;
    const targetId=resident.presentation?.targetResidentId;
    const target=targetId&&targetId!==resident.id?livingResidents.get(targetId):undefined;
    const frame=motion?.frame(resident,pos.x,pos.y,nowMs,target?continuity.positionFor(target)??undefined:undefined);
    put(resident.sex==='Female'?'citizen_f':'citizen_m',p,size,size*1.27,marker,
      selected,label,
      resident,frame);
  }
  const animals=terrain.wildlife?.available?terrain.wildlife.animals:[];
  wildlifeMotion?.retain(animals);
  const seenAnimals=new Set<string>();
  for(const animal of animals){
    if(!animal.id || seenAnimals.has(animal.id)
      || !Number.isFinite(animal.gridX+animal.gridY))continue;
    seenAnimals.add(animal.id);
    const fish=animal.species==='FreshwaterFish';
    const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
    const water=byChunk.get(Math.floor(animal.gridX/span)+':'+Math.floor(animal.gridY/span))?.waterKind;
    if(fish && water!=='River' && water!=='Lake')continue;
    const frame=wildlifeMotion?.frame(animal,nowMs);
    const x=frame?.gridX??animal.gridX,y=frame?.gridY??animal.gridY;
    const elevation=sampleGrid(x,y);
    if(elevation===null)continue;
    const p=projection.gridPoint(x,y,elevation);
    const name=animal.species==='Deer'?'deer':animal.species==='Hare'?'hare':null;
    if(frame && art.drawWildlife){
      const size=adultHeight*fieldWildlifeSize(animal);
      if(!Number.isFinite(size))continue;
      const item=put(name,p,size,size,{kind:'animal',id:animal.id,x:p.x,y:p.y,
        radius:Math.max(8,size*.32),bodyHeight:size*.65});
      if(item)item.wildlife={animal,frame};
    }else if(name){
      const height=adultHeight*(name==='deer'?.92:.22);
      const width=fieldArtworkWidth(name,height);
      put(name,p,width,height,{kind:'animal',id:animal.id,x:p.x,y:p.y,radius:Math.max(10,width*.44)});
    }
  }
  const people=items.filter(item=>item.name==='citizen_f'||item.name==='citizen_m')
    .map(item=>({x:item.x,y:item.y,selected:Boolean(item.selected)}));
  // Preserve projected depth order; only translucent foreground vegetation
  // and buildings that would actually mask a real resident are softened.
  // The highlighted resident has a final screen-space outline on top.
  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);
  for(const item of items) {
    if(item.wildlife){
      const {animal,frame}=item.wildlife;
      if(animal.species!=='FreshwaterFish'){
        ctx.fillStyle='rgba(15, 31, 25, .19)';
        ctx.beginPath();ctx.ellipse(item.x,item.y,item.w*.24,Math.max(1,item.w*.07),0,0,Math.PI*2);ctx.fill();
      }
      const painted=art.drawWildlife?.(ctx,animal,frame,item.x,item.y,item.w);
      if(painted && item.name)result.sprites[item.name]++;
      continue;
    }
    if(!item.name)continue;
    const left=item.x-item.w*.5,top=item.y-item.h;
    const previousAlpha=ctx.globalAlpha;
    const opacity=fieldSpriteVisualOcclusion(item,people);
    if(opacity<1)ctx.globalAlpha=opacity;
    if(item.construction){
      paintFieldFacilityGroundMark(ctx,item.x,item.y,item.w,item.construction.state,item.construction.trace);
    }else if(options.facilityContact===true&&item.marker?.kind==='trace'
      &&(item.name==='sleeping'||item.name==='workbench')){
      // Only the graphic's contact shadow is changed: the observed facility
      // and the terrain/sorting/selection coordinates stay in their old places.
      const w=item.w,x=item.x,y=item.y;
      ctx.fillStyle='rgba(27, 32, 21, .12)';
      ctx.beginPath();ctx.ellipse(x,y-w*.018,w*.37,Math.max(.8,w*.042),0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='rgba(21, 26, 17, .24)';
      ctx.beginPath();
      if(item.name==='sleeping'){
        ctx.ellipse(x,y-w*.043,w*.26,Math.max(.55,w*.028),0,0,Math.PI*2);
      }else{
        ctx.ellipse(x-w*.20,y-w*.037,w*.11,Math.max(.55,w*.026),0,0,Math.PI*2);
        ctx.moveTo(x+w*.31,y-w*.037);
        ctx.ellipse(x+w*.20,y-w*.037,w*.11,Math.max(.55,w*.026),0,0,Math.PI*2);
      }
      ctx.fill();
    }else if(item.name!=='flowers'&&item.name!=='flag'){
      // Ground-contact ellipse anchors illustrated sprites to Core ground.
      // Its footprint is only a visual shadow, never a Core occupancy cell.
      if(!sceneryContact?.draw(ctx,item.name,item.x,item.y,item.w,item.variation)
        &&!(cachedPlantContact&&paintCachedPlantContact(ctx,item.name,item.x,item.y,item.w))){
        ctx.fillStyle='rgba(15, 31, 25, .20)';
        ctx.beginPath();ctx.ellipse(item.x+item.w*.07,item.y+item.w*.025,
          item.w*(item.resident?.22:.32),Math.max(2,item.w*.075),
          0,0,Math.PI*2);ctx.fill();
      }
    }
    if(item.selected) {
      ctx.strokeStyle='#f6e9b1';ctx.lineWidth=2.4;ctx.beginPath();
      ctx.ellipse(item.x,item.y,item.w*.54,item.w*.18,0,0,Math.PI*2);ctx.stroke();
    }
    const vectorResident=Boolean(item.resident&&item.frame
      &&typeof ctx.save==='function' &&typeof ctx.translate==='function'
      &&typeof ctx.scale==='function');
    if(vectorResident) drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);
    let drawn=vectorResident||Boolean(item.construction);
    if(!drawn&&item.observedTree?.phase==='stump'){
      const w=item.w,h=item.h,x=item.x,y=item.y;
      ctx.fillStyle='#604636';ctx.beginPath();
      ctx.moveTo(x-w*.42,y-h*.08);ctx.lineTo(x-w*.32,y-h*.52);
      ctx.lineTo(x+w*.30,y-h*.54);ctx.lineTo(x+w*.42,y-h*.08);
      ctx.closePath();ctx.fill();
      ctx.fillStyle='#b28b67';ctx.beginPath();ctx.ellipse(x,y-h*.52,w*.32,h*.18,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#86634d';ctx.lineWidth=Math.max(.8,w*.035);ctx.beginPath();
      ctx.ellipse(x,y-h*.52,w*.20,h*.10,0,0,Math.PI*2);ctx.stroke();
      drawn=true;
    }
    if(!drawn&&item.name==='fire'&&item.marker?.kind==='trace'&&unlitFireIds.has(item.marker.id)){
      // Bare stones and ash, not the stock illustrated flame, for a known
      // extinguished fire pit. The observed structure and its selection stay.
      const w=item.w,x=item.x,y=item.y-w*.075;
      ctx.fillStyle='rgba(64, 55, 42, .72)';ctx.beginPath();
      ctx.ellipse(x,y,w*.34,w*.14,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#716c5d';ctx.beginPath();
      for(let i=0;i<7;i++){
        const t=i*Math.PI*2/7,xx=x+Math.cos(t)*w*.28,yy=y+Math.sin(t)*w*.105;
        ctx.moveTo(xx+w*.058,yy);
        ctx.ellipse(xx,yy,w*.058,w*.034,t,0,Math.PI*2);
      }
      ctx.fill();
      performance.mark('g02-observed-unlit-fire');
      drawn=true;
    }
    const varyPlant=item.variation!==undefined
      &&['pine','cedar','oak','bush'].includes(item.name)
      &&typeof ctx.save==='function'&&typeof ctx.restore==='function'
      &&typeof ctx.translate==='function'&&typeof ctx.scale==='function';
    if(!drawn){
      if(varyPlant){
        ctx.save();
        const u=item.variation!;
        // Only geometric mirroring happens per frame; palette variants are
        // pre-rasterized once at SVG load by the local FieldSpriteAtlas.
        if(u>.51){ctx.translate(item.x*2,0);ctx.scale(-1,1);}
      }
      drawn=art.draw(ctx,item.name,left,top,item.w,item.h,item.variation);
      if(varyPlant)ctx.restore();
    }
    result.sprites[item.name]++;
    if(!drawn){
      // Temporary startup placeholder only while an original SVG loads.
      ctx.fillStyle=item.name.startsWith('citizen')?'#ebd3a4':'#426b4d';
      ctx.beginPath();ctx.ellipse(item.x,item.y-item.h*.52,
        item.w*.29,item.h*.38,0,0,Math.PI*2);ctx.fill();
    }
    if(previousAlpha!==undefined)ctx.globalAlpha=previousAlpha;
  }
  // Weather/light is drawn over the world, not over the UI controls.
  paintFieldAtmosphere(ctx,width,height,{
    environment:options.environment,worldMinute:options.worldMinute,
    observedLights:confirmedFire.filter(f=>f.lit&&Number.isFinite(f.burnMinutesRemaining)&&f.burnMinutesRemaining>0)
      .flatMap(f=>{
        const h=sampleGrid(f.gridX,f.gridY);
        if(h===null)return [];
        const p=projection.gridPoint(f.gridX,f.gridY,h);
        return [{x:p.x,y:p.y,radius:Math.max(18,Math.min(95,tile*.25)),heat:f.heatLevel}];
      }),
  },nowMs);
  for(const item of items){
    if(!item.selected||!item.marker)continue;
    // Draw after scenery to keep the selected Core target readable even
    // when the real foliage would otherwise hide the observation marker.
    ctx.strokeStyle='#fff2af';ctx.lineWidth=2.8;ctx.beginPath();
    ctx.ellipse(item.x,item.y,Math.max(11,item.w*.52),
      Math.max(5,item.w*.18),0,0,Math.PI*2);ctx.stroke();
    if(item.label){
      ctx.font='bold 12px sans-serif';ctx.textAlign='center';
      ctx.fillStyle='#ffffff';ctx.strokeStyle='rgba(24,39,31,.88)';ctx.lineWidth=3;
      ctx.strokeText(item.label,item.x,item.y-item.h-7);
      ctx.fillText(item.label,item.x,item.y-item.h-7);
    }
  }
  return result;
}

function fieldTreeVisualHeight(name: 'cedar' | 'pine' | 'oak', adultHeight: number, size: number): number {
  return adultHeight * (name === 'cedar' ? 4.6 : name === 'pine' ? 3.6 : 3.2) * size / .48;
}

const realFieldCanopy=new Map<string,ReturnType<typeof fieldForestDisplayClusters>>();
function cachedFieldCanopy(seed:string,x:number,y:number,coverage:number,biome:string){
  const key=JSON.stringify([seed,x,y,coverage,biome]);
  const previous=realFieldCanopy.get(key);
  if(previous!==undefined)return previous;
  const result=fieldForestDisplayClusters(seed,x,y,coverage,biome);
  if(realFieldCanopy.size>=2048){
    const first=realFieldCanopy.keys().next().value;
    if(first!==undefined)realFieldCanopy.delete(first);
  }
  realFieldCanopy.set(key,result);return result;
}

/** Field/region mapping share the exact same authoritative WorldSession. */
export class FieldObserverRenderer {
  private readonly ctx:CanvasRenderingContext2D;
  private readonly groundPresentation?:CanvasRenderingContext2D;
  private readonly cachedPlantContact=new URLSearchParams(globalThis.location?.search??'').get('g02plantcontact')==='cached';
  private readonly atlas:FieldSpriteAtlas;
  private readonly search=globalThis.location?.search??'';
  private readonly preview=fieldG02Flags(this.search);
  private readonly facilityContact=this.preview.enabled&&new URLSearchParams(this.search).get('g02facilityground')==='contact'||(this.preview.enabled&&new URLSearchParams(this.search).get('g02facilityground')==='worn');
  private readonly observedTreeSlots=this.preview.enabled&&new URLSearchParams(this.search).get('g02observedtrees')==='1';
  private readonly observedTreeNode=new URLSearchParams(this.search).get('g02treenode');
  private readonly treeCampClearance=this.preview.enabled&&new URLSearchParams(this.search).get('g02treecanopy')==='worksite';
  private readonly treeCanopyGroups=this.treeCampClearance||new URLSearchParams(this.search).get('g02treecanopy')==='groups';
  private readonly treeCanopySpacing=this.treeCanopyGroups||new URLSearchParams(this.search).get('g02treecanopy')==='spacing';
  private readonly observedTreeAudit=new URLSearchParams(this.search).get('g02treeaudit')==='1';
  private readonly observedFireLight=this.preview.enabled&&new URLSearchParams(this.search).get('g02nightfires')==='1';
  private readonly campSightline=this.preview.enabled&&new URLSearchParams(this.search).get('g02campsight')==='1';
  private readonly facilityGround=this.preview.enabled&&new URLSearchParams(this.search).get('g02facilityground')==='worn';
  private readonly motion=new FieldResidentMotion(this.preview.enabled
    &&new URLSearchParams(this.search).get('g04walk')==='bridge');
  private readonly sceneryContact=fieldSceneryContactEnabled(this.preview.enabled,this.search)
    ?new FieldSceneryContact():undefined;
  private readonly terrainPainter=new FieldTerrainCompositor(
    new URLSearchParams(this.search).get('terrain')!=='legacy',
    this.preview.enabled,this.preview.cacheChunks,this.preview.worker,this.preview.bitmap,this.preview.quietMs,this.preview.cacheFlora,
    fieldG02MotionFlags(this.search).cacheDecor,fieldG02EdgeUnderlay(this.search),fieldRadialGroundEnabled(this.search),this.preview.stablePendingFaces,this.preview.shiftPendingRaster,this.preview.dryEdgePrecision);
  private readonly wildlifeMotion=new FieldWildlifeMotion();
  private lastWildlifeMinute:number|undefined;
  private motionTime=0;
  private lastDrawTime=0;
  private last:{view:FieldView;terrain:TerrainWindow;markers:FieldMarker[]}|null=null;
  constructor(private readonly canvas:HTMLCanvasElement,
    private readonly continuity:ResidentContinuity,onAssetsReady:()=>void){
    const ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('현장 관찰 Canvas 2D를 사용할 수 없습니다.');
    this.ctx=ctx;this.atlas=new FieldSpriteAtlas(onAssetsReady,
      new URLSearchParams(this.search).get('residentWalk')!=='legacy',fieldFacilityFallbackEnabled(this.search));
    this.atlas.warm();
    this.terrainPainter.warm(onAssetsReady);
    this.terrainPainter.previewOnReady(()=>{this.terrainPainter.requestPreviewRefresh();onAssetsReady();});
    // Validation only. Browser composition can retain exact ground pixels
    // without a full-buffer Canvas drawImage on each observer frame.
    if(this.preview.enabled&&this.terrainPainter.useV4Terrain&&new URLSearchParams(this.search).get('g02groundlayer')==='split'){
      const ground=canvas.ownerDocument.createElement('canvas');
      const groundCtx=ground.getContext('2d');
      if(groundCtx&&canvas.parentNode){
        ground.setAttribute('aria-hidden','true');
        ground.dataset.fieldGroundLayer='split';
        ground.style.cssText='position:absolute;inset:0;z-index:0;display:block;width:100%;height:100%;pointer-events:none';
        canvas.before(ground);this.groundPresentation=groundCtx;
      }
    }
  }
  draw(options:FieldWorldDrawOptions):void {
    const started=performance.now();
    let view:FieldView={
      width:this.canvas.width,height:this.canvas.height,zoom:options.zoom,
      centerChunkX:options.centerX,centerChunkY:options.centerY,
      panX:options.panX,panZ:options.panZ,
    };
    if(options.residentCloseup){
      const person=options.residents.find(r=>r.id===options.selectedResidentId);
      const pos=person&&this.continuity.positionFor(person);
      if(pos){
        const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
        const units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
        view.zoom=3.6;
        view.panX=(pos.x/span-view.centerChunkX-.5)*units;
        view.panZ=(pos.y/span-view.centerChunkY-.5)*units;
      }
    }
    if(this.preview.cacheChunks&&!options.residentCloseup)view=fieldG02DisplayView(view);
    this.motion.prune(options.residents);
    const minute=options.worldMinute;
    if(minute!==undefined && this.lastWildlifeMinute!==undefined
      && (minute<this.lastWildlifeMinute || minute-this.lastWildlifeMinute>30)) this.wildlifeMotion.reset();
    this.lastWildlifeMinute=minute;
    if(!options.paused)this.motionTime+=Math.min(500,started-this.lastDrawTime);
    this.lastDrawTime=started;
    const stats=paintFieldWorld(this.ctx,view,{...options,fitDistantCanopies:this.preview.fitDistantCanopies,guardCanopyWater:this.preview.guardCanopyWater,facilityContact:this.facilityContact,facilityGround:this.facilityGround,campSightline:this.campSightline,observedFireLight:this.observedFireLight,observedTreeSlots:this.observedTreeSlots,observedTreeNode:this.observedTreeNode,observedTreeAudit:this.observedTreeAudit,treeCanopySpacing:this.treeCanopySpacing,treeCanopyGroups:this.treeCanopyGroups,treeCampClearance:this.treeCampClearance,pixelRatio:this.canvas.width/(this.canvas.clientWidth||this.canvas.width)},this.continuity,this.atlas,
      this.motion,this.motionTime,this.terrainPainter,this.wildlifeMotion,
      options.residentCloseup?undefined:this.sceneryContact,this.groundPresentation,this.preview.enabled&&this.cachedPlantContact);
    this.last=options.terrain?.available
      ?{view,terrain:options.terrain,markers:stats.markers}:null;
    runtimeDiagnostics.recordRender(performance.now()-started);
  }
  private clientPoint(clientX:number,clientY:number){
    const rect=this.canvas.getBoundingClientRect();
    if(rect.width<=0||rect.height<=0)return null;
    return{x:(clientX-rect.left)*this.canvas.width/rect.width,
      y:(clientY-rect.top)*this.canvas.height/rect.height};
  }
  zoomPanFromDisplayedGround(clientX:number,clientY:number,terrain:TerrainWindow|null|undefined,
    centerX:number,centerY:number,previousZoom:number,nextZoom:number,panX:number,panZ:number){
    const last=this.last,p=this.clientPoint(clientX,clientY),view=last?.view;
    if(!this.preview.enabled||!this.terrainPainter.hasProjectedMesh||!p||!view||
      last?.terrain!==terrain||view.centerChunkX!==centerX||view.centerChunkY!==centerY||
      view.width!==this.canvas.width||view.height!==this.canvas.height||
      Math.abs(view.zoom-previousZoom)>1e-9)return null;
    // A followed resident can leave a different last camera even at the same zoom.
    const expected=this.preview.cacheChunks?fieldG02DisplayView({...view,panX,panZ}):{...view,panX,panZ};
    if(Math.abs((view.panX??0)-(expected.panX??0))>1e-9||Math.abs((view.panZ??0)-(expected.panZ??0))>1e-9)return null;
    return fieldZoomPanDelta(view,p.x,p.y,nextZoom,panX,panZ);
  }
  groundPointAtClient(clientX:number,clientY:number):{x:number;z:number}|null{
    if(!this.last)return null;
    const p=this.clientPoint(clientX,clientY);
    if(!p)return null;
    const {view,terrain}=this.last;
    if(this.terrainPainter.hasProjectedMesh){
      const point=this.terrainPainter.pick(p.x,p.y);
      const units=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
      return point?{x:(point.x-view.centerChunkX)*units,z:(point.y-view.centerChunkY)*units}:null;
    }
    const projection=createFieldProjection(view);
    const sample=createTerrainElevationSampler(terrain);
    const cells=new Set(terrain.chunks.map(c=>c.x+':'+c.y));
    let at=projection.inverse(p.x,p.y,.5);
    const size=WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    for(let i=0;i<4;i++){
      const gx=at.x/size+view.centerChunkX+.5;
      const gy=at.z/size+view.centerChunkY+.5;
      const cx=Math.floor(gx),cy=Math.floor(gy);
      if(!cells.has(cx+':'+cy))break;
      at=projection.inverse(p.x,p.y,sample(cx,cy,gx-cx,gy-cy));
    }
    return at;
  }
  private pick(kind:FieldMarkerKind,clientX:number,clientY:number):string|null{
    const p=this.clientPoint(clientX,clientY);
    if(!p||!this.last)return null;
    const candidates=this.last.markers.filter(m=>m.kind===kind
      &&Math.hypot(m.x-p.x,Math.max(0,p.y-m.y,m.y-(m.bodyHeight??0)-p.y))<=m.radius);
    candidates.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y));
    return candidates[0]?.id??null;
  }
  pickResident(x:number,y:number){return this.pick('resident',x,y);}
  pickHumanTrace(x:number,y:number){return this.pick('trace',x,y);}
  pickSettlement(x:number,y:number){return this.pick('settlement',x,y);}
  resetMotion():void {this.motion.reset();}
  resetWildlife(){this.wildlifeMotion.reset();this.lastWildlifeMinute=undefined;}
  dispose(){this.motion.reset();this.resetWildlife();this.terrainPainter.clear();
    this.groundPresentation?.canvas.remove();this.atlas.dispose();this.last=null;}
}
