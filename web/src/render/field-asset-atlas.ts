import {fieldFacilityFallbackRect} from './field-facility-fallback';
import type { WildlifeAnimalObservation, WildlifeSpecies } from '../runtime/core-types';
import { FIELD_WILDLIFE_ATLAS, FIELD_WILDLIFE_CLIPS, FIELD_WILDLIFE_FISH_CLIPS, type FieldWildlifeFrame } from './field-wildlife-motion';
import type { LifeVisualStage } from './resident-life-presentation';
import {fieldRigActions,fieldRigActionClips,type FieldRigActionPose} from './field-rig-actions';

export const FIELD_SPRITES = [
  'pine','cedar','oak','bush','cliff','rock','flowers',
  'citizen_f','citizen_m','deer','hare','hut','fire',
  'workbench','store','sleeping','furnace','farm','site','flag',
] as const;
export type FieldSpriteName = typeof FIELD_SPRITES[number];
// Pixel bounds of the painted subject in each padded WebP.
const artworkBounds:Record<FieldSpriteName,readonly [number,number,number,number]>={
  bush:[138,176,204,191],
  cedar:[152,290,176,283],
  citizen_f:[127,119,185,333],
  citizen_m:[140,104,160,347],
  cliff:[132,291,255,251],
  deer:[151,86,218,312],
  farm:[120,154,259,205],
  fire:[138,199,204,179],
  flag:[158,128,130,255],
  flowers:[135,167,210,199],
  furnace:[120,211,230,200],
  hare:[158,173,136,189],
  hut:[105,231,282,225],
  oak:[104,283,270,266],
  pine:[112,315,254,258],
  rock:[140,160,239,200],
  site:[93,182,283,208],
  sleeping:[130,173,225,162],
  store:[119,208,261,219],
  workbench:[128,180,245,200],
};
export function fieldArtworkWidth(name:FieldSpriteName,height:number):number {
  const [, , width, sourceHeight]=artworkBounds[name];
  return height*width/sourceHeight;
}
export function fieldGatherClipSlot(material?: string): number | undefined {
  if (material === 'PlantFood') return 0;
  if (material === 'Stone' || material === 'Flint'
    || material === 'CopperOre' || material === 'TinOre' || material === 'IronOre') return 1;
  return undefined; // Fiber and other unclassified materials retain the ground gather.
}
export const fieldSleepSideRows=[1,1,2,2,5,5,6,6] as const;

const wildlifeSheetName: Record<WildlifeSpecies, string> = {
  Deer: 'deer', Hare: 'hare', Wolf: 'wolf', Tiger: 'tiger', FreshwaterFish: 'freshwater-fish',
};

export interface FieldSpritePainter {
  readonly rigResidentsEnabled?: boolean;
  drawWildlife?(ctx: CanvasRenderingContext2D, animal: WildlifeAnimalObservation,
    frame: FieldWildlifeFrame, x: number, y: number, size: number): boolean;
  drawRigResident?(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean, facing:string, pose:'walk'|'idle'|'gather'|'sleep'|FieldRigActionPose, phase:number,
    width:number,height:number,sleepStage?:LifeVisualStage,gatherMaterial?:string):boolean;
  drawResidentFrame?(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean,
    frame:number, width:number, height:number):boolean;
  /** Coordinates specify an image rectangle, not Core/object positions. */
  draw(ctx: CanvasRenderingContext2D, name: FieldSpriteName,
    x: number, y: number, width: number, height: number,
    variation?: number, terrainLight?: number): boolean;
}

/** Small original field artwork; one Image instance per reusable sprite, not per tree. */
export class FieldSpriteAtlas implements FieldSpritePainter {
  private readonly images = new Map<FieldSpriteName, HTMLImageElement>();
  // A tiny bounded set of pre-rasterized plant hue variants. No per-frame
  // Canvas filter compositing in mobile software-rendered observers.
  private readonly plantVariants = new Map<string, HTMLCanvasElement>();
  private readonly terrainPlantLight = new Map<string,{source:CanvasImageSource;tile:HTMLCanvasElement;bytes:number}>();
  private terrainPlantLightBytes=0;
  private readonly motionSheets = new Map<string, HTMLImageElement>();
  private readonly wildlifeSheets = new Map<string, HTMLImageElement>();
  private readonly rigSheets=new Map<string,HTMLImageElement>();
  private started = false;
  private disposed = false;

  constructor(private readonly onReady: () => void,readonly rigResidentsEnabled=false,
    private readonly fitFacilityFallback=false) {}

