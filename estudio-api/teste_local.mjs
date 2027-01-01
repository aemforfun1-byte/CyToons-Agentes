// Teste local do Worker com NVIDIA e ponte simuladas (node teste_local.mjs arquivo_resposta.json)
import fs from 'fs'; import w from './worker.js';
const conteudo=fs.readFileSync(process.argv[2]||'/tmp/rot2.json','utf8');
globalThis.fetch=async(u)=>{u=String(u.url||u);
 if(u.includes('nvidia'))return new Response(JSON.stringify({choices:[{message:{content:'```json\n'+conteudo+'\n```'}}]}));
 return new Response(JSON.stringify({max_cenas:3,max_seg_cena:5}))};
const kv=new Map();const env={NVIDIA_API_KEY:'x',LIMITE_HORA:'2',LIM:{get:async k=>kv.get(k)??null,put:async(k,v)=>kv.set(k,v)}};
for(let i=0;i<3;i++){const r=await w.fetch(new Request('https://x/roteiro',{method:'POST',headers:{'x-convite':'TESTE1'},body:JSON.stringify({frase:'Um robozinho faz um bolo para a vovó',n:4})}),env);
 const j=await r.json();console.log(r.status,j.erro||('cenas='+j.roteiro.cenas.length+' restantes='+j.restantes_hora+' dur='+j.roteiro.cenas.map(c=>c.duracao)))}
