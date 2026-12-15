import numpy as np
from PIL import Image
def g(a,thr=(150,115,25)):
    R,G,B=a[:,:,0].astype(int),a[:,:,1].astype(int),a[:,:,2].astype(int)
    return (R>thr[0])&(G>thr[1])&((G-B)>thr[2])
def rows(m,x0,x1,y0,y1):
    sub=m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    return sub.sum(1)
def cols(m,x0,x1,y0,y1):
    sub=m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    return sub.sum(0)
def extent(m,x0,x1,y0,y1,axis,minc=3):
    sub=m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    if axis=='y':
        v=sub.sum(1); base=int(y0*945); sc=945
    else:
        v=sub.sum(0); base=int(x0*700); sc=700
    idx=np.where(v>minc)[0]
    if len(idx)==0: return None
    return (base+idx[0])/sc,(base+idx[-1])/sc
for nm,p in (('SHEET','/tmp/r/sheet_card.png'),('RENDER','/tmp/r/ren_card.png')):
    a=np.asarray(Image.open(p).convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
    m=g(a)
    print('==',nm)
    for k,(x0,x1,y0,y1) in {'name':(0.18,0.82,0.52,0.68),'rating':(0.155,0.335,0.17,0.32),
                            'pos':(0.155,0.40,0.315,0.43),'stats':(0.25,0.75,0.66,0.80),
                            'logos':(0.30,0.70,0.78,0.90)}.items():
        ey=extent(m,x0,x1,y0,y1,'y'); ex=extent(m,x0,x1,y0,y1,'x')
        print('  %-6s y %s  x %s'%(k,('%.3f..%.3f'%ey) if ey else None,('%.3f..%.3f'%ex) if ex else None))
