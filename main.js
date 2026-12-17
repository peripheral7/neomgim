// 넘김 — 메인 프로세스
const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const ROOT = __dirname;
const RECENT_MAX = 12;
const MAX_PDF_BYTES = 1024 * 1024 * 1024;

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

const userDir = () => app.getPath('userData');
const docsDir = () => path.join(userDir(), 'docs');
const recentFile = () => path.join(userDir(), 'recent.json');
const hashOf = (p) => crypto.createHash('sha1').update(path.resolve(p).toLowerCase()).digest('hex');
const ocrFile = (p) => path.join(docsDir(), hashOf(p) + '.ocr.json');
const docFile = (p) =>
  path.join(docsDir(), crypto.createHash('sha1').update(path.resolve(p).toLowerCase()).digest('hex') + '.json');

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('readJson', file, e.message);
    return fallback;
  }
}
async function writeJson(file, data) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await fsp.writeFile(tmp, JSON.stringify(data));
  await fsp.rename(tmp, file);
}

const isPdfArg = (a) => typeof a === 'string' && /\.pdf$/i.test(a) && !a.startsWith('--');
const fileFromArgv = (argv) => argv.slice(1).find(isPdfArg) || null;

// 표시를 PDF 에 넣기: 좌표는 PDF 단위
const HL_OPACITY = 0.45;
const NOTE_SIZE = 20;
function svgPath(pts) {
  const f = (v) => Math.round(v * 100) / 100;
  let d = `M${f(pts[0])} ${f(-pts[1])}`;
  if (pts.length < 4) return d + 'l0.01 0';
  if (pts.length === 4) return d + `L${f(pts[2])} ${f(-pts[3])}`;
  for (let i = 2; i < pts.length - 2; i += 2) {
    d += `Q${f(pts[i])} ${f(-pts[i + 1])} ${f((pts[i] + pts[i + 2]) / 2)} ${f(-(pts[i + 1] + pts[i + 3]) / 2)}`;
  }
  return d + `L${f(pts[pts.length - 2])} ${f(-pts[pts.length - 1])}`;
}
async function markPdf(bytes, payload) {
  const { PDFDocument, rgb, degrees, BlendMode, LineCapStyle, PDFHexString } = require('pdf-lib');
  const doc = await PDFDocument.load(bytes);
  const hex = (c) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
  for (const [k, it] of Object.entries(payload.pages || {})) {
    const page = doc.getPage(+k - 1);
    for (const s of it.strokes || []) {
      const hl = s.t === 'hl';
      page.drawSvgPath(svgPath(s.pts), {
        x: 0, y: 0, borderColor: hex(s.c), borderWidth: s.w,
        borderOpacity: hl ? HL_OPACITY : 1,
        blendMode: hl ? BlendMode.Multiply : BlendMode.Normal,
        borderLineCap: hl ? LineCapStyle.Butt : LineCapStyle.Round,
      });
    }
    for (const n of it.notes || []) {
      page.drawRectangle({ x: n.x, y: n.y - NOTE_SIZE, width: NOTE_SIZE, height: NOTE_SIZE, color: rgb(1, 0.84, 0.04), borderColor: rgb(0.45, 0.36, 0), borderWidth: 0.75 });
      const ref = doc.context.register(doc.context.obj({
        Type: 'Annot', Subtype: 'Text', Name: 'Note', F: 4, Open: false,
        Rect: [n.x, n.y - NOTE_SIZE, n.x + NOTE_SIZE, n.y],
        C: [1, 0.84, 0.04],
        Contents: PDFHexString.fromText(n.text),
      }));
      page.node.addAnnot(ref);
    }
    if (it.rot) page.setRotation(degrees((page.getRotation().angle + it.rot) % 360));
  }
  return doc.save();
}

// 창마다 열 파일
const pending = new Map();

