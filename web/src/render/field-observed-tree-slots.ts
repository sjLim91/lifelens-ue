import type { CivilizationWorldResource,CoreTreeState,TerrainChunk } from '../runtime/core-types';
import { WORLD_GRID_CONTRACT } from '../runtime/lifelens-contract';
import { fieldUseGroundIsDry } from './field-settlement-illustration';

type Lookup=(cx:number,cy:number)=>TerrainChunk|undefined;
export type ObservedTreePhase='standing'|'stump'|'regrowing';
export interface ObservedTreeSlot {
 id:string;nodeId:string;ordinal:number;gx:number;gy:number;phase:ObservedTreePhase;
 felled:number;ageDays:number;wood:number;nearest?:number;
}
const span=WORLD_GRID_CONTRACT.gridCellsPerChunk;
const key=(x:number,y:number)=>x+':'+y;
function stableUnit(text:string):number {
 let h=2166136261;
 for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
 h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;
 return (h>>>0)/4294967296;
}
export function phaseOfObservedTree(tree:CoreTreeState):ObservedTreePhase|null {
 if(!Number.isSafeInteger(tree.remainingWood)||!Number.isSafeInteger(tree.generation)
  ||!Number.isFinite(tree.felledMinute)||!Number.isFinite(tree.ageDays)||tree.remainingWood<0)return null;
 if(tree.remainingWood===0)return tree.felledMinute>=0?'stump':null;
 return tree.generation>0&&tree.ageDays<365?'regrowing':'standing';
}

/** The Core stores an ordinal inside the wood node, not sub-tree coordinates.
 * Keep a deterministic visual root for that ordinal, independent of wood,
 * age, clearing order, camera zoom and sampled rendering state. */
export function fieldObservedTreeSlots(seed:string,resources:readonly CivilizationWorldResource[],lookup:Lookup)
:Map<string,ObservedTreeSlot[]> {
 const map=new Map<string,ObservedTreeSlot[]>();
 for(const node of resources){
  if(node.material!=='Wood'||!node.trees?.length||!Number.isFinite(node.gridX+node.gridY))continue;
  const cx=Math.floor(node.gridX/span),cy=Math.floor(node.gridY/span),chunk=lookup(cx,cy);
  if(!chunk)continue;
  const k=key(cx,cy),row=map.get(k)??[];
  const phase=stableUnit(seed+'/'+node.id)*Math.PI*2;
  for(const tree of node.trees){
   if(!tree.id||!Number.isSafeInteger(tree.ordinal)||tree.ordinal<0||tree.ordinal>63)continue;
   const state=phaseOfObservedTree(tree);
   if(!state)continue;
   const radius=5.1+2.8*stableUnit(tree.id+':root');
   const angle=phase+tree.ordinal*2.399963229728653;
   for(let i=0;i<10;i++){
    const turn=angle+i*.63;
    const x=node.gridX+Math.cos(turn)*radius,y=node.gridY+Math.sin(turn)*radius;
    if(Math.floor(x/span)!==cx||Math.floor(y/span)!==cy||!fieldUseGroundIsDry(chunk,x,y))continue;
    if(node.hasAccessGrid&&Number.isFinite(node.accessGridX!+node.accessGridY!)
     &&Math.hypot(x-node.accessGridX!,y-node.accessGridY!)<2)continue;
    row.push({id:tree.id,nodeId:node.id,ordinal:tree.ordinal,gx:x,gy:y,phase:state,felled:tree.felledMinute,ageDays:tree.ageDays,wood:tree.remainingWood});
    break;
   }
  }
  if(row.length)map.set(k,row);
 }
 // Root crowding is an observable layout fact, not a render-frame random
 // input. A nearby new node may affect canopy fit, never the stored root.
 for(const [cell,trees] of map){
  const [cx,cy]=cell.split(':').map(Number);
  const surrounding=[] as ObservedTreeSlot[];
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const row=map.get(key(cx+dx,cy+dy));
   if(row)surrounding.push(...row);
  }
  for(const tree of trees){
   let nearest=Infinity;
   for(const neighbor of surrounding){
    if(neighbor.id===tree.id)continue;
    nearest=Math.min(nearest,Math.hypot(neighbor.gx-tree.gx,neighbor.gy-tree.gy));
   }
   tree.nearest=Number.isFinite(nearest)?nearest:span;
  }
 }
 return map;
}
export function observedTreeOverlapsDecoration(
slots:ReadonlyMap<string,readonly ObservedTreeSlot[]>,gx:number,gy:number,shown?:(slot:ObservedTreeSlot)=>boolean):boolean{
 const cx=Math.floor(gx/span),cy=Math.floor(gy/span);
 for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
  const row=slots.get(key(cx+dx,cy+dy));
  if(row?.some(t=>(!shown||shown(t))&&(t.gx-gx)**2+(t.gy-gy)**2<3.75**2))return true;
 }
 return false;
}

interface ObservedTreeView {
 slots:Map<string,ObservedTreeSlot[]>;
 layoutSignature:string;
}
const placementCache=new WeakMap<readonly TerrainChunk[],WeakMap<readonly CivilizationWorldResource[],Map<string,ObservedTreeView>>>();
/** Rebuild on a real snapshot or terrain window change, not an animation frame. */
export function cachedObservedTreeView(
 seed:string,chunks:readonly TerrainChunk[],resources:readonly CivilizationWorldResource[],
 lookup:Lookup,pinnedNode?:string|null,
):ObservedTreeView{
 let byResource=placementCache.get(chunks);
 if(!byResource){byResource=new WeakMap();placementCache.set(chunks,byResource);}
 let bySeed=byResource.get(resources);
 if(!bySeed){bySeed=new Map();byResource.set(resources,bySeed);}
 const k=seed+'|'+(pinnedNode??'');
 const old=bySeed.get(k);
 if(old)return old;
 const slots=fieldObservedTreeSlots(seed,pinnedNode?resources.filter(r=>r.id===pinnedNode):resources,lookup);
 const layoutSignature=JSON.stringify([...slots.values()].flat().map(t=>[t.id,t.gx,t.gy]));
 const view={slots,layoutSignature};bySeed.set(k,view);return view;
}
