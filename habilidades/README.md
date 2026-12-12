# Habilidades (skills) CyToons

Biblioteca de habilidades de produção de vídeo para usar nos apps e agentes da CyToons.

| Habilidade | Para quê | Observações |
|---|---|---|
| `video-script-quality-review` | Revisar MP4/MOV: metadados, transcrição, cenas, som, sincronismo e aderência ao roteiro | Inclui `scripts/inspect_video.py` (ffprobe + silencedetect) e modelo de relatório. Comandos `manus-*` são do Manus; fora dele, usar Whisper/ASR local. |
| `vertical-kids-series-production` | Produzir Shorts infantis 3D verticais em série (personagens e vozes fixos, montagem FFmpeg determinística) | `generate_speech` e `manus-speech-to-text` são ferramentas do Manus; fora dele, trocar pelo TTS/ASR disponível. |
| `muapi-talking-baby-video` | Vídeo viral de bebê falante (imagem + animação) | Usa a API paga muapi.ai (precisa `MUAPI_API_KEY`). Pode ser adaptado para Kling/Vidu/modelos abertos. |
| `seedance-recipes` | Receitas de prompt Seedance 2.0 por gênero (produto, drama, animação, short drama etc.) | MIT, autora Iamemily2050. As referências citadas (`../../references/*.md`) estão no repositório original: https://github.com/Emily2040/seedance-2.0 |

Adicionado em 2026-12-11.
