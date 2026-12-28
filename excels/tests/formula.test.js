const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/format.js'); require('../js/formula.js');
const XL = globalThis.XL;

// A1:C5 고정 자료
const DATA = [
  [1, '사과', 10], [2, '배', 20], [3, '사과즙', 30], [null, 'x', '40'], [5, true, null],
];
const sheet = {};
const ctx = {
  sheet, r: 9, c: 9, getSheet: n => n === '시트 2' ? sheet : null, extent: () => ({ r: 4, c: 2 }),
  value: (s, r, c) => DATA[r]?.[c] ?? null, rowHidden: () => false, isSubtotal: () => false,
};
const run = f => { const v = XL.evaluate(XL.compile('=' + f).ast, ctx); return v instanceof XL.Err ? v.code : v; };
const table = (name, cases) => test(name, () => {
  for (const [f, want] of cases) {
    const got = run(f);
    if (typeof want === 'number') assert.ok(typeof got === 'number' && Math.abs(got - want) < 6e-5, `=${f} → ${got}, 기대 ${want}`);
    else assert.equal(got, want, `=${f}`);
  }
});

table('연산자', [
  ['1+2*3', 7], ['(1+2)*3', 9], ['-2^2', 4], ['2^3^2', 64], ['50%*2', 1], ['"a"&1+1', 'a2'], ['1=1', true], ['"A"="a"', true],
  ['1<"a"', true], ['1/0', '#DIV/0!'], ['"a"+1', '#VALUE!'], ['"3"+1', 4], ['0.1+0.2-0.3', 0], ['#N/A+1', '#N/A'], ['Z99', 0], ['--"5"', 5], ['1<>2', true], ['FOO(1)', '#NAME?'], ['없는이름', '#NAME?'],
]);
table('집계', [
  ['SUM(A1:A5)', 11], ['SUM(C1:C5)', 60], ['SUM("5",TRUE)', 6], ['SUM(A:A)', 11], ['AVERAGE(A1:A5)', 2.75], ['COUNT(A1:C5)', 7], ['COUNTA(A1:C5)', 13], ['COUNTBLANK(A1:C5)', 2],
  ['MAX(A1:A5)', 5], ['MEDIAN(A1:A5)', 2.5], ['STDEV(1,2,3,4)', 1.2909944], ['LARGE(A1:A5,2)', 3], ['RANK(2,A1:A5)', 3], ['SUMPRODUCT(A1:A3,C1:C3)', 140], ['SUMPRODUCT((A1:A3>1)*C1:C3)', 50], ['SUBTOTAL(9,A1:A5)', 11],
  ["SUM('시트 2'!A1:A3)", 6], ['SUM(없음!A1)', '#REF!'], ['AVERAGE(B1:B4)', '#DIV/0!'],
]);
table('조건 집계', [
  ['SUMIF(A1:A5,">=2",C1:C5)', 50], ['COUNTIF(B1:B5,"사과*")', 2], ['COUNTIF(B1:B5,"사과")', 1], ['SUMIFS(C1:C5,B1:B5,"사과",A1:A5,1)', 10], ['COUNTIF(A1:A5,"")', 1], ['COUNTIF(A1:A5,"<>")', 4], ['AVERAGEIF(A1:A5,">1")', 10 / 3], ['MAXIFS(C1:C5,A1:A5,"<3")', 20], ['SUMIF(A:A,">1",C:C)', 50],
]);
table('찾기', [
  ['VLOOKUP(2,A1:C3,3,FALSE)', 20], ['VLOOKUP(2.5,A1:C3,2)', '배'], ['VLOOKUP(9,A1:C3,2,0)', '#N/A'], ['VLOOKUP(1,A1:C3,4,0)', '#REF!'], ['MATCH("배",B1:B3,0)', 2], ['INDEX(A1:C3,2,3)', 20], ['INDEX(C1:C3,MATCH("사과즙",B1:B3,0))', 30],
  ['XLOOKUP("배",B1:B3,C1:C3)', 20], ['XLOOKUP("감",B1:B3,C1:C3,"없음")', '없음'], ['SUM(INDEX(A1:C3,0,3))', 60], ['SUM(OFFSET(A1,0,2,3,1))', 60], ['INDIRECT("C"&2)', 20], ['ROW()', 10], ['COLUMN(C1)', 3], ['ROWS(A1:A7)', 7], ['HLOOKUP(1,A1:C3,2,0)', 2],
]);
table('논리·오류', [
  ['IF(1>2,1/0,"ok")', 'ok'], ['IF(FALSE,1)', false], ['IFERROR(1/0,"오류")', '오류'], ['IFNA(NA(),3)', 3], ['IFS(FALSE,1,TRUE,2)', 2], ['AND(TRUE,1)', true], ['OR(FALSE,0)', false], ['ISBLANK(A4)', true], ['ISERROR(1/0)', true], ['SWITCH(2,1,"a",2,"b")', 'b'], ['CHOOSE(2,"a","b")', 'b'], ['NOT(FALSE)', true], ['ISNUMBER(C4)', false],
]);
table('수학', [
  ['ROUND(2.5,0)', 3], ['ROUND(1.005,2)', 1.01], ['ROUND(-2.5,0)', -3], ['ROUND(1234,-2)', 1200], ['ROUNDUP(1.21,1)', 1.3], ['ROUNDDOWN(-1.29,1)', -1.2], ['ROUNDDOWN(0.29*100,0)', 29], ['INT(-1.5)', -2], ['MOD(-3,2)', 1], ['MOD(0.3,0.1)', 0], ['CEILING(23,5)', 25], ['FLOOR(23,5)', 20], ['LOG10(1000)', 3], ['LOG(8,2)', 3], ['SQRT(-1)', '#NUM!'], ['GCD(12,18)', 6], ['FACT(5)', 120],
]);
table('글자', [
  ['LEFT("안녕하세요",2)', '안녕'], ['RIGHT("abc",2)', 'bc'], ['MID("abcdef",2,3)', 'bcd'], ['LEN("가나다")', 3], ['SUBSTITUTE("a-b-c","-","",2)', 'a-bc'], ['TEXTJOIN(", ",TRUE,A1:A5)', '1, 2, 3, 5'], ['TEXT(1234.5,"#,##0.00")', '1,234.50'], ['TEXT(DATE(2026,12,24),"yyyy-mm-dd aaaa")', '2026-12-24 목요일'], ['FIND("b","abc")', 2], ['SEARCH("B","abc")', 2], ['PROPER("hello world")', 'Hello World'], ['TRIM("  a  b ")', 'a b'], ['VALUE("1,234")', 1234], ['CONCAT(A1:A3)', '123'], ['REPT("ab",2)', 'abab'], ['""""', '"'],
]);
table('날짜', [
  ['DATE(2026,1,1)', 46023], ['DATE(1900,1,1)', 1], ['DATE(1900,3,1)', 61], ['YEAR(46023)', 2026], ['MONTH(DATE(2026,14,1))', 2], ['EDATE(DATE(2026,1,31),1)', 46081], ['EOMONTH(DATE(2024,2,1),0)', 45351], ['WEEKDAY(DATE(2026,12,24))', 5], ['DATEDIF(DATE(2020,3,15),DATE(2026,3,14),"Y")', 5], ['NETWORKDAYS(DATE(2026,12,21),DATE(2026,12,27))', 5], ['WORKDAY(DATE(2026,12,25),1)', 46384], ['DATEVALUE("2026-01-01")', 46023], ['HOUR(0.75)', 18],
]);
table('재무', [['PMT(0.05/12,360,100000)', -536.8216], ['FV(0.05,10,-100)', 1257.7893], ['NPV(0.1,100,100)', 173.5537], ['RATE(12,-100,1000)', 0.0292285], ['NPER(0.01,-100,1000)', 10.5886], ['PV(0.05,10,-100)', 772.1735]]);

