import re, subprocess, sys, os, json
root=os.path.dirname(os.path.abspath(__file__)); repo=os.path.dirname(root)
cls, name, photo, l, t, w, W, H = sys.argv[1:9]
W=int(W); H=int(H)
css=open(os.path.join(root,'shield.css'),encoding='utf-8').read()
app=open(os.path.join(repo,'css/app.css'),encoding='utf-8').read()
m=re.search(r'\n    \.fc \{(.*?)\n    \}', app, re.S); base='.fc {'+m.group(1)+'\n}'
photo_html=f'<div class="shf-photo is-bw"><img src="{photo}" style="left:{l};top:{t};width:{w}"></div>' if photo!='-' else ''
html=f'''<!doctype html><html><head><meta charset="utf-8">
<style>html,body{{margin:0;padding:0;background:#000}}body{{font-family:"Cairo",sans-serif}}
{base}
{css}
#wrap{{width:{W}px;height:{H}px;overflow:hidden}}
#wrap .fc{{width:100%;height:{H}px;aspect-ratio:auto}}</style></head><body>
<div id="wrap"><div class="fc shield-card t-elite {cls}">
  <b class="shf-rating">91</b><div class="shf-pos">CAM</div>
  {photo_html}
  <div class="shf-band"></div>
  <div class="shf-name{ ' len-2' if len(name)>14 and len(name)<=19 else ' len-3' if len(name)>19 else ''}">{name}</div>
  <div class="shf-stats"><span class="st" style="left:33%"><b>96</b><i>ATK</i></span><span class="st" style="left:44.5%"><b>97</b><i>MID</i></span><span class="st" style="left:55.8%"><b>45</b><i>DEF</i></span><span class="st" style="left:67%"><b>10</b><i>GK</i></span><span class="sep" style="left:38.7%"></span><span class="sep" style="left:50.1%"></span><span class="sep" style="left:61.5%"></span></div>
  <div class="shf-logos"><img class="shf-flag" src="../assets/flags/ar.webp"></div>
</div></div>
<script>
window.addEventListener('load',()=>{{
  const n=document.querySelector('.shf-name').getBoundingClientRect();
  const st=document.querySelector('.shf-stats .st').getBoundingClientRect();
  const sep=document.querySelector('.shf-stats .sep').getBoundingClientRect();
  const el=document.querySelector('.shf-name');const rg=document.createRange();rg.selectNodeContents(el);const tw=rg.getBoundingClientRect().width;document.title=JSON.stringify({{gap:+(st.top-n.bottom).toFixed(2),nameTop:+n.top.toFixed(2),nameBot:+n.bottom.toFixed(2),stTop:+st.top.toFixed(2),stBot:+st.bottom.toFixed(2),sepTop:+sep.top.toFixed(2),boxW:+el.clientWidth.toFixed(1),textW:+tw.toFixed(1),font:getComputedStyle(el).fontSize}});
}});
</script></body></html>'''
open(os.path.join(root,'measure.html'),'w',encoding='utf-8').write(html)
r=subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',
 '--virtual-time-budget=3000','--dump-dom','file://'+os.path.join(root,'measure.html')],capture_output=True,text=True,timeout=120)
m2=re.search(r'<title>(.*?)</title>', r.stdout, re.S)
print(m2.group(1) if m2 else 'NO TITLE')
