/* V111.53: e2e sem telefonia, SMS ou banco reais. */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';

const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const viewports=[{width:320,height:700},{width:390,height:844},{width:768,height:1000}];
await mkdir('artifacts/modo-livre-v11153',{recursive:true});
try{
 await Promise.all(viewports.map(async viewport=>{
  const page=await browser.newPage({viewport});
  const requests=[];
  await page.route(/\/api\/modo-livre\/conversar(?:-web)?(?:\?.*)?$/,async route=>{
   const data=route.request().postDataJSON();
   requests.push({...data,__route:route.request().url()});
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,mode:'ia',reply:'É apenas uma mensagem de treinamento. Verifique sempre pelo aplicativo oficial.'})});
  });
  try{
   await page.goto('http://127.0.0.1:8789/html/',{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>window.EducaFreeMode&&window.EducaVideoCall&&window.EducaFreeView,null,{timeout:20000});
   const view=async name=>page.waitForFunction(expected=>document.querySelector('#phoneScreen').dataset.currentView===expected,name,{timeout:12000});
   const startStory=async (channel,step)=>{
     await view('free-intro');
     assert.equal(await page.locator('#freeIntroChannel').innerText(),channel);
     const progress=await page.locator('#freeIntroProgress').innerText();
     assert.ok(step ? progress.startsWith('Atividade '+step+' de 7') : progress==='Desafio extra',progress);
     await page.locator('#freeIntroStart').click({timeout:15000});
   };
   const nextStory=async(channel,step)=>{
     await view('free-summary');
     await page.locator('#freeSummaryNext').click();
     await startStory(channel,step);
   };
   await page.locator('#startGuestBtn').click();
   await view('learning');
   await page.locator('#freeModeEntry').click();
   await startStory('WhatsApp',1);
   await page.locator('#freeEventOpen').waitFor({state:'visible',timeout:15000});
   const initial=await page.evaluate(()=>({active:window.EducaFreeMode?.isActive?.(),view:document.querySelector('#phoneScreen')?.dataset.currentView,
     guideHidden:document.querySelector('#guideOverlay')?.hidden,
     noticeHidden:document.querySelector('#freeEventNotice')?.hidden,notification:document.querySelector('#freeEventTitle')?.textContent}));
   assert.equal(initial.active,true,'Modo Livre deve estar ativo: '+JSON.stringify(initial));
   assert.equal(initial.noticeHidden,false,'WhatsApp inicial deve aparecer: '+JSON.stringify(initial));
   // V111.75: diagnostico de event delegation e bloqueios do tutorial, sem
   // simular respostas nem bypass do clique do usuario.
   const clickable=await page.evaluate(()=>{
     window.__eduClickTrace=[];
     document.addEventListener('click',e=>window.__eduClickTrace.push({phase:'document capture',target:e.target?.id,defaultPrevented:e.defaultPrevented}),true);
     document.getElementById('freeEventOpen').addEventListener('click',e=>window.__eduClickTrace.push({phase:'button',target:e.target?.id}),true);
     const btn=document.getElementById('freeEventOpen'),r=btn.getBoundingClientRect();
     const at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
     return {atCenter:at?.id,htmlClass:document.documentElement.className,bodyClass:document.body.className,
       guideHidden:document.getElementById('guideOverlay')?.hidden,
       phoneView:document.getElementById('phoneScreen')?.dataset.currentView,
       rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
   });
   await page.locator('#freeEventOpen').click();
   const after=await page.evaluate(()=>({active:window.EducaFreeMode?.isActive?.(),view:document.querySelector('#phoneScreen')?.dataset.currentView,
     noticeHidden:document.querySelector('#freeEventNotice')?.hidden,notification:document.querySelector('#freeEventTitle')?.textContent,
     clickTrace:window.__eduClickTrace,
     guideHidden:document.querySelector('#guideOverlay')?.hidden,
     bodyClass:document.body.className}));
   if(after.view!=='chat')console.error('Diagnostico clique WhatsApp:',JSON.stringify({clickable,initial,after}));
   assert.equal(after.view,'chat','WhatsApp inicial: '+JSON.stringify({initial,after}));
   assert.equal(await page.locator('#freeFamilyBlock').isVisible(),false);
   await page.locator('#chatView .chat-header-actions button[aria-label="Menu"]').click();
   await page.locator('#freeContactMoreMenu [data-fc="block"]').click();
   await nextStory('Videochamada',2);
   await view('free-video');
   await page.locator('#freeVideoHangup').click();
   for(const step of [3,4,5]){
     await nextStory('WhatsApp',step);
     await page.locator('#freeEventOpen').click();
     await view('chat');
     await page.evaluate(()=>window.EducaFreeMode.reportContact());
   }
   await nextStory('Ligação telefônica',6);
   await view('free-call');
   await page.locator('#freeCallHangup').click();
   await nextStory('Mensagens (SMS)',7);
   await page.locator('#freeEventOpen').click();
   await view('free-sms');
   assert.match(await page.locator('#freeSmsSender').innerText(),/Prêmio inesperado/);
   await page.locator('#freeSmsBlock').click();
   // A entrega pendente inicia os desafios extras após a escolha do participante.
   await nextStory('Mensagens (SMS)');
   await page.locator('#freeEventNotice').waitFor({state:'visible',timeout:5000});
   assert.match(await page.locator('#freeEventTitle').innerText(),/SMS/);
   await page.locator('#freeEventOpen').click();
   assert.equal(await page.locator('#phoneScreen').getAttribute('data-current-view'),'free-sms');
   assert.match(await page.locator('#freeSmsSender').innerText(),/Entrega pendente/);
   assert.match(await page.locator('#freeSmsMessages').innerText(),/SMS SIMULADO/);
   const dims=await page.evaluate(()=>{
     const phone=document.querySelector('#phoneScreen').getBoundingClientRect();
     const main=document.querySelector('#freeSmsView').getBoundingClientRect();
     const form=document.querySelector('#freeSmsForm').getBoundingClientRect();
     const verify=document.querySelector('#freeSmsVerify').getBoundingClientRect();
     return {phone:{left:phone.left,right:phone.right,top:phone.top,bottom:phone.bottom},main:{left:main.left,right:main.right,top:main.top,bottom:main.bottom},form:{left:form.left,right:form.right,top:form.top,bottom:form.bottom},verify:{top:verify.top,bottom:verify.bottom,height:verify.height}};
   });
   assert.ok(dims.main.left>=dims.phone.left-2&&dims.main.right<=dims.phone.right+2,viewport.width+': SMS extrapolou celular');
   assert.ok(dims.form.bottom<=dims.main.bottom+2&&dims.form.top>=dims.main.top,viewport.width+': resposta fora da tela');
   assert.ok(dims.verify.height>=44,viewport.width+': área de toque pequena');
   await page.locator('#freeSmsInput').fill('Como eu verifico?');
   await page.locator('#freeSmsSend').click();
   await page.waitForFunction(()=>document.querySelectorAll('#freeSmsMessages .v11153-sms-bubble').length===3,{timeout:7000});
   assert.equal(requests.length,1);
   assert.equal(requests[0].scenario,'sms-delivery');
   assert.match(requests[0].__route,/\/api\/modo-livre\/conversar-web$/, 'SMS Web deve consultar Neural');
   await page.screenshot({path:'artifacts/modo-livre-v11153/sms-'+viewport.width+'.png'});
   await page.locator('#freeSmsBlock').click();
   assert.equal(await page.locator('#phoneScreen').getAttribute('data-current-view'),'free-summary');
   await nextStory('WhatsApp');
   await page.locator('#freeEventNotice').waitFor({state:'visible',timeout:5000});
   await page.locator('#freeEventOpen').click();
   assert.equal(await page.locator('#phoneScreen').getAttribute('data-current-view'),'chat');
   assert.match(await page.locator('#scenarioTitle').innerText(),/Prima/);
   console.log('V111.53 OK '+viewport.width+'px: WhatsApp -> vídeo -> voz -> SMS com IA -> novo WhatsApp');
  }finally{await page.close();}
 }));
}finally{await browser.close();}
