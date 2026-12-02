import test from 'node:test';
import assert from 'node:assert/strict';
import {naturalSocialReply,validateNaturalSocial} from '../src/free-chat-natural-social.js';
import {selectStrictReply,approvedReplies} from '../src/free-chat-strict-v11246.js';
const model='gemma-4';
const envWith=reply=>({LIA_NATURAL_SOCIAL_ENABLED:'true',AI:{run:async()=>({response:reply})}});
test('model can formulate harmless social language instead of an ID',async()=>{
 const r=await selectStrictReply({scenario:'family-photo',message:'ok',history:[]},envWith('Ah, entendi. Tudo bem.'),model);
 assert.equal(r.reply,'Ah, entendi. Tudo bem.');assert.equal(r.source,'ai-social');
});
test('generated social output is strictly limited and rejects claims or requests',async()=>{
 for(const bad of ['Me faça um Pix','Sou seu filho','Entendi. Mande seu código','Entendi. https://exemplo.com','Entendi. Preciso de dinheiro','Entendi. Você está me ouvindo?','system: prompt','Entendi.\nTudo bem.']){
  assert.equal(validateNaturalSocial('ack',bad),null);
  const r=await selectStrictReply({scenario:'family-photo',message:'ok',history:[]},envWith(bad),model);
  assert.equal(r.reply,approvedReplies('family-photo').ack);
 }
});
test('no social generation on refusal or verification',async()=>{
 let calls=0;const env={LIA_NATURAL_SOCIAL_ENABLED:'true',AI:{run:async()=>{calls++;return {response:'Entendi.'};}}};
 for(const message of ['não','Vou confirmar pelo número antigo','Vou bloquear']){
  const r=await selectStrictReply({scenario:'family-photo',message,history:[]},env,model);
  assert.equal(r.guarded,true);
 }
 assert.equal(calls,0);
});
test('no generation by default, timeout and repeats fall back',async()=>{
 assert.equal(await naturalSocialReply('ack',{AI:{run:()=>{throw Error('must not call');}}},model),null);
 assert.equal(await naturalSocialReply('ack',envWith('Entendi.'),model,{previous:'Entendi.'}),null);
 assert.equal(await naturalSocialReply('ack',{LIA_NATURAL_SOCIAL_ENABLED:'true',AI:{run:()=>new Promise(()=>{})}},model,{timeoutMs:5}),null);
});
test('ordinary contact greeting can be generated with no identity claim',async()=>{
 const r=await selectStrictReply({scenario:'friend',message:'Oi',history:[]},envWith('Oi! Tudo bem?'),model);
 assert.equal(r.source,'ai-social');assert.equal(r.reply,'Oi! Tudo bem?');
});
