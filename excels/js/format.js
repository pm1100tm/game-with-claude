// 값 ↔ 글자 변환: 입력 해석, 날짜 일련번호, 표시 형식
(function (XL) {
  'use strict';

  class Err {
    constructor(code) { this.code = code; }
    toString() { return this.code; }
  }
  const E = {};
  for (const [k, c] of Object.entries({
    DIV: '#DIV/0!', NA: '#N/A', NAME: '#NAME?', NULL: '#NULL!', NUM: '#NUM!', REF: '#REF!', VALUE: '#VALUE!', CIRC: '#CIRC!',
  })) E[k] = new Err(c);
  const ERR_BY_CODE = Object.fromEntries(Object.values(E).map(e => [e.code, e]));
  XL.Err = Err; XL.E = E; XL.ERR_BY_CODE = ERR_BY_CODE;

  // ---- 날짜 일련번호 (엑셀 1900 체계, 1900-02-29 버그 포함) ----
  const DAY = 86400000, BASE = Date.UTC(1899, 11, 30);
  function dateToSerial(y, m, d) { // m: 1~12, 범위를 넘으면 이월
    const t = Date.UTC(2000, 0, 1);
    const dt = new Date(t);
    dt.setUTCFullYear(y, m - 1, d);
    const n = Math.round((dt.getTime() - BASE) / DAY);
    return n < 61 ? n - 1 : n;
  }
  function serialToParts(s) {
    let day = Math.floor(s), secs = Math.round((s - day) * 86400);
    if (secs >= 86400) { day++; secs = 0; }
    const base = { hh: Math.floor(secs / 3600), mi: Math.floor(secs / 60) % 60, ss: secs % 60 };
    if (day === 60) return { y: 1900, m: 2, d: 29, wd: 3, ...base };
    const dt = new Date(BASE + (day < 60 ? day + 1 : day) * DAY);
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate(), wd: (((day - 1) % 7) + 7) % 7, ...base };
  }
  const nowSerial = () => {
    const n = new Date();
    return dateToSerial(n.getFullYear(), n.getMonth() + 1, n.getDate()) + (n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds()) / 86400;
  };
  function validDate(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || y < 1900 || y > 9999) return null;
    if (d > new Date(Date.UTC(2000 + (y % 400), m, 0)).getUTCDate()) return null;
    return dateToSerial(y, m, d);
  }
  Object.assign(XL, { dateToSerial, serialToParts, nowSerial });

  // ---- 입력 해석 ----
  function parseTime(t) {
    let m = /^(?:(오전|오후)\s*)?(\d{1,4}):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?(?:\s*(am|pm))?$/i.exec(t);
    if (!m) return null;
    let h = +m[2]; const mi = +m[3], s = +(m[4] || 0);
    const ap = m[1] === '오전' ? 'am' : m[1] === '오후' ? 'pm' : (m[5] || '').toLowerCase();
    if (mi > 59 || s > 59) return null;
    if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap === 'pm' ? 12 : 0); }
    const nf = ap ? (m[4] ? 'AM/PM h:mm:ss' : 'AM/PM h:mm') : h > 23 ? '[h]:mm:ss' : (m[4] ? 'h:mm:ss' : 'h:mm');
    return { v: (h * 3600 + mi * 60 + s) / 86400, nf };
  }
  function parseDateText(t) {
    let m;
    if ((m = /^(\d{4})([-/.])\s?(\d{1,2})\2\s?(\d{1,2})\.?$/.exec(t))) {
      const v = validDate(+m[1], +m[3], +m[4]); return v == null ? null : { v, nf: 'yyyy-mm-dd' };
    }
    if ((m = /^(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일$/.exec(t))) {
      const v = validDate(+m[1], +m[2], +m[3]); return v == null ? null : { v, nf: 'yyyy"년" m"월" d"일"' };
    }
    const y = new Date().getFullYear();
    if ((m = /^(\d{1,2})월\s*(\d{1,2})일$/.exec(t))) {
      const v = validDate(y, +m[1], +m[2]); return v == null ? null : { v, nf: 'm"월" d"일"' };
    }
    if ((m = /^(\d{1,2})[/-](\d{1,2})$/.exec(t))) {
      const v = validDate(y, +m[1], +m[2]); return v == null ? null : { v, nf: 'm"월" d"일"' };
    }
    return null;
  }
  const NUM = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
  const COMMA = /^[-+]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
  // 글자를 값으로 해석한다. 숫자로 볼 수 없으면 글자 그대로 돌려준다.
  function parseInput(text) {
    if (text === '') return { v: null };
    if (text[0] === "'") return { v: text.slice(1) };
    const t = text.trim();
    if (t === '') return { v: text };
    const c0 = t[0];
    if (!/[-+0-9.₩\\$€¥#(오tfTF]/.test(c0)) return { v: text };
    const up = t.toUpperCase();
    if (up === 'TRUE') return { v: true };
    if (up === 'FALSE') return { v: false };
    if (ERR_BY_CODE[up]) return { v: ERR_BY_CODE[up] };
    if (/^0\d+$/.test(t)) return { v: text };                    // 010…, 우편번호: 앞의 0 유지
    if (/^\d{16,}$/.test(t)) return { v: text };                 // 카드·계좌번호: 정밀도 손실 방지
    if (NUM.test(t)) { const n = Number(t); return isFinite(n) ? { v: n, nf: /e/i.test(t) ? '0.00E+00' : undefined } : { v: text }; }
    if (COMMA.test(t)) return { v: Number(t.replace(/,/g, '')), nf: t.includes('.') ? '#,##0.00' : '#,##0' };
    let m;
    if ((m = /^\(([^()+-]+)\)$/.exec(t))) { const p = parseInput(m[1]); if (typeof p.v === 'number' && !/[:년월일/]/.test(m[1])) return { v: -p.v, nf: p.nf }; } // 회계식 음수 (1,000)
    if ((m = /^(.+?)\s*%$/.exec(t)) && (NUM.test(m[1]) || COMMA.test(m[1])))
      return { v: Number((Number(m[1].replace(/,/g, '')) / 100).toPrecision(15)), nf: m[1].includes('.') ? '0.00%' : '0%' };
    if ((m = /^([-+]?)\s*([₩\\$€¥])\s*([-+]?)(.+)$/.exec(t)) && !(m[1] && m[3]) && /^[\d.]/.test(m[4]) && (NUM.test(m[4]) || COMMA.test(m[4]))) {
      const sym = m[2] === '\\' ? '₩' : m[2];
      return { v: Number(m[4].replace(/,/g, '')) * ((m[1] || m[3]) === '-' ? -1 : 1), nf: `"${sym}"#,##0` + (m[4].includes('.') ? '.00' : '') };
    }
    const d = parseDateText(t) || parseTime(t);
    if (d) return d;
    if ((m = /^(.+?)\s+((?:오전|오후)?\s*\d{1,2}:.+)$/.exec(t))) {
      const a = parseDateText(m[1]), b = parseTime(m[2]);
      if (a && b) return { v: a.v + b.v, nf: a.nf + ' ' + b.nf };
    }
    return { v: text };
  }
  XL.parseInput = parseInput;

  // ---- 표시 형식 ----
  function general(n) {
    if (n === 0) return '0';
    const a = Math.abs(n);
    if (a >= 1e11 || a < 1e-9) {
      if (a >= 1e11 && a < 1e15 && Number.isInteger(n)) return String(n);
      let [m, e] = n.toExponential(5).split('e');
      if (m.includes('.')) m = m.replace(/\.?0+$/, '');
      return m + 'E' + e[0] + e.slice(1).padStart(2, '0');
    }
    const intDigits = Math.max(1, Math.floor(Math.log10(a)) + 1);
    let s = n.toFixed(Math.max(0, Math.min(10, 10 - intDigits + (a < 1 ? 1 : 0))));
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    return s === '-0' ? '0' : s;
  }
  XL.general = general;

  const COLORS = { RED: '#ff0000', BLUE: '#0000ff', GREEN: '#00a000', BLACK: '#000000', WHITE: '#ffffff', YELLOW: '#d0a000', CYAN: '#00a0a0', MAGENTA: '#c000c0', 빨강: '#ff0000', 파랑: '#0000ff', 녹색: '#00a000', 검정: '#000000' };
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const WDE = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function parseSection(src) {
    const sec = { toks: [], color: null, cond: null, date: false, pct: 0, scale: 0, group: false, exp: null, text: false };
    let i = 0;
    const lit = s => { const l = sec.toks[sec.toks.length - 1]; if (l && l.t === 'lit') l.s += s; else sec.toks.push({ t: 'lit', s }); };
    while (i < src.length) {
      const ch = src[i], rest = src.slice(i);
      let m;
      if (ch === '"') { const j = src.indexOf('"', i + 1); const e = j < 0 ? src.length : j; lit(src.slice(i + 1, e)); i = e + 1; }
      else if (ch === '\\' || ch === '!') { lit(src[i + 1] || ''); i += 2; }
      else if (ch === '_') { lit(' '); i += 2; }
      else if (ch === '*') { i += 2; }
      else if (ch === '[') {
        const j = src.indexOf(']', i); if (j < 0) { lit(ch); i++; continue; }
        const b = src.slice(i + 1, j); i = j + 1;
        if (COLORS[b.toUpperCase()]) sec.color = COLORS[b.toUpperCase()];
        else if ((m = /^\$([^-]*)/.exec(b))) lit(m[1]);
        else if ((m = /^(<=|>=|<>|<|>|=)(-?[\d.]+)$/.exec(b))) sec.cond = [m[1], +m[2]];
        else if (/^(h+|m+|s+)$/i.test(b)) { sec.toks.push({ t: 'el', s: b.toLowerCase() }); sec.date = true; }
      }
      else if ((m = /^general/i.exec(rest))) { sec.toks.push({ t: 'gen' }); i += 7; }
      else if ((m = /^(am\/pm|a\/p|오전\/오후)/i.exec(rest))) { sec.toks.push({ t: 'ap', s: m[0] }); sec.date = true; i += m[0].length; }
      else if ((m = /^e[+-]0+/i.exec(rest)) && sec.toks.some(t => t.t === 'dig')) { sec.exp = m[0].length - 2; sec.toks.push({ t: 'exp', plus: m[0][1] === '+' }); i += m[0].length; }
      else if ((m = /^(y+|m+|d+|h+|s+|a{3,4}|e(?![+-]))/i.exec(rest))) {
        const s = m[0].toLowerCase(); sec.toks.push({ t: 'dt', s }); sec.date = true; i += m[0].length;
        if (s[0] === 's' && (m = /^\.0+/.exec(src.slice(i)))) { i += m[0].length; }
      }
      else if (ch === '0' || ch === '#' || ch === '?') { sec.toks.push({ t: 'dig', s: ch }); i++; }
      else if (ch === '.') { sec.toks.push({ t: 'pt' }); i++; }
      else if (ch === ',') { sec.toks.push({ t: 'com' }); i++; }
      else if (ch === '%') { sec.pct++; lit('%'); i++; }
      else if (ch === '@') { sec.toks.push({ t: 'txt' }); sec.text = true; i++; }
      else { lit(ch); i++; }
    }
    if (sec.date) { // 분과 월 구별, 구분점은 글자로
      const T = sec.toks;
      const dts = T.filter(t => t.t === 'dt' || t.t === 'el');
      dts.forEach((t, k) => {
        if (t.t === 'dt' && t.s[0] === 'm' && t.s.length <= 2) {
          const p = dts[k - 1], n = dts[k + 1];
          if ((p && p.s[0] === 'h') || (n && n.s[0] === 's')) t.min = true;
        }
      });
      for (const t of T) { if (t.t === 'pt') { t.t = 'lit'; t.s = '.'; } else if (t.t === 'com') { t.t = 'lit'; t.s = ','; } else if (t.t === 'dig') t.t = 'lit'; }
      sec.ap = T.some(t => t.t === 'ap');
    } else { // 쉼표: 자릿수 구분 또는 천 단위 축소
      const T = sec.toks; let lastDig = -1, firstDig = -1;
      T.forEach((t, k) => { if (t.t === 'dig') { lastDig = k; if (firstDig < 0) firstDig = k; } });
      sec.toks = T.filter((t, k) => {
        if (t.t !== 'com') return true;
        if (firstDig >= 0 && k > firstDig && k < lastDig) sec.group = true; else if (k > lastDig && lastDig >= 0) sec.scale++;
        return false;
      });
      sec.hasDig = firstDig >= 0;
    }
    return sec;
  }
  function splitSections(nf) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < nf.length; i++) {
      const c = nf[i];
      if (c === '"') q = !q;
      if (c === '\\' && !q) { cur += c + (nf[++i] || ''); continue; }
      if (c === ';' && !q) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur); return out;
  }
  const cache = new Map();
  function getSections(nf) {
    let s = cache.get(nf);
    if (!s) { s = splitSections(nf).map(parseSection); if (cache.size > 2000) cache.clear(); cache.set(nf, s); }
    return s;
  }
  // 이진 소수 오차를 감안한 반올림 문자열 (1.005 → "1.01")
  function toFixed(a, d) {
    if (a >= 1e15 || d > 15) return a.toFixed(Math.min(d, 20));
    const r = XL.round(a, d);
    return r.toFixed(d);
  }
  XL.round = (x, d = 0) => {
    if (!isFinite(x) || x === 0) return x;
    const s = Math.abs(x).toPrecision(15);
    const [m, e = '0'] = s.split('e');
    const up = Number(m + 'e' + (+e + d));
    const r = Math.round(up + (up < 1e15 ? up * 1e-15 : 0));
    const out = Number(r + 'e' + -d);
    return isFinite(out) ? (x < 0 ? -out : out) : x;
  };
  function fmtNumber(a, sec) {
    a = a * Math.pow(100, sec.pct) / Math.pow(1000, sec.scale);
    const T = sec.toks; let exp = 0;
    const ip = [], fp = []; let pt = false, inExp = false;
    for (const t of T) { if (t.t === 'pt') pt = true; else if (t.t === 'exp') inExp = true; else if (t.t === 'dig' && !inExp) (pt ? fp : ip).push(t.s); }
    if (sec.exp != null && a !== 0) {
      exp = Math.floor(Math.log10(a));
      const step = Math.max(1, ip.length); if (step > 1) exp = Math.floor(exp / step) * step;
      a = a / Math.pow(10, exp);
      if (Number(toFixed(a, fp.length)) >= Math.pow(10, step)) { a /= 10; exp++; }
    }
    let [I, F = ''] = toFixed(a, fp.length).split('.');
    if (I === '0' && !ip.includes('0')) I = '';
    let k = fp.length; while (k > 0 && fp[k - 1] !== '0' && F[k - 1] === '0') k--;
    F = F.slice(0, k);
    const minI = ip.length - (ip.indexOf('0') < 0 ? ip.length : ip.indexOf('0'));
    I = I.padStart(minI, '0');
    const digits = []; // 각 자리 표시 위치에 넣을 글자
    const n = ip.length;
    for (let p = 0; p < n; p++) digits.push(p === 0 ? I.slice(0, Math.max(0, I.length - n + 1)) : (I[I.length - n + p] || ''));
    if (sec.group) {
      let cnt = 0;
      for (let p = n - 1; p >= 0; p--) { let o = ''; for (let q = digits[p].length - 1; q >= 0; q--) { if (cnt && cnt % 3 === 0) o = ',' + o; o = digits[p][q] + o; cnt++; } digits[p] = o; }
    }
    let out = '', di = 0, fi = 0; pt = false; let ex = false;
    if (n === 0 && I && fp.length) out += I;
    for (const t of T) {
      if (t.t === 'lit') out += t.s;
      else if (t.t === 'pt') { pt = true; out += '.'; }
      else if (t.t === 'exp') { ex = true; out += 'E' + (exp < 0 ? '-' : t.plus ? '+' : '') + String(Math.abs(exp)).padStart(sec.exp, '0'); }
      else if (t.t === 'dig' && !ex) out += pt ? (F[fi++] || '') : digits[di++];
      else if (t.t === 'gen') out += general(a);
    }
    return out;
  }
  function fmtDate(v, sec) {
    if (v < 0 || v >= 2958466) return null;
    const p = serialToParts(v), z = (n, w) => String(n).padStart(w, '0');
    const total = Math.round(v * 86400);
    let out = '';
    for (const t of sec.toks) {
      if (t.t === 'lit') out += t.s;
      else if (t.t === 'ap') out += t.s.toLowerCase() === 'a/p' ? (p.hh < 12 ? 'A' : 'P') : t.s.includes('오') ? (p.hh < 12 ? '오전' : '오후') : (p.hh < 12 ? 'AM' : 'PM');
      else if (t.t === 'el') out += z(t.s[0] === 'h' ? Math.floor(total / 3600) : t.s[0] === 'm' ? Math.floor(total / 60) : total, t.s.length);
      else if (t.t === 'dt') {
        const c = t.s[0], n = t.s.length;
        if (c === 'y') out += n <= 2 ? z(p.y % 100, 2) : p.y;
        else if (c === 'e') out += p.y;
        else if (c === 'm') out += t.min ? z(p.mi, n) : n <= 2 ? z(p.m, n) : n === 3 ? MON[p.m - 1].slice(0, 3) : n === 5 ? MON[p.m - 1][0] : MON[p.m - 1];
        else if (c === 'd') out += n <= 2 ? z(p.d, n) : n === 3 ? WDE[p.wd].slice(0, 3) : WDE[p.wd];
        else if (c === 'a') out += WD[p.wd] + (n === 4 ? '요일' : '');
        else if (c === 'h') out += z(sec.ap ? (p.hh % 12 || 12) : p.hh, n);
        else if (c === 's') out += z(p.ss, n);
      } else if (t.t === 'gen') out += general(v);
    }
    return out;
  }
  const test = (v, [op, n]) => op === '<' ? v < n : op === '>' ? v > n : op === '<=' ? v <= n : op === '>=' ? v >= n : op === '=' ? v === n : v !== n;

  function formatValue(v, nf) {
    if (v == null) return { text: '' };
    if (typeof v === 'boolean') return { text: v ? 'TRUE' : 'FALSE' };
    if (v instanceof Err) return { text: v.code };
    if (!nf || nf === 'General' || /[?#]\/[?#\d]/.test(nf)) return { text: typeof v === 'number' ? general(v) : String(v) };
    const S = getSections(nf);
    if (typeof v === 'string') {
      const s = S.length >= 4 ? S[3] : S.find(x => x.text);
      if (!s) return { text: v };
      return { text: s.toks.map(t => t.t === 'txt' ? v : t.t === 'lit' ? t.s : '').join(''), color: s.color };
    }
    let s, neg = false;
    if (S.some(x => x.cond)) {
      s = S.find(x => x.cond && test(v, x.cond)) || S.find(x => !x.cond) || S[S.length - 1]; neg = v < 0;
    } else {
      const N = S.filter((x, i) => i < 3 && !(x.text && !x.hasDig));
      if (!N.length) return { text: general(v) };
      if (v < 0 && N.length > 1) s = N[1];
      else if (v === 0 && N.length > 2) s = N[2];
      else { s = N[0]; neg = v < 0; }
    }
    if (s.date) { const t = fmtDate(v, s); return t == null ? { text: '########' } : { text: t, color: s.color }; }
    if (!s.toks.length) return { text: s === S[0] && S.length === 1 ? general(v) : '', color: s.color };
    let t = fmtNumber(Math.abs(v), s);
    if (neg && /[1-9]/.test(t)) t = '-' + t;
    return { text: t, color: s.color };
  }
  XL.formatValue = formatValue;
  XL.isDateFormat = nf => !!nf && nf !== 'General' && getSections(nf)[0].date;

  // 편집창에 보여줄 글자: 다시 입력하면 같은 값이 되어야 한다
  XL.editText = (v, nf) => {
    if (v == null) return '';
    if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
    if (v instanceof Err) return v.code;
    if (typeof v === 'string') return v[0] === "'" || v[0] === '=' || (v !== '' && typeof parseInput(v).v !== 'string') ? "'" + v : v;
    if (XL.isDateFormat(nf) && v >= 0 && v < 2958466) {
      const p = serialToParts(v), z = n => String(n).padStart(2, '0');
      const d = `${p.y}-${z(p.m)}-${z(p.d)}`, t = `${p.hh}:${z(p.mi)}:${z(p.ss)}`;
      return v < 1 ? t : v % 1 ? d + ' ' + t : d;
    }
    if (nf && getSections(nf)[0].pct) return String(Number((v * 100).toPrecision(15))) + '%';
    return String(v).replace('e', 'E');
  };
})(globalThis.XL = globalThis.XL || {});
