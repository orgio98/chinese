/* 중국어 에코덱 — 오프라인 지원 서비스 워커
   앱 파일은 저장본을 먼저 보여 주고(빠르게, 오프라인에서도), 온라인이면 뒤에서 새 버전을 받아 둡니다.
   앱을 고칠 때 VERSION을 올리면 예전 저장본이 정리됩니다. */
const VERSION = 'v2';
const APP = 'echodeck-app-' + VERSION;
const FONTS = 'echodeck-fonts';
const CORE = [
  './',
  'index.html',
  'manifest.json',
  'icons/icon.svg',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('echodeck-app-') && k !== APP).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 구글 폰트: 한 번 받은 글꼴은 저장해 두고 계속 사용
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      } catch (err) {
        return new Response('', { status: 503 });
      }
    }));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // 앱 파일: 저장본 먼저, 뒤에서 새 버전 받아 두기
  e.respondWith(caches.open(APP).then(async c => {
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const hit = await c.match(key, { ignoreSearch: true });
    const update = fetch(req).then(res => {
      if (res.ok) c.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (hit) { e.waitUntil(update); return hit; }
    const res = await update;
    return res || new Response('오프라인 상태예요. 인터넷에 연결된 상태에서 한 번 열어 주세요.', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }));
});
