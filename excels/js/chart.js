// 차트: 범위 해석과 SVG 그리기
(function (XL) {
  'use strict';
  const COLORS = XL.CHART_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  XL.CHART_TYPES = { column: '세로 막대', bar: '가로 막대', line: '꺾은선', pie: '원' };

  // 첫 열은 항목 이름, 첫 행은 계열 이름으로 본다 (숫자뿐이면 자료로 본다)
  XL.chartData = (wb, ch) => {
    const s = wb.sheets.find(x => x.id === ch.sheet), q = ch.ref && s ? wb.clip(s, ch.ref) : null;
    if (!q) return { cats: [], series: [] };
    const txt = v => typeof v === 'string' && v !== '';
    let head = false, first = false;
    for (let c = q.c1 + (q.c2 > q.c1 ? 1 : 0); c <= q.c2; c++) if (txt(s.val(q.r1, c))) head = true;
    const r0 = q.r1 + (head && q.r2 > q.r1 ? 1 : 0);
    if (q.c2 > q.c1) {
      for (let r = r0; r <= q.r2; r++) if (txt(s.val(r, q.c1)) || XL.isDateFormat(s.style(r, q.c1).nf)) first = true;
      if (head && s.val(q.r1, q.c1) == null) first = true;
    }
    const c0 = q.c1 + (first ? 1 : 0), rows = [];
    for (let r = r0; r <= q.r2; r++) if (!s.rowHidden(r)) rows.push(r);
    while (rows.length && !s.hasContent(rows[rows.length - 1], c0) && (!first || !s.hasContent(rows[rows.length - 1], q.c1))) rows.pop();
    const series = [];
    for (let c = c0; c <= q.c2; c++) {
      if (s.colHidden(c)) continue;
      series.push({ name: (r0 > q.r1 && s.text(q.r1, c)) || `계열 ${series.length + 1}`, vals: rows.map(r => { const v = s.val(r, c); return typeof v === 'number' ? v : null; }), c, nf: s.style(r0, c).nf, ref: { r1: r0, c1: c, r2: q.r2, c2: c }, nameRef: r0 > q.r1 ? { r1: q.r1, c1: c, r2: q.r1, c2: c } : null });
    }
    return { sheet: s, cats: rows.map((r, i) => first ? s.text(r, q.c1) : String(i + 1)), series, catRef: first ? { r1: r0, c1: q.c1, r2: q.r2, c2: q.c1 } : null };
  };

  const NS = 'http://www.w3.org/2000/svg';
  const el = (n, a, p, t) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; };
  function ticks(lo, hi, n) {
    if (lo === hi) { if (lo === 0) hi = 1; else if (lo > 0) lo = 0; else hi = 0; }
    const raw = (hi - lo) / Math.max(1, n), p = 10 ** Math.floor(Math.log10(raw)), f = raw / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
    const a = Math.floor(lo / st + 1e-9) * st, o = []; for (let i = 0; i < 100; i++) { const v = Number((a + i * st).toPrecision(12)); o.push(v); if (v >= hi - st * 1e-9) break; } return o;
  }
  const short = v => { const a = Math.abs(v); return a >= 1e8 ? XL.general(XL.round(v / 1e8, 2)) + '억' : a >= 1e4 ? XL.general(XL.round(v / 1e4, 2)) + '만' : XL.formatValue(v, a >= 1000 ? '#,##0' : 'General').text; };
  let mc; const tw = (t, f = 11) => { mc = mc || document.createElement('canvas').getContext('2d'); mc.font = `${f}px ${XL.FONT || 'sans-serif'}`; return mc.measureText(t).width; };
  const fit = (t, w, f) => { if (tw(t, f) <= w) return t; let s = t; while (s && tw(s + '…', f) > w) s = s.slice(0, -1); return s + '…'; };

  // tip(행 목록 | null, 이벤트): 설명 상자 표시
  XL.drawChart = (box, ch, data, tip) => {
    box.textContent = '';
    const W = ch.w, H = ch.h, svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${ch.title || '차트'} (${XL.CHART_TYPES[ch.type]})` }, box);
    let top = 14;
    if (ch.title) { el('text', { x: 16, y: 26, class: 'ch-title' }, svg, fit(ch.title, W - 48, 15)); top = 42; }
    const total = data.series.length, S = data.series.slice(0, ch.type === 'pie' ? 1 : COLORS.length), n = data.cats.length;
    if (!n || !S.some(s => s.vals.some(v => v != null))) { el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'ch-ax' }, svg, '이 범위에는 그릴 숫자가 없습니다'); return; }
    const val = (s, v) => v == null ? '-' : XL.formatValue(v, s.nf || (Number.isInteger(v) ? '#,##0' : 'General')).text;
    const legend = items => { // 여러 줄 가능
      let x = 16, y = top + 8;
      for (const [name, color] of items) { const t = fit(name, 140), w = tw(t) + 26; if (x + w > W - 12 && x > 16) { x = 16; y += 18; } el('rect', { x, y: y - 8, width: 10, height: 10, rx: 2, fill: color }, svg); el('text', { x: x + 15, y: y + 1, class: 'ch-ax' }, svg, t); x += w; }
      top = y + 14;
    };
    if (ch.type === 'pie') return pie();
    if (S.length > 1) legend([...S.map((s, i) => [s.name, COLORS[i]]), ...(total > S.length ? [[`외 ${total - S.length}개 계열은 표시하지 않음`, 'transparent']] : [])]);
    const flat = S.flatMap(s => s.vals).filter(v => v != null), line = ch.type === 'line', hz = ch.type === 'bar';
    let lo = Math.min(...minmax(flat)), hi = Math.max(...minmax(flat)); if (!line || lo > 0 && lo < hi * 0.6) lo = Math.min(0, lo); if (!line) hi = Math.max(0, hi);
    const T = ticks(lo, hi, hz ? W / 110 : (H - top) / 48); lo = T[0]; hi = T[T.length - 1];
    if (hz) {
      const lw = Math.min(W * 0.3, Math.max(...data.cats.slice(0, 200).map(c => tw(c))) + 12), L = 12 + lw, R = W - 24, B = H - 28, x = v => L + (v - lo) / (hi - lo) * (R - L), g = (B - top) / n;
      for (const t of T) { el('line', { x1: x(t), x2: x(t), y1: top, y2: B, class: t === 0 ? 'ch-base' : 'ch-grid' }, svg); el('text', { x: x(t), y: B + 17, 'text-anchor': 'middle', class: 'ch-ax' }, svg, short(t)); }
      const every = Math.ceil(14 / g), bw = Math.max(1, Math.min(24, (g * 0.72 - (S.length - 1) * 2) / S.length));
      data.cats.forEach((c, i) => { const y0 = top + g * i, all = bw * S.length + 2 * (S.length - 1); if (i % every === 0) el('text', { x: L - 8, y: y0 + g / 2 + 4, 'text-anchor': 'end', class: 'ch-ax' }, svg, fit(c, lw - 6)); S.forEach((s, k) => { const v = s.vals[i]; if (v == null) return; el('path', { d: round(x(0), y0 + g / 2 - all / 2 + k * (bw + 2), x(v) - x(0), bw, true), fill: COLORS[k] }, svg); }); hit(el('rect', { x: 0, y: y0, width: W, height: g, class: 'ch-hit' }, svg), i); });
      return;
    }
    const L = 16 + Math.max(...T.map(t => tw(short(t)))) + 8, R = W - 18, B = H - 30, y = v => B - (v - lo) / (hi - lo) * (B - top), g = (R - L) / n;
    for (const t of T) { el('line', { x1: L, x2: R, y1: y(t), y2: y(t), class: t === 0 ? 'ch-base' : 'ch-grid' }, svg); el('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'ch-ax' }, svg, short(t)); }
    const need = Math.min(90, Math.max(...data.cats.slice(0, 300).map(c => tw(c))) + 10), every = Math.max(1, Math.ceil(Math.min(need, 70) / g));
    data.cats.forEach((c, i) => { if (i % every === 0) el('text', { x: L + g * (i + 0.5), y: B + 18, 'text-anchor': 'middle', class: 'ch-ax' }, svg, fit(c, Math.max(g * every - 6, 20))); });
    if (line) {
      const cross = el('line', { y1: top, y2: B, class: 'ch-cross', visibility: 'hidden' }, svg), X = i => L + g * (i + 0.5), dots = [];
      S.forEach((s, k) => { let d = '', pen = false; s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${y(v).toFixed(1)}`; if (!pen && s.vals[i + 1] == null) el('circle', { cx: X(i), cy: y(v), r: 3, fill: COLORS[k] }, svg); pen = true; }); el('path', { d, fill: 'none', stroke: COLORS[k], 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg); dots.push(el('circle', { r: 4.5, fill: COLORS[k], stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }, svg)); });
      const h = el('rect', { x: L, y: top, width: R - L, height: B - top, class: 'ch-hit' }, svg);
      h.addEventListener('pointermove', e => { const i = Math.max(0, Math.min(n - 1, Math.floor((e.offsetX - L) / g))); cross.setAttribute('x1', X(i)); cross.setAttribute('x2', X(i)); cross.setAttribute('visibility', 'visible'); S.forEach((s, k) => { const v = s.vals[i]; dots[k].setAttribute('visibility', v == null ? 'hidden' : 'visible'); if (v != null) { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', y(v)); } }); tip(data.cats[i], S.map((s, k) => [COLORS[k], s.name, val(s, s.vals[i])]), e); });
      h.addEventListener('pointerleave', () => { cross.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); tip(null); });
      return;
    }
    const bw = Math.max(1, Math.min(48, (g * 0.72 - (S.length - 1) * 2) / S.length)), all = bw * S.length + 2 * (S.length - 1);
    for (let i = 0; i < n; i++) { S.forEach((s, k) => { const v = s.vals[i]; if (v != null) el('path', { d: round(L + g * (i + 0.5) - all / 2 + k * (bw + 2), y(0), bw, y(v) - y(0), false), fill: COLORS[k] }, svg); }); hit(el('rect', { x: L + g * i, y: top, width: g, height: B - top, class: 'ch-hit' }, svg), i); }

    function minmax(a) { let x = Infinity, z = -Infinity; for (const v of a) { if (v < x) x = v; if (v > z) z = v; } return [x, z]; }
    function hit(e, i) { e.addEventListener('pointermove', ev => tip(data.cats[i], S.map((s, k) => [COLORS[k], s.name, val(s, s.vals[i])]), ev)); e.addEventListener('pointerleave', () => tip(null)); }
    function round(x0, y0, w, h, horiz) { // 값 쪽 모서리만 둥글게
      const r = Math.min(4, Math.abs(horiz ? w : h), Math.abs(horiz ? h : w) / 2);
      if (horiz) { const s = Math.sign(w) || 1; return `M${x0} ${y0}h${w - s * r}q${s * r} 0 ${s * r} ${r}v${h - 2 * r}q0 ${r} ${-s * r} ${r}h${-(w - s * r)}z`; }
      const s = Math.sign(h) || 1; return `M${x0} ${y0}v${h - s * r}q0 ${s * r} ${r} ${s * r}h${w - 2 * r}q${r} 0 ${r} ${-s * r}v${-(h - s * r)}z`;
    }
    function pie() {
      const s = S[0]; let it = data.cats.map((c, i) => [c, s.vals[i]]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); const sum = it.reduce((a, b) => a + b[1], 0);
      if (!sum) { el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'ch-ax' }, svg, '원 차트에는 0보다 큰 숫자가 필요합니다'); return; }
      if (it.length > 7) it = [...it.slice(0, 6), ['기타', it.slice(6).reduce((a, b) => a + b[1], 0), true]];
      const col = i => it[i][2] ? '#9aa3ad' : COLORS[i];
      legend(it.map((x, i) => [`${x[0]} ${(x[1] / sum * 100).toFixed(1)}%`, col(i)]));
      const r = Math.max(20, Math.min(W - 40, H - top - 20) / 2), cx = W / 2, cy = top + 4 + r; let a = -Math.PI / 2;
      it.forEach((x, i) => {
        const b = a + x[1] / sum * Math.PI * 2, p = t => `${cx + r * Math.cos(t)} ${cy + r * Math.sin(t)}`;
        const e = it.length === 1 ? el('circle', { cx, cy, r, fill: col(i) }, svg) : el('path', { d: `M${cx} ${cy}L${p(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(b)}z`, fill: col(i), stroke: '#fff', 'stroke-width': 2 }, svg);
        e.addEventListener('pointermove', ev => tip(x[0], [[col(i), `${(x[1] / sum * 100).toFixed(1)}%`, val(s, x[1])]], ev)); e.addEventListener('pointerleave', () => tip(null)); a = b;
      });
    }
  };
})(globalThis.XL = globalThis.XL || {});
