// cytoons-ponte v3: endereço do Colab + fila de pedidos do Estúdio + convites de testadores (plano Free, KV)
// Admin (header x-chave = secret CHAVE do Worker) — tudo da v2 continua igual:
//   PUT  /colab        body {url, codigo}            -> grava {url, codigo, hora}
//   GET  /colab                                       -> lê
//   POST /pedido       body {pedido, imagem_b64?, imagem_nome?} -> {id, estado:"novo"}
//   GET  /pedidos[?estado=novo|todos|ligando,...]     -> lista resumida (padrão: novo); cada item traz convite/testador se veio de convite
//   GET  /pedido/{id}                                 -> registro (sem a imagem)
//   GET  /pedido/{id}/imagem                          -> {imagem_b64, imagem_nome}
//   PATCH /pedido/{id} body {estado?, cena?, total?, mensagem?, videos?, filme?} -> registro
//   POST /convite      body {nome, codigo?, limite_pedidos?, max_cenas?, max_seg_cena?} -> convite (código aleatório se não vier)
//   GET  /convites                                    -> {convites:[...]}
//   PATCH /convite/{codigo} body {ativo?, limite_pedidos?, max_cenas?, max_seg_cena?, nome?, usados?} -> convite
//   DELETE /convite/{codigo}                          -> apaga o convite (os pedidos ficam)
// Testador (header x-convite = código; ou ?convite= só no download do vídeo):
//   GET  /convite/eu                                  -> {nome, restantes, limites, estudio_ligado, pedidos:[só os dele]}
//   POST /pedido       (mesmo body)                   -> valida ativo, limites e intervalo; desconta 1
//   GET  /pedido/{id}, /pedido/{id}/imagem            -> só pedidos do mesmo convite
//   GET  /pedido/{id}/video/{vid}                     -> baixa o vídeo do Colab pela ponte (o testador nunca vê o código do Colab)
// Estados: novo -> ligando -> gerando -> pronto | erro
const CORS = {"access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,POST,PATCH,DELETE,OPTIONS",
  "access-control-allow-headers": "x-chave,x-convite,content-type", "access-control-expose-headers": "content-disposition"};
const resp = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {...CORS, "content-type": "application/json"}});
const ESTADOS = ["novo", "ligando", "gerando", "pronto", "erro"];
const MAX_IMG = 8 * 1024 * 1024; // base64
const MAX_IMG_TESTADOR = 3 * 1024 * 1024;
const INTERVALO_MS = 2 * 60 * 1000; // 1 pedido a cada 2 min por convite
const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem 0/O/1/I
const PADRAO = {limite_pedidos: 3, max_cenas: 3, max_seg_cena: 5};
const resumo = r => ({id: r.id, estado: r.estado, criado: r.criado, atualizado: r.atualizado, titulo: r.titulo,
  cena: r.cena || 0, total: r.total || 0, mensagem: r.mensagem || "", ...(r.convite ? {convite: r.convite, testador: r.testador || ""} : {})});
async function lerLista(env) { const v = await env.PONTE.get("lista"); return v ? JSON.parse(v) : []; }
async function gravarLista(env, l) { await env.PONTE.put("lista", JSON.stringify(l.slice(0, 200))); }
async function lerJ(env, k, d = null) { const v = await env.PONTE.get(k); return v ? JSON.parse(v) : d; }
function novoId() {
  const d = new Date(Date.now() - 3 * 3600e3).toISOString(); // horário de Brasília
  return d.slice(0, 10).replace(/-/g, "") + "-" + d.slice(11, 16).replace(":", "") + "-" + Math.random().toString(36).slice(2, 6);
}
function novoCodigo(n = 6) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => ALFA[x % ALFA.length]).join(""); }
const normCod = c => String(c || "").trim().toUpperCase();
const segundos = t => { const m = String(t || "").match(/(\d+(?:[.,]\d+)?)\s*s\b/i); return m ? parseFloat(m[1].replace(",", ".")) : NaN; };
const restantes = c => Math.max(0, (c.limite_pedidos || 0) - (c.usados || 0));
const publicoConvite = c => ({nome: c.nome, ativo: c.ativo, limite_pedidos: c.limite_pedidos, max_cenas: c.max_cenas,
  max_seg_cena: c.max_seg_cena, usados: c.usados, restantes: restantes(c)});
const semColab = r => { const o = {...r}; delete o.colab; return o; };
const num = (v, min, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };

