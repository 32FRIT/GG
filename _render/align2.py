import numpy as np
from PIL import Image

def grad(im):
    a = np.asarray(im.convert('L')).astype(np.float32)
    gy,gx = np.gradient(a); g = np.hypot(gx,gy); g -= g.mean()
    return g

sheet = grad(Image.open('/downloads/yamal-vs-sheet-9a058ec7.png').crop((0,0,660,1069)))
base = Image.open('/tmp/r/base.png').convert('L')

def best(tmpl, img):
    H = tmpl.shape[0]+img.shape[0]; W = tmpl.shape[1]+img.shape[1]
    T = np.fft.rfft2(tmpl,(H,W)); I = np.fft.rfft2(img,(H,W))
    c = np.fft.irfft2(I*np.conj(T),(H,W))
    k = np.unravel_index(np.argmax(c), c.shape)
    # peak -> translation
    dy = k[0] if k[0] <= tmpl.shape[0] else k[0]-H
    dx = k[1] if k[1] <= tmpl.shape[1] else k[1]-W
    return c.max(), dx, dy

res=[]
for s in np.arange(0.36,0.56,0.01):
    w,h = int(base.width*s), int(base.height*s)
    t = grad(base.resize((w,h), Image.LANCZOS))
    sc,dx,dy = best(t, sheet)
    res.append((sc,s,dx,dy,w,h))
res.sort(reverse=True)
for r in res[:5]: print('score %.1f scale %.2f dx %d dy %d size %dx%d'%r)
