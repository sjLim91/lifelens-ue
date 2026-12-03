import json, math
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
D=Path('results')
out=Image.new('RGB',(824,730),'#1e2d27');draw=ImageDraw.Draw(out)
font=lambda n:ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',n,index=1)
for i,v in enumerate(('base','adaptive')):
 shot=Image.open(D/f'g02-projected-ridge-image-2-{v}-close.png').convert('RGB')
 shot=shot.resize((412,915),Image.Resampling.LANCZOS).crop((0,166,412,551))
 out.paste(shot,(i*412,30));draw.text((i*412+12,6),('기존 화면','실제 높이를 세분화한 시험')[i],font=font(15),fill='#fff8e9')
data=json.loads((D/'g02-projected-ridge-pair-local.json').read_text())
a,b=[e['metrics']['close']['section'] for e in data['entries'] if e['label']=='ridge']
def xs(v):return [r for r in v['rows'] if r[0]=='x' and r[-1]]
def tx(d):return 64+(d+4)*86
def ty(v):return 659-(v-.815)*1800
draw.text((46,435),"같은 능선을 가로지르는 높이 단면",font=font(20),fill='#fff8e9')
for y in (.82,.84,.86,.88,.90):
 draw.line((64,ty(y),752,ty(y)),fill='#52665c')
 draw.text((25,ty(y)-7),f"{y:.2f}",font=font(12),fill='#e3ebd8')
for j in range(-4,5):
 x=tx(j);draw.line((x,ty(.82),x,ty(.82)+5),fill='#bec9bf')
def line(x,y,color,width):
 points=[(tx(r[1]),ty(r[y])) for r in x];draw.line(points,fill=color,width=width)
line(xs(a),3,'#e59b78',4)
line(xs(a),2,'#e9e1a8',5)
for r in xs(b):
 x,y=tx(r[1]),ty(r[3]);draw.ellipse((x-3.5,y-3.5,x+3.5,y+3.5),fill='#89d9ce')
draw.text((62,684),"주황: 기존 표시",font=font(14),fill='#e59b78')
draw.text((235,684),"노랑: Core 높이",font=font(14),fill='#e9e1a8')
draw.text((422,684),"청록: 시험 표시 (Core 높이와 일치)",font=font(14),fill='#89d9ce')
out.save('g02-projection-delivery/g02-projected-ridge-figure.jpg',quality=86,optimize=True)
