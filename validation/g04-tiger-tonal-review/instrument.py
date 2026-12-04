from pathlib import Path
def edit(name,a,b):
 p=Path('repo/web/src')/name;s=p.read_text();assert s.count(a)==1,(a,s.count(a));p.write_text(s.replace(a,b))
edit('observer-engine.ts','      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],','''      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],
      qaWildlifeNow:(time:number)=>{
        if(!Number.isFinite(time)||time<0||time>2400||!fieldRenderer)throw Error('invalid wildlife review time');
        (fieldRenderer as any).motionTime=time;drawWorld();
      },''')
edit('render/field-asset-atlas.ts','    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));','''    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));
    if(new URLSearchParams(location.search).has('qaWildlifeReview')){
      const log=((globalThis as any).__qaWildlifeReview??={});
      log[animal.id]={id:animal.id,grid:[animal.gridX,animal.gridY],behavior:animal.behavior,age:animal.ageDays,
        species:animal.species,sex:animal.sex,key,row,direction:frame.direction,clip:frame.clip,
        src:[sheet.naturalWidth,sheet.naturalHeight,cell],center:[x,y],size,phase:frame.phase,
        pin:animal.species==='FreshwaterFish'?fishAnchor:anchor};
    }''')

edit('render/field-asset-atlas.ts','  private readonly wildlifeSheets = new Map<string, HTMLImageElement>();','''  private readonly wildlifeSheets = new Map<string, HTMLImageElement>();
  private readonly qaTigerCells=new Map<string,HTMLCanvasElement>();
''')
edit('render/field-asset-atlas.ts',"""    ctx.drawImage(sheet, frame.direction * cell, row * cell, cell, cell,
      x - size / 2, y - size * (animal.species === 'FreshwaterFish' ? fishAnchor : anchor), size, size);""","""    const style=key==='tiger'&&new URLSearchParams(location.search).get('qaTigerTonal')==='1';
    let tile:HTMLCanvasElement|undefined;
    if(style){
      const id=frame.direction+':'+row;
      tile=this.qaTigerCells.get(id);
      if(!tile){
        tile=document.createElement('canvas');tile.width=cell;tile.height=cell;
        const g=tile.getContext('2d');
        if(g){
          g.filter='contrast(1.24) saturate(1.13) brightness(1.06)';
          g.drawImage(sheet,frame.direction*cell,row*cell,cell,cell,0,0,cell,cell);
          this.qaTigerCells.set(id,tile);
          while(this.qaTigerCells.size>16){const first=this.qaTigerCells.keys().next().value;if(!first)break;this.qaTigerCells.delete(first);}
        }else tile=undefined;
      }else{this.qaTigerCells.delete(id);this.qaTigerCells.set(id,tile);}
    }
    if(tile){
      ctx.drawImage(tile,0,0,cell,cell,x-size/2,y-size*anchor,size,size);
      (globalThis as any).__qaWildlifeReview[animal.id].tone='local-atlas-cell';
    }else ctx.drawImage(sheet, frame.direction * cell, row * cell, cell, cell,
      x - size / 2, y - size * (animal.species === 'FreshwaterFish' ? fishAnchor : anchor), size, size);
""")
