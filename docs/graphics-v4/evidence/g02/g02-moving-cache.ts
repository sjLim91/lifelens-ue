type View=ReturnType<ReturnType<typeof import('./g02-moving-renderer').createGeometry>['makeView']>;
type Pose={zoom:number; width:number;height:number;panX:number;panZ:number;revision:string};
export function integerShift(a:Pose,b:Pose,tile:number){
 if(a.zoom!==b.zoom||a.width!==b.width||a.height!==b.height||a.revision!==b.revision)return null;
 const x0=tile*.5*(-b.panX+a.panX+b.panZ-a.panZ)/8,y0=tile*.25*(-b.panX+a.panX-b.panZ+a.panZ)/8;
 const x=Math.round(x0),y=Math.round(y0);
 return Math.abs(x-x0)<1e-7&&Math.abs(y-y0)<1e-7&&Math.abs(x)<b.width&&Math.abs(y)<b.height ? {x,y}:null;
}
export function drawShifted(target:CanvasRenderingContext2D,previous:HTMLCanvasElement,view:View,x:number,y:number){
 if(previous===target.canvas)throw Error('double buffer required');
 const {width:w,height:h}=target.canvas;
 if(previous.width!==w||previous.height!==h||!Number.isInteger(x)||!Number.isInteger(y)||Math.abs(x)>=w||Math.abs(y)>=h)
   throw Error('invalid projected shift');
 target.drawImage(previous,x,y);
 // Whole horizontal exposed band + the vertical band's remaining portion.
 if(y>0)view.rasterBand(target,0,0,w,y);
 else if(y<0)view.rasterBand(target,0,h+y,w,-y);
 const startY=Math.max(y,0),remain=h-Math.abs(y);
 if(x>0)view.rasterBand(target,0,startY,x,remain);
 else if(x<0)view.rasterBand(target,w+x,startY,-x,remain);
}
// 표시/선택에 함께 쓸 버퍼 좌표만 정수 위치에 맞춥니다. 논리 카메라는 별도입니다.
export function snappedPresentationPose(p:Pose,tile:number,gx0=0,gz0=0){
 if(!Number.isFinite(tile)||tile<=0)throw Error('invalid tile scale');
 const worldX=p.panX+gx0,worldZ=p.panZ+gz0;
 const x=(-worldX+worldZ)*tile/16, y=(-worldX-worldZ)*tile/32;
 const sx=Math.round(x),sy=Math.round(y);
 return {...p,panX:(-sx/tile-2*sy/tile)*8-gx0,panZ:(sx/tile-2*sy/tile)*8-gz0,
    deviceShift:{x:sx-x,y:sy-y}};
}
