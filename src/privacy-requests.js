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
