// 넘김 — 맥용 묶음. node pack-mac.mjs [arm64|x64 …]
// 윈도우에서 만든다: 맥용 Electron 압축 파일을 풀지 않고(심볼릭 링크 · 실행 권한이 깨지므로) 압축 안에서 이름을 바꾸고 우리 파일을 더한다
// 먼저 node pack.mjs --app-only 로 release/넘김/resources/app 을 새로 만들어 둔다. 서명은 하지 않는다(README 「맥」)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const EV = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/electron/package.json'), 'utf8')).version;
const SRC = `https://github.com/electron/electron/releases/download/v${EV}`;
const cache = path.join(root, 'release', 'cache');
const appDir = path.join(root, 'release', '넘김', 'resources', 'app');
const APP = 'Neomgim.app';
const BUNDLE_ID = 'io.github.peripheral7.neomgim';
const DROP = ['Electron.app/Contents/Resources/default_app.asar', 'Electron.app/Contents/Info.plist', 'Electron.app/Contents/Resources/electron.icns'];
const UNIX_FILE = ((0o100644 << 16) >>> 0), MADE_BY_UNIX = (3 << 8) | 20;

async function fetchTo(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}
// 받은 파일은 Electron 이 올린 SHA-256 과 맞아야 쓴다
async function electronZip(arch) {
  fs.mkdirSync(cache, { recursive: true });
  const name = `electron-v${EV}-darwin-${arch}.zip`, file = path.join(cache, name), sums = path.join(cache, `SHASUMS256-${EV}.txt`);
  if (!fs.existsSync(sums)) await fetchTo(`${SRC}/SHASUMS256.txt`, sums);
  const want = fs.readFileSync(sums, 'utf8').split('\n').find((l) => l.trim().endsWith('*' + name) || l.trim().endsWith(' ' + name))?.split(/\s+/)[0];
  if (!want) throw new Error('SHA 목록에 없음: ' + name);
  const ok = () => fs.existsSync(file) && crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') === want;
  if (!ok()) { console.log('받는 중:', name); await fetchTo(`${SRC}/${name}`, file); }
  if (!ok()) throw new Error('SHA-256 이 맞지 않음: ' + name);
  return fs.readFileSync(file);
}