  warm(): void {
    if (this.started || this.disposed || typeof Image === 'undefined'
      || typeof document === 'undefined') return;
    this.started = true;
    if (this.rigResidentsEnabled) {
      this.loadRigSheet('female');
      this.loadRigSheet('male');
    }
    for (const key of this.rigResidentsEnabled ? [] : ['f-base','m-base','f-wrap','m-wrap']) {
      const sheet=new Image();
      sheet.onload=()=>{ if(!this.disposed)this.onReady(); };
      sheet.src=new URL('field/motion-'+key+'.webp',document.baseURI).toString();
      this.motionSheets.set(key,sheet);
    }
    for (const name of FIELD_SPRITES) {
      const image = new Image();
      this.images.set(name, image);
      image.onload = () => {
        if (this.disposed) return;
        if (name==='pine'||name==='cedar'||name==='oak'||name==='bush') {
          this.preparePlantVariants(name,image);
        }
        this.onReady();
      };
      image.onerror = () => {
        if (this.disposed) return;
        image.onerror = null;
        image.src = new URL('field/' + name + '.svg', document.baseURI).toString();
      };
      // Vite base './' also works on GitHub Pages /lifelens-ue/ and locally.
      image.src = new URL('field/' + name + '.webp', document.baseURI).toString();
    }
  }

  private preparePlantVariants(name:FieldSpriteName,image:HTMLImageElement):void {
    if(typeof document==='undefined'||image.naturalWidth<=0||image.naturalHeight<=0)return;
    for(let index=0;index<3;index++){
      try {
        const tile=document.createElement('canvas');
        tile.width=image.naturalWidth;tile.height=image.naturalHeight;
        const painter=tile.getContext('2d');
        if(!painter)continue;
        const hue=(index-1)*11;
        painter.filter=`hue-rotate(${hue}deg) saturate(${1+(index-1)*.09}) brightness(${1+(index-1)*.04})`;
        painter.drawImage(image,0,0);
        this.plantVariants.set(name+':'+index,tile);
      } catch {
        // Keep the original same-origin SVG if Canvas2D filtering is unavailable.
      }
    }
  }

  private readonly variedRockShapes=typeof location!=='undefined'
    &&new URLSearchParams(location.search).get('terrain')==='adaptive-g02'
    &&new URLSearchParams(location.search).get('g02rockform')==='1';
  private readonly rockForms=new Map<number,HTMLCanvasElement>();
  private rockForm(image:HTMLImageElement,index:number){
    const known=this.rockForms.get(index);if(known)return known;
    const [sx,sy,sw,sh]=artworkBounds.rock,src=document.createElement('canvas');
    src.width=sw;src.height=sh;
    const painter=src.getContext('2d');if(!painter)return null;
    // Horizontal section shapes are explicit rather than color rotations.
    // Narrow crown, offset wedge, flat shelf, low rounded split rock.
    // [fraction of body height, width, centre shift in source-width units]
    const forms=[
      [[0,.57,.00],[.25,.76,-.04],[.52,.78,-.08],[.74,.92,-.03],[1,1,0]],
      [[0,.43,.27],[.24,.72,.17],[.55,.93,.08],[.78,1,.02],[1,1,0]],
      [[0,.85,-.19],[.23,1,-.12],[.45,.91,-.18],[.76,.96,-.04],[1,1,0]],
      [[0,.57,.06],[.23,.86,.11],[.5,1,.05],[.75,.96,0],[1,1,0]],
    ];
    const cut=forms[index],crest=[.03,.10,.29,.40][index],bend=[1.05,1.02,.91,.82][index];
    for(let y=0;y<sh;y++){
      const v=y/(sh-1);
      if(v<crest)continue;
      const t=Math.min(1,Math.max(0,((v-crest)/(1-crest))**bend));
      let n=1;while(n<cut.length-1&&v>cut[n][0])n++;
      const a=cut[n-1],b=cut[n],w=(v-a[0])/(b[0]-a[0]);
      const size=(a[1]+(b[1]-a[1])*w)*sw,shift=(a[2]+(b[2]-a[2])*w)*sw;
      const lift=Math.min(sh-1,Math.floor(t*(sh-1)));
      // Alternate the taper direction without turning the painted stone
      // upside down. Keep the same base row and no padding outside the tile.
      painter.drawImage(image,sx,sy+lift,sw,1,(sw-size)*.5+shift,y,size,1);
    }
    this.rockForms.set(index,src);
    return src;
  }

