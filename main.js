// 넘김 — 메인 프로세스
const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, safeStorage } = require('electron');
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
const libFile = () => path.join(userDir(), 'library.json');
const SUBJECT_NAME_MAX = 40, SUBJECT_MAX = 60;
const hashOf = (p) => crypto.createHash('sha1').update(path.resolve(p).toLowerCase()).digest('hex');
const aiFile = (p) => path.join(docsDir(), hashOf(p) + '.ai.json');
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
const AI_HL_OPACITY = 0.5, AI_BOX_WIDTH = 1.6, AI_BADGE_R = 5.5, AI_BADGE_FONT = 7;
async function markPdf(bytes, payload) {
  const { PDFDocument, rgb, degrees, BlendMode, LineCapStyle, PDFHexString, StandardFonts } = require('pdf-lib');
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
    const ai = it.ai;
    if (ai) {
      const bold = ai.rects?.some((r) => r.n) ? await doc.embedFont(StandardFonts.HelveticaBold) : null;
      for (const r of ai.rects || []) {
        if (r.kind === 'highlight') page.drawRectangle({ x: r.x, y: r.y, width: r.w, height: r.h, color: hex(r.c), opacity: AI_HL_OPACITY, blendMode: BlendMode.Multiply });
        else if (r.kind === 'box') page.drawRectangle({ x: r.x, y: r.y, width: r.w, height: r.h, borderColor: hex(r.c), borderWidth: AI_BOX_WIDTH });
      }
      for (const im of ai.images || []) page.drawImage(await doc.embedPng(Buffer.from(im.data, 'base64')), { x: im.x, y: im.y, width: im.w, height: im.h });
      for (const r of ai.rects || []) {
        if (!r.n) continue;
        const label = String(r.n), tw = bold.widthOfTextAtSize(label, AI_BADGE_FONT);
        page.drawCircle({ x: r.bx, y: r.by, size: AI_BADGE_R, color: hex(r.c) });
        page.drawText(label, { x: r.bx - tw / 2, y: r.by - AI_BADGE_FONT * 0.36, size: AI_BADGE_FONT, font: bold, color: rgb(0.07, 0.07, 0.07) });
      }
      for (const n of ai.stickies || []) {
        const ref = doc.context.register(doc.context.obj({
          Type: 'Annot', Subtype: 'Text', Name: 'Comment', F: 4, Open: false,
          Rect: [n.x, n.y - NOTE_SIZE, n.x + NOTE_SIZE, n.y], C: [0.25, 0.55, 1],
          Contents: PDFHexString.fromText(n.text),
        }));
        page.node.addAnnot(ref);
      }
      if (ai.extend) { // 바깥 여백: 쪽을 오른쪽으로 넓혀 메모 띠를 붙임
        const cb = page.getCropBox(), mb = page.getMediaBox();
        const right = cb.x + cb.width + ai.extend.w;
        page.drawImage(await doc.embedPng(Buffer.from(ai.extend.data, 'base64')), { x: cb.x + cb.width, y: cb.y, width: ai.extend.w, height: cb.height });
        page.setMediaBox(mb.x, mb.y, Math.max(mb.x + mb.width, right) - mb.x, mb.height);
        page.setCropBox(cb.x, cb.y, cb.width + ai.extend.w, cb.height);
      }
    }
    if (it.rot) page.setRotation(degrees((page.getRotation().angle + it.rot) % 360));
  }
  return doc.save();
}

// ── AI(Claude API): 키는 여기서만 다루고 화면에는 주지 않는다 ──
const AI_BASE = (!app.isPackaged && process.env.NK_AI_BASE) || 'https://api.anthropic.com'; // 시험 때만 바꿈
const AI_VERSION = '2026-10-21';
const AI_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2'];
const AI_MAX_TOKENS_CAP = 16000;
const OAI_BASE = (!app.isPackaged && process.env.NK_OAI_BASE) || 'https://api.openai.com'; // 시험 때만 바꿈
const BAZE_BASE = (!app.isPackaged && process.env.NK_BAZE_BASE) || 'https://factchat-cloud.mindlogic.ai/v1/gateway'; // 챗쿠(ChatKHU) = BAZE API Gateway
const OAI_MODEL_RE = /^[A-Za-z0-9._:\/-]{1,80}$/;
const AI_CHECK_MS = 12000;
const QUIZ_HTML_MAX = 2 * 1024 * 1024;
const AI_DETAIL_MAX = 300;
// OpenAI 꼴로 말하는 서비스
const OAI_KIND = {
  openai: { chat: OAI_BASE + '/v1/chat/completions', models: OAI_BASE + '/v1/models', file: 'ai-key-openai.bin' },
  baze: { chat: BAZE_BASE + '/chat/completions/', models: BAZE_BASE + '/models/?type=llm', file: 'ai-key-baze.bin' },
};
const aiKeyFile = (provider) => path.join(userDir(), OAI_KIND[provider]?.file || 'ai-key.bin');
const aiRuns = new Map(); // id → AbortController