// 압축 파일의 가운데 목록 읽기
function readZip(buf) {
  let e = buf.length - 22;
  while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip 끝을 찾지 못함');
  const count = buf.readUInt16LE(e + 10);
  let at = buf.readUInt32LE(e + 16);
  if (count === 0xffff || at === 0xffffffff) throw new Error('zip64 는 다루지 않음');
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('가운데 목록이 깨짐');
    const n = buf.readUInt16LE(at + 28), x = buf.readUInt16LE(at + 30), c = buf.readUInt16LE(at + 32);
    const en = {
      madeBy: buf.readUInt16LE(at + 4), flags: buf.readUInt16LE(at + 8), method: buf.readUInt16LE(at + 10), time: buf.readUInt16LE(at + 12), date: buf.readUInt16LE(at + 14),
      crc: buf.readUInt32LE(at + 16), csize: buf.readUInt32LE(at + 20), usize: buf.readUInt32LE(at + 24), attr: buf.readUInt32LE(at + 38), local: buf.readUInt32LE(at + 42),
      name: buf.toString('utf8', at + 46, at + 46 + n),
    };
    const ln = buf.readUInt16LE(en.local + 26), lx = buf.readUInt16LE(en.local + 28);
    en.data = buf.subarray(en.local + 30 + ln + lx, en.local + 30 + ln + lx + en.csize);
    out.push(en);
    at += 46 + n + x + c;
  }
  return out;
}
const inflate = (en) => (en.method === 8 ? zlib.inflateRawSync(en.data) : Buffer.from(en.data));
function fresh(name, data) {
  const packed = zlib.deflateRawSync(data, { level: 9 });
  const small = packed.length < data.length;
  return { madeBy: MADE_BY_UNIX, flags: 0x800, method: small ? 8 : 0, time: 0, date: (46 << 9) | (12 << 5) | 18, crc: zlib.crc32(data), csize: small ? packed.length : data.length, usize: data.length, attr: UNIX_FILE, name, data: small ? packed : data };
}
function writeZip(entries, file) {
  const fd = fs.openSync(file, 'w');
  const central = [];
  let off = 0;
  for (const en of entries) {
    const name = Buffer.from(en.name, 'utf8'), flags = en.flags & ~8; // 크기를 머리에 적으므로 뒤따르는 크기 표는 없앤다
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(flags, 6); h.writeUInt16LE(en.method, 8); h.writeUInt16LE(en.time, 10); h.writeUInt16LE(en.date, 12);
    h.writeUInt32LE(en.crc, 14); h.writeUInt32LE(en.csize, 18); h.writeUInt32LE(en.usize, 22); h.writeUInt16LE(name.length, 26);
    fs.writeSync(fd, h); fs.writeSync(fd, name); if (en.data.length) fs.writeSync(fd, en.data);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(en.madeBy, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(en.method, 10); c.writeUInt16LE(en.time, 12); c.writeUInt16LE(en.date, 14);
    c.writeUInt32LE(en.crc, 16); c.writeUInt32LE(en.csize, 20); c.writeUInt32LE(en.usize, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(en.attr, 38); c.writeUInt32LE(off, 42);
    central.push(c, name);
    off += 30 + name.length + en.data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  fs.writeSync(fd, cd); fs.writeSync(fd, end); fs.closeSync(fd);
}

function plist(xml) {
  const set = (key, val) => { const re = new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`); if (!re.test(xml)) throw new Error('Info.plist 에 없음: ' + key); xml = xml.replace(re, `$1${val}$2`); };
  set('CFBundleDisplayName', pkg.productName); set('CFBundleName', pkg.productName); set('CFBundleIdentifier', BUNDLE_ID);
  set('CFBundleIconFile', 'neomgim.icns'); set('CFBundleShortVersionString', pkg.version); set('CFBundleVersion', pkg.version);
  const docs = `<key>CFBundleDocumentTypes</key><array><dict><key>CFBundleTypeName</key><string>PDF</string><key>CFBundleTypeRole</key><string>Viewer</string><key>LSHandlerRank</key><string>Alternate</string><key>LSItemContentTypes</key><array><string>com.adobe.pdf</string></array><key>CFBundleTypeExtensions</key><array><string>pdf</string></array></dict></array>`;
  return xml.replace(/<dict>/, `<dict>\n${docs}`);
}
function* walk(dir, rel = '') {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${d.name}` : d.name;
    if (d.isDirectory()) yield* walk(path.join(dir, d.name), r); else yield [r, path.join(dir, d.name)];
  }
}

const archs = process.argv.slice(2).filter((a) => ['arm64', 'x64'].includes(a));
if (!fs.existsSync(path.join(appDir, 'main.js'))) throw new Error('먼저 node pack.mjs --app-only');
if (JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8')).version !== pkg.version) throw new Error('release/넘김 의 판이 옛것. 먼저 node pack.mjs --app-only');
for (const arch of archs.length ? archs : ['arm64', 'x64']) {
  const src = readZip(await electronZip(arch));
  const info = src.find((e) => e.name === 'Electron.app/Contents/Info.plist');
  const out = src.filter((e) => !DROP.includes(e.name)).map((e) => ({ ...e, name: e.name.replace(/^Electron\.app\//, APP + '/') }));
  out.push(fresh(`${APP}/Contents/Info.plist`, Buffer.from(plist(inflate(info).toString('utf8')), 'utf8')));
  out.push(fresh(`${APP}/Contents/Resources/neomgim.icns`, fs.readFileSync(path.join(root, 'build', 'icon.icns'))));
  let n = 0;
  for (const [rel, abs] of walk(appDir)) { out.push(fresh(`${APP}/Contents/Resources/app/${rel}`, fs.readFileSync(abs))); n++; }
  const file = path.join(root, 'release', `Neomgim-${pkg.version}-mac-${arch}.zip`);
  writeZip(out, file);
  console.log('맥 묶음:', file, Math.round(fs.statSync(file).size / 1048576) + 'MB', `(Electron ${src.length}개 + 우리 ${n + 2}개)`);
}
