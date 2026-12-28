const test = require('node:test'), assert = require('node:assert');
for (const f of ['data', 'sim', 'map', 'puzzle', 'parkdata']) require('../src/js/' + f + '.js');
const seed = n => { let a = n; G.rand = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

test('모든 단지 지도의 장소는 시작점에서 걸어갈 수 있다', () => {
  G.STAGES.forEach((st, i) => {
    const m = G.makeMap(i);
    assert.ok(m.walk(m.start.x, m.start.y), st.name + ' 시작점');
    for (const k in m.spots) m.spots[k].forEach(p => assert.ok(G.findPath(m, m.start, p) !== null, `${st.name} ${k} ${p.x},${p.y}`));
    assert.ok(m.spots[G.BOSSES[i].spot].length, st.name + ' 핵심 사건 장소');
  });
});
test('단지마다 모든 계절에 민원이 생긴다', () => {
  seed(1);
  G.STAGES.forEach((_, i) => { const s = G.newState(); G.startStage(s, i); const m = G.makeMap(i);
    for (let q = 0; q < 4; q++) { s.totalDay = q * 5 + 1; s.tasks = []; assert.ok(G.spawnTask(s, m.spots)); } });
});
test('퀴즈, 사건 데이터가 올바르다', () => {
  G.CERT_ORDER.forEach(c => G.QUIZ[c].forEach(q => assert.ok(q[1][q[2]] !== undefined)));
  G.EVENTS.forEach(e => { assert.ok(G.RESIDENTS[e.who]); e.c.forEach(c => { assert.ok(c.r); if (c.check) assert.ok(c.bad && c.br && G.SKILLS[c.check[0]], e.id); }); });
  for (const k in G.TASKS) assert.ok(G.SKILLS[G.TASKS[k].sk]);
});
test('시간이 지나면 민원이 만료되고 만족도가 떨어진다', () => {
  seed(2); const s = G.newState(), m = G.makeMap(0); const t = G.spawnTask(s, m.spots, 'light'); s.nextSpawn = 9999;
  const before = s.sat; const ev = G.advance(s, t.limit + 1, m.spots);
  assert.equal(ev[0].k, 'expire'); assert.ok(s.sat < before); assert.equal(s.tasks.length, 0);
});
test('직원에게 맡기면 알아서 해결한다', () => {
  seed(3); const s = G.newState(); G.startStage(s, 1); const m = G.makeMap(1); s.nextSpawn = 9999;
  assert.ok(G.hire(s, 'tech')); assert.ok(!G.hire(s, 'tech'), '정원 초과');
  const t = G.spawnTask(s, m.spots, 'leak'); assert.ok(G.delegate(s, t.id));
  const ev = G.advance(s, 120, m.spots); assert.ok(ev.some(e => e.k === 'staff')); assert.equal(s.done, 1);
});
test('배관 퍼즐은 항상 풀 수 있고 처음엔 풀려 있지 않다', () => {
  seed(4); for (let i = 0; i < 200; i++) { const p = G.makePipe(4 + i % 4, 4 + i % 2); const c = p.cell.map((v, j) => p.solved[j] || v);
    assert.ok(G.pipeFlow(c, p.w, p.h).done); assert.ok(!G.pipeFlow(p.cell, p.w, p.h).done); } });
test('주차 퍼즐은 항상 풀 수 있다', () => {
  G.PARK.flat().forEach(p => { assert.ok(p.cars.length > 3); assert.equal(G.solvePark(p.cars), p.best); });
});
test('상대 의도에 맞게 대응하면 이기고, 엉뚱하게 대응하면 불리하다', () => {
  const run = (stage, talk, lv, smart, boss) => { let w = 0; for (let i = 0; i < 300; i++) { seed(i); const s = G.newState(); s.stage = stage; s.skills.talk = talk; s.lv = lv; s.items.coffee = 0;
    const b = G.newBattle(s, { t: G.pick(Object.keys(G.TYPES)) }, boss); while (!b.over) G.battleTurn(s, b, smart ? (b.trust >= 3 ? 'solve' : G.INTENTS[b.intent].counter) : G.pick(['firm', 'empathy', 'rule', 'listen', 'solve'])); if (b.over === 'win') w++; } return w / 300; };
  const rows = [[0, 1, 1], [0, 2, 3], [2, 4, 8], [4, 6, 14], [5, 7, 18]].map(([st, t, l]) => ({ 단지: st + 1, 소통: t, 정답: run(st, t, l, true), 정답보스: run(st, t, l, true, true), 무작위: run(st, t, l, false) }));
  console.table(rows); rows.forEach(r => { assert.ok(r.정답 > .9); assert.ok(r.정답보스 > .75); assert.ok(r.무작위 < r.정답); });
});
// 자동 플레이 봇으로 처음부터 끝까지 진행 가능한지 확인
const bot = (n, skill) => {
  seed(n); const s = G.newState(); const table = [];
  for (let st = 0; st < 6; st++) {
    if (st) G.startStage(s, st, 'budget'); const m = G.makeMap(st); let d = 0, low = 100;
    for (; d < 60; d++) {
      while (s.sp && G.learn(s, Object.keys(s.skills).sort((a, b) => s.skills[a] - s.skills[b])[0]));
      for (const k of ['desk', 'tech', 'clean', 'guard', 'tech', 'clean', 'desk', 'guard']) if (s.staff.length < G.STAGES[st].staffMax && s.staff.reduce((a, w) => a + G.wage(s, w.k), 0) < G.STAGES[st].income * .45) G.hire(s, k);
      for (const k in G.UPGRADES) if (s.budget > G.cost(s, G.UPGRADES[k].cost) * 1.5) G.invest(s, k);
      for (const k of ['book', 'shoes', 'cart', 'suit', 'radio', 'box']) G.buyTool(s, k);
      while (s.minute < G.DAY_END && s.hp > 5) {
        s.tasks.slice().forEach(t => { if (!t.staff && s.tasks.length > 2) G.delegate(s, t.id); });
        const t = s.tasks.filter(t => !t.staff).sort((a, b) => a.left - b.left)[0];
        if (t && s.hp > 20) { G.advance(s, 30 + st * 4, m.spots); if (s.tasks.includes(t)) { G.resolve(s, t.id, G.rand() < skill ? .5 + G.rand() * .5 : 0); G.advance(s, G.taskTime(s, t), m.spots); } }
        else G.advance(s, 15, m.spots);
        if (s.minute > 740 && !s.log.event) { s.log.event = true; s.hp = Math.min(G.maxHp(s), s.hp + 20); const e = G.pickEvent(s); if (e) G.chooseEvent(s, e.c[0]); }
      }
      low = Math.min(low, s.sat); if (s.sat <= 0) return { fail: st, table };
      const c = G.STAGES[st].goal.cert; if (c && s.study >= G.CERTS[c].need) s.certs[c] = 1;
      if (G.ready(s)) break;
      G.evening(s, c && !s.certs[c] ? 'study' : s.sat < G.STAGES[st].goal.sat ? 'party' : 'rest'); if (c && s.study >= G.CERTS[c].need) s.certs[c] = 1;
      G.nextDay(s);
    }
    table.push({ 단지: G.STAGES[st].name, 일수: d + 1, 레벨: s.lv, 만족도: Math.round(s.sat), 최저: Math.round(low), 해결: s.done, 놓침: s.expired, 예산: Math.round(s.budget), 돈: s.money, 직원: s.staff.length, 투자: Object.keys(s.ups).length });
  }
  return { fail: null, table };
};
test('자동 플레이: 보통 실력이면 끝까지 갈 수 있고 진행 속도가 적당하다', () => {
  for (const [n, k] of [[1, .9], [2, .8], [3, .7]]) { const r = bot(n, k); console.log('성공률', k); console.table(r.table); assert.equal(r.fail, null); r.table.forEach(t => assert.ok(t.일수 <= 16, t.단지 + ' ' + t.일수 + '일')); }
});
