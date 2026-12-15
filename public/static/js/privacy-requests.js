(() => {
 const form=document.getElementById('privacyRequest'),button=document.getElementById('send'),status=document.getElementById('status'),phoneInput=document.getElementById('phone'),actionInput=document.getElementById('action'),code=document.getElementById('deletionCode'),fields=document.getElementById('selfDeleteFields');
 const phoneDigits=()=>phoneInput.value.replace(/\D/g,'');
 function refresh(){const direct=actionInput.value==='self-delete';fields.hidden=!direct;code.required=direct;button.textContent=direct?'Excluir minha conta':'Enviar solicitação';code.value='';if(direct){try{code.value=localStorage.getItem('educaDeletionKey:'+phoneDigits())||'';}catch(_){}}}
 try{const user=JSON.parse(localStorage.getItem('educaRememberedUser')||'null');if(user?.phone)phoneInput.value=user.phone;}catch(_){}
 actionInput.addEventListener('change',refresh);phoneInput.addEventListener('change',refresh);refresh();
 form.addEventListener('submit',async event=>{
 event.preventDefault();const phone=phoneDigits(),action=actionInput.value,direct=action==='self-delete';
 if(!/^\d{10,11}$/.test(phone)){status.textContent='Digite um telefone válido com DDD.';return;}
 let body={phone,action},url='/api/privacidade/solicitacoes';
 if(direct){
 const key=code.value.trim().toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(key)){status.textContent='Informe seu código privado de exclusão.';return;}
 if(!window.confirm('Excluir sua conta? Você perderá seu progresso, pontuação e preferências salvas.'))return;
 if(!window.confirm('Você tem certeza disso? A exclusão é definitiva e não poderá ser desfeita.'))return;
 body={phone,deletion_code:key,confirm:true,confirm_again:true};url='/api/privacidade/excluir';
 }else if(action==='delete'&&!window.confirm('Solicitar ajuda para excluir sua conta?'))return;
 button.disabled=true;status.textContent=direct?'Excluindo sua conta…':'Registrando solicitação…';
 try{const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await res.json();status.textContent=data.message||'Não foi possível concluir.';if(res.ok&&data.ok){if(direct){try{localStorage.removeItem('educaDeletionKey:'+phone);const user=JSON.parse(localStorage.getItem('educaRememberedUser')||'null');if(String(user?.phone||'').replace(/\D/g,'')===phone){localStorage.removeItem('educaRememberedUser');}}catch(_){}status.textContent+=' Se desejar, limpe as preferências locais deste site no navegador.';}form.reset();refresh();}}
 catch{status.textContent='Não foi possível concluir. Tente novamente.';}finally{button.disabled=false;}
 });
})();