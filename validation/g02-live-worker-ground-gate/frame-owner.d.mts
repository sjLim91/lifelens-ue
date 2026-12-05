export function createFrameQueue(options:{send:(job:any)=>void;stop?:()=>void;softDeadline?:number;maxInput?:number;maxOutput?:number}):{
 request(input:any,now:number):number|undefined;receive(reply:any,now:number):void;get(input:any):ImageBitmap|null;
 expire(now:number):void;close():void;invalidate():void;fail():void;stats():Record<string,number|boolean|null>;
};
