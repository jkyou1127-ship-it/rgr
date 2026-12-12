/* BEATLOG 데스크톱 앱 본체 (Windows · macOS · Linux)
 *
 * main.js(로더)가 이 파일을 불러온다. 본체가 바뀌면 exe 전체 대신 이 파일과 preload.js 만
 * release/desktop/ 에서 받아 사용자 데이터 폴더/desktop/ 에 두고, 다음부터 로더가 그쪽을 연다(updateDesktop).
 * exe 전체는 로더 · 아이콘처럼 exe 안에 묶인 것이 바뀔 때만 받는다(updateExe).
 *
 * 화면(웹) 파일은 두 곳 중 새것을 연다.
 *   1. 설치할 때 들어 있던 파일 (exe 안 web/, 개발 중에는 저장소 루트)
 *   2. 앱 안 업데이트로 받은 파일 (사용자 데이터 폴더/app/)
 * 화면 업데이트는 웹과 같은 release/version.json 을 보고(js/updater.js), 새 파일을 받아 2에 저장한 뒤 다시 시작한다.
 * 기록(localStorage 등)은 사용자 데이터 폴더에 있어서 exe · 본체 · 화면을 바꿔도 그대로 남는다.
 */
// 이 본체 파일의 번호: scripts/publish.mjs 가 본체가 바뀌었을 때만 올린다. 손으로 고치지 말 것.
const BEATLOG_DESKTOP_FILE_CODE = 55;
const { app, BrowserWindow, ipcMain, shell, net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// exe(앱 묶음) 폴더: 로더가 알려 준다. 본체를 사용자 폴더에서 열어도 화면 · build.json 은 exe 안의 것을 쓴다.
const BUNDLE_DIR = global.BEATLOG_BUNDLE_DIR || __dirname;
const BUNDLED = fs.existsSync(path.join(BUNDLE_DIR, 'web', 'index.html')) ? path.join(BUNDLE_DIR, 'web') : path.join(BUNDLE_DIR, '..');
const UPDATED = () => path.join(app.getPath('userData'), 'app');
const ALLOWED_BASE = 'https://raw.githubusercontent.com/jkyou1127-ship-it/rgr/';
const GPU_OFF_FLAG = () => path.join(app.getPath('userData'), 'gpu-off');

// 그래픽 드라이버 문제로 전체화면 · 창 크기 바꿀 때 꺼진 적이 있으면 하드웨어 가속 없이 켠다.
if (fs.existsSync(GPU_OFF_FLAG())) app.disableHardwareAcceleration();

function versionCodeOf(dir) {
  try {
    const src = fs.readFileSync(path.join(dir, 'js', 'version.js'), 'utf8');
    return Number((src.match(/const VERSION_CODE = (\d+);/) || [])[1]) || 0;
  } catch (e) { return 0; }
}

function appDir() {
  const up = UPDATED();
  return versionCodeOf(up) > versionCodeOf(BUNDLED) ? up : BUNDLED;
}

/* 브라우저에서 넘겨받는 이메일 로그인 링크: beatlog://signin?link=... */
const PROTOCOL = 'beatlog';
let mainWin = null;
let pendingSignIn = null;

function signInLinkFrom(argv) {
  const arg = (argv || []).find((a) => typeof a === 'string' && a.startsWith(`${PROTOCOL}://`));
  if (!arg) return null;
  try {
    const link = new URL(arg).searchParams.get('link');
    return link && link.startsWith('https://') ? link : null;
  } catch (e) { return null; }
}

function deliverSignIn(link, loaded = false) {
  if (!link) return;
  if (!mainWin || mainWin.isDestroyed() || (!loaded && mainWin.webContents.isLoading())) { pendingSignIn = link; return; }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.focus();
  mainWin.webContents.executeJavaScript(`window.__beatlogSignInLink && window.__beatlogSignInLink(${JSON.stringify(link)})`).catch(() => {});
}

// 이미 켜져 있으면 새로 켜지 않고 링크만 넘긴다
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    deliverSignIn(signInLinkFrom(argv));
    if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); }
  });
}
app.on('open-url', (e, url) => { e.preventDefault(); deliverSignIn(signInLinkFrom([url])); }); // macOS
pendingSignIn = signInLinkFrom(process.argv);

