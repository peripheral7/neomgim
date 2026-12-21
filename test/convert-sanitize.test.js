// 중간 HTML 정리: 바깥 주소는 지우고 작업 폴더 안 그림은 남긴다
const test = require('node:test');
const assert = require('node:assert');
const { sanitizeHtml } = require('../convert.js');

test('작업 폴더 안 상대 경로 그림은 남김', () => {
  const h = '<img src="mid_files/image001.png"><v:imagedata src="mid_files/image002.png" o:href="mid_files/x.png"/>';
  assert.strictEqual(sanitizeHtml(h), h);
});

test('UNC · 절대 경로 · file · http 그림은 지움', () => {
  for (const u of ['\\\\evil\\share\\a.png', '//evil/a.png', 'file:///C:/x.png', 'http://evil/a.png', 'C:\\x.png', '/x.png', '../x.png', 'mid_files/../../x.png', 'file&#58;//evil/a']) {
    const out = sanitizeHtml(`<img src="${u}">`);
    assert.strictEqual(out, '<img src="">', u);
  }
});

test('따옴표 없는 값 · 홑따옴표도', () => {
  assert.strictEqual(sanitizeHtml("<img src='\\\\e\\s'>"), '<img src="">');
  assert.strictEqual(sanitizeHtml('<img src=http://e/a>'), '<img src="">');
});

test('CSS url · @import · base · link · refresh · script 지움', () => {
  const out = sanitizeHtml('<style>@import "http://e/a.css"; p{background:url(\\\\e\\s.png)} q{background:url(mid_files/b.png)}</style><base href="http://e/"><link rel=stylesheet href="\\\\e\\c.css"><meta http-equiv="refresh" content="0;url=http://e"><meta charset="utf-8"><script>x()</script><p background="http://e/b.png">글</p>');
  assert.ok(!/http:|\\\\e/.test(out), out);
  assert.ok(out.includes('url(mid_files/b.png)'));
  assert.ok(out.includes('<meta charset="utf-8">'));
  assert.ok(out.includes('글'));
});

test('글 속 하이퍼링크(a href http · mailto)는 남기고 UNC 는 지움', () => {
  assert.strictEqual(sanitizeHtml('<a href="https://example.com">x</a>'), '<a href="https://example.com">x</a>');
  assert.strictEqual(sanitizeHtml('<a href="mailto:a@b.c">x</a>'), '<a href="mailto:a@b.c">x</a>');
  assert.strictEqual(sanitizeHtml('<a href="\\\\e\\s">x</a>'), '<a href="">x</a>');
  assert.strictEqual(sanitizeHtml('<a href="file://e/s">x</a>'), '<a href="">x</a>');
});
test('한글이 쓰는 작업 폴더 안 절대 경로 그림은 남김', () => {
  const ok = '<IMG src="file:///C:\\Users\\u\\AppData\\Local\\Temp\\neomgim-conv\\a1b2c3\\PIC36E2.png" alt="x">';
  assert.strictEqual(sanitizeHtml(ok, 'a1b2c3'), ok);
  assert.strictEqual(sanitizeHtml('<img src="C:/T/neomgim-conv/a1b2c3/p.png">', 'a1b2c3'), '<img src="C:/T/neomgim-conv/a1b2c3/p.png">');
});

test('다른 작업 폴더 · 작업 폴더 밖 · UNC 꼴 file 은 지움', () => {
  for (const u of [
    'file:///C:\\T\\neomgim-conv\\zzzz\\p.png',
    'file:///C:\\T\\neomgim-conv\\a1b2c3\\..\\..\\x.png',
    'file:///C:\\T\\neomgim-conv\\a1b2c3\\%2e%2e\\x.png',
    'file://evil/neomgim-conv/a1b2c3/p.png',
    '\\\\evil\\neomgim-conv\\a1b2c3\\p.png',
    'http://evil/neomgim-conv/a1b2c3/p.png',
  ]) assert.strictEqual(sanitizeHtml(`<img src="${u}">`, 'a1b2c3'), '<img src="">', u);
  assert.strictEqual(sanitizeHtml('<img src="file:///C:\\T\\neomgim-conv\\a1b2c3\\p.png">'), '<img src="">');
});