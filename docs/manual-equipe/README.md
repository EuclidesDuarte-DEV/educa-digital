# Educa+ Digital | Manual técnico da equipe

**Base de referência:** V112.89, restauração de 27/11/2026, commit [1a3123e](https://github.com/EuclidesDuarte-DEV/educa-digital/commit/1a3123ed9bc9f6027bd52d8cdfa1b02b3086e30c). Documentação elaborada em 29/11/2026. O manual descreve o código versionado e não certifica o ambiente em produção.

## O que é o Educa+ Digital?

Plataforma de inclusão, educação e segurança digital, destinada sobretudo a pessoas idosas e também a adultos e jovens com dificuldades no uso da tecnologia. Seu diferencial é a prática em um celular virtual: o aluno aprende a navegar em aplicativos, reconhecer riscos e tomar decisões em um ambiente educativo, sem movimentar dinheiro ou acessar contas reais.

## Comece por aqui

| Capítulo | Conteúdo |
|---|---|
| [01 — Arquitetura e estrutura](01-arquitetura.md) | Diagrama, tecnologias, pastas e responsabilidades |
| [02 — Front-end e experiência](02-frontend.md) | Home, pré-teste, menu, atividades, acessibilidade, Modo Livre |
| [03 — Back-end e API](03-backend.md) | Worker, rotas, fluxo de requisições e ambiente Flask |
| [04 — Banco e armazenamento](04-dados.md) | D1, SQLite, tabelas, relações, navegador e mídias |
| [05 — LIA AI e Neural](05-lia-neural.md) | Conversas, conhecimento, aprendizagem, voz e avatar |
| [06 — Web, Android e iOS](06-plataformas.md) | Código compartilhado, PWA e componentes nativos |
| [07 — Desenvolvimento e publicação](07-operacao.md) | VS Code, testes, preview, revisão, deploy e rollback |
| [08 — Segurança e privacidade](08-seguranca.md) | Limites, proteção de dados, pendências e controles |
| [09 — Guia prático da equipe](09-equipe.md) | Por onde começar, como implementar e validar uma tarefa |

## Como ler

- Produto/design: capítulos 01, 02, 06 e 09.
- Desenvolvimento: 01 a 07, 09.
- Testes, gestão e mentoria: 02, 07, 08 e 09.
- Use os links para os arquivos reais; as notas históricas são referências, não prova de configuração atual.

## Estado e limites

O commit de referência restaurou o projeto anterior às novas atividades que afetaram o menu. O manifesto de canais ainda declara outros números de interface/build; não confunda a identificação do rollback com uma versão comprovadamente instalada. O login real via WhatsApp não está confirmado: o Worker descreve o código como demonstrativo. O repositório não comprova flags, registros, credenciais, build instalado ou versão em produção. Nenhum dado de aluno, segredo ou conteúdo privado é reproduzido aqui.

Documentação original preservada: [README raiz](../../README.md), [estrutura anterior](../ESTRUTURA.md), [histórico](../historico/), [plataformas](../plataformas/) e [regras de manutenção](../../AGENTS.md).
