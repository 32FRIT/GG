import re, subprocess, sys, os, json
root=os.path.dirname(os.path.abspath(__file__)); repo=os.path.dirname(root)
cls,name,photo,l,t,w,W,H,S,out = sys.argv[1:11]
W=int(W);H=int(H);S=int(S)
css=open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app=open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m=re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S); base='.fc {'+m.group(1)+'\n}'
special = 'r-special' in cls
face = 'face-special-cut.webp' if special else 'face-hero.webp'
faceH = 945 if special else 854
photo_html=f'<div class="shf-photo is-bw"><img src="{photo}" style="left:{l};top:{t};width:{w}"></div>' if photo!='-' else ''
ln = ' len-3' if len(name)>19 else ' len-2' if len(name)>14 else ''
logos='<img class="shf-flag" src="../assets/flags/ar.webp">'
if special: logos='<img class="shf-flag" src="../assets/flags/br.webp"><img class="shf-league" src="../assets/leagues/laliga.webp"><img class="shf-club" src="../assets/clubs/real-madrid.webp">'
html=f'''<!doctype html><html><head><meta charset="utf-8">
<style>html,body{{margin:0;padding:0;background:#000}}body{{font-family:"Cairo",sans-serif}}
{base}
{css}
#wrap{{width:{W}px;height:{H}px;overflow:hidden}}
#wrap .fc{{width:100%;height:{H}px;aspect-ratio:auto}}</style></head><body>
<div id="wrap"><div class="fc shield-card t-elite {cls}">
  <img class="shf-face" src="../assets/card-faces/{face}" width="700" height="{faceH}">
  <b class="shf-rating">91</b><div class="shf-pos">CAM</div>
  {photo_html}
  <div class="shf-band"></div>
  <div class="shf-name{ln}">{name}</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>96</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>97</b><i>MID</i></span><span class="st" style="left:55.8%"><b>45</b><i>DEF</i></span><span class="st" style="left:67%"><b>10</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos">{logos}</div>
</div></div></body></html>'''
open(os.path.join(root,'shot.html'),'w',encoding='utf-8').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
 f'--force-device-scale-factor={S}',f'--window-size={W},{H}','--virtual-time-budget=4000',
 f'--screenshot={out}','file://'+os.path.join(root,'shot.html')],capture_output=True,text=True,timeout=180)
print('shot',out,W,H,S)
