// Service worker: l'app si apre anche senza rete. I dati offline li gestisce Firestore.
const CACHE='cantieri-v18';
const SHELL=['./','index.html','styles.css','app.js','fb.js','modelli.js','firebase-config.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','img/logo.png','img/logo-bianco.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
 // Librerie Firebase e caratteri: dalla cache se ci sono, aggiornate in background.
 if(u.hostname==='www.gstatic.com'||u.hostname.endsWith('fonts.googleapis.com')||u.hostname==='fonts.gstatic.com'){
  e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(r);const net=fetch(r).then(res=>{if(res.ok||res.type==='opaque')c.put(r,res.clone());return res}).catch(()=>hit);return hit||net}));return}
 if(u.origin!==location.origin)return;
 // File dell'app: prima la rete (così gli aggiornamenti arrivano subito), poi la cache se si è offline.
 e.respondWith(fetch(r,{cache:'no-cache'}).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>h||caches.match('index.html'))))});
