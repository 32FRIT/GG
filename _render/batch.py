"""يرندر دفعة كروت أيقونة في صورة واحدة: كل كارت 700x854، والصف 6 كروت، والنتيجة مصغّرة للعرض."""
import re, subprocess, sys, os, json
root=os.path.dirname(os.path.abspath(__file__)); repo=os.path.dirname(root)
fits_path, names_path, out = sys.argv[1:4]
fits=json.load(open(fits_path,encoding='utf-8'))
names=[l.strip() for l in open(names_path,encoding='utf-8') if l.strip()]
css=open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app=open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m=re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S); base='.fc {'+m.group(1)+'\n}'
js=open(os.path.join(repo,'js/04-card-render.js'),encoding='utf-8').read()
pairs=dict(re.findall(r'"([^"]+)":\s*"(assets/custom-cards/photo/[^"]+)"', js))
d=open(os.path.join(repo,'data/custom-players.js'),encoding='utf-8').read()
arr=json.loads(d[d.index('['):d.rindex(']')+1])
by={p['n']:p for p in arr}
COLS=6; CW,CH=700,854; SC=0.42
cells=[]
for n in names:
    p=by.get(n)
    if not p: continue
    f=pairs.get(n,'')
    ft=fits.get(n) or {}
    style=f'left:{ft["left"]};top:{ft["top"]};width:{ft["width"]}' if ft else ''
    st=p.get('stats',{})
    ln=' len-3' if len(n)>19 else ' len-2' if len(n)>14 else ''
    cells.append(f'''<div class="cell"><div class="fc shield-card t-elite r-icon">
  <img class="shf-face" src="{repo}/assets/card-faces/face-hero.webp" width="700" height="854">
  <b class="shf-rating">{p.get('r','')}</b><div class="shf-pos">{p.get('role','')}</div>
  <div class="shf-alts"><span>{(p.get('alt') or [p.get('role','')])[0]}</span></div>
  <div class="shf-photo is-bw"><img src="{repo}/{f}" style="{style}"></div>
  <div class="shf-band"></div>
  <div class="shf-name{ln}">{n}</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>{st.get('atk','')}</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>{st.get('mid','')}</b><i>MID</i></span><span class="st" style="left:55.8%"><b>{st.get('def','')}</b><i>DEF</i></span><span class="st" style="left:67%"><b>{st.get('gk','')}</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos"><img class="shf-flag" src="{repo}/assets/flags/{p.get('nat','')[:2].lower()}.webp"></div>
</div></div>''')
rows=(len(cells)+COLS-1)//COLS
html=f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap">
<style>html,body{{margin:0;background:#0b0d10}}body{{font-family:"Cairo",sans-serif}}
{base}
{css}
.grid{{display:grid;grid-template-columns:repeat({COLS},{CW*SC}px);gap:6px;padding:6px}}
.cell{{width:{CW*SC}px;height:{CH*SC}px;overflow:hidden}}
.cell .fc{{width:{CW}px;height:{CH}px;transform:scale({SC});transform-origin:0 0;position:relative}}
</style></head><body><div class="grid">{''.join(cells)}</div></body></html>'''
open(os.path.join(root,'batch.html'),'w',encoding='utf-8').write(html)
W=int(COLS*CW*SC+6*(COLS+1)); H=int(rows*CH*SC+6*(rows+1))
r=subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  '--force-device-scale-factor=1',f'--window-size={W},{H}','--virtual-time-budget=6000',
  f'--screenshot={out}','file://'+os.path.join(root,'batch.html')],capture_output=True,text=True,timeout=240)
print('rc',r.returncode,'cards',len(cells),'size',W,H,'->',out)
