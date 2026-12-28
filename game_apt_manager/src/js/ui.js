// 화면 도구: 창, 대사, 선택지, 키 입력
var G = globalThis.G = globalThis.G || {};
(function () {
  const $ = q => document.querySelector(q);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const keys = [];
  const ui = G.ui = { $, el, esc, keys };
  ui.busy = () => keys.length > 0;
  // 가장 위에 있는 창만 키 입력을 받는다
  ui.pushKey = fn => { const h = { fn }; keys.push(h); return () => { const i = keys.indexOf(h); if (i >= 0) keys.splice(i, 1); }; };
  addEventListener('keydown', e => {
    G.audio.init();
    if (e.key === 'F11') { e.preventDefault(); ui.full(); return; }
    if (e.target.tagName === 'INPUT' && e.key !== 'Enter' && e.key !== 'Escape') return;
    if (e.isComposing) return;
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) || (e.key === 'Enter' && keys.length)) e.preventDefault();
    const h = keys[keys.length - 1];
    if (h) h.fn(e); else if (G.onKey) G.onKey(e);
  });
  addEventListener('pointerdown', () => G.audio.init());
  ui.full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  const fit = () => { const s = Math.min(innerWidth / 1280, innerHeight / 720); ui.scale = s; $('#stage').style.transform = `scale(${s}) translate(-50%,-50%)`; };
  addEventListener('resize', fit); fit();
  ui.isOk = e => (e.key === ' ' || e.key === 'Enter') && !e.repeat;

  ui.mount = node => { $('#layer').append(node); return node; };
  // 선택 가능한 버튼 목록에 키보드 이동을 붙인다
  ui.nav = (root, { onEsc, cols = 1, keys: extra } = {}) => {
    let i = -1; const bs = () => [...root.querySelectorAll('.btn:not(:disabled)')];
    const mark = n => { const b = bs(); if (!b.length) return; i = (n + b.length) % b.length; b.forEach((x, k) => x.classList.toggle('sel', k === i)); b[i].scrollIntoView({ block: 'nearest' }); G.sfx('move'); };
    return ui.pushKey(e => {
      if (extra && extra(e)) return;
      if (e.key === 'Escape' && onEsc) return onEsc();
      if (e.key === 'ArrowDown') return mark(i + cols); if (e.key === 'ArrowUp') return mark(i < 0 ? 0 : i - cols);
      if (e.key === 'ArrowRight') return mark(i + 1); if (e.key === 'ArrowLeft') return mark(i < 0 ? 0 : i - 1);
      if (/^[1-9]$/.test(e.key) && root.dataset.num) { const b = [...root.querySelectorAll('.btn')][+e.key - 1]; if (b && !b.disabled) b.click(); return; }
      if (ui.isOk(e)) { const b = bs(); if (b[i]) b[i].click(); else if (b.length === 1) b[0].click(); else mark(0); }
    });
  };
  ui.win = (title, cls = '') => { const dim = el('div', 'dim'), w = el('div', 'win ' + cls, `<header><b>${title}</b><span class="small x"></span></header><div class="body"></div>`); dim.append(w); ui.mount(dim); return { dim, w, body: w.querySelector('.body'), x: w.querySelector('.x') }; };

  ui.toast = (t, k = '') => { const d = el('div', 'toast ' + k, t), box = $('#toasts'); box.append(d); while (box.children.length > 4) box.firstChild.remove(); setTimeout(() => d.remove(), 3000 + t.length * 30); };
  ui.fade = async fn => { $('#fade').classList.add('on'); await ui.wait(380); await fn(); $('#fade').classList.remove('on'); };
  ui.wait = ms => new Promise(r => setTimeout(r, ms));

  // lines: [[who, text, mood]]
  const cast = who => who === 'me' ? { n: G.s ? G.s.name : '나', look: G.PLAYER_LOOKS[G.s ? G.s.look : 0] } : typeof who === 'string' ? G.CAST[who] : who;
  ui.say = lines => new Promise(res => {
    const d = el('div', 'say', '<div class="pic"><img alt=""></div><b></b><span class="tx"></span><span class="nx">Space ▶</span>'); ui.mount(d);
    let i = -1, tm = null, full = '';
    const tx = d.querySelector('.tx');
    const step = () => {
      if (tm) { clearInterval(tm); tm = null; tx.textContent = full; return; }
      if (++i >= lines.length) { pop(); d.remove(); return res(); }
      const [who, t, mood] = lines[i], c = cast(who); full = t; tx.textContent = '';
      d.querySelector('img').src = G.portraitURL(c.look, mood); d.querySelector('b').textContent = c.n;
      let n = 0; tm = setInterval(() => { n += 2; tx.textContent = full.slice(0, n); if (n % 6 === 0) G.sfx('text'); if (n >= full.length) { clearInterval(tm); tm = null; } }, 34);
    };
    const pop = ui.pushKey(e => { if (ui.isOk(e)) step(); });
    d.onclick = step; step();
  });

  // opts: [{l, d, off}] → 고른 번호, 취소하면 -1
  ui.choose = (title, text, opts, { look, cancel, width = 620, cls = '' } = {}) => new Promise(res => {
    const { dim, w, body } = ui.win(title, cls); w.style.width = width + 'px'; body.dataset.num = 1;
    if (text) body.append(el('div', 'row', (look ? `<img src="${G.portraitURL(look)}" style="width:114px;background:#a9c9be;border:3px solid var(--ink);border-radius:5px">` : '') + `<div style="flex:1">${text}</div>`));
    const c = el('div', 'col'); c.style.marginTop = '14px'; body.append(c);
    const done = i => { pop(); dim.remove(); G.sfx('click'); res(i); };
    opts.forEach((o, i) => { const b = el('button', 'btn' + (o.go ? ' go' : ''), (opts.length > 1 ? `<b>${i + 1}.</b> ` : '') + o.l + (o.d ? `<small>${o.d}</small>` : '')); b.disabled = !!o.off; b.onclick = () => done(i); c.append(b); });
    const pop = ui.nav(body, { onEsc: cancel ? () => done(-1) : null });
  });
  ui.note = (title, html, btn = '확인', opt) => ui.choose(title, html, [{ l: btn, go: 1 }], opt);

  G.SKN = { sat: '만족도', fac: '시설', money: '내 돈', budget: '단지 예산', hp: '체력', xp: '경험치' };
  ui.fx = fx => Object.entries(fx || {}).filter(([, v]) => v).map(([k, v]) => { if (k === 'budget') v = G.cost(G.s, v); if (k === 'xp') v = Math.round(v * (1 + G.s.stage * .3)); return `<span class="${v > 0 ? 'pos' : 'neg'}">${G.SKN[k]} ${v > 0 ? '+' : ''}${v}${k === 'money' || k === 'budget' ? '만원' : ''}</span>`; }).join(' · ') || '변화 없음';
  // 받침에 맞는 조사
  G.josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  ui.won = v => (v < 0 ? '-' : '') + (Math.abs(v) >= 10000 ? Math.floor(Math.abs(v) / 10000) + '억 ' + (Math.abs(Math.round(v)) % 10000 || '') : Math.abs(Math.round(v)).toLocaleString()) + '만원';
})();
