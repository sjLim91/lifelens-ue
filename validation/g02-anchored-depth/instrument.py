from pathlib import Path
def edit(name,changes):
 p=Path('repo/web/src')/name;s=p.read_text()
 for a,b in changes:
  assert s.count(a)==1,(name,a,s.count(a))
  s=s.replace(a,b)
 p.write_text(s)
edit('render/field-projection.ts',[
 ('  panZ?: number;','  panZ?: number;\n  qaDepth?: number;'),
 ('  const depth = .77;','  const depth = view.qaDepth??.77;'),
])
edit('render/field-observer-renderer.ts',[
 ('export type FieldWorldDrawOptions = IsometricWorldDrawOptions & {','export type FieldWorldDrawOptions = IsometricWorldDrawOptions & {\n  qaDepth?:number;'),
 ('      panX:options.panX,panZ:options.panZ,','      panX:options.panX,panZ:options.panZ,qaDepth:options.qaDepth,'),
 ('view.centerChunkY,view.panX,view.panZ,adultHeight,','view.centerChunkY,view.panX,view.panZ,view.qaDepth,adultHeight,'),
])
edit('render/field-terrain-compositor.ts',[
 ('view.centerChunkX,view.centerChunkY,view.panX,view.panZ]);','view.centerChunkX,view.centerChunkY,view.panX,view.panZ,view.qaDepth]);'),
])
edit('observer-engine.ts',[
 ('  let localPanZ = 0;','  let localPanZ = 0;\n  let qaDepth:number|undefined;'),
 ('          residentCloseup:!!closeupResident','          qaDepth,\n          residentCloseup:!!closeupResident'),
 ('      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);},',
  '      reset:(x:number,y:number)=>{setSimulationSpeed(0);move(x-centerX,y-centerY);},\n      qaDepthPose:(pr:number,z:number,x:number,y:number)=>{\n        if(!Number.isFinite(pr)||pr<.77||pr>.98)throw Error("QA depth outside narrow review range");\n        qaDepth=pr;zoom=z;localPanX=x;localPanZ=y;drawWorld();\n      },'),
])
