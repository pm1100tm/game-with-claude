// 프로그램 본체: 입력, 편집, 메뉴, 저장
(function (XL) {
  'use strict';
  const { MAX_R, MAX_C, h, icon, UserError } = XL, $ = id => document.getElementById(id), MAC = /Mac|iP/.test(navigator.platform), MOD = MAC ? '⌘' : 'Ctrl+';
  const view = $('view'), scroll = $('scroll'), ed = $('ed'), fx = $('fx'), nb = $('namebox'), ac = $('ac');
  const grid = new XL.Grid(view, $('canvas'), scroll, $('sizer'));
  let wb, sel, edit = null, clip = null, painter = null, selChart = null, drag = null, tabCol = null, dirty = false, quiet = false;
  const run = f => { try { return f(); } catch (e) { if (!(e instanceof UserError)) throw e; XL.toast(e.message, 5000); return undefined; } };
  const sheet = () => wb.sheet, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const one = (r, c) => { const g = sheet().mergeAt(r, c); return g ? { r: g.r1, c: g.c1, r1: g.r1, c1: g.c1, r2: g.r2, c2: g.c2 } : { r, c, r1: r, c1: c, r2: r, c2: c }; };
  const refocus = XL.refocus = () => { if (!edit) ed.focus({ preventScroll: true }); };

  // ---- 문서와 시트 ----
  function load(w, o = {}) {
    if (edit) finish(); wb = w; clip = null; selChart = null; grid.ants = null; dirty = !!o.dirty;
    wb.getSel = () => ({ s: sheet(), q: { ...sel } }); wb.rowHeight = (s, r) => grid.rowHeight(s, r); wb.onchange = changed;
    if (o.measure) for (const s of wb.sheets) { const rows = new Set(); for (const [k, x] of s.cells) if (x.s && (x.s.wr || x.s.fs > 12)) rows.add(XL.KR(k)); if (rows.size < 20000) for (const r of rows) wb.autoRow(s, r); }
    $('docname').value = wb.name; title(); show(); if (!o.quiet) save();
  }
  const title = () => { document.title = wb.name + ' - 모눈'; };
  function show() { // 활성 시트로 화면 전환
    const s = sheet(); if (!s._sel) { s._sel = { r: 0, c: 0, r1: 0, c1: 0, r2: 0, c2: 0 }; s._sc = [0, 0]; } sel = s._sel; selChart = null; grid.rowsN = 200; grid.colsN = 30; grid.setSheet(s, sel); scroll.scrollLeft = s._sc[0]; scroll.scrollTop = s._sc[1]; grid.sx = scroll.scrollLeft; grid.sy = scroll.scrollTop * grid.k; tabs(); refresh();
  }
  function go(i) { if (i === wb.active) return; sheet()._sc = [scroll.scrollLeft, scroll.scrollTop]; wb.active = i; show(); save(); }
  function changed() { dirty = true; if (clip && clip.cut && !clip.busy) { clip = null; grid.ants = null; } if (grid.s !== sheet()) show(); else { tabs(); refresh(); } save(); }
  function refresh() { grid.refresh(); drawCharts(); status(); }
  function tabs() {
    $('tabs').replaceChildren(...wb.sheets.map((s, i) => h('button', { class: 'tab', role: 'tab', 'aria-selected': String(i === wb.active), onclick: () => { go(i); refocus(); }, ondblclick: () => rename(s), oncontextmenu: e => { e.preventDefault(); if (edit && !commit()) return; go(i); tabMenu(e, s, i); } }, s.name + (s.m.hid ? ' (숨김)' : ''))));
    $('tabs').children[wb.active].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  async function rename(s) { if (edit && !commit()) return; const v = await XL.ask({ title: '시트 이름 바꾸기', value: s.name }); if (v !== null) run(() => wb.renameSheet(s, v)); }
  const tabMenu = (e, s, i) => XL.menu({ x: e.clientX, y: e.clientY }, [['이름 바꾸기', () => rename(s)], ['시트 복제', () => run(() => wb.duplicateSheet(s))], null, ['왼쪽으로 옮기기', () => wb.moveSheet(s, -1), '', i === 0], ['오른쪽으로 옮기기', () => wb.moveSheet(s, 1), '', i === wb.sheets.length - 1], null, ['시트 삭제', () => run(() => { wb.deleteSheet(s); XL.toast(`'${s.name}' 시트를 삭제했습니다. 실행 취소로 되돌릴 수 있습니다.`); }), '', wb.sheets.length < 2]], refocus);

  // ---- 선택 ----
  function select(q, o = {}) {
    if (q.r1 !== q.r2 || q.c1 !== q.c2) { // 병합된 칸이 잘리지 않게 넓힌다
      for (let go = true, n = 0; go && n < 50; n++) { go = false; for (const g of sheet().m.merges) if (XL.inter(g, q) && !XL.inside(g, q)) { q = { ...q, r1: Math.min(q.r1, g.r1), c1: Math.min(q.c1, g.c1), r2: Math.max(q.r2, g.r2), c2: Math.max(q.c2, g.c2) }; go = true; } }
    }
    sel = sheet()._sel = grid.sel = q; if (selChart) { selChart = null; markChart(); }
    if (!o.keepTab) tabCol = null; if (o.reveal !== false) grid.reveal(o.er ?? q.r, o.ec ?? q.c); else grid.draw(); status();
  }
  const extend = (r, c, o) => { const a = grid.cellBox(sel.r, sel.c); sel.er = r; sel.ec = c; select({ r: sel.r, c: sel.c, r1: Math.min(a.r1, r), c1: Math.min(a.c1, c), r2: Math.max(a.r2, r), c2: Math.max(a.c2, c), er: r, ec: c }, { er: r, ec: c, ...o }); };
  const fullR = q => q.c1 === 0 && q.c2 === MAX_C - 1, fullC = q => q.r1 === 0 && q.r2 === MAX_R - 1, single = () => { const b = grid.cellBox(sel.r, sel.c); return b.r1 === sel.r1 && b.r2 === sel.r2 && b.c1 === sel.c1 && b.c2 === sel.c2; };
  function nextVis(r, c, dr, dc) { // 숨긴 줄을 건너뛴다
    const s = sheet(); let R = r + dr, C = c + dc; while (R >= 0 && R < MAX_R && dr && s.rowHidden(R)) R += dr; while (C >= 0 && C < MAX_C && dc && s.colHidden(C)) C += dc; return [R < 0 || R >= MAX_R ? r : R, C < 0 || C >= MAX_C ? c : C];
  }
  function jump(r, c, dr, dc) { // 자료의 끝으로
    const s = sheet(), u = s.used(), has = (a, b) => s.hasContent(a, b), lim = dr ? (dr > 0 ? MAX_R - 1 : 0) : dc > 0 ? MAX_C - 1 : 0; let p = dr ? r : c; const d = dr || dc, at = i => dr ? has(i, c) : has(r, i), end = dr ? u.r : u.c;
    if (p === lim) return [r, c]; const from = at(p) && at(p + d); p += d; if (from) while (p !== lim && at(p + d)) p += d; else while (p !== lim && !at(p)) { if (d > 0 && p > end) { p = lim; break; } p += d; } return dr ? [p, c] : [r, p];
  }
  function move(dr, dc, o = {}) {
    const ext = o.ext, b = grid.cellBox(sel.r, sel.c); let r = ext ? sel.er ?? sel.r : dr > 0 ? b.r2 : sel.r, c = ext ? sel.ec ?? sel.c : dc > 0 ? b.c2 : sel.c;
    [r, c] = o.jump ? jump(r, c, dr, dc) : nextVis(r, c, dr, dc); r = clamp(r, 0, MAX_R - 1); c = clamp(c, 0, MAX_C - 1); if (ext) extend(r, c); else select(one(r, c), o);
  }
  let stT; function status() {
    if (!edit) { nb.value = selName(); fx.value = sheet().editText(sel.r, sel.c); } toolState(); clearTimeout(stT); stT = setTimeout(stats, 30);
  }
  const selName = () => { const A = XL.colName; if (single()) return A(sel.c) + (sel.r + 1); if (fullC(sel)) return A(sel.c1) + ':' + A(sel.c2); if (fullR(sel)) return sel.r1 + 1 + ':' + (sel.r2 + 1); return A(sel.c1) + (sel.r1 + 1) + ':' + A(sel.c2) + (sel.r2 + 1); };
  function stats() {
    const el = $('stat'); if (single()) { const v = sheet().val(sel.r, sel.c), m = v instanceof XL.Err ? ERRS[v.code] : ''; el.replaceChildren(...(m ? [h('span', {}, `${v.code} ${m}`)] : [])); return; }
    let n = 0, k = 0, s = 0, mn = Infinity, mx = -Infinity, nf; wb.eachCell(sheet(), sel, (x, r) => { if (x.v == null || sheet().rowHidden(r)) return; n++; if (typeof x.v === 'number') { k++; s += x.v; nf = nf || (x.s && x.s.nf); if (x.v < mn) mn = x.v; if (x.v > mx) mx = x.v; } });
    if (XL.isDateFormat(nf)) nf = undefined; const f = v => XL.formatValue(XL.round(v, 10), nf || (Math.abs(v) >= 1000 ? '#,##0.##########' : 'General')).text.replace(/\.$/, ''), it = (a, b) => h('span', {}, a + ' ', h('b', {}, b)); el.replaceChildren(...(k ? [it('합계', f(s)), it('평균', f(XL.round(s / k, 4))), it('최소', f(mn)), it('최대', f(mx))] : []), ...(n ? [it('개수', String(n))] : []));
  }
  const ERRS = { '#DIV/0!': '0이나 빈 칸으로 나누었습니다.', '#N/A': '찾는 값이 없습니다.', '#NAME?': '함수 이름이나 글자를 잘못 썼습니다. 글자는 큰따옴표로 감싸 주세요.', '#NUM!': '계산할 수 없는 숫자입니다.', '#REF!': '가리키던 셀이 삭제되었습니다.', '#VALUE!': '계산에 맞지 않는 값이 들어 있습니다.', '#CIRC!': '수식이 자기 자신을 다시 가리킵니다(순환 참조).' };

  // ---- 셀 편집 ----
  const cur = () => edit.src === 'bar' ? fx : ed;
  function begin(mode, text, src = 'cell') {
    const s = sheet(); if (grid.ants) unAnts(); edit = { s, i: wb.active, r: sel.r, c: sel.c, mode, src, orig: s.editText(sel.r, sel.c) }; const t = text === undefined ? edit.orig : text;
    if (ed.value !== t) ed.value = t; if (fx.value !== t) fx.value = t; if (src === 'cell') { ed.focus({ preventScroll: true }); if (text === undefined) ed.setSelectionRange(t.length, t.length); }
    ed.classList.add('on'); grid.noHandle = true; grid.reveal(sel.r, sel.c); onEdit();
  }
  function place() { // 편집칸 위치
    if (!wb) return; const e = edit || { s: sheet(), r: sel.r, c: sel.c }, here = e.s === sheet(); ed.style.visibility = ''; const b = here ? grid.rect(grid.cellBox(e.r, e.c)) : { x: -9999, y: 0, w: 80, h: 24 }, st = e.s.style(e.r, e.c), fz = e.s.m.freeze;
    const L = e.c >= fz.c ? grid.hw + grid.fw : grid.hw, T = e.r >= fz.r ? XL.HDR_H + grid.fh : XL.HDR_H; $('edclip').style.inset = `${T - 2}px 0 0 ${L - 2}px`;
    ed.style.font = XL.fontOf({ ...st, u: 0 }); ed.style.lineHeight = '1.35'; ed.style.textAlign = 'left'; const vw = grid.W - 20, tw = edit ? Math.max(...ed.value.split('\n').map(l => grid.width(l, st))) + 16 : 0, w = clamp(tw, b.w + 1, Math.max(b.w + 1, Math.min(vw - b.x, 640))); Object.assign(ed.style, { left: b.x - 1 - L + 2 + 'px', top: b.y - 1 - T + 2 + 'px', width: w + 'px', height: b.h + 1 + 'px' });
    if (edit) { ed.style.background = st.bg || ''; ed.style.color = st.fc || ''; const sh = ed.scrollHeight + 4; if (sh > b.h + 1) ed.style.height = Math.min(sh, 320) + 'px'; ed.style.overflow = sh > 320 ? 'auto' : 'hidden'; ed.style.paddingTop = Math.max(0, Math.min(b.h - 23, sh > b.h + 1 ? 0 : b.h - 23)) + 'px'; } else ed.style.paddingTop = 0;
  }
  function finish() { // 편집 상태를 끝낸다 (저장은 하지 않음)
    const back = edit.i; edit = null; grid.refs = []; grid.noHandle = false; ac.hidden = true; quiet = true; if (document.activeElement === ed || document.activeElement === fx) document.activeElement.blur(); ed.value = ''; quiet = false; ed.classList.remove('on'); if (wb.active !== back && wb.sheets[back]) { wb.active = back; show(); } ed.focus({ preventScroll: true }); status(); grid.draw(); place();
  }
  // 여러 칸을 선택한 채 Enter/Tab: 선택 범위 안에서만 돈다
  function advance(dr, dc) {
    const s = sheet(), q = { ...sel }; delete q.er; delete q.ec; let { r, c } = q; const g = s.mergeAt(r, c); if (g) { if (dr > 0) r = g.r2; if (dc > 0) c = g.c2; }
    for (let n = 0; n < 200000; n++) {
      if (dr) { r += dr; if (r > q.r2) { r = q.r1; c = c >= q.c2 ? q.c1 : c + 1; } else if (r < q.r1) { r = q.r2; c = c <= q.c1 ? q.c2 : c - 1; } } else { c += dc; if (c > q.c2) { c = q.c1; r = r >= q.r2 ? q.r1 : r + 1; } else if (c < q.c1) { c = q.c2; r = r <= q.r1 ? q.r2 : r - 1; } }
      const m = s.mergeAt(r, c); if (!s.rowHidden(r) && !s.colHidden(c) && !(m && (m.r1 !== r || m.c1 !== c))) break;
    }
    select({ ...q, r, c });
  }
  function commitFill() { // Ctrl+Enter
    if (single()) return commit(); const { s, r, c } = edit, t = cur().value, q = fullC(sel) || fullR(sel) ? wb.clip(s, sel) : { ...sel };
    try {
      if ((q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1) > 200000) throw new UserError('한 번에 채울 범위가 너무 큽니다.'); const f = wb.makeCell(s, r, c, t).f, back = edit.i; wb.active = back;
      wb.tx(() => { for (let i = q.r1; i <= q.r2; i++) if (!wb.filteredOut(s, i)) for (let j = q.c1; j <= q.c2; j++) { const m = s.mergeAt(i, j); if (m && (m.r1 !== i || m.c1 !== j)) continue; const x = wb.makeCell(s, i, j, f === undefined ? t : XL.shiftFormula(f, i - r, j - c)); if (t.includes('\n') && x.f === undefined) x.s = XL.style({ ...x.s, wr: true }); wb.put(s, i, j, x); } });
    } catch (e) { if (!(e instanceof UserError)) throw e; return XL.toast(e.message, 5000); }
    finish();
  }
  function commit(dr = 0, dc = 0, cyc) {
    if (!edit) return true; const t = cur().value, { s, r, c, orig } = edit;
    if (t !== orig) {
      try { const cell = wb.makeCell(s, r, c, t); if (t.includes('\n') && cell.f === undefined) cell.s = XL.style({ ...cell.s, wr: true }); const back = edit.i, act = wb.active; edit.busy = true; if (act !== back) { wb.active = back; } wb.tx(() => wb.put(s, r, c, cell)); }
      catch (e) { if (!(e instanceof UserError)) throw e; XL.toast(e.message, 5000); return false; }
    }
    finish(); if (cyc && !single()) { advance(dr, dc); return true; } if (dr || dc) { const tc = tabCol; if (dc && !dr) { tabCol = tc ?? c; move(0, dc, { keepTab: true }); } else if (dr && tc != null) { select(one(clamp(r + dr, 0, MAX_R - 1), tc)); } else move(dr, dc); } return true;
  }
  const cancel = () => { if (edit) finish(); };
  // 수식 안에서 참조 찍기
  function pointPos() { if (!edit) return null; const t = cur(), p = t.selectionStart, v = t.value; if (v[0] !== '=' || p !== t.selectionEnd) return null; if (edit.pt && edit.pt[1] === p) return edit.pt; return /[=(,;+\-*\/^&<>{]\s*$/.test(v.slice(0, p)) && (v.slice(0, p).match(/"/g) || []).length % 2 === 0 ? [p, p] : null; }
  function pointAt(q) {
    const p = pointPos(); if (!p) return; const t = cur(), f = fullC(q) ? 'cols' : fullR(q) ? 'rows' : 'cell', a = { r: q.r1, c: q.c1 }, b = f !== 'cell' || q.r1 !== q.r2 || q.c1 !== q.c2 ? { r: q.r2, c: q.c2 } : null;
    const txt = XL.refText({ kind: f === 'cell' && b ? 'range' : f, a, b, sheet: edit.s === sheet() ? null : sheet().name }); t.setRangeText(txt, p[0], p[1], 'end'); edit.pt = [p[0], p[0] + txt.length]; edit.ptq = q; onEdit(true);
  }
  function onEdit(pt) {
    if (!pt) edit.pt = null; const v = cur().value; (cur() === ed ? fx : ed).value = v; grid.refs = []; ac.hidden = true;
    if (v[0] === '=') {
      const col = new Map(); for (const t of XL.tokenize(v)) if (t.t === 'ref') { const s = t.sheet == null ? edit.s : wb.sheetByName(t.sheet); if (!s) continue; const b = t.b || t.a, k = s.id + JSON.stringify([t.a.r, t.a.c, b.r, b.c]); if (!col.has(k)) col.set(k, XL.REF_COLORS[col.size % 6]); grid.refs.push({ s, r1: Math.min(t.a.r, b.r), c1: Math.min(t.a.c, b.c), r2: Math.max(t.a.r, b.r), c2: Math.max(t.a.c, b.c), color: col.get(k), on: !!edit.pt && t.s === edit.pt[0] }); }
      if (!pt) suggest();
    }
    grid.draw(); place();
  }
  let sug = [], sugI = 0;
  function suggest() {
    const t = cur(), v = t.value, p = t.selectionStart, T = XL.tokenize(v.slice(0, p)), last = T[T.length - 1]; sug = [];
    if ((v.slice(0, p).match(/"/g) || []).length % 2) return;
    if (last && last.e === p && (last.t === 'name' || (last.t === 'ref' && last.kind === 'cell' && !last.a.ar && last.sheet == null)) && /[A-Za-z]/.test(v[last.s])) { const w = v.slice(last.s, p).toUpperCase(); const m = XL.FUNCS.filter(n => n.startsWith(w)); sug = [...Object.keys(XL.HELP).filter(n => m.includes(n)), ...m.filter(n => !XL.HELP[n])].slice(0, 8).map(n => ({ n, s: last.s, e: p })); sugI = 0; }
    if (sug.length) return paintSug();
    const st = []; let arg = 0; for (const k of T) { if (k.t === 'func') { st.push([k.v, arg]); arg = 0; } else if (k.t === 'op' && k.v === '(') { st.push([null, arg]); arg = 0; } else if (k.t === 'op' && k.v === ')') arg = (st.pop() || [0, 0])[1]; else if (k.t === 'op' && k.v === ',') arg++; }
    const f = st[st.length - 1], H = f && XL.HELP[f[0]]; if (!H) return; const args = H[0].slice(1, -1).split(', '); ac.replaceChildren(h('div', { class: 'hint' }, f[0] + '(', args.map((a, i) => [i ? ', ' : '', h(i === Math.min(arg, args.length - 1) ? 'b' : 'span', {}, a)]), ')', h('br'), h('i', {}, H[1]))); putAc();
  }
  const paintSug = () => { ac.replaceChildren(...sug.map((x, i) => h('div', { class: 'it' + (i === sugI ? ' on' : ''), onpointerdown: e => { e.preventDefault(); takeSug(i); } }, h('b', {}, x.n), h('span', {}, XL.HELP[x.n] ? XL.HELP[x.n][1] : '')))); putAc(); };
  const putAc = () => { ac.hidden = false; const b = cur().getBoundingClientRect(), H = ac.offsetHeight; ac.style.left = clamp(b.left, 4, Math.max(4, innerWidth - ac.offsetWidth - 4)) + 'px'; ac.style.top = (b.bottom + 4 + H > innerHeight ? b.top - H - 4 : b.bottom + 4) + 'px'; };
  const takeSug = i => { const x = sug[i], t = cur(); let e = x.e; if (t.value[e] === '(') e++; t.setRangeText(x.n + '(', x.s, e, 'end'); sug = []; onEdit(); };

  let composing = false, pend = null;
  for (const t of [ed, fx]) {
    t.addEventListener('compositionstart', () => { composing = true; if (!edit && t === ed) { begin('enter', ''); } });
    t.addEventListener('input', () => { if (quiet) return; if (!edit) { if (t === fx) begin('edit', fx.value, 'bar'); else if (ed.value) { if (selChart) { ed.value = ''; return; } const p = ed.selectionStart; begin('enter', ed.value); ed.setSelectionRange(p, p); } return; } onEdit(); });
    t.addEventListener('compositionend', () => { composing = false; const p = pend; pend = null; if (p && !quiet) setTimeout(() => { if (edit && !p.done) key(p.e, true); }, 30); if (p) lastPend = p; });
    t.addEventListener('keydown', e => key(e));
  }
  let lastPend = null;
  fx.addEventListener('focus', () => { if (!edit) { const p = fx.selectionStart; begin('edit', undefined, 'bar'); fx.setSelectionRange(p, p); } else edit.src = 'bar'; });
  ed.addEventListener('focus', () => { if (edit) edit.src = 'cell'; });
  for (const t of [ed, fx]) t.addEventListener('click', () => { if (edit) { edit.mode = 'edit'; edit.pt = null; sug = []; if (cur().value[0] === '=') { ac.hidden = true; suggest(); } } });

  function key(e, replay) {
    const k = e.key, mod = e.ctrlKey || e.metaKey, sh = e.shiftKey;
    // 한글 조합 중의 Enter/Tab: 조합이 끝난 뒤 한 번만 처리한다
    if (!replay && !edit && e.keyCode === 229 && e.code === 'Space' && (sh || mod)) { quiet = true; setTimeout(() => { ed.value = ''; quiet = false; }); keys.run(e, false); return; } // 한글 상태의 Shift+Space
    if (!replay && (e.isComposing || e.keyCode === 229)) { if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Tab') && !e.altKey) pend = { done: false, e: { key: e.code === 'Tab' ? 'Tab' : 'Enter', shiftKey: sh, preventDefault() { }, stopPropagation() { } } }; return; }
    if (!replay && lastPend) { lastPend.done = true; lastPend = null; }
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (keys.run(e, !!edit)) return; if (edit) return editKey(e, k, mod, sh, stop);
    if (mod && !e.altKey) { if (shortcut(k.toLowerCase(), sh, stop, e.code)) return; }
    if (selChart && (k === 'Delete' || k === 'Backspace')) { stop(); return delChart(selChart); }
    if (selChart && k === 'Escape') { stop(); selChart = null; return markChart(); }
    const D = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (D) { stop(); return move(D[0], D[1], { ext: sh || extMode, jump: mod }); }
    switch (k) {
      case 'Enter': stop(); if (e.altKey) return begin('edit'); if (clip && grid.ants) { const c = clip; pasteClip(); if (!c.cut) unAnts(); return; } if (!single()) return advance(sh ? -1 : 1, 0); if (tabCol != null) return select(one(clamp(sel.r + (sh ? -1 : 1), 0, MAX_R - 1), tabCol)); return move(sh ? -1 : 1, 0);
      case 'Tab': { stop(); if (!single()) return advance(0, sh ? -1 : 1); const t = tabCol ?? sel.c; move(0, sh ? -1 : 1, { keepTab: true }); tabCol = t; return; }
      case 'Home': stop(); if (mod) { const f = sheet().m.freeze; return sh ? extend(0, 0) : select(one(f.r, f.c)); } return sh ? extend(sel.er ?? sel.r, 0) : select(one(sel.r, 0));
      case 'End': { stop(); const u = sheet().used(), r = mod ? Math.max(0, u.r) : sel.r, c = Math.max(0, u.c); return sh ? extend(r, c) : select(one(r, c)); }
      case 'PageDown': case 'PageUp': { stop(); const n = Math.max(1, Math.floor((grid.H - 60) / XL.ROW_H)) * (k === 'PageUp' ? -1 : 1), r = clamp((sh ? sel.er ?? sel.r : sel.r) + n, 0, MAX_R - 1); return sh ? extend(r, sel.ec ?? sel.c) : select(one(r, sel.c)); }
      case 'F2': stop(); return begin('edit'); case 'Delete': stop(); return wb.clearContents(sheet(), sel);
      case 'Backspace': stop(); return begin('enter', ''); case 'Escape': stop(); painter = null; if (extMode) setExt(false); toolState(); return unAnts();
      case 'ContextMenu': stop(); { const b = grid.rect(sel), v = view.getBoundingClientRect(); return cellMenu(v.left + b.x + 20, v.top + b.y + 20); }
      case 'F10': if (sh) { stop(); const b = grid.rect(sel), v = view.getBoundingClientRect(); cellMenu(v.left + b.x + 20, v.top + b.y + 20); } return;
    }
  }
  function editKey(e, k, mod, sh, stop) {
    if (!ac.hidden && sug.length) { if (k === 'ArrowDown' || k === 'ArrowUp') { stop(); sugI = (sugI + (k === 'ArrowDown' ? 1 : sug.length - 1)) % sug.length; return paintSug(); } if (k === 'Tab') { stop(); return takeSug(sugI); } if (k === 'Escape') { stop(); sug = []; ac.hidden = true; return; } }
    const D = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
    if (k === 'Enter') { stop(); if (e.altKey || (mod && e.altKey)) { cur().setRangeText('\n', cur().selectionStart, cur().selectionEnd, 'end'); return onEdit(); } return commit(sh ? -1 : 1, 0, true); }
    if (k === 'Tab') { stop(); return commit(0, sh ? -1 : 1, true); } if (k === 'Escape') { stop(); return cancel(); } if (k === 'F2') { stop(); edit.mode = edit.mode === 'edit' ? 'enter' : 'edit'; return; }
    if (k === 'F4') { stop(); return cycleAbs(); }
    if (D && edit.mode === 'enter' && edit.src === 'cell' && !mod) {
      if (pointPos()) { stop(); const b = edit.pt && edit.ptq ? edit.ptq : { r: edit.r, c: edit.c, r1: edit.r, c1: edit.c, r2: edit.r, c2: edit.c }; let r = (sh ? b.er ?? b.r : b.r) + D[0], c = (sh ? b.ec ?? b.c : b.c) + D[1]; r = clamp(r, 0, MAX_R - 1); c = clamp(c, 0, MAX_C - 1); const q = sh ? { r: b.r, c: b.c, er: r, ec: c, r1: Math.min(b.r, r), c1: Math.min(b.c, c), r2: Math.max(b.r, r), c2: Math.max(b.c, c) } : { r, c, r1: r, c1: c, r2: r, c2: c }; pointAt(q); return grid.reveal(r, c); }
      stop(); return commit(D[0], D[1]);
    }
    if (mod && 'bius'.includes(k.toLowerCase()) && k.length === 1) { e.preventDefault(); if (k.toLowerCase() === 's' && commit()) saveXlsx(); return; }
    if (k.startsWith('Arrow') || k === 'Home' || k === 'End') setTimeout(() => { if (edit) { edit.pt = null; if (cur().value[0] === '=') { ac.hidden = true; suggest(); } } });
    e.stopPropagation();
  }
  function cycleAbs() {
    const t = cur(), v = t.value, p = t.selectionStart; if (v[0] !== '=') return; const k = XL.tokenize(v).find(x => x.t === 'ref' && x.s <= p && x.e >= p); if (!k || k.kind === 'cols' || k.kind === 'rows') return;
    const [R, C] = [[true, true], [true, false], [false, true], [false, false]][k.a.ar && k.a.ac ? 1 : k.a.ar ? 2 : k.a.ac ? 3 : 0], f = x => x && { ...x, ar: R, ac: C }, n = XL.refText({ ...k, a: f(k.a), b: f(k.b) }); t.setRangeText(n, k.s, k.e, 'end'); onEdit();
  }
  function shortcut(k, sh, stop, code) {
    const S = { z: () => sh ? redo() : undo(), y: () => wb.redoStack.length || !lastAct ? redo() : keyApi.repeat(), b: () => toggle('b'), i: () => toggle('i'), u: () => toggle('u'), f: () => openFind(), h: () => openFind(true), s: () => saveXlsx(), o: () => openFile(), a: () => { const q = wb.region(sheet(), sel.r, sel.c), all = q.r1 === sel.r1 && q.r2 === sel.r2 && q.c1 === sel.c1 && q.c2 === sel.c2; select(all || !sheet().hasContent(sel.r, sel.c) ? { r: sel.r, c: sel.c, r1: 0, c1: 0, r2: MAX_R - 1, c2: MAX_C - 1 } : { r: sel.r, c: sel.c, ...q }, { reveal: false }); }, d: () => fillDir(true), r: () => sh ? null : fillDir(false) };
    const c = /^Key[A-Z]$/.test(code || '') ? code[3].toLowerCase() : k; if (sh && c === 'v') { pasteMode = 'values'; return false; } if ('cxv'.includes(c)) return false; if (sh && !'z'.includes(c)) return false; if (!S[c]) return false; stop(); S[c](); return true;
  }
  const undo = () => step(wb.undo()), redo = () => step(wb.redo());
  function step(j) { if (!j) return XL.toast('더 되돌릴 작업이 없습니다.', 1500); if (j.sel && wb.sheet === j.sel.s) select({ ...j.sel.q }); }

  // ---- 복사·붙여넣기 ----
  let pasteMode = 'all';
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function makeClip(cut) {
    const s = sheet(), q = wb.clip(s, sel); if ((q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1) > 2e6) throw new UserError('복사할 범위가 너무 큽니다.');
    const c = wb.copy(s, sel); c.cut = cut; c.text = XL.toCSV(s, q, '\t').replace(/\r\n/g, '\n');
    c.html = c.rows.length * (q.c2 - q.c1 + 1) > 20000 ? '' : '<table>' + c.rows.map(({ r, w }) => '<tr>' + w.map((x, j) => { const st = (x && x.s) || {}, C = q.c1 + j, g = s.mergeAt(r, C); if (g && (g.r1 !== r || g.c1 !== C)) return ''; const css = [st.b && 'font-weight:bold', st.i && 'font-style:italic', st.fc && 'color:' + st.fc, st.bg && 'background:' + st.bg, st.al && 'text-align:' + st.al, (st.bt || st.bb) && 'border:1px solid #000'].filter(Boolean).join(';'); return `<td${css ? ` style="${esc(css)}"` : ''}${g ? ` rowspan="${g.r2 - g.r1 + 1}" colspan="${g.c2 - g.c1 + 1}"` : ''}>${esc(s.text(r, C)).replace(/\n/g, '<br>')}</td>`; }).join('') + '</tr>').join('') + '</table>';
    clip = c; grid.ants = { s, q: sel }; grid.draw(); return c;
  }
  const unAnts = () => { grid.ants = null; if (clip && clip.cut) clip = null; grid.draw(); };
  const other = () => { const a = document.activeElement; return edit || (a && a !== ed && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || document.querySelector('dialog[open]'); };
  for (const t of ['copy', 'cut']) document.addEventListener(t, e => { if (other()) return; e.preventDefault(); run(() => { const c = makeClip(t === 'cut'); e.clipboardData.setData('text/plain', c.text); if (c.html) e.clipboardData.setData('text/html', c.html); }); });
  document.addEventListener('paste', e => { if (other()) { pasteMode = 'all'; return; } e.preventDefault(); const m = pasteMode; pasteMode = 'all'; pasteText(e.clipboardData.getData('text/plain'), m); });
  function pasteText(t, mode) {
    const n = t.replace(/\r\n?/g, '\n'); if (clip && (n === clip.text || n === clip.text + '\n')) return pasteClip(mode); if (!n) return XL.toast('붙여넣을 글자가 없습니다.');
    run(() => { clip = null; grid.ants = null; const rows = XL.parseCSV(n, '\t'); let q; if (rows.length === 1 && rows[0].length === 1 && !single()) { const z = wb.clip(sheet(), sel); q = wb.pasteText(sheet(), z.r1, z.c1, Array.from({ length: Math.min(5000, z.r2 - z.r1 + 1) }, () => Array(z.c2 - z.c1 + 1).fill(rows[0][0]))); } else q = wb.pasteText(sheet(), sel.r1, sel.c1, rows); select({ r: q.r1, c: q.c1, ...q }, { reveal: false }); });
  }
  function pasteClip(mode = 'all') {
    if (!clip) return; run(() => { const c = clip; if (c.cut && mode !== 'all') mode = 'all'; if (c.cut && !wb.sheets.includes(c.s)) { clip = null; throw new UserError('잘라낸 시트가 삭제되어 붙여넣을 수 없습니다.'); } c.busy = true; let q; try { const t = !fullC(sel) && !fullR(sel) ? sel : { ...sel, r2: sel.r1, c2: sel.c1 }; q = wb.paste(sheet(), t, c, mode); } finally { c.busy = false; } if (c.cut) { clip = null; grid.ants = null; } if (q) select({ r: q.r1, c: q.c1, ...q }, { reveal: false }); });
  }
  async function menuCopy(cut) { await run(async () => { const c = makeClip(cut); try { const it = { 'text/plain': new Blob([c.text], { type: 'text/plain' }) }; if (c.html) it['text/html'] = new Blob([c.html], { type: 'text/html' }); await navigator.clipboard.write([new ClipboardItem(it)]); } catch (e) { /* 다른 프로그램으로는 못 가지만 이 문서 안에서는 붙여넣을 수 있다 */ } }); }
  async function menuPaste(mode) { let t = null; try { t = await navigator.clipboard.readText(); } catch (e) { /* 권한 없음 */ } if (t) pasteText(t, mode); else if (clip) pasteClip(mode); else XL.toast(`브라우저가 메뉴 붙여넣기를 막았습니다. ${MOD}V를 눌러 주세요.`); }
  function fillDir(down) { const s = sheet(), q = { ...sel }; run(() => { if (down) { if (q.r1 === q.r2) { if (!q.r1) return; q.r1--; } } else if (q.c1 === q.c2) { if (!q.c1) return; q.c1--; } const src = down ? { ...q, r2: q.r1 } : { ...q, c2: q.c1 }; if (q.r2 - q.r1 > 100000 || q.c2 - q.c1 > 2000) throw new UserError('채울 범위가 너무 큽니다.'); const c = wb.copy(s, src); c.keepHidden = true; if (c.rows.length) wb.paste(s, q, c); }); }

  // ---- 서식 ----
  let lastAct = null, extMode = false; const act = f => { lastAct = f; return run(f); }; // F4로 되풀이할 작업을 기억한다
  const setExt = v => { extMode = v; XL.toast(v ? '선택 확장 모드: 방향키로 범위를 넓힙니다. F8이나 Esc로 끝냅니다.' : '선택 확장 모드를 껐습니다.', 2200); };
  const bord = (kind, line = 'thin #000000') => act(() => wb.borders(sheet(), sel, kind, line));
  const style = p => act(() => wb.setStyle(sheet(), sel, p)), cst = () => sheet().style(sel.r, sel.c), toggle = k => style({ [k]: cst()[k] ? null : true });
  function decimals(d) {
    const nf = cst().nf; let f = nf && nf !== 'General' ? nf : null; if (!f) { const v = sheet().val(sel.r, sel.c), m = typeof v === 'number' ? /\.(\d+)/.exec(XL.general(v)) : null; f = '0' + (m ? '.' + '0'.repeat(m[1].length) : ''); } if (XL.isDateFormat(f) || f === '@') return;
    const n = f.split(';').map(s => { const m = /\.([0#]+)/.exec(s), k = clamp((m ? m[1].length : 0) + d, 0, 15), t = k ? '.' + '0'.repeat(k) : ''; return m ? s.replace(/\.[0#]+/, t) : s.replace(/(.*)([0#])/, (_, a, b) => a + b + t); }).join(';'); style({ nf: n });
  }
  const NF = [['일반', null], ['숫자', '#,##0'], ['숫자 (소수점 둘째 자리)', '#,##0.00'], ['통화 (₩)', '"₩"#,##0'], ['통화 ($)', '"$"#,##0.00'], ['회계', '#,##0;[Red]-#,##0'], ['백분율', '0%'], ['백분율 (소수점)', '0.00%'], ['날짜 (2026-12-24)', 'yyyy-mm-dd'], ['날짜 (2026년 12월 24일)', 'yyyy"년" m"월" d"일"'], ['날짜와 요일', 'yyyy-mm-dd (aaa)'], ['시간', 'h:mm'], ['날짜와 시간', 'yyyy-mm-dd h:mm'], ['지수', '0.00E+00'], ['텍스트', '@']];
  let toggleFilter; const B = {}, tb = $('tools');
  const btn = (id, ic, label, f, key) => { const b = B[id] = h('button', { class: 'ib', type: 'button', title: label + (key ? ` (${key})` : ''), 'aria-label': label, onclick: () => { if (edit && !commit()) return; f(b); refocus(); } }, typeof ic === 'string' ? icon(ic) : ic); return b; }, sep = () => h('span', { class: 'sep' }), t = s => h('span', {}, s);
  const colorIcon = (letter, id) => { const s = icon('plus'); s.innerHTML = letter + `<rect class="swatch" id="${id}" x="3" y="16" width="14" height="3" rx="1"/>`; return s; };
  const nfSel = h('select', { title: '표시 형식', 'aria-label': '표시 형식', style: 'width:118px', onchange: async () => { const v = nfSel.value; if (v === 'x') { const f = await XL.ask({ title: '사용자 지정 표시 형식', msg: '예: #,##0"원"   0.0%   yyyy-mm-dd', value: cst().nf || '' }); if (f !== null) style({ nf: f || null }); else toolState(); } else style({ nf: NF[v][1] }); refocus(); } }, NF.map((x, i) => h('option', { value: i }, x[0])), h('option', { value: 'x' }, '사용자 지정…'));
  const fsSel = h('select', { title: '글자 크기', 'aria-label': '글자 크기', onchange: () => { style({ fs: +fsSel.value === 11 ? null : +fsSel.value }); refocus(); } }, [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48].map(n => h('option', {}, n)));
  const FONTS = ['기본 글꼴', '맑은 고딕', '바탕', '돋움', '굴림', 'Arial', 'Times New Roman', 'Courier New'], ffSel = h('select', { title: '글꼴', 'aria-label': '글꼴', style: 'width:92px', onchange: () => { style({ ff: ffSel.selectedIndex ? ffSel.value : null }); refocus(); } }, FONTS.map(n => h('option', {}, n)));
  for (const s of [nfSel, fsSel, ffSel]) s.addEventListener('pointerdown', () => { if (edit) commit(); });
  tb.append(
    btn('undo', 'undo', '실행 취소', undo, MOD + 'Z'), btn('redo', 'redo', '다시 실행', redo, MOD + 'Y'), btn('paint', 'paint', '서식 복사', () => { painter = painter ? null : wb.copy(sheet(), sel); toolState(); if (painter) XL.toast('서식을 입힐 범위를 선택하세요.', 2200); }), sep(), ffSel, fsSel,
    btn('b', 'bold', '굵게', () => toggle('b'), MOD + 'B'), btn('i', 'italic', '기울임', () => toggle('i'), MOD + 'I'), btn('u', 'underline', '밑줄', () => toggle('u'), MOD + 'U'), btn('st', 'strike', '취소선', () => toggle('st')),
    btn('fc', colorIcon('<path d="M5.500 13 10 3l4.500 10M7 10h6"/>', 'swf'), '글자 색', b => XL.colorMenu(b, '자동 (검정)', c => { style({ fc: c }); refocus(); })), btn('bg', colorIcon('<path d="m8 3 6.500 6.500-4.500 4.500L4 8zM4.500 8.500h9M16 11c1 1.300 1 2.300 0 2.800-1-.5-1-1.500 0-2.800z"/>', 'swb'), '채우기 색', b => XL.colorMenu(b, '채우기 없음', c => { style({ bg: c }); refocus(); })),
    btn('bd', 'borders', '테두리', b => XL.menu(b, [['모든 테두리', 'all'], ['바깥쪽 테두리', 'outer'], ['굵은 바깥쪽 테두리', 'thick'], ['위쪽 테두리', 'top'], ['아래쪽 테두리', 'bottom'], null, ['테두리 없음', 'none']].map(x => x && [x[0], () => bord(x[1] === 'thick' ? 'outer' : x[1], (x[1] === 'thick' ? 'medium' : 'thin') + ' #000000')]), refocus)), sep(),
    btn('left', 'left', '왼쪽 맞춤', () => style({ al: cst().al === 'left' ? null : 'left' })), btn('center', 'center', '가운데 맞춤', () => style({ al: cst().al === 'center' ? null : 'center' })), btn('right', 'right', '오른쪽 맞춤', () => style({ al: cst().al === 'right' ? null : 'right' })),
    btn('va', 'bottom', '세로 맞춤', b => XL.menu(b, [['위쪽', 'top'], ['가운데', 'middle'], ['아래쪽', null]].map(x => [x[0], () => style({ va: x[1] })]), refocus)), btn('wr', 'wrap', '줄 바꿈', () => toggle('wr')), btn('merge', 'merge', '셀 병합 및 해제', doMerge), sep(),
    nfSel, btn('won', t('₩'), '통화 형식', () => style({ nf: '"₩"#,##0' })), btn('pct', t('%'), '백분율 형식', () => style({ nf: '0%' })), btn('com', t(','), '천 단위 구분', () => style({ nf: '#,##0' })), btn('dm', t('.0-'), '소수 자릿수 줄이기', () => decimals(-1)), btn('dp', t('.00+'), '소수 자릿수 늘리기', () => decimals(1)), sep(),
    btn('sum', 'sum', '함수로 계산', b => XL.menu(b, [['합계', 'SUM'], ['평균', 'AVERAGE'], ['개수', 'COUNT'], ['최댓값', 'MAX'], ['최솟값', 'MIN']].map(x => [x[0], () => autoSum(x[1]), x[1]]), refocus)), btn('rows', 'rows', '행과 열', b => XL.menu(b, rcItems(), refocus)), btn('freeze', 'freeze', '틀 고정', b => { const f = sheet().m.freeze, s = (r, c) => wb.tx(() => { sheet().m.freeze = { r, c }; }); XL.menu(b, [['첫 행 고정', () => s(1, 0)], ['첫 열 고정', () => s(0, 1)], ['선택한 셀의 위쪽과 왼쪽 고정', () => { if (sel.r > 50 || sel.c > 20) return XL.toast('틀 고정은 위쪽 50행, 왼쪽 20열까지 할 수 있습니다.'); s(sel.r, sel.c); }, '', !sel.r && !sel.c], null, ['틀 고정 해제', () => s(0, 0), '', !f.r && !f.c], ['눈금선 표시 전환', () => wb.tx(() => { sheet().m.grid = !sheet().m.grid; })]], refocus); }), sep(),
    btn('asc', 'asc', '오름차순 정렬', () => doSort(false)), btn('desc', 'desc', '내림차순 정렬', () => doSort(true)), btn('filter', 'filter', '필터', toggleFilter = () => run(() => { const s = sheet(); if (s.m.filter) return wb.setFilter(s, null); const q = single() ? wb.region(s, sel.r, sel.c) : wb.clip(s, sel); if (q.r1 === q.r2) throw new UserError('제목 행과 자료가 있는 표 안의 셀을 선택한 뒤 필터를 켜 주세요.'); wb.setFilter(s, q); })), btn('find', 'find', '찾기와 바꾸기', () => openFind(), MOD + 'F'), btn('chart', 'chart', '차트 넣기', b => XL.menu(b, Object.entries(XL.CHART_TYPES).map(([k, n]) => [n + ' 차트', () => addChart(k)]), refocus)));
  $('addsheet').append(icon('plus')); $('addsheet').onclick = () => { if (edit && !commit()) return; wb.addSheet(); show(); refocus(); };
  function toolState() {
    if (!wb) return; const s = cst(), P = (k, v) => B[k].setAttribute('aria-pressed', String(!!v)); for (const k of ['b', 'i', 'u', 'st', 'wr']) P(k, s[k]); for (const k of ['left', 'center', 'right']) P(k, s.al === k); P('merge', sheet().mergeAt(sel.r, sel.c)); P('filter', sheet().m.filter); P('paint', painter); P('freeze', sheet().m.freeze.r || sheet().m.freeze.c);
    B.undo.disabled = !wb.undoStack.length; B.redo.disabled = !wb.redoStack.length; $('swf').setAttribute('fill', s.fc || '#1c2a44'); $('swb').setAttribute('fill', s.bg || '#ffffff'); $('swb').setAttribute('style', s.bg ? '' : 'stroke:#a9b6ca;stroke-width:1');
    const i = NF.findIndex(x => (x[1] || 'General') === (s.nf || 'General')); nfSel.value = i < 0 ? 'x' : i; const fs = s.fs || 11; if (![...fsSel.options].some(o => +o.value === fs)) fsSel.append(h('option', {}, fs)); fsSel.value = fs; const ff = s.ff || FONTS[0]; if (![...ffSel.options].some(o => o.value === ff)) ffSel.append(h('option', {}, ff)); ffSel.value = ff;
  }
  async function doMerge() {
    const s = sheet(), g = s.mergeAt(sel.r, sel.c); if (g && XL.inside(sel, g)) return wb.unmerge(s, sel); if (single()) return XL.toast('병합할 셀을 두 개 이상 선택해 주세요.'); if (fullC(sel) || fullR(sel)) return XL.toast('행이나 열 전체는 병합할 수 없습니다.');
    let n = 0; wb.eachCell(s, sel, (x, r, c) => { if (s.hasContent(r, c)) n++; }); const q = { ...sel }; if (n > 1 && !await XL.ask({ title: '셀 병합', msg: '첫 번째 값만 남고 나머지 값은 지워집니다.', ok: '병합' })) return; run(() => wb.merge(s, q)); select(one(q.r1, q.c1));
  }
  async function doSort(desc) {
    const S = sheet(); let ex = null, col = sel.c;
    if (!single()) { // 표의 일부 열만 골랐으면 옆 열도 함께 옮길지 묻는다
      const z = wb.clip(S, sel); let r = z.r1; while (r < z.r2 && !S.hasContent(r, sel.c)) r++; const g = wb.region(S, r, sel.c);
      if (g.c1 < z.c1 || g.c2 > z.c2) { const a = await XL.ask({ title: '옆 열도 함께 정렬할까요?', msg: '선택한 열만 정렬하면 같은 행에 있던 자료와 짝이 어긋납니다.', ok: '함께 정렬', alt: '선택한 열만 정렬' }); if (!a) return; ex = a === true ? { ...g, r1: Math.max(g.r1, z.r1), r2: Math.min(g.r2, z.r2) } : z; }
    }
    run(() => { const s = S; let q = ex || (single() ? wb.region(s, sel.r, sel.c) : wb.clip(s, sel)); const F = s.m.filter; if (F && single() && XL.inside(sel, F)) q = { r1: F.r1, c1: F.c1, r2: Math.max(F.r2, q.r2), c2: F.c2 }; const head = (F && q.r1 === F.r1) || wb.hasHeader(s, q); if (head) q = { ...q, r1: q.r1 + 1 }; if (q.r1 >= q.r2) throw new UserError('정렬할 자료가 두 행 이상 필요합니다.'); wb.sort(s, q, col, desc); XL.toast(`${XL.colName(col)}열 기준으로 정렬했습니다${head ? '(제목 행 제외)' : ''}.`, 2200); });
  }
  function autoSum(fn) {
    const s = sheet(), num = (r, c) => typeof s.val(r, c) === 'number';
    if (!single() && !fullC(sel) && !fullR(sel)) return run(() => wb.tx(() => { const q = { ...sel }, horiz = q.r1 === q.r2, A = (r, c) => XL.colName(c) + (r + 1); // 비어 있는 첫 칸에 넣어 기존 값을 덮어쓰지 않는다
      if (horiz) { const last = s.hasContent(q.r1, q.c2) ? q.c2 : q.c2 - 1; let t = last + 1; while (s.hasContent(q.r1, t)) t++; wb.input(s, q.r1, t, `=${fn}(${A(q.r1, q.c1)}:${A(q.r1, last)})`); }
      else { const any = r => { for (let c = q.c1; c <= q.c2; c++) if (s.hasContent(r, c)) return true; return false; }, last = any(q.r2) ? q.r2 : q.r2 - 1; let t = last + 1; while (any(t)) t++; for (let c = q.c1; c <= q.c2; c++) wb.input(s, t, c, `=${fn}(${A(q.r1, c)}:${A(last, c)})`); } }));
    let q = null, r = sel.r - 1, c = sel.c - 1; if (r >= 0 && num(r, sel.c)) { while (r > 0 && num(r - 1, sel.c)) r--; q = { r1: r, c1: sel.c, r2: sel.r - 1, c2: sel.c }; } else if (c >= 0 && num(sel.r, c)) { while (c > 0 && num(sel.r, c - 1)) c--; q = { r1: sel.r, c1: c, r2: sel.r, c2: sel.c - 1 }; }
    setTimeout(() => { begin('enter', `=${fn}(`); ed.setSelectionRange(ed.value.length, ed.value.length); if (q) pointAt({ r: q.r1, c: q.c1, ...q }); });
  }
  const whole = () => { const r = { at: sel.r1, n: sel.r2 - sel.r1 + 1 }, c = { at: sel.c1, n: sel.c2 - sel.c1 + 1 }; return { r, c, okR: !fullC(sel), okC: !fullR(sel) }; };
  function hide(ax, on) { wb.tx(() => { wb.j.full = true; const m = sheet().m, a = ax === 'r' ? 'hr' : 'hc', lo = Math.max(0, ax === 'r' ? sel.r1 - (on ? 0 : 1) : sel.c1 - (on ? 0 : 1)), hi = Math.min(ax === 'r' ? sel.r2 + (on ? 0 : 1) : sel.c2 + (on ? 0 : 1), lo + 100000); if (on) for (let i = lo; i <= hi; i++) m[a][i] = 1; else for (const i in m[a]) if (+i >= lo && +i <= hi) delete m[a][i]; }); }
  const rcItems = () => { const w = whole(), s = sheet(), R = w.r.n > 1 ? ` ${w.r.n}개` : '', C = w.c.n > 1 ? ` ${w.c.n}개` : ''; return [[`위에 행${R} 삽입`, () => run(() => wb.insert(s, 'r', w.r.at, w.r.n)), '', !w.okR], [`아래에 행${R} 삽입`, () => run(() => wb.insert(s, 'r', w.r.at + w.r.n, w.r.n)), '', !w.okR], [`왼쪽에 열${C} 삽입`, () => run(() => wb.insert(s, 'c', w.c.at, w.c.n)), '', !w.okC], [`오른쪽에 열${C} 삽입`, () => run(() => wb.insert(s, 'c', w.c.at + w.c.n, w.c.n)), '', !w.okC], null, [`행${R} 삭제`, () => { run(() => wb.remove(s, 'r', w.r.at, w.r.n)); select(one(sel.r1, sel.c)); }, '', !w.okR], [`열${C} 삭제`, () => { run(() => wb.remove(s, 'c', w.c.at, w.c.n)); select(one(sel.r, sel.c1)); }, '', !w.okC], null, ['행 숨기기', () => hide('r', true), '', !w.okR], ['열 숨기기', () => hide('c', true), '', !w.okC], ['숨긴 행과 열 다시 표시', () => wb.tx(() => { hide('r', false); hide('c', false); })]]; };
  const cellMenu = (x, y) => { const rc = rcItems(), base = [['잘라내기', () => menuCopy(true), MOD + 'X'], ['복사', () => menuCopy(false), MOD + 'C'], ['붙여넣기', () => menuPaste('all'), MOD + 'V'], ['값만 붙여넣기', () => menuPaste('values'), MOD + '⇧V'], ['서식만 붙여넣기', () => clip ? pasteClip('formats') : XL.toast('먼저 이 문서에서 셀을 복사해 주세요.')], null]; const mid = fullC(sel) ? [rc[2], rc[3], rc[6], rc[9], rc[10]] : fullR(sel) ? [rc[0], rc[1], rc[5], rc[8], rc[10]] : [rc[0], rc[2], rc[5], rc[6]]; XL.menu({ x, y }, [...base, ...mid, null, ['내용 지우기', () => wb.clearContents(sheet(), sel), 'Delete'], ['서식 지우기', () => style(() => ({ b: null, i: null, u: null, st: null, fs: null, ff: null, fc: null, bg: null, al: null, va: null, wr: null, nf: null, bt: null, bb: null, bl: null, br: null }))]], refocus); };

  // ---- 엑셀 단축키 동작 ----
  const cellAt = () => { const b = grid.rect(grid.cellBox(sel.r, sel.c)), v = view.getBoundingClientRect(); return { x: v.left + b.x, y: v.top + b.y + b.h }; };
  const insertText = t => { if (edit) { const x = cur(); x.setRangeText(t, x.selectionStart, x.selectionEnd, 'end'); onEdit(); } else act(() => wb.input(sheet(), sel.r, sel.c, t)); };
  function rowCol(ins) {
    const go = ax => act(() => { const a = ax === 'r' ? sel.r1 : sel.c1, n = ax === 'r' ? sel.r2 - a + 1 : sel.c2 - a + 1; wb[ins ? 'insert' : 'remove'](sheet(), ax, a, n); }), w = ins ? '삽입' : '삭제';
    if (fullC(sel) && fullR(sel)) return XL.toast(`시트 전체에는 행이나 열을 ${w}할 수 없습니다.`); if (fullR(sel)) return go('r'); if (fullC(sel)) return go('c'); grid.reveal(sel.r, sel.c); XL.menu(cellAt(), [['행 전체 ' + w, () => go('r')], ['열 전체 ' + w, () => go('c')]], refocus);
  }
  function pick() { // Alt+↓
    const s = sheet(), F = s.m.filter; if (F && sel.r === F.r1 && sel.c >= F.c1 && sel.c <= F.c2) return filterPop(sel.c);
    const g = wb.region(s, sel.r, sel.c), set = new Set(); for (let r = g.r1; r <= g.r2 && set.size < 200; r++) { const v = s.val(r, sel.c); if (typeof v === 'string' && v && r !== sel.r && !(r === g.r1 && wb.hasHeader(s, g))) set.add(v); }
    if (!set.size) return XL.toast('이 열에서 고를 글자가 없습니다.'); XL.menu(cellAt(), [...set].sort(XL.compare).map(v => [v, () => run(() => wb.tx(() => { const x = s.get(sel.r, sel.c); wb.put(s, sel.r, sel.c, { v, s: x && x.s }); }))]), refocus);
  }
  function trace(back) {
    const s = sheet(), n = s.nodes.get(XL.key(sel.r, sel.c)); let t = null;
    if (back) { const d = n && n.deps[0]; if (d) t = { s: d.t, q: { r1: d.d.r1, c1: d.d.c1, r2: d.d.r2, c2: d.d.c2 } }; }
    else { const m = [...(s.dep1.get(XL.key(sel.r, sel.c)) || []), ...[...(s.depC.get(sel.c) || [])].filter(i => sel.r >= i.d.r1 && sel.r <= i.d.r2).map(i => i.n)][0]; if (m) t = { s: m.s, q: one(m.r, m.c) }; }
    if (!t) return XL.toast(back ? '이 셀에는 다른 셀을 참조하는 수식이 없습니다.' : '이 셀을 참조하는 수식이 없습니다.'); go(wb.sheets.indexOf(t.s)); select({ r: t.q.r1, c: t.q.c1, ...t.q });
  }
  function formatDialog() {
    const y = cst(), opt = (list, v) => { const e = h('select', {}, list.map(([n, x]) => h('option', { value: x ?? '' }, n))); if (![...e.options].some(o => o.value === (v ?? ''))) e.append(h('option', { value: v }, String(v))); e.value = v ?? ''; return e; };
    const f = { nf: h('input', { value: y.nf || 'General', 'aria-label': '표시 형식 코드' }), al: opt([['자동', ''], ['왼쪽', 'left'], ['가운데', 'center'], ['오른쪽', 'right']], y.al), va: opt([['아래쪽', ''], ['가운데', 'middle'], ['위쪽', 'top']], y.va), fs: h('input', { type: 'number', min: 1, max: 200, value: y.fs || 11 }), fc: h('input', { type: 'color', value: y.fc || '#000000' }), bg: h('input', { type: 'color', value: y.bg || '#ffffff' }) }, ck = {}; for (const [k, n] of [['b', '굵게'], ['i', '기울임'], ['u', '밑줄'], ['st', '취소선'], ['wr', '줄 바꿈']]) { const c = h('input', { type: 'checkbox' }); c.checked = !!y[k]; ck[k] = [c, n]; }
    const pre = opt(NF.map(x => [x[0], x[1] || 'General']), y.nf || 'General'), v = sheet().val(sel.r, sel.c), ex = h('output'), show = () => { ex.textContent = XL.formatValue(v ?? 1234.5, f.nf.value).text; }; pre.onchange = () => { f.nf.value = pre.value; show(); }; f.nf.oninput = show; show(); let bd = ''; const bs = opt([['바꾸지 않음', ''], ['모든 테두리', 'all'], ['바깥쪽', 'outer'], ['없음', 'none']], ''); bs.onchange = () => { bd = bs.value; };
    const row = (n, ...e) => h('label', { class: 'fr' }, h('span', {}, n), ...e), was = Object.fromEntries(Object.entries(f).map(([k, e]) => [k, e.value]));
    const d = h('dialog', { 'aria-label': '셀 서식' }, h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); const p = {}; for (const k in f) if (f[k].value !== was[k]) p[k] = k === 'fs' ? (+f.fs.value === 11 ? null : clamp(+f.fs.value || 11, 1, 200)) : k === 'nf' ? (/^(general|일반)?$/i.test(f.nf.value.trim()) ? null : f.nf.value) : f[k].value || null; for (const k in ck) if (ck[k][0].checked !== !!y[k]) p[k] = ck[k][0].checked || null; d.close(); act(() => wb.tx(() => { if (Object.keys(p).length) wb.setStyle(sheet(), sel, p); if (bd) wb.borders(sheet(), sel, bd); })); } }, h('h2', {}, '셀 서식'), row('표시 형식', pre), row('형식 코드', f.nf), row('미리 보기', ex), row('가로 맞춤', f.al), row('세로 맞춤', f.va), row('글자 크기', f.fs), row('글자 색', f.fc), row('채우기 색', f.bg), row('테두리', bs), h('div', { class: 'cks' }, Object.values(ck).map(([c, n]) => h('label', {}, c, ' ' + n))), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '취소'), h('button', { class: 'btn main' }, '적용'))));
    d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('close', () => { d.remove(); refocus(); }); document.body.append(d); d.showModal(); pre.focus();
  }
  const ALL = { r1: 0, c1: 0, r2: MAX_R - 1, c2: MAX_C - 1 };
  const keyApi = {
    style: p => style(p), toggle, borders: k => bord(k), hide: (ax, on) => act(() => hide(ax, on)), rowCol, pick, trace, formatDialog, commitFill, openFind: () => openFind(),
    find: d => { if (fq.value) findNext(d); else openFind(); }, extendMode: () => setExt(!extMode), addSheet: () => { wb.addSheet(); show(); refocus(); }, save: () => saveXlsx(), open: () => openFile(), filter: () => toggleFilter(), autoSum: () => autoSum('SUM'),
    page: d => { const n = Math.max(1, Math.floor((grid.W - grid.hw) / XL.COL_W) - 1); select(one(sel.r, clamp(sel.c + d * n, 0, MAX_C - 1))); }, sheet: d => { const i = wb.active + d; if (wb.sheets[i]) { go(i); refocus(); } }, goTo: () => nb.focus(), reveal: () => grid.reveal(sel.r, sel.c),
    corner: () => { const q = { ...sel }, C = [[q.r1, q.c1], [q.r1, q.c2], [q.r2, q.c2], [q.r2, q.c1]], [r, c] = C[(C.findIndex(x => x[0] === q.r && x[1] === q.c) + 1) % 4]; select({ r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2, r, c }); },
    whole: k => { const { r, c } = sel, q = k === 'all' ? ALL : k === 'region' ? wb.region(sheet(), r, c) : k === 'c' ? { ...ALL, c1: sel.c1, c2: sel.c2 } : { ...ALL, r1: sel.r1, r2: sel.r2 }; select({ r, c, ...q }, { reveal: false }); }, collapse: () => select(one(sel.r, sel.c)),
    delToEnd: () => { const x = cur(), p = x.selectionStart, n = x.value.indexOf('\n', x.selectionEnd); x.setRangeText('', p, n < 0 ? x.value.length : n, 'end'); onEdit(); },
    repeat: () => { if (lastAct) run(lastAct); else XL.toast('되풀이할 작업이 없습니다.', 1500); },
    pasteSpecial: () => { grid.reveal(sel.r, sel.c); XL.menu(cellAt(), [['모두', () => menuPaste('all')], ['값만', () => menuPaste('values')], ['서식만', () => clip ? pasteClip('formats') : XL.toast('먼저 이 문서에서 셀을 복사해 주세요.')]], refocus); },
    stamp: time => { const p = XL.serialToParts(XL.nowSerial()), z = n => String(n).padStart(2, '0'); insertText(time ? `${p.hh}:${z(p.mi)}` : `${p.y}-${z(p.m)}-${z(p.d)}`); },
    above: val => { const { s, r, c } = edit || { s: sheet(), r: sel.r, c: sel.c }; if (!r) return XL.toast('위에 셀이 없습니다.', 1500); const x = s.get(r - 1, c); if (!x) return; if (edit) return insertText(val && x.f !== undefined ? XL.editText(x.v, x.s && x.s.nf) : s.editText(r - 1, c)); run(() => wb.tx(() => { const o = s.get(r, c), st = o && o.s; wb.put(s, r, c, val || x.f === undefined ? { v: x.v, s: st || x.s } : { f: x.f, v: 0, s: st || x.s }); })); }, // 엑셀처럼 참조를 옮기지 않는다
    insertFunction: () => { const at = cellAt(); XL.menu(at, Object.keys(XL.HELP).map(n => [n, () => setTimeout(() => { begin('enter', `=${n}(`); ed.setSelectionRange(ed.value.length, ed.value.length); suggest(); }), XL.HELP[n][1]])); },
    showFormulas: () => { grid.showF = !grid.showF; grid.draw(); XL.toast(grid.showF ? '값 대신 수식을 표시합니다.' : '다시 값을 표시합니다.', 1800); }, recalc: () => { wb.rebuild(); refresh(); }, chart: () => addChart('column'),
    toggleTools: () => { $('tools').hidden = !$('tools').hidden; }, tallBar: () => { $('bar').classList.toggle('tall'); },
  };
  const keys = XL.installKeys(keyApi);
  addEventListener('beforeprint', () => { $('print')?.remove(); document.body.append(XL.buildPrint(sheet(), [...layer.querySelectorAll('svg[role=img]')])); }); addEventListener('afterprint', () => $('print')?.remove());

  // ---- 필터 창 ----
  function filterPop(c) {
    const s = sheet(), F = s.m.filter, b = grid.rect({ r1: F.r1, r2: F.r1, c1: c, c2: c }), v = view.getBoundingClientRect(), ex = new Set(F.ex[c] || []), vals = new Map(), others = Object.entries(F.ex).filter(([k]) => +k !== c).map(([k, a]) => [+k, new Set(a)]);
    for (let r = F.r1 + 1; r <= F.r2; r++) { const x = s.text(r, c); if (others.some(([k, a]) => a.has(s.text(r, k)))) continue; if (!vals.has(x)) vals.set(x, s.val(r, c)); }
    const all = [...vals].sort((a, z) => a[1] == null ? 1 : z[1] == null ? -1 : a[1] instanceof XL.Err || z[1] instanceof XL.Err ? 0 : XL.compare(a[1], z[1])).map(x => x[0]), list = h('div', { class: 'list' }), q = h('input', { type: 'search', placeholder: '값 검색', 'aria-label': '값 검색' }), hits = () => all.filter(x => x.toLowerCase().includes(q.value.toLowerCase()));
    const paint = () => { const m = hits(), allBox = h('input', { type: 'checkbox' }); allBox.checked = m.every(x => !ex.has(x)); allBox.onchange = () => { m.forEach(x => allBox.checked ? ex.delete(x) : ex.add(x)); paint(); }; list.replaceChildren(h('label', {}, allBox, q.value ? '검색 결과 모두' : '모두 선택'), ...m.slice(0, 500).map(x => { const i = h('input', { type: 'checkbox' }); i.checked = !ex.has(x); i.onchange = () => { if (i.checked) ex.delete(x); else ex.add(x); allBox.checked = m.every(y => !ex.has(y)); }; return h('label', {}, i, x === '' ? '(빈 칸)' : x); }), ...(m.length > 500 ? [h('div', { class: 'note' }, `외 ${m.length - 500}개는 검색해서 찾으세요.`)] : [])); };
    q.oninput = paint; paint(); const apply = () => { if (q.value) { const m = new Set(hits()); for (const x of all) if (!m.has(x)) ex.add(x); } if (all.length && all.every(x => ex.has(x))) return XL.toast('값을 하나 이상 선택해 주세요.'); XL.closePop(); wb.filterColumn(s, c, [...ex]); };
    const sort = d => () => { XL.closePop(); run(() => { select(one(F.r1 + 1, c), { reveal: false }); doSort(d); }); };
    const el = h('div', { class: 'filter', onkeydown: e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) apply(); if (e.key === 'Escape') XL.closePop(); } }, h('button', { class: 'mi', onclick: sort(false) }, '오름차순 정렬'), h('button', { class: 'mi', onclick: sort(true) }, '내림차순 정렬'), h('hr'), q, list, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { XL.closePop(); wb.filterColumn(s, c, null); } }, '이 열 필터 해제'), h('button', { class: 'btn main', onclick: apply }, '적용'))); XL.popup({ x: v.left + b.x + b.w - 20, y: v.top + b.y + b.h }, el, refocus); q.focus();
  }

  // ---- 마우스 ----
  const pos = e => { const b = view.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  scroll.addEventListener('pointerdown', e => {
    const [x, y] = pos(e); if (x > scroll.clientWidth || y > scroll.clientHeight) return; if (e.pointerType === 'touch') return; down(e, x, y);
  });
  function down(e, x, y) {
    const t = grid.hit(x, y); if (e.button === 2) { e.preventDefault(); return; } if (e.button) return; e.preventDefault(); nb.blur();
    if (edit && pointPos() && t.area !== 'corner') { const q = t.area === 'col' ? { r: 0, c: t.c, r1: 0, r2: MAX_R - 1, c1: t.c, c2: t.c } : t.area === 'row' ? { r: t.r, c: 0, r1: t.r, r2: t.r, c1: 0, c2: MAX_C - 1 } : one(t.r, t.c); pointAt(q); drag = { k: 'point', a: t, q }; return cap(e); }
    if (edit) { if (edit.s !== sheet()) { if (!commit()) return; return; } if (!commit()) return; } refocus();
    if (t.size >= 0 && t.area !== 'cell') { const ax = t.area === 'col' ? 'c' : 'r'; drag = { k: 'size', ax, i: t.size, from: ax === 'c' ? x : y, was: grid.ax[ax].size(t.size), sel: { ...sel } }; return cap(e); }
    if (t.area === 'corner') return select({ r: 0, c: 0, r1: 0, c1: 0, r2: MAX_R - 1, c2: MAX_C - 1 }, { reveal: false });
    if (t.area === 'col') { const a = e.shiftKey ? sel.c : t.c; select({ r: 0, c: a, r1: 0, r2: MAX_R - 1, c1: Math.min(a, t.c), c2: Math.max(a, t.c) }, { reveal: false }); drag = { k: 'col', a }; return cap(e); }
    if (t.area === 'row') { const a = e.shiftKey ? sel.r : t.r; select({ r: a, c: 0, c1: 0, c2: MAX_C - 1, r1: Math.min(a, t.r), r2: Math.max(a, t.r) }, { reveal: false }); drag = { k: 'row', a }; return cap(e); }
    if (t.filter) return filterPop(t.c); if (t.handle) { drag = { k: 'fill', src: wb.clip(sheet(), sel) }; return cap(e); }
    if (e.shiftKey) extend(t.r, t.c, { reveal: false }); else select(one(t.r, t.c), { reveal: false }); drag = { k: 'sel' }; cap(e);
  }
  const cap = e => { drag.id = e.pointerId; scroll.setPointerCapture(e.pointerId); drag.x = e.clientX; drag.y = e.clientY; drag.t = setInterval(auto, 50); };
  function auto() { // 가장자리로 끌면 스크롤
    if (!drag || drag.k === 'size') return; const b = view.getBoundingClientRect(), f = (p, lo, hi) => p < lo ? Math.max(-60, (p - lo)) : p > hi ? Math.min(60, p - hi) : 0, dx = drag.k === 'row' ? 0 : f(drag.x, b.left + grid.hw, b.left + scroll.clientWidth), dy = drag.k === 'col' ? 0 : f(drag.y, b.top + XL.HDR_H, b.top + scroll.clientHeight); if (dx || dy) { scroll.scrollLeft += dx; scroll.scrollTop += dy / grid.k; grid.sx = scroll.scrollLeft; grid.sy = scroll.scrollTop * grid.k; dragTo(drag.x - b.left, drag.y - b.top); }
  }
  scroll.addEventListener('pointermove', e => {
    const [x, y] = pos(e); if (drag) { drag.x = e.clientX; drag.y = e.clientY; return dragTo(x, y); } if (e.pointerType === 'touch') return;
    const t = grid.hit(x, y); scroll.style.cursor = t.size >= 0 && t.area !== 'cell' ? (t.area === 'col' ? 'col-resize' : 'row-resize') : t.filter ? 'pointer' : t.handle ? 'crosshair' : t.area !== 'cell' ? 'default' : painter ? 'copy' : 'cell';
  });
  function dragTo(x, y) {
    if (drag.k === 'size') { const n = clamp(Math.round(drag.was + (drag.ax === 'c' ? x : y) - drag.from), 8, 1200); drag.now = n; const m = sheet().m, o = drag.ax === 'c' ? m.cols : m.rows, was = o[drag.i]; o[drag.i] = n; grid.refresh(); drawCharts(); if (was === undefined) delete o[drag.i]; else o[drag.i] = was; return; }
    x = clamp(x, grid.hw + 1, scroll.clientWidth - 1); y = clamp(y, XL.HDR_H + 1, scroll.clientHeight - 1); const r = grid.rowAt(y), c = grid.colAt(x);
    if (drag.k === 'sel') { if (r !== sel.er || c !== sel.ec) extend(r, c, { reveal: false }); }
    else if (drag.k === 'col') select({ r: 0, c: drag.a, r1: 0, r2: MAX_R - 1, c1: Math.min(drag.a, c), c2: Math.max(drag.a, c) }, { reveal: false }); else if (drag.k === 'row') select({ r: drag.a, c: 0, c1: 0, c2: MAX_C - 1, r1: Math.min(drag.a, r), r2: Math.max(drag.a, r) }, { reveal: false });
    else if (drag.k === 'point') { const a = drag.a, q = a.area === 'col' ? { ...drag.q, c1: Math.min(a.c, c), c2: Math.max(a.c, c) } : a.area === 'row' ? { ...drag.q, r1: Math.min(a.r, r), r2: Math.max(a.r, r) } : { r: a.r, c: a.c, r1: Math.min(a.r, r), c1: Math.min(a.c, c), r2: Math.max(a.r, r), c2: Math.max(a.c, c) }; if (a.area !== 'cell' || r !== a.r || c !== a.c || drag.moved) { drag.moved = true; pointAt(q); } }
    else if (drag.k === 'fill') { const s = drag.src, dr = r > s.r2 ? r - s.r2 : r < s.r1 ? r - s.r1 : 0, dc = c > s.c2 ? c - s.c2 : c < s.c1 ? c - s.c1 : 0; let q = { ...s }; if (Math.abs(dr) >= Math.abs(dc)) { if (dr > 0) q.r2 = r; else if (dr) q.r1 = r; } else if (dc > 0) q.c2 = c; else q.c1 = c; drag.to = q; grid.fillTo = q; grid.draw(); }
  }
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; clearInterval(d.t); grid.fillTo = null; if (e.type === 'pointercancel') { refresh(); return; }
    if (d.k === 'size' && d.now !== undefined) wb.tx(() => { const s = sheet(), c = d.ax === 'c', full = c ? fullC(d.sel) : fullR(d.sel), a = c ? d.sel.c1 : d.sel.r1, b = c ? d.sel.c2 : d.sel.r2, L = full && d.i >= a && d.i <= b ? [a, Math.min(b, a + 5000)] : [d.i, d.i]; for (let i = L[0]; i <= L[1]; i++) setSize(s, d.ax, i, d.now); });
    else if (d.k === 'fill' && d.to) { run(() => wb.fill(sheet(), d.src, d.to)); select({ r: sel.r, c: sel.c, ...d.to }, { reveal: false }); }
    else if (['sel', 'col', 'row'].includes(d.k) && painter) { const p = painter; painter = null; run(() => wb.paste(sheet(), wb.clip(sheet(), sel).r2 < sel.r2 && (fullC(sel) || fullR(sel)) ? wb.clip(sheet(), sel) : sel, p, 'formats')); toolState(); }
    grid.draw();
  };
  scroll.addEventListener('pointerup', up); scroll.addEventListener('pointercancel', up);
  function setSize(s, ax, i, n) { if (ax === 'c') { s.m.cols[i] = n; for (let r = 0; r <= s.maxR && s.maxR < 20000; r++) { const x = s.get(r, i); if (x && x.s && x.s.wr) wb.autoRow(s, r); } } else { s.m.rows[i] = n; s.m.man[i] = 1; } }
  scroll.addEventListener('click', e => { if (e.pointerType !== 'touch') return; const [x, y] = pos(e); const t = grid.hit(x, y); if (t.size >= 0 && t.area !== 'cell') t.size = -1; down({ button: 0, preventDefault() { }, pointerId: -1, shiftKey: false }, x, y); });
  scroll.setPointerCapture = (o => id => { if (id >= 0) o.call(scroll, id); else setTimeout(() => { if (drag) { clearInterval(drag.t); drag = null; } }); })(scroll.setPointerCapture);
  scroll.addEventListener('dblclick', e => {
    const [x, y] = pos(e); if (x > scroll.clientWidth || y > scroll.clientHeight) return; const t = grid.hit(x, y), s = sheet(); if (edit) return;
    if (t.area === 'col' && t.size >= 0) return wb.tx(() => { const L = fullC(sel) && t.size >= sel.c1 && t.size <= sel.c2 ? [sel.c1, Math.min(sel.c2, s.maxC)] : [t.size, t.size]; for (let i = L[0]; i <= L[1]; i++) { delete s.m.hc[i]; setSize(s, 'c', i, grid.autoWidth(s, i)); } }); if (t.area === 'row' && t.size >= 0) return wb.tx(() => { delete s.m.man[t.size]; delete s.m.hr[t.size]; wb.autoRow(s, t.size); });
    if (t.area === 'cell' && t.handle) { const q = wb.clip(s, sel), a = q.c1 > 0 && s.hasContent(q.r2 + 1, q.c1 - 1) ? q.c1 - 1 : s.hasContent(q.r2 + 1, q.c2 + 1) ? q.c2 + 1 : -1; if (a < 0) return; let r = q.r2 + 1; while (s.hasContent(r + 1, a)) r++; run(() => wb.fill(s, q, { ...q, r2: r })); return select({ r: q.r1, c: q.c1, ...q, r2: r }, { reveal: false }); }
    if (t.area === 'cell' && !t.filter) begin('edit');
  });
  scroll.addEventListener('contextmenu', e => { e.preventDefault(); const [x, y] = pos(e); if (edit && !commit()) return; const t = grid.hit(x, y); if (t.area === 'col' && !(fullC(sel) && t.c >= sel.c1 && t.c <= sel.c2)) select({ r: 0, c: t.c, r1: 0, r2: MAX_R - 1, c1: t.c, c2: t.c }, { reveal: false }); else if (t.area === 'row' && !(fullR(sel) && t.r >= sel.r1 && t.r <= sel.r2)) select({ r: t.r, c: 0, c1: 0, c2: MAX_C - 1, r1: t.r, r2: t.r }, { reveal: false }); else if (t.area === 'cell' && (t.r < sel.r1 || t.r > sel.r2 || t.c < sel.c1 || t.c > sel.c2)) select(one(t.r, t.c), { reveal: false }); cellMenu(e.clientX, e.clientY); });
  grid.onmove = () => { place(); moveCharts(); };

  // ---- 이름 상자 ----
  nb.addEventListener('focus', () => { if (edit && !commit()) return; nb.select(); });
  nb.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { status(); refocus(); } if (e.key !== 'Enter' || e.isComposing) return; const T = XL.tokenize('=' + nb.value.trim()), k = T.length === 1 && T[0].t === 'ref' ? T[0] : null; if (!k) return XL.toast('A1, B2:D5, 시트2!A1처럼 주소를 입력해 주세요.'); if (k.sheet != null) { const s = wb.sheetByName(k.sheet); if (!s) return XL.toast('그 이름의 시트가 없습니다.'); go(wb.sheets.indexOf(s)); } const b = k.b || k.a, q = { r1: Math.min(k.a.r, b.r), c1: Math.min(k.a.c, b.c), r2: Math.max(k.a.r, b.r), c2: Math.max(k.a.c, b.c) }; refocus(); select(k.b ? { r: q.r1, c: q.c1, ...q } : one(k.a.r, k.a.c)); });

  // ---- 찾기·바꾸기 ----
  const fp = $('find'), fq = h('input', { placeholder: '찾을 내용', 'aria-label': '찾을 내용' }), fr = h('input', { placeholder: '바꿀 내용', 'aria-label': '바꿀 내용' }), fc = h('input', { type: 'checkbox' }), fi = h('span', { class: 'note' });
  const closeFind = () => { fp.hidden = true; refocus(); };
  fp.append(h('div', { class: 'r' }, fq, h('button', { class: 'btn', onclick: () => findNext(-1) }, '이전'), h('button', { class: 'btn', onclick: () => findNext(1) }, '다음'), h('button', { class: 'ib', 'aria-label': '닫기', onclick: closeFind }, icon('x'))), h('div', { class: 'r' }, fr, h('button', { class: 'btn', onclick: () => replace(false) }, '바꾸기'), h('button', { class: 'btn', onclick: () => replace(true) }, '모두 바꾸기')), h('div', { class: 'r' }, h('label', {}, fc, ' 대소문자 구분'), fi));
  fp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') closeFind(); if (e.key === 'Enter' && !e.isComposing && e.target === fq) { e.preventDefault(); findNext(e.shiftKey ? -1 : 1); } }); fq.oninput = () => { const n = matches().length; fi.textContent = fq.value ? (n ? `${n}개 찾음` : '찾는 내용이 없습니다') : ''; };
  function openFind(rep) { if (edit && !commit()) return; fp.hidden = false; const f = rep && fq.value ? fr : fq; setTimeout(() => { f.focus(); f.select(); }); fq.oninput(); }
  const low = s => fc.checked ? s : s.toLowerCase();
  function matches() { const s = sheet(), w = low(fq.value), o = []; if (!w) return o; for (const [k, x] of s.cells) { if (x.v == null && x.f === undefined) continue; const r = XL.KR(k), c = XL.KC(k); if (low(s.text(r, c)).includes(w) || low(s.editText(r, c)).includes(w)) o.push(k); } return o.sort((a, b) => a - b); }
  function findNext(d) { const m = matches(); if (!m.length) { fi.textContent = '찾는 내용이 없습니다'; return; } const k = XL.key(sel.r, sel.c), i = d > 0 ? m.findIndex(x => x > k) : m.findLastIndex(x => x < k), j = i < 0 ? (d > 0 ? 0 : m.length - 1) : i; select(one(XL.KR(m[j]), XL.KC(m[j]))); fi.textContent = `${m.length}개 중 ${j + 1}번째`; }
  function replace(all) {
    const w = fq.value; if (!w) return; const s = sheet(), re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), fc.checked ? 'g' : 'gi'), can = k => { re.lastIndex = 0; return re.test(s.editText(XL.KR(k), XL.KC(k))); }, L = matches().filter(can), list = all ? L : L.filter(k => k === XL.key(sel.r, sel.c)); if (!all && !list.length) return findNext(1);
    run(() => { wb.tx(() => { for (const k of list) { const r = XL.KR(k), c = XL.KC(k); wb.input(s, r, c, s.editText(r, c).replace(re, () => fr.value)); } }); if (all) { fi.textContent = `${list.length}개를 바꿨습니다`; } else findNext(1); });
  }

  // ---- 차트 ----
  const layer = $('charts'); let boxes = [];
  function addChart(type) {
    run(() => { const s = sheet(), q = single() ? wb.region(s, sel.r, sel.c) : wb.clip(s, sel), ch = { id: 'c' + Date.now().toString(36), type, sheet: s.id, ref: { r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2 }, title: '', w: 480, h: 300 }; const d = XL.chartData(wb, ch); if (!d.series.some(x => x.vals.some(v => v != null))) throw new UserError('숫자가 들어 있는 표를 선택한 뒤 차트를 넣어 주세요.'); if (d.series.length === 1 && !/^계열 /.test(d.series[0].name)) ch.title = d.series[0].name;
      const g = wb.region(s, q.r1, q.c1), right = grid.ax.c.pos(g.c2 + 1) + 20; // 자료를 가리지 않게 오른쪽, 자리가 없으면 아래쪽
      if (right - grid.sx + ch.w < scroll.clientWidth - grid.hw) { ch.x = right; ch.y = Math.max(grid.sy, grid.ax.r.pos(q.r1)) + 10; } else { ch.x = grid.ax.c.pos(g.c1) + 10; ch.y = grid.ax.r.pos(g.r2 + 1) + 12; }
      wb.tx(() => s.m.charts.push(ch)); selChart = ch.id; markChart(); });
  }
  const upd = (id, p) => wb.tx(() => { const s = sheet(); s.m.charts = s.m.charts.map(c => c.id === id ? { ...c, ...p } : c); }), delChart = id => { wb.tx(() => { const s = sheet(); s.m.charts = s.m.charts.filter(c => c.id !== id); }); selChart = null; refocus(); };
  function tipShow(t, rows, e) { const el = $('tip'); if (t === null) { el.hidden = true; return; } el.replaceChildren(h('strong', {}, t), ...rows.map(([c, n, v]) => h('div', {}, h('em', { style: `background:${c}` }), n, h('b', {}, v)))); el.hidden = false; el.style.left = Math.min(e.clientX + 14, innerWidth - el.offsetWidth - 6) + 'px'; el.style.top = Math.max(6, Math.min(e.clientY + 14, innerHeight - el.offsetHeight - 6)) + 'px'; }
  function drawCharts() {
    $('tip').hidden = true; layer.replaceChildren(); boxes = sheet().m.charts.map(ch => {
      const plot = h('div'), stop = f => e => { e.stopPropagation(); f(e); }, bar = h('div', { class: 'cbar', onpointerdown: e => e.stopPropagation() }, h('button', { class: 'ib', title: '차트 종류', 'aria-label': '차트 종류', onclick: stop(e => XL.menu(e.currentTarget, Object.entries(XL.CHART_TYPES).map(([k, n]) => [n, () => upd(ch.id, { type: k })]), refocus)) }, icon('chart')), h('button', { class: 'ib', title: '제목 바꾸기', 'aria-label': '제목 바꾸기', onclick: stop(async () => { const v = await XL.ask({ title: '차트 제목', value: ch.title }); if (v !== null) upd(ch.id, { title: v.trim() }); }) }, icon('edit')), h('button', { class: 'ib', title: '차트 삭제', 'aria-label': '차트 삭제', onclick: stop(() => delChart(ch.id)) }, icon('trash')));
      const box = h('div', { class: 'chart', style: `width:${ch.w + 2}px;height:${ch.h + 2}px` }, plot, bar, h('div', { class: 'grip' })); layer.append(box); XL.drawChart(plot, ch, XL.chartData(wb, ch), tipShow);
      box.addEventListener('pointerdown', e => {
        if (e.button) return; e.preventDefault(); if (edit && !commit()) return; refocus(); selChart = ch.id; markChart(); const live = boxes.find(b => b.ch.id === ch.id) || { box, ch }, grip = e.target.classList.contains('grip'), x0 = e.clientX, y0 = e.clientY; let n = { ...ch }, moved = false; live.box.setPointerCapture(e.pointerId);
        const mv = ev => { const dx = ev.clientX - x0, dy = ev.clientY - y0; if (!moved && Math.abs(dx) + Math.abs(dy) < 4) return; moved = true; $('tip').hidden = true; n = grip ? { ...ch, w: Math.max(220, ch.w + dx), h: Math.max(160, ch.h + dy) } : { ...ch, x: Math.max(0, ch.x + dx), y: Math.max(0, ch.y + dy) }; live.ch = n; live.box.style.width = n.w + 2 + 'px'; live.box.style.height = n.h + 2 + 'px'; if (grip) XL.drawChart(live.box.firstChild, n, XL.chartData(wb, n), tipShow); moveCharts(); };
        const end = () => { live.box.removeEventListener('pointermove', mv); live.box.removeEventListener('pointerup', end); live.box.removeEventListener('pointercancel', end); if (moved) upd(ch.id, { x: n.x, y: n.y, w: n.w, h: n.h }); }; live.box.addEventListener('pointermove', mv); live.box.addEventListener('pointerup', end); live.box.addEventListener('pointercancel', end);
      });
      return { ch, box };
    }); markChart(); moveCharts();
  }
  function markChart() { for (const b of boxes) b.box.classList.toggle('on', b.ch.id === selChart); grid.noHandle = !!selChart || !!edit; grid.draw(); }
  function moveCharts() { const T = XL.HDR_H, L = grid.hw; Object.assign(layer.style, { left: L + 'px', top: T + 'px', width: Math.max(0, scroll.clientWidth - L) + 'px', height: Math.max(0, scroll.clientHeight - T) + 'px' }); for (const { ch, box } of boxes) box.style.transform = `translate(${ch.x - grid.sx}px, ${ch.y - grid.sy}px)`; }
  layer.addEventListener('wheel', e => { e.preventDefault(); scroll.scrollLeft += e.deltaX; scroll.scrollTop += e.deltaY / grid.k; }, { passive: false });

  // ---- 파일 ----
  const fname = ext => (wb.name.replace(/[\\\/:*?"<>|\x00-\x1f]/g, '_').trim() || '새 문서') + ext;
  function download(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
  async function saveXlsx() { if (edit && !commit()) return; try { const b = await XL.writeXlsx(wb); download(b, fname('.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); dirty = false; save(); XL.toast(`${fname('.xlsx')} 파일로 저장했습니다.`); } catch (e) { console.error(e); XL.toast('파일을 만들지 못했습니다: ' + e.message, 6000); } }
  function saveCsv() { if (edit && !commit()) return; download('\ufeff' + XL.toCSV(sheet()), fname(wb.sheets.length > 1 ? `_${sheet().name}.csv` : '.csv'), 'text/csv'); XL.toast(`'${sheet().name}' 시트를 CSV로 저장했습니다. 서식과 수식은 엑셀 파일로 저장해야 남습니다.`, 5000); }
  const openFile = () => { if (edit && !commit()) return; $('file').value = ''; $('file').click(); };
  $('file').onchange = () => { const f = $('file').files[0]; if (f) openBlob(f); };
  const okToReplace = async () => { if (!dirty || !wb.sheets.some(s => s.used().r >= 0)) return true; const a = await XL.ask({ title: '지금 문서를 닫을까요?', msg: '파일로 저장하지 않은 내용은 사라집니다.', ok: '저장하고 닫기', alt: '저장하지 않고 닫기' }); if (a === true) await saveXlsx(); return !!a; };
  async function openBlob(f) {
    if (edit && !commit()) return; if (!await okToReplace()) return; XL.toast('파일을 여는 중입니다…', 60000); await new Promise(r => setTimeout(r, 20));
    try { const b = new Uint8Array(await f.arrayBuffer()), base = f.name.replace(/\.[^.]+$/, ''); if (/\.(numbers|ods|pdf|hwp|docx?)$/i.test(f.name)) throw new UserError('.xlsx와 .csv 파일만 열 수 있습니다.'); const w = (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf) || /\.xls/i.test(f.name) ? await XL.readXlsx(b) : XL.fromCSV(XL.decodeText(b), base); w.name = base; load(w, { measure: true }); const n = w.frozen(); if (n) XL.toast(`이 프로그램이 계산할 수 없는 수식 ${n}개는 파일에 저장된 값을 그대로 보여 줍니다. 값을 고쳐도 다시 계산되지 않습니다.`, 9000); else $('toast').hidden = true; }
    catch (e) { console.error(e); XL.toast(e instanceof UserError ? e.message : `'${f.name}' 파일을 읽지 못했습니다. 손상되었거나 지원하지 않는 형식입니다.`, 7000); }
  }
  addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('drop'); } }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); }); addEventListener('drop', e => { document.body.classList.remove('drop'); if (e.dataTransfer && e.dataTransfer.files[0]) { e.preventDefault(); openBlob(e.dataTransfer.files[0]); } });
  const fb = (label, f, main) => h('button', { class: 'btn' + (main ? ' main' : ''), onclick: e => f(e.currentTarget) }, label);
  $('filemenu').append(fb('단축키', () => { if (edit && !commit()) return; keys.help(); }), fb('새 문서', async () => { if (edit && !commit()) return; if (await okToReplace()) load(new XL.Workbook()); }), fb('열기', openFile), fb('저장', b => { if (edit && !commit()) return; XL.menu(b, [['엑셀 파일로 저장 (.xlsx)', saveXlsx, MOD + 'S'], ['현재 시트를 CSV로 저장', saveCsv]], refocus); }, true));
  $('docname').addEventListener('change', () => { wb.name = $('docname').value.trim() || '새 문서'; $('docname').value = wb.name; title(); save(); }); $('docname').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) refocus(); });

  // ---- 자동 저장 (이 브라우저의 IndexedDB) ----
  const me = Math.random().toString(36).slice(2); let db = null, seen = null, saveT = 0, blocked = false, saving = null, again = false; const mark = (t, bad) => { $('saved').textContent = t; $('saved').title = t; $('saved').classList.toggle('bad', !!bad); };
  const open = () => new Promise((res, rej) => { const q = indexedDB.open('monun', 1); q.onupgradeneeded = () => q.result.createObjectStore('doc'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const get = () => new Promise((res, rej) => { const q = db.transaction('doc').objectStore('doc').get('cur'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  function save() { if (blocked) return; if (!db) return mark('자동 저장을 쓸 수 없습니다. 파일로 저장해 주세요.', true); clearTimeout(saveT); mark('저장 중…'); saveT = setTimeout(flush, 400); }
  function flush() {
    clearTimeout(saveT); saveT = 0; if (blocked || !db || !wb) return Promise.resolve(); if (saving) { again = true; return saving; }
    return saving = new Promise(res => {
      const stamp = me + ':' + Date.now() + Math.random(), tx = db.transaction('doc', 'readwrite'), st = tx.objectStore('doc'), q = st.get('cur'); let clash = false;
      q.onsuccess = () => { const o = q.result; if (o && o.stamp !== seen) { clash = true; return; } st.put({ stamp, dirty, json: JSON.stringify(wb.toJSON()) }, 'cur'); }; // 다른 탭이 먼저 저장했으면 덮어쓰지 않는다
      const end = () => { saving = null; if (again) { again = false; flush(); } res(); }; tx.oncomplete = () => { if (clash) conflict(); else { seen = stamp; mark('이 브라우저에 저장됨'); } end(); }; tx.onerror = tx.onabort = () => { mark('자동 저장 실패. 파일로 저장해 주세요.', true); end(); };
    });
  }
  async function conflict() { if (blocked) return; blocked = true; mark('다른 탭에서 편집 중이라 자동 저장을 멈췄습니다', true); const a = await XL.ask({ title: '다른 탭에서도 모눈을 쓰고 있습니다', msg: '자동 저장은 한 탭에서만 할 수 있습니다. 어느 내용을 남길까요?', ok: '다른 탭의 내용 불러오기', alt: '이 탭의 내용 유지', cancel: '나중에' }); if (!a) return; const o = await get(); blocked = false; seen = o && o.stamp; if (a === true && o) load(XL.Workbook.fromJSON(JSON.parse(o.json)), { quiet: true, dirty: o.dirty }); else save(); if (a === true) mark('이 브라우저에 저장됨'); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveT) flush(); }); addEventListener('pagehide', () => { if (saveT) flush(); });
  addEventListener('beforeunload', e => { if (edit || (dirty && (!db || blocked))) e.preventDefault(); });

  document.addEventListener('keydown', e => { if (e.defaultPrevented || document.querySelector('dialog[open]')) return; const a = document.activeElement; if (a === document.body || a === scroll || (a && a.tagName === 'BUTTON' && !XL.popOpen() && /^F\d+$/.test(e.key))) { ed.focus({ preventScroll: true }); key(e); } else if ((e.ctrlKey || e.metaKey) && /^[sof]$/.test(e.key) && !edit) shortcut(e.key, false, () => e.preventDefault()); else if (e.key === 'Escape' && XL.popOpen()) XL.closePop(); });
  setInterval(() => { if (!edit && wb && wb.volatile.size) { wb.refresh(); refresh(); } }, 60000);
  (async () => {
    let o = null; load(new XL.Workbook(), { quiet: true }); try { db = await open(); o = await get(); } catch (e) { db = null; }
    if (o) { seen = o.stamp; try { load(XL.Workbook.fromJSON(JSON.parse(o.json)), { quiet: true, dirty: o.dirty }); mark('이 브라우저에 저장됨'); } catch (e) { console.error(e); blocked = true; mark('이전 내용을 읽지 못해 자동 저장을 멈췄습니다. 파일로 저장해 주세요.', true); } } else if (!db) mark('자동 저장을 쓸 수 없습니다. 파일로 저장해 주세요.', true);
    refocus(); XL.ready = true;
  })();
  XL.app = { get wb() { return wb; }, get sel() { return sel; }, get edit() { return edit; }, grid, select, flush, load, openBlob };
})(globalThis.XL = globalThis.XL || {});
