// cytoons-ponte v2: endereço do Colab + fila de pedidos do Estúdio (plano Free, KV)
// Todas as rotas pedem o header x-chave (= secret CHAVE do Worker).
// PUT  /colab        body {url, codigo}            -> grava {url, codigo, hora}
// GET  /colab                                       -> lê
// POST /pedido       body {pedido, imagem_b64?, imagem_nome?} -> {id, estado:"novo"}
// GET  /pedidos[?estado=novo|todos|ligando,...]     -> lista resumida (padrão: novo)
// GET  /pedido/{id}                                 -> registro (sem a imagem)
// GET  /pedido/{id}/imagem                          -> {imagem_b64, imagem_nome}
// PATCH /pedido/{id} body {estado?, cena?, total?, mensagem?, videos?, filme?} -> registro
// Estados: novo -> ligando -> gerando -> pronto | erro
const CORS = {"access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,POST,PATCH,OPTIONS",
  "access-control-allow-headers": "x-chave,content-type"};
const resp = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {...CORS, "content-type": "application/json"}});
const ESTADOS = ["novo", "ligando", "gerando", "pronto", "erro"];
const MAX_IMG = 8 * 1024 * 1024; // base64
const resumo = r => ({id: r.id, estado: r.estado, criado: r.criado, atualizado: r.atualizado, titulo: r.titulo,
  cena: r.cena || 0, total: r.total || 0, mensagem: r.mensagem || ""});
async function lerLista(env) { const v = await env.PONTE.get("lista"); return v ? JSON.parse(v) : []; }
async function gravarLista(env, l) { await env.PONTE.put("lista", JSON.stringify(l.slice(0, 200))); }
function novoId() {
  const d = new Date(Date.now() - 3 * 3600e3).toISOString(); // horário de Brasília
  return d.slice(0, 10).replace(/-/g, "") + "-" + d.slice(11, 16).replace(":", "") + "-" + Math.random().toString(36).slice(2, 6);
}
export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
    const u = new URL(req.url), p = u.pathname.replace(/\/+$/, "");
    const rotas = /^\/(colab|pedidos|pedido(\/[a-z0-9-]+(\/imagem)?)?)$/;
    if (!rotas.test(p)) return resp({ok: true, servico: "cytoons-ponte", versao: 2});
    if (!env.CHAVE || req.headers.get("x-chave") !== env.CHAVE) return resp({erro: "chave errada"}, 401);
    let b = {};
    if (["PUT", "POST", "PATCH"].includes(req.method)) { try { b = await req.json(); } catch (e) { return resp({erro: "json inválido"}, 400); } }

    if (p === "/colab") {
      if (req.method === "GET") { const v = await env.PONTE.get("colab"); return resp(v ? JSON.parse(v) : {url: "", codigo: "", hora: ""}); }
      if (req.method === "PUT") {
        const url = String(b.url || "").trim().replace(/\/$/, ""), codigo = String(b.codigo || "").trim();
        if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return resp({erro: "url inválida"}, 400);
        const reg = {url, codigo, hora: new Date().toISOString()};
        await env.PONTE.put("colab", JSON.stringify(reg));
        return resp({ok: true, ...reg});
      }
      return resp({erro: "método"}, 405);
    }

    if (p === "/pedidos" && req.method === "GET") {
      const q = (u.searchParams.get("estado") || "novo").split(",");
      const l = await lerLista(env);
      return resp({pedidos: q.includes("todos") ? l : l.filter(r => q.includes(r.estado))});
    }

    if (p === "/pedido" && req.method === "POST") {
      if (!b.pedido || !Array.isArray(b.pedido.cenas) || !b.pedido.cenas.length) return resp({erro: "pedido sem cenas"}, 400);
      const img = String(b.imagem_b64 || "");
      if (img.length > MAX_IMG) return resp({erro: "imagem grande demais"}, 413);
      const agora = new Date().toISOString(), id = novoId();
      const reg = {id, estado: "novo", criado: agora, atualizado: agora, titulo: String(b.pedido.titulo || "").slice(0, 80),
        cena: 0, total: b.pedido.cenas.length, mensagem: "Na fila", videos: [], filme: "", tem_imagem: !!img, pedido: b.pedido};
      await env.PONTE.put("ped:" + id, JSON.stringify(reg));
      if (img) await env.PONTE.put("img:" + id, JSON.stringify({imagem_b64: img, imagem_nome: String(b.imagem_nome || "cena01_base.jpg")}));
      const l = await lerLista(env); l.unshift(resumo(reg)); await gravarLista(env, l);
      return resp({ok: true, id, estado: "novo"});
    }

    const m = p.match(/^\/pedido\/([a-z0-9-]+)(\/imagem)?$/);
    if (m) {
      const id = m[1];
      if (m[2]) { const v = await env.PONTE.get("img:" + id); return v ? resp(JSON.parse(v)) : resp({erro: "sem imagem"}, 404); }
      const v = await env.PONTE.get("ped:" + id);
      if (!v) return resp({erro: "pedido não existe"}, 404);
      const reg = JSON.parse(v);
      if (req.method === "GET") return resp(reg);
      if (req.method === "PATCH") {
        if (b.estado !== undefined) { if (!ESTADOS.includes(b.estado)) return resp({erro: "estado inválido"}, 400); reg.estado = b.estado; }
        if (b.cena !== undefined) reg.cena = Number(b.cena) || 0;
        if (b.total !== undefined) reg.total = Number(b.total) || 0;
        if (b.mensagem !== undefined) reg.mensagem = String(b.mensagem).slice(0, 300);
        if (Array.isArray(b.videos)) reg.videos = b.videos.slice(0, 60).map(x => ({n: Number(x.n) || 0, id: String(x.id || "").slice(0, 40)}));
        if (b.filme !== undefined) reg.filme = String(b.filme).slice(0, 40);
        if (b.colab !== undefined) reg.colab = String(b.colab).slice(0, 200);
        reg.atualizado = new Date().toISOString();
        await env.PONTE.put("ped:" + id, JSON.stringify(reg));
        const l = await lerLista(env), i = l.findIndex(r => r.id === id);
        if (i >= 0) l[i] = resumo(reg); else l.unshift(resumo(reg));
        await gravarLista(env, l);
        return resp(reg);
      }
      return resp({erro: "método"}, 405);
    }
    return resp({erro: "método"}, 405);
  }
};
