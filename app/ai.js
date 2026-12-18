// 넘김 — AI에게 묻기. 쪽을 한 번 글로 정리해 두고(문서화), 질문은 그 글로 답한다
// 슬라이드 그림은 문서화할 때 한 번, 그리고 모델이 다시 봐야겠다고 할 때만 보낸다

// ── 기준 값 ──
export const AI_W = 380; // 판 폭 (style: --ai-w)
const MODELS = [
  { id: 'claude-haiku-5-5', name: 'Haiku 5.5', note: '가장 빠르고 쌈' },
  { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', note: '속도와 품질 균형' },
  { id: 'claude-opus-5-5', name: 'Opus 5.5', note: '어려운 질문' },
  { id: 'claude-fable-5-2', name: 'Fable 5.2', note: '가장 깊게 따짐' },
];
const ANSWER_MODEL = 'claude-sonnet-5-5';
const DIGEST_MODEL = 'claude-haiku-5-5';
const IMG_LONG_EDGE = 1288; // 보내는 슬라이드 그림 긴 변(px) = 28px 조각 46개
const IMG_QUALITY = 0.85;
const DIGEST_MAX_TOKENS = 1800;
const ANSWER_MAX_TOKENS = 4000;
const DIGEST_PARALLEL = 3;
const RETRY_WAITS_MS = [2000, 6000];
const HISTORY_TURNS = 12;
const TOOL_ROUNDS = 4;
const SAVE_MS = 500;
const PREFS_KEY = 'nk-ai-prefs';
const LINE_GAP = 0.6; // 같은 줄로 묶는 세로 차이(글자 높이 대비)

const DIGEST_SYSTEM = `당신은 강의 슬라이드 한 쪽을 글 기록으로 옮깁니다. 나중에 다른 모델이 슬라이드 그림 없이 이 기록만 읽고 질문에 답하고, 슬라이드 위 위치를 가리켜 설명합니다. 그래서 내용과 위치를 빠짐없이, 군더더기 없이 적습니다.

형식(해당 없는 항목은 줄째로 뺍니다):
제목: …
배치: 슬라이드가 어떻게 나뉘어 있는지 한두 줄(예: 왼쪽 글 · 오른쪽 그래프, 아래 각주)
본문:
- @(x,y,w,h) 글 그대로
그림·도표:
- @(x,y,w,h) 무엇인지, 축 · 범례 · 읽히는 값과 추세
표:
- @(x,y,w,h) 마크다운 표로 그대로
수식:
- @(x,y,w,h) 식을 글자로 적고(예: PV = C / (1 + r)^n), 각 기호 · 숫자가 뜻하는 것과 그 값이 슬라이드 어디에 있는지
빈 자리: 글이나 그림이 없는 큰 영역 @(x,y,w,h)
요지: 이 쪽이 말하려는 것 한두 문장

규칙:
- @(x,y,w,h) 는 슬라이드 왼쪽 위를 (0,0), 오른쪽 아래를 (100,100)으로 한 백분율 정수입니다. x,y 는 영역의 왼쪽 위입니다.
- 「추출한 글」이 주어지면 글자와 숫자는 그것을 믿고, 위치와 그림 내용은 그림을 보고 적습니다.
- 슬라이드에 없는 내용을 지어내지 않습니다. 읽히지 않는 글자는 [안 읽힘]으로 적습니다.
- 슬라이드의 언어 그대로 옮기고, 설명 문장은 한국어로 씁니다.`;

const ANSWER_SYSTEM = `당신은 강의 슬라이드를 같이 보며 설명해 주는 조교입니다. 사용자는 PDF 뷰어에서 슬라이드를 넘겨 보다가 지금 보는 쪽에 대해 묻습니다.

- 아래 <문서 기록>은 각 쪽을 미리 글로 옮긴 것입니다. 먼저 이 기록으로 답합니다.
- 기록만으로 부족하거나 질문이 그림의 세부(색, 모양, 작은 글씨, 정확한 위치)를 묻거나, 무엇을 가리키는지 애매하면 view_page 도구로 그 쪽 그림을 봅니다. 필요할 때만 씁니다.
- 「이거」「여기」처럼 가리키는 말은 지금 보는 쪽을 뜻합니다.
- 기록에 없는 쪽(아직 읽지 않은 쪽)은 모른다고 말하고, 그 쪽을 읽게 해 달라고 합니다.
- 근거가 된 쪽은 「12쪽」처럼 적습니다.
- 계산은 식 → 넣는 숫자(슬라이드 어디서 왔는지) → 답 순서로 보여 줍니다.
- 한국어 해요체로, 짧고 분명하게 답합니다. 수식은 일반 글자로 적습니다(LaTeX 쓰지 않음).`;

const VIEW_TOOL = {
  name: 'view_page',
  description: '슬라이드 한 쪽의 원본 그림을 봅니다. 문서 기록만으로 답하기 어렵거나 그림의 세부를 확인해야 할 때만 씁니다.',
  input_schema: { type: 'object', properties: { page: { type: 'integer', description: '볼 쪽 번호(1부터)' } }, required: ['page'] },
};

let ctx = null; // 뷰어가 내주는 것
let host = null;
const A = { path: null, digest: {}, chat: [], usage: { in: 0, out: 0 }, scope: null };
const prefs = { answer: ANSWER_MODEL, digest: DIGEST_MODEL };
const run = { busy: false, stop: false, ids: new Set(), reading: null };
const el = {};
let seq = 0;
let saveT = 0;
let offEvent = null;
const streams = new Map(); // id → (text) => void

const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nPages = () => ctx.S.n;
const readCount = () => Object.keys(A.digest).length;

// ── 판 만들기 ──
function build() {
  const btn = h('button', 'ib');
  btn.id = 'bAi';
  btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>';
  btn.dataset.tip = 'AI에게 묻기 (A)';
  btn.setAttribute('aria-label', 'AI에게 묻기');
  btn.setAttribute('aria-pressed', 'false');
  document.getElementById('bSet').before(btn);
  btn.addEventListener('click', () => toggle());
  el.btn = btn;

  const panel = h('aside');
  panel.id = 'ai';
  panel.setAttribute('aria-label', 'AI에게 묻기');
  panel.innerHTML = `
    <header id="aiHead">
      <b>AI에게 묻기</b>
      <span id="aiStatus"></span>
      <button class="ib" id="aiMenuBtn" data-tip="설정" aria-label="AI 설정"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg></button>
      <button class="ib" id="aiClose" data-tip="닫기" aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </header>
    <div id="aiMenu" hidden>
      <label class="aiRow"><span>답하는 모델</span><select id="aiAnswerModel"></select></label>
      <label class="aiRow"><span>읽어 두는 모델</span><select id="aiDigestModel"></select></label>
      <div class="aiRow"><button class="tb" id="aiReadRest">남은 쪽 모두 읽기</button><button class="tb" id="aiReread">이 쪽 다시 읽기</button></div>
      <div class="aiRow"><button class="tb" id="aiClear">대화 지우기</button><button class="tb" id="aiKeyChange">키 바꾸기</button></div>
      <div id="aiUsage"></div>
    </div>
    <div id="aiBody">
      <section id="aiKey" hidden>
        <h3>Claude API 키를 넣어 주세요</h3>
        <p>platform.claude.com 의 API Keys 에서 만든 키예요.</p>
        <input id="aiKeyIn" class="txt" type="password" placeholder="sk-ant-…" aria-label="Claude API 키" autocomplete="off" spellcheck="false">
        <button class="primary" id="aiKeySave">저장</button>
      </section>
      <section id="aiScope" hidden>
        <h3>슬라이드를 어디까지 읽어 둘까요?</h3>
        <button class="aiPick" id="aiScopeAll"><b></b><span>한 번 읽어 두면 어느 쪽에서든 바로 답해요. 쪽 수만큼 API 사용료가 들어요.</span></button>
        <button class="aiPick" id="aiScopeOne"><b></b><span>지금 보는 쪽만 읽어요. 다른 쪽은 질문할 때 읽어요.</span></button>
      </section>
      <div id="aiLog" role="log" aria-live="polite"></div>
    </div>
    <div id="aiRead" hidden><div id="aiReadBar"><i></i></div><span id="aiReadText"></span><button class="tb" id="aiReadStop">멈추기</button></div>
    <form id="aiForm">
      <textarea id="aiIn" rows="1" placeholder="이 쪽에 대해 물어보세요" aria-label="질문"></textarea>
      <button class="ib" id="aiSend" data-tip="보내기 (Enter)" aria-label="보내기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>
    </form>`;
  document.body.append(panel);
  for (const n of panel.querySelectorAll('[id]')) el[n.id] = n;
  el.panel = panel;

  for (const [sel, key] of [[el.aiAnswerModel, 'answer'], [el.aiDigestModel, 'digest']]) {
    for (const m of MODELS) {
      const o = h('option', null, `${m.name} · ${m.note}`);
      o.value = m.id;
      sel.append(o);
    }
    sel.value = prefs[key];
    sel.addEventListener('change', () => { prefs[key] = sel.value; localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); });
  }

  el.aiClose.addEventListener('click', () => toggle(false));
  el.aiMenuBtn.addEventListener('click', () => { el.aiMenu.hidden = !el.aiMenu.hidden; paintUsage(); });
  el.aiKeySave.addEventListener('click', saveKey);
  el.aiKeyIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') saveKey(); });
  el.aiScopeAll.addEventListener('click', () => startScope('all'));
  el.aiScopeOne.addEventListener('click', () => startScope('page'));
  el.aiReadStop.addEventListener('click', () => { run.stop = true; });
  el.aiReadRest.addEventListener('click', () => { el.aiMenu.hidden = true; readPages(allPages()); });
  el.aiReread.addEventListener('click', () => { el.aiMenu.hidden = true; delete A.digest[ctx.S.p]; readPages([ctx.S.p]); });
  el.aiClear.addEventListener('click', () => { A.chat = []; el.aiLog.replaceChildren(); el.aiMenu.hidden = true; saveSoon(); });
  el.aiKeyChange.addEventListener('click', async () => { await host.aiKey('clear'); el.aiMenu.hidden = true; refresh(); });
  el.aiForm.addEventListener('submit', (e) => { e.preventDefault(); if (run.busy) stopAll(); else ask(); });
  el.aiIn.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!run.busy) ask(); }
    if (e.key === 'Escape') el.aiIn.blur();
  });
  el.aiIn.addEventListener('input', () => { el.aiIn.style.height = 'auto'; el.aiIn.style.height = Math.min(el.aiIn.scrollHeight, 140) + 'px'; });
  el.aiLog.addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (b) ctx.show(+b.dataset.page, +b.dataset.page > ctx.S.p ? 1 : -1);
  });
  panel.addEventListener('keydown', (e) => { if (!e.ctrlKey) e.stopPropagation(); });
  panel.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
}

