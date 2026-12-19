// 넘김 — 과목별 관리. 시작 화면의 「과목」 탭과 설정의 과목 고르기
const TAB_KEY = 'nk-lib-tab';
const NAME_MAX = 40;
const h = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export function initLibrary({ host, openPath, toast, S }) {
  const $ = (id) => document.getElementById(id);
  let lib = { subjects: [], files: [] };
  let tab = localStorage.getItem(TAB_KEY) === 'subject' ? 'subject' : 'recent';

  async function act(action, arg) {
    await host.libSet(action, arg);
    await refresh();
  }
  function setTab(t) {
    tab = t;
    localStorage.setItem(TAB_KEY, t);
    paint();
  }
  const infoOf = (f) => [f.read ? `읽음 ${f.read}쪽` : '', f.quiz ? '퀴즈 있음' : '', f.page > 1 ? `${f.page}쪽까지 봄` : ''].filter(Boolean).join(' · ') || f.dir;

  function moveSelect(f) {
    const sel = h('select', 'libMove');
    sel.setAttribute('aria-label', `${f.name} 과목`);
    for (const [v, t] of [['', '미분류'], ...lib.subjects.map((s) => [s.id, s.name])]) { const o = h('option', null, t); o.value = v; sel.append(o); }
    sel.value = f.subject || '';
    sel.addEventListener('change', () => act('assign', { path: f.path, subject: sel.value || null }));
    return sel;
  }
  function fileRow(f) {
    const li = h('li', 'libFile');
    const open = h('button', 'libOpen');
    open.type = 'button';
    open.append(h('b', null, f.name), h('small', null, infoOf(f)));
    open.addEventListener('click', () => openPath(f.path));
    li.append(open);
    if (f.quiz) {
      const q = h('button', 'tb', '퀴즈');
      q.type = 'button';
      q.addEventListener('click', async () => { const r = await host.quizOpen(f.path); if (!r.ok) toast('퀴즈 파일이 없어요. 그 PDF 를 열어 퀴즈를 다시 여세요'); });
      li.append(q);
    }
    li.append(moveSelect(f));
    return li;
  }
  function group(name, files, subject) {
    const box = h('section', 'libGroup');
    const head = h('header');
    const title = h('b', null, name);
    head.append(title, h('span', null, `${files.length}`));
    if (subject) {
      const startEdit = () => {
        const inp = h('input', 'txt');
        inp.value = subject.name;
        inp.maxLength = NAME_MAX;
        inp.setAttribute('aria-label', '과목 이름');
        title.replaceWith(inp);
        inp.focus();
        inp.select();
        let done = false;
        const end = (save) => { if (done) return; done = true; const v = inp.value.trim(); if (save && v && v !== subject.name) act('rename-subject', { id: subject.id, name: v }); else paint(); };
        inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); });
        inp.addEventListener('blur', () => end(true));
      };
      const ren = h('button', 'tb', '이름 바꾸기');
      ren.type = 'button';
      ren.addEventListener('click', startEdit);
      const del = h('button', 'tb', '과목 지우기');
      del.type = 'button';
      del.addEventListener('click', async () => { await act('del-subject', subject.id); toast(`「${subject.name}」 과목을 지웠어요. 파일은 미분류로 갔어요`); });
      head.append(ren, del);
    }
    box.append(head);
    if (files.length) { const ul = h('ul'); ul.append(...files.map(fileRow)); box.append(ul); }
    else box.append(h('p', 'libEmpty', subject ? '아직 넣은 파일이 없어요' : '최근에 본 파일이 여기 모여요'));
    return box;
  }

  function paint() {
    const any = lib.files.length || lib.subjects.length;
    $('recentWrap').hidden = !any;
    for (const b of $('libTabs').children) b.classList.toggle('on', b.dataset.tab === tab);
    $('recent').hidden = tab !== 'recent';
    $('lib').hidden = tab !== 'subject';
    document.querySelector('#start .card').classList.toggle('wide', tab === 'subject' && !!any);
    if (tab === 'subject') {
      const groups = lib.subjects.map((s) => group(s.name, lib.files.filter((f) => f.subject === s.id), s));
      const ids = new Set(lib.subjects.map((s) => s.id));
      groups.push(group('미분류', lib.files.filter((f) => !f.subject || !ids.has(f.subject)), null));
      $('libList').replaceChildren(...groups);
    }
    paintPicker();
  }
  // 설정의 과목 고르기: 지금 연 PDF 를 어느 과목에 둘지
  function paintPicker() {
    const sel = $('optSubject');
    const cur = lib.files.find((f) => f.path === S.path);
    sel.replaceChildren(...[['', '미분류'], ...lib.subjects.map((s) => [s.id, s.name])].map(([v, t]) => { const o = h('option', null, t); o.value = v; return o; }));
    sel.value = cur?.subject || '';
    sel.disabled = !S.path;
  }
  async function refresh() {
    lib = await host.libGet();
    paint();
  }

  $('libTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('libAdd').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('libName').value.trim();
    if (!v) { $('libName').focus(); return; }
    if (lib.subjects.some((s) => s.name === v)) { toast(`「${v}」 과목이 이미 있어요`); return; }
    $('libName').value = '';
    await act('add-subject', v);
    toast(`「${v}」 과목을 만들었어요`);
  });
  $('libName').addEventListener('keydown', (e) => e.stopPropagation());
  $('optSubject').addEventListener('change', async (e) => {
    if (!S.path) return;
    await act('assign', { path: S.path, subject: e.target.value || null });
    toast(e.target.value ? `「${e.target.selectedOptions[0].textContent}」 과목에 넣었어요` : '미분류로 옮겼어요');
  });
  window.addEventListener('nk:doc', refresh);
  refresh();
  return { refresh };
}
