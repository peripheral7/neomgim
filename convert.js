// 넘김 — 합치기 · 바꾸기 (메인 프로세스). Word · 한글은 이 PC 에 깔린 프로그램을 COM 으로 부른다
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const KINDS = {
  pdf: ['pdf'],
  word: ['docx', 'doc', 'rtf', 'odt'],
  hwp: ['hwp', 'hwpx'],
  image: ['png', 'jpg', 'jpeg'],
};
const ALL_EXTS = Object.values(KINDS).flat();
const extOf = (p) => path.extname(String(p || '')).slice(1).toLowerCase();
const kindOf = (p) => Object.keys(KINDS).find((k) => KINDS[k].includes(extOf(p))) || null;
const TARGETS = ['pdf', 'docx', 'hwpx', 'hwp'];

const OFFICE_MS = 180000; // 한 파일 한도
const CAPS_MS = 20000;
const WORD_PDF = 17, WORD_DOCX = 16, WORD_HTML = 10; // wdFormat(10 = 걸러낸 HTML)
const HWP_SAVE = { pdf: 'PDF', hwp: 'HWP', hwpx: 'HWPX', htm: 'HTML' };
const PX_TO_PT = 0.75; // 그림 96dpi → pt
const PAGE_MAX_PT = 14400; // PDF 쪽 한 변 한도

const CONV_ROOT = path.join(os.tmpdir(), 'neomgim-conv');
const fail = (code, message) => Object.assign(new Error(message), { code });

// ── PowerShell ──
const PS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
function runPs(script, env = {}, ms = OFFICE_MS) {
  const enc = Buffer.from(script, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    execFile(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc],
      { env: { ...process.env, ...env }, timeout: ms, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) { err.stdout = String(stdout); err.stderr = String(stderr); reject(err); }
        else resolve(String(stdout).trim());
      });
  });
}