// ── 열고 닫기 ──
export function toggle(on = !ctx.S.aiOpen) {
  if (!ctx.S.pdf && on) { ctx.toast('PDF 를 먼저 열어 주세요'); return; }
  ctx.S.aiOpen = on;
  document.body.classList.toggle('ai-on', on);
  el.btn.setAttribute('aria-pressed', on);
  el.btn.classList.toggle('on', on);
  ctx.relayout();
  if (on) refresh().then(() => { if (!el.aiForm.hidden) el.aiIn.focus(); });
}

// 지금 무엇을 보여 줄지: 키 넣기 → 범위 묻기 → 대화
async function refresh() {
  const { has } = await host.aiKey('status');
  const needScope = has && !A.scope && !readCount();
  el.aiKey.hidden = has;
  el.aiScope.hidden = !needScope;
  el.aiLog.hidden = !has || needScope;
  el.aiForm.hidden = !has || needScope;
  el.aiScopeAll.querySelector('b').textContent = `전체 ${nPages()}쪽 읽기`;
  el.aiScopeOne.querySelector('b').textContent = `이 쪽(${ctx.S.p}쪽)만 읽기`;
  if (!has) el.aiKeyIn.focus();
  paintStatus();
}

function paintStatus() {
  const n = readCount();
  el.aiStatus.textContent = !ctx.S.pdf || !n ? '' : n >= nPages() ? `${n}쪽 모두 읽음` : `${nPages()}쪽 중 ${n}쪽 읽음`;
  el.aiReadRest.disabled = run.busy || n >= nPages();
  el.aiReread.disabled = run.busy;
}
function paintUsage() {
  el.aiUsage.textContent = `이 문서에 쓴 토큰: 입력 ${A.usage.in.toLocaleString()} · 출력 ${A.usage.out.toLocaleString()}`;
}

