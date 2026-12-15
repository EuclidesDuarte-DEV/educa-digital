(() => {
 const form=document.getElementById('privacyRequest'),button=document.getElementById('send'),status=document.getElementById('status');
 form.addEventListener('submit',async event=>{
 event.preventDefault();const phone=document.getElementById('phone').value.replace(/\D/g,''),action=document.getElementById('action').value;
 if(!/^\d{10,11}$/.test(phone)){status.textContent='Digite um telefone válido com DDD.';return;}
 if(action==='delete'&&!window.confirm('Solicitar a exclusão definitiva da sua conta? O pedido será analisado antes de apagar os dados.'))return;
 button.disabled=true;status.textContent='Registrando solicitação…';
 try{const res=await fetch('/api/privacidade/solicitacoes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone,action})});const data=await res.json();status.textContent=data.message||'Não foi possível registrar a solicitação.';if(res.ok&&data.ok)form.reset();}
 catch{status.textContent='Não foi possível enviar. Tente novamente.';}finally{button.disabled=false;}
 });
})();