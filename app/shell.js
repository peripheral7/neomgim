// 넘김 — 탭 줄. 탭 하나 = 뷰어(index.html) iframe 하나
const host = window.host;
const $ = (id) => document.getElementById(id);
const strip = $('strip'), frames = $('frames'), tipEl = $('tip');

const DETACH_PULL = 44; // 이만큼 아래로 끌면 새 창으로
const DRAG_SLOP = 6;
const BLANK_NAME = '새 탭';
const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
const ICON_DETACH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6M19 5l-8 8M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>';

const tabs = []; // {id, path, name, el, frame}
let active = null;
let seq = 0;
let fullscreen = false;

const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();
const nk = (t) => t.frame.contentWindow?.__nk;

function addTab(path) {
  if (path) {
    const open = tabs.find((t) => same(t.path, path));
    if (open) { select(open); return open; }
  }
  // 빈 탭을 보고 있으면 그 자리에 연다
  const blank = path && active && !active.path ? active : null;
  const t = { id: ++seq, path: null, name: BLANK_NAME };
  t.frame = document.createElement('iframe');
  t.frame.title = BLANK_NAME;
  t.frame.src = 'index.html' + (path ? '?file=' + encodeURIComponent(path) : '');
  frames.append(t.frame);

  t.el = document.createElement('div');
  t.el.className = 'tab';
  t.el.setAttribute('role', 'tab');
  t.el.tabIndex = 0;
  const label = document.createElement('span');
  label.className = 't';
  const det = document.createElement('button');
  det.className = 'x det';
  det.innerHTML = ICON_DETACH;
  det.dataset.tip = '새 창으로 떼기';
  det.setAttribute('aria-label', '새 창으로 떼기');
  const x = document.createElement('button');
  x.className = 'x';
  x.innerHTML = ICON_X;
  x.dataset.tip = '탭 닫기 (Ctrl+W)';
  x.setAttribute('aria-label', '탭 닫기');
  t.el.append(label, det, x);
  strip.append(t.el);

  det.addEventListener('click', (e) => { e.stopPropagation(); detach(t); });
  x.addEventListener('click', (e) => { e.stopPropagation(); closeTab(t); });
  t.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') select(t); });
  t.el.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(t); });
  dragToDetach(t);

  tabs.push(t);
  if (path) setDoc(t, path, path.split(/[\\/]/).pop());
  else paint(t);
  select(t);
  if (blank) closeTab(blank);
  return t;
}

function paint(t) {
  t.el.querySelector('.t').textContent = t.name;
  t.el.dataset.tip = t.path || '';
  t.frame.title = t.name;
  document.body.classList.toggle('multi', tabs.length > 1);
  if (t === active) host.win('title', t.path ? `${t.name} — 넘김` : '넘김');
}

function setDoc(t, path, name) {
  t.path = path;
  t.name = name;
  paint(t);
}

function select(t) {
  if (!t) return;
  active = t;
  for (const o of tabs) {
    const on = o === t;
    o.el.classList.toggle('on', on);
    o.el.setAttribute('aria-selected', on);
    o.frame.classList.toggle('on', on);
  }
  paint(t);
  t.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  t.frame.focus();
  t.frame.contentWindow?.dispatchEvent(new Event('resize')); // 가려진 동안 바뀐 창 크기 반영
}

function closeTab(t) {
  const i = tabs.indexOf(t);
  if (i < 0) return;
  nk(t)?.saveNow();
  tabs.splice(i, 1);
  t.el.remove();
  t.frame.remove();
  if (!tabs.length) { active = null; addTab(null); return; }
  if (active === t) select(tabs[Math.min(i, tabs.length - 1)]);
  else document.body.classList.toggle('multi', tabs.length > 1);
}

// 탭을 새 창으로: 그 파일을 새 창에서 다시 연다(보던 쪽 · 표시는 저장돼 있어 이어짐)
function detach(t) {
  if (tabs.length < 2 || !t.path) return;
  nk(t)?.saveNow();
  host.win('new', t.path);
  closeTab(t);
}

