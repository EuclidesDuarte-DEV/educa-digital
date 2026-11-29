# 04 — Banco e armazenamento
[Voltar ao índice](README.md)

## Onde cada coisa fica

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

## Modelo relacional básico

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

## Fontes reais

- [schema.sql](../../banco/schema.sql) — esquema base e conteúdo inicial.
- [migracao_d1.sql](../../banco/migracao_d1.sql) — alterações históricas do D1; não executar cegamente.
- [preview-schema.js](../../src/preview-schema.js) — bootstrap específico de teste.
- [lia_neural_v11187.sql](../../banco/lia_neural_v11187.sql), [lia_neural_training_v11196.sql](../../banco/lia_neural_training_v11196.sql), [lia_neural_examples_v11197.sql](../../banco/lia_neural_examples_v11197.sql) — SQL do Neural.
- [progressão do Modo Livre](../../src/modo-livre-progress-v11263.js) e [aprendizagem](../../src/lia-neural-learning-v11196.js) — criação/uso de tabelas adicionais.

## Persistência no navegador

training.js contém estado de usuário lembrado e chaves de lições por conta; accessibility.js usa armazenamento local para preferências. O cache PWA está em [sw.js](../../public/static/sw.js). Limpar dados locais, usar outro aparelho ou mudar de navegador pode alterar informações não sincronizadas. O D1 é a persistência compartilhada quando a API salva corretamente. Teste troca de conta e sincronização sem reutilizar dados de outra pessoa.

## Cuidados

Antes de qualquer alteração SQL, comparar esquema de destino, testar local/preview, documentar backup e recuperação, obter autorização e validar consultas não destrutivas. Não usar produção para testar cadastros ou imprimir registros pessoais. Rollback de código não desfaz migração de banco.
