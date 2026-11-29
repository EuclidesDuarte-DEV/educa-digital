# 03 — Back-end e API
[Voltar ao índice](README.md)

## Cloudflare Worker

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

## Rotas identificadas no código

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

## Módulos

- [catalogo.js](../../src/catalogo.js): catálogo usado pelo servidor.
- [modo-livre-progress-v11263.js](../../src/modo-livre-progress-v11263.js): sessão e progresso específico do Modo Livre.
- [free-chat.js](../../src/free-chat.js): orquestra a conversa educativa e Workers AI; módulos de segurança/contexto ficam ao lado.
- [lia-neural.js](../../src/lia-neural.js), [lia-neural-learning-v11196.js](../../src/lia-neural-learning-v11196.js), [lia-neural-library-v11200.js](../../src/lia-neural-library-v11200.js): conhecimento e aprendizagem.
- [lia-web-hq-tts.js](../../src/lia-web-hq-tts.js): integração opcional de TTS.
- [preview-schema.js](../../src/preview-schema.js): esquema de bootstrap de preview.

## Flask local

[app.py](../../app.py) serve a interface e rotas básicas equivalentes, usa SQLite e [lia_educa_local.py](../../lia_educa_local.py) para conversa local. A execução por Flask não garante paridade com todas as rotas do Worker. Use npm run dev para testar o Worker; use npm run dev:lia para a demonstração local com serviços opcionais. Não confundir o arquivo SQLite com o D1 remoto.

## Login

O próprio Worker caracteriza a confirmação como demonstrativa. Não é evidência de entrega de SMS/WhatsApp real ou de autenticação apropriada a uma aplicação de produção. Antes de usar dados reais, revisar identidade, sessões, autorização por recurso, expiração, limites de tentativas e integração oficial de entrega. Não publique dados de teste de usuários reais.
