import numpy as np
from PIL import Image, ImageFilter
from collections import deque
sheet = Image.open('/downloads/image-efdb38a7.png').convert('RGB')
A = np.asarray(sheet).astype(np.int16)
rows = [(5,224),(265,484),(525,744),(785,1004)]
cols = [(5,164),(175,324),(345,504),(515,674),(685,828),(855,1014),(1025,1184)]
names = [
 ['kylian-mbappe','kylian-mbappe-2526','erling-haaland','enzo-fernandez','lamine-yamal','jude-bellingham','michael-olise'],
 ['mohamed-salah','ousmane-dembele','pau-cubarsi','pedri','rodri','thibaut-courtois','manuel-neuer'],
 ['harry-kane','joan-garcia','luka-modric','vitinha','virgil-van-dijk','achraf-hakimi','gianluigi-donnarumma'],
 ['federico-valverde','florian-wirtz','raphinha','khvicha-kvaratskhelia','joshua-kimmich','nuno-mendes','vinicius-junior'],
]
BG = np.array([16,20,18])
def cut(box):
    x0,y0,x1,y1 = box
    sub = A[y0:y1, x0:x1]
    d = np.abs(sub-BG).max(2)
    fg = d > 22
    h,w = fg.shape
    bgm = np.zeros((h,w), bool)
    q = deque()
    for x in range(w):
        for y in (0,h-1):
            if not fg[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    for y in range(h):
        for x in (0,w-1):
            if not fg[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    while q:
        cy,cx = q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx = cy+dy, cx+dx
            if 0<=ny<h and 0<=nx<w and not fg[ny,nx] and not bgm[ny,nx]:
                bgm[ny,nx]=True; q.append((ny,nx))
    alpha = np.where(bgm, 0, 255).astype(np.uint8)
    # feather
    aimg = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.7))
    a = np.asarray(aimg).astype(np.float32)/255.0
    rgb = sub.astype(np.float32)
    # un-premultiply the dark background on soft edges
    af = np.clip(a,1e-3,1)[:,:,None]
    rgb = (rgb - (1-af)*BG)/af
    rgb = np.clip(rgb,0,255).astype(np.uint8)
    out = np.dstack([rgb, (a*255).astype(np.uint8)])
    im = Image.fromarray(out,'RGBA')
    bbox = im.getbbox()
    return im.crop(bbox)
info=[]
for r,(y0,y1) in enumerate(rows):
    for c,(x0,x1) in enumerate(cols):
        im = cut((x0-2,y0-2,x1+3,y1+3))
        p = f'_render/photos/{names[r][c]}.png'
        im.save(p)
        info.append((names[r][c], im.size))
for n,s in info: print(n,s)
