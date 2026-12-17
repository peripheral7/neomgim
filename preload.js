// 넘김 — 화면에 내주는 기능
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('host', {
  initialFile: () => ipcRenderer.invoke('initial-file'),
  pickFile: () => ipcRenderer.invoke('pick-file'),
  readPdf: (p) => ipcRenderer.invoke('read-pdf', p),
  recent: () => ipcRenderer.invoke('recent'),
  docGet: (p) => ipcRenderer.invoke('doc-get', p),
  docSet: (p, data) => ipcRenderer.invoke('doc-set', p, data),
  ocrGet: (p) => ipcRenderer.invoke('ocr-get', p),
  ocrSet: (p, data) => ipcRenderer.invoke('ocr-set', p, data),
  saveMarked: (p, payload) => ipcRenderer.invoke('save-marked', p, payload),
  win: (action, arg) => ipcRenderer.invoke('win', action, arg),
  pathOf: (file) => webUtils.getPathForFile(file),
  on: (ch, fn) => {
    if (ch !== 'fullscreen' && ch !== 'maximized' && ch !== 'open-file') return;
    ipcRenderer.on(ch, (_e, v) => fn(v));
  },
});
