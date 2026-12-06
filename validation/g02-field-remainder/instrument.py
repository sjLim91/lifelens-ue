from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
def add(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b+a)
add('  const result: FieldPaintResult = ','''  const qaProfile=(globalThis as unknown as {__qaFieldRemainder?:Array<Record<string,number>>}).__qaFieldRemainder;
  const qaRow:Record<string,number>|null=qaProfile?{}:null;
  let qaLast=qaRow?performance.now():0;
  const qaMark=(name:string)=>{
    if(!qaRow)return;
    const at=performance.now();
    qaRow[name]=at-qaLast;
    qaLast=at;
  };
''')
for anchor,name in [
 ('  result.chunks=terrainPainter?', 'scene_prepare'),
 ('  // Narrow connected Core water edges;', 'terrain'),
 ('  const floraCacheFlag=', 'water_camps'),
 ('  const livingResidents=', 'decor_facilities'),
 ('  const people=items.filter', 'people_wildlife'),
 ('  // Weather/light is drawn over the world,', 'depth_and_sprites'),
]:
 add(anchor,'  qaMark("'+name+'");\n')
pivot=s.index("  return result;",s.index("  // Weather/light is drawn over the world,"))
s=s[:pivot]+'''  qaMark("atmosphere");
  if(qaRow&&qaProfile&&qaProfile.length<4000){
    qaRow.width=width;
    qaRow.height=height;
    qaRow.items=items.length;
    qaProfile.push(qaRow);
  }
'''+s[pivot:]
p.write_text(s)
