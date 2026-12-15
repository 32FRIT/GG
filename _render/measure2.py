import numpy as np
from PIL import Image
notext = np.asarray(Image.open('/tmp/r/notext.png').convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
def mask(img):
    a = np.asarray(Image.open(img).convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
    d = np.abs(a-notext).sum(2)
    return d>45
regions = {
 '91':   (0.10,0.34,0.16,0.34),
 'RW':   (0.10,0.40,0.30,0.42),
 'RM':   (0.68,0.94,0.15,0.28),
 'name': (0.12,0.90,0.55,0.68),
 'stat1':(0.26,0.36,0.68,0.79),
 'stat4':(0.60,0.72,0.68,0.79),
 'logos':(0.28,0.72,0.76,0.88),
}
for nm,img in (('SHEET','/tmp/r/sheet_card.png'),('RENDER','/tmp/r/ren_card.png')):
    m = mask(img); print('==',nm)
    for k,(x0,x1,y0,y1) in regions.items():
        sub = m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
        ys,xs = np.where(sub)
        if len(ys)<30: print('  %-6s none'%k); continue
        print('  %-6s x %.3f..%.3f (w %.3f)  y %.3f..%.3f (h %.3f)'%(k,
          (xs.min()+x0*700)/700,(xs.max()+x0*700)/700,(xs.max()-xs.min())/700,
          (ys.min()+y0*945)/945,(ys.max()+y0*945)/945,(ys.max()-ys.min())/945))