test('문법 오류는 예외', () => { for (const f of ['=1+', '=SUM(1', '=(1', '=1 2', '="a', '=IF()', '=)']) assert.throws(() => XL.compile(f), Error, f); });
test('참조 이동', () => {
  const s = XL.shiftFormula;
  assert.equal(s('=A1+$B$2*C$3&"A1"', 1, 1), '=B2+$B$2*D$3&"A1"');
  assert.equal(s('=A1', -1, 0), '=#REF!');
  assert.equal(s('=SUM(A:A, 2:2)+LOG10(A1)', 1, 1), '=SUM(B:B, 3:3)+LOG10(B2)');
  assert.equal(s("='내 시트'!A1+매출!B1", 1, 0), "='내 시트'!A2+매출!B2");
});
test('표시 형식', () => {
  for (const [v, f, want] of [
    [1234567.891, '#,##0', '1,234,568'], [-1234, '#,##0;[Red](#,##0)', '(1,234)'], [0.1234, '0.0%', '12.3%'], [0, '#,##0;-#,##0;"-"', '-'], [5, '000', '005'], [1234, '"₩"#,##0', '₩1,234'], [-5, '"₩"#,##0', '-₩5'], [12345, '0.00E+00', '1.23E+04'],
    [0.5, 'AM/PM h:mm', 'PM 12:00'], [1.5, '[h]:mm', '36:00'], [46023, 'yyyy"년" m"월" d"일"', '2026년 1월 1일'], [46023.5, 'yyyy-mm-dd hh:mm', '2026-01-01 12:00'], ['가', '@', '가'], [1500000, '#,##0,', '1,500'], [0.5, '#.##', '.5'], [3, '#.##', '3.'], [1.005, '0.00', '1.01'], [123456789012, 'General', '123456789012'], [0.1 + 0.2, 'General', '0.3'], [1e20, 'General', '1E+20'], [1234.5, '_-* #,##0.00_-', ' 1,234.50 '], [5551234, '000-0000', '555-1234'], [-0.001, '0.00', '0.00'], [46023, '[$-412]yyyy/m/d', '2026/1/1'],
  ]) assert.equal(XL.formatValue(v, f).text, want, `${v} ${f}`);
});
test('입력 해석', () => {
  const p = t => XL.parseInput(t);
  assert.deepEqual(p('1,234'), { v: 1234, nf: '#,##0' }); assert.equal(p('01012345678').v, '01012345678'); assert.equal(p('0.5').v, 0.5); assert.equal(p('0').v, 0);
  assert.equal(p('12%').v, 0.12); assert.equal(p('₩1,000').v, 1000); assert.equal(p('-₩5').v, -5); assert.equal(p('2026-01-01').v, 46023); assert.equal(p('2026-02-30').v, '2026-02-30'); assert.equal(p('2026. 1. 1.').v, 46023);
  assert.equal(p('2026년 1월 1일').v, 46023); assert.equal(p('오후 1:30').v, 0.5625); assert.equal(p("'123").v, '123'); assert.equal(p('true').v, true); assert.equal(p('1-2-3').v, '1-2-3'); assert.equal(p('1234567890123456').v, '1234567890123456'); assert.equal(p('-').v, '-'); assert.equal(p('010-1234-5678').v, '010-1234-5678');
});
test('편집 글자는 다시 입력하면 같은 값', () => {
  for (const [v, nf] of [[46023, 'yyyy-mm-dd'], [46023.25, 'yyyy-mm-dd hh:mm'], [0.125, '0%'], ['123'], ['=a'], ["'a"], [true], [1e21], [-1.5], ['010'], ['TRUE'], [XL.E.NA], [0.07, '0%']]) assert.equal(XL.parseInput(XL.editText(v, nf)).v, v);
});