function dragToDetach(t) {
  let from = null;
  t.el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('.x')) return;
    from = { x: e.clientX, y: e.clientY, moved: false };
    t.el.setPointerCapture(e.pointerId);
  });
  t.el.addEventListener('pointermove', (e) => {
    if (!from) return;
    const dy = e.clientY - from.y;
    if (Math.hypot(e.clientX - from.x, dy) > DRAG_SLOP) from.moved = true;
    t.el.classList.toggle('out', tabs.length > 1 && !!t.path && dy > DETACH_PULL);
  });
  const end = (e) => {
    if (!from) return;
    const out = t.el.classList.contains('out') && e.type === 'pointerup';
    t.el.classList.remove('out');
    from = null;
    if (out) detach(t);
    else if (e.type === 'pointerup') select(t);
  };
  t.el.addEventListener('pointerup', end);
  t.el.addEventListener('pointercancel', end);
}

function step(d) {
  if (tabs.length < 2) return;
  select(tabs[(tabs.indexOf(active) + d + tabs.length) % tabs.length]);
}

function onKey(key) {
  if (key === 'next') step(1);
  else if (key === 'prev') step(-1);
  else if (key === 'close') closeTab(active);
  else if (key === 'new') addTab(null);
}

// 탭 안 뷰어가 보내는 말
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  const t = tabs.find((o) => o.frame.contentWindow === e.source);
  const d = e.data;
  if (!t || !d) return;
  if (d.type === 'doc') {
    const dup = tabs.find((o) => o !== t && same(o.path, d.path));
    setDoc(t, d.path, d.name);
    if (dup) closeTab(dup);
  } else if (d.type === 'open' && typeof d.path === 'string') addTab(d.path);
  else if (d.type === 'key') onKey(d.key);
});

window.addEventListener('keydown', (e) => {
  if (!e.ctrlKey && !e.metaKey) return; // 맥은 Cmd
  const c = e.key.toLowerCase();
  if (e.key === 'Tab') { e.preventDefault(); onKey(e.shiftKey ? 'prev' : 'next'); }
  else if (c === 'w') { e.preventDefault(); onKey('close'); }
  else if (c === 't') { e.preventDefault(); onKey('new'); }
});

host.on('open-file', (p) => addTab(p));
host.on('fullscreen', (on) => {
  fullscreen = on;
  document.body.classList.toggle('fs', on);
  for (const t of tabs) t.frame.contentWindow?.postMessage({ type: 'fullscreen', on }, location.origin);
});
window.addEventListener('beforeunload', () => { for (const t of tabs) nk(t)?.saveNow(); });

$('newTab').addEventListener('click', () => addTab(null));
$('wMin').addEventListener('click', () => host.win('min'));
$('wMax').addEventListener('click', () => host.win('max'));
$('wClose').addEventListener('click', () => host.win('close'));
$('gap').addEventListener('dblclick', () => host.win('max'));

// 안내 풍선: 바로 뜸
let tipFor = null;
function showTip(el) {
  if (el === tipFor) return;
  tipFor = el;
  if (!el || !el.dataset.tip) { tipEl.hidden = true; return; }
  const m = el.dataset.tip.match(/^(.*?)\s*\(([^)]+)\)$/);
  const label = document.createElement('span');
  label.textContent = m ? m[1] : el.dataset.tip;
  tipEl.replaceChildren(label);
  if (m) { const k = document.createElement('kbd'); k.textContent = m[2]; tipEl.append(k); }
  tipEl.hidden = false;
  const r = el.getBoundingClientRect(), w = tipEl.getBoundingClientRect().width;
  tipEl.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8) + 'px';
  tipEl.style.top = r.bottom + 6 + 'px';
}
document.addEventListener('pointerover', (e) => showTip(e.target.closest?.('[data-tip]') || null));
document.addEventListener('pointerdown', () => showTip(null), true);
document.addEventListener('pointerleave', () => showTip(null));

host.win('state').then((st) => { if (st?.fullscreen) { fullscreen = true; document.body.classList.add('fs'); } });
host.initialFile().then((p) => addTab(p || null));
window.__shell = { tabs, addTab, closeTab, detach, select, get active() { return active; } }; // 확인용
