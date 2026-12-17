import numpy as np
from PIL import Image
from collections import deque
S=np.asarray(Image.open('/tmp/r/sheet_card.png').convert('RGB')).astype(int)
R=np.asarray(Image.open('/tmp/r/ren_card.png').convert('RGB')).astype(int)
d=np.abs(S-R).sum(2)
m=d>110
# downsample 2x by OR
h,w=m.shape
m2=m[:h//2*2,:w//2*2].reshape(h//2,2,w//2,2).any(axis=(1,3))
lab=np.zeros(m2.shape,int); cur=0; comps=[]
H,W=m2.shape
for y in range(H):
    for x in range(W):
        if m2[y,x] and not lab[y,x]:
            cur+=1; q=deque([(y,x)]); lab[y,x]=cur; ys=[];xs=[]
            while q:
                cy,cx=q.popleft(); ys.append(cy); xs.append(cx)
                for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                    ny,nx=cy+dy,cx+dx
                    if 0<=ny<H and 0<=nx<W and m2[ny,nx] and not lab[ny,nx]:
                        lab[ny,nx]=cur; q.append((ny,nx))
            if len(ys)>40:
                comps.append((len(ys),min(xs)*2/w,max(xs)*2/w,min(ys)*2/h,max(ys)*2/h))
comps.sort(reverse=True)
for c in comps[:18]:
    print('area %5d  x %.3f..%.3f (w %.3f)  y %.3f..%.3f (h %.3f)'%(c[0],c[1],c[2],c[2]-c[1],c[3],c[4],c[4]-c[3]))
