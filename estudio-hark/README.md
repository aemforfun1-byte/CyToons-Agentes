# Estúdio — lado da Hark

- `worker/cytoons-ponte.js`: Cloudflare Worker (plano Free + KV) em https://cytoons-ponte.aemforfun1.workers.dev/colab.
  `PUT /colab` grava `{url, codigo, hora}`, `GET /colab` lê. Header `x-chave` (a chave fica só no cofre e no secret `CHAVE` do Worker; nunca no repo).
- Notebook v3, célula 4 (servidor v5): campo `chave_ponte`; túnel cloudflared `--protocol http2` (45 s) com fallback Pinggy; avisa a ponte e reabre o túnel se cair. Prompt que começa com `EN:` não é traduzido.
- App v0.4, aba **Roteiro**: cenas encadeadas pelo último quadro; **Enviar** manda `imagem + pedido.json` à Hark; **Gerar direto** usa o Colab que estiver na ponte.
- `rodar_pedido.py PEDIDO.json IMAGEM [--parar-em-cada] [--liberar NN] [--max-seg 100]`: roda a fila, retomável; por cena grava `cenaNN.mp4`, `cenaNN_grade.jpg` (4 quadros), `transNN-MM.jpg` e `relatorio.md`.
- `monitor.sh [PASTA_saida | ID]`: lê a ponte, faz `/ping` e mostra o `/status` do job atual.
- Chave: na Hark, rode com a credencial `cytoons-ponte` (injetada no caminho). Fora: `CYTOONS_CHAVE=... ./monitor.sh`.

Formato do `pedido.json`:
```json
{"versao":1,"titulo":"","estilo":"Nenhum (só o meu texto)","formato":"Rápido 16:9","duracao":"Longo (5 s)","semente":7,
 "imagem":"cena01_base.png","personagens":["..."],"encadeamento":"ultimo_quadro",
 "cenas":[{"n":1,"acao_pt":"...","prompt_en":"...","traducao":"ok"}]}
```
