import type { CivilizationWorldPayload } from '../runtime/core-types';
import type { FieldView } from './field-projection';

// The Core reports ordinal identity, but no individual tree position. This
// observation badge belongs to its resource node, not to a decorative sprite.
interface Badge {
  id:string;
  x:number;
  y:number;
  label:'그루터기'|'새싹'|'그루터기·새싹';
  distance:number;
}
interface Rect { left:number; right:number; top:number; bottom:number }
interface SelectedMarker {
  x:number; y:number; w:number; h:number;
  selected?:boolean;
  marker?:unknown;
  label?:string;
}
const id64=(id:string)=>/^[1-9]\d{0,19}$/.test(id)
  && (id.length<20||id<='18446744073709551615');
const overlaps=(a:Rect,b:Rect)=>a.left<=b.right&&a.right>=b.left&&a.top<=b.bottom&&a.bottom>=b.top;

export function paintFieldTreeState(
  ctx:CanvasRenderingContext2D,
  civilization:CivilizationWorldPayload,
  view:FieldView,
  sampleGrid:(x:number,y:number)=>number|null,
  gridPoint:(x:number,y:number,elevation:number)=>{x:number;y:number},
  minute:number|undefined,
  ratio:number,
  items:readonly SelectedMarker[],
):void {
  if(!civilization.available||!civilization.resources?.length||view.zoom<2.5
    ||!Number.isSafeInteger(minute)||minute===undefined||minute<0
    ||!Number.isFinite(ratio)||ratio<=0||view.width<80*ratio||view.height<80*ratio
    ||typeof ctx.save!=='function'||typeof ctx.roundRect!=='function')return;
  ctx.save();
  try{
    const keepClear:Rect[]=[];
    for(const item of items){
      if(!item.selected||!item.marker)continue;
      const rx=Math.max(11,item.w*.52)+2*ratio,ry=Math.max(5,item.w*.18)+2*ratio;
      keepClear.push({left:item.x-rx,right:item.x+rx,top:item.y-ry,bottom:item.y+ry});
      if(item.label){
        ctx.font=`bold ${12*ratio}px sans-serif`;
        const w=ctx.measureText(item.label).width/2+12*ratio;
        const y=item.y-item.h-7*ratio;
        // Cover the existing label's entire edge-clamped movement envelope.
        keepClear.push({left:item.x-w*2,right:item.x+w*2,top:Math.max(0,y-18*ratio),
          bottom:y<18*ratio?item.y+ry+20*ratio:y+8*ratio});
      }
    }
    let best:Badge|undefined;
    const {width,height}=view;
    for(const node of civilization.resources){
      if(node.material!=='Wood'||!node.trees?.length||!id64(node.id)
        ||!Number.isSafeInteger(node.gridX)||!Number.isSafeInteger(node.gridY))continue;
      const elevation=sampleGrid(node.gridX,node.gridY);
      if(elevation===null||!Number.isFinite(elevation))continue;
      const {x,y}=gridPoint(node.gridX,node.gridY,elevation);
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<40*ratio||x>width-40*ratio||y<38*ratio||y>height-18*ratio)continue;
      const box={left:x-39*ratio,right:x+39*ratio,top:y-33*ratio,bottom:y};
      if(keepClear.some(r=>overlaps(box,r)))continue;
      let stump=false,sprout=false;
      for(let i=0;i<node.trees.length;i++){
        const t=node.trees[i];
        if(t.ordinal!==i||t.id!==node.id+':'+i
          ||![t.felledMinute,t.remainingWood,t.capacity,t.generation,t.ageDays].every(Number.isSafeInteger)
          ||t.felledMinute< -1||t.felledMinute>minute||t.generation<0||t.ageDays<0
          ||t.capacity<=0||t.remainingWood<0||t.remainingWood>t.capacity)continue;
        // Legacy saves can prove new growth without preserving the earlier cut.
        if(t.remainingWood===0){
          if(t.felledMinute>=0)stump=true;
        }else if(t.generation>0&&t.ageDays===0)sprout=true;
        if(stump&&sprout)break;
      }
      if(!stump&&!sprout)continue;
      if(stump&&sprout){
        const mixedBox={...box,left:x-53*ratio,right:x+53*ratio};
        if(mixedBox.left<ratio||mixedBox.right>width-ratio||
          keepClear.some(r=>overlaps(mixedBox,r)))continue;
      }
      const distance=(x-width/2)**2+(y-height/2)**2;
      if(!best||distance<best.distance||(distance===best.distance&&node.id<best.id))
        best={id:node.id,x,y,label:stump?(sprout?'그루터기·새싹':'그루터기'):'새싹',distance};
    }
    if(!best)return;
    const {x,y,label}=best,stump=label==='그루터기',mixed=label==='그루터기·새싹';
    const half=(mixed?51:37)*ratio;
    ctx.fillStyle=stump?'#442c22':mixed?'#333c24':'#173c27';ctx.strokeStyle=stump?'#dfb28a':mixed?'#ead89f':'#b3e9b1';ctx.lineWidth=ratio;
    ctx.beginPath();ctx.roundRect(x-half,y-31*ratio,half*2,23*ratio,7*ratio);ctx.fill();ctx.stroke();
    ctx.fillStyle='#fcf2d6';ctx.font=`bold ${12*ratio}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(label,x,y-19*ratio);
    ctx.beginPath();ctx.moveTo(x,y-7*ratio);ctx.lineTo(x,y-2*ratio);ctx.stroke();
  }finally{ctx.restore();}
}
