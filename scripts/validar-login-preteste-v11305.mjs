import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';

const origin=process.env.EDUCA_TEST_ORIGIN||'http://127.0.0.1:8789';
const engines=process.env.EDUCA_CHROMIUM_PATH?[chromium]:[chromium,webkit];
const screens=[[1366,768],[390,844],[360,640]];
const paths=[
 ['home',[]],
 ['bank-home',['#homeView [data-open-app="bank"]']],
 ['bank-pix',['#homeView [data-open-app="bank"]','#bankPixBtn']],
 ['bank-send',['#homeView [data-open-app="bank"]','#bankPixBtn','#bankSendPixBtn']],
 ['bank-review',['#homeView [data-open-app="bank"]','#bankPixBtn','#bankSendPixBtn','[data-pix-type="email"]','#pixDemoKey','[data-pix-amount="50"]','#bankContinuePix']]
];
const phone='65900000001';
for(const engine of engines){
 const browser=await engine.launch({headless:true,...(engine===chromium?{args:['--no-sandbox'],...(process.env.EDUCA_CHROMIUM_PATH?{executablePath:process.env.EDUCA_CHROMIUM_PATH}:{})}:{})});
 try{
  for(const [width,height] of screens){
   // Execute a visita inteira com cliques reais, exatamente como a pessoa usa.
   const mobile=width<=600;
   const page=await browser.newPage({viewport:{width,height},...(mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})});
   const requests=[];
   let variant='existing';
   await page.route('**/{api,auth}/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    let data={ok:true},status=200;
    if(path==='/auth/whatsapp/request-code'){
     const body=req.postDataJSON();requests.push({path,body});
     assert.equal(body.phone,'55'+phone);
     data={ok:true,phone:'55'+phone,resend_cooldown_seconds:60};
    }
    if(path==='/auth/whatsapp/verify-code'){
     const body=req.postDataJSON();requests.push({path,body});
     assert.equal(body.privacy_self_delete,true);
     if(body.code!=='012345'){status=400;data={ok:false,message:'Código incorreto.'};}
     else data={ok:true,name:'Pessoa Teste',phone:variant==='new'?'55'+phone:phone,level_token:'a'.repeat(64),...(variant==='new'?{deletion_code:'d'.repeat(32)}:{})};
    }
    if(path==='/api/progresso'&&req.method()==='POST')requests.push({path,body:req.postDataJSON()});
    if(path==='/api/progresso'&&req.method()==='GET')data.atividades=[];
    if(path==='/api/modo-livre/nivel')data.xp=0;
    await route.fulfill({status,json:data});
   });
   const load=async()=>{
    await page.goto(origin+'/html/?platform=web',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.EducaFreeView&&document.querySelector('#phoneScreen').dataset.currentView==='home');
    await page.waitForTimeout(350);
   };
   const view=()=>page.locator('#phoneScreen').getAttribute('data-current-view');
   const click=async s=>{await page.locator(s).first().click();await page.waitForTimeout(250);};
   const go=async name=>{
    const actions=paths.find(([v])=>v===name)[1];
    for(const sel of actions)await click(sel);
    assert.equal(await view(),name);
   };
   const open=async selector=>{
    await click(selector);
    assert.ok(await page.locator('#startModal').isVisible(),'entrada não abriu em '+await view());
    assert.ok(await page.locator('#quickPhone').isVisible());
    assert.ok(await page.locator('#startModalGuestBtn').isVisible());
   };
   const close=async()=>{
    await click('#closeStartModal');
    assert.equal(await page.locator('#startModal').isVisible(),false);
   };
   try{
    await load();
    // Uma pessoa pode começar a digitar imediatamente após abrir o diálogo.
    await page.locator('#startNowBtn').click();
    await page.locator('#quickPhone').fill('65');
    await page.waitForTimeout(200);
    assert.ok(await page.locator('#quickPhone').evaluate(e=>document.activeElement===e),'a entrada perdeu o foco ao digitar');
    await close();
    for(const [name,actions] of paths){
     // Avançar apenas o trecho novo do pré-teste, preservando os dados da etapa.
     const prev=paths.findIndex(([v])=>v===name)-1;
     for(const selector of actions.slice(prev<0?0:paths[prev][1].length))await click(selector);
     assert.equal(await view(),name);
     await open('#startNowBtn');
     await close();
     assert.equal(await view(),name,'fechar login alterou a atividade');
     assert.equal(await page.evaluate(()=>window.EducaFreeView.canFreeMode()),false,'fechar login liberou apps indevidamente');
     console.log('LOGIN_DISPONIVEL',engine.name(),width,height,name);
    }
    // Login de conta já existente, inclusive erro de código e mudança de telefone.
    await open('#startNowBtn');
    await page.locator('#quickPhone').fill('65');
    await click('#quickSaveBtn');
    assert.match(await page.locator('#quickStartMessage').innerText(),/válido/);
    await page.locator('#quickPhone').fill(phone);
    await click('#quickSaveBtn');
    await page.locator('#returnCode').waitFor({state:'visible'});
    assert.equal(await page.locator('#resendCodeBtn').isDisabled(),true);
    assert.equal(await page.locator('#demoCodeBox').count(),0);
    await click('#changePhoneBtn');
    assert.ok(await page.locator('#startModal').isVisible());
    assert.equal((await page.locator('#quickPhone').inputValue()).replace(/\D/g,''),phone);
    await click('#quickSaveBtn');
    await page.locator('#returnCode').waitFor({state:'visible'});
    await click('#closeReturnModal');
    assert.equal(await view(),'bank-review');
    await open('#startNowBtn');
    await page.locator('#quickPhone').fill(phone);await click('#quickSaveBtn');
    assert.equal(requests.filter(r=>r.path==='/auth/whatsapp/request-code').length,1,'reabrir a entrada durante a espera não pode reenviar o código');
    await page.locator('#returnCode').fill('111111');await click('#returnCodeForm button[type="submit"]');
    assert.match(await page.locator('#returnCodeMessage').innerText(),/incorreto/);
    await page.locator('#returnCode').fill('012345');await click('#returnCodeForm button[type="submit"]');
    await page.waitForFunction(()=>document.querySelector('#phoneScreen').dataset.currentView==='learning');
    assert.equal(await page.evaluate(()=>window.EducaFreeView.isGuestTraining()),false);
    assert.equal(requests.filter(r=>r.path==='/api/progresso').length,0,'pré-teste incompleto não deve ser contado como concluído');
    // Conta nova durante o Pix, depois convidado por modal e por botão direto.
    await page.evaluate(()=>localStorage.clear());variant='new';
    await load();await go('bank-pix');await open('#startNowBtn');
    await page.locator('#quickPhone').fill(phone);await click('#quickSaveBtn');
    await page.locator('#returnCode').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),null);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#returnCode').fill('012345');await click('#returnCodeForm button[type="submit"]');
    assert.equal(await page.evaluate(p=>localStorage.getItem('educaDeletionKey:'+p),phone),'d'.repeat(32));
    await page.waitForFunction(()=>document.querySelector('#phoneScreen').dataset.currentView==='learning');
    assert.equal(requests.filter(r=>r.path==='/api/progresso').length,0);
    await page.evaluate(()=>localStorage.clear());
    await load();await go('bank-send');await open('#startNowBtn');
    await click('#startModalGuestBtn');
    await page.waitForFunction(()=>window.EducaFreeView.isGuestTraining()&&document.querySelector('#phoneScreen').dataset.currentView==='learning');
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),null);
    await page.evaluate(()=>localStorage.clear());
    await load();await go('bank-home');await click('#startGuestBtn');
    await page.waitForFunction(()=>window.EducaFreeView.isGuestTraining()&&document.querySelector('#phoneScreen').dataset.currentView==='learning');
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),null);
    console.log('LOGIN_PRETEST_FLUXOS_OK',engine.name(),width,height);
    // Tela final continua oferecendo entrada; fechar preserva a conclusão.
    await page.evaluate(()=>localStorage.clear());
    await load();await go('bank-review');await click('[data-bank-answer="correct"]');
    await page.locator('#startModal').waitFor({state:'visible'});
    await close();assert.equal(await view(),'success');
    await open('#startNowBtn');await close();assert.equal(await view(),'success');
    console.log('LOGIN_CONCLUSAO_OK',engine.name(),width,height);
    if(mobile){
     // Botão perto da moldura para não exigir voltar ao topo da página.
     await load();await go('bank-pix');await open('#pretestQuickLoginBtn');await close();
     assert.equal(await view(),'bank-pix');
     await click('#fullscreenBtn');
     await page.waitForFunction(()=>document.documentElement.classList.contains('educa-fullscreen-active'));
     assert.ok(await page.locator('#pretestFullscreenLoginBtn').isVisible(),'entrada ausente em tela cheia');
     await open('#pretestFullscreenLoginBtn');await close();
     assert.equal(await view(),'bank-pix');
     await click('#exitFullscreen');
     await page.waitForFunction(()=>!document.documentElement.classList.contains('educa-fullscreen-active'));
     assert.equal(await view(),'bank-pix');
     console.log('LOGIN_FULLSCREEN_OK',engine.name(),width,height);
    }
   }finally{await page.close();}
  }
  // Canais instalados legados ocultam a landing; a ação fica em faixa externa.
  for(const platform of ['android','ios']){
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
   await page.route('**/api/**',r=>r.fulfill({json:{ok:true}}));
   try{
    await page.goto(origin+'/html/?app=1&platform='+platform,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.EducaFreeView&&document.querySelector('#phoneScreen').dataset.currentView==='home');
    await page.waitForTimeout(350);
    const login=page.locator('#pretestFullscreenLoginBtn');
    assert.ok(await login.isVisible());
    assert.ok(await page.evaluate(()=>document.querySelector('#pretestFullscreenLoginBtn').getBoundingClientRect().bottom<=document.querySelector('#phoneHardware').getBoundingClientRect().top),'controle sobrepõe o simulador instalado');
    await page.locator('#homeView [data-open-app="bank"]').click();await page.waitForTimeout(300);
    await login.click();await page.locator('#startModal').waitFor({state:'visible'});
    await page.locator('#closeStartModal').click();
    assert.equal(await page.locator('#phoneScreen').getAttribute('data-current-view'),'bank-home');
    await page.locator('#bankPixBtn').click();await page.waitForTimeout(300);
    await login.click();await page.locator('#startModal').waitFor({state:'visible'});
    await page.locator('#startModalGuestBtn').click();
    await page.waitForFunction(()=>window.EducaFreeView.isGuestTraining()&&document.querySelector('#phoneScreen').dataset.currentView==='learning');
    assert.equal(await login.isVisible(),false);
    console.log('LOGIN_APP_CANAL_OK',engine.name(),platform);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
