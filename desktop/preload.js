/* 웹 화면(js/updater.js)이 데스크톱 앱에게 업데이트를 맡길 때 쓰는 통로 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('beatlogDesktop', {
  update: (base, files, info) => ipcRenderer.invoke('beatlog:update', base, files, info),
  // exe 자동 업데이트: 새 exe 를 받아 바꿔 두면 알려 주고, 화면에서 '지금 다시 시작'을 누르면 새 exe 로 다시 켠다
  onExeReady: (cb) => ipcRenderer.on('beatlog:exe-ready', (_e, info) => cb(info)),
  restartExe: () => ipcRenderer.invoke('beatlog:restart-exe'),
});
