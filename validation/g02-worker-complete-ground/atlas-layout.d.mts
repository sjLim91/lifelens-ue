type Group={id:number;w:number;h:number};
export function planGroundAtlas(groups:Group[],options?:{maxSide?:number;maxBytes?:number;stride?:number}):{width:number;height:number;bytes:number;slots:(Group&{x:number;y:number})[]}|null;
