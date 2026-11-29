# 07 — Desenvolvimento, testes e publicação
[Voltar ao índice](README.md)

## Primeiro acesso no VS Code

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

## LIA local

npm run check:lia verifica serviços; npm run dev:lia aciona o iniciador local descrito no README. O Flask normalmente usa porta 5015 e SQLite local. Instale os requisitos Python em ambiente virtual e configure modelos somente quando precisar; Ollama/Kokoro não são necessariamente instalados pelo iniciador. Consulte [README original](../../README.md) e [motor](../../lia_motor/).

## Do desenvolvimento ao deploy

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

## CI e testes

[Workflows](../../.github/workflows/) incluem acessibilidade WCAG, matriz responsiva, preview, smoke de produção, Android, iOS e TestFlight. Leia gatilhos e parâmetros antes de disparar. [tests/](../../tests/) contém testes de pré-teste, voz, segurança da simulação, progresso, UI e paridade. [testes Python](../../testes_lia_educa/) e [motor](../../lia_motor/) são independentes.

Critérios mínimos: menu após login, retorno de conta, cadastro, guia só em Quero praticar, nível por conta, Modo Livre, feedback, fontes grandes, contraste, toque, teclado, rolagem, mobile real, desktop, voz e atualização do cache. Nenhum número de testes históricos equivale à aprovação desta revisão; os testes da aplicação não foram executados para este manual.

## Rollback

Identifique o último commit conhecido como bom e preserve o histórico. Prefira revert/restauração revisada, com backup de branch, e valide diferenças antes de promover. Não use reset destrutivo em branch compartilhada. Reimplantar código não recupera registros D1 nem reverte migrações. A referência atual é o rollback de 27/11/2026. Não houve deploy ou migração para criar esta documentação.
