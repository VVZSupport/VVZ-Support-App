const CACHE='vvz-support-v4';
const FILES=['./','./index.html','./style.css','./app.js','./manifest.webmanifest'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET')return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});

/*
  Push-ontvangst is voorbereid. Om echte pushmeldingen te ontvangen,
  moet nog een pushprovider (bijv. Firebase) worden ingesteld en moeten
  gebruikers een pushsubscription krijgen. Een service worker alleen
  kan geen meldingen uit zichzelf versturen.
*/
self.addEventListener('push',event=>{
  let payload={title:'VVZ Support',body:'Er is nieuws van VVZ Support.',url:'./',category:''};
  try{
    if(event.data)payload={...payload,...event.data.json()};
  }catch(error){
    if(event.data)payload.body=event.data.text();
  }
  event.waitUntil((async()=>{
    const clientsList=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const prefs=await Promise.all(clientsList.map(client=>client.url));
    const category=payload.category;
    if(category){
      // De selectie wordt op dit moment lokaal op het toestel bewaard.
      // Voor server-side filtering moet de pushdienst de voorkeuren opslaan.
    }
    await self.registration.showNotification(payload.title,{
      body:payload.body,
      icon:'./icon-192.png',
      badge:'./icon-192.png',
      tag:payload.tag||'vvz-support',
      data:{url:payload.url||'./'}
    });
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'./',self.location.origin).href;
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows){
      if('focus' in client){await client.focus();if('navigate' in client)await client.navigate(target);return;}
    }
    if(self.clients.openWindow)await self.clients.openWindow(target);
  })());
});
