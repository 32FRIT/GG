from PIL import Image, ImageDraw
zones = {'A':(0.05,0.45,0.13,0.45),'B':(0.10,0.92,0.52,0.80),'C':(0.22,0.78,0.74,0.90)}
S=Image.open('/tmp/r/sheet_card.png').convert('RGB')
R=Image.open('/tmp/r/ren_card.png').convert('RGB')
for k,(x0,x1,y0,y1) in zones.items():
    box=(int(x0*700),int(y0*945),int(x1*700),int(y1*945))
    a=S.crop(box); b=R.crop(box)
    z=3
    a=a.resize((a.width*z,a.height*z),Image.LANCZOS); b=b.resize((b.width*z,b.height*z),Image.LANCZOS)
    out=Image.new('RGB',(a.width*2+30,a.height+24),(0,0,0))
    out.paste(a,(0,24)); out.paste(b,(a.width+30,24))
    d=ImageDraw.Draw(out); d.text((6,6),f'SHEET {k}',fill=(255,255,255)); d.text((a.width+36,6),f'RENDER {k}',fill=(255,255,255))
    # grid every 5% of card
    for pct in range(0,101,5):
        x = (pct/100*700 - box[0])*z
        if 0<=x<out.width: d.line([(x,24),(x,out.height)],fill=(255,0,0) if pct%10==0 else (90,0,0),width=1)
        y = (pct/100*945 - box[1])*z
        if 24<=y<out.height: d.line([(0,y),(out.width,y)],fill=(0,255,0) if pct%10==0 else (0,90,0),width=1)
    out.save(f'/tmp/r/zone{k}.png'); print(k,out.size)
