import re, subprocess, sys, os
root=os.path.dirname(os.path.abspath(__file__))
photo,left,top,width,out=sys.argv[1:6]
css=open(os.path.join(root,'shield.css'),encoding='utf-8').read()
html=f'''<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;background:#fff}}#wrap{{position:relative;width:700px;height:945px;overflow:hidden;background:#fff}}
.fc{{position:relative;width:700px;height:945px;container-type:size}}
{css}
</style></head><body><div id="wrap"><div class="fc shield-card r-special">
<div class="shf-photo"><img src="{photo}" style="left:{left};top:{top};width:{width}"></div>
</div></div></body></html>'''
open(os.path.join(root,'dbg.html'),'w',encoding='utf-8').write(html)
subprocess.run(['google-chrome','--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1','--window-size=700,945','--virtual-time-budget=4000',f'--screenshot={out}','file://'+os.path.join(root,'dbg.html')],capture_output=True,text=True,timeout=120)
