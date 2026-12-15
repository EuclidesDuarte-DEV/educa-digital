// Gateway temporário para demonstração autorizada no computador do integrante.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
const root=fileURLToPath(new URL('../',import.meta.url));
const worker='https://educa-digital.educamaisdigital.workers.dev';
const privateDir=join(process.env.LOCALAPPDATA||homedir(),'EducaWhatsAppGateway');
const sessionDir=join(privateDir,'whatsapp-session');
const stateFile=join(privateDir,'credentials.json');
const passwordFile=join(privateDir,'senha-admin.txt');
const cli=join(root,'node_modules','wrangler','bin','wrangler.js');
const publish=process.argv.includes('--publish');
const random=()=>randomBytes(32).toString('hex');
process.umask(0o077);
const children=[];
function cleanup(){for(const child of children)try{child.kill();}catch{}}
process.on('SIGINT',()=>{cleanup();process.exit(0);});
process.on('SIGTERM',()=>{cleanup();process.exit(0);});
async function fetchJson(url,headers={}){
  const response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(7000),cache:'no-store'});
  if(!response.ok)throw Error('HTTP '+response.status);
  return response.json();
}
async function retry(fn,attempts=24){
  for(let i=0;i<attempts;i++){try{return await fn();}catch{}await new Promise(r=>setTimeout(r,2500));}
  throw Error('Não foi possível validar o serviço. Confira a conexão e a configuração.');
}
function wrangler(args,input){
  const result=spawnSync(process.execPath,[cli,...args],{cwd:root,input,stdio:['pipe','ignore','ignore'],timeout:120000});
  if(result.status!==0)throw Error('Wrangler falhou. Confirme login, conta e permissões; não foram exibidos segredos.');
}
function start(command,args,options){
  const child=spawn(command,args,{cwd:root,windowsHide:true,...options});
  children.push(child);
  child.on('error',()=>{console.error('Não foi possível iniciar '+command+'.');cleanup();process.exit(1);});
  child.on('exit',()=>{console.error('Um serviço foi encerrado. O gateway não está mais disponível.');cleanup();process.exit(1);});
  return child;
}
try{
  if(!existsSync(cli))throw Error('Execute npm ci antes de iniciar.');
  if(publish){
    const health=await fetchJson(worker+'/api/saude');
    if(!/^whatsapp-otp-\d+$/.test(health.release||''))throw Error('Integração WhatsApp ainda não publicada no Worker oficial.');
    wrangler(['whoami']);
    const rl=createInterface({input:process.stdin,output:process.stdout});
    const answer=await rl.question('Confirme que está na conta Cloudflare correta e autoriza substituir os quatro secrets do Worker educa-digital. Digite PUBLICAR: ');
    rl.close();if(answer.trim()!=='PUBLICAR')throw Error('Operação cancelada.');
  }
  mkdirSync(privateDir,{recursive:true,mode:0o700});
  if(!existsSync(stateFile))writeFileSync(stateFile,JSON.stringify({admin:random(),gateway:random(),pepper:random(),session:random()}),{mode:0o600,flag:'wx'});
  const keys=JSON.parse(readFileSync(stateFile,'utf8'));
  if(!['admin','gateway','pepper','session'].every(k=>/^[a-f0-9]{64}$/.test(keys[k]))||new Set(Object.values(keys)).size!==4)throw Error('Credenciais privadas inválidas.');
  const port='3030';
  start(process.execPath,['services/whatsappService/server.js'],{stdio:'ignore',env:{...process.env,NODE_ENV:'production',WHATSAPP_GATEWAY_HOST:'127.0.0.1',WHATSAPP_GATEWAY_PORT:port,WHATSAPP_SESSION_DIR:sessionDir,WHATSAPP_SESSION_KEY:keys.session,WHATSAPP_GATEWAY_TOKEN:keys.gateway,WHATSAPP_ADMIN_TOKEN:''}});
  const header={Authorization:'Bearer '+keys.gateway};
  await retry(async()=>{const data=await fetchJson('http://127.0.0.1:'+port+'/internal/health',header);if(!data.ok)throw Error('gateway');return data;});
  const tunnel=start('cloudflared',['tunnel','--url','http://127.0.0.1:'+port,'--no-autoupdate'],{stdio:['ignore','pipe','pipe']});
  const url=await new Promise((resolve,reject)=>{
    let buffer='';const timer=setTimeout(()=>reject(Error('Quick Tunnel não ficou disponível.')),90000);
    function scan(chunk){buffer=(buffer+chunk.toString()).slice(-12000);const found=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i);if(found){clearTimeout(timer);resolve(found[0]);}}
    tunnel.stdout.on('data',scan);tunnel.stderr.on('data',scan);
  });
  await retry(async()=>{const data=await fetchJson(url+'/internal/health',header);if(!data.ok)throw Error('gateway');return data;});
  console.log('Gateway HTTPS temporário validado. Mantenha este computador ligado.');
  if(publish){
    if(existsSync(passwordFile))unlinkSync(passwordFile);
    const secrets={WHATSAPP_ADMIN_TOKEN:keys.admin,WHATSAPP_GATEWAY_TOKEN:keys.gateway,OTP_HASH_PEPPER:keys.pepper,WHATSAPP_GATEWAY_URL:url};
    wrangler(['secret','bulk','--name','educa-digital'],JSON.stringify(secrets));
    await retry(async()=>{const data=await fetchJson(worker+'/admin/whatsapp-connect/status',{'X-Admin-Token':keys.admin});if(!data.ok||data.provider!=='baileys'||data.configured===false)throw Error('painel');return data;});
    writeFileSync(passwordFile,keys.admin+'\n',{flag:'wx',mode:0o600});
    console.log('Senha validada e salva em '+passwordFile);
    console.log('Abra '+worker+'/admin/whatsapp-connect e faça o pareamento autorizado. O envio real precisa ser testado.');
  }else{
    console.log('Modo de diagnóstico: nenhum secret foi alterado. Use --publish somente após deploy oficial e autorização.');
  }
  await new Promise(()=>{});
}catch(error){console.error(error.message);cleanup();process.exit(1);}
