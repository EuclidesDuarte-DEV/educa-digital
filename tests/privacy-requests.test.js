import {test} from 'node:test';
import assert from 'node:assert/strict';
import {privacyRequest,privacyAdminDelete,privacySelfDelete,registerWithDeletionCredential} from '../src/privacy-requests.js';
function mock(){const calls=[];return {calls,DB:{prepare(sql){return {run:async()=>{calls.push([sql]);},bind(...args){return {run:async()=>calls.push([sql,...args])};}};}}};}
const req=(data,headers={})=>new Request('https://educa.example/api/privacidade/solicitacoes',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
test('exclusão registra pedido sem apagar nem consultar usuários',async()=>{const env=mock();const res=await privacyRequest(req({phone:'(65) 99999-9999',action:'delete'}),env);assert.equal(res.status,202);assert.equal((await res.json()).ok,true);assert.equal(env.calls.length,2);assert.match(env.calls[1][0],/INSERT OR IGNORE/);assert.equal(env.calls[1][2],'65999999999');assert.equal(env.calls[1][3],'delete');assert.ok(env.calls.every(x=>! /DELETE FROM|SELECT.*usuarios/i.test(x[0])));});
test('rejeita telefone inválido, direito inválido e origem externa',async()=>{const env=mock();for(const [data,headers,status] of [[{phone:'1',action:'delete'},{},400],[{phone:'65999999999',action:'other'},{},400],[{phone:'65999999999',action:'delete'},{origin:'https://other.example'},403]]){assert.equal((await privacyRequest(req(data,headers),env)).status,status);}assert.equal(env.calls.length,0);});
test('acesso, correção e revogação são aceitos',async()=>{for(const action of ['access','correct','revoke'])assert.equal((await privacyRequest(req({phone:'65999999999',action}),mock())).status,202);});
test('não aceita formulário externo nem serviço sem banco',async()=>{assert.equal((await privacyRequest(req({phone:'65999999999',action:'delete'},{'content-type':'text/plain'}),mock())).status,415);assert.equal((await privacyRequest(req({phone:'65999999999',action:'delete'}),{})).status,503);});

const adminReq=(body,token)=>new Request('https://educa.example/api/privacidade/admin/excluir',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
const secret='a'.repeat(40);
const verified={request_id:'12345678-1234-1234-1234-123456789abc',phone:'65999999999',identity_verified:true,retention_reviewed:true};
test('exclusão administrativa fechada sem segredo e sem autenticação',async()=>{
 assert.equal((await privacyAdminDelete(adminReq(verified),{})).status,503);
 assert.equal((await privacyAdminDelete(adminReq(verified),{PRIVACY_ADMIN_TOKEN:secret})).status,401);
 assert.equal((await privacyAdminDelete(adminReq(verified,'b'.repeat(40)),{PRIVACY_ADMIN_TOKEN:secret})).status,401);
});
test('exclusão exige revisão de identidade e retenção',async()=>{
 const env={PRIVACY_ADMIN_TOKEN:secret,DB:{batch(){assert.fail('Não pode excluir');}}};
 assert.equal((await privacyAdminDelete(adminReq({...verified,identity_verified:false},secret),env)).status,400);
 assert.equal((await privacyAdminDelete(adminReq({...verified,retention_reviewed:false},secret),env)).status,400);
});
test('exclusão verificada usa batch condicionado ao pedido e telefone',async()=>{
 let calls=[];
 const env={PRIVACY_ADMIN_TOKEN:secret,DB:{prepare(sql){return {bind(...args){return {sql,args};}};},async batch(statements){calls=statements;return [{meta:{changes:1}},{meta:{changes:1}}];}}};
 const res=await privacyAdminDelete(adminReq(verified,secret),env);
 assert.equal(res.status,200);assert.equal((await res.json()).account_deleted,true);
 assert.equal(calls.length,2);assert.match(calls[0].sql,/DELETE FROM usuarios WHERE numero=\?/);
 assert.ok(calls.every(x=>x.sql.includes("action='delete'")&&x.args.includes(verified.request_id)&&x.args.includes(verified.phone)));
});
test('pedido já encerrado não é tratado como nova exclusão',async()=>{
 const env={PRIVACY_ADMIN_TOKEN:secret,DB:{prepare(){return {bind(){return {};}};},async batch(){return [{meta:{changes:0}},{meta:{changes:0}}];}}};
 assert.equal((await privacyAdminDelete(adminReq(verified,secret),env)).status,404);
});

const selfReq=(body,token='b'.repeat(64))=>new Request('https://educa.example/api/privacidade/excluir',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
const selfData={phone:'65999999999',deletion_code:'a'.repeat(32),confirm:true,confirm_again:true};
function selfDB(changes=1,owner={id:1,numero:selfData.phone}){const batches=[];return {batches,DB:{prepare(sql){return {run:async()=>{},bind(...args){return {sql,args,first:async()=>owner};}};},async batch(statements){batches.push(statements);return [{meta:{changes}},{meta:{changes}}];}}};}
test('exclusão direta exige duas confirmações e código privado',async()=>{
 const env=selfDB();
 for(const body of [{...selfData,confirm:false},{...selfData,confirm_again:false},{...selfData,deletion_code:'123456'},{phone:selfData.phone,confirm:true,confirm_again:true}])assert.equal((await privacySelfDelete(selfReq(body),env)).status,400);
 assert.equal(env.batches.length,0);
});
test('exclusão direta condiciona ambas as operações à mesma conta e hash',async()=>{
 const env=selfDB();const response=await privacySelfDelete(selfReq(selfData),env);
 assert.equal(response.status,200);assert.equal((await response.json()).ok,true);
 const [requests,account]=env.batches[0];
 assert.match(requests.sql,/DELETE FROM privacy_requests/);assert.match(account.sql,/DELETE FROM usuarios/);
 for(const statement of [requests,account]){assert.match(statement.sql,/k.key_hash=\?/);assert.deepEqual(statement.args.slice(0,2),[selfData.phone,selfData.phone]);assert.match(statement.args[2],/^[a-f0-9]{64}$/);assert.notEqual(statement.args[2],selfData.deletion_code);}
});
test('credencial incorreta ou conta antiga não confirma exclusão',async()=>{
 const response=await privacySelfDelete(selfReq(selfData),selfDB(0));assert.equal(response.status,403);assert.equal((await response.json()).ok,false);
});
test('novo cadastro gera credencial aleatória e grava apenas o hash atomicamente',async()=>{
 const env=selfDB();const key=await registerWithDeletionCredential(env,'Teste','65900000001');
 assert.match(key,/^[a-f0-9]{32}$/);const statements=env.batches[0];assert.equal(statements.length,3);
 assert.match(statements[0].sql,/INSERT INTO usuarios/);assert.match(statements[2].sql,/INSERT INTO privacy_deletion_keys/);assert.match(statements[2].args[0],/^[a-f0-9]{64}$/);assert.notEqual(statements[2].args[0],key);
});

test('exclusão exige sessão ativa da mesma conta',async()=>{for(const [env,token,expected] of [[selfDB(),'',401],[selfDB(1,null),'b'.repeat(64),401],[selfDB(1,{id:2,numero:'65900000000'}),'b'.repeat(64),403]]){assert.equal((await privacySelfDelete(selfReq(selfData,token),env)).status,expected);assert.equal(env.batches.length,0);}});
