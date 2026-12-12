/* BEATLOG 서비스 워커: 웹은 항상 서버의 최신 파일을 쓰고(네트워크 먼저), 인터넷이 없을 때만 저장해 둔 파일로 연다.
 * 그래서 웹에는 따로 업데이트 기능이 없다. 서버에서 받을 때마다 캐시(beatlog-shell)를 새 파일로 바꿔 둔다.
 * sw-rev: 59
 */
const SHELL_CACHE = 'beatlog-shell';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/edition.js', 'js/version.js', 'js/games.js', 'js/help.js', 'js/config.js', 'js/store.js', 'js/photos.js', 'js/updater.js', 'js/theme.js', 'js/community.js', 'js/sync.js', 'js/minigames.js', 'js/app.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/madeby.png', 'icons/web-192.png', 'icons/web-512.png', 'icons/ios-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // 네트워크 먼저 (브라우저 HTTP 캐시도 건너뛰고 서버에 확인). 안 되면 저장해 둔 파일.
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});
