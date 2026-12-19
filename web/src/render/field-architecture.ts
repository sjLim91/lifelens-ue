import type { FieldFacilityArt } from './field-scene-clarity';

type Rect = readonly [number,number,number,number];
// Transparent bounds in each 768px sheet, with a two-pixel sampling gutter.
// Row order is shelter / store / workbench / bedding, or paired state views.
const bounds:Record<string,readonly Rect[]> = {
  early:[[23,25,343,316],[414,118,308,209],[16,440,354,284],[399,432,355,291]],
  settler:[[19,22,342,333],[446,41,238,312],[12,454,365,287],[388,436,373,296]],
  agrarian:[[9,25,360,308],[422,15,302,332],[16,448,360,261],[390,466,365,231]],
  copper:[[11,30,361,316],[411,62,319,281],[10,446,359,254],[403,449,355,257]],
  bronze:[[6,13,372,342],[412,26,329,330],[11,435,363,292],[396,446,363,280]],
  hearth:[[32,54,324,256],[409,92,328,217],[30,402,332,330],[404,401,332,330]],
  land:[[24,52,337,253],[406,54,341,252],[16,400,357,336],[401,491,354,216]],
};

const eras = new Map([
  ['NaturalSurvival','early'], ['EarlySettlement','settler'],
  ['AgrarianSettlement','agrarian'], ['CopperMetallurgy','copper'],
  ['BronzeTechnology','bronze'],
]);

export interface FieldBuilding {
  sheet:string;
  rect:Rect;
  height:number;
  emitsLight?:boolean;
}
export type LoadedBuilding = FieldBuilding & {image:HTMLImageElement};

// The current observed era selects a visual vocabulary only. Never infer
// construction, ignition, crop presence or availability from elapsed time.
export function fieldBuilding(art:FieldFacilityArt,era?:string):FieldBuilding|undefined {
  const style=eras.get(era??'')??'early';
  const frame=(sheet:string,index:number,height:number)=>({sheet,rect:bounds[sheet][index],height});
  switch(art.groundMark){
    case 'UnlitFirePit': return frame('hearth',1,.47);
    case 'BareCultivatedPlot': return frame('land',1,1.04);
    case 'Ruined': return frame('land',3,.93);
    case undefined: break;
    default: return;
  }
  switch(art.sprite){
    case 'hut': return frame(style,0,style==='early'?1.82:2.18);
    case 'store': return frame(style,1,style==='early' ? .77 : 1.47);
    case 'workbench': return frame(style,2,.85);
    case 'sleeping': return frame(style,3,.84);
    case 'fire': return {...frame('hearth',0,.56),emitsLight:true};
    case 'furnace': return {...frame('hearth',2,1.12),emitsLight:true};
    case 'furnace-off': return frame('hearth',3,1.12);
    case 'farm': return frame('land',0,1.04);
    case 'site': return frame('land',2,1.88);
  }
}
