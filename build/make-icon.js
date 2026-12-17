// 아이콘 만들기: electron build/make-icon.js
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'app', 'icon.svg'), 'utf8');
const SIZES = [16, 24, 32, 48, 64, 256];
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const B = 256;
  const win = new BrowserWindow({ width: B, height: B, show: false, frame: false, transparent: true, useContentSize: true, webPreferences: { offscreen: true } });
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${svg.replace('<svg ', `<svg width="${B}" height="${B}" style="display:block" `)}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 500));
  const base = (await win.webContents.capturePage()).resize({ width: B, height: B, quality: 'best' });
  const pngs = SIZES.map((s) => (s === B ? base : base.resize({ width: s, height: s, quality: 'best' })).toPNG());
  fs.writeFileSync(path.join(root, 'app', 'icon.png'), pngs[pngs.length - 1]);
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach((p, i) => {
    const o = 6 + 16 * i, s = SIZES[i];
    head.writeUInt8(s === 256 ? 0 : s, o);
    head.writeUInt8(s === 256 ? 0 : s, o + 1);
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(p.length, o + 8);
    head.writeUInt32LE(off, o + 12);
    off += p.length;
  });
  fs.writeFileSync(path.join(__dirname, 'icon.ico'), Buffer.concat([head, ...pngs]));
  app.exit(0);
});
