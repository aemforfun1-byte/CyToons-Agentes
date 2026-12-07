#!/bin/bash
# CyToons Estúdio — monitor da Hark (atalho para monitor.py; veja a ajuda lá)
# Na Hark: shell com credentials=[{"provider":"cytoons-ponte"}] (a chave entra sozinha).
# Fora da Hark: CYTOONS_CHAVE=... ./monitor.sh [--marcar-ligando] [--arquivar REPO]
exec python3 "$(dirname "$0")/monitor.py" "$@"
