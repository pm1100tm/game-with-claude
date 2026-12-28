// 코드로 그리는 도트 그래픽
var G = globalThis.G = globalThis.G || {};
(function () {
  const T = 16;
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };
  const rc = (x, c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const m = v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))); return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => m(v).toString(16).padStart(2, '0')).join(''); };
  const rnd = s => () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  G.shade = shade; G.cv = cv;
  const outline = (c, col = '#26222e') => {
    const w = c.width, h = c.height, [o, x] = cv(w + 2, h + 2);
    for (const [a, b] of [[0, 1], [2, 1], [1, 0], [1, 2]]) x.drawImage(c, a, b);
    x.globalCompositeOperation = 'source-in'; rc(x, col, 0, 0, w + 2, h + 2);
    x.globalCompositeOperation = 'source-over'; x.drawImage(c, 1, 1);
    return o;
  };

  G.PLAYER_LOOKS = [
    { hair: 'cap', hc: '#24405e', top: '#5d7fa0', vest: '#f2862b', skin: '#efc39b' },
    { hair: 'bun', hc: '#3b2b2c', top: '#5d7fa0', vest: '#f2862b', skin: '#f4cfac' },
    { hair: 'short', hc: '#8d8a8a', top: '#5d7fa0', vest: '#f2862b', skin: '#dba67e', glasses: 1 }
  ];

  // ---- 사람 16x21, dir 0 아래 1 왼쪽 2 오른쪽 3 위 ----
  const charCache = new Map();
  G.charSprite = (L, dir, f) => {
    const key = JSON.stringify(L) + dir + f; if (charCache.has(key)) return charCache.get(key);
    const [c, x] = cv(16, 21), sk = L.skin, hc = L.hc, tp = L.top, pants = L.pants || '#39405a', side = dir === 1 || dir === 2;
    // 다리
    const a = f === 1 ? 1 : 0, b = f === 2 ? 1 : 0;
    if (side) { rc(x, pants, 6 - a, 16, 3, 4 - b); rc(x, shade(pants, -.2), 8 + a, 16, 3, 4 - a); rc(x, '#2b2630', 5 - a, 19 - b, 4, 2); rc(x, '#2b2630', 8 + a, 19 - a, 3, 2); }
    else { rc(x, pants, 5, 16, 3, 4 - a); rc(x, pants, 9, 16, 3, 4 - b); rc(x, '#2b2630', 5, 19 - a, 3, 2); rc(x, '#2b2630', 9, 19 - b, 3, 2); }
    // 몸
    rc(x, tp, 4, 10, 9, 7); rc(x, shade(tp, -.18), 4, 15, 9, 2);
    if (side) { rc(x, shade(tp, -.12), 7, 11 , 3, 4); rc(x, sk, 7 + (f ? (f === 1 ? -1 : 1) : 0), 15, 3, 2); }
    else { rc(x, shade(tp, -.12), 3, 11, 2, 4 + a); rc(x, shade(tp, -.12), 12, 11, 2, 4 + b); rc(x, sk, 3, 15 + a, 2, 1); rc(x, sk, 12, 15 + b, 2, 1); }
    if (L.vest) { rc(x, L.vest, 5, 10, side ? 7 : 7, 6); rc(x, '#fff3b0', 5, 13, 7, 1); if (dir === 0) rc(x, tp, 8, 10, 1, 6); }
    if (L.tie && dir === 0) { rc(x, '#f3f1ea', 7, 10, 3, 3); rc(x, L.tie, 8, 10, 1, 5); }
    // 머리
    rc(x, sk, 3, 2, 11, 8); rc(x, sk, 4, 1, 9, 10);
    if (dir === 0) { rc(x, '#2a2430', 5, 6, 2, 2); rc(x, '#2a2430', 10, 6, 2, 2); rc(x, shade(sk, -.18), 8, 8, 1, 1); rc(x, '#e58f86', 4, 8, 1, 1); rc(x, '#e58f86', 12, 8, 1, 1); if (L.glasses) { x.strokeStyle = '#3a3540'; x.strokeRect(4.5, 5.5, 3, 3); x.strokeRect(9.5, 5.5, 3, 3); } }
    if (dir === 1) { rc(x, '#2a2430', 4, 6, 2, 2); if (L.glasses) { x.strokeStyle = '#3a3540'; x.strokeRect(3.5, 5.5, 3, 3); } }
    if (dir === 2) { rc(x, '#2a2430', 11, 6, 2, 2); if (L.glasses) { x.strokeStyle = '#3a3540'; x.strokeRect(10.5, 5.5, 3, 3); } }
    const back = dir === 3, s = L.hair, hi = shade(hc, .16);
    if (s === 'bald') { rc(x, hc, 3, 5, 1, 3); rc(x, hc, 13, 5, 1, 3); if (back) rc(x, hc, 3, 6, 11, 2); rc(x, shade(sk, .3), 6, 1, 3, 1); }
    else if (s === 'cap') { rc(x, hc, 3, 0, 11, 4); rc(x, hi, 4, 0, 8, 1); if (dir === 0) rc(x, shade(hc, -.3), 3, 4, 11, 1); if (dir === 1) rc(x, shade(hc, -.3), 1, 4, 7, 1); if (dir === 2) rc(x, shade(hc, -.3), 9, 4, 7, 1); if (back) { rc(x, hc, 3, 0, 11, 6); rc(x, '#3b3232', 4, 6, 9, 2); } if (dir === 0) rc(x, '#ffd45e', 8, 1, 1, 2); }
    else {
      rc(x, hc, 3, 0, 11, 4); rc(x, hc, 2, 2, 2, 4); rc(x, hc, 13, 2, 2, 4); rc(x, hi, 5, 0, 5, 1);
      if (back) rc(x, hc, 3, 0, 11, 8);
      if (dir === 1) rc(x, hc, 9, 2, 5, 6); if (dir === 2) rc(x, hc, 3, 2, 5, 6);
      if (s === 'perm') { [[2, 0], [5, -1], [9, -1], [12, 0], [1, 3], [14, 3], [2, 5], [13, 5]].forEach(([p, q]) => rc(x, hc, p, q, 3, 3)); rc(x, hi, 3, 1, 1, 1); rc(x, hi, 7, 0, 1, 1); rc(x, hi, 11, 1, 1, 1); }
      if (s === 'long') { rc(x, hc, 2, 3, 2, 9); rc(x, hc, 13, 3, 2, 9); if (back) rc(x, hc, 3, 3, 11, 9); if (side) rc(x, hc, dir === 1 ? 9 : 2, 3, 5, 9); }
      if (s === 'bun') { rc(x, hc, 6, -1, 5, 2); rc(x, hi, 7, 0, 2, 1); }
      if (s === 'slick') rc(x, shade(hc, .35), 6, 1, 5, 1);
    }
    const o = outline(c); charCache.set(key, o); return o;
  };

  // ---- 초상화 36x36 ----
  G.portrait = (L, mood = 'normal') => {
    const key = 'p' + JSON.stringify(L) + mood; if (charCache.has(key)) return charCache.get(key);
    const [c, x] = cv(36, 36), sk = L.skin, hc = L.hc, sd = shade(sk, -.14), hi = shade(hc, .18);
    if (L.hair === 'long') rc(x, shade(hc, -.15), 7, 9, 22, 21);
    rc(x, L.top, 5, 29, 26, 7); rc(x, L.top, 8, 27, 20, 3); rc(x, shade(L.top, -.18), 5, 34, 26, 2);
    if (L.vest) { rc(x, L.vest, 8, 28, 20, 8); rc(x, '#fff3b0', 8, 32, 20, 2); rc(x, L.top, 16, 28, 4, 8); }
    rc(x, sd, 14, 25, 8, 4);
    if (L.tie) { rc(x, '#f3f1ea', 13, 28, 10, 5); rc(x, L.tie, 17, 28, 2, 8); }
    rc(x, sk, 9, 7, 18, 18); rc(x, sk, 10, 6, 16, 21); rc(x, sk, 7, 14, 3, 5); rc(x, sk, 26, 14, 3, 5); rc(x, sd, 11, 25, 14, 2);
    const eye = '#2a2430', blush = mood === 'angry' ? '#e0574a' : '#eb9b8c';
    rc(x, blush, 10, 19, 3, 2); rc(x, blush, 23, 19, 3, 2);
    if (mood === 'happy') { rc(x, eye, 12, 15, 4, 1); rc(x, eye, 11, 16, 1, 1); rc(x, eye, 16, 16, 1, 1); rc(x, eye, 20, 15, 4, 1); rc(x, eye, 19, 16, 1, 1); rc(x, eye, 24, 16, 1, 1); rc(x, '#a03c3c', 15, 21, 6, 2); rc(x, '#a03c3c', 16, 23, 4, 1); }
    else { rc(x, eye, 13, 14, 2, 4); rc(x, eye, 21, 14, 2, 4); rc(x, '#fff', 13, 14, 1, 1); rc(x, '#fff', 21, 14, 1, 1); }
    const bw = L.hair === 'bald' ? '#5a5350' : shade(hc, -.2);
    if (mood === 'angry') { rc(x, bw, 11, 11, 3, 1); rc(x, bw, 13, 12, 3, 1); rc(x, bw, 22, 11, 3, 1); rc(x, bw, 20, 12, 3, 1); rc(x, '#7c2525', 14, 21, 8, 3); rc(x, '#fff', 15, 21, 6, 1); }
    else if (mood === 'sad') { rc(x, bw, 13, 11, 3, 1); rc(x, bw, 11, 12, 3, 1); rc(x, bw, 20, 11, 3, 1); rc(x, bw, 22, 12, 3, 1); rc(x, '#8a3f3f', 16, 22, 4, 1); rc(x, '#8a3f3f', 15, 23, 1, 1); rc(x, '#8a3f3f', 20, 23, 1, 1); rc(x, '#8fd0ee', 12, 18, 1, 3); }
    else if (mood !== 'happy') { rc(x, bw, 12, 12, 4, 1); rc(x, bw, 20, 12, 4, 1); rc(x, '#8a3f3f', 16, 22, 4, 1); }
    rc(x, sd, 17, 18, 2, 2);
    if (L.glasses) { x.strokeStyle = '#3a3540'; x.strokeRect(11.5, 12.5, 6, 6); x.strokeRect(18.5, 12.5, 6, 6); rc(x, 'rgba(255,255,255,.35)', 12, 13, 2, 2); rc(x, 'rgba(255,255,255,.35)', 19, 13, 2, 2); }
    const s = L.hair;
    if (s === 'cap') { rc(x, hc, 8, 3, 20, 7); rc(x, hc, 10, 1, 16, 3); rc(x, hi, 11, 2, 9, 1); rc(x, shade(hc, -.3), 6, 9, 24, 2); rc(x, '#ffd45e', 16, 4, 4, 4); }
    else if (s === 'bald') { rc(x, hc, 7, 11, 2, 6); rc(x, hc, 27, 11, 2, 6); rc(x, shade(sk, .4), 13, 7, 6, 1); }
    else {
      rc(x, hc, 9, 4, 18, 5); rc(x, hc, 11, 2, 14, 3); rc(x, hc, 7, 6, 3, 9); rc(x, hc, 26, 6, 3, 9); rc(x, hi, 13, 3, 7, 1);
      if (s === 'short') { rc(x, hc, 10, 8, 4, 2); rc(x, hc, 18, 8, 5, 2); }
      if (s === 'perm') { [[6, 4], [9, 1], [14, 0], [19, 0], [24, 2], [27, 5], [4, 9], [28, 9], [5, 14], [27, 14], [6, 18], [26, 18]].forEach(([a, b]) => { rc(x, hc, a, b, 5, 5); rc(x, hi, a + 1, b + 1, 2, 1); }); }
      if (s === 'long') { rc(x, hc, 6, 8, 4, 21); rc(x, hc, 26, 8, 4, 21); rc(x, hc, 10, 8, 9, 2); }
      if (s === 'bun') { rc(x, hc, 13, -1, 10, 4); rc(x, hi, 15, 0, 4, 1); }
      if (s === 'slick') { rc(x, shade(hc, .35), 12, 5, 12, 1); rc(x, shade(hc, .35), 13, 7, 9, 1); }
    }
    const o = outline(c); charCache.set(key, o); return o;
  };
  G.portraitURL = (L, m) => G.portrait(L, m).toDataURL();

  // ---- 아이콘 10x10 ----
  const ICON = {
    tech: ['..##..##..', '.###..###.', '.###..###.', '.########.', '..######..', '...####...', '...####...', '...####...', '...####...', '....##....'],
    talk: ['.########.', '##########', '##.##.##.#', '##########', '##########', '.########.', '...###....', '..##......', '.##.......', '..........'],
    admin: ['.#######..', '.#.....##.', '.#.###..#.', '.#......#.', '.#.####.#.', '.#......#.', '.#.####.#.', '.#......#.', '.########.', '..........'],
    body: ['........##', '.......##.', '......##..', '.....##...', '..####....', '.#####....', '######....', '#####.....', '####......', '.#........']
  };
  G.ICON_COL = { tech: '#2f7fb8', talk: '#d2574a', admin: '#7a6ab0', body: '#3f9462' };
  G.icon = (x, k, px, py, col) => { x.fillStyle = col; ICON[k].forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') x.fillRect(px + i, py + j, 1, 1); })); };
  const iu = {}; G.iconURL = (k, col) => { const id = k + col; if (!iu[id]) { const [c, x] = cv(10, 10); G.icon(x, k, 0, 0, col); iu[id] = c.toDataURL(); } return iu[id]; };

  // ---- 건물 ----
  G.THEMES = [
    { wall: '#b1604a', line: '#96493a', trim: '#e6d3b3', roof: '#6d4a45', acc: '#e6d3b3', brick: 1, fl: 15, uw: 22 },
    { wall: '#ded3b5', line: '#c8bb98', trim: '#f5efda', roof: '#8c8874', acc: '#6f9b7c', fl: 13, uw: 20 },
    { wall: '#dfe1de', line: '#c6cbca', trim: '#fafaf5', roof: '#6c7f8e', acc: '#4c86b5', fl: 12, uw: 18 },
    { wall: '#ebe4d2', line: '#d3cab4', trim: '#fffdf2', roof: '#667a5c', acc: '#5d9c62', fl: 11, uw: 18 },
    { wall: '#a9b7c2', line: '#8e9eab', trim: '#dde7ec', roof: '#3f566b', acc: '#2f6f90', fl: 10, uw: 16 },
    { wall: '#5f7088', line: '#4d5d75', trim: '#d9bd72', roof: '#34415a', acc: '#d9bd72', fl: 9, uw: 16 }
  ];
  const text = (x, s, px, py, col) => { x.font = '12px Galmuri'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = col; x.fillText(s, Math.round(px - x.measureText(s).width / 2), Math.round(py + 6)); };
  G.pixText = text;
  // 창문 불빛은 lit 캔버스에 따로 그린다
  G.drawApt = (x, lit, X, Y, w, h, th, label, seed) => {
    const r = rnd(seed + 7);
    rc(x, '#26222e', X - 1, Y - 5, w + 2, h + 6);
    rc(x, th.wall, X, Y, w, h);
    if (th.brick) for (let j = 0; j < h; j += 4) { rc(x, th.line, X, Y + j, w, 1); for (let i = (j / 4 % 2) * 4; i < w; i += 8) rc(x, th.line, X + i, Y + j, 1, 4); }
    rc(x, th.roof, X, Y - 4, w, 7); rc(x, shade(th.roof, .25), X, Y - 4, w, 1); rc(x, shade(th.roof, -.3), X, Y + 3, w, 1);
    rc(x, shade(th.wall, .18), X, Y + 4, 2, h - 4); rc(x, shade(th.wall, -.16), X + w - 3, Y + 4, 3, h - 4);
    const g = 17, top = Y + 18, floors = Math.floor((h - g - 18) / th.fl), un = Math.floor((w - 8) / th.uw), ox = X + Math.floor((w - un * th.uw) / 2);
    // 동 번호
    if (label) { const lw = label.length > 3 ? 36 : 28; rc(x, th.acc, X + w / 2 - lw / 2, Y + 4, lw, 13); text(x, label, X + w / 2, Y + 11, th.acc === '#e6d3b3' || th.acc === '#d9bd72' ? '#3a2d2d' : '#fff'); }
    for (let f = 0; f < floors; f++) for (let u = 0; u < un; u++) {
      const wx = ox + u * th.uw + 2, wy = top + f * th.fl, ww = th.uw - 5, wh = th.fl - 5, v = r();
      rc(x, th.trim, wx - 1, wy - 1, ww + 2, wh + 2);
      rc(x, '#6d95ad', wx, wy, ww, wh); rc(x, '#93b9cb', wx, wy, ww, Math.max(1, wh >> 1)); rc(x, '#c4dde4', wx + 1, wy + 1, 2, 1);
      if (v < .3) rc(x, ['#e9d8bd', '#c98f8b', '#a8c0a0'][Math.floor(v * 10)], wx, wy, ww >> 1, wh);
      rc(x, th.trim, wx + (ww >> 1), wy, 1, wh);
      if (th.uw >= 18) { rc(x, shade(th.wall, -.22), wx - 1, wy + wh + 1, ww + 2, 1); if (r() < .22) { rc(x, '#eceeea', wx + ww - 5, wy + wh - 3, 5, 4); rc(x, '#9aa1a2', wx + ww - 4, wy + wh - 2, 2, 2); } else if (r() < .2) { rc(x, ['#e27a5f', '#f2c14e', '#6fa8c9'][Math.floor(r() * 3)], wx + 1, wy + wh - 2, 3, 3); rc(x, '#fff', wx + 5, wy + wh - 2, 3, 2); } }
      if (lit && r() < .62) { rc(lit, r() < .75 ? '#ffd982' : '#fff0c4', wx, wy, ww, wh); rc(lit, '#d9a656', wx + (ww >> 1), wy, 1, wh); }
    }
    // 엘리베이터 라인 장식
    if (!th.brick) { rc(x, th.acc, X + 4, Y + 18, 2, h - 18 - g); rc(x, th.acc, X + w - 6, Y + 18, 2, h - 18 - g); }
    // 1층 현관
    const dx = X + (Math.floor(w / 16 / 2)) * 16, dy = Y + h - g;
    rc(x, shade(th.wall, -.12), X, dy, w, g); rc(x, shade(th.wall, -.3), X, dy, w, 1);
    for (let i = X + 6; i < X + w - 12; i += 16) if (Math.abs(i + 5 - (dx + 8)) > 18) { rc(x, th.trim, i, dy + 4, 11, 8); rc(x, '#5c7f94', i + 1, dy + 5, 9, 6); if (lit) rc(lit, '#e8c274', i + 1, dy + 5, 9, 6); }
    rc(x, th.acc, dx - 5, dy - 1, 26, 4); rc(x, shade(th.acc, -.25), dx - 5, dy + 2, 26, 1);
    rc(x, '#3a4450', dx - 1, dy + 3, 18, 14); rc(x, '#87b3c4', dx, dy + 4, 7, 13); rc(x, '#87b3c4', dx + 9, dy + 4, 7, 13); rc(x, '#cfe6ea', dx + 1, dy + 5, 1, 6); rc(x, '#cfe6ea', dx + 10, dy + 5, 1, 6);
    if (lit) { rc(lit, '#ffe7a8', dx, dy + 4, 7, 13); rc(lit, '#ffe7a8', dx + 9, dy + 4, 7, 13); }
    rc(x, '#8c8f8c', dx - 3, dy + 16, 22, 1);
  };
  const FAC = {
    O: ['관리사무소', '#e9ecdf', '#2c6a62'], T: ['분리수거장', '#c9d3cc', '#4b8a55'], M: ['펌프실', '#b9c4cc', '#3a78a4'], E: ['전기실', '#d2cbb8', '#c8892a'], S: ['경로당', '#ead9b8', '#a4573f'], C: ['커뮤니티센터', '#dfe3ea', '#6a5a9a']
  };
  G.drawFac = (x, lit, X, Y, w, h, k) => {
    const [name, wall, acc] = FAC[k];
    rc(x, '#26222e', X - 1, Y - 1, w + 2, h + 2);
    rc(x, wall, X, Y, w, h); rc(x, shade(acc, -.15), X, Y, w, 9); rc(x, acc, X, Y, w, 6); rc(x, shade(acc, .3), X, Y, w, 1);
    rc(x, shade(wall, -.14), X, Y + h - 5, w, 5);
    const sy = Y + 11;
    rc(x, '#26222e', X + 4, sy - 1, w - 8, 16); rc(x, k === 'O' ? '#fff8df' : '#f7f7ee', X + 5, sy, w - 10, 14); text(x, name, X + w / 2, sy + 7, shade(acc, -.35));
    const mx = X + Math.floor(w / 32) * 16;
    if (k === 'T') { ['#4d86c0', '#e0a93b', '#56a06a', '#8b8f95'].forEach((c, i) => { const bx = X + 6 + i * 18; rc(x, '#26222e', bx - 1, Y + h - 17, 15, 17); rc(x, c, bx, Y + h - 16, 13, 16); rc(x, shade(c, .3), bx, Y + h - 16, 13, 3); rc(x, '#fff', bx + 4, Y + h - 9, 5, 4); }); }
    else {
      rc(x, '#3a4450', mx - 1, Y + h - 18, 18, 18); rc(x, k === 'M' || k === 'E' ? '#7f8a90' : '#87b3c4', mx, Y + h - 17, 16, 17); rc(x, '#3a4450', mx + 8, Y + h - 17, 1, 17); if (lit) rc(lit, '#ffe7a8', mx, Y + h - 17, 16, 17);
      if (k === 'E') { x.fillStyle = '#ffd43b'; x.beginPath(); x.moveTo(X + 11, Y + h - 17); x.lineTo(X + 5, Y + h - 9); x.lineTo(X + 9, Y + h - 9); x.lineTo(X + 7, Y + h - 3); x.lineTo(X + 14, Y + h - 11); x.lineTo(X + 10, Y + h - 11); x.fill(); }
      if (k === 'M') { rc(x, '#3a78a4', X + 4, Y + h - 14, 8, 3); rc(x, '#3a78a4', X + 4, Y + h - 14, 3, 11); rc(x, '#d2574a', X + 9, Y + h - 16, 3, 7); }
      if (w > 80) for (const wx of [X + 8, X + 26, X + w - 38, X + w - 20]) { if (Math.abs(wx - mx) < 16) continue; rc(x, '#3a4450', wx - 1, Y + h - 18, 14, 11); rc(x, '#93b9cb', wx, Y + h - 17, 12, 9); rc(x, '#cfe6ea', wx + 1, Y + h - 16, 3, 2); if (lit) rc(lit, '#ffe09a', wx, Y + h - 17, 12, 9); }
    }
  };

  // ---- 소품 ----
  const SEASON = [
    { g: '#93c572', g2: '#7fb35f', g3: '#abd68a', leaf: ['#f4b8cb', '#7fb65a', '#f7cbd8'], hedge: '#5f9a52' },
    { g: '#6fb45a', g2: '#5a9f4a', g3: '#88c76e', leaf: ['#3f8a4a', '#4f9c4d', '#2f7545'], hedge: '#3b7f45' },
    { g: '#c0b066', g2: '#ab9850', g3: '#d3c57e', leaf: ['#e08a35', '#e8b93a', '#cf5a38'], hedge: '#8d8a45' },
    { g: '#e6edf1', g2: '#cfdbe3', g3: '#f7fbfd', leaf: ['#8a7565', '#5e8a6d', '#8a7565'], hedge: '#8fb09c' }
  ];
  G.SEASON_PAL = SEASON;
  const treeSprite = (season, v) => {
    const [c, x] = cv(22, 32), L = SEASON[season].leaf[v];
    rc(x, '#7a5a42', 9, 20, 4, 11); rc(x, '#5f4433', 12, 20, 1, 11);
    if (season === 3 && v !== 1) { rc(x, L, 10, 6, 2, 16); [[5, 9, 6], [12, 7, 6], [3, 14, 8], [12, 13, 7]].forEach(([a, b, w]) => { rc(x, L, a, b, w, 2); rc(x, '#f6fafc', a, b - 1, w, 1); }); }
    else if (v === 1 && season === 3 || v === 2 && season === 1) { for (let i = 0; i < 5; i++) { rc(x, L, 10 - i * 2, 2 + i * 4, 2 + i * 4, 5); rc(x, shade(L, .2), 10 - i * 2, 2 + i * 4, 3, 1); } if (season === 3) for (let i = 0; i < 5; i++) rc(x, '#f6fafc', 11 - i * 2, 2 + i * 4, i * 4, 2); }
    else { rc(x, shade(L, -.2), 2, 8, 18, 13); rc(x, L, 3, 4, 16, 14); rc(x, L, 6, 1, 10, 4); rc(x, L, 1, 8, 20, 8); rc(x, shade(L, .28), 6, 3, 6, 3); rc(x, shade(L, .28), 3, 8, 4, 3); rc(x, shade(L, .18), 12, 8, 4, 2); rc(x, shade(L, -.15), 13, 14, 5, 2); }
    return outline(c, '#2c3230');
  };
  const carSprite = v => {
    const col = ['#f1f1ee', '#2f3440', '#b9bec2', '#c14b3f', '#3f6d9b', '#6d7f5a', '#e3b341'][v], [c, x] = cv(24, 30);
    rc(x, '#23232b', 1, 5, 22, 6); rc(x, '#23232b', 1, 20, 22, 6);
    rc(x, col, 3, 1, 18, 28); rc(x, col, 2, 4, 20, 22); rc(x, shade(col, -.18), 3, 24, 18, 5);
    rc(x, '#3b5365', 5, 7, 14, 6); rc(x, '#7ba3b5', 6, 8, 6, 2); rc(x, shade(col, .2), 5, 13, 14, 6); rc(x, '#3b5365', 5, 19, 14, 3);
    rc(x, '#ffe9a0', 3, 2, 4, 2); rc(x, '#ffe9a0', 17, 2, 4, 2); rc(x, '#d2473c', 3, 26, 4, 2); rc(x, '#d2473c', 17, 26, 4, 2); rc(x, '#fff', 9, 26, 6, 2);
    return outline(c);
  };
  const prop = {
    slide: x => { rc(x, '#d2574a', 2, 2, 12, 4); rc(x, '#e8b93a', 2, 6, 3, 24); rc(x, '#e8b93a', 11, 6, 3, 24); for (let i = 0; i < 5; i++) rc(x, '#4c86b5', 5, 10 + i * 4, 6, 1); for (let i = 0; i < 15; i++) { rc(x, '#58aebd', 13 + i, 6 + Math.floor(i * 1.5), 4, 5); rc(x, '#8fd4dd', 13 + i, 6 + Math.floor(i * 1.5), 4, 1); } },
    swing: x => { rc(x, '#4c86b5', 1, 2, 30, 2); rc(x, '#4c86b5', 1, 2, 2, 26); rc(x, '#4c86b5', 29, 2, 2, 26); for (const a of [8, 18]) { rc(x, '#777', a, 4, 1, 16); rc(x, '#777', a + 5, 4, 1, 16); rc(x, '#d2574a', a - 1, 20, 8, 2); } },
    bench: x => { rc(x, '#a8754a', 1, 3, 14, 3); rc(x, '#a8754a', 1, 8, 14, 4); rc(x, '#5b5048', 2, 12, 2, 3); rc(x, '#5b5048', 12, 12, 2, 3); },
    pavilion: x => { for (let i = 0; i < 8; i++) rc(x, i % 2 ? '#7d4a3c' : '#94594a', 8 - i, 2 + i * 2, 32 + i * 2, 2); rc(x, '#5f3a30', 0, 17, 48, 2); for (const a of [4, 41]) rc(x, '#a8754a', a, 19, 3, 12); rc(x, '#c08d5c', 2, 26, 44, 4); rc(x, '#8d6240', 2, 30, 44, 1); },
    fountain: x => { rc(x, '#9aa7ad', 2, 14, 60, 16); rc(x, '#c5d0d4', 2, 14, 60, 3); rc(x, '#5fb2cf', 5, 18, 54, 9); rc(x, '#a5dcea', 10, 20, 12, 1); rc(x, '#a5dcea', 38, 23, 14, 1); rc(x, '#c5d0d4', 28, 8, 8, 14); rc(x, '#d8f1f7', 30, 1, 4, 8); rc(x, '#d8f1f7', 25, 4, 3, 7); rc(x, '#d8f1f7', 36, 4, 3, 7); },
    lamp: x => { rc(x, '#46505a', 7, 8, 2, 23); rc(x, '#46505a', 5, 29, 6, 2); rc(x, '#46505a', 4, 5, 8, 3); rc(x, '#fff2bd', 5, 2, 6, 4); },
    bush: x => { rc(x, '#4a8a4c', 1, 4, 14, 10); rc(x, '#4a8a4c', 3, 2, 10, 3); rc(x, '#69a85f', 4, 3, 4, 2); rc(x, '#3a703f', 2, 11, 12, 3); },
    gatehouse: x => { rc(x, '#2c6a62', 0, 2, 30, 6); rc(x, '#e9ecdf', 2, 8, 26, 22); rc(x, '#87b3c4', 5, 12, 20, 9); rc(x, '#cfe6ea', 6, 13, 6, 2); rc(x, '#c9ccbf', 2, 25, 26, 5); },
    barrier: x => { rc(x, '#e8b93a', 0, 2, 6, 14); for (let i = 0; i < 8; i++) rc(x, i % 2 ? '#fff' : '#d2473c', 6 + i * 7, 5, 7, 3); }
  };
  const PS = { slide: [32, 32], swing: [32, 30], bench: [16, 16], pavilion: [48, 32], fountain: [64, 32], lamp: [16, 32], bush: [16, 16], gatehouse: [30, 32], barrier: [62, 16] };
  const propCache = {};
  const getProp = k => { if (!propCache[k]) { const [c, x] = cv(...PS[k]); prop[k](x); propCache[k] = outline(c, '#2c3036'); } return propCache[k]; };
  G.catSprite = (f, flip) => {
    const id = 'cat' + f + flip; if (propCache[id]) return propCache[id];
    const [c, x] = cv(16, 12), o = '#e39a4a';
    if (flip) { x.translate(16, 0); x.scale(-1, 1); }
    rc(x, o, 4, 5, 9, 4); rc(x, o, 1, 2, 6, 5); rc(x, o, 1, 0, 2, 2); rc(x, o, 5, 0, 2, 2); rc(x, '#fff', 2, 5, 3, 2); rc(x, '#2a2430', 2, 3, 1, 2); rc(x, '#2a2430', 5, 3, 1, 2); rc(x, '#b9742f', 8, 5, 1, 3); rc(x, '#b9742f', 11, 5, 1, 3);
    rc(x, o, 13, 2, 2, 5); rc(x, o, 4 + f, 9, 2, 2); rc(x, o, 10 - f, 9, 2, 2);
    return propCache[id] = outline(c);
  };

  // 지도 배경을 통째로 미리 그린다
  G.renderMap = (m, season) => {
    const [c, x] = cv(m.W * T, m.H * T), [lc, lit] = cv(m.W * T, m.H * T), S = SEASON[season], r = rnd(m.idx * 31 + 5), th = G.THEMES[m.idx];
    for (let j = 0; j < m.H; j++) for (let i = 0; i < m.W; i++) {
      const t = m.tile[j * m.W + i], X = i * T, Y = j * T;
      if (t === 0 || t === 4 || t === 5) {
        rc(x, S.g, X, Y, T, T);
        for (let k = 0; k < 4; k++) { const a = Math.floor(r() * 14), b = Math.floor(r() * 13); rc(x, r() < .5 ? S.g2 : S.g3, X + a, Y + b, 1 + Math.floor(r() * 2), 1 + Math.floor(r() * 3)); }
        if (t === 5) { const hg = (a, b) => a < 0 || b < 0 || a >= m.W || b >= m.H || m.tile[b * m.W + a] === 5, up = hg(i, j - 1), dn = hg(i, j + 1), lf = hg(i - 1, j), rt = hg(i + 1, j); rc(x, '#2c3230', X, Y, T, T); rc(x, S.hedge, X + (lf ? 0 : 1), Y + (up ? 0 : 2), T - (lf ? 0 : 1) - (rt ? 0 : 1), T - (up ? 0 : 2) - (dn ? 0 : 1)); if (!up) rc(x, shade(S.hedge, .22), X, Y + 2, T, 3); rc(x, shade(S.hedge, -.2), X + 2 + (i * 5 % 9), Y + 8, 3, 2); rc(x, shade(S.hedge, .15), X + (i * 7 % 11), Y + 6, 2, 1); }
      } else if (t === 1) {
        rc(x, '#d8ccb6', X, Y, T, T); for (let b = 0; b < 4; b++) { rc(x, '#c4b69d', X, Y + b * 4 + 3, T, 1); rc(x, '#c4b69d', X + (b % 2 ? 3 : 11), Y + b * 4, 1, 4); } if (r() < .3) rc(x, '#e4dac8', X + 4, Y + 4 * Math.floor(r() * 4), 7, 3);
      } else if (t === 2) { rc(x, '#70747d', X, Y, T, T); for (let k = 0; k < 3; k++) rc(x, r() < .5 ? '#676b74' : '#7a7e87', X + Math.floor(r() * 15), Y + Math.floor(r() * 15), 2, 1); }
      else if (t === 3) { rc(x, '#7e828b', X, Y, T, T); if (m.tile[(j - 1) * m.W + i] !== 3) rc(x, '#e9e6d8', X, Y, T, 1); if ((i - 7) % 2 === 0) rc(x, '#e9e6d8', X, Y, 1, T); }
      else if (t === 6) { rc(x, '#dfa878', X, Y, T, T); for (let k = 0; k < 3; k++) rc(x, r() < .5 ? '#cf9565' : '#ecbd90', X + Math.floor(r() * 14), Y + Math.floor(r() * 14), 2, 2); }
      else if (t === 7) { rc(x, (i + j) % 2 ? '#cfd3d0' : '#e1e3dd', X, Y, T, T); rc(x, '#b8bdbb', X, Y + 15, T, 1); }
      if (season === 3 && (t === 1 || t === 2 || t === 3 || t === 6) && r() < .35) rc(x, 'rgba(244,249,252,.8)', X + Math.floor(r() * 8), Y + Math.floor(r() * 10), 5 + Math.floor(r() * 6), 2 + Math.floor(r() * 3));
    }
    // 도로 중앙선, 경계석
    for (let j = 1; j < m.H - 1; j++) for (let i = 1; i < m.W - 1; i++) {
      const at = (a, b) => m.tile[b * m.W + a], X = i * T, Y = j * T; if (at(i, j) !== 2) continue;
      if (at(i, j - 1) === 2 && at(i, j + 1) === 2 && at(i, j - 2) !== 2 && at(i, j + 2) !== 2 && i % 2) rc(x, '#efc75a', X + 2, Y + 7, 12, 2);
      if (at(i, j + 1) !== 2 && at(i, j + 1) !== 3) rc(x, '#aab0b2', X, Y + 14, T, 2);
      if (at(i, j - 1) !== 2 && at(i, j - 1) !== 3) rc(x, '#aab0b2', X, Y, T, 2);
    }
    for (const b of m.builds) {
      const X = b.x * T, Y = b.y * T, w = b.w * T, h = b.h * T;
      rc(x, 'rgba(28,34,50,.25)', X + w, Y + 10, 7, h - 6); rc(x, 'rgba(28,34,50,.18)', X + 4, Y + h, w + 3, 4);
      if (b.k === 'B') G.drawApt(x, lit, X, Y, w, h, th, b.label, b.seed); else G.drawFac(x, lit, X, Y, w, h, b.k);
    }
    for (const o of m.objs) if (o.k === 'flower' && season !== 3) { const X = o.x * T, Y = o.y * T, cl = ['#e8697d', '#f2c14e', '#fff', '#b98adf', '#f08a4b'][o.v % 5]; for (const [a, b] of [[3, 5], [10, 3], [7, 10]]) { rc(x, '#4a8a4c', X + a + 1, Y + b + 2, 1, 3); rc(x, cl, X + a, Y + b, 3, 2); rc(x, '#fff2bd', X + a + 1, Y + b, 1, 1); } }
    const spr = [];
    for (const o of m.objs) {
      if (o.k === 'flower') continue;
      const X = o.x * T, Y = o.y * T;
      if (o.k === 'tree') spr.push({ c: treeSprite(season, o.v), x: X - 4, y: Y - 17, b: Y + 14 });
      else if (o.k === 'car') spr.push({ c: carSprite(o.v), x: X + 3, y: Y, b: Y + 30 });
      else { const c2 = getProp(o.k), tall = o.k === 'lamp' ? 16 : 0; spr.push({ c: c2, x: X, y: Y - tall, b: o.k === 'pavilion' ? Y + 30 : Y + c2.height - tall - 4 }); }
    }
    spr.sort((a, b) => a.b - b.b);
    return { base: c, lit: lc, spr };
  };

  // 하늘 색
  G.skyTint = (min, season) => {
    const dusk = [1090, 1140, 1080, 1020][season], k = G.clamp((min - dusk) / 110, 0, 1), morn = G.clamp((530 - min) / 60, 0, 1);
    return { night: k, col: k > 0 ? `rgb(${Math.round(255 - k * 170)},${Math.round(255 - k * 160)},${Math.round(255 - k * 90)})` : morn > 0 ? `rgb(255,${Math.round(255 - morn * 18)},${Math.round(255 - morn * 45)})` : null };
  };

  // ---- 스카이라인: 작은 빌라부터 대단지까지 ----
  let sky = null;
  const SX = [18, 78, 146, 214, 288, 362], SW = [44, 52, 52, 56, 58, 60], SH = [50, 72, 98, 126, 156, 186];
  G.skyline = (x, t, walker, look, dir, night = 1) => {
    const W = 427, H = 240, gy = 214;
    if (!sky) { const [c, a] = cv(W, H), [l, b] = cv(W, H); SX.forEach((sx, i) => { const th = { ...G.THEMES[i], uw: 14, fl: 11 }; G.drawApt(a, b, sx, gy - SH[i], SW[i], SH[i], th, '', 11 + i * 9); }); sky = { c, l }; }
    const g = x.createLinearGradient(0, 0, 0, gy);
    if (night) { g.addColorStop(0, '#1d2b49'); g.addColorStop(.55, '#5a5080'); g.addColorStop(.85, '#dc8a72'); g.addColorStop(1, '#f6c184'); } else { g.addColorStop(0, '#7cc0dd'); g.addColorStop(1, '#e8f1dc'); }
    x.fillStyle = g; x.fillRect(0, 0, W, gy);
    if (night) for (let i = 0; i < 46; i++) { const a = (i * 97) % W, b = (i * 53) % 96; if ((Math.sin(t * 1.5 + i * 2) + 1) > .5) rc(x, '#f3e8d2', a, b, 1, 1); }
    for (let i = 0; i < 14; i++) { const w = 26 + i * 7 % 17, h = 22 + (i * 37 % 40); rc(x, night ? '#4b4672' : '#a9cbd2', i * 32 - 6, gy - h, w, h); }
    x.drawImage(sky.c, 0, 0);
    if (night) { x.fillStyle = 'rgba(30,28,70,.42)'; SX.forEach((sx, i) => x.fillRect(sx - 1, gy - SH[i] - 5, SW[i] + 2, SH[i] + 6)); x.drawImage(sky.l, 0, 0); }
    rc(x, night ? '#4a4a60' : '#9aa0a5', 0, gy, W, 26); rc(x, night ? '#8f8794' : '#d8ccb6', 0, gy, W, 6); for (let i = 0; i < 20; i++) rc(x, '#d9b45b', (i * 24) + 4, gy + 15, 12, 1);
    if (walker !== null) { const f = [1, 0, 2, 0][Math.floor(t * 7) % 4], s = G.charSprite(look || G.PLAYER_LOOKS[0], dir ?? 2, dir === 0 ? 0 : f); x.drawImage(s, Math.round(walker) - 9, gy - 17); }
  };
  G.SKY_X = SX.map((a, i) => a + SW[i] / 2);
})();