async function aiKeyRead(provider) {
  try {
    const buf = await fsp.readFile(aiKeyFile(provider));
    return safeStorage.decryptStringAsync ? (await safeStorage.decryptStringAsync(buf)).result ?? null : safeStorage.decryptString(buf);
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('ai key', e.message);
    return null;
  }
}
const AI_ERRORS = {
  400: '요청이 받아들여지지 않았어요', 401: 'API 키가 맞지 않아요', 402: '크레딧(잔액)이 부족해요', 403: '이 키로는 이 모델이나 기능을 쓸 수 없어요',
  404: '모델을 찾지 못했어요', 408: '응답이 너무 늦어요. 다시 해 주세요', 413: '보낸 내용이 너무 커요', 422: '요청이 받아들여지지 않았어요',
  429: '요청이 많거나 한도를 넘었어요. 잠시 뒤 다시 해 주세요', 504: '응답이 너무 늦어요. 다시 해 주세요', 529: 'AI 서버가 바빠요. 잠시 뒤 다시 해 주세요',
};
const aiErrorText = (status) => AI_ERRORS[status] || (status >= 500 ? 'AI 서버에 문제가 있어요. 잠시 뒤 다시 해 주세요' : AI_ERRORS[400]);
// 서버가 준 오류 글(서비스마다 꼴이 다름)
async function aiDetail(res) {
  try {
    const raw = await res.text();
    let d = raw;
    try { const j = JSON.parse(raw); d = j?.error?.message || j?.message || j?.detail || (typeof j?.error === 'string' ? j.error : raw); } catch { /* JSON 아님 */ }
    return String(typeof d === 'string' ? d : JSON.stringify(d)).replace(/\s+/g, ' ').trim().slice(0, AI_DETAIL_MAX);
  } catch { return ''; }
}
const aiHttpError = async (res, model) => ({ error: { status: res.status, message: aiErrorText(res.status), detail: await aiDetail(res), model } });
const aiNetError = (e) => {
  if (e.name === 'AbortError') return { error: { status: 0, message: '멈췄어요', aborted: true } };
  if (e.name === 'TimeoutError') return { error: { status: 408, message: AI_ERRORS[408], detail: '' } };
  console.error('ai call', e.message);
  return { error: { status: e.ai ? 529 : -1, message: e.ai ? '답을 받다가 끊겼어요. 다시 해 주세요' : '인터넷 연결을 확인해 주세요', detail: e.ai ? e.message : String(e.cause?.code || e.message || '').slice(0, AI_DETAIL_MAX) } };
};

// 키가 맞는지 모델 목록을 한 번 불러 본다. key 가 없으면 저장된 키로
async function aiCheck(provider, key) {
  const k = key || (await aiKeyRead(provider));
  if (!k) return { ok: false, status: 401, message: 'API 키를 먼저 넣어 주세요' };
  const o = OAI_KIND[provider];
  try {
    const res = await fetch(o ? o.models : AI_BASE + '/v1/models', {
      signal: AbortSignal.timeout(AI_CHECK_MS),
      headers: o ? { authorization: 'Bearer ' + k } : { 'x-api-key': k, 'anthropic-version': AI_VERSION },
    });
    if (!res.ok) return { ok: false, status: res.status, message: aiErrorText(res.status), detail: await aiDetail(res) };
    const j = await res.json().catch(() => ({}));
    return { ok: true, models: (j.data || []).map((x) => x.id).filter((id) => typeof id === 'string' && OAI_MODEL_RE.test(id)).slice(0, 300) };
  } catch (e) {
    const r = aiNetError(e).error;
    return { ok: false, status: r.status, message: r.message, detail: r.detail };
  }
}

