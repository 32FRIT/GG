from PIL import Image, ImageDraw, ImageFont
S=Image.open('/tmp/r/sheet_card.png').convert('RGB')
R=Image.open('/tmp/r/final.png').convert('RGB').resize((700,945),Image.LANCZOS)
# standalone preview at 2x
R.resize((1400,1890),Image.LANCZOS).save('/downloads/gg-yamal-special-preview.png')
# comparison: sheet | preview
W,H=700,945
out=Image.new('RGB',(W*2+60,H+56),(8,10,16))
out.paste(S,(20,46)); out.paste(R,(W+40,46))
d=ImageDraw.Draw(out)
try:
    f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',20)
except: f=None
d.text((20,14),'SPC-FINAL10 (sheet)',fill=(255,240,200),font=f)
d.text((W+40,14),'GG card preview (code render)',fill=(255,240,200),font=f)
out.save('/downloads/gg-yamal-special-compare.png')
print(out.size)