  private lightPlant(name:FieldSpriteName,index:number,band:number,image:HTMLImageElement,source:CanvasImageSource){
    const bright=band === -2 ? 0.78 : band === -1 ? 0.89 : band === 1 ? 1.08 : band === 2 ? 1.16 : 1;
    if(bright===1||typeof document==='undefined'||!['pine','cedar','oak','bush'].includes(name))return;
    const key=name+':'+index+':'+band,old=this.terrainPlantLight.get(key);
    if(old){
      this.terrainPlantLight.delete(key);
      if(old.source===source){this.terrainPlantLight.set(key,old);return old.tile;}
      this.terrainPlantLightBytes-=old.bytes;
    }
    const bytes=image.naturalWidth*image.naturalHeight*4,limit=4*1024*1024;
    if(bytes>limit)return;
    const tile=document.createElement('canvas');tile.width=image.naturalWidth;tile.height=image.naturalHeight;
    const g=tile.getContext('2d');if(!g||!('filter' in g))return;
    g.filter='brightness('+bright+')';
    g.drawImage(source,0,0);
    while(this.terrainPlantLight.size>=24||this.terrainPlantLightBytes+bytes>limit){
      const first=this.terrainPlantLight.keys().next().value;if(first===undefined)break;
      this.terrainPlantLightBytes-=this.terrainPlantLight.get(first)!.bytes;this.terrainPlantLight.delete(first);
    }
    this.terrainPlantLight.set(key,{source,tile,bytes});this.terrainPlantLightBytes+=bytes;
    return tile;
  }

  draw(ctx: CanvasRenderingContext2D, name: FieldSpriteName,
    x: number, y: number, width: number, height: number,
    variation?: number, terrainLight=0): boolean {
    this.warm();
    const image = this.images.get(name);
    if (!image || !image.complete || image.naturalWidth <= 0) return false;
    if(name==='rock'&&typeof document!=='undefined'
      &&this.variedRockShapes&&variation!==undefined){
      const index=Math.min(3,Math.max(0,Math.floor(variation*4)));
      const tile=this.rockForm(image,index);
      if(tile){
        ctx.drawImage(tile,x,y,width,height);
        return true;
      }
    }
    const index=variation===undefined?-1:Math.min(2,Math.max(0,Math.floor(variation*3)));
    const variant=index<0?undefined:this.plantVariants.get(name+':'+index);
    const direct=variant??image;
    const source=terrainLight?this.lightPlant(name,index,terrainLight,image,direct)??direct:direct;
    if(image.src.endsWith('.webp')){
      const [sx,sy,sw,sh]=artworkBounds[name];
      ctx.drawImage(source,sx,sy,sw,sh,x,y,width,height);
    }else{
      const fit=this.fitFacilityFallback&&image.src.endsWith('.svg')
        ?fieldFacilityFallbackRect(name,image.naturalWidth,image.naturalHeight,x,y,width,height):null;
      if(fit)ctx.drawImage(source,...fit);
      else ctx.drawImage(source,x,y,width,height);
    }
    return true;
  }

  private loadRigSheet(key: string): HTMLImageElement {
    const existing = this.rigSheets.get(key);
    if (existing) return existing;
    const sheet = new Image();
    this.rigSheets.set(key, sheet);
    sheet.onload = () => { if (!this.disposed) this.onReady(); };
    const filename=key.startsWith('sleep-rig-')
      ? `field/${key}.webp`
      : key.endsWith('-actions')
      ? `field/action-rig-adult-${key.slice(0,-8)}.webp`
      : key.endsWith('-gather')
      ? `field/gather-rig-adult-${key.slice(0,-7)}.webp`
      : `field/walk-rig-adult-${key}.png`;
    sheet.src = new URL(filename, document.baseURI).toString();
    return sheet;
  }

