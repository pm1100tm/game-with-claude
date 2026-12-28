// 통합 문서: 셀 저장, 재계산, 실행 취소, 구조 변경
(function (XL) {
  'use strict';
  const { E, Err, MAX_R, MAX_C } = XL;
  const key = (r, c) => r * MAX_C + c, KR = k => Math.floor(k / MAX_C), KC = k => k % MAX_C;
  Object.assign(XL, { key, KR, KC });

  // 같은 모양의 스타일은 객체 하나를 함께 쓴다
  const styles = new Map();
  XL.style = o => {
    const ks = Object.keys(o).filter(k => o[k] !== undefined && o[k] !== null && o[k] !== false && o[k] !== '').sort();
    if (!ks.length) return undefined;
    const id = JSON.stringify(ks.map(k => [k, o[k]])); let s = styles.get(id);
    if (!s) { s = Object.freeze(Object.fromEntries(ks.map(k => [k, o[k]]))); styles.set(id, s); }
    return s;
  };
  const NOSTYLE = Object.freeze({});
  const newMeta = () => ({ cols: {}, rows: {}, man: {}, hc: {}, hr: {}, cs: {}, rs: {}, merges: [], filter: null, charts: [], freeze: { r: 0, c: 0 }, grid: true });

  let uid = 1;
  class Sheet {
    constructor(name) { this.id = uid++; this.name = name; this.cells = new Map(); this.m = newMeta(); this.maxR = this.maxC = -1; this.resetGraph(); }
    resetGraph() { this.nodes = new Map(); this.dep1 = new Map(); this.depC = new Map(); this.depW = new Set(); this.fcols = new Map(); }
    get(r, c) { return this.cells.get(key(r, c)); }
    val(r, c) { const x = this.cells.get(key(r, c)); return x && x.v !== undefined ? x.v : null; }
    style(r, c) { const x = this.cells.get(key(r, c)); return (x && x.s) || this.m.rs[r] || this.m.cs[c] || NOSTYLE; }
    hasContent(r, c) { const x = this.cells.get(key(r, c)); return !!x && (x.f !== undefined || (x.v !== null && x.v !== undefined)); }
    text(r, c) { const x = this.cells.get(key(r, c)); return x ? XL.formatValue(x.v, x.s && x.s.nf).text : ''; }
    editText(r, c) { const x = this.cells.get(key(r, c)); return !x ? '' : x.f !== undefined ? x.f : XL.editText(x.v, x.s && x.s.nf); }
    measure() { let R = -1, C = -1; for (const k of this.cells.keys()) { const r = KR(k), c = KC(k); if (r > R) R = r; if (c > C) C = c; } this.maxR = R; this.maxC = C; }
    used() { let R = -1, C = -1; for (const [k, x] of this.cells) if (x.f !== undefined || (x.v !== null && x.v !== undefined)) { const r = KR(k), c = KC(k); if (r > R) R = r; if (c > C) C = c; } return { r: R, c: C }; }
    mergeAt(r, c) {
      if (this._mg !== this.m.merges || this._mn !== this.m.merges.length) {
        this._mg = this.m.merges; this._mn = this.m.merges.length; this._mm = new Map();
        for (const g of this.m.merges) for (let i = g.r1; i <= g.r2; i++) for (let j = g.c1; j <= g.c2; j++) this._mm.set(key(i, j), g);
      }
      return this._mm.size ? this._mm.get(key(r, c)) : undefined;
    }
    rowHidden(r) { return !!(this.m.hr[r] || (this.m.filter && this.m.filter.hidden[r])); }
    colHidden(c) { return !!this.m.hc[c]; }
  }
  XL.Sheet = Sheet;

  const inter = (a, b) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
  const inside = (a, b) => a.r1 >= b.r1 && a.r2 <= b.r2 && a.c1 >= b.c1 && a.c2 <= b.c2;
  Object.assign(XL, { inter, inside });
  const AUTO_DATE = { TODAY: 'yyyy-mm-dd', DATE: 'yyyy-mm-dd', EDATE: 'yyyy-mm-dd', EOMONTH: 'yyyy-mm-dd', WORKDAY: 'yyyy-mm-dd', NOW: 'yyyy-mm-dd h:mm', TIME: 'h:mm' };
  class UserError extends Error {}
  XL.UserError = UserError;

  class Workbook {
    constructor() {
      this.name = '새 문서'; this.sheets = [new Sheet('시트1')]; this.active = 0;
      this.undoStack = []; this.redoStack = []; this.j = null; this.volatile = new Set(); this.depth = 0;
      const wb = this;
      this.ctx = {
        getSheet: n => wb.sheetByName(n), extent: s => ({ r: s.maxR, c: s.maxC }), value: (s, r, c) => wb.value(s, r, c),
        rowHidden: (s, r, hid) => !!((s.m.filter && s.m.filter.hidden[r]) || (hid && s.m.hr[r])),
        isSubtotal: (s, r, c) => { const x = s.get(r, c); return !!x && !!x.f && /^=\s*SUBTOTAL\(/i.test(x.f); },
      };
    }
    get sheet() { return this.sheets[this.active]; }
    sheetByName(n) { n = n.toLowerCase(); return this.sheets.find(s => s.name.toLowerCase() === n) || null; }

    // ---- 변경 묶음과 실행 취소 ----
    snap() { return { active: this.active, sheets: this.sheets.map(s => ({ s, name: s.name, m: JSON.stringify(s.m) })) }; }
    tx(fn) {
      if (this.j) return fn();
      const j = this.j = { ops: [], before: this.snap(), full: false, sel: this.getSel ? this.getSel() : null };
      try { fn(); if (this.rowHeight) this.autoRows(j); }
      catch (e) { this.j = null; j.after = this.snap(); this.apply(j, false); throw e; }
      this.j = null; j.after = this.snap();
      const metaChanged = JSON.stringify(j.before.sheets.map(x => [x.s.id, x.name, x.m])) !== JSON.stringify(j.after.sheets.map(x => [x.s.id, x.name, x.m]));
      if (!j.ops.length && !metaChanged) return;
      this.recalc(j);
      this.undoStack.push(j); if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack = [];
      if (this.onchange) this.onchange();
    }
    apply(j, fwd) {
      const ops = fwd ? j.ops : [...j.ops].reverse();
      for (const o of ops) {
        const v = fwd ? o.b : o.a;
        if (o.k === undefined) { o.s.cells = v; o.s.measure(); } else { if (v) o.s.cells.set(o.k, v); else o.s.cells.delete(o.k); this.grow(o.s, o.k); }
      }
      const t = fwd ? j.after : j.before;
      this.sheets = t.sheets.map(x => { x.s.name = x.name; if (JSON.stringify(x.s.m) !== x.m) x.s.m = JSON.parse(x.m); return x.s; });
      this.active = Math.min(t.active, this.sheets.length - 1);
      this.recalc(j);
      if (this.onchange) this.onchange();
    }
    undo() { const j = this.undoStack.pop(); if (!j) return null; this.redoStack.push(j); this.apply(j, false); return j; }
    redo() { const j = this.redoStack.pop(); if (!j) return null; this.undoStack.push(j); this.apply(j, true); return j; }
    grow(s, k) { const r = KR(k), c = KC(k); if (r > s.maxR) s.maxR = r; if (c > s.maxC) s.maxC = c; }
    put(s, r, c, cell) { // cell: {f?, v, s?} 또는 null
      if (r < 0 || c < 0 || r >= MAX_R || c >= MAX_C) return;
      const k = key(r, c), a = s.cells.get(k);
      if (cell && cell.f === undefined && (cell.v === null || cell.v === undefined) && !cell.s) cell = null;
      if (!a && !cell) return;
      this.j.ops.push({ s, k, a, b: cell || undefined });
      if (cell) { s.cells.set(k, cell); this.grow(s, k); } else s.cells.delete(k);
    }
    putMap(s, map) { this.j.ops.push({ s, a: s.cells, b: map }); s.cells = map; s.measure(); this.j.full = true; }
    autoRows(j) {
      const seen = new Map();
      for (const o of j.ops) if (o.k !== undefined) { if (!seen.has(o.s)) seen.set(o.s, new Set()); seen.get(o.s).add(KR(o.k)); }
      for (const [s, rows] of seen) if (rows.size <= 5000) for (const r of rows) this.autoRow(s, r);
    }
    autoRow(s, r) { if (s.m.man[r] || !this.rowHeight) return; const h = this.rowHeight(s, r); if (h) s.m.rows[r] = h; else delete s.m.rows[r]; }

    // ---- 재계산 ----
    recalc(j) {
      if (j.ops.length > 2000) return this.rebuild(); // 대량 변경은 전체 계산이 더 빠르다
      if (j.full || j.before.sheets.length !== j.after.sheets.length || j.before.sheets.some((x, i) => x.s !== j.after.sheets[i].s || x.name !== j.after.sheets[i].name)) return this.rebuild();
      const seen = new Map();
      for (const o of j.ops) { if (o.k === undefined) return this.rebuild(); if (!seen.has(o.s)) seen.set(o.s, new Set()); seen.get(o.s).add(o.k); }
      const start = [];
      for (const [s, ks] of seen) for (const k of ks) { this.unlink(s, k); const x = s.cells.get(k); if (x && x.f !== undefined) this.link(s, k, x); start.push([s, k]); }
      this.run(start);
    }
    rebuild() {
      this.volatile.clear();
      for (const s of this.sheets) s.resetGraph();
      const all = [];
      for (const s of this.sheets) for (const [k, x] of s.cells) if (x.f !== undefined) all.push(this.link(s, k, x));
      this.evalAll(all);
    }
    // 계산할 수 없어 파일에 저장된 값을 그대로 보여 주는 수식의 수
    frozen() { let n = 0; for (const s of this.sheets) for (const x of s.cells.values()) if (x.cv !== undefined) n++; return n; }
    refresh() { if (this.volatile.size) this.run([]); }
    link(s, k, cell) {
      const n = { s, k, r: KR(k), c: KC(k), cell, st: 1, circ: false, links: [], deps: [], code: null };
      s.nodes.set(k, n); s.fcols.set(n.c, (s.fcols.get(n.c) || 0) + 1);
      try { n.code = XL.compile(cell.f); } catch (e) { return n; }
      if (n.code.volatile) this.volatile.add(n);
      for (const d of n.code.deps) {
        const t = d.sheet == null ? s : this.sheetByName(d.sheet); if (!t) continue;
        n.deps.push({ t, d });
        const add = (map, kk, it) => { let q = map.get(kk); if (!q) map.set(kk, q = new Set()); q.add(it); n.links.push([q, it]); };
        if (d.r1 === d.r2 && d.c1 === d.c2) add(t.dep1, key(d.r1, d.c1), n);
        else if (d.c2 - d.c1 < 64) { const it = { n, d }; for (let c = d.c1; c <= d.c2; c++) add(t.depC, c, it); }
        else { const it = { n, d }; t.depW.add(it); n.links.push([t.depW, it]); }
      }
      return n;
    }
    unlink(s, k) {
      const n = s.nodes.get(k); if (!n) return;
      for (const [q, it] of n.links) q.delete(it);
      s.nodes.delete(k); this.volatile.delete(n);
      const c = s.fcols.get(n.c) - 1; if (c) s.fcols.set(n.c, c); else s.fcols.delete(n.c);
    }
    run(start) {
      const dirty = [], mark = n => { if (n.st !== 1) { n.st = 1; dirty.push(n); } };
      const queue = start;
      for (const n of this.volatile) { mark(n); queue.push([n.s, n.k]); }
      for (const [s, k] of start) { const n = s.nodes.get(k); if (n && n.st === 1 && !n.q) { n.q = true; dirty.push(n); } }
      for (const n of dirty) n.q = false; // 중복 방지 표시 지우기
      for (let i = 0; i < queue.length; i++) {
        const [s, k] = queue[i], r = KR(k), c = KC(k);
        const hit = n => { if (n.st !== 1) { mark(n); queue.push([n.s, n.k]); } };
        const d1 = s.dep1.get(k); if (d1) d1.forEach(hit);
        const dc = s.depC.get(c); if (dc) for (const it of dc) if (it.n.st !== 1 && r >= it.d.r1 && r <= it.d.r2) hit(it.n);
        for (const it of s.depW) if (it.n.st !== 1 && r >= it.d.r1 && r <= it.d.r2 && c >= it.d.c1 && c <= it.d.c2) hit(it.n);
      }
      this.evalAll(dirty);
    }
    evalAll(list) { for (const n of list) n.circ = false; for (const n of list) if (n.st === 1) this.visit(n); }
    // 재귀 대신 명시적 스택: 긴 연쇄에서도 호출 스택이 넘치지 않는다
    visit(root) {
      const st = [{ n: root, d: 0, r: -1, c: -1 }]; root.st = 2;
      while (st.length) {
        const f = st[st.length - 1], p = this.nextDirty(f);
        if (!p) { this.compute(f.n); st.pop(); continue; }
        if (p.st === 2) { for (let i = st.length - 1; i >= 0; i--) { st[i].n.circ = true; if (st[i].n === p) break; } }
        else { p.st = 2; st.push({ n: p, d: 0, r: -1, c: -1 }); }
      }
    }
    nextDirty(f) {
      for (; f.d < f.n.deps.length; f.d++, f.r = -1) {
        const { t, d } = f.n.deps[f.d], R = Math.min(d.r2, t.maxR), C = Math.min(d.c2, t.maxC);
        if (f.r < 0) { f.r = d.r1; f.c = d.c1; }
        while (f.c <= C) {
          if (!t.fcols.has(f.c)) { f.c++; continue; }
          while (f.r <= R) { const n = t.nodes.get(key(f.r++, f.c)); if (n && n.st) return n; }
          f.r = d.r1; f.c++;
        }
      }
      return null;
    }
    compute(n) {
      const x = n.cell;
      if (n.circ) x.v = E.CIRC;
      else if (!n.code) x.v = x.cv !== undefined ? x.cv : E.NAME;
      else if (n.code.unknown && x.cv !== undefined) x.v = x.cv;
      else {
        try { x.v = XL.evaluate(n.code.ast, { __proto__: this.ctx, sheet: n.s, r: n.r, c: n.c }); }
        catch (e) { if (!(e instanceof RangeError)) throw e; x.v = E.VALUE; }
      }
      n.st = 0;
    }
    value(s, r, c) {
      const x = s.cells.get(key(r, c)); if (!x) return null;
      if (x.f !== undefined) { // INDIRECT·OFFSET처럼 미리 알 수 없는 참조
        const n = s.nodes.get(key(r, c));
        if (n && n.st === 2) return E.CIRC;
        if (n && n.st === 1) { if (this.depth > 100) return E.CIRC; this.depth++; try { this.visit(n); } finally { this.depth--; } }
      }
      return x.v === undefined ? null : x.v;
    }

    // ---- 입력 ----
    makeCell(s, r, c, text) {
      const old = s.get(r, c), st = s.style(r, c), sty = (old && old.s) || (st !== NOSTYLE ? st : undefined);
      const keep = nf => nf && (!sty || !sty.nf || sty.nf === 'General') ? XL.style({ ...sty, nf }) : sty;
      if (sty && sty.nf === '@' && text !== '') return { v: text[0] === "'" ? text.slice(1) : text, s: sty };
      if (text[0] === '=' && text.length > 1) { const f = this.checkFormula(text); return { f, v: 0, s: keep(this.guessFormat(s, f)) }; }
      const p = XL.parseInput(text);
      if (typeof p.v === 'number' && !p.nf && sty && sty.nf && /%/.test(sty.nf) && Math.abs(p.v) >= 1) p.v = Number((p.v / 100).toPrecision(15)); // 백분율 칸에 5 → 5%
      return { v: p.v, s: keep(p.nf) };
    }
    checkFormula(text) {
      let f = text.trim(), err;
      const open = XL.tokenize(f).reduce((n, t) => n + (t.t === 'func' || (t.t === 'op' && t.v === '(') ? 1 : t.t === 'op' && t.v === ')' ? -1 : 0), 0);
      for (const t of open > 0 ? [f, f + ')'.repeat(open)] : [f]) {
        try { XL.compile(t); let o = '', p = 0; for (const k of XL.tokenize(t)) if (k.t === 'func' || k.t === 'ref' && k.sheet == null) { o += t.slice(p, k.s) + t.slice(k.s, k.e).toUpperCase(); p = k.e; } return o + t.slice(p); }
        catch (e) { err = err || e; }
      }
      throw new UserError(err.message);
    }
    guessFormat(s, f) {
      const T = XL.tokenize(f), t = T[0];
      if (t.t === 'func' && AUTO_DATE[t.v]) return AUTO_DATE[t.v];
      const refs = T.filter(x => x.t === 'ref'), fns = T.filter(x => x.t === 'func');
      if (!refs.length || fns.some(x => !/^(SUM|MAX|MIN|AVERAGE|ROUND|SUMIF|SUMIFS)$/.test(x.v)) || T.some(x => x.t === 'op' && /[=<>&\/^]/.test(x.v))) return undefined;
      const a = refs[0], sh = a.sheet == null ? s : this.sheetByName(a.sheet); if (!sh) return undefined;
      const nf = sh.style(a.a.r, a.a.c).nf;
      if (nf === '@' || (XL.isDateFormat(nf) && refs.length > 1)) return undefined;
      return nf;
    }
    input(s, r, c, text) { const cell = this.makeCell(s, r, c, text); this.tx(() => this.put(s, r, c, cell)); }

    // ---- 범위 도구 ----
    clip(s, q) { return { r1: q.r1, c1: q.c1, r2: Math.min(q.r2, Math.max(s.maxR, q.r1)), c2: Math.min(q.c2, Math.max(s.maxC, q.c1)) }; }
    eachCell(s, q, f) { // 범위 안에 실제로 있는 셀만
      const x = this.clip(s, q);
      if ((x.r2 - x.r1 + 1) * (x.c2 - x.c1 + 1) > s.cells.size * 2) { for (const [k, cell] of [...s.cells]) { const r = KR(k), c = KC(k); if (r >= q.r1 && r <= q.r2 && c >= q.c1 && c <= q.c2) f(cell, r, c); } }
      else for (let r = x.r1; r <= x.r2; r++) for (let c = x.c1; c <= x.c2; c++) { const cell = s.get(r, c); if (cell) f(cell, r, c); }
    }
    filteredOut(s, r) { return !!(s.m.filter && s.m.filter.hidden[r]); } // 필터로 숨은 행은 범위 작업에서 건드리지 않는다
    clearContents(s, q) { this.tx(() => this.eachCell(s, q, (x, r, c) => { if (!this.filteredOut(s, r) && s.hasContent(r, c)) this.put(s, r, c, x.s ? { v: null, s: x.s } : null); })); }
    // patch: 객체 또는 (r, c, 현재 스타일) → 객체
    setStyle(s, q, patch) {
      this.tx(() => {
        const P = typeof patch === 'function' ? patch : () => patch;
        const fullC = q.r1 === 0 && q.r2 >= MAX_R - 1, fullR = q.c1 === 0 && q.c2 >= MAX_C - 1;
        const upd = (r, c) => { const x = s.get(r, c), st = XL.style({ ...s.style(r, c), ...P(r, c, s.style(r, c)) }); if (x ? x.s !== st : st) this.put(s, r, c, x ? { ...x, s: st || (s.m.cs[c] || s.m.rs[r] ? XL.style({ nf: 'General' }) : undefined) } : { v: null, s: st || XL.style({ nf: 'General' }) }); };
        if (fullC || fullR) {
          this.eachCell(s, q, (_, r, c) => upd(r, c));
          if (fullC) {
            for (let c = q.c1; c <= Math.min(q.c2, Math.max(s.maxC, q.c1 === 0 && fullR ? 51 : q.c2)); c++) s.m.cs[c] = XL.style({ ...s.m.cs[c], ...P(0, c, s.m.cs[c] || NOSTYLE) });
            for (const r in s.m.rs) for (let c = q.c1; c <= Math.min(q.c2, q.c1 + 200); c++) if (!s.get(+r, c)) upd(+r, c);
          } else for (let r = q.r1; r <= q.r2; r++) { s.m.rs[r] = XL.style({ ...s.m.rs[r], ...P(r, 0, s.m.rs[r] || NOSTYLE) }); for (const c in s.m.cs) if (!s.get(r, +c)) upd(r, +c); }
          return;
        }
        if ((q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1) > 500000) throw new UserError('선택한 범위가 너무 큽니다. 열이나 행 전체를 선택해 주세요.');
        for (let r = q.r1; r <= q.r2; r++) if (q.r1 === q.r2 || !this.filteredOut(s, r)) for (let c = q.c1; c <= q.c2; c++) upd(r, c);
      });
    }
    borders(s, q, kind, line = 'thin #000000') {
      q = q.r2 >= MAX_R - 1 || q.c2 >= MAX_C - 1 ? this.clip(s, q) : q;
      this.tx(() => {
        this.setStyle(s, q, (r, c) => {
          const o = {}, set = (k, on) => { if (on) o[k] = line; };
          if (kind === 'none') return { bt: null, bb: null, bl: null, br: null };
          const all = kind === 'all', out = kind === 'outer';
          set('bt', all || (out && r === q.r1) || (kind === 'top' && r === q.r1)); set('bb', all || (out && r === q.r2) || (kind === 'bottom' && r === q.r2));
          set('bl', all || (out && c === q.c1)); set('br', all || (out && c === q.c2)); return o;
        });
        if (kind === 'none') { // 맞닿은 칸이 갖고 있는 같은 선도 지운다
          const wipe = (r, c, k) => { const x = r >= 0 && c >= 0 && s.get(r, c); if (x && x.s && x.s[k]) this.put(s, r, c, { ...x, s: XL.style({ ...x.s, [k]: null }) }); };
          for (let c = q.c1; c <= q.c2; c++) { wipe(q.r1 - 1, c, 'bb'); wipe(q.r2 + 1, c, 'bt'); }
          for (let r = q.r1; r <= q.r2; r++) { wipe(r, q.c1 - 1, 'br'); wipe(r, q.c2 + 1, 'bl'); }
        }
      });
    }
    merge(s, q) {
      if ((q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1) > 20000) throw new UserError('병합할 범위가 너무 큽니다.');
      this.tx(() => {
        s.m.merges = s.m.merges.filter(g => !inter(g, q));
        let first = null;
        for (let r = q.r1; r <= q.r2; r++) for (let c = q.c1; c <= q.c2; c++) { const x = s.get(r, c); if (!first && s.hasContent(r, c)) first = x.f !== undefined ? { ...x, f: XL.shiftFormula(x.f, q.r1 - r, q.c1 - c) } : x; if ((r !== q.r1 || c !== q.c1) && s.hasContent(r, c)) this.put(s, r, c, x.s ? { v: null, s: x.s } : null); }
        const t = s.get(q.r1, q.c1); if (first && t !== first) this.put(s, q.r1, q.c1, { ...first });
        s.m.merges.push({ r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2 });
      });
    }
    unmerge(s, q) { this.tx(() => { s.m.merges = s.m.merges.filter(g => !inter(g, q)); }); }

    // 모든 수식의 참조를 고친다. fn(ref, 대상 시트, 수식이 있는 시트, 행, 열)
    rewriteAll(fn) {
      for (const s of this.sheets) for (const [k, x] of [...s.cells]) if (x.f !== undefined) {
        const f = XL.rewriteRefs(x.f, ref => { const t = ref.sheet == null ? s : this.sheetByName(ref.sheet); return t ? fn(ref, t, s, KR(k), KC(k)) : undefined; });
        if (f !== x.f) this.put(s, KR(k), KC(k), { ...x, f });
      }
    }
    // ---- 행·열 삽입과 삭제 ----
    shift(s, axis, at, n) { // n > 0 삽입, n < 0 삭제
      const isR = axis === 'r', lim = isR ? MAX_R : MAX_C, del = n < 0, cnt = Math.abs(n), end = at + cnt;
      const p1 = isR ? 'r1' : 'c1', p2 = isR ? 'r2' : 'c2';
      const mv = i => del ? (i < at ? i : i < end ? -1 : i - cnt) : i < at ? i : i + cnt;
      const span = (lo, hi) => del ? [lo < at ? lo : lo < end ? at : lo - cnt, hi < at ? hi : hi < end ? at - 1 : hi - cnt] : [mv(lo), Math.min(mv(hi), lim - 1)];
      const rect = g => { const [a, b] = span(g[p1], g[p2]); return a > b || a >= lim ? null : { ...g, [p1]: a, [p2]: b }; };
      if (!del) { const u = s.used(); if ((isR ? u.r : u.c) >= at && (isR ? u.r : u.c) + cnt >= lim) throw new UserError('시트 끝에 있는 내용이 밀려나게 되어 삽입할 수 없습니다.'); }
      this.tx(() => {
        this.rewriteAll((ref, t) => {
          if (t !== s || ref.kind === (isR ? 'cols' : 'rows')) return undefined;
          const a = { ...ref.a }, b = ref.b && { ...ref.b };
          if (!b) { const v = mv(a[axis]); if (v < 0 || v >= lim) return null; if (v === a[axis]) return undefined; a[axis] = v; return { ...ref, a }; }
          const [lo, hi] = a[axis] <= b[axis] ? [a, b] : [b, a], [x, y] = span(lo[axis], hi[axis]);
          if (x > y) return null; if (x === lo[axis] && y === hi[axis]) return undefined;
          lo[axis] = x; hi[axis] = y; return { ...ref, a, b };
        });
        const map = new Map();
        for (const [k, x] of s.cells) { let r = KR(k), c = KC(k); if (isR) r = mv(r); else c = mv(c); if (r >= 0 && c >= 0 && r < MAX_R && c < MAX_C) map.set(key(r, c), x); }
        if (!del && at > 0) for (const [k, x] of s.cells) if (x.s && (isR ? KR(k) : KC(k)) === at - 1) for (let i = 0; i < cnt; i++) map.set(isR ? key(at + i, KC(k)) : key(KR(k), at + i), { v: null, s: x.s }); // 앞줄 서식 물려받기
        this.putMap(s, map);
        const m = s.m, idx = o => { const q = {}; for (const i in o) { const v = mv(+i); if (v >= 0 && v < lim) q[v] = o[i]; } return q; };
        if (isR) { m.rows = idx(m.rows); m.man = idx(m.man); m.hr = idx(m.hr); m.rs = idx(m.rs); } else { m.cols = idx(m.cols); m.hc = idx(m.hc); m.cs = idx(m.cs); }
        m.merges = m.merges.map(rect).filter(g => g && (g.r1 !== g.r2 || g.c1 !== g.c2));
        if (m.filter) { const f = rect(m.filter); if (f && isR && del && m.filter.r1 >= at && m.filter.r1 < end) m.filter = null; else if (f) { if (isR) f.hidden = idx(f.hidden); else f.ex = idx(f.ex); m.filter = f; } else m.filter = null; }
        for (const t of this.sheets) t.m.charts = t.m.charts.map(ch => { if (ch.sheet !== s.id) return ch; const g = rect(ch.ref); return g ? { ...ch, ref: g } : null; }).filter(Boolean);
        const fz = isR ? 'r' : 'c'; if (m.freeze[fz] > at) m.freeze[fz] = del ? Math.max(at, m.freeze[fz] - cnt) : m.freeze[fz] + cnt;
      });
    }
    insert(s, axis, at, n = 1) { this.shift(s, axis, at, n); }
    remove(s, axis, at, n = 1) {
      const runs = []; // 보이는 행 묶음만, 아래에서부터 지운다
      if (axis === 'r' && s.m.filter) for (let i = at; i < at + n; i++) { if (this.filteredOut(s, i)) continue; const l = runs[runs.length - 1]; if (l && l[0] + l[1] === i) l[1]++; else runs.push([i, 1]); }
      if (runs.length < 2 && !(runs.length && runs[0][1] < n)) return this.shift(s, axis, at, -n);
      this.tx(() => { for (const [i, k] of runs.reverse()) this.shift(s, axis, i, -k); });
    }

    // ---- 시트 ----
    freeName(base) { let i = 1, n = base; if (base === '시트') n = '시트1'; while (this.sheetByName(n)) n = base === '시트' ? '시트' + ++i : `${base} (${++i})`; return n; }
    addSheet() { this.tx(() => { const s = new Sheet(this.freeName('시트')); this.sheets.splice(this.active + 1, 0, s); this.active++; }); return this.sheet; }
    duplicateSheet(s) {
      this.tx(() => {
        const n = new Sheet(this.freeName(s.name.slice(0, 26))); n.m = JSON.parse(JSON.stringify(s.m)); n.m.charts.forEach(c => { if (c.sheet === s.id) c.sheet = n.id; });
        for (const [k, x] of s.cells) n.cells.set(k, { ...x }); n.measure();
        this.sheets.splice(this.sheets.indexOf(s) + 1, 0, n); this.active = this.sheets.indexOf(n);
      });
    }
    deleteSheet(s) {
      if (this.sheets.length < 2) throw new UserError('시트는 하나 이상 있어야 합니다.');
      this.tx(() => {
        this.rewriteAll((ref, t) => t === s && ref.sheet != null ? null : undefined);
        const i = this.sheets.indexOf(s); this.sheets = this.sheets.filter(x => x !== s); if (this.active > i || this.active >= this.sheets.length) this.active--;
        for (const t of this.sheets) t.m.charts = t.m.charts.filter(c => c.sheet !== s.id);
      });
    }
    renameSheet(s, name) {
      name = name.trim(); if (name === s.name) return;
      if (!name) throw new UserError('시트 이름을 입력해 주세요.');
      if (name.length > 31) throw new UserError('시트 이름은 31자까지 쓸 수 있습니다.');
      if (/[\\\/?*\[\]:]/.test(name) || /^'|'$/.test(name)) throw new UserError("시트 이름에는 \\ / ? * [ ] : 를 쓸 수 없고, ' 로 시작하거나 끝날 수 없습니다.");
      const o = this.sheetByName(name); if (o && o !== s) throw new UserError('같은 이름의 시트가 이미 있습니다.');
      this.tx(() => { this.rewriteAll((ref, t) => t === s && ref.sheet != null ? { ...ref, sheet: name } : undefined); s.name = name; });
    }
    moveSheet(s, d) { const i = this.sheets.indexOf(s), j = i + d; if (j < 0 || j >= this.sheets.length) return; this.tx(() => { const a = [...this.sheets]; a.splice(i, 1); a.splice(j, 0, s); this.sheets = a; this.active = j; }); }

    // ---- 정렬과 필터 ----
    sort(s, q, col, desc) {
      q = this.clip(s, q);
      if (s.m.merges.some(g => inter(g, q))) throw new UserError('병합된 셀이 있는 범위는 정렬할 수 없습니다. 병합을 먼저 풀어 주세요.');
      const rows = [];
      for (let r = q.r1; r <= q.r2; r++) { const w = []; for (let c = q.c1; c <= q.c2; c++) w.push(s.get(r, c)); let v = s.val(r, col); if (v === '') v = null; rows.push({ r, w, v }); }
      rows.sort((a, b) => a.v == null || b.v == null ? (a.v == null) - (b.v == null) : (desc ? -1 : 1) * (a.v instanceof Err && b.v instanceof Err ? 0 : XL.compare(a.v, b.v)) || a.r - b.r);
      this.tx(() => { rows.forEach((o, i) => { const r = q.r1 + i; if (r === o.r) return; o.w.forEach((x, j) => this.put(s, r, q.c1 + j, x ? (x.f !== undefined ? { ...x, f: XL.shiftFormula(x.f, r - o.r, 0) } : x) : null)); }); if (s.m.filter && Object.keys(s.m.filter.ex).length) this.applyFilter(s); });
    }
    // 빈 줄·빈 열로 둘러싸인 자료 영역
    region(s, r, c) {
      const q = { r1: r, c1: c, r2: r, c2: c }, u = s.used();
      const rowHas = (i, a, b) => { for (let j = Math.max(0, a); j <= Math.min(b, u.c); j++) if (s.hasContent(i, j)) return true; return false; };
      const colHas = (j, a, b) => { for (let i = Math.max(0, a); i <= Math.min(b, u.r); i++) if (s.hasContent(i, j)) return true; return false; };
      for (let go = true; go;) {
        go = false;
        while (q.r1 > 0 && rowHas(q.r1 - 1, q.c1 - 1, q.c2 + 1)) { q.r1--; go = true; } while (q.r2 < u.r && rowHas(q.r2 + 1, q.c1 - 1, q.c2 + 1)) { q.r2++; go = true; }
        while (q.c1 > 0 && colHas(q.c1 - 1, q.r1 - 1, q.r2 + 1)) { q.c1--; go = true; } while (q.c2 < u.c && colHas(q.c2 + 1, q.r1 - 1, q.r2 + 1)) { q.c2++; go = true; }
      }
      while (q.r1 < q.r2 && !rowHas(q.r1, q.c1, q.c2)) q.r1++; while (q.c1 < q.c2 && !colHas(q.c1, q.r1, q.r2)) q.c1++;
      return q;
    }
    // 첫 줄이 제목으로 보이는지: 첫 줄은 모두 글자이고 아래에는 다른 종류의 값이 있다
    hasHeader(s, q) {
      if (q.r2 <= q.r1) return false; let diff = false;
      for (let c = q.c1; c <= q.c2; c++) { const a = s.val(q.r1, c); if (typeof a !== 'string') { if (a == null) continue; return false; } for (let r = q.r1 + 1; r <= Math.min(q.r2, q.r1 + 20); r++) { const b = s.val(r, c); if (b != null && typeof b !== 'string') diff = true; } if (s.style(q.r1, c).b && !s.style(q.r1 + 1, c).b) diff = true; }
      return diff;
    }
    setFilter(s, q) { this.tx(() => { this.j.full = true; s.m.filter = q ? { r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2, ex: {}, hidden: {}, grow: this.region(s, q.r1, q.c1).r2 === q.r2 } : null; }); }
    filterColumn(s, c, excluded) { // excluded: 숨길 표시 글자 목록 (null이면 해제)
      this.tx(() => {
        this.j.full = true; const f = s.m.filter; if (excluded && excluded.length) f.ex[c] = excluded; else delete f.ex[c];
        if (f.grow) f.r2 = Math.max(f.r2, this.region(s, f.r1, f.c1).r2); // 아래에 이어 쓴 자료도 포함
        this.applyFilter(s);
      });
    }
    applyFilter(s) { const f = s.m.filter, sets = Object.entries(f.ex).map(([k, v]) => [+k, new Set(v)]); this.j.full = true; f.hidden = {}; for (let r = f.r1 + 1; r <= f.r2; r++) if (sets.some(([k, v]) => v.has(s.text(r, k)))) f.hidden[r] = 1; }

    // ---- 복사·붙여넣기 ----
    copy(s, q) {
      const x = this.clip(s, q), rows = [];
      for (let r = x.r1; r <= x.r2; r++) { if (s.m.filter && s.m.filter.hidden[r]) continue; const w = []; for (let c = x.c1; c <= x.c2; c++) { const k = s.get(r, c), st = s.style(r, c); w.push(k || (st !== NOSTYLE ? { v: null, s: st } : null)); } rows.push({ r, w }); }
      return { s, q: x, full: q, rows, merges: s.m.merges.filter(g => inside(g, x)).map(g => ({ ...g })), cut: false };
    }
    // 붙여넣은 범위를 돌려준다. mode: all | values | formats
    paste(s, to, clip, mode = 'all') {
      const h = clip.rows.length, w = clip.q.c2 - clip.q.c1 + 1; if (!h) return null;
      if (clip.cut) return this.moveRange(clip.s, clip.q, s, to.r1, to.c1);
      const H = to.r2 - to.r1 + 1, W = to.c2 - to.c1 + 1, big = H * W <= 500000;
      const nr = big && H % h === 0 && W % w === 0 ? H / h : 1, nc = big && H % h === 0 && W % w === 0 ? W / w : 1;
      const dst = { r1: to.r1, c1: to.c1, r2: to.r1 + h * nr - 1, c2: to.c1 + w * nc - 1 };
      if (dst.r2 >= MAX_R || dst.c2 >= MAX_C) throw new UserError('시트 범위를 벗어나 붙여넣을 수 없습니다.');
      this.tx(() => {
        if (mode === 'all') s.m.merges = s.m.merges.filter(g => !inter(g, dst));
        for (let a = 0; a < nr; a++) for (let b = 0; b < nc; b++) {
          clip.rows.forEach(({ r: sr, w: line }, i) => line.forEach((x, j) => {
            const r = to.r1 + a * h + i, c = to.c1 + b * w + j, old = s.get(r, c); let n; if (clip.keepHidden && this.filteredOut(s, r)) return;
            if (mode === 'formats') n = { ...(old || { v: null }), s: x && x.s };
            else if (mode === 'values') n = { v: x ? x.v : null, s: old && old.s };
            else n = !x ? null : x.f !== undefined ? { ...x, f: XL.shiftFormula(x.f, r - sr, c - (clip.q.c1 + j)) } : { ...x };
            this.put(s, r, c, n);
          }));
          if (mode === 'all' && clip.rows.length === clip.q.r2 - clip.q.r1 + 1) for (const g of clip.merges) { const dr = to.r1 + a * h - clip.q.r1, dc = to.c1 + b * w - clip.q.c1; s.m.merges.push({ r1: g.r1 + dr, r2: g.r2 + dr, c1: g.c1 + dc, c2: g.c2 + dc }); }
        }
      });
      return dst;
    }
    moveRange(a, q, b, r0, c0) {
      const dr = r0 - q.r1, dc = c0 - q.c1, dst = { r1: r0, c1: c0, r2: q.r2 + dr, c2: q.c2 + dc };
      if (dst.r2 >= MAX_R || dst.c2 >= MAX_C) throw new UserError('시트 범위를 벗어나 붙여넣을 수 없습니다.');
      if (a === b && !dr && !dc) return dst;
      this.tx(() => {
        const merges = a.m.merges.filter(g => inside(g, q)), tmp = [];
        this.eachCell(a, q, (x, r, c) => tmp.push([x, r, c]));
        for (const [, r, c] of tmp) this.put(a, r, c, null);
        a.m.merges = a.m.merges.filter(g => !inside(g, q)); b.m.merges = b.m.merges.filter(g => !inter(g, dst));
        for (const [, r, c] of (() => { const o = []; this.eachCell(b, dst, (x, r, c) => o.push([x, r, c])); return o; })()) this.put(b, r, c, null);
        const refIn = ref => { const p = ref.a, z = ref.b || ref.a; return ref.kind !== 'cols' && ref.kind !== 'rows' && inside({ r1: Math.min(p.r, z.r), r2: Math.max(p.r, z.r), c1: Math.min(p.c, z.c), c2: Math.max(p.c, z.c) }, q); };
        const go = ref => { const s = p => p && { ...p, r: p.r + dr, c: p.c + dc }; return { ...ref, a: s(ref.a), b: s(ref.b) }; };
        // 옮긴 범위를 가리키던 수식은 따라간다
        this.rewriteAll((ref, t, own) => t === a && refIn(ref) ? { ...go(ref), sheet: ref.sheet == null && own === b ? null : a === b ? ref.sheet : b.name } : undefined);
        for (const [x, r, c] of tmp) this.put(b, r + dr, c + dc, x.f === undefined ? x : { ...x, f: XL.rewriteRefs(x.f, ref => {
          const t = ref.sheet == null ? a : this.sheetByName(ref.sheet);
          if (t === a && refIn(ref)) return { ...go(ref), sheet: ref.sheet == null || a !== b ? null : ref.sheet };
          return ref.sheet == null && a !== b ? { ...ref, sheet: a.name } : undefined;
        }) });
        for (const g of merges) b.m.merges.push({ r1: g.r1 + dr, r2: g.r2 + dr, c1: g.c1 + dc, c2: g.c2 + dc });
      });
      return dst;
    }
    pasteText(s, r0, c0, rows, raw) { // 다른 프로그램에서 온 표. raw: 작은따옴표도 글자로 본다
      const w = rows.reduce((m, x) => Math.max(m, x.length), 0), area = { r1: r0, c1: c0, r2: r0 + rows.length - 1, c2: c0 + w - 1 };
      if (r0 + rows.length > MAX_R || c0 + w > MAX_C) throw new UserError('시트 범위를 벗어나 붙여넣을 수 없습니다.');
      this.tx(() => { if (rows.length > 1 || w > 1) s.m.merges = s.m.merges.filter(g => !inter(g, area)); rows.forEach((x, i) => x.forEach((t, j) => { let cell; try { cell = raw && t[0] === "'" ? { v: t } : this.makeCell(s, r0 + i, c0 + j, t); } catch (e) { cell = { v: t, s: s.get(r0 + i, c0 + j)?.s }; } this.put(s, r0 + i, c0 + j, cell); })); });
      return area;
    }

    // ---- 자동 채우기: src를 dst(src를 포함하는 범위)로 늘린다 ----
    fill(s, src, dst) {
      const vert = dst.r1 !== src.r1 || dst.r2 !== src.r2, back = vert ? dst.r1 < src.r1 : dst.c1 < src.c1;
      const n = vert ? src.r2 - src.r1 + 1 : src.c2 - src.c1 + 1;
      const count = vert ? (back ? src.r1 - dst.r1 : dst.r2 - src.r2) : (back ? src.c1 - dst.c1 : dst.c2 - src.c2);
      if (count <= 0) return;
      this.tx(() => {
        s.m.merges = s.m.merges.filter(g => inside(g, src) || !inter(g, dst));
        for (let l = vert ? src.c1 : src.r1; l <= (vert ? src.c2 : src.r2); l++) {
          const cells = []; for (let i = 0; i < n; i++) cells.push(vert ? s.get(src.r1 + i, l) : s.get(l, src.c1 + i));
          const gen = series(cells);
          for (let k = 1; k <= count; k++) {
            const pos = back ? -k : n - 1 + k, si = ((pos % n) + n) % n, x = cells[si];
            const r = vert ? src.r1 + pos : l, c = vert ? l : src.c1 + pos;
            let o = null; if (this.filteredOut(s, r)) continue;
            if (x) { if (x.f !== undefined) o = { ...x, f: XL.shiftFormula(x.f, vert ? pos - si : 0, vert ? 0 : pos - si) }; else { const v = gen(pos, si); o = { v: v === undefined ? x.v : v, s: x.s }; } }
            this.put(s, r, c, o);
          }
        }
      });
    }

    // ---- 저장용 자료 ----
    toJSON() {
      const st = [], idx = new Map(); const si = s => { if (!s) return -1; if (!idx.has(s)) { idx.set(s, st.length); st.push(s); } return idx.get(s); };
      const sheets = this.sheets.map(s => ({
        id: s.id, name: s.name, m: s.m,
        cells: [...s.cells].map(([k, x]) => { const v = x.v instanceof Err ? { e: x.v.code } : x.v === undefined ? null : x.v; return x.f !== undefined ? [k, si(x.s), v, x.f] : x.s ? [k, si(x.s), v] : [k, -1, v]; }),
      }));
      return { v: 1, name: this.name, active: this.active, styles: st, sheets };
    }
    static fromJSON(o) {
      const wb = new Workbook(); wb.name = o.name; const ids = new Map();
      const st = o.styles.map(s => XL.style(s));
      wb.sheets = o.sheets.map(d => {
        const s = new Sheet(d.name); ids.set(d.id, s.id); s.m = { ...newMeta(), ...JSON.parse(JSON.stringify(d.m)) };
        for (const [k, i, v0, f] of d.cells) {
          const v = v0 && typeof v0 === 'object' ? XL.ERR_BY_CODE[v0.e] || E.VALUE : v0, x = { v }; if (i >= 0) x.s = st[i];
          if (f !== undefined) { x.f = f; let c; try { c = XL.compile(f); } catch (e) { /* 아래에서 처리 */ } if (!c || c.unknown) x.cv = v; }
          s.cells.set(k, x);
        }
        s.measure(); return s;
      });
      for (const s of wb.sheets) for (const c of s.m.charts) c.sheet = ids.get(c.sheet) || s.id;
      wb.active = Math.min(o.active || 0, wb.sheets.length - 1); wb.rebuild(); return wb;
    }
  }

  // 행·열의 화면 위치 계산. 기본값과 다른 줄만 따로 기억한다.
  XL.COL_W = 88; XL.ROW_H = 24;
  class Axis {
    constructor(def, sizes, hidden, extra, max) {
      const d = new Map(); for (const i in sizes) d.set(+i, sizes[i]); for (const i in hidden) d.set(+i, 0); if (extra) for (const i in extra) d.set(+i, 0);
      this.def = def; this.max = max; this.m = d; this.k = [...d.keys()].sort((a, b) => a - b); this.sum = [0];
      for (const i of this.k) this.sum.push(this.sum[this.sum.length - 1] + d.get(i) - def);
    }
    size(i) { const v = this.m.get(i); return v === undefined ? this.def : v; }
    pos(i) { let lo = 0, hi = this.k.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.k[m] < i) lo = m + 1; else hi = m; } return i * this.def + this.sum[lo]; }
    at(px) { let lo = 0, hi = this.max - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.pos(m) <= px) lo = m; else hi = m - 1; } while (lo > 0 && this.size(lo) === 0) lo--; return lo; }
  }
  XL.axes = s => ({ r: new Axis(XL.ROW_H, s.m.rows, s.m.hr, s.m.filter && s.m.filter.hidden, MAX_R), c: new Axis(XL.COL_W, s.m.cols, s.m.hc, null, MAX_C) });

  // 채우기 규칙 찾기
  const LISTS = [['일', '월', '화', '수', '목', '금', '토'], ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'], ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'], ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해']];
  function series(cells) {
    const v = cells.map(x => x && x.f === undefined ? x.v : null), n = v.length, copy = () => undefined;
    if (v.every(x => typeof x === 'number')) {
      const date = XL.isDateFormat(cells[0].s && cells[0].s.nf);
      if (n === 1) return date && v[0] >= 1 ? p => v[0] + p : copy;
      const mx = (n - 1) / 2, my = v.reduce((a, b) => a + b) / n; let sxy = 0, sxx = 0; v.forEach((y, i) => { sxy += (i - mx) * (y - my); sxx += (i - mx) ** 2; });
      if (date && v.every(x => Number.isInteger(x))) { // 매달 같은 날
        const P = v.map(XL.serialToParts), step = (P[1].y - P[0].y) * 12 + P[1].m - P[0].m;
        if (step && P.every((p, i) => p.d === P[0].d && (p.y - P[0].y) * 12 + p.m - P[0].m === step * i)) return p => XL.dateToSerial(P[0].y, P[0].m + step * p, P[0].d);
      }
      const b = sxy / sxx, a = my - b * mx; return p => Number((a + b * p).toPrecision(14));
    }
    if (v.every(x => typeof x === 'string')) {
      for (const L of LISTS) { const i0 = L.indexOf(v[0]); if (i0 < 0) continue; const step = n > 1 ? L.indexOf(v[1]) - i0 : 1; if (v.every((x, i) => x === L[(((i0 + step * i) % L.length) + L.length) % L.length])) return p => L[(((i0 + step * p) % L.length) + L.length) % L.length]; }
      const M = v.map(x => /^(\D*)(\d{1,9})(\D*)$/.exec(x) || /^([\s\S]*?)(\d{1,9})(\D*)$/.exec(x));
      if (M.every(m => m && m[1] === M[0][1] && m[3] === M[0][3])) {
        const a = +M[0][2], step = n > 1 ? +M[1][2] - a : 1, pad = M[0][2][0] === '0' ? M[0][2].length : 0, cyc = /^\s*월$/.test(M[0][3]) ? 12 : /^\s*분기$/.test(M[0][3]) ? 4 : 0;
        if (M.every((m, i) => +m[2] === a + step * i)) return p => { let x = a + step * p; if (cyc && a >= 1 && a <= cyc) x = (((x - 1) % cyc) + cyc) % cyc + 1; return M[0][1] + String(Math.abs(x)).padStart(pad, '0') + M[0][3]; };
      }
      if (n === 1) return copy;
    }
    // 섞인 자료: 칸별로 이어 간다 ("1조", 5, …)
    if (n > 1) { const each = cells.map(x => x && x.f === undefined && typeof x.v === 'string' ? series([x]) : copy); return (p, si) => { const t = each[si](Math.floor(p / n) || 0); return t; }; }
    return copy;
  }
  XL.Workbook = Workbook;
})(globalThis.XL = globalThis.XL || {});
