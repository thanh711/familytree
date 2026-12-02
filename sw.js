/* Service worker: lưu app trên máy để cài được và dùng offline. 
 Chiến lược: ưu tiên mạng (luôn nhận bản mới), mất mạng thì dùng bản đã lưu. */ 
const CACHE = 'family-tree-v1'; 

self.addEventListener('install', e => { 
 e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest'])).then(() => self.skipWaiting())); 
}); 

self.addEventListener('activate', e => { 
 e.waitUntil(caches.keys() 
 .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))) 
 .then(() => self.clients.claim())); 
}); 

self.addEventListener('fetch', e => { 
 const req = e.request; 
 if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return; 
 e.respondWith( 
 fetch(req).then(res => { 
 if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } 
 return res; 
 }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))) 
 ); 
}); 