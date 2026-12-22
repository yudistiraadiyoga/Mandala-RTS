import json, random, sys
from PIL import Image, ImageDraw, ImageFont
s=open('game/src/data/map.js').read(); d=json.loads(s[s.index('{'):s.rindex('}')+1])
W,H=d['w'],d['h']; sc=0.5
im=Image.new('RGB',(int(W*sc),int(H*sc)),(170,200,215)); dr=ImageDraw.Draw(im)
for poly in d['land']:
    for k,r in enumerate(poly):
        pts=[(r[i]*sc,r[i+1]*sc) for i in range(0,len(r),2)]
        if len(pts)>2: dr.polygon(pts, fill=(225,215,180) if k==0 else (170,200,215))
random.seed(3); col={}
byid={p['id']:p for p in d['provinces']}
for p in d['provinces']:
    o=p['owner'] or '_w'
    if o not in col: col[o]=(random.randint(60,230),random.randint(60,230),random.randint(60,230)) if o!='_w' else (150,150,150)
    for poly in p['poly']:
        for k,r in enumerate(poly):
            pts=[(r[i]*sc,r[i+1]*sc) for i in range(0,len(r),2)]
            if len(pts)>2: dr.polygon(pts, fill=col[o] if k==0 else (170,200,215), outline=(40,40,40))
for a,b in d['adj']:
    A,B=byid[a],byid[b]; dr.line([(A['ax']*sc,A['ay']*sc),(B['ax']*sc,B['ay']*sc)],fill=(0,0,0),width=1)
for a,b in d['sea']:
    A,B=byid[a],byid[b]; dr.line([(A['ax']*sc,A['ay']*sc),(B['ax']*sc,B['ay']*sc)],fill=(0,60,200),width=2)
f=ImageFont.load_default()
for p in d['provinces']:
    dr.text((p['ax']*sc+3,p['ay']*sc-5),p['id'],fill=(0,0,0),font=f)
im.save(sys.argv[1] if len(sys.argv)>1 else '/tmp/map_preview.png')
print(im.size)
