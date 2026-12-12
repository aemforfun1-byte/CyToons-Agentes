---
name: vertical-kids-series-production
description: Produção econômica e determinística de Shorts infantis 3D verticais em séries recorrentes. Use para criar, corrigir, dublar, montar ou validar episódios de 15–60 segundos com personagens consistentes, vozes fixas, trilha baixa, cortes por cena e limite de tamanho.
---

# Produção de séries infantis verticais

Aplicar este fluxo quando o episódio precisa preservar personagens já aprovados, sincronizar falas em português brasileiro e entregar um MP4 vertical pequeno, sem texto na tela e sem marca-d’água.

## Princípios obrigatórios

- Preservar uma bíblia visual por série: cores, anatomia, acessórios, escala relativa, cenário, iluminação e número máximo de personagens por plano.
- Reutilizar referências aprovadas e alterar somente o que foi solicitado. Em correções, não regenerar cenas já aprovadas sem necessidade.
- Manter uma identidade vocal fixa por personagem. Registrar no manifesto o `voice_name` usado; nunca escolher uma voz nova a cada episódio.
- Separar geração visual, geração de voz, trilha, montagem e validação. Não confiar na sincronização automática de um clipe gerado quando o roteiro possui janelas rígidas.
- Entregar sem legendas, texto, logos ou marca-d’água, salvo se o roteiro exigir créditos explicitamente.
- Priorizar modo econômico: reutilizar trilhas, referências, vozes e cenas aprovadas; regenerar apenas tomadas defeituosas.

## Fluxo principal

1. **Auditar o projeto.** Localizar bíblia criativa, episódios aprovados, folhas de personagens, referências verticais, vozes, trilhas e scripts. Inspecionar duração, resolução, codecs e streams com `ffprobe`.
2. **Normalizar o briefing.** Transformar o roteiro em uma tabela de cenas com início, fim, personagens em quadro, ação visível, enquadramento, fala exata, janela de fala, efeitos e restrições negativas.
3. **Fixar continuidade.** Criar ou atualizar um manifesto com série, episódio, resolução, limite de MB, referências usadas, escala dos personagens, IDs de voz, arquivo de trilha e status de cada cena.
4. **Gerar cenas independentes.** Preferir uma tomada por janela visual. Especificar ação observável, movimento real, câmera, cenário, personagens permitidos e exclusões. Para close exclusivo, escrever explicitamente “somente este personagem em quadro” e “entra a partir de T=0”.
5. **Revisar antes do áudio.** Criar contatos visuais de cada tomada. Conferir identidade, acessórios, contagem de personagens, anatomia, movimento, enquadramento e cortes. Regenerar somente cenas reprovadas.
6. **Preparar vozes.** Usar `generate_speech` com uma voz fixa por personagem e `language_code: pt-BR`. Manter texto falado separado de instruções de estilo. Gerar por fala ou pensamento quando cada trecho precisa de timing independente.
7. **Medir e ajustar áudio.** Medir cada WAV com `ffprobe`. Primeiro reduzir ou reescrever pausas e regenerar; usar `atempo` somente para diferenças pequenas. Para frases curtas com pausas artificiais, gerar palavras ou frases curtas separadas e posicioná-las individualmente.
8. **Montar deterministicamente.** Concatenar as cenas silenciosas com FFmpeg. Construir a faixa de diálogo com `adelay` em milissegundos, `atempo` leve, `amix=duration=longest` e duração final de 30 s. Nunca usar `duration=first`, pois isso pode truncar o áudio depois da primeira fala.
9. **Mixar trilha e efeitos.** Reutilizar trilha aprovada quando possível. Manter música instrumental contínua, sem vocais, abaixo das vozes; como ponto inicial usar cerca de 0,15–0,22 de ganho linear e confirmar por loudness. Preservar efeitos de ação e água quando existirem.
10. **Codificar o MP4.** Usar H.264, pixel format `yuv420p`, áudio AAC, `+faststart`, resolução vertical solicitada e bitrate compatível com o limite de tamanho. Para Shorts de 30 s abaixo de 30 MB, começar em até 5–6 Mbps de vídeo e ajustar após medir.
11. **Validar integralmente.** Confirmar duração, dimensões, codecs, tamanho, decodificação sem erro, faixa de áudio de 30 s, ordem das falas, ausência de sobreposição, cortes, texto indevido e cena final. Extrair contato visual e transcrever o áudio final.
12. **Arquivar.** Salvar MP4, script de montagem, timeline HTML ou Markdown, manifesto e relatório de revisão. Versionar correções como `v2`, `v3` e registrar exatamente quais cenas foram trocadas.

