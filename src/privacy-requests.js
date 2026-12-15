// Solicitações LGPD: não autentica titulares nem exclui contas automaticamente.
const ACTIONS = new Set(['delete','access','correct','revoke']);
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
export async function privacyRequest(request,env){
 if(request.headers.get('origin') && request.headers.get('origin')!==new URL(request.url).origin) return json({ok:false,message:'Origem não permitida.'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||'')) return json({ok:false,message:'Formato inválido.'},415);
 if(Number(request.headers.get('content-length')||0)>2048)return json({ok:false,message:'Solicitação muito grande.'},413);
 const body=await request.text();
 if(body.length>2048)return json({ok:false,message:'Solicitação muito grande.'},413);
 let data;try{data=JSON.parse(body);}catch{return json({ok:false,message:'Solicitação inválida.'},400);}
 const phone=typeof data?.phone==='string'?data.phone.replace(/\D/g,''):'';
 const action=data?.action;
 if(!/^\d{10,11}$/.test(phone)||!ACTIONS.has(action))return json({ok:false,message:'Informe o celular com DDD e escolha um direito.'},400);
 if(!env.DB)return json({ok:false,message:'Serviço temporariamente indisponível.'},503);
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS privacy_requests (
  id TEXT PRIMARY KEY, phone TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('delete','access','correct','revoke')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(phone,action)
 )`).run();
 // Não consulta usuários, não revela se existe conta, não devolve dados pessoais.
 // Uma solicitação pendente por telefone e direito evita duplicatas.
 await env.DB.prepare('INSERT OR IGNORE INTO privacy_requests(id,phone,action) VALUES(?,?,?)').bind(crypto.randomUUID(),phone,action).run();
 return json({ok:true,message:'Solicitação registrada para análise. Seus dados não foram excluídos automaticamente. A equipe precisa confirmar sua identidade antes de atender ao pedido.'},202);
}

 // Exclusão executada apenas por operador autorizado, após confirmação independente
 // de identidade. O token de login demonstrativo nunca é aceito nesta rota.
export async function privacyAdminDelete(request,env){
 const secret=env.PRIVACY_ADMIN_TOKEN;
 if(typeof secret!=='string'||secret.length<32)return json({ok:false,message:'Canal administrativo indisponível.'},503);
 const token=request.headers.get('authorization')?.match(/^Bearer (.{32,256})$/)?.[1];
 if(!token)return json({ok:false,message:'Acesso não autorizado.'},401);
 const digest=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
 const [a,b]=await Promise.all([digest(token),digest(secret)]);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 if(diff)return json({ok:false,message:'Acesso não autorizado.'},401);
 if(request.headers.get('origin')&&request.headers.get('origin')!==new URL(request.url).origin)return json({ok:false,message:'Origem não permitida.'},403);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({ok:false,message:'Formato inválido.'},415);
 if(Number(request.headers.get('content-length')||0)>2048)return json({ok:false,message:'Solicitação muito grande.'},413);
 const body=await request.text();if(body.length>2048)return json({ok:false,message:'Solicitação muito grande.'},413);
 let data;try{data=JSON.parse(body);}catch{return json({ok:false,message:'Solicitação inválida.'},400);}
 const id=data?.request_id,phone=data?.phone;
 if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)||typeof phone!=='string'||!/^\d{10,11}$/.test(phone)||data?.identity_verified!==true||data?.retention_reviewed!==true)return json({ok:false,message:'Confirme identidade, solicitação e revisão de retenção.'},400);
 if(!env.DB)return json({ok:false,message:'Banco indisponível.'},503);
 const bind=(sql,...args)=>env.DB.prepare(sql).bind(...args);
 // O batch D1 é atômico; a condição da solicitação impede exclusão sem pedido.
 // As relações ON DELETE CASCADE do esquema removem progresso, sessão, XP e perfil.
 const result=await env.DB.batch([
 bind("DELETE FROM usuarios WHERE numero=? AND EXISTS (SELECT 1 FROM privacy_requests WHERE id=? AND phone=? AND action='delete')",phone,id,phone),
 bind("DELETE FROM privacy_requests WHERE phone=? AND EXISTS (SELECT 1 FROM privacy_requests WHERE id=? AND phone=? AND action='delete')",phone,id,phone)
 ]);
 if(!result[0]?.meta?.changes&&!result[1]?.meta?.changes)return json({ok:false,message:'Solicitação não encontrada ou encerrada.'},404);
 return json({ok:true,account_deleted:result[0]?.meta?.changes===1,message:'Pedido encerrado no banco ativo. Verifique cópias e dados locais conforme a política de retenção.'});
}
