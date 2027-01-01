# Monta dist/_worker.js com o app embutido (index.html + estilos/*.jpg).
# Motivo: no sandbox o upload de assets do Pages (JWT) é barrado pelo proxy; o _worker.js (modo avançado do Pages) vai no próprio deploy.
import os,json,base64,mimetypes
raiz=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','estudio-app')
arqs={'/index.html':'index.html'}
for f in sorted(os.listdir(os.path.join(raiz,'estilos'))): arqs['/estilos/'+f]='estilos/'+f
m={}
for rota,rel in arqs.items():
  d=open(os.path.join(raiz,rel),'rb').read(); t=mimetypes.guess_type(rel)[0] or 'application/octet-stream'
  if t=='text/html': t='text/html; charset=utf-8'
  m[rota]={'t':t,'b':base64.b64encode(d).decode()}
js='''// gerado por montar_worker.py — não editar à mão
const A=%s;
const dec=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0));
export default{async fetch(req){const u=new URL(req.url);let p=u.pathname;if(p==='/'||p==='')p='/index.html';
 const a=A[p];if(!a)return new Response('Não encontrado',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
 return new Response(dec(a.b),{headers:{'content-type':a.t,'cache-control':p.endsWith('.html')?'no-cache':'public, max-age=86400','x-content-type-options':'nosniff'}})}};
'''%json.dumps(m)
os.makedirs('dist',exist_ok=True); open('dist/_worker.js','w').write(js); print('dist/_worker.js',len(js),'bytes')