  drawRigResident(ctx:CanvasRenderingContext2D,female:boolean,wrapped:boolean,facing:string,pose:'walk'|'idle'|'gather'|'sleep'|FieldRigActionPose,phase:number,width:number,height:number,sleepStage:LifeVisualStage='Adult',gatherMaterial?:string):boolean {
    if (!this.rigResidentsEnabled || !this.started || this.disposed) return false;
    const row=['S','SW','W','NW','N','NE','E','SE'].indexOf(facing);
    if(row<0||!Number.isFinite(phase))return false;
    const key=female?'female':'male';
    const garment=wrapped?key+'-wrap':key;
    if(pose==='sleep'){
      const sheet=this.loadRigSheet('sleep-rig-'+sleepStage.toLowerCase()+'-'+garment);
      if(!sheet.complete||sheet.naturalWidth!==96||sheet.naturalHeight!==896)return false;
      // Sleep has no active facing. Use the nearest readable side view so
      // a foreshortened head-on pose cannot read as a standing resident.
      const restingRow=fieldSleepSideRows[row];
      ctx.drawImage(sheet,0,restingRow*112,96,112,-width*.5,-height*(female?95.4:95)/112,width,height);
      return true;
    }
    const gatherSlot=pose==='gather' ? fieldGatherClipSlot(gatherMaterial) : undefined;
    if(gatherSlot!==undefined){
      const sheet=this.loadRigSheet(garment+'-gather');
      if(!sheet.complete||sheet.naturalWidth!==768||sheet.naturalHeight!==896)return false;
      const col=gatherSlot*4+Math.min(3,Math.max(0,Math.floor(phase*4)));
      ctx.drawImage(sheet,col*96,row*112,96,112,-width*.5,-height*(female?95.4:95)/112,width,height);
      return true;
    }
    if(pose!=='walk'&&pose!=='idle'&&pose!=='gather'){
      const index=fieldRigActionClips.indexOf(fieldRigActions[pose]);
      const sheet=this.loadRigSheet(garment+'-actions');
      if(!sheet.complete||sheet.naturalWidth!==96*4*fieldRigActionClips.length||sheet.naturalHeight!==896)return false;
      const col=index*4+Math.min(3,Math.max(0,Math.floor(phase*4)));
      ctx.drawImage(sheet,col*96,row*112,96,112,-width*.5,-height*(female?95.4:95)/112,width,height);
      return true;
    }
    const sheet=this.loadRigSheet(garment);
    if(!sheet.complete||sheet.naturalWidth!==1248||sheet.naturalHeight!==896)return false;
    const col=pose==='idle'?8:pose==='gather'
      ?9+Math.min(3,Math.max(0,Math.floor(phase*4)))
      :Math.min(7,Math.max(0,Math.floor(phase*8)));
    ctx.drawImage(sheet,col*96,row*112,96,112,-width*.5,-height*(female?95.4:95)/112,width,height);
    return true;
  }

  drawWildlife(ctx: CanvasRenderingContext2D, animal: WildlifeAnimalObservation,
    frame: FieldWildlifeFrame, x: number, y: number, size: number): boolean {
    if (this.disposed || typeof Image === 'undefined' || typeof document === 'undefined') return false;
    const key = animal.species === 'Deer' && animal.sex === 'Male' ? 'deer-antlers' : wildlifeSheetName[animal.species];
    const clips: readonly string[] = animal.species === 'FreshwaterFish'
      ? FIELD_WILDLIFE_FISH_CLIPS : FIELD_WILDLIFE_CLIPS;
    const { cell: defaultCell, deerCell, directions, frames, anchor, fishAnchor } = FIELD_WILDLIFE_ATLAS;
    const cell = animal.species === 'Deer' ? deerCell : defaultCell;
    const clip = clips.indexOf(frame.clip);
    if (clip < 0) return false;
    let sheet = this.wildlifeSheets.get(key);
    if (!sheet) {
      sheet = new Image();
      sheet.onload = () => { if (!this.disposed) this.onReady(); };
      this.wildlifeSheets.set(key, sheet);
      const url = new URL(`field/wildlife-${key}.webp`, document.baseURI);
      // The old 80px sheet may still be in a returning visitor's HTTP cache.
      if (animal.species === 'Deer') url.searchParams.set('cell', String(cell));
      sheet.src = url.toString();
    }
    if (!sheet.complete || sheet.naturalWidth !== cell * directions
      || sheet.naturalHeight !== cell * frames * clips.length) return false;
    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));
    ctx.drawImage(sheet, frame.direction * cell, row * cell, cell, cell,
      x - size / 2, y - size * (animal.species === 'FreshwaterFish' ? fishAnchor : anchor), size, size);
    return true;
  }

  drawResidentFrame(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean,
    frame:number, width:number, height:number):boolean {
    const sheet=this.motionSheets.get((female?'f':'m')+(wrapped?'-wrap':'-base'));
    if(!sheet?.complete || !sheet.naturalWidth)return false;
    const cell=sheet.naturalWidth/4;
    // The sole baseline is at row 186 of each 192-pixel animation cell.
    ctx.drawImage(sheet,(frame%4)*cell,Math.floor(frame/4)*cell,cell,cell,
      -width/2,-height*186/192,width,height);
    return true;
  }

  dispose(): void {
    for (const sheet of this.wildlifeSheets.values()) sheet.onload = null;
    this.wildlifeSheets.clear();
    for(const sheet of this.rigSheets.values())sheet.onload=null;
    this.rigSheets.clear();
    for(const sheet of this.motionSheets.values())sheet.onload=null;
    this.motionSheets.clear();
    this.disposed = true;
    for (const image of this.images.values()) { image.onload = null; image.onerror = null; }
    this.images.clear();
    this.plantVariants.clear();this.terrainPlantLight.clear();this.terrainPlantLightBytes=0;
  }
}
