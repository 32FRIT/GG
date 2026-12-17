import re, subprocess, sys, os
root=os.path.dirname(os.path.abspath(__file__)); repo=os.path.dirname(root)
(cls,face,HH,photo,left,top,width,name,rating,role,alt,atk,mid,dfn,gk,flag,league,club,out)=sys.argv[1:20]
HH=int(HH)
css=open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app=open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m=re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S); base='.fc {'+m.group(1)+'\n}'
bw='r-icon' in cls
PHOTO=f'<div class="shf-photo{" is-bw" if bw else ""}"><img src="{photo}" style="left:{left};top:{top};width:{width}"></div>' if photo!='-' else ''
ALTS=f'<div class="shf-alts"><span>{alt}</span></div>' if alt else ''
if 'r-icon' in cls and not alt: ALTS=f'<div class="shf-alts"><span>{role}</span></div>'
LOGOS=(f'<img class="shf-flag" src="../assets/flags/{flag}.webp">' if flag else '')+\
      (f'<img class="shf-league" src="../assets/leagues/{league}.webp">' if (league and not bw) else '')+\
      (f'<img class="shf-club" src="../assets/clubs/{club}.webp">' if (club and not bw) else '')
ln=' len-3' if len(name)>19 else ' len-2' if len(name)>14 else ''
html=f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap">
<style>html,body{{margin:0;padding:0;background:#000}}body{{font-family:"Cairo",sans-serif}}
{base}
{css}
#wrap{{width:700px;height:{HH}px;overflow:hidden}}
#wrap .fc{{width:100%;height:{HH}px;aspect-ratio:auto}}</style></head><body>
<div id="wrap"><div class="fc shield-card t-elite {cls}">
  <img class="shf-face" src="../assets/card-faces/{face}" width="700" height="945">
  <b class="shf-rating">{rating}</b><div class="shf-pos">{role}</div>
  {ALTS}{PHOTO}
  <div class="shf-band"></div>
  <div class="shf-name{ln}">{name}</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>{atk}</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>{mid}</b><i>MID</i></span><span class="st" style="left:55.8%"><b>{dfn}</b><i>DEF</i></span><span class="st" style="left:67%"><b>{gk}</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos">{LOGOS}</div>
</div></div></body></html>'''
open(os.path.join(root,'cat.html'),'w',encoding='utf-8').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
 '--force-device-scale-factor=1',f'--window-size=700,{HH}','--virtual-time-budget=4000',
 f'--screenshot={out}','file://'+os.path.join(root,'cat.html')],capture_output=True,text=True,timeout=180)
print('rc',os.path.basename(out))
