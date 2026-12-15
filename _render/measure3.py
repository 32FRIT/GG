import numpy as np
from PIL import Image
notext = np.asarray(Image.open('/tmp/r/notext.png').convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
regions = {
 '91':   (0.13,0.34,0.17,0.315),
 'RW':   (0.13,0.40,0.315,0.42),
 'RM':   (0.70,0.92,0.16,0.28),
 'name': (0.15,0.85,0.56,0.67),
 'stat1':(0.28,0.36,0.69,0.78),
 'stat4':(0.62,0.72,0.69,0.78),
 'logos':(0.30,0.70,0.77,0.87),
}
def bbox(m, x0,x1,y0,y1):
    sub = m[int(y0*945):int(y1*945), int(x0*700):int(x1*700)]
    ys,xs = np.where(sub)
    if len(ys)<25: return None
    return ((xs.min()+x0*700)/700,(xs.max()+x0*700)/700,(ys.min()+y0*945)/945,(ys.max()+y0*945)/945)
def show(nm, m):
    print('==',nm)
    for k,(x0,x1,y0,y1) in regions.items():
        b=bbox(m,x0,x1,y0,y1)
        if not b: print('  %-6s none'%k); continue
        print('  %-6s x %.3f..%.3f w %.3f | y %.3f..%.3f h %.3f'%(k,b[0],b[1],b[1]-b[0],b[2],b[3],b[3]-b[2]))
# render: diff vs notext
r = np.asarray(Image.open('/tmp/r/ren_card.png').convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
show('RENDER', np.abs(r-notext).sum(2)>45)
# sheet: gold text mask
s = np.asarray(Image.open('/tmp/r/sheet_card.png').convert('RGB').resize((700,945),Image.LANCZOS)).astype(int)
R,G,B = s[:,:,0],s[:,:,1],s[:,:,2]
gold = (R>150)&(G>115)&(B<150)&(R-B>50)
show('SHEET', gold)
