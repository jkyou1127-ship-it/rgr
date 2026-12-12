/* BEATLOG 업데이트 (ControlPad와 같은 방식)
 *
 * 채널은 하나(release/)다(알파 · 정식 구분 없음). 베타 기간(BEAT 13까지, 정식은 1.0부터)에는 이름에 BETA 가 붙었다(js/version.js 의 BETA). 2026-12-05 베타 종료.
 * release/version.json 을 보고 versionCode 가 지금보다 크면 app/ 아래 파일을 받아 바꾼다.
 *   - 웹 · 모바일(PWA): 앱 안 업데이트를 하지 않는다. 열 때마다 서버(GitHub Pages)의 최신 파일을 쓴다(sw.js 가 네트워크 먼저).
 *     (아래 install() 의 웹 경로는 남아 있지만 부르지 않는다)
 *   - PC(Electron): 데스크톱 앱이 파일을 받아 저장하고 다시 시작한다.
 *   - Android 앱(APK): apk.json 을 보고 BEATLOG.apk 를 받아 설치한다(ControlPad와 같음).
 *     APK는 GitHub Actions(.github/workflows/android.yml)가 빌드해 채널 폴더에 넣는다.
 */
const Updater = (() => {
  // 라이트 버전은 release-lite/ 채널 (js/edition.js)
  const BASE = `https://raw.githubusercontent.com/jkyou1127-ship-it/rgr/claude/upbeat-babbage-b0j4uy/release${LITE ? '-lite' : ''}/`;
  const SHELL_CACHE = 'beatlog-shell';
  const RECHECK_MS = 10 * 60 * 1000;
  const TRY_KEY = 'beatlog.updateTries';
  let lastCheck = 0;

  /** 같은 버전 자동 설치를 10분 안에 두 번 넘게 하지 않는다(무한 새로고침 막기) */
  function triesFor(code) {
    try {
      const t = JSON.parse(localStorage.getItem(TRY_KEY) || '{}');
      return t.code === code && Date.now() - t.at < RECHECK_MS ? t.n : 0;
    } catch (e) { return 0; }
  }
  function countTry(code) {
    localStorage.setItem(TRY_KEY, JSON.stringify({ code, n: triesFor(code) + 1, at: Date.now() }));
  }

  /** 받은 js/version.js 가 정말 그 버전인지 (GitHub 파일 서버가 몇 분 동안 옛 파일을 줄 때가 있다) */
  async function verifyVersion(blob, code) {
    const m = (await blob.text()).match(/const VERSION_CODE = (\d+);/);
    if (!m || Number(m[1]) !== code) throw new Error('서버 파일이 아직 바뀌는 중이에요. 몇 분 뒤에 다시 시도해 주세요');
  }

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
      this.beta = !!o.beta;
      this.notes = o.notes || '';
      this.files = Array.isArray(o.files) ? o.files : [];
      this.recent = Array.isArray(o.recent) ? o.recent : []; // [{ code, only? }] 최근 버전들이 어느 플랫폼용인지
    }
    /** 지금 버전(from)보다 새 버전 중에 이 플랫폼에 해당하는 게 있는지. 다른 플랫폼 전용 패치만 있으면 받지 않는다. */
    forMe(from) {
      if (!this.recent.length) return true; // 예전 version.json
      return this.recent.some((r) => Number(r.code) > from && PLATFORM.matches(r.only));
    }
    get label() { return versionLabel(this.build, this.name, this.beta); }
  }

  /**
   * 지금 브랜치 끝 커밋에 고정한 release/ 주소와 그 커밋의 version.json.
   * 브랜치 주소(raw)는 파일마다 따로 최대 5분 캐시돼서 새 목록 + 옛 파일이 섞일 수 있다. 커밋 주소는 바뀌지 않아 섞이지 않는다.
   * 실패하면 null (브랜치 주소로 받는다).
   */
  async function pinned() {
    try {
      const r = await fetch('https://api.github.com/repos/jkyou1127-ship-it/rgr/commits/claude%2Fupbeat-babbage-b0j4uy', { headers: { Accept: 'application/vnd.github.sha' }, cache: 'no-store' });
      if (!r.ok) return null;
      const sha = (await r.text()).trim();
      if (!/^[0-9a-f]{40}$/.test(sha)) return null;
      const root = BASE.replace('/claude/upbeat-babbage-b0j4uy/', `/${sha}/`);
      const info = new Info(await (await fetch(`${root}version.json`)).json());
      return info.code && info.files.length ? { root, info } : null;
    } catch (e) { return null; }
  }

  async function fetchRaw(url) {
    // 캐시된 옛 파일을 받지 않도록 주소에 시각을 붙인다.
    const r = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r;
  }

  /**
   * 플랫폼: 패치(CHANGELOG 의 only)를 어디에 줄지 · 업데이트 내역에 무엇을 보여 줄지.
   *   android = APK, pc = PC 앱(exe), ios = 아이폰 · 아이패드 · 사파리 웹, wedapp = 그 밖의 웹(크롬 등), web = 웹 전부(ios + wedapp)
   */
  const PLATFORM = {
    get tags() {
      if (window.beatlogAndroid) return ['android'];
      if (window.beatlogDesktop) return ['pc'];
      const ua = navigator.userAgent;
      const safari = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
        || (/Safari/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|Android/.test(ua));
      return ['web', safari ? 'ios' : 'wedapp'];
    },
    /** only 가 없으면 모든 플랫폼. 있으면 그 안에 내 플랫폼이 있을 때만 */
    matches(only) { return !Array.isArray(only) || !only.length || only.some((t) => PLATFORM.tags.includes(t)); },
    NAMES: { android: 'Android 앱', pc: 'PC 앱', ios: 'iOS', wedapp: '웹앱', web: '웹' },
  };

  const U = {
    BASE,
    PLATFORM,
    /** 켜져 있으면 앱을 켤 때 새 버전을 묻지 않고 바로 받아 바꾼다. */
    get auto() { return pref('autoUpdate', true); },
    set auto(on) { localStorage.setItem('beatlog.autoUpdate', on); },
    base: () => BASE,
    installedLabel: () => APP_VERSION_LABEL,
    isAndroidApp: () => !!window.beatlogAndroid,
    /** 웹(브라우저 · 설치한 웹 앱 · iOS): 앱 안 업데이트 없이 열 때마다 서버의 최신 파일을 쓴다 */
    isWeb: () => !window.beatlogAndroid && !window.beatlogDesktop,
    /** 각 채널의 APK 주소 (웹에서 APK 다운로드 링크로도 쓴다) */
    apkUrl: () => `${BASE}${LITE ? 'BEATLOG-Lite.apk' : 'BEATLOG.apk'}`,
    /** Windows PC 앱 (설치 없이 실행하는 exe) */
    exeUrl: () => `${BASE}${LITE ? 'BEATLOG-Lite.exe' : 'BEATLOG.exe'}`,
    /** 라이트 버전 받기 (일반 버전 화면에서 안내) */
    liteApkUrl: () => `${BASE.replace(/release\/$/, 'release-lite/')}BEATLOG-Lite.apk`,
    liteExeUrl: () => `${BASE.replace(/release\/$/, 'release-lite/')}BEATLOG-Lite.exe`,

    /** 그 채널의 최신 버전 정보 (받지 못하면 null). */
    async latest() {
      // 안드로이드 앱은 APK가 실제로 올라온 버전(apk.json)을 본다.
      const file = U.isAndroidApp() ? 'apk.json' : 'version.json';
      try { return new Info(await (await fetchRaw(`${BASE}${file}`)).json()); } catch (e) { return null; }
    },

    /** 화면이 보일 때마다 조용히 확인한다(10분에 한 번까지). */
    autoCheck(ui) {
      if (location.protocol === 'file:' && !window.beatlogDesktop) return;
      const now = Date.now();
      if (lastCheck && now - lastCheck < RECHECK_MS) return;
      lastCheck = now;
      U.check(ui, true);
    },

    /** ui = { toast(msg), prompt(info) } */
    async check(ui, silent = false) {
      const info = await U.latest();
      if (!info) { if (!silent) ui.toast('업데이트를 확인하지 못했습니다. 인터넷 연결을 확인하세요'); return; }
      if (info.code <= VERSION_CODE || !info.forMe(VERSION_CODE)) { if (!silent) ui.toast(`최신 버전입니다 (${APP_VERSION_LABEL})`); return; }
      if (silent && U.auto && triesFor(info.code) < 2) {
        countTry(info.code);
        ui.toast(`새 버전 ${info.label}을(를) 받아 설치합니다`);
        U.install(info).catch((e) => {
          // 방금 올라온 버전이라 GitHub 파일 서버가 아직 옛 파일을 주는 중: 실패로 알리지 않고 2분 뒤 조용히 다시 받는다
          if (/바뀌는 중|HTTP 404/.test(e.message)) { // 404: 옛 파일 목록에 있던 파일이 이미 지워진 경우
            localStorage.removeItem(TRY_KEY);
            setTimeout(() => { lastCheck = 0; U.autoCheck(ui); }, 2 * 60 * 1000);
            return;
          }
          ui.toast(`업데이트에 실패했습니다: ${e.message}`);
        });
      } else ui.prompt(info);
    },

    /** 새 버전 파일을 받아 바꾼다. onProgress(0~100). */
    async install(info, onProgress = () => {}) {
      if (U.isAndroidApp()) {
        return new Promise((resolve, reject) => {
          window.__beatlogUpdateProgress = (p) => { onProgress(Number(p)); if (Number(p) >= 100) resolve(); };
          window.__beatlogUpdateError = (msg) => reject(new Error(msg));
          window.beatlogAndroid.update(U.apkUrl());
        });
      }
      // 커밋에 고정한 주소에서 받는다 (그사이 더 새 버전이 올라왔으면 그것을 받는다)
      const pin = await pinned();
      if (pin && pin.info.code >= info.code) info = pin.info;
      const base = `${pin && pin.info === info ? pin.root : BASE}app/`;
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
        if (f === 'js/version.js') await verifyVersion(body, info.code);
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