// 시간이 넘어 끊긴 작업의 Word · 한글 정리: 그 작업 뒤에 자동화로 뜬 것만
const KILL_PS = `
$t = [datetime]::Parse($env:NK_T)
Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'WINWORD.EXE' -or $_.Name -eq 'Hwp.exe') -and $_.CommandLine -match 'Automation|Embedding' -and $_.CreationDate -ge $t } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;

const CAPS_PS = `
$w = [bool][type]::GetTypeFromProgID('Word.Application')
$h = [bool][type]::GetTypeFromProgID('HWPFrame.HwpObject')
$n = [bool](@("\${env:ProgramFiles(x86)}\\HNC", "$env:ProgramFiles\\HNC") | Where-Object { Test-Path $_ })
'{"word":' + $w.ToString().ToLower() + ',"hwp":' + $h.ToString().ToLower() + ',"hancom":' + $n.ToString().ToLower() + '}'`;

// PDF 를 열 때 뜨는 「PDF 를 변환합니다」 알림은 숨은 창에서 작업을 멈추게 하므로 끈다
const WORD_PS = `
$ErrorActionPreference = 'Stop'
if ($env:NK_IN -match '\\.pdf$') { try { New-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Office\\16.0\\Word\\Options' -Name DisableConvertPdfWarning -PropertyType DWord -Value 1 -Force | Out-Null } catch {} }
$w = New-Object -ComObject Word.Application
$w.Visible = $false
$w.DisplayAlerts = 0
try { $w.AutomationSecurity = 3 } catch {}
try { $w.Options.UpdateLinksAtOpen = $false } catch {}
try {
  $d = $w.Documents.Open($env:NK_IN, $false, $true, $false)
  if ($env:NK_IN -match '\\.html?$') { # HTML 의 그림 연결을 문서 안으로
    foreach ($s in @($d.InlineShapes) + @($d.Shapes)) { try { if ($s.LinkFormat) { $s.LinkFormat.SavePictureWithDocument = $true; $s.LinkFormat.BreakLink() } } catch {} }
  }
  if ([int]$env:NK_FMT -eq ${WORD_HTML}) { try { $d.WebOptions.Encoding = 65001 } catch {} } # HTML 은 UTF-8 로
  if ([int]$env:NK_FMT -eq ${WORD_PDF}) { $d.ExportAsFixedFormat($env:NK_OUT, ${WORD_PDF}) } else { $d.SaveAs2($env:NK_OUT, [int]$env:NK_FMT) }
  $d.Close(0)
} finally { $w.Quit() }
'ok'`;

// 한글: 한글 · 한글 문서(hwp · hwpx) · PDF 저장과 HTML 열고 저장만 자동화로 된다(docx · rtf 는 한컴 보안 모듈이 막음)
// 한글의 파일 접근 허용 창은 끄지 않는다(보안 모듈 등록 안 함)
const HWP_PS = `
$ErrorActionPreference = 'Stop'
$h = New-Object -ComObject HWPFrame.HwpObject
try { $h.XHwpWindows.Item(0).Visible = $false } catch {}
try {
  if (-not $h.Open($env:NK_IN, $env:NK_INFMT, 'forceopen:true')) { throw 'open failed' }
  if (-not $h.SaveAs($env:NK_OUT, $env:NK_FMT, '')) { throw 'save failed' }
} finally { try { $h.Clear(1) } catch {}; $h.Quit() }
'ok'`;

// 한글 등록: 관리자 권한 없이 이 사용자에게만(build/hwp-automation.ps1, 묶음에서는 앱 폴더)
const HWP_REG_FILE = [path.join(__dirname, 'hwp-automation.ps1'), path.join(__dirname, 'build', 'hwp-automation.ps1')].find((p) => fs.existsSync(p));
const HWP_REG_MS = 60000;

let capsP = null;
function caps() {
  if (process.platform !== 'win32') return Promise.resolve({ word: false, hwp: false });
  capsP ||= runPs(CAPS_PS, {}, CAPS_MS).then((s) => JSON.parse(s.split(/\r?\n/).pop())).catch((e) => { console.error('conv caps', e.message); capsP = null; return { word: false, hwp: false }; });
  return capsP;
}

// Word · 한글은 한 번에 하나씩
let queue = Promise.resolve();
function office(script, env) {
  const run = queue.then(async () => {
    const start = new Date(Date.now() - 2000).toISOString();
    try {
      await runPs(script, env);
    } catch (e) {
      if (e.killed || e.signal) {
        await runPs(KILL_PS, { NK_T: start }, CAPS_MS).catch(() => {});
        throw fail('timeout', '시간이 너무 오래 걸려 멈췄어요');
      }
      const msg = `${e.stderr || ''} ${e.stdout || ''}`;
      if (/80040154|REGDB_E_CLASSNOTREG|클래스가 등록되지/i.test(msg)) throw fail('no-app', '이 PC 에서 그 프로그램을 부를 수 없어요');
      console.error('conv office', msg.slice(0, 600));
      throw fail('office', '바꾸지 못했어요');
    }
  });
  queue = run.catch(() => {});
  return run;
}

// 처음 한글이 필요할 때 한 번 등록(켜져 있는 동안 한 번만)
let hwpRegP = null;
function registerHwp() {
  hwpRegP ||= new Promise((resolve) => {
    if (!HWP_REG_FILE) return resolve('fail');
    execFile(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', HWP_REG_FILE, '-Quiet'],
      { timeout: HWP_REG_MS, windowsHide: true }, (err, stdout) => {
        if (err) console.error('hwp reg', err.message);
        capsP = null;
        resolve(String(stdout || '').trim().split(/\r?\n/).pop() || 'fail');
      });
  });
  return hwpRegP;
}

async function needCaps(which) {
  let c = await caps();
  if (which === 'word' && !c.word) throw fail('no-word', 'Word 가 있어야 해요');
  if (which !== 'hwp' || c.hwp) return;
  if (!c.hancom) throw fail('no-hwp', '한컴오피스 한글이 없어요');
  await registerHwp();
  c = await caps();
  if (!c.hwp) throw fail('no-hwp', '한글 자동화를 켜지 못했어요');
}

// 작업 폴더: 원본은 영문 이름 사본으로 연다(긴 · 한글 경로 문제와 Word 의 「지난번 오류」 물음을 피함)
async function workDir() {
  const dir = path.join(CONV_ROOT, crypto.randomBytes(6).toString('hex'));
  await fsp.mkdir(dir, { recursive: true });
  return dir;
}
const rmDir = (dir) => fsp.rm(dir, { recursive: true, force: true }).catch(() => {});

async function wordTo(src, out, fmt) {
  await needCaps('word');
  await office(WORD_PS, { NK_IN: src, NK_OUT: out, NK_FMT: String(fmt) });
  if (!fs.existsSync(out)) throw fail('office', '바꾸지 못했어요');
}
async function hwpTo(src, out, target) {
  await needCaps('hwp');
  await office(HWP_PS, { NK_IN: src, NK_INFMT: extOf(src) === 'htm' ? 'HTML' : '', NK_OUT: out, NK_FMT: HWP_SAVE[target] });
  if (!fs.existsSync(out)) throw fail('office', '바꾸지 못했어요');
}

// 중간 HTML 정리: 이 작업 폴더 안 파일이 아닌 주소(\\서버 · http · 다른 경로)는 지운다
// 남겨 두면 다음 프로그램이 열면서 바깥에 접속한다(윈도우 로그인 정보가 새어 나갈 수 있음)
// parse5 로 읽어 다시 쓰므로 다음 프로그램이 보는 값 = 검사한 값. 애매하면 지운다
// 한글은 그림을 file:///C:\…\작업폴더\PIC….png 꼴 절대 경로로 쓰므로, 무작위 작업 폴더 이름이 든 드라이브 경로는 남긴다
const LINK_ATTR = new Set(['src', 'href', 'lowsrc', 'dynsrc', 'background', 'data', 'poster', 'codebase', 'action', 'formaction',
  'srcset', 'longdesc', 'cite', 'usemap', 'profile', 'manifest', 'archive', 'classid', 'ping', 'icon', 'o:href', 'xlink:href', 'v:src']);
const DROP_TAG = new Set(['script', 'iframe', 'object', 'embed', 'applet', 'frame', 'frameset', 'base', 'link', 'meta', 'xml',
  'import', 'template', 'noscript', 'form', 'svg', 'math', 'audio', 'video', 'source', 'track', 'portal', 'bgsound', 'param',
  'xmp', 'noembed', 'noframes', 'plaintext', 'listing']); // 날글 요소(style 밖)는 통째로
const REL_PATH = /^[A-Za-z0-9_][A-Za-z0-9._\- /]*$/; // 글자 · 숫자 · . _ - 공백 / 만
const WORK_PATH = /^(file:\/\/\/)?[A-Za-z]:[\\/][^\0-\x1f"'<>&%`|*?]*$/;
const hasDotDot = (v) => /(^|[\\/])\.\.([\\/]|$)/.test(v);
const isLocalRel = (v) => REL_PATH.test(v) && !hasDotDot(v);
const isInWork = (v, work) => !!work && WORK_PATH.test(v) && !hasDotDot(v)
  && v.replace(/\//g, '\\').toLowerCase().includes(`\\neomgim-conv\\${work.toLowerCase()}\\`);
const isWebLink = (v) => /^(https?:\/\/|mailto:)[^\0-\x20\\"'<>`]*$/i.test(v);
const looksLikeRef = (v) => /^\s*(\\\\|\/\/|[a-z][a-z0-9+.-]*:)/i.test(v);

// CSS: 주석을 빼고 이스케이프(\B9D1 등)를 풀어 그 글을 검사하고 그대로 쓴다. 풀고도 역슬래시가 남으면 버림
// url() 은 안전한 꼴만 남기고, 그 밖의 바깥을 부르는 구문이 남으면 버림
const URL_TOKEN = /url\(\s*(["']?)([^"'()\s]*)\1\s*\)/gi;
const CSS_FETCH = /url\s*\(|image-set|image\s*\(|cross-fade|element\s*\(|expression|behavior|binding|@import|@namespace/i;
function cleanCss(css, ok) {
  const s = String(css).replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\([^\n\r\f0-9a-fA-F])/g, (_m, hex, ch) => (hex ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff) || 0xfffd) : ch));
  if (/[\\<>\u0000]/.test(s) || s.includes('/*')) return null; // 풀고 나서 꺾쇠가 생기면 </style> 로 빠져나갈 수 있음
  const kept = [];
  const out = s.replace(URL_TOKEN, (m, _q, u) => { if (!ok(u)) return 'none'; kept.push(m); return `\u0000${kept.length - 1}\u0000`; });
  if (CSS_FETCH.test(out)) return null;
  return out.replace(/\u0000(\d+)\u0000/g, (_m, i) => kept[+i]);
}

let parse5P = null;
// work = neomgim-conv 아래 작업 폴더(무작위 이름)
async function sanitizeHtml(html, work = '') {
  parse5P ||= import('parse5');
  const { parse, serialize } = await parse5P;
  const ok = (v) => isLocalRel(v) || isInWork(v, work);
  const doc = parse(html);
  const walk = (node) => {
    node.childNodes = (node.childNodes || []).filter((c) => {
      if (c.nodeName === '#comment' || c.nodeName === '#documentType') return false;
      if (c.tagName && DROP_TAG.has(c.tagName.toLowerCase())) return false;
      if (c.tagName === 'style') {
        const css = cleanCss((c.childNodes || []).map((t) => t.value || '').join(''), ok);
        if (css === null) return false;
        c.childNodes = [{ nodeName: '#text', value: css, parentNode: c }];
        return true;
      }
      if (c.attrs) {
        const isA = c.tagName === 'a';
        c.attrs = c.attrs.filter((a) => {
          const name = (a.prefix ? `${a.prefix}:` : '') + a.name.toLowerCase();
          const v = a.value.trim();
          if (name.startsWith('on')) return false;
          if (name === 'style') { const css = cleanCss(v, ok); if (css === null) return false; a.value = css; return true; }
          if (name === 'srcset') return false;
          if (LINK_ATTR.has(name) || LINK_ATTR.has(a.name.toLowerCase())) return ok(v) || (isA && name === 'href' && isWebLink(v));
          return !looksLikeRef(v);
        });
      }
      if (c.content) walk(c.content);
      if (c.childNodes) walk(c);
      return true;
    });
  };
  walk(doc);
  const out = serialize(doc);
  const head = '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">';
  return /<head>/i.test(out) ? out.replace(/<head>/i, `<head>${head}`) : head + out;
}

// 파일의 글자 짜임(BOM · meta charset)대로 읽고, 정리한 글은 UTF-8 로 쓴다
function decodeHtml(buf) {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return new TextDecoder('utf-8').decode(buf.subarray(3));
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  if (buf.includes(0)) throw fail('office', '바꾸지 못했어요'); // 알 수 없는 짜임
  const m = /charset\s*=\s*["']?([\w.:-]+)/i.exec(buf.subarray(0, 4096).toString('latin1'));
  let label = m ? m[1] : 'utf-8';
  try { new TextDecoder(label); } catch { label = 'euc-kr'; }
  return new TextDecoder(label).decode(buf);
}
async function sanitizeHtmlFile(file) {
  const html = decodeHtml(await fsp.readFile(file));
  const clean = await sanitizeHtml(html, path.relative(CONV_ROOT, path.dirname(file)));
  await fsp.writeFile(file, clean, 'utf8'); // BOM 없이(한글이 글자로 읽음), meta 에 utf-8
}

async function imageToPdf(file) {
  const { PDFDocument } = require('pdf-lib');
  const bytes = await fsp.readFile(file);
  const doc = await PDFDocument.create();
  const img = extOf(file) === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const k = Math.min(PX_TO_PT, PAGE_MAX_PT / Math.max(img.width, img.height));
  const w = img.width * k, h = img.height * k;
  doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  return doc.save();
}

// src 를 dir 안의 target 파일로. 돌려주는 값 = 만든 파일
async function convertIn(dir, src, target) {
  const kind = kindOf(src), ext = extOf(src);
  if (!kind) throw fail('type', '바꿀 수 없는 파일이에요');
  if (ext === target) throw fail('same', '이미 그 형식이에요');
  const inp = path.join(dir, 'in.' + ext);
  await fsp.copyFile(src, inp);
  const out = path.join(dir, 'out.' + target);
  const mid = path.join(dir, 'mid.htm');
  if (kind === 'image') {
    if (target !== 'pdf') throw fail('type', '그림은 PDF 로만 바꿔요');
    await fsp.writeFile(out, await imageToPdf(inp));
  } else if (kind === 'hwp') {
    if (target === 'docx') { // 한글 → HTML → Word
      await needCaps('word');
      await hwpTo(inp, mid, 'htm');
      await sanitizeHtmlFile(mid);
      await wordTo(mid, out, WORD_DOCX);
    } else await hwpTo(inp, out, target);
  } else if (target === 'hwp' || target === 'hwpx') { // Word · PDF → HTML(Word) → 한글
    await needCaps('hwp');
    await wordTo(inp, mid, WORD_HTML);
    await sanitizeHtmlFile(mid);
    await hwpTo(mid, out, target);
  } else if (target === 'pdf') await wordTo(inp, out, WORD_PDF);
  else await wordTo(inp, out, WORD_DOCX);
  return out;
}

// 원본 옆에 같은 이름으로. 있으면 「이름 (2)」
function freeName(dir, base, ext) {
  for (let i = 1; ; i++) {
    const p = path.join(dir, `${base}${i > 1 ? ` (${i})` : ''}.${ext}`);
    if (!fs.existsSync(p)) return p;
  }
}

function checkSrc(src) {
  if (typeof src !== 'string' || !kindOf(src)) throw fail('type', '바꿀 수 없는 파일이에요');
  if (!fs.existsSync(src)) throw fail('missing', '파일을 찾지 못했어요');
}

async function convertFile(src, target) {
  checkSrc(src);
  if (!TARGETS.includes(target)) throw fail('type', '바꿀 수 없는 형식이에요');
  const dir = await workDir();
  try {
    const made = await convertIn(dir, src, target);
    const dest = freeName(path.dirname(src), path.basename(src, path.extname(src)), target);
    await fsp.copyFile(made, dest);
    return dest;
  } finally { await rmDir(dir); }
}

async function pdfBytesOf(dir, src, i) {
  if (kindOf(src) === 'pdf') return fsp.readFile(src);
  const sub = path.join(dir, String(i));
  await fsp.mkdir(sub);
  return fsp.readFile(await convertIn(sub, src, 'pdf'));
}

async function mergeFiles(files, dest) {
  if (!Array.isArray(files) || files.length < 2) throw fail('few', '파일을 둘 이상 넣어 주세요');
  files.forEach(checkSrc);
  const { PDFDocument } = require('pdf-lib');
  const dir = await workDir();
  try {
    const out = await PDFDocument.create();
    for (const [i, f] of files.entries()) {
      let src;
      try { src = await PDFDocument.load(await pdfBytesOf(dir, f, i)); }
      catch (e) {
        if (e.code) throw Object.assign(e, { file: f });
        throw Object.assign(fail(/encrypt/i.test(e.message) ? 'locked' : 'bad', /encrypt/i.test(e.message) ? '암호가 걸린 PDF 예요' : '읽지 못한 PDF 예요'), { file: f });
      }
      for (const pg of await out.copyPages(src, src.getPageIndices())) out.addPage(pg);
    }
    await fsp.writeFile(dest, await out.save());
    return dest;
  } finally { await rmDir(dir); }
}

// 끌어다 놓은 문서를 보기용 PDF 로: 원본이 바뀌지 않았으면 전에 만든 것을 씀
async function viewPdf(src, cacheRoot) {
  checkSrc(src);
  if (kindOf(src) === 'pdf') return src;
  const st = await fsp.stat(src);
  const key = crypto.createHash('sha1').update(path.resolve(src).toLowerCase() + '|' + st.mtimeMs + '|' + st.size).digest('hex').slice(0, 16);
  const dest = path.join(cacheRoot, key, path.basename(src, path.extname(src)) + '.pdf');
  if (fs.existsSync(dest)) return dest;
  const dir = await workDir();
  try {
    const made = await convertIn(dir, src, 'pdf');
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    await fsp.copyFile(made, dest);
    return dest;
  } finally { await rmDir(dir); }
}

module.exports = { ALL_EXTS, KINDS, kindOf, caps, convertFile, mergeFiles, viewPdf, sanitizeHtml };
