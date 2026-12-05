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

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 860,
    minWidth: 380,
    minHeight: 560,
    title: 'BEATLOG',
    backgroundColor: '#0f0f0e',
    icon: path.join(BUNDLED, 'icons', 'icon-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.loadFile(path.join(appDir(), 'index.html'));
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
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
