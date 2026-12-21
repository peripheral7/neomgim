// 실행 파일 묶기: npm run pack → release/넘김/Neomgim.exe
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'node_modules', 'electron', 'dist');
// --out=<폴더>: 넘김이 켜져 있어 release/넘김 을 못 덮어쓸 때
const outName = process.argv.find((x) => x.startsWith('--out='))?.slice(6) || '넘김';
const out = path.join(root, 'release', outName);
const appDir = path.join(out, 'resources', 'app');
const EXE = 'Neomgim.exe';
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

const cp = (rel, opt = {}) => fs.cpSync(path.join(root, rel), path.join(appDir, rel), { recursive: true, ...opt });

// --app-only: 넘김이 켜져 있어도 화면 · 코드만 바꿈(다시 켜면 반영)
const appOnly = process.argv.includes('--app-only');
if (!appOnly) {
  fs.mkdirSync(out, { recursive: true });
  fs.cpSync(dist, out, { recursive: true, force: true });
  fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });
  if (fs.existsSync(path.join(out, 'electron.exe'))) fs.renameSync(path.join(out, 'electron.exe'), path.join(out, EXE));
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: pkg.main }, null, 2));
for (const f of ['main.js', 'preload.js', 'convert.js', 'app', 'tessdata']) cp(f);
fs.copyFileSync(path.join(root, 'build', 'hwp-automation.ps1'), path.join(appDir, 'hwp-automation.ps1')); // convert.js 가 부름
for (const f of ['tesseract.js/dist/tesseract.esm.min.js', 'tesseract.js/dist/worker.min.js', 'tesseract.js/LICENSE.md', 'tesseract.js-core']) cp('node_modules/' + f);
for (const f of ['pdf-lib', 'pako', 'tslib', '@pdf-lib', 'parse5', 'entities']) cp('node_modules/' + f);
const PJ = 'node_modules/pdfjs-dist/';
for (const f of ['build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'cmaps', 'standard_fonts', 'wasm', 'iccs', 'web/pdf_viewer.css', 'web/images', 'LICENSE']) cp(PJ + f);
cp('node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2');

const ico = path.join(root, 'build', 'icon.ico');
const rcedit = path.join(root, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe');
const args = [path.join(out, EXE),
  '--set-version-string', 'FileDescription', '넘김',
  '--set-version-string', 'ProductName', '넘김',
  '--set-version-string', 'OriginalFilename', EXE,
  '--set-file-version', pkg.version, '--set-product-version', pkg.version];
if (fs.existsSync(ico)) args.push('--set-icon', ico);
if (!appOnly) execFileSync(rcedit, args, { stdio: 'inherit' });
for (const f of ['install.cmd', 'install.ps1', 'printer.ps1', 'hwp-automation.ps1']) fs.copyFileSync(path.join(root, 'build', f), path.join(out, f));
console.log('묶음:', path.join(out, EXE));

if (process.argv.includes('--zip')) {
  const zip = path.join(root, 'release', `Neomgim-${pkg.version}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${out}\\*' -DestinationPath '${zip}' -CompressionLevel Optimal`], { stdio: 'inherit' });
  console.log('압축:', zip, Math.round(fs.statSync(zip).size / 1048576) + 'MB');
}
