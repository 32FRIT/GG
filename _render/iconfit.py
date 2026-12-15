"""يحسب fit كروت الأيقونة لكل لاعب: راس بنفس الحجم في كل الكروت، مش مقصوصة من فوق، والدقن بعيد عن البلاكة.
الفكرة: نلاقي صندوق الراس من قناة الشفافية في الصورة، وبعدين نظبط العرض/الإزاحة على شباك الأيقونة.
"""
import json, re, sys
from PIL import Image

WIN = dict(left=0.25, width=0.50, top=0.286, height=0.388)   # شباك صورة الأيقونة في CSS
CARD_W, CARD_H = 700, 854
HEAD_W = 110.0      # عرض الراس المطلوب بالبكسل على كارت 700
HEAD_TOP_GAP = 17.0 # (احتياطي)
HEAD_TOP_ABS = 355.0 # بداية الراس بالبكسل من أول الكارت (تحت المركز)

def head_box(path):
    """صندوق الراس من أكبر مكوّن متصل في قناة الشفافية (عشان الكورة في صورة بيليه
    أو أي عنصر طاير فوق الراس ما يتاخدش على إنه الراس)."""
    from collections import deque
    im = Image.open(path).convert("RGBA")
    W, H = im.size
    sw = 120; sh = max(1, int(H * sw / W))
    a = im.split()[3].resize((sw, sh), Image.BILINEAR)
    px = a.load()
    seen = [[False]*sw for _ in range(sh)]
    best = None
    for y0 in range(sh):
        for x0 in range(sw):
            if seen[y0][x0] or px[x0, y0] < 40: continue
            q = deque([(x0, y0)]); seen[y0][x0] = True
            cells = []
            while q:
                x, y = q.popleft(); cells.append((x, y))
                for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                    nx, ny = x+dx, y+dy
                    if 0 <= nx < sw and 0 <= ny < sh and not seen[ny][nx] and px[nx, ny] >= 40:
                        seen[ny][nx] = True; q.append((nx, ny))
            if best is None or len(cells) > len(best):
                best = cells
    if not best: return None
    top = min(c[1] for c in best)
    rows = {}
    for x, y in best: rows.setdefault(y, set()).add(x)
    band0 = [c for c in best if c[1] <= top + max(2, int(sh * 0.04))]
    cx = sum(c[0] for c in band0) / len(band0)
    # عرض الراس عند مستوى الجبهة: 25% من الشريط العلوي (18% من ارتفاع الصورة)
    fy = min(sh - 1, top + max(2, int(sh * 0.18 * 0.25)))
    ys = sorted(rows)
    yref = min(ys, key=lambda y: abs(y - fy))
    xs = sorted(rows[yref]) or [cx]
    head_w = max(xs) - min(xs) + 1
    head_cx = (max(xs) + min(xs)) / 2
    k = W / sw
    return dict(y0=top * k, y1=yref * k, head_w=head_w * k, head_cx=head_cx * k, W=W, H=H)

def fit(path):
    h = head_box(path)
    if not h or h["head_w"] <= 0:
        return None
    wpx = WIN["width"] * CARD_W                 # عرض الشباك بالبكسل
    hpx = WIN["height"] * CARD_H
    s = HEAD_W / h["head_w"]                    # تكبير الصورة
    img_w = h["W"] * s
    left = (wpx / 2) - h["head_cx"] * s
    win_top = WIN["top"] * CARD_H
    top = (HEAD_TOP_ABS - win_top) - h["y0"] * s
    return dict(left=f"{left / wpx * 100:.2f}%", top=f"{top / hpx * 100:.2f}%",
                width=f"{img_w / wpx * 100:.2f}%")

if __name__ == "__main__":
    for p in sys.argv[1:]:
        print(p, fit(p))
