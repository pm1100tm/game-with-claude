// 독립 검토에서 나온 버그의 재발 방지
const test = require('node:test'), assert = require('node:assert/strict');
for (const f of ['format', 'formula', 'model', 'chart', 'files']) require(`../js/${f}.js`);
const XL = globalThis.XL, P = a => { const m = /^([A-Z]+)(\d+)$/.exec(a); return [+m[2] - 1, XL.colIndex(m[1])]; };
const R = a => { const [x, y = x] = a.split(':'), [r1, c1] = P(x), [r2, c2] = P(y); return { r1, c1, r2, c2 }; };
const book = rows => { const wb = new XL.Workbook(); wb.tx(() => rows.forEach((r, i) => r.forEach((v, j) => { if (v !== null) wb.input(wb.sheet, i, j, String(v)); }))); return wb; };
const col = (wb, c, n) => Array.from({ length: n }, (_, i) => wb.sheet.val(i, c));
const calc = (wb, f) => { wb.input(wb.sheet, 50, 20, f); const v = wb.sheet.val(50, 20); return v instanceof XL.Err ? v.code : v; };
const filtered = () => { const wb = book([['k', 'v'], ['a', 1], ['b', 2], ['a', 3], ['a', 4]]); wb.setFilter(wb.sheet, R('A1:B5')); wb.filterColumn(wb.sheet, 0, ['b']); return wb; };

test('필터로 숨긴 행은 지우기·채우기·서식·행 삭제에서 보호', () => {
  let wb = filtered(), s = wb.sheet; wb.clearContents(s, R('A2:B5')); assert.deepEqual(col(wb, 1, 5), ['v', null, 2, null, null]);
  wb = filtered(); s = wb.sheet; wb.fill(s, R('B2'), R('B2:B5')); assert.deepEqual(col(wb, 1, 5), ['v', 1, 2, 1, 1]);
  wb = filtered(); s = wb.sheet; wb.setStyle(s, R('A2:B5'), { b: true }); assert.equal(s.style(2, 0).b, undefined); assert.equal(s.style(3, 0).b, true);
  wb = filtered(); s = wb.sheet; wb.remove(s, 'r', 1, 4); assert.deepEqual(col(wb, 1, 3), ['v', 2, null]); assert.equal(s.rowHidden(1), true); wb.undo(); assert.deepEqual(col(wb, 1, 5), ['v', 1, 2, 3, 4]);
});
test('필터된 표를 정렬하면 숨길 행도 따라간다', () => { const wb = filtered(), s = wb.sheet; wb.sort(s, R('A2:B5'), 1, true); for (let r = 1; r < 5; r++) assert.equal(s.rowHidden(r), s.val(r, 0) === 'b'); });
test('20만 행 붙여넣기', () => { const wb = XL.fromCSV('1,2\n'.repeat(200000)); assert.equal(wb.sheet.maxR, 199999); });
test('배열 인수', () => {
  const wb = book([['a', 1], ['b', 2], ['a', 3], ['c', 4]]);
  for (const [f, w] of [['=SUMPRODUCT(1/COUNTIF(A1:A4,A1:A4))', 3], ['=SUM(COUNTIF(A1:A4,{"a","b"}))', 3], ['=SUM(SUMIF(A1:A4,{"a","b"},B1:B4))', 6], ['=SUM(SUMIFS(B1:B4,A1:A4,{"a","b"}))', 6], ['=SUM(LARGE(B1:B4,{1,2}))', 7], ['=SUM(VLOOKUP({"a","c"},A1:B4,2,FALSE))', 5], ['=COUNTIF(A1:A4,"a")', 2]]) assert.equal(calc(wb, f), w, f);
  wb.input(wb.sheet, 1, 5, '=VLOOKUP(A:A,A1:B4,2,FALSE)'); assert.equal(wb.sheet.val(1, 5), 2);
});
test('비교는 15자리 기준', () => { const wb = book([[0.1], [0.2], [0.3]]); for (const [f, w] of [['=0.1+0.2=0.3', true], ['=1.1*3=3.3', true], ['=SUM(A1:A2)<=A3', true], ['=SUM(A1:A2)>A3', false], ['=0.1<0.2', true], ['=1=1.0000001', false]]) assert.equal(calc(wb, f), w, f); });
test('백분율 칸과 괄호 음수', () => { const wb = book([['10%']]); wb.input(wb.sheet, 0, 0, '5'); assert.equal(wb.sheet.val(0, 0), 0.05); wb.input(wb.sheet, 0, 0, '0.1'); assert.equal(wb.sheet.val(0, 0), 0.1); for (const [t, v] of [['(1,000)', -1000], ['(30)', -30], ['(₩5)', -5], ['(-3)', '(-3)'], ['(주)회사', '(주)회사']]) assert.equal(XL.parseInput(t).v, v); });
test('WEEKNUM 유형, CSV 작은따옴표', () => { assert.equal(calc(book([[1]]), '=WEEKNUM(DATE(2026,1,4),11)'), 1); assert.equal(calc(book([[1]]), '=WEEKNUM(DATE(2026,1,4))'), 2); assert.equal(XL.fromCSV("'90s,1").sheet.val(0, 0), "'90s"); });

