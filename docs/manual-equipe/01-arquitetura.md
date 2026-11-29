# 01 — Arquitetura e estrutura
[Voltar ao índice](README.md)

## Visão geral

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

## Mapa do repositório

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

## Separação de responsabilidades

HTML descreve telas e elementos; CSS define layout, contraste e adaptação; JS controla interações e estado; Worker valida e responde às requisições; SQL define armazenamento e relações. O navegador não deve receber chaves privadas. A IA é um serviço consumido pelo back-end, não o banco de dados. O GitHub versiona código e mídia, não é o banco de alunos.

**Pontos de partida:** [HTML](../../public/html/index.html), [Worker](../../src/worker.js), [schema](../../banco/schema.sql), [configuração](../../wrangler.toml).