async function saveKey() {
  const v = el.aiKeyIn.value.trim();
  if (!v) { el.aiKeyIn.focus(); return; }
  const { has } = await host.aiKey('set', v);
  el.aiKeyIn.value = '';
  if (!has) { ctx.toast('키를 저장하지 못했어요'); return; }
  refresh();
}

// ── 저장 ──
function saveSoon() {
  clearTimeout(saveT);
  const path = A.path;
  if (!path) return;
  const snap = { digest: A.digest, chat: A.chat, usage: A.usage, scope: A.scope };
  saveT = setTimeout(() => host.aiDocSet(path, snap), SAVE_MS);
}
function addUsage(u) {
  if (!u) return;
  A.usage.in += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  A.usage.out += u.output_tokens || 0;
  paintUsage();
}

async function onDoc() {
  stopAll();
  clearTimeout(saveT);
  A.path = ctx.S.path;
  const saved = (await host.aiDocGet(A.path)) || {};
  A.digest = saved.digest || {};
  A.chat = saved.chat || [];
  A.usage = saved.usage || { in: 0, out: 0 };
  A.scope = saved.scope || null;
  el.aiLog.replaceChildren();
  for (const m of A.chat) addBubble(m.role, m.text);
  if (ctx.S.aiOpen) refresh();
  else paintStatus();
}

