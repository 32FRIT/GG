import subprocess, re, json, os
root=os.path.dirname(os.path.abspath(__file__))
html=open(os.path.join(root,'card.html'),encoding='utf-8').read()
js='''<script>
window.addEventListener('load',()=>{setTimeout(()=>{
 const o={};
 const q=(s)=>{const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x,r.y,r.width,r.height];};
 ['.fc','.shf-photo','.shf-photo img','.shf-rating','.shf-pos','.shf-name','.shf-stats .st','.shf-logos','.shf-alts'].forEach(s=>o[s]=q(s));
 document.title='RECTS'+JSON.stringify(o);
},600)});
</script>'''
html=html.replace('</body>', js+'</body>')
p=os.path.join(root,'card_rects.html')
open(p,'w',encoding='utf-8').write(html)
r=subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--window-size=700,945',
  '--virtual-time-budget=6000','--dump-dom','file://'+p],capture_output=True,text=True,timeout=120)
m=re.search(r'RECTS(\{.*?\})</title>', r.stdout)
print(json.dumps(json.loads(m.group(1)), indent=1) if m else r.stdout[-800:])
