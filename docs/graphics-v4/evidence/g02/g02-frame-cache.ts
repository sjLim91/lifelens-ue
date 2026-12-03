// G02 검증용 정지 지형 화면 캐시. 동일 포즈에서는 픽셀을 복사하고, 바뀐 조건은 다시 그립니다.
type View=ReturnType<ReturnType<typeof import('./g02-integrated-renderer').createGeometry>['makeView']>;
type Pose={width:number;height:number;zoom:number;panX:number;panZ:number;worldRevision:string};
export function createTerrainFrameCache(){
 let buffer:HTMLCanvasElement|null=null, state:Pose|null=null;
 const counts={draws:0,hit:0,invalidated:0};
 function same(a:Pose,b:Pose){return a.width===b.width&&a.height===b.height&&a.zoom===b.zoom&&a.panX===b.panX&&a.panZ===b.panZ&&a.worldRevision===b.worldRevision;}
 function draw(target:CanvasRenderingContext2D,pose:Pose,getView:()=>View){
  if(buffer&&state&&same(state,pose))counts.hit++;
  else {
   if(state)counts.invalidated++;
   if(!buffer)buffer=document.createElement('canvas');
   buffer.width=pose.width;buffer.height=pose.height;
   getView().rasterFast(buffer.getContext('2d',{willReadFrequently:true})!);
   state={...pose};counts.draws++;
  }
  target.drawImage(buffer,0,0);
 }
 return {draw,stats:()=>({...counts,active:!!buffer}),dispose:()=>{if(buffer){buffer.width=buffer.height=0;}buffer=null;state=null;}};
}
