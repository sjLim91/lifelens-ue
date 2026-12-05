from pathlib import Path
def edit(name,a,b):
 p=Path('repo/web/src')/name;s=p.read_text();assert s.count(a)==1,(a,s.count(a));p.write_text(s.replace(a,b))
edit('observer-engine.ts','      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],','''      markerProof:()=> (fieldRenderer as any)?.last?.markers??[],
      qaWildlifeAdvance:()=>{worldSession?.runMinutes(1);refresh();},
      qaWildlifeNow:(time:number)=>{
        if(!Number.isFinite(time)||time<0||time>2400||!fieldRenderer)throw Error('invalid wildlife review time');
        (fieldRenderer as any).motionTime=time;drawWorld();
      },''')
edit('render/field-asset-atlas.ts','    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));','''    const row = clip * frames + Math.min(frames - 1, Math.floor(frame.phase * frames));
    if(new URLSearchParams(location.search).has('qaWildlifeReview')){
      const log=((globalThis as any).__qaWildlifeReview??={});
      log[animal.id]={id:animal.id,grid:[animal.gridX,animal.gridY],behavior:animal.behavior,renderedGrid:[frame.gridX,frame.gridY],age:animal.ageDays,
        species:animal.species,sex:animal.sex,key,row,direction:frame.direction,clip:frame.clip,
        src:[sheet.naturalWidth,sheet.naturalHeight,cell],center:[x,y],size,phase:frame.phase,
        pin:animal.species==='FreshwaterFish'?fishAnchor:anchor};
    }''')

edit('render/field-asset-atlas.ts','    ctx.drawImage(sheet, frame.direction * cell, row * cell, cell, cell,','''    const qag=globalThis as any;
    const qaQ=new URLSearchParams(location.search);
    const stored=qaQ.has('qaWildlifeReview')?sessionStorage.getItem('lifeLensQATiger28'):null;
    if(stored){
      const qa=qag.__qaTigerRunRecord??=JSON.parse(stored);
      if(!qag.__qaTigerRunImages){
        qag.__qaTigerRunImages=(qa.images as string[]).map(v=>{const img=new Image();img.onload=()=>{if(!this.disposed)this.onReady();};img.src=v;return img;});
      }
      const match=String(qa.id)===String(animal.id), intended=match&&animal.species==='Tiger'&&frame.clip==='run'&&frame.direction===qa.direction;
      const candidate=(qag.__qaTigerRunImages as HTMLImageElement[])?.[row%frames];
      const loadOK=Boolean(candidate?.complete&&candidate.naturalWidth===80&&candidate.naturalHeight===80);
      const receipt=qag.__qaWildlifeReview?.[animal.id];
      if(receipt)receipt.qa={match,intended,loadOK,requested:qaQ.get('qaTiger28')};
      if(intended&&loadOK){
        ctx.drawImage(candidate,x-size/2,y-size*anchor,size,size);
        if(receipt)receipt.drawSource='tiger28';
        return true;
      }
    }
    ctx.drawImage(sheet, frame.direction * cell, row * cell, cell, cell,''')
