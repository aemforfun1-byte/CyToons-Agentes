#!/bin/sh
# Publica o app no Cloudflare Pages "cytoons-estudio" (Direct Upload via API, sem wrangler).
cd "$(dirname "$0")"; python3 montar_worker.py || exit 1
A=dedb4f94e3e5f61d108c8cfbf372d61c
curl -s -X POST "https://api.cloudflare.com/client/v4/accounts/$A/pages/projects/cytoons-estudio/deployments" \
 -F 'manifest={}' -F 'branch=main' -F '_worker.js=@dist/_worker.js;filename=_worker.js;type=application/javascript' |
 python3 -c "import sys,json;d=json.load(sys.stdin);r=d.get('result') or {};print('deploy',d['success'],d['errors'],r.get('url'))"
