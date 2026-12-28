const test = require('node:test');
const assert = require('node:assert/strict');
for (const f of ['format', 'formula', 'model', 'chart', 'files']) require(`../js/${f}.js`);
const XL = globalThis.XL;
function sample() {
  const wb = new XL.Workbook(), s = wb.sheet, I = (r, c, t) => wb.input(s, r, c, t);
  wb.tx(() => {
    ['월', '매출', '비용'].forEach((t, c) => I(0, c, t)); [['1월', 100, 80], ['2월', 150, 90], ['3월', 130, 70]].forEach((x, r) => x.forEach((v, c) => I(r + 1, c, String(v))));
    I(4, 1, '=SUM(B2:B4)'); I(5, 0, '010-0000-0000'); I(5, 1, '2026-12-24'); I(6, 0, ' <a> & "b"\n둘째 줄 '); I(6, 1, '=1/0'); I(6, 2, 'TRUE'); I(7, 0, '=IFS(TRUE;"참")'); I(8, 0, '01012345678'); I(8, 1, '=A9&"!"');
    wb.setStyle(s, { r1: 0, c1: 0, r2: 0, c2: 2 }, { b: true, bg: '#ffee00', fc: '#ff0000', al: 'center', fs: 14, bb: 'medium #123456', wr: true }); wb.merge(s, { r1: 9, c1: 0, r2: 10, c2: 1 }); s.m.cols[0] = 150; s.m.rows[2] = 40; s.m.man[2] = 1; s.m.freeze = { r: 1, c: 0 }; s.m.hc[5] = 1;
    s.m.charts.push({ id: 'a', type: 'column', sheet: s.id, ref: { r1: 0, c1: 0, r2: 3, c2: 2 }, title: '매출 <비용>', x: 300, y: 50, w: 480, h: 300 });
    wb.setFilter(s, { r1: 0, c1: 0, r2: 3, c2: 2 }); wb.filterColumn(s, 0, ['2월']);
  });
  const t = wb.addSheet(); wb.renameSheet(t, "둘째 '시' 트"); wb.input(t, 0, 0, '=시트1!B5'); return wb;
}
module.exports = { sample };
test('xlsx 왕복', async () => {
  const w = await XL.readXlsx(await XL.writeXlsx(sample())), s = w.sheets[0], v = (r, c) => s.val(r, c);
  assert.deepEqual(w.sheets.map(x => x.name), ['시트1', "둘째 '시' 트"]); assert.equal(v(4, 1), 380); assert.equal(s.get(4, 1).f, '=SUM(B2:B4)'); assert.equal(v(5, 0), '010-0000-0000'); assert.equal(s.text(5, 1), '2026-12-24'); assert.equal(v(6, 0), ' <a> & "b"\n둘째 줄 '); assert.equal(v(6, 1).code, '#DIV/0!'); assert.equal(v(6, 2), true); assert.equal(v(7, 0), '참'); assert.equal(v(8, 0), '01012345678');
  assert.deepEqual({ ...s.style(0, 0) }, { b: true, bg: '#ffee00', fc: '#ff0000', al: 'center', fs: 14, bb: 'medium #123456', wr: true }); assert.deepEqual(s.m.merges, [{ r1: 9, c1: 0, r2: 10, c2: 1 }]); assert.equal(s.m.cols[0], 150); assert.equal(s.m.rows[2], 40); assert.equal(s.m.freeze.r, 1); assert.equal(s.m.hc[5], 1);
  const ch = s.m.charts[0]; assert.equal(ch.title, '매출 <비용>'); assert.equal(ch.type, 'column'); assert.deepEqual(ch.ref, { r1: 0, c1: 0, r2: 3, c2: 2 }); assert.equal(ch.x, 300); assert.equal(ch.w, 480);
  assert.deepEqual(s.m.filter.ex, { 0: ['2월'] }); assert.equal(s.rowHidden(2), true); assert.equal(w.sheets[1].val(0, 0), 380);
});
test('CSV', () => {
  assert.deepEqual(XL.parseCSV('a,"b,""c""\nd",\r\n1,2,3\r\n'), [['a', 'b,"c"\nd', ''], ['1', '2', '3']]); assert.deepEqual(XL.parseCSV('a\tb\n'), [['a', 'b']]); assert.deepEqual(XL.parseCSV('\ufeff이름\n""'), [['이름'], ['']]);
  const cp949 = new Uint8Array([0xc0, 0xcc, 0xb8, 0xa7, 0x2c, 0x30, 0x31, 0x30, 0x31]); const wb = XL.fromCSV(XL.decodeText(cp949)); assert.equal(wb.sheet.val(0, 0), '이름'); assert.equal(wb.sheet.val(0, 1), '0101');
  const s = sample().sheets[0]; const back = XL.parseCSV(XL.toCSV(s)); assert.equal(back[6][0], ' <a> & "b"\n둘째 줄 '); assert.equal(back[4][1], '380');
});
test('잘못된 파일은 한국어로 안내', async () => { await assert.rejects(XL.readXlsx(new Uint8Array([1, 2, 3])), XL.UserError); await assert.rejects(XL.readXlsx(new Uint8Array([0xd0, 0xcf, 1])), /xls/); });
