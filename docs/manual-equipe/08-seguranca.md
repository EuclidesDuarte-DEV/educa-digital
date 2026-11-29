# 08 — Segurança, privacidade e pendências
[Voltar ao índice](README.md)

O repositório é público. Compartilhe documentação arquitetural, não registros de usuários, tokens, credenciais, logs com dados pessoais, configurações privadas ou instruções de exploração. O ambiente é um simulador educativo: Pix, contas, mensagens e serviços são fictícios.

## Proteção de dados

- Nome e telefone de cadastro são dados pessoais; armazenar somente o necessário, informar finalidade, restringir acesso e estabelecer política de retenção/exclusão.
- Separar D1 de produção, preview e SQLite local. Usar dados fictícios em testes.
- Guardar credenciais somente em mecanismos de secrets do servidor. Não colocar tokens em HTML, JS, URL, prints ou Git.
- Validar entrada e autorização no servidor; revisar expiração, controle de sessão, limites de requisição e isolamento por conta.
- Neural: sinais agregados e exemplos opcionais são distintos. Não ativar coleta integral por padrão; consentimento e filtragem não substituem revisão de privacidade.
- Uso de microfone, câmera e fotos deve ser voluntário, transparente e limitado à função.
- Manter aviso de simulação e feedback que incentive verificação por canais oficiais. Não solicitar credenciais, pagamentos ou chaves reais.

## Estado a validar antes de uso ampliado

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
