import json, re, sys, os
import numpy as np
from PIL import Image
import cv2

WIN = dict(left=0.25, width=0.50, top=0.286, height=0.388)
CARD_W, CARD_H = 700, 854
HEAD_W = 110.0
HEAD_TOP_ABS = 355.0
casc = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')
casc2 = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_alt2.xml')

def detect(path):
    im = Image.open(path).convert('RGBA')
    bg = Image.new('RGBA', im.size, (128,128,128,255))
    g = Image.alpha_composite(bg, im).convert('L')
    W,H = g.size
    scale = 700.0/max(W,H) if max(W,H)>700 else 1.0
    if scale != 1.0:
        g = g.resize((int(W*scale), int(H*scale)), Image.LANCZOS)
    a = np.array(g)
    a = cv2.equalizeHist(a)
    best = None
    for c in (casc, casc2):
        f = c.detectMultiScale(a, 1.08, 5, minSize=(int(a.shape[0]*0.10), int(a.shape[0]*0.10)))
        if len(f):
            f = sorted(f, key=lambda r: r[2]*r[3], reverse=True)
            best = f[0]; break
    if best is None:
        return None, (W,H)
    x,y,w,h = [v/scale for v in best]
    return dict(fx=x, fy=y, fw=w, fh=h), (W,H)

def fit(path):
    f, (W,H) = detect(path)
    if not f:
        return None
    head_w = f['fw'] * 1.30
    head_top = f['fy'] - 0.55 * f['fh']
    head_cx = f['fx'] + f['fw']/2.0
    wpx = WIN['width']*CARD_W; hpx = WIN['height']*CARD_H
    s = HEAD_W/head_w
    left = wpx/2 - head_cx*s
    top = (HEAD_TOP_ABS - WIN['top']*CARD_H) - head_top*s
    return dict(left=f"{left/wpx*100:.2f}%", top=f"{top/hpx*100:.2f}%", width=f"{W*s/wpx*100:.2f}%",
                fw=round(f['fw'],1), fh=round(f['fh'],1), W=W, H=H)

if __name__ == '__main__':
    for p in sys.argv[1:]:
        print(os.path.basename(p), fit(p))
