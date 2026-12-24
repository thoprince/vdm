/* VDMScan — bộ nhớ đệm ngoại tuyến, cũng là điều kiện để cài app lên máy.
   Đặt tệp này cạnh index.html trên máy chủ.
   Lần đầu mở có mạng, app sẽ nhớ lại mọi thứ đã tải; những lần sau mở được cả khi mất mạng,
   kể cả gói chữ tiếng Việt của phần đọc chữ. */
const BOX = 'vdmscan-v1';
const CORE = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(BOX).then(b => Promise.allSettled(CORE.map(u => b.add(u)))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('vdmscan-') && k !== BOX) await caches.delete(k);
  await self.clients.claim();
})()));

const OFF = () => new Response('Ngoại tuyến và chưa có bản lưu.', { status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !/^https?:$/.test(new URL(r.url).protocol)) return;
  const net = fetch(r).then(async res => {
    if (res && (res.ok || res.type === 'opaque')) {
      const copy = res.clone();
      e.waitUntil(caches.open(BOX).then(b => b.put(r, copy)).catch(() => { }));
    }
    return res;
  }).catch(() => null);
  e.waitUntil(net);
  e.respondWith((async () => {
    const box = await caches.open(BOX);
    // Trang chính: ưu tiên bản mới trên mạng để cập nhật thấy ngay; mạng chậm quá 3 giây hoặc mất mạng thì dùng bản đã nhớ.
    if (r.mode === 'navigate') {
      const hit = await box.match(r, { ignoreSearch: true }) || await box.match('./');
      const res = await (hit ? Promise.race([net, new Promise(ok => setTimeout(ok, 3000, null))]) : net);
      return (res && (res.ok || !hit) ? res : hit) || OFF();
    }
    return await box.match(r, { ignoreVary: true }) || await net || OFF();
  })());
});
