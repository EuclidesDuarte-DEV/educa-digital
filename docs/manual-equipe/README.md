# Educa+ Digital — Documento Técnico e de Dados (README)

**Conecta Jovem • Projeto Integrador • Grupo 5 — Educação • Trilha A: MVP funcional**  
**Versão do documento:** v0.2 — preparação para o marco de 04/12/2026  
**Atualização:** 30/11/2026 | **Base do código:** V112.89, [commit 1a3123e](https://github.com/EuclidesDuarte-DEV/educa-digital/commit/1a3123ed9bc9f6027bd52d8cdfa1b02b3086e30c)

> Documento técnico consolidado: a arquitetura, a infraestrutura, a experiência do aluno, a implementação, os dados, a IA, os aplicativos, a execução e o checklist estão nesta página. Os arquivos complementares permanecem disponíveis. A base versionada não é garantia de que toda função esteja aprovada em produção.

## Acessos essenciais

| Recurso | Endereço |
|---|---|
| MVP publicado | [Abrir Educa+ Digital](https://educa-digital.educamaisdigital.workers.dev/) |
| Código-fonte | [Repositório GitHub](https://github.com/EuclidesDuarte-DEV/educa-digital) |
| Base de referência | [Árvore V112.89](https://github.com/EuclidesDuarte-DEV/educa-digital/tree/1a3123ed9bc9f6027bd52d8cdfa1b02b3086e30c) |
| Documentação | [Pasta do manual](./) |
| Diagnóstico público | [Saúde do Worker](https://educa-digital.educamaisdigital.workers.dev/api/saude) |
| Catálogo público | [Estrutura](https://educa-digital.educamaisdigital.workers.dev/api/estrutura) |
| Diagnóstico Neural | [Saúde Neural](https://educa-digital.educamaisdigital.workers.dev/api/lia/neural/health) |

## Objetivo e escopo

O Educa+ Digital promove inclusão, autonomia e segurança digital, principalmente para pessoas idosas. Oferece aprendizagem pela prática em um celular virtual Android, com pré-teste, trilhas, atividades guiadas, Modo Livre, avaliação e feedback. O MVP usa dados fictícios nas simulações de Pix, WhatsApp, GOV.BR e demais aplicativos; não acessa contas reais nem movimenta dinheiro. Cadastro e progresso são recursos persistentes que devem receber proteção adequada. Meta pedagógica do plano: cinco pessoas idosas testarem a solução e pelo menos quatro reconhecerem um golpe simulado. A meta não está comprovada neste documento.

## Tecnologias e infraestrutura em uma visão

| Camada | Tecnologia / implementação | Onde está |
|---|---|---|
| Interface compartilhada | HTML, CSS, JavaScript | [public/](../../public/) |
| Web/PWA | navegador, manifest e service worker | [public/](../../public/) |
| Android | Java, WebView | [android-app/](../../android-app/) |
| iOS | Swift/SwiftUI, WKWebView | [ios-app/](../../ios-app/) |
| API publicada | JavaScript, Cloudflare Workers | [src/worker.js](../../src/worker.js) |
| Banco compartilhado | Cloudflare D1; produção e preview separados | [wrangler.toml](../../wrangler.toml), [banco/](../../banco/) |
| Desenvolvimento local | Node.js, Wrangler, D1 emulado; Flask/SQLite alternativo | [package.json](../../package.json), [app.py](../../app.py) |
| Inferência | Cloudflare Workers AI | [src/free-chat.js](../../src/free-chat.js) |
| Conhecimento e aprendizagem | Neural, grafo e sinais persistidos em D1 | [src/lia-neural.js](../../src/lia-neural.js) |
| Voz e avatar | Kokoro no navegador, serviço Python opcional, alternativas do aparelho | [lia_motor/](../../lia_motor/), [scripts Web](../../public/static/js/) |
| Versionamento e CI | Git, GitHub, GitHub Actions | [workflows](../../.github/workflows/) |
| Gestão | Notion, revisão por marcos e mentoria | Plano de Projeto do Grupo 5 |

## Sumário

- [01 — Arquitetura e estrutura](#cap-1)
- [02 — Front-end e experiência](#cap-2)
- [03 — Back-end e API](#cap-3)
- [04 — Banco e armazenamento](#cap-4)
- [05 — LIA AI e Neural](#cap-5)
- [06 — Web, Android e iOS](#cap-6)
- [07 — Desenvolvimento, testes e publicação](#cap-7)
- [08 — Segurança, privacidade e pendências](#cap-8)
- [09 — Guia prático da equipe](#cap-9)
- [10 — Inventário das atividades do MVP](#cap-10)
- [11 — Equipe e responsabilidades](#cap-11)
- [12 — Checklist de aceite e evidências](#cap-12)
- [13 — Entrega, limitações e manutenção](#cap-13)

<a name="cap-1"></a>

## 01 — Arquitetura e estrutura

### Visão geral

O projeto usa uma interface Web compartilhada, com shells nativos nos celulares. O Cloudflare Worker serve arquivos estáticos e APIs; o D1 guarda dados persistentes. A execução Flask/SQLite é uma alternativa local, não o back-end obrigatório da Web publicada.

```mermaid
flowchart TD
    U[Aluno] --> W[Navegador / PWA]
    U --> A[Android WebView]
    U --> I[iOS WKWebView]
    W --> F[HTML CSS JavaScript]
    A --> F
    I --> F
    F -->|HTTPS API| B[Cloudflare Worker]
    B --> D[(D1)]
    B --> AI[Workers AI]
    B -. integração opcional .-> M[Motor de voz e avatar]
    F -. voz local no navegador .-> T[Kokoro]
    L[Flask local] --> S[(SQLite local)]
```

### Mapa do repositório

| Caminho | Responsabilidade |
|---|---|
| [public/](../../public/) | HTML, scripts, estilos, páginas de teste, imagens, áudio, vídeos e PWA |
| [src/](../../src/) | Worker, catálogo, APIs, IA, Neural, progresso do Modo Livre |
| [banco/](../../banco/) | Esquemas SQL, migração D1 e tabelas adicionais do Neural |
| [data/](../../data/) | Catálogo JSON das atividades |
| [android-app/](../../android-app/) | Projeto Android nativo, WebView e permissões |
| [ios-app/](../../ios-app/) | SwiftUI, WKWebView, extensão de identificação de chamadas |
| [lia_motor/](../../lia_motor/) | Serviço Python opcional de voz, avatar e testes |
| [app.py](../../app.py) / [lia_educa_local.py](../../lia_educa_local.py) | Servidor Flask e lógica local da LIA |
| [deploy/](../../deploy/) | Infraestrutura opcional do motor Kokoro |
| [scripts/](../../scripts/) / [LIGAR_LIA_EDUCA/](../../LIGAR_LIA_EDUCA/) | Inicialização, diagnóstico e compatibilidade Windows |
| [tests/](../../tests/) / [testes_lia_educa/](../../testes_lia_educa/) | Testes automatizados JS e Python |
| [.github/workflows/](../../.github/workflows/) | Automação de CI, preview e builds nativos |
| [docs/](../) | Guias atuais e histórico |
| [wrangler.toml](../../wrangler.toml) / [package.json](../../package.json) | Configuração do Worker e comandos Node |

O inventário Git da base contém 620 entradas, entre arquivos e diretórios; isso não equivale a 620 módulos de código. Há arquivos versionados por releases para manter compatibilidade: determine quais são carregados pelo HTML antes de editar.

### Separação de responsabilidades

HTML descreve telas e elementos; CSS define layout, contraste e adaptação; JS controla interações e estado; Worker valida e responde às requisições; SQL define armazenamento e relações. O navegador não deve receber chaves privadas. A IA é um serviço consumido pelo back-end, não o banco de dados. O GitHub versiona código e mídia, não é o banco de alunos.

**Pontos de partida:** [HTML](../../public/html/index.html), [Worker](../../src/worker.js), [schema](../../banco/schema.sql), [configuração](../../wrangler.toml).

[Arquivo específico deste capítulo](01-arquitetura.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-2"></a>

## 02 — Front-end e experiência

### Arquivos e funções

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

### Fluxo do aluno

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

### Atividades e catálogo

[Catálogo JS](../../src/catalogo.js), [JSON](../../data/modulos.json) e [SQL](../../banco/schema.sql) descrevem módulos, capítulos, atividades, códigos, resumos e mídias. Não presuma que editar um deles atualiza automaticamente os demais. Os temas do catálogo incluem Pix, segurança, WhatsApp, ajustes, GOV.BR e apps seguros; a interface também simula fotos, Gmail, SMS, YouTube, Maps e Agenda.

Modo guiado: instruções orientam ações dentro do celular, com feedback de acerto e progresso. Modo Livre: história contextualiza a situação, aluno age sem alternativas obrigatórias, e recebe avaliação educativa. Não conectar aplicativos ou pagamentos reais.

### Design e acessibilidade

Os estilos responsivos versionados ficam em [public/static/css/](../../public/static/css/); destaque para home-responsive-v11238.css, home-fullscreen-parity-v11253.css, learning-cards-v11236.css, mobile-safe-header-v11231.css e arquivos específicos de apps. Antes de alterar, inspecione a ordem de carregamento e seletores de plataforma. Teste 320 px até desktop, orientação, teclado virtual, rolagem interna, safe area, zoom/tamanho de fonte, foco, contraste e leitura por voz. Consulte [auditoria WCAG](../acessibilidade-wcag22.md); presença de testes não é certificação de conformidade.

Regressões críticas: login sem menu, guia fora do celular, pré-teste liberando outras telas, fullscreen voltando à Home antiga, conteúdo cortado com fonte grande, teclado impedindo digitação. Preserve a V112.89 como referência.

[Arquivo específico deste capítulo](02-frontend.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-3"></a>

## 03 — Back-end e API

### Cloudflare Worker

[src/worker.js](../../src/worker.js) é a entrada declarada em [wrangler.toml](../../wrangler.toml). O binding ASSETS aponta para public; DB conecta ao D1; AI permite executar modelos do Workers AI. O Worker atende a raiz, /index.html, /treino e /api/*, e encaminha outros arquivos estáticos. As funções de conta, progresso, acessibilidade, gateway da LIA e bootstrap de preview vivem no Worker; os recursos especializados são importados de módulos em src.

```mermaid
sequenceDiagram
 participant F as Interface JS
 participant W as Worker
 participant D as D1
 F->>W: Requisição HTTPS
 W->>W: Roteamento e validação
 W->>D: Consulta parametrizada (quando necessária)
 D-->>W: Registro ou resultado
 W-->>F: Resposta JSON / status HTTP
 F->>F: Atualiza a interface
```

### Rotas identificadas no código

| Método e rota | Responsabilidade |
|---|---|
| GET /api/saude | Diagnóstico básico |
| GET /api/estrutura | Catálogo de módulos/atividades |
| POST /api/conta | Cadastro de conta |
| POST /api/login/codigo | Solicitar código demonstrativo |
| POST /api/login/confirmar | Confirmar código |
| GET, POST /api/progresso | Consultar e registrar atividade |
| GET, PATCH /api/perfil-acessibilidade | Consultar e atualizar preferências |
| GET, POST /api/modo-livre/nivel | Progresso de nível/XP |
| POST /api/modo-livre/conversar e /conversar-web | Processar conversa educativa (prefixo /api/modo-livre) |
| GET /api/modo-livre/capacidades | Capacidade de simulação |
| POST /api/lia/training/outcome | Sinal de resultado de treinamento |
| GET /api/lia/neural/health | Diagnóstico Neural |
| /api/lia/neural e subrotas | API Neural, sujeita a regras de acesso |
| GET /api/lia/voz-web/status e POST /api/lia/voz-web/speak | Status e integração de voz Web |
| GET /api/avatar/health e /check; POST /preload, /speak, /render | Gateway opcional de voz/avatar (prefixo /api/avatar) |

Esta tabela é um mapa de rotas, não uma especificação completa de parâmetros ou autenticação. Consulte a implementação antes de integrar e use dados fictícios. Não use endpoints administrativos em produção sem autorização.

### Módulos

- [catalogo.js](../../src/catalogo.js): catálogo usado pelo servidor.
- [modo-livre-progress-v11263.js](../../src/modo-livre-progress-v11263.js): sessão e progresso específico do Modo Livre.
- [free-chat.js](../../src/free-chat.js): orquestra a conversa educativa e Workers AI; módulos de segurança/contexto ficam ao lado.
- [lia-neural.js](../../src/lia-neural.js), [lia-neural-learning-v11196.js](../../src/lia-neural-learning-v11196.js), [lia-neural-library-v11200.js](../../src/lia-neural-library-v11200.js): conhecimento e aprendizagem.
- [lia-web-hq-tts.js](../../src/lia-web-hq-tts.js): integração opcional de TTS.
- [preview-schema.js](../../src/preview-schema.js): esquema de bootstrap de preview.

### Flask local

[app.py](../../app.py) serve a interface e rotas básicas equivalentes, usa SQLite e [lia_educa_local.py](../../lia_educa_local.py) para conversa local. A execução por Flask não garante paridade com todas as rotas do Worker. Use npm run dev para testar o Worker; use npm run dev:lia para a demonstração local com serviços opcionais. Não confundir o arquivo SQLite com o D1 remoto.

### Login

O próprio Worker caracteriza a confirmação como demonstrativa. Não é evidência de entrega de SMS/WhatsApp real ou de autenticação apropriada a uma aplicação de produção. Antes de usar dados reais, revisar identidade, sessões, autorização por recurso, expiração, limites de tentativas e integração oficial de entrega. Não publique dados de teste de usuários reais.

[Arquivo específico deste capítulo](03-backend.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-4"></a>

## 04 — Banco e armazenamento

### Onde cada coisa fica

| Tipo de informação | Local |
|---|---|
| Código, catálogo, imagens e vídeos versionados | GitHub: public, data, src, banco |
| Cadastro (nome, número, função, datas) | D1: usuarios |
| Código temporário de acesso | D1: codigos_acesso |
| Preferências de acessibilidade persistidas | D1: perfil_acessibilidade; preferências locais no navegador |
| Trilhas e atividades | D1: modulos, capitulos, atividades; também catálogo JS/JSON |
| Progresso das atividades | D1: progresso; cache/estado pendente no navegador |
| Nível, experiência e eventos do Modo Livre | D1: modo_livre_sessions, modo_livre_xp, modo_livre_xp_events |
| Conhecimento Neural | D1: lia_kb_nodes, lia_kb_links |
| Sinais de aprendizagem | D1: lia_training_signals |
| Exemplos opcionais de treinamento | D1: lia_training_examples, sujeitos a consentimento/triagem |
| Sessão lembrada, lições concluídas e acessibilidade local | Armazenamento do navegador, conforme training.js e accessibility.js |
| SQLite no modo Flask | .local/educa_digital.sqlite3 por padrão (EDUCA_DB_PATH pode mudar) |
| D1 emulado pelo Wrangler | Estado local do Wrangler, separado do remoto |
| Mídias de voz e avatar | public/static e lia_motor/assets; alguns vídeos usam URLs externas do catálogo |
| Credenciais | Segredos/variáveis protegidos do ambiente; nunca no GitHub público |

Configuração versionada: banco de produção **educa-digital** e banco de preview **educa-digital-preview**, ambos expostos como binding DB no respectivo ambiente. Não foram consultados os registros nem comprovada a configuração efetiva dos bancos remotos.

### Modelo relacional básico

```mermaid
erDiagram
 MODULOS ||--o{ CAPITULOS : possui
 CAPITULOS ||--o{ ATIVIDADES : possui
 USUARIOS ||--o{ PROGRESSO : realiza
 ATIVIDADES o|--o{ PROGRESSO : referencia
 USUARIOS ||--o| CODIGOS_ACESSO : possui
 USUARIOS ||--o| PERFIL_ACESSIBILIDADE : configura
 LIA_KB_NODES ||--o{ LIA_KB_LINKS : origem
 LIA_KB_NODES ||--o{ LIA_KB_LINKS : destino
```

A tabela progresso usa chave composta de usuário e código da atividade, com referência opcional a atividade_id por compatibilidade. O schema possui índices e trigger para vincular o progresso à atividade. Usuários possuem número único. Códigos e perfil usam usuario_id como chave primária. O grafo Neural usa nós com categoria, conteúdo, status, visibilidade e links com origem/destino; sinais são agrupados por cenário/canal/dia. As tabelas adicionais não estão todas no schema base.

### Fontes reais

- [schema.sql](../../banco/schema.sql) — esquema base e conteúdo inicial.
- [migracao_d1.sql](../../banco/migracao_d1.sql) — alterações históricas do D1; não executar cegamente.
- [preview-schema.js](../../src/preview-schema.js) — bootstrap específico de teste.
- [lia_neural_v11187.sql](../../banco/lia_neural_v11187.sql), [lia_neural_training_v11196.sql](../../banco/lia_neural_training_v11196.sql), [lia_neural_examples_v11197.sql](../../banco/lia_neural_examples_v11197.sql) — SQL do Neural.
- [progressão do Modo Livre](../../src/modo-livre-progress-v11263.js) e [aprendizagem](../../src/lia-neural-learning-v11196.js) — criação/uso de tabelas adicionais.

### Persistência no navegador

training.js contém estado de usuário lembrado e chaves de lições por conta; accessibility.js usa armazenamento local para preferências. O cache PWA está em [sw.js](../../public/static/sw.js). Limpar dados locais, usar outro aparelho ou mudar de navegador pode alterar informações não sincronizadas. O D1 é a persistência compartilhada quando a API salva corretamente. Teste troca de conta e sincronização sem reutilizar dados de outra pessoa.

### Cuidados

Antes de qualquer alteração SQL, comparar esquema de destino, testar local/preview, documentar backup e recuperação, obter autorização e validar consultas não destrutivas. Não usar produção para testar cadastros ou imprimir registros pessoais. Rollback de código não desfaz migração de banco.

[Arquivo específico deste capítulo](04-dados.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-5"></a>

## 05 — LIA AI e Neural

### Componentes diferentes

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

### Onde implementar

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

### Aprendizagem e dados

Sinais de resultado/turno classificam reações educativas em categorias e podem alimentar insights e sugestões. Nós e links representam conhecimento. Exemplos de diálogo são um recurso separado, com consentimento e triagem. Não são prova de gravação integral, nem de ajuste dos pesos do modelo. Conteúdo novo deve passar por revisão humana, avaliação de fontes e prevenção de dados pessoais antes de publicação. O objetivo é ensinar verificação de identidade, recusa de pedidos suspeitos e proteção de informações, não otimizar fraude.

### Configuração e voz

O wrangler.toml de referência habilita preparação automática do Neural e importação da biblioteca; exemplos estão configurados como disponíveis sob consentimento. Nele a integração de motor externo e voz/vídeo públicos está desabilitada, assim como a geração HQ paga ElevenLabs; os comentários descrevem voz neural Dora no navegador. Esses valores não comprovam os flags efetivos do painel nem o funcionamento em cada dispositivo. Kokoro depende do carregamento de modelos, capacidade do dispositivo e regras de reprodução do navegador. Voz, reconhecimento e vídeo podem ter limitações no iPhone; testar autorização por toque, interrupção, latência, sincronização e recuperação de erro.

A integração local pode utilizar Ollama e serviços Python opcionais; o site público não pode iniciar programas do notebook. Não expor chaves nem publicar prompts operacionais sensíveis ou trechos reais de alunos. Consultar [notas Neural](../plataformas/web/NEURAL_LIBRARY_ACTIVATE_V11200.md), [voz natural](../plataformas/web/LIA_VOZ_GRATUITA_FULLSCREEN_V11206.md) e [sincronização](../plataformas/SINCRONIZACAO_WEB_ANDROID_IOS_V11222.md).

[Arquivo específico deste capítulo](05-lia-neural.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-6"></a>

## 06 — Web, Android e iOS

### Uma experiência compartilhada

A interface principal vem de public/html/index.html e recursos estáticos. Android e iOS envolvem essa interface em uma WebView, em vez de reimplementar todas as atividades nativamente. O documento de paridade V112.22 descreve a experiência Web compartilhada com identificação do canal físico preservada. Isso facilita manutenção e reaproveitamento do back-end D1/Worker.

| Canal | Arquivos-chave |
|---|---|
| Web/PWA | [HTML](../../public/html/index.html), [SW](../../public/static/sw.js), [instalador](../../public/instalar.html), [canais](../../public/static/release-channels.json) |
| Android | [MainActivity.java](../../android-app/app/src/main/java/com/educamaisdigital/educa/MainActivity.java), [projeto Android](../../android-app/) e [android-bridge.js](../../public/static/js/android-bridge.js) |
| iOS | [EducaDigitalApp.swift](../../ios-app/EducaDigital/EducaDigitalApp.swift), [CloudflareTrainingWebView.swift](../../ios-app/EducaDigital/CloudflareTrainingWebView.swift), [project.yml](../../ios-app/project.yml) |
| Proteção opcional iOS | [CallDirectoryProvider.swift](../../ios-app/CallerIDExtension/CallDirectoryProvider.swift), [SpamNumberStore.swift](../../ios-app/Shared/SpamNumberStore.swift) |

O manifesto versionado declara shared 112.22, interface 112.84 para os três canais e native 112.31 para Android/iOS. O commit de restauração se identifica como V112.89. Esses rótulos têm finalidades distintas; não garantem a versão publicada nem instalada.

### Atualizações

Mudanças compartilhadas de HTML/CSS/JS ou API podem aparecer nos shells que carregam o site atualizado, sujeitas a cache e conectividade. Mudanças Java/Swift, permissões, manifestos ou SDK exigem novo build assinado e distribuição. Uma publicação Web não equivale a publicar APK ou TestFlight.

### Limites e teste

Câmera, microfone e seleção de imagens dependem de autorização do usuário e regras da plataforma. Extensão de identificação de chamadas no iOS é opcional, sujeita às limitações do sistema; não é uma central que monitora todas as chamadas. A simulação não lê contas reais, mensagens ou transações. Testar Android real, iPhone real (Safari e WKWebView), desktop e PWA: login, menu, navegação, áudio, teclado, rolagem, áreas seguras, orientação, cache e acessibilidade.

Referências: [sincronização V112.22](../plataformas/SINCRONIZACAO_WEB_ANDROID_IOS_V11222.md), [instalação mobile](../INSTALAR_ANDROID_IPHONE_V11158.md), [README iOS](../../ios-app/README.md), [TestFlight](../../ios-app/TESTFLIGHT_AUTOUPDATE.md).

[Arquivo específico deste capítulo](06-plataformas.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-7"></a>

## 07 — Desenvolvimento, testes e publicação

### Primeiro acesso no VS Code

Instale Git, Node.js compatível com as dependências e VS Code. Python e ferramentas nativas são opcionais, conforme a tarefa.

```bash
git clone https://github.com/EuclidesDuarte-DEV/educa-digital.git
cd educa-digital
git switch main
git pull --ff-only
git switch -c feature/minha-tarefa
npm install
npm test
npm run dev
```

No Windows, use npm.cmd se PowerShell bloquear o script npm.ps1. npm run dev executa predev (schema local), depois wrangler dev, normalmente localhost:8787. Confirme a saída do terminal. O comando npm run db:check:local verifica a tabela usuarios no D1 local. Não copie .env, bancos ou chaves. Para reproduzir especificamente o rollback, consulte o commit indicado no índice; não force reset do main.

### LIA local

npm run check:lia verifica serviços; npm run dev:lia aciona o iniciador local descrito no README. O Flask normalmente usa porta 5015 e SQLite local. Instale os requisitos Python em ambiente virtual e configure modelos somente quando precisar; Ollama/Kokoro não são necessariamente instalados pelo iniciador. Consulte [README original](../../README.md) e [motor](../../lia_motor/).

### Do desenvolvimento ao deploy

```mermaid
flowchart LR
 A[Branch de tarefa] --> B[Teste local]
 B --> C[Commit / PR]
 C --> D[Preview e D1 isolado]
 D --> E[Validação técnica e visual]
 E --> F[Merge autorizado]
 F --> G[Publicação Web]
 G --> H[Smoke test]
 H --> I[Monitorar ou rollback]
```

1. Identifique canais afetados e faça mudança pequena, sem quebrar o menu.
2. Execute npm test (Node, tests/*.test.js) e testes específicos. Os testes Python têm dependências próprias.
3. Revise git diff, confirme ausência de dados pessoais/segredos e publique branch.
4. Use pull request e preview com educa-digital-preview. Não assumir que uma branch automaticamente cria um preview válido; verificar checks e configuração Cloudflare.
5. Valide manualmente os fluxos críticos. Se houver mudança de banco, faça plano de migração/backup separado.
6. Só publique produção depois de autorização e checks; npm run deploy chama wrangler deploy. Confirme ambiente, commit e logs antes de executar.
7. Depois, teste o endereço oficial em sessão limpa e dispositivo real; verifique versão/saúde e registre resultado. Para alterações nativas, use workflows próprios, assinatura e distribuição.

### CI e testes

[Workflows](../../.github/workflows/) incluem acessibilidade WCAG, matriz responsiva, preview, smoke de produção, Android, iOS e TestFlight. Leia gatilhos e parâmetros antes de disparar. [tests/](../../tests/) contém testes de pré-teste, voz, segurança da simulação, progresso, UI e paridade. [testes Python](../../testes_lia_educa/) e [motor](../../lia_motor/) são independentes.

Critérios mínimos: menu após login, retorno de conta, cadastro, guia só em Quero praticar, nível por conta, Modo Livre, feedback, fontes grandes, contraste, toque, teclado, rolagem, mobile real, desktop, voz e atualização do cache. Nenhum número de testes históricos equivale à aprovação desta revisão; os testes da aplicação não foram executados para este manual.

### Rollback

Identifique o último commit conhecido como bom e preserve o histórico. Prefira revert/restauração revisada, com backup de branch, e valide diferenças antes de promover. Não use reset destrutivo em branch compartilhada. Reimplantar código não recupera registros D1 nem reverte migrações. A referência atual é o rollback de 27/11/2026. Não houve deploy ou migração para criar esta documentação.

[Arquivo específico deste capítulo](07-operacao.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-8"></a>

## 08 — Segurança, privacidade e pendências

O repositório é público. Compartilhe documentação arquitetural, não registros de usuários, tokens, credenciais, logs com dados pessoais, configurações privadas ou instruções de exploração. O ambiente é um simulador educativo: Pix, contas, mensagens e serviços são fictícios.

### Proteção de dados

- Nome e telefone de cadastro são dados pessoais; armazenar somente o necessário, informar finalidade, restringir acesso e estabelecer política de retenção/exclusão.
- Separar D1 de produção, preview e SQLite local. Usar dados fictícios em testes.
- Guardar credenciais somente em mecanismos de secrets do servidor. Não colocar tokens em HTML, JS, URL, prints ou Git.
- Validar entrada e autorização no servidor; revisar expiração, controle de sessão, limites de requisição e isolamento por conta.
- Neural: sinais agregados e exemplos opcionais são distintos. Não ativar coleta integral por padrão; consentimento e filtragem não substituem revisão de privacidade.
- Uso de microfone, câmera e fotos deve ser voluntário, transparente e limitado à função.
- Manter aviso de simulação e feedback que incentive verificação por canais oficiais. Não solicitar credenciais, pagamentos ou chaves reais.

### Estado a validar antes de uso ampliado

| Área | O que se sabe pela base | Próxima validação |
|---|---|---|
| Login | Código descrito como demonstrativo | Autenticação real e autorização por recurso; entrega oficial WhatsApp não comprovada |
| Cloudflare | Configuração Worker/DB/AI no repositório | Conferir bindings, versão, flags, logs e custos no painel |
| Neural | Código, esquema e bootstrap disponíveis | Conferir diagnóstico, revisão de fontes, política de consentimento e exclusão |
| Voz | Caminhos navegador e motor opcional | Testar dispositivos, permissões, latência e configuração pública |
| Android/iOS | Projetos e workflows disponíveis | Confirmar builds assinados/distribuídos e teste real |
| Acessibilidade | Recursos e testes existem | Auditoria manual, inclusive com idosos; não afirmar certificação |
| Dados pessoais | Esquema de cadastro existe | Revisão de segurança e LGPD por responsáveis |

Este documento não é uma auditoria de segurança. Achados específicos e eventuais vulnerabilidades devem ser tratados em canal privado da equipe, não em issues públicas. Não foram lidos registros de alunos ou credenciais de produção para produzir este manual. Consulte [AGENTS.md](../../AGENTS.md).

[Arquivo específico deste capítulo](08-seguranca.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-9"></a>

## 09 — Guia prático da equipe

### Quem precisa saber o quê

| Área de trabalho | Arquivos de entrada | Entrega esperada |
|---|---|---|
| Produto e pesquisa | índice, front-end, catálogo | Objetivo, persona, jornada, cenário, critérios de sucesso |
| Prototipagem/design | HTML, CSS, canais Web | Fluxo acessível e consistente em telas reais |
| Front-end | training.js, free-mode.js, acessibilidade | Interações e estados sem regressões |
| Back-end | worker.js, módulos src | APIs validadas e respostas consistentes |
| Dados | banco, módulos que criam tabelas | Esquema, compatibilidade, migração segura |
| IA | capítulo LIA e Neural | Conteúdo revisado, avaliação educativa, privacidade |
| Mobile | android-app, ios-app | Paridade Web, permissões e builds por canal |
| QA/gestão | tests, workflows, operação | Evidência dos testes, risco, aprovação e rollback |

### Exemplo: implementar uma atividade guiada

1. Definir objetivo de aprendizagem, cenário fictício, passos, feedback e código estável da atividade.
2. Verificar catálogo JS/JSON e esquema para manter consistência. Não excluir ou duplicar atividades antigas.
3. Criar ou reutilizar tela no HTML e estilos; mapear a navegação e ação em training.js.
4. Garantir que só inicia quando o aluno toca Quero praticar, dentro do celular simulado; validar saída para o menu.
5. Conferir registro de conclusão/progresso e comportamento para nova conta, conta existente e retorno.
6. Testar desktop, Android e iOS com fonte normal e grande; revisar linguagem e acessibilidade.
7. Abrir PR pequeno, validar preview, coletar feedback e aprovar antes de produção.

### Exemplo: corrigir um problema de interface

Reproduzir com canal, tamanho de tela, navegador, versão e passos sem dados pessoais. Identificar se o problema está no HTML, CSS, JS ou override da plataforma. Corrigir o menor escopo possível, escrever teste de regressão e repetir pré-teste, login e menu. Se alterar cache, testar atualização de sessão já existente.

### Definição de pronto

- [ ] Objetivo pedagógico e critérios claros.
- [ ] Código revisado e sem alteração involuntária de outras telas.
- [ ] npm test executado; testes específicos registrados.
- [ ] Menu, login, pré-teste e retorno de atividade intactos.
- [ ] Responsividade, teclado, rolagem, fonte grande e acessibilidade validados.
- [ ] Preview com banco isolado e dados fictícios.
- [ ] Sem segredo ou dados pessoais em commits, screenshots e logs.
- [ ] Plano de publicação/rollback e documentação atualizados.

### Como manter o manual

Ao mudar a arquitetura, API, armazenamento, fluxo ou plataforma, atualizar o capítulo correspondente e indicar versão/commit. Informar o que está apenas implementado, o que foi testado e o que está efetivamente publicado. Evitar prometer funcionamento de integrações não validadas. Use issues para tarefas e PRs para mudanças. Este manual complementa os guias históricos e não os substitui.

[Arquivo específico deste capítulo](09-equipe.md) · [Voltar ao sumário](#sumario)

---

<a name="cap-10"></a>

## 10 — Inventário das atividades do MVP

O [catálogo JSON](../../data/modulos.json) da base contém **6 módulos e 22 atividades cadastradas**. Esta contagem se refere a esse arquivo, não ao número de telas visíveis nem ao total de situações do Modo Livre. O [catálogo do Worker](../../src/catalogo.js) e [schema SQL](../../banco/schema.sql) também devem permanecer coerentes.

| Módulo | Código | Atividade | Finalidade pedagógica |
|---|---|---|---|
| PIX | `pix-recipient` | Encontrar o Pix no banco | Abra o banco, entre no Pix e confira o destinatário. |
| PIX | `pix-key` | Entender as chaves Pix | Veja CPF, celular, e-mail e chave aleatória. |
| PIX | `pix-scam` | Reconhecer pedido suspeito | Aprenda a parar diante de urgência e número novo. |
| Segurança | `family` | Golpe do falso filho | Aprenda a confirmar antes de fazer um Pix. |
| Segurança | `bank` | Link falso do banco | Veja como agir quando receber um link urgente. |
| Segurança | `code` | Código por SMS | Saiba por que nunca compartilhar códigos. |
| Segurança | `fake-bank-call` | Falsa central bancária | Treine como agir quando alguém pede senha ou instalação de aplicativo. |
| WhatsApp | `wa-list` | Encontrar uma conversa | Aprenda a localizar uma pessoa na lista. |
| WhatsApp | `wa-message` | Enviar uma mensagem | Abra uma conversa e escreva uma mensagem. |
| WhatsApp | `wa-call` | Fazer uma ligação | Conheça onde fica o botão de chamada. |
| WhatsApp | `wa-code-safety` | Proteger código de verificação | Aprenda por que códigos nunca devem ser enviados por mensagem. |
| Ajustes | `settings-font` | Aumentar as letras | Deixe textos maiores e mais fáceis de ler. |
| Ajustes | `settings-volume` | Ajustar o volume | Aumente ou diminua o som do aparelho. |
| Ajustes | `settings-wifi` | Conectar ao Wi-Fi | Aprenda a escolher uma rede com segurança. |
| GOV.BR | `gov-login` | Entrar com segurança | Reconheça o acesso oficial do GOV.BR. |
| GOV.BR | `gov-service` | Encontrar um serviço | Saiba onde procurar o que você precisa. |
| GOV.BR | `gov-logout` | Sair da conta | Proteja seus dados depois de usar. |
| GOV.BR | `gov-2fa` | Verificação em duas etapas | Entenda onde o código é gerado e como protegê-lo. |
| Apps seguros | `play-find` | Encontrar um aplicativo oficial | Vídeo narrado de encontrar um aplicativo oficial. |
| Apps seguros | `play-developer` | Conferir o desenvolvedor | Vídeo narrado de conferir o desenvolvedor. |
| Apps seguros | `play-protect` | Usar o Play Protect | Vídeo narrado de usar o play protect. |
| Apps seguros | `play-permissions` | Revisar permissões dos aplicativos | Vídeo narrado de revisar permissões dos aplicativos. |

### Demais componentes e como se relacionam

| Componente | Experiência | Implementação principal |
|---|---|---|
| Home e primeiro acesso | Apresentação, começo/retorno de treino | HTML, training.js, estilos home |
| Pré-teste | Prática inicial de Pix, navegação restrita | training.js |
| Cadastro/login | Entrada e retorno à central; confirmação demonstrativa | training.js, worker.js, D1 |
| Central do aluno | Menu, trilhas, cartões, progresso e acesso ao Modo Livre | HTML, training.js, canais Web |
| Atividade guiada | Explicação e botão Quero praticar; ações no celular virtual | training.js, catálogo e mídias |
| Modo Livre | Histórias, mensagens, SMS, chamada e vídeo simulados, decisão e feedback | free-mode.js, free-video.js, API de conversa |
| LIA | Assistência por texto/voz e experiência de avatar quando disponível | free-video.js, módulos LIA |
| Níveis e experiência | Evolução por conta e resultados educativos | gamification-v11182.js, modo-livre-progress-v11263.js |
| Ajustes | Fonte, volume, Wi-Fi simulados | training.js, android-system.js |
| Aplicativos adicionais | Fotos, Gmail, YouTube, Maps, Agenda e navegação simulada | web-apps-v11216.js, web-more-apps-v11219.js |
| Acessibilidade | Fonte, contraste, leitura, guia e responsividade | accessibility.js, onboarding.js, CSS |
| Persistência e retorno | Consulta e gravação de progresso; cache local | Worker, D1, training.js, sw.js |

Cada fluxo precisa ser validado em produção antes de declarar aceite. As atividades adicionadas após V112.89 e revertidas não são consideradas entregues nesta base.

<a name="cap-11"></a>

## 11 — Equipe e responsabilidades

Distribuição informada no Plano de Projeto v1.1 e na tabela do grupo. Horas são estimadas por semana e podem variar conforme as entregas. A tabela registra atribuições, não auditoria de autoria individual de cada commit.

| Integrante | Função | Responsabilidades | Horas/semana |
|---|---|---|---:|
| Felipe Euclides | Liderança, TAP e desenvolvimento | Sistema Web e aplicativo, desenvolvimento, banco e README com Kelven, publicação | 12 |
| Mariana | Persona, Jornada, UI e apoio documental | Persona v0.1/v1.0, jornada, revisão com Matheus | 6 |
| Matheus Martins | Gestão e documentação | Plano de Projeto com Kelven e Enzo, Persona com Mariana, Jornada com Kelven e Mariana | 8 |
| Kelven Otávio | Banco, apoio técnico, gestão e documentação | Banco e README com Felipe, Plano com Matheus e Enzo, Jornada com Matheus e Mariana | 6 |
| Enzo | Apoio documental | Plano de Projeto v1.0, v1.1, v1.2 e final com Matheus e Kelven | 2 |

**Mentor:** Igor Alencastro. **Facilitador:** Luiz Eduardo. A confirmação do dia e horário fixos e das aprovações formais pertence aos registros privados da equipe.

Apoio proposto para a entrega: Mariana (usabilidade e acessibilidade), Matheus (prioridades e checklist), Kelven (validação de dados e README), Enzo (evidências e revisão documental), Felipe (correções e publicação). A distribuição complementar precisa de confirmação da equipe; não pressupõe aprovação formal nem conclusão de tarefas.

<a name="cap-12"></a>

## 12 — Checklist de aceite e evidências

### Verificações públicas realizadas em 30/11/2026

| Item | Evidência observada | Estado |
|---|---|---|
| Página inicial | Conteúdo do site oficial retornado, incluindo simulador e avisos educativos | Confirmado por leitura pública |
| Saúde do serviço | /api/saude retornou ok=true e serviço Educa+ Digital Cloudflare | Confirmado |
| Catálogo | /api/estrutura retornou ok=true e módulos/atividades | Confirmado |
| Neural | /api/lia/neural/health retornou READY, schema e aprendizagem preparados, IA e RAG ativos; 38 nós, 58 links, 9 conhecimentos publicados naquele momento | Confirmado por diagnóstico |

São verificações de leitura pública, não teste de ponta a ponta, inspeção de registros D1 ou garantia da versão publicada. Os números Neural são fotografia do momento da consulta, não valores permanentes.

### Aceite funcional e não funcional

| Item | Critério de aprovação em produção | Estado em 30/11 |
|---|---|---|
| Pré-teste | Novo usuário conclui prática inicial sem acessar telas indevidas | Pendente de execução interativa |
| Cadastro e login | Conta de teste entra e retorna à central sem perder menu | Pendente |
| Trilhas e atividades | Selecionar atividade e iniciar por Quero praticar dentro do celular | Pendente |
| Pix | Simular operação com dados fictícios e identificar divergência de destinatário | Pendente |
| WhatsApp | Navegar, praticar mensagens e reconhecer pedido suspeito | Pendente |
| GOV.BR | Praticar acesso e serviço sem credencial real | Pendente |
| Modo Livre | Completar cenário com aviso, decisão e feedback educativo | Pendente |
| LIA e segurança | Respostas contextualizadas, sem dados ou operações reais; orientações seguras | Pendente |
| Progresso e XP | Persistência por conta e retorno em sessão nova de teste | Pendente |
| Acessibilidade | Fonte ampliada, contraste, foco, botões e conteúdo sem cortes | Pendente |
| Responsividade | Desktop, tablet, Android e iPhone; teclado, scroll, safe area e fullscreen | Pendente |
| Voz e vídeo | Reprodução e recuperação de falha nos dispositivos suportados | Pendente |
| Privacidade | Não expor dados pessoais de contas de teste, chaves ou logs | Pendente de revisão |
| Meta pedagógica | Pelo menos 4 de 5 idosos reconhecem golpe simulado | Não comprovada |
| Aceite integral | Todos os requisitos de prioridade alta do Plano v1.2 com evidência e aprovação | Pendente |

Para registrar cada execução: data/hora, versão ou commit, ambiente, dispositivo, requisito do Plano v1.2, passos, resultado esperado/observado, aprovado/reprovado, evidência anonimizada, responsável, correção e reteste. Não declarar resultado ilustrativo como validação real; não usar dados pessoais reais nos testes técnicos. Vincular os IDs do Plano v1.2 aprovado quando consolidado.

<a name="cap-13"></a>

## 13 — Entrega, limitações e manutenção

O marco de 04/12/2026 exige Documento Técnico e de Dados v0.2, README com tecnologias, como rodar, quem fez cada parte, repositório, checklist de aceite e solução publicada. Para Trilha A, o banco real cumpre o papel de modelagem; DER e dicionário são complementos úteis, não entregas separadas obrigatórias. O congelamento e a documentação final estão previstos para 11/12/2026.

**Estado:** documentação consolidada, código e URL disponíveis, quatro verificações públicas registradas. O aceite integral, resultados da pesquisa com cinco idosos, confirmação da mentoria e aprovações formais ainda precisam ser registrados. O código de referência descreve login por código demonstrativo; entrega real de código por WhatsApp não está comprovada. A versão efetivamente instalada dos aplicativos e flags privados da Cloudflare não foram auditados.

Esta alteração é exclusivamente documental. Não modifica o MVP, não executa deploy nem migração e não altera a branch principal. O README central concentra os nove capítulos; eles continuam disponíveis separadamente para manutenção. Atualizar o README consolidado e o capítulo correspondente sempre que arquitetura, API, armazenamento, fluxos ou versões mudarem.

[README original do repositório](../../README.md) · [Histórico](../historico/) · [Regras de manutenção](../../AGENTS.md) · [Voltar ao sumário](#sumario)
