// 넘김 — 합치기 · 바꾸기 창
const KINDS = {
  pdf: ['pdf'],
  word: ['docx', 'doc', 'rtf', 'odt'],
  hwp: ['hwp', 'hwpx'],
  image: ['png', 'jpg', 'jpeg'],
};
const KIND_LABEL = { pdf: 'PDF', word: 'WORD', hwp: 'HWP', image: 'IMG' };
const TARGET_NAME = { pdf: 'PDF', docx: 'Word', hwpx: '한글 HWPX', hwp: '한글 HWP' };
const DRAG_SLOP = 5;
const ICON_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';

export const extOf = (p) => (String(p).match(/\.([^.\\/]+)$/)?.[1] || '').toLowerCase();
export const kindOf = (p) => Object.keys(KINDS).find((k) => KINDS[k].includes(extOf(p))) || null;
const baseName = (p) => String(p).split(/[\\/]/).pop();
const dirName = (p) => String(p).replace(/[\\/][^\\/]*$/, '');
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// 이 파일을 그 형식으로 바꿀 수 있나
function canTo(it, t) {
  if (it.ext === t) return false;
  if (it.kind === 'image') return t === 'pdf';
  return true;
}
// 그 일에 한글이 필요한가
const needsHwp = (it, t) => it.kind === 'hwp' || ((t === 'hwp' || t === 'hwpx') && canTo(it, t));
const needsWord = (it, t) => it.kind === 'word' && (t === 'pdf' || t === 'docx') || (it.kind === 'pdf' && t !== 'pdf');