// 스트림을 읽어 글자는 바로 화면에 보내고, 끝나면 전체 블록을 돌려준다
// Claude 꼴 요청을 OpenAI Chat Completions 꼴로
function toOpenAI(body) {
  const msgs = [];
  const sys = typeof body.system === 'string' ? body.system : (body.system || []).map((s) => s.text).join('\n\n');
  if (sys) msgs.push({ role: 'developer', content: sys });
  const part = (b) => (b.type === 'image' ? { type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } } : { type: 'text', text: b.text || '' });
  for (const mm of body.messages) {
    if (typeof mm.content === 'string') { msgs.push({ role: mm.role, content: mm.content }); continue; }
    if (mm.role === 'assistant') {
      const text = mm.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const calls = mm.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
      msgs.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
      continue;
    }
    const plain = [], images = []; // 도구 결과는 글만 받으므로 그림은 뒤따르는 user 메시지로
    for (const b of mm.content) {
      if (b.type !== 'tool_result') { plain.push(part(b)); continue; }
      const c = Array.isArray(b.content) ? b.content : [{ type: 'text', text: String(b.content || '') }];
      msgs.push({ role: 'tool', tool_call_id: b.tool_use_id, content: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n') || '결과는 다음 메시지에 있습니다.' });
      images.push(...c.filter((x) => x.type === 'image').map(part));
    }
    if (images.length) msgs.push({ role: 'user', content: [{ type: 'text', text: '도구가 돌려준 슬라이드 그림입니다.' }, ...images] });
    if (plain.length) msgs.push({ role: 'user', content: plain });
  }
  const out = { model: body.model, messages: msgs, max_completion_tokens: Math.min(body.max_tokens || 1024, AI_MAX_TOKENS_CAP), stream: true, stream_options: { include_usage: true } };
  if (body.tools?.length) out.tools = body.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  return out;
}

async function aiCallOpenAI(sender, id, body) {
  const key = await aiKeyRead(body.provider);
  if (!key) return { error: { status: 401, message: 'API 키를 먼저 넣어 주세요' } };
  if (!body || !OAI_MODEL_RE.test(String(body.model || '')) || !Array.isArray(body.messages)) return { error: { status: 404, message: '모델 이름을 확인해 주세요', model: String(body?.model || '') } };
  const ctl = new AbortController();
  aiRuns.set(id, ctl);
  try {
    const res = await fetch(OAI_KIND[body.provider].chat, {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify(toOpenAI(body)),
    });
    if (!res.ok) return aiHttpError(res, body.model);
    let text = '', finish = null, usage = {};
    const calls = []; // index → {id, name, args}
    const dec = new TextDecoder();
    let buf = '';
    const onData = (data) => {
      if (data === '[DONE]') return;
      const ev = JSON.parse(data);
      if (ev.error) throw Object.assign(new Error(ev.error.message || 'stream error'), { ai: true });
      if (ev.usage) usage = { input_tokens: ev.usage.prompt_tokens || 0, output_tokens: ev.usage.completion_tokens || 0 };
      const ch = ev.choices?.[0];
      if (!ch) return;
      if (ch.finish_reason) finish = ch.finish_reason;
      const d = ch.delta || {};
      if (d.content) { text += d.content; if (!sender.isDestroyed()) sender.send('ai-event', { id, text: d.content }); }
      for (const tc of d.tool_calls || []) {
        const c = (calls[tc.index ?? 0] ||= { id: '', name: '', args: '' });
        if (tc.id) c.id = tc.id;
        if (tc.function?.name) c.name += tc.function.name;
        if (tc.function?.arguments) c.args += tc.function.arguments;
      }
    };
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let at;
      while ((at = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, at).trim();
        buf = buf.slice(at + 1);
        if (line.startsWith('data:')) onData(line.slice(5).trim());
      }
    }
    const content = [];
    if (text) content.push({ type: 'text', text });
    for (const c of calls.filter(Boolean)) {
      let input = {};
      try { input = JSON.parse(c.args || '{}'); } catch { /* 깨진 입력 */ }
      content.push({ type: 'tool_use', id: c.id, name: c.name, input });
    }
    return { content, stop_reason: calls.some(Boolean) ? 'tool_use' : finish === 'length' ? 'max_tokens' : 'end_turn', usage };
  } catch (e) {
    return aiNetError(e);
  } finally {
    aiRuns.delete(id);
  }
}

