import numpy as np
from PIL import Image

def load(p, box=None):
    im = Image.open(p).convert('RGB')
    if box: im = im.crop(box)
    return np.asarray(im).astype(int), im

def crest(a, top_frac=0.35):
    h,w,_ = a.shape
    sub = a[:int(h*top_frac)]
    R,G,B = sub[:,:,0],sub[:,:,1],sub[:,:,2]
    m = (G>90)&(G>R+25)&(G>B+10)
    ys,xs = np.where(m)
    if len(ys)==0: return None
    return (xs.min(),ys.min(),xs.max(),ys.max(), w, h)

def tip(a, bottom_frac=0.85):
    h,w,_ = a.shape
    y0=int(h*bottom_frac)
    sub=a[y0:]
    lum = sub.sum(2)
    ys,xs = np.where(lum>150)
    if len(ys)==0: return None
    i = ys.argmax()
    return (xs[i], ys[i]+y0, w, h)

sheet = load('/downloads/yamal-vs-sheet-9a058ec7.png',(0,0,660,1069))[0]
ren = load('/tmp/r/base.png')[0]
for name,a in (('sheet',sheet),('render',ren)):
    print(name, 'shape', a.shape, 'crest', crest(a), 'tip', tip(a))
