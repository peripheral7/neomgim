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
  aiKey: (action, value, provider) => ipcRenderer.invoke('ai-key', action, value, provider),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  libGet: () => ipcRenderer.invoke('lib-get'),
  libSet: (action, arg) => ipcRenderer.invoke('lib-set', action, arg),
  quizOpen: (pdfPath, html) => ipcRenderer.invoke('quiz-open', pdfPath, html),
  aiCheck: (provider, key) => ipcRenderer.invoke('ai-check', provider, key),
  aiCall: (id, body) => ipcRenderer.invoke('ai-call', id, body),
  aiAbort: (id) => ipcRenderer.invoke('ai-abort', id),
  aiDocGet: (p) => ipcRenderer.invoke('ai-doc-get', p),
  aiDocSet: (p, data) => ipcRenderer.invoke('ai-doc-set', p, data),
  saveMarked: (p, payload, overwrite) => ipcRenderer.invoke('save-marked', p, payload, !!overwrite),
  win: (action, arg) => ipcRenderer.invoke('win', action, arg),
  convCaps: () => ipcRenderer.invoke('conv-caps'),
  convPick: () => ipcRenderer.invoke('conv-pick'),
  convFile: (src, target) => ipcRenderer.invoke('conv-file', src, target),
  convMerge: (files) => ipcRenderer.invoke('conv-merge', files),
  convView: (src) => ipcRenderer.invoke('conv-view', src),
  convShow: (p) => ipcRenderer.invoke('conv-show', p),
  convOpenExt: (p) => ipcRenderer.invoke('conv-open-ext', p),
  pathOf: (file) => webUtils.getPathForFile(file),
  // 돌려주는 함수를 부르면 그만 듣는다
  on: (ch, fn) => {
    if (!['fullscreen', 'maximized', 'open-file', 'ai-event'].includes(ch)) return () => {};
    const h = (_e, v) => fn(v);
    ipcRenderer.on(ch, h);
    return () => ipcRenderer.removeListener(ch, h);
  },
});
