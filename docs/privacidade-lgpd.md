# Atendimento LGPD — Educa+ Digital (protótipo)

A página /privacidade.html e POST /api/privacidade/solicitacoes registram pedidos no D1. A tabela privacy_requests é criada de forma idempotente quando há uma solicitação. Não há endpoint público de leitura da fila nem exclusão automática, pois o login atual exibe o código no navegador e NÃO comprova posse do telefone.

## Operação e exclusão
1. Designar controlador/responsável, canal de privacidade e prazo de retenção/resposta antes de liberar a coleta para público real. Definir bases legais e eventuais transferências internacionais, retenção de backups e logs, e procedimentos de identidade e resposta.
2. Equipe autorizada consulta a fila no D1 correto (educa-digital, nunca lia-ai; use preview para testes). Proteja o acesso ao painel e não exporte telefones para logs ou planilhas públicas. Pedidos não comprovam identidade; verifique a identidade do titular por meio independente e apropriado, não pelo código demonstrativo, e confirme a intenção e eventual retenção legal.
3. Antes da exclusão, confira no banco o esquema efetivo e as relações: usuarios, codigos_acesso, perfil_acessibilidade, progresso, modo_livre_sessions, modo_livre_xp e modo_livre_xp_events. O esquema versionado declara ON DELETE CASCADE para essas tabelas; confirme também outras tabelas, backups, logs e serviços envolvidos. Não apague conhecimento agregado verdadeiramente anônimo.
4. Exclusão lógica dos registros ativos: use uma operação D1 parametrizada e atômica (batch) com DELETE FROM usuarios WHERE id = ? AND numero = ? e DELETE FROM privacy_requests WHERE phone = ? após confirmação do titular e revisão das hipóteses legais de conservação. Verifique que o usuário e os registros relacionados desapareceram; não execute contra outro ambiente. Se houver registros sem cascade, trate-os explicitamente no mesmo batch. Não use a simples presença de um pedido como autorização.
5. Oriente o titular a limpar os dados locais deste site em seus aparelhos, incluindo preferências, progresso local e sessão. Verifique política de retenção de cópias/backups antes de afirmar eliminação total. Responda ao titular pelo canal verificado; não envie dados a números não verificados.
6. Para acesso/correção/revogação, confirme a identidade e trate o pedido correspondente, informando ao titular o resultado; remova o registro operacional da fila quando encerrado, salvo necessidade de conservação legal documentada.

## Antes de produção
- Validar fila em D1 preview e proteção antiabuso (limites por origem/IP, sem registro desnecessário de IP). A restrição UNIQUE evita duplicatas de um mesmo direito por telefone, mas não impede abuso com números diferentes.
- Corrigir autenticação e autorização das APIs existentes: progresso e acessibilidade recebem telefone diretamente; não usar dados reais até proteger esses endpoints. Adotar autenticação real, sessões verificadas, exclusão autenticada e testes de isolamento entre contas.
- Confirmar política e canal com a equipe responsável. O aviso implementado é preliminar, não certificação de conformidade.
- Testar cadastro, convidado, solicitação, exclusão com conta fictícia, dados locais e backup. Não realizar exclusão real de usuários durante QA.
