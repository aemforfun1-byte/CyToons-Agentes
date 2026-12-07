// cytoons-ponte: guarda o endereço atual do Colab do Estúdio (plano Free, KV)
// PUT /colab  (x-chave) body {url, codigo}  -> grava {url, codigo, hora}
// GET /colab  (x-chave)                     -> lê
const CORS = {"access-control-allow-origin": "*", "access-control-allow-methods": "GET,PUT,OPTIONS",
  "access-control-allow-headers": "x-chave,content-type"};
const resp = (o, s = 200) => new Response(JSON.stringify(o), {status: s, headers: {...CORS, "content-type": "application/json"}});
export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, {headers: CORS});
    const u = new URL(req.url);
    if (u.pathname !== "/colab") return resp({ok: true, servico: "cytoons-ponte"});
    if (!env.CHAVE || req.headers.get("x-chave") !== env.CHAVE) return resp({erro: "chave errada"}, 401);
    if (req.method === "GET") {
      const v = await env.PONTE.get("colab");
      return resp(v ? JSON.parse(v) : {url: "", codigo: "", hora: ""});
    }
    if (req.method === "PUT") {
      let b; try { b = await req.json(); } catch (e) { return resp({erro: "json inválido"}, 400); }
      const url = String(b.url || "").trim().replace(/\/$/, ""), codigo = String(b.codigo || "").trim();
      if (url && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) return resp({erro: "url inválida"}, 400);
      const reg = {url, codigo, hora: new Date().toISOString()};
      await env.PONTE.put("colab", JSON.stringify(reg));
      return resp({ok: true, ...reg});
    }
    return resp({erro: "método"}, 405);
  }
};