// 손으로 만든 xlsx를 읽는다
const zipOf = async (cells, extra = {}) => XL._zip([['_rels/.rels', '<R><Relationship Id="a" Type="x/officeDocument" Target="xl/workbook.xml"/></R>'], ['xl/workbook.xml', `<workbook><sheets><sheet name="S" r:id="r1"/><sheet name="숨음" state="hidden" r:id="r2"/></sheets><definedNames><definedName name="Amt">S!$B$2:$B$4</definedName><definedName name="세율">0.1</definedName></definedNames></workbook>`], ['xl/_rels/workbook.xml.rels', '<R><Relationship Id="r1" Type="x/worksheet" Target="s1.xml"/><Relationship Id="r2" Type="x/worksheet" Target="s2.xml"/><Relationship Id="r3" Type="x/styles" Target="st.xml"/></R>'], ['xl/st.xml', '<styleSheet><fonts><font/></fonts><fills><fill/></fills><borders><border/></borders><cellXfs><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="31" fontId="0" fillId="0" borderId="0"/></cellXfs></styleSheet>'], ['xl/s2.xml', '<worksheet><sheetData/></worksheet>'], ['xl/s1.xml', `<worksheet><sheetData>${cells}</sheetData></worksheet>`], ['xl/_rels/s1.xml.rels', '<R><Relationship Id="t" Type="x/table" Target="t1.xml"/></R>'], ['xl/t1.xml', '<table displayName="T1" ref="A1:B4"><tableColumns><tableColumn name="이름"/><tableColumn name="amt"/></tableColumns></table>'], ...Object.entries(extra)]);
test('엑셀 파일: 이름, 표 참조, 외부 참조, 새 함수, 한국 날짜, 숨긴 시트', async () => {
  const c = (a, f, v, at = '') => `<c r="${a}"${at}>${f ? `<f>${f}</f>` : ''}<v>${v}</v></c>`;
  const wb = await XL.readXlsx(await zipOf(`<row r="1">${c('A1', '', '이름', ' t="str"')}${c('B1', '', 'amt', ' t="str"')}</row><row r="2">${c('B2', '', 10)}${c('C2', 'T1[[#This Row],[amt]]*2', 20)}</row><row r="3">${c('B3', '', 20)}</row><row r="4">${c('B4', '', 30)}</row><row r="6">${c('A6', 'SUM(Amt)*세율', 6)}${c('B6', 'SUM(T1[amt])', 60)}${c('C6', "'[1]My Sheet'!A1", 777)}${c('D6', '_xlfn._xlws.FILTER(B2:B4,B2:B4&gt;10)', 20)}${c('E6', '', 46380, ' s="1"')}${c('F6', '_xlfn.CONCAT(B2,B3)', '1020', ' t="str"')}</row>`)), s = wb.sheets[0];
  wb.input(s, 1, 1, '1000'); assert.equal(s.val(5, 0), 105); assert.equal(s.val(5, 1), 1050); assert.equal(s.val(1, 2), 2000); assert.equal(s.val(5, 2), 777); assert.equal(s.val(5, 3), 20); assert.equal(s.text(5, 4), '2026년 12월 24일'); assert.equal(s.val(5, 5), '100020'); assert.equal(wb.frozen(), 2);
  const files = XL._unzip(await XL.writeXlsx(wb)), x = await files.get('xl/worksheets/sheet1.xml')(), w = await files.get('xl/workbook.xml')();
  assert.match(x, /<f>_xlfn\._xlws\.FILTER\(/); assert.match(x, /<f>_xlfn\.CONCAT\(/); assert.match(w, /name="숨음"[^>]*state="hidden"/);
});
test('배열 계산이 필요한 수식은 배열 수식으로 저장', async () => {
  const wb = book([['x', 1], ['y', 2], ['x', 3]]), s = wb.sheet, F = ['=SUM((A1:A3="x")*B1:B3)', '=SUM(IF(B1:B3>1,B1:B3))', '=SUMPRODUCT((A1:A3="x")*B1:B3)', '=SUM(B1:B3)*2', '=SUM(COUNTIF(A1:A3,{"x","y"}))', '=SUM(LEN(A1:A3))']; F.forEach((f, i) => wb.input(s, i, 4, f));
  const x = await XL._unzip(await XL.writeXlsx(wb)).get('xl/worksheets/sheet1.xml')(); assert.deepEqual([1, 2, 3, 4, 5, 6].map(i => new RegExp(`r="E${i}"[^>]*><f t="array" ref="E${i}"`).test(x)), [true, true, false, false, false, true]);
});
test('엑셀 한도를 넘는 글자는 저장 전에 알린다', async () => { const wb = book([['a']]); wb.tx(() => wb.put(wb.sheet, 0, 0, { v: 'x'.repeat(40000) })); await assert.rejects(XL.writeXlsx(wb), /A1/); });
