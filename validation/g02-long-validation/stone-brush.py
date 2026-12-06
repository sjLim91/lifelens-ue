"""시각 검토 전용. 기존 암반의 선택·높이·경계는 보존하고, 반복되는 암반 안료만 교체한다."""
from pathlib import Path
from runpy import run_path
run_path(str(Path(__file__).with_name('core-weather-visual.py')))
p=Path('repo/web/src/render/field-terrain-compositor.ts')
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,(a,s.count(a))
 s=s.replace(a,b)
change("    const sculpt=rockMode==='2';", """    const sculpt=rockMode==='2';
    const brush=typeof location!=='undefined'&&new URLSearchParams(location.search).get('qaStoneBrush')==='1';
    const brushStats=(globalThis as any).__qaStoneBrushStats;
    if(brushStats)brushStats.textures++;
""")
a=s.index('          const warp=terrainPigment(gx*3.1,gy*3.1,salt^661);')
b=s.index('          artR+=(faceR-r-pigment)*weight;',a)
original=s[a:b].replace('let faceR=143+grain+warp*12,faceG=131+grain+warp*10,faceB=110+grain*.91+warp*7;',
                           'faceR=143+grain+warp*12;faceG=131+grain+warp*10;faceB=110+grain*.91+warp*7;')
s=s[:a]+'''          let faceR:number,faceG:number,faceB:number;
          if(brush&&sculpt){
            // Broad uneven brush patches stay locked to world coordinates.
            // Mix two crossed scales and break the tiny seams with a separate
            // mask instead of stamping visible repeated polygon edges.
            const along=gx*.819+gy*.574,cross=gy*.819-gx*.574;
            const shear=terrainPigment(along*2.25,cross*2.75,salt^6681);
            const primary=terrainPigment(along*3.65+shear*.89,cross*5.3,salt^2927);
            const broken=terrainPigment(along*10.7-shear*2.31,cross*8.1+primary*.61,salt^9781);
            const seam=terrainPigment(along*13.7+primary*1.87,cross*10.2-shear*.91,salt^149);
            const fragment=smooth((terrainPigment(along*7.2,cross*6.4,salt^89)-.13)/.19);
            const cleft=(1-smooth(Math.abs(seam)*17))*fragment;
            const fine=terrainPigment(along*39.2,cross*35.9,salt^5781);
            const shade=27*primary+13*broken+8*fine-11*cleft;
            faceR=143+shade+shear*15;faceG=132+shade*.94+shear*10;faceB=112+shade*.84+shear*4;
            if(brushStats){brushStats.texels++;brushStats.weight+=weight;}
          }else{
'''+''.join(' '+line+'\n' for line in original.splitlines())+'''          }
'''+s[b:]
p.write_text(s)
