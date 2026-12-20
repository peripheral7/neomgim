// 개발 내역의 「판별 내역」 표를 커밋 기록에서 다시 만든다: node build/make-changelog.js
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), path = require('node:path');
const file = path.join(__dirname, '..', 'CHANGELOG.md');
const START = '<!-- 판별 내역 시작 -->', END = '<!-- 판별 내역 끝 -->';
const log = execFileSync('git', ['log', '--reverse', '--format=%ad%x09%s', '--date=short'], { encoding: 'utf8', cwd: path.dirname(file) }).trim().split('\n').map((l) => l.split('\t'));
const rows = log.map(([d, s]) => {
  const a = s.match(/^(?:넘김 )?(\d+\.\d+\.\d+): (.*)$/), b = s.match(/^(.*) \((\d+\.\d+\.\d+)\)$/);
  return a ? [a[1], d, a[2]] : b ? [b[2], d, b[1]] : ['·', d, s];
}).reverse();
const table = ['| 판 | 날짜 | 바꾼 것 |', '|---|---|---|', ...rows.map(([v, d, s]) => `| ${v} | ${d} | ${s.replace(/\|/g, '/')} |`)].join('\n');
const md = fs.readFileSync(file, 'utf8');
const i = md.indexOf(START), j = md.indexOf(END);
if (i < 0 || j < 0) throw new Error('CHANGELOG.md 에 표 자리 표시가 없음');
fs.writeFileSync(file, md.slice(0, i + START.length) + '\n' + table + '\n' + md.slice(j));
console.log('줄', rows.length);
