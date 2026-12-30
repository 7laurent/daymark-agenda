const CACHE_NAME = 'daymark-shell-v11';
const APP_SHELL = [
  './',
  './index.html',
  './updates.js',
  './mobile.css',
  './mobile.js',
  './desktop.css',
  './desktop.js',
  './profile.css',
  './profile.js',
  './task-form.css',
  './task-form.js',
  './manifest.webmanifest',
  './assets/daymark-logo.png',
  './assets/daymark-splash.png',
  './assets/icons/daymark-192.png',
  './assets/icons/daymark-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('push', event => {
  let data;
  try { data = event.data.json(); } catch { data = {title:'Daymark', body:'Un rappel est disponible.'}; }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || 'Daymark', {
      body:data.body || '', icon:'./assets/icons/daymark-192.png',
      badge:'./assets/icons/daymark-192.png',
      tag:'daymark-' + (data.taskId || 'notice') + '-' + (data.kind || 'reminder'),
      data:{taskId:data.taskId, kind:data.kind}
    });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:'window', includeUncontrolled:true});
    const client = windows.find(w => new URL(w.url).origin === self.location.origin);
    if (client) {
      await client.focus();
      client.postMessage({type:'daymark-notice', ...data});
    } else {
      const url = new URL('./', self.location.href);
      if (data.taskId) {
        url.searchParams.set('noticeTask', data.taskId);
        url.searchParams.set('noticeKind', data.kind || '');
      }
      await self.clients.openWindow(url.href);
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('daymark-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('./index.html', response.clone()));
      return response;
    }).catch(async () => (await caches.match('./index.html')) || Response.error()));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});
