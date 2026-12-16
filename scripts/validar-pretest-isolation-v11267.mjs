import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true,...(engine===chromium?{args:['--no-sandbox']}:{})});
 try{
  for(const viewport of [{width:390,height:844},{width:1366,height:768}]){
   const page=await browser.newPage({viewport});
   const completions=[];
   const phone='65900000001';
   await page.route('**/{api,auth}/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    let data={ok:true};
    if(path==='/auth/whatsapp/request-code')data={ok:true,phone:'55'+phone,resend_cooldown_seconds:60};
    if(path==='/api/conta'||path==='/auth/whatsapp/verify-code')data={ok:true,name:'Pessoa Teste',phone,level_token:'a'.repeat(64)};
    if(path==='/api/progresso'&&req.method()==='POST')completions.push(req.postDataJSON());
    if(path==='/api/progresso'&&req.method()==='GET')data.atividades=[];
    if(path==='/api/modo-livre/nivel')data.xp=80;
    await route.fulfill({json:data});
   });
   try{
    await page.goto('http://127.0.0.1:8789/html/',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.EducaFreeView&&window.EducaFreeMode&&window.EducaAndroidSystem);
    const view=()=>page.locator('#phoneScreen').getAttribute('data-current-view');
    const hit=selector=>page.locator(selector).first().evaluate(el=>el.click());
    const check=async name=>assert.equal(await view(),name);
    await check('home');
    for(const app of ['whatsapp','gmail','photos','govbr','settings','messages']){
     await hit('[data-open-app="'+app+'"]');await check('home');
    }
    await page.evaluate(()=>{window.EducaFreeView.openLearningHub();window.EducaFreeMode.start();window.EducaAndroidSystem.showRecents();window.EducaAndroidSystem.showShade();});
    await check('home');
    assert.equal(await page.locator('#androidRecents').isVisible(),false);
    assert.equal(await page.locator('#androidShade').isVisible(),false);
    await hit('[data-open-app="bank"]');await check('bank-home');
    await hit('#gestureHome');await check('bank-home');
    await hit('#bankExtractBtn');await check('bank-home');
    await page.evaluate(()=>{window.dispatchEvent(new CustomEvent('educa:system-home'));window.EducaFreeView.setView('whatsapp');});
    await check('bank-home');
    await page.waitForTimeout(300);await hit('#bankPixBtn');await check('bank-pix');
    await hit('#bankKeysBtn');await check('bank-pix');
    await page.waitForTimeout(300);await hit('#bankSendPixBtn');await check('bank-send');
    await page.waitForTimeout(300);await hit('[data-pix-type="email"]');
    await page.waitForTimeout(300);await hit('#pixDemoKey');
    await page.waitForTimeout(300);await hit('[data-pix-amount="50"]');
    await page.waitForTimeout(300);await hit('#bankContinuePix');await check('bank-review');
    await page.waitForTimeout(300);await hit('[data-bank-answer="correct"]');
    await page.waitForFunction(()=>document.querySelector('#successView').classList.contains('is-active'));
    await page.waitForFunction(()=>!document.querySelector('#startModal').hidden);
    assert.equal(completions.length,0);
    assert.ok(await page.locator('#startModalGuestBtn').isVisible());
    assert.match(await page.locator('#phoneOnlyNotice').innerText(), /Você pode praticar sem informar o número/);
    await page.locator('#quickPhone').fill(phone);
    await page.locator('#quickSaveBtn').click();
    await page.locator('#returnCode').waitFor({state:'visible',timeout:12000});
    await page.locator('#returnCode').fill('012345');
    await page.locator('#returnCodeForm button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#learningView').classList.contains('is-active'));
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('educaRememberedUser')).phone==='65900000001');
    assert.ok(completions.some(e=>e.phone===phone&&e.activity_code==='pix-recipient'&&e.event==='complete'));
    assert.ok(await page.evaluate(()=>JSON.parse(localStorage.getItem('educaCompletedLessonsV44:account:65900000001')).includes('pix:0')));
    await page.waitForFunction(()=>window.EducaWebGamification?.getSnapshot().xp===80);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.EducaWebGamification?.getSnapshot().xp===80);
    const savedAccount=await page.evaluate(()=>localStorage.getItem('educaRememberedUser'));
    assert.equal(await page.locator('#startNowLabel').innerText(),'Continuar meu treino');
    assert.ok(await page.locator('#startGuestBtn').isVisible(),'A conta lembrada deve oferecer Modo Convidado na entrada.');
    await page.locator('#startGuestBtn').click();
    await page.waitForFunction(()=>window.EducaFreeView.isGuestTraining()&&document.querySelector('#learningView').classList.contains('is-active'));
    assert.equal(await page.locator('#learningGreeting').innerText(),'O que você quer aprender hoje?');
    assert.equal(await page.evaluate(()=>window.EducaWebGamification.getSnapshot().xp),0);
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),savedAccount);
    await page.locator('#learningView [data-learning-topic="pix"]').click();
    await check('module-path');
    assert.equal(await page.locator('[data-module-lesson="0"]').evaluate(el=>el.classList.contains('is-complete')),false);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#focusLogoutBtn').click();
    await check('home');
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),savedAccount);
    await page.locator('#startNowBtn').click();
    await page.waitForFunction(()=>document.querySelector('#learningView').classList.contains('is-active')&&document.querySelector('#prototypeBoot').hidden);
    assert.equal(await page.locator('#learningGreeting').innerText(),'Pessoa, o que você quer aprender hoje?');
    await page.locator('#learningView [data-learning-topic="pix"]').click();
    await check('module-path');
    assert.equal(await page.locator('[data-module-lesson="0"]').evaluate(el=>el.classList.contains('is-complete')),true);
    await page.locator('#modulePathBack').click();
    await page.locator('#quickPhone').evaluate((input,value)=>{input.value=value;},phone);
    await page.locator('#learningStartGuestBtn').click();
    assert.equal(await page.evaluate(()=>window.EducaFreeView.isGuestTraining()),true);
    await page.locator('#learningSaveProgressBtn').click();
    assert.equal(await page.locator('#quickPhone').inputValue(),'');
    const beforeCancel=completions.length;
    assert.ok(await page.locator('#startModalGuestBtn').isVisible());
    assert.equal(await page.locator('#startModalGuestBtn').innerText(),'Continuar sem salvar');
    await page.locator('#startModalGuestBtn').click();
    assert.equal(await page.locator('#startModal').isVisible(),false);
    assert.equal(await page.evaluate(()=>window.EducaFreeView.isGuestTraining()),true);
    assert.equal(completions.length,beforeCancel);
    assert.equal(await page.evaluate(()=>localStorage.getItem('educaRememberedUser')),savedAccount);
    console.log('PRETEST_ISOLATION_V11267_OK',engine.name(),viewport.width);
   }finally{await page.close();}
  }
 }finally{await browser.close();}
}
