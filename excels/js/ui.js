// 공용 화면 부품: 아이콘, 메뉴, 대화상자, 알림
(function (XL) {
  'use strict';
  const I = {
    undo: '<path d="M7 5 3.5 8.5 7 12M4 8.5h7a4 4 0 0 1 0 8H8"/>', redo: '<path d="m13 5 3.5 3.5L13 12m3-3.5H9a4 4 0 0 0 0 8h3"/>',
    paint: '<path d="M4 4h10v4H4zM14 6h2.5v4H10v2M9 12h2v5H9z"/>', bold: '<path d="M6 4h4.500a3 3 0 0 1 0 6H6zM6 10h5.500a3 3 0 0 1 0 6H6z" stroke-width="2"/>', italic: '<path d="M8.500 4H14M6 16h5.500M11.500 4l-3 12"/>', underline: '<path d="M6 4v5.500a4 4 0 0 0 8 0V4M5 17h10"/>', strike: '<path d="M4 10h12M13.500 6.500C13 5 11.800 4 10 4 8 4 6.500 5 6.500 6.800M6.300 13.500C6.800 15 8 16 10 16c2 0 3.600-1 3.600-2.900"/>',
    borders: '<path d="M4 4h12v12H4zM10 4v12M4 10h12"/>', left: '<path d="M4 5h12M4 8.500h7M4 12h12M4 15.500h7"/>', center: '<path d="M4 5h12M6.500 8.500h7M4 12h12M6.500 15.500h7"/>', right: '<path d="M4 5h12M9 8.500h7M4 12h12M9 15.500h7"/>',
    top: '<path d="M4 4h12M10 16V7.500M7 10.500l3-3 3 3"/>', middle: '<path d="M4 10h12M10 2.500V7M8 5.200 10 7l2-1.800M10 17.500V13M8 14.800 10 13l2 1.800"/>', bottom: '<path d="M4 16h12M10 4v8.500M7 9.500l3 3 3-3"/>', wrap: '<path d="M4 5h12M4 10h9.500a2.500 2.500 0 0 1 0 5H10m2-2-2 2 2 2M4 15h3"/>', merge: '<path d="M3.500 5h13v10h-13zM6 10h3M14 10h-3M8 8.500 9.500 10 8 11.500M12 8.500 10.500 10l1.500 1.500"/>',
    sum: '<path d="M14.500 6V4h-9l5 6-5 6h9v-2"/>', asc: '<path d="M6 4v12M3.500 13.500 6 16l2.500-2.500M11 5h3M11 9h4.500M11 13h6"/>', desc: '<path d="M6 4v12M3.500 13.500 6 16l2.500-2.500M11 5h6M11 9h4.500M11 13h3"/>', filter: '<path d="M4 4.500h12L11.500 10v5.500L8.500 14v-4z"/>', find: '<circle cx="9" cy="9" r="4.500"/><path d="m12.500 12.500 4 4"/>', chart: '<path d="M4 4v12h12M7.500 13v-3M10.500 13V6.500M13.500 13V8.500"/>', freeze: '<path d="M4 4h12v12H4zM4 8h12M8 4v12"/><path d="M4 4h12v4H8v8H4z" fill="currentColor" opacity=".25" stroke="none"/>', rows: '<path d="M4 4h12v4H4zM4 12h12v4H4zM10 8v4"/>',
    plus: '<path d="M10 4.500v11M4.500 10h11"/>', x: '<path d="m5.500 5.500 9 9M14.500 5.500l-9 9"/>', trash: '<path d="M4.500 6h11M8 6V4h4v2M6 6l.7 10h6.600L14 6"/>', edit: '<path d="M4 16l.8-3.200L13 4.600 15.400 7l-8.200 8.200z"/>', dec0: '', dec1: '',
  };
  const icon = XL.icon = n => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[n]; return s; }; // 고정된 아이콘 자료만 사용
  const h = XL.h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const k in props) { const v = props[k]; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null) e.append(c); return e; };

  let pop = null;
  XL.closePop = () => { if (!pop) return; const p = pop; pop = null; p.el.remove(); if (p.anchor) p.anchor.setAttribute('aria-expanded', 'false'); if (p.done) p.done(); };
  XL.popOpen = () => !!pop;
  // at: 요소(아래에 표시) 또는 {x, y}
  XL.popup = (at, el, done) => {
    const again = pop && at instanceof Element && pop.anchor === at; XL.closePop(); if (again) return;
    el.classList.add('pop'); document.body.append(el); const r = at instanceof Element ? at.getBoundingClientRect() : { left: at.x, bottom: at.y, top: at.y };
    const w = el.offsetWidth, H = el.offsetHeight; el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; el.style.top = Math.max(8, r.bottom + 4 + H > innerHeight ? Math.max(8, Math.min(r.top - H - 4, innerHeight - H - 8)) : r.bottom + 4) + 'px';
    pop = { el, anchor: at instanceof Element ? at : null, done }; if (pop.anchor) at.setAttribute('aria-expanded', 'true');
  };
  document.addEventListener('pointerdown', e => { if (pop && !pop.el.contains(e.target) && !(pop.anchor && pop.anchor.contains(e.target))) XL.closePop(); }, true);
  addEventListener('blur', () => { if (document.activeElement && document.activeElement.tagName !== 'IFRAME') return; XL.closePop(); });
  // items: [이름, 동작, 단축키?, 비활성?] 또는 null(구분선)
  XL.menu = (at, items, done) => {
    const el = h('div', { role: 'menu' }, items.map(it => it ? h('button', { class: 'mi', role: 'menuitem', disabled: !!it[3], onclick: () => { XL.closePop(); it[1](); } }, it[0], it[2] ? h('span', {}, it[2]) : null) : h('hr')));
    el.addEventListener('keydown', e => { const b = [...el.querySelectorAll('button:not(:disabled)')], i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown') b[(i + 1) % b.length].focus(); else if (e.key === 'ArrowUp') b[(i - 1 + b.length) % b.length].focus(); else if (e.key === 'Escape') XL.closePop(); else return; e.preventDefault(); e.stopPropagation(); });
    XL.popup(at, el, done); if (pop) el.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  };
  const PAL = ['#000000', '#434b5c', '#6b7689', '#98a2b3', '#c2cad6', '#dde3ec', '#eef2f8', '#f7f9fc', '#ffffff', '#1c2a44', '#b3261e', '#d9480f', '#e8a200', '#2f8f46', '#0e8a86', '#2b6cdf', '#2b4acb', '#6741d9', '#c2255c', '#8a5a2b', '#ffd9d6', '#ffe3d1', '#fff1c2', '#d8f0dc', '#d2f0ee', '#d9e7ff', '#dbe3f8', '#e7deff', '#fcdce8', '#efe2d3', '#f29c96', '#f8b48a', '#f9d667', '#97d3a4', '#86d0cc', '#97bdf6', '#a3b5ef', '#bfa8f5', '#f0a1bd', '#cfae8a'];
  XL.colorMenu = (at, noneLabel, pick, done) => { const own = h('input', { type: 'color', 'aria-label': '다른 색', style: 'width:100%;height:28px;padding:0;border:0;background:none' }); own.addEventListener('change', () => { XL.closePop(); pick(own.value); }); XL.popup(at, h('div', {}, h('button', { class: 'mi', onclick: () => { XL.closePop(); pick(null); } }, noneLabel), h('div', { class: 'colors' }, PAL.map(c => h('button', { style: `background:${c}`, title: c, 'aria-label': c, onclick: () => { XL.closePop(); pick(c); } }))), h('div', { class: 'note' }, '다른 색 고르기', own)), done); };

  // 대화상자. 값이 있으면 입력칸을 보여 준다. 취소하면 null.
  XL.ask = ({ title, msg, value, ok = '확인', cancel = '취소', danger, alt }) => new Promise(res => {
    let out = null; const inp = value !== undefined ? h('input', { 'aria-label': title }) : null; if (inp) inp.value = value;
    const done = v => { out = v; d.close(); };
    const d = h('dialog', {}, h('form', { method: 'dialog', onsubmit: e => { e.preventDefault(); done(inp ? inp.value : true); } }, h('h2', {}, title), msg ? h('p', {}, msg) : null, inp, h('div', { class: 'row' }, cancel ? h('button', { type: 'button', class: 'btn', onclick: () => done(null) }, cancel) : null, alt ? h('button', { type: 'button', class: 'btn', onclick: () => done('alt') }, alt) : null, h('button', { class: 'btn ' + (danger ? 'danger' : 'main') }, ok))));
    d.addEventListener('keydown', e => e.stopPropagation()); d.addEventListener('close', () => { d.remove(); res(out); if (XL.refocus) XL.refocus(); });
    document.body.append(d); d.showModal(); if (inp) { inp.focus(); inp.select(); } else d.querySelector('.row button:last-child').focus();
  });
  let tt; XL.toast = (m, ms = 3200) => { const t = document.getElementById('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, ms); };
})(globalThis.XL = globalThis.XL || {});
