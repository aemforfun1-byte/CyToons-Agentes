#!/bin/sh
# Uso: ./deploy.sh  (ou GERADOR=modal ./deploy.sh para trocar o backend de vídeo)
# Publica o Worker cytoons-estudio-api pela API (token Cloudflare com Edit Workers). Mantém o secret NVIDIA_API_KEY (keep_bindings).
cd "$(dirname "$0")"
A=dedb4f94e3e5f61d108c8cfbf372d61c; KV=a690b41949d843ab8c3ebb5de35bff28
META='{"main_module":"worker.js","compatibility_date":"2025-01-01","keep_bindings":["secret_text"],"bindings":[{"type":"service","name":"PONTE_SVC","service":"cytoons-ponte","environment":"production"},{"type":"kv_namespace","name":"LIM","namespace_id":"'$KV'"},{"type":"plain_text","name":"MODELO","text":"nvidia/nemotron-3.5-lightning-30b-a3b"},{"type":"plain_text","name":"LIMITE_HORA","text":"30"},{"type":"plain_text","name":"GERADOR","text":"'${GERADOR:-colab-ponte}'"},{"type":"plain_text","name":"PONTE","text":"https://cytoons-ponte.aemforfun1.workers.dev"}]}'
curl -s -X PUT "https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/cytoons-estudio-api" \
 -F "metadata=$META;type=application/json" \
 -F "worker.js=@worker.js;filename=worker.js;type=application/javascript+module" \
 -F "prompt.js=@prompt.js;filename=prompt.js;type=application/javascript+module" | python3 -c "import sys,json;d=json.load(sys.stdin);print('deploy',d['success'],d['errors'])"
curl -s -X POST "https://api.cloudflare.com/client/v4/accounts/$A/workers/scripts/cytoons-estudio-api/subdomain" -H 'content-type: application/json' -d '{"enabled":true,"previews_enabled":false}' | python3 -c "import sys,json;d=json.load(sys.stdin);print('workers.dev',d['success'],d['errors'])"
