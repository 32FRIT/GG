import numpy as np
from PIL import Image
S=np.asarray(Image.open('/tmp/r/sheet_card.png').convert('L')).astype(np.float32)
R=np.asarray(Image.open('/tmp/r/ren_card.png').convert('L')).astype(np.float32)
def grad(a):
    gy,gx=np.gradient(a); g=np.hypot(gx,gy); return g-g.mean()
regions={'rating':(0.15,0.34,0.19,0.32),'pos':(0.15,0.40,0.31,0.43),
         'name':(0.20,0.80,0.64,0.72),'stats':(0.25,0.75,0.70,0.79),
         'logos':(0.30,0.70,0.79,0.88)}
for k,(x0,x1,y0,y1) in regions.items():
    a=grad(S[int(y0*945):int(y1*945), int(x0*700):int(x1*700)])
    b=grad(R[int(y0*945):int(y1*945), int(x0*700):int(x1*700)])
    H=a.shape[0]*2; W=a.shape[1]*2
    A=np.fft.rfft2(a,(H,W)); B=np.fft.rfft2(b,(H,W))
    c=np.fft.irfft2(A*np.conj(B),(H,W))
    k2=np.unravel_index(np.argmax(c),c.shape)
    dy=k2[0] if k2[0]<=a.shape[0] else k2[0]-H
    dx=k2[1] if k2[1]<=a.shape[1] else k2[1]-W
    print('%-7s sheet-vs-render shift: dx %+d px (%.2f cqw)  dy %+d px (%.2f%%)'%(k,dx,dx/700*100,dy,dy/945*100))
