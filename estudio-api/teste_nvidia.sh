#!/bin/sh
# Teste do prompt direto na API NVIDIA (no sandbox a chave é injetada; fora dele, exporte NVIDIA_API_KEY)
# uso: ./teste_nvidia.sh "frase" [N]
cd "$(dirname "$0")"
node -e "import('./prompt.js').then(({SISTEMA,usuario})=>process.stdout.write(JSON.stringify({model:'nvidia/nemotron-3.5-lightning-30b-a3b',temperature:0.6,max_tokens:1400,chat_template_kwargs:{enable_thinking:false},messages:[{role:'system',content:SISTEMA},{role:'user',content:usuario(process.argv[1],Number(process.argv[2]||4),'Aquarela 2D','h')}]})))" "$1" "${2:-4}" > /tmp/cyt_body.json
AUTH=""; [ -n "$NVIDIA_API_KEY" ] && AUTH="Authorization: Bearer $NVIDIA_API_KEY"
curl -s https://integrate.api.nvidia.com/v1/chat/completions -H 'content-type: application/json' ${AUTH:+-H "$AUTH"} -d @/tmp/cyt_body.json |
 python3 -c "import sys,json;d=json.load(sys.stdin);print(d['choices'][0]['message']['content'])"
