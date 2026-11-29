# 02 — Front-end e experiência
[Voltar ao índice](README.md)

## Arquivos e funções

| Arquivo | Para que serve |
|---|---|
| [public/html/index.html](../../public/html/index.html) | Estrutura das telas, celular virtual, menu, modais e inclusão dos módulos |
| [training.js](../../public/static/js/training.js) | Navegação, pré-teste, login, atividades guiadas, progresso e estado |
| [app.css](../../public/static/css/app.css) | Estilos principais |
| [onboarding.js](../../public/static/js/onboarding.js) / [onboarding.css](../../public/static/css/onboarding.css) | Tutorial inicial |
| [accessibility.js](../../public/static/js/accessibility.js) / [accessibility.css](../../public/static/css/accessibility.css) | Fonte, contraste, narração e preferências |
| [accessibility-external.js](../../public/static/js/accessibility-external.js) | Controles de acessibilidade fora do simulador |
| [free-mode.js](../../public/static/js/free-mode.js) / [free-mode.css](../../public/static/css/free-mode.css) | Experiência de simulação livre, história, mensagens, conclusão |
| [free-video.js](../../public/static/js/free-video.js) / [free-video.css](../../public/static/css/free-video.css) | Interface de ligação/vídeo, reprodução e integração de voz/avatar |
| [web-apps-v11216.js](../../public/static/js/web-apps-v11216.js) / [web-more-apps-v11219.js](../../public/static/js/web-more-apps-v11219.js) | Interfaces adicionais simuladas |
| [channels/web/](../../public/static/channels/web/) | Ajustes da experiência Web, ícones, diálogo, eventos e gamificação |
| [platform-channel-v11160.js](../../public/static/js/platform-channel-v11160.js) | Seleção do canal e experiência compartilhada |

## Fluxo do aluno

```mermaid
flowchart TD
 H[Home] --> P[Pré-teste para novo aluno]
 H --> E[Entrada de aluno existente]
 P --> C[Cadastro e login]
 E --> C
 C --> M[Central / menu de aprendizagem]
 M --> G[Selecionar trilha e atividade]
 G --> V[Instrução / vídeo]
 V --> Q[Quero praticar]
 Q --> T[Atividade no celular virtual]
 T --> R[Resultado e progresso]
 R --> M
 M --> L[Modo Livre]
 L --> S[História e aviso de simulação]
 S --> X[Conversa ou chamada educativa]
 X --> Y[Feedback e nível]
 Y --> M
```

Este diagrama representa a experiência de produto; verificar variações reais para visitante, conta existente e retorno de treino. Em training.js, procure por startTraining, pretestLocked, pretestAllowsView, startLessonFlow, renderGuidedActivity, saveLessonComplete, syncProgressEvent, loadServerProgress. Pré-teste bloqueia navegação fora da atividade permitida. Progresso local pendente pode ser associado à conta depois da entrada.

## Atividades e catálogo

[Catálogo JS](../../src/catalogo.js), [JSON](../../data/modulos.json) e [SQL](../../banco/schema.sql) descrevem módulos, capítulos, atividades, códigos, resumos e mídias. Não presuma que editar um deles atualiza automaticamente os demais. Os temas do catálogo incluem Pix, segurança, WhatsApp, ajustes, GOV.BR e apps seguros; a interface também simula fotos, Gmail, SMS, YouTube, Maps e Agenda.

Modo guiado: instruções orientam ações dentro do celular, com feedback de acerto e progresso. Modo Livre: história contextualiza a situação, aluno age sem alternativas obrigatórias, e recebe avaliação educativa. Não conectar aplicativos ou pagamentos reais.

## Design e acessibilidade

Os estilos responsivos versionados ficam em [public/static/css/](../../public/static/css/); destaque para home-responsive-v11238.css, home-fullscreen-parity-v11253.css, learning-cards-v11236.css, mobile-safe-header-v11231.css e arquivos específicos de apps. Antes de alterar, inspecione a ordem de carregamento e seletores de plataforma. Teste 320 px até desktop, orientação, teclado virtual, rolagem interna, safe area, zoom/tamanho de fonte, foco, contraste e leitura por voz. Consulte [auditoria WCAG](../acessibilidade-wcag22.md); presença de testes não é certificação de conformidade.

Regressões críticas: login sem menu, guia fora do celular, pré-teste liberando outras telas, fullscreen voltando à Home antiga, conteúdo cortado com fonte grande, teclado impedindo digitação. Preserve a V112.89 como referência.
