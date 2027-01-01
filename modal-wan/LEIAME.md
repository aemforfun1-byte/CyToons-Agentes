# modal-wan — gerador de vídeo do Estúdio no Modal (Wan2.2-TI2V-5B)

Estado (01/01/2027): **código pronto, NÃO publicado**. O Worker segue com `GERADOR=colab-ponte`.

## Peças
- `app.py` — app Modal `cytoons-wan`: Wan2.2-TI2V-5B (Diffusers), texto/imagem→vídeo, 24 fps, 480p (832×480 / 480×832) ou 720p.
  GPU A10G, `max_containers=1`, `scaledown_window=60`, timeout 900 s por cena; pesos no Volume `cytoons-wan-pesos` (baixados uma vez por `baixar`, só CPU);
  MP4 no Volume `cytoons-wan-saidas`; estado no Dict `cytoons-wan-pedidos`. Rotas = contrato da ponte
  (`POST /pedido`, `GET /pedido/{id}`, `GET /pedido/{id}/video/{vid}`, `GET /convite/eu`, `GET /colab`), protegidas pelo header `x-modal-token`
  (= secret Modal `cytoons-wan-token`, chave `CYTOONS_MODAL_TOKEN`; o mesmo valor vai como secret `MODAL_TOKEN` no Worker). Extras no pedido: `passos`, `resolucao`, `semente`.
- `relay.py` — relay local sem senha para o proxy do sandbox (o python-socks recusa o `:` do login do proxy).
- `vovo-acordado.png` — primeiro quadro do demo do Cydrak (960×523, horizontal → 832×480).
- `deploy-github-actions.yml` — deploy alternativo pelo GitHub Actions.

## Bloqueios encontrados
1. O proxy de identidade da Hark só fala **HTTP/1.1** (ALPN sem h2); o cliente Modal usa **gRPC/HTTP2** → `modal deploy` não passa pelo proxy.
   (Chamada unária gRPC por HTTP/1.1 com `te: trailers` passa, mas o CLI não funciona assim.)
2. O token injetado é recusado pelo Modal (`Token validation failed`). O segredo salvo no cofre termina em "byte": provavelmente é o comando inteiro
   `modal token set --token-id ... --token-secret ... --profile=aemforfun1-byte`, não só o Token Secret (`as-...`).

## Para destravar (uma das duas)
- A) GitHub Actions: pôr os 3 secrets no repo e copiar o yml para `.github/workflows/`, rodar manualmente.
- B) Regravar no cofre só o valor `as-...` e usar uma ponte h2→HTTP/1.1 local (não testada).
Depois: `MODAL_URL` (var) + `MODAL_TOKEN` (secret) no Worker e `GERADOR=modal ./estudio-api/deploy.sh`.

## Custo estimado
A10G ~US$ 1,10/h. Cena de 3 s 480p com 30 passos: ~3–6 min de GPU + carga do modelo ≈ US$ 0,10–0,15. Download dos pesos em CPU (centavos).
Primeiro teste sugerido: `passos=10`, 1 s, para conferir (≈ US$ 0,03–0,05).
