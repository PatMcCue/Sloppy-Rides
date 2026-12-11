import re,sys,glob
src,dst=sys.argv[1],sys.argv[2]
h=open(src+'/index.html').read()
m=re.search(r'<script type="module" crossorigin src="\./assets/([^"]+)"></script>',h); assert m, 'script tag'
js=open(src+'/assets/'+m.group(1)).read().replace('</script','<\\/script')
h=h.replace(m.group(0),'')
assert h.count('</body>')==1
h=h.replace('</body>','<script type="module">\n'+js+'\n</script>\n</body>')
open(dst,'w').write(h)