export function initConvert({ host, toast, S, openOrTab }) {
  const $ = (id) => document.getElementById(id);
  const el = {
    root: $('conv'), list: $('cvList'), empty: $('cvEmpty'), emptySub: $('cvEmptySub'), body: $('cvBody'),
    go: $('cvGo'), add: $('cvAdd'), clear: $('cvClear'), note: $('cvNote'), close: $('cvClose'),
    modes: [...$('cvMode').querySelectorAll('button')], chips: [...$('cvTargets').querySelectorAll('button')],
  };
  const st = { mode: 'merge', target: 'pdf', items: [], busy: false, caps: null, last: null };

  const isOpen = () => !el.root.hidden;

  function addFiles(paths) {
    let skipped = 0;
    for (const p of paths) {
      const kind = kindOf(p);
      if (!kind) { skipped++; continue; }
      if (st.items.some((it) => same(it.path, p))) continue;
      st.items.push({ path: p, name: baseName(p), dir: dirName(p), kind, ext: extOf(p), state: null });
    }
    if (skipped) toast(skipped > 1 ? `${skipped}개는 다룰 수 없는 파일이에요` : '다룰 수 없는 파일이에요');
    resetStates();
  }
  function resetStates() { for (const it of st.items) { it.state = null; it.msg = ''; it.out = null; } paint(); }

  function setMode(m) { st.mode = m; resetStates(); }
  function setTarget(t) { st.target = t; resetStates(); }

  // ── 그리기 ──
  function stateEl(it) {
    const s = document.createElement('span');
    s.className = 'cvState';
    if (st.mode === 'convert' && !it.state && !canTo(it, st.target)) s.textContent = it.ext === st.target ? '이미 이 형식' : '바꿀 수 없음';
    if (it.state === 'busy') { s.classList.add('busy'); s.append(st.mode === 'merge' ? '' : '바꾸는 중'); }
    else if (it.state === 'err') { s.classList.add('err'); s.textContent = it.msg; }
    else if (it.state === 'ok') {
      s.classList.add('ok');
      const open = document.createElement('button');
      open.className = 'tb'; open.textContent = '열기';
      open.addEventListener('click', () => openOut(it.out));
      const show = document.createElement('button');
      show.className = 'tb'; show.textContent = '폴더';
      show.addEventListener('click', () => host.convShow(it.out));
      s.append(open, show);
    }
    return s;
  }
  function row(it, i) {
    const li = document.createElement('li');
    li.className = 'cvRow';
    li.dataset.i = i;
    const no = document.createElement('span');
    no.className = 'cvNo'; no.textContent = i + 1;
    const k = document.createElement('span');
    k.className = 'cvKind'; k.dataset.k = it.kind; k.textContent = it.kind === 'hwp' ? it.ext.toUpperCase() : KIND_LABEL[it.kind];
    const nm = document.createElement('span');
    nm.className = 'cvName';
    const b = document.createElement('b'), sm = document.createElement('small');
    b.textContent = it.name; sm.textContent = it.dir;
    nm.append(b, sm);
    nm.title = it.path;
    const del = document.createElement('button');
    del.className = 'ib'; del.innerHTML = ICON_X; del.setAttribute('aria-label', '빼기'); del.disabled = st.busy;
    del.addEventListener('click', () => { st.items.splice(st.items.indexOf(it), 1); resetStates(); });
    li.append(no, k, nm, stateEl(it), del);
    if (st.mode === 'merge') dragRow(li, it);
    return li;
  }
  function paint() {
    el.root.classList.toggle('merge', st.mode === 'merge');
    for (const b of el.modes) b.classList.toggle('on', b.dataset.mode === st.mode);
    for (const c of el.chips) {
      c.setAttribute('aria-checked', c.dataset.t === st.target);
      c.tabIndex = c.dataset.t === st.target ? 0 : -1;
      c.disabled = st.busy;
    }
    for (const b of el.modes) b.disabled = st.busy;
    el.list.replaceChildren(...st.items.map(row));
    el.empty.hidden = st.items.length > 0;
    el.emptySub.textContent = st.mode === 'merge' ? 'PDF · Word · 한글 · 그림을 한 PDF 로' : 'PDF ↔ Word · 한글';
    el.clear.hidden = st.items.length < 2;
    el.add.disabled = el.clear.disabled = st.busy;
    paintGo();
    paintNote();
  }
  function todo() { return st.items.filter((it) => canTo(it, st.target)); }
  function paintGo() {
    if (st.mode === 'merge') {
      el.go.textContent = st.busy ? '합치는 중' : '합치기';
      el.go.disabled = st.busy || st.items.length < 2;
    } else {
      const n = todo().length;
      el.go.textContent = st.busy ? '바꾸는 중' : n > 1 ? `${n}개 바꾸기` : '바꾸기';
      el.go.disabled = st.busy || n === 0;
    }
  }
  function paintNote() {
    const c = st.caps;
    let t = '';
    if (c) {
      const list = st.mode === 'merge' ? st.items : todo();
      const t0 = st.mode === 'merge' ? 'pdf' : st.target;
      // 한컴오피스가 있으면 처음 쓸 때 스스로 켜므로 알리지 않음
      const hwp = !c.hwp && !c.hancom && list.some((it) => needsHwp(it, t0));
      const word = !c.word && list.some((it) => needsWord(it, t0));
      if (word && hwp) t = '이 PC 에 Word 와 한글이 없어 일부 파일은 바꾸지 못해요.';
      else if (word) t = '이 PC 에 Word 가 없어 일부 파일은 바꾸지 못해요.';
      else if (hwp) t = '이 PC 에 한글이 없어 한글 파일은 바꾸지 못해요.';
    }
    el.note.textContent = t;
    el.note.hidden = !t;
  }

  // ── 순서 바꾸기(합치기) ──
  function dragRow(li, it) {
    let from = null;
    li.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || st.busy || e.target.closest('button')) return;
      from = { y: e.clientY, moved: false };
      li.setPointerCapture(e.pointerId);
    });
    li.addEventListener('pointermove', (e) => {
      if (!from) return;
      if (!from.moved && Math.abs(e.clientY - from.y) < DRAG_SLOP) return;
      from.moved = true;
      li.classList.add('lift');
      // 손가락 아래 줄과 자리를 바꿈
      const rows = [...el.list.children];
      const over = rows.find((r) => r !== li && e.clientY >= r.getBoundingClientRect().top && e.clientY <= r.getBoundingClientRect().bottom);
      if (!over) return;
      const a = st.items.indexOf(it), b = +over.dataset.i;
      st.items.splice(a, 1);
      st.items.splice(b, 0, it);
      if (b > a) over.after(li); else over.before(li);
      [...el.list.children].forEach((r, i) => { r.dataset.i = i; r.querySelector('.cvNo').textContent = i + 1; });
    });
    const end = () => { if (!from) return; from = null; li.classList.remove('lift'); };
    li.addEventListener('pointerup', end);
    li.addEventListener('pointercancel', end);
  }

  // ── 하기 ──
  async function openOut(p) {
    if (kindOf(p) === 'pdf') { close(); openOrTab(p); return; }
    if (!(await host.convOpenExt(p))) toast('이 파일을 열 프로그램이 없어요');
  }
  async function go() {
    if (st.busy) return;
    st.busy = true;
    if (st.mode === 'merge') {
      for (const it of st.items) { it.state = null; it.msg = ''; }
      paint();
      const r = await host.convMerge(st.items.map((it) => it.path));
      st.busy = false;
      if (r.canceled) { paint(); return; }
      if (r.error) {
        const bad = r.file && st.items.find((it) => same(it.path, r.file));
        if (bad) { bad.state = 'err'; bad.msg = r.error; }
        paint();
        toast(bad ? `「${bad.name}」을 넣지 못했어요` : r.error);
        return;
      }
      paint();
      toast('합쳤어요');
      close();
      openOrTab(r.out);
      return;
    }
    const list = todo();
    for (const it of st.items) { it.state = null; it.msg = ''; }
    let done = 0;
    for (const it of list) {
      it.state = 'busy';
      paint();
      const r = await host.convFile(it.path, st.target);
      if (r.error) { it.state = 'err'; it.msg = r.error; }
      else { it.state = 'ok'; it.out = r.out; done++; }
    }
    st.busy = false;
    paint();
    if (done) toast(list.length > 1 ? `${done}개를 ${TARGET_NAME[st.target]}로 바꿨어요` : `${TARGET_NAME[st.target]}로 바꿨어요`);
  }

  // ── 열고 닫기 ──
  let back = null;
  function open(mode = null, files = null) {
    if (mode) st.mode = mode;
    if (files?.length) { st.items = []; addFiles(files); }
    else if (!st.items.length && S.path) addFiles([S.path]);
    back = document.activeElement;
    el.root.hidden = false;
    paint();
    el.root.querySelector('.cvSheet').focus();
    if (!st.caps) host.convCaps().then((c) => { st.caps = c; paintNote(); });
  }
  function close() {
    if (st.busy) { toast('끝난 뒤 닫을 수 있어요'); return false; }
    el.root.hidden = true;
    for (const it of st.items) if (it.state === 'ok' || it.state === 'err') { it.state = null; it.msg = ''; }
    back?.focus?.();
    return true;
  }

  el.modes.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  el.chips.forEach((c) => c.addEventListener('click', () => setTarget(c.dataset.t)));
  el.go.addEventListener('click', go);
  el.add.addEventListener('click', async () => addFiles(await host.convPick()));
  el.clear.addEventListener('click', () => { st.items = []; resetStates(); });
  el.close.addEventListener('click', close);
  el.root.addEventListener('pointerdown', (e) => { if (e.target === el.root) close(); });

  // 창이 떠 있는 동안 뷰어 단축키 · 끌어놓기를 가로챔
  window.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.target.closest?.('.cvChips') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      const i = el.chips.findIndex((c) => c.dataset.t === st.target);
      const n = el.chips[(i + (e.key === 'ArrowRight' ? 1 : -1) + el.chips.length) % el.chips.length];
      setTarget(n.dataset.t);
      n.focus();
    }
  }, true);
  for (const ev of ['dragover', 'dragleave', 'drop']) {
    window.addEventListener(ev, (e) => {
      if (!isOpen()) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (ev === 'dragover') el.body.classList.add('over');
      else if (ev === 'dragleave') { if (!e.relatedTarget) el.body.classList.remove('over'); }
      else {
        el.body.classList.remove('over');
        if (!st.busy) addFiles([...e.dataTransfer.files].map((f) => host.pathOf(f)).filter(Boolean));
      }
    }, true);
  }

  return { open, close, isOpen, addFiles, state: st };
}