async function aiCall(sender, id, body) {
  if (OAI_KIND[body?.provider]) return aiCallOpenAI(sender, id, body);
  if (body) body = { ...body, provider: undefined };
  const key = await aiKeyRead();
  if (!key) return { error: { status: 401, message: 'API 키를 먼저 넣어 주세요' } };
  if (!body || !AI_MODELS.includes(body.model) || !Array.isArray(body.messages)) return { error: { status: 400, message: AI_ERRORS[400] } };
  const ctl = new AbortController();
  aiRuns.set(id, ctl);
  try {
    const res = await fetch(AI_BASE + '/v1/messages', {
      method: 'POST',
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': AI_VERSION },
      body: JSON.stringify({ ...body, max_tokens: Math.min(body.max_tokens || 1024, AI_MAX_TOKENS_CAP), stream: true }),
    });
    if (!res.ok) return aiHttpError(res, body.model);
    const blocks = [];
    const partial = {}; // index → tool 입력 조각
    let stop = null, usage = {};
    const onEvent = (ev) => {
      if (ev.type === 'message_start') usage = { ...ev.message?.usage };
      else if (ev.type === 'content_block_start') {
        blocks[ev.index] = { ...ev.content_block };
        if (ev.content_block.type === 'tool_use') partial[ev.index] = '';
      } else if (ev.type === 'content_block_delta') {
        const b = blocks[ev.index], d = ev.delta;
        if (!b) return;
        if (d.type === 'text_delta') {
          b.text = (b.text || '') + d.text;
          if (!sender.isDestroyed()) sender.send('ai-event', { id, text: d.text });
        } else if (d.type === 'input_json_delta') partial[ev.index] += d.partial_json;
        else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking;
        else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature;
      } else if (ev.type === 'content_block_stop') {
        if (ev.index in partial) {
          try { blocks[ev.index].input = JSON.parse(partial[ev.index] || '{}'); } catch { blocks[ev.index].input = {}; }
        }
      } else if (ev.type === 'message_delta') {
        stop = ev.delta?.stop_reason || stop;
        usage = { ...usage, ...ev.usage };
      } else if (ev.type === 'error') throw Object.assign(new Error(ev.error?.message || 'stream error'), { ai: true });
    };
    const dec = new TextDecoder();
    let buf = '';
    for await (const chunk of res.body) {
      buf += dec.decode(chunk, { stream: true });
      let at;
      while ((at = buf.indexOf('\n\n')) >= 0) {
        const raw = buf.slice(0, at);
        buf = buf.slice(at + 2);
        const data = raw.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (data) onEvent(JSON.parse(data));
      }
    }
    return { content: blocks.filter(Boolean), stop_reason: stop, usage };
  } catch (e) {
    return aiNetError(e);
  } finally {
    aiRuns.delete(id);
  }
}