// ── Claude 부르기 ──
async function call(body, onText) {
  const id = `${Date.now()}-${++seq}`;
  run.ids.add(id);
  if (onText) streams.set(id, onText);
  try {
    for (let i = 0; ; i++) {
      const r = await host.aiCall(id, body);
      const st = r.error?.status;
      if (r.error && (st === 429 || st === 529) && i < RETRY_WAITS_MS.length && !run.stop) { await sleep(RETRY_WAITS_MS[i]); continue; }
      if (!r.error) addUsage(r.usage);
      return r;
    }
  } finally {
    run.ids.delete(id);
    streams.delete(id);
  }
}
function stopAll() {
  run.stop = true;
  for (const id of run.ids) host.aiAbort(id);
}

async function pageImage(p) {
  const page = await ctx.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const { canvas } = await ctx.composePage(p, IMG_LONG_EDGE / Math.max(vp.width, vp.height), false);
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: canvas.toDataURL('image/jpeg', IMG_QUALITY).split(',')[1] } };
}

// PDF 에 들어 있는 글자를 줄로 묶어 위치(%)와 함께
async function pageLines(p) {
  const page = await ctx.getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const items = [];
  for (const it of tc.items) {
    if (!it.str?.trim()) continue;
    const t = ctx.pdfjs.Util.transform(vp.transform, it.transform);
    const size = Math.hypot(t[2], t[3]) || 10;
    items.push({ x: t[4], y: t[5] - size, size, str: it.str });
  }
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - it.y) < it.size * LINE_GAP) last.parts.push(it);
    else lines.push({ y: it.y, x: it.x, parts: [it] });
  }
  const located = ctx.rotOf(p) === 0; // 돌린 쪽은 그림과 좌표가 달라 위치를 빼고 글만
  return lines.map((l) => {
    l.parts.sort((a, b) => a.x - b.x);
    const text = l.parts.map((q) => q.str).join(' ').replace(/\s+/g, ' ').trim();
    return located ? `@(${Math.round((l.parts[0].x / vp.width) * 100)},${Math.round((l.y / vp.height) * 100)}) ${text}` : text;
  }).join('\n');
}

// ── 문서화 ──
async function digestPage(p) {
  const [image, lines] = await Promise.all([pageImage(p), pageLines(p)]);
  const text = `${p}쪽입니다. 형식대로 기록해 주세요.` + (lines ? `\n\n<추출한 글>\n${lines}\n</추출한 글>` : '\n\n(PDF 에서 추출한 글이 없습니다. 그림에서 직접 읽어 주세요.)');
  const r = await call({ model: prefs.digest, max_tokens: DIGEST_MAX_TOKENS, system: DIGEST_SYSTEM, messages: [{ role: 'user', content: [image, { type: 'text', text }] }] });
  if (r.error) return r;
  const out = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  if (!out) return { error: { status: -2, message: '읽은 내용이 비어 있어요' } };
  A.digest[p] = out;
  saveSoon();
  return {};
}

