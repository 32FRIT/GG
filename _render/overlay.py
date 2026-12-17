from PIL import Image, ImageChops, ImageDraw
S = Image.open('/downloads/yamal-vs-sheet-9a058ec7.png').convert('RGB')
sheet = S.crop((25,72,655,922)).resize((700,945), Image.LANCZOS)
ren = Image.open('/tmp/r/r3.png').convert('RGB').resize((700,945), Image.LANCZOS)
sheet.save('/tmp/r/sheet_card.png'); ren.save('/tmp/r/ren_card.png')
blend = Image.blend(sheet, ren, 0.5)
# side by side 2x
W,H=700,945
out = Image.new('RGB',(W*3+40, H+30),(0,0,0))
out.paste(sheet,(0,30)); out.paste(ren,(W+20,30)); out.paste(blend,(W*2+40,30))
d=ImageDraw.Draw(out)
d.text((8,8),'SHEET',fill=(255,255,255)); d.text((W+28,8),'RENDER (HEAD)',fill=(255,255,255)); d.text((W*2+48,8),'BLEND',fill=(255,255,255))
out.save('/tmp/r/ov1.png'); print(out.size)
