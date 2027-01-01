import { figureMotion, type FigureCondition, type Point } from './field-figure-motion';
import { FigureCache, samplePhase } from './field-figure-cache';
import type {FieldBuilding,LoadedBuilding} from './field-architecture';
import type {CropVisualStage} from './field-scene-clarity';
import {paintUprightHead,uprightCrown,weaveRigCloth,type RigTones} from './field-rig-detail';
import type { WildlifeAnimalObservation, WildlifeSpecies } from '../runtime/core-types';
import { FIELD_WILDLIFE_ATLAS, FIELD_WILDLIFE_CLIPS, FIELD_WILDLIFE_FISH_CLIPS, type FieldWildlifeFrame } from './field-wildlife-motion';
import type { LifeVisualStage } from './resident-life-presentation';
import {fieldRigActions,fieldRigActionClips,type FieldRigActionPose} from './field-rig-actions';

export const FIELD_SPRITES = [
  'pine','cedar','oak','bush','cliff','rock','flowers',
  'citizen_f','citizen_m','deer','hare','hut','fire',
  'workbench','store','sleeping','furnace','furnace-off','farm','site','flag',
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
  'furnace-off':[120,211,230,200],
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


// The existing baked rig uses warm red skin, very dark hair and a more
// neutral brown cloth. Blend only confident matches, preserving the
// authored light and silhouette across headings, poses and garments.
export function shadeFieldRigPixels(pixels:Uint8ClampedArray,width:number,tones:RigTones){
  const rgb=(hex:string)=>{
    const c=Number.parseInt(hex.slice(1),16);
    return [c>>16,(c>>8)&255,c&255];
  };
  const skin=rgb(tones.skin),hair=rgb(tones.hair);
  const unit=(v:number)=>Math.max(0,Math.min(1,v));
  const stride=width*4;
  for(let i=0;i<pixels.length;i+=4){
    if(!pixels[i+3])continue;
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    const skinWeight=unit((r-1.73*g)/18)*unit((r-55)/31)*unit((g-b)/12);
    const hairWeight=unit((50-r)/19)*unit((22-g)/10)*unit((r-b-6)/9);
    const tone=hairWeight>0?hair:skin;
    const weight=hairWeight>0?hairWeight:skinWeight;
    const exposure=hairWeight>0 ? .25+r/54 : .18+r/173;
    // A narrow lit edge and opposing shade help separate limbs from
    // textured terrain without expanding the original alpha mask.
    const upperLeft=(pixels[i-stride+3]??0)+(i%stride?pixels[i-1]:0);
    const lowerRight=(pixels[i+stride+3]??0)+((i+4)%stride?pixels[i+7]:0);
    const rim=(lowerRight-upperLeft)/510;
    // A warm key on upward planes and umber at the lower contour.
    // Local contrast follows baked anatomy across every motion cell.
    const contour=Math.min(1,(1020-upperLeft-lowerRight)/255);
    let relief=0;
    if(!contour&&weight>0){
      const mean=(pixels[i-stride]+pixels[i+stride]+pixels[i-4]+pixels[i+4])*.25;
      relief=Math.max(-19,Math.min(17,(r-mean)*.62));
    }
    const light=relief+(rim>0?rim*76:rim*52)-contour*12;
    for(let c=0;c<3;c++){
      const base=pixels[i+c]*1.38;
      const local=base+(tone[c]*exposure-base)*weight;
      // Roll off highlights on pale skin instead of clipping its pigment.
      const headroom=light>0?unit((255-local)/145):unit(local/85);
      pixels[i+c]=local+light*headroom*(c===0?1.12:c===1?1:.78);
    }
  }
}

export interface FigureDetails extends FigureCondition {
  stance?:'restLow'|'huntWatch'|'readRecord';
  carry?:boolean;
  grip?: (point:Point)=>void;
}
export interface FieldSpritePainter {
  readonly rigResidentsEnabled?: boolean;
  setFieldLight?(direction:number,strength:number):void;
  building?(frame:FieldBuilding):LoadedBuilding|undefined;
  castShadow?(ctx:CanvasRenderingContext2D,name:FieldSpriteName,x:number,y:number,
    w:number,h:number,direction:number,strength:number,mirror:boolean,building?:LoadedBuilding):void;
  drawWildlife?(ctx: CanvasRenderingContext2D, animal: WildlifeAnimalObservation,
    frame: FieldWildlifeFrame, x: number, y: number, size: number): boolean;
  drawRigResident?(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean, facing:string, pose:'walk'|'idle'|'gather'|'sleep'|FieldRigActionPose, phase:number,
    width:number,height:number,sleepStage?:LifeVisualStage,gatherMaterial?:string,tones?:RigTones,detail?:FigureDetails):boolean;
  drawResidentFrame?(ctx:CanvasRenderingContext2D, female:boolean, wrapped:boolean,
    frame:number, width:number, height:number):boolean;
  /** Coordinates specify an image rectangle, not Core/object positions. */
  draw(ctx: CanvasRenderingContext2D, name: FieldSpriteName,
    x: number, y: number, width: number, height: number,
    variation?: number): boolean;
}

/** Small original field artwork; one Image instance per reusable sprite, not per tree. */
export class FieldSpriteAtlas implements FieldSpritePainter {
  private readonly images = new Map<FieldSpriteName, HTMLImageElement>();
  // A tiny bounded set of pre-rasterized plant hue variants. No per-frame
  // Canvas filter compositing in mobile software-rendered observers.
  private readonly plantVariants = new Map<string, HTMLCanvasElement>();
  // Existing habitat and physical facility SVG fallbacks need these measured transparent margins.
  // Weak keys avoid retaining failed or disposed images.
  private readonly svgFallbackBounds = new WeakMap<HTMLImageElement, readonly [number,number,number,number]|null>();
  private readonly motionSheets = new Map<string, HTMLImageElement>();
  private readonly wildlifeSheets = new Map<string, HTMLImageElement>();
  private readonly rigSheets=new Map<string,HTMLImageElement>();
  private started = false;
  private disposed = false;

  constructor(private readonly onReady: () => void,readonly rigResidentsEnabled=false) {}

  warm(): void {
    if (this.started || this.disposed || typeof Image === 'undefined'
      || typeof document === 'undefined') return;
    this.started = true;
    if (this.rigResidentsEnabled && typeof Path2D==='undefined') {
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
      const artwork = name === 'store' ? 'storage-shell-authored' : name;
      image.onerror = () => {
        if (this.disposed) return;
        image.onerror = null;
        image.src = new URL('field/' + artwork + '.svg', document.baseURI).toString();
      };
      // Vite base './' also works on GitHub Pages /lifelens-ue/ and locally.
      image.src = new URL('field/' + artwork + '.webp', document.baseURI).toString();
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

  private svgArtworkBounds(image:HTMLImageElement):readonly [number,number,number,number]|null {
    if(this.svgFallbackBounds.has(image))return this.svgFallbackBounds.get(image)!;
    let bounds:readonly [number,number,number,number]|null=null;
    try{
      const w=image.naturalWidth,h=image.naturalHeight;
      if(w>0&&h>0&&w<=1024&&h<=1024){
        const surface=document.createElement('canvas');surface.width=w;surface.height=h;
        const painter=surface.getContext('2d');
        if(painter){
          painter.drawImage(image,0,0);
          const data=painter.getImageData(0,0,w,h).data;
          let x0=w,y0=h,x1=0,y1=0;
          for(let py=0;py<h;py++)for(let px=0;px<w;px++)if(data[(py*w+px)*4+3]){
            x0=Math.min(x0,px);y0=Math.min(y0,py);x1=Math.max(x1,px+1);y1=Math.max(y1,py+1);
          }
          if(x1>x0&&y1>y0)bounds=[x0,y0,x1-x0,y1-y0];
        }
      }
    }catch{
      // Preserve the original supported fallback if alpha measurement is unavailable.
    }
    this.svgFallbackBounds.set(image,bounds);
    return bounds;
  }

  draw(ctx: CanvasRenderingContext2D, name: FieldSpriteName,
    x: number, y: number, width: number, height: number,
    variation?: number): boolean {
    this.warm();
    const image = this.images.get(name);
    if (!image || !image.complete || image.naturalWidth <= 0) return false;
    const variant=variation===undefined?null:
      this.plantVariants.get(name+':'+Math.min(2,Math.max(0,
        Math.floor(variation*3))));
    if(image.src.endsWith('.webp')){
      const [sx,sy,sw,sh]=artworkBounds[name];
      const painted=variation===undefined?this.paintedCell(image,sx,sy,sw,sh,false):undefined;
      ctx.drawImage(painted??variant??image,painted?0:sx,painted?0:sy,sw,sh,x,y,width,height);
    }else{
      // Existing SVG habitat/facility art is not the same drawing as its WebP. Measure
      // its own ink, not the WebP crop. Expand uniformly from the established
      // visible size, without shrinking it, stretching its silhouette further,
      // or exceeding the allocated sprite box. The real ground anchor stays put.
      // Only the historically untrimmed physical facility SVGs join this path.
      // The independently authored unlit furnace is already trimmed; the
      // flag is an administrative symbol, not a ground-contact facility.
      const groundArt=['pine','cedar','oak','bush','cliff','rock','flowers',
        'hut','fire','workbench','store','sleeping','furnace','farm','site'].includes(name);
      const bounds=groundArt&&image.src.endsWith('.svg')&&width>0&&height>0
        ?this.svgArtworkBounds(image):null;
      if(bounds){
        const [sx,sy,sw,sh]=bounds;
        const drawnW=width*sw/image.naturalWidth,drawnH=height*sh/image.naturalHeight;
        const scale=Math.min(width/drawnW,height/drawnH);
        const w=drawnW*scale,h=drawnH*scale;
        ctx.drawImage(variant??image,sx,sy,sw,sh,x+(width-w)/2,y+height-h,w,h);
      }else ctx.drawImage(variant??image,x,y,width,height);
    }
    return true;
  }

  private readonly buildings=new Map<string,HTMLImageElement>();
  // Exactly three optional 337x253 artwork cells, created on first use, not
  // per plot or per frame. Null memoizes an unavailable/unsupported derivation.
  private readonly cropStages=new Map<CropVisualStage,HTMLImageElement|null>();
  private readonly cropStageQueue=new Map<CropVisualStage,{image:HTMLImageElement;scale:number}>();
  private cancelCropStageWork?:()=>void;
  private cancelCropStageDecode?:()=>void;
  private cropStagePreparing=false;

  private scheduleCropStage():void {
    if(this.disposed||this.cancelCropStageWork||this.cropStagePreparing||!this.cropStageQueue.size)return;
    const prepare=()=>{
      this.cancelCropStageWork=undefined;
      if(this.disposed)return;
      const next=this.cropStageQueue.entries().next().value;
      if(!next)return;
      const [stage,{image,scale}]=next;
      this.cropStagePreparing=true;
      const finish=(result:HTMLImageElement|null)=>{
        this.cropStagePreparing=false;this.cancelCropStageDecode=undefined;
        this.cropStageQueue.delete(stage);
        if(this.disposed)return;
        this.cropStages.set(stage,result);
        if(result)this.onReady();
        this.scheduleCropStage();
      };
      let tile:HTMLCanvasElement|null=null;
      try{tile=this.cropStageCell(image,scale);}catch{/* Original authored fallback stays available. */}
      if(tile)this.decodeCropStage(tile,finish);else finish(null);
    };
    // One cold image derivation at a time, off the synchronous paint path.
    // The original already-supported art is the loading/failure fallback.
    if(typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function'){
      const handle=requestIdleCallback(prepare,{timeout:250});
      this.cancelCropStageWork=()=>cancelIdleCallback(handle);
    }else{
      const handle=setTimeout(prepare,16);
      this.cancelCropStageWork=()=>clearTimeout(handle);
    }
  }

  // The direct canvas/bitmap image source uses a different browser downsample
  // path from the original authored HTMLImageElement. Encode in-memory only
  // and decode asynchronously as the same native image type to preserve the
  // original timber edge's raster quality. One pending cell, no new asset or
  // durable blob; the object URL is revoked on both success and cancellation.
  private decodeCropStage(tile:HTMLCanvasElement,finish:(image:HTMLImageElement|null)=>void):void {
    let cancelled=false,release=()=>{};
    this.cancelCropStageDecode=()=>{cancelled=true;release();};
    const done=(image:HTMLImageElement|null)=>{release();if(!cancelled&&!this.disposed)finish(image);};
    try{
      tile.toBlob(blob=>{
        if(cancelled||this.disposed)return;
        if(!blob){done(null);return;}
        try{
          const image=new Image(),url=URL.createObjectURL(blob);
          release=()=>{image.onload=null;image.onerror=null;URL.revokeObjectURL(url);};
          image.onload=()=>done(image.naturalWidth===337&&image.naturalHeight===253?image:null);
          image.onerror=()=>done(null);
          image.src=url;
        }catch{done(null);}
      },'image/png');
    }catch{done(null);}
  }

  /** Recompose the existing land sheet's leafy rows over its own bare earth.
   * All dimensions, foliage fragments and masks describe the authored image,
   * not a plant's actual species, population, height or biological stage. */
  private cropStageCell(image:HTMLImageElement,scale:number):HTMLCanvasElement|null {
    const width=337,height=253,count=width*height;
    const tile=document.createElement('canvas'),work=document.createElement('canvas');
    tile.width=work.width=width;tile.height=work.height=height;
    const target=tile.getContext('2d',{willReadFrequently:true});
    const brush=work.getContext('2d',{willReadFrequently:true});
    if(!target||!brush)return null;
    // Exact crop cell and sibling bare soil cell already in dwell-land.webp.
    target.drawImage(image,24,52,width,height,0,0,width,height);
    const original=target.getImageData(0,0,width,height),rgba=original.data;
    const interior=new Uint8Array(count);
    // The painted bed inside the original timber frame. Keep the frame and
    // the entire original alpha mask, including the two-pixel sampling gutter.
    // These three axes, extents and visual subdivisions are measured from the
    // existing atlas's painted foliage. No connected-component/PCA scan, and
    // no inferred physical crop count. A missing authored patch fails closed.
    const rows=[
      [122.8713,99.0948,-.682811,.730595,-74.242,75.986],
      [172.8606,114.8348,-.664921,.746914,-74.879,73.457],
      [227.9564,125.2806,-.607791,.794097,-68.520,69.346],
    ] as const;
    type Leaf={points:number[];left:number;top:number;right:number;bottom:number};
    const leaves:Leaf[]=Array.from({length:12},()=>({points:[],left:width,top:height,right:0,bottom:0}));
    for(let y=38;y<=185;y++)for(let x=46;x<=286;x++){
      // Four oriented half planes of [(143,38),(286,78),(218,185),(46,153)].
      if(143*(y-38)-40*(x-143)<0||-68*(y-78)-107*(x-286)<0
        ||-172*(y-185)+32*(x-218)<0||97*(y-153)+115*(x-46)<0)continue;
      const p=y*width+x,i=p*4;interior[p]=1;
      const r=rgba[i],g=rgba[i+1],b=rgba[i+2];
      if(!(g>r*.99&&g-b>15&&g>50))continue;
      // Each artist-painted row has a different angle. Nearest authored axis
      // disambiguates neighbouring patches without crossing the actual bed.
      let chosen=-1,part=0,best=Infinity;
      for(let n=0;n<rows.length;n++){
        const [cx,cy,vx,vy,lo,hi]=rows[n],dx=x-cx,dy=y-cy;
        const along=dx*vx+dy*vy;if(along<lo||along>hi)continue;
        const dist=Math.abs(dx*vy-dy*vx);
        if(dist<best){best=dist;chosen=n;part=Math.min(3,Math.floor((along-lo)*4/(hi-lo)));}
      }
      if(chosen<0||best>23)continue;
      const piece=leaves[chosen*4+part];piece.points.push(p);
      piece.left=Math.min(piece.left,x-1);piece.top=Math.min(piece.top,y-1);
      piece.right=Math.max(piece.right,x+2);piece.bottom=Math.max(piece.bottom,y+2);
    }
    if(leaves.some(p=>p.points.length<100||p.right-p.left>64||p.bottom-p.top>64))return null;
    brush.imageSmoothingQuality='high';
    brush.drawImage(image,406,54,341,252,0,0,width,height);
    // The scratch leaf cell is reused for every fragment, then released. The
    // source foliage colors and original row anchors stay in the same bed.
    const fragment=document.createElement('canvas');fragment.width=fragment.height=64;
    const painter=fragment.getContext('2d');if(!painter)return null;
    for(const {points,left,top,right,bottom} of leaves.sort((a,b)=>a.bottom-b.bottom)){
      const w=right-left,h=bottom-top;
      const pixels=painter.createImageData(w,h),data=pixels.data;
      for(const p of points){
        const x=p%width,y=Math.floor(p/width);
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          const src=(y+dy)*width+x+dx;if(!interior[src])continue;
          const to=((y+dy-top)*w+x+dx-left)*4,from=src*4;
          data[to]=rgba[from];data[to+1]=rgba[from+1];data[to+2]=rgba[from+2];data[to+3]=255;
        }
      }
      painter.putImageData(pixels,0,0);
      const anchorX=(left+right)/2,anchorY=bottom-5;
      brush.drawImage(fragment,0,0,w,h,Math.round(anchorX-(anchorX-left)*scale),
        Math.round(anchorY-(anchorY-top)*scale),Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    }
    const derived=brush.getImageData(0,0,width,height).data;
    for(let p=0;p<count;p++)if(interior[p]){
      const i=p*4;rgba[i]=derived[i];rgba[i+1]=derived[i+1];rgba[i+2]=derived[i+2];
    }
    target.putImageData(original,0,0);
    return tile;
  }

  building(frame:FieldBuilding):LoadedBuilding|undefined {
    if(this.disposed||typeof Image==='undefined'||typeof document==='undefined')return;
    let image=this.buildings.get(frame.sheet);
    if(!image){
      image=new Image();
      this.buildings.set(frame.sheet,image);
      image.onload=()=>{if(!this.disposed)this.onReady();};
      image.src=new URL('field/dwell-'+frame.sheet+'.webp',document.baseURI).toString();
    }
    if(!image.complete||image.naturalWidth!==768||image.naturalHeight!==768)return;
    const stage=frame.cropVisualStage;
    const scale=stage==='young'?.36:stage==='sprout'?.58:stage==='developing'?.78:0;
    if(stage&&scale&&frame.sheet==='land'&&frame.rect.join(',')==='24,52,337,253'){
      if(!this.cropStages.has(stage)&&!this.cropStageQueue.has(stage)){
        this.cropStageQueue.set(stage,{image,scale});this.scheduleCropStage();
      }
      const tile=this.cropStages.get(stage);
      if(tile)return {...frame,image:tile,rect:[0,0,337,253],shadowSource:{image,rect:frame.rect}};
    }
    return {...frame,image};
  }

  // Small silhouettes shared across poses of the camera and times of day.
  private readonly silhouettes=new Map<string,HTMLCanvasElement>();
  castShadow(ctx:CanvasRenderingContext2D,name:FieldSpriteName,x:number,y:number,
    w:number,h:number,direction:number,strength:number,mirror:boolean,building?:LoadedBuilding){
    const image=building?.shadowSource?.image??building?.image??this.images.get(name);
    if(!image?.complete||!image.naturalWidth||strength<=0||!image.src.endsWith('.webp'))return;
    const sourceRect=building?.shadowSource?.rect??building?.rect;
    const key=building?building.sheet+':'+sourceRect!.join(','):name;
    let tile=this.silhouettes.get(key);
    if(!tile){
      tile=document.createElement('canvas');
      tile.width=tile.height=128;
      const brush=tile.getContext('2d');
      if(!brush)return;
      brush.filter='blur(2px)';
      brush.drawImage(image,...(sourceRect??artworkBounds[name]),5,5,118,118);
      brush.globalCompositeOperation='source-in';
      brush.fillStyle='#142e29';
      brush.fillRect(0,0,128,128);
      this.silhouettes.set(key,tile);
    }
    ctx.save();
    ctx.globalAlpha*=strength;
    const flat=building&&(name==='sleeping'||name==='farm'||name==='fire');
    ctx.translate(x,y-h*(building ? .15 : .06));
    ctx.transform(mirror?-1:1,0,-direction*(flat ? .18 : 1),flat?-.08:-.23,0,0);
    ctx.drawImage(tile,-w*.54,-h*1.04,w*1.08,h*1.08);
    ctx.restore();
  }

  // Grade just the requested cells. Large action sheets stay in their
  // original compressed layout and no filter runs on the main canvas.
  private readonly headDetails=new WeakMap<HTMLCanvasElement,{image:HTMLCanvasElement;x:number;y:number}>();
  private readonly painted=new Map<string,HTMLCanvasElement>();
  private paintedCell(image:HTMLImageElement,sx:number,sy:number,w:number,h:number,resident:boolean,tones?:RigTones,upright=false){
    if(typeof document==='undefined'||typeof document.createElement!=='function')return;
    const palette=tones?[tones.skin,tones.hair,tones.hairStyle,tones.hairLight,
      tones.skinShadow,tones.outfit,tones.trim,upright].join(':'):'';
    const key=[image.src,sx,sy,palette].join(':');
    const cached=this.painted.get(key);
    if(cached)return cached;
    const tile=document.createElement('canvas');
    tile.width=w;tile.height=h;
    const brush=tile.getContext('2d',{willReadFrequently:!!tones});
    if(!brush||typeof brush.createLinearGradient!=='function')return;
    const shade=tones&&typeof brush.getImageData==='function';
    brush.filter=shade?'none':resident?'saturate(.76) brightness(1.36) contrast(1.08)':'saturate(1.1) contrast(1.04)';
    brush.drawImage(image,sx,sy,w,h,0,0,w,h);
    brush.filter='none';
    if(shade){
      const cell=brush.getImageData(0,0,w,h);
      const original=cell.data.slice();
      const crown=upright?uprightCrown(original):undefined;
      shadeFieldRigPixels(cell.data,w,tones);
      weaveRigCloth(original,cell.data,crown,tones);
      if(crown&&typeof Path2D!=='undefined'){
        const image=document.createElement('canvas');
        image.width=64;image.height=80;
        const detail=image.getContext('2d');
        if(detail){
          detail.setTransform(4,0,0,4,32,20);
          paintUprightHead(detail,sy/h,tones);
          this.headDetails.set(tile,{image,x:crown.x-8,y:crown.y-5});
        }
      }
      brush.putImageData(cell,0,0);
    }
    brush.globalCompositeOperation='source-atop';
    const glaze=brush.createLinearGradient(0,0,w*.45,h);
    glaze.addColorStop(0,resident?'rgba(255,225,158,.28)':'rgba(255,219,139,.13)');
    glaze.addColorStop(.55,'rgba(247,192,120,.035)');
    glaze.addColorStop(1,'rgba(34,65,55,.18)');
    brush.fillStyle=glaze;
    brush.fillRect(0,0,w,h);
    if(this.painted.size>=96)this.painted.delete(this.painted.keys().next().value!);
    this.painted.set(key,tile);
    return tile;
  }

  private sunDirection=0;
  private shadowAlpha=0;
  setFieldLight(direction:number,strength:number){
    this.sunDirection=direction;
    this.shadowAlpha=strength;
  }

  private readonly figures=new FigureCache();
  private readonly rigShadows=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();
  private paintRig(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,col:number,row:number,
    female:boolean,width:number,height:number,tones?:RigTones,upright=false){
    const cell=this.paintedCell(sheet,col*96,row*112,96,112,true,tones,upright);
    const anchor=(female?95.4:95)/112;
    if(cell&&this.shadowAlpha>0){
      let shadow=this.rigShadows.get(cell);
      if(!shadow){
        shadow=document.createElement('canvas');
        shadow.width=96;shadow.height=112;
        const brush=shadow.getContext('2d')!;
        brush.filter='blur(1.6px)';
        brush.drawImage(cell,0,0);
        brush.globalCompositeOperation='source-in';
        brush.fillStyle='#132c29';
        brush.fillRect(0,0,96,112);
        this.rigShadows.set(cell,shadow);
      }
      ctx.save();
      ctx.globalAlpha*=this.shadowAlpha;
      ctx.transform(1,0,-this.sunDirection,-.23,0,0);
      ctx.drawImage(shadow,-width*.5,-height*anchor,width,height);
      ctx.restore();
    }
    ctx.drawImage(cell??sheet,cell?0:col*96,cell?0:row*112,96,112,
      -width*.5,-height*anchor,width,height);
    const head=cell&&this.headDetails.get(cell);
    if(head)ctx.drawImage(head.image,width*(head.x/96-.5),height*(head.y/112-anchor),
      width*16/96,height*20/112);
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

  drawRigResident(ctx:CanvasRenderingContext2D,female:boolean,wrapped:boolean,facing:string,pose:'walk'|'idle'|'gather'|'sleep'|FieldRigActionPose,phase:number,width:number,height:number,sleepStage:LifeVisualStage='Adult',gatherMaterial?:string,tones?:RigTones,detail?:FigureDetails):boolean {
    if (!this.rigResidentsEnabled || !this.started || this.disposed) return false;
    const row=['S','SW','W','NW','N','NE','E','SE'].indexOf(facing);
    if(row<0||!Number.isFinite(phase))return false;
    if(tones&&typeof document!=='undefined'&&typeof Path2D!=='undefined'){
      const action=detail?.stance??pose;
      const state={track:detail?.track,gesture:detail?.gesture,cut:detail?.cut,worn:detail?.worn,fine:detail?.fine,
        belly:detail?.belly,unwell:detail?.unwell,expression:detail?.expression,
        female,wrap:wrapped,row:pose==='sleep'?fieldSleepSideRows[row]:row,
        stage:sleepStage,pose:action,phase:samplePhase(action,phase),carry:detail?.carry,
        gather:pose==='gather'?fieldGatherClipSlot(gatherMaterial):undefined};
      if(this.figures.draw(ctx,tones,state,width,height,this.sunDirection,this.shadowAlpha)){
        if(detail?.grip){
          const {near,far}=figureMotion(state);
          const [x,y]=detail.carry?[(near.hand[0]+far.hand[0])/2,(near.hand[1]+far.hand[1])/2]:
            near.side===-1?near.hand:far.hand;
          detail.grip([x*width/96,y*height/112]);
        }
        return true;
      }
    }
    const key=female?'female':'male';
    const garment=wrapped?key+'-wrap':key;
    if(pose==='sleep'){
      const sheet=this.loadRigSheet('sleep-rig-'+sleepStage.toLowerCase()+'-'+garment);
      if(!sheet.complete||sheet.naturalWidth!==96||sheet.naturalHeight!==896)return false;
      // Sleep has no active facing. Use the nearest readable side view so
      // a foreshortened head-on pose cannot read as a standing resident.
      const restingRow=fieldSleepSideRows[row];
      this.paintRig(ctx,sheet,0,restingRow,female,width,height,tones);
      return true;
    }
    const gatherSlot=pose==='gather' ? fieldGatherClipSlot(gatherMaterial) : undefined;
    if(gatherSlot!==undefined){
      const sheet=this.loadRigSheet(garment+'-gather');
      if(!sheet.complete||sheet.naturalWidth!==768||sheet.naturalHeight!==896)return false;
      const col=gatherSlot*4+Math.min(3,Math.max(0,Math.floor(phase*4)));
      this.paintRig(ctx,sheet,col,row,female,width,height,tones);
      return true;
    }
    if(pose!=='walk'&&pose!=='idle'&&pose!=='gather'){
      const index=fieldRigActionClips.indexOf(fieldRigActions[pose]);
      const sheet=this.loadRigSheet(garment+'-actions');
      if(!sheet.complete||sheet.naturalWidth!==96*4*fieldRigActionClips.length||sheet.naturalHeight!==896)return false;
      const col=index*4+Math.min(3,Math.max(0,Math.floor(phase*4)));
      this.paintRig(ctx,sheet,col,row,female,width,height,tones,pose==='talk'||pose==='teach');
      return true;
    }
    const sheet=this.loadRigSheet(garment);
    if(!sheet.complete||sheet.naturalWidth!==1248||sheet.naturalHeight!==896)return false;
    const col=pose==='idle'?8:pose==='gather'
      ?9+Math.min(3,Math.max(0,Math.floor(phase*4)))
      :Math.min(7,Math.max(0,Math.floor(phase*8)));
    this.paintRig(ctx,sheet,col,row,female,width,height,tones,pose==='walk'||pose==='idle');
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
    this.rigSheets.clear();this.figures.clear();
    for(const sheet of this.motionSheets.values())sheet.onload=null;
    this.motionSheets.clear();
    this.disposed = true;
    for (const image of this.images.values()) { image.onload = null; image.onerror = null; }
    this.silhouettes.clear();this.painted.clear();
    for(const sheet of this.buildings.values())sheet.onload=null;
    this.buildings.clear();this.cropStages.clear();this.cropStageQueue.clear();
    this.cancelCropStageWork?.();this.cancelCropStageWork=undefined;
    this.cancelCropStageDecode?.();this.cancelCropStageDecode=undefined;this.cropStagePreparing=false;
    this.images.clear();
    this.plantVariants.clear();
  }
}
