import re, subprocess, sys, os
root = os.path.dirname(os.path.abspath(__file__)); repo = os.path.dirname(root)
(photo,left,top,width,name,rating,role,alt,atk,mid,dfn,gk,flag,league,club,out) = sys.argv[1:17]
css = open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app = open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m = re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S); base='.fc {'+m.group(1)+'\n}'
ovp = os.path.join(root,'override.css')
override = open(ovp,encoding='utf-8').read() if os.path.exists(ovp) else ''
PHOTO = f'<div class="shf-photo"><img src="{photo}" style="left:{left};top:{top};width:{width}"></div>' if photo!='-' else ''
ALTS = f'<div class="shf-alts"><span>{alt}</span></div>' if alt else ''
LOGOS = (f'<img class="shf-flag" src="../assets/flags/{flag}.webp">' if flag else '') + \
        (f'<img class="shf-league" src="../assets/leagues/{league}.webp">' if league else '') + \
        (f'<img class="shf-club" src="../assets/clubs/{club}.webp">' if club else '')
html = f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap">
<style>html,body{{margin:0;padding:0;background:#000}}body{{font-family:"Cairo",sans-serif}}
{base}
{css}
{override}
#wrap{{width:700px;height:945px;overflow:hidden}}
#wrap .fc{{width:100%;height:945px;aspect-ratio:auto}}</style></head><body>
<div id="wrap"><div class="fc shield-card t-elite r-special">
  <img class="shf-face" src="../assets/card-faces/face-special-cut.webp" width="700" height="945">
  {PHOTO}
  <b class="shf-rating">{rating}</b><div class="shf-pos">{role}</div>
  {ALTS}<div class="shf-band"></div>
  <div class="shf-name{ ' len-3' if len(name)>19 else ' len-2' if len(name)>14 else '' }">{name}</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>{atk}</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>{mid}</b><i>MID</i></span><span class="st" style="left:55.8%"><b>{dfn}</b><i>DEF</i></span><span class="st" style="left:67%"><b>{gk}</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos">{LOGOS}</div>
</div></div></body></html>'''
open(os.path.join(root,'card2.html'),'w',encoding='utf-8').write(html)
r = subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
  '--force-device-scale-factor=1','--window-size=700,945','--virtual-time-budget=4000',
  f'--screenshot={out}','file://'+os.path.join(root,'card2.html')],capture_output=True,text=True,timeout=180)
print('rc',r.returncode,'out',out)
