import {fieldBuilding,fieldImprovement,type LoadedBuilding} from './field-architecture';
import { fieldStaticTerrain } from './field-static-terrain';
import {fieldSceneryMayReach} from './field-scenery-visibility';
import { formatResidentName } from '../localization/korean';
import type { DynamicEnvironment, Resident, TerrainChunk, TerrainWindow, WildlifeAnimalObservation, WorldObjectsPayload } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { ResidentContinuity } from '../runtime/resident-continuity';
import { runtimeDiagnostics } from '../runtime/runtime-diagnostics';
import { visibleHumanTraces } from '../state/human-traces';
import { createTerrainElevationSampler } from './terrain-geometry';
import { shade } from './terrain-presentation';
import { observedRiverLinks } from './isometric-natural-presentation';
import type { IsometricWorldDrawOptions } from './isometric-canvas-world-renderer';
import { createFieldProjection, fieldZoomPanDelta, type FieldView } from './field-projection';
import { fieldArtworkWidth, FieldSpriteAtlas, type FieldSpriteName, type FieldSpritePainter } from './field-asset-atlas';
import { fieldCoreClearances, fieldDecorativePositionClear, fieldFacilityArt, type FacilityTrace, type FieldFacilityGroundMark,
  fieldCanopyCoversResident, fieldStackedCanopyOpacity, fieldSpriteVisualOcclusion, fieldVisualUnit } from './field-scene-clarity';
import { drawFieldResident, FieldResidentMotion, type FieldResidentFrame } from './field-resident-presentation';
import { FieldWildlifeMotion, fieldWildlifeSize, type FieldWildlifeFrame } from './field-wildlife-motion';
import { fieldLifeStageScale } from './field-resident-actions';
import { fieldLightAndWeather, paintFieldAtmosphere } from './field-weather-presentation';
import { paintFieldTreeState } from './field-tree-state';
import { fieldConnectedFloorColor, fieldForestDisplayClusters,
  fieldObservedRockFace,fieldVisualSpriteTile,
  fieldContinuousGroundNoise,fieldGroundDetailMarks } from './field-natural-art';
import { paintObservedFieldRiver } from './field-river-presentation';
import { FieldTerrainCompositor, fieldInlandWaterClearance, paintFieldShore, sampleFieldMeshElevation } from './field-terrain-compositor';
import { fieldFirePitCharcoalUnits, paintFieldCampGround, paintFieldFacilityGroundMark,
  paintFieldFirePitCharcoal, fieldFurnaceMetalStock, paintFieldFurnaceMetal,
  type FieldCampAnchor, type FieldFinishedMetal } from './field-settlement-illustration';

export type FieldWorldDrawOptions = IsometricWorldDrawOptions & {
  environment?: DynamicEnvironment | null;
  worldObjects?:WorldObjectsPayload;
  worldMinute?: number;
  residentCloseup?:boolean;
  pixelRatio?:number;
  paused?:boolean;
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
  workbench:0,store:0,sleeping:0,furnace:0,'furnace-off':0,farm:0,site:0,flag:0,
});
const clamp01 = (n: unknown) => Number.isFinite(Number(n)) ? Math.max(0,Math.min(1,Number(n))) : 0;

