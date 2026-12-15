import numpy as np
from PIL import Image, ImageDraw
notext = np.asarray(Image.open('/tmp/r/notext.png').convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
regions = {
 '91':   (0.145,0.340,0.160,0.315,'gold'),
 'RW':   (0.145,0.400,0.315,0.420,'gold'),
 'RM':   (0.710,0.920,0.155,0.280,'white'),
 'name': (0.200,0.800,0.545,0.665,'gold'),
 'stats':(0.250,0.750,0.660,0.790,'gold'),
 'logos':(0.300,0.700,0.790,0.880,'any'),
}
def bbox(m,x0,x1,y0,y1):
    sub=m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    ys,xs=np.where(sub)
    if len(ys)<25: return None
    return ((xs.min()+x0*700)/700,(xs.max()+x0*700)/700,(ys.min()+y0*945)/945,(ys.max()+y0*945)/945)
def goldmask(a):
    R,G,B=a[:,:,0],a[:,:,1],a[:,:,2]
    return (R>160)&(G>130)&(B<175)&(R-B>40)
def whitemask(a):
    R,G,B=a[:,:,0],a[:,:,1],a[:,:,2]
    return (R>195)&(G>195)&(B>195)
def anymask(a, note):
    return np.abs(a-note).sum(2)>45
for nm,path,note in (('SHEET','/tmp/r/sheet_card.png',None),('RENDER','/tmp/r/ren_card.png',notext)):
    im=Image.open(path).convert('RGB').resize((700,945),Image.LANCZOS)
    a=np.asarray(im).astype(int)
    d=ImageDraw.Draw(im)
    print('==',nm)
    for k,(x0,x1,y0,y1,kind) in regions.items():
        if kind=='gold': m=goldmask(a)
        elif kind=='white': m=whitemask(a)
        else: m=anymask(a,notext)
        b=bbox(m,x0,x1,y0,y1)
        if not b: print('  %-6s none'%k); continue
        print('  %-6s x %.3f..%.3f w %.3f | y %.3f..%.3f h %.3f'%(k,b[0],b[1],b[1]-b[0],b[2],b[3],b[3]-b[2]))
        d.rectangle([b[0]*700,b[2]*945,b[1]*700,b[3]*945],outline=(255,0,255),width=2)
    im.save(f'/tmp/r/box_{nm}.png')