function createWindow(file) {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 760,
    minHeight: 400,
    frame: false,
    show: false,
    backgroundColor: '#0d0d0f',
    icon: path.join(ROOT, 'app', 'icon.png'),
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  pending.set(win.webContents.id, file ? path.resolve(file) : null);
  win.once('ready-to-show', () => win.show());
  const send = (ch, v) => !win.isDestroyed() && win.webContents.send(ch, v);
  win.on('enter-full-screen', () => send('fullscreen', true));
  win.on('leave-full-screen', () => send('fullscreen', false));
  win.on('maximize', () => send('maximized', true));
  win.on('unmaximize', () => send('maximized', false));
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://local/')) e.preventDefault();
  });
  win.loadURL('app://local/app/shell.html');
  return win;
}

const winOf = (e) => BrowserWindow.fromWebContents(e.sender);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // 둘째 실행: 켜져 있는 창에 탭으로
  app.on('second-instance', (_e, argv) => {
    const file = fileFromArgv(argv);
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (!win) { createWindow(file); return; }
    if (win.isMinimized()) win.restore();
    win.focus();
    if (file) win.webContents.send('open-file', path.resolve(file));
  });

  app.whenReady().then(() => {
    protocol.handle('app', (req) => {
      const u = new URL(req.url);
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      const abs = path.resolve(ROOT, rel);
      if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return new Response('forbidden', { status: 403 });
      return net.fetch(pathToFileURL(abs).toString());
    });

    ipcMain.handle('initial-file', (e) => pending.get(e.sender.id) || null);

    ipcMain.handle('pick-file', async (e) => {
      const r = await dialog.showOpenDialog(winOf(e), {
        properties: ['openFile'],
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      return r.canceled ? null : r.filePaths[0];
    });

    ipcMain.handle('read-pdf', async (_e, p) => {
      if (!isPdfArg(p)) throw new Error('PDF 파일이 아니에요');
      const st = await fsp.stat(p);
      if (st.size > MAX_PDF_BYTES) throw new Error('파일이 너무 커요');
      const buf = await fsp.readFile(p);
      const recent = (await readJson(recentFile(), [])).filter((r) => r.path !== p);
      recent.unshift({ path: p, at: Date.now() });
      await writeJson(recentFile(), recent.slice(0, RECENT_MAX));
      return { data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength), name: path.basename(p), path: p };
    });

    ipcMain.handle('recent', async () => {
      const list = await readJson(recentFile(), []);
      return list.filter((r) => fs.existsSync(r.path)).map((r) => ({ ...r, name: path.basename(r.path), dir: path.dirname(r.path) }));
    });

    ipcMain.handle('doc-get', (_e, p) => readJson(docFile(p), null));
    ipcMain.handle('doc-set', (_e, p, data) => writeJson(docFile(p), { ...data, path: p }));

    ipcMain.handle('ocr-get', (_e, p) => readJson(ocrFile(p), {}));
    ipcMain.handle('ocr-set', (_e, p, data) => writeJson(ocrFile(p), data));

    ipcMain.handle('save-marked', async (e, src, payload) => {
      if (!isPdfArg(src)) throw new Error('PDF 파일이 아니에요');
      const base = path.join(path.dirname(src), path.basename(src).replace(/\.pdf$/i, '') + '-표시.pdf');
      const r = await dialog.showSaveDialog(winOf(e), { defaultPath: base, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled || !r.filePath) return { canceled: true };
      if (path.resolve(r.filePath).toLowerCase() === path.resolve(src).toLowerCase()) return { error: 'same' };
      const out = await markPdf(await fsp.readFile(src), payload);
      await fsp.writeFile(r.filePath, out);
      return { path: r.filePath };
    });

    ipcMain.handle('win', (e, action, arg) => {
      const w = winOf(e);
      if (!w) return;
      if (action === 'min') w.minimize();
      else if (action === 'max') w.isMaximized() ? w.unmaximize() : w.maximize();
      else if (action === 'close') w.close();
      else if (action === 'fullscreen') w.setFullScreen(arg == null ? !w.isFullScreen() : !!arg);
      else if (action === 'new') createWindow(arg || null);
      else if (action === 'title') w.setTitle(String(arg || '넘김'));
      else if (action === 'state') return { fullscreen: w.isFullScreen(), maximized: w.isMaximized() };
    });

    createWindow(fileFromArgv(process.argv));
  });

  app.on('window-all-closed', () => app.quit());
}
