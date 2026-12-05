/* BEATLOG 서비스 워커: 앱 파일을 캐시에 두고 오프라인에서도 열리게 한다.
 * 앱 안 업데이트(js/updater.js)는 새 버전 파일을 같은 캐시(beatlog-shell)에 넣는다.
 * 이 파일이 바뀌면(호스팅된 파일이 바뀌면) 캐시를 호스팅된 파일로 다시 채운다.
 * sw-rev: 13
 */
const SHELL_CACHE = 'beatlog-shell';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/version.js', 'js/games.js', 'js/help.js', 'js/config.js', 'js/store.js', 'js/updater.js', 'js/theme.js', 'js/community.js', 'js/sync.js', 'js/app.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/madeby.png',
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
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) caches.open(SHELL_CACHE).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match('index.html'))),
  );
});
