const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/format.js'); require('../js/formula.js'); require('../js/model.js');
const XL = globalThis.XL;
const P = a => { const m = /^([A-Z]+)(\d+)$/.exec(a); return [+m[2] - 1, XL.colIndex(m[1])]; };
const R = a => { const [x, y = x] = a.split(':'); const [r1, c1] = P(x), [r2, c2] = P(y); return { r1, c1, r2, c2 }; };
function book(o = {}) { const wb = new XL.Workbook(); wb.tx(() => { for (const k in o) wb.input(wb.sheet, ...P(k), String(o[k])); }); return wb; }
const V = (wb, a, s = wb.sheet) => { const v = s.val(...P(a)); return v instanceof XL.Err ? v.code : v; };
const Fm = (wb, a, s = wb.sheet) => s.get(...P(a))?.f;
const put = (wb, a, t, s = wb.sheet) => wb.input(s, ...P(a), t);
const col = (wb, c, n) => Array.from({ length: n }, (_, i) => V(wb, c + (i + 1)));

test('값이 바뀌면 이어진 수식이 다시 계산된다', () => {
  const wb = book({ A1: 1, A2: '=A1*2', A3: '=SUM(A1:A2)', B1: '=A3+1' });
  assert.equal(V(wb, 'B1'), 4); put(wb, 'A1', '10'); assert.equal(V(wb, 'B1'), 31); put(wb, 'A2', ''); assert.equal(V(wb, 'B1'), 11);
  put(wb, 'C1', '=SUM(D:D)'); put(wb, 'D500', '7'); assert.equal(V(wb, 'C1'), 7);
});
test('순환 참조', () => {
  const wb = book({ A1: '=B1', B1: '=A1+1', C1: '=B1', D1: '=D1', E1: '=SUM(E1:E3)' });
  for (const a of ['A1', 'B1', 'C1', 'D1', 'E1']) assert.equal(V(wb, a), '#CIRC!');
  put(wb, 'A1', '5'); assert.equal(V(wb, 'C1'), 6);
});
test('수식 1만 개 연쇄', () => {
  const wb = new XL.Workbook(), s = wb.sheet;
  wb.tx(() => { wb.put(s, 0, 0, { v: 1 }); for (let i = 1; i < 20000; i++) wb.put(s, i, 0, { f: `=A${i}+1`, v: 0 }); });
  assert.equal(s.val(19999, 0), 20000); put(wb, 'A1', '2'); assert.equal(s.val(19999, 0), 20001);
});
test('INDIRECT는 계산 순서와 무관', () => { const wb = book({ A1: '=INDIRECT("B1")', B1: '=C1*2', C1: 4 }); assert.equal(V(wb, 'A1'), 8); put(wb, 'C1', '5'); assert.equal(V(wb, 'A1'), 10); });
test('실행 취소와 다시 실행', () => {
  const wb = book({ A1: 1, A2: '=A1+1' }); put(wb, 'A1', '5'); wb.setStyle(wb.sheet, R('A1'), { b: true }); wb.insert(wb.sheet, 'r', 0, 2);
  assert.equal(Fm(wb, 'A4'), '=A3+1'); wb.undo(); assert.equal(Fm(wb, 'A2'), '=A1+1'); assert.equal(V(wb, 'A2'), 6); wb.undo(); assert.equal(wb.sheet.style(0, 0).b, undefined); wb.undo(); assert.equal(V(wb, 'A2'), 2);
  wb.redo(); wb.redo(); wb.redo(); assert.equal(V(wb, 'A4'), 6); assert.equal(wb.sheet.style(2, 0).b, true);
});
test('행·열 삽입과 삭제: 수식이 따라간다', () => {
  const wb = book({ A1: 1, A2: 2, A3: 3, B1: '=SUM(A1:A3)', B2: '=A3', B3: '=$A$2' }), s1 = wb.sheet; const s2 = wb.addSheet(); put(wb, 'A1', '=시트1!A3', s2);
  wb.insert(s1, 'r', 1); assert.equal(Fm(wb, 'B1', s1), '=SUM(A1:A4)'); assert.equal(Fm(wb, 'A1', s2), '=시트1!A4'); assert.equal(V(wb, 'A1', s2), 3);
  wb.remove(s1, 'r', 2); assert.equal(V(wb, 'B1', s1), 4); assert.equal(V(wb, 'B3', s1), '#REF!');
  wb.undo(); assert.equal(V(wb, 'B4', s1), 2);
  wb.insert(s1, 'c', 0); assert.equal(Fm(wb, 'C1', s1), '=SUM(B1:B4)'); wb.remove(s1, 'c', 1); assert.equal(V(wb, 'B1', s1), '#REF!');
});
test('시트 이름 변경과 삭제', () => {
  const wb = book({ A1: 7 }), a = wb.sheet, b = wb.addSheet(); put(wb, 'A1', '=시트1!A1', b);
  wb.renameSheet(a, '내 매출'); assert.equal(Fm(wb, 'A1', b), "='내 매출'!A1"); assert.equal(V(wb, 'A1', b), 7); assert.throws(() => wb.renameSheet(b, '내 매출'), /이미/);
  wb.deleteSheet(a); assert.equal(V(wb, 'A1', b), '#REF!'); wb.undo(); assert.equal(V(wb, 'A1', b), 7);
});
test('정렬', () => { const wb = book({ A1: 3, A2: '나', A4: 1, A5: '가', B1: '=A1&"x"', B4: '=A4&"x"' }); wb.sort(wb.sheet, R('A1:B5'), 0, false); assert.deepEqual(col(wb, 'A', 5), [1, 3, '가', '나', null]); assert.equal(V(wb, 'B1'), '1x'); wb.sort(wb.sheet, R('A1:B5'), 0, true); assert.deepEqual(col(wb, 'A', 5), ['나', '가', 3, 1, null]); });
test('채우기', () => {
  const f = (o, src, dst, c, n) => { const wb = book(o); wb.fill(wb.sheet, R(src), R(dst)); return col(wb, c, n); };
  assert.deepEqual(f({ A1: 1, A2: 3 }, 'A1:A2', 'A1:A4', 'A', 4), [1, 3, 5, 7]); assert.deepEqual(f({ A1: 5 }, 'A1', 'A1:A3', 'A', 3), [5, 5, 5]);
  assert.deepEqual(f({ A1: '11월' }, 'A1', 'A1:A3', 'A', 3), ['11월', '12월', '1월']); assert.deepEqual(f({ A1: '금' }, 'A1', 'A1:A3', 'A', 3), ['금', '토', '일']); assert.deepEqual(f({ A1: '제품01' }, 'A1', 'A1:A2', 'A', 2), ['제품01', '제품02']);
  assert.deepEqual(f({ A1: '2026-01-31', A2: '2026-02-01' }, 'A1:A2', 'A1:A3', 'A', 3), [46053, 46054, 46055]); assert.deepEqual(f({ A1: '2026-01-01', A2: '2026-02-01' }, 'A1:A2', 'A1:A3', 'A', 3), [46023, 46054, 46082]);
  const wb = book({ A1: 1, A2: 2, B1: '=A1*10' }); wb.fill(wb.sheet, R('B1'), R('B1:B2')); assert.equal(V(wb, 'B2'), 20);
  assert.deepEqual(f({ A3: 3, A4: 4 }, 'A3:A4', 'A1:A4', 'A', 4), [1, 2, 3, 4]);
});
test('복사와 잘라내기', () => {
  const wb = book({ A1: 1, B1: '=A1', C1: '=B1' }), s = wb.sheet;
  wb.paste(s, R('B2'), wb.copy(s, R('B1'))); assert.equal(Fm(wb, 'B2'), '=A2');
  const c = wb.copy(s, R('B1')); c.cut = true; wb.paste(s, R('D5'), c); assert.equal(Fm(wb, 'D5'), '=A1'); assert.equal(Fm(wb, 'C1'), '=D5'); assert.equal(s.get(0, 1), undefined);
  wb.paste(s, R('F1:F4'), wb.copy(s, R('A1'))); assert.deepEqual(col(wb, 'F', 4), [1, 1, 1, 1]);
  const t = wb.addSheet(), k = wb.copy(s, R('C1:D5')); k.cut = true; wb.paste(t, R('A1'), k); assert.equal(Fm(wb, 'A1', t), '=B5'); assert.equal(Fm(wb, 'B5', t), '=시트1!A1'); assert.equal(V(wb, 'A1', t), 1);
});
test('필터와 SUBTOTAL', () => { const wb = book({ A1: '이름', B1: '값', A2: '가', B2: 1, A3: '나', B3: 2, A4: '가', B4: 4, D1: '=SUBTOTAL(9,B2:B4)' }), s = wb.sheet; wb.setFilter(s, R('A1:B4')); wb.filterColumn(s, 0, ['나']); assert.equal(s.rowHidden(2), true); assert.equal(V(wb, 'D1'), 5); wb.undo(); assert.equal(V(wb, 'D1'), 7); });
test('병합', () => { const wb = book({ B1: 5 }), s = wb.sheet; wb.merge(s, R('A1:B2')); assert.equal(V(wb, 'A1'), 5); assert.equal(s.get(0, 1), undefined); assert.ok(s.mergeAt(1, 1)); wb.insert(s, 'r', 1); assert.equal(s.m.merges[0].r2, 2); wb.undo(); wb.undo(); assert.equal(V(wb, 'B1'), 5); assert.equal(s.mergeAt(1, 1), undefined); });
test('열 전체 서식은 나중에 넣은 값에도 적용', () => { const wb = book({ A1: 1 }), s = wb.sheet; wb.setStyle(s, { r1: 0, c1: 0, r2: XL.MAX_R - 1, c2: 0 }, { nf: '0.00' }); put(wb, 'A9', '3'); assert.equal(s.text(8, 0), '3.00'); assert.equal(s.text(0, 0), '1.00'); });
test('수식 입력 다듬기', () => { const wb = book({ A1: '=sum(b1:b2', B1: 2, B2: '2026-01-01', C1: '=TODAY()', C2: '=B2+1' }); assert.equal(Fm(wb, 'A1'), '=SUM(B1:B2)'); assert.match(wb.sheet.text(0, 2), /^\d{4}-\d\d-\d\d$/); assert.equal(wb.sheet.text(1, 2), '2026-01-02'); assert.throws(() => put(wb, 'A1', '=1+*'), XL.UserError); assert.equal(Fm(wb, 'A1'), '=SUM(B1:B2)'); });
test('저장 자료 왕복', () => { const wb = book({ A1: 1, A2: '=A1/0', A3: '=NOPE(1)', B1: '010' }); wb.setStyle(wb.sheet, R('A1'), { b: true }); const w = XL.Workbook.fromJSON(JSON.parse(JSON.stringify(wb.toJSON()))); assert.equal(V(w, 'A2'), '#DIV/0!'); assert.equal(V(w, 'A3'), '#NAME?'); assert.equal(V(w, 'B1'), '010'); assert.equal(w.sheet.style(0, 0).b, true); });
test('성능: 5만 셀', () => { const wb = new XL.Workbook(), s = wb.sheet; const t = Date.now(); wb.tx(() => { for (let i = 0; i < 25000; i++) { wb.put(s, i, 0, { v: i }); wb.put(s, i, 1, { f: `=A${i + 1}*2+SUM($A$1:$A$10)`, v: 0 }); } }); put(wb, 'A1', '9'); wb.insert(s, 'r', 3); assert.ok(Date.now() - t < 4000, String(Date.now() - t)); });
