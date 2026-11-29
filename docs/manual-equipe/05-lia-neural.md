# 05 — LIA AI e Neural
[Voltar ao índice](README.md)

## Componentes diferentes

**LIA AI** é a experiência de assistência, conversa, voz e avatar. **Neural** é a camada de conhecimento, relações e sinais de aprendizagem. **Workers AI** é a infraestrutura de inferência chamada pelo servidor. **Kokoro** é uma opção de síntese de voz. Ter código de uma integração não significa que ela esteja ativada ou que um modelo seja treinado automaticamente.

```mermaid
flowchart LR
 A[Aluno em simulação] --> F[Interface Modo Livre]
 F --> W[Worker]
 W --> C[Orquestração de conversa]
 C --> N[Conhecimento revisado]
 N --> D[(D1 Neural)]
 C --> M[Workers AI]
 M --> C
 C --> F
 F --> T[Voz / avatar, quando disponíveis]
 F --> R[Feedback educativo]
 R --> W
 W --> D
```

## Onde implementar

| Arquivo | Função |
|---|---|
| [free-mode.js](../../public/static/js/free-mode.js) | Conversa e história, estado, início/fim, feedback |
| [free-chat.js](../../src/free-chat.js) | Orquestração no Worker, chamada a modelos Workers AI |
| [free-chat-guard-v11245.js](../../src/free-chat-guard-v11245.js), [free-chat-strict-v11246.js](../../src/free-chat-strict-v11246.js), [free-chat-story-v11249.js](../../src/free-chat-story-v11249.js) | Proteção e consistência dos cenários educativos |
| [lia-neural.js](../../src/lia-neural.js) | API e diagnóstico de conhecimento |
| [lia-neural-learning-v11196.js](../../src/lia-neural-learning-v11196.js) | Bootstrap, sinais agregados, insights e sugestões |
| [lia-neural-library-v11200.js](../../src/lia-neural-library-v11200.js), [lia-neural-seeds.js](../../src/lia-neural-seeds.js), [lia-neural-research-2026.js](../../src/lia-neural-research-2026.js) | Biblioteca e conteúdo de referência |
| [lia-training-examples-v11197.js](../../src/lia-training-examples-v11197.js) | Trechos opcionais, consentimento, triagem e exclusão |
| [Neural Web](../../public/static/channels/web/lia-neural-v11187.html) | Interface de visualização do Neural |
| [free-video.js](../../public/static/js/free-video.js), [lia-kokoro-browser.js](../../public/static/js/lia-kokoro-browser.js), [lia-neural-playback-v11261.js](../../public/static/js/lia-neural-playback-v11261.js) | Reprodução, motor de voz no navegador e vídeo |
| [lia_motor/server.py](../../lia_motor/server.py), [voice_natural.py](../../lia_motor/voice_natural.py) | Serviço opcional Python e síntese local |
| [lia-web-hq-tts.js](../../src/lia-web-hq-tts.js) | Integração externa opcional |

## Aprendizagem e dados

Sinais de resultado/turno classificam reações educativas em categorias e podem alimentar insights e sugestões. Nós e links representam conhecimento. Exemplos de diálogo são um recurso separado, com consentimento e triagem. Não são prova de gravação integral, nem de ajuste dos pesos do modelo. Conteúdo novo deve passar por revisão humana, avaliação de fontes e prevenção de dados pessoais antes de publicação. O objetivo é ensinar verificação de identidade, recusa de pedidos suspeitos e proteção de informações, não otimizar fraude.

## Configuração e voz

O wrangler.toml de referência habilita preparação automática do Neural e importação da biblioteca; exemplos estão configurados como disponíveis sob consentimento. Nele a integração de motor externo e voz/vídeo públicos está desabilitada, assim como a geração HQ paga ElevenLabs; os comentários descrevem voz neural Dora no navegador. Esses valores não comprovam os flags efetivos do painel nem o funcionamento em cada dispositivo. Kokoro depende do carregamento de modelos, capacidade do dispositivo e regras de reprodução do navegador. Voz, reconhecimento e vídeo podem ter limitações no iPhone; testar autorização por toque, interrupção, latência, sincronização e recuperação de erro.

A integração local pode utilizar Ollama e serviços Python opcionais; o site público não pode iniciar programas do notebook. Não expor chaves nem publicar prompts operacionais sensíveis ou trechos reais de alunos. Consultar [notas Neural](../plataformas/web/NEURAL_LIBRARY_ACTIVATE_V11200.md), [voz natural](../plataformas/web/LIA_VOZ_GRATUITA_FULLSCREEN_V11206.md) e [sincronização](../plataformas/SINCRONIZACAO_WEB_ANDROID_IOS_V11222.md).
