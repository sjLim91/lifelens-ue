from pathlib import Path
p=Path('repo/web/src/render/isometric-canvas-world-renderer.ts')
s=p.read_text()
extra="""// 임시 G01 시험: 현재 그린 지면 네 점을 이용하며 제품 기본 경로는 변경하지 않습니다.
type ScreenPoint={x:number;y:number};
type GroundPatch={screen:ScreenPoint[];world:ScreenPoint[];convex:boolean};
const wedge=(a:ScreenPoint,b:ScreenPoint,c:ScreenPoint)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
function renderedGroundHit(p:ScreenPoint,surfaces:GroundPatch[]):{x:number;z:number}|null {
  for(let i=surfaces.length-1;i>=0;i--){
    const s=surfaces[i];
    const flip=s.screen.some((a,j)=>{
      const b=s.screen[(j+1)%4];
      return (a.y>p.y)!==(b.y>p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x;
    });
    if(!flip)continue;
    let crossings=0;
    for(let j=0;j<4;j++){
      const a=s.screen[j],b=s.screen[(j+1)%4];
      if((a.y>p.y)!==(b.y>p.y) && p.x < (b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)crossings++;
    }
    if(crossings%2===0)continue;
    // 역좌표가 모호한 휘어진 사각형에는 예전 추정 경로를 유지합니다.
    if(!s.convex)return null;
    for(const [a,b,c] of [[0,1,2],[0,2,3]]) {
      const area=wedge(s.screen[a],s.screen[b],s.screen[c]);
      if(Math.abs(area)<1e-8)continue;
      const u=wedge(p,s.screen[b],s.screen[c])/area;
      const v=wedge(s.screen[a],p,s.screen[c])/area;
      const w=1-u-v;
      if(Math.min(u,v,w)<-1e-8)continue;
      return {x:u*s.world[a].x+v*s.world[b].x+w*s.world[c].x,z:u*s.world[a].y+v*s.world[b].y+w*s.world[c].y};
    }
    return null;
  }
  return null;
}
"""
def rep(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
rep('export function paintIsometricWorld(',extra+'\nexport function paintIsometricWorld(')
rep('  continuity: ResidentContinuity,\n): IsometricPaintResult {','  continuity: ResidentContinuity,\n  paintedGround?:GroundPatch[],\n): IsometricPaintResult {')
rep('        polygon([p0, p1, p2, p3], shade(base, light + variation));','''        polygon([p0, p1, p2, p3], shade(base, light + variation));
        if(paintedGround) {
          const screen=[p0,p1,p2,p3];
          const a=(chunk.x+u-.5-options.centerX)*WORLD_GRID_CONTRACT.worldUnitsPerChunk;
          const b=(chunk.y+v-.5-options.centerY)*WORLD_GRID_CONTRACT.worldUnitsPerChunk;
          const stride=d*WORLD_GRID_CONTRACT.worldUnitsPerChunk;
          const winding=screen.map((_,k)=>wedge(screen[k],screen[(k+1)%4],screen[(k+2)%4]));
          const convex=winding.every(n=>n>1e-8)||winding.every(n=>n< -1e-8);
          if(!(screen.every(q=>q.x<0)||screen.every(q=>q.x>width)||screen.every(q=>q.y<0)||screen.every(q=>q.y>height))){
            paintedGround.push({screen,convex,world:[{x:a,y:b},{x:a+stride,y:b},{x:a+stride,y:b+stride},{x:a,y:b+stride}]});
          }
        }''')
rep('    chunks: Set<string>;\n  } | null','    chunks: Set<string>;\n    paintedGround:GroundPatch[];\n  } | null')
rep('    const result = paintIsometricWorld(this.ctx, view, options, this.continuity);','    const paintedGround:GroundPatch[]=[];\n    const result = paintIsometricWorld(this.ctx, view, options, this.continuity,paintedGround);')
rep('      chunks: new Set(terrain.chunks.map(c => c.x + \':\' + c.y)),','      chunks: new Set(terrain.chunks.map(c => c.x + \':\' + c.y)),paintedGround,')
rep('    const { view, sample, chunks } = this.last;','    const { view, sample, chunks, paintedGround } = this.last;\n    const hit=renderedGroundHit(point,paintedGround);\n    this.lastGroundSourceLocal=hit?"painted":"fallback";\n    if(hit)return hit;')
s=s.replace('  private readonly ctx: CanvasRenderingContext2D;', '  private readonly ctx: CanvasRenderingContext2D;\n  lastGroundSourceLocal: string|null=null;')
p.with_name('isometric-painted-ground-local.ts').write_text(s)
