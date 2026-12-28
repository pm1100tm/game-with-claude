// 캔버스 표: 위치 계산과 그리기
(function (XL) {
  'use strict';
  const { MAX_R, MAX_C } = XL;
  XL.FONT = "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif";
  const INK = '#2b4acb', HDR = '#eef2f8', HDR_SEL = '#d5def6', LINE = '#d9e1ec', HLINE = '#c5d0df', TXT = '#1c2a44', HTXT = '#5b6a85';
  const HH = 24, PAD = 4, CAP = 15e6, HANDLE = 7;
  const REF_COLORS = XL.REF_COLORS = ['#2b6cdf', '#c2410c', '#0f8a5f', '#a21caf', '#b45309', '#0e7490'];

  XL.fontOf = s => `${s.i ? 'italic ' : ''}${s.b ? '600 ' : ''}${((s.fs || 11) * 4 / 3).toFixed(1)}px ${s.ff ? `"${s.ff.replace(/["\\]/g, '')}", ` : ''}${XL.FONT}`;
  const lineH = s => Math.round((s.fs || 11) * 4 / 3 * 1.35);
  const LW = { hair: 1, thin: 1, dotted: 1, dashed: 1, dashDot: 1, dashDotDot: 1, medium: 2, mediumDashed: 2, thick: 3, double: 3 };

  class Grid {
    constructor(view, canvas, scroll, sizer) {
      Object.assign(this, { view, canvas, scroll, sizer, g: canvas.getContext('2d'), rowsN: 200, colsN: 30, sx: 0, sy: 0, hw: 46, refs: [], ants: null, fillTo: null });
      this.mg = document.createElement('canvas').getContext('2d');
      scroll.addEventListener('scroll', () => { this.sx = scroll.scrollLeft; this.sy = scroll.scrollTop * this.k; this.more(); this.draw(); });
      new ResizeObserver(() => this.resize()).observe(view);
    }
    setSheet(s, sel) { this.s = s; this.sel = sel; this.ax = XL.axes(s); this.layout(); }
    refresh() { this.ax = XL.axes(this.s); this.layout(); this.draw(); }
    layout() {
      const s = this.s, f = s.m.freeze; this.rowsN = Math.min(MAX_R, Math.max(this.rowsN, 200, s.maxR + 60)); this.colsN = Math.min(MAX_C, Math.max(this.colsN, 30, s.maxC + 12));
      this.fw = this.ax.c.pos(f.c); this.fh = this.ax.r.pos(f.r);
      const h = this.ax.r.pos(this.rowsN) + HH + 40, w = this.ax.c.pos(this.colsN) + this.hw + 60;
      const px = Math.min(h, CAP), vh = this.scroll.clientHeight || 1; this.k = h > CAP ? (h - vh) / (px - vh) : 1;
      this.sizer.style.width = w + 'px'; this.sizer.style.height = px + 'px';
    }
    more() { // 끝에 가까워지면 표를 늘린다
      const el = this.scroll; let up = false;
      if (el.scrollTop + el.clientHeight > el.scrollHeight - 400 && this.rowsN < MAX_R) { this.rowsN = Math.min(MAX_R, this.rowsN + 500); up = true; }
      if (el.scrollLeft + el.clientWidth > el.scrollWidth - 300 && this.colsN < MAX_C) { this.colsN = Math.min(MAX_C, this.colsN + 26); up = true; }
      if (up) { const y = this.sy; this.layout(); if (this.k !== 1) { el.scrollTop = y / this.k; this.sy = y; } }
    }
    resize() {
      const d = this.dpr = window.devicePixelRatio || 1, W = this.W = this.view.clientWidth, H = this.H = this.view.clientHeight;
      this.canvas.width = Math.round(W * d); this.canvas.height = Math.round(H * d); this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
      if (this.s) { this.layout(); this.paint(); if (this.onmove) this.onmove(); }
    }
    draw() { if (this.raf) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); if (this.onmove) this.onmove(); }); }
    X(c) { return this.hw + this.ax.c.pos(c) - (c >= this.s.m.freeze.c ? this.sx : 0); }
    Y(r) { return HH + this.ax.r.pos(r) - (r >= this.s.m.freeze.r ? this.sy : 0); }
    rect(q) { const x = this.X(q.c1), y = this.Y(q.r1); return { x, y, w: this.ax.c.pos(q.c2 + 1) - this.ax.c.pos(q.c1), h: this.ax.r.pos(q.r2 + 1) - this.ax.r.pos(q.r1) }; }
    cellBox(r, c) { return this.s.mergeAt(r, c) || { r1: r, c1: c, r2: r, c2: c }; }
    colAt(x) { x -= this.hw; return this.ax.c.at(Math.max(0, x < this.fw ? x : x + this.sx)); }
    rowAt(y) { y -= HH; return this.ax.r.at(Math.max(0, y < this.fh ? y : y + this.sy)); }
    hit(x, y) {
      const f = this.s.m.freeze, edge = (ax, p, i, sc) => { // 머리글 경계: 앞줄의 크기 조절
        const a = ax.pos(i) - sc, b = a + ax.size(i); if (b - p < 5) return i; if (p - a < 4 && i > 0) { let j = i - 1; while (j > 0 && !ax.size(j)) j--; return j; } return -1;
      };
      if (x < this.hw && y < HH) return { area: 'corner' };
      const c = this.colAt(x), r = this.rowAt(y);
      if (y < HH) return { area: 'col', c, r: 0, size: edge(this.ax.c, x - this.hw, c, c >= f.c ? this.sx : 0) };
      if (x < this.hw) return { area: 'row', r, c: 0, size: edge(this.ax.r, y - HH, r, r >= f.r ? this.sy : 0) };
      const o = { area: 'cell', r, c }, q = this.rect(this.sel);
      if (Math.abs(x - q.x - q.w) <= 6 && Math.abs(y - q.y - q.h) <= 6 && !this.noHandle) o.handle = true;
      const F = this.s.m.filter; if (F && r === F.r1 && c >= F.c1 && c <= F.c2) { const b = this.rect({ r1: r, r2: r, c1: c, c2: c }); if (x > b.x + b.w - 20 && y > b.y + b.h - 21) { o.filter = true; o.handle = false; } }
      return o;
    }
    reveal(r, c) {
      const f = this.s.m.freeze, el = this.scroll, vw = el.clientWidth, vh = el.clientHeight; let ch = false;
      if (r + 20 > this.rowsN) { this.rowsN = Math.min(MAX_R, r + 200); ch = true; } if (c + 5 > this.colsN) { this.colsN = Math.min(MAX_C, c + 26); ch = true; } if (ch) this.layout();
      let { sx, sy } = this;
      if (r >= f.r) { const a = this.ax.r.pos(r), b = a + Math.min(this.ax.r.size(r), vh - HH - this.fh), t = this.fh; if (a - sy < t) sy = a - t; else if (b - sy > vh - HH) sy = b - vh + HH + 2; }
      if (c >= f.c) { const a = this.ax.c.pos(c), b = a + Math.min(this.ax.c.size(c), vw - this.hw - this.fw); if (a - sx < this.fw) sx = a - this.fw; else if (b - sx > vw - this.hw) sx = b - vw + this.hw + 2; }
      if (sx !== this.sx || sy !== this.sy) { el.scrollLeft = sx; el.scrollTop = sy / this.k; this.sx = el.scrollLeft; this.sy = this.k === 1 ? el.scrollTop : sy; }
      this.draw();
    }
    // ---- 글자 재기 ----
    width(t, s) { const g = this.mg; g.font = XL.fontOf(s); return g.measureText(t).width; }
    wrap(t, w, s) {
      const g = this.mg, out = []; g.font = XL.fontOf(s);
      for (const p of t.split('\n')) {
        let cur = '';
        for (const word of p.match(/\s+|[^\s]+/g) || ['']) {
          if (g.measureText(cur + word).width <= w) { cur += word; continue; }
          if (cur.trim()) { out.push(cur.trimEnd()); cur = ''; } if (/^\s/.test(word)) continue;
          for (const ch of word) { if (cur && g.measureText(cur + ch).width > w) { out.push(cur); cur = ''; } cur += ch; }
        }
        out.push(cur);
      }
      return out;
    }
    rowHeight(s, r) {
      let h = XL.ROW_H;
      for (let c = 0; c <= Math.min(s.maxC, 500); c++) {
        const x = s.get(r, c); if (!x || !x.s || !(x.s.wr || x.s.fs > 12)) continue; const t = s.text(r, c); if (!t && !(x.s.fs > 12)) continue; const g = s.mergeAt(r, c); if (g && g.r1 !== g.r2) continue;
        let w = 0; for (let j = g ? g.c1 : c; j <= (g ? g.c2 : c); j++) w += s.m.cols[j] || XL.COL_W;
        h = Math.max(h, (x.s.wr ? this.wrap(t, w - PAD * 2, x.s).length : 1) * lineH(x.s) + 5);
      }
      return h > XL.ROW_H ? Math.min(h, 540) : null;
    }
    autoWidth(s, c) {
      let w = 0, n = 0; for (let r = 0; r <= s.maxR && n < 20000; r++) { const x = s.get(r, c); if (!x || x.v == null) continue; const g = s.mergeAt(r, c); if (g && g.c1 !== g.c2) continue; n++; for (const l of s.text(r, c).split('\n')) w = Math.max(w, this.width(l, x.s || {})); }
      if (s.m.filter && c >= s.m.filter.c1 && c <= s.m.filter.c2) w += 18; return w ? Math.min(600, Math.max(32, Math.ceil(w) + PAD * 2 + 4)) : XL.COL_W;
    }

    // ---- 그리기 ----
    paint() {
      if (!this.s || !this.W) return; const g = this.g, f = this.s.m.freeze, d = this.dpr;
      g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, this.W, this.H);
      const list = (ax, a, b, off, end) => { const o = []; for (let i = a; i < b; i++) { const w = ax.size(i); if (!w) continue; const p = ax.pos(i) + off; if (p > end) break; o.push({ i, p, w }); } return o; };
      const hw = Math.max(46, String(this.rowAt(this.H) + 1).length * 8 + 16); if (hw !== this.hw) { this.hw = hw; this.layout(); }
      const x0 = this.hw + this.fw, y0 = HH + this.fh, R = this.ax.r, C = this.ax.c;
      const rf = list(R, 0, f.r, HH, this.H), rs = list(R, Math.max(f.r, R.at(this.sy + this.fh)), MAX_R, HH - this.sy, this.H), cf = list(C, 0, f.c, this.hw, this.W), cs = list(C, Math.max(f.c, C.at(this.sx + this.fw)), MAX_C, this.hw - this.sx, this.W);
      this.pane(rs, cs, x0, y0, this.W - x0, this.H - y0, this.hw - this.sx, HH - this.sy); if (f.r) this.pane(rf, cs, x0, HH, this.W - x0, this.fh, this.hw - this.sx, HH); if (f.c) this.pane(rs, cf, this.hw, y0, this.fw, this.H - y0, this.hw, HH - this.sy); if (f.r && f.c) this.pane(rf, cf, this.hw, HH, this.fw, this.fh, this.hw, HH);
      g.fillStyle = '#8fa0ba'; if (f.r) g.fillRect(0, y0 - 1, this.W, 1); if (f.c) g.fillRect(x0 - 1, 0, 1, this.H);
      this.heads(cf, rf, this.hw, HH, this.fw, this.fh); this.heads(cs, rs, x0, y0, this.W - x0, this.H - y0);
      g.fillStyle = HDR; g.fillRect(0, 0, this.hw, HH); g.fillStyle = HLINE; g.fillRect(0, HH - 1, this.hw, 1); g.fillRect(this.hw - 1, 0, 1, HH);
      g.beginPath(); g.moveTo(this.hw - 5, HH - 14); g.lineTo(this.hw - 5, HH - 5); g.lineTo(this.hw - 14, HH - 5); g.fillStyle = '#a9b6ca'; g.fill();
    }
    heads(cols, rows, x0, y0, w, h) {
      const g = this.g, q = this.sel, ink = (i, a, b, full) => i >= a && i <= b ? (full ? '#b9c8f3' : HDR_SEL) : HDR; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fc = q.r1 === 0 && q.r2 >= MAX_R - 1, fr = q.c1 === 0 && q.c2 >= MAX_C - 1;
      g.save(); g.beginPath(); g.rect(x0, 0, w, HH); g.clip();
      for (const c of cols) { const on = c.i >= q.c1 && c.i <= q.c2; g.fillStyle = ink(c.i, q.c1, q.c2, fc); g.fillRect(c.p, 0, c.w, HH); g.fillStyle = HLINE; g.fillRect(c.p + c.w - 1, 0, 1, HH); g.fillRect(c.p, HH - 1, c.w, 1); if (on) { g.fillStyle = INK; g.fillRect(c.p, HH - 2, c.w, 2); } g.font = `${on ? 600 : 400} 12px ${XL.FONT}`; g.fillStyle = on ? INK : HTXT; if (c.w > 12) g.fillText(XL.colName(c.i), c.p + c.w / 2, HH / 2); }
      g.restore(); g.save(); g.beginPath(); g.rect(0, y0, this.hw, h); g.clip();
      for (const r of rows) { const on = r.i >= q.r1 && r.i <= q.r2; g.fillStyle = ink(r.i, q.r1, q.r2, fr); g.fillRect(0, r.p, this.hw, r.w); g.fillStyle = HLINE; g.fillRect(0, r.p + r.w - 1, this.hw, 1); g.fillRect(this.hw - 1, r.p, 1, r.w); if (on) { g.fillStyle = INK; g.fillRect(this.hw - 2, r.p, 2, r.w); } g.font = `${on ? 600 : 400} 12px ${XL.FONT}`; const fl = this.s.m.filter; g.fillStyle = on || (fl && Object.keys(fl.ex).length && r.i > fl.r1 && r.i <= fl.r2) ? INK : HTXT; if (r.w > 10) g.fillText(r.i + 1, this.hw / 2, r.p + r.w / 2 + 0.5); }
      g.restore();
    }
    pane(rows, cols, px, py, pw, ph, ox, oy) {
      if (pw <= 0 || ph <= 0) return; const g = this.g, s = this.s, R = this.ax.r, C = this.ax.c;
      g.save(); g.beginPath(); g.rect(px, py, pw, ph); g.clip();
      const box = q => ({ x: ox + C.pos(q.c1), y: oy + R.pos(q.r1), w: C.pos(q.c2 + 1) - C.pos(q.c1), h: R.pos(q.r2 + 1) - R.pos(q.r1) });
      if (s.m.grid) { g.fillStyle = LINE; for (const c of cols) g.fillRect(c.p + c.w - 1, py, 1, ph); for (const r of rows) g.fillRect(px, r.p + r.w - 1, pw, 1); }
      const merges = new Set(), texts = [], borders = [];
      if (rows.length && cols.length) for (const m of s.m.merges) if (m.r1 <= rows[rows.length - 1].i && m.r2 >= rows[0].i && m.c1 <= cols[cols.length - 1].i && m.c2 >= cols[0].i) merges.add(m);
      for (const r of rows) {
        for (const c of cols) {
          if (merges.size && s.mergeAt(r.i, c.i)) { const st = s.style(r.i, c.i); if (st.bt || st.bb || st.bl || st.br) borders.push([st, c.p, r.p, c.w, r.w]); continue; }
          const st = s.style(r.i, c.i); if (st.bg) { g.fillStyle = st.bg; g.fillRect(c.p - 1, r.p - 1, c.w + 1, r.w + 1); }
          if (st.bt || st.bb || st.bl || st.br) borders.push([st, c.p, r.p, c.w, r.w]);
          const x = s.get(r.i, c.i); if (x && x.v !== null && x.v !== undefined && x.v !== '') texts.push([r.i, c.i, x, st, { x: c.p, y: r.p, w: c.w, h: r.w }]);
        }
        if (cols.length) for (let c = cols[0].i - 1, n = 0; c >= 0 && n < 30; c--, n++) { // 왼쪽 화면 밖에서 넘어오는 글자
          const x = s.get(r.i, c); if (!x || x.v == null || x.v === '') continue; if (typeof x.v === 'string' && !s.mergeAt(r.i, c)) texts.push([r.i, c, x, s.style(r.i, c), box({ r1: r.i, r2: r.i, c1: c, c2: c })]); break;
        }
      }
      for (const m of merges) { const b = box(m), st = s.style(m.r1, m.c1); g.fillStyle = st.bg || '#fff'; g.fillRect(b.x, b.y, b.w - 1, b.h - 1); const x = s.get(m.r1, m.c1); if (x && x.v != null && x.v !== '') texts.push([m.r1, m.c1, x, st, b, true]); }
      for (const t of texts) this.text(...t);
      for (const [st, x, y, w, h] of borders) { this.edge(st.bt, x - 1, y - 1, w + 1, 0); this.edge(st.bb, x - 1, y + h - 1, w + 1, 0); this.edge(st.bl, x - 1, y - 1, 0, h + 1); this.edge(st.br, x + w - 1, y - 1, 0, h + 1); }
      const F = s.m.filter; if (F) for (const r of rows) if (r.i === F.r1) for (const c of cols) if (c.i >= F.c1 && c.i <= F.c2) { const x = c.p + c.w - 19, y = r.p + r.w - 20, on = !!F.ex[c.i]; g.fillStyle = on ? INK : '#fff'; g.strokeStyle = on ? INK : '#a9b6ca'; g.lineWidth = 1; g.beginPath(); g.roundRect(x + 0.5, y + 0.5, 15, 15, 3); g.fill(); g.stroke(); g.fillStyle = on ? '#fff' : HTXT; g.beginPath(); if (on) { g.moveTo(x + 4, y + 4); g.lineTo(x + 12, y + 4); g.lineTo(x + 9, y + 8); g.lineTo(x + 9, y + 12); g.lineTo(x + 7, y + 11); g.lineTo(x + 7, y + 8); } else { g.moveTo(x + 4, y + 6); g.lineTo(x + 12, y + 6); g.lineTo(x + 8, y + 11); } g.fill(); }
      // 선택 표시
      const q = this.sel, b = box(q), a = box(this.cellBox(q.r, q.c));
      if (!this.point) {
        if (q.r1 !== q.r2 || q.c1 !== q.c2) { g.fillStyle = 'rgba(43,74,203,.10)'; g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.rect(a.x + a.w, a.y, -a.w, a.h); g.fill('evenodd'); }
        g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(b.x - 0.5, b.y - 0.5, b.w, b.h);
        if (!this.noHandle) { g.fillStyle = '#fff'; g.fillRect(b.x + b.w - 5, b.y + b.h - 5, HANDLE + 2, HANDLE + 2); g.fillStyle = INK; g.fillRect(b.x + b.w - 4, b.y + b.h - 4, HANDLE, HANDLE); }
      }
      const dash = (t, col, p, w = 2) => { const z = box(t); g.setLineDash(p); g.strokeStyle = col; g.lineWidth = w; g.strokeRect(z.x - 0.5, z.y - 0.5, z.w, z.h); g.setLineDash([]); };
      if (this.fillTo) dash(this.fillTo, INK, [3, 3], 1.5); if (this.ants && this.ants.s === s) dash(this.ants.q, INK, [6, 4]);
      for (const t of this.refs) if (t.s === s) { const z = box(t); g.fillStyle = t.color + '18'; g.fillRect(z.x, z.y, z.w, z.h); dash(t, t.color, t.on ? [5, 3] : [], 1.5); }
      g.restore();
    }
    edge(v, x, y, w, h) {
      if (!v) return; const [st, col] = v.split(' '), g = this.g, n = LW[st] || 1; g.fillStyle = col;
      if (st === 'double') { if (w) { g.fillRect(x, y - 1, w, 1); g.fillRect(x, y + 1, w, 1); } else { g.fillRect(x - 1, y, 1, h); g.fillRect(x + 1, y, 1, h); } return; }
      if (/dash|dot|hair/i.test(st)) { g.strokeStyle = col; g.lineWidth = n; g.setLineDash(st === 'dotted' || st === 'hair' ? [1, 2] : [4, 2]); g.beginPath(); g.moveTo(x + (h ? 0.5 : 0), y + (w ? 0.5 : 0)); g.lineTo(x + w + (h ? 0.5 : 0), y + h + (w ? 0.5 : 0)); g.stroke(); g.setLineDash([]); return; }
      const o = Math.floor(n / 2); if (w) g.fillRect(x, y - o, w, n); else g.fillRect(x - o, y, n, h);
    }
    text(r, c, x, st, b, merged) {
      const g = this.g, s = this.s, v = x.v, fx = this.showF && x.f !== undefined, f = fx ? { text: x.f } : XL.formatValue(v, st.nf), num = !fx && typeof v === 'number', al = fx ? 'left' : st.al || (num ? 'right' : typeof v === 'string' ? 'left' : 'center'); let t = f.text; if (!t) return;
      g.font = this.mg.font = XL.fontOf(st); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; const lh = lineH(st), inner = b.w - PAD * 2; let lines = [t], L = b.x, R = b.x + b.w;
      if (st.wr && !num) lines = this.wrap(t, inner, st);
      else {
        let w = g.measureText(t).width;
        if (num && w > inner) {
          if (!st.nf || st.nf === 'General') for (let p = 10; p > 0 && w > inner; p--) { const n = Number(v.toPrecision(p)); if (Math.abs(v) >= 1 && p < Math.floor(Math.log10(Math.abs(v))) + 1) { const e = v.toExponential(Math.max(0, p - 5)).replace(/e([+-])(\d)$/, 'E$10$2').replace('e', 'E'); t = e; } else t = XL.general(n); w = g.measureText(t).width; }
          if (w > inner) t = '#'.repeat(Math.max(1, Math.floor(inner / g.measureText('#').width))); lines = [t];
        } else if (!num && w > inner && !merged) { // 옆 칸이 비어 있으면 넘겨 그린다
          const free = j => j >= 0 && j < MAX_C && !s.hasContent(r, j) && !s.mergeAt(r, j), need = w + PAD * 2 - b.w; let l = al === 'left' ? 0 : al === 'right' ? need : need / 2, z = al === 'right' ? 0 : al === 'left' ? need : need / 2;
          for (let j = c + 1; z > 0 && free(j); j++) { const k = this.ax.c.size(j); R += k; z -= k; } for (let j = c - 1; l > 0 && free(j); j--) { const k = this.ax.c.size(j); L -= k; l -= k; }
          if (/\n/.test(t)) lines = [t.replace(/\n/g, ' ')];
        }
      }
      const fc = s.m.filter && r === s.m.filter.r1 && c >= s.m.filter.c1 && c <= s.m.filter.c2 && al !== 'left' ? 18 : 0, H = lines.length * lh, va = st.va || 'bottom', top = va === 'top' ? b.y + 2 : va === 'middle' ? b.y + (b.h - H) / 2 : Math.max(b.y + 1, b.y + b.h - H - 2);
      g.save(); g.beginPath(); g.rect(L, b.y, R - L - 1, b.h); g.clip(); g.fillStyle = f.color || st.fc || (v instanceof XL.Err ? '#b3261e' : TXT);
      lines.forEach((ln, i) => {
        const y = top + i * lh; if (y > b.y + b.h) return; const w = g.measureText(ln).width, X = al === 'right' ? b.x + b.w - PAD - w - fc : al === 'center' ? b.x + (b.w - w) / 2 : b.x + PAD, base = y + lh * 0.77; g.fillText(ln, X, base);
        if (st.u) g.fillRect(X, base + 2, w, 1); if (st.st) g.fillRect(X, base - lh * 0.24, w, 1);
      });
      g.restore();
    }
  }
  XL.Grid = Grid; XL.HDR_H = HH;
})(globalThis.XL = globalThis.XL || {});
