// 주차 퍼즐을 미리 만들어 src/js/parkdata.js 로 저장한다 (node tools/genpark.js)
const fs = require('fs'), path = require('path');
require('../src/js/puzzle.js');
let a = 7; G.rand = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const out = [[3, 4, 12], [5, 6, 12], [7, 11, 10]].map(([lo, hi, n]) => { const l = []; while (l.length < n) { const p = G.makePark(lo, hi); if (p) l.push(p); } console.log(lo, hi, l.map(p => p.best).join()); return l; });
fs.writeFileSync(path.join(__dirname, '../src/js/parkdata.js'), '// 자동 생성: tools/genpark.js\nvar G = globalThis.G = globalThis.G || {};\nG.PARK = ' + JSON.stringify(out) + ';\n');