function registerProtocol() {
  // 포터블 exe 는 실행할 때마다 임시 폴더에서 돌기 때문에 원래 exe 경로(PORTABLE_EXECUTABLE_FILE)로 등록한다
  const exe = process.env.PORTABLE_EXECUTABLE_FILE;
  try {
    if (exe) app.setAsDefaultProtocolClient(PROTOCOL, exe, []);
    else if (process.defaultApp) app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1] || '.')]);
    else app.setAsDefaultProtocolClient(PROTOCOL);
  } catch (e) { /* 등록 못 해도 앱은 쓴다 */ }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    title: 'BEATLOG',
    backgroundColor: '#0f0f0e',
    icon: path.join(BUNDLED, 'icons', 'icon-512.png'), // PC 앱은 배지 없는 원래 아이콘 (작게 보여서 배지가 안 보임)
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  mainWin = win;
  win.loadFile(path.join(appDir(), 'index.html'));
  win.webContents.on('did-finish-load', () => { const l = pendingSignIn; pendingSignIn = null; deliverSignIn(l, true); tellExeReady(); });
  // F11 전체화면
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  // 화면이 죽으면 앱을 닫지 말고 다시 연다
  win.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason !== 'clean-exit' && !win.isDestroyed()) win.webContents.reload();
  });
  // 바깥 링크는 기본 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

/** 새 버전 파일을 모두 받은 뒤에 한꺼번에 바꾸고 다시 시작한다. */
/* 브랜치 주소(raw)는 파일마다 따로 최대 5분 캐시돼서 새 목록 + 옛 파일이 섞일 수 있다.
 * 브랜치 끝 커밋에 고정한 주소와 그 커밋의 version.json 으로 바꿔 받는다. 실패하면 null(받은 그대로). */
const BRANCH = 'claude/upbeat-babbage-b0j4uy';
async function pinToCommit(base) {
  if (!base.includes(`/${BRANCH}/`)) return null;
  try {
    const r = await net.fetch(`https://api.github.com/repos/jkyou1127-ship-it/rgr/commits/${encodeURIComponent(BRANCH)}`, { headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'BEATLOG' }, cache: 'no-store' });
    if (!r.ok) return null;
    const sha = (await r.text()).trim();
    if (!/^[0-9a-f]{40}$/.test(sha)) return null;
    const pb = base.replace(`/${BRANCH}/`, `/${sha}/`);
    const v = await (await net.fetch(pb.replace(/app\/$/, 'version.json'), { cache: 'no-store' })).json();
    if (!Array.isArray(v.files) || !v.files.length || !Number(v.versionCode)) return null;
    return { base: pb, files: v.files, info: { versionCode: Number(v.versionCode), versionName: v.versionName || '', build: v.build || '' } };
  } catch (e) { return null; }
}

ipcMain.handle('beatlog:update', async (_e, base, files, info) => {
  if (typeof base !== 'string' || !base.startsWith(ALLOWED_BASE)) throw new Error('허용되지 않은 업데이트 주소');
  const pin = await pinToCommit(base);
  if (pin && (!info || pin.info.versionCode >= Number(info.versionCode || 0))) ({ base, files, info } = pin);
  if (!Array.isArray(files) || !files.length) throw new Error('받을 파일 목록이 없습니다');
  const tmp = `${UPDATED()}.download`;
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const f of files) {
    if (typeof f !== 'string' || f.includes('..') || path.isAbsolute(f)) throw new Error(`잘못된 파일 이름: ${f}`);
    const res = await net.fetch(`${base}${f}?t=${Date.now()}`, { cache: 'no-store' });
    // 404 는 대개 서버가 옛 파일 목록을 주는 중이라 생긴다(지운 파일). 잠시 뒤 다시 받게 알린다
    if (res.status === 404) throw new Error(`서버 파일이 아직 바뀌는 중이에요 (${f} 없음). 몇 분 뒤에 다시 시도해 주세요`);
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    const out = path.join(tmp, f);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  }
  // GitHub 파일 서버가 몇 분 동안 옛 파일을 줄 때가 있다: 받은 게 정말 그 버전인지 보고 아니면 바꾸지 않는다(무한 재시작 막기)
  if (info && info.versionCode && versionCodeOf(tmp) !== Number(info.versionCode)) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error('서버 파일이 아직 바뀌는 중이에요. 몇 분 뒤에 다시 시도해 주세요');
  }
  fs.writeFileSync(path.join(tmp, 'installed.json'), JSON.stringify(info || {}));
  fs.rmSync(UPDATED(), { recursive: true, force: true });
  fs.renameSync(tmp, UPDATED());
  setTimeout(() => { app.relaunch(); app.exit(0); }, 300);
  return true;
});

