/* 웹 화면(js/updater.js)이 데스크톱 앱에게 업데이트를 맡길 때 쓰는 통로 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('beatlogDesktop', {
  update: (base, files, info) => ipcRenderer.invoke('beatlog:update', base, files, info),
});
