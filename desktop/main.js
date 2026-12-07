/* BEATLOG 데스크톱 앱 로더 — 이 파일은 exe 안에 묶여서 거의 바뀌지 않는다.
 *
 * 본체(app-main.js · preload.js)는 두 곳 중 번호가 큰 쪽을 연다.
 *   1. exe 안에 들어 있던 본체 (이 폴더) — 번호는 build.json 의 desktopCode
 *   2. 본체만 업데이트로 받은 것 (사용자 데이터 폴더/desktop/) — 번호는 installed.json 의 code
 * 받은 본체가 열다가 오류가 나면 지우고 exe 안의 본체로 연다.
 */
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };
const bundledCode = Number(readJson(path.join(__dirname, 'build.json')).desktopCode || 0);
const dir = path.join(app.getPath('userData'), 'desktop');
const updatedCode = Number(readJson(path.join(dir, 'installed.json')).code || 0);

global.BEATLOG_BUNDLE_DIR = __dirname;
let loaded = false;
if (updatedCode > bundledCode && fs.existsSync(path.join(dir, 'app-main.js'))) {
  try {
    global.BEATLOG_DESKTOP_CODE = updatedCode;
    require(path.join(dir, 'app-main.js'));
    loaded = true;
  } catch (e) {
    // 반쯤 열린 본체가 남지 않게, 받은 본체를 지우고 앱을 새로 켠다 (다음엔 exe 안의 본체로 열린다)
    console.warn('받은 본체를 열지 못해 exe 안의 본체로 다시 켭니다', e);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e2) { /* 무시 */ }
    app.relaunch(); app.exit(0);
    loaded = true;
  }
}
if (!loaded) {
  global.BEATLOG_DESKTOP_CODE = bundledCode;
  require('./app-main.js');
}
