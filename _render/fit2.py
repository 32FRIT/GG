"""fit كروت الأيقونة: عرض الراس عند مستوى العينين (من كشف الوجه) + قمة الشعر من قناة الشفافية."""
import json, sys, os
import numpy as np
from PIL import Image
import cv2
from scipy import ndimage

WIN = dict(top=0.286, height=0.388, width=0.50)
CARD_W, CARD_H = 700, 854
HEAD_W = float(os.environ.get('HEAD_W','110'))
HEAD_TOP_ABS = 355.0
c1 = cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')
c2 = cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_alt2.xml')

def face(path):
    im = Image.open(path).convert('RGBA')
    bg = Image.new('RGBA', im.size, (128,128,128,255))
    g = Image.alpha_composite(bg, im).convert('L')
    W,H = g.size
    sc = 600.0/max(W,H) if max(W,H)>600 else 1.0
    gg = g.resize((int(W*sc),int(H*sc)), Image.LANCZOS) if sc!=1.0 else g
    a = cv2.equalizeHist(np.array(gg))
    for c in (c1,c2):
        f = c.detectMultiScale(a,1.08,5,minSize=(int(a.shape[0]*0.08),)*2)
        if len(f):
            x,y,w,h = sorted(f,key=lambda r:r[2]*r[3],reverse=True)[0]
            return dict(fx=x/sc, fy=y/sc, fw=w/sc, fh=h/sc)
    return None

def fit(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im); al = a[:,:,3] > 40
    lab,n = ndimage.label(al)
    if n == 0: return None
    sizes = ndimage.sum(al,lab,range(1,n+1))
    comp = lab == (int(np.argmax(sizes))+1)
    ys,xs = np.where(comp)
    top = ys.min(); W = im.size[0]
    f = face(path)
    if not f:
        # مفيش وش متعرف عليه: نقدّر خط الكتفين من قفزة العرض، والراس فوقه
        rows = comp.sum(axis=1).astype(float)
        h = ys.max()-top
        shoulder = None
        for y in range(top+int(0.10*h), ys.max()):
            w_here = rows[y]; w_above = rows[max(top,y-int(0.06*h))]
            if w_here > 1.55*max(w_above,1) and w_here > 0.05*W:
                shoulder = y; break
        headH = (shoulder-top) if shoulder else 0.45*h
        band0 = top+int(0.35*headH); band1 = top+int(0.80*headH)
        sub = comp[band0:band1]
        wmax = 0; cxb = None
        for yy in range(sub.shape[0]):
            r = sub[yy]
            if not r.any(): continue
            # أطول مقطع متصل
            idx = np.where(r)[0]
            splits = np.where(np.diff(idx)>1)[0]
            segs = np.split(idx, splits+1)
            seg = max(segs, key=len)
            if len(seg)>wmax: wmax=len(seg); cxb=int(seg[0]+seg[-1])//2
        if wmax>0:
            f = dict(fx=cxb-wmax/2, fy=top+0.0, fw=wmax, fh=headH)
            f['_est']=True
    if f:
        if f.get('_est'):
            eye_y = int(round(f['fy'] + 0.55*f['fh']))
            cx = int(round(f['fx'] + f['fw']/2))
        else:
            eye_y = int(round(f['fy'] + 0.42*f['fh']))
            cx = int(round(f['fx'] + f['fw']/2))
    else:
        band = ys[ys <= top + 0.25*(ys.max()-top)]
        cx = int(round(xs[(ys<=top+0.25*(ys.max()-top))].mean()))
        eye_y = int(round(top + 0.22*(ys.max()-top)))
    row = comp[max(0,min(eye_y, comp.shape[0]-1))]
    if not row[cx]:
        near = np.where(row)[0]
        if len(near)==0: return None
        cx = int(near[np.argmin(np.abs(near-cx))])
    x0 = cx
    while x0>0 and row[x0-1]: x0-=1
    x1 = cx
    while x1<len(row)-1 and row[x1+1]: x1+=1
    head_w = max(1,(x1-x0+1))
    head_cx = (x0+x1)/2.0
    wpx = WIN['width']*CARD_W; hpx = WIN['height']*CARD_H
    s = HEAD_W/head_w
    left = wpx/2 - head_cx*s
    topoff = (HEAD_TOP_ABS - WIN['top']*CARD_H) - top*s
    return dict(left=f"{left/wpx*100:.2f}%", top=f"{topoff/hpx*100:.2f}%",
                width=f"{im.size[0]*s/wpx*100:.2f}%", head_w=head_w, eye_y=eye_y, toprow=top, face=bool(f))

if __name__=='__main__':
    for p in sys.argv[1:]:
        print(os.path.basename(p), fit(p))
