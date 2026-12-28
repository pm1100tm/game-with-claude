// 인쇄: 캔버스 대신 활성 시트를 표로 만들어 찍는다
(function (XL) {
  'use strict';
  const { h } = XL, MAX = 10000, css = v => { const [s, c] = v.split(' '); return `${/medium/i.test(s) ? 2 : /thick|double/.test(s) ? 3 : 1}px ${s === 'double' ? 'double' : /dot|hair/i.test(s) ? 'dotted' : /dash/i.test(s) ? 'dashed' : 'solid'} ${c}`; };
  XL.buildPrint = (s, charts) => {
    const u = s.used(), t = h('table'), cols = []; for (const g of s.m.merges) if (s.hasContent(g.r1, g.c1)) { u.r = Math.max(u.r, g.r2); u.c = Math.max(u.c, g.c2); }
    for (let c = 0; c <= u.c; c++) if (!s.colHidden(c)) cols.push(c); t.append(h('colgroup', {}, cols.map(c => h('col', { style: `width:${s.m.cols[c] || XL.COL_W}px` })))); t.style.width = cols.reduce((a, c) => a + (s.m.cols[c] || XL.COL_W), 0) + 'px';
    for (let r = 0, n = 0; r <= u.r && n < MAX; r++) {
      if (s.rowHidden(r)) continue; n++; const tr = h('tr', { style: `height:${s.m.rows[r] || XL.ROW_H}px` });
      for (const c of cols) {
        const g = s.mergeAt(r, c), x = s.get(r, c), y = s.style(r, c); if (g && (g.r1 !== r || g.c1 !== c)) continue; const td = h('td', {}, x ? s.text(r, c) : ''), v = x && x.v, z = td.style;
        if (g) { let a = 0, b = 0; for (let i = g.r1; i <= g.r2; i++) if (!s.rowHidden(i)) a++; for (let i = g.c1; i <= g.c2; i++) if (!s.colHidden(i)) b++; td.rowSpan = a; td.colSpan = b; }
        z.font = XL.fontOf(y); z.textAlign = y.al || (typeof v === 'number' ? 'right' : typeof v === 'string' || v == null ? 'left' : 'center'); z.verticalAlign = y.va || 'bottom'; z.textDecoration = [y.u && 'underline', y.st && 'line-through'].filter(Boolean).join(' '); if (y.fc) z.color = y.fc; if (y.bg) z.background = y.bg; if (y.wr) z.whiteSpace = 'pre-wrap';
        for (const [k, p] of [['bt', 'borderTop'], ['bb', 'borderBottom'], ['bl', 'borderLeft'], ['br', 'borderRight']]) if (y[k]) z[p] = css(y[k]); tr.append(td);
      }
      t.append(tr);
    }
    return h('div', { id: 'print' }, u.r >= 0 ? t : null, charts.map(c => c.cloneNode(true)));
  };
})(globalThis.XL = globalThis.XL || {});
