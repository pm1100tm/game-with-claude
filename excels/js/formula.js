// 수식: 토큰화, 구문 분석, 계산, 참조 고쳐 쓰기
(function (XL) {
  'use strict';
  const { E, Err } = XL;
  const MAX_R = XL.MAX_R = 1048576, MAX_C = XL.MAX_C = 16384;

  XL.colName = c => { let s = ''; c++; while (c > 0) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; };
  XL.colIndex = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  XL.quoteSheet = n => /^[A-Za-z_가-힣][\w가-힣]*$/.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) && !/^(true|false|r|c)$/i.test(n) ? n : "'" + n.replace(/'/g, "''") + "'";

  // ---- 토큰화 ----
  const RE = {
    ws: /\s+/y,
    num: /(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y,
    str: /"(?:[^"]|"")*"/y,
    err: /#(?:DIV\/0!|N\/A|NAME\?|NULL!|NUM!|REF!|VALUE!|CIRC!)/iy,
    sheet: /(?:'((?:[^']|'')+)'|([^\s'"!+\-*\/^&=<>(),;:{}%#$\[\]]+))!/y,
    cell: /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?(?![\w.가-힣(])/y,
    cols: /(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\w.가-힣(])/y,
    rows: /(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![\w.])/y,
    func: /([A-Za-z_][\w.]*)\s*\(/y,
    name: /[A-Za-z_가-힣\\][\w.가-힣]*/y,
    op: /<=|>=|<>|[-+*\/^&=<>%(),;{}]/y,
  };
  const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };

  function readRef(s, i) { // 시트 이름을 뺀 참조 부분
    let m;
    if ((m = at(RE.cell, s, i))) {
      const a = { r: +m[4] - 1, c: XL.colIndex(m[2]), ar: !!m[3], ac: !!m[1] };
      const b = m[8] ? { r: +m[8] - 1, c: XL.colIndex(m[6]), ar: !!m[7], ac: !!m[5] } : null;
      if (a.r >= 0 && a.r < MAX_R && a.c < MAX_C && (!b || (b.r >= 0 && b.r < MAX_R && b.c < MAX_C))) return { kind: b ? 'range' : 'cell', a, b, len: m[0].length };
    }
    if ((m = at(RE.cols, s, i))) {
      const a = { r: 0, c: XL.colIndex(m[2]), ac: !!m[1] }, b = { r: MAX_R - 1, c: XL.colIndex(m[4]), ac: !!m[3] };
      if (a.c < MAX_C && b.c < MAX_C) return { kind: 'cols', a, b, len: m[0].length };
    }
    if ((m = at(RE.rows, s, i))) {
      const a = { r: +m[2] - 1, c: 0, ar: !!m[1] }, b = { r: +m[4] - 1, c: MAX_C - 1, ar: !!m[3] };
      if (a.r >= 0 && b.r >= 0 && a.r < MAX_R && b.r < MAX_R) return { kind: 'rows', a, b, len: m[0].length };
    }
    return null;
  }
  // 편집 중인 불완전한 수식도 다룰 수 있게, 모르는 글자는 bad 토큰으로 남긴다.
  function tokenize(s) { // s는 '='로 시작
    const out = []; let i = 1, m;
    while (i < s.length) {
      if ((m = at(RE.ws, s, i))) { i += m[0].length; continue; }
      const p = i; let t = null;
      const ch = s[i];
      if (ch === '"') { m = at(RE.str, s, i); t = m ? { t: 'str', v: m[0].slice(1, -1).replace(/""/g, '"'), len: m[0].length } : { t: 'bad', len: s.length - i }; }
      else if ((m = at(RE.err, s, i))) t = { t: 'err', v: XL.ERR_BY_CODE[m[0].toUpperCase()], len: m[0].length };
      else if ((m = at(RE.sheet, s, i))) {
        const sheet = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2];
        const j = i + m[0].length, ref = readRef(s, j);
        if (ref) { t = { t: 'ref', sheet, ...ref, len: m[0].length + ref.len }; }
        else if ((RE.err.lastIndex = j, m = RE.err.exec(s))) t = { t: 'err', v: E.REF, len: j + m[0].length - i };
        else t = { t: 'bad', len: j - i };
      }
      else if ((m = at(RE.func, s, i))) t = { t: 'func', v: m[1].toUpperCase().replace(/^_XLFN\.(_XLWS\.)?/, ''), len: m[0].length };
      else {
        const ref = readRef(s, i);
        if (ref) t = { t: 'ref', sheet: null, ...ref };
        else if ((m = at(RE.num, s, i))) t = { t: 'num', v: Number(m[0]), len: m[0].length };
        else if ((m = at(RE.name, s, i))) { const u = m[0].toUpperCase(); t = u === 'TRUE' || u === 'FALSE' ? { t: 'bool', v: u === 'TRUE', len: 4 + (u === 'FALSE') } : { t: 'name', v: m[0], len: m[0].length }; }
        else if ((m = at(RE.op, s, i))) t = { t: 'op', v: m[0], len: m[0].length };
        else t = { t: 'bad', len: 1 };
      }
      t.s = p; t.e = p + t.len; out.push(t); i = t.e;
    }
    return out;
  }
  XL.tokenize = tokenize;

  function refText(ref) {
    const C = p => (p.ac ? '$' : '') + XL.colName(p.c), R = p => (p.ar ? '$' : '') + (p.r + 1);
    const pre = ref.sheet != null ? XL.quoteSheet(ref.sheet) + '!' : '';
    if (ref.kind === 'cols') return pre + C(ref.a) + ':' + C(ref.b);
    if (ref.kind === 'rows') return pre + R(ref.a) + ':' + R(ref.b);
    return pre + C(ref.a) + R(ref.a) + (ref.b ? ':' + C(ref.b) + R(ref.b) : '');
  }
  XL.refText = refText;

  // fn(ref) → 새 ref / null(#REF!) / undefined(그대로)
  XL.rewriteRefs = (text, fn) => {
    let out = '', last = 0;
    for (const t of tokenize(text)) {
      if (t.t !== 'ref') continue;
      const n = fn(t);
      if (n === undefined) continue;
      out += text.slice(last, t.s) + (n === null ? '#REF!' : refText(n)); last = t.e;
    }
    return last ? out + text.slice(last) : text;
  };
  XL.shiftFormula = (text, dr, dc) => dr || dc ? XL.rewriteRefs(text, ref => {
    const mv = p => p && { ...p, r: ref.kind === 'cols' || p.ar ? p.r : p.r + dr, c: ref.kind === 'rows' || p.ac ? p.c : p.c + dc };
    const a = mv(ref.a), b = mv(ref.b);
    for (const p of [a, b]) if (p && (p.r < 0 || p.c < 0 || p.r >= MAX_R || p.c >= MAX_C)) return null;
    return { ...ref, a, b };
  }) : text;

  // ---- 구문 분석 ----
  const PREC = { '=': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '<>': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };
  class SyntaxErr extends Error {}
  function parse(text) {
    const T = tokenize(text); let i = 0;
    const deps = []; let volatile = false, unknown = false, depth = 0;
    const isOp = v => T[i] && T[i].t === 'op' && T[i].v === v;
    const fail = m => { throw new SyntaxErr(m); };
    const expect = v => { if (!isOp(v)) fail(`'${v}'가 필요합니다`); i++; };
    function expr(min) {
      if (++depth > 250) fail('수식이 너무 복잡합니다');
      let l = unary();
      while (T[i] && T[i].t === 'op' && PREC[T[i].v] >= min) { const op = T[i++].v; l = { t: 'bin', op, l, r: expr(PREC[op] + 1) }; }
      depth--;
      return l;
    }
    function unary() {
      if (isOp('-') || isOp('+')) {
        const op = T[i++].v;
        if (++depth > 250) fail('수식이 너무 복잡합니다');
        const x = unary(); depth--;
        return op === '-' ? { t: 'neg', x } : x;
      }
      let x = primary();
      while (isOp('%')) { i++; x = { t: 'pct', x }; }
      return x;
    }
    function primary() {
      const t = T[i++];
      if (!t) fail('수식이 끝나지 않았습니다');
      switch (t.t) {
        case 'num': case 'str': case 'bool': case 'err': return { t: 'lit', v: t.v };
        case 'ref': {
          const b = t.b || t.a;
          const d = { sheet: t.sheet, r1: Math.min(t.a.r, b.r), c1: Math.min(t.a.c, b.c), r2: Math.max(t.a.r, b.r), c2: Math.max(t.a.c, b.c) };
          if (t.sheet != null && t.sheet.includes('[')) unknown = true; // 다른 파일 참조: 저장된 값을 쓴다
          deps.push(d); return { t: 'ref', d };
        }
        case 'name': unknown = true; return { t: 'lit', v: E.NAME };
        case 'func': {
          const args = []; const def = XL.F[t.v];
          if (def && def.vol) volatile = true;
          if (!def) unknown = true;
          if (isOp(')')) { i++; }
          else for (;;) {
            if (isOp(',') || isOp(';') || isOp(')')) args.push({ t: 'miss' }); else args.push(expr(1));
            if (isOp(')')) { i++; break; }
            if (isOp(',') || isOp(';')) { i++; if (isOp(')')) { args.push({ t: 'miss' }); i++; break; } } else fail("괄호 ')'가 빠졌거나 쉼표가 필요합니다");
          }
          if (def && (args.length < def.min || args.length > def.max)) fail(`${t.v} 함수의 인수 개수가 맞지 않습니다`);
          return { t: 'fn', name: t.v, def, args };
        }
        case 'op':
          if (t.v === '(') { const x = expr(1); expect(')'); return x; }
          if (t.v === '{') {
            const rows = [[]];
            for (;;) {
              let neg = false; if (isOp('-')) { neg = true; i++; }
              const v = T[i++]; if (!v || !['num', 'str', 'bool', 'err'].includes(v.t)) fail('배열 상수가 잘못되었습니다');
              rows[rows.length - 1].push(neg ? -v.v : v.v);
              if (isOp('}')) { i++; break; }
              if (isOp(',')) i++; else if (isOp(';')) { i++; rows.push([]); } else fail('배열 상수가 잘못되었습니다');
            }
            if (rows.some(r => r.length !== rows[0].length)) fail('배열 상수의 열 개수가 다릅니다');
            return { t: 'lit', v: rows };
          }
      }
      fail('수식을 이해할 수 없습니다');
    }
    const ast = expr(1);
    if (i < T.length) fail('수식을 이해할 수 없습니다');
    return { ast, deps, volatile, unknown };
  }
  const cache = new Map();
  XL.compile = text => { // 문법 오류면 SyntaxErr를 던진다
    let c = cache.get(text);
    if (!c) { c = parse(text); if (cache.size > 100000) cache.clear(); cache.set(text, c); }
    return c;
  };

  // ---- 계산 ----
  class Rng { // 셀 범위. 값은 필요할 때 읽는다.
    constructor(ctx, sheet, r1, c1, r2, c2) {
      this.ctx = ctx; this.sheet = sheet; this.r1 = r1; this.c1 = c1; this.fullR = r2; this.fullC = c2;
      const x = ctx.extent(sheet); // 열·행 전체 참조는 사용 영역까지만
      this.r2 = r2 === MAX_R - 1 ? Math.max(r1, Math.min(r2, x.r)) : r2;
      this.c2 = c2 === MAX_C - 1 ? Math.max(c1, Math.min(c2, x.c)) : c2;
    }
    get rows() { return this.r2 - this.r1 + 1; }
    get cols() { return this.c2 - this.c1 + 1; }
    get(i, j) { return this.ctx.value(this.sheet, this.r1 + i, this.c1 + j); }
  }
  class Arr { constructor(a) { this.a = a; } get rows() { return this.a.length; } get cols() { return this.a[0].length; } get(i, j) { return this.a[i][j]; } }
  const isM = x => x instanceof Rng || x instanceof Arr;
  XL.Rng = Rng;

  const num = v => { // 값 → 숫자. 실패하면 Err를 던진다.
    if (typeof v === 'number') return v;
    if (v == null) return 0;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (v instanceof Err) throw v;
    if (typeof v === 'string') { const n = textToNum(v); if (n != null) return n; }
    throw E.VALUE;
  };
  const textToNum = s => {
    const t = s.trim(); if (!t) return null;
    if (/^[-+]?\d+(\.\d*)?$/.test(t)) return Number(t);
    const p = XL.parseInput(t).v; return typeof p === 'number' ? p : null;
  };
  const str = v => {
    if (v == null) return '';
    if (v instanceof Err) throw v;
    if (typeof v === 'number') return XL.general(v).includes('E') ? String(v).replace('e', 'E') : numText(v);
    return typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v;
  };
  const numText = v => String(Number(v.toPrecision(15)));
  const bool = v => {
    if (typeof v === 'boolean') return v;
    if (v == null) return false;
    if (typeof v === 'number') return v !== 0;
    if (v instanceof Err) throw v;
    if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false;
    throw E.VALUE;
  };
  const guard = f => { try { return f(); } catch (e) { if (e instanceof Err) return e; throw e; } };
  const fin = n => typeof n === 'number' && !isFinite(n) ? E.NUM : n;

  const collator = new Intl.Collator('ko', { sensitivity: 'accent', numeric: false });
  const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : typeof v === 'boolean' ? 2 : 3;
  // 엑셀 순서: 숫자 < 글자 < 논리값. 빈 칸은 상대 타입의 기본값으로 본다.
  function compare(a, b) {
    if (a == null) a = b == null ? 0 : typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
    if (b == null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
    const x = rank(a), y = rank(b);
    if (x !== y) return x - y;
    if (x === 1) return a.toLowerCase() === b.toLowerCase() ? 0 : collator.compare(a, b) || (a.toLowerCase() < b.toLowerCase() ? -1 : 1);
    return a < b ? -1 : a > b ? 1 : 0;
  }
  Object.assign(XL, { compare, rank });

  const r15 = x => Number(x.toPrecision(15));
  function binop(op, a, b) {
    if (a instanceof Err) return a; if (b instanceof Err) return b;
    if (typeof a === 'number' && typeof b === 'number' && a !== b && PREC[op] === 1 && r15(a) === r15(b)) b = a; // 엑셀처럼 15자리까지만 비교
    switch (op) {
      case '&': return guard(() => str(a) + str(b));
      case '=': return compare(a, b) === 0; case '<>': return compare(a, b) !== 0;
      case '<': return compare(a, b) < 0; case '>': return compare(a, b) > 0;
      case '<=': return compare(a, b) <= 0; case '>=': return compare(a, b) >= 0;
    }
    return guard(() => {
      const x = num(a), y = num(b);
      if (op === '+' || op === '-') { // 0.1+0.2-0.3 같은 꼬리 오차 제거
        const r = op === '+' ? x + y : x - y;
        return r !== 0 && Math.abs(r) < Math.abs(x) * 1e-15 ? 0 : fin(r);
      }
      if (op === '*') return fin(x * y);
      if (op === '/') return y === 0 ? E.DIV : fin(x / y);
      if (x === 0 && y === 0) return E.NUM;
      if (x === 0 && y < 0) return E.DIV;
      const r = Math.pow(x, y); return Number.isNaN(r) ? E.NUM : fin(r);
    });
  }
  // 스칼라 함수를 배열 전체에 적용. 한 줄짜리 배열은 늘려서 맞춘다.
  function lift(args, fn) {
    if (!args.some(isM)) return fn(args);
    let R = 1, C = 1;
    for (const a of args) if (isM(a)) { R = Math.max(R, a.rows); C = Math.max(C, a.cols); }
    const pick = (a, i, j) => {
      if (!isM(a)) return a;
      const r = a.rows === 1 ? 0 : i, c = a.cols === 1 ? 0 : j;
      return r < a.rows && c < a.cols ? a.get(r, c) : E.NA;
    };
    if (R === 1 && C === 1) return fn(args.map(a => pick(a, 0, 0)));
    if (R * C > 5e6) return E.VALUE;
    const out = [];
    for (let i = 0; i < R; i++) { const row = []; for (let j = 0; j < C; j++) row.push(fn(args.map(a => pick(a, i, j)))); out.push(row); }
    return new Arr(out);
  }

  function ev(n, ctx) {
    switch (n.t) {
      case 'lit': return Array.isArray(n.v) ? new Arr(n.v) : n.v;
      case 'ref': {
        const d = n.d, sh = d.sheet == null ? ctx.sheet : ctx.getSheet(d.sheet);
        return sh ? new Rng(ctx, sh, d.r1, d.c1, d.r2, d.c2) : E.REF;
      }
      case 'bin': return lift([ev(n.l, ctx), ev(n.r, ctx)], ([a, b]) => binop(n.op, a, b));
      case 'neg': return lift([ev(n.x, ctx)], ([a]) => guard(() => -num(a) || 0));
      case 'pct': return lift([ev(n.x, ctx)], ([a]) => guard(() => num(a) / 100));
      case 'miss': return null;
      case 'fn': {
        const f = n.def; if (!f) return E.NAME;
        try {
          if (f.lazy) return f.fn(n.args, ctx);
          const args = n.args.map(a => ev(a, ctx));
          if (f.scalar) return lift(args, a => {
            if (!f.errOk) for (const x of a) if (x instanceof Err) return x;
            return guard(() => fin(f.fn(...a)));
          });
          if (f.at) { // 값 하나를 받는 자리에 배열이 오면 하나씩 계산한다
            const pos = args.map((a, i) => i).filter(i => f.at(i) && isM(args[i]) && (args[i].rows > 1 || args[i].cols > 1));
            for (const i of pos) { const a = args[i]; if (a instanceof Rng && a.fullR === MAX_R - 1 && a.c1 === a.c2) args[i] = ctx.value(a.sheet, ctx.r, a.c1); } // A:A처럼 열 전체면 같은 행의 값
            const mult = pos.filter(i => isM(args[i]));
            if (mult.length) return lift(mult.map(i => args[i]), v => { const w = [...args]; mult.forEach((i, k) => { w[i] = v[k]; }); return guard(() => { const o = fin(f.fn(w, ctx)); return isM(o) ? o.get(0, 0) : o; }); });
          }
          return fin(f.fn(args, ctx));
        } catch (e) { if (e instanceof Err) return e; throw e; }
      }
    }
  }
  XL.evaluate = (ast, ctx) => {
    let v = ev(ast, ctx);
    if (isM(v)) v = v.rows > 0 && v.cols > 0 ? v.get(0, 0) : null;
    return v == null ? 0 : v;
  };

  // ---- 함수 등록 도우미 ----
  const F = XL.F = Object.create(null);
  const S = (names, min, max, fn, o) => names.split(' ').forEach(n => { F[n] = { min, max, fn, scalar: true, ...o }; });
  const A = (names, min, max, fn, o) => names.split(' ').forEach(n => { F[n] = { min, max, fn, ...o }; });
  const L = (names, min, max, fn) => A(names, min, max, fn, { lazy: true });
  const one = x => { if (isM(x)) x = x.get(0, 0); if (x instanceof Err) throw x; return x; };
  const n1 = (x, d) => { x = one(x); return x == null && d !== undefined ? d : num(x); };
  function each(x, f) { if (isM(x)) for (let i = 0; i < x.rows; i++) for (let j = 0; j < x.cols; j++) f(x.get(i, j), i, j); else f(x, 0, 0); }
  const nums = args => { // 범위 안의 글자·논리값은 무시, 직접 쓴 값은 변환
    const out = [];
    for (const a of args) if (isM(a)) each(a, v => { if (typeof v === 'number') out.push(v); else if (v instanceof Err) throw v; }); else out.push(num(a));
    return out;
  };
  const sum = a => { let s = 0, c = 0; for (const x of a) { const y = x - c, t = s + y; c = (t - s) - y; s = t; } return isFinite(s) ? s : a.reduce((p, q) => p + q, 0); };
  const mean = a => { if (!a.length) throw E.DIV; return sum(a) / a.length; };
  const variance = (a, p) => { const n = a.length - (p ? 0 : 1); if (n <= 0) throw E.DIV; const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / n; };
  const median = a => { if (!a.length) throw E.NUM; a = [...a].sort((x, y) => x - y); const h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
  const max = a => { let m = -Infinity; for (const x of a) if (x > m) m = x; return a.length ? m : 0; };
  const min = a => { let m = Infinity; for (const x of a) if (x < m) m = x; return a.length ? m : 0; };
  const AN = (n, fn) => A(n, 1, 255, a => fn(nums(a)));

  AN('SUM', sum); AN('AVERAGE', mean); AN('MAX', max); AN('MIN', min); AN('MEDIAN', median);
  AN('PRODUCT', a => a.length ? a.reduce((x, y) => x * y, 1) : 0);
  AN('STDEV STDEV.S', a => Math.sqrt(variance(a))); AN('STDEVP STDEV.P', a => Math.sqrt(variance(a, 1)));
  AN('VAR VAR.S', a => variance(a)); AN('VARP VAR.P', a => variance(a, 1));
  AN('SUMSQ', a => sum(a.map(x => x * x)));
  AN('MODE MODE.SNGL', a => { const m = new Map(); let b = null, k = 1; for (const x of a) m.set(x, (m.get(x) || 0) + 1); for (const [x, c] of m) if (c > k) { k = c; b = x; } if (b == null) throw E.NA; return b; });
  A('COUNT', 1, 255, args => { let n = 0; for (const a of args) if (isM(a)) each(a, v => { if (typeof v === 'number') n++; }); else if (typeof a === 'number' || typeof a === 'boolean' || (typeof a === 'string' && textToNum(a) != null)) n++; return n; });
  A('COUNTA', 1, 255, args => { let n = 0; for (const a of args) if (isM(a)) each(a, v => { if (v != null) n++; }); else n++; return n; });
  A('COUNTBLANK', 1, 1, ([a]) => { // 열 전체 참조도 전체 칸 기준으로 센다
    let n = 0, t = 0; each(a, v => { t++; if (v != null && v !== '') n++; });
    return (a instanceof Rng ? (a.fullR - a.r1 + 1) * (a.fullC - a.c1 + 1) : t) - n;
  });
  const kth = (a, k, dir) => { a = nums([a]).sort((x, y) => dir * (x - y)); k = Math.ceil(n1(k)); if (k < 1 || k > a.length) throw E.NUM; return a[k - 1]; };
  A('LARGE', 2, 2, ([a, k]) => kth(a, k, -1)); A('SMALL', 2, 2, ([a, k]) => kth(a, k, 1));
  A('RANK RANK.EQ', 2, 3, ([x, a, o]) => { const v = n1(x), asc = o != null && n1(o) !== 0, ns = nums([a]); if (!ns.includes(v)) throw E.NA; return 1 + ns.filter(y => asc ? y < v : y > v).length; });
  A('PERCENTILE PERCENTILE.INC', 2, 2, ([a, k]) => pctl(nums([a]), n1(k)));
  A('QUARTILE QUARTILE.INC', 2, 2, ([a, k]) => pctl(nums([a]), Math.trunc(n1(k)) / 4));
  const pctl = (a, k) => { if (!a.length || k < 0 || k > 1) throw E.NUM; a.sort((x, y) => x - y); const p = k * (a.length - 1), f = Math.floor(p); return a[f] + (p - f) * ((a[f + 1] ?? a[f]) - a[f]); };
  A('SUBTOTAL', 2, 255, ([k, ...a], ctx) => {
    k = n1(k); const hid = k > 100; k %= 100; const names = [, 'AVERAGE', 'COUNT', 'COUNTA', 'MAX', 'MIN', 'PRODUCT', 'STDEV', 'STDEVP', 'SUM', 'VAR', 'VARP'];
    if (!names[k]) throw E.VALUE;
    const vals = [];
    for (const r of a) { if (!(r instanceof Rng)) throw E.VALUE; for (let i = 0; i < r.rows; i++) { if (ctx.rowHidden(r.sheet, r.r1 + i, hid)) continue; for (let j = 0; j < r.cols; j++) if (!ctx.isSubtotal(r.sheet, r.r1 + i, r.c1 + j)) vals.push(r.get(i, j)); } }
    return F[names[k]].fn([new Arr([vals.length ? vals : [null]])], ctx);
  });
  A('SUMPRODUCT', 1, 255, args => {
    const m = args.map(a => isM(a) ? a : new Arr([[a]])); const { rows: R, cols: C } = m[0];
    if (m.some(x => x.rows !== R || x.cols !== C)) throw E.VALUE;
    let s = 0;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { let p = 1; for (const x of m) { const v = x.get(i, j); if (v instanceof Err) throw v; p *= typeof v === 'number' ? v : 0; } s += p; }
    return s;
  });

  // 조건 (">=10", "사과*", 값)
  function wild(s) { let re = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '~' && /[*?~]/.test(s[i + 1] || '')) re += '\\' + s[++i]; else re += c === '*' ? '[\\s\\S]*' : c === '?' ? '[\\s\\S]' : c.replace(/[.+^${}()|[\]\\\/]/g, '\\$&'); } return re; }
  function criterion(c) {
    if (isM(c)) c = c.get(0, 0);
    if (c instanceof Err) return v => v instanceof Err && v.code === c.code;
    if (c == null) c = 0;
    if (typeof c !== 'string') return v => typeof v === typeof c && v === c;
    const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(c), op = m[1] || '=', t = m[2];
    if (t === '') return op === '<>' ? v => v != null : m[1] === '=' ? v => v == null : op === '=' ? v => v == null || v === '' : () => false;
    const b = /^(true|false)$/i.test(t) ? /^true$/i.test(t) : null, n = b == null ? textToNum(t) : null;
    if (op === '=' || op === '<>') {
      let eq;
      if (n != null) eq = v => v === n || (typeof v === 'string' && v !== '' && textToNum(v) === n);
      else if (b != null) eq = v => v === b;
      else { const re = new RegExp('^' + wild(t) + '$', 'i'); eq = v => typeof v === 'string' && re.test(v); }
      return op === '=' ? eq : v => !eq(v);
    }
    const x = n != null ? n : b != null ? b : t;
    return v => { if (v == null || typeof v !== typeof x) return false; const k = compare(v, x); return op === '<' ? k < 0 : op === '>' ? k > 0 : op === '<=' ? k <= 0 : k >= 0; };
  }
  function pickIfs(target, pairs) {
    const r0 = pairs[0]; if (!isM(r0)) throw E.VALUE;
    let R = r0.rows, C = r0.cols; const tests = [];
    for (let i = 0; i < pairs.length; i += 2) {
      const r = pairs[i]; if (!isM(r) || pairs[i + 1] === undefined) throw E.VALUE;
      if (r instanceof Rng && r0 instanceof Rng ? (r.fullR - r.r1 !== r0.fullR - r0.r1 || r.fullC - r.c1 !== r0.fullC - r0.c1) : (r.rows !== R || r.cols !== C)) throw E.VALUE;
      R = Math.max(R, r.rows); C = Math.max(C, r.cols); tests.push([r, criterion(pairs[i + 1])]);
    }
    const out = [], get = (m, i, j) => m instanceof Rng || (i < m.rows && j < m.cols) ? m.get(i, j) : null;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (tests.every(([r, t]) => t(get(r, i, j)))) out.push(target ? get(target, i, j) : 1);
    return out;
  }
  const onlyNums = a => a.filter(v => { if (v instanceof Err) throw v; return typeof v === 'number'; });
  A('COUNTIF COUNTIFS', 2, 255, a => pickIfs(null, a).length);
  A('SUMIF', 2, 3, ([r, c, s]) => sum(onlyNums(pickIfs(s || r, [r, c]))));
  A('AVERAGEIF', 2, 3, ([r, c, s]) => mean(onlyNums(pickIfs(s || r, [r, c]))));
  A('SUMIFS', 3, 255, ([s, ...p]) => sum(onlyNums(pickIfs(s, p))));
  A('AVERAGEIFS', 3, 255, ([s, ...p]) => mean(onlyNums(pickIfs(s, p))));
  A('MAXIFS', 3, 255, ([s, ...p]) => max(onlyNums(pickIfs(s, p))));
  A('MINIFS', 3, 255, ([s, ...p]) => min(onlyNums(pickIfs(s, p))));

  // 수학
  const M1 = (n, f) => S(n, 1, 1, x => f(num(x)));
  M1('ABS', Math.abs); M1('INT', Math.floor); M1('SIGN', Math.sign); M1('EXP', Math.exp);
  M1('SIN', Math.sin); M1('COS', Math.cos); M1('TAN', Math.tan); M1('ATAN', Math.atan);
  M1('RADIANS', x => x * Math.PI / 180); M1('DEGREES', x => x * 180 / Math.PI);
  M1('ASIN', x => Math.abs(x) > 1 ? E.NUM : Math.asin(x)); M1('ACOS', x => Math.abs(x) > 1 ? E.NUM : Math.acos(x));
  M1('SQRT', x => x < 0 ? E.NUM : Math.sqrt(x)); M1('LN', x => x <= 0 ? E.NUM : Math.log(x)); M1('LOG10', x => x <= 0 ? E.NUM : Math.log10(x));
  M1('FACT', x => { x = Math.floor(x); if (x < 0 || x > 170) return E.NUM; let r = 1; for (let i = 2; i <= x; i++) r *= i; return r; });
  M1('EVEN', x => { const r = Math.ceil(Math.abs(x) / 2) * 2; return x < 0 ? -r : r; });
  M1('ODD', x => { const a = Math.abs(x), r = a <= 1 ? 1 : Math.ceil((a - 1) / 2) * 2 + 1; return x < 0 ? -r : r; });
  S('LOG', 1, 2, (x, b) => { x = num(x); b = b === undefined ? 10 : num(b); return x <= 0 || b <= 0 ? E.NUM : b === 1 ? E.DIV : b === 10 ? Math.log10(x) : Math.log(x) / Math.log(b); });
  S('ATAN2', 2, 2, (x, y) => num(x) === 0 && num(y) === 0 ? E.DIV : Math.atan2(num(y), num(x)));
  S('POWER', 2, 2, (a, b) => binop('^', a, b));
  S('MOD', 2, 2, (a, b) => { a = num(a); b = num(b); if (!b) return E.DIV; const r = a - b * Math.floor(a / b); return Math.abs(r) < Math.abs(b) * 1e-14 || Math.abs(r - b) < Math.abs(b) * 1e-14 ? 0 : r; });
  S('QUOTIENT', 2, 2, (a, b) => num(b) === 0 ? E.DIV : Math.trunc(num(a) / num(b)));
  const dig = d => Math.max(-20, Math.min(20, Math.trunc(d === undefined ? 0 : num(d))));
  S('ROUND', 1, 2, (x, d) => XL.round(num(x), dig(d)));
  const rdir = up => (x, d) => {
    x = num(x); d = dig(d); if (!x) return 0; const [m, e = '0'] = Math.abs(x).toPrecision(15).split('e');
    const y = Number(m + 'e' + (+e + d)), r = Number((up ? Math.ceil(y) : Math.floor(y)) + 'e' + -d); return x < 0 ? -r || 0 : r;
  };
  S('ROUNDUP', 1, 2, rdir(true)); S('ROUNDDOWN TRUNC', 1, 2, rdir(false));
  S('CEILING CEILING.MATH', 1, 2, (x, s) => { x = num(x); s = s === undefined ? 1 : num(s); return s === 0 ? 0 : x > 0 && s < 0 ? E.NUM : XL.round(Math.ceil(XL.round(x / s, 10)) * s, 12); });
  S('FLOOR FLOOR.MATH', 1, 2, (x, s) => { x = num(x); s = s === undefined ? 1 : num(s); return s === 0 ? E.DIV : x > 0 && s < 0 ? E.NUM : XL.round(Math.floor(XL.round(x / s, 10)) * s, 12); });
  S('MROUND', 2, 2, (x, s) => { x = num(x); s = num(s); return s === 0 ? 0 : x * s < 0 ? E.NUM : XL.round(Math.round(XL.round(x / s, 10)) * s, 12); });
  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  const ints = a => a.map(x => { x = Math.trunc(x); if (x < 0) throw E.NUM; return x; });
  AN('GCD', a => ints(a).reduce(gcd, 0)); AN('LCM', a => ints(a).reduce((x, y) => x && y ? x / gcd(x, y) * y : 0, 1));
  S('COMBIN', 2, 2, (n, k) => { n = Math.trunc(num(n)); k = Math.trunc(num(k)); if (k < 0 || n < k) return E.NUM; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); });
  A('PI', 0, 0, () => Math.PI);
  A('RAND', 0, 0, () => Math.random(), { vol: true });
  S('RANDBETWEEN', 2, 2, (a, b) => { a = Math.ceil(num(a)); b = Math.floor(num(b)); return b < a ? E.NUM : a + Math.floor(Math.random() * (b - a + 1)); }, { vol: true });

  // 논리·정보
  L('IF', 2, 3, (n, ctx) => {
    const c = ev(n[0], ctx);
    if (isM(c) && (c.rows > 1 || c.cols > 1)) return lift([c, ev(n[1], ctx), n[2] ? ev(n[2], ctx) : false], ([q, a, b]) => q instanceof Err ? q : guard(() => bool(q) ? a : b));
    return bool(one(c)) ? ev(n[1], ctx) : n[2] ? ev(n[2], ctx) : false;
  });
  L('IFS', 2, 254, (n, ctx) => { for (let i = 0; i + 1 < n.length; i += 2) if (bool(one(ev(n[i], ctx)))) return ev(n[i + 1], ctx); return E.NA; });
  const ifErr = test => (n, ctx) => {
    const v = ev(n[0], ctx);
    if (isM(v) && (v.rows > 1 || v.cols > 1)) return lift([v, ev(n[1], ctx)], ([a, b]) => test(a) ? b : a);
    return test(isM(v) ? v.get(0, 0) : v) ? ev(n[1], ctx) : v;
  };
  L('IFERROR', 2, 2, ifErr(v => v instanceof Err)); L('IFNA', 2, 2, ifErr(v => v === E.NA));
  L('SWITCH', 3, 254, (n, ctx) => { const v = one(ev(n[0], ctx)); let i = 1; for (; i + 1 < n.length; i += 2) if (compare(v, one(ev(n[i], ctx))) === 0) return ev(n[i + 1], ctx); return i < n.length ? ev(n[i], ctx) : E.NA; });
  L('CHOOSE', 2, 254, (n, ctx) => { const k = Math.trunc(n1(ev(n[0], ctx))); return k >= 1 && k < n.length ? ev(n[k], ctx) : E.VALUE; });
  const bools = args => { const o = []; for (const a of args) if (isM(a)) each(a, v => { if (v instanceof Err) throw v; if (typeof v === 'boolean' || typeof v === 'number') o.push(!!v); }); else o.push(bool(a)); if (!o.length) throw E.VALUE; return o; };
  A('AND', 1, 255, a => bools(a).every(Boolean)); A('OR', 1, 255, a => bools(a).some(Boolean)); A('XOR', 1, 255, a => bools(a).filter(Boolean).length % 2 === 1);
  S('NOT', 1, 1, x => !bool(x)); A('TRUE', 0, 0, () => true); A('FALSE', 0, 0, () => false); A('NA', 0, 0, () => E.NA);
  const IS = (n, f) => S(n, 1, 1, f, { errOk: true });
  IS('ISBLANK', v => v == null); IS('ISNUMBER', v => typeof v === 'number'); IS('ISTEXT', v => typeof v === 'string'); IS('ISNONTEXT', v => typeof v !== 'string');
  IS('ISLOGICAL', v => typeof v === 'boolean'); IS('ISERROR', v => v instanceof Err); IS('ISERR', v => v instanceof Err && v !== E.NA); IS('ISNA', v => v === E.NA);
  S('ISEVEN', 1, 1, v => Math.trunc(num(v)) % 2 === 0); S('ISODD', 1, 1, v => Math.trunc(num(v)) % 2 !== 0);
  S('N', 1, 1, v => typeof v === 'number' ? v : v === true ? 1 : 0);

  // 찾기·참조
  const asM = x => { if (x instanceof Err) throw x; return isM(x) ? x : new Arr([[x]]); };
  const same = (a, b) => a != null && !(a instanceof Err) && rank(a) === rank(b) && compare(a, b) === 0;
  const finder = v => { if (typeof v === 'string' && /[*?~]/.test(v)) { const re = new RegExp('^' + wild(v) + '$', 'i'); return x => typeof x === 'string' && re.test(x); } if (v == null) v = 0; return x => same(x, v); };
  function approx(get, n, v) { // 오름차순 자료에서 v 이하의 마지막 위치
    if (v == null) v = 0;
    let lo = 0, hi = n - 1, best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1; let k = mid, x = get(k);
      while (k > lo && (x == null || x instanceof Err || rank(x) !== rank(v))) x = get(--k);
      if (x == null || x instanceof Err || rank(x) !== rank(v)) { lo = mid + 1; continue; }
      if (compare(x, v) <= 0) { best = Math.max(best, k); lo = mid + 1; } else hi = k - 1;
    }
    return best;
  }
  const look = horiz => ([v, t, k, ap]) => {
    v = one(v); t = asM(t); k = Math.trunc(n1(k)); const N = horiz ? t.cols : t.rows, W = horiz ? t.rows : t.cols;
    if (k < 1) throw E.VALUE; if (k > W) throw E.REF;
    const get = i => horiz ? t.get(0, i) : t.get(i, 0); let p = -1;
    if (ap === undefined || bool(one(ap))) p = approx(get, N, v); else { const f = finder(v); for (let i = 0; i < N; i++) if (f(get(i))) { p = i; break; } }
    if (p < 0) throw E.NA; return horiz ? t.get(k - 1, p) : t.get(p, k - 1);
  };
  A('VLOOKUP', 3, 4, look(false)); A('HLOOKUP', 3, 4, look(true));
  const line = m => { m = asM(m); if (m.rows > 1 && m.cols > 1) throw E.NA; return { n: Math.max(m.rows, m.cols), get: m.rows > 1 ? i => m.get(i, 0) : i => m.get(0, i) }; };
  A('MATCH', 2, 3, ([v, a, t]) => {
    v = one(v); const l = line(a); t = t === undefined ? 1 : n1(t); let p = -1;
    if (t === 0) { const f = finder(v); for (let i = 0; i < l.n; i++) if (f(l.get(i))) { p = i; break; } }
    else if (t > 0) p = approx(l.get, l.n, v);
    else for (let i = 0; i < l.n; i++) { const x = l.get(i); if (x == null || rank(x) !== rank(v)) continue; if (compare(x, v) >= 0) p = i; else break; }
    if (p < 0) throw E.NA; return p + 1;
  });
  const sub = (m, r1, c1, r2, c2) => {
    if (m instanceof Rng) return new Rng(m.ctx, m.sheet, m.r1 + r1, m.c1 + c1, m.r1 + r2, m.c1 + c2);
    const o = []; for (let i = r1; i <= r2; i++) { const w = []; for (let j = c1; j <= c2; j++) w.push(m.get(i, j)); o.push(w); } return new Arr(o);
  };
  A('INDEX', 2, 3, ([m, r, c]) => {
    m = asM(m); r = Math.trunc(n1(r, 0)); const R = m instanceof Rng ? m.fullR - m.r1 + 1 : m.rows, C = m instanceof Rng ? m.fullC - m.c1 + 1 : m.cols;
    if (c === undefined) { if (R === 1 && C > 1) { c = r; r = 1; } else c = C === 1 ? 1 : 0; } else c = Math.trunc(n1(c, 0));
    if (r < 0 || c < 0) throw E.VALUE; if (r > R || c > C) throw E.REF;
    return sub(m, r ? r - 1 : 0, c ? c - 1 : 0, (r || m.rows) - 1, (c || m.cols) - 1);
  });
  A('XLOOKUP', 3, 6, ([v, a, ret, nf, mode, dir]) => {
    v = one(v); const l = line(a); ret = asM(ret); a = asM(a); mode = mode == null ? 0 : n1(mode); dir = dir == null ? 1 : n1(dir);
    const vert = a.rows > 1 || (a.cols === 1 && ret.rows === 1 ? false : a.cols === 1); let p = -1;
    const f = mode === 2 ? finder(v) : x => same(x, v == null ? 0 : v);
    const idx = Array.from({ length: l.n }, (_, i) => i); if (dir < 0) idx.reverse();
    for (const i of idx) if (f(l.get(i))) { p = i; break; }
    if (p < 0 && (mode === 1 || mode === -1)) { let best; for (const i of idx) { const x = l.get(i); if (x == null || x instanceof Err || rank(x) !== rank(v)) continue; const k = compare(x, v) * mode; if (k > 0 && (p < 0 || compare(x, best) * mode < 0)) { p = i; best = x; } } }
    if (p < 0) { if (nf == null) throw E.NA; return nf; }
    return vert ? sub(ret, p, 0, p, ret.cols - 1) : sub(ret, 0, p, ret.rows - 1, p);
  });
  A('LOOKUP', 2, 3, ([v, a, b]) => {
    v = one(v); a = asM(a); let get, n, res;
    if (b === undefined && a.rows > 1 && a.cols > 1) { const h = a.cols > a.rows; n = h ? a.cols : a.rows; get = i => h ? a.get(0, i) : a.get(i, 0); res = i => h ? a.get(a.rows - 1, i) : a.get(i, a.cols - 1); }
    else { const l = line(a), q = b === undefined ? l : line(b); n = l.n; get = l.get; res = q.get; }
    const p = approx(get, n, v); if (p < 0) throw E.NA; return res(p);
  });
  const refArg = x => { if (x instanceof Err) throw x; if (!(x instanceof Rng)) throw E.VALUE; return x; };
  A('ROW', 0, 1, ([x], ctx) => { if (x === undefined) return ctx.r + 1; x = refArg(x); return x.rows > 1 ? new Arr(Array.from({ length: x.rows }, (_, i) => [x.r1 + i + 1])) : x.r1 + 1; });
  A('COLUMN', 0, 1, ([x], ctx) => { if (x === undefined) return ctx.c + 1; x = refArg(x); return x.cols > 1 ? new Arr([Array.from({ length: x.cols }, (_, i) => x.c1 + i + 1)]) : x.c1 + 1; });
  A('ROWS', 1, 1, ([x]) => x instanceof Rng ? x.fullR - x.r1 + 1 : asM(x).rows); A('COLUMNS', 1, 1, ([x]) => x instanceof Rng ? x.fullC - x.c1 + 1 : asM(x).cols);
  A('INDIRECT', 1, 2, ([x], ctx) => {
    const t = tokenize('=' + str(one(x))); if (t.length !== 1 || t[0].t !== 'ref') throw E.REF;
    const { sheet, a } = t[0], b = t[0].b || a, sh = sheet == null ? ctx.sheet : ctx.getSheet(sheet); if (!sh) throw E.REF;
    return new Rng(ctx, sh, Math.min(a.r, b.r), Math.min(a.c, b.c), Math.max(a.r, b.r), Math.max(a.c, b.c));
  }, { vol: true });
  A('OFFSET', 3, 5, ([x, r, c, h, w], ctx) => {
    x = refArg(x); const r1 = x.r1 + Math.trunc(n1(r)), c1 = x.c1 + Math.trunc(n1(c)); h = h == null ? x.rows : Math.trunc(n1(h)); w = w == null ? x.cols : Math.trunc(n1(w));
    if (h < 1 || w < 1 || r1 < 0 || c1 < 0 || r1 + h > MAX_R || c1 + w > MAX_C) throw E.REF; return new Rng(ctx, x.sheet, r1, c1, r1 + h - 1, c1 + w - 1);
  }, { vol: true });
  A('TRANSPOSE', 1, 1, ([m]) => { m = asM(m); return new Arr(Array.from({ length: m.cols }, (_, j) => Array.from({ length: m.rows }, (_, i) => m.get(i, j)))); });

  // 글자
  const cap = s => { if (s.length > 32767) throw E.VALUE; return s; };
  const cnt = (x, d) => { x = x === undefined ? d : Math.trunc(num(x)); if (x < 0) throw E.VALUE; return x; };
  const joinAll = args => { let s = ''; for (const a of args) each(a, v => { s += str(v); }); return cap(s); };
  A('CONCAT CONCATENATE', 1, 255, joinAll);
  A('TEXTJOIN', 3, 255, ([d, skip, ...a]) => { d = str(one(d)); skip = bool(one(skip)); const o = []; for (const x of a) each(x, v => { const s = str(v); if (s !== '' || !skip) o.push(s); }); return cap(o.join(d)); });
  S('LEFT', 1, 2, (s, n) => str(s).slice(0, cnt(n, 1))); S('RIGHT', 1, 2, (s, n) => { n = cnt(n, 1); return n ? str(s).slice(-n) : ''; });
  S('MID', 3, 3, (s, p, n) => { p = Math.trunc(num(p)); if (p < 1) return E.VALUE; return str(s).slice(p - 1, p - 1 + cnt(n)); });
  S('LEN', 1, 1, s => str(s).length); S('UPPER', 1, 1, s => str(s).toUpperCase()); S('LOWER', 1, 1, s => str(s).toLowerCase());
  S('PROPER', 1, 1, s => str(s).toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, a, b) => a + b.toUpperCase()));
  S('TRIM', 1, 1, s => str(s).replace(/ +/g, ' ').replace(/^ | $/g, '')); S('CLEAN', 1, 1, s => str(s).replace(/[\x00-\x1f]/g, ''));
  S('SUBSTITUTE', 3, 4, (s, a, b, k) => { s = str(s); a = str(a); b = str(b); if (!a) return s; if (k === undefined) return cap(s.split(a).join(b)); k = Math.trunc(num(k)); if (k < 1) return E.VALUE; let i = -1; while (k-- > 0) { i = s.indexOf(a, i + 1); if (i < 0) return s; } return s.slice(0, i) + b + s.slice(i + a.length); });
  S('REPLACE', 4, 4, (s, p, n, t) => { s = str(s); p = Math.trunc(num(p)); if (p < 1) return E.VALUE; return s.slice(0, p - 1) + str(t) + s.slice(p - 1 + cnt(n)); });
  S('FIND', 2, 3, (a, s, p) => { p = p === undefined ? 1 : num(p); const i = p < 1 ? -1 : str(s).indexOf(str(a), p - 1); return i < 0 ? E.VALUE : i + 1; });
  S('SEARCH', 2, 3, (a, s, p) => { p = p === undefined ? 1 : Math.trunc(num(p)); if (p < 1) return E.VALUE; const m = new RegExp(wild(str(a)).replace(/\[\\s\\S\]\*/g, '[\\s\\S]*?'), 'i').exec(str(s).slice(p - 1)); return m ? m.index + p : E.VALUE; });
  S('TEXT', 2, 2, (v, f) => { if (typeof v === 'string') { const n = textToNum(v); if (n != null) v = n; } return XL.formatValue(v == null ? 0 : v, str(f)).text; });
  S('VALUE', 1, 1, v => num(v)); S('REPT', 2, 2, (s, n) => { s = str(s); n = cnt(n); if (s.length * n > 32767) return E.VALUE; return s.repeat(n); });
  S('EXACT', 2, 2, (a, b) => str(a) === str(b)); S('CHAR UNICHAR', 1, 1, n => { n = Math.trunc(num(n)); return n < 1 || n > 0x10ffff ? E.VALUE : String.fromCodePoint(n); }); S('CODE UNICODE', 1, 1, s => str(s) ? str(s).codePointAt(0) : E.VALUE);

  // 날짜
  const D = x => { const v = num(x); if (v < 0 || v >= 2958466) throw E.NUM; return XL.serialToParts(v); };
  const sd = n => n < 0 || n >= 2958466 ? E.NUM : n;
  A('TODAY', 0, 0, () => Math.floor(XL.nowSerial()), { vol: true }); A('NOW', 0, 0, () => XL.nowSerial(), { vol: true });
  S('DATE', 3, 3, (y, m, d) => { y = Math.trunc(num(y)); if (y < 0 || y > 9999) return E.NUM; if (y < 1900) y += 1900; return sd(XL.dateToSerial(y, Math.trunc(num(m)), Math.trunc(num(d)))); });
  S('TIME', 3, 3, (h, m, s) => { const t = (Math.trunc(num(h)) * 3600 + Math.trunc(num(m)) * 60 + Math.trunc(num(s))) / 86400; return t < 0 ? E.NUM : t % 1; });
  S('YEAR', 1, 1, x => D(x).y); S('MONTH', 1, 1, x => D(x).m); S('DAY', 1, 1, x => D(x).d); S('HOUR', 1, 1, x => D(x).hh); S('MINUTE', 1, 1, x => D(x).mi); S('SECOND', 1, 1, x => D(x).ss);
  S('WEEKDAY', 1, 2, (x, t) => { const w = D(x).wd; t = t === undefined ? 1 : num(t); return t === 1 || t === 17 ? w + 1 : t === 2 || t === 11 ? (w + 6) % 7 + 1 : t === 3 ? (w + 6) % 7 : t >= 12 && t <= 16 ? (w - (t - 10) + 7) % 7 + 1 : E.NUM; });
  S('WEEKNUM', 1, 2, (x, t) => { const p = D(x), j = XL.dateToSerial(p.y, 1, 1), w = XL.serialToParts(j).wd, k = t === undefined ? 1 : num(t); if (k === 21) return F.ISOWEEKNUM.fn(x); const st = k === 1 || k === 17 ? 0 : k === 2 ? 1 : k >= 11 && k <= 16 ? k - 10 : -1; if (st < 0) return E.NUM; const off = (w - st + 7) % 7; return Math.floor((Math.floor(num(x)) - j + off) / 7) + 1; });
  S('ISOWEEKNUM', 1, 1, x => { const v = Math.floor(num(x)), th = v - (D(v).wd + 6) % 7 + 3; return Math.floor((th - XL.dateToSerial(D(th).y, 1, 1)) / 7) + 1; });
  S('DATEVALUE', 1, 1, x => { const v = typeof x === 'string' ? textToNum(x) : null; return v == null ? E.VALUE : Math.floor(v); }); S('TIMEVALUE', 1, 1, x => { const v = typeof x === 'string' ? textToNum(x) : null; return v == null ? E.VALUE : v % 1; });
  const addM = (x, n) => { const p = D(x), last = XL.serialToParts(XL.dateToSerial(p.y, p.m + n + 1, 0)); return sd(XL.dateToSerial(last.y, last.m, Math.min(p.d, last.d))); };
  S('EDATE', 2, 2, (x, n) => addM(x, Math.trunc(num(n)))); S('EOMONTH', 2, 2, (x, n) => { const p = D(x); return sd(XL.dateToSerial(p.y, p.m + Math.trunc(num(n)) + 1, 0)); });
  S('DAYS', 2, 2, (a, b) => Math.floor(num(a)) - Math.floor(num(b)));
  S('DATEDIF', 3, 3, (a, b, u) => {
    a = Math.floor(num(a)); b = Math.floor(num(b)); if (a > b) return E.NUM; const p = D(a), q = D(b); const mo = (q.y - p.y) * 12 + q.m - p.m - (q.d < p.d ? 1 : 0);
    switch (str(u).toUpperCase()) { case 'D': return b - a; case 'M': return mo; case 'Y': return Math.floor(mo / 12); case 'YM': return mo % 12; case 'MD': return b - addM(a, mo); case 'YD': return b - addM(a, Math.floor(mo / 12) * 12); } return E.NUM;
  });
  const hol = h => new Set(h === undefined ? [] : nums([h]).map(Math.floor)); const we = d => { const w = XL.serialToParts(d).wd; return w === 0 || w === 6; };
  A('NETWORKDAYS', 2, 3, ([a, b, h]) => { a = Math.floor(n1(a)); b = Math.floor(n1(b)); D(a); D(b); const H = hol(h), s = a <= b ? 1 : -1; let n = 0; for (let d = a; s > 0 ? d <= b : d >= b; d += s) if (!we(d) && !H.has(d)) n += s; return n; });
  A('WORKDAY', 2, 3, ([a, n, h]) => { let d = Math.floor(n1(a)); n = Math.trunc(n1(n)); const H = hol(h), s = Math.sign(n); while (n) { d += s; if (d < 0 || d > 2958465) throw E.NUM; if (!we(d) && !H.has(d)) n -= s; } return d; });

  // 재무
  const fv = (r, n, p, pv, t) => r === 0 ? -(pv + p * n) : -(pv * (1 + r) ** n + p * (1 + r * t) * ((1 + r) ** n - 1) / r);
  const o0 = x => x == null ? 0 : num(x);
  S('PMT', 3, 5, (r, n, pv, f, t) => { r = num(r); n = num(n); pv = num(pv); f = o0(f); t = o0(t); if (!n) return E.NUM; if (!r) return -(pv + f) / n; const q = (1 + r) ** n; return -(pv * q + f) * r / ((1 + r * t) * (q - 1)); });
  S('FV', 3, 5, (r, n, p, pv, t) => fv(num(r), num(n), num(p), o0(pv), o0(t)));
  S('PV', 3, 5, (r, n, p, f, t) => { r = num(r); n = num(n); p = num(p); f = o0(f); t = o0(t); if (!r) return -(f + p * n); const q = (1 + r) ** n; return -(f + p * (1 + r * t) * (q - 1) / r) / q; });
  S('NPER', 3, 5, (r, p, pv, f, t) => { r = num(r); p = num(p); pv = num(pv); f = o0(f); t = o0(t); if (!r) return p ? -(pv + f) / p : E.NUM; const z = p * (1 + r * t) / r, q = (z - f) / (z + pv); return q > 0 ? Math.log(q) / Math.log(1 + r) : E.NUM; });
  const solve = (f, g) => { let x = g; for (let i = 0; i < 100; i++) { const y = f(x), d = (f(x + 1e-6) - y) / 1e-6; if (!isFinite(y) || !d) break; const nx = Math.max(-0.9999, x - y / d); if (Math.abs(nx - x) < 1e-11) return nx; x = nx; } throw E.NUM; };
  S('RATE', 3, 6, (n, p, pv, f, t, g) => { n = num(n); p = num(p); pv = num(pv); f = o0(f); t = o0(t); return solve(r => fv(r, n, p, pv, t) - f, g == null ? 0.1 : num(g)); });
  A('NPV', 2, 255, ([r, ...a]) => { r = n1(r); return sum(nums(a).map((v, i) => v / (1 + r) ** (i + 1))); });
  A('IRR', 1, 2, ([a, g]) => { const v = nums([a]); if (!v.some(x => x > 0) || !v.some(x => x < 0)) throw E.NUM; return solve(r => sum(v.map((x, i) => x / (1 + r) ** i)), g === undefined ? 0.1 : n1(g)); });

  for (const [names, at] of [['COUNTIF COUNTIFS', i => i % 2 === 1], ['SUMIF AVERAGEIF', i => i === 1], ['SUMIFS AVERAGEIFS MAXIFS MINIFS', i => i >= 2 && i % 2 === 0], ['LARGE SMALL PERCENTILE PERCENTILE.INC QUARTILE QUARTILE.INC', i => i === 1], ['RANK RANK.EQ VLOOKUP HLOOKUP MATCH XLOOKUP LOOKUP', i => i === 0]]) for (const n of names.split(' ')) F[n].at = at;

  // 엑셀에서 배열 수식으로 저장해야 같은 결과가 나오는지
  XL.needsArray = ast => {
    let need = false;
    const multi = (n, native) => { // 여러 칸짜리 범위가 계산식에 바로 들어가는지
      switch (n.t) {
        case 'ref': return n.d.r1 !== n.d.r2 || n.d.c1 !== n.d.c2;
        case 'bin': case 'neg': case 'pct': { const m = (n.t === 'bin' ? [n.l, n.r] : [n.x]).map(x => multi(x, native)).some(Boolean); if (m && !native) need = true; return m; }
        case 'fn': {
          if (!n.def) return false; const nat = native || n.name === 'SUMPRODUCT', m = n.args.map(x => multi(x, nat));
          if (n.def.scalar) { const q = m.some(Boolean); if (q && !nat) need = true; return q; }
          if (/^(IF|IFERROR|IFNA)$/.test(n.name)) { if (m[0]) need = true; return m.some(Boolean); }
          if (n.def.at && m.some((x, i) => x && n.def.at(i))) { if (!nat) need = true; return true; } return false;
        }
      }
      return false;
    };
    multi(ast, false); return need;
  };

  // 자동 완성 설명
  XL.HELP = {
    SUM: ['(숫자1, 숫자2, …)', '합계'], AVERAGE: ['(숫자1, …)', '평균'], COUNT: ['(값1, …)', '숫자가 든 칸의 개수'], COUNTA: ['(값1, …)', '비어 있지 않은 칸의 개수'], COUNTBLANK: ['(범위)', '빈 칸의 개수'],
    MAX: ['(숫자1, …)', '가장 큰 값'], MIN: ['(숫자1, …)', '가장 작은 값'], MEDIAN: ['(숫자1, …)', '중앙값'], LARGE: ['(범위, k)', 'k번째로 큰 값'], SMALL: ['(범위, k)', 'k번째로 작은 값'], RANK: ['(숫자, 범위, [오름차순])', '순위'],
    IF: ['(조건, 참일 때, [거짓일 때])', '조건에 따라 값을 고름'], IFS: ['(조건1, 값1, …)', '여러 조건 중 처음 맞는 값'], IFERROR: ['(값, 오류일 때)', '오류를 다른 값으로 바꿈'], AND: ['(조건1, …)', '모두 참인지'], OR: ['(조건1, …)', '하나라도 참인지'], NOT: ['(조건)', '참과 거짓을 뒤집음'], SWITCH: ['(값, 경우1, 결과1, …, [기본값])', '값에 맞는 결과를 고름'], CHOOSE: ['(번호, 값1, …)', '번호에 해당하는 값'],
    SUMIF: ['(범위, 조건, [합계 범위])', '조건에 맞는 값의 합계'], SUMIFS: ['(합계 범위, 범위1, 조건1, …)', '여러 조건에 맞는 값의 합계'], COUNTIF: ['(범위, 조건)', '조건에 맞는 칸의 개수'], COUNTIFS: ['(범위1, 조건1, …)', '여러 조건에 맞는 개수'], AVERAGEIF: ['(범위, 조건, [평균 범위])', '조건에 맞는 값의 평균'], AVERAGEIFS: ['(평균 범위, 범위1, 조건1, …)', '여러 조건에 맞는 값의 평균'], SUMPRODUCT: ['(배열1, …)', '같은 위치끼리 곱한 뒤 합계'], SUBTOTAL: ['(함수 번호, 범위)', '필터로 숨긴 행을 뺀 집계'],
    VLOOKUP: ['(찾을 값, 표, 열 번호, [유사 일치])', '표의 첫 열에서 찾아 같은 행의 값'], HLOOKUP: ['(찾을 값, 표, 행 번호, [유사 일치])', '표의 첫 행에서 찾아 같은 열의 값'], XLOOKUP: ['(찾을 값, 찾을 범위, 결과 범위, [없을 때])', '값을 찾아 짝이 되는 값'], INDEX: ['(범위, 행, [열])', '위치에 있는 값'], MATCH: ['(찾을 값, 범위, [일치 유형])', '값의 위치'], INDIRECT: ['(주소)', '글자로 쓴 주소의 값'], OFFSET: ['(기준, 행, 열, [높이], [너비])', '떨어진 위치의 범위'], ROW: ['([셀])', '행 번호'], COLUMN: ['([셀])', '열 번호'],
    ROUND: ['(숫자, 자릿수)', '반올림'], ROUNDUP: ['(숫자, 자릿수)', '올림'], ROUNDDOWN: ['(숫자, 자릿수)', '내림'], INT: ['(숫자)', '정수로 내림'], ABS: ['(숫자)', '절댓값'], MOD: ['(숫자, 나눌 수)', '나머지'], SQRT: ['(숫자)', '제곱근'], POWER: ['(숫자, 지수)', '거듭제곱'], RAND: ['()', '0과 1 사이 난수'], RANDBETWEEN: ['(최소, 최대)', '정수 난수'],
    CONCAT: ['(글자1, …)', '글자 이어 붙이기'], TEXTJOIN: ['(구분 기호, 빈 칸 무시, 글자1, …)', '구분 기호로 이어 붙이기'], LEFT: ['(글자, [개수])', '왼쪽 글자'], RIGHT: ['(글자, [개수])', '오른쪽 글자'], MID: ['(글자, 시작, 개수)', '중간 글자'], LEN: ['(글자)', '글자 수'], TRIM: ['(글자)', '불필요한 공백 제거'], SUBSTITUTE: ['(글자, 찾을 글자, 바꿀 글자)', '글자 바꾸기'], FIND: ['(찾을 글자, 글자)', '글자의 위치'], TEXT: ['(값, 형식)', '형식을 적용한 글자'], VALUE: ['(글자)', '글자를 숫자로'],
    TODAY: ['()', '오늘 날짜'], NOW: ['()', '현재 날짜와 시간'], DATE: ['(년, 월, 일)', '날짜 만들기'], YEAR: ['(날짜)', '연도'], MONTH: ['(날짜)', '월'], DAY: ['(날짜)', '일'], WEEKDAY: ['(날짜, [유형])', '요일 번호'], DATEDIF: ['(시작일, 종료일, 단위)', '두 날짜의 간격'], EDATE: ['(날짜, 개월)', '몇 개월 뒤 날짜'], EOMONTH: ['(날짜, 개월)', '그 달의 마지막 날'], NETWORKDAYS: ['(시작일, 종료일, [휴일])', '평일 수'],
    PMT: ['(이율, 기간, 원금)', '대출 상환금'], FV: ['(이율, 기간, 납입액)', '미래 가치'], NPV: ['(할인율, 값1, …)', '순현재가치'], IRR: ['(범위)', '내부수익률'],
  };
  XL.FUNCS = Object.keys(F).sort();
})(globalThis.XL = globalThis.XL || {});
