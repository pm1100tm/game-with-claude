// 단지 지도 생성 (타일 16px)
var G = globalThis.G = globalThis.G || {};
(function () {
  // 타일: 0 잔디, 1 보도, 2 도로, 3 주차구역, 4 건물, 5 울타리, 6 놀이터 바닥, 7 광장
  const SIZE = { O: [6, 4], T: [5, 3], P: [7, 5], M: [4, 3], E: [4, 3], S: [6, 4], G: [7, 5], F: [6, 5], C: [8, 5] };
  const KIND = { B: 'door', O: 'office', T: 'trash', P: 'play', M: 'pump', E: 'elec', S: 'senior', G: 'garden', F: 'garden', C: 'comm' };
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  G.makeMap = idx => {
    const st = G.STAGES[idx], r = rng(1000 + idx * 77);
    const size = k => k === 'B' ? [st.bw, st.bh] : SIZE[k];
    const M = 7, GAP = 2;
    const W = Math.max(...st.rows.map(row => row.reduce((a, k) => a + size(k)[0] + GAP, -GAP))) + M * 2 + 2;
    const rowH = st.rows.map(row => Math.max(...row.map(k => size(k)[1])));
    const H = 3 + rowH.reduce((a, h) => a + h + 9, 0) + 1;
    const tile = new Uint8Array(W * H), solid = new Uint8Array(W * H), at = (x, y) => y * W + x;
    const fill = (x, y, w, h, v) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) tile[at(i, j)] = v; };
    const block = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < H) solid[at(i, j)] = 1; };
    const spots = { door: [], office: [], trash: [], play: [], pump: [], elec: [], senior: [], garden: [], comm: [], gate: [], road: [] };
    const builds = [], objs = [], keep = new Set(), lamps = [];
    const reserve = (x, y, n = 1) => { for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) keep.add(at(x + i, y + j)); };
    let y = 3, no = 1;
    const roadTop = [];
    st.rows.forEach((row, ri) => {
      const h = rowH[ri], base = y + h;
      const total = row.reduce((a, k) => a + size(k)[0], 0), free = W - M * 2 - total;
      const gap = free / (row.length + 1);
      fill(M - 1, base, W - (M - 1) * 2, 2, 1); // 보도
      fill(M - 1, base + 2, W - (M - 1) * 2, 2, 3); // 주차
      fill(M - 1, base + 4, W - (M - 1) * 2, 3, 2); // 도로
      roadTop.push(base + 4);
      let cx = M + gap;
      const cross = [];
      row.forEach(k => {
        const [w, bh] = size(k), x = Math.round(cx), by = base - bh, sx = x + Math.floor(w / 2);
        cx += w + gap;
        if (k === 'P' || k === 'G' || k === 'F') {
          fill(x, by, w, bh, k === 'P' ? 6 : k === 'F' ? 7 : 0);
          for (let j = by; j < base; j++) for (let i = x; i < x + w; i++) keep.add(at(i, j));
          if (k === 'P') { objs.push({ k: 'slide', x: x + 1, y: by + 1 }, { k: 'swing', x: x + 4, y: by + 1 }); block(x + 1, by + 1, 2, 2); block(x + 4, by + 1, 2, 1); objs.push({ k: 'bench', x: x + 1, y: base - 1 }); block(x + 1, base - 1, 1, 1); }
          if (k === 'G') { objs.push({ k: 'pavilion', x: x + 2, y: by }); block(x + 2, by + 1, 3, 1); [[0, 1], [6, 1], [0, 3], [6, 3]].forEach(([a, b]) => { objs.push({ k: 'tree', x: x + a, y: by + b, v: 1 }); block(x + a, by + b, 1, 1); }); for (let i = 0; i < 7; i += 1) if (i < 2 || i > 4) objs.push({ k: 'flower', x: x + i, y: by + 4, v: i }); fill(x + 2, by + 2, 3, bh - 2, 1); }
          if (k === 'F') { objs.push({ k: 'fountain', x: x + 1, y: by + 1 }); block(x + 1, by + 1, 4, 2); }
          spots[KIND[k]].push({ x: sx, y: base - 1 });
          reserve(sx, base - 1);
        } else {
          fill(x, by, w, bh, 4); block(x, by, w, bh);
          const b = { k, x, y: by, w, h: bh, label: '' };
          if (k === 'B') b.label = idx === 0 ? '가나다라'[no - 1] + '동' : String((idx >= 4 ? 200 : 100) + no) + '동';
          if (k === 'B') no++;
          b.seed = Math.floor(r() * 1e6);
          builds.push(b);
          spots[KIND[k]].push({ x: sx, y: base, label: b.label });
        }
        cross.push(sx);
      });
      cross.forEach(sx => { fill(sx - 1, base + 2, 3, 2, 1); reserve(sx, base + 1, 2); });
      // 주차된 차
      for (let x = M; x + 1 < W - M; x += 2) {
        if (tile[at(x, base + 2)] !== 3 || tile[at(x + 1, base + 2)] !== 3) continue;
        if (r() < .62) { objs.push({ k: 'car', x, y: base + 2, v: Math.floor(r() * 7) }); block(x, base + 2, 2, 2); }
      }
      for (let x = M + 1; x < W - M; x += 9) { if (tile[at(x, base + 1)] === 1 && !cross.some(c => Math.abs(c - x) < 2)) { objs.push({ k: 'lamp', x, y: base + 1 }); block(x, base + 1, 1, 1); lamps.push({ x, y: base + 1 }); } }
      const n = Math.max(2, Math.floor((W - M * 2) / 9));
      for (let i = 0; i < n; i++) spots.road.push({ x: Math.round(M + 2 + (W - M * 2 - 4) * (i + .5) / n), y: base + 5 });
      y = base + 9;
    });
    // 좌우 순환도로
    const y0 = roadTop[0], y1 = roadTop[roadTop.length - 1] + 3;
    fill(2, y0, 3, y1 - y0, 2); fill(W - 5, y0, 3, y1 - y0, 2);
    fill(5, y0, 1, y1 - y0, 1); fill(W - 6, y0, 1, y1 - y0, 1);
    roadTop.forEach(t => { fill(2, t, W - 4, 3, 2); });
    // 정문
    const gx = Math.floor(W / 2) - 2;
    fill(gx, y1, 4, H - y1, 2); fill(gx - 1, y1, 1, H - y1, 1); fill(gx + 4, y1, 1, H - y1, 1);
    spots.gate.push({ x: gx + 2, y: H - 3 });
    objs.push({ k: 'gatehouse', x: gx - 3, y: H - 4 }, { k: 'barrier', x: gx, y: H - 2 }); block(gx - 3, H - 4, 2, 2);
    block(gx, H - 1, 4, 1); block(gx - 1, H - 1, 1, 1); block(gx + 4, H - 1, 1, 1);
    // 울타리
    for (let x = 0; x < W; x++) for (const yy of [0, 1, H - 1]) { if (tile[at(x, yy)] === 0) { tile[at(x, yy)] = 5; } solid[at(x, yy)] = 1; }
    for (let j = 0; j < H; j++) for (const xx of [0, W - 1]) { tile[at(xx, j)] = 5; solid[at(xx, j)] = 1; }
    // 나무와 풀
    for (let j = 2; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const c = at(i, j); if (tile[c] !== 0 || solid[c] || keep.has(c)) continue;
      const v = r();
      if (v < .2 && !objs.some(o => o.k === 'tree' && Math.abs(o.x - i) < 2 && Math.abs(o.y - j) < 2)) { objs.push({ k: 'tree', x: i, y: j, v: r() < .25 ? 2 : r() < .5 ? 1 : 0 }); solid[c] = 1; }
      else if (v < .32) objs.push({ k: 'flower', x: i, y: j, v: Math.floor(r() * 5) });
      else if (v < .38) { objs.push({ k: 'bush', x: i, y: j }); solid[c] = 1; }
    }
    const start = spots.office[0];
    const map = { idx, W, H, tile, solid, builds, objs, spots, lamps, start: { x: start.x, y: start.y + 1 } };
    map.walk = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !solid[y * W + x];
    return map;
  };

  // 너비 우선 탐색 길찾기
  G.findPath = (m, a, b) => {
    const { W, H, solid } = m, s = a.y * W + a.x, e = b.y * W + b.x;
    if (s === e) return [];
    const prev = new Int32Array(W * H).fill(-1), q = [s]; prev[s] = s;
    for (let h = 0; h < q.length; h++) {
      const c = q[h]; if (c === e) break;
      const x = c % W;
      for (const n of [c - W, c + W, x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1]) if (n >= 0 && n < W * H && prev[n] < 0 && !solid[n]) { prev[n] = c; q.push(n); }
    }
    if (prev[e] < 0) return null;
    const out = []; for (let c = e; c !== s; c = prev[c]) out.push({ x: c % W, y: Math.floor(c / W) });
    return out.reverse();
  };
})();
