from PIL import Image, ImageDraw
S=Image.open('/tmp/r/sheet_card.png').convert('RGB')
R=Image.open('/tmp/r/ren_card.png').convert('RGB')
y0,y1=0.50,0.95
box=(0,int(y0*945),700,int(y1*945))
z=1.6
panels=[]
for im,lab in ((S,'SHEET'),(R,'RENDER')):
    c=im.crop(box); c=c.resize((int(c.width*z),int(c.height*z)),Image.LANCZOS)
    panels.append(c)
W=panels[0].width; H=panels[0].height
out=Image.new('RGB',(W*2+60,H+20),(0,0,0))
out.paste(panels[0],(0,20)); out.paste(panels[1],(W+60,20))
d=ImageDraw.Draw(out)
d.text((5,4),'SHEET',fill=(255,255,0)); d.text((W+65,4),'RENDER',fill=(255,255,0))
for pct in range(50,96,1):
    yy=20+(pct/100*945-int(y0*945))*z
    col=(255,0,0) if pct%5==0 else (70,40,40)
    d.line([(0,yy),(out.width,yy)],fill=col,width=1)
    if pct%5==0:
        d.text((W+20,yy-6),str(pct),fill=(255,255,255))
out.save('/downloads/ruler.png'); print(out.size)
