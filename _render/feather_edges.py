import sys, numpy as np
from PIL import Image
N=14
def feather(p):
    im=Image.open(p).convert('RGBA'); a=np.asarray(im).astype(np.float32)
    W=a.shape[1]; cov=(a[...,3]>128).mean(0)
    ramp=np.ones(W,dtype=np.float32)
    if cov[0]>0.15: ramp[:N]=np.linspace(0,1,N)**0.85
    if cov[-1]>0.15: ramp[-N:]=np.linspace(1,0,N)**0.85
    a[...,3]=a[...,3]*ramp[None,:]
    Image.fromarray(a.clip(0,255).astype(np.uint8)).save(p)
    return round(float(cov[0]),2), round(float(cov[-1]),2)
for p in sys.argv[1:]:
    l,r=feather(p); print(p,'L',l,'R',r)
