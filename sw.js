/* جِذر — Service Worker (V22) — يعمل من أي مجلد: كل المسارات نسبية لمكان الملف */
/* V22.2 — كاش جديد لكل باتش ينزل، عشان النسخة القديمة ما تفضلش مخزّنة عند المستخدمين */
const CACHE = 'jezr-v24-3ea79be5';
const FONT_CACHE = 'jezr-fonts-v1';
const SCOPE = new URL('./', self.location.href).pathname;
/* v313 — الرد الفاضي (504) كان بيطلع صورة مكسورة في المتصفح. بقى صورة شفافة ١×١.
   وأي مسار بيرجّع جسم فاضي بياخد نفس الرد. */
const EMPTY_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
function jzEmptyAsset(status) {
  return new Response(EMPTY_PNG, { status: status || 504, statusText: 'offline', headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
}

const ASSETS = [
  './', './index.html', './manifest.json',
  './icon-192.png', './icon-512.png', './icon-512-maskable.png', './icon-180.png', './icon-32.png', './icon-48.png',
  './covers/b01-majriyat.webp', './covers/b04-kharitat-al-ulum.webp', './covers/b05-ajurrumiyya.webp', './covers/b06-maqayis-al-lugha.webp', './covers/b07-adab-al-alim.webp', './covers/b08-risalat-al-shafii.webp', './covers/b09-tasis.webp', './covers/b14-hath.webp', './covers/b17-fiqh-al-lugha.webp', './covers/b18-kalila-wa-dimna.webp', './covers/b19-al-fawaid.webp', './covers/b20-kayfa-taqra.webp', './covers/b21-risala.webp', './covers/b22-sunan.webp', './covers/b23-mushkilat-alafkar.webp', './covers/b24-daa-wadawa.webp', './covers/b25-naba-azim.webp', './covers/b28-al-farq-bayn-al-firaq.webp', './covers/b29-raf-al-malam.webp',
  './covers/b01-majriyat.jpg', './covers/b04-kharitat-al-ulum.jpg', './covers/b05-ajurrumiyya.jpg', './covers/b06-maqayis-al-lugha.jpg', './covers/b07-adab-al-alim.jpg', './covers/b08-risalat-al-shafii.jpg', './covers/b09-tasis.jpg', './covers/b14-hath.jpg', './covers/b17-fiqh-al-lugha.jpg', './covers/b18-kalila-wa-dimna.jpg', './covers/b19-al-fawaid.jpg', './covers/b20-kayfa-taqra.jpg', './covers/b21-risala.jpg', './covers/b22-sunan.jpg', './covers/b23-mushkilat-alafkar.jpg', './covers/b24-daa-wadawa.jpg', './covers/b25-naba-azim.jpg', './covers/b28-al-farq-bayn-al-firaq.jpg', './covers/b29-raf-al-malam.jpg',
  './fonts/Amiri-400-ar.woff2', './fonts/Amiri-400-lat.woff2', './fonts/Amiri-700-ar.woff2',
  './fonts/Cairo-400-ar.woff2', './fonts/Cairo-400-lat.woff2', './fonts/Cairo-700-ar.woff2',
  './fonts/Cairo-700-lat.woff2', './fonts/Amiri-700-lat.woff2',
  './fonts/NotoNaskh-400-ar.woff2', './fonts/NotoNaskh-400-lat.woff2'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) => c.add(u).catch(() => null))))
  );
});

/* V24 — متون الكتب بتتسخّن في الخلفية بعد التنشيط (شبكة بس، ولو فشلت مفيش مشكلة):
   مش بنثبّتها في precache التثبيت، عشان ما نثبّتش نسخة كتاب معيّنة أبداً. */