async function estudioLigado(env) {
  const c = await lerJ(env, "colab");
  if (!c || !c.url) return false;
  try { const r = await fetch(c.url + "/ping", {headers: {"x-codigo": c.codigo || ""}, signal: AbortSignal.timeout(5000)}); return r.ok; }
  catch (e) { return false; }
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
    const u = new URL(req.url), p = u.pathname.replace(/\/+$/, "");
    const rotas = /^\/(colab|pedidos|convites|convite(\/[A-Za-z0-9-]+)?|pedido(\/[a-z0-9-]+(\/imagem|\/video\/[A-Za-z0-9_-]+)?)?)$/;
    if (!rotas.test(p)) return resp({ok: true, servico: "cytoons-ponte", versao: 3});

    // ---- quem é: admin (x-chave) ou testador (x-convite) ----
    // x-convite presente = testador, mesmo que venha x-chave junto (o convite sempre manda)
    const admin = !req.headers.get("x-convite") && !(/\/video\//.test(p) && u.searchParams.get("convite")) &&
      !!env.CHAVE && req.headers.get("x-chave") === env.CHAVE;
    let conv = null;
    if (!admin) {
      const cod = normCod(req.headers.get("x-convite") || (/\/video\//.test(p) ? u.searchParams.get("convite") : ""));
      if (!cod || !/^[A-Z0-9-]{4,20}$/.test(cod)) return resp({erro: "chave errada"}, 401);
      conv = await lerJ(env, "conv:" + cod);
      if (!conv) return resp({erro: "convite não existe"}, 401);
      if (!conv.ativo) return resp({erro: "convite desativado"}, 403);
      const livre = (p === "/convite/eu" && req.method === "GET") || (p === "/pedido" && req.method === "POST") ||
        (/^\/pedido\/[a-z0-9-]+(\/imagem|\/video\/[A-Za-z0-9_-]+)?$/.test(p) && req.method === "GET");
      if (!livre) return resp({erro: "só para o administrador"}, 403);
    }
    let b = {};
    if (["PUT", "POST", "PATCH"].includes(req.method)) { try { b = await req.json(); } catch (e) { return resp({erro: "json inválido"}, 400); } }

    // ---- testador: meus dados ----
    if (p === "/convite/eu") {
      if (!conv) return resp({erro: "use x-convite"}, 400);
      const l = (await lerLista(env)).filter(r => r.convite === conv.codigo).map(({convite, testador, ...r}) => r);
      return resp({...publicoConvite(conv), estudio_ligado: await estudioLigado(env), pedidos: l});
    }

    // ---- admin: convites ----
    if (p === "/convites" && req.method === "GET") {
      const cods = await lerJ(env, "convites", []);
      const l = [];
      for (const c of cods) { const v = await lerJ(env, "conv:" + c); if (v) l.push(v); }
      return resp({convites: l});
    }
    if (p === "/convite" && req.method === "POST") {
      let cod = normCod(b.codigo);
      if (cod && !/^[A-Z0-9-]{4,20}$/.test(cod)) return resp({erro: "código inválido (4 a 20 letras/números)"}, 400);
      if (cod === "EU") return resp({erro: "código reservado"}, 400);
      if (!cod) { do { cod = novoCodigo(); } while (await env.PONTE.get("conv:" + cod)); }
      else if (await env.PONTE.get("conv:" + cod)) return resp({erro: "código já existe"}, 409);
      const c = {codigo: cod, nome: String(b.nome || "Testador").slice(0, 60),
        limite_pedidos: num(b.limite_pedidos ?? PADRAO.limite_pedidos, 0, 100), max_cenas: num(b.max_cenas ?? PADRAO.max_cenas, 1, 20),
        max_seg_cena: num(b.max_seg_cena ?? PADRAO.max_seg_cena, 1, 10), usados: 0, ativo: true, criado: new Date().toISOString(), ultimo: ""};
      await env.PONTE.put("conv:" + cod, JSON.stringify(c));
      const cods = await lerJ(env, "convites", []); cods.push(cod); await env.PONTE.put("convites", JSON.stringify(cods));
      return resp(c);
    }
    const mc = p.match(/^\/convite\/([A-Za-z0-9-]+)$/);
    if (mc) {
      const cod = normCod(mc[1]), c = await lerJ(env, "conv:" + cod);
      if (!c) return resp({erro: "convite não existe"}, 404);
      if (req.method === "GET") return resp(c);
      if (req.method === "PATCH") {
        if (b.ativo !== undefined) c.ativo = !!b.ativo;
        if (b.nome !== undefined) c.nome = String(b.nome).slice(0, 60);
        for (const [k, mn, mx] of [["limite_pedidos", 0, 100], ["max_cenas", 1, 20], ["max_seg_cena", 1, 10], ["usados", 0, 100]])
          if (b[k] !== undefined) { const n = num(b[k], mn, mx); if (n === null) return resp({erro: k + " inválido"}, 400); c[k] = n; }
        await env.PONTE.put("conv:" + cod, JSON.stringify(c));
        return resp(c);
      }
      if (req.method === "DELETE") {
        await env.PONTE.delete("conv:" + cod);
        const cods = (await lerJ(env, "convites", [])).filter(x => x !== cod); await env.PONTE.put("convites", JSON.stringify(cods));
        return resp({ok: true, apagado: cod});
      }
      return resp({erro: "método"}, 405);
    }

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
      if (img.length > (conv ? MAX_IMG_TESTADOR : MAX_IMG)) return resp({erro: "imagem grande demais"}, 413);
      if (conv) {
        if (restantes(conv) <= 0) return resp({erro: "Seus vídeos de teste acabaram.", restantes: 0}, 403);
        if (b.pedido.cenas.length > conv.max_cenas) return resp({erro: `No modo testador são até ${conv.max_cenas} cenas.`}, 400);
        const durs = [b.pedido.duracao, ...b.pedido.cenas.map(c => c && c.duracao)].filter(Boolean);
        if (durs.some(d => !(segundos(d) <= conv.max_seg_cena))) return resp({erro: `No modo testador cada cena tem até ${conv.max_seg_cena} s.`}, 400);
        const falta = conv.ultimo ? INTERVALO_MS - (Date.now() - Date.parse(conv.ultimo)) : 0;
        if (falta > 0) return resp({erro: `Espere ${Math.ceil(falta / 1000)} s para enviar outro.`, espere_s: Math.ceil(falta / 1000)}, 429);
        // testador: só qualidade rápida
        b.pedido.formato = /9:16/.test(String(b.pedido.formato || "")) ? "Rápido 9:16" : "Rápido 16:9";
      }
      const agora = new Date().toISOString(), id = novoId();
      const reg = {id, estado: "novo", criado: agora, atualizado: agora, titulo: String(b.pedido.titulo || "").slice(0, 80),
        cena: 0, total: b.pedido.cenas.length, mensagem: "Na fila", videos: [], filme: "", tem_imagem: !!img, pedido: b.pedido,
        ...(conv ? {convite: conv.codigo, testador: conv.nome} : {})};
      if (conv) { conv.usados = (conv.usados || 0) + 1; conv.ultimo = agora; await env.PONTE.put("conv:" + conv.codigo, JSON.stringify(conv)); }
      await env.PONTE.put("ped:" + id, JSON.stringify(reg));
      if (img) await env.PONTE.put("img:" + id, JSON.stringify({imagem_b64: img, imagem_nome: String(b.imagem_nome || "cena01_base.jpg")}));
      const l = await lerLista(env); l.unshift(resumo(reg)); await gravarLista(env, l);
      return resp({ok: true, id, estado: "novo", ...(conv ? {restantes: restantes(conv)} : {})});
    }

    const m = p.match(/^\/pedido\/([a-z0-9-]+)(\/imagem|\/video\/([A-Za-z0-9_-]+))?$/);
    if (m) {
      const id = m[1];
      const v = await env.PONTE.get("ped:" + id);
      if (!v) return resp({erro: "pedido não existe"}, 404);
      const reg = JSON.parse(v);
      if (conv && reg.convite !== conv.codigo) return resp({erro: "pedido não existe"}, 404); // isolamento
      if (m[2] === "/imagem") { const iv = await env.PONTE.get("img:" + id); return iv ? resp(JSON.parse(iv)) : resp({erro: "sem imagem"}, 404); }
      if (m[3]) {
        const vid = m[3];
        if (vid !== reg.filme && !(reg.videos || []).some(x => x.id === vid)) return resp({erro: "vídeo não é deste pedido"}, 404);
        const c = await lerJ(env, "colab");
        if (!c || !c.url) return resp({erro: "estúdio desligado"}, 503);
        let r;
        try { r = await fetch(c.url + "/video/" + vid, {headers: {"x-codigo": c.codigo || ""}}); } catch (e) { return resp({erro: "estúdio desligado"}, 503); }
        if (!r.ok) return resp({erro: r.status === 404 ? "o estúdio reiniciou e perdeu este vídeo" : "estúdio desligado"}, r.status === 404 ? 404 : 503);
        return new Response(r.body, {headers: {...CORS, "content-type": r.headers.get("content-type") || "video/mp4",
          "content-disposition": `attachment; filename="cytoons_${id}_${vid}.mp4"`}});
      }
      if (req.method === "GET") return resp(conv ? semColab(reg) : reg);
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
