// 민원 대화 배틀 화면
var G = globalThis.G = globalThis.G || {};
(function () {
  const { el, esc } = G.ui;
  const bg = c => { const x = c.getContext('2d'), r = (a, b, d, e, f) => { x.fillStyle = a; x.fillRect(b, d, e, f); }, th = G.THEMES[G.s.stage]; r('#cfdccf', 0, 0, 427, 240); r('#a8bfae', 0, 92, 427, 46); r('#8aa595', 0, 90, 427, 3); r('#b8b6aa', 0, 138, 427, 102); for (let i = 0; i < 24; i++) { r('#a5a398', i * 20 - 10, 138, 1, 102); r('#a5a398', 0, 138 + i * 11, 427, 1); } for (const X of [30, 180, 330]) { r('#33424a', X - 2, 22, 58, 118); r(th.acc, X, 24, 54, 116); r(G.shade(th.acc, .2), X, 24, 54, 3); r('#33424a', X + 42, 84, 6, 12); r('#fff8df', X + 16, 36, 22, 12); r('#22282e', X + 24, 60, 5, 5); } r('#ffe9a0', 120, 8, 26, 5); r('#ffe9a0', 280, 8, 26, 5); };
  G.battle = (foe, boss) => new Promise(res => {
    const s = G.s, b = G.newBattle(s, foe, boss); G.lastBattle = b; if (foe.kang) { const m = s.flags.proof ? .75 : 1, d = s.flags.dirty ? 1.25 : 1; b.rage = b.max = Math.round(b.max * m * d); }
    G.music('battle');
    const look = foe.look || (foe.kang ? G.CAST.kang.look : G.RESIDENTS[foe.r].look), root = el('div', 'battle');
    root.innerHTML = `<canvas class="bg" width="427" height="240"></canvas><div class="mine"><img style="width:228px"></div><div class="foe"><img></div><div class="bubble"></div>
      <div class="plate" style="right:30px;top:22px"><div class="row" style="justify-content:space-between"><b>${esc(foe.n)}</b><span class="tag" style="background:#51636f;margin:0">${G.TYPES[foe.t]}</span></div><div class="bar hp"><i></i></div><div class="small rg"></div></div>
      <div class="plate" style="left:30px;top:22px;width:330px"><b>${esc(s.name)}</b><div class="bar"><i></i></div><div class="small row" style="justify-content:space-between"><span class="mt"></span><span>신뢰 <span class="hearts"></span></span></div></div>
      <div class="acts"><div class="lg"></div><div class="g"></div></div>`;
    G.ui.mount(root); bg(root.querySelector('canvas'));
    const q = k => root.querySelector(k), fi = q('.foe img'), mi = q('.mine img'), order = ['listen', 'empathy', 'rule', 'firm', 'solve', 'coffee']; mi.src = G.portraitURL(G.PLAYER_LOOKS[s.look]); let lock = false;
    const num = (v, x, y, c) => { const n = el('div', 'num', v); n.style.cssText = `left:${x}px;top:${y}px;color:${c}`; root.append(n); setTimeout(() => n.remove(), 800); };
    const draw = line => {
      const bars = root.querySelectorAll('.bar i'); bars[0].style.width = b.rage / b.max * 100 + '%'; bars[1].style.width = b.me / b.meMax * 100 + '%'; q('.rg').textContent = `분노 ${b.rage}/${b.max}`; q('.mt').textContent = `멘탈 ${b.me}/${b.meMax}`; q('.hearts').textContent = '♥'.repeat(b.trust) + '♡'.repeat(5 - b.trust);
      fi.src = G.portraitURL(look, b.over === 'win' ? 'happy' : b.intent === 'sigh' ? 'sad' : b.rage < b.max * .3 ? 'normal' : 'angry');
      const I = G.INTENTS[b.intent]; if (!b.over) q('.bubble').innerHTML = `<span class="tag">${I.n}</span>${s.stage < 2 || s.skills.talk >= 6 ? `<span class="small muted">${I.hint}</span>` : ''}<br>${G.pick(I.l)}`;
      if (line) q('.lg').innerHTML = line;
    };
    const act = async k => {
      if (lock || b.over || (k === 'coffee' && !s.items.coffee)) return; lock = true;
      const r = G.battleTurn(s, b, k), nm = k === 'coffee' ? '믹스커피를 타서 건넸다. 단맛에 표정이 풀린다.' : G.pick(G.ACTIONS[k].l);
      q('.lg').innerHTML = nm + (r.hit ? ' <b class="pos">딱 맞는 대응!</b>' : '');
      if (r.dmg) { q('.foe').classList.add('hit'); num('-' + r.dmg, 860, 200, r.hit ? '#ffd95c' : '#fff'); G.sfx(r.hit ? 'coin' : 'hit'); } if (r.heal) { num('+' + r.heal, 210, 230, '#9fe89f'); if (!r.dmg) G.sfx('heal'); }
      root.querySelector('.plate .bar i').style.width = b.rage / b.max * 100 + '%'; await G.ui.wait(620);
      if (r.hurt) { q('.mine').classList.add('hit'); num('-' + r.hurt, 230, 260, '#ff8d7e'); G.sfx('hurt'); await G.ui.wait(480); }
      root.querySelectorAll('.hit').forEach(e => e.classList.remove('hit')); draw(); buttons(); lock = false;
      if (b.over) {
        lock = true; q('.bubble').innerHTML = b.over === 'win' ? G.pick(['"...그래요, 소장님이 그렇게까지 말씀하시니."', '"제가 좀 흥분했네요. 미안합니다."', '"진작 이렇게 얘기해 주지 그랬어요."']) : '"말이 안 통하네! 구청에 신고할 거예요!"'; q('.lg').innerHTML = b.over === 'win' ? '<b class="pos">대화로 풀었다.</b>' : '<b class="neg">멘탈이 무너졌다. 화장실에서 5분만 쉬자...</b>'; G.sfx(b.over === 'win' ? 'win' : 'lose'); await G.ui.wait(500);
        q('.g').innerHTML = ''; const e = el('button', 'btn go', '계속 (Space)'); e.style.gridColumn = '1/7'; e.onclick = fin; q('.g').append(e);
      }
    };
    const fin = () => { pop(); root.remove(); G.music('day'); res(b.over === 'win' ? b.score : 0); };
    const buttons = () => { const g = q('.g'); g.innerHTML = ''; order.forEach((k, i) => { const A = k === 'coffee' ? { n: `커피 (${s.items.coffee})`, d: '멘탈 +20, 신뢰 +1' } : G.ACTIONS[k], e = el('button', 'btn', `<b>${i + 1}. ${A.n}</b><small>${A.d}</small>`); if (k === 'coffee' && !s.items.coffee) e.disabled = true; e.onclick = () => act(k); g.append(e); }); };
    const pop = G.ui.pushKey(e => { if (b.over) { if (G.ui.isOk(e) && q('.btn.go')) fin(); return; } if (/^[1-6]$/.test(e.key)) act(order[+e.key - 1]); });
    buttons(); draw(`${G.josa(esc(foe.n), '이', '가')} 앞을 막아섰다. 다음 행동을 보고 대응을 고르자.`); G.battleAct = act;
  });
})();
