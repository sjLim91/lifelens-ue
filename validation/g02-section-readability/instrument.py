from pathlib import Path
p=Path('repo/web/src/render/field-observer-renderer.ts')
s=p.read_text()
a='  items.sort((a,b)=>a.depth-b.depth||a.x-b.x);'
assert s.count(a)==1
s=s.replace(a,a+'''
  // QA: an alternate terrain reading, not a new default overlay.
  const qaSection=new URLSearchParams(location.search).get('qasection')==='1';
  const section=(globalThis as any).__qaTerrainCrossSection;
  const trace:Array<{x:number;y:number;height:number;dry:boolean;point:{x:number;y:number}}>=[];
  if(qaSection&&section&&view.zoom<1.55){
    for(let n=-12;n<=12;n++){
      const x=section.x+section.u-.5,y=section.y+section.v-.5+n*3/32;
      const cx=Math.floor(x+.5),cy=Math.floor(y+.5),c=terrainLookup(cx,cy);
      if(!c){trace.splice(0);break;}
      const h=coreSample(cx,cy,x-cx+.5,y-cy+.5);
      if(typeof h!=='number'||!Number.isFinite(h)){trace.splice(0);break;}
      const p=screen(x,y,sample(cx,cy,x-cx+.5,y-cy+.5));
      const dry=c.waterKind==='None'&&!c.waterFootprintLinear&&!(Number(c.waterFootprintRadiusCells)>0);
      trace.push({x,y,height:h,dry,point:p});
    }
    if(trace.length===25){
      ctx.save();ctx.lineCap='round';ctx.lineWidth=1.1*ratio;
      for(let n=1;n<trace.length;n++){
        if(!trace[n-1].dry||!trace[n].dry)continue;
        if(n%4===0)continue;
        const a=trace[n-1].point,b=trace[n].point;
        ctx.strokeStyle='rgba(252,222,164,.62)';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
      ctx.restore();
    }
  }
  (globalThis as any).__qaFieldSection={section,trace};
''')
hook='  return result;\n}\n\nconst realFieldCanopy='
assert s.count(hook)==1
s=s.replace(hook,'''
  if(trace.length===25){
    const scale=ratio,screenW=width/scale;
    const panelW=Math.min(340,screenW-22),panelH=106;
    const chart={x:12,y:34,w:panelW-24,h:48},panelX=screenW-panelW-12,panelY=12;
    const observed=trace.map(p=>p.height),lo=Math.min(...observed),hi=Math.max(...observed);
    const bottom=chart.y+chart.h;
    const yAt=(n:number)=>bottom-chart.h*(.09+.82*(trace[n].height-lo)/Math.max(.015,hi-lo));
    ctx.save();ctx.scale(scale,scale);ctx.translate(panelX,panelY);
    ctx.beginPath();ctx.roundRect(0,0,panelW,panelH,10);
    ctx.fillStyle='rgba(24,33,30,.94)';ctx.fill();
    ctx.strokeStyle='rgba(230,222,196,.32)';ctx.lineWidth=1;ctx.stroke();
    ctx.font='600 13px sans-serif';ctx.fillStyle='#fff1d2';ctx.textAlign='left';ctx.fillText('지형 단면',12,19);
    ctx.font='10px sans-serif';ctx.fillStyle='#aab7ac';ctx.textAlign='right';ctx.fillText('실제 지형 · 상대 높이',panelW-12,19);
    const px=(n:number)=>chart.x+n*chart.w/24;
    ctx.beginPath();ctx.moveTo(px(0),bottom);
    for(let n=0;n<25;n++)ctx.lineTo(px(n),yAt(n));
    ctx.lineTo(px(24),bottom);ctx.closePath();ctx.fillStyle='#46574a';ctx.fill();
    ctx.beginPath();ctx.moveTo(px(0),yAt(0));
    for(let n=1;n<25;n++)ctx.lineTo(px(n),yAt(n));
    ctx.strokeStyle='#e7c891';ctx.lineWidth=2;ctx.lineJoin='round';ctx.stroke();
    ctx.beginPath();ctx.moveTo(px(12),yAt(12)+4);ctx.lineTo(px(12),bottom);ctx.strokeStyle='#88aa9b';ctx.lineWidth=1;ctx.stroke();
    ctx.beginPath();ctx.arc(px(12),yAt(12),3,0,Math.PI*2);ctx.fillStyle='#f6dcab';ctx.fill();
    ctx.font='10px sans-serif';ctx.fillStyle='#b9c6ba';
    ctx.textAlign='left';ctx.fillText('북',12,97);
    ctx.textAlign='center';ctx.fillText('관찰점',panelW/2,97);
    ctx.textAlign='right';ctx.fillText('남',panelW-12,97);
    ctx.restore();
  }
  return result;
}

const realFieldCanopy=''')
p.write_text(s)
