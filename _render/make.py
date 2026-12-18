import re, subprocess, sys, os
root = os.path.dirname(os.path.abspath(__file__))
repo = os.path.dirname(root)
css = open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app = open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m = re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S)
base = '.fc {'+m.group(1)+'\n}'
override = ''
ovp = os.path.join(root,'override.css')
if os.path.exists(ovp): override = open(ovp,encoding='utf-8').read()
html = f'''<!doctype html><html><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap">
<style>
html,body{{margin:0;padding:0;background:#000;}}
body{{font-family:"Cairo",sans-serif}}
{base}
{css}
{override}
#wrap{{width:700px;height:945px;overflow:hidden}}
#wrap .fc{{width:100%;height:945px;aspect-ratio:auto}}
</style></head><body>
<div id="wrap">
<div class="fc shield-card t-elite r-special">
  <img class="shf-face" src="../assets/card-faces/face-special-cut.webp" width="700" height="945">
  <div class="shf-photo"><img src="../assets/custom-cards/photo/lamine-yamal.webp" style="left:-5.4%;top:12.3%;width:100%"></div>
  <b class="shf-rating">91</b>
  <div class="shf-pos">RW</div>
  <div class="shf-alts"><span>RM</span></div>
  <div class="shf-band"></div>
  <div class="shf-name">Lamine Yamal</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>95</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>84</b><i>MID</i></span><span class="st" style="left:55.8%"><b>53</b><i>DEF</i></span><span class="st" style="left:67%"><b>13</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos"><img class="shf-flag" src="../assets/flags/es.webp"><img class="shf-league" src="../assets/leagues/laliga.webp" style="height:5.857cqw"><img class="shf-club" src="../assets/clubs/barcelona.webp"></div>
</div>
</div></body></html>'''
open(os.path.join(root,'card.html'),'w',encoding='utf-8').write(html)
out = sys.argv[1] if len(sys.argv)>1 else os.path.join(root,'out.png')
cmd = ['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
       '--force-device-scale-factor=2','--window-size=700,945','--virtual-time-budget=8000',
       f'--screenshot={out}', 'file://'+os.path.join(root,'card.html')]
r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
print('rc', r.returncode, r.stderr[-500:] if r.returncode else '')
print('out', out, os.path.getsize(out) if os.path.exists(out) else 'MISSING')
