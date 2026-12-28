// 파일: ZIP, XLSX, CSV
(function (XL) {
  'use strict';
  const { E, Err, UserError, KR, KC, key, MAX_R, MAX_C } = XL;
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---- ZIP ----
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const pipe = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
  async function zip(files) {
    const parts = [], dir = []; let off = 0;
    for (const [name, text] of files) {
      const raw = typeof text === 'string' ? enc.encode(text) : text, z = await pipe(raw, new CompressionStream('deflate-raw')), nm = enc.encode(name), crc = crc32(raw);
      const head = (sig, n) => { const v = new DataView(new ArrayBuffer(n)); v.setUint32(0, sig, true); return v; };
      const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, 8, true); v.setUint32(o + 6, 0x00210000, true); v.setUint32(o + 10, crc, true); v.setUint32(o + 14, z.length, true); v.setUint32(o + 18, raw.length, true); v.setUint16(o + 22, nm.length, true); };
      const h = head(0x04034b50, 30); common(h, 4); const c = head(0x02014b50, 46); c.setUint16(4, 20, true); common(c, 6); c.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), nm, z); dir.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + z.length;
    }
    const size = dir.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Uint8Array(await new Blob([...parts, ...dir, new Uint8Array(e.buffer)]).arrayBuffer());
  }
  function unzip(b) { // 이름 → 압축을 푸는 함수
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let p = b.length - 22; while (p >= 0 && v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < 0) throw new UserError('엑셀 파일이 아니거나 손상된 파일입니다.');
    const n = v.getUint16(p + 10, true), out = new Map(); let o = v.getUint32(p + 16, true);
    for (let i = 0; i < n; i++) {
      if (v.getUint32(o, true) !== 0x02014b50) throw new UserError('손상된 엑셀 파일입니다.');
      const m = v.getUint16(o + 10, true), cs = v.getUint32(o + 20, true), nl = v.getUint16(o + 28, true), xl = v.getUint16(o + 30, true), cl = v.getUint16(o + 32, true), lo = v.getUint32(o + 42, true), name = dec.decode(b.subarray(o + 46, o + 46 + nl));
      out.set(name.replace(/^\//, '').toLowerCase(), async () => { const s = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), z = b.subarray(s, s + cs); return dec.decode(m === 0 ? z : await pipe(z, new DecompressionStream('deflate-raw'))); });
      o += 46 + nl + xl + cl;
    }
    return out;
  }

  XL._zip = zip; XL._unzip = unzip; // 테스트에서 사용

  // ---- XML ----
  const esc = s => String(s).replace(/_x[0-9a-fA-F]{4}_/g, m => '_x005F' + m).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, c => `_x${c.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}_`).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\r/g, '&#13;');
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const unesc = s => s.includes('&') ? s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m) : s;
  const unX = s => s.includes('_x') ? s.replace(/_x([0-9a-fA-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : s;
  const local = n => { const i = n.indexOf(':'); return i < 0 ? n : n.slice(i + 1); };
  function attrs(s) { const o = {}, re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let m; while ((m = re.exec(s))) { const v = unesc(m[2] ?? m[3]); o[m[1]] = v; o[local(m[1])] ??= v; } return o; }
  function sax(x, open, close, text) {
    let i = 0;
    for (;;) {
      const a = x.indexOf('<', i); if (a < 0) break;
      if (a > i && text) text(x.slice(i, a));
      if (x.startsWith('<!--', a)) { i = x.indexOf('-->', a) + 3; if (i < 3) break; continue; }
      if (x.startsWith('<![CDATA[', a)) { const e = x.indexOf(']]>', a); if (e < 0) break; if (text) text(x.slice(a + 9, e).replace(/&/g, '&amp;')); i = e + 3; continue; }
      let b = x.indexOf('>', a); if (b < 0) break;
      const c = x[a + 1];
      if (c === '/') close(local(x.slice(a + 2, b).trim()));
      else if (c !== '?' && c !== '!') { const self = x[b - 1] === '/', body = x.slice(a + 1, self ? b - 1 : b), sp = body.search(/\s/), n = local(sp < 0 ? body : body.slice(0, sp)); open(n, sp < 0 ? '' : body.slice(sp)); if (self) close(n); }
      i = b + 1;
    }
  }
  function tree(x) {
    const root = { n: '', a: {}, k: [], t: '' }, st = [root];
    if (x) sax(x, (n, a) => { const e = { n, a: attrs(a), k: [], t: '' }; st[st.length - 1].k.push(e); st.push(e); }, () => { if (st.length > 1) st.pop(); }, t => { st[st.length - 1].t += unesc(t); });
    return root;
  }
  const kid = (e, ...path) => { for (const n of path) e = e && e.k.find(x => x.n === n); return e; };
  const kids = (e, n) => e ? e.k.filter(x => x.n === n) : [];
  const deep = (e, n, o = []) => { for (const k of e ? e.k : []) { if (k.n === n) o.push(k); deep(k, n, o); } return o; };

  const A1 = (r, c) => XL.colName(c) + (r + 1);
  const rectA1 = q => q.r1 === q.r2 && q.c1 === q.c2 ? A1(q.r1, q.c1) : A1(q.r1, q.c1) + ':' + A1(q.r2, q.c2);
  const parseRect = s => { const t = XL.tokenize('=' + s)[0]; if (!t || t.t !== 'ref') return null; const b = t.b || t.a; return { sheet: t.sheet, r1: Math.min(t.a.r, b.r), c1: Math.min(t.a.c, b.c), r2: Math.max(t.a.r, b.r), c2: Math.max(t.a.c, b.c) }; };

  // ---- XLSX 쓰기 ----
  const NEWFN = new Set('IFS SWITCH XLOOKUP CONCAT TEXTJOIN MAXIFS MINIFS XOR IFNA DAYS STDEV.S STDEV.P VAR.S VAR.P RANK.EQ MODE.SNGL PERCENTILE.INC QUARTILE.INC UNICHAR UNICODE ISOWEEKNUM CEILING.MATH FLOOR.MATH'.split(' '));
  function outFormula(f) {
    let T; try { T = XL.tokenize(f); } catch (e) { return f.slice(1); }
    let o = '', p = 0, brace = 0;
    for (const t of T) { if (t.t === 'op' && t.v === '{') brace++; else if (t.t === 'op' && t.v === '}') brace--; else if (t.t === 'op' && t.v === ';' && !brace) { o += f.slice(p, t.s) + ','; p = t.e; } else if (t.t === 'func' && NEWFN.has(t.v) && !/^_xlfn/i.test(f.slice(t.s))) { o += f.slice(p, t.s) + '_xlfn.'; p = t.s; } }
    return (o + f.slice(p)).slice(1);
  }
  const arrayF = f => { try { return XL.needsArray(XL.compile(f).ast); } catch (e) { return false; } };
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
  const argb = c => 'FF' + c.slice(1).toUpperCase();
  const BUILTIN = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 37: '#,##0;-#,##0', 38: '#,##0;[Red]-#,##0', 39: '#,##0.00;-#,##0.00', 40: '#,##0.00;[Red]-#,##0.00', 41: '_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-', 42: '_-"₩"* #,##0_-;-"₩"* #,##0_-;_-"₩"* "-"_-;_-@_-', 43: '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-', 44: '_-"₩"* #,##0.00_-;-"₩"* #,##0.00_-;_-"₩"* "-"??_-;_-@_-', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss', 48: '##0.0E+0', 49: '@' };
  const BUILTIN_ID = { '0': 1, '0.00': 2, '#,##0': 3, '#,##0.00': 4, '0%': 9, '0.00%': 10, '0.00E+00': 11, '@': 49 };
  Object.assign(BUILTIN, { 27: 'yyyy"년" mm"월" dd"일"', 28: 'mm-dd', 29: 'mm-dd', 30: 'mm-dd-yy', 31: 'yyyy"년" mm"월" dd"일"', 32: 'h"시" mm"분"', 33: 'h"시" mm"분" ss"초"', 34: 'yyyy-mm-dd', 35: 'yyyy-mm-dd', 36: 'yyyy"년" mm"월" dd"일"', 50: 'yyyy"년" mm"월" dd"일"', 51: 'mm-dd', 52: 'yyyy-mm-dd', 53: 'yyyy-mm-dd', 54: 'mm-dd', 55: 'yyyy-mm-dd', 56: 'yyyy-mm-dd', 57: 'yyyy"년" mm"월" dd"일"', 58: 'mm-dd' });
  class Styles {
    constructor() { this.fonts = ['<font><sz val="11"/><color rgb="FF000000"/><name val="맑은 고딕"/><family val="2"/></font>']; this.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']; this.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>']; this.nfs = []; this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']; this.map = new Map(); }
    add(list, x) { let i = list.indexOf(x); if (i < 0) i = list.push(x) - 1; return i; }
    id(s) {
      if (!s) return 0; if (this.map.has(s)) return this.map.get(s);
      const font = this.add(this.fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}${s.st ? '<strike/>' : ''}${s.u ? '<u/>' : ''}<sz val="${s.fs || 11}"/><color rgb="${argb(s.fc || '#000000')}"/><name val="${esc(s.ff || '맑은 고딕')}"/><family val="2"/></font>`);
      const fill = s.bg ? this.add(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.bg)}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const side = (n, k) => { if (!s[k]) return `<${n}/>`; const [st, c] = s[k].split(' '); return `<${n} style="${st}"><color rgb="${argb(c)}"/></${n}>`; };
      const border = this.add(this.borders, `<border>${side('left', 'bl')}${side('right', 'br')}${side('top', 'bt')}${side('bottom', 'bb')}<diagonal/></border>`);
      let nf = 0; if (s.nf && s.nf !== 'General') nf = BUILTIN_ID[s.nf] || 164 + this.add(this.nfs, s.nf);
      const al = s.al || s.va || s.wr ? `<alignment${s.al ? ` horizontal="${s.al}"` : ''}${s.va ? ` vertical="${s.va === 'middle' ? 'center' : s.va}"` : ''}${s.wr ? ' wrapText="1"' : ''}/>` : '';
      const i = this.add(this.xfs, `<xf numFmtId="${nf}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${nf ? ' applyNumberFormat="1"' : ''} applyFont="1"${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''}${al ? ` applyAlignment="1">${al}</xf>` : '/>'}`);
      this.map.set(s, i); return i;
    }
    xml() { const L = (n, a) => `<${n} count="${a.length}">${a.join('')}</${n}>`; return `${HEAD}<styleSheet xmlns="${MAIN}">${this.nfs.length ? L('numFmts', this.nfs.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)) : ''}${L('fonts', this.fonts)}${L('fills', this.fills)}${L('borders', this.borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${L('cellXfs', this.xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`; }
  }
  const pxW = px => Math.max(0, (px - 5) / 7).toFixed(4), pxH = px => (px * 0.75).toFixed(2);

  XL.writeXlsx = async wb => {
    const st = new Styles(), ss = new Map(), files = [], types = [], sheetRels = []; let nDraw = 0, nChart = 0;
    const str = s => { let i = ss.get(s); if (i === undefined) ss.set(s, i = ss.size); return i; };
    wb.sheets.forEach((s, si) => {
      const m = s.m, ax = XL.axes(s), rows = new Map();
      for (const [k, x] of s.cells) { const r = KR(k); let a = rows.get(r); if (!a) rows.set(r, a = []); a.push([KC(k), x]); }
      for (const o of [m.rows, m.hr, m.rs, m.filter ? m.filter.hidden : {}]) for (const r in o) if (!rows.has(+r)) rows.set(+r, []);
      const data = [...rows].sort((a, b) => a[0] - b[0]).map(([r, cs]) => {
        const cells = cs.sort((a, b) => a[0] - b[0]).map(([c, x]) => {
          const at = `<c r="${A1(r, c)}"${x.s ? ` s="${st.id(x.s)}"` : ''}`, v = x.v, f = x.f !== undefined ? `<f${arrayF(x.f) ? ` t="array" ref="${A1(r, c)}"` : ''}>${esc(outFormula(x.f))}</f>` : '';
          if (typeof v === 'string' && v.length > 32767) throw new UserError(`'${s.name}' 시트 ${A1(r, c)} 셀의 글자가 엑셀 한도(32,767자)를 넘습니다. 글자를 줄인 뒤 다시 저장해 주세요.`);
          if (v === null || v === undefined) return f ? `${at}>${f}</c>` : `${at}/>`;
          if (typeof v === 'number') return `${at}>${f}<v>${v}</v></c>`;
          if (typeof v === 'boolean') return `${at} t="b">${f}<v>${+v}</v></c>`;
          if (v instanceof Err) return `${at} t="e">${f}<v>${v === E.CIRC ? '#VALUE!' : v.code}</v></c>`;
          return f ? `${at} t="str">${f}<v>${esc(v)}</v></c>` : `${at} t="s"><v>${str(v)}</v></c>`;
        }).join('');
        const sid = m.rs[r] ? ` s="${st.id(XL.style(m.rs[r]))}" customFormat="1"` : '', ht = m.rows[r] ? ` ht="${pxH(m.rows[r])}" customHeight="1"` : '';
        return `<row r="${r + 1}"${sid}${ht}${s.rowHidden(r) ? ' hidden="1"' : ''}>${cells}</row>`;
      }).join('');
      const cols = [...new Set([...Object.keys(m.cols), ...Object.keys(m.hc), ...Object.keys(m.cs)].map(Number))].sort((a, b) => a - b).map(c => `<col min="${c + 1}" max="${c + 1}" width="${pxW(m.cols[c] || XL.COL_W)}"${m.cs[c] ? ` style="${st.id(XL.style(m.cs[c]))}"` : ''}${m.hc[c] ? ' hidden="1"' : ''} customWidth="1"/>`).join('');
      const fz = m.freeze, pane = fz.r || fz.c ? `<pane${fz.c ? ` xSplit="${fz.c}"` : ''}${fz.r ? ` ySplit="${fz.r}"` : ''} topLeftCell="${A1(fz.r, fz.c)}" activePane="${fz.r && fz.c ? 'bottomRight' : fz.r ? 'bottomLeft' : 'topRight'}" state="frozen"/>` : '';
      let af = '';
      if (m.filter) af = `<autoFilter ref="${rectA1(m.filter)}">${Object.entries(m.filter.ex).map(([c, ex]) => { const no = new Set(ex), yes = new Set(); for (let r = m.filter.r1 + 1; r <= m.filter.r2; r++) { const t = s.text(r, +c); if (!no.has(t)) yes.add(t); } const blank = yes.delete(''); return `<filterColumn colId="${c - m.filter.c1}"><filters${blank ? ' blank="1"' : ''}>${[...yes].map(t => `<filter val="${esc(t)}"/>`).join('')}</filters></filterColumn>`; }).join('')}</autoFilter>`;
      let draw = '';
      const charts = m.charts.map(ch => ({ ch, d: XL.chartData(wb, ch) })).filter(x => x.d.series.length);
      if (charts.length) {
        const id = ++nDraw, rels = []; draw = '<drawing r:id="rId1"/>'; sheetRels.push([si, id]);
        const an = charts.map(({ ch, d }, i) => {
          const n = ++nChart, c = ax.c.at(ch.x), r = ax.r.at(ch.y); rels.push(`<Relationship Id="rId${i + 1}" Type="${REL}/chart" Target="../charts/chart${n}.xml"/>`);
          files.push([`xl/charts/chart${n}.xml`, chartXml(ch, d)]); types.push([`/xl/charts/chart${n}.xml`, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml']);
          return `<xdr:oneCellAnchor><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>${Math.round((ch.x - ax.c.pos(c)) * 9525)}</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>${Math.round((ch.y - ax.r.pos(r)) * 9525)}</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(ch.w * 9525)}" cy="${Math.round(ch.h * 9525)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="차트 ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${i + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`;
        }).join('');
        files.push([`xl/drawings/drawing${id}.xml`, `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}">${an}</xdr:wsDr>`], [`xl/drawings/_rels/drawing${id}.xml.rels`, `${HEAD}<Relationships xmlns="${PKG}/relationships">${rels.join('')}</Relationships>`]);
        types.push([`/xl/drawings/drawing${id}.xml`, 'application/vnd.openxmlformats-officedocument.drawing+xml']);
      }
      const dim = s.maxR < 0 ? 'A1' : rectA1({ r1: 0, c1: 0, r2: s.maxR, c2: s.maxC });
      files.push([`xl/worksheets/sheet${si + 1}.xml`, `${HEAD}<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><dimension ref="${dim}"/><sheetViews><sheetView${m.grid ? '' : ' showGridLines="0"'}${si === wb.active ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultColWidth="${pxW(XL.COL_W)}" defaultRowHeight="${pxH(XL.ROW_H)}" customHeight="1"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData>${af}${m.merges.length ? `<mergeCells count="${m.merges.length}">${m.merges.map(g => `<mergeCell ref="${rectA1(g)}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${draw}</worksheet>`]);
      types.push([`/xl/worksheets/sheet${si + 1}.xml`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']);
    });
    for (const [si, id] of sheetRels) files.push([`xl/worksheets/_rels/sheet${si + 1}.xml.rels`, `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing${id}.xml"/></Relationships>`]);
    const N = wb.sheets.length;
    const names = wb.sheets.map((s, i) => s.m.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(XL.quoteSheet(s.name))}!${rectA1(s.m.filter).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '').join('');
    files.unshift(
      ['[Content_Types].xml', `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>${types.map(([p, t]) => `<Override PartName="${p}" ContentType="${t}"/>`).join('')}</Types>`],
      ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView activeTab="${wb.active}"/></bookViews><sheets>${wb.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.m.hid && i !== wb.active ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${names ? `<definedNames>${names}</definedNames>` : ''}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships">${wb.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${N + 1}" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId${N + 2}" Type="${REL}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
      ['xl/styles.xml', st.xml()],
      ['xl/sharedStrings.xml', `${HEAD}<sst xmlns="${MAIN}" uniqueCount="${ss.size}">${[...ss.keys()].map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`]);
    return zip(files);
  };
  function chartXml(ch, d) {
    const abs = q => `${XL.quoteSheet(d.sheet.name)}!${rectA1(q).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}`, pie = ch.type === 'pie', line = ch.type === 'line';
    const strs = a => `<c:strCache><c:ptCount val="${a.length}"/>${a.map((t, i) => `<c:pt idx="${i}"><c:v>${esc(t)}</c:v></c:pt>`).join('')}</c:strCache>`;
    const fill = i => { const c = XL.CHART_COLORS[i % 8].slice(1); return line ? `<c:spPr><a:ln w="25400"><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></a:ln></c:spPr><c:marker><c:symbol val="none"/></c:marker>` : `<c:spPr><a:solidFill><a:srgbClr val="${c}"/></a:solidFill></c:spPr>`; };
    const ser = (pie ? d.series.slice(0, 1) : d.series).map((s, i) => `<c:ser><c:idx val="${i}"/><c:order val="${i}"/>${s.nameRef ? `<c:tx><c:strRef><c:f>${esc(abs(s.nameRef))}</c:f>${strs([s.name])}</c:strRef></c:tx>` : ''}${pie ? '' : fill(i)}${pie || line ? '' : '<c:invertIfNegative val="0"/>'}${d.catRef ? `<c:cat><c:strRef><c:f>${esc(abs(d.catRef))}</c:f>${strs(d.cats)}</c:strRef></c:cat>` : ''}<c:val><c:numRef><c:f>${esc(abs(s.ref))}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${s.vals.length}"/>${s.vals.map((v, k) => v == null ? '' : `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache></c:numRef></c:val>${line ? '<c:smooth val="0"/>' : ''}</c:ser>`).join('');
    const ax = '<c:axId val="111"/><c:axId val="222"/>', hz = ch.type === 'bar';
    const body = pie ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>` : line ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/>${ax}</c:lineChart>` : `<c:barChart><c:barDir val="${hz ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/>${ax}</c:barChart>`;
    const axes = pie ? '' : `<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="${hz ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/><c:axPos val="${hz ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:crossAx val="222"/><c:crosses val="autoZero"/></c:catAx><c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="${hz ? 'b' : 'l'}"/><c:majorGridlines><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="E3E7EC"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="${hz ? 'max' : 'autoZero'}"/></c:valAx>`;
    return `${HEAD}<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:chart>${ch.title ? `<c:title><c:tx><c:rich><a:bodyPr/><a:p><a:r><a:rPr lang="ko-KR" sz="1400" b="1"/><a:t>${esc(ch.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>` : ''}<c:autoTitleDeleted val="${ch.title ? 0 : 1}"/><c:plotArea><c:layout/>${body}${axes}</c:plotArea>${pie || d.series.length > 1 ? '<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>' : ''}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
  }

  // ---- XLSX 읽기 ----
  const INDEXED = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ');
  function tint(hex, t) { // 엑셀의 밝기 조절
    if (!t) return '#' + hex.toLowerCase(); let [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0, l = (mx + mn) / 2; const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; l = t < 0 ? l * (1 + t) : l * (1 - t) + t;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2; const q = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6];
    return '#' + q.map(v => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0')).join('');
  }
  const resolve = (base, t) => { if (t[0] === '/') return t.slice(1).toLowerCase(); const p = base.split('/').slice(0, -1); for (const x of t.split('/')) if (x === '..') p.pop(); else if (x !== '.') p.push(x); return p.join('/').toLowerCase(); };

  XL.readXlsx = async bytes => {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new UserError('구형 .xls 파일이거나 암호가 걸린 파일입니다. 엑셀에서 암호 없는 .xlsx로 다시 저장한 뒤 열어 주세요.');
    const z = unzip(bytes), read = async p => z.has(p) ? z.get(p)() : '';
    const rels = async p => { const i = p.lastIndexOf('/'), t = tree(await read(p.slice(0, i + 1) + '_rels/' + p.slice(i + 1) + '.rels')); const o = {}; for (const r of deep(t, 'Relationship')) if (r.a.TargetMode !== 'External') o[r.a.Id] = { p: resolve(p, r.a.Target), type: r.a.Type.split('/').pop() }; return o; };
    const root = deep(tree(await read('_rels/.rels')), 'Relationship').find(r => /officeDocument$/.test(r.a.Type)), wbPath = root ? resolve('', root.a.Target) : 'xl/workbook.xml';
    const wx = tree(await read(wbPath)), W = kid(wx, 'workbook'); if (!W) throw new UserError('엑셀 통합 문서(.xlsx)가 아닙니다.');
    const wr = await rels(wbPath), byType = t => (Object.values(wr).find(r => r.type === t) || {}).p || '';
    const sst = []; { let cur = null, on = false, ph = 0; sax(await read(byType('sharedStrings')), n => { if (n === 'si') cur = ''; else if (n === 'rPh') ph++; else if (n === 't') on = !ph; }, n => { if (n === 'si') sst.push(unX(cur)); else if (n === 'rPh') ph--; else if (n === 't') on = false; }, t => { if (on) cur += unesc(t); }); }
    const tx = tree(await read(byType('theme'))), cs = deep(tx, 'clrScheme')[0], th = cs ? cs.k.map(k => { const c = k.k[0]; return c ? (c.a.lastClr || c.a.val || '000000') : '000000'; }) : ['000000', 'FFFFFF', '44546A', 'E7E6E6', '4472C4', 'ED7D31', 'A5A5A5', 'FFC000', '5B9BD5', '70AD47'];
    if (th.length >= 4) [th[0], th[1], th[2], th[3]] = [th[1], th[0], th[3], th[2]];
    const color = e => { if (!e) return null; const a = e.a, t = +a.tint || 0; if (a.rgb) return tint(a.rgb.slice(-6), t); if (a.theme !== undefined) return tint(th[+a.theme] || '000000', t); if (a.indexed !== undefined && INDEXED[+a.indexed]) return tint(INDEXED[+a.indexed], t); return null; };
    // 스타일
    const S = kid(tree(await read(byType('styles'))), 'styleSheet'), nfm = { ...BUILTIN }; for (const f of kids(kid(S, 'numFmts'), 'numFmt')) nfm[f.a.numFmtId] = f.a.formatCode;
    const on = e => !!e && e.a.val !== '0' && e.a.val !== 'false' && e.a.val !== 'none';
    const fonts = kids(kid(S, 'fonts'), 'font').map(f => { const c = color(kid(f, 'color')), n = kid(f, 'name'), z = kid(f, 'sz'); return { b: on(kid(f, 'b')), i: on(kid(f, 'i')), u: on(kid(f, 'u')), st: on(kid(f, 'strike')), fs: z && +z.a.val !== 11 ? +z.a.val : undefined, fc: c && c !== '#000000' ? c : undefined, ff: n && !/^(맑은 고딕|malgun gothic|calibri|aptos narrow)$/i.test(n.a.val) ? n.a.val : undefined }; });
    const fills = kids(kid(S, 'fills'), 'fill').map(f => { const p = kid(f, 'patternFill'); return p && p.a.patternType && p.a.patternType !== 'none' && p.a.patternType !== 'gray125' ? color(kid(p, 'fgColor')) || undefined : undefined; });
    const borders = kids(kid(S, 'borders'), 'border').map(b => { const s = n => { const e = kid(b, n) || (n === 'left' ? kid(b, 'start') : n === 'right' ? kid(b, 'end') : null); return e && e.a.style && e.a.style !== 'none' ? `${e.a.style} ${color(kid(e, 'color')) || '#000000'}` : undefined; }; return { bl: s('left'), br: s('right'), bt: s('top'), bb: s('bottom') }; });
    const xfs = kids(kid(S, 'cellXfs'), 'xf').map(x => { const a = kid(x, 'alignment'), h = a && a.a.horizontal, v = a && a.a.vertical, nf = nfm[x.a.numFmtId]; return XL.style({ ...fonts[+x.a.fontId], bg: fills[+x.a.fillId], ...borders[+x.a.borderId], nf: nf && nf !== 'General' ? nf : undefined, al: h === 'centerContinuous' ? 'center' : ['left', 'center', 'right'].includes(h) ? h : undefined, va: v === 'center' ? 'middle' : v === 'top' ? 'top' : undefined, wr: !!a && /^(1|true)$/.test(a.a.wrapText || '') }); });
    const pr = kid(W, 'workbookPr'), d1904 = pr && /^(1|true)$/.test(pr.a.date1904 || '');
    const wb = new XL.Workbook(), out = [], todo = [];
    // 정의된 이름과 표 참조는 불러올 때 일반 셀 주소로 바꾼다
    const names = new Map(), tables = new Map(), sheetEls = kids(kid(W, 'sheets'), 'sheet');
    for (const d of deep(W, 'definedName')) { const t = d.t.trim(); if (/^_xlnm\./.test(d.a.name) || !t || t.includes('#REF!') || t.includes('[')) continue; const T = XL.tokenize('=' + t); if (T.some(x => x.t === 'bad')) continue; names.set((d.a.localSheetId !== undefined ? sheetEls[+d.a.localSheetId]?.a.name.toLowerCase() : '') + '|' + d.a.name.toLowerCase(), T.length === 1 ? t : `(${t})`); }
    for (const e of sheetEls) { const r = wr[e.a['r:id'] || e.a.id]; if (!r) continue; for (const x of Object.values(await rels(r.p))) if (x.type === 'table') { const t = kid(tree(await read(x.p)), 'table'), q = t && parseRect(t.a.ref); if (q) tables.set((t.a.displayName || t.a.name).toLowerCase(), { q, sheet: e.a.name, cols: deep(t, 'tableColumn').map(c => unX(c.a.name).toLowerCase()), head: t.a.headerRowCount === '0' ? 0 : 1, tot: +t.a.totalsRowCount || 0 }); } }
    function tableRef(t, spec, r) { // T1[[#This Row],[열1]:[열2]] → 주소, 해석할 수 없으면 null
      const items = spec === null ? [] : /^\[/.test(spec.trim()) ? [...spec.matchAll(/\[((?:'.|[^\]'])*)\]/g)].map(m => m[1]) : [spec]; let a = t.q.r1 + t.head, b = t.q.r2 - t.tot, cs = [];
      for (let i of items) { i = i.replace(/'(.)/g, '$1').trim(); const u = i.toLowerCase(); if (u === '#all') { a = t.q.r1; b = t.q.r2; } else if (u === '#headers') a = b = t.q.r1; else if (u === '#totals') a = b = t.q.r2; else if (u === '#this row' || u === '@') a = b = r; else if (u === '#data' || u === '') continue; else { let k = t.cols.indexOf(u); if (k < 0 && u[0] === '@') { a = b = r; k = t.cols.indexOf(u.slice(1).trim()); } if (k < 0) return null; cs.push(k); } }
      if (spec && spec.trim()[0] === '@') a = b = r; const c1 = t.q.c1 + (cs.length ? Math.min(...cs) : 0), c2 = cs.length ? t.q.c1 + Math.max(...cs) : t.q.c2, P = (R, C) => `$${XL.colName(C)}$${R + 1}`; return `${XL.quoteSheet(t.sheet)}!${P(a, c1)}${a === b && c1 === c2 ? '' : ':' + P(b, c2)}`;
    }
    function plain(f, r, sheet) {
      if (!names.size && !tables.size) return f; let o = '', i = 0;
      while (i < f.length) {
        if (f[i] === '"' || f[i] === "'") { const q = f[i]; let j = i + 1; while (j < f.length && (f[j] !== q || f[j + 1] === q)) j += f[j] === q ? 2 : 1; o += f.slice(i, j + 1); i = j + 1; continue; }
        const m = /^[\p{L}_\\][\p{L}\p{N}_.\\?]*/u.exec(f.slice(i, i + 256)); if (!m) { if (/\d/.test(f[i])) { const d = /^[\d.]+(?:e[-+]?\d+)?/i.exec(f.slice(i, i + 64)); if (d) { o += d[0]; i += d[0].length; continue; } } o += f[i++]; continue; }
        const w = m[0], e = i + w.length, k = w.toLowerCase(), t = tables.get(k); let rep = null, j = e;
        if (f[e] === '[') { let n = 0; do { if (f[j] === "'") j++; else if (f[j] === '[') n++; else if (f[j] === ']') n--; j++; } while (n && j < f.length); if (t) rep = tableRef(t, f.slice(e + 1, j - 1), r); }
        else if (f[e] !== '(' && f[e] !== '!' && f[i - 1] !== '!' && f[i - 1] !== '$') rep = names.get(sheet.toLowerCase() + '|' + k) || names.get('|' + k) || (t ? tableRef(t, null, r) : null);
        o += rep ?? f.slice(i, j); i = j;
      }
      return o;
    }
    for (const e of sheetEls) {
      const r = wr[e.a['r:id'] || e.a.id]; if (!r || r.type !== 'worksheet') continue;
      const s = new XL.Sheet(e.a.name); if (/hidden/i.test(e.a.state || '')) s.m.hid = true; out.push(s); parseSheet(s, await read(r.p)); todo.push([s, r.p]);
    }
    if (!out.length) throw new UserError('이 파일에는 열 수 있는 시트가 없습니다.');
    wb.sheets = out;
    for (const [s, p] of todo) {
      const sr = await rels(p);
      for (const d of Object.values(sr).filter(x => x.type === 'drawing')) {
        const dt = tree(await read(d.p)), dr = await rels(d.p), ax = XL.axes(s);
        for (const an of (kid(dt, 'wsDr') || { k: [] }).k) {
          const g = deep(an, 'chart')[0], rr = g && dr[g.a['r:id'] || g.a.id]; if (!rr) continue; const ch = readChart(tree(await read(rr.p)), s, wb); if (!ch) continue;
          const num = (e, n) => +((kid(e, n) || {}).t || 0), pt = e => ({ x: ax.c.pos(num(e, 'col')) + num(e, 'colOff') / 9525, y: ax.r.pos(num(e, 'row')) + num(e, 'rowOff') / 9525 });
          const from = kid(an, 'from'), to = kid(an, 'to'), ext = kid(an, 'ext'), ps = kid(an, 'pos'); const a = from ? pt(from) : { x: ps ? ps.a.x / 9525 : 0, y: ps ? ps.a.y / 9525 : 0 }, b = to ? pt(to) : ext ? { x: a.x + ext.a.cx / 9525, y: a.y + ext.a.cy / 9525 } : { x: a.x + 480, y: a.y + 300 };
          s.m.charts.push({ ...ch, id: 'c' + Math.random().toString(36).slice(2, 9), x: Math.round(a.x), y: Math.round(a.y), w: Math.max(200, Math.round(b.x - a.x)), h: Math.max(140, Math.round(b.y - a.y)) });
        }
      }
    }
    const view = deep(W, 'workbookView')[0]; wb.active = Math.min(Math.max(0, +(view && view.a.activeTab) || 0), out.length - 1);
    wb.rebuild(); return wb;

    function parseSheet(s, x) {
      const i0 = x.search(/<(?:\w+:)?sheetData[\s>\/]/), i1 = x.search(/<\/(?:\w+:)?sheetData>/), hasData = i0 >= 0 && i1 > i0;
      const rest = tree(hasData ? x.slice(0, i0) + x.slice(x.indexOf('>', i1) + 1) : x), R = kid(rest, 'worksheet'), m = s.m; if (!R) return;
      const fp = kid(R, 'sheetFormatPr'), defW = fp && fp.a.defaultColWidth ? Math.round(+fp.a.defaultColWidth * 7 + 5) : 0;
      for (const c of kids(kid(R, 'cols'), 'col')) { const lo = +c.a.min - 1, hi = Math.min(+c.a.max - 1, lo + 1023, MAX_C - 1), w = c.a.width ? Math.max(8, Math.round(+c.a.width * 7 + 5)) : 0, st = xfs[+c.a.style], hid = /^(1|true)$/.test(c.a.hidden || ''); for (let i = lo; i <= hi; i++) { if (w && w !== XL.COL_W) m.cols[i] = w; if (hid) m.hc[i] = 1; if (st) m.cs[i] = st; } }
      if (defW && Math.abs(defW - XL.COL_W) > 12) for (let i = 0; i < 26; i++) m.cols[i] ??= defW;
      for (const g of deep(R, 'mergeCell')) { const q = parseRect(g.a.ref); if (q && (q.r2 - q.r1 + 1) * (q.c2 - q.c1 + 1) <= 100000) m.merges.push({ r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2 }); }
      const sv = deep(R, 'sheetView')[0], pn = sv && kid(sv, 'pane'); if (sv && sv.a.showGridLines === '0') m.grid = false; if (pn && /^frozen/.test(pn.a.state || '')) m.freeze = { r: Math.min(50, +pn.a.ySplit || 0), c: Math.min(20, +pn.a.xSplit || 0) };
      const hidden = {}; let r = -1, c = -1, ca = null, v = '', f = null, fa = null, inn = '', ph = 0; const shared = {};
      if (hasData) sax(x.slice(i0, i1), (n, at) => {
        if (n === 'row') { const a = attrs(at); r = a.r ? +a.r - 1 : r + 1; c = -1; if (a.ht && /^(1|true)$/.test(a.customHeight || '')) { const h = Math.round(a.ht / 0.75); if (h !== XL.ROW_H) { m.rows[r] = Math.max(4, h); m.man[r] = 1; } } if (/^(1|true)$/.test(a.hidden || '')) hidden[r] = 1; if (a.s && /^(1|true)$/.test(a.customFormat || '') && xfs[+a.s]) m.rs[r] = xfs[+a.s]; }
        else if (n === 'c') { ca = attrs(at); const t = ca.r && /^([A-Z]+)(\d+)$/.exec(ca.r); c = t ? XL.colIndex(t[1]) : c + 1; if (t) r = +t[2] - 1; v = null; f = null; fa = null; }
        else if (n === 'v') { inn = 'v'; v = ''; } else if (n === 'f') { inn = 'f'; f = ''; fa = attrs(at); } else if (n === 'rPh') ph++; else if (n === 't' && !ph) { inn = 'v'; v = v || ''; }
      }, n => {
        if (n === 'v' || n === 'f' || n === 't') inn = ''; else if (n === 'rPh') ph--;
        else if (n === 'c' && ca) {
          const st = xfs[+ca.s || 0], t = ca.t; let val = null;
          if (v !== null) { if (t === 's') val = sst[+v] ?? ''; else if (t === 'str' || t === 'inlineStr') val = unX(v); else if (t === 'b') val = v.trim() === '1'; else if (t === 'e') val = XL.ERR_BY_CODE[v.trim()] || E.VALUE; else if (t === 'd') val = XL.parseInput(v.slice(0, 10)).v; else if (v.trim() !== '') { val = Number(v); if (isNaN(val)) val = v; else if (d1904 && st && XL.isDateFormat(st.nf)) val += 1462; } }
          if (f !== null) {
            if (fa.t === 'shared') { if (f) shared[fa.si] = { f: '=' + f, r, c }; else if (shared[fa.si]) { const h = shared[fa.si]; f = XL.shiftFormula(h.f, r - h.r, c - h.c).slice(1); } }
            if (fa.t === 'dataTable' || !f) f = null; else f = '=' + plain(f.replace(/_xlfn\.(?:_xlws\.)?([A-Za-z][\w.]*)/gi, (m, n) => XL.F[n.toUpperCase()] ? n : m).replace(/^=/, ''), r, s.name);
          }
          if (r < MAX_R && c < MAX_C && (f || val !== null || st)) { const o = { v: val }; if (st) o.s = st; if (f) { o.f = f; let k; try { k = XL.compile(f); } catch (e) { /* 계산할 수 없으면 저장된 값을 보여 준다 */ } if ((!k || k.unknown) && val !== null) o.cv = val; } s.cells.set(key(r, c), o); }
          ca = null;
        }
      }, t => { if (inn === 'v') v += unesc(t); else if (inn === 'f') f += unesc(t); });
      s.measure();
      const af = kid(R, 'autoFilter'), q = af && af.a.ref && parseRect(af.a.ref);
      if (q) { const F = m.filter = { r1: q.r1, c1: q.c1, r2: q.r2, c2: q.c2, ex: {}, hidden: {} }, fc = kids(af, 'filterColumn'); for (const k of fc) { const fl = kid(k, 'filters'); if (!fl) continue; const ok = new Set(kids(fl, 'filter').map(e => e.a.val)), col = q.c1 + +k.a.colId, no = new Set(); if (/^(1|true)$/.test(fl.a.blank || '')) ok.add(''); for (let i = q.r1 + 1; i <= q.r2; i++) { const t = s.text(i, col); if (!ok.has(t) && hidden[i]) no.add(t); } if (no.size) F.ex[col] = [...no]; } if (fc.length) for (const i in hidden) if (i > q.r1 && i <= q.r2) { F.hidden[i] = 1; delete hidden[i]; } }
      m.hr = hidden;
    }
    function readChart(t, own, wb) {
      const pa = deep(t, 'plotArea')[0]; if (!pa) return null; const g = pa.k.find(k => /Chart$/.test(k.n)); if (!g) return null;
      const type = /^(pie|doughnut|ofPie)/i.test(g.n) || g.n === 'pie3DChart' ? 'pie' : /^bar/i.test(g.n) ? ((kid(g, 'barDir') || { a: {} }).a.val === 'bar' ? 'bar' : 'column') : /^(line|area)/i.test(g.n) ? 'line' : null; if (!type) return null;
      let q = null, sh = null; for (const f of deep(g, 'f')) { const p = parseRect(f.t.trim()); if (!p) continue; const s = p.sheet ? wb.sheetByName(p.sheet) : own; if (!s || (sh && s !== sh)) continue; sh = s; q = q ? { r1: Math.min(q.r1, p.r1), c1: Math.min(q.c1, p.c1), r2: Math.max(q.r2, p.r2), c2: Math.max(q.c2, p.c2) } : { r1: p.r1, c1: p.c1, r2: p.r2, c2: p.c2 }; }
      if (!q) return null; const ti = kid(deep(t, 'chart')[0], 'title'); return { type, sheet: sh.id, ref: q, title: ti ? deep(ti, 't').map(e => e.t).join('') || deep(ti, 'v').map(e => e.t).join('') : '' };
    }
  };

  // ---- CSV ----
  XL.decodeText = b => {
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('euc-kr').decode(b); } // 한국어 엑셀의 CSV(CP949)
  };
  XL.parseCSV = (t, sep) => {
    if (t.charCodeAt(0) === 0xfeff) t = t.slice(1);
    if (!sep) { const l = t.slice(0, 5000).split(/\r?\n/)[0].replace(/"[^"]*"/g, ''), n = c => l.split(c).length; sep = n('\t') > n(',') ? '\t' : n(';') > n(',') ? ';' : ','; }
    const rows = []; let row = [], cur = '', q = false, start = true;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else if (c !== '\r' || t[i + 1] !== '\n') cur += c; }
      else if (c === '"' && start) { q = true; start = false; }
      else if (c === sep) { row.push(cur); cur = ''; start = true; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; start = true; }
      else { cur += c; start = false; }
    }
    if (cur !== '' || row.length || !start) { row.push(cur); rows.push(row); }
    return rows;
  };
  XL.toCSV = (s, q, sep = ',') => {
    const u = q || { r1: 0, c1: 0, r2: s.used().r, c2: s.used().c }, out = [];
    for (let r = u.r1; r <= u.r2; r++) { if (q && s.m.filter && s.m.filter.hidden[r]) continue; const w = []; for (let c = u.c1; c <= u.c2; c++) { const t = s.text(r, c); w.push(t.includes('"') || t.includes(sep) || /[\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t); } out.push(w.join(sep)); }
    return out.join('\r\n');
  };
  XL.fromCSV = (text, name) => { const wb = new XL.Workbook(), rows = XL.parseCSV(text); wb.sheet.name = (name || '시트1').replace(/[\\\/?*\[\]:]/g, '_').replace(/^'+|'+$/g, '').slice(0, 31) || '시트1'; if (rows.length) wb.pasteText(wb.sheet, 0, 0, rows, true); wb.undoStack = []; return wb; };
})(globalThis.XL = globalThis.XL || {});
