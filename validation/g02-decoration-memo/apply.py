from pathlib import Path
def load(path):
 p=Path('repo/web/src/render/'+path);return p,p.read_text()
def once(s,a,b):
 assert s.count(a)==1,(a,s.count(a))
 return s.replace(a,b,1)

p,s=load('field-terrain-compositor.ts')
s=once(s,'  requestPreviewRefresh(){this.previewDirty=true;}','''  private g02DecorationRevision=0;
  decorationRevision(){return this.g02DecorationRevision;}
  requestPreviewRefresh(){this.previewDirty=true;this.g02DecorationRevision++;}
''')
s=once(s,'  invalidateProjectedLayer(){\n    this.beginFrame();','  invalidateProjectedLayer(){\n    this.g02DecorationRevision++;\n    this.beginFrame();')
p.write_text(s)

p,s=load('field-observer-renderer.ts')
start=s.index('  type DrawItem={');end=s.index('  const items:DrawItem[]=[];',start)
ty=s[start:end].replace('  type DrawItem=', 'type DrawItem=',1)
s=s[:start]+s[end:]
s=once(s,'export function paintFieldWorld(',ty+'''
const g02DecorationMemo = new WeakMap<FieldTerrainCompositor,{
  terrain:TerrainWindow;key:string;items:DrawItem[];
}>();
export function paintFieldWorld(''')
a='  // Forest decoration follows Core canopy coverage but leaves actual working'
s=once(s,a,'''  const g02MemoOn=terrainPainter?.hasG02Preview===true
    &&new URLSearchParams(globalThis.location?.search??'').get('g02MemoDecor')==='1';
  const g02MemoKey=g02MemoOn?JSON.stringify([width,height,view.zoom,view.centerChunkX,
    view.centerChunkY,view.panX,view.panZ,adultHeight,terrainPainter!.decorationRevision(),
    clearance.map(c=>[c.x,c.y,c.radius])]):'';
  const g02Previous=g02MemoOn?g02DecorationMemo.get(terrainPainter!):undefined;
  const g02Accounting=(globalThis as any).__g02MemoAccounting;
  if(g02Previous?.terrain===terrain&&g02Previous.key===g02MemoKey){
    for(const item of g02Previous.items)items.push(item);
    if(g02Accounting)g02Accounting.hit++;
  }else{
    if(g02Accounting&&g02MemoOn)g02Accounting.miss++;
'''+a)
a='  for(const trace of visibleHumanTraces(terrain)){\n    if(trace.kind!==\'Facility\' ||'
s=once(s,a,'''    if(g02MemoOn)g02DecorationMemo.set(terrainPainter!,{terrain,key:g02MemoKey,items:items.slice()});
  }
'''+a)
p.write_text(s)
