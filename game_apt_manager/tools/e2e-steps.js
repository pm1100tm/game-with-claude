module.exports = async ({ js, shot, key, talk, wait, fail }) => {
  await shot('01-title');
  await js(`[...document.querySelectorAll('.menu .btn')].find(b=>b.textContent==='새로 시작').click()`); await wait(150); await key('1'); await wait(200); await shot('02-create');
  await key('Enter'); await wait(500); await shot('03-intro'); await talk(); await wait(300); await talk(); await wait(400); await shot('04-stage1');
  // 목록 클릭 → 자동 이동 → 처리
  await js(`document.querySelector('.tk').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await wait(6000); await shot('05-arrive'); await key(' '); await wait(300); await talk(); await wait(200); await shot('06-task'); await key('1'); await wait(300); await shot('07-sort-help'); await key(' '); await wait(200);
  await js(`const a=G.miniApi;while(!a.over()){dispatchEvent(new KeyboardEvent('keydown',{key:String(a.queue[a.i][1]+1)}));await new Promise(r=>setTimeout(r,10))}`); await wait(300); await shot('08-grade'); await wait(1000);
  if (await js(`return G.s.done`) !== 1) fail('첫 민원이 처리되지 않음');
  // 미니게임 전부
  for (const g of ['pipe', 'timing', 'memory', 'sweep', 'parking', 'whack', 'ledger']) {
    await js(`window.r=null;G.mini('${g}',{lv:3,sk:4}).then(v=>window.r=v)`); await wait(150); await key(' '); await wait(g === 'memory' ? 700 : 900); await shot('mini-' + g);
    if (g === 'pipe') await js(`const p=G.miniApi.puzzle,cv=document.querySelector('.mini canvas'),W=p.w,H=p.h;for(let i=0;i<p.cell.length;i++){if(!p.solved[i])continue;for(let k=0;k<4&&p.cell[i]!==p.solved[i]&&!G.miniApi.over();k++){const r=cv.getBoundingClientRect();cv.dispatchEvent(new MouseEvent('click',{clientX:r.left+(i%W*16+16)/cv.width*r.width,clientY:r.top+(Math.floor(i/W)*16+8)/cv.height*r.height}))}}`);
    else if (g === 'memory') { for (let k = 0; k < 3; k++) { await wait(4200); await js(`for(const i of G.miniApi.seq.slice()){G.miniApi.press(i);await new Promise(r=>setTimeout(r,20))}`); } }
    else if (g === 'parking') await js(`let c=G.miniApi.puz.cars,k=c=>c.map(a=>a.v?a.y:a.x).join(''),q=[[c,[]]],seen=new Set([k(c)]),ans;while(q.length){const [a,m]=q.shift();if(G.parkDone(a)){ans=m;break}for(const v of G.parkMoves(a)){const d=G.parkApply(a,v);if(!seen.has(k(d))){seen.add(k(d));q.push([d,[...m,v]])}}}for(const [i,d] of ans)G.miniApi.go(i,d)`);
    else if (g === 'ledger') await js(`for(let i=0;i<5;i++)G.miniApi.put(G.miniApi.answer)`);
    else if (g === 'whack') await js(`const a=G.miniApi;while(!a.over()){a.st.forEach((s,i)=>{if(s&&!s.good)a.press(i)});await new Promise(r=>setTimeout(r,30))}`);
    else if (g === 'timing') await js(`const a=G.miniApi;while(!a.over()){const z=document.querySelector('.tm .z'),c=document.querySelector('.tm .c');if(!z)break;const x=parseFloat(c.style.left.slice(5)),l=parseFloat(z.style.left),w=parseFloat(z.style.width);if(x>l+w*.3&&x<l+w*.7)a.key({key:' '});await new Promise(r=>requestAnimationFrame(r))}`);
    else if (g === 'sweep') await js(`const a=G.miniApi,cv=document.querySelector('.mini canvas');while(!a.over()){const b=a.bits[0],r=cv.getBoundingClientRect();if(b)cv.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+(b.x+2)/160*r.width,clientY:r.top+(b.y+1)/84*r.height}));await new Promise(r=>requestAnimationFrame(r))}`);
    await wait(1200); const r = await js(`return window.r`); console.log('미니게임', g, r); if (!(r > 0)) fail(g + ' 점수 ' + r);
    if (r === null) { await key('Escape'); await wait(1100); }
  }
  // 대화 배틀
  await js(`window.r=null;G.battle({n:'최경자',t:'hot',r:0}).then(v=>window.r=v)`); await wait(300); await shot('09-battle');
  await js(`while(!G.lastBattle.over){await G.battleAct(G.lastBattle.trust>=3?'solve':G.INTENTS[G.lastBattle.intent].counter)}`); await wait(700); await shot('10-battle-end'); await key(' '); await wait(200); if (!(await js(`return window.r`) > 0)) fail('배틀');
  // 업무 창
  await js(`G.s.sp=3;G.s.money=100;G.s.budget=300;const o=G.dbg.m.spots.office[0];G.dbg.player.x=o.x*16+8;G.dbg.player.y=o.y*16+8;G.dbg.office('hire')`); await wait(150);
  for (const [i, n] of ['tasks', 'skill', 'goal', 'hire', 'invest', 'shop', 'cert'].entries()) { await key(String(i + 1)); await wait(80); await shot('11-office-' + n); } await key('Escape'); await wait(200);
  await js(`G.dbg.noon()`); await wait(300); await shot('12-event'); await key('1'); await wait(200); await key(' '); await wait(200);
  // 시험 합격
  await js(`G.s.study=999;G.dbg.office('cert')`); await wait(150); await js(`[...document.querySelectorAll('.office .btn')].find(b=>b.textContent==='시험 보기').click()`); await wait(200); await shot('13-exam');
  await js(`for(let i=0;i<3;i++){const t=document.querySelector('.win p').textContent,q=G.QUIZ.fire.find(q=>q[0]===t);[...document.querySelectorAll('.win .btn')].find(b=>b.textContent.includes(q[1][q[2]])).click();await new Promise(r=>setTimeout(r,60));document.querySelector('.win .btn').click();await new Promise(r=>setTimeout(r,60))}document.querySelector('.win .btn').click()`); await wait(200);
  if (!await js(`return G.s.certs.fire`)) fail('시험 합격 처리');
  // 하루 마감 → 다음 날
  await js(`G.s.log.event=true;G.s.minute=1195`); await wait(2600); await shot('14-log'); await key(' '); await wait(200); await key(' '); await wait(200); await shot('15-evening'); await key('2'); await wait(1300); await talk(); await wait(400); if (await js(`return G.s.day`) !== 2) fail('다음 날로 넘어가지 않음');
  // 주간 정산
  await js(`G.s.day=5;G.s.log.event=true;G.s.minute=1199`); await wait(1500); await key(' '); await wait(150); await key(' '); await wait(150); await key('2'); await wait(900); if (!(await js(`return (document.querySelector('.win header')||{}).textContent==='주간 정산'&&!document.querySelector('#fade').classList.contains('on')`))) fail('주간 정산 창이 보이지 않음'); await shot('16-week'); await key(' '); await wait(150); await key(' '); await wait(900); await talk(); if (await js(`return G.s.day`) !== 6) fail('주간 정산');
  // 핵심 사건과 이직을 6단지까지
  for (let st = 0; st < 6; st++) {
    await js(`const s=G.s,g=G.stage(s).goal;s.done=g.done;s.sat=95;s.lv=Math.max(s.lv,g.lv);if(g.cert)s.certs[g.cert]=1;s.skills={tech:6,talk:8,admin:6,body:6};s.hp=G.maxHp(s);G.dbg.hud();window.om=window.om||G.mini;G.mini=async()=>.9;window.ob=window.ob||G.battle;G.battle=async()=>.9;s.log.event=true;const p=G.dbg.m.spots[G.BOSSES[s.stage].spot][0];G.dbg.player.x=p.x*16+8;G.dbg.player.y=p.y*16+8;`); await wait(300); if (await js(`return !!document.querySelector('.office')`)) fail('업무 창이 남아 있음'); if (st === 0 || st === 5) await shot('17-boss-' + (st + 1));
    await js(`G.dbg.doBoss()`); await wait(200); await key('1'); for (let i = 0; i < 12; i++) { await wait(130); await talk(); } await wait(300);
    if (st < 5) {
      await shot('18-offer-' + (st + 1)); await key('2'); await wait(900); if (st === 2) await shot('19-move'); await key(' '); await wait(1900); await talk(); await wait(200); await talk(); await wait(200);
      if (await js(`return G.s&&G.s.stage`) !== st + 1) fail(`${st + 2}단지로 이동하지 못함`);
      await js(`const s=G.s;s.totalDay=${[0, 6, 11, 16, 6, 11][st + 1]};s.weather='${['clear', 'rain', 'clear', 'snow', 'clear', 'clear'][st + 1]}';G.dbg.enter();s.minute=${[600, 700, 640, 900, 1170, 1100][st + 1]};s.log.event=true;for(const t of ['light','trash','pfight','bill'])G.spawnTask(s,G.dbg.m.spots,t);if(s.stage>1){s.budget=9999;for(const k of ['guard','clean','tech'])G.hire(s,k);G.dbg.enter();s.budget=500;G.delegate(s,s.tasks[0].id)}`); await wait(900); await shot('20-stage' + (st + 2));
    } else { await shot('21-ending'); if (!await js(`return !!document.querySelector('.letter')`)) fail('엔딩'); await key(' '); await wait(400); await shot('22-title-continue'); }
  }
  // 이어하기
  await js(`document.querySelector('.menu .btn').click()`); await wait(150); await key('1'); await wait(500); if (await js(`return G.dbg.mode`) !== 'play') fail('이어하기');
  await key('Escape'); await wait(200); await shot('23-pause');
};