## Modelo de tabela de cenas

Usar esta estrutura antes de gerar:

| Cena | Tempo | Personagens permitidos | Ação visível | Enquadramento | Fala e janela | Restrições |
|---|---|---|---|---|---|---|
| 1 | 0:00–0:05 | Zeca | ação completa com começo e fim | plano médio | 0:00,3–0:02,0 | sem personagens extras |

A fala deve começar alguns décimos após o corte quando isso estiver no roteiro. Nunca colocar duas falas na mesma janela sem instrução explícita.

## Regras para consistência visual

- Criar uma folha-mestra vertical dos personagens quando a série for nova ou quando um personagem estrear.
- Descrever cores, acessórios e anatomia em toda geração de cena; não depender apenas de memória textual.
- Fixar escala relativa: bebê muito menor que crianças, pai maior que os filhos e personagem auxiliar com tamanho especificado.
- Usar referências estáticas verticais válidas para geração de vídeo. Se uma referência de vídeo falhar, extrair quadros aprovados e reutilizá-los.
- Inspecionar quadros em vários pontos da tomada, não somente o primeiro. Movimento real deve contar a ação; uma sequência de quadros quase iguais não comprova animação.
- Quando uma correção for só de áudio, reutilizar o vídeo silencioso aprovado e substituir apenas a faixa de áudio.

## Regras para vozes fixas

Manter um mapa como este no manifesto:

```yaml
voices:
  zeca: Puck
  perola: Leda
  caco: Algieba
  mara: Sulafat
  lulu: effects-only
```

Os nomes acima são exemplos de uma produção; em um projeto existente, reutilizar os nomes realmente aprovados. Vozes clonadas ou personalizadas não são presumidas. Se os IDs anteriores não estiverem registrados, comparar amostras aprovadas e escolher uma nova identidade estável, informando a limitação.

Ao corrigir vozes, analisar o áudio do episódio anterior e do atual separadamente por timbre, idade percebida, gênero percebido, energia e naturalidade. Corrigir a identidade vocal antes de alterar o vídeo. Não trocar o timbre no meio de um episódio.

## Padrão de mixagem FFmpeg

Usar um input por fala e um input por trilha. Exemplo conceitual:

```bash
[0:a]aresample=48000,adelay=300:all=1,pan=stereo|c0=c0|c1=c0[v0];
[1:a]aresample=48000,adelay=5300:all=1,pan=stereo|c0=c0|c1=c0[v1];
[2:a]aresample=48000,adelay=15300:all=1,atempo=1.05,pan=stereo|c0=c0|c1=c0[v2];
[3:a]aresample=48000,atrim=0:30,volume=0.18[music];
[v0][v1][v2][music]amix=inputs=4:duration=longest:dropout_transition=0:normalize=0,
alimiter=limit=0.95,atrim=0:30,asetpts=N/SR/TB[aout]
```

Usar `duration=longest` e `-t 30`. Depois, extrair a faixa vocal sem música para conferir atrasos com `silencedetect` e transcrição.

## Correções seletivas

- **Imagem errada, áudio aprovado:** regenerar apenas a cena afetada, normalizar e substituir o intervalo correspondente.
- **Áudio errado, imagem aprovada:** manter o vídeo silencioso ou extrair o vídeo da versão aprovada; gerar/substituir somente a faixa de voz.
- **Personagem extra, acessório errado ou close contaminado:** regenerar a tomada com lista positiva de personagens e exclusões explícitas.
- **Áudio truncado:** verificar primeiro `amix=duration=longest`, duração dos WAVs e `-t 30`; não reencodar cenas sem necessidade.
- **Voz diferente:** comparar com episódios aprovados, corrigir `voice_name`, regenerar somente as falas e remontar.
- **Arquivo acima do limite:** reduzir bitrate de vídeo, manter H.264/yuv420p e validar novamente; não reduzir a fala a ponto de prejudicar inteligibilidade.

## Checklist de entrega

Executar, no mínimo:

```bash
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,sample_rate,channels \
  -of default=noprint_wrappers=1 final.mp4
ffmpeg -v error -i final.mp4 -f null -
ffmpeg -y -i final.mp4 -vf 'fps=1,scale=270:-1,tile=5x6' -frames:v 1 contact.png
manus-speech-to-text final.mp4 > transcription.txt
```

Aceitar somente quando o arquivo existir, decodificar sem erro, tiver duração exata, resolução correta, tamanho abaixo do limite e transcrição contendo todas as falas esperadas. Registrar também se o áudio está em volume normal, se a música está abaixo das vozes e se o corte final corresponde ao roteiro.
