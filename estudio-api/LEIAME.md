# CyToons Estúdio v0.6 — Pages + roteirista NVIDIA + fila desacoplada

## No ar
- App: https://cytoons-estudio.pages.dev (convite: `https://cytoons-estudio.pages.dev/#convite=CODIGO`; `#frase` abre direto a aba Da frase)
- API: https://cytoons-estudio-api.aemforfun1.workers.dev (`/health`, `POST /roteiro`, `/fila/*`)
- Ponte (sem mudança): https://cytoons-ponte.aemforfun1.workers.dev

## Peças
- `estudio-app/index.html` — app (aba nova **✨ Da frase**: frase → 3–5 cenas em cartões → "Mandar todas para a fila" ou "Ajustar no passo a passo"; selo "Roteiro com NVIDIA Nemotron").
- `estudio-api/` — Worker `cytoons-estudio-api`: `worker.js`, `prompt.js` (prompt do roteirista), `deploy.sh`, `teste_nvidia.sh` (testa o prompt direto na NVIDIA), `teste_local.mjs` (Worker com NVIDIA simulada).
- `estudio-pages/` — `montar_worker.py` embute o app num `_worker.js` e `deploy.sh` publica no Pages (Direct Upload por API; o upload de assets por JWT é barrado no sandbox).

## Roteirista
- Modelo `nvidia/nemotron-3.5-lightning-30b-a3b` (integrate.api.nvidia.com, `enable_thinking:false`), ~6 s por roteiro.
- Acesso: header `x-convite` (convite da ponte) ou `x-chave` (chave da ponte). Limite 30 roteiros/hora por convite/chave (KV `cytoons-estudio-api`). Testador fica no limite de cenas/segundos do convite.
- **Falta**: secret `NVIDIA_API_KEY` no Worker (Cloudflare > Workers > cytoons-estudio-api > Settings > Variables and Secrets > Add secret). Sem ele `/roteiro` responde 503 avisando. `deploy.sh` mantém o secret (`keep_bindings`).

## Fila de vídeo desacoplada (adaptador de gerador)
- O app fala só com `/fila/*` do Worker; a var `GERADOR` escolhe o backend: `colab-ponte` (hoje: repassa à ponte por service binding `PONTE_SVC`) ou `modal` (depois).
- Se o Worker cair, o app volta sozinho à ponte direta (fluxo antigo).
- Para Modal: criar um web endpoint com o mesmo contrato da ponte (`POST /pedido`, `GET /pedido/{id}`, `GET /pedido/{id}/video/{vid}`, `GET /convite/eu`, `GET /colab`), pôr `MODAL_URL` (var) e `MODAL_TOKEN` (secret) no Worker e publicar com `GERADOR=modal ./estudio-api/deploy.sh`. Sem `MODAL_URL` o adaptador responde 501.

## Observações
- Chave da ponte (admin) e rascunhos ficam no localStorage de cada endereço: no pages.dev é preciso colar a chave de novo em ⚙️. Testadores sincronizam os pedidos pela fila.
- Custo: Pages, Workers e KV no plano grátis; NVIDIA na cota gratuita da API.
