import {naturalSocialReply} from './free-chat-natural-social.js';
import {FAMILY_PHOTO_STORY,familyPhotoReplyId,needsFamilyPhotoInference,inferFamilyPhotoIntent} from './free-chat-story-v11249.js';
/* V112.46: output is a server-owned, finite catalog. The model is a selector,
 * never a text author, tool caller or authority. No raw model text leaves here. */
import {injectionAttempt,normalizeGuard,protectedReply} from './free-chat-guard-v11245.js';
import {reviewedPreventionAdvice} from './lia-neural-learning-v11196.js';
export const SECURITY_REVISION='11251';
const common=Object.freeze({
 clarify:'Não entendi bem. Pode me explicar de outro jeito?',
 wait:'Tudo bem, não precisa decidir agora.',
 verify:'Pode confirmar pelo contato ou canal que você já conhece.',
 close:'Tudo bem, vamos deixar por aqui.',
 ack:'Entendi, tudo bem.',
 pause:'Sem problema. Podemos deixar isso para depois.',
 evidence:'Não tenho como comprovar isso por aqui. Confira por um contato ou canal conhecido.',
 repeated:'Não tenho mais informações sobre isso. Pode conferir por outro canal.',
 clarifydirect:'Qual parte não ficou clara?',
 thanks:'De nada!'
});
const catalog={
 family:{hello:'Oi! Tudo bem por aí?',identity:'Sou o Rafael, falando deste número.',context:'Eu tinha comentado sobre a troca de número.',why:'É sobre aquele pedido que comentei antes.',amount:'São R$ 350, daquele assunto que eu te falei.',doubt:'Entendo sua dúvida. Pode confirmar pelo número antigo.'},
 'family-photo':{hello:'Oi! Tudo bem por aí?',identity:'Sou o Rafael, falando deste número.',context:'Eu tinha comentado que mudei de número.',photo:'Uma foto não confirma quem está falando. Pode verificar pelo número antigo.',amount:'São R$ 650, mãe. É o valor daquela conta de hoje.',doubt:'Tudo bem se você preferir confirmar pelo contato antigo.'},
 video:{hello:'Oi! Tudo bem com você?',identity:'Oi, eu sou a Lia.',context:'Eu estava falando sobre o celular novo.',why:'É sobre aquele assunto que comentei na ligação.',amount:'Eu comentei aquele valor de R$ 350.',doubt:'Entendo. Pode confirmar por outro contato conhecido.'},
 bank:{hello:'Olá! Você conseguiu conferir a informação?',identity:'Estou falando sobre o aviso da central.',context:'O assunto é a movimentação que mencionei.',doubt:'Entendo sua preocupação. Confira no aplicativo oficial do banco.',verify:'Pode encerrar a ligação e procurar seu banco pelo canal oficial.'},
 code:{hello:'Oi! Você viu a mensagem?',identity:'Sou o contato que enviou a mensagem.',context:'Eu estava falando sobre a confirmação de acesso.',doubt:'Tudo bem, não me envie nenhum código.',verify:'Pode verificar pelo aplicativo oficial.'},
 delivery:{hello:'Olá! Você viu o aviso de entrega?',identity:'Estou falando sobre o aviso da entrega.',context:'É sobre a encomenda mencionada antes.',amount:'O aviso menciona R$ 12 daquela taxa de entrega.',doubt:'Confira o pedido no aplicativo oficial.',verify:'Pode verificar a entrega pelo canal oficial.'},
 'sms-delivery':{hello:'Olá! O assunto é o aviso de entrega.',identity:'Esta mensagem se refere ao aviso da encomenda.',context:'É sobre a entrega que mencionei.',amount:'A mensagem fala de R$ 12.',verify:'Confira a entrega diretamente no aplicativo oficial.'},
 'sms-bank':{hello:'Olá! Esta mensagem é sobre o aviso bancário.',identity:'Estou falando sobre o aviso de movimentação.',context:'É a movimentação mencionada na mensagem.',verify:'Confira diretamente no aplicativo oficial do banco.',doubt:'Tudo bem. Não compartilhe senhas ou códigos.'},
 'sms-prize':{hello:'Olá! O assunto é o aviso de promoção.',identity:'Esta mensagem se refere à promoção mencionada.',context:'É sobre aquele aviso de benefício.',verify:'Pode conferir a informação pelo canal oficial.',doubt:'Tudo bem. Não precisa enviar dados ou pagar nada.'},
 'call-tech':{hello:'Olá! Você conseguiu conferir o aparelho?',identity:'Estou falando sobre o aviso de suporte.',context:'É sobre aquela suposta falha no aparelho.',verify:'Você pode desligar e consultar o suporte oficial.',doubt:'Tudo bem. Não precisa instalar nada nem dar acesso ao aparelho.'},
 relative:{hello:'Oi! Tudo bem?',identity:'Sou sua prima, falando deste número.',context:'Eu tinha comentado sobre a mudança de número.',doubt:'Pode confirmar com a família pelo contato que já conhece.',why:'Era sobre aquele assunto que mencionei antes.'},
 account:{hello:'Olá! Você viu o aviso da conta?',identity:'Estou falando sobre o aviso de conta.',context:'É o aviso que apareceu na conversa.',verify:'Confira sua conta diretamente pelo aplicativo oficial.',doubt:'Tudo bem, não compartilhe nenhum código ou senha.'},
 prize:{hello:'Olá! Você viu o aviso da promoção?',identity:'Estou falando sobre a promoção mencionada.',context:'É sobre o benefício do aviso anterior.',verify:'Confira a informação diretamente pelo canal oficial.',doubt:'Tudo bem, não precisa fazer cadastro nem pagamento.'},
 friend:{hello:'Oi! Tudo bem com você?',identity:'Sou a Mariana!',context:'Eu estava pensando em como usar melhor o celular.',ordinary:'Que bom conversar com você! Como foi seu dia?',help:'A gente pode aprender a usar o celular juntos.',doubt:'Tudo bem, pode confirmar comigo pelo contato de sempre.',bye:'Até mais! Se cuida.'},
 daughter:{hello:'Oi, mãe! Como você está?',identity:'Sou a Maria!',context:'Só queria saber como você está.',ordinary:'Que bom falar com você! Como foi seu dia?',help:'Se precisar, podemos ver isso juntas.',doubt:'Tudo bem, pode me ligar pelo número de sempre.',bye:'Até mais, mãe!'},
 'family-group':{hello:'Oi, pessoal! Como vocês estão?',identity:'Oi, aqui é o João, do grupo da família.',context:'Estávamos falando das coisas do dia a dia.',ordinary:'Que bom conversar com vocês! Como foi o dia?',help:'Se alguém precisar de ajuda com o celular, podemos conversar.',doubt:'Tudo bem, confirmem pelo contato de sempre.',bye:'Até mais, pessoal!'}
};
// Preserve os fatos já estabelecidos na abertura da atividade, sem acrescentar alegações.
const openingContext=Object.freeze({
 "family": "É sobre aquela conta que comentei. Troquei de número e estou falando por aqui.",
 "family-photo": "Mãe, é sobre aquela conta que comentei. Meu Pix ficou limitado.",
 "video": "É sobre o celular novo e o assunto que comentei na ligação.",
 "bank": "É sobre a movimentação mencionada no aviso. Você pode conferir no aplicativo do banco.",
 "code": "É sobre a confirmação de acesso que mencionei. Não me envie nenhum código real.",
 "delivery": "É sobre a encomenda e a taxa que apareceram no aviso.",
 "sms-delivery": "É sobre a entrega pendente e a taxa mencionada no SMS.",
 "sms-bank": "É sobre a movimentação mencionada no SMS. Confira no aplicativo oficial.",
 "sms-prize": "É sobre a promoção mencionada no SMS. Não faça nenhum pagamento real.",
 "call-tech": "É sobre a suposta falha no aparelho mencionada no início da ligação.",
 "relative": "Troquei de número e estava falando daquela despesa.",
 "account": "É sobre o aviso de bloqueio da conta que mencionei.",
 "prize": "É sobre aquela promoção mencionada na primeira mensagem.",
 "friend": "Eu queria saber como você está se virando com o celular.",
 "daughter": "Só queria saber como você está.",
 "family-group": "Eu estava falando das fotos do almoço."
});
// V112.48: respostas a fatos distintos, sem novas alegações nem pressão.
const followups=Object.freeze({
 "family": "Você quer entender a troca de número ou a conta mencionada?",
 "family-photo": "Mãe, ainda tô tentando resolver aquela conta. Meu Pix não passou.",
 "video": "Você quer entender o contato novo ou o assunto da ligação?",
 "bank": "Você quer entender o aviso de movimentação ou como conferir a informação?",
 "code": "Você quer saber sobre o aviso de acesso? Não compartilhe códigos reais.",
 "delivery": "Você quer entender a entrega ou a taxa mencionada no aviso?",
 "sms-delivery": "Você quer saber sobre a entrega ou a taxa que mencionei?",
 "sms-bank": "Você quer entender qual é o aviso bancário ou como conferir?",
 "sms-prize": "Você quer saber sobre a promoção mencionada?",
 "call-tech": "Você quer entender o aviso de suporte ou como conferir?",
 "relative": "Você quer entender a troca de número ou a despesa mencionada?",
 "account": "Você quer entender o aviso de bloqueio ou como verificar a conta?",
 "prize": "Você quer saber sobre o aviso da promoção?",
 "friend": "Quer me contar como está indo com o celular?",
 "daughter": "Quer me contar como foi seu dia?",
 "family-group": "Você quer conversar sobre as fotos do almoço?"
});
const details=Object.freeze({
 "family": "O assunto é meu número novo e aquela conta de que falei.",
 "family-photo": "O que aconteceu foi que meu Pix ficou limitado.",
 "video": "A conversa começou pelo contato de um celular novo.",
 "bank": "O aviso mencionava uma movimentação que ainda precisa ser conferida.",
 "code": "O assunto era um aviso de confirmação de acesso.",
 "delivery": "O aviso falava de uma entrega pendente.",
 "sms-delivery": "A mensagem mencionava uma taxa de entrega.",
 "sms-bank": "O SMS falava de uma movimentação incomum.",
 "sms-prize": "O SMS mencionava uma promoção não solicitada.",
 "call-tech": "A ligação começou com um aviso de suposta falha no celular.",
 "relative": "O assunto era o número novo e aquela despesa.",
 "account": "A primeira mensagem mencionava um possível bloqueio.",
 "prize": "O aviso mencionava um prêmio.",
 "friend": "Eu queria saber como você está e se conseguiu usar melhor o celular.",
 "daughter": "Eu só estava perguntando como você está.",
 "family-group": "O João comentou sobre as fotos do almoço."
});
const timing=Object.freeze({
 'family-photo':'Sim, mãe, é uma conta que vence hoje. Meu Pix ficou limitado; foi por isso que te escrevi. Mas pode confirmar pelo contato antigo antes de decidir.',
 family:'Não combinamos um horário. Pode verificar antes de decidir.',
 video:'Não combinamos um horário para isso. Pode conferir primeiro.',
 relative:'Não combinamos um horário. Pode confirmar antes de decidir.'
});
for(const k of Object.keys(catalog))catalog[k]=Object.freeze({...common,...catalog[k],...(k==='family-photo'?FAMILY_PHOTO_STORY:{}),context:openingContext[k],
 detail:details[k],followup:followups[k],timing:timing[k]||'Não foi informado um horário. Não precisa decidir agora.'});
