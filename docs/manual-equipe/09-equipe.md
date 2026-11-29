# 09 — Guia prático da equipe
[Voltar ao índice](README.md)

## Quem precisa saber o quê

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

## Exemplo: implementar uma atividade guiada

1. Definir objetivo de aprendizagem, cenário fictício, passos, feedback e código estável da atividade.
2. Verificar catálogo JS/JSON e esquema para manter consistência. Não excluir ou duplicar atividades antigas.
3. Criar ou reutilizar tela no HTML e estilos; mapear a navegação e ação em training.js.
4. Garantir que só inicia quando o aluno toca Quero praticar, dentro do celular simulado; validar saída para o menu.
5. Conferir registro de conclusão/progresso e comportamento para nova conta, conta existente e retorno.
6. Testar desktop, Android e iOS com fonte normal e grande; revisar linguagem e acessibilidade.
7. Abrir PR pequeno, validar preview, coletar feedback e aprovar antes de produção.

## Exemplo: corrigir um problema de interface

Reproduzir com canal, tamanho de tela, navegador, versão e passos sem dados pessoais. Identificar se o problema está no HTML, CSS, JS ou override da plataforma. Corrigir o menor escopo possível, escrever teste de regressão e repetir pré-teste, login e menu. Se alterar cache, testar atualização de sessão já existente.

## Definição de pronto

- [ ] Objetivo pedagógico e critérios claros.
- [ ] Código revisado e sem alteração involuntária de outras telas.
- [ ] npm test executado; testes específicos registrados.
- [ ] Menu, login, pré-teste e retorno de atividade intactos.
- [ ] Responsividade, teclado, rolagem, fonte grande e acessibilidade validados.
- [ ] Preview com banco isolado e dados fictícios.
- [ ] Sem segredo ou dados pessoais em commits, screenshots e logs.
- [ ] Plano de publicação/rollback e documentação atualizados.

## Como manter o manual

Ao mudar a arquitetura, API, armazenamento, fluxo ou plataforma, atualizar o capítulo correspondente e indicar versão/commit. Informar o que está apenas implementado, o que foi testado e o que está efetivamente publicado. Evitar prometer funcionamento de integrações não validadas. Use issues para tarefas e PRs para mudanças. Este manual complementa os guias históricos e não os substitui.