// 「넘김」 프린터(build/printer.ps1)가 쓰는 파일을 지켜보다 탭으로 연다
const PRINT_DIR = path.join(process.env.LOCALAPPDATA || userDirSafe(), 'Neomgim', 'print');
const PRINT_JOB = 'job.pdf';
const PRINT_SETTLE_MS = 700;
function userDirSafe() { return require('node:os').homedir(); }
function openInApp(file) {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (!win) { createWindow(file); return; }
  if (win.isMinimized()) win.restore();
  win.focus();
  win.webContents.send('open-file', file);
}
let printT = null;
async function takePrintJob() {
  const job = path.join(PRINT_DIR, PRINT_JOB);
  try {
    const a = await fsp.stat(job);
    if (a.size < 100) return;
    await new Promise((r) => setTimeout(r, PRINT_SETTLE_MS));
    const b = await fsp.stat(job);
    if (b.size !== a.size) { printT = setTimeout(takePrintJob, PRINT_SETTLE_MS); return; } // 아직 쓰는 중
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const out = path.join(PRINT_DIR, `인쇄 ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.pdf`);
    await fsp.rename(job, out);
    openInApp(out);
  } catch (e) {
    if (e.code === 'EBUSY' || e.code === 'EPERM') printT = setTimeout(takePrintJob, PRINT_SETTLE_MS);
    else if (e.code !== 'ENOENT') console.error('print job', e.message);
  }
}
function watchPrintDir() {
  try {
    fs.mkdirSync(PRINT_DIR, { recursive: true });
    fs.watch(PRINT_DIR, (_ev, name) => {
      if (name !== PRINT_JOB) return;
      clearTimeout(printT);
      printT = setTimeout(takePrintJob, PRINT_SETTLE_MS);
    });
  } catch (e) {
    console.error('print watch', e.message);
  }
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

// 맥: 파일을 더블클릭하거나 아이콘에 끌어 놓으면 argv 가 아니라 이 이벤트로 온다
let macPending = null;
app.on('open-file', (e, file) => {
  e.preventDefault();
  if (!isPdfArg(file)) return;
  if (app.isReady()) openInApp(file); else macPending = file;
});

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

    // 과목: 과목 목록과 파일마다의 과목. 파일 목록은 과목에 넣은 것 + 최근에 본 것
    ipcMain.handle('lib-get', async () => {
      const lib = await readJson(libFile(), {});
      const recent = await readJson(recentFile(), []);
      const subjects = Array.isArray(lib.subjects) ? lib.subjects : [], assigned = lib.files || {};
      const files = [];
      for (const p of new Set([...recent.map((r) => r.path), ...Object.keys(assigned)])) {
        if (!isPdfArg(p) || !fs.existsSync(p)) continue;
        const ai = await readJson(aiFile(p), null), doc = await readJson(docFile(p), null);
        files.push({ path: p, name: path.basename(p), dir: path.dirname(p), subject: assigned[p]?.subject || null, read: Object.keys(ai?.digest || {}).length, quiz: !!ai?.quiz?.items?.length, page: doc?.page || 0 });
      }
      return { subjects, files };
    });
    ipcMain.handle('lib-set', async (_e, action, arg) => {
      const lib = await readJson(libFile(), {});
      lib.subjects = Array.isArray(lib.subjects) ? lib.subjects : [];
      lib.files = lib.files || {};
      const clean = (s) => String(s || '').trim().slice(0, SUBJECT_NAME_MAX);
      if (action === 'add-subject') { const name = clean(arg); if (!name || lib.subjects.length >= SUBJECT_MAX) return false; lib.subjects.push({ id: Date.now().toString(36), name }); }
      else if (action === 'rename-subject') { const s = lib.subjects.find((x) => x.id === arg?.id), name = clean(arg?.name); if (!s || !name) return false; s.name = name; }
      else if (action === 'del-subject') { lib.subjects = lib.subjects.filter((x) => x.id !== arg); for (const k of Object.keys(lib.files)) if (lib.files[k].subject === arg) delete lib.files[k]; }
      else if (action === 'assign') { if (!isPdfArg(arg?.path)) return false; if (arg.subject && lib.subjects.some((x) => x.id === arg.subject)) lib.files[arg.path] = { subject: arg.subject }; else delete lib.files[arg.path]; }
      else return false;
      await writeJson(libFile(), lib);
      return true;
    });

    ipcMain.handle('doc-get', (_e, p) => readJson(docFile(p), null));
    ipcMain.handle('doc-set', (_e, p, data) => writeJson(docFile(p), { ...data, path: p }));

    ipcMain.handle('ai-key', async (_e, action, value, provider) => {
      if (action === 'set') {
        const k = String(value || '').trim();
        if (!k) return { has: false };
        if (!(safeStorage.isAsyncEncryptionAvailable ? await safeStorage.isAsyncEncryptionAvailable() : safeStorage.isEncryptionAvailable())) return { has: false, reason: 'no-crypto' };
        const enc = safeStorage.encryptStringAsync ? await safeStorage.encryptStringAsync(k) : safeStorage.encryptString(k);
        await fsp.mkdir(userDir(), { recursive: true });
        await fsp.writeFile(aiKeyFile(provider), enc);
      } else if (action === 'clear') await fsp.rm(aiKeyFile(provider), { force: true });
      return { has: !!(await aiKeyRead(provider)) };
    });
    // 안내 글의 주소를 기본 브라우저로. https 만
    ipcMain.handle('open-url', (_e, url) => {
      try { const u = new URL(String(url)); if (u.protocol !== 'https:') return false; shell.openExternal(u.href); return true; } catch { return false; }
    });
    // 퀴즈: PDF 마다 HTML 한 장을 두고 기본 브라우저로 연다. html 이 없으면 있던 파일을 연다
    ipcMain.handle('quiz-open', async (_e, pdfPath, html) => {
      if (!isPdfArg(pdfPath)) return { ok: false };
      const dir = path.join(userDir(), 'quiz'), file = path.join(dir, hashOf(pdfPath) + '.html');
      if (typeof html === 'string') {
        if (html.length > QUIZ_HTML_MAX) return { ok: false };
        await fsp.mkdir(dir, { recursive: true });
        await fsp.writeFile(file, html, 'utf8');
      } else if (!fs.existsSync(file)) return { ok: false, missing: true };
      const err = await shell.openPath(file);
      return { ok: !err, file };
    });
    ipcMain.handle('ai-check', (_e, provider, key) => aiCheck(provider, key ? String(key).trim() : null));
    ipcMain.handle('ai-call', (e, id, body) => aiCall(e.sender, String(id), body));
    ipcMain.handle('ai-abort', (_e, id) => { aiRuns.get(String(id))?.abort(); });
    ipcMain.handle('ai-doc-get', (_e, p) => readJson(aiFile(p), null));
    ipcMain.handle('ai-doc-set', (_e, p, data) => writeJson(aiFile(p), data));

    ipcMain.handle('ocr-get', (_e, p) => readJson(ocrFile(p), {}));
    ipcMain.handle('ocr-set', (_e, p, data) => writeJson(ocrFile(p), data));

    ipcMain.handle('save-marked', async (e, src, payload, overwrite) => {
      if (!isPdfArg(src)) throw new Error('PDF 파일이 아니에요');
      if (overwrite) { // 원본에 덮어쓰기: 옆에 만든 뒤 바꿔치기
        const out = await markPdf(await fsp.readFile(src), payload);
        const tmp = src + '.nk-tmp';
        await fsp.writeFile(tmp, out);
        try { await fsp.rename(tmp, src); } catch (err) { await fsp.rm(tmp, { force: true }); throw err; }
        return { path: src, overwritten: true };
      }
      const base = path.join(path.dirname(src), path.basename(src).replace(/\.pdf$/i, '') + '-표시.pdf');
      const r = await dialog.showSaveDialog(winOf(e), { defaultPath: base, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled || !r.filePath) return { canceled: true };
      if (path.resolve(r.filePath).toLowerCase() === path.resolve(src).toLowerCase()) return { error: 'same' };
      const out = await markPdf(await fsp.readFile(src), payload);
      await fsp.writeFile(r.filePath, out);
      return { path: r.filePath };
    });

    // 합치기 · 바꾸기
    const conv = require('./convert');
    const convErr = (e) => ({ error: e.code ? e.message : '바꾸지 못했어요', code: e.code || 'error', file: e.file || null });
    const convSafe = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { if (!e.code) console.error('conv', e); return convErr(e); } };
    ipcMain.handle('conv-caps', () => conv.caps());
    ipcMain.handle('conv-pick', async (e) => {
      const r = await dialog.showOpenDialog(winOf(e), {
        properties: ['openFile', 'multiSelections'],
        filters: [{ name: '문서 · 그림', extensions: conv.ALL_EXTS }, { name: 'PDF', extensions: ['pdf'] }, { name: 'Word', extensions: conv.KINDS.word }, { name: '한글', extensions: conv.KINDS.hwp }],
      });
      return r.canceled ? [] : r.filePaths;
    });
    ipcMain.handle('conv-file', convSafe(async (_e, src, target) => ({ out: await conv.convertFile(src, target) })));
    ipcMain.handle('conv-merge', convSafe(async (e, files) => {
      const first = Array.isArray(files) && typeof files[0] === 'string' ? files[0] : '';
      const base = path.join(path.dirname(first) || app.getPath('documents'), path.basename(first, path.extname(first)) + ' 외 합침.pdf');
      const r = await dialog.showSaveDialog(winOf(e), { defaultPath: base, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
      if (r.canceled || !r.filePath) return { canceled: true };
      if (files.some((f) => path.resolve(f).toLowerCase() === path.resolve(r.filePath).toLowerCase())) return { error: '넣은 파일과 다른 이름으로 저장해 주세요', code: 'same' };
      return { out: await conv.mergeFiles(files, r.filePath) };
    }));
    ipcMain.handle('conv-view', convSafe(async (_e, src) => ({ pdf: await conv.viewPdf(src, path.join(userDir(), 'converted')) })));
    ipcMain.handle('conv-show', (_e, p) => { if (typeof p === 'string' && conv.kindOf(p) && fs.existsSync(p)) shell.showItemInFolder(p); });
    ipcMain.handle('conv-open-ext', async (_e, p) => (typeof p === 'string' && conv.kindOf(p) && fs.existsSync(p) ? !(await shell.openPath(p)) : false));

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

    createWindow(macPending || fileFromArgv(process.argv));
    macPending = null;
    if (process.platform === 'win32') { // 「넘김」 프린터는 윈도우에만 있다
      watchPrintDir();
      takePrintJob(); // 꺼져 있는 동안 인쇄한 것
    }
  });

  app.on('window-all-closed', () => app.quit());
}