// GPU 프로세스가 죽으면(전체화면 강제 종료의 흔한 원인) 다음부터 하드웨어 가속을 끄고 바로 다시 시작한다.
app.on('child-process-gone', (_e, d) => {
  if (d.type === 'GPU' && d.reason !== 'clean-exit' && !fs.existsSync(GPU_OFF_FLAG())) {
    try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.writeFileSync(GPU_OFF_FLAG(), d.reason); } catch (e) { /* 무시 */ }
    app.relaunch(); app.exit(0);
  }
});

/* ---------- exe 자동 업데이트 (Windows 포터블 exe) ----------
 * 빌드할 때 넣어 둔 build.json 의 desktopHash 와 서버의 release/exe.json 을 비교해서 다르면
 * 새 BEATLOG.exe 를 같은 폴더에 받아 바꿔 둔다. 실행 중인 exe 는 지울 수 없지만 이름은 바꿀 수 있어서
 * 지금 exe → '<이름>.old' 로 옮기고 새 파일을 원래 이름으로 둔다. 다음에 켤 때 .old 를 지운다.
 */
function ownBuild() {
  try { return JSON.parse(fs.readFileSync(path.join(BUNDLE_DIR, 'build.json'), 'utf8')); } catch (e) { return {}; }
}
// 라이트 버전 exe 는 build.json 에 edition: 'lite' 가 들어 있다 → release-lite/ 채널, 파일 이름 BEATLOG-Lite.exe
const LITE_EXE = ownBuild().edition === 'lite';
const EXE_RELEASE = `${ALLOWED_BASE}claude/upbeat-babbage-b0j4uy/release${LITE_EXE ? '-lite' : ''}/`;
const EXE_FILE = LITE_EXE ? 'BEATLOG-Lite.exe' : 'BEATLOG.exe';
async function updateExe() {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE;
  if (process.platform !== 'win32' || !exe || !app.isPackaged) return;
  const old = `${exe}.old`;
  const tmp = `${exe}.download`;
  for (const f of [old, tmp]) { try { fs.rmSync(f, { force: true }); } catch (e) { /* 아직 잠겨 있으면 다음에 */ } }
  const mine = ownBuild().desktopHash;
  if (!mine) return; // 직접 빌드한 exe 등
  const info = await (await net.fetch(`${EXE_RELEASE}exe.json?t=${Date.now()}`, { cache: 'no-store' })).json();
  if (!info.desktopHash || info.desktopHash === mine) return;
  // 이 PC 에서 바꾸기에 실패한 빌드는 하루 동안 다시 받지 않는다 (켤 때마다 큰 파일을 받지 않게, 그래도 영영 옛 exe 로 남지 않게)
  const failed = path.join(app.getPath('userData'), 'exe-update-failed');
  try {
    const [h, at] = fs.readFileSync(failed, 'utf8').split('|');
    if (h === info.desktopHash && Date.now() - Number(at || 0) < 864e5) return;
  } catch (e) { /* 없음 */ }
  const res = await net.fetch(`${EXE_RELEASE}${EXE_FILE}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${EXE_FILE}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10e6 || buf[0] !== 0x4d || buf[1] !== 0x5a) throw new Error('받은 exe 가 이상해요'); // 'MZ' 로 시작하는 실행 파일인지
  try {
    fs.writeFileSync(tmp, buf);
    fs.renameSync(exe, old);
    try { fs.renameSync(tmp, exe); } catch (e) { fs.renameSync(old, exe); throw e; }
  } catch (e) {
    try { fs.rmSync(tmp, { force: true }); fs.writeFileSync(failed, `${info.desktopHash}|${Date.now()}`); } catch (e2) { /* 무시 */ }
    throw e;
  }
  // 앱 화면(BEATLOG 창)으로 알린다. 화면이 아직 안 떴으면 뜬 뒤에 알린다.
  exeReady = { builtWith: info.builtWith || '' };
  tellExeReady();
}
let exeReady = null;

/* ---------- 본체만 업데이트 (app-main.js · preload.js) ----------
 * release/desktop/desktop.json 의 code 가 지금 본체(global.BEATLOG_DESKTOP_CODE)보다 크면
 * 두 파일만 받아 사용자 폴더/desktop/ 에 넣는다. 로더가 다음 시작부터 그쪽을 연다.
 */
async function updateDesktop() {
  const mine = Number(global.BEATLOG_DESKTOP_CODE || 0);
  const base = `${EXE_RELEASE}desktop/`;
  const info = await (await net.fetch(`${base}desktop.json?t=${Date.now()}`, { cache: 'no-store' })).json();
  if (!(Number(info.code) > mine) || !Array.isArray(info.files)) return false;
  const dir = path.join(app.getPath('userData'), 'desktop');
  const tmp = `${dir}.download`;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  for (const f of info.files) {
    if (typeof f !== 'string' || !/^[\w.-]+\.js$/.test(f)) throw new Error(`잘못된 파일 이름: ${f}`);
    const res = await net.fetch(`${base}${f}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    fs.writeFileSync(path.join(tmp, f), Buffer.from(await res.arrayBuffer()));
  }
  // 받은 본체가 정말 그 버전인지 (GitHub 파일 서버가 잠깐 옛 파일을 줄 때가 있다)
  const got = Number((fs.readFileSync(path.join(tmp, 'app-main.js'), 'utf8').match(/BEATLOG_DESKTOP_FILE_CODE = (\d+)/) || [])[1]);
  if (got !== Number(info.code)) { fs.rmSync(tmp, { recursive: true, force: true }); return false; }
  fs.writeFileSync(path.join(tmp, 'installed.json'), JSON.stringify({ code: Number(info.code) }));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(tmp, dir);
  exeReady = { builtWith: info.builtWith || '' };
  tellExeReady();
  return true;
}
function tellExeReady() {
  if (exeReady && mainWin && !mainWin.isDestroyed() && !mainWin.webContents.isLoading()) mainWin.webContents.send('beatlog:exe-ready', exeReady);
}
ipcMain.handle('beatlog:restart-exe', () => {
  if (!exeReady) return false;
  const exe = process.env.PORTABLE_EXECUTABLE_FILE;
  if (exe) app.relaunch({ execPath: exe, args: [] }); else app.relaunch();
  app.exit(0);
  return true;
});

