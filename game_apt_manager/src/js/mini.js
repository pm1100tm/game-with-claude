// 미니게임 8종. 모두 0~1 점수를 돌려준다
var G = globalThis.G = globalThis.G || {};
(function () {
  const { el } = G.ui;
  const M = {};
  G.MINI_NAME = { pipe: '배관 잇기', timing: '회로 맞추기', memory: '제어반 복구', sort: '분리수거', sweep: '쓸고 치우기', parking: '차 빼기', whack: '벌레 퇴치', ledger: '서류 검산' };
  // o: {lv 난이도 0~6, sk 능력치, name}
  G.mini = (type, o = {}) => new Promise(res => {
    const D = M[type], lv = o.lv || 0, sk = o.sk || 1;
    const { dim, w, body, x } = G.ui.win(o.name || G.MINI_NAME[type], 'mini'); body.remove(); x.textContent = G.MINI_NAME[type];
    const tb = el('div', 'tbar', '<i style="width:100%"></i>'), area = el('div', 'area'), foot = el('div', 'foot', '<span></span><button class="btn small">포기 (Esc)</button>');
    w.append(tb, area, foot);
    const limit = D.time(lv) * (1 + sk * .04) * (o.tool ? 1.3 : 1);
    let left = limit, on = false, over = false, last = 0;
    const api = { lv, sk, area, key: null, tick: null, over: () => over, status: t => { foot.firstChild.innerHTML = t; }, ratio: () => Math.max(0, left / limit), lose: s => { left -= s; },
      end: score => {
        if (over) return; over = true; score = G.clamp(score, 0, 1); if (score < .05) score = 0;
        const g = G.grade(score); area.append(el('div', 'grade', `<span class="${g === 'F' ? 'f' : ''}">${g === 'F' ? '실패' : g}</span>`)); G.sfx(g === 'F' ? 'lose' : 'stamp'); if (g !== 'F') setTimeout(() => G.sfx('win'), 120);
        setTimeout(() => { pop(); dim.remove(); res(score); }, 950);
      } };
    foot.querySelector('button').onclick = () => api.end(0);
    const help = el('div', 'help', `<div>${D.help}</div><div><button class="btn go">시작 (Space)</button></div>`);
    const start = () => { if (on) return; help.remove(); on = true; last = performance.now(); G.sfx('click'); if (api.begin) api.begin(); requestAnimationFrame(loop); };
    help.querySelector('button').onclick = start;
    const loop = t => { if (over) return; const dt = Math.min(.05, (t - last) / 1000); last = t; left -= dt; tb.firstChild.style.width = api.ratio() * 100 + '%'; if (api.tick) api.tick(dt); if (left <= 0) api.end(api.partial ? api.partial() : 0); else requestAnimationFrame(loop); };
    D.build(api); area.append(help);
    const pop = G.ui.pushKey(e => { if (over) return; if (e.key === 'Escape') return api.end(0); if (!on) { if (G.ui.isOk(e)) start(); return; } if (api.key) api.key(e); });
    G.miniApi = api; // 자동 점검용
  });
  const ARROW = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const canvas = (api, w, h, z) => { const [c, x] = G.cv(w, h); c.style.width = w * z + 'px'; c.style.height = h * z + 'px'; c.style.imageRendering = 'pixelated'; c.style.border = '4px solid var(--ink)'; api.area.append(c); return [c, x]; };
  const at = (c, e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height]; };

  M.pipe = { time: l => 48 + l * 5, help: '물이 <b>왼쪽 위</b>에서 <b>오른쪽 아래</b>까지 흐르도록 배관을 돌리세요.<br><br>클릭하면 돌아갑니다. 방향키로 옮기고 Space로 돌려도 됩니다.',
    build(api) {
      const w = Math.min(7, 5 + Math.floor(api.lv / 2)), h = api.lv > 3 ? 5 : 4, p = G.makePipe(w, h), S = 16, [c, x] = canvas(api, w * S + 16, h * S, 5);
      let cur = 0, show = false; api.puzzle = p;
      const draw = () => {
        const f = G.pipeFlow(p.cell, w, h); x.fillStyle = '#6b8590'; x.fillRect(0, 0, c.width, c.height);
        p.cell.forEach((v, i) => {
          const X = i % w * S + 8, Y = Math.floor(i / w) * S; x.fillStyle = (i + Math.floor(i / w)) % 2 ? '#d5dfdc' : '#c8d5d1'; x.fillRect(X, Y, S, S);
          for (const [col, t] of [['#26323a', 8], [f.wet.has(i) ? '#3d9ccc' : '#96a1a5', 6], [f.wet.has(i) ? '#8fd3ee' : '#c6cdce', 2]]) { x.fillStyle = col; const a = (S - t) / 2, b = a + t; if (v & 1) x.fillRect(X + a, Y, t, b); if (v & 4) x.fillRect(X + a, Y + a, t, S - a); if (v & 8) x.fillRect(X, Y + a, b, t); if (v & 2) x.fillRect(X + a, Y + a, S - a, t); }
          if (show && i === cur) { x.strokeStyle = '#f2862b'; x.strokeRect(X + .5, Y + .5, S - 1, S - 1); }
        });
        x.fillStyle = '#3d9ccc'; x.fillRect(0, 5, 8, 6); x.fillStyle = f.done ? '#3d9ccc' : '#96a1a5'; x.fillRect(w * S + 8, h * S - 11, 8, 6);
        return f.done;
      };
      const turn = i => { p.cell[i] = G.pipeRot(p.cell[i]); G.sfx('click'); if (draw()) api.end(.55 + .55 * api.ratio()); };
      c.onclick = e => { if (api.over()) return; const [a, b] = at(c, e), i = Math.floor((a - 8) / S), j = Math.floor(b / S); if (i >= 0 && i < w && j < h) { cur = j * w + i; turn(cur); } };
      api.key = e => { const d = ARROW[e.key]; if (d) { show = true; cur = G.clamp(cur % w + d[0], 0, w - 1) + G.clamp(Math.floor(cur / w) + d[1], 0, h - 1) * w; draw(); } else if (e.key === ' ') { show = true; turn(cur); } };
      draw(); api.status('급수관 → 배출구');
    } };

  M.timing = { time: l => 26 + l, help: '바늘이 <b>초록 구간</b>에 들어올 때 Space 또는 클릭.<br>가운데 <b>노란 구간</b>이면 점수가 더 높습니다. 세 번 놓치면 실패합니다.',
    build(api) {
      const n = 4 + Math.floor(api.lv / 2), box = el('div', 'col'); box.style.cssText = 'align-items:center;gap:56px';
      box.innerHTML = `<div class="lamps">${'<i></i>'.repeat(n)}</div><div class="tm"><div class="z"></div><div class="p"></div><div class="c"></div></div>`; api.area.append(box);
      const z = box.querySelector('.z'), p = box.querySelector('.p'), c = box.querySelector('.c'); let k = 0, miss = 0, pts = 0, t = 0, zx, zw, pos = 0;
      const next = () => { zw = Math.max(9, 21 - k * 1.6 - api.lv * .9 + api.sk * .5); zx = 4 + Math.random() * (92 - zw); z.style.left = zx + '%'; z.style.width = zw + '%'; p.style.left = zx + zw * .35 + '%'; p.style.width = zw * .3 + '%'; api.status(`연결 ${k}/${n} · 놓침 ${miss}/3`); };
      const hit = () => { if (api.over()) return; if (pos >= zx && pos <= zx + zw) { const perf = pos >= zx + zw * .33 && pos <= zx + zw * .67; pts += perf ? 1 : .72; box.querySelectorAll('.lamps i')[k].classList.add('on'); k++; G.sfx(perf ? 'coin' : 'ok'); if (k === n) return api.end(pts / n - miss * .13); } else { miss++; G.sfx('no'); if (miss >= 3) return api.end(0); } next(); };
      api.tick = dt => { t += dt * (.75 + k * .07 + api.lv * .035); const u = t % 2; pos = (u < 1 ? u : 2 - u) * 100; c.style.left = `calc(${pos}% - 4px)`; };
      api.key = e => { if (e.key === ' ' && !e.repeat) hit(); }; api.area.addEventListener('pointerdown', e => { if (!e.target.closest('.help')) hit(); }); next();
    } };

  M.memory = { time: l => 45 + l * 4, help: '버튼에 불이 들어오는 <b>순서</b>를 기억했다가 그대로 누르세요.<br>마우스 또는 숫자키 1~6. 두 번까지 틀려도 됩니다.',
    build(api) {
      const g = el('div', 'elv', [1, 2, 3, 4, 5, 6].map(i => `<button>${i}</button>`).join('')), bs = [...g.children]; api.area.append(g);
      const lens = [3, 4, 4 + Math.min(3, Math.ceil(api.lv / 2))]; let r = 0, seq, idx, lock = true, bad = 0;
      const flash = async (i, cl = 'lit', ms = 330) => { bs[i].classList.add(cl); G.sfx(cl === 'bad' ? 'no' : 'coin'); await G.ui.wait(ms); bs[i].classList.remove(cl); };
      const play = async () => { lock = true; idx = 0; api.status(`${r + 1}/3단계 · 잘 보세요`); await G.ui.wait(450); for (const i of seq) { if (api.over()) return; await flash(i); await G.ui.wait(130); } lock = false; api.status(`${r + 1}/3단계 · 순서대로 누르세요 · 실수 ${bad}/2`); };
      const round = () => { seq = Array.from({ length: lens[r] }, () => Math.floor(Math.random() * 6)); api.seq = seq; play(); };
      const press = async i => { if (lock || api.over()) return; if (seq[idx] === i) { flash(i, 'lit', 150); if (++idx === seq.length) { lock = true; if (++r === 3) return api.end(1 - bad * .25 - (1 - api.ratio()) * .25); await G.ui.wait(400); round(); } } else { lock = true; bad++; await flash(i, 'bad', 400); if (bad > 2) api.end(0); else play(); } };
      bs.forEach((b, i) => { b.onclick = () => press(i); }); api.press = press; api.begin = round; api.key = e => { if (/^[1-6]$/.test(e.key)) press(+e.key - 1); };
    } };

  M.sort = { time: l => 26 + l * 2, help: '나오는 물건을 알맞은 통에 넣으세요. 숫자키 1~4 또는 클릭.<br><br>헷갈리면 기억하세요. <b>이물질이 묻었거나 여러 재질이 섞인 것은 일반쓰레기</b>입니다.',
    build(api) {
      const n = 10 + api.lv * 2, q = Array.from({ length: n }, () => G.pick(G.TRASH)), names = ['종이', '플라스틱', '캔·유리', '일반쓰레기'], cols = ['#4d86c0', '#d99a2b', '#4b9560', '#6d747c'];
      const box = el('div', 'col'); box.style.cssText = 'align-items:center;gap:40px'; box.innerHTML = '<div class="hold"></div><div class="bins"></div>'; api.area.append(box); let i = 0, ok = 0; api.queue = q;
      const show = () => { api.i = i; if (i >= n) return api.end(score(1)); box.querySelector('.hold').innerHTML = `<div class="trash">${q[i][0]}</div>`; };
      const score = r => { const a = ok / n; return a < .5 ? 0 : (a - .4) / .6 * .8 + .2 * (r ? Math.min(1, api.ratio() * 2) : 0); };
      const put = k => { if (api.over() || i >= n) return; if (q[i][1] === k) { ok++; G.sfx('ok'); api.status(`정답 ${ok} · 남은 물건 ${n - i - 1}`); } else { G.sfx('no'); api.lose(1); api.status(`<span class="neg">${q[i][0]} → <b>${names[q[i][1]]}</b></span>`); } i++; show(); };
      names.forEach((t, k) => { const b = el('button', '', `${k + 1}<br>${t}`); b.style.background = cols[k]; b.onclick = () => put(k); box.lastChild.append(b); });
      api.key = e => { if (/^[1-4]$/.test(e.key)) put(+e.key - 1); }; api.partial = () => score(0) * .8; show(); api.status(`물건 ${n}개`);
    } };

  M.sweep = { time: l => 21 + l, help: '빗자루로 바닥을 모두 쓸어 내세요. <b>마우스를 움직이거나</b> 방향키를 누르고 있으면 됩니다.<br>체력 능력이 높을수록 빗자루가 커집니다.',
    build(api) {
      const W = 160, H = 84, [c, x] = canvas(api, W, H, 5), se = G.s ? G.season(G.s) : 2, col = [['#f4b8cb', '#e9d36a', '#f7dbe4'], ['#7b6a4c', '#5c7f94', '#8d7a57'], ['#e08a35', '#e8b93a', '#cf5a38'], ['#ffffff', '#e4eef4', '#f6fafc']][se];
      const N = 230 + api.lv * 32, bits = Array.from({ length: N }, () => ({ x: 5 + Math.random() * (W - 12), y: 5 + Math.random() * (H - 12), c: col[Math.floor(Math.random() * 3)], s: 3 + Math.floor(Math.random() * 3) })), total = N;
      let bx = W / 2, by = H / 2, tx = bx, ty = by, snd = 0; const held = {}, R = 9 + api.sk * .7; api.bits = bits;
      c.onpointermove = e => { [tx, ty] = at(c, e); };
      const up = e => { delete held[e.key]; }; addEventListener('keyup', up); api.key = e => { if (ARROW[e.key]) held[e.key] = 1; };
      const draw = () => { x.fillStyle = '#8a8e96'; x.fillRect(0, 0, W, H); for (let i = 0; i < W; i += 20) { x.fillStyle = '#7f838b'; x.fillRect(i, 0, 1, H); } for (let j = 0; j < H; j += 14) { x.fillStyle = '#7f838b'; x.fillRect(0, j, W, 1); } for (const b of bits) { x.fillStyle = b.c; x.fillRect(b.x, b.y, b.s, b.s - 1); } x.fillStyle = '#8d6240'; x.fillRect(bx - 1, by - 22, 3, 20); x.fillStyle = '#e3bb55'; x.fillRect(bx - R, by - 3, R * 2, 7); x.fillStyle = '#b98f35'; for (let i = -R; i < R; i += 3) x.fillRect(bx + i, by, 1, 4); };
      const rate = () => 1 - bits.length / total;
      api.tick = dt => { for (const k in held) { tx = G.clamp(bx + ARROW[k][0] * 20, 0, W); if (ARROW[k][1]) { ty = G.clamp(by + ARROW[k][1] * 20, 0, H); if (!held.ArrowLeft && !held.ArrowRight) tx = bx; } else if (!held.ArrowUp && !held.ArrowDown) ty = by; }
        const d = Math.hypot(tx - bx, ty - by), v = 170 * dt; if (d > .5) { const k = Math.min(1, v / d); bx += (tx - bx) * k; by += (ty - by) * k; }
        const n = bits.length; for (let i = n; i--;) { const b = bits[i]; if (Math.abs(b.x + 2 - bx) < R + 1 && Math.abs(b.y + 1 - by) < 6) bits.splice(i, 1); } if (bits.length < n && (snd += dt) > .05) { snd = 0; G.sfx('sweep'); }
        draw(); api.status(`청소 ${Math.floor(rate() * 100)}% (96%면 완료)`); if (rate() >= .96) { removeEventListener('keyup', up); api.end(.6 + .8 * api.ratio()); } };
      api.partial = () => { removeEventListener('keyup', up); return rate() < .6 ? 0 : (rate() - .5) * 1.1; }; draw();
    } };

  M.parking = { time: l => 85 + l * 6, help: '<b>주황색 차</b>를 오른쪽 출구로 빼 주세요. 차는 앞뒤로만 움직입니다.<br><br>마우스로 끌거나, Q·E로 차를 고르고 방향키로 움직이세요.',
    build(api) {
      const p = G.pick(G.PARK[api.lv < 2 ? 0 : api.lv < 5 ? 1 : 2]), S = 18; let cars = p.cars.map(c => ({ ...c })), sel = 0, moves = 0, drag = null; const [c, x] = canvas(api, 6 * S + 14, 6 * S, 4); api.puz = p;
      const cols = ['#f2862b', '#f1f1ee', '#3f6d9b', '#b9bec2', '#6d7f5a', '#c9b06a', '#2f3440', '#8d7bb0', '#5a9a94', '#a55f5f', '#d8d2c4'];
      const draw = () => {
        x.fillStyle = '#5d626b'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#7b808a'; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) x.fillRect(i * S + 1, j * S + 1, S - 2, S - 2); x.fillStyle = '#57b377'; x.fillRect(6 * S, 2 * S + 2, 14, S - 4); x.fillStyle = '#fff'; x.fillRect(6 * S + 3, 2 * S + 8, 6, 2); x.fillRect(6 * S + 7, 2 * S + 6, 2, 6);
        cars.forEach((a, i) => { const dx = drag && drag.i === i ? drag.d : 0, X = a.x * S + 2 + (a.v ? 0 : dx), Y = a.y * S + 2 + (a.v ? dx : 0), w = (a.v ? 1 : a.n) * S - 4, h = (a.v ? a.n : 1) * S - 4, q = (r, a1, b1, w1, h1) => { x.fillStyle = r; a.v ? x.fillRect(X + b1, Y + a1, h1, w1) : x.fillRect(X + a1, Y + b1, w1, h1); }, L = a.v ? h : w;
          x.fillStyle = i === sel ? '#fff27a' : '#23232b'; x.fillRect(X - 1, Y - 1, w + 2, h + 2); x.fillStyle = cols[i % 11]; x.fillRect(X, Y, w, h); q('#3b5365', L - 11, 2, 4, 10); q('#3b5365', 5, 2, 3, 10); q('#ffe9a0', L - 2, 1, 2, 3); q('#ffe9a0', L - 2, 10, 2, 3); });
        api.status(`이동 ${moves}번 · 최소 ${p.best}번`);
      };
      const range = i => { const m = G.parkMoves(cars).filter(q => q[0] === i).map(q => q[1]); return [Math.min(0, ...m), Math.max(0, ...m)]; };
      const go = (i, d) => { if (!d || api.over()) return; if (!G.parkMoves(cars).some(q => q[0] === i && q[1] === d)) return G.sfx('no'); cars = G.parkApply(cars, [i, d]); moves++; G.sfx('click'); draw(); if (G.parkDone(cars)) api.end(.45 + .4 * Math.min(1, p.best / Math.max(1, moves)) + .3 * api.ratio()); }; api.go = go;
      c.onpointerdown = e => { const [a, b] = at(c, e), i = G.parkGrid(cars)[Math.floor(b / S) * 6 + Math.floor(a / S)]; if (a < 6 * S && i >= 0) { sel = i; drag = { i, a, b, d: 0, r: range(i) }; c.setPointerCapture(e.pointerId); draw(); } };
      c.onpointermove = e => { if (!drag) return; const [a, b] = at(c, e); drag.d = G.clamp(cars[drag.i].v ? b - drag.b : a - drag.a, drag.r[0] * S, drag.r[1] * S); draw(); };
      c.onpointerup = () => { if (!drag) return; const d = drag; drag = null; go(d.i, Math.round(d.d / S)); draw(); };
      api.key = e => { const k = e.key.toLowerCase(), code = e.code; if (code === 'KeyE' || e.key === 'Tab') sel = (sel + 1) % cars.length; else if (code === 'KeyQ') sel = (sel + cars.length - 1) % cars.length; else if (ARROW[e.key]) { const d = ARROW[e.key]; return go(sel, cars[sel].v ? d[1] : d[0]); } draw(); }; draw();
    } };

  M.whack = { time: l => 24, help: '튀어나온 <b>벌레</b>를 잡으세요. 클릭하거나 Q W E / A S D / Z X C 를 누르세요.<br><b>나비</b>는 잡으면 안 됩니다.',
    build(api) {
      const g = el('div', 'holes'), K = 'QWEASDZXC'; for (const k of K) g.append(el('button', '', `<canvas width="16" height="14"></canvas><kbd>${k}</kbd>`)); api.area.append(g); const bs = [...g.children], st = bs.map(() => null), need = 13 + api.lv; let hit = 0, bad = 0, t = .3;
      const draw = i => { const x = bs[i].firstChild.getContext('2d'), s = st[i]; x.clearRect(0, 0, 16, 14); const r = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); }; if (!s) return r('#3a5a34', 3, 9, 10, 3); if (s.good) { r('#f4a7c3', 1, 2, 6, 5); r('#f4a7c3', 9, 2, 6, 5); r('#d87aa6', 2, 7, 5, 4); r('#d87aa6', 9, 7, 5, 4); r('#2a2430', 7, 2, 2, 10); } else { r('#dbeef4', 3, 1, 4, 4); r('#dbeef4', 9, 1, 4, 4); r('#f2c12e', 3, 5, 10, 6); r('#2a2430', 6, 5, 2, 6); r('#2a2430', 10, 5, 2, 6); r('#d2473c', 4, 7, 1, 2); } };
      const press = i => { if (api.over()) return; const s = st[i]; if (!s) return; st[i] = null; draw(i); if (s.good) { bad++; G.sfx('no'); } else { hit++; G.sfx('hit'); } stat(); if (hit >= need) api.end(1 - bad * .12); };
      const stat = () => api.status(`퇴치 ${hit}/${need} · 나비 실수 ${bad}`), life = Math.max(.65, 1.15 - api.lv * .06) + api.sk * .025;
      api.tick = dt => { t -= dt; st.forEach((s, i) => { if (s && (s.t -= dt) <= 0) { st[i] = null; draw(i); } }); if (t <= 0) { t = Math.max(.42, .8 - api.lv * .035) * (.75 + Math.random() * .5); const f = st.map((s, i) => s ? -1 : i).filter(i => i >= 0); if (f.length) { const i = G.pick(f); st[i] = { t: life, good: Math.random() < .18 }; draw(i); } } };
      bs.forEach((b, i) => { b.onpointerdown = () => press(i); draw(i); }); api.st = st; api.press = press; api.key = e => { const i = K.split('').findIndex(k => e.code === 'Key' + k); if (i >= 0) press(i); };
      api.partial = () => { const r = hit / need; return r < .5 ? 0 : r * .85 - bad * .1; }; stat();
    } };

  M.ledger = { time: l => 46 + l * 3, help: '항목을 더한 값이 <b>합계</b>와 맞는지 확인하세요.<br>맞으면 <b>O</b> (← 방향키), 틀리면 <b>X</b> (→ 방향키).',
    build(api) {
      const n = 5, k = 3 + (api.lv > 2 ? 1 : 0), names = ['일반관리비', '청소비', '경비비', '승강기 유지비', '공동 전기료', '소독비', '수선유지비']; let i = 0, ok = 0, cur;
      const box = el('div', 'col'); box.style.cssText = 'align-items:center;gap:18px'; box.innerHTML = '<div class="bill"></div><div class="row"><button class="btn go">← O 맞다</button><button class="btn go">X 틀리다 →</button></div>'; api.area.append(box);
      const show = () => { const a = Array.from({ length: k }, () => (2 + Math.floor(Math.random() * (api.lv > 1 ? 45 : 18))) * (api.lv > 1 ? 1 : 5)), s = a.reduce((x, y) => x + y, 0), good = Math.random() < .5, off = G.pick([-10, 10, -1, 1, 5, -5, 20]), nm = names.slice().sort(() => Math.random() - .5); cur = good; api.answer = good; const f = v => v + ',000원'; box.firstChild.innerHTML = a.map((v, j) => `<div><span>${nm[j]}</span><span>${f(v)}</span></div>`).join('') + `<div class="sum"><span>합계</span><span>${f(good ? s : Math.max(1, s + off))}</span></div>`; api.status(`${i + 1}/${n}장 · 정답 ${ok}`); };
      const sc = () => { const r = ok / n; return r < .6 ? 0 : (r - .5) * 1.7 + .15 * api.ratio(); };
      const put = v => { if (api.over() || i >= n) return; if (v === cur) { ok++; G.sfx('ok'); } else G.sfx('no'); if (++i >= n) return api.end(sc()); show(); }; api.put = put;
      const b = box.querySelectorAll('button'); b[0].onclick = () => put(true); b[1].onclick = () => put(false); api.key = e => { if (e.key === 'ArrowLeft' || e.code === 'KeyO') put(true); if (e.key === 'ArrowRight' || e.code === 'KeyX') put(false); }; api.partial = sc; show();
    } };
})();
