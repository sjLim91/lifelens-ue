"""Test only: check each existing contraction fallback without touching input or drawing."""
from pathlib import Path
p=Path('repo/web/src/observer-engine.ts')
s=p.read_text()
a='      const qaEligible=qaSingleZoom&&zoomAnchor&&qaDelta&&before&&qaGuess&&worldSession&&'
assert s.count(a)==1
s=s.replace(a,'''      let qaContractionIndex:number|null=null;
      if(next.zoom<qaZoomBefore&&zoomAnchor){
        const q=globalThis as any, details=q.__qaContractionGuards??=[];
        const stable=!!(worldSession&&!worldViewOccluded&&!document.hidden&&fieldRenderer?.qaCanUsePriorGround(terrain));
        const within=!!qaDelta&&Math.trunc((localPanX+qaDelta.x)/qaUnits)===0&&Math.trunc((localPanZ+qaDelta.z)/qaUnits)===0;
        qaContractionIndex=details.length;
        details.push({from:qaZoomBefore,to:next.zoom,anchor:[zoomAnchor.x,zoomAnchor.y],ga:!!qaGuess,stable,within,
          scale:WORLD_GRID_CONTRACT.gridCellsPerChunk/qaUnits});
      }
'''+a)
a='history.push({from:qaZoomBefore,to:zoom,before,guess:qaGuess,actual:after,guessMs:qaGuessMs,'
assert s.count(a)==1
p.write_text(s.replace(a,a.replace('history.push({','history.push({contractionIndex:qaContractionIndex,')))
