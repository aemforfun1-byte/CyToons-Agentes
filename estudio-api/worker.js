// cytoons-estudio-api v1 — "Da frase ao filme": frase -> roteiro de 3 a 5 cenas com NVIDIA Nemotron.
// Rotas:
//   GET  /health                 -> {ok, ia_configurada, modelo, limite_hora}
//   POST /roteiro  body {frase, n?, estilo?, formato?, max_seg?}
//        header x-convite (testador) ou x-chave (admin da ponte) — validados na ponte cytoons-ponte
//        -> {roteiro:{titulo, personagens_pt, personagens_en, cenas:[{n,texto_pt,prompt_en,narracao_pt,duracao}]}, modelo, restantes_hora}
//   /fila/*  -> adaptador do backend de geração de vídeo (var GERADOR): "colab-ponte" (hoje) ou "modal" (depois).
//        Contrato igual ao da ponte: POST /fila/pedido, GET /fila/pedido/{id}, GET /fila/pedido/{id}/video/{vid}?convite=,
//        GET /fila/convite/eu, GET /fila/colab (admin). O app só fala com /fila; trocar de backend = mudar GERADOR no Worker.
// Bindings: service PONTE_SVC -> cytoons-ponte, KV "LIM" (limite por hora + cache de convites), secret NVIDIA_API_KEY (colar no painel), var MODELO/LIMITE_HORA/PONTE.
import {SISTEMA, usuario} from "./prompt.js";

const CORS = {"access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "x-chave,x-convite,content-type", "access-control-expose-headers": "content-disposition,x-gerador"};
const resp = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {...CORS, "content-type": "application/json; charset=utf-8"}});
const sha = async t => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

// quem está pedindo: convite válido ou chave da ponte (cache de 10 min no KV)
async function quem(req, env) {
  const ponte = env.PONTE || "https://cytoons-ponte.aemforfun1.workers.dev";
  const conv = (req.headers.get("x-convite") || "").trim().toUpperCase();
  const chave = (req.headers.get("x-chave") || "").trim();
  if (!conv && !chave) return {erro: "Precisa de um convite do CyToons Estúdio.", s: 401};
  const id = conv ? "c:" + conv : "k:" + await sha(chave);
  const cache = await env.LIM.get("ok:" + id);
  if (cache) return JSON.parse(cache);
  // Worker -> Worker na mesma conta precisa de service binding (PONTE_SVC); fetch direto ao workers.dev falha
  const pedido = new Request(ponte + (conv ? "/convite/eu" : "/colab"), {headers: conv ? {"x-convite": conv} : {"x-chave": chave}});
  const r = env.PONTE_SVC ? await env.PONTE_SVC.fetch(pedido) : await fetch(pedido);
  if (r.status === 401) return {erro: conv ? "Convite não existe." : "Chave da ponte não confere.", s: 401};
  if (r.status === 403) return {erro: "Convite desativado.", s: 403};
  if (!r.ok) return {erro: "Ponte indisponível agora.", s: 502};
  let max_cenas = 5, max_seg = 5;
  if (conv) { const j = await r.json(); max_cenas = j.max_cenas || 3; max_seg = j.max_seg_cena || 5; }
  const q = {id, conv, max_cenas, max_seg};
  await env.LIM.put("ok:" + id, JSON.stringify(q), {expirationTtl: 600});
  return q;
}