const allPages = () => Array.from({ length: nPages() }, (_, i) => i + 1);

// 여러 쪽을 차례로(셋씩) 읽는다. 멈추면 읽은 데까지 남는다
async function readPages(list) {
  if (run.busy) return false;
  const todo = list.filter((p) => !A.digest[p]);
  if (!todo.length) { paintStatus(); return true; }
  const path = A.path;
  run.busy = true;
  run.stop = false;
  setSending(true);
  el.aiRead.hidden = false;
  let done = 0, failed = null;
  const paint = () => {
    el.aiReadText.textContent = todo.length > 1 ? `${done} / ${todo.length}쪽 읽는 중` : `${todo[0]}쪽 읽는 중`;
    el.aiReadBar.firstElementChild.style.width = (done / todo.length) * 100 + '%';
    paintStatus();
  };
  paint();
  const queue = [...todo];
  const worker = async () => {
    while (queue.length && !run.stop && !failed && A.path === path) {
      const p = queue.shift();
      const r = await digestPage(p);
      if (r.error) { if (!r.error.aborted) failed = r.error; return; }
      done++;
      paint();
    }
  };
  await Promise.all(Array.from({ length: Math.min(DIGEST_PARALLEL, todo.length) }, worker));
  el.aiRead.hidden = true;
  run.busy = false;
  setSending(false);
  paintStatus();
  if (failed) {
    addNote(failed.message, true);
    if (failed.status === 401) { await host.aiKey('clear'); refresh(); }
    return false;
  }
  return !run.stop;
}

async function startScope(scope) {
  A.scope = scope;
  saveSoon();
  await refresh();
  const ok = await readPages(scope === 'all' ? allPages() : [ctx.S.p]);
  if (ok) addNote(scope === 'all' ? `${readCount()}쪽을 읽어 뒀어요. 물어보세요.` : `${ctx.S.p}쪽을 읽었어요. 물어보세요.`);
  el.aiIn.focus();
}

// ── 대화 ──
function setSending(on) {
  el.aiSend.classList.toggle('stop', on);
  el.aiSend.dataset.tip = on ? '멈추기' : '보내기 (Enter)';
  el.aiSend.setAttribute('aria-label', on ? '멈추기' : '보내기');
  el.aiSend.innerHTML = on
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
}

// 굵게 · `코드` · 목록 · 「12쪽」 누르면 이동. 글은 textContent 로만 넣는다
function renderText(box, text) {
  box.replaceChildren();
  let list = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const li = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    const head = line.match(/^#{1,4}\s+(.*)$/);
    if (li) {
      if (!list) { list = h('ul'); box.append(list); }
      inline(list.appendChild(h('li')), li[1]);
      continue;
    }
    list = null;
    if (!line.trim()) continue;
    inline(box.appendChild(h(head ? 'h4' : 'p')), head ? head[1] : line);
  }
}
function inline(node, text) {
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\d{1,4}쪽)/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    node.append(text.slice(at, m.index));
    const t = m[0];
    if (t.startsWith('**')) node.append(h('b', null, t.slice(2, -2)));
    else if (t.startsWith('`')) node.append(h('code', null, t.slice(1, -1)));
    else {
      const p = parseInt(t, 10);
      if (p >= 1 && p <= nPages()) { const b = h('button', 'pg', t); b.dataset.page = p; node.append(b); } else node.append(t);
    }
    at = m.index + t.length;
  }
  node.append(text.slice(at));
}

function addBubble(role, text) {
  const b = h('div', 'msg ' + role);
  if (role === 'user') b.textContent = text;
  else renderText(b, text);
  el.aiLog.append(b);
  el.aiLog.scrollTop = el.aiLog.scrollHeight;
  return b;
}
function addNote(text, bad) {
  const n = h('div', 'note2' + (bad ? ' bad' : ''), text);
  el.aiLog.append(n);
  el.aiLog.scrollTop = el.aiLog.scrollHeight;
  return n;
}

