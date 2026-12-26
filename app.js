const toast=document.getElementById('toast');
function showToast(message){
  if(!toast)return;
  toast.textContent=message;
  toast.classList.add('show');
  window.setTimeout(()=>toast.classList.remove('show'),2800);
}

const categoryInputs=[...document.querySelectorAll('[data-category]')];
const STORAGE_KEY='vvz-notification-categories';
function readPreferences(){
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'null');
    if(saved&&typeof saved==='object') categoryInputs.forEach(input=>{
      if(typeof saved[input.dataset.category]==='boolean') input.checked=saved[input.dataset.category];
    });
  }catch(error){console.warn('Voorkeuren konden niet worden gelezen.',error);}
}
function savePreferences(){
  const prefs={};
  categoryInputs.forEach(input=>prefs[input.dataset.category]=input.checked);
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(prefs));}catch(error){}
}
readPreferences();
categoryInputs.forEach(input=>input.addEventListener('change',savePreferences));

const statusEl=document.getElementById('notificationStatus');
function setStatus(message){if(statusEl)statusEl.textContent=message;}

document.getElementById('enableNotifications')?.addEventListener('click',async()=>{
  savePreferences();
  if(!('Notification' in window)){
    setStatus('Deze browser ondersteunt geen webmeldingen. Probeer de app te installeren op het beginscherm en gebruik een geschikte browser.');
    return;
  }
  if(!('serviceWorker' in navigator)){
    setStatus('Deze browser ondersteunt geen service workers en kan daarom geen webpush ontvangen.');
    return;
  }
  if(Notification.permission==='denied'){
    setStatus('Meldingen zijn eerder geblokkeerd. Wijzig de meldingsrechten in de instellingen van je browser of telefoon.');
    return;
  }
  try{
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted'){
      setStatus('Geen toestemming gekregen. Je kunt dit later wijzigen via de instellingen van je telefoon.');
      return;
    }
    setStatus('Toestemming is gegeven op dit toestel. De pushdienst moet nog worden gekoppeld voordat VVZ Support automatisch meldingen kan versturen.');
    showToast('Toestemming voor meldingen is gegeven.');
  }catch(error){
    setStatus('Het aanvragen van toestemming is niet gelukt. Open VVZ Support via HTTPS en probeer opnieuw.');
  }
});

document.getElementById('testNotification')?.addEventListener('click',async()=>{
  if(!('Notification' in window)||Notification.permission!=='granted'){
    showToast('Schakel eerst meldingen in op dit toestel.');
    return;
  }
  try{
    const registration=await navigator.serviceWorker.ready;
    await registration.showNotification('VVZ Support', {
      body:'Dit is een testmelding op dit toestel. De echte pushdienst moet nog worden gekoppeld.',
      icon:'./icon-192.png',
      badge:'./icon-192.png',
      tag:'vvz-test-notification'
    });
  }catch(error){
    showToast('De testmelding kon niet worden getoond in deze browser.');
  }
});

document.getElementById('notifyBtn')?.addEventListener('click',()=>{
  document.getElementById('meldingen')?.scrollIntoView({behavior:'smooth'});
});

if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('Service worker registratie mislukt:',error));
  });
}
