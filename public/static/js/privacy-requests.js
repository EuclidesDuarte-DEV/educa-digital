(() => {
 const el=id=>document.getElementById(id), form=el('privacyRequest'), button=el('send'), status=el('status'), phone=el('phone'), action=el('action'), code=el('deletionCode'), fields=el('selfDeleteFields'), opt=el('selfDeleteOption'), info=el('deletionInfo');
 let owner='',token='';
 const digits=()=>phone.value.replace(/\D/g,'');
 function remembered(){try{return JSON.parse(localStorage.getItem('educaRememberedUser')||'null');}catch{return null;}}
 function refresh(){
  const direct=action.value==='self-delete'&&!!owner;
  if(!direct&&action.value==='self-delete')action.value='access';
  phone.readOnly=direct;fields.hidden=!direct;code.disabled=!direct;code.required=direct;code.value='';
  button.textContent=direct?'Excluir minha conta':'Enviar solicitação';
  if(direct){phone.value=owner;try{code.value=localStorage.getItem('educaDeletionKey:'+owner)||'';}catch{}}
 }
 function lock(){owner='';token='';opt.hidden=true;opt.disabled=true;info.hidden=true;refresh();}
 async function check(){
  lock();const user=remembered(),candidate=user?.levelToken;
  if(!/^[a-f0-9]{64}$/.test(candidate||''))return;
  try{const res=await fetch('/api/privacidade/sessao',{headers:{Authorization:'Bearer '+candidate},cache:'no-store'});const data=await res.json();
   if(!res.ok||!data.ok||!/^\d{10,11}$/.test(data.phone)||remembered()?.levelToken!==candidate)return;
   owner=data.phone;token=candidate;phone.value=owner;opt.hidden=false;opt.disabled=false;info.hidden=false;refresh();
  }catch{}
 }
 action.addEventListener('change',refresh);refresh();void check();
 window.addEventListener('storage',e=>{if(e.key==='educaRememberedUser'||e.key===null)void check();});
 window.addEventListener('pageshow',e=>{if(e.persisted)void check();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();const number=digits(),direct=action.value==='self-delete';
  if(!/^\d{10,11}$/.test(number)){status.textContent='Digite um telefone válido com DDD.';return;}
  let body={phone:number,action:action.value},url='/api/privacidade/solicitacoes',headers={'Content-Type':'application/json'};
  if(direct){
   if(!owner||number!==owner||remembered()?.levelToken!==token){lock();status.textContent='Entre na sua conta.';return;}
   const key=code.value.trim().toLowerCase();if(!/^[a-f0-9]{32}$/.test(key)){status.textContent='Informe seu código privado ou solicite atendimento.';return;}
   if(!confirm('Excluir sua conta? Você perderá seu progresso, pontuação e preferências.'))return;
   if(!confirm('Você tem certeza? Esta ação é definitiva e não poderá ser desfeita.'))return;
   body={phone:number,deletion_code:key,confirm:true,confirm_again:true};url='/api/privacidade/excluir';headers.Authorization='Bearer '+token;
  }
  button.disabled=true;status.textContent='Aguarde…';
  try{const res=await fetch(url,{method:'POST',headers,body:JSON.stringify(body)}),data=await res.json();
   if(res.status===401)lock();
   if(res.ok&&data.ok){if(direct){try{localStorage.removeItem('educaDeletionKey:'+number);if(remembered()?.levelToken===token)localStorage.removeItem('educaRememberedUser');}catch{}lock();}form.reset();refresh();}
   status.textContent=data.message||'Não foi possível concluir.';
  }catch{status.textContent='Não foi possível concluir. Tente novamente.';}finally{button.disabled=false;}
 });
})();
