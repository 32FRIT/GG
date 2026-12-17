import numpy as np
from PIL import Image
def lum(a): return a.mean(2)
def band(a,y0,y1,x0,x1,thr):
    L=lum(a)
    sub=L[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    m=sub>thr
    ys,xs=np.where(m)
    if len(ys)<20: return None
    return ((xs.min()+x0*700)/700,(xs.max()+x0*700)/700,(ys.min()+y0*945)/945,(ys.max()+y0*945)/945)
tests=[('name',0.545,0.650,0.12,0.88,150),('stats',0.655,0.790,0.22,0.78,150),
       ('logos',0.790,0.885,0.28,0.72,110),('rating',0.165,0.310,0.150,0.360,170),
       ('pos',0.315,0.420,0.150,0.420,150)]
for nm,p in (('SHEET','/tmp/r/sheet_card.png'),('RENDER','/tmp/r/ren_card.png')):
    a=np.asarray(Image.open(p).convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
    print('==',nm)
    for k,y0,y1,x0,x1,t in tests:
        b=band(a,y0,y1,x0,x1,t)
        print('  %-6s'%k, ('x %.3f..%.3f w %.3f | y %.3f..%.3f h %.3f'%(b[0],b[1],b[1]-b[0],b[2],b[3],b[3]-b[2])) if b else 'none')
