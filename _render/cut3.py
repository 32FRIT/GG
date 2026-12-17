import numpy as np
from PIL import Image, ImageFilter
from collections import deque
SRC='/downloads/image-efdb38a7.png'
A=np.asarray(Image.open(SRC).convert('RGB')).astype(np.int16)
BG=np.array([16,20,18])
rows=[(5,224),(265,484),(525,744),(785,1004)]
cols=[(5,164),(175,324),(345,504),(515,674),(685,828),(855,1014),(1025,1184)]
names=[['kylian-mbappe','kylian-mbappe-2526','erling-haaland','enzo-fernandez','lamine-yamal','jude-bellingham','michael-olise'],
 ['mohamed-salah','ousmane-dembele','pau-cubarsi','pedri','rodri','thibaut-courtois','manuel-neuer'],
 ['harry-kane','joan-garcia','luka-modric','vitinha','virgil-van-dijk','achraf-hakimi','gianluigi-donnarumma'],
 ['federico-valverde','florian-wirtz','raphinha','khvicha-kvaratskhelia','joshua-kimmich','nuno-mendes','vinicius-junior']]
def comps(m):
    h,w=m.shape; lab=np.zeros((h,w),int); cur=0; sizes={}
    for y in range(h):
        for x in range(w):
            if m[y,x] and not lab[y,x]:
                cur+=1; q=deque([(y,x)]); lab[y,x]=cur; n=0
                while q:
                    cy,cx=q.popleft(); n+=1
                    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
                        ny,nx=cy+dy,cx+dx
                        if 0<=ny<h and 0<=nx<w and m[ny,nx] and not lab[ny,nx]:
                            lab[ny,nx]=cur; q.append((ny,nx))
                sizes[cur]=n
    return lab,sizes
def fill_holes(mask, max_area=None):
    h,w=mask.shape; inv=~mask; bgm=np.zeros((h,w),bool); q=deque()
    for x in range(w):
        for y in (0,h-1):
            if inv[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    for y in range(h):
        for x in (0,w-1):
            if inv[y,x] and not bgm[y,x]: bgm[y,x]=True; q.append((y,x))
    while q:
        cy,cx=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=cy+dy,cx+dx
            if 0<=ny<h and 0<=nx<w and inv[ny,nx] and not bgm[ny,nx]:
                bgm[ny,nx]=True; q.append((ny,nx))
    filled=~bgm
    if max_area:
        lab,sizes=comps(filled & ~mask)
        for k,n in sizes.items():
            if n>max_area: filled[lab==k]=False
    return filled
def trim_spikes(mask, win=12):
    h,w=mask.shape
    top=np.full(w,h,int)
    for x in range(w):
        col=np.nonzero(mask[:,x])[0]
        if col.size: top[x]=col[0]
    t2=top.copy()
    for x in range(w):
        lo=max(0,x-win); hi=min(w,x+win+1)
        seg=top[lo:hi]; seg=seg[seg<h]
        if seg.size: t2[x]=int(np.median(seg))
    for x in range(w):
        if t2[x]>0: mask[:t2[x],x]=False
    return mask

def build(box, close=3, blur=0.8):
    x0,y0,x1,y1=box; sub=A[y0:y1,x0:x1]
    # خلفية متغيرة رأسياً: بنقيس لون الخلفية من حواف كل صف
    hh,ww,_=sub.shape
    edge=np.concatenate([sub[:,:3,:],sub[:,-3:,:]],axis=1).astype(np.float32)
    bgrow=np.median(edge,axis=1)
    bgrow=np.repeat(bgrow[:,None,:],ww,axis=1)
    d=np.abs(sub-bgrow).max(2)
    core=Image.fromarray(((d>28)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(19))
    near=np.asarray(core)>128
    mask=(d>10)&near
    mi=Image.fromarray((mask*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(2*close+1)).filter(ImageFilter.MinFilter(2*close+1))
    mask=np.asarray(mi)>128
    lab,sizes=comps(mask); keep=[k for k,n in sizes.items() if n>=120]
    mask=np.isin(lab,keep)
    mask=fill_holes(mask)
    mask=trim_spikes(mask)
    mask=fill_holes(mask, max_area=600)
    # شرايط الخلفية الفاتحة اللي ماسكة في حدود الخلية: لون ثابت + مساحة كبيرة
    lab2,sizes2=comps(mask)
    hh2,ww2=mask.shape
    for k,n in sizes2.items():
        if n<500: continue
        sel=lab2==k
        if not (sel[0].any() or sel[-1].any() or sel[:,0].any() or sel[:,-1].any()): continue
        col=sub[sel]
        if col.std(0).max()<7: mask[sel]=False
    # صفوف مليانة بالكامل بلون واحد = شريط خلفية (زي صورة فينيسيوس المقطوعة عند الصدر)
    for y in range(mask.shape[0]):
        if mask[y].all() and sub[y].std(0).max()<8: mask[y]=False
    alpha=np.where(mask,255,0).astype(np.uint8)
    af=np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)/255.0
    im=Image.fromarray(np.dstack([sub.astype(np.uint8),(af*255).astype(np.uint8)]),'RGBA')
    bb=Image.fromarray((af*255).astype(np.uint8)).getbbox()
    if bb: im=im.crop(bb)
    W=480; im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS)
    rgb=im.convert('RGB').filter(ImageFilter.UnsharpMask(radius=1.5,percent=50,threshold=2))
    out=rgb.convert('RGBA'); out.putalpha(im.split()[3]); return out
if __name__=='__main__':
    for r,(y0,y1) in enumerate(rows):
        for c,(x0,x1) in enumerate(cols):
            build((x0-2,y0-2,x1+3,y1+3)).save(f'_render/photos/{names[r][c]}.png')
    print('done')
