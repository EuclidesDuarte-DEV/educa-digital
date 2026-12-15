import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';

const viewports = [[1920,900],[1366,768],[1096,570],[768,1024],[390,844],[360,640]];
const engines = process.env.EDUCA_CHROMIUM_PATH ? [chromium] : [chromium, webkit];
for (const engine of engines) {
 const browser = await engine.launch({headless:true,...(engine===chromium?{args:['--no-sandbox'],...(process.env.EDUCA_CHROMIUM_PATH?{executablePath:process.env.EDUCA_CHROMIUM_PATH}:{})}:{})});
 try {
  for (const [width,height] of viewports) {
   const mobile=width<=600;
   const page=await browser.newPage({viewport:{width,height},...(mobile?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})});
   try {
    await page.route('**/api/**',r=>r.fulfill({json:{ok:true}}));
    await page.goto((process.env.EDUCA_TEST_ORIGIN||'http://127.0.0.1:8789')+'/html/?platform=web',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.EducaFreeView&&document.querySelector('#phoneScreen').dataset.currentView==='home');
    const measure=()=>page.evaluate(()=>{
     const rect=id=>{const r=document.querySelector(id).getBoundingClientRect();return {width:r.width,height:r.height};};
     return {phone:rect('#phoneHardware'),screen:rect('#phoneScreen')};
    });
    await page.waitForTimeout(400);
    const initial=await measure();
    const step=async(selector,view)=>{
     await page.locator(selector).first().click();
     if(view)await page.waitForFunction(v=>document.querySelector('#phoneScreen').dataset.currentView===v,view);
     await page.waitForTimeout(350);
     const after=await measure();
     console.log('PRETEST_PHONE_MEASURE',JSON.stringify({engine:engine.name(),width,height,view: view||selector,initial,after}));
     for(const part of ['phone','screen'])for(const dimension of ['width','height'])
      assert.ok(Math.abs(after[part][dimension]-initial[part][dimension])<=2,'Moldura mudou: '+JSON.stringify({engine:engine.name(),width,height,view,initial,after}));
    };
    await step('#homeView [data-open-app="bank"]','bank-home');
    await step('#bankPixBtn','bank-pix');
    await step('#bankSendPixBtn','bank-send');
    await step('[data-pix-type="email"]');
    await step('#pixDemoKey');
    await step('[data-pix-amount="50"]');
    await step('#bankContinuePix','bank-review');
    await step('[data-bank-answer="correct"]','success');
   } finally { await page.close(); }
  }
 } finally { await browser.close(); }
}
