// 넘김 — 읽는 순서. 글 조각의 자리만 보고 줄 → 묶음 → 순서를 정한다
// 슬라이드는 위에서 아래로만 읽지 않는다: 제목 띠, 좌우 단, 그림 옆 설명이 섞여 있다

// ── 기준 값(모두 글자 높이 대비) ──
const ROW_TOL = 0.5; // 같은 줄로 보는 세로 차이
const WORD_GAP = 1.6; // 한 줄에서 이보다 벌어지면 다른 칸(단 · 표 칸)
const PARA_GAP = 0.85; // 줄 사이가 이보다 벌어지면 다른 묶음
const SIZE_RATIO = 1.35; // 글자 크기가 이보다 다르면 다른 묶음(제목과 본문)
const EDGE_TOL = 1.2; // 왼쪽 끝이 이만큼 안에서 맞으면 같은 묶음
const OVERLAP_MIN = 0.3; // 가로로 이만큼 겹치면 같은 묶음
const FOOT_FROM = 0.88; // 쪽 높이의 이 아래에 있는
const FOOT_SIZE = 0.85; // 본문보다 작은 글은 꼬리말(쪽 번호 · 과목 이름)로 보고 맨 끝에 읽는다
const GUTTER_MIN = 0.6; // 단 사이로 치는 세로 빈 띠의 최소 폭

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] || 1; };

// 1. 조각 → 줄: 세로 가운데가 비슷한 것끼리 모아 왼쪽부터, 넓게 벌어진 곳에서 끊는다
function toLines(runs) {
  const rows = [];
  for (const r of [...runs].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2))) {
    const cy = r.y + r.h / 2;
    const row = rows.find((q) => Math.abs(q.cy - cy) < Math.min(q.h, r.h) * ROW_TOL);
    if (row) { row.runs.push(r); row.cy = (row.cy * (row.runs.length - 1) + cy) / row.runs.length; row.h = Math.max(row.h, r.h); }
    else rows.push({ cy, h: r.h, runs: [r] });
  }
  const lines = [];
  for (const row of rows) {
    row.runs.sort((a, b) => a.x - b.x);
    let cur = null;
    for (const r of row.runs) {
      if (cur && r.x - cur.x1 < Math.max(cur.h, r.h) * WORD_GAP) {
        cur.runs.push(r); cur.x1 = Math.max(cur.x1, r.x + r.w); cur.y0 = Math.min(cur.y0, r.y); cur.y1 = Math.max(cur.y1, r.y + r.h); cur.h = Math.max(cur.h, r.h);
      } else { cur = { runs: [r], x0: r.x, x1: r.x + r.w, y0: r.y, y1: r.y + r.h, h: r.h }; lines.push(cur); }
    }
  }
  return lines;
}

// 2. 줄 → 묶음: 바로 아래에 붙어 있고, 글자 크기가 비슷하고, 가로로 겹치거나 왼쪽 끝이 맞는 줄
function toBlocks(lines) {
  const blocks = [];
  for (const l of [...lines].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
    let best = null;
    for (const b of blocks) {
      const last = b.lines[b.lines.length - 1];
      const hh = Math.max(last.h, l.h);
      const gap = l.y0 - last.y1;
      if (gap > hh * PARA_GAP || gap < -hh * 0.6) continue;
      if (Math.max(last.h, l.h) / Math.min(last.h, l.h) > SIZE_RATIO) continue;
      const overlap = Math.min(b.x1, l.x1) - Math.max(b.x0, l.x0);
      const aligned = Math.abs(last.x0 - l.x0) < hh * EDGE_TOL;
      if (!aligned && overlap < Math.min(b.x1 - b.x0, l.x1 - l.x0) * OVERLAP_MIN) continue;
      if (!best || gap < best.gap) best = { b, gap };
    }
    if (best) { const b = best.b; b.lines.push(l); b.x0 = Math.min(b.x0, l.x0); b.x1 = Math.max(b.x1, l.x1); b.y1 = Math.max(b.y1, l.y1); }
    else blocks.push({ lines: [l], x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1 });
  }
  return blocks;
}

// 한 방향의 빈 띠들(넓은 것부터)
function gaps(blocks, lo, hi) {
  const s = [...blocks].sort((a, b) => a[lo] - b[lo]);
  const out = [];
  let reach = s[0][hi];
  for (let i = 1; i < s.length; i++) {
    const gap = s[i][lo] - reach;
    if (gap > 0) out.push({ gap, at: reach + gap / 2 });
    reach = Math.max(reach, s[i][hi]);
  }
  return out.sort((a, b) => b.gap - a.gap);
}
const gutter = (blocks, unit) => (blocks.length > 1 ? gaps(blocks, 'x0', 'x1').find((g) => g.gap >= unit * GUTTER_MIN) : null);

// 3. 묶음의 순서: 빈 띠로 자르기를 되풀이한다(XY 자르기)
// - 세로 빈 띠(단 사이)가 영역을 위에서 아래까지 가르면 먼저 왼쪽 · 오른쪽으로 나눈다 → 한 단을 다 읽고 옆 단으로
// - 없으면 가로 빈 띠로 위 · 아래를 나눈다. 띠가 여럿이면 「잘라 냈을 때 남은 쪽이 단으로 나뉘는」 띠를 고른다
//   → 제목 · 각주처럼 폭 전체에 걸쳐 단을 막고 있던 것이 먼저 떨어져 나간다
function cut(blocks, unit) {
  if (blocks.length < 2) return blocks;
  const v = gutter(blocks, unit);
  if (v) return [...cut(blocks.filter((b) => b.x0 < v.at), unit), ...cut(blocks.filter((b) => b.x0 >= v.at), unit)];
  const hs = gaps(blocks, 'y0', 'y1');
  if (!hs.length) return [...blocks].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  let pick = hs[0], most = 0;
  for (const h of hs) {
    for (const part of [blocks.filter((b) => b.y0 < h.at), blocks.filter((b) => b.y0 >= h.at)]) {
      if (part.length > most && gutter(part, unit)) { most = part.length; pick = h; }
    }
  }
  return [...cut(blocks.filter((b) => b.y0 < pick.at), unit), ...cut(blocks.filter((b) => b.y0 >= pick.at), unit)];
}

// runs: [{x, y, w, h, ...}] (쪽 좌표, 왼쪽 위 기준) → 읽는 순서대로 [묶음 = [줄 = [조각]]]
// pageH 를 주면 꼬리말을 가려 맨 끝으로 보낸다
export function readingOrder(runs, pageH) {
  const ok = runs.filter((r) => r.w > 0 && r.h > 0);
  if (!ok.length) return [];
  const unit = median(ok.map((r) => r.h));
  const all = toBlocks(toLines(ok));
  const isFoot = (b) => pageH && b.y0 > pageH * FOOT_FROM && b.lines.every((l) => l.h <= unit * FOOT_SIZE);
  const foot = all.filter(isFoot).sort((a, b) => a.x0 - b.x0);
  return [...cut(all.filter((b) => !isFoot(b)), unit), ...foot].map((b) => b.lines.sort((p, q) => p.y0 - q.y0).map((l) => l.runs));
}
