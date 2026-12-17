import sys
from PIL import Image, ImageDraw
sheet = Image.open('/downloads/yamal-vs-sheet-9a058ec7.png').convert('RGB')
left = sheet.crop((0,0,660,1069))
c1 = left.crop((13,29,638,873))   # sheet card box (aspect 700x945)
c2 = Image.open(sys.argv[1]).convert('RGB')  # render canvas == card box
H=1000
def fit(im):
    return im.resize((int(im.width*H/im.height),H), Image.LANCZOS)
a=fit(c1); b=fit(c2)
out=Image.new('RGB',(a.width+b.width+30,H+30),(0,0,0))
out.paste(a,(0,30)); out.paste(b,(a.width+30,30))
d=ImageDraw.Draw(out); d.text((8,8),'SHEET',fill=(255,255,255)); d.text((a.width+38,8),'RENDER',fill=(255,255,255))
out.save('/tmp/r/cmp1.png'); print(out.size)