/* Windows 는 작업표시줄 · 바로 가기 아이콘을 파일 경로별로 캐시해 둬서 exe 를 같은 이름으로 바꿔도 옛 아이콘이 남는다.
 * exe 가 바뀐 뒤 처음 켤 때 한 번 아이콘 캐시를 새로 고친다 (ie4uinit -show: Windows 10 이상). */
function refreshIconCache() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const mark = path.join(app.getPath('userData'), 'icon-cache-refreshed');
  const now = `v2:${ownBuild().desktopHash || 'dev'}`; // v2: -ClearIconCache 를 더한 뒤 한 번 더
  try { if (fs.readFileSync(mark, 'utf8') === now) return; } catch (e) { /* 처음 */ }
  try {
    const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'ie4uinit.exe');
    if (fs.existsSync(exe)) {
      // 아이콘 캐시를 지우고(-ClearIconCache) 다시 그리게 한다(-show). 같은 경로의 옛 아이콘이 다시 나오지 않게.
      const { execFile } = require('node:child_process');
      execFile(exe, ['-ClearIconCache'], { windowsHide: true }, () => execFile(exe, ['-show'], { windowsHide: true }, () => {}));
    }
    fs.writeFileSync(mark, now);
  } catch (e) { console.warn('아이콘 캐시', e); }
}

app.whenReady().then(() => {
  registerProtocol();
  createWindow();
  refreshIconCache();
  // 5초 뒤: exe 전체가 바뀌었으면 exe 를, 아니면 본체 파일만 받는다
  setTimeout(async () => {
    try { await updateExe(); } catch (e) { console.warn('exe 업데이트', e); }
    if (!exeReady && app.isPackaged) { try { await updateDesktop(); } catch (e) { console.warn('본체 업데이트', e); } }
  }, 5000);
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
