# Acesso por WhatsApp no Educa+ Digital

O Worker atende a interface e o D1. O painel em `/admin/whatsapp-connect` pode abrir sem conexão e autenticar com a senha cadastrada mesmo antes de configurar o gateway. O modo convidado continua disponível quando o envio falha. O Preview não admite credenciais de produção.

## Desenvolvimento

Com Node.js 24 LTS, execute `npm ci` e `npm run dev:whatsapp` ou use `INICIAR_EDUCA_WHATSAPP.cmd`. O inicializador prepara apenas o D1 local e abre o painel. As credenciais geradas em .env e .dev.vars são exclusivas da máquina. Não use a senha local em produção. Não publique a porta 3030, o servidor Flask ou o diretório de sessão.

## Instalação em uma VM Linux já autorizada

Use um host com disco persistente, Node.js 24 em /usr/bin/node, systemd e Caddy. Uma instância gratuita depende de quotas, capacidade e regras de inatividade. Verifique a gratuidade antes de criar recursos. O processo precisa ficar ativo. Uma compilação do Worker ou um job de CI não mantém o socket.

1. Instale o projeto revisado em /opt/educa-digital e execute `npm ci` como usuário sem privilégios. Proteja o diretório contra escrita pelo serviço e contra alterações por terceiros. Mantenha segredos fora da árvore.
2. Instale a unidade educa-whatsapp.service em /etc/systemd/system. Aponte um domínio autorizado para a VM. Configure a variável WHATSAPP_GATEWAY_DOMAIN no serviço Caddy, integre o Caddyfile e autorize HTTPS e a validação de certificado. Deixe a porta 3030 somente em loopback. Não registre cabeçalhos nem corpos. Outra opção é um Cloudflare Tunnel com a mesma restrição às rotas internas.
3. Em ambiente administrativo confiável com permissão de editar o Worker educa-digital na conta correta, confira `npx wrangler whoami` e `npx wrangler secret list --name educa-digital`. Use autenticação temporária restrita e remova-a ao terminar. Defina WHATSAPP_GATEWAY_URL com a origem HTTPS e execute `node deploy/whatsapp/configure.mjs` como administrador da VM apenas na instalação inicial. Esse comando substitui as quatro configurações WhatsApp do Worker. Para repetir após falha, use o mesmo endereço e o arquivo pendente protegido.
4. O script envia os segredos pela entrada padrão. O arquivo /etc/educa-whatsapp/gateway.env contém somente a chave interna e a chave AES da sessão. Mantenha uma cópia restrita da chave AES separada do volume. O TXT /var/lib/educa-provision/senha-admin.txt só é escrito depois que a consulta autenticada ao painel confirma a comunicação com o gateway. Transfira-o por canal privado, restrinja a leitura e remova as cópias desnecessárias.
5. Abra o painel, pareie um número dedicado autorizado e confirme o recebimento por outro número autorizado. O aceite do gateway não comprova entrega. Valide o login em aparelho novo, a retomada de progresso e a exclusão apenas em contas fictícias. Nunca guarde prints de QR ou OTP.

## Operação e revogação

A unidade reinicia após falha. O painel mostra conexão e diagnóstico. O gateway mantém a sessão em SQLite com AES-256-GCM. Reconectar preserva a sessão. Desconectar encerra e limpa o pareamento. Confirme a revogação em Aparelhos conectados no celular. Em caso de comprometimento da chave AES, revogue o aparelho, retire o volume comprometido de uso e faça novo pareamento com nova chave.

Use `--rotate` no configurador para trocar a senha, a chave de comunicação e o segredo de OTP juntos durante manutenção. A troca invalida desafios pendentes. Para revogar apenas a senha use `npx wrangler secret put WHATSAPP_ADMIN_TOKEN --name educa-digital` com entrada protegida, descarte o TXT anterior e valide a nova credencial. Não copie segredos para argumentos, arquivos públicos ou logs. Para invalidar sessões autenticadas, revogue as linhas correspondentes de modo_livre_sessions.

A integração Baileys é independente do WhatsApp. Mudanças de protocolo, restrições e bloqueio da conta podem interromper o serviço. Limite o uso a solicitações legítimas. Não use a conta pessoal de um membro da equipe. Antes da operação definitiva, documente responsável, bases legais, retenção, tratamento pelo provedor e atendimento de direitos.

## Demonstração temporária usando o computador do integrante

Sem VM disponível, é possível usar o próprio computador autorizado para rodar o gateway. Instale Node.js 24 LTS e cloudflared a partir da documentação oficial, obtenha a revisão atual da integração e execute npm ci. O script INICIAR_BOT_WHATSAPP_NUVEM.cmd inicia o Baileys com uma sessão criptografada independente e um Quick Tunnel temporário HTTPS. O computador precisa permanecer ligado e conectado. Quick Tunnels são destinados a testes, sem endereço fixo nem garantia de disponibilidade; para produção contínua use um túnel nomeado em domínio autorizado ou a VM acima.

Somente após o código WhatsApp estar publicado em produção, um administrador autorizado na conta Cloudflare correta pode executar o CMD com --publish para cadastrar os segredos via Wrangler. O script consulta a versão pública e exige confirmação explícita antes de substituir os quatro secrets. O arquivo privado de senha administrativa é gerado fora do repositório e só é liberado após validação do painel com a chave correta. Se o túnel cair, o envio para até o novo endereço ser cadastrado. Não envie arquivos da sessão, senhas ou QR por chat. O titular do número deve autorizar e escanear o QR pessoalmente; preferir número dedicado ao projeto. O script não importa nem encerra a sessão anterior do Kelven.
