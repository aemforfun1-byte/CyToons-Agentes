#!/bin/bash
# CyToons Estúdio — monitor da Hark
# uso: monitor.sh [PASTA_DO_PEDIDO/saida | ID_DO_JOB]
# Na Hark: shell com credentials=[{"provider":"cytoons-ponte"}] (a chave entra sozinha).
# Fora da Hark: CYTOONS_CHAVE=... monitor.sh ...
P=https://cytoons-ponte.aemforfun1.workers.dev/colab
HK=(); [ -n "$CYTOONS_CHAVE" ] && HK=(-H "x-chave: $CYTOONS_CHAVE")
J=$(curl -s -m 20 "${HK[@]}" $P)
U=$(echo "$J" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("url",""))' 2>/dev/null)
C=$(echo "$J" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("codigo",""))' 2>/dev/null)
HR=$(echo "$J" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("hora",""))' 2>/dev/null)
[ -z "$U" ] && { echo "🔴 Ponte sem endereço ($J)"; exit 4; }
echo "Ponte: $U (gravado $HR)"
PING=$(curl -s -m 20 -H "x-codigo: $C" $U/ping)
echo "$PING" | grep -q '"ok"' && echo "🟢 Colab no ar: $PING" || { echo "🔴 Colab não respondeu: ${PING:0:200}"; exit 4; }
ID=$1
if [ -n "$1" ] && [ -d "$1" ]; then
  [ -f "$1/atual.txt" ] && { read N ID < "$1/atual.txt"; echo "Cena atual: $N"; } || ID=""
  ls "$1"/cena*.mp4 2>/dev/null | sed 's/^/  pronto: /'
fi
[ -n "$ID" ] && echo "Job $ID: $(curl -s -m 20 -H "x-codigo: $C" $U/status/$ID)"
exit 0