const BOOKS = [
  './books/b17-fiqh-allugha.json', './books/b18-kalila-wa-dimna.json',
  './books/b19-fawaid.json',
  './books/b14-hath.json', './books/b21-risala.json', './books/b22-sunan.json',
  './books/b23-mushkilat-alafkar.json', './books/b24-daa-wadawa.json', './books/b25-naba-azim.json',
  './books/b28-al-farq-bayn-al-firaq.json', './books/b29-raf-al-malam.json'
];
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => caches.open(CACHE))
      .then((c) => Promise.all(BOOKS.map((u) => fetch(u, { cache: 'no-store' })
        .then((r) => { if (r && r.ok) return c.put(u, r.clone()); }).catch(() => null))))
  );
});

/* V24 — مشاركة POST: الحمولة بتتقرأ هنا وبتتحفظ في IndexedDB، ومفيش أي fetch()
   للطلب ده — فالنص اللي المستخدم بيشاركه مايعدّيش على الشبكة ولا يدخل access logs.
   بعدها بنرد بـ303 على ?shared=1 (من غير أي محتوى في الرابط). */
function jzShareDb() {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open('jidhr-share', 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore('queue', { autoIncrement: true }); } catch (e) {} };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    } catch (e) { rej(e); }
  });
}
function jzShareEnqueue(payload) {
  return jzShareDb().then((db) => new Promise((res, rej) => {
    try {
      const tx = db.transaction('queue', 'readwrite');
      tx.objectStore('queue').add(payload);
      tx.oncomplete = () => res(true);
      tx.onerror = () => rej(tx.error);
    } catch (e) { rej(e); }
  }));
}
async function jzShareHandle(request) {
  const data = { title: '', text: '', url: '' };
  try {
    const fd = await request.formData();
    data.title = String(fd.get('title') || '').slice(0, 300);
    data.text = String(fd.get('text') || '').slice(0, 4000);
    data.url = String(fd.get('url') || '').slice(0, 2000);
  } catch (e) {}
  try { await jzShareEnqueue(data); } catch (e) {}
  const target = new URL('./index.html?shared=1', self.location.href).href;
  try { return Response.redirect(target, 303); }
  catch (e) { return new Response('', { status: 303, headers: { Location: target } }); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST') {
    const pu = new URL(req.url);
    if (pu.origin === self.location.origin && /\/share-target$/.test(pu.pathname)) {
      e.respondWith(jzShareHandle(req));
    }
    return;
  }
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    e.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req).then((res) => {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()).catch(() => {});
            return res;
          }).catch(() => cached || jzEmptyAsset(504));
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' || url.pathname === SCOPE || url.pathname.endsWith('.html')) {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r && r.ok) {
            const cp = r.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', cp)).catch(() => {});
          }
          return r;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  /* V24 — متون الكتب: شبكة أولاً (بمهلة قصيرة) والكاش احتياطي للأوفلاين.
     كده أول فتحة بعد أي تحديث للكتاب بتيجي النسخة الجديدة، ومن غير نت بيفتح من الكاش. */
  if (/\/books\//.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then((c) => {
        const cachedP = c.match(req).catch(() => null);
        const netP = fetch(req, { cache: 'no-store' }).then((res) => {
          if (res && res.ok) c.put(req, res.clone()).catch(() => {});
          return res;
        });
        const slow = new Promise((res) => setTimeout(() => res(null), 3000));
        return Promise.race([netP.catch(() => null), slow])
          .then((r) => r || cachedP.then((x) => x || netP.catch(() => jzEmptyAsset(504))))
          .catch(() => cachedP.then((x) => x || jzEmptyAsset(504)));
      })
    );
    return;
  }

  /* أغلفة: كاش فوراً وتحديث في الخلفية (زي الأول) */
  if (/\/covers\//.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then((c) =>
        c.match(req).then((cached) => {
          const net = fetch(req).then((res) => {
            if (res && res.ok) c.put(req, res.clone()).catch(() => {});
            return res;
          }).catch(() => cached || jzEmptyAsset(504));
          return cached || net;
        })
      )
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((cached) =>
      cached || fetch(req).then((res) => {
        if (res && res.ok) {
          const cp = res.clone();
          caches.open(CACHE).then((c) => c.put(req, cp)).catch(() => {});
        }
        return res;
      }).catch(() => jzEmptyAsset(504))
    )
  );
});
