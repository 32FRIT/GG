import numpy as np
from PIL import Image
def gold(a):
    R,G,B=a[:,:,0].astype(int),a[:,:,1].astype(int),a[:,:,2].astype(int)
    return (R>190)&(G>155)&(B<175)&((G-B)>35)
def rowprof(a,x0,x1,y0,y1,step=1):
    m=gold(a)[:, int(x0*700):int(x1*700)]
    out=[]
    for y in range(int(y0*945),int(y1*945),step):
        c=m[y].sum()
        out.append((y/945, c))
    return out
def show(nm,a,x0,x1,y0,y1):
    print('--',nm,'band x %.2f-%.2f'%(x0,x1))
    pr=rowprof(a,x0,x1,y0,y1)
    mx=max(c for _,c in pr) or 1
    for y,c in pr:
        bar='#'*int(40*c/mx)
        if c>3: print('   %.3f %4d %s'%(y,c,bar))
for nm,p in (('SHEET','/tmp/r/sheet_card.png'),('RENDER','/tmp/r/ren_card.png')):
    a=np.asarray(Image.open(p).convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
    show(nm,a,0.20,0.80,0.53,0.68)
    show(nm,a,0.25,0.75,0.66,0.80)
    show(nm,a,0.30,0.70,0.78,0.90)
