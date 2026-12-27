// Service worker Riyadh Meubel POS
// Tujuan: aplikasi bisa di-install dan tetap bisa DIBUKA saat internet mati.
// Data toko (Google Apps Script) TIDAK disimpan di sini. Data, antrean kirim, dan foto barang
// disimpan oleh index.html di memori perangkat (IndexedDB).
// VERSI cukup dinaikkan bila isi file sw.js ini berubah; pembaruan index.html terambil otomatis saat online.
const VERSI = 'v3';
const CACHE = 'riyadh-pos-' + VERSI;
const TUNGGU = 5000;   // sinyal lemah: setelah 5 detik pakai salinan tersimpan
const FILE_DASAR = [
  './',
  './index.html',
  './config.js',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];
const AKAR = new URL('./', self.location).href;

// Halaman utama bisa dibuka lewat "/" maupun "/index.html": simpan di keduanya supaya versinya selalu sama
async function simpan(cache, kunci, res) {
  if (!res.ok || res.redirected) return;
  const semua = kunci === AKAR || kunci === AKAR + 'index.html' ? [AKAR, AKAR + 'index.html'] : [kunci];
  await Promise.all(semua.map(k => cache.put(k, res.clone())));
}

self.addEventListener('install', e => {
  // Satu per satu, bukan addAll: file yang tidak ada di hosting dilewati, tidak menggagalkan semuanya
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(FILE_DASAR.map(f => fetch(f, { cache: 'no-cache' })
      .then(r => simpan(c, new URL(f, self.location).href, r)).catch(() => {})));
    if (!await c.match(AKAR)) throw new Error('Halaman utama belum tersimpan');   // dicoba lagi saat aplikasi dibuka berikutnya
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('riyadh-pos-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  // Hanya file situs sendiri dan logo toko di GitHub. Apps Script, layanan IP, dsb. lewat jaringan biasa.
  const logo = url.hostname === 'raw.githubusercontent.com';
  if (url.origin !== self.location.origin && !logo) return;

  e.respondWith((async () => {
    const c = await caches.open(CACHE), kunci = url.origin + url.pathname;
    // Jaringan dulu, jadi saat online selalu dapat versi terbaru
    const jaringan = fetch(logo ? new Request(req.url, { mode: 'cors', credentials: 'omit' }) : req);
    e.waitUntil(jaringan.then(r => simpan(c, kunci, r.clone())).catch(() => {}));
    const hasil = await Promise.race([jaringan.catch(() => null), new Promise(ok => setTimeout(ok, TUNGGU, null))]);
    if (hasil && hasil.status < 500) return hasil;
    // Offline, terlalu lama, atau hosting sedang gangguan: pakai salinan tersimpan
    return (await c.match(kunci)) || (req.mode === 'navigate' && await c.match(AKAR)) || hasil || jaringan;
  })());
});
