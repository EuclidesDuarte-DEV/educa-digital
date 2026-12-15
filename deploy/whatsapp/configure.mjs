// Provisionamento inicial ou rotação coordenada. Rodar na VM com acesso Wrangler já autorizado.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../../',import.meta.url));
const gateway = new URL(process.env.WHATSAPP_GATEWAY_URL);
if(gateway.protocol!=='https:' || gateway.href!==gateway.origin+'/')throw Error('Use a origem HTTPS sem caminho nem credenciais.');
const directory='/etc/educa-whatsapp';
const file=join(directory,'gateway.env');
const privateDir='/var/lib/educa-provision';
const pending=join(privateDir,'pendente.json');
const service='educa-whatsapp.service';
const worker='https://educa-digital.educamaisdigital.workers.dev';
const random=()=>randomBytes(32).toString('hex');
process.umask(0o077);
function run(command,args,input){
  const {status}=spawnSync(command,args,{cwd:root,input,stdio:['pipe','ignore','ignore'],timeout:120000});
  if(status!==0)throw Error('Falha em '+command+'. Confira permissões e conectividade. O estado pendente foi preservado.');
}
function wrangler(args,input){
  run(process.execPath,[join(root,'node_modules/wrangler/bin/wrangler.js'),...args],input);
}
if(process.getuid()!==0) throw Error('A instalação do serviço exige administração da VM.');
wrangler(['whoami']);
mkdirSync(directory,{recursive:true,mode:0o700});
mkdirSync(privateDir,{recursive:true,mode:0o700});
const existing=existsSync(file);
if(!existsSync(pending)){
  if(existing&&!process.argv.includes('--rotate'))throw Error('Instalação já existente. Para substituir as credenciais use --rotate.');
  const sessionKey=existing?readFileSync(file,'utf8').match(/^WHATSAPP_SESSION_KEY=([a-f0-9]{64})$/m)?.[1]:random();
  if(!sessionKey)throw Error('Chave da sessão ausente. Proteja o volume existente antes de prosseguir.');
  writeFileSync(pending,JSON.stringify({sessionKey,WHATSAPP_ADMIN_TOKEN:random(),WHATSAPP_GATEWAY_TOKEN:random(),
    OTP_HASH_PEPPER:random(),WHATSAPP_GATEWAY_URL:gateway.origin}),{flag:'wx',mode:0o600});
}
const {sessionKey,...secrets}=JSON.parse(readFileSync(pending,'utf8'));
if(secrets.WHATSAPP_GATEWAY_URL!==gateway.origin)throw Error('Endereço difere da configuração pendente.');
writeFileSync(file+'.tmp',`WHATSAPP_SESSION_KEY=${sessionKey}\nWHATSAPP_GATEWAY_TOKEN=${secrets.WHATSAPP_GATEWAY_TOKEN}\n`,{mode:0o600});
renameSync(file+'.tmp',file);
run('systemctl',['daemon-reload']);
run('systemctl',['enable',service]);
run('systemctl',['restart',service]);
async function validate(url,headers,check){
  for(let attempt=0;attempt<20;attempt++){
    try {
      const res=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
      if(res.ok && check(await res.json()))return;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,3000));
  }
  throw Error('Não foi possível validar a operação. Verifique serviço, DNS e HTTPS. Repita para retomar sem gerar outras chaves.');
}
await validate(gateway.origin+'/internal/health',{Authorization:'Bearer '+secrets.WHATSAPP_GATEWAY_TOKEN},data=>data.ok===true);
wrangler(['secret','bulk','--name','educa-digital'],JSON.stringify(secrets));
await validate(worker+'/admin/whatsapp-connect/status',{'X-Admin-Token':secrets.WHATSAPP_ADMIN_TOKEN},
  data=>data.ok===true && data.provider==='baileys' && data.configured!==false);
writeFileSync(join(privateDir,'senha-admin.txt'),secrets.WHATSAPP_ADMIN_TOKEN+'\n',{mode:0o600});
const {unlinkSync}=await import('node:fs');
unlinkSync(pending);
console.log('Acesso administrativo e gateway validados. O envio ainda depende do pareamento e do teste de recebimento.');
