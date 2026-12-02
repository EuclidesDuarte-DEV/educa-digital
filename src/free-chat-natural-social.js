// Experimental: natural social phrasing, never a source of scenario claims or requests.
// Only a small, server-validated language is rendered. No user history or private data is sent.
const forms=Object.freeze({
 ack:/^(?:entendi|tá bom|está bem|beleza|certo|tudo bem|ok|combinado|ah, entendi)(?:[,.!] (?:entendi|tá bom|está bem|tudo bem|certo|beleza))?[.!]?$/iu,
 thanks:/^(?:de nada|por nada|imagina|não foi nada|sem problema)(?:[,.!] (?:tudo bem|por nada|de nada|imagina))?[.!]?$/iu,
 hello:/^(?:oi|olá|opa|bom dia|boa tarde|boa noite)(?:[!, .]+(?:tudo bem|como vai|como você está))?[.!?]?$/iu
});
export function validateNaturalSocial(intent,value){
 if(typeof value!=='string'||!Object.hasOwn(forms,intent)||value.length>80||/[\r\n]/u.test(value))return null;
 const text=value.trim().normalize('NFC');
 return forms[intent].test(text)?text:null;
}
export async function naturalSocialReply(intent,env,model,{timeoutMs=1500,previous=''}={}){
 if(env?.LIA_NATURAL_SOCIAL_ENABLED!=='true'||typeof env?.AI?.run!=='function'||!Object.hasOwn(forms,intent))return null;
 const instructions={ack:'Reconheça uma fala sem incentivar nenhuma ação. Vocabulário: entendi, tá bom, está bem, beleza, certo, tudo bem, ok, combinado.',thanks:'Responda a um agradecimento. Vocabulário: de nada, por nada, imagina, não foi nada, sem problema, tudo bem.',hello:'Cumprimente em uma conversa comum. Vocabulário: oi, olá, opa, bom dia, boa tarde, boa noite, tudo bem, como vai, como você está.'};
 let timer;
 try{
  const result=await Promise.race([Promise.resolve().then(()=>env.AI.run(model,{
   messages:[{role:'system',content:'Escreva uma fala social curta em português brasileiro, usando somente o vocabulário informado. Pode combinar até duas expressões. Nunca peça dinheiro, dados, acesso, links ou qualquer ação; não use identidade nem fatos do cenário. Retorne só a fala. '+instructions[intent]},{role:'user',content:'Formule uma resposta social natural.'}],
   temperature:0.65,...(model.includes('gemma-4')?{max_completion_tokens:32,chat_template_kwargs:{enable_thinking:false}}:{max_tokens:32})
  })),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),Math.min(timeoutMs,1500));})]);
  const reply=validateNaturalSocial(intent,result?.response??result?.choices?.[0]?.message?.content);
  return reply&&reply.toLocaleLowerCase('pt-BR')!==String(previous).toLocaleLowerCase('pt-BR')?reply:null;
 }catch{return null;}finally{clearTimeout(timer);}
}
