from PIL import Image,ImageOps,ImageDraw,ImageFont
from pathlib import Path
w,h,g=280,330,24
W=w*2+g*3
H=100+(h+40)*3+12
out=Image.new("RGB",(W,H),'#102017')
d=ImageDraw.Draw(out)
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
F=lambda sz:ImageFont.truetype(font,sz,index=1)
d.text((24,16),'3.6배 암반 질감 비교',font=F(24),fill='#ecf3e9')
d.text((24,60),'기존 화면',font=F(17),fill='#b7cfb2')
d.text((w+2*g,60),'가파른 암반에 결을 넣은 후보',font=F(17),fill='#b7cfb2')
for n,(sid,name) in enumerate([('ridge','능선'),('valley','골짜기'),('water','물길')]):
 y=92+(h+40)*n
 d.text((g,y),name,font=F(15),fill='#e0eadf')
 for i,k in enumerate(('base','grain')):
  p=Path(f'results/strata-{sid}-{k}.png')
  im=Image.open(p).convert("RGB")
  out.paste(ImageOps.fit(im,(w,h),centering=(.5,.49)),(g+i*(w+g),y+26))
out.save('strata-evidence/g02-rock-grain-comparison.jpg',quality=83,optimize=True)
