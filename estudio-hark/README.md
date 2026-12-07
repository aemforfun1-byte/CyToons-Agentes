# Estúdio — lado da Hark

## v0.5 (07/12/2026): fila na ponte, o Colab roda sozinho
- App v0.5: 3 passos (Estilo → Personagens e cenas → Enviar). Prompts saem prontos em inglês (MyMemory, reserva Google gtx; nunca mistura PT). **Enviar** grava o pedido na ponte (`POST /pedido`, se houver chave em ⚙️) e compartilha `pedido.json` (+ foto) com a Hark. Meus vídeos mostra o estado (Na fila / Hark ligando o Colab / Gerando cena 2 de 5 / Pronto) e baixa o vídeo completo e as cenas.
- Ponte v2 (`worker/cytoons-ponte.js`): `POST /pedido`, `GET /pedidos?estado=novo|todos`, `GET /pedido/{id}`, `GET /pedido/{id}/imagem`, `PATCH /pedido/{id}` (estado novo→ligando→gerando→pronto|erro, cena/total/mensagem/videos/filme). Tudo com `x-chave`.
- Notebook v3, célula 4 → servidor v6: depois de subir servidor+túnel, busca pedidos `novo` na ponte a cada 20 s e roda em sequência (cena 1 da foto ou de uma imagem criada pelo texto; demais do último quadro), junta tudo (`filme`) e vai dando PATCH. Vídeos ficam em `/video/{id}` para o app baixar.
- **A Hark só liga o Colab e vigia**: `monitor.py` (ou `monitor.sh`) imprime `SITUAÇÃO: OK | LIGAR_COLAB | TUNEL_CAIU | PARADO | OCIOSO`; `--marcar-ligando` marca o pedido como "Hark ligando o Colab"; `--arquivar REPO` grava `pedidos/AAAA-MM-DD_<id>/pedido.json` (+ foto até 1 MB) para commit no GitHub.
- `rodar_pedido.py --ponte ID` é só **reserva** (se a fila do Colab falhar); aceita pedido v2 sem foto e duração por cena; gera `filme.mp4`.

Formato do `pedido.json` v2 (v1 continua aceito):
```json
{"versao":2,"titulo":"","estilo":"3D Cartoon","estilo_id":"pixar","formato":"Rápido 16:9","duracao":"Longo (5 s)","semente":7,
 "imagem":null,"imagem_inicial":{"modo":"criar","descricao_pt":"...","prompt_en":"..."},
 "personagens":["..."],"encadeamento":"ultimo_quadro",
 "cenas":[{"n":1,"acao_pt":"...","prompt_en":"...","traducao":"ok","duracao":"Longo (5 s)"}]}
```
`imagem` = `"cena01_base.jpg"` quando o usuário mandou foto (`imagem_inicial.modo = "foto"`). `prompt_en` vazio + `traducao:"pendente"` = o Colab traduz `acao_pt`.

## v0.4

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

## Convites de testadores (ponte v3, 07/12/2026)
- Link do testador: `https://htmlpreview.github.io/?https://github.com/aemforfun1-byte/CyToons-Agentes/blob/main/estudio-app/index.html#convite=CODIGO`
  (use `#`, não `&`: o htmlpreview junta `&...` ao endereço do arquivo e dá 404). `#convite=SAIR` tira o aparelho do modo testador.
- Padrão de cada convite: 3 pedidos, até 3 cenas, até 5 s por cena, 1 pedido a cada 2 min, só qualidade Rápida.
- Admin (x-chave): `POST /convite {nome}`, `GET /convites`, `PATCH /convite/CODIGO {ativo, limite_pedidos, usados, ...}`, `DELETE /convite/CODIGO`.
- Testador (x-convite): `GET /convite/eu`, `POST /pedido`, `GET /pedido/ID` e `/pedido/ID/video/VID` só dos próprios pedidos. Não vê fila, endereço/código do Colab nem a chave.
- O Colab (célula 4, servidor v6) pega os pedidos de convite como qualquer outro (nada muda no notebook).
- `python3 monitor.py --testadores` lista os pedidos de testadores esperando (sai 3 se houver).
