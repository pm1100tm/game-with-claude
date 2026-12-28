// 게임 규칙 (화면과 무관한 순수 로직)
var G = globalThis.G = globalThis.G || {};
(function () {
  G.rand = Math.random;
  const R = () => G.rand();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.clamp = clamp;
  G.pick = a => a[Math.floor(R() * a.length)];
  G.DAY_START = 480; G.DAY_END = 1200; G.WEEK = 5;

  G.newState = (name, look) => {
    const s = { v: 1, name: name || '김관리', look: look || 0, stage: 0, day: 1, totalDay: 1, minute: G.DAY_START, money: 20, budget: 0, sat: 50, fac: 70,
      hp: 110, lv: 1, xp: 0, sp: 0, skills: { tech: 1, talk: 1, admin: 1, body: 1 }, certs: {}, study: 0, tools: {}, items: { coffee: 2, tonic: 1 },
      staff: [], ups: {}, tasks: [], done: 0, totalDone: 0, expired: 0, bossDone: false, bossTry: 0, nextSpawn: 0, nextId: 1, flags: {}, seen: [], log: null, weather: 'clear', ended: false, best: 0 };
    G.startStage(s, 0);
    return s;
  };

  G.stage = s => G.STAGES[s.stage];
  G.season = s => Math.floor((s.totalDay - 1) / G.WEEK) % 4;
  G.maxHp = s => 100 + s.skills.body * 10;
  G.xpNeed = lv => 40 + lv * 34;
  // 만족도가 높을수록 더 올리기 어렵다
  const gain = (s, v) => { const d = v > 0 ? v * clamp((105 - s.sat) / 50, .2, 1.1) : v; s.sat = clamp(s.sat + d, 0, 100); return d; };
  G.cost = (s, base) => Math.round(base * G.stage(s).cost);
  G.wage = (s, k) => Math.round(G.STAFF[k].wage * G.stage(s).wage);
  G.speed = s => (s.tools.shoes ? 1.18 : 1) * (s.tools.cart ? 1.45 : 1) * (s.hp < 20 ? .65 : 1) * (s.weather !== 'clear' ? .92 : 1);
  G.clock = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');

  G.startStage = (s, idx, perk) => {
    const st = G.STAGES[idx];
    const keep = perk === 'staff' && s.staff.length ? s.staff.slice(0, 2) : [];
    Object.assign(s, { stage: idx, day: 1, minute: G.DAY_START, budget: Math.round(st.budget * (perk === 'budget' ? 1.6 : 1)), sat: 50, fac: 65, done: 0, expired: 0,
      bossDone: false, bossTry: 0, tasks: [], staff: keep.map(x => ({ k: x.k, n: x.n, task: null, left: 0 })), ups: {}, study: 0, nextSpawn: G.DAY_START + 12, hp: G.maxHp(s), seen: [] });
    if (perk === 'money') s.money += Math.round(st.pay * .9);
    G.newDayLog(s); G.rollWeather(s);
    return s;
  };

  G.newDayLog = s => { s.log = { done: 0, expired: 0, staff: 0, xp: 0, sat0: s.sat, budget0: s.budget, event: false }; };
  G.rollWeather = s => {
    const p = [.25, .45, .2, .4][G.season(s)];
    s.weather = R() < p ? (G.season(s) === 3 ? 'snow' : 'rain') : 'clear';
  };

  G.addXp = (s, n) => {
    s.xp += Math.round(n); if (s.log) s.log.xp += Math.round(n);
    let up = 0;
    while (s.xp >= G.xpNeed(s.lv)) { s.xp -= G.xpNeed(s.lv); s.lv++; s.sp += 2; up++; }
    if (up) s.hp = Math.min(G.maxHp(s), s.hp + 30);
    return up;
  };
  G.applyFx = (s, fx) => {
    if (!fx) return 0;
    if (fx.sat) gain(s, fx.sat);
    if (fx.fac) s.fac = clamp(s.fac + fx.fac, 0, 100);
    if (fx.money) s.money = Math.max(0, s.money + fx.money);
    if (fx.budget) s.budget += G.cost(s, fx.budget);
    if (fx.hp) s.hp = clamp(s.hp + fx.hp, 1, G.maxHp(s));
    return fx.xp ? G.addXp(s, fx.xp * (1 + s.stage * .3)) : 0;
  };
  G.learn = (s, k) => {
    if (s.sp < 1 || s.skills[k] >= 10) return false;
    s.sp--; s.skills[k]++; if (k === 'body') s.hp += 10;
    return true;
  };

  // ---- 민원 ----
  G.taskWeight = (s, id) => {
    const t = G.TASKS[id];
    if ((t.min || 0) > s.stage) return 0;
    if (t.season && !t.season.includes(G.season(s))) return 0;
    let w = t.w;
    if (t.up && s.ups[t.up]) w *= .5;
    if (t.sk === 'tech') w *= 1 + (70 - s.fac) / 100;
    if (s.weather === 'rain' && (id === 'leak' || id === 'drain')) w *= 1.8;
    if (s.weather === 'snow' && id === 'snow') w *= 2;
    return w;
  };
  // spots: {door:[..], office:[..]} 지도에 있는 장소 목록
  G.spawnTask = (s, spots, forceId) => {
    let id = forceId;
    const has = i => G.TASKS[i].spot.some(k => spots[k] && spots[k].length);
    if (!id) {
      const ids = Object.keys(G.TASKS).filter(i => has(i));
      const last = s.lastType, ws = ids.map(i => G.taskWeight(s, i) * (i === last ? .2 : 1));
      let r = R() * ws.reduce((a, b) => a + b, 0);
      id = ids.find((_, i) => (r -= ws[i]) < 0) || ids[0];
    }
    const T = G.TASKS[id], kinds = T.spot.filter(k => spots[k] && spots[k].length);
    const used = new Set(s.tasks.map(t => t.kind + t.i));
    let kind, i, n = 0;
    do { kind = G.pick(kinds); i = Math.floor(R() * spots[kind].length); } while (used.has(kind + i) && ++n < 25);
    if (used.has(kind + i)) return null; // 자리가 없으면 다음 기회에
    s.lastType = id;
    const urgent = R() < .1 + s.stage * .02;
    const limit = Math.round(T.limit * (urgent ? .65 : 1) * (.9 + R() * .3));
    const t = { id: s.nextId++, type: id, kind, i, left: limit, limit, urgent, who: Math.floor(R() * G.RESIDENTS.length), staff: null };
    s.tasks.push(t);
    return t;
  };
  G.spawnGap = s => {
    let g = G.stage(s).interval * (.7 + R() * .6);
    g *= 1 + Object.keys(s.ups).length * .035;
    if (s.fac < 40) g *= .8;
    return g;
  };
  G.taskCap = s => 5 + s.stage * 2;

  G.advance = (s, min, spots) => {
    const ev = [];
    let left = min;
    while (left > 0) {
      const d = Math.min(left, 1); left -= d; s.minute += d;
      if (s.minute >= s.nextSpawn && s.minute < G.DAY_END - 40) {
        s.nextSpawn = s.minute + G.spawnGap(s);
        if (s.tasks.length < G.taskCap(s)) { const t = G.spawnTask(s, spots); if (t) ev.push({ k: 'new', t }); }
      }
      for (const w of s.staff) {
        if (!w.task) continue;
        const t = s.tasks.find(x => x.id === w.task);
        if (!t) { w.task = null; continue; }
        w.left -= d;
        if (w.left <= 0) { w.task = null; const r = G.resolve(s, t.id, .7, 'staff'); ev.push({ k: 'staff', t, w, r }); }
      }
      for (const t of s.tasks.slice()) {
        if (t.staff || t.id === s.busy) continue;
        t.left -= d;
        if (t.left <= 0) { G.expire(s, t); ev.push({ k: 'expire', t }); }
      }
    }
    return ev;
  };
  G.expire = (s, t) => {
    s.tasks = s.tasks.filter(x => x !== t);
    s.expired++; s.log.expired++;
    const loss = (t.urgent ? 6 : 4) * G.stage(s).sm;
    s.sat = clamp(s.sat - loss, 0, 100);
    if (G.TASKS[t.type].sk === 'tech') s.fac = clamp(s.fac - 3, 0, 100);
    return loss;
  };
  G.grade = sc => sc >= .85 ? 'S' : sc >= .6 ? 'A' : sc >= .35 ? 'B' : sc > 0 ? 'C' : 'F';

  // score 0~1, 0이면 실패
  G.resolve = (s, id, score, by) => {
    const t = s.tasks.find(x => x.id === id); if (!t) return null;
    const T = G.TASKS[t.type], st = G.stage(s), staff = by === 'staff', me = by !== 'staff' && by !== 'out';
    s.tasks = s.tasks.filter(x => x !== t);
    const g = G.grade(score), out = { grade: g, sat: 0, xp: 0, money: 0, up: 0, ok: g !== 'F' };
    if (me) {
      const hp = (T.game === 'battle' ? 8 : 12) * (s.tools.suit ? .75 : 1) * (1 - s.skills.body * .02);
      s.hp = Math.max(0, s.hp - hp);
    }
    if (g === 'F') {
      out.sat = -3 * st.sm; s.expired++; s.log.expired++;
      out.up = G.addXp(s, 4); out.xp = 4;
    } else {
      const m = { S: 1.5, A: 1.15, B: .85, C: .6 }[g];
      out.sat = 2.6 * m * (t.urgent ? 1.5 : 1) * st.sm;
      out.xp = Math.round((15 + s.stage * 7) * m * (t.urgent ? 1.4 : 1) * (me ? 1 : .4));
      out.up = G.addXp(s, out.xp);
      if (T.sk === 'tech') s.fac = clamp(s.fac + 2.5, 0, 100);
      if (me && g === 'S') { out.money = 1 + s.stage; s.money += out.money; }
      s.done++; s.totalDone++; s.log.done++; if (staff) s.log.staff++;
    }
    out.sat = gain(s, out.sat);
    return out;
  };
  G.taskTime = (s, t) => Math.round(G.TASKS[t.type].time * (1 - s.skills[G.TASKS[t.type].sk] * .03));

  G.staffFor = (s, t) => s.staff.filter(w => !w.task && G.STAFF[w.k].games.includes(G.TASKS[t.type].game));
  G.delegate = (s, id) => {
    const t = s.tasks.find(x => x.id === id); if (!t || t.staff) return null;
    const w = G.staffFor(s, t)[0]; if (!w) return null;
    w.task = id; w.left = Math.round(75 * (s.tools.radio ? .7 : 1) * (.85 + R() * .3)); w.total = w.left;
    t.staff = w.n;
    return w;
  };
  G.outCost = s => G.cost(s, 9);
  G.outsource = (s, id) => {
    const t = s.tasks.find(x => x.id === id);
    if (!t || t.staff || G.TASKS[t.type].game === 'battle' || s.budget < G.outCost(s)) return null;
    s.budget -= G.outCost(s);
    return G.resolve(s, id, .5, 'out');
  };
  const NAMES = ['김철수', '박영희', '이순돌', '정만복', '오미자', '한길동', '송이슬', '임꺽정', '고길남', '배추자', '류현우', '문보라', '신바람', '차분희'];
  G.hire = (s, k) => {
    if (s.staff.length >= G.stage(s).staffMax || s.budget < G.wage(s, k)) return false;
    s.budget -= G.wage(s, k);
    const free = NAMES.filter(n => !s.staff.some(w => w.n === n));
    s.staff.push({ k, n: G.pick(free), task: null, left: 0 });
    return true;
  };
  G.fire = (s, i) => {
    const w = s.staff[i]; if (!w) return;
    const t = s.tasks.find(x => x.id === w.task); if (t) t.staff = null;
    s.staff.splice(i, 1); s.sat = clamp(s.sat - 2, 0, 100);
  };
  G.invest = (s, k) => {
    const c = G.cost(s, G.UPGRADES[k].cost);
    if (s.ups[k] || s.budget < c) return false;
    s.budget -= c; s.ups[k] = 1; s.fac = clamp(s.fac + 8, 0, 100); s.sat = clamp(s.sat + 2, 0, 100);
    return true;
  };
  G.buyTool = (s, k) => {
    const t = G.TOOLS[k];
    if (s.tools[k] || (t.min || 0) > s.stage || s.money < t.cost) return false;
    s.money -= t.cost; s.tools[k] = 1; return true;
  };
  G.buyItem = (s, k) => {
    if (s.money < G.ITEMS[k].cost || s.items[k] >= 9) return false;
    s.money -= G.ITEMS[k].cost; s.items[k]++; return true;
  };
  G.useItem = (s, k) => {
    if (!s.items[k] || s.hp >= G.maxHp(s)) return false;
    s.items[k]--; s.hp = Math.min(G.maxHp(s), s.hp + (k === 'coffee' ? 18 : 45)); return true;
  };

  // ---- 사건 ----
  G.pickEvent = s => {
    const c = G.EVENTS.filter(e => (e.min || 0) <= s.stage && (!e.season || e.season.includes(G.season(s))) && !s.seen.includes(e.id));
    if (!c.length) { s.seen = []; return null; }
    const e = G.pick(c); s.seen.push(e.id); return e;
  };
  G.checkChance = (s, ch) => clamp(.65 + (s.skills[ch[0]] - ch[1]) * .15, .1, .95);
  G.chooseEvent = (s, c) => {
    const ok = !c.check || R() < G.checkChance(s, c.check);
    const fx = ok ? c.fx : c.bad;
    const up = G.applyFx(s, fx);
    if (ok && c.flag) s.flags[c.flag] = (s.flags[c.flag] || 0) + 1;
    if (c.item) s.items[c.item[0]] = Math.max(0, s.items[c.item[0]] + c.item[1]);
    return { ok, fx, up, text: ok ? c.r : c.br };
  };

  // ---- 하루 마감 ----
  G.studyGain = s => Math.round((30 + s.skills.admin * 7) * (s.tools.book ? 1.35 : 1));
  G.EVENING = {
    study: { n: '자격증 공부', d: s => { const c = G.stage(s).goal.cert; return c && !s.certs[c] ? `${G.CERTS[c].name} 진도 +${G.studyGain(s)}` : '경험치 획득'; } },
    rest: { n: '일찍 잔다', d: () => '체력을 모두 회복한다' },
    patrol: { n: '야간 순찰', d: () => '시설 +6, 만족도 +1. 다음 날 피곤하다' },
    party: { n: '주민과 치맥', d: () => '만족도가 오른다. 3만원' }
  };
  G.evening = (s, act) => {
    let hp = 55;
    if (act === 'study') { const c = G.stage(s).goal.cert; if (c && !s.certs[c]) s.study = Math.min(G.CERTS[c].need, s.study + G.studyGain(s)); else G.addXp(s, 25 + s.stage * 15); }
    if (act === 'rest') hp = 999;
    if (act === 'patrol') { s.fac = clamp(s.fac + 6, 0, 100); s.sat = clamp(s.sat + 1, 0, 100); hp = 40; }
    if (act === 'party') { if (s.money < 3) return false; s.money -= 3; gain(s, 4); }
    s.hp = clamp(s.hp + hp, 0, G.maxHp(s));
    return true;
  };
  G.weekly = s => {
    const st = G.stage(s);
    const fee = Math.round(st.income * (.7 + s.sat / 200) * (1 + s.skills.admin * .02));
    const wages = s.staff.reduce((a, w) => a + G.wage(s, w.k), 0);
    const repair = Math.round(st.income * .12 * (1 + (70 - s.fac) / 70));
    const pay = Math.round(st.pay * (.8 + s.sat / 250));
    s.budget += fee - wages - repair; s.money += pay;
    return { fee, wages, repair, pay };
  };
  G.nextDay = s => {
    let week = null;
    if (s.day % G.WEEK === 0) week = G.weekly(s);
    s.fac = clamp(s.fac - 2 - s.stage * .3, 0, 100);
    if (s.ups.garden) s.sat = clamp(s.sat + 1, 0, 100);
    if (s.fac < 35) s.sat = clamp(s.sat - 2, 0, 100);
    if (s.budget < 0) s.sat = clamp(s.sat - 2, 0, 100);
    if (s.sat > 50) s.sat -= (s.sat - 50) * .14; // 주민의 기대는 매일 높아진다
    s.day++; s.totalDay++; s.minute = G.DAY_START; s.nextSpawn = G.DAY_START + 10;
    G.rollWeather(s); G.newDayLog(s);
    return week;
  };

  // ---- 이직 ----
  G.goals = s => {
    const g = G.stage(s).goal, a = [
      { n: '민원 해결', v: s.done, m: g.done, ok: s.done >= g.done },
      { n: '만족도', v: Math.floor(s.sat), m: g.sat, ok: s.sat >= g.sat },
      { n: '레벨', v: s.lv, m: g.lv, ok: s.lv >= g.lv }];
    if (g.cert) a.push({ n: G.CERTS[g.cert].name, v: s.certs[g.cert] ? 1 : 0, m: 1, ok: !!s.certs[g.cert] });
    return a;
  };
  G.ready = s => !s.bossDone && G.goals(s).every(g => g.ok);

  // ---- 대화 배틀 ----
  G.newBattle = (s, foe, boss) => {
    const max = Math.round((52 + s.stage * 24) * (boss ? 1.45 : 1) * (s.ups.comm ? .85 : 1));
    const me = 46 + s.skills.talk * 8 + s.lv * 2;
    const b = { foe, rage: max, max, me, meMax: me, trust: 0, turn: 0, atk: 14 + s.stage * 5.2 + (boss ? 3 : 0), over: null };
    b.intent = G.pick(G.TYPE_INTENTS[foe.t]);
    return b;
  };
  G.battleTurn = (s, b, act) => {
    const I = G.INTENTS[b.intent], A = G.ACTIONS[act], hit = I.counter === act;
    const r = { dmg: 0, hurt: 0, heal: 0, hit, act, intent: b.intent };
    b.turn++;
    if (act === 'coffee') {
      if (!s.items.coffee) return null;
      s.items.coffee--; r.heal = 20; b.trust = Math.min(5, b.trust + 1);
    } else {
      let d = (10 + s.skills.talk * 2.6) * A.base * (.9 + R() * .2);
      if (act === 'solve') { d *= 1 + b.trust * .75; b.trust = 0; }
      if (hit) { d *= 1.8; b.trust = Math.min(5, b.trust + 1); }
      else if (act === 'firm' && b.intent !== 'threat') { d *= .45; b.trust = Math.max(0, b.trust - 1); }
      else if (act === 'rule' && b.intent === 'shout') d *= .5;
      if (act === 'listen') { r.heal = 6 + s.skills.talk; if (!hit) b.trust = Math.min(5, b.trust + 1); }
      r.dmg = Math.round(d);
    }
    b.rage = Math.max(0, b.rage - r.dmg);
    b.me = Math.min(b.meMax, b.me + r.heal);
    if (b.rage <= 0) { b.over = 'win'; b.score = clamp(.45 + .6 * b.me / b.meMax, 0, 1); return r; }
    r.hurt = Math.round(b.atk * I.atk * (hit ? .25 : 1) * (.85 + R() * .3));
    b.me = Math.max(0, b.me - r.hurt);
    if (b.me <= 0) { b.over = 'lose'; b.score = 0; }
    b.intent = G.pick(G.TYPE_INTENTS[b.foe.t]);
    return r;
  };
})();
