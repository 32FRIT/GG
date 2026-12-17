import numpy as np
from PIL import Image
def gold(a):
    R,G,B=a[:,:,0],a[:,:,1],a[:,:,2]
    return (R>175)&((G-B)>50)&((R-B)>65)&(G>130)
tests=[('rating',0.140,0.360,0.160,0.315),('pos',0.140,0.430,0.315,0.425),
       ('name',0.150,0.870,0.540,0.660),('stats',0.240,0.760,0.655,0.790),
       ('logos',0.280,0.720,0.790,0.890)]
for nm,p in (('SHEET','/tmp/r/sheet_card.png'),('RENDER','/tmp/r/ren_card.png')):
    a=np.asarray(Image.open(p).convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
    m=gold(a)
    Image.fromarray((m*255).astype('uint8')).save(f'/tmp/r/mask_{nm}.png')
    print('==',nm)
    for k,x0,x1,y0,y1 in tests:
        sub=m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
        ys,xs=np.where(sub)
        if len(ys)<25: print('  %-6s none'%k); continue
        print('  %-6s x %.3f..%.3f w %.3f | y %.3f..%.3f h %.3f'%(k,(xs.min()+x0*700)/700,(xs.max()+x0*700)/700,(xs.max()-xs.min())/700,(ys.min()+y0*945)/945,(ys.max()+y0*945)/945,(ys.max()-ys.min())/945))