/** Strictly read-only art for the same Core window used by the regional map. */
const facilityHeight:Partial<Record<FieldSpriteName,number>>={
  hut:1.85,store:1.5,site:1.65,workbench:.74,sleeping:.78,
  fire:.43,furnace:.92,farm:.90,
};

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
): FieldPaintResult {
  const {width,height} = view;
  ctx.clearRect(0,0,width,height);
  ctx.fillStyle = '#89a885';
  ctx.fillRect(0,0,width,height);
  const result: FieldPaintResult = {chunks:0,sprites:blankCounts(),markers:[],tile:0};
  const terrain = options.terrain;
  if (!terrain?.available || !terrain.chunks.length) {
    terrainPainter?.invalidateProjectedLayer();
    ctx.fillStyle='#e7eed5';ctx.textAlign='center';ctx.font='15px sans-serif';
    ctx.fillText('현장 관찰 정보를 불러오는 중…',width*.5,height*.5);
    return result;
  }
  const {tile}=createFieldProjection(view);
  // Illustration assets should not balloon with a close observer camera.
  // Ground/picking always use the unmodified authoritative projection tile.
  const spriteTile=fieldVisualSpriteTile(tile,width,height);
  // Screen height of a standing adult, shared by fauna, scenery and facilities.
  const ratio=options.pixelRatio??1;
  const adultHeight=options.residentCloseup
    ? Math.min(width*.33,146*ratio)
    : Math.min(86*ratio,spriteTile*.31);
  result.tile=tile;
  const livingResidents=new Map(options.residents.filter(resident=>resident.alive!==false)
    .map(resident=>[resident.id,resident]));
  const animals=terrain.wildlife?.available?terrain.wildlife.animals:[];
  const sampleMotion=(resident:typeof options.residents[number])=>{
    const pos=continuity.positionFor(resident);
    if(!pos||!motion)return;
    const size=adultHeight/1.35*fieldLifeStageScale(resident);
    const targetId=resident.presentation?.targetResidentId;
    const target=targetId&&targetId!==resident.id?livingResidents.get(targetId):undefined;
    const frame=motion?.frame(resident,pos.x,pos.y,nowMs,target?continuity.positionFor(target)??undefined:undefined,animals,options.worldObjects,options.civilization,options.worldMinute,target,tile/WORLD_GRID_CONTRACT.gridCellsPerChunk/size);
    return frame;
  };
  // Selection, depth, shadow and close camera follow the same displayed point.
  // Action and contact gates above only see unmodified Core observations.
  const focus=options.residentCloseup?livingResidents.get(options.selectedResidentId??''):undefined;
  const focusFrame=focus&&sampleMotion(focus);
  if(focusFrame?.ground){
    const {gridCellsPerChunk:span,worldUnitsPerChunk:units}=WORLD_GRID_CONTRACT;
    view.panX=(focusFrame.ground.x/span-view.centerChunkX-.5)*units;
    view.panZ=(focusFrame.ground.y/span-view.centerChunkY-.5)*units;
  }
  const projection=createFieldProjection(view);
  const {coreSample,chunks,byChunk,byId}=fieldStaticTerrain(terrain);
  const mesh=terrainPainter?.useV4Terrain===true;
  const sample=mesh
    ?(x:number,y:number,u:number,v:number)=>sampleFieldMeshElevation(coreSample,x,y,u,v)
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
  const drawGround=(ctx:CanvasRenderingContext2D,margin=0)=>{
    const project=margin===0?screen:(x:number,y:number,h:number)=>{
      const p=screen(x,y,h);
      return {x:p.x+margin,y:p.y+margin};
    };
    const dryChunks:TerrainChunk[]=[];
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
      if(!visible(center.x,center.y,tile*1.7+margin))continue;
      // Field projection has no horizontal displacement from elevation.
      if(mesh&&Math.abs(center.x-width*.5)>width*.5+tile*.5+1+margin)continue;
      count++;
      const water=chunk.waterKind==='Ocean';
      const neighbors={
        west:byChunk.get((chunk.x-1)+':'+chunk.y),
        east:byChunk.get((chunk.x+1)+':'+chunk.y),
        north:byChunk.get(chunk.x+':'+(chunk.y-1)),
        south:byChunk.get(chunk.x+':'+(chunk.y+1)),
      };
      const textured=terrainPainter?.paint(ctx,seed,chunk,
        (x,y)=>byChunk.get(x+':'+y),project,coreSample,terrain.chunks)===true;
      if(textured&&mesh&&!water)dryChunks.push(chunk);
      if(!textured)for(let iy=0;iy<16;iy+=step)for(let ix=0;ix<16;ix+=step) {
        const u=ix/16,v=iy/16,d=step/16;
        const a=sample(chunk.x,chunk.y,u,v),b=sample(chunk.x,chunk.y,u+d,v);
        const c=sample(chunk.x,chunk.y,u+d,v+d),e=sample(chunk.x,chunk.y,u,v+d);
        const q0=project(chunk.x+u-.5,chunk.y+v-.5,a);
        const q1=project(chunk.x+u+d-.5,chunk.y+v-.5,b);
        const q2=project(chunk.x+u+d-.5,chunk.y+v+d-.5,c);
        const q3=project(chunk.x+u-.5,chunk.y+v+d-.5,e);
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
          const p=project(chunk.x+mark.u-.5,chunk.y+mark.v-.5,elevation+.001);
          if(!visible(p.x-margin,p.y-margin,9+margin))continue;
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
    if(mesh)terrainPainter?.paintUnderstory(ctx,seed,dryChunks,project,sample,tile);
    return count;
  };
  result.chunks=terrainPainter?terrainPainter.paintProjectedLayer(ctx,view,terrain,drawGround,projection.project(0,0,.5)):drawGround(ctx);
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
  // A physical, active Core pit can leave a quiet ground treatment.
  // It is not a selectable marker and says nothing about current use.
  if(options.worldObjects?.available===true){
    const sites=options.worldObjects.sanitationSites??[];
    const radius=tile*.58/WORLD_GRID_CONTRACT.worldUnitsPerChunk;
    // Partly worked soil is only a surface scuff, never an active pit or a
    // pick target. Keep it beneath vegetation and completed facility marks.
    if(radius>=6){
      let visibleScuffs=0;
      for(const site of sites){
        if(site.active!==true||site.kind!=='DesignatedArea'
          ||typeof site.improvementWork!=='number'||!Number.isFinite(site.improvementWork)
          ||site.improvementWork<=0||!Number.isFinite(site.gridX)||!Number.isFinite(site.gridY))continue;
        const h=sampleGrid(site.gridX,site.gridY);
        if(h===null)continue;
        const p=projection.gridPoint(site.gridX,site.gridY,h);
        if(!visible(p.x,p.y,radius*.5))continue;
        if(visibleScuffs>=64)break;
        visibleScuffs++;
        ctx.save();
        ctx.fillStyle='rgba(131,103,67,.33)';
        ctx.beginPath();
        ctx.moveTo(p.x-radius*.46,p.y+radius*.03);
        ctx.lineTo(p.x-radius*.15,p.y-radius*.12);
        ctx.lineTo(p.x+radius*.34,p.y-radius*.14);
        ctx.lineTo(p.x+radius*.09,p.y-radius*.02);
        ctx.lineTo(p.x-radius*.26,p.y+radius*.11);
        ctx.closePath();ctx.fill();
        ctx.fillStyle='rgba(164,129,85,.26)';
        ctx.beginPath();
        ctx.moveTo(p.x-radius*.28,p.y+radius*.16);
        ctx.lineTo(p.x+radius*.05,p.y+radius*.04);
        ctx.lineTo(p.x+radius*.44,p.y+radius*.05);
        ctx.lineTo(p.x+radius*.15,p.y+radius*.16);
        ctx.lineTo(p.x-radius*.14,p.y+radius*.22);
        ctx.closePath();ctx.fill();
        ctx.restore();
      }
    }
    let visiblePits=0;
    for(const site of sites){
      if(site.active!==true||site.kind!=='DugPit'
        ||!Number.isFinite(site.gridX)||!Number.isFinite(site.gridY))continue;
      const h=sampleGrid(site.gridX,site.gridY);
      if(h===null)continue;
      const p=projection.gridPoint(site.gridX,site.gridY,h);
      if(!visible(p.x,p.y,radius))continue;
      // Match the classic site's 128 visible-instance budget, after culling.
      if(visiblePits>=128)break;
      visiblePits++;
      ctx.save();
      ctx.fillStyle='rgba(111,87,60,.24)';
      ctx.strokeStyle='rgba(86,65,45,.58)';
      ctx.lineWidth=Math.max(1,radius*.12);
      ctx.beginPath();ctx.ellipse(p.x,p.y,radius,radius*.77,0,0,Math.PI*2);
      ctx.fill();ctx.stroke();
      ctx.restore();
    }
  }
  const campAnchors:FieldCampAnchor[]=visibleHumanTraces(terrain)
    .filter(t=>t.kind==='Facility'&&Number.isFinite(t.gridX+t.gridY))
    .flatMap(t=>{
      const h=sampleGrid(t.gridX,t.gridY);
      if(h===null)return [];
      const p=projection.gridPoint(t.gridX,t.gridY,h);
      return [{id:t.id,x:p.x,y:p.y,kind:t.kind==='Facility'?t.facilityKind??'Unknown':'Unknown'}];
    });
  paintFieldCampGround(ctx,campAnchors,tile);
  type DrawItem={depth:number;name:FieldSpriteName|null;x:number;y:number;w:number;h:number;
    marker?:FieldMarker;selected?:boolean;label?:string;
    building?:LoadedBuilding;
    improvement?:LoadedBuilding;
    wildlife?:{animal:WildlifeAnimalObservation;frame:FieldWildlifeFrame;springOwner?:TerrainChunk;streamOwner?:TerrainChunk};
    resident?:Resident;frame?:FieldResidentFrame;variation?:number;firePitCharcoal?:true;furnaceOutput?:FieldFinishedMetal;construction?:{state:FieldFacilityGroundMark;trace:FacilityTrace}};
  const items:DrawItem[]=[];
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
  const clearance=fieldCoreClearances(terrain,options.residents,
    options.civilization,continuity);
  // Forest decoration follows Core canopy coverage but leaves actual working
  // sites readable. The underlying ecology remains untouched.
  // The tallest cedar is 4.6 × (.57/.48) adult heights. 6× also
  // covers the artwork width and the existing per-sprite visibility margin.
  const sceneryRadius=adultHeight*6;
  for(const c of chunks) {
    if(c.waterKind==='Ocean'||c.waterKind==='Lake')continue;
    if(!fieldSceneryMayReach(c.x,c.y,c.elevationSamples,width,height,sceneryRadius,screen))continue;
    const forest=clamp01(c.forestCoverage01),rock=clamp01(c.rockCoverage01);
    const shrub=clamp01(c.shrubCoverage01),grass=clamp01(c.grassCoverage01);
    const biome=String(c.biome??'');
    const addScenery=(name:FieldSpriteName,u:number,v:number,h:number)=>{
      const gx=c.x+u,gy=c.y+v;
      const radius=(name==='cliff'?.15:name==='rock'?.075:name==='flowers'?.025
        :name==='bush'?.055:.105);
      if(!fieldDecorativePositionClear(gx,gy,clearance,radius))return;
      if(fieldInlandWaterClearance(c,u,v)>=0)return;
      const p=screen(c.x+u-.5,c.y+v-.5,sample(c.x,c.y,u,v));
      // Stable world-position variation only: camera movement never
      // changes species, hue or silhouette for a decorative plant.
      const variation=fieldVisualUnit(seed,c.x,c.y,
        20000+Math.floor(u*1024)+Math.floor(v*1024)*1031);
      put(name,p,fieldArtworkWidth(name,h),h,undefined,false,undefined,undefined,undefined,variation);
    };
    // Cohesive observed-forest canopy groups. No extra ecology or
    // navigational obstacles exist in Core because of these decorations.
    const canopy=fieldForestDisplayClusters(seed,c.x,c.y,forest,biome);
    for(const tree of canopy) {
      const matureHeight=tree.name==='cedar'?4.6:tree.name==='pine'?3.6:3.2;
      // Low growth at the near bank keeps the open wetland visible.
      const bankScale=c.waterKind==='Wetland'&&tree.v>.42
        &&fieldInlandWaterClearance(c,tree.u,tree.v)>-8 ? .40 : 1;
      addScenery(tree.name,tree.u,tree.v,bankScale*adultHeight*matureHeight*tree.sizeFactor/.48*(.74+.18*forest));
    }
    if(rock>.2) {
      const count=Math.min(4,Math.floor(rock*3)+1);
      for(let i=0;i<count;i++) {
        const u=.16+rand(c.x,c.y,220+i*3)*.68;
        const v=.14+rand(c.x,c.y,221+i*3)*.7;
        const size=adultHeight*(.38+rock*.30);
        // A rock-rich flat plain cannot pretend to be a sheer mountain.
        // Inspect the real surface around this visual rock placement.
        const steep=i===0&&fieldObservedRockFace([
          sample(c.x,c.y,Math.max(0,u-.1),Math.max(0,v-.1)),
          sample(c.x,c.y,Math.min(1,u+.1),Math.max(0,v-.1)),
          sample(c.x,c.y,Math.max(0,u-.1),Math.min(1,v+.1)),
          sample(c.x,c.y,Math.min(1,u+.1),Math.min(1,v+.1)),
        ],rock);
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
  for(const trace of visibleHumanTraces(terrain)){
    if(trace.kind!=='Facility' || !Number.isFinite(trace.gridX+trace.gridY))continue;
    const elevation=sampleGrid(trace.gridX,trace.gridY);
    if(elevation===null)continue;
    const p=projection.gridPoint(trace.gridX,trace.gridY,elevation);
    const facilityArt=fieldFacilityArt(trace);
    const name=facilityArt.sprite;
    const hasWideGroundMark=facilityArt.groundMark && facilityArt.groundMark!=='UnlitFirePit';
    const spriteHeight=adultHeight*(facilityHeight[name==='furnace-off'?'furnace':name]??1);
    const fallbackHeight=hasWideGroundMark ? adultHeight*.48 : spriteHeight;
    const fallbackSize=hasWideGroundMark ? adultHeight*1.15 : fieldArtworkWidth(name,fallbackHeight);
    const pickWidth=facilityArt.preserveSpritePickWidth ? fieldArtworkWidth(name,spriteHeight) : fallbackSize;
    const frame=mesh&&(facilityArt.groundMark!=='Ruined'||trace.facilityKind==='Shelter')?fieldBuilding(facilityArt,options.civilization.available
      ?options.civilization.era?.currentEra?.id:undefined,trace.buildingGrade):undefined;
    const building=frame&&visible(p.x,p.y,adultHeight*3)?art.building?.(frame):undefined;
    const height=building?adultHeight*building.height:fallbackHeight;
    const size=building?height*building.rect[2]/building.rect[3]:fallbackSize;
    const marker:FieldMarker={kind:'trace',id:trace.id,x:p.x,y:p.y,radius:Math.max(17*ratio,pickWidth*.36)};
    const item=put(name,p,size,height,marker,trace.id===options.selectedHumanTraceId);
    if(mesh&&item&&!facilityArt.groundMark&&['hut','store','workbench','furnace','furnace-off'].includes(name)){
      terrainPainter?.paintYard(ctx,p.x,p.y,size,name==='furnace'||name==='furnace-off');
    }
    if(item && building){
      item.building=building;
      const stage=fieldImprovement(trace.improvementStep??0);
      // The grade-zero bed's paid Fiber reinforcement is not a timber beam on stone piers.
      const fiberBed=trace.facilityKind==='SleepingPlace' && trace.buildingGrade===0
        && trace.improvementStep===2 && trace.nextComponentMaterial==='Fiber' && trace.nextComponentUnits===1;
      if(stage && trace.state==='Operational' && trace.active && !fiberBed)
        item.improvement=art.building?.(stage);
    }
    else if(item && facilityArt.groundMark) item.construction={state:facilityArt.groundMark,trace};
    if(item && (trace.facilityKind==='FirePit' || trace.facilityKind==='Furnace')
      && options.civilization.available===true){
      const id=trace.id.startsWith('facility:')?trace.id.slice(9):'';
      const facility=id?options.civilization.facilities?.find(f=>f.id===id):undefined;
      if(trace.facilityKind==='FirePit'){
        const units=fieldFirePitCharcoalUnits(trace,facility);
        if(units!==null&&units>0)item.firePitCharcoal=true;
      }else{
        const stock=fieldFurnaceMetalStock(trace,facility);
        if(stock && stock.units>0)item.furnaceOutput=stock.material;
      }
    }
  }
  for(const settlement of options.civilization.available
    ? options.civilization.settlements??[]:[]){
    if(!settlement.active||!Number.isFinite(settlement.gridX+settlement.gridY))continue;
    const elevation=sampleGrid(settlement.gridX,settlement.gridY);
    if(elevation===null)continue;
    const p=projection.gridPoint(settlement.gridX,settlement.gridY,elevation);
    // A settlement is an administrative site, not an additional physical hut.
    const height=adultHeight*1.16,size=fieldArtworkWidth('flag',height),marker:FieldMarker={
      kind:'settlement',id:settlement.id,x:p.x,y:p.y,radius:Math.max(18*ratio,size*.65)};
    put('flag',p,size,height,marker,settlement.id===options.selectedSettlementId);
  }
  for(const resident of options.residents) {
    const frame=resident.id===focus?.id?focusFrame:sampleMotion(resident);
    const pos=frame?.ground??continuity.positionFor(resident);
    if(!pos)continue;
    const elevation=sampleGrid(pos.x,pos.y);
    if(elevation===null)continue;
    const p=projection.gridPoint(pos.x,pos.y,elevation);
    const size=(adultHeight/1.35)
      *fieldLifeStageScale(resident);
    const marker:FieldMarker={kind:'resident',id:resident.id,
      x:p.x,y:p.y-6*ratio,bodyHeight:size*1.27,radius:15*ratio+size*.22};
    const selected=resident.id===options.selectedResidentId;
    const label=selected?formatResidentName(resident.name):undefined;
    put(resident.sex==='Female'?'citizen_f':'citizen_m',p,size,size*1.27,marker,
      selected,label,
      resident,frame);
  }
  const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
  const wetAt=(x:number,y:number,springOwner?:TerrainChunk,knownChunk?:TerrainChunk)=>{
    const cx=Math.floor(x/span),cy=Math.floor(y/span);
    const chunk=knownChunk??byChunk.get(cx+':'+cy);
    if(!chunk||(springOwner?chunk!==springOwner:!(chunk.waterKind==='River'||chunk.waterKind==='Lake'
      ||chunk.waterKind==='Stream'||chunk.waterKind==='Wetland')))return false;
    return fieldInlandWaterClearance(chunk,x/span-cx,y/span-cy)>=-1e-9;
  };
  // Only the Core's explicit negative contact excludes a fish from the
  // presentation path. Missing legacy observations keep the original masks.
  // Remove its visual track too, so a later valid contact starts at its
  // actual observed endpoint without bridging the unobservable interval.
  const visualAnimals=animals.filter(animal=>animal.species!=='FreshwaterFish'||animal.freshwaterContact!==false);
  wildlifeMotion?.retain(visualAnimals);
  const seenAnimals=new Set<string>();
  for(const animal of visualAnimals){
    if(!animal.id || seenAnimals.has(animal.id)
      || !Number.isFinite(animal.gridX+animal.gridY))continue;
    seenAnimals.add(animal.id);
    const fish=animal.species==='FreshwaterFish';
    // Only the active projected path can safely reveal Spring fish. Keep the
    // existing legacy/no-mask behavior and never use another chunk's mask.
    let springOwner:TerrainChunk|undefined;
    if(fish){
      const cx=Math.floor(animal.gridX/span),cy=Math.floor(animal.gridY/span);
      const owner=byChunk.get(cx+':'+cy);
      if(owner?.waterKind==='Spring'&&terrainPainter?.hasSpringFishMask(cx,cy))springOwner=owner;
      // An animation sample may not cross the bank: use the actual endpoint.
      if(!owner||!wetAt(animal.gridX,animal.gridY,springOwner,owner))continue;
    }
    const frame=wildlifeMotion?.frame(animal,nowMs,options.paused===true);
    const targetX=frame?.gridX??animal.gridX,targetY=frame?.gridY??animal.gridY;
    const wetFrame=!fish||wetAt(targetX,targetY,springOwner);
    const x=wetFrame?targetX:animal.gridX,y=wetFrame?targetY:animal.gridY;
    const elevation=sampleGrid(x,y);
    if(elevation===null)continue;
    const p=projection.gridPoint(x,y,elevation);
    const name=animal.species==='Deer'?'deer':animal.species==='Hare'?'hare':null;
    if(frame && art.drawWildlife){
      const ordinarySize=adultHeight*fieldWildlifeSize(animal);
      const neighbor=fish?projection.gridPoint(x+1,y,elevation):null;
      const size=neighbor?Math.min(ordinarySize,1.6*Math.hypot(neighbor.x-p.x,neighbor.y-p.y)):ordinarySize;
      if(!Number.isFinite(size))continue;
      const item=put(name,p,size,size,{kind:'animal',id:animal.id,x:p.x,y:p.y,
        radius:Math.max(8,size*.32),bodyHeight:size*.65});
      if(item){
        const owner=fish&&!springOwner?byChunk.get(Math.floor(x/span)+':'+Math.floor(y/span)):undefined;
        item.wildlife={animal,frame,springOwner,streamOwner:owner?.waterKind==='Stream'?owner:undefined};
      }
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
  // Only a close, real fish anchor can soften vegetation in front of it.
  // Do not fade residents, land animals, facilities, or distant scenery.
  const aquaticStrength=Math.min(1,Math.max(0,(view.zoom-1.30)/.35));
  const aquaticAnchors=aquaticStrength>0
    ? items.filter(it=>it.wildlife?.animal.species==='FreshwaterFish') : [];
  const buildings=items.filter(it=>it.building);
  const plantOpacity=(item:DrawItem)=>{
    if(!(item.name==='pine'||item.name==='cedar'
      ||item.name==='oak'||item.name==='bush'))return 1;
    for(const target of buildings){
      if(item.depth<=target.depth||Math.abs(item.x-target.x)>item.w*.40+target.w*.28)continue;
      if(target.y-target.h*.22<item.y-item.h)continue;
      return 1-(target.selected ? .86 : .67)*aquaticStrength;
    }
    for(const target of aquaticAnchors){
      if(item.depth<=target.depth || Math.abs(item.x-target.x)>item.w*.46+target.w*.22)continue;
      if(target.y-target.h*.36>item.y+2 || target.y+target.h*.28<item.y-item.h)continue;
      return 1-.68*aquaticStrength;
    }
    return 1;
  };
  const selectedBody=options.selectedResidentId
    ? items.find(item=>item.selected&&item.resident) : undefined;
  const selectedCanopy=selectedBody
    ? items.filter(item=>fieldCanopyCoversResident(item,selectedBody)) : [];
  const canopyLayers=selectedCanopy.length;
  const canopyOpacity=fieldStackedCanopyOpacity(canopyLayers);
  const layeredCanopy=canopyLayers>=2 ? new Set(selectedCanopy) : undefined;
  // Render shadows together on the ground so a foreground tree can
  // never stamp its shadow across a resident or roof already drawn.
  const light=fieldLightAndWeather(options);
  const sun=light.direction;
  const strength=light.daylight*(1-.8*light.cloud);
  if(mesh)terrainPainter?.paintGlints(ctx,nowMs,strength);
  art.setFieldLight?.(sun*.61,strength*.43);
  const opacityFor=(item:DrawItem)=>Math.min(fieldSpriteVisualOcclusion(item,people),plantOpacity(item),
    layeredCanopy?.has(item)?canopyOpacity:1);
  if(typeof ctx.createRadialGradient==='function'&&typeof ctx.scale==='function'){
    for(const item of items){
      if(item.construction||item.name==='flowers'||item.name==='flag'
        ||item.wildlife?.animal.species==='FreshwaterFish')continue;
      const {x,y,w,h,name}=item;
      const living=item.resident||item.wildlife;
      const tree=name==='oak'||name==='cedar'||name==='pine';
      const alpha=living?1:opacityFor(item);
      if(!living&&name){
        art.castShadow?.(ctx,name,x,y,w,h,sun*.61,strength*alpha*.40,
          (tree||name==='bush')&&(item.variation??0)>.51,item.building);
      }
      ctx.save();
      ctx.globalAlpha*=alpha;
      const rx=w*(living ? .37 : tree ? .42 : .61),ry=w*(living ? .104 : tree ? .14 : .21);
      ctx.translate(x,y-(living?0:h*.075));
      ctx.scale(rx,ry);
      const contact=ctx.createRadialGradient(0,0,0,0,0,1);
      contact.addColorStop(0,'rgba(24,32,22,.66)');
      contact.addColorStop(.47,'rgba(27,41,28,.38)');
      contact.addColorStop(1,'rgba(31,55,37,0)');
      ctx.fillStyle=contact;ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
  }else{
    // Minimal canvas clients still need a contact cue.
    for(const item of items){
      if(item.construction||item.wildlife?.animal.species==='FreshwaterFish')continue;
      ctx.fillStyle='rgba(30,45,31,.16)';
      ctx.beginPath();ctx.ellipse(item.x,item.y,item.w*.26,item.w*.055,0,0,Math.PI*2);ctx.fill();
    }
  }
  const selectedArc=(item:DrawItem,from:number,to:number)=>{
    ctx.strokeStyle='#fff2af';ctx.lineWidth=2.8*ratio;ctx.beginPath();
    ctx.ellipse(item.x,item.y,Math.max(11*ratio,item.w*.52),Math.max(5*ratio,item.w*.18),0,from,to);ctx.stroke();
  };
  for(const item of items) {
    if(item.wildlife){
      const {animal,frame,springOwner,streamOwner}=item.wildlife;
      const draw=()=>art.drawWildlife?.(ctx,animal,frame,item.x,item.y,item.w)===true;
      const painted=springOwner && terrainPainter ? terrainPainter.paintSpringFish(ctx,springOwner.x,springOwner.y,draw)
        : streamOwner && terrainPainter ? terrainPainter.paintStreamFish(ctx,streamOwner.x,streamOwner.y,draw) : draw();
      if(painted && item.name)result.sprites[item.name]++;
      continue;
    }
    if(!item.name)continue;
    const left=item.x-item.w*.5,top=item.y-item.h;
    const previousAlpha=ctx.globalAlpha;
    const opacity=opacityFor(item);
    if(opacity<1)ctx.globalAlpha=opacity;
    if(item.construction){
      paintFieldFacilityGroundMark(ctx,item.x,item.y,item.w,item.construction.state,item.construction.trace);
    }
    if(item.selected) {
      ctx.strokeStyle='#f6e9b1';ctx.lineWidth=2.4;ctx.beginPath();
      ctx.ellipse(item.x,item.y,item.w*.54,item.w*.18,0,0,Math.PI*2);ctx.stroke();
      // The rear half lives on the ground, behind the resident's feet and the tool in hand.
      if(item.marker?.kind==='resident')selectedArc(item,Math.PI,Math.PI*2);
    }
    const vectorResident=Boolean(item.resident&&item.frame
      &&typeof ctx.save==='function' &&typeof ctx.translate==='function'
      &&typeof ctx.scale==='function');
    const paintedSleep=vectorResident&&drawFieldResident(ctx,item.resident!,item.x,item.y,
      item.w,item.h,item.frame!,art);
    if(item.marker?.kind==='resident'&&item.marker.bodyHeight!==undefined){
      // A missing body must not intercept a same-cell neighbor's upper-body tap.
      // Keep the original ground footprint; use the shorter body only after a prone rig is drawn.
      if(paintedSleep==='ground-only')item.marker.bodyHeight=0;
      else if(paintedSleep==='prone')item.marker.bodyHeight*=.42;
    }
    if(item.building){
      ctx.drawImage(item.building.image,...item.building.rect,left,top,item.w,item.h);
      if(item.improvement){
        const part=item.improvement;
        const w=item.w*.59,h=w*part.rect[3]/part.rect[2];
        ctx.drawImage(part.image,...part.rect,item.x-item.w*.06,item.y-h+item.w*.05,w,h);
      }
      // Only the two explicitly burning cells emit light. Use the same
      // pause-aware clock as the water reflections, never the wall clock.
      if(item.building.emitsLight){
        const pit=item.name==='fire';
        const x=item.x-(pit?0:item.w*.12),y=item.y-item.h*(pit ? .46 : .22);
        const radius=item.w*(pit?1.20:.87);
        const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
        glow.addColorStop(0,'rgba(255,202,80,.82)');
        glow.addColorStop(.32,'rgba(255,125,30,.48)');
        glow.addColorStop(1,'rgba(245,95,12,0)');
        ctx.save();
        ctx.globalCompositeOperation='screen';
        ctx.globalAlpha*=(.86-.66*strength)*(.88+.08*Math.sin(nowMs*.013+(pit?1:0))+.04*Math.sin(nowMs*.023));
        ctx.fillStyle=glow;
        ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
        ctx.restore();
      }
    }
    let drawn=vectorResident||Boolean(item.construction||item.building);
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
    if(item.firePitCharcoal)paintFieldFirePitCharcoal(ctx,item.x,item.y,item.w);
    if(item.furnaceOutput)paintFieldFurnaceMetal(ctx,item.x,item.y,item.w,item.furnaceOutput);
    if(previousAlpha!==undefined)ctx.globalAlpha=previousAlpha;
  }
  // Weather/light is drawn over the world, not over the UI controls.
  paintFieldAtmosphere(ctx,width,height,{
    environment:options.environment,worldMinute:options.worldMinute,
  },nowMs,ratio);
  if(view.zoom>=2.5)paintFieldTreeState(ctx,options.civilization,view,sampleGrid,
    projection.gridPoint,options.worldMinute,ratio,items);
  for(const item of items){
    if(!item.selected||!item.marker)continue;
    // Draw after scenery to keep the selected Core target readable even
    // when the real foliage would otherwise hide the observation marker.
    const ringY=Math.max(5*ratio,item.w*.18);
    // A resident remains identifiable through foliage by the front arc and name.
    // Facilities and settlement markers retain their original unobstructed full ring.
    selectedArc(item,0,item.marker.kind==='resident'?Math.PI:Math.PI*2);
    if(item.label){
      // Keep the label and outline the same CSS size on denser canvases.
      ctx.font=`bold ${12*ratio}px sans-serif`;ctx.textAlign='center';
      ctx.fillStyle='#ffffff';ctx.strokeStyle='rgba(24,39,31,.88)';ctx.lineWidth=3*ratio;
      let labelX=item.x,labelY=item.y-item.h-7*ratio;
      // Keep a visible resident's name readable after panning. Only the
      // label can move; the resident, ground ring and pick marker stay put.
      if(item.marker.kind==='resident'&&item.x>=0&&item.x<=width
        &&item.y>=0&&item.y<=height&&typeof ctx.measureText==='function'){
        const ink=ctx.measureText(item.label);
        const pad=ctx.lineWidth/2+2*ratio;
        const minX=ink.actualBoundingBoxLeft+pad,maxX=width-ink.actualBoundingBoxRight-pad;
        const minY=ink.actualBoundingBoxAscent+pad,maxY=height-ink.actualBoundingBoxDescent-pad;
        if(minX<=maxX)labelX=Math.max(minX,Math.min(maxX,labelX));
        // If the head is clipped, put the name just past the ground ring.
        if(labelY<minY&&minY<=maxY)labelY=Math.min(maxY,item.y+ringY+minY);
      }
      ctx.strokeText(item.label,labelX,labelY);
      ctx.fillText(item.label,labelX,labelY);
    }
  }
  return result;
}

/** Field/region mapping share the exact same authoritative WorldSession. */
export class FieldObserverRenderer {
  private readonly ctx:CanvasRenderingContext2D;
  private readonly atlas:FieldSpriteAtlas;
  private readonly motion=new FieldResidentMotion(true);
  private readonly terrainPainter=new FieldTerrainCompositor(
    new URLSearchParams(globalThis.location?.search).get('terrain')!=='legacy');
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
      new URLSearchParams(globalThis.location?.search).get('residentWalk')!=='legacy');
    this.atlas.warm();
    this.terrainPainter.warm(onAssetsReady);
  }
  draw(options:FieldWorldDrawOptions):void {
    const started=performance.now();
    const view:FieldView={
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
    this.motion.prune(options.residents);
    const minute=options.worldMinute;
    if(minute!==undefined && this.lastWildlifeMinute!==undefined
      && (minute<this.lastWildlifeMinute || minute-this.lastWildlifeMinute>30)) this.wildlifeMotion.reset();
    this.lastWildlifeMinute=minute;
    if(!options.paused)this.motionTime+=Math.min(500,started-this.lastDrawTime);
    this.lastDrawTime=started;
    const stats=paintFieldWorld(this.ctx,view,{...options,pixelRatio:this.canvas.width/(this.canvas.clientWidth||this.canvas.width)},this.continuity,this.atlas,
      this.motion,this.motionTime,this.terrainPainter,this.wildlifeMotion);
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
    if(!this.terrainPainter.hasProjectedMesh||!p||!view||
      last?.terrain!==terrain||view.centerChunkX!==centerX||view.centerChunkY!==centerY||
      view.width!==this.canvas.width||view.height!==this.canvas.height||
      Math.abs(view.zoom-previousZoom)>1e-9||
      Math.abs((view.panX??0)-panX)>1e-9||Math.abs((view.panZ??0)-panZ)>1e-9)return null;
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
    this.atlas.dispose();this.last=null;}
}
