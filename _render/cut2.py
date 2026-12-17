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
BG = np.array([16,20,18], float)
def cut(box):
    x0,y0,x1,y1 = box
    sub = A[y0:y1, x0:x1]
    d = np.abs(sub-BG).max(2)
    fg = d > 22
    h,w = fg.shape
    bgm = np.zeros((h,w), bool); q=deque()
    for x in range(w):
        for y in (0,h-1):
            if not fg[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    for y in range(h):
        for x in (0,w-1):
            if not fg[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    while q:
        cy,cx=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=cy+dy,cx+dx
            if 0<=ny<h and 0<=nx<w and not fg[ny,nx] and not bgm[ny,nx]:
                bgm[ny,nx]=True; q.append((ny,nx))
    alpha = np.where(bgm,0,255).astype(np.uint8)
    rgb = sub.astype(np.float32)
    # edge extension: push interior colour outward 3px into the fringe band
    core = alpha>200
    filled = core.copy()
    col = rgb.copy()
    for _ in range(3):
        acc = np.zeros_like(col); cnt = np.zeros((h,w),np.float32)
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
            sh = np.roll(np.roll(col,dy,0),dx,1); m = np.roll(np.roll(filled,dy,0),dx,1)
            acc += sh*m[...,None]; cnt += m
        grow = (~filled)&(cnt>0)
        col[grow] = acc[grow]/cnt[grow][:,None]
        filled |= grow
    ai = Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.6))
    af = np.asarray(ai).astype(np.float32)/255.0
    im = Image.fromarray(np.dstack([np.clip(col,0,255).astype(np.uint8),(af*255).astype(np.uint8)]),'RGBA')
    return im.crop(im.getbbox())
out=[]
for r,(y0,y1) in enumerate(rows):
    for c,(x0,x1) in enumerate(cols):
        im = cut((x0-2,y0-2,x1+3,y1+3))
        W=480; H=round(im.height*W/im.width)
        up = im.resize((W,H), Image.LANCZOS)
        rgbu = up.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.6, percent=65, threshold=2))
        fin = rgbu.convert('RGBA'); fin.putalpha(up.split()[3])
        fin.save(f'_render/photos/{names[r][c]}.png')
        out.append((names[r][c], fin.size))
print(len(out)); print(out[:4])
