// CyToons Agentes · cérebro de IA (Cloudflare Worker + Workers AI)
// Binding necessário: AI (Workers AI)
const MODELO = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};
const TONS = {
  formal: 'Fale de forma educada e profissional.',
  amigavel: 'Fale de forma simpática e acolhedora.',
  divertido: 'Fale de forma divertida e leve, com no máximo um emoji.'
};

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (req.method === 'GET') return json({ ok: true, servico: 'CyToons Agentes IA' });
    if (req.method !== 'POST') return json({ erro: 'use POST' }, 405);
    let b;
    try { b = await req.json(); } catch (e) { return json({ erro: 'json inválido' }, 400); }
    const pergunta = String(b.pergunta || '').slice(0, 500);
    if (!pergunta) return json({ erro: 'pergunta vazia' }, 400);
    const nome = String(b.nome || 'Cydrak').slice(0, 40);
    const passos = (b.passos || []).slice(0, 30).map((p, i) => `${i}: ${String(p.nome || '').slice(0, 60)} — ${String(p.texto || '').slice(0, 200)}`).join('\n');
    const faq = (b.perguntas || []).slice(0, 40).map(q => `P: ${String(q.p).slice(0, 200)}\nR: ${String(q.r).slice(0, 400)}`).join('\n');
    const pagina = String(b.pagina || '').slice(0, 4000);
    const conhecimento = String(b.conhecimento || '').slice(0, 6000);
    const areas = (b.areas || []).slice(0, 12).map(String).join(', ');
    const historico = (b.historico || []).slice(-6).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 500) }));

    const sistema = `Você é ${nome}, o dragãozinho mascote deste site. Fale em português do Brasil. ${TONS[b.personalidade] || TONS.amigavel}
${String(b.instrucoes || '').slice(0, 1000)}
REGRAS:
- O CONHECIMENTO traz os serviços e o portfólio (séries, curtas e demos). Use-o ativamente: cite nomes de séries, estilos e serviços quando perguntarem o que fazemos ou já fizemos.
- Responda SOMENTE com base em CONHECIMENTO, PERGUNTAS FREQUENTES e TEXTO DA PÁGINA abaixo. Se a pergunta for sobre outro assunto (política, receitas, piadas, outras empresas, tarefas gerais), diga com gentileza que só pode ajudar com os serviços daqui e ofereça ajuda com um orçamento.
- Nunca invente preços, prazos, clientes ou políticas. Preço e prazo saem na proposta.
- Máximo 3 frases curtas.
- Quando o visitante quiser um orçamento, contratar, ou descrever o que precisa, ajude a montar a solicitação: pergunte o que faltar (o que ele precisa e um e-mail ou WhatsApp para resposta; nome e empresa são bem-vindos), um item por vez. Assim que souber o que ele precisa, preencha "formulario" com o que já tiver (e atualize nas próximas respostas) e diga que deixou o formulário preenchido para ele revisar e tocar em Enviar.
- Se a resposta envolver um elemento da tela, coloque o número dele em "apontar".
Responda SOMENTE com JSON neste formato:
{"resposta": "...", "apontar": número ou null, "formulario": null ou {"nome": "", "contato": "", "empresa": "", "area": "uma de: ${areas || 'Não sei ainda'}", "detalhe": "resumo claro do pedido"}}

CONHECIMENTO:
${conhecimento || '(vazio)'}

ELEMENTOS DA TELA:
${passos || '(nenhum)'}

PERGUNTAS FREQUENTES:
${faq || '(nenhuma)'}

TEXTO DA PÁGINA:
${pagina || '(vazio)'}`;

    try {
      const r = await env.AI.run(MODELO, {
        messages: [{ role: 'system', content: sistema }, ...historico, { role: 'user', content: pergunta }],
        max_tokens: 400,
        temperature: 0.3
      });
      let txt = (r && (r.response ?? r.result?.response)) || '';
      if (typeof txt !== 'string') txt = JSON.stringify(txt);
      let out = { resposta: txt.trim(), apontar: null, formulario: null };
      const m = txt.match(/\{[\s\S]*\}/);
      if (m) { try { const j = JSON.parse(m[0]); out = { resposta: String(j.resposta || '').trim() || out.resposta, apontar: Number.isInteger(j.apontar) ? j.apontar : null, formulario: (j.formulario && typeof j.formulario === 'object') ? j.formulario : null }; } catch (e) {} }
      return json(out);
    } catch (e) {
      return json({ erro: 'ia indisponível', detalhe: String(e).slice(0, 200) }, 502);
    }
  }
};

function json(o, s = 200) {
  return new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
}