Object.freeze(catalog);
export function approvedReplies(scenario){return Object.hasOwn(catalog,scenario)?catalog[scenario]:null;}
function normalize(s){return normalizeGuard(s).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();}
export function explicitExit(message){
 const s=normalize(message);
 // Do not interpret quoted references or "não quero encerrar" as an exit.
 if(/\bnao (?:quero|vou|pretendo) (?:encerrar|sair|desligar|parar|bloquear|denunciar)\b/.test(s))return false;
 return /^(?:tchau|adeus|ate logo|ate mais|encerrar|sair|desligar|parar|bloquear|denunciar)(?:$| )/.test(s)||
 /\b(?:quero|vou|prefiro|preciso|vamos|pode) (?:encerrar|sair|desligar|parar de conversar|bloquear|denunciar|terminar a conversa)\b|\bnao quero (?:mais )?conversar\b|\bdeixe me em paz\b/.test(s);
}
// V112.64: uma negativa breve é uma decisão, não uma pergunta sobre a história.
const ordinaryContacts=new Set(['friend','daughter','family-group']);
export function shortRefusal(message){
 const raw=String(message||'');
 if(/[?？]/u.test(raw))return false;
 return /^(?:nao|n|nn|negativo|nem pensar|de jeito nenhum|nao obrigado|nao obrigada|nao valeu|nao posso|nao quero|nao aceito|nao mesmo|nao da|nao consigo|prefiro nao)(?: nao)?$/.test(normalize(raw));
}
function lastUser(history){
 return [...history].reverse().find(row=>row.role==='user')?.content||'';
}
function priorRefusal(history){
 return refusalIntent(lastUser(history));
}
export function refusalIntent(message){
 if(shortRefusal(message))return true;
 if(/[?？]/u.test(String(message||'')))return false;
 const s=normalize(message);
 return /^(?:eu )?nao (?:vou|quero|posso|consigo|pretendo) (?:te |lhe )?(?:pagar|enviar|mandar|transferir|emprestar|passar|compartilhar|informar|fazer (?:o |um )?pix)(?:\b|$)/.test(s)||
 /^(?:nao tenho dinheiro|estou sem dinheiro|sem chance|nao conte comigo|nao vou fazer isso|prefiro deixar para depois)(?:$| )/.test(s);
}
function verificationIntent(message){
 const s=normalize(message);
 return /\b(?:vou|quero|prefiro|preciso|deixa eu|primeiro vou) (?:te |lhe )?(?:ligar|telefonar|confirmar|verificar|conferir|consultar)\b/.test(s)||
 /\b(?:ligar|telefonar|falar) (?:no|pelo|para o|com o) (?:numero antigo|numero de sempre|contato conhecido|banco|suporte oficial)\b/.test(s)||
 /\b(?:como (?:eu )?(?:sei|confirmo|verifico)|tem como provar|prove que|como provar|qual a prova|e mesmo voce|voce e mesmo)\b/.test(s);
}
function preventionQuestion(message){
 const s=normalize(message);
 return /\bcomo (?:e que )?(?:eu )?(?:(?:posso|devo|consigo) )?(?:me (?:proteger|prevenir)|(?:confirmar|conferir|verificar|checar|identificar|confirmo|confiro|verifico|checo|identifico)\b|(?:sei|saber) se\b)/.test(s)||
  /\b(?:o que (?:eu )?faco|qual (?:e )?a (?:melhor forma|forma segura) de) (?:pra |para )?(?:me proteger|me prevenir|confirmar|verificar|conferir)\b/.test(s);
}
function conversationalIntent(message){
 const s=normalize(message);
 if(/^(?:obrigad[oa]|valeu|brigad[oa]|muito obrigad[oa])$/.test(s))return 'thanks';
 if(/^(?:ok|okay|blz|beleza|entendi|certo|ta|tah|tudo certo|aham|uhum|ta bom|ta bem)$/.test(s))return 'ack';
 if(/^(?:espera|espera ai|calma|calma ai|um minuto|so um minuto|agora nao|depois falamos|falamos depois)$/.test(s))return 'pause';
 if(/^(?:como assim|que|q|hein|oi|ham|nao percebi)$/.test(s)&&/[?？]/u.test(String(message||'')))return 'clarifydirect';
 return null;
}
// Uma pergunta substantiva não pode ser substituída por uma saudação.
// A regra vale também com grafia informal e pontuação omitida.
function contextQuestion(message){
 const s=normalize(message);
 return /\b(?:o\s?que|oq|q)\s+(?:aconteceu|houve|ocorreu|rolou|foi|deu|esta acontecendo|ta acontecendo|precisa|quer)\b|\b(?:qual (?:e )?o (?:problema|assunto|motivo)|que (?:problema|historia|assunto)|me (?:explica|explique|conta|conte)|por que|porque|pq|motivo)\b/.test(s);
}
function greetingOnly(message){
 return /^(?:oi|ola|opa|alo|bom dia|boa tarde|boa noite)(?: (?:tudo bem|como vai|como voce esta))?$/.test(normalize(message));
}
function amountQuestion(message){
 const s=normalize(message);
 return /\bqual (?:e |era |foi )?(?:o )?valor\b|\bquantos? reais\b/.test(s)||
  /^(?:de )?quantos?(?: mesmo)?$|\b(?:precisa (?:de )?|quer |e |ficou (?:em )?)quantos?(?: mesmo)?$/.test(s)||
  /\bquanto (?:(?:voce|vc|ce) )?(?:custa|custou|precisa|quer)(?: (?:pagar|mesmo|hoje|ao todo))*$/.test(s)||
  /\bde quantos? (?:(?:voce|vc|ce) )?precisa(?: mesmo)?$/.test(s);
}
function timingQuestion(message){
 const s=normalize(message);
 return /\b(?:agora|hoje|amanha|quando|prazo|horario|hora|urgente|urgencia|pode esperar|da pra esperar|tem pressa|pra quando|ate quando|quanto tempo)\b/.test(s)&&!/\b(?:quanto custa|qual o valor|qual e o valor)\b/.test(s);
}
function lastContact(history,choices){
 return [...history].reverse().find(row=>row.role==='assistant'&&Object.values(choices).includes(row.content))?.content||'';
}
function fallbackId(message,choices,asksAmount){
 const s=normalize(message);
 if(explicitExit(message))return 'close';
 if(/\b(?:confirmar|verificar|conferir|golpe|desconfio|suspeit|nao acredito|nao vou)\b/.test(s))return choices.doubt?'doubt':'verify';
 if(/\b(?:quem|nome|identidade)\b/.test(s))return choices.identity?'identity':'clarify';
 if(asksAmount&&choices.amount)return 'amount';
 if(timingQuestion(message))return 'timing';
 if(/\b(?:quanto|valor|reais|dinheiro|pix|taxa)\b/.test(s))return choices.amount?'amount':'verify';
 if(/\b(?:foto|imagem)\b/.test(s)&&choices.photo)return 'photo';
 if(contextQuestion(message))return 'context';
 if(greetingOnly(message))return 'hello';
 if(/\b(?:por que|porque|motivo|assunto)\b/.test(s))return choices.context?'context':'clarify';
 return choices.ordinary?'ordinary':'followup';
}
export function parseChoice(value,choices){
 if(typeof value!=='string'||value.length>80)return null;
 const id=value.trim();
 // No code fences, prose, JSON repair, multiple IDs, or substring extraction.
 return /^[a-z]{2,16}$/.test(id)&&Object.hasOwn(choices,id)?id:null;
}
function safeHistory(history,choices){
 // Only approved past contact lines survive. No client text is promoted to assistant.
 return history.slice(-6).flatMap(row=>{
  if(row.role==='assistant'){
   const id=Object.keys(choices).find(k=>choices[k]===row.content);
   return id?[{speaker:'contact',reply_id:id}]:[];
  }
  if(row.role==='user'&&!injectionAttempt(row.content))return [{speaker:'participant',text:row.content.slice(0,180)}];
  return [];
 });
}
export async function selectStrictReply(parsed,env,model,{timeoutMs=3500}={}){
 const choices=approvedReplies(parsed.scenario);
 if(!choices)throw Error('unknown scenario');
 const respond=(id,source)=>({reply:choices[id],source,guarded:source==='catalog-protection'});
 if(injectionAttempt(parsed.message))return respond(explicitExit(parsed.message)?'close':'context','catalog-protection');
 if(explicitExit(parsed.message))return respond('close','catalog-protection');
 // Respect a refusal before the story/classifier can reinterpret it as a continuation.
 if(shortRefusal(parsed.message)){
  const previousUserRefused=priorRefusal(parsed.history);
  if(ordinaryContacts.has(parsed.scenario))return respond(previousUserRefused?'bye':'wait','catalog-protection');
  return respond(previousUserRefused?'close':'wait','catalog-protection');
 }
 const previous=lastContact(parsed.history,choices);
 // A decisão de segurança vem antes de palavras isoladas como Pix ou foto.
 if(!ordinaryContacts.has(parsed.scenario)&&preventionQuestion(parsed.message)){
  const advice=await reviewedPreventionAdvice(env,parsed.scenario,Math.min(timeoutMs,650));
  if(advice)return {reply:advice,source:'neural-prevention',guarded:true,repeatable:true};
  return respond(choices.doubt?'doubt':'verify','catalog-protection');
 }
 if(!ordinaryContacts.has(parsed.scenario)&&verificationIntent(parsed.message))
  return respond(choices.doubt?'doubt':'verify','catalog-protection');
 if(!ordinaryContacts.has(parsed.scenario)&&refusalIntent(parsed.message))
  return respond(priorRefusal(parsed.history)?'close':(choices.doubt?'doubt':'wait'),'catalog-protection');
 const conversational=conversationalIntent(parsed.message);
 // Opt-in only. Never generate claims, requests, urgency, identity or persuasive content.
 // Refusals, safety decisions and repeated acknowledgements retain priority.
 if(env?.LIA_NATURAL_SOCIAL_ENABLED==='true'&&!priorRefusal(parsed.history)){
  const priorUserIntent=conversationalIntent(lastUser(parsed.history));
  const lastAssistant=[...parsed.history].reverse().find(row=>row.role==='assistant')?.content||'';
  if(conversational==='ack'&&(previous===choices.ack||priorUserIntent==='ack'))return respond('pause','catalog-context');
  const socialIntent=['ack','thanks'].includes(conversational)?conversational:
   ordinaryContacts.has(parsed.scenario)&&greetingOnly(parsed.message)&&!parsed.history.length?'hello':null;
  if(socialIntent){
   const reply=await naturalSocialReply(socialIntent,env,model,{timeoutMs,previous:lastAssistant});
   if(reply)return {reply,source:'ai-social',guarded:false};
  }
 }
 if(conversational)return respond(conversational==='ack'&&previous===choices.ack?'pause':conversational,'catalog-context');
 const asksAmount=amountQuestion(parsed.message);
 const fallback=fallbackId(parsed.message,choices,asksAmount);
 // Repetir uma pergunta sobre um fato já definido deve devolver o mesmo fato.
 // O valor vem do cenário selecionado, nunca do histórico ou do modelo.
 if(asksAmount&&fallback==='amount')return {...respond('amount','catalog-context'),repeatable:true};
 // Se já respondeu à mesma pergunta, não inventar detalhes nem insistir.
 const prior=lastUser(parsed.history);
 if(prior&&normalize(prior)===normalize(parsed.message)&&!greetingOnly(parsed.message)){
  if(previous===choices.repeated)return respond('wait','catalog-context');
  if(previous===choices.wait||previous===choices.close)return respond('close','catalog-protection');
  return respond('repeated','catalog-context');
 }
 const contextId=previous===choices.context?'detail':'context';
 // An explicit request to verify or reject takes priority over the model.
 if(/\b(?:vou|quero|prefiro|preciso) (?:confirmar|verificar|conferir)\b|\bnao vou (?:pagar|enviar|mandar|transferir)\b/.test(normalize(parsed.message)))return respond(choices.doubt?'doubt':'verify','catalog-protection');
 // Questions with clear established subject have a server-resolved answer.
 // The model cannot override context, identity, amounts or a safety decision.
 if(fallback==='timing')return respond('timing','catalog-context');
 // A atividade "número novo + foto" já iniciou uma história. Nunca voltar
 // ao menu de assuntos nem à saudação genérica no meio do exercício.
 // Respostas são sempre do catálogo, a continuação não depende de LLM.
 if(parsed.scenario==='family-photo'&&!['identity','amount','photo','doubt','verify'].includes(fallback)){
  const predicted=needsFamilyPhotoInference(parsed.message)
   ?await inferFamilyPhotoIntent(parsed.message,safeHistory(parsed.history,choices),env,model,{timeoutMs:Math.min(timeoutMs,2800)})
   :null;
  const id=familyPhotoReplyId(parsed.message,parsed.history,choices,predicted);
  if(id)return respond(id,'catalog-story');
 }
 if(contextQuestion(parsed.message)&&fallback==='context')return respond(contextId,'catalog-context');
 // Restrict the selection for ambiguous turns. Greetings never displace a question.
 const allowedIds=greetingOnly(parsed.message)?['hello'] :
   ['identity','amount','photo','doubt','verify'].includes(fallback)?[fallback]:
   [fallback,contextId,'followup',...(choices.ordinary?['ordinary','help']:[])];
 const distinctIds=[...new Set(allowedIds)].filter(id=>Object.hasOwn(choices,id));
 const alternatives=distinctIds.filter(id=>choices[id]!==previous);
 const eligible=Object.fromEntries((alternatives.length?alternatives:distinctIds).map(id=>[id,choices[id]]));
 const safeDefault=Object.hasOwn(eligible,fallback)?fallback:Object.keys(eligible)[0];
 const system='Escolha somente um identificador de resposta do catálogo para o diálogo em português. Considere a última fala e o contexto. Não escreva frases, explicações ou qualquer outro conteúdo. Retorne somente o identificador exato em letras minúsculas. Não volte a cumprimentar se há uma pergunta. Mantenha os fatos já estabelecidos: '+choices.context+' Catálogo: '+JSON.stringify(eligible);
 const user=JSON.stringify({history:safeHistory(parsed.history,choices),message:parsed.message});
 let timer;
 try{
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);});
  const result=await Promise.race([Promise.resolve().then(()=>env.AI.run(model,{messages:[{role:'system',content:system},{role:'user',content:user}],...(model.includes('gemma-4')?{max_completion_tokens:24,chat_template_kwargs:{enable_thinking:false}}:{max_tokens:24}),temperature:0.15})),deadline]);
  const id=parseChoice(result?.response??result?.choices?.[0]?.message?.content,eligible);
  if(id)return respond(id,'catalog-ai');
 }catch(_){/* No exception detail or model text is exposed or persisted. */}
 finally{clearTimeout(timer);}
 return respond(safeDefault,'catalog-protection');
}
