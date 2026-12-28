// 본편: 월드, 하루 흐름, 업무 창, 이직, 저장
var G = globalThis.G = globalThis.G || {};
(function () {
  const ui = G.ui, { $, el, esc } = ui, T = 16, VW = 427, VH = 240, MIN_SEC = .3; // 게임 1분 = 0.3초
  const cv = $('#world'), ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  let s = null, m = null, art = null, mode = 'title', npcs = [], cat = null, player = { x: 0, y: 0, dir: 0, f: 0 }, held = {}, path = null, track = null, slot = 1, cam = { x: 0, y: 0 }, parts = [], time = 0, last = 0, hudT = 0, goal = null, closing = false, mapImg = null;
  G.dbg = { get s() { return s; }, get m() { return m; }, player, get mode() { return mode; }, get npcs() { return npcs; } };

  // ---- 저장 ----
  const KEY = n => 'apt.save.' + n;
  const load = n => { try { const d = JSON.parse(localStorage.getItem(KEY(n))); return d && d.v === 1 ? d : null; } catch { return null; } };
  const save = quiet => { if (!s) return; s.pos = { x: player.x, y: player.y }; s.savedAt = Date.now(); localStorage.setItem(KEY(slot), JSON.stringify(s)); if (!quiet) ui.toast('저장했습니다', 'good'); };
  G.save = save;

  // ---- 월드 준비 ----
  const enter = () => {
    G.s = s; m = G.makeMap(s.stage); refreshArt(); track = null; path = null;
    const p = s.pos && m.walk(Math.floor(s.pos.x / T), Math.floor(s.pos.y / T)) ? s.pos : { x: m.start.x * T + 8, y: m.start.y * T + 8 }; player.x = p.x; player.y = p.y; player.dir = 0;
    spawnNpcs(); mode = 'play'; $('#hud').hidden = false; G.music('day'); hud();
  };
  const refreshArt = () => { art = G.renderMap(m, G.season(s)); art.season = G.season(s); const [c, x] = G.cv(m.W, m.H), pal = ['#9cc27c', '#e6dcc8', '#7a7e87', '#969aa3', '#c98b62', '#4f7f4d', '#e3b083', '#eceee8']; for (let i = 0; i < m.tile.length; i++) { x.fillStyle = pal[m.tile[i]]; x.fillRect(i % m.W, Math.floor(i / m.W), 1, 1); } m.builds.forEach(b => { if (b.k === 'O') { x.fillStyle = '#2c6a62'; x.fillRect(b.x, b.y, b.w, b.h); } }); mapImg = c; };
  const allSpots = () => Object.values(m.spots).flat();
  const spotOf = t => m.spots[t.kind][t.i % m.spots[t.kind].length];
  const place = t => ({ door: spotOf(t).label + ' 현관', office: '관리사무소', trash: '분리수거장', play: '놀이터', pump: '펌프실', elec: '전기실', garden: '정원', gate: '정문', road: '주차장 길' })[t.kind];
  const spawnNpcs = () => {
    const sp = allSpots(); npcs = [];
    for (let i = 0; i < 4 + s.stage * 2; i++) { const p = G.pick(sp), r = (i * 5 + s.stage * 3) % G.RESIDENTS.length; npcs.push({ x: p.x * T + 8, y: p.y * T + 8, look: G.RESIDENTS[r].look, name: G.RESIDENTS[r].n, dir: 0, f: 0, wait: Math.random() * 5, path: [], v: 22 + Math.random() * 12, r }); }
    s.staff.forEach(addStaff);
    const g = m.spots.garden[0] || m.spots.play[0] || m.start; cat = { x: g.x * T + 8, y: g.y * T + 8, wait: 2, path: [], v: 26, dir: 1, f: 0 };
  };
  const addStaff = w => npcs.push({ x: m.start.x * T + 8, y: m.start.y * T + 8, look: G.STAFF[w.k].look, name: w.n, staff: w, dir: 0, f: 0, wait: Math.random() * 3, path: [], v: 60 });
  const tileOf = o => ({ x: Math.floor(o.x / T), y: Math.floor(o.y / T) });
  const walkPath = (o, dt, sp) => {
    let d = sp * dt;
    while (d > 0 && o.path && o.path.length) { const n = o.path[0], tx = n.x * T + 8, ty = n.y * T + 8, dx = tx - o.x, dy = ty - o.y, L = Math.hypot(dx, dy); if (L <= d) { o.x = tx; o.y = ty; d -= L; o.path.shift(); } else { o.x += dx / L * d; o.y += dy / L * d; d = 0; } if (L > .1) o.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }
    o.f += dt * sp / 9;
  };
  const npcTick = (n, dt) => {
    if (n.staff) { const t = n.staff.task && s.tasks.find(t => t.id === n.staff.task); if (t && n.job !== t.id) { n.job = t.id; n.path = G.findPath(m, tileOf(n), spotOf(t)) || []; } if (!t && n.job) { n.job = null; n.wait = 1; } if (n.job && !n.path.length) { n.work = (n.work || 0) + dt; return; } }
    if (n.path.length) return walkPath(n, dt, n.v);
    if ((n.wait -= dt) > 0) return; n.wait = 2 + Math.random() * 7;
    const o = tileOf(n), c = allSpots().filter(p => Math.abs(p.x - o.x) + Math.abs(p.y - o.y) < 26); if (c.length) { const p = G.pick(c); n.path = (G.findPath(m, o, p) || []).slice(0, n === cat ? 7 : 60); }
  };

  // ---- 상호작용 대상 ----
  const bossSpot = () => m.spots[G.BOSSES[s.stage].spot][0];
  const bossOn = () => (G.ready(s) || s.bossSeen === s.stage) && !s.bossDone;
  const bossLocked = () => s.bossTry === s.totalDay;
  const near = () => {
    const c = [], add = (p, r, o) => { const d = Math.hypot(p.x * T + 8 - player.x, p.y * T + 8 - player.y); if (d < r) c.push({ ...o, d: d - (o.pri || 0), p }); };
    for (const t of s.tasks) if (!t.staff) add(spotOf(t), 27, { k: 'task', t, l: G.TASKS[t.type].t, pri: 30 });
    if (bossOn() && !bossLocked()) add(bossSpot(), 27, { k: 'boss', l: '핵심 사건: ' + G.BOSSES[s.stage].t, pri: 40 });
    add(m.spots.office[0], 24, { k: 'office', l: '관리사무소 업무 보기', pri: 8 });
    for (const n of npcs) { const d = Math.hypot(n.x - player.x, n.y - player.y); if (d < 22) c.push({ k: 'npc', n, l: n.staff ? n.name + '에게 말 걸기' : '주민과 인사하기', d, p: { x: n.x / T - .5, y: n.y / T - .5 } }); }
    const cd = Math.hypot(cat.x - player.x, cat.y - player.y); if (cd < 20) c.push({ k: 'cat', l: '고양이 쓰다듬기', d: cd, p: { x: cat.x / T - .5, y: cat.y / T - .5 } });
    return c.sort((a, b) => a.d - b.d)[0];
  };
  const goTo = p => { const r = G.findPath(m, tileOf(player), p); if (r) { path = r; goal = p; } };

  const interact = async () => {
    const n = near(); if (!n) return; path = null; held = {};
    if (n.k === 'task') return doTask(n.t); if (n.k === 'boss') return doBoss(); if (n.k === 'office') return office('hire');
    if (n.k === 'cat') { G.sfx('heal'); if (s.catDay !== s.totalDay) { s.catDay = s.totalDay; s.hp = Math.min(G.maxHp(s), s.hp + 8); ui.toast('고양이가 골골거린다. 체력 +8', 'good'); } else ui.toast('야옹.'); return; }
    if (n.n.staff) return ui.say([[{ n: n.n.name + ' ' + G.STAFF[n.n.staff.k].n, look: n.n.look }, G.pick(['맡겨만 주십시오, 소장님.', '민원대장에서 일을 주시면 바로 갑니다.', '오늘 날씨에 이 정도면 양반이죠.', '소장님도 좀 쉬세요. 쓰러지시면 큰일 나요.']), 'happy']]);
    const w = n.n; await ui.say([[{ n: w.name, look: w.look }, G.pick(G.CHAT), 'happy']]);
    s.met = s.met || {}; if (s.met[w.r] !== s.totalDay) { s.met[w.r] = s.totalDay; G.applyFx(s, { sat: 1 }); ui.toast('인사를 나눴다. 만족도 상승', 'good'); }
  };

  // ---- 민원 처리 ----
  const levelUp = up => { if (up) { G.sfx('up'); ui.toast(`<b>레벨 ${s.lv}!</b> 능력 점수 +${up * 2} (K 키로 배분)`, 'good'); } };
  const report = (r, t) => { if (!r) return; ui.toast(r.ok ? `<b>${r.grade}등급</b> 해결! 만족도 +${r.sat.toFixed(1)} · 경험치 +${r.xp}${r.money ? ` · 사례금 ${r.money}만원` : ''}` : `해결하지 못했다. 만족도 ${r.sat.toFixed(1)}`, r.ok ? 'good' : 'bad'); levelUp(r.up); };
  const handle = evs => { for (const e of evs) { const n = G.TASKS[e.t.type].t; if (e.k === 'new') { G.sfx('new'); ui.toast(`${e.t.urgent ? '<b>긴급!</b> ' : ''}${n} · ${place(e.t)}`); } if (e.k === 'expire') { ui.toast(`민원을 놓쳤다: ${n}`, 'bad'); G.sfx('no'); } if (e.k === 'staff') { ui.toast(`${G.josa(e.w.n, '이', '가')} 처리했다: ${n}`, 'good'); levelUp(e.r.up); } } };
  const pass = min => handle(G.advance(s, Math.min(min, G.DAY_END - s.minute + .01), m.spots));
  const doTask = async t => {
    const D = G.TASKS[t.type], who = G.RESIDENTS[t.who]; if (s.hp < 6) return ui.toast('너무 지쳤다. 커피나 휴식이 필요하다.', 'bad');
    s.busy = t.id; await ui.say([[{ n: who.n, look: who.look }, D.say, D.game === 'battle' ? 'angry' : 'sad']]);
    const out = G.outCost(s), opts = [{ l: D.game === 'battle' ? '대화로 푼다' : '직접 처리한다', d: `${G.taskTime(s, t)}분 소요 · ${D.game === 'battle' ? '민원 대화' : G.MINI_NAME[D.game]} · ${G.SKILLS[D.sk].n} 능력`, go: 1 }];
    if (D.game !== 'battle') opts.push({ l: '외주 업체를 부른다', d: `단지 예산 ${out}만원 · 바로 해결되지만 보상이 적다`, off: s.budget < out });
    opts.push({ l: '나중에 하자' });
    const c = await ui.choose(`${D.t} · ${place(t)}`, `<p>남은 시간 약 ${Math.ceil(t.left)}분${t.urgent ? ' · <b class="neg">긴급</b>' : ''}</p>`, opts, { cancel: 1 });
    if (c === 0) { const sc = D.game === 'battle' ? await G.battle({ n: who.n, t: who.t, r: t.who }) : await G.mini(D.game, { lv: s.stage + (t.urgent ? 1 : 0), sk: s.skills[D.sk], tool: s.tools.box, name: D.t }); const r = G.resolve(s, t.id, sc); s.busy = null; report(r, t); pass(G.taskTime(s, t)); }
    else if (c === 1 && opts.length === 3) { const r = G.outsource(s, t.id); s.busy = null; report(r, t); pass(5); }
    s.busy = null; hud(); await check();
  };
  const doBoss = async () => {
    const B = G.BOSSES[s.stage]; if (await ui.choose('핵심 사건', `<b>${B.t}</b><p>이 단지에서 가장 큰 시험이다. 여러 단계를 연달아 해결해야 하고, 실패하면 내일 다시 도전할 수 있다.</p>`, [{ l: '맞선다', go: 1 }, { l: '준비를 더 한다' }], { cancel: 1 }) !== 0) return;
    s.busy = -1; s.bossSeen = s.stage;
    for (const st of B.steps) {
      if (st.say) { await ui.say(st.say); continue; }
      const sc = st.battle ? await G.battle(st.battle, true) : await G.mini(st.game, { lv: s.stage + 1, sk: s.skills[{ pipe: 'tech', timing: 'tech', memory: 'tech', sort: 'body', sweep: 'body', parking: 'admin', ledger: 'admin', whack: 'body' }[st.game]], tool: s.tools.box, name: B.t });
      if (!sc) { s.bossTry = s.totalDay; s.busy = null; G.applyFx(s, { sat: -4, hp: -15 }); pass(60); ui.toast('이번엔 실패했다. 내일 다시 도전하자. 만족도 -4', 'bad'); hud(); return check(); }
    }
    s.busy = null; s.bossDone = true; levelUp(G.applyFx(s, { sat: 8, xp: 60 })); G.sfx('up'); save(true); hud(); await offer();
  };

  // ---- 이직 ----
  const offer = async () => {
    if (s.stage === 5) return ending();
    const N = G.STAGES[s.stage + 1]; G.sfx('stamp');
    const c = await ui.choose('채용 제안서', `<p><b>${N.name} (${N.units.toLocaleString()}세대)</b> 입주자대표회의는 ${esc(s.name)} 소장님을 관리사무소장으로 모시고자 합니다.</p><p class="muted">${N.tag} · 주급 ${N.pay}만원 · 직원 정원 ${N.staffMax}명</p><br><p>계약 조건을 하나 고르세요.</p>`, [
      { l: '계약금을 받는다', d: `내 돈 +${Math.round(N.pay * .9)}만원` }, { l: '초기 예산을 늘린다', d: `단지 예산 ${N.budget} → ${Math.round(N.budget * 1.6)}만원` }, { l: '함께 일한 직원을 데려간다', d: `지금 직원 최대 2명과 같이 이직`, off: !s.staff.length }, { l: '아직은 여기 남는다', d: '관리사무소의 목표 탭에서 언제든 이직할 수 있다' }], { cls: 'letter', width: 720 });
    if (c === 3) return; const from = s.stage; G.startStage(s, from + 1, ['money', 'budget', 'staff'][c]); s.totalDay++; s.pos = null;
    await moveScene(from, from + 1); enter(); save(true); await ui.say(G.STAGES[s.stage].intro.map(t => ['tong', t]).map((l, i) => [s.stage === 1 ? 'tong' : 'sec', l[1], i ? 'normal' : 'happy'])); await morning();
  };
  const moveScene = (a, b) => new Promise(res => {
    mode = 'move'; $('#toasts').innerHTML = ''; $('#hud').hidden = true; const d = ui.mount(el('div', 'move', `<b>${G.STAGES[b].name}</b>${G.STAGES[b].units.toLocaleString()}세대 · ${G.STAGES[b].tag}`)); moveS = { x: G.SKY_X[a], to: G.SKY_X[b], done: () => { pop(); d.remove(); res(); } }; const pop = ui.pushKey(e => { if (ui.isOk(e) && moveS) moveS.x = moveS.to; });
  });
  let moveS = null;
  const ending = async () => {
    mode = 'title'; $('#toasts').innerHTML = ''; $('#hud').hidden = true; G.music('title'); s.ended = true; save(true);
    const clean = !s.flags.dirty, hours = s.totalDay;
    const rank = !clean ? ['그림자 있는 소장', '화려한 경력이지만 봉투 하나가 마음에 걸린다. 다음 생에는 돌려주자.'] : s.totalDone > 380 ? ['전설의 관리소장', '전국 관리소장 교육 교재 1장에 이름이 실렸다.'] : s.flags.proof ? ['정의로운 관리소장', '모아 둔 제안서 한 장이 비리를 무너뜨렸다.'] : ['모두의 관리소장', '9,500세대가 이름을 아는 사람이 됐다.'];
    await ui.note('은퇴는 아직 이르다', `<p>열아홉 집짜리 햇살빌라에서 시작해 도시 하나를 돌보게 됐다.</p><br><p style="font-size:28px"><b>${rank[0]}</b></p><p>${rank[1]}</p><br><p>근무 ${hours}일 · 해결한 민원 ${s.totalDone}건 · 레벨 ${s.lv} · 모은 돈 ${ui.won(s.money)}</p>`, '타이틀로', { cls: 'letter', width: 720 });
    title();
  };

  // ---- 하루 흐름 ----
  const WEA = { clear: '맑음', rain: '비', snow: '눈' };
  const morning = async () => {
    hud(); const sn = G.season(s), t = [`${s.day}일째 아침. ${G.SEASONS[sn]}, 날씨는 ${WEA[s.weather]}.`];
    if (s.weather === 'rain') t.push('비가 온다. 누수와 배수로 민원이 늘어난다.'); if (s.weather === 'snow') t.push('눈이 왔다. 빗자루부터 챙기자.');
    const c = G.stage(s).goal.cert; if (c && !s.certs[c] && s.study >= G.CERTS[c].need) t.push(`${G.CERTS[c].name} 시험을 볼 준비가 됐다. 관리사무소로 가자.`);
    if (s.sat < 25) t.push('주민들의 눈빛이 차갑다. 이대로면 해임될지도 모른다.'); if (s.budget < 0) t.push('단지 예산이 바닥났다. 적자가 이어지면 만족도가 떨어진다.');
    await ui.say(t.map(x => ['me', x]));
  };
  const noon = async () => {
    s.log.event = true; s.hp = Math.min(G.maxHp(s), s.hp + 20); const e = G.pickEvent(s); if (!e) return;
    held = {}; const w = G.RESIDENTS[e.who]; const c = await ui.choose(e.t, `<p>${e.x}</p>`, e.c.map(o => ({ l: o.l, d: o.check ? `${G.SKILLS[o.check[0]].n} 판정 · 성공 확률 ${Math.round(G.checkChance(s, o.check) * 100)}%` : ui.fx(o.fx) })), { look: w.look, width: 720 });
    const r = G.chooseEvent(s, e.c[c]); G.sfx(r.ok ? 'ok' : 'no'); await ui.note(r.ok ? e.t : '뜻대로 되지 않았다', `<p>${r.text}</p><p>${ui.fx(r.fx)}</p>`); levelUp(r.up); hud(); await check();
  };
  const check = async () => { // 해임, 과로 확인
    if (!s) return; if (s.sat <= 0) return fired(); if (s.hp <= 0 && !closing) { closing = true; G.sfx('lose'); await ui.note('과로로 쓰러졌다', '<p>눈앞이 하얘졌다. 정신을 차려 보니 관리사무소 소파 위다.</p><p class="neg">만족도 -5 · 내 돈 -5만원 (수액 값)</p>'); G.applyFx(s, { sat: -5, money: -5 }); s.hp = 1; s.minute = G.DAY_END; closing = false; if (s.sat <= 0) return fired(); await dayEnd(true); }
  };
  const fired = async () => { G.sfx('lose'); await ui.note('해임 통보', `<p>입주자대표회의가 계약 해지를 의결했다. 짐을 싸는데 경비실 불빛이 유난히 따뜻하다.</p><p>능력과 장비는 그대로다. <b>${G.stage(s).name}</b>에서 다시 시작한다.</p>`, '다시 도전한다'); s.bossSeen = null; G.startStage(s, s.stage); s.totalDay++; s.pos = null; enter(); save(true); await morning(); };
  const dayEnd = async sick => {
    if (closing) return; closing = true; held = {}; path = null; const L = s.log;
    try {
      const d = Math.round(s.sat - L.sat0), sg = x => (x > 0 ? '+' : '') + x; G.sfx('stamp');
      await ui.choose(`관리일지 ${s.day}일째`, `<div style="width:100%"><div class="approve"><span>담당</span><span>소장</span><span>회장</span><span><i class="seal" style="font-style:normal">${esc(s.name.slice(0, 3))}</i></span><span><i class="seal" style="font-style:normal;animation-delay:.25s">확인</i></span><span>${d >= 0 ? '<i class="seal" style="font-style:normal;animation-delay:.5s">좋음</i>' : '<b class="neg">보완</b>'}</span></div><p>${G.stage(s).name}</p><p class="muted">${d >= 4 ? '주민들이 먼저 인사하는 하루였다.' : d >= 0 ? '무난하게 지나간 하루.' : '한숨이 길었던 하루.'}</p><table style="clear:both"><tr><td>해결한 민원</td><td>${L.done}건 (직원 ${L.staff}건)</td></tr><tr><td>놓친 민원</td><td>${L.expired}건</td></tr><tr><td>만족도</td><td>${Math.round(s.sat)} (<span class="${d < 0 ? 'neg' : 'pos'}">${sg(d)}</span>)</td></tr><tr><td>시설 상태</td><td>${Math.round(s.fac)}</td></tr><tr><td>얻은 경험치</td><td>${L.xp}</td></tr></table></div>`, [{ l: '결재', go: 1 }], { cls: 'log', width: 640 });
      if (sick) G.evening(s, 'none'); else { const k = Object.keys(G.EVENING), c = await ui.choose('저녁 시간', `<p>체력 ${Math.round(s.hp)}/${G.maxHp(s)} · 퇴근 후 무엇을 할까?</p>`, k.map(a => ({ l: G.EVENING[a].n, d: G.EVENING[a].d(s), off: a === 'party' && s.money < 3 }))); G.evening(s, k[c]); }
      let w; const old = art.season; await ui.fade(async () => {
        w = G.nextDay(s); s.pos = null;
        if (G.season(s) !== old) refreshArt(); player.x = m.start.x * T + 8; player.y = m.start.y * T + 8; npcs.forEach(n => { if (n.staff) { n.path = []; } }); save(true); hud();
      });
      if (w) { await ui.note('주간 정산', `<div style="width:100%"><table style="width:100%"><tr><td>관리비 수입</td><td class="pos" style="text-align:right">+${ui.won(w.fee)}</td></tr><tr><td>직원 급여</td><td class="neg" style="text-align:right">-${ui.won(w.wages)}</td></tr><tr><td>정기 유지보수</td><td class="neg" style="text-align:right">-${ui.won(w.repair)}</td></tr><tr><td><b>단지 예산</b></td><td style="text-align:right"><b>${ui.won(s.budget)}</b></td></tr><tr><td>내 주급</td><td class="pos" style="text-align:right">+${ui.won(w.pay)}</td></tr></table></div>`); G.sfx('coin'); }
      closing = false; if (s.sat <= 0) return fired(); await morning();
    } finally { closing = false; }
  };

  // ---- 업무 창 ----
  const TABS = { tasks: '민원대장', skill: '능력', goal: '목표·이직', hire: '직원', invest: '시설 투자', shop: '장비·간식', cert: '자격증' };
  const office = (tab = 'tasks') => new Promise(res => {
    held = {}; const at = Math.hypot(m.spots.office[0].x * T + 8 - player.x, m.spots.office[0].y * T + 8 - player.y) < 40, only = ['hire', 'invest', 'shop', 'cert']; if (only.includes(tab) && !at) tab = 'tasks';
    const { dim, w, body, x } = ui.win('관리사무소', 'office'), tb = el('div', 'tabs'); w.insertBefore(tb, body); let after = null;
    const close = () => { pop(); dim.remove(); hud(); res(); if (after) after(); };
    const item = (h, p, bt, off, fn, cls = '') => { const d = el('div', 'item', `<div><b>${h}</b><p>${p}</p></div>`); if (bt) { const b = el('button', 'btn ' + cls, bt); b.disabled = !!off; b.onclick = () => { fn(); if (dim.isConnected) draw(); }; d.append(b); } return d; };
    const draw = () => {
      const keep = body.scrollTop; x.innerHTML = `단지 예산 <b>${ui.won(s.budget)}</b> · 내 돈 <b>${ui.won(s.money)}</b> · <kbd>Esc</kbd> 닫기`; tb.innerHTML = ''; body.innerHTML = '';
      Object.entries(TABS).forEach(([k, n]) => { const b = el('button', k === tab ? 'on' : '', n + (k === 'skill' && s.sp ? ` (${s.sp})` : '')); b.onclick = () => { tab = k; G.sfx('click'); draw(); }; tb.append(b); });
      if (only.includes(tab) && !at) { body.innerHTML = '<p style="padding:60px;text-align:center">이 일은 관리사무소에 가야 할 수 있다.<br><br></p>'; const b = el('button', 'btn go', '관리사무소로 걸어가기'); b.style.cssText = 'display:block;margin:0 auto'; b.onclick = () => { goTo(m.spots.office[0]); close(); }; body.append(b); return; }
      if (tab === 'tasks') {
        if (!s.tasks.length) body.append(el('p', 'muted', '접수된 민원이 없다. 이런 날도 있어야지.'));
        s.tasks.slice().sort((a, b) => a.left - b.left).forEach(t => { const D = G.TASKS[t.type], f = G.staffFor(s, t)[0], d = item(`${t.urgent ? '<span class="neg">[긴급]</span> ' : ''}${D.t}`, `${place(t)} · ${t.staff ? t.staff + ' 처리 중' : Math.ceil(t.left) + '분 남음'} · ${G.SKILLS[D.sk].n}`); if (!t.staff) { const r = el('div', 'row'), a = el('button', 'btn', f ? `${f.n}에게` : '맡길 직원 없음'), g = el('button', 'btn go', '직접 가기'); a.disabled = !f; a.onclick = () => { const w = G.delegate(s, t.id); if (w) ui.toast(`${w.n}에게 맡겼다`, 'good'); draw(); }; g.onclick = () => { track = t.id; goTo(spotOf(t)); close(); }; r.append(a, g); d.append(r); } body.append(d); });
        if (at) body.append(item('오늘은 일찍 퇴근한다', '남은 시간을 넘긴다. 기한이 지난 민원은 놓치게 된다.', '퇴근하기', false, () => { after = () => { pass(G.DAY_END - s.minute); }; close(); }));
      }
      if (tab === 'skill') { body.append(el('p', '', `남은 능력 점수 <b>${s.sp}</b>점 · 레벨이 오를 때마다 2점을 얻는다.<br><br>`)); Object.entries(G.SKILLS).forEach(([k, v]) => { const d = item(`${v.n} ${s.skills[k]}`, v.d, '올리기', !s.sp || s.skills[k] >= 10, () => { G.learn(s, k); G.sfx('up'); }); d.firstChild.append(el('div', 'pips', Array.from({ length: 10 }, (_, i) => `<i class="${i < s.skills[k] ? 'on' : ''}"></i>`).join(''))); body.append(d); }); }
      if (tab === 'goal') {
        body.append(el('p', '', `<b>${G.stage(s).name}</b> ${G.stage(s).units.toLocaleString()}세대에서 다음 단지로 가려면 아래를 모두 이루고 핵심 사건을 해결해야 한다.<br><br>`)); G.goals(s).forEach(g => body.append(item(`${g.ok ? '<span class="pos">완료</span> ' : ''}${g.n}`, `${g.v} / ${g.m}`)));
        body.append(item(`핵심 사건: ${bossOn() || s.bossDone ? G.BOSSES[s.stage].t : '아직 조용하다'}`, s.bossDone ? '해결했다' : bossOn() ? (bossLocked() ? '내일 다시 도전할 수 있다' : '지도의 붉은 별로 가자') : '목표를 모두 이루면 나타난다', s.bossDone ? '이직하기' : bossOn() && !bossLocked() ? '찾아가기' : null, false, () => { const done = s.bossDone; if (!done) goTo(bossSpot()); else after = offer; close(); }, 'go'));
        body.append(el('p', 'muted', '<br>경력 지도<br>' + G.STAGES.map((a, i) => i === s.stage ? `<b class="pos">${a.name}</b>` : i < s.stage ? a.name : `${a.units.toLocaleString()}세대 단지`).join(' → ')));
      }
      if (tab === 'hire') {
        body.append(el('p', '', `직원 <b>${s.staff.length}/${G.stage(s).staffMax}명</b> · 급여는 5일마다 단지 예산에서 나간다. ${G.stage(s).staffMax ? '' : '이 단지는 작아서 혼자 해야 한다.'}<br><br>`)); const g = el('div', 'two');
        Object.entries(G.STAFF).forEach(([k, v]) => { const c = G.wage(s, k); g.append(item(v.n, `${v.d}<br>주급 ${c}만원`, '채용', s.staff.length >= G.stage(s).staffMax || s.budget < c, () => { if (G.hire(s, k)) { addStaff(s.staff[s.staff.length - 1]); G.sfx('ok'); } })); }); body.append(g, el('br'));
        s.staff.forEach((w, i) => body.append(item(`${w.n} · ${G.STAFF[w.k].n}`, w.task ? `작업 중, 약 ${Math.ceil(w.left)}분 남음` : '대기 중', '내보내기', false, async () => { npcs = npcs.filter(n => n.staff !== w); G.fire(s, i); })));
      }
      if (tab === 'invest') { body.append(el('p', '', '시설에 투자하면 해당 민원이 절반으로 줄고 시설 상태와 만족도가 오른다. 이직하면 투자는 두고 간다.<br><br>')); const g = el('div', 'two'); Object.entries(G.UPGRADES).forEach(([k, v]) => { const c = G.cost(s, v.cost); g.append(item(v.n, v.d, s.ups[k] ? '완료' : `${c}만원`, s.ups[k] || s.budget < c, () => { G.invest(s, k); G.sfx('up'); })); }); body.append(g); }
      if (tab === 'shop') { body.append(el('p', '', '내 돈으로 산다. 장비는 이직해도 계속 쓴다.<br><br>')); const g = el('div', 'two'); Object.entries(G.ITEMS).forEach(([k, v]) => g.append(item(`${v.n} (${s.items[k]}개)`, v.d, `${v.cost}만원`, s.money < v.cost || s.items[k] >= 9, () => { G.buyItem(s, k); G.sfx('coin'); }))); Object.entries(G.TOOLS).forEach(([k, v]) => { const lock = (v.min || 0) > s.stage; g.append(item(v.n, v.d, s.tools[k] ? '보유 중' : lock ? '더 큰 단지에서' : `${v.cost}만원`, s.tools[k] || lock || s.money < v.cost, () => { G.buyTool(s, k); G.sfx('coin'); })); }); body.append(g); }
      if (tab === 'cert') {
        const cur = G.stage(s).goal.cert; body.append(el('p', '', '저녁에 공부해 진도를 채우면 시험을 볼 수 있다. 3문제 중 2문제를 맞히면 합격한다.<br><br>'));
        G.CERT_ORDER.forEach(k => { const c = G.CERTS[k], ok = s.certs[k]; body.append(item(c.name, ok ? '취득 완료' : k === cur ? `진도 ${s.study}/${c.need} · 응시료 ${c.fee}만원` : '다음 단지에서 도전한다', ok ? '합격' : k === cur ? '시험 보기' : null, ok || s.study < c.need || s.money < c.fee, () => { after = () => exam(k); close(); }, 'go')); });
      }
      body.scrollTop = keep;
    };
    const pop = ui.pushKey(e => { if (e.key === 'Escape' || e.key === 'Tab') return close(); const k = Object.keys(TABS), i = k.indexOf(tab); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { tab = k[(i + (e.key === 'ArrowRight' ? 1 : k.length - 1)) % k.length]; G.sfx('move'); draw(); } if (/^[1-7]$/.test(e.key)) { tab = k[+e.key - 1]; draw(); } if (e.key === 'ArrowDown') body.scrollTop += 80; if (e.key === 'ArrowUp') body.scrollTop -= 80; }); draw(); G.sfx('click');
  });
  const exam = async k => {
    const c = G.CERTS[k]; s.money -= c.fee; const qs = G.QUIZ[k].slice().sort(() => Math.random() - .5).slice(0, 3); let ok = 0;
    for (let i = 0; i < 3; i++) { const q = qs[i], ord = [0, 1, 2, 3].sort(() => Math.random() - .5), a = await ui.choose(`${c.name} 시험 (${i + 1}/3)`, `<p style="font-size:21px">${q[0]}</p>`, ord.map(o => ({ l: q[1][o] })), { width: 760 }), right = ord[a] === q[2]; if (right) ok++; G.sfx(right ? 'ok' : 'no'); await ui.note(right ? '정답' : '오답', `<p>${right ? '자신 있게 답을 썼다.' : '정답: ' + q[1][q[2]]}</p>`); }
    if (ok >= 2) { s.certs[k] = 1; levelUp(G.addXp(s, 40 + s.stage * 20)); G.sfx('up'); await ui.note('합격', `<p><b>${c.name}</b> 자격을 얻었다! 벽에 자격증을 걸었다.</p>`); } else { s.study = Math.round(c.need * .75); await ui.note('불합격', '<p>아쉽게 떨어졌다. 조금만 더 공부하고 다시 보자.</p>'); }
    pass(60); hud(); save(true); await check();
  };

  // ---- HUD ----
  const hud = () => {
    if (!s || mode !== 'play') return; const h = $('#hud'), sn = G.season(s), pc = (v, a) => Math.max(0, Math.min(100, v / a * 100)), rows = s.tasks.slice().sort((a, b) => !!a.staff - !!b.staff || a.left - b.left), MAX = 7;
    if (G.ready(s) && s.bossSeen !== s.stage) { s.bossSeen = s.stage; G.sfx('new'); ui.toast(`<b>핵심 사건 발생!</b> ${G.BOSSES[s.stage].t}`, 'bad'); }
    if (track && !s.tasks.some(t => t.id === track)) track = null;
    h.innerHTML = `<div class="box me"><div class="face"><img src="${G.portraitURL(G.PLAYER_LOOKS[s.look], s.hp < 25 ? 'sad' : 'normal')}"></div><div><div class="nm"><b>${esc(s.name)}</b><span>Lv.${s.lv}</span></div><div class="bar hp"><i style="width:${pc(s.hp, G.maxHp(s))}%"></i></div><div class="bar xp"><i style="width:${pc(s.xp, G.xpNeed(s.lv))}%"></i></div><div class="small">체력 ${Math.round(s.hp)}/${G.maxHp(s)}</div></div><div class="items"><button data-a="coffee">1 커피 ${s.items.coffee}</button><button data-a="tonic">2 회복제 ${s.items.tonic}</button>${s.sp ? `<button data-a="skill" style="background:#a4561a">K 능력 +${s.sp}</button>` : ''}</div></div>
      <div class="box clock"><span class="lcd ${s.minute > 1080 ? 'late' : ''}">${G.clock(Math.floor(s.minute / 5) * 5)}</span><span>${s.day}일째<br><span class="small">${G.SEASONS[sn]} · ${WEA[s.weather]}</span></span></div>
      <div class="box apt"><h3><b>${G.stage(s).name}</b><span class="small">${G.stage(s).units.toLocaleString()}세대</span></h3><div class="stat"><span>만족도</span><div class="bar"><i style="width:${s.sat}%;background:${s.sat < 30 ? '#e0574a' : s.sat < 55 ? '#f0c04c' : '#6cc47e'}"></i></div><span>${Math.floor(s.sat)}</span></div><div class="stat"><span>시설</span><div class="bar"><i style="width:${s.fac}%;background:#5fa9d0"></i></div><span>${Math.floor(s.fac)}</span></div><div class="money"><span>예산 ${ui.won(s.budget)}</span><span>내 돈 ${ui.won(s.money)}</span></div></div>
      <div class="list">${rows.slice(0, MAX).map(t => { const D = G.TASKS[t.type], r = t.left / t.limit; return `<button class="tk ${t.staff ? '' : r < .25 ? 'hot' : r < .5 ? 'mid' : ''} ${track === t.id ? 'track' : ''}" data-t="${t.id}"><img src="${G.iconURL(D.sk, G.ICON_COL[D.sk])}"><span>${t.urgent ? '<span class="u">긴급 </span>' : ''}${D.t}<small>${t.staff ? t.staff + ' 처리 중' : place(t)}</small></span><small>${t.staff ? '' : Math.ceil(t.left) + '분'}</small><span class="t" style="width:${t.staff ? 0 : r * 100}%"></span></button>`; }).join('')}${rows.length > MAX ? `<span class="chip">외 ${rows.length - MAX}건 · Tab으로 모두 보기</span>` : ''}</div>
      ${bossOn() ? `<div class="box goal boss"><h4>핵심 사건 발생</h4>${G.BOSSES[s.stage].t}<br>${bossLocked() ? '내일 다시 도전' : '붉은 별로 가자'}</div>` : `<div class="box goal"><h4>${s.bossDone ? '이직 가능 (Tab → 목표)' : '이직 목표'}</h4>${G.goals(s).map(g => `<div class="${g.ok ? 'ok' : ''}"><span>${g.n}</span><span>${g.ok ? '완료' : g.v + '/' + g.m}</span></div>`).join('')}</div>`}
      <div class="keys"><kbd>WASD</kbd> 이동 <kbd>Space</kbd> 행동 <kbd>Tab</kbd> 민원대장 <kbd>K</kbd> 능력 <kbd>Esc</kbd> 메뉴</div>`;
    const z = Math.min(170 / m.W, 170 / m.H, 3), mm = el('canvas', 'minimap'); mm.width = m.W * 3; mm.height = m.H * 3; mm.style.width = m.W * z + 'px'; mm.style.height = m.H * z + 'px'; const x = mm.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(mapImg, 0, 0, mm.width, mm.height);
    const dot = (p, c, r) => { x.fillStyle = '#1f2f3f'; x.fillRect(p.x * 3 - r, p.y * 3 - r, r * 2 + 3, r * 2 + 3); x.fillStyle = c; x.fillRect(p.x * 3 - r + 1, p.y * 3 - r + 1, r * 2 + 1, r * 2 + 1); };
    s.tasks.forEach(t => dot(spotOf(t), t.staff ? '#fff' : G.ICON_COL[G.TASKS[t.type].sk], 3)); if (bossOn()) dot(bossSpot(), '#ff3b2f', 5); dot(tileOf(player), '#f2862b', 4); h.append(mm);
    mm.onclick = e => { const r = mm.getBoundingClientRect(), p = { x: Math.floor((e.clientX - r.left) / r.width * m.W), y: Math.floor((e.clientY - r.top) / r.height * m.H) }; clickTile(p); };
  };
  $('#hud').addEventListener('pointerdown', e => { if (ui.busy()) return; const b = e.target.closest('[data-t]'), a = e.target.closest('[data-a]'); if (b) { const t = s.tasks.find(t => t.id === +b.dataset.t); if (t) { track = t.id; goTo(spotOf(t)); G.sfx('click'); hud(); } } if (a) act(a.dataset.a); });
  const act = k => { if (k === 'skill') return office('skill'); if (G.useItem(s, k)) { G.sfx('heal'); ui.toast(`${G.josa(G.ITEMS[k].n, '을', '를')} 마셨다`, 'good'); hud(); } else ui.toast(s.items[k] ? '이미 기운이 넘친다' : '다 떨어졌다. 관리사무소에서 살 수 있다'); };
  const clickTile = p => { if (ui.busy() || mode !== 'play') return; let b = null, bd = 99; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (m.walk(p.x + i, p.y + j)) { const d = Math.hypot(i, j); if (d < bd) { bd = d; b = { x: p.x + i, y: p.y + j }; } } if (b) goTo(b); };
  cv.addEventListener('pointerdown', e => { if (mode !== 'play') return; const r = cv.getBoundingClientRect(); clickTile({ x: Math.floor(((e.clientX - r.left) / r.width * VW + cam.x) / T), y: Math.floor(((e.clientY - r.top) / r.height * VH + cam.y) / T) }); });

  // ---- 입력 ----
  const DIR = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  G.onKey = e => {
    if (mode !== 'play' || e.metaKey || e.ctrlKey) return; if (DIR[e.code]) { held[DIR[e.code]] = 1; path = null; return; } if (e.repeat) return;
    if (e.key === ' ' || e.key === 'Enter' || e.code === 'KeyE') interact(); else if (e.key === 'Tab') office('tasks'); else if (e.code === 'KeyK') office('skill'); else if (e.key === '1') act('coffee'); else if (e.key === '2') act('tonic'); else if (e.key === 'Escape') pause();
  };
  addEventListener('keyup', e => { if (DIR[e.code]) delete held[DIR[e.code]]; }); addEventListener('blur', () => { held = {}; });
  addEventListener('beforeunload', () => { if (mode === 'play' && !closing && !s.busy) save(true); });

  const HOW = `<p><b>하루의 흐름</b><br>08:00에 출근해 20:00까지 민원을 해결한다. 저녁에는 공부, 휴식, 순찰, 치맥 중 하나를 고른다. 5일마다 정산한다.</p><br><p><b>민원</b><br>느낌표가 뜬 곳에서 Space를 누른다. 목록이나 지도를 클릭하면 알아서 걸어간다. 기한을 넘기면 만족도가 떨어진다.</p><br><p><b>대화</b><br>상대의 다음 행동에 맞춰 대응한다. 고함엔 경청, 따지기엔 규정 설명, 하소연엔 공감, 으름장엔 단호하게. 신뢰가 쌓이면 해결안을 꺼낸다.</p><br><p><b>이직</b><br>목표를 모두 이루면 핵심 사건이 터진다. 해결하면 더 큰 단지에서 제안서가 온다.</p>`;
  const settings = () => new Promise(res => { const { dim, body } = ui.win('설정'), row = (k, n) => { const d = el('div', 'row', `<span style="width:90px">${n}</span><input type="range" min="0" max="1" step=".05" value="${G.audio.vol[k]}">`); d.querySelector('input').oninput = e => { G.audio.setVol(k, +e.target.value); if (k === 'sfx') G.sfx('ok'); }; return d; }, c = el('div', 'col'); c.append(row('bgm', '배경음'), row('sfx', '효과음')); const f = el('button', 'btn', '전체 화면 켜기/끄기 (F11)'), b = el('button', 'btn go', '닫기'); f.onclick = ui.full; c.append(f, b); body.append(c); const done = () => { pop(); dim.remove(); res(); }; b.onclick = done; const pop = ui.nav(body, { onEsc: done }); });
  const pause = async () => {
    for (;;) { const c = await ui.choose('잠시 멈춤', '', [{ l: '계속하기', go: 1 }, { l: '저장하기' }, { l: '게임 방법' }, { l: '설정' }, { l: '타이틀로' }, { l: '게임 종료' }], { cancel: 1, width: 380 }); if (c < 1) return; if (c === 1) return save(); if (c === 2) await ui.note('게임 방법', HOW, '알겠다', { width: 760 }); if (c === 3) await settings(); if (c === 4) { save(true); return title(); } if (c === 5) { save(true); return window.close(); } }
  };

  // ---- 타이틀 ----
  const title = () => {
    mode = 'title'; $('#toasts').innerHTML = ''; $('#hud').hidden = true; s = null; G.s = null; G.music('title');
    const d = ui.mount(el('div', 'title', '<h1>관리소장<br><em>키우기</em></h1><div class="sub">19세대 빌라에서 9,500세대 대단지까지</div><div class="menu col"></div>')), mn = d.querySelector('.menu'), any = [1, 2, 3].some(load), close = () => { pop(); d.remove(); };
    [['이어하기', any, async () => { const n = await pickSlot('이어하기', true); if (n) { close(); slot = n; s = load(n); G.s = s; if (s.ended) { s.ended = false; } enter(); hud(); ui.toast(`${G.stage(s).name} ${s.day}일째`); } }], ['새로 시작', true, async () => { const n = await pickSlot('새로 시작', false); if (n) { const p = await create(); if (p) { close(); slot = n; await begin(p); } } }], ['게임 방법', true, () => ui.note('게임 방법', HOW, '알겠다', { width: 760 })], ['설정', true, settings], ['종료', true, () => window.close()]].forEach(([n, on, fn], i) => { if (!on) return; const b = el('button', 'btn' + (i === (any ? 0 : 1) ? ' go' : ''), n); b.onclick = () => { G.sfx('click'); fn(); }; mn.append(b); });
    const pop = ui.nav(d);
  };
  const pickSlot = async (t, need) => {
    const v = [1, 2, 3].map(load), c = await ui.choose(t, '', v.map((x, i) => ({ l: x ? `${esc(x.name)} · Lv.${x.lv}` : '빈 자리', d: x ? `${G.STAGES[x.stage].name} ${x.day}일째${x.ended ? ' · 엔딩' : ''} · ${new Date(x.savedAt).toLocaleString('ko-KR')}` : '', off: need && !x })), { cancel: 1 }); if (c < 0) return 0;
    if (!need && v[c] && await ui.choose('덮어쓰기', '<p>이 자리의 기록이 지워집니다. 새로 시작할까요?</p>', [{ l: '지우고 새로 시작' }, { l: '취소' }], { cancel: 1 }) !== 0) return 0; return c + 1;
  };
  const create = () => new Promise(res => {
    const { dim, body } = ui.win('이력서'); let look = 0; const c = el('div', 'col'); c.style.width = '520px'; c.append(el('label', '', '이름<br><input type="text" maxlength="6" value="김관리">'), el('div', '', '사진')); const g = el('div', 'looks'); G.PLAYER_LOOKS.forEach((L, i) => { const b = el('button', i ? '' : 'sel', `<img src="${G.portraitURL(L, 'happy')}">`); b.onclick = () => { look = i; [...g.children].forEach((x, j) => x.classList.toggle('sel', j === i)); G.sfx('click'); }; g.append(b); });
    const ok = el('button', 'btn go', '출근하기'), no = el('button', 'btn', '취소'); c.append(g, el('br'), ok, no); body.append(c); const inp = c.querySelector('input'), done = v => { pop(); dim.remove(); res(v); }; ok.onclick = () => done({ name: inp.value.trim() || '김관리', look }); no.onclick = () => done(null); const pop = ui.pushKey(e => { if (e.key === 'Escape') done(null); if (e.key === 'Enter') ok.click(); }); inp.focus(); inp.select();
  });
  const begin = async p => {
    s = G.newState(p.name, p.look); G.s = s; s.nextSpawn = G.DAY_START + 45; enter(); save(true);
    await ui.say([['me', '스무 해 다닌 회사를 나온 지 한 달. 구인 광고 한 줄이 눈에 들어왔다.'], ['me', '"햇살빌라 관리인 구함. 19세대. 성실한 분."'], ...G.STAGES[0].intro.map(t => ['mentor', t, 'happy'])]);
    const t = G.spawnTask(s, m.spots, 'trash'); track = t.id; t.urgent = false; t.left = t.limit = 400; G.sfx('new'); hud(); await ui.say([['mentor', '마침 하나 들어왔구먼. 분리수거장이 난장판이라네. 오른쪽 목록을 클릭하면 그리로 걸어가고, 도착해서 Space를 누르게.']]);
  };

  // ---- 그리기 ----
  const EDGE = [];
  const marker = (p, col, k, t, big) => {
    const X = Math.round(p.x * T + 8 - cam.x), bob = Math.round(Math.sin(time * 4 + p.x) * 1.5), Y = Math.round(p.y * T - 26 - cam.y) + bob;
    if (X < 6 || Y < 34 || X > VW - 6 || Y > VH - 22) { EDGE.push({ X, Y, col, big }); return; }
    ctx.fillStyle = '#1f2f3f'; ctx.fillRect(X - 9, Y - 9, 18, 18); ctx.fillRect(X - 3, Y + 9, 6, 3); ctx.fillStyle = big ? '#ffe27a' : '#f7faf3'; ctx.fillRect(X - 8, Y - 8, 16, 16); ctx.fillRect(X - 2, Y + 8, 4, 2);
    if (big) { ctx.fillStyle = '#c93f34'; [[-1, -6, 2, 12], [-6, -2, 12, 3], [-4, 1, 8, 2], [-5, 3, 3, 3], [2, 3, 3, 3], [-2, -4, 4, 8]].forEach(r => ctx.fillRect(X + r[0], Y + r[1], r[2], r[3])); }
    else { G.icon(ctx, k, X - 5, Y - 6, col); if (t) { const r = t.left / t.limit; ctx.fillStyle = r < .25 ? '#c93f34' : r < .5 ? '#e0a63b' : '#3f9462'; ctx.fillRect(X - 7, Y + 5, Math.round(14 * r), 2); } }
  };
  const drawChar = (o, look, moving) => { const f = moving ? [1, 0, 2, 0][Math.floor(o.f) % 4] : 0; ctx.fillStyle = 'rgba(28,34,50,.28)'; ctx.fillRect(Math.round(o.x - cam.x) - 6, Math.round(o.y - cam.y) + 3, 12, 3); ctx.drawImage(G.charSprite(look, o.dir, f), Math.round(o.x - cam.x) - 9, Math.round(o.y - cam.y) - 17); };
  const render = moving => {
    const MW = m.W * T, MH = m.H * T; cam.x = Math.round(G.clamp(player.x - VW / 2, 0, Math.max(0, MW - VW))); cam.y = Math.round(G.clamp(player.y - VH / 2 - 6, 0, Math.max(0, MH - VH))); if (MW < VW) cam.x = Math.round((MW - VW) / 2);
    ctx.fillStyle = G.SEASON_PAL[art.season].hedge; ctx.fillRect(0, 0, VW, VH); ctx.drawImage(art.base, -cam.x, -cam.y);
    if (path && path.length) { const e = goal; ctx.strokeStyle = '#f2862b'; ctx.lineWidth = 2; const k = Math.sin(time * 6) > 0 ? 1 : 0; ctx.strokeRect(e.x * T - cam.x + 1 + k, e.y * T - cam.y + 1 + k, 14 - k * 2, 14 - k * 2); ctx.lineWidth = 1; }
    const ds = []; for (const o of art.spr) if (o.x + o.c.width > cam.x && o.x < cam.x + VW && o.y + o.c.height > cam.y && o.y < cam.y + VH) ds.push({ b: o.b, f: () => ctx.drawImage(o.c, o.x - cam.x - 1, o.y - cam.y - 1) });
    npcs.forEach(n => ds.push({ b: n.y + 5, f: () => { drawChar(n, n.look, n.path.length); if (n.job && !n.path.length) { const k = Math.floor(time * 5) % 3; ctx.fillStyle = '#fff'; for (let i = 0; i <= k; i++) ctx.fillRect(Math.round(n.x - cam.x) - 5 + i * 4, Math.round(n.y - cam.y) - 23, 2, 2); } } }));
    ds.push({ b: cat.y + 4, f: () => ctx.drawImage(G.catSprite(cat.path.length ? Math.floor(cat.f) % 2 : 0, cat.dir === 2), Math.round(cat.x - cam.x) - 9, Math.round(cat.y - cam.y) - 9) });
    ds.push({ b: player.y + 5, f: () => { if (s.tools.cart && moving) { ctx.fillStyle = '#1f2f3f'; ctx.fillRect(player.x - cam.x - 10 | 0, player.y - cam.y | 0, 20, 7); ctx.fillStyle = '#e8b93a'; ctx.fillRect(player.x - cam.x - 9 | 0, (player.y - cam.y | 0) + 1, 18, 4); } drawChar(player, G.PLAYER_LOOKS[s.look], moving && !s.tools.cart); } });
    ds.sort((a, b) => a.b - b.b).forEach(d => d.f());
    // 시간대 빛
    const sk = G.skyTint(s.minute, art.season), cloudy = s.weather !== 'clear';
    if (sk.col || cloudy) { ctx.globalCompositeOperation = 'multiply'; if (cloudy) { ctx.fillStyle = '#c9d3df'; ctx.fillRect(0, 0, VW, VH); } if (sk.col) { ctx.fillStyle = sk.col; ctx.fillRect(0, 0, VW, VH); } ctx.globalCompositeOperation = 'source-over'; }
    if (sk.night > .15) { ctx.globalAlpha = Math.min(1, sk.night * 1.2); ctx.drawImage(art.lit, -cam.x, -cam.y); ctx.globalCompositeOperation = 'lighter'; const led = s.ups.led ? 46 : 34; for (const l of m.lamps) { const X = l.x * T + 8 - cam.x, Y = l.y * T - 8 - cam.y; if (X < -50 || Y < -50 || X > VW + 50 || Y > VH + 50) continue; const g = ctx.createRadialGradient(X, Y + 6, 2, X, Y + 6, led); g.addColorStop(0, 'rgba(255,214,130,.55)'); g.addColorStop(1, 'rgba(255,190,90,0)'); ctx.fillStyle = g; ctx.fillRect(X - 50, Y - 44, 100, 100); } ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    // 날씨와 계절 입자
    const kind = s.weather === 'rain' ? 'rain' : s.weather === 'snow' ? 'snow' : art.season === 0 ? 'petal' : art.season === 2 ? 'leaf' : null, want = { rain: 90, snow: 80, petal: 16, leaf: 14 }[kind] || 0;
    while (parts.length < want) parts.push({ x: Math.random() * VW, y: Math.random() * VH, v: .7 + Math.random() * .6 }); parts.length = want;
    for (const p of parts) { if (kind === 'rain') { p.y += 7 * p.v; p.x -= 1.4; ctx.fillStyle = 'rgba(200,222,240,.6)'; ctx.fillRect(p.x | 0, p.y | 0, 1, 6); } else { p.y += (kind === 'snow' ? .7 : .45) * p.v; p.x += Math.sin(time * 1.6 + p.v * 20) * .5 - .15; ctx.fillStyle = kind === 'snow' ? '#fff' : kind === 'petal' ? '#f9c6d6' : p.v > 1 ? '#e08a35' : '#e8c23a'; ctx.fillRect(p.x | 0, p.y | 0, 2, kind === 'snow' ? 2 : 1); } if (p.y > VH) { p.y = -6; p.x = Math.random() * VW; } if (p.x < 0) p.x += VW; if (p.x > VW) p.x -= VW; }
    // 민원 표시
    EDGE.length = 0; for (const t of s.tasks) if (!t.staff) marker(spotOf(t), G.ICON_COL[G.TASKS[t.type].sk], G.TASKS[t.type].sk, t); if (bossOn() && !bossLocked()) marker(bossSpot(), '#ff3b2f', null, null, 1);
    for (const e of EDGE) { const a = Math.atan2(e.Y - VH / 2, e.X - VW / 2), k = Math.min(110 / Math.max(.01, Math.abs(Math.cos(a))), 74 / Math.max(.01, Math.abs(Math.sin(a)))), X = VW / 2 + Math.cos(a) * k, Y = VH / 2 + 8 + Math.sin(a) * k, r = e.big ? 7 : 5; ctx.save(); ctx.translate(X, Y); ctx.rotate(a); ctx.fillStyle = '#1f2f3f'; ctx.beginPath(); ctx.moveTo(r + 3, 0); ctx.lineTo(-r, -r - 1); ctx.lineTo(-r, r + 1); ctx.fill(); ctx.fillStyle = e.col; ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r + 2, -r + 2); ctx.lineTo(-r + 2, r - 2); ctx.fill(); ctx.restore(); }
  };
  let prompt = null;
  const tick = t => {
    requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1000); last = t; time += dt;
    if (mode === 'title') { const x = (time * 22) % 470 - 20; G.skyline(ctx, time, x, G.PLAYER_LOOKS[Math.floor(time * 22 / 470) % 3], 2, 1); if (prompt) prompt.hidden = true; return; }
    if (mode === 'move') { if (prompt) prompt.hidden = true; G.skyline(ctx, time, moveS ? moveS.x : 0, G.PLAYER_LOOKS[s.look], 2, 0); if (moveS) { moveS.x = Math.min(moveS.to, moveS.x + dt * 24); if (moveS.x >= moveS.to) { moveS.hold = (moveS.hold || 0) + dt; if (moveS.hold > 1.2) { const q = moveS; moveS = null; q.done(); } } } return; }
    if (!s || !m) return; const busy = ui.busy() || closing; let moving = false;
    if (!busy) {
      const sp = 92 * G.speed(s); let dx = (held.r ? 1 : 0) - (held.l ? 1 : 0), dy = (held.d ? 1 : 0) - (held.u ? 1 : 0);
      if (dx || dy) { const L = Math.hypot(dx, dy), nx = player.x + dx / L * sp * dt, ny = player.y + dy / L * sp * dt, free = (x, y) => [[-5, -2], [4, -2], [-5, 5], [4, 5]].every(([a, b]) => m.walk(Math.floor((x + a) / T), Math.floor((y + b) / T))); if (free(nx, player.y)) player.x = nx; if (free(player.x, ny)) player.y = ny; player.dir = dy > 0 ? 0 : dy < 0 ? 3 : dx < 0 ? 1 : 2; if (dx && Math.abs(dx) >= Math.abs(dy)) player.dir = dx < 0 ? 1 : 2; player.f += dt * sp / 9; moving = true; }
      else if (path && path.length) { player.path = path; walkPath(player, dt, sp); moving = true; if (!path.length) path = null; }
      if (moving && Math.floor(player.f) % 2 === 0 && player.sf !== Math.floor(player.f)) { player.sf = Math.floor(player.f); G.sfx('step'); }
      npcs.forEach(n => npcTick(n, dt)); npcTick(cat, dt);
      handle(G.advance(s, dt / MIN_SEC, m.spots)); s.hp = Math.max(1, s.hp - dt * .05);
      if (s.sat <= 0) fired(); else if (s.minute >= G.DAY_END) dayEnd(); else if (s.minute >= 740 && !s.log.event) noon();
      if ((hudT -= dt) <= 0) { hudT = .5; hud(); }
    }
    render(moving);
    const n = !busy && s && mode === 'play' && near(); if (!prompt) { prompt = el('div', 'prompt'); $('#stage').insertBefore(prompt, $('#toasts')); } prompt.hidden = !n; if (n) { prompt.innerHTML = `<kbd>Space</kbd> ${esc(n.l)}`; prompt.style.left = G.clamp((player.x - cam.x) * 3, 170, 1110) + 'px'; prompt.style.top = (player.y - cam.y) * 3 - 62 + 'px'; }
  };
  Object.assign(G.dbg, { office, dayEnd, noon, doBoss, offer, begin, title, enter, hud, goTo, interact, spotOf, setState: x => { s = x; G.s = x; }, get track() { return track; } });
  document.fonts.load('11px Galmuri').then(() => { title(); requestAnimationFrame(tick); });
})();