function systemBlocks() {
  const pages = Object.keys(A.digest).map(Number).sort((a, b) => a - b);
  const record = pages.map((p) => `=== ${p}쪽 ===\n${A.digest[p]}`).join('\n\n');
  return [
    { type: 'text', text: ANSWER_SYSTEM },
    { type: 'text', text: `문서: ${ctx.S.name} (전체 ${nPages()}쪽, 기록된 쪽: ${pages.length}쪽)\n\n<문서 기록>\n${record}\n</문서 기록>` },
  ];
}

async function ask() {
  const q = el.aiIn.value.trim();
  if (!q || run.busy || !ctx.S.pdf) return;
  const p = ctx.S.p, path = A.path;
  el.aiIn.value = '';
  el.aiIn.style.height = 'auto';
  addBubble('user', q);

  // 지금 쪽을 아직 안 읽었으면 먼저 읽는다
  if (!A.digest[p] && !(await readPages([p]))) return;
  if (A.path !== path) return;

  run.busy = true;
  run.stop = false;
  setSending(true);
  const bubble = addBubble('assistant', '');
  bubble.classList.add('wait');
  let shown = '';
  const onText = (t) => { shown += t; bubble.classList.remove('wait'); renderText(bubble, shown); el.aiLog.scrollTop = el.aiLog.scrollHeight; };

  const past = A.chat.slice(-HISTORY_TURNS * 2).map((m) => ({ role: m.role, content: m.text }));
  const messages = [...past, { role: 'user', content: `[지금 보는 쪽: ${p}쪽 / 전체 ${nPages()}쪽]\n${q}` }];
  let error = null;
  for (let round = 0; round <= TOOL_ROUNDS; round++) {
    const r = await call({
      model: prefs.answer, max_tokens: ANSWER_MAX_TOKENS, system: systemBlocks(), messages,
      tools: [VIEW_TOOL], cache_control: { type: 'ephemeral' },
    }, onText);
    if (r.error) { error = r.error; break; }
    if (r.stop_reason !== 'tool_use' || round === TOOL_ROUNDS) break;
    messages.push({ role: 'assistant', content: r.content });
    const results = [];
    for (const b of r.content.filter((c) => c.type === 'tool_use')) {
      const tp = Math.round(b.input?.page);
      if (!(tp >= 1 && tp <= nPages())) { results.push({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: `쪽 번호는 1~${nPages()} 입니다.` }); continue; }
      const note = addNote(`${tp}쪽 슬라이드를 다시 보는 중이에요`);
      bubble.before(note);
      results.push({ type: 'tool_result', tool_use_id: b.id, content: [await pageImage(tp), { type: 'text', text: `${tp}쪽 원본 그림입니다.` }] });
    }
    messages.push({ role: 'user', content: results });
    if (shown) { shown += '\n\n'; }
  }
  bubble.classList.remove('wait');
  run.busy = false;
  setSending(false);
  if (A.path !== path) return;
  if (error && !shown) {
    bubble.remove();
    if (!error.aborted) addNote(error.message, true);
    if (error.status === 401) { await host.aiKey('clear'); refresh(); }
  } else {
    if (error && !error.aborted) addNote(error.message, true);
    A.chat.push({ role: 'user', text: q }, { role: 'assistant', text: shown.trim() });
  }
  saveSoon();
  el.aiIn.focus();
}

// ── 시작 ──
export function initAI(context) {
  ctx = context;
  host = ctx.host;
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY) || '{}')); } catch { /* 처음 */ }
  if (!MODELS.some((m) => m.id === prefs.answer)) prefs.answer = ANSWER_MODEL;
  if (!MODELS.some((m) => m.id === prefs.digest)) prefs.digest = DIGEST_MODEL;
  build();
  offEvent = host.on('ai-event', (ev) => streams.get(ev.id)?.(ev.text));
  window.addEventListener('pagehide', () => { stopAll(); offEvent?.(); });
  window.addEventListener('nk:doc', onDoc);
  window.addEventListener('nk:page', () => { if (ctx.S.aiOpen && !el.aiScope.hidden) refresh(); });
  if (ctx.S.pdf) onDoc();
  return { toggle, state: A, run, readPages, ask, el };
}
