// 맥 아이콘 만들기: electron build/make-icns.js → build/icon.icns
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'app', 'icon.svg'), 'utf8');
const KINDS = [['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024]]; // PNG 를 그대로 담는 칸
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const B = 1024;
  const win = new BrowserWindow({ width: B, height: B, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  win.webContents.setZoomFactor?.(1);
  // 맥 아이콘은 둘레에 여백을 둔다(전체의 82%)
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden;display:grid;place-items:center;width:${B}px;height:${B}px">${svg.replace('<svg ', `<svg width="${B * 0.82}" height="${B * 0.82}" style="display:block" `)}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 600));
  const base = (await win.webContents.capturePage()).resize({ width: B, height: B, quality: 'best' });
  const parts = KINDS.map(([type, s]) => {
    const png = (s === B ? base : base.resize({ width: s, height: s, quality: 'best' })).toPNG();
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([head, png]);
  });
  const body = Buffer.concat(parts), top = Buffer.alloc(8);
  top.write('icns', 0, 'latin1');
  top.writeUInt32BE(body.length + 8, 4);
  fs.writeFileSync(path.join(root, 'build', 'icon.icns'), Buffer.concat([top, body]));
  console.log('icns', body.length + 8);
  app.exit(0);
});
