(() => {
  const el=id=>document.getElementById(id);
  const form=el('privacyRequest'), action=el('action'), phone=el('phone'), code=el('deletionCode');
  const status=el('status'), request=el('requestDelete'), submit=el('send');
  let ownerPhone='';
  const option=el('selfDeleteOption'), info=el('accountDeletionInfo');
  const digits=()=>phone.value.replace(/\D/g,'');
  function lockDeletion(){
    ownerPhone='';option.disabled=true;option.hidden=true;info.hidden=true;
    if(action.value==='self-delete')action.value='access';
    refresh();
  }
  async function checkSession(){
    try {
      const response=await fetch('/auth/whatsapp/session',{cache:'no-store',credentials:'same-origin'});
      const data=await response.json();
      if(!response.ok||!data.ok||!/^\d{10,11}$/.test(data.phone||'')){lockDeletion();return false;}
      ownerPhone=data.phone;option.disabled=false;option.hidden=false;info.hidden=false;
      if(!phone.value||action.value==='self-delete')phone.value=ownerPhone;
      refresh();return true;
    }catch{lockDeletion();return false;}
  }
  function current(){
    try{return JSON.parse(localStorage.getItem('educaRememberedUser')||'null');}catch{return null;}
  }
  function refresh(){
    const direct=action.value==='self-delete' && !!ownerPhone;
    if(action.value==='self-delete'&&!ownerPhone)action.value='access';
    if(direct)phone.value=ownerPhone;
    phone.readOnly=direct;
    el('selfDeleteFields').hidden=!direct;
    code.disabled=!direct;code.required=direct;code.value='';
    submit.textContent=direct?'Excluir minha conta':'Enviar solicitação';
    status.textContent='';
  }
  async function post(path,body){
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const data=await response.json();
    if(response.status===401||response.status===403){lockDeletion();}
    status.textContent=data.message||'Não foi possível concluir.';
    return {...data,ok:response.ok&&data.ok};
  }
  function clearAccount(number){
    try {
      for(const key of Object.keys(localStorage)){
        if(key.startsWith('educa') && key.split(':').includes(number))localStorage.removeItem(key);
      }
      if(current()?.phone===number){
        localStorage.removeItem('educa-accessibility-v1');
        localStorage.removeItem('educaRememberedUser');
      }
    }catch{status.textContent+=' Limpe os dados locais deste site no navegador.';}
  }
  phone.value=current()?.phone||'';
  phone.addEventListener('input',refresh);
  action.addEventListener('change',refresh);
  refresh();
  void checkSession();
  window.addEventListener('pageshow',event=>{if(event.persisted)void checkSession();});
  request.addEventListener('click',async()=>{
    if(!ownerPhone||action.value!=='self-delete'||digits()!==ownerPhone){lockDeletion();status.textContent='Entre na sua conta para excluir.';return;}
    request.disabled=true;status.textContent='Solicitando código…';
    try{
      const data=await post('/auth/whatsapp/request-code',{phone:digits(),purpose:'delete'});
      let remaining=data.resend_cooldown_seconds||data.retry_after_seconds;
      if(!remaining){request.disabled=false;return;}
      if(data.ok)code.focus();
      const tick=()=>{
        if(remaining<=0){request.disabled=false;request.textContent='Reenviar código';return;}
        request.textContent='Reenviar em '+remaining--+' s';setTimeout(tick,1000);
      };
      tick();
    }catch{request.disabled=false;status.textContent='Verifique sua conexão e tente novamente.';}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const number=digits(), direct=action.value==='self-delete';
    if(!/^\d{10,11}$/.test(number)){status.textContent='Digite seu celular com DDD.';return;}
    let body={phone:number,action:action.value};
    if(direct){
      if(!ownerPhone||number!==ownerPhone){lockDeletion();status.textContent='Entre na sua conta para excluir.';return;}
      if(!window.confirm('Deseja excluir sua conta? Você perderá seu progresso e suas informações salvas.'))return;
      if(!window.confirm('Você tem certeza disso? Esta ação é definitiva e não poderá ser desfeita.'))return;
      body={phone:number,code:code.value,confirm:true,confirm_again:true};
    }else if(action.value==='delete'&&!window.confirm('Enviar uma solicitação de atendimento de privacidade?'))return;
    submit.disabled=true;status.textContent='Aguarde…';
    try{
      const data=await post(direct?'/api/privacidade/excluir':'/api/privacidade/solicitacoes',body);
      if(data.ok){
        if(direct){clearAccount(number);const message=status.textContent;lockDeletion();status.textContent=message;}
        phone.value='';code.value='';
      }
    }catch{status.textContent='Não foi possível concluir. Tente novamente.';}
    finally{submit.disabled=false;}
  });
})();
