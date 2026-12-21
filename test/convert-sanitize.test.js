// 중간 HTML 정리: 바깥 주소는 지우고 작업 폴더 안 그림은 남긴다
const test = require('node:test');
const assert = require('node:assert');
const { sanitizeHtml } = require('../convert.js');

const W = 'a1b2c3';
const srcOf = async (html, work = W) => {
  const out = await sanitizeHtml(html, work);
  const m = /<img[^>]*?\ssrc="([^"]*)"/i.exec(out);
  return m ? m[1] : null; // null = src 가 지워짐
};
const BAD = [
  '\\\\evil\\share\\a.png', '//evil/a.png', 'file:///C:/x.png', 'http://evil/a.png', 'C:\\x.png', '/x.png', '../x.png',
  'mid_files/../../x.png', 'file&#58;//evil/a', 'file&#x3A//evil/a', '&#92;&#92;evil&#92;s', '\\\\evil\\s',
  ' \t\\\\evil\\s', 'fi\tle://evil/a', 'mid_files/a.png?x=http://e', '%5c%5cevil%5cs', 'x&#0000058;//evil',
  'file:///C:\\T\\neomgim-conv\\zzzz\\p.png', 'file:///C:\\T\\neomgim-conv\\a1b2c3\\..\\..\\x.png',
  'file://evil/neomgim-conv/a1b2c3/p.png', '\\\\evil\\neomgim-conv\\a1b2c3\\p.png',
];

test('작업 폴더 안 상대 경로 그림은 남김', async () => {
  assert.strictEqual(await srcOf('<img src="mid_files/image001.png">'), 'mid_files/image001.png');
  const out = await sanitizeHtml('<v:imagedata src="mid_files/image002.png" o:href="mid_files/x.png"></v:imagedata>', W);
  assert.ok(out.includes('src="mid_files/image002.png"') && out.includes('o:href="mid_files/x.png"'), out);
});

test('한글이 쓰는 작업 폴더 안 절대 경로 그림은 남김', async () => {
  const p = 'file:///C:\\Users\\u\\AppData\\Local\\Temp\\neomgim-conv\\a1b2c3\\PIC36E2.png';
  assert.strictEqual(await srcOf(`<IMG src="${p}" alt="그림">`), p);
  assert.strictEqual(await srcOf('<img src="C:/T/neomgim-conv/a1b2c3/0/p.png">', 'a1b2c3\\0'), 'C:/T/neomgim-conv/a1b2c3/0/p.png');
});

test('바깥 · 다른 폴더 · 숨긴 꼴(문자 참조 · 탭 · %) 주소는 지움', async () => {
  for (const u of BAD) assert.strictEqual(await srcOf(`<img src="${u}">`), null, u);
  assert.strictEqual(await srcOf('<img src="file:///C:\\T\\neomgim-conv\\a1b2c3\\p.png">', ''), null);
});

test('따옴표 · 꺾쇠가 섞인 꼴도 실제 속성 값으로 검사', async () => {
  assert.strictEqual(await srcOf("<img src='\\\\e\\s'>"), null);
  assert.strictEqual(await srcOf('<img src=http://e/a>'), null);
  assert.strictEqual(await srcOf('<img alt=">" src="\\\\e\\s">'), null);
  assert.strictEqual(await srcOf('<img/src="\\\\e\\s">'), null);
  assert.strictEqual(await srcOf('<img SRC\n=\n"\\\\e\\s">'), null);
});

test('CSS: 바깥 url · @import · 이스케이프 숨김은 지우고 안쪽 url 은 남김', async () => {
  const out = await sanitizeHtml('<style>p{color:red} q{background:url(mid_files/b.png)}</style><p style="color:blue">글</p>', W);
  assert.ok(out.includes('url(mid_files/b.png)') && out.includes('color:red') && out.includes('style="color:blue"'), out);
  for (const css of ['@import "http://e/a.css";', 'p{background:url(\\\\e\\s.png)}', 'p{background:u\\72l(//e/a)}',
    'p{background:url("http://e/a")}', 'p{background:image-set("//e/a" 1x)}', 'p{behavior:url(x.htc)}', 'p{x:expression(alert(1))}',
    'p{background:url( "//e/a" )}', 'p{background:u/**/rl(//e/a)}']) {
    const o = await sanitizeHtml(`<style>${css}</style><p style="${css.replace(/"/g, '&quot;')}">x</p>`, W);
    assert.ok(!/\/\/e|\\\\e|e\/a|expression|behavior/.test(o), `${css} → ${o}`);
  }
});

test('한글 글꼴 이름 이스케이프는 풀어서 남김', async () => {
  const out = await sanitizeHtml('<style>p{font-family:"\\B9D1\\C740  \\ACE0\\B515"}</style>', W);
  assert.ok(out.includes('맑은 고딕'), out);
});

test('script · base · link · meta refresh · 주석(조건부 주석 포함) · on 속성 지움', async () => {
  const out = await sanitizeHtml('<head><base href="http://e/"><link rel=stylesheet href="\\\\e\\c.css"><meta http-equiv="refresh" content="0;url=http://e"></head><body><!--[if gte vml]><img src="\\\\e\\v"><![endif]--><script>x()</script><p onclick="x()" background="http://e/b.png">글</p><object data="\\\\e\\o"></object></body>', W);
  assert.ok(!/http:\/\/e|\\\\e|x\(\)|refresh/.test(out), out);
  assert.ok(out.includes('글') && out.includes('charset=utf-8'), out);
});

test('글 속 하이퍼링크(a href http · mailto)는 남기고 UNC · file 은 지움', async () => {
  const href = async (h) => { const m = /<a[^>]*?\shref="([^"]*)"/.exec(await sanitizeHtml(h, W)); return m ? m[1] : null; };
  assert.strictEqual(await href('<a href="https://example.com/a?b=1">x</a>'), 'https://example.com/a?b=1');
  assert.strictEqual(await href('<a href="mailto:a@b.c">x</a>'), 'mailto:a@b.c');
  assert.strictEqual(await href('<a href="\\\\e\\s">x</a>'), null);
  assert.strictEqual(await href('<a href="file://e/s">x</a>'), null);
  assert.strictEqual(await href('<a href="http://e\\s">x</a>'), null);
});

test('CSS 이스케이프로 </style> 을 만들어 빠져나가는 꼴은 버림', async () => {
  const out = await sanitizeHtml('<style>p{x:"\\3C/style\\3E<img src=\\5C\\5C e\\5C s>"}</style><p>글</p>', W);
  assert.ok(!/<img|\\\\e/.test(out) && !out.includes('<style'), out);
  const o2 = await sanitizeHtml('<p style="x:\\3C/p\\3E">글</p>', W);
  assert.ok(!o2.includes('style='), o2);
});

test('xmp · noembed · noframes · plaintext 는 통째로 지움', async () => {
  for (const tag of ['xmp', 'noembed', 'noframes']) {
    const out = await sanitizeHtml(`<${tag}><img src="\\\\e\\s"></${tag}><p>글</p>`, W);
    assert.ok(!out.includes(tag) && !/\\\\e/.test(out) && out.includes('글'), out);
  }
  const p = await sanitizeHtml('<p>글</p><plaintext><img src="\\\\e\\s">', W);
  assert.ok(!p.includes('plaintext') && !/\\\\e/.test(p), p);
});