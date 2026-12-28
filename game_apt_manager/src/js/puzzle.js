// 미니게임용 퍼즐 생성과 풀이 검사
var G = globalThis.G = globalThis.G || {};
(function () {
  // 배관: 각 칸의 연결 방향 비트 (1 위, 2 오른쪽, 4 아래, 8 왼쪽)
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const rot = v => ((v << 1) & 15) | (v >> 3);
  G.pipeRot = rot;
  G.makePipe = (w, h) => {
    const R = G.rand, cell = new Array(w * h).fill(0);
    let path;
    for (;;) { // 왼쪽 위에서 오른쪽 아래까지 무작위 경로
      path = [[0, 0]]; const seen = new Set([0]);
      for (;;) {
        const [x, y] = path[path.length - 1];
        if (x === w - 1 && y === h - 1) break;
        const o = [0, 1, 2, 3].map(d => [x + DX[d], y + DY[d]]).filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && !seen.has(b * w + a));
        if (!o.length) { path = null; break; }
        const n = o[Math.floor(R() * o.length)]; seen.add(n[1] * w + n[0]); path.push(n);
      }
      if (path && path.length >= w + h && path.length <= w * h * .75) break;
    }
    const link = (a, b) => { const d = [0, 1, 2, 3].find(d => a[0] + DX[d] === b[0] && a[1] + DY[d] === b[1]); cell[a[1] * w + a[0]] |= 1 << d; cell[b[1] * w + b[0]] |= 1 << ((d + 2) % 4); };
    cell[0] |= 8; cell[w * h - 1] |= 2;
    for (let i = 1; i < path.length; i++) link(path[i - 1], path[i]);
    const solved = cell.slice();
    for (let i = 0; i < cell.length; i++) if (!cell[i]) cell[i] = [5, 3, 10, 6, 7][Math.floor(R() * 5)];
    do for (let i = 0; i < cell.length; i++) { const n = Math.floor(R() * 4); for (let k = 0; k < n; k++) cell[i] = rot(cell[i]); } while (G.pipeFlow(cell, w, h).done);
    return { w, h, cell, solved };
  };
  G.pipeFlow = (cell, w, h) => {
    const wet = new Set();
    if (!(cell[0] & 8)) return { wet, done: false };
    const q = [0]; wet.add(0);
    while (q.length) {
      const c = q.pop(), x = c % w, y = Math.floor(c / w);
      for (let d = 0; d < 4; d++) {
        if (!(cell[c] & (1 << d))) continue;
        const a = x + DX[d], b = y + DY[d]; if (a < 0 || b < 0 || a >= w || b >= h) continue;
        const n = b * w + a; if (!wet.has(n) && cell[n] & (1 << ((d + 2) % 4))) { wet.add(n); q.push(n); }
      }
    }
    const e = w * h - 1;
    return { wet, done: wet.has(e) && !!(cell[e] & 2) };
  };

  // 주차 퍼즐: 6x6, cars[0]은 3번째 줄 가로 차로 오른쪽 출구로 나간다. {x,y,n,v} v=1이면 세로
  G.parkGrid = cars => { const g = new Array(36).fill(-1); cars.forEach((c, i) => { for (let k = 0; k < c.n; k++) g[(c.y + (c.v ? k : 0)) * 6 + c.x + (c.v ? 0 : k)] = i; }); return g; };
  G.parkMoves = cars => {
    const g = G.parkGrid(cars), out = [];
    cars.forEach((c, i) => {
      for (const s of [-1, 1]) for (let k = 1; k < 6; k++) {
        const x = c.x + (c.v ? 0 : s > 0 ? c.n - 1 + k : -k), y = c.y + (c.v ? (s > 0 ? c.n - 1 + k : -k) : 0);
        if (x < 0 || y < 0 || x > 5 || y > 5 || g[y * 6 + x] >= 0) break;
        out.push([i, s * k]);
      }
    });
    return out;
  };
  G.parkApply = (cars, [i, d]) => cars.map((c, j) => j !== i ? c : { ...c, x: c.x + (c.v ? 0 : d), y: c.y + (c.v ? d : 0) });
  G.parkDone = cars => cars[0].x === 4;
  G.solvePark = (cars, cap = 20000) => {
    const key = c => c.map(a => a.v ? a.y : a.x).join('');
    const seen = new Set([key(cars)]); let layer = [cars], n = 0;
    while (layer.length) {
      const next = [];
      for (const c of layer) {
        if (G.parkDone(c)) return n;
        for (const m of G.parkMoves(c)) { const d = G.parkApply(c, m), k = key(d); if (!seen.has(k)) { seen.add(k); next.push(d); } }
        if (seen.size > cap) return -1;
      }
      layer = next; n++;
    }
    return -1;
  };
  G.makePark = (min, max) => {
    const R = G.rand;
    for (let tries = 0; tries < 6000; tries++) {
      const cars = [{ x: Math.floor(R() * 2), y: 2, n: 2, v: 0 }], want = 6 + Math.floor(R() * 5);
      for (let k = 0; k < 60 && cars.length < want; k++) {
        const v = R() < .55 ? 1 : 0, n = R() < .7 ? 2 : 3, c = { x: Math.floor(R() * (v ? 6 : 7 - n)), y: Math.floor(R() * (v ? 7 - n : 6)), n, v };
        if (!v && c.y === 2) continue;
        const g = G.parkGrid(cars); let ok = true;
        for (let i = 0; i < n; i++) if (g[(c.y + (v ? i : 0)) * 6 + c.x + (v ? 0 : i)] >= 0) ok = false;
        if (ok) cars.push(c);
      }
      const s = G.solvePark(cars, 4000);
      if (s >= min && s <= max) return { cars, best: s };
    }
    return null;
  };
})();
