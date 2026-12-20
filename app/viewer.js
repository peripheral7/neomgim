// 넘김 — 화면 동작
import * as pdfjs from '../node_modules/pdfjs-dist/build/pdf.min.mjs';

import { initAI, AI_W } from './ai.js';
import { readingOrder } from './layout.js';
import { initLibrary } from './library.js';
import { initConvert, kindOf } from './convert.js';
import Tesseract from '../node_modules/tesseract.js/dist/tesseract.esm.min.js';

const NM = new URL('../node_modules/', import.meta.url).href;
const TESSDATA = new URL('../tessdata', import.meta.url).href;
const PDFJS = new URL('../node_modules/pdfjs-dist/', import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.mjs';

const EMBED = window.parent !== window; // 탭 안
const host = EMBED ? window.parent.host : window.host; // 탭은 같은 출처라 탭 줄의 것을 씀
const tellShell = (msg) => EMBED && window.parent.postMessage(msg, location.origin);
if (EMBED) document.body.classList.add('embed');
const $ = (id) => document.getElementById(id);
const body = document.body;

// ── 기준 값 ──
const BAR_H = 48;
const RAIL_W = 208;
const TOP_ZONE = 56; // 막대 뜨는 높이
const BAR_HIDE_MS = 600;
const RAIL_HIDE_MS = 260;
const IDLE_MS = 2200;
const BADGE_MS = 1100;
const TOAST_MS = 1800;
const TOAST_PER_CHAR_MS = 70; // 긴 알림은 읽을 만큼 더 오래
const TOAST_MAX_MS = 7000;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 8;
const ZOOM_STEP = 1.2;
const MAX_CANVAS_PX = 20e6;
const CACHE_MAX = 6;
const THUMB_W = 176;
const WHEEL_GAP_MS = 28;
const WHEEL_STEP = 50; // 이만큼 모이면 한 쪽
const EDGE_W = 56; // 왼쪽 호버 폭
const TURN_MS = 160;
const TURN_SHIFT = 28; // 밀기 전환 거리(px)
// 넘김 전환: 설정에서 고름. dir = 다음 +1 · 앞 -1
const TURNS = {
  none: null,
  fade: () => [{ opacity: 0.55 }, { opacity: 1 }],
  updown: (dir) => [{ translate: `0 ${dir * TURN_SHIFT}px`, opacity: 0.92 }, { translate: '0 0', opacity: 1 }],
  side: (dir) => [{ translate: `${dir * TURN_SHIFT}px 0`, opacity: 0.92 }, { translate: '0 0', opacity: 1 }],
  zoom: () => [{ scale: 0.97, opacity: 0.92 }, { scale: 1, opacity: 1 }],
};
const TURN_DEFAULT = 'fade';
const PREFS_KEY = 'nk-prefs';
const TILT_MAX = 15;
const HL_W = 16; // pt
const PEN_W = 2.2;
const ERASE_R = 9;
const PRINT_SCALE = 2;
const SAVE_MS = 400;
const OCR_PX = 2600; // 긴 변
const OCR_MIN_CONF = 50;
const OCR_FONT = 0.82; // 줄 높이 대비 글자
const NATIVE_TEXT_MIN = 20; // 이만큼 글자가 있으면 건너뜀
const NOTE_FOCUS_MS = 60;
const POPS = ['tiltPop', 'findPop', 'ocrPop', 'setPop', 'printPop', 'savePop'];
const COLORS = {
  hl: ['#ffd60a', '#32d74b', '#64d2ff', '#ff9f0a', '#ff6482'],
  pen: ['#ff453a', '#0a84ff', '#30d158', '#1c1c1e', '#ffffff'],
};

const ICONS = {
  open: '<path d="M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9.5A1.5 1.5 0 0 0 19.5 8H12l-2-2.5H4.5A1.5 1.5 0 0 0 3 7z"/>',
  prev: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  next: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/>',
  tilt: '<path d="M4 19h16"/><path d="M4 19 17 6"/><path d="M12 19a8 8 0 0 0-2.3-5.7"/>',
  hl: '<path d="m14 4 6 6-8.5 8.5H7l-1.5-1.5v-4.5z"/><path d="M4 21h7"/>',
  pen: '<path d="m4 20 1-4.5L16.5 4l3.5 3.5L8.5 19z"/><path d="m14 6.5 3.5 3.5"/>',
  note: '<path d="M5 4.5h14v10l-5 5H5z"/><path d="M14 19.5v-5h5"/>',
  erase: '<path d="m8.5 19.5-4-4a1.5 1.5 0 0 1 0-2.1l8.4-8.4a1.5 1.5 0 0 1 2.1 0l4.5 4.5a1.5 1.5 0 0 1 0 2.1l-7.9 7.9z"/><path d="M9 9.5 15 15.5M8.5 19.5H20"/>',
  laser: '<circle cx="12" cy="12" r="2.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  print: '<path d="M7 8V4h10v4"/><rect x="3.5" y="8" width="17" height="8.5" rx="1.5"/><path d="M7 14h10v6H7z"/>',
  fs: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  pin: '<path d="M9 3.5h6l-1 5.5 3 3v1.5H7V12l3-3z"/><path d="M12 13.5V21"/>',
  rail: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M9 5v14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
  wmin: '<path d="M4 12h16"/>',
  wmax: '<rect x="4.5" y="4.5" width="15" height="15"/>',
  wclose: '<path d="m5 5 14 14M19 5 5 19"/>',
  ocr: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8.5 9h7M12 9v6.5"/>',
  save: '<path d="M5 4.5h11l3.5 3.5v11.5H5z"/><path d="M8 4.5v5h7v-5M8 19.5v-6h8v6"/>',
  conv: '<path d="M4 8h14.5M15 4.5 18.5 8 15 11.5M20 16H5.5M9 12.5 5.5 16 9 19.5"/>',
};
for (const el of document.querySelectorAll('[data-ico]')) {
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[el.dataset.ico]}</svg>`;
  if (el.title && !el.getAttribute('aria-label')) el.setAttribute('aria-label', el.title);
}

// 안내 풍선: 바로 뜸
for (const el of document.querySelectorAll('[title]')) {
  if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', el.title);
  el.dataset.tip = el.title;
  el.removeAttribute('title');
}
const tipEl = document.getElementById('tip');
let tipFor = null;
function showTip(el) {
  if (el === tipFor) return;
  tipFor = el;
  if (!el) { tipEl.hidden = true; return; }
  const m = el.dataset.tip.match(/^(.*?)\s*\(([^)]+)\)$/);
  const label = document.createElement('span');
  label.textContent = m ? m[1] : el.dataset.tip;
  tipEl.replaceChildren(label);
  if (m) { const k = document.createElement('kbd'); k.textContent = m[2]; tipEl.append(k); }
  tipEl.hidden = false;
  const r = el.getBoundingClientRect(), t = tipEl.getBoundingClientRect();
  const below = r.bottom + 8 + t.height < window.innerHeight;
  tipEl.style.left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8) + 'px';
  tipEl.style.top = (below ? r.bottom + 8 : r.top - t.height - 8) + 'px';
}
document.addEventListener('pointerover', (e) => showTip(e.target.closest?.('[data-tip]') || null));
document.addEventListener('pointerdown', () => showTip(null), true);
document.addEventListener('pointerleave', () => showTip(null));

// ── 상태 ──
const S = {
  pdf: null, path: null, name: '', n: 0, p: 1, z: 1,
  rotAll: 0, rotPage: {}, tiltAll: 0, tiltPage: {}, annots: {},
  tool: null, color: { hl: COLORS.hl[0], pen: COLORS.pen[0] },
  aiOpen: false, fs: false, railPin: false, noAnim: false, turn: TURN_DEFAULT, railHover: false, barHover: false, barHold: 0,
};
let cur = null; // 지금 보이는 쪽 {p, page, vp, g, s}
let showTok = 0;
let textTask = null;
const pages = new Map();
const canvases = new Map(); // key → Promise<canvas>
const rendering = new Map(); // key → {task, p}
const history = [];

const stage = $('stage'), box = $('box'), pageEl = $('page'), canvasHost = $('canvasHost');
const ocrEl = $('ocr');
const textEl = $('text'), ink = $('ink'), notesEl = $('notes');

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = (v) => Math.round(v * 10) / 10;
const rotOf = (p) => (((S.rotAll + (S.rotPage[p] || 0)) % 360) + 360) % 360;
const tiltOf = (p) => (p in S.tiltPage ? S.tiltPage[p] : S.tiltAll);

function getPage(p) {
  if (!pages.has(p)) pages.set(p, S.pdf.getPage(p));
  return pages.get(p);
}

function geom(vp, p) {
  const th = rotOf(p) + tiltOf(p);
  const r = (th * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  return { w: vp.width, h: vp.height, th, bw: vp.width * c + vp.height * s, bh: vp.width * s + vp.height * c };
}
// 창 모드: 막대가 늘 떠 있어 그 아래에 맞춤
const stageH = () => window.innerHeight - (S.fs ? 0 : BAR_H);
// 목록 고정: 목록 옆 영역에 맞춤
const stageW = () => window.innerWidth - (S.railPin && S.pdf ? RAIL_W : 0) - (S.aiOpen && S.pdf ? AI_W : 0) - (S.pdf ? S.sideW || 0 : 0);
const fitScale = (g) => Math.min(stageW() / g.bw, stageH() / g.bh);

// ── 그리기 ──
function renderCanvas(page, vp, s) {
  const dpr = window.devicePixelRatio || 1;
  let k = s * dpr;
  if (vp.width * vp.height * k * k > MAX_CANVAS_PX) k = Math.sqrt(MAX_CANVAS_PX / (vp.width * vp.height));
  const key = `${page.pageNumber}|${Math.round(vp.width * k)}`;
  if (canvases.has(key)) {
    const v = canvases.get(key);
    canvases.delete(key);
    canvases.set(key, v);
    return v;
  }
  const canvas = document.createElement('canvas');
  const view = page.getViewport({ scale: k });
  canvas.width = Math.round(view.width);
  canvas.height = Math.round(view.height);
  const task = page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), canvas, viewport: view });
  rendering.set(key, { task, p: page.pageNumber });
  const pr = task.promise.then(() => canvas).finally(() => rendering.delete(key));
  pr.catch(() => canvases.delete(key));
  canvases.set(key, pr);
  for (const k0 of canvases.keys()) {
    if (canvases.size <= CACHE_MAX) break;
    if (k0 !== key) canvases.delete(k0);
  }
  return pr;
}

function layout() {
  if (!cur) return;
  const { g, s } = cur;
  box.style.width = g.bw * s + 'px';
  box.style.height = g.bh * s + 'px';
  pageEl.style.width = g.w * s + 'px';
  pageEl.style.height = g.h * s + 'px';
  pageEl.style.transform = `rotate(${g.th}deg) translate(-50%, -50%)`; // 기준점(0 0)이 슬라이드 가운데
  textEl.style.setProperty('--total-scale-factor', s);
  textEl.style.setProperty('--scale-factor', s);
  ocrEl.style.setProperty('--s', s);
  pageEl.style.setProperty('--s', s);
  ink.setAttribute('viewBox', `0 0 ${g.w} ${g.h}`);
  body.classList.toggle('fit', S.z <= 1);
  for (const n of notesEl.children) n.style.rotate = -g.th + 'deg';
  if (document.activeElement !== $('zoomIn')) $('zoomIn').value = Math.round(S.z * 100) + '%';
}

async function show(p, dir = 0) {
  if (!S.pdf) return;
  p = clamp(Math.round(p) || 1, 1, S.n);
  const turned = !cur || cur.p !== p;
  S.p = p;
  const tok = ++showTok;
  $('pgIn').value = p;
  $('bPrev').disabled = p <= 1;
  $('bNext').disabled = p >= S.n;
  markThumb();
  for (const r of rendering.values()) if (Math.abs(r.p - p) > 1) r.task.cancel(); // 지나친 쪽 그리기 멈춤
  const page = await getPage(p);
  if (tok !== showTok) return;
  const vp = page.getViewport({ scale: 1 });
  const g = geom(vp, p);
  const s = fitScale(g) * S.z;
  let canvas;
  try {
    canvas = await renderCanvas(page, vp, s);
  } catch (e) {
    if (tok !== showTok || e?.name === 'RenderingCancelledException') return;
    console.error(e);
    toast('이 쪽을 그리지 못했어요');
    return;
  }
  if (tok !== showTok) return;
  cur = { p, page, vp, g, s };
  layout();
  canvasHost.replaceChildren(canvas);
  if (turned) {
    closeNote();
    drawText();
    drawInk();
    window.dispatchEvent(new CustomEvent('nk:page'));
    if (dir && !S.noAnim && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const frames = TURNS[S.turn]?.(dir);
      if (frames) pageEl.animate(frames, { duration: TURN_MS, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    badge(`${p} / ${S.n}`);
    saveSoon();
  }
  for (const q of [p + 1, p - 1]) {
    if (q < 1 || q > S.n) continue;
    getPage(q).then((pg) => {
      if (tok !== showTok) return;
      const v = pg.getViewport({ scale: 1 });
      renderCanvas(pg, v, fitScale(geom(v, q)) * S.z).catch(() => {});
    });
  }
}

let refitT = 0;
function refit() {
  if (!cur) return;
  cur.g = geom(cur.vp, cur.p);
  cur.s = fitScale(cur.g) * S.z;
  layout();
  clearTimeout(refitT);
  refitT = setTimeout(() => show(S.p), 140);
}

const go = (d) => { const q = clamp(S.p + d, 1, S.n); if (q !== S.p) show(q, d > 0 ? 1 : -1); };
function setZoom(z) {
  S.z = clamp(z, ZOOM_MIN, ZOOM_MAX);
  if (Math.abs(S.z - 1) < 0.04) S.z = 1;
  refit();
}

// ── 글자 겹 · 찾기 ──
const find = { q: '', hits: [], i: -1, texts: new Map(), native: new Map(), tok: 0 };

// 글자 겹의 조각을 읽는 순서(layout.js)대로 다시 넣는다. 끌어서 고를 때 · 복사할 때 이 순서를 따른다
// 줄 끝에는 줄바꿈, 같은 줄의 떨어진 조각 사이에는 빈칸을 넣어 복사한 글이 붙지 않게 한다
function orderLayer(layer, runs, g) {
  const frag = document.createDocumentFragment();
  readingOrder(runs, g.h).forEach((block, bi) => {
    if (bi) frag.append(document.createElement('br'));
    for (const line of block) {
      line.forEach((r, i) => {
        if (i) {
          const prev = line[i - 1], sp = document.createElement('span');
          sp.textContent = ' ';
          sp.className = 'sp';
          sp.style.left = ((prev.x + prev.w) / g.w) * 100 + '%';
          sp.style.top = (prev.y / g.h) * 100 + '%';
          sp.style.fontSize = `calc(var(--s) * ${r1(prev.h * 0.8)}px)`;
          frag.append(sp);
        }
        frag.append(r.el);
      });
      frag.append(document.createElement('br'));
    }
  });
  const end = document.createElement('div');
  end.className = 'endOfContent';
  layer.replaceChildren(frag, end);
}

// 끌어서 고르는 동안: 빈 곳에 닿아도 선택이 쪽 끝까지 튀지 않게 받침(endOfContent)을 지금 고르는 글 바로 뒤로 옮긴다
const SEL_LAYERS = [textEl, ocrEl];
let selPrev = null;
function selReset(layer) {
  const end = layer.querySelector('.endOfContent');
  if (end) { layer.append(end); end.style.width = ''; end.style.height = ''; }
  layer.classList.remove('selecting');
}
document.addEventListener('pointerup', () => SEL_LAYERS.forEach(selReset));
document.addEventListener('selectionchange', () => {
  const sel = getSelection();
  if (!sel.rangeCount || sel.isCollapsed) { SEL_LAYERS.forEach(selReset); selPrev = null; return; }
  const range = sel.getRangeAt(0);
  for (const l of SEL_LAYERS) { if (range.intersectsNode(l)) l.classList.add('selecting'); else selReset(l); }
  try {
    const fromStart = selPrev && (range.compareBoundaryPoints(Range.END_TO_END, selPrev) === 0 || range.compareBoundaryPoints(Range.START_TO_END, selPrev) === 0);
    let anchor = fromStart ? range.startContainer : range.endContainer;
    if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
    const layer = anchor.closest?.('#text, #ocr');
    const end = layer?.querySelector('.endOfContent');
    if (end && anchor !== layer && anchor.parentNode === layer) {
      end.style.width = layer.style.width;
      end.style.height = layer.style.height;
      layer.insertBefore(end, fromStart ? anchor : anchor.nextSibling);
    }
  } catch { /* 선택이 겹 밖으로 나감 */ }
  selPrev = range.cloneRange();
});

// 쪽의 글 조각과 자리(쪽 좌표). PDF 글자가 없으면 글자 인식 결과
async function pageRuns(p) {
  const page = await getPage(p);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const runs = [];
  for (const it of tc.items) {
    if (!it.str?.trim()) continue;
    const t = pdfjs.Util.transform(vp.transform, it.transform);
    const size = Math.hypot(t[2], t[3]) || 10;
    runs.push({ x: t[4], y: t[5] - size, w: it.width || size * it.str.length * 0.5, h: size, str: it.str });
  }
  if (!runs.length) for (const l of ocr.data[p]?.lines || []) runs.push({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h, str: l.t });
  return { runs, w: vp.width, h: vp.height };
}
// 읽는 순서대로 묶음(빈 줄로 나눔) · 줄의 글
async function pageText(p) {
  const { runs, h } = await pageRuns(p);
  return readingOrder(runs, h).map((b) => b.map((line) => line.map((r) => r.str).join(' ').replace(/\s+/g, ' ').trim()).join('\n')).join('\n\n');
}

async function drawText() {
  textTask?.cancel();
  textEl.replaceChildren();
  ocrEl.replaceChildren();
  if (!cur) return;
  const mine = cur;
  const ocrDivs = drawOcr(mine);
  const tl = new pdfjs.TextLayer({ textContentSource: mine.page.streamTextContent(), container: textEl, viewport: mine.vp });
  textTask = tl;
  try {
    await tl.render();
  } catch {
    return;
  }
  if (cur !== mine) return;
  orderLayer(textEl, tl.textDivs.map((d) => {
    const sx = parseFloat(d.style.getPropertyValue('--scale-x')) || 1;
    return { x: d.offsetLeft / mine.s, y: d.offsetTop / mine.s, w: (d.offsetWidth * sx) / mine.s, h: d.offsetHeight / mine.s, el: d };
  }), mine.g);
  markHits([...tl.textDivs, ...ocrDivs]);
}

function markHits(divs) {
  if (!find.q) return;
  const q = find.q.toLowerCase();
  let k = 0;
  const curHit = find.hits[find.i];
  for (const div of divs) {
    const t = div.textContent;
    const low = t.toLowerCase();
    let at = low.indexOf(q);
    if (at < 0) continue;
    const frag = document.createDocumentFragment();
    let from = 0;
    while (at >= 0) {
      frag.append(t.slice(from, at));
      const m = document.createElement('mark');
      m.textContent = t.slice(at, at + q.length);
      if (curHit && curHit.p === cur.p && curHit.k === k) m.className = 'cur';
      frag.append(m);
      k++;
      from = at + q.length;
      at = low.indexOf(q, from);
    }
    frag.append(t.slice(from));
    div.replaceChildren(frag);
  }
}

async function pageItems(p) {
  if (!find.texts.has(p)) {
    const page = await getPage(p);
    const tc = await page.getTextContent();
    const native = tc.items.map((it) => (it.str || '').toLowerCase());
    find.native.set(p, native.join('').replace(/\s/g, '').length);
    find.texts.set(p, [...native, ...(ocr.data[p]?.lines || []).map((l) => l.t.toLowerCase())]);
  }
  return find.texts.get(p);
}

async function runFind(q) {
  const tok = ++find.tok;
  find.q = q.trim();
  find.hits = [];
  find.i = -1;
  $('findCount').textContent = '';
  if (!find.q || !S.pdf) { drawText(); return; }
  const low = find.q.toLowerCase();
  for (let p = 1; p <= S.n; p++) {
    const items = await pageItems(p);
    if (tok !== find.tok) return;
    let k = 0;
    for (const str of items) {
      let at = str.indexOf(low);
      while (at >= 0) { find.hits.push({ p, k: k++ }); at = str.indexOf(low, at + low.length); }
    }
  }
  if (!find.hits.length) { $('findCount').textContent = '없음'; drawText(); return; }
  const first = find.hits.findIndex((h) => h.p >= S.p);
  stepFind(0, first < 0 ? 0 : first);
}

function stepFind(d, at) {
  const n = find.hits.length;
  if (!n) return;
  find.i = at != null ? at : (find.i + d + n) % n;
  $('findCount').textContent = `${find.i + 1} / ${n}`;
  const h = find.hits[find.i];
  if (h.p !== S.p) show(h.p, h.p > S.p ? 1 : -1);
  else drawText();
}

// ── 형광펜 · 펜 · 메모 ──
const list = (p) => (S.annots[p] ||= []);
const SVGNS = 'http://www.w3.org/2000/svg';

function pathD(pts) {
  if (pts.length < 4) return `M${pts[0]} ${pts[1]}l0.01 0`;
  let d = `M${pts[0]} ${pts[1]}`;
  if (pts.length === 4) return d + `L${pts[2]} ${pts[3]}`;
  for (let i = 2; i < pts.length - 2; i += 2) {
    d += `Q${pts[i]} ${pts[i + 1]} ${r1((pts[i] + pts[i + 2]) / 2)} ${r1((pts[i + 1] + pts[i + 3]) / 2)}`;
  }
  return d + `L${pts[pts.length - 2]} ${pts[pts.length - 1]}`;
}

function strokeEl(a) {
  const el = document.createElementNS(SVGNS, 'path');
  el.setAttribute('d', pathD(a.pts));
  el.setAttribute('stroke', a.c);
  el.setAttribute('stroke-width', a.w);
  if (a.t === 'hl') el.setAttribute('class', 'hl');
  return el;
}

function drawInk() {
  ink.replaceChildren();
  notesEl.replaceChildren();
  if (!cur) return;
  for (const a of list(cur.p)) {
    if (a.t === 'note') notesEl.append(noteEl(a));
    else ink.append(strokeEl(a));
  }
}

function noteEl(a) {
  const b = document.createElement('button');
  b.className = 'note';
  b.style.left = (a.x / cur.g.w) * 100 + '%';
  b.style.top = (a.y / cur.g.h) * 100 + '%';
  b.style.rotate = -cur.g.th + 'deg';
  b.title = a.text || '메모';
  b.setAttribute('aria-label', '메모 열기');
  b.addEventListener('click', (e) => { e.stopPropagation(); openNote(a, b); });
  return b;
}

function ptOf(e) {
  const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(ink.getScreenCTM().inverse());
  return [r1(clamp(q.x, 0, cur.g.w)), r1(clamp(q.y, 0, cur.g.h))];
}

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = dx || dy ? clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function eraseAt([x, y]) {
  const arr = list(cur.p);
  for (let i = arr.length - 1; i >= 0; i--) {
    const a = arr[i];
    if (a.t === 'note') continue;
    const lim = ERASE_R + a.w / 2;
    let hit = a.pts.length === 2 && Math.hypot(x - a.pts[0], y - a.pts[1]) < lim;
    for (let j = 0; !hit && j + 3 < a.pts.length; j += 2) hit = distSeg(x, y, a.pts[j], a.pts[j + 1], a.pts[j + 2], a.pts[j + 3]) < lim;
    if (hit) {
      arr.splice(i, 1);
      history.push({ kind: 'del', p: cur.p, a, i });
      drawInk();
      saveSoon();
      return;
    }
  }
}

let draft = null;
ink.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !cur) return;
  const t = S.tool;
  if (t === 'note') {
    const [x, y] = ptOf(e);
    const a = { t: 'note', x, y, text: '' };
    list(cur.p).push(a);
    history.push({ kind: 'add', p: cur.p, a });
    drawInk();
    setTool(null);
    openNote(a, notesEl.lastElementChild);
    saveSoon();
    return;
  }
  ink.setPointerCapture(e.pointerId);
  if (t === 'erase') { draft = { erase: true }; eraseAt(ptOf(e)); return; }
  if (t !== 'hl' && t !== 'pen') return;
  const a = { t, c: S.color[t], w: t === 'hl' ? HL_W : PEN_W, pts: ptOf(e) };
  draft = { a, el: strokeEl(a) };
  ink.append(draft.el);
});
ink.addEventListener('pointermove', (e) => {
  if (!draft) return;
  const q = ptOf(e);
  if (draft.erase) { eraseAt(q); return; }
  const pts = draft.a.pts;
  if (e.shiftKey) {
    pts.length = 2;
    pts.push(q[0], q[1]);
  } else {
    const n = pts.length;
    if (Math.hypot(q[0] - pts[n - 2], q[1] - pts[n - 1]) < 0.8) return;
    pts.push(q[0], q[1]);
  }
  draft.el.setAttribute('d', pathD(pts));
});
function endDraft() {
  if (!draft) return;
  const d = draft;
  draft = null;
  if (d.erase) return;
  list(cur.p).push(d.a);
  history.push({ kind: 'add', p: cur.p, a: d.a });
  saveSoon();
}
ink.addEventListener('pointerup', endDraft);
ink.addEventListener('pointercancel', endDraft);

// 기울기 · 돌림 고침 앞의 값을 남긴다. 이어서 고치는 동안은 하나로 묶는다
const VIEW_UNDO_GAP_MS = 900;
function markView() {
  const last = history[history.length - 1];
  const now = Date.now();
  if (last?.kind === 'view' && now - last.at < VIEW_UNDO_GAP_MS) { last.at = now; return; }
  history.push({ kind: 'view', at: now, p: S.p, v: { rotAll: S.rotAll, rotPage: { ...S.rotPage }, tiltAll: S.tiltAll, tiltPage: { ...S.tiltPage } } });
}

function undo() {
  const h = history.pop();
  if (!h) return;
  if (h.kind === 'view') {
    Object.assign(S, h.v);
    canvases.clear();
    if (!$('tiltPop').hidden) syncTilt();
    if (cur && h.p !== cur.p) show(h.p); else refit();
    refreshThumbs();
    saveSoon();
    return;
  }
  const arr = list(h.p);
  if (h.kind === 'add') { const i = arr.indexOf(h.a); if (i >= 0) arr.splice(i, 1); }
  else arr.splice(Math.min(h.i, arr.length), 0, h.a);
  if (cur && h.p === cur.p) drawInk();
  else show(h.p);
  closeNote();
  saveSoon();
}

let noteOpen = null;
function openNote(a, el) {
  closeNote();
  noteOpen = { a, el, p: cur.p, at: performance.now() };
  const pop = $('notePop');
  pop.hidden = false;
  $('noteText').value = a.text;
  const r = el.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.left = clamp(r.right + 10, 8, window.innerWidth - pr.width - 8) + 'px';
  pop.style.top = clamp(r.top - 8, 8, window.innerHeight - pr.height - 8) + 'px';
  holdBar();
  setTimeout(() => { if (noteOpen?.a === a) $('noteText').focus(); }, NOTE_FOCUS_MS); // 누름이 끝난 뒤에 글 칸으로
}
function closeNote() {
  if (!noteOpen) return;
  const { a, p } = noteOpen;
  noteOpen = null;
  $('notePop').hidden = true;
  if (!a.text.trim()) {
    const arr = list(p), i = arr.indexOf(a);
    if (i >= 0) arr.splice(i, 1);
    if (cur && cur.p === p) drawInk();
    saveSoon();
  }
  holdBar();
}
$('noteText').addEventListener('input', (e) => { if (noteOpen) { noteOpen.a.text = e.target.value; noteOpen.el.title = e.target.value; saveSoon(); } });
$('noteClose').addEventListener('click', closeNote);
$('noteDel').addEventListener('click', () => { if (noteOpen) { noteOpen.a.text = ''; closeNote(); } });

function setTool(t) {
  S.tool = S.tool === t ? null : t;
  for (const c of [...body.classList]) if (c.startsWith('tool-')) body.classList.remove(c);
  if (S.tool) body.classList.add('tool-' + S.tool);
  for (const b of document.querySelectorAll('[data-tool]')) {
    const on = b.dataset.tool === S.tool;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  }
  const sw = $('swatches');
  const set = COLORS[S.tool];
  sw.hidden = !set;
  if (set) {
    if (sw.parentNode !== body) body.append(sw); // 막대 밖에 띄움
    const r = document.querySelector(`[data-tool="${S.tool}"]`).getBoundingClientRect();
    sw.style.left = clamp(r.left + r.width / 2, 90, window.innerWidth - 90) + 'px';
    sw.replaceChildren(...set.map((c) => {
      const b = document.createElement('button');
      b.className = 'sw' + (S.color[S.tool] === c ? ' on' : '');
      b.style.background = c;
      b.setAttribute('aria-label', '색 ' + c);
      return b;
    }));
  }
  $('laser').hidden = S.tool !== 'laser';
  holdBar();
}
// 색 고름: 같은 도구 유지
function pickColor(tool, c) {
  S.color[tool] = c;
  for (const b of $('swatches').children) b.classList.toggle('on', b.style.background === c || rgbHex(b.style.background) === c);
}
function rgbHex(v) {
  const m = v.match(/\d+/g);
  return m ? '#' + m.slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('') : v;
}
$('swatches').addEventListener('click', (e) => {
  const b = e.target.closest('.sw');
  if (b) pickColor(S.tool, rgbHex(b.style.background));
});
for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => setTool(b.dataset.tool));

// ── 왼쪽 쪽 목록 ──
const thumbs = $('thumbs');
let thumbChain = Promise.resolve();
let thumbGen = 0;
const thumbIO = new IntersectionObserver((ents) => {
  for (const en of ents) if (en.isIntersecting && !en.target.dataset.done) queueThumb(en.target);
}, { root: thumbs, rootMargin: '300px 0px' });

function queueThumb(el) {
  el.dataset.done = '1';
  const gen = thumbGen;
  thumbChain = thumbChain.then(async () => {
    if (gen !== thumbGen || !S.pdf) return;
    const p = +el.dataset.p;
    const page = await getPage(p);
    const rot = (page.rotate + rotOf(p)) % 360;
    const base = page.getViewport({ scale: 1, rotation: rot });
    const view = page.getViewport({ scale: (THUMB_W * (window.devicePixelRatio || 1)) / base.width, rotation: rot });
    const c = document.createElement('canvas');
    c.width = Math.round(view.width);
    c.height = Math.round(view.height);
    await page.render({ canvasContext: c.getContext('2d', { alpha: false }), canvas: c, viewport: view }).promise;
    if (gen !== thumbGen) return;
    const pic = el.firstElementChild;
    pic.style.aspectRatio = `${base.width} / ${base.height}`;
    pic.replaceChildren(c);
  }).catch((e) => console.error('thumb', e));
}

async function buildThumbs() {
  thumbGen++;
  thumbIO.disconnect();
  const first = (await getPage(1)).getViewport({ scale: 1, rotation: ((await getPage(1)).rotate + rotOf(1)) % 360 });
  const frag = document.createDocumentFragment();
  for (let p = 1; p <= S.n; p++) {
    const b = document.createElement('button');
    b.className = 'thumb';
    b.dataset.p = p;
    b.setAttribute('aria-label', `${p}쪽`);
    b.innerHTML = `<span class="pic" style="aspect-ratio:${first.width}/${first.height}"></span><span class="no">${p}</span>`;
    frag.append(b);
  }
  thumbs.replaceChildren(frag);
  for (const b of thumbs.children) thumbIO.observe(b);
  markThumb();
}
function refreshThumbs() {
  thumbGen++;
  thumbIO.disconnect();
  for (const b of thumbs.children) { delete b.dataset.done; thumbIO.observe(b); }
}
function markThumb(scroll) {
  const old = thumbs.querySelector('.thumb.on');
  const now = thumbs.children[S.p - 1];
  if (old !== now) { old?.classList.remove('on'); now?.classList.add('on'); }
  if (now && (scroll || body.classList.contains('rail-on'))) now.scrollIntoView({ block: scroll ? 'center' : 'nearest' });
}
thumbs.addEventListener('click', (e) => {
  const b = e.target.closest('.thumb');
  if (b) show(+b.dataset.p, +b.dataset.p > S.p ? 1 : -1);
});

// ── 막대 · 목록 뜨고 지기, 슬라이드 줄이기 ──
let barT = 0, railT = 0;
function chrome() {
  const popOpen = POPS.some((p) => !$(p).hidden);
  const drawTool = S.tool && S.tool !== 'laser';
  const barOn = !S.fs || !S.pdf || S.barHover || popOpen || drawTool || Date.now() < S.barHold;
  const railOn = !!S.pdf && (S.railPin || S.railHover);
  body.classList.toggle('bar-on', barOn);
  const was = body.classList.contains('rail-on');
  body.classList.toggle('rail-on', railOn);
  if (railOn && !was) {
    const s = thumbs.style.scrollBehavior;
    thumbs.style.scrollBehavior = 'auto';
    markThumb(true);
    thumbs.style.scrollBehavior = s;
  }
  const W = stageW(), H = stageH();
  body.classList.toggle('pin', S.railPin);
  const rw = railOn && !S.railPin ? RAIL_W : 0, bh = barOn && S.pdf && S.fs ? BAR_H : 0;
  const sc = Math.min((W - rw) / W, (H - bh) / H);
  stage.style.setProperty('--sc', sc);
  stage.style.setProperty('--tx', rw / 2 + 'px');
  body.style.setProperty('--slide-cx', ((railOn ? RAIL_W : 0) - (S.aiOpen && S.pdf ? AI_W : 0) - (S.pdf ? S.sideW || 0 : 0)) / 2 + 'px'); // 슬라이드 가운데
  stage.style.setProperty('--ty', bh / 2 + 'px');
}
function holdBar(ms = 0) {
  if (ms) {
    S.barHold = Date.now() + ms;
    clearTimeout(barT);
    barT = setTimeout(chrome, ms + 20);
  }
  chrome();
}
function barHover(on) {
  clearTimeout(barT);
  if (on) { S.barHover = true; chrome(); }
  else barT = setTimeout(() => { S.barHover = false; chrome(); }, BAR_HIDE_MS);
}
function railHover(on) {
  clearTimeout(railT);
  if (on) { S.railHover = true; chrome(); }
  else railT = setTimeout(() => { S.railHover = false; chrome(); }, RAIL_HIDE_MS);
}
let railWant = false;
function railNear(e) {
  const want = !!e.target.closest?.('#rail') || (e.clientX < EDGE_W && e.clientY > BAR_H && !e.buttons && !e.target.closest?.('.pop'));
  if (want === railWant) return;
  railWant = want;
  railHover(want);
}
function savePrefs() { localStorage.setItem(PREFS_KEY, JSON.stringify({ railPin: S.railPin, noAnim: S.noAnim, turn: S.turn })); }
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    S.railPin = !!p.railPin;
    S.noAnim = !!p.noAnim;
    S.turn = p.turn in TURNS ? p.turn : TURN_DEFAULT;
  } catch { /* 처음 */ }
}
// 다른 탭 · 창에서 바꾼 설정 반영
window.addEventListener('storage', (e) => { if (e.key === PREFS_KEY) { loadPrefs(); applyPrefs(); } });
function applyPrefs() {
  for (const id of ['railPin', 'bRail']) { $(id).setAttribute('aria-pressed', S.railPin); }
  $('optPin').checked = S.railPin;
  $('optNoAnim').checked = S.noAnim;
  $('optTurn').value = S.turn;
  $('optTurn').disabled = S.noAnim;
  body.classList.toggle('no-anim', S.noAnim);
  chrome();
  refit();
}
function togglePin(on = !S.railPin) {
  S.railPin = on;
  savePrefs();
  applyPrefs();
}
$('railPin').addEventListener('click', () => togglePin());
$('bRail').addEventListener('click', () => togglePin());
$('optPin').addEventListener('change', (e) => togglePin(e.target.checked));
$('optNoAnim').addEventListener('change', (e) => { S.noAnim = e.target.checked; savePrefs(); applyPrefs(); });
$('optTurn').addEventListener('change', (e) => { S.turn = e.target.value; savePrefs(); applyPrefs(); });
$('bSet').addEventListener('click', () => openPop('setPop', $('bSet')));

let idleT = 0;
window.addEventListener('pointermove', (e) => {
  const overBar = e.clientY < TOP_ZONE || !!e.target.closest?.('#bar, .pop');
  if (overBar !== S.barHover || overBar) barHover(overBar);
  railNear(e);
  if (S.tool === 'laser') $('laser').style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  body.classList.remove('idle');
  clearTimeout(idleT);
  idleT = setTimeout(() => body.classList.add('idle'), IDLE_MS);
});
document.addEventListener('pointerleave', () => { barHover(false); railWant = false; railHover(false); });

// ── 표시 ──
let badgeT = 0, toastT = 0;
function badge(t) {
  const el = $('badge');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(badgeT);
  badgeT = setTimeout(() => el.classList.remove('on'), BADGE_MS);
}
function toast(t, ms = Math.min(TOAST_MAX_MS, Math.max(TOAST_MS, 900 + String(t).length * TOAST_PER_CHAR_MS))) {
  const el = $('toast');
  el.textContent = t;
  el.classList.add('on');
  clearTimeout(toastT);
  if (ms) toastT = setTimeout(() => el.classList.remove('on'), ms);
}

// ── 작은 창 ──
function openPop(id, anchor) {
  for (const p of POPS) if (p !== id) $(p).hidden = true;
  const pop = $(id);
  const willOpen = pop.hidden;
  pop.hidden = !willOpen;
  if (willOpen) {
    const r = anchor.getBoundingClientRect();
    const w = pop.getBoundingClientRect().width;
    const left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8);
    pop.style.left = left + 'px';
    pop.style.setProperty('--ox', r.left + r.width / 2 - left + 'px');
  }
  $('grid').hidden = $('tiltPop').hidden;
  chrome();
  return willOpen;
}
function closePops() {
  let any = false;
  for (const p of POPS) { if (!$(p).hidden) any = true; $(p).hidden = true; }
  $('grid').hidden = true;
  if (find.q) { find.q = ''; find.hits = []; $('findIn').value = ''; $('findCount').textContent = ''; drawText(); }
  chrome();
  return any;
}

// 기울기
function syncTilt() {
  const v = tiltOf(S.p);
  $('tiltRange').value = v;
  if (document.activeElement !== $('tiltVal')) $('tiltVal').value = v.toFixed(1);
  $('tiltAll').checked = !(S.p in S.tiltPage);
}
function setTilt(v) {
  v = r1(clamp(v, -TILT_MAX, TILT_MAX));
  if (v === tiltOf(S.p)) { syncTilt(); return; }
  markView();
  if ($('tiltAll').checked) { S.tiltAll = v; delete S.tiltPage[S.p]; }
  else S.tiltPage[S.p] = v;
  syncTilt();
  refit();
  saveSoon();
}
$('bTilt').addEventListener('click', () => { if (openPop('tiltPop', $('bTilt'))) syncTilt(); });
$('tiltRange').addEventListener('input', (e) => setTilt(+e.target.value));
$('tiltDn').addEventListener('click', () => setTilt(tiltOf(S.p) - 0.1));
$('tiltUp').addEventListener('click', () => setTilt(tiltOf(S.p) + 0.1));
$('tiltZero').addEventListener('click', () => setTilt(0));
$('tiltVal').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter') { const n = parseFloat(e.target.value); if (Number.isFinite(n)) setTilt(n); e.target.value = tiltOf(S.p).toFixed(1); e.target.blur(); }
  if (e.key === 'Escape') e.target.blur();
});
$('tiltVal').addEventListener('focus', (e) => e.target.select());
$('tiltVal').addEventListener('blur', (e) => { const n = parseFloat(e.target.value); if (Number.isFinite(n)) setTilt(n); syncTilt(); });
$('tiltAuto').addEventListener('click', () => autoTilt(false));
$('tiltAutoAll').addEventListener('click', () => autoTilt(true));
$('tiltAll').addEventListener('change', (e) => {
  markView();
  const v = tiltOf(S.p);
  if (e.target.checked) { S.tiltAll = v; S.tiltPage = {}; }
  else S.tiltPage[S.p] = v;
  refit();
  saveSoon();
});
// ── 기울기 자동 보정: 글줄이 가장 또렷하게 가로로 모이는 각도를 찾는다 ──
const SKEW_EDGE = 900; // 재는 그림 긴 변(px)
const SKEW_POINTS = 30000;
const SKEW_COARSE = 0.5, SKEW_FINE = 0.1;
const SKEW_MIN_GAIN = 1.06; // 가장 좋은 각도가 평균보다 이만큼은 또렷해야 믿음
const SKEW_DARK = 150;

function detectSkew(src) {
  const k = SKEW_EDGE / Math.max(src.width, src.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * k));
  c.height = Math.max(1, Math.round(src.height * k));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  const W = c.width, H = c.height, n = W * H;
  let dark = 0;
  for (let i = 0; i < n; i++) if (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11 < SKEW_DARK) dark++;
  const wantDark = dark < n / 2; // 어두운 바탕이면 밝은 글자를 센다
  const ink = wantDark ? dark : n - dark;
  if (ink < 200) return null;
  const step = Math.max(1, Math.floor(ink / SKEW_POINTS));
  const xs = [], ys = [];
  let seen = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const isDark = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11 < SKEW_DARK;
    if (isDark === wantDark && seen++ % step === 0) { xs.push(x - W / 2); ys.push(y - H / 2); }
  }
  const size = Math.ceil(Math.hypot(W, H)) + 2, half = size / 2;
  const bins = new Float64Array(size);
  const score = (deg) => {
    const r = (deg * Math.PI) / 180, sn = Math.sin(r), cs = Math.cos(r);
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) bins[Math.round(xs[i] * sn + ys[i] * cs + half)]++;
    let s = 0;
    for (let i = 0; i < size; i++) s += bins[i] * bins[i];
    return s;
  };
  let best = 0, bestS = -1, sum = 0, cnt = 0;
  for (let a = -TILT_MAX; a <= TILT_MAX + 1e-9; a += SKEW_COARSE) { const s = score(a); sum += s; cnt++; if (s > bestS) { bestS = s; best = a; } }
  if (bestS < (sum / cnt) * SKEW_MIN_GAIN) return null;
  const from = best - SKEW_COARSE;
  for (let a = from; a <= from + SKEW_COARSE * 2 + 1e-9; a += SKEW_FINE) { const s = score(a); if (s > bestS) { bestS = s; best = a; } }
  return r1(clamp(best, -TILT_MAX, TILT_MAX));
}

// 기울기 없이(90° 돌림만 넣어) 그린 쪽에서 잰다
async function skewOf(p) {
  const page = await getPage(p);
  const rot = (page.rotate + rotOf(p)) % 360;
  const base = page.getViewport({ scale: 1, rotation: rot });
  const view = page.getViewport({ scale: SKEW_EDGE / Math.max(base.width, base.height), rotation: rot });
  const c = document.createElement('canvas');
  c.width = Math.round(view.width);
  c.height = Math.round(view.height);
  await page.render({ canvasContext: c.getContext('2d', { alpha: false }), canvas: c, viewport: view }).promise;
  return detectSkew(c);
}

let tilting = false;
async function autoTilt(all) {
  if (!S.pdf || tilting) return;
  tilting = true;
  try {
    if (!all) {
      const a = await skewOf(S.p);
      if (a == null) { toast('기울기를 찾지 못했어요. 글줄이 적은 쪽이에요'); return; }
      if (a === tiltOf(S.p)) { toast('이미 바로 서 있어요'); return; }
      setTilt(a);
      toast(`${a > 0 ? '+' : ''}${a.toFixed(1)}° 로 맞췄어요. Ctrl+Z 로 되돌려요`);
      return;
    }
    markView();
    const path = S.path;
    let fixed = 0;
    const next = {};
    for (let p = 1; p <= S.n; p++) {
      if (S.path !== path) return;
      toast(`기울기를 재는 중이에요 ${p} / ${S.n}`, 0);
      const a = await skewOf(p);
      if (a != null) { next[p] = a; if (a !== 0) fixed++; }
    }
    S.tiltAll = 0;
    S.tiltPage = next;
    syncTilt();
    refit();
    saveSoon();
    toast(`${fixed}쪽의 기울기를 맞췄어요. Ctrl+Z 로 되돌려요`);
  } catch (e) {
    console.error(e);
    toast('기울기를 재지 못했어요');
  } finally {
    tilting = false;
  }
}

function rotate(d, onlyThis) {
  markView();
  if (onlyThis) S.rotPage[S.p] = ((S.rotPage[S.p] || 0) + d + 360) % 360;
  else S.rotAll = (S.rotAll + d + 360) % 360;
  canvases.clear();
  refit();
  refreshThumbs();
  saveSoon();
}
$('bRot').addEventListener('click', (e) => rotate(e.shiftKey ? -90 : 90));
$('rotOne').addEventListener('click', () => rotate(90, true));

// 찾기
let findT = 0;
function openFind() {
  if ($('findPop').hidden) openPop('findPop', $('bFind'));
  $('findIn').focus();
  $('findIn').select();
}
$('bFind').addEventListener('click', () => { if ($('findPop').hidden) openFind(); else closePops(); });
$('findIn').addEventListener('input', (e) => { clearTimeout(findT); findT = setTimeout(() => runFind(e.target.value), 220); });
$('findIn').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); if (find.q !== e.target.value.trim()) runFind(e.target.value); else stepFind(e.shiftKey ? -1 : 1); }
});
$('findPrev').addEventListener('click', () => stepFind(-1));
$('findNext').addEventListener('click', () => stepFind(1));

// ── 저장 ──
let saveT = 0;
function saveNow() {
  clearTimeout(saveT);
  if (!S.path) return;
  const annots = {};
  for (const [p, arr] of Object.entries(S.annots)) if (arr.length) annots[p] = arr;
  host.docSet(S.path, { page: S.p, rotAll: S.rotAll, rotPage: S.rotPage, tiltAll: S.tiltAll, tiltPage: S.tiltPage, annots, color: S.color });
}
function saveSoon() { clearTimeout(saveT); saveT = setTimeout(saveNow, SAVE_MS); }
window.addEventListener('beforeunload', saveNow);

// ── 열기 ──
async function openPath(p) {
  if (!p) return;
  saveNow();
  toast('여는 중이에요', 0);
  let res, pdf;
  try {
    res = await host.readPdf(p);
    const task = pdfjs.getDocument({
      data: res.data,
      cMapUrl: PDFJS + 'cmaps/', cMapPacked: true,
      standardFontDataUrl: PDFJS + 'standard_fonts/',
      wasmUrl: PDFJS + 'wasm/', iccUrl: PDFJS + 'iccs/',
      isEvalSupported: false,
    });
    task.onPassword = () => { task.destroy(); };
    pdf = await task.promise;
  } catch (e) {
    console.error(e);
    toast(/password|destroy/i.test(String(e?.name + e?.message)) ? '암호가 걸린 PDF 는 아직 열지 못해요' : '이 파일을 열지 못했어요');
    return;
  }
  const saved = (await host.docGet(res.path)) || {};
  ocr.data = (await host.ocrGet(res.path)) || {};
  ocr.stop = true;
  find.native.clear();
  S.pdf?.loadingTask?.destroy();
  pages.clear(); canvases.clear(); find.texts.clear(); history.length = 0;
  clearPrintCache();
  cur = null;
  closePops(); closeNote();
  Object.assign(S, {
    pdf, path: res.path, name: res.name, n: pdf.numPages, z: 1,
    rotAll: saved.rotAll || 0, rotPage: saved.rotPage || {}, tiltAll: saved.tiltAll || 0, tiltPage: saved.tiltPage || {},
    annots: saved.annots || {},
  });
  if (saved.color) Object.assign(S.color, saved.color);
  $('fname').textContent = res.name;
  $('fname').title = res.path;
  $('pgTotal').textContent = '/ ' + S.n;
  if (EMBED) tellShell({ type: 'doc', path: res.path, name: res.name });
  else host.win('title', res.name + ' — 넘김');
  body.classList.remove('empty');
  $('toast').classList.remove('on');
  chrome(); // 쪽을 그리기 전에 막대 · 목록 자리를 잡음
  await show(clamp(saved.page || 1, 1, S.n));
  buildThumbs();
  holdBar(2600);
  window.dispatchEvent(new CustomEvent('nk:doc'));
}
// 탭 안에서 문서가 이미 열려 있으면 새 탭으로
function openOrTab(p) {
  if (!p) return;
  if (EMBED && S.pdf) tellShell({ type: 'open', path: p });
  else openPath(p);
}
async function pick() { openOrTab(await host.pickFile()); }
$('bOpen').addEventListener('click', pick);
$('startOpen').addEventListener('click', pick);

async function loadRecent() {
  const items = await host.recent();
  $('recent').replaceChildren(...items.map((it) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    const n = document.createElement('b'), d = document.createElement('small');
    n.textContent = it.name;
    d.textContent = it.dir;
    b.append(n, d);
    b.addEventListener('click', () => openPath(it.path));
    li.append(b);
    return li;
  }));
}

window.addEventListener('dragover', (e) => { e.preventDefault(); body.classList.add('drop'); });
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) body.classList.remove('drop'); });
window.addEventListener('drop', (e) => {
  e.preventDefault();
  body.classList.remove('drop');
  const files = [...e.dataTransfer.files].map((x) => host.pathOf(x)).filter((p) => p && kindOf(p));
  if (!files.length) { toast('열 수 없는 파일이에요'); return; }
  if (files.length > 1) { conv.open('merge', files); return; }
  if (kindOf(files[0]) === 'pdf') { openOrTab(files[0]); return; }
  openAsPdf(files[0]);
});
// Word · 한글 · 그림은 PDF 로 바꿔서 연다(원본은 그대로)
async function openAsPdf(p) {
  toast('PDF 로 바꾸는 중이에요', 0);
  const r = await host.convView(p);
  if (r.error) { toast(r.error); return; }
  openOrTab(r.pdf);
}

// ── 인쇄 ──
function inkOnCanvas(ctx, p, k) {
  for (const a of S.annots[p] || []) {
    if (a.t === 'note') continue;
    ctx.save();
    ctx.scale(k, k);
    ctx.strokeStyle = a.c;
    ctx.lineWidth = a.w;
    ctx.lineJoin = 'round';
    ctx.lineCap = a.t === 'hl' ? 'butt' : 'round';
    if (a.t === 'hl') { ctx.globalAlpha = 0.45; ctx.globalCompositeOperation = 'multiply'; }
    ctx.stroke(new Path2D(pathD(a.pts)));
    ctx.restore();
  }
}
// 쪽을 보이는 각도 그대로 한 장 그림으로
async function composePage(p, k, withInk) {
  const page = await getPage(p);
  const view = page.getViewport({ scale: k });
  const c = document.createElement('canvas');
  c.width = Math.round(view.width);
  c.height = Math.round(view.height);
  const ctx = c.getContext('2d', { alpha: false });
  await page.render({ canvasContext: ctx, canvas: c, viewport: view }).promise;
  if (withInk) inkOnCanvas(ctx, p, k);
  const g = geom(page.getViewport({ scale: 1 }), p);
  const out = document.createElement('canvas');
  out.width = Math.round(g.bw * k);
  out.height = Math.round(g.bh * k);
  const o = out.getContext('2d', { alpha: false });
  o.fillStyle = '#fff';
  o.fillRect(0, 0, out.width, out.height);
  o.translate(out.width / 2, out.height / 2);
  o.rotate((g.th * Math.PI) / 180);
  o.drawImage(c, -c.width / 2, -c.height / 2);
  return { canvas: out, g };
}

// 만든 인쇄 그림은 표시가 그대로면 다시 쓴다
const printCache = new Map(); // p → {key, url, size}
const printKey = (p) => JSON.stringify([S.annots[p] || [], rotOf(p), tiltOf(p)]);
function clearPrintCache() {
  for (const c of printCache.values()) URL.revokeObjectURL(c.url);
  printCache.clear();
}

// "1-5, 8" → [1,2,3,4,5,8]. 틀리면 null
function parseRange(text) {
  const out = new Set();
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*[-~]\s*(\d+))?$/);
    if (!m) return null;
    const from = +m[1], to = m[2] ? +m[2] : from;
    if (from < 1 || to > S.n || from > to) return null;
    for (let p = from; p <= to; p++) out.add(p);
  }
  return out.size ? [...out].sort((x, y) => x - y) : null;
}

let printing = false;
async function printPages(list) {
  if (!S.pdf || printing || !list?.length) return;
  printing = true;
  const holder = $('print');
  try {
    let made = 0;
    for (const p of list) {
      const key = printKey(p);
      let c = printCache.get(p);
      if (!c || c.key !== key) {
        if (c) URL.revokeObjectURL(c.url);
        toast(`인쇄할 쪽을 만드는 중이에요 ${++made} / ${list.length}`, 0);
        const { canvas: out, g } = await composePage(p, PRINT_SCALE, true);
        const blob = await new Promise((res) => out.toBlob(res, 'image/jpeg', 0.92));
        c = { key, url: URL.createObjectURL(blob), size: [g.bw, g.bh] };
        printCache.set(p, c);
      }
      const img = new Image();
      img.src = c.url;
      await img.decode();
      holder.append(img);
    }
    const size = printCache.get(list[0]).size;
    const st = document.createElement('style');
    st.textContent = `@page { size: ${size[0]}pt ${size[1]}pt; margin: 0; }`;
    holder.append(st);
    $('toast').classList.remove('on');
    await new Promise((r) => setTimeout(r, 50));
    window.print();
  } catch (e) {
    console.error(e);
    toast('인쇄할 쪽을 만들지 못했어요');
  } finally {
    holder.replaceChildren();
    printing = false;
  }
}

function openPrint() {
  if (!S.pdf) return;
  if ($('printPop').hidden) openPop('printPop', $('bPrint'));
  $('printAllBtn').textContent = `전체 ${S.n}쪽`;
  $('printOneBtn').textContent = `이 쪽(${S.p}쪽)`;
  $('printRange').value = '';
  $('printRange').focus();
}
function printFromRange() {
  const list = parseRange($('printRange').value);
  if (!list) { toast(`쪽 번호를 1-5, 8 처럼 적어 주세요 (1~${S.n})`); return; }
  closePops();
  printPages(list);
}
$('printOneBtn').addEventListener('click', () => { const p = S.p; closePops(); printPages([p]); });
$('printAllBtn').addEventListener('click', () => { closePops(); printPages(Array.from({ length: S.n }, (_, i) => i + 1)); });
$('printGo').addEventListener('click', printFromRange);
$('printRange').addEventListener('keydown', (e) => { if (e.key === 'Enter') printFromRange(); e.stopPropagation(); if (e.key === 'Escape') closePops(); });

// ── 글자 인식 ──
const ocr = { data: {}, worker: null, busy: false, stop: false, saveT: 0 };
const measure = document.createElement('canvas').getContext('2d');

function drawOcr(c) {
  const lines = ocr.data[c.p]?.lines;
  if (!lines) return [];
  const els = lines.map((l) => {
    const el = document.createElement('span');
    el.textContent = l.t;
    const fs = l.h * OCR_FONT;
    measure.font = `${fs}px "Pretendard Variable", sans-serif`;
    const mw = measure.measureText(l.t).width || 1;
    el.style.left = (l.x / c.g.w) * 100 + '%';
    el.style.top = (l.y / c.g.h) * 100 + '%';
    el.style.fontSize = `calc(var(--s) * ${r1(fs)}px)`;
    el.style.transform = `translate(-50%, -50%) rotate(${-l.a}deg) scaleX(${(l.w / mw).toFixed(3)})`;
    return el;
  });
  orderLayer(ocrEl, lines.map((l, i) => ({ x: l.x - l.w / 2, y: l.y - l.h / 2, w: l.w, h: l.h, el: els[i] })), c.g);
  return els;
}

async function ocrWorker() {
  ocr.worker ||= Tesseract.createWorker(['kor', 'eng'], 1, {
    workerPath: NM + 'tesseract.js/dist/worker.min.js',
    corePath: NM + 'tesseract.js-core',
    langPath: TESSDATA,
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
  });
  return ocr.worker;
}

async function ocrPage(p) {
  const page = await getPage(p);
  const base = page.getViewport({ scale: 1 });
  const k = OCR_PX / Math.max(base.width, base.height);
  const { canvas, g } = await composePage(p, k, false);
  const w = await ocrWorker();
  const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
  const rad = (g.th * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
  const lines = [];
  for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const ln of para.lines || []) {
    const t = (ln.text || '').replace(/\s+$/, '');
    if (!t || ln.confidence < OCR_MIN_CONF || /\s{4,}/.test(t)) continue;
    const bb = ln.bbox;
    const dx = (bb.x0 + bb.x1) / 2 / k - g.bw / 2, dy = (bb.y0 + bb.y1) / 2 / k - g.bh / 2;
    lines.push({ t, x: r1(g.w / 2 + dx * cos + dy * sin), y: r1(g.h / 2 - dx * sin + dy * cos), w: r1((bb.x1 - bb.x0) / k), h: r1((bb.y1 - bb.y0) / k), a: r1(g.th) });
  }
  ocr.data[p] = { lines };
  find.texts.delete(p);
  clearTimeout(ocr.saveT);
  const path = S.path, snap = ocr.data;
  ocr.saveT = setTimeout(() => host.ocrSet(path, snap), SAVE_MS);
  if (cur && cur.p === p && S.path === path) drawText();
  return lines.length;
}

async function runOcr(all) {
  if (!S.pdf) return;
  if (ocr.busy) { ocr.stop = true; return; }
  ocr.busy = true;
  ocr.stop = false;
  const path = S.path;
  $('ocrAll').textContent = '멈추기';
  let done = 0, found = 0;
  try {
    const todo = all ? Array.from({ length: S.n }, (_, i) => i + 1) : [S.p];
    for (const p of todo) {
      if (ocr.stop || S.path !== path) break;
      if (all) {
        if (ocr.data[p]) continue;
        await pageItems(p);
        if (find.native.get(p) >= NATIVE_TEXT_MIN) continue;
      }
      $('ocrState').textContent = all ? `${p} / ${S.n}` : '읽는 중';
      found += await ocrPage(p);
      done++;
    }
    $('ocrState').textContent = '';
    toast(done ? `${done}쪽에서 ${found}줄을 읽었어요` : '읽을 쪽이 없어요. 이미 글자가 있어요');
  } catch (e) {
    console.error(e);
    $('ocrState').textContent = '';
    toast('글자를 읽지 못했어요');
  } finally {
    ocr.busy = false;
    $('ocrAll').textContent = '모든 쪽 읽기';
  }
}

async function copyPageText() {
  if (!cur) return;
  const t = await pageText(cur.p);
  if (!t) { toast('복사할 글자가 없어요. 먼저 이 쪽을 읽어 주세요'); return; }
  try { await navigator.clipboard.writeText(t); } catch { toast('복사하지 못했어요. 넘김 창을 한 번 누른 뒤 다시 해 주세요'); return; }
  toast('이 쪽 글자를 복사했어요');
}
$('bOcr').addEventListener('click', () => openPop('ocrPop', $('bOcr')));
$('ocrAll').addEventListener('click', () => runOcr(true));
$('ocrCopy').addEventListener('click', copyPageText);

// ── 표시를 PDF 에 넣어 저장 ──
// 사본으로 저장할지 원본에 덮어쓸지 먼저 묻는다
function openSave() {
  if (!S.pdf) return;
  if (!$('savePop').hidden) { closePops(); return; }
  $('saveAiRow').hidden = !ai.hasMarks();
  openPop('savePop', $('bSave'));
  $('saveCopy').focus();
}
$('saveCopy').addEventListener('click', () => { const withAi = $('saveAi').checked; closePops(); saveMarked(false, withAi); });
$('saveOver').addEventListener('click', () => { const withAi = $('saveAi').checked; closePops(); saveMarked(true, withAi); });

async function saveMarked(overwrite = false, withAi = true) {
  if (!S.pdf) return;
  const out = {};
  const aiOut = withAi ? await ai.exportMarks() : {};
  for (let p = 1; p <= S.n; p++) {
    const arr = S.annots[p] || [];
    const rot = rotOf(p);
    if (!arr.length && !rot && !aiOut[p]) continue;
    const vp = (await getPage(p)).getViewport({ scale: 1 });
    const it = { strokes: [], notes: [], rot, ai: aiOut[p] };
    for (const a of arr) {
      if (a.t === 'note') {
        const [x, y] = vp.convertToPdfPoint(a.x, a.y);
        if (a.text.trim()) it.notes.push({ x, y, text: a.text });
      } else {
        const pts = [];
        for (let i = 0; i + 1 < a.pts.length; i += 2) pts.push(...vp.convertToPdfPoint(a.pts[i], a.pts[i + 1]));
        it.strokes.push({ t: a.t, c: a.c, w: a.w, pts });
      }
    }
    out[p] = it;
  }
  if (!Object.keys(out).length) { toast('넣을 표시가 없어요'); return; }
  try {
    const r = await host.saveMarked(S.path, { pages: out }, overwrite);
    if (r.canceled) return;
    if (r.error === 'same') { toast('사본은 원본과 다른 이름으로 저장해 주세요'); return; }
    if (r.overwritten) { // 표시가 PDF 안으로 들어갔으니 따로 둔 표시 · 돌림은 비운다
      S.annots = {}; S.rotAll = 0; S.rotPage = {};
      clearTimeout(saveT);
      await host.docSet(S.path, { page: S.p, rotAll: 0, rotPage: {}, tiltAll: S.tiltAll, tiltPage: S.tiltPage, annots: {}, color: S.color });
      if (withAi) await ai.clearMarks(0, true);
      await openPath(S.path);
      toast('원본에 표시를 넣어 저장했어요');
      return;
    }
    toast('표시를 넣은 사본을 저장했어요');
  } catch (e) {
    console.error(e);
    toast('저장하지 못했어요. 암호가 걸린 PDF 일 수 있어요');
  }
}
$('bSave').addEventListener('click', openSave);

// ── 단추 ──
$('bPrev').addEventListener('click', () => go(-1));
$('bNext').addEventListener('click', () => go(1));
$('bZoomIn').addEventListener('click', () => setZoom(S.z * ZOOM_STEP));
$('bZoomOut').addEventListener('click', () => setZoom(S.z / ZOOM_STEP));
$('zoomIn').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const n = parseFloat(e.target.value); if (n > 0) setZoom(n / 100); e.target.blur(); }
  if (e.key === 'Escape') e.target.blur();
  e.stopPropagation();
});
$('zoomIn').addEventListener('focus', (e) => { e.target.value = Math.round(S.z * 100); e.target.select(); });
$('zoomIn').addEventListener('blur', (e) => { e.target.value = Math.round(S.z * 100) + '%'; });
$('bPrint').addEventListener('click', () => { if ($('printPop').hidden) openPrint(); else closePops(); });
$('bFs').addEventListener('click', () => host.win('fullscreen'));
$('wMin').addEventListener('click', () => host.win('min'));
$('wMax').addEventListener('click', () => host.win('max'));
$('wClose').addEventListener('click', () => host.win('close'));
$('bar').addEventListener('dblclick', (e) => { if (!e.target.closest('.grp')) host.win('max'); });
$('pgIn').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { show(+e.target.value || S.p, 0); e.target.blur(); }
  if (e.key === 'Escape') { e.target.value = S.p; e.target.blur(); }
  e.stopPropagation();
});
$('pgIn').addEventListener('focus', (e) => e.target.select());
$('pgIn').addEventListener('blur', (e) => { e.target.value = S.p; });

function setFs(on) {
  if (S.fs === on) return;
  S.fs = on;
  body.classList.toggle('fs', on);
  $('bFs').classList.toggle('on', on);
  if (on) { S.barHover = false; S.barHold = 0; }
  chrome();
  refit();
}
if (!EMBED) host.on('fullscreen', setFs); // 탭 안은 탭 줄이 전해 줌
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== window.parent) return;
  if (e.data?.type === 'fullscreen') setFs(!!e.data.on);
});

// 전체 화면에서 눌러 넘기기
stage.addEventListener('click', (e) => {
  if (!S.fs || S.tool || !cur || e.target.closest('.note')) return;
  if (String(getSelection())) return;
  go(e.clientX < window.innerWidth / 3 ? -1 : 1);
});
// 화면에서 오른쪽 단추: 고른 도구 해제
stage.addEventListener('contextmenu', (e) => { if (S.tool) { e.preventDefault(); setTool(S.tool); } });
document.addEventListener('pointerdown', (e) => {
  if (noteOpen && performance.now() - noteOpen.at > NOTE_FOCUS_MS && !e.target.closest('#notePop, .note')) closeNote(); // 방금 놓은 메모는 그 누름으로 닫지 않음
  if (!e.target.closest('.pop, #bar') && POPS.some((p) => !$(p).hidden)) closePops();
});

// ── 휠 ──
let wheelAt = 0, wheelAcc = 0;
window.addEventListener('wheel', (e) => {
  if (!cur || e.target.closest('#rail, .pop')) return;
  if (e.ctrlKey) {
    e.preventDefault();
    setZoom(S.z * Math.exp(-e.deltaY / 400));
    return;
  }
  const dy = e.deltaY || e.deltaX;
  const canScroll = stage.scrollHeight > stage.clientHeight + 1;
  if (canScroll) {
    const atTop = stage.scrollTop <= 0, atEnd = stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 1;
    if (!((dy < 0 && atTop) || (dy > 0 && atEnd))) return;
  }
  e.preventDefault();
  const now = performance.now();
  if (now - wheelAt > 400) wheelAcc = 0;
  wheelAcc += dy;
  if (Math.abs(wheelAcc) < WHEEL_STEP || now - wheelAt < WHEEL_GAP_MS) return;
  wheelAt = now;
  go(wheelAcc > 0 ? 1 : -1);
  wheelAcc = 0;
}, { passive: false });

// ── 글쇠 ──
let digits = '', digitsT = 0;
window.addEventListener('keydown', (e) => {
  const inField = !!e.target.matches?.('input, textarea');
  const k = e.key;
  if (e.ctrlKey || e.metaKey) {
    const c = k.toLowerCase();
    if (c === 'o') { e.preventDefault(); pick(); }
    else if (c === 'm') { e.preventDefault(); conv.open(); }
    else if (EMBED && k === 'Tab') { e.preventDefault(); tellShell({ type: 'key', key: e.shiftKey ? 'prev' : 'next' }); }
    else if (EMBED && c === 'w') { e.preventDefault(); tellShell({ type: 'key', key: 'close' }); }
    else if (EMBED && c === 't') { e.preventDefault(); tellShell({ type: 'key', key: 'new' }); }
    else if (c === 'f' && S.pdf) { e.preventDefault(); openFind(); }
    else if (c === 'p' && S.pdf) { e.preventDefault(); openPrint(); }
    else if (c === 's' && S.pdf) { e.preventDefault(); openSave(); }
    else if (c === 'z' && !inField) { e.preventDefault(); undo(); }
    else if (k === '0') { e.preventDefault(); setZoom(1); }
    else if (k === '=' || k === '+') { e.preventDefault(); setZoom(S.z * ZOOM_STEP); }
    else if (k === '-') { e.preventDefault(); setZoom(S.z / ZOOM_STEP); }
    return;
  }
  if (k === 'Escape') {
    if (!$('black').hidden) $('black').hidden = true;
    else if (noteOpen) closeNote();
    else if (closePops()) { /* 닫음 */ }
    else if (S.tool) setTool(S.tool);
    else if (S.fs) host.win('fullscreen', false);
    document.activeElement?.blur?.();
    return;
  }
  if (k === 'F5' || k === 'F11') { e.preventDefault(); host.win('fullscreen'); return; }
  if (inField || !S.pdf || e.altKey) return;
  if (/^\d$/.test(k)) {
    digits += k;
    toast(`${digits}쪽으로 가려면 Enter`, 0);
    clearTimeout(digitsT);
    digitsT = setTimeout(() => { digits = ''; $('toast').classList.remove('on'); }, 2500);
    return;
  }
  if (k === 'Enter' && digits) {
    show(+digits, +digits > S.p ? 1 : -1);
    digits = '';
    $('toast').classList.remove('on');
    return;
  }
  const map = {
    ArrowRight: () => go(1), ArrowDown: () => go(1), PageDown: () => go(1), Enter: () => go(1),
    ' ': () => go(e.shiftKey ? -1 : 1),
    ArrowLeft: () => go(-1), ArrowUp: () => go(-1), PageUp: () => go(-1), Backspace: () => go(-1),
    Home: () => show(1, -1), End: () => show(S.n, 1),
    f: () => host.win('fullscreen'), r: () => rotate(e.shiftKey ? -90 : 90),
    g: () => { if (openPop('tiltPop', $('bTilt'))) syncTilt(); },
    h: () => setTool('hl'), p: () => setTool('pen'), m: () => setTool('note'), e: () => setTool('erase'), l: () => setTool('laser'),
    a: () => ai.toggle(), t: togglePin, o: () => openPop('ocrPop', $('bOcr')), b: () => { $('black').hidden = !$('black').hidden; },
  };
  const fn = map[k] || map[k.toLowerCase()];
  if (fn) { e.preventDefault(); fn(); }
});
$('black').addEventListener('click', () => { $('black').hidden = true; });

window.addEventListener('resize', () => { chrome(); refit(); });

// ── 시작 ──
const ai = initAI({ S, host, pdfjs, getPage, composePage, show, toast, rotOf, view: () => cur, pageRuns, readingOrder, ocrLines: (p) => ocr.data[p]?.lines, relayout: () => { chrome(); refit(); } });
loadPrefs();
applyPrefs();
loadRecent();
const library = initLibrary({ host, openPath, toast, S });
const conv = initConvert({ host, toast, S, openOrTab });
$('bConv').addEventListener('click', () => conv.open());
$('startConv').addEventListener('click', () => conv.open());
host.win('state').then((st) => { if (st?.fullscreen) setFs(true); });
if (EMBED) {
  const first = new URLSearchParams(location.search).get('file');
  if (first) openPath(first);
} else host.initialFile().then((p) => p && openPath(p));
window.__nk = { library, conv, openAsPdf, S, openPath, show, setTool, chrome, ocr, runOcr, saveMarked, saveNow, ai, printPages, parseRange, detectSkew, composePage, autoTilt, undo }; // 확인용