function limpar(j, n, maxSeg) {
  if (!j || typeof j !== "object") throw new Error("resposta sem JSON");
  if (j.erro) return {erro: String(j.erro).slice(0, 200)};
  const cenas = (Array.isArray(j.cenas) ? j.cenas : []).slice(0, n).map((c, i) => {
    let d = Number(c.duracao) || 5; d = d <= 2 ? 2 : d <= 3 ? 3 : 5; if (d > maxSeg) d = maxSeg <= 2 ? 2 : maxSeg <= 3 ? 3 : 5;
    return {n: i + 1, texto_pt: String(c.texto_pt || "").trim().slice(0, 300), prompt_en: String(c.prompt_en || "").trim().replace(/[.\s]+$/, "").slice(0, 600),
      narracao_pt: String(c.narracao_pt || "").trim().slice(0, 160), duracao: d};
  }).filter(c => c.texto_pt && c.prompt_en);
  if (cenas.length < Math.min(3, n)) throw new Error("roteiro incompleto");
  return {titulo: String(j.titulo || "").trim().slice(0, 60), personagens_pt: String(j.personagens_pt || "").trim().slice(0, 400),
    personagens_en: String(j.personagens_en || "").trim().slice(0, 400), cenas};
}
const extrairJSON = t => { t = String(t || "").replace(/```(json)?/g, ""); const a = t.indexOf("{"), b = t.lastIndexOf("}"); return JSON.parse(t.slice(a, b + 1)); };

async function nemotron(env, frase, n, estilo, formato) {
  const r = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {method: "POST",
    headers: {"content-type": "application/json", authorization: "Bearer " + env.NVIDIA_API_KEY},
    body: JSON.stringify({model: env.MODELO || "nvidia/nemotron-3.5-lightning-30b-a3b", temperature: 0.6, max_tokens: 1400,
      chat_template_kwargs: {enable_thinking: false},
      messages: [{role: "system", content: SISTEMA}, {role: "user", content: usuario(frase, n, estilo, formato)}]})});
  if (!r.ok) throw new Error("NVIDIA " + r.status);
  const j = await r.json();
  return extrairJSON(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content);
}

// ---------- Adaptadores de geração ----------
const GERADORES = {
  // hoje: fila e convites na ponte cytoons-ponte (KV) e vídeo gerado no Colab (Wan 2.2 + Lightx2v)
  "colab-ponte": async (req, env, rota) => {
    const u = new URL(req.url), ponte = env.PONTE || "https://cytoons-ponte.aemforfun1.workers.dev";
    const h = {}; for (const k of ["x-chave", "x-convite", "content-type"]) { const v = req.headers.get(k); if (v) h[k] = v; }
    const p = new Request(ponte + rota + u.search, {method: req.method, headers: h,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer()});
    return env.PONTE_SVC ? env.PONTE_SVC.fetch(p) : fetch(p);
  },
  // depois: Modal (GPU por segundo). Espera um web endpoint com o MESMO contrato da ponte em MODAL_URL
  // e o secret MODAL_TOKEN (enviado em x-modal-token). Convites continuam validados na ponte.
  "modal": async (req, env, rota) => {
    if (!env.MODAL_URL) return resp({erro: "Gerador Modal ainda não configurado (falta MODAL_URL no Worker).", gerador: "modal"}, 501);
    const u = new URL(req.url);
    const h = {"x-modal-token": env.MODAL_TOKEN || ""}; for (const k of ["x-chave", "x-convite", "content-type"]) { const v = req.headers.get(k); if (v) h[k] = v; }
    if (req.headers.get("x-convite") || u.searchParams.get("convite")) {
      const q = await quem(new Request(req.url, {headers: {"x-convite": req.headers.get("x-convite") || u.searchParams.get("convite")}}), env);
      if (q.erro) return resp({erro: q.erro}, q.s);
    }
    return fetch(env.MODAL_URL.replace(/\/$/, "") + rota + u.search, {method: req.method, headers: h,
      body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer()});
  }
};
async function fila(req, env, rota) {
  const nome = env.GERADOR || "colab-ponte", g = GERADORES[nome];
  if (!g) return resp({erro: "gerador desconhecido: " + nome}, 500);
  const r = await g(req, env, rota);
  const out = new Response(r.body, r); for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
  out.headers.set("x-gerador", nome); return out;
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
    const LIMITE = Number(env.LIMITE_HORA || 30);
    if (u.pathname === "/" || u.pathname === "/health")
      return resp({ok: true, servico: "cytoons-estudio-api", ia_configurada: !!env.NVIDIA_API_KEY,
        modelo: env.MODELO || "nvidia/nemotron-3.5-lightning-30b-a3b", limite_hora: LIMITE,
        gerador: env.GERADOR || "colab-ponte", geradores: Object.keys(GERADORES)});
    if (u.pathname.startsWith("/fila/")) return fila(req, env, u.pathname.slice(5));
    if (u.pathname !== "/roteiro" || req.method !== "POST") return resp({erro: "rota não existe"}, 404);

    let b = {}; try { b = await req.json(); } catch (e) { return resp({erro: "JSON inválido"}, 400); }
    const frase = String(b.frase || "").trim().replace(/\s+/g, " ");
    if (frase.length < 8) return resp({erro: "Escreva uma frase um pouco maior."}, 400);
    if (frase.length > 400) return resp({erro: "Frase muito longa (até 400 letras)."}, 400);

    const q = await quem(req, env);
    if (q.erro) return resp({erro: q.erro}, q.s);
    if (!env.NVIDIA_API_KEY) return resp({erro: "O roteirista ainda não foi ligado (falta a chave NVIDIA no servidor).", ia_configurada: false}, 503);

    // limite simples: LIMITE roteiros por hora por convite/chave
    const hora = Math.floor(Date.now() / 3600000), k = "rl:" + q.id + ":" + hora;
    const usados = Number(await env.LIM.get(k) || 0);
    if (usados >= LIMITE) return resp({erro: `Limite de ${LIMITE} roteiros por hora. Tente daqui a pouco.`, restantes_hora: 0}, 429);
    await env.LIM.put(k, String(usados + 1), {expirationTtl: 7200});

    const n = Math.max(1, Math.min(5, q.max_cenas, Number(b.n) || 4));
    const maxSeg = Math.min(5, q.max_seg, Number(b.max_seg) || 5);
    let rot = null, ult = "";
    for (let t = 0; t < 2 && !rot; t++) {
      try { rot = limpar(await nemotron(env, frase, n, String(b.estilo || "").slice(0, 40), b.formato === "v" ? "v" : "h"), n, maxSeg); }
      catch (e) { ult = e.message; }
    }
    if (!rot) return resp({erro: "O roteirista não respondeu direito agora. Tente de novo.", detalhe: ult}, 502);
    if (rot.erro) return resp({erro: rot.erro, bloqueado: true}, 422);
    return resp({roteiro: rot, modelo: env.MODELO || "nvidia/nemotron-3.5-lightning-30b-a3b", restantes_hora: LIMITE - usados - 1});
  }
};
