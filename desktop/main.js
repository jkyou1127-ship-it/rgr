/* BEATLOG 데스크톱 앱 (Windows · macOS · Linux)
 *
 * 앱 파일은 두 곳 중 새것을 연다.
 *   1. 설치할 때 들어 있던 파일 (desktop/web/, 개발 중에는 저장소 루트)
 *   2. 앱 안 업데이트로 받은 파일 (사용자 데이터 폴더/app/)
 * 업데이트는 웹과 같은 release/<채널>/version.json 을 보고(js/updater.js), 새 파일을 받아 2에 저장한 뒤 다시 시작한다.
 */
const { app, BrowserWindow, ipcMain, shell, net } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const BUNDLED = fs.existsSync(path.join(__dirname, 'web', 'index.html')) ? path.join(__dirname, 'web') : path.join(__dirname, '..');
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
    title: 'BEATLOG PC',
    backgroundColor: '#0f0f0e',
    icon: path.join(BUNDLED, 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  mainWin = win;
  win.loadFile(path.join(appDir(), 'index.html'));
  // 창 제목은 웹 페이지 제목 대신 'BEATLOG PC' 로 (웹앱 · APK 와 구분)
  win.on('page-title-updated', (e) => e.preventDefault());
  win.webContents.on('did-finish-load', () => { const l = pendingSignIn; pendingSignIn = null; deliverSignIn(l, true); });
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
ipcMain.handle('beatlog:update', async (_e, base, files, info) => {
  if (typeof base !== 'string' || !base.startsWith(ALLOWED_BASE)) throw new Error('허용되지 않은 업데이트 주소');
  if (!Array.isArray(files) || !files.length) throw new Error('받을 파일 목록이 없습니다');
  const tmp = `${UPDATED()}.download`;
  fs.rmSync(tmp, { recursive: true, force: true });
  for (const f of files) {
    if (typeof f !== 'string' || f.includes('..') || path.isAbsolute(f)) throw new Error(`잘못된 파일 이름: ${f}`);
    const res = await net.fetch(`${base}${f}?t=${Date.now()}`, { cache: 'no-store' });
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

app.whenReady().then(() => {
  registerProtocol();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
