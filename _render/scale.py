import numpy as np
from PIL import Image
S=Image.open('/tmp/r/sheet_card.png').convert('L')
R=Image.open('/tmp/r/ren_card.png').convert('L')
def grad(a):
    a=a.astype(np.float32); gy,gx=np.gradient(a); g=np.hypot(gx,gy); return g-g.mean()
regions={'rating':(0.15,0.34,0.19,0.32),'pos':(0.15,0.42,0.31,0.43),
         'name':(0.20,0.80,0.63,0.73),'stats':(0.25,0.75,0.69,0.80),
         'logos':(0.30,0.70,0.78,0.89)}
for k,(x0,x1,y0,y1) in regions.items():
    bx=(int(x0*700),int(y0*945),int(x1*700),int(y1*945))
    A=grad(np.asarray(S.crop(bx)))
    best=None
    for s in np.arange(0.80,1.21,0.02):
        crop=R.crop(bx)
        w,h=crop.size
        c2=crop.resize((int(w*s),int(h*s)),Image.LANCZOS)
        canvas=Image.new('L',(w,h),0)
        canvas.paste(c2,((w-c2.width)//2,(h-c2.height)//2))
        B=grad(np.asarray(canvas))
        H=h*2; W=w*2
        f=np.fft.irfft2(np.fft.rfft2(A,(H,W))*np.conj(np.fft.rfft2(B,(H,W))),(H,W))
        k2=np.unravel_index(np.argmax(f),f.shape)
        dy=k2[0] if k2[0]<=h else k2[0]-H
        dx=k2[1] if k2[1]<=w else k2[1]-W
        if best is None or f.max()>best[0]: best=(f.max(),s,dx,dy)
    print('%-7s scale %.2f  shift dx %+d (%.2f cqw) dy %+d (%.2f%%)'%(k,best[1],best[2],best[2]/700*100,best[3],best[3]/945*100))
