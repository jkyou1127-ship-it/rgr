/* BEATLOG 업데이트 (ControlPad와 같은 방식)
 *
 * 채널이 둘이다.
 *   알파: release/alpha/ — 가장 새 빌드가 바로 올라온다.
 *   최신: release/       — 한 단계 전 빌드. 새 빌드는 다음 빌드가 나올 때 최신으로 넘어온다.
 * 각 폴더의 version.json 을 보고 versionCode 가 지금보다 크면 app/ 아래 파일을 받아 바꾼다.
 *   - 웹 · 모바일(PWA): 받은 파일을 서비스 워커 캐시에 넣고 새로고침한다.
 *   - PC(Electron): 데스크톱 앱이 파일을 받아 저장하고 다시 시작한다.
 *   - Android 앱(APK): apk.json 을 보고 BEATLOG.apk 를 받아 설치한다(ControlPad와 같음).
 *     APK는 GitHub Actions(.github/workflows/android.yml)가 빌드해 채널 폴더에 넣는다.
 */
const Updater = (() => {
  const BASE = 'https://raw.githubusercontent.com/jkyou1127-ship-it/rg-mtsg/claude/upbeat-babbage-b0j4uy/release/';
  const SHELL_CACHE = 'beatlog-shell';
  const RECHECK_MS = 10 * 60 * 1000;
  let lastCheck = 0;

  const pref = (k, def) => {
    const v = localStorage.getItem(`beatlog.${k}`);
    return v === null ? def : v === 'true';
  };

  const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
  const typeOf = (f) => TYPES[f.split('.').pop()] || 'application/octet-stream';

  /** 화면에 보여 줄 이름 */
  class Info {
    constructor(o) {
      this.code = Number(o.versionCode) || 0;
      this.name = o.versionName || '';
      this.build = o.build || '';
      this.notes = o.notes || '';
      this.files = Array.isArray(o.files) ? o.files : [];
    }
    get label() { return versionLabel(this.build, this.name); }
  }

  async function fetchRaw(url) {
    // 캐시된 옛 파일을 받지 않도록 주소에 시각을 붙인다.
    const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  }

  const U = {
    BASE,
    get alpha() { return pref('alpha', false); },
    set alpha(on) { localStorage.setItem('beatlog.alpha', on); },
    /** 켜져 있으면 앱을 켤 때 새 버전을 묻지 않고 바로 받아 바꾼다. */
    get auto() { return pref('autoUpdate', true); },
    set auto(on) { localStorage.setItem('beatlog.autoUpdate', on); },
    channelName: (alpha) => (alpha ? '알파' : '최신'),
    base: (alpha) => (alpha ? `${BASE}alpha/` : BASE),
    installedLabel: () => APP_VERSION_LABEL,
    isAndroidApp: () => !!window.beatlogAndroid,
    /** 각 채널의 APK 주소 (웹에서 APK 다운로드 링크로도 쓴다) */
    apkUrl: (alpha) => `${U.base(alpha)}BEATLOG.apk`,

    /** 그 채널의 최신 버전 정보 (받지 못하면 null). */
    async latest(alpha = U.alpha) {
      // 안드로이드 앱은 APK가 실제로 올라온 버전(apk.json)을 본다.
      const file = U.isAndroidApp() ? 'apk.json' : 'version.json';
      try { return new Info(await (await fetchRaw(`${U.base(alpha)}${file}`)).json()); } catch (e) { return null; }
    },

    /** 화면이 보일 때마다 조용히 확인한다(10분에 한 번까지). */
    autoCheck(ui) {
      if (location.protocol === 'file:' && !window.beatlogDesktop) return;
      const now = Date.now();
      if (lastCheck && now - lastCheck < RECHECK_MS) return;
      lastCheck = now;
      U.check(ui, true);
    },

    /** ui = { toast(msg), prompt(info, alpha) } */
    async check(ui, silent = false) {
      const alpha = U.alpha;
      const info = await U.latest(alpha);
      if (!info) { if (!silent) ui.toast('업데이트를 확인하지 못했습니다. 인터넷 연결을 확인하세요'); return; }
      if (info.code <= VERSION_CODE) { if (!silent) ui.toast(`최신 버전입니다 (${APP_VERSION_LABEL})`); return; }
      if (silent && U.auto) {
        ui.toast(`새 버전 ${info.label}을(를) 받아 설치합니다`);
        U.install(info, alpha).catch((e) => ui.toast(`업데이트에 실패했습니다: ${e.message}`));
      } else ui.prompt(info, alpha);
    },

    /** 새 버전 파일을 받아 바꾼다. onProgress(0~100). */
    async install(info, alpha, onProgress = () => {}) {
      if (U.isAndroidApp()) {
        return new Promise((resolve, reject) => {
          window.__beatlogUpdateProgress = (p) => { onProgress(Number(p)); if (Number(p) >= 100) resolve(); };
          window.__beatlogUpdateError = (msg) => reject(new Error(msg));
          window.beatlogAndroid.update(U.apkUrl(alpha));
        });
      }
      const base = `${U.base(alpha)}app/`;
      if (!info.files.length) throw new Error('받을 파일 목록이 없습니다');
      if (window.beatlogDesktop) {
        onProgress(10);
        await window.beatlogDesktop.update(base, info.files, { versionCode: info.code, versionName: info.name, build: info.build });
        return; // 데스크톱 앱이 다시 시작된다
      }
      if (navigator.serviceWorker && !navigator.serviceWorker.controller) {
        // 처음 연 페이지는 서비스 워커가 아직 맡지 않았을 수 있다: 잠깐 기다린다.
        await Promise.race([
          new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })),
          new Promise((r) => setTimeout(r, 5000)),
        ]);
      }
      if (!('caches' in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) {
        throw new Error('이 브라우저에서는 앱 안 업데이트를 쓸 수 없습니다. 페이지를 새로고침하세요');
      }
      // 모두 받은 뒤에 한꺼번에 바꾼다(중간에 실패하면 아무것도 바꾸지 않음).
      const got = [];
      for (let i = 0; i < info.files.length; i++) {
        const f = info.files[i];
        const body = await (await fetchRaw(base + f)).blob();
        got.push([f, body]);
        onProgress(Math.round(((i + 1) / info.files.length) * 100));
      }
      const cache = await caches.open(SHELL_CACHE);
      const scope = new URL('./', location.href);
      for (const [f, body] of got) {
        const res = () => new Response(body, { headers: { 'Content-Type': typeOf(f) } });
        await cache.put(new URL(f, scope).href, res());
        if (f === 'index.html') await cache.put(scope.href, res());
      }
      location.reload();
    },
  };
  return U;
})();
