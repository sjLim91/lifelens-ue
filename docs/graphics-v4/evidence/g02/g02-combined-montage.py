from PIL import Image, ImageDraw
from pathlib import Path
# Actual paused browser frames. Labels identify columns and variants, outside screenshots.
def montage(seed,width,variants):
    roles=('wide','mid','close')
    images={(a,b):Image.open(f'results/g02-proof-exact-{seed}-{width}-{a}-{b}.jpg').convert('RGB') for a in variants for b in roles}
    w,h=212,476
    for p in images.values(): p.thumbnail((w,h))
    inset=10
    height=max(p.height for p in images.values())+24
    output=Image.new('RGB',(w*len(roles)+inset*4,height*len(variants)+inset),'#182522')
    draw=ImageDraw.Draw(output)
    titles={'wide':'WIDE 0.88','mid':'MID 2.3','close':'CLOSE 3.6'}
    for i,a in enumerate(variants):
        for j,b in enumerate(roles):
            p=images[a,b]
            x=inset+j*(w+inset);y=height*i
            draw.text((x+4,y+5), a.upper()+' · '+titles[b],fill='#e4eddd')
            output.paste(p,(x+(w-p.width)//2,y+24))
    output.save(f'g02-combined-delivery/g02-combined-seed-{seed}.jpg',quality=72,optimize=True)
for seed in ('2','8'):montage(seed,412,('base','worker'))
