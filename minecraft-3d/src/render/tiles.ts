import { TILES } from '../data/tiles';
import { mix, Px, rgb, shade, type RGB } from './pixels';

type Paint = (p: Px) => void;
const DIRT = '#8a6242', STONE = '#828282';
const GREENS = ['#6fae45', '#569a3c', '#93a94e'];

const stone = (p: Px): Px => p.each((x, y) => {
  const v = p.blot(x, y * 1.0, 4) * 0.6 + p.blot(x * 0.5, y, 2, 3) * 0.4;
  return shade(STONE, 0.86 + Math.round(v * 5) * 0.055);
});
const ore = (c: string, hi: string): Paint => (p) => {
  stone(p);
  for (const [x, y, w] of [[2, 3, 3], [9, 2, 3], [6, 7, 3], [12, 8, 2], [3, 11, 3], [10, 12, 3]]) {
    for (let k = 0; k < w * 2 + 1; k++) {
      const a = x + Math.floor(p.r() * w), b = y + Math.floor(p.r() * 2.6);
      p.set(a, b, shade(c, 0.8 + p.r() * 0.4));
      p.set(a + 1, b + 1, shade(STONE, 0.62));
    }
    p.set(x + 1, y, hi);
  }
};
const cobble = (p: Px, moss = false): void => {
  const pts: [number, number, number][] = [[2, 2, 1.05], [8, 1, 0.92], [13, 3, 1.1], [4, 7, 0.95], [10, 7, 1.08], [15, 9, 0.9], [1, 12, 1.1], [7, 13, 1], [12, 13, 0.94]];
  p.each((x, y) => {
    let a = 99, b = 99, k = 1;
    for (const [i, j, s] of pts) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
      const d = Math.hypot(x - i - ox, (y - j - oy) * 1.15);
      if (d < a) { b = a; a = d; k = s; } else if (d < b) b = d;
    }
    const edge = b - a < 1.05;
    const g = moss && (p.blot(x, y, 4, 9) > 0.52);
    const base = g ? mix(STONE, '#5b7a3a', 0.75) : rgb(STONE);
    return shade(base, edge ? 0.58 : k * (0.98 + (p.r() - 0.5) * 0.14 + (2.5 - a) * 0.035));
  });
};
const planks = (c: string): Paint => (p) => p.each((x, y) => {
  const row = y >> 2, off = [3, 11, 6, 14][row];
  const line = y % 4 === 3, joint = x === off;
  const g = p.blot(x * 0.35, y * 3, 2, row) * 0.18 + (p.r() - 0.5) * 0.05;
  return shade(c, line ? 0.66 : joint ? 0.74 : 0.93 + g);
});
const bark = (c: string, d: string): Paint => (p) => p.each((x, y) => {
  const v = p.blot(x * 2.4, y * 0.5, 2.5) * 0.7 + p.r() * 0.3;
  return v > 0.62 ? shade(d, 0.9 + p.r() * 0.2) : shade(c, 0.86 + v * 0.35);
});
const rings = (b: string, c: string): Paint => (p) => p.each((x, y) => {
  const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
  if (d > 7) return shade(b, 0.85 + p.r() * 0.25);
  return shade(c, (Math.round(d) % 2 ? 0.84 : 1.02) + (p.r() - 0.5) * 0.08);
});
const leaves = (c: string, holes = 0.11): Paint => (p) => p.each((x, y) => {
  const v = p.blot(x, y, 3) * 0.5 + p.r() * 0.5;
  if (v < holes) return null;
  return shade(c, 0.58 + Math.round(v * 5) * 0.13);
});
const wool = (c: string): Paint => (p) => p.each((x, y) => shade(c, 0.9 + p.blot(x, y, 2.6) * 0.14 + ((x + y * 3) % 5 === 0 ? -0.05 : 0)));
const metal = (c: string): Paint => (p) => p.each((x, y) => {
  if (x === 0 || y === 0) return shade(c, 1.12);
  if (x === 15 || y === 15) return shade(c, 0.66);
  return shade(c, y % 5 === 4 ? 0.86 : 0.97 + ((x + y) % 7 === 0 ? 0.07 : 0));
});
const brick = (c: string, m: string, h = 4, w = 8): Paint => (p) => p.each((x, y) => {
  const row = Math.floor(y / h), ox = row % 2 ? w / 2 : 0;
  if (y % h === h - 1 || (x + ox) % w === w - 1) return shade(m, 0.95 + p.r() * 0.1);
  const k = p.blot(((x + ox) / w) | 0, row, 1, 5) * 0.16;
  return shade(c, 0.9 + k + ((y % h === 0) ? 0.07 : 0) + (p.r() - 0.5) * 0.07);
});
const flower = (petal: string, mid: string): Paint => (p) => {
  p.line(7, 15, 7, 8, '#3f7d2b').line(8, 15, 8, 9, '#356a24').set(6, 12, '#4c9333').set(5, 11, '#4c9333').set(9, 13, '#4c9333').set(10, 12, '#4c9333');
  p.disc(7.5, 5.5, 2.6, 2.6, petal).disc(7.5, 5.5, 1.1, 1.1, mid);
  p.set(6, 3, shade(petal, 1.2)).set(9, 7, shade(petal, 0.75)).set(5, 6, shade(petal, 1.15));
};
const mushroom = (cap: string, spots: boolean): Paint => (p) => {
  p.rect(7, 10, 2, 6, '#d9cdb8').set(8, 12, '#b8aa92').set(8, 14, '#b8aa92');
  p.disc(7.5, 9, 4.6, 3.6, cap).rect(0, 11, 7, 2, cap).rect(9, 11, 7, 2, cap);
  p.each((x, y) => (y >= 11 && y < 13 && (x < 3 || x > 12) ? '#000000' : null));
  for (let y = 11; y < 13; y++) for (let x = 0; x < 16; x++) if (x < 7 || x > 8) p.set(x, y, '#000000', 0);
  p.set(5, 7, shade(cap, 1.25));
  if (spots) p.set(6, 7, '#fff').set(9, 8, '#fff').set(4, 9, '#fff').set(11, 9, '#fff').set(8, 6, '#fff');
};
const sapling = (c: string): Paint => (p) => {
  p.line(7, 15, 7, 9, '#6b4a2a').line(8, 15, 8, 10, '#573b20');
  p.each((x, y) => (Math.hypot(x - 7.5, (y - 6) * 1.1) < 4.6 && p.r() > 0.2 ? shade(c, 0.65 + p.r() * 0.6) : null));
};
const crop = (h: number, c: string, tip: string): Paint => (p) => {
  for (let x = 1; x < 16; x += 2) {
    const t = 16 - h + Math.floor(p.r() * 3);
    for (let y = t; y < 16; y++) p.set(x, y, shade(y < t + 4 && h > 9 ? tip : c, 0.8 + p.r() * 0.35));
    if (h > 5) p.set(x + 1, t + 3 + Math.floor(p.r() * 3), shade(c, 0.75));
    if (h > 12) p.set(x - 1, t + 1, tip).set(x + 1, t + 2, shade(tip, 0.8));
  }
};
const furnace = (front: number): Paint => (p) => {
  cobble(p);
  p.each((x, y) => (x === 0 || y === 0 ? shade(p.get(x, y), 1.18) : x === 15 || y === 15 ? shade(p.get(x, y), 0.68) : null));
  if (!front) return;
  p.rect(3, 2, 10, 3, '#3c3c3c').rect(4, 3, 8, 1, '#1d1d1d');
  p.rect(3, 8, 10, 6, '#2a2a2a').rect(4, 9, 8, 5, '#141414');
  if (front > 1) for (let x = 4; x < 12; x++) {
    const h = 2 + Math.floor(p.r() * 3);
    for (let y = 14 - h; y < 14; y++) p.set(x, y, y === 14 - h ? '#ffe27a' : y < 13 ? '#ff9a2e' : '#e2500f');
  }
};
const chest = (kind: 'top' | 'side' | 'front'): Paint => (p) => {
  planks('#a0702f')(p);
  p.each((x, y) => (x < 1 || x > 14 || y < 1 || y > 14 ? '#5b3c14' : x < 2 || y < 2 ? shade(p.get(x, y), 1.12) : null));
  if (kind !== 'top') p.rect(1, 6, 14, 1, '#4a300f');
  if (kind === 'front') p.rect(6, 5, 4, 5, '#3a3a3a').rect(7, 5, 2, 4, '#d9d9d9').set(8, 8, '#8c8c8c');
};
const door = (top: boolean): Paint => (p) => {
  planks('#a27a44')(p);
  p.each((x, y) => (x === 0 || x === 15 || (top ? y === 0 : y === 15) ? '#64461f' : null));
  if (top) for (const [x, y] of [[3, 3], [9, 3], [3, 9], [9, 9]]) p.rect(x - 1, y - 1, 6, 6, '#6b4c22').rect(x, y, 4, 4, '#a9d3e6').set(x, y, '#e2f4fb').set(x + 1, y + 1, '#cfeaf6');
  else {
    p.rect(2, 2, 5, 11, '#8a6534').rect(9, 2, 5, 11, '#8a6534').rect(3, 3, 3, 9, '#b0874e').rect(10, 3, 3, 9, '#b0874e');
    p.rect(12, 0, 2, 2, '#3b3b3b').set(12, 0, '#777777');
  }
};
const bed = (kind: 'foot' | 'head' | 'side'): Paint => (p) => {
  const R = '#a92f2f';
  if (kind === 'side') {
    p.rect(0, 7, 16, 3, R).rect(0, 10, 16, 3, '#9b7440').rect(0, 13, 3, 3, '#7a5a30').rect(13, 13, 3, 3, '#7a5a30').rect(0, 12, 16, 1, '#6b4e28').dust(0.06);
    return;
  }
  wool(R)(p);
  if (kind === 'head') p.rect(0, 0, 16, 9, '#e8e4dc').rect(1, 1, 14, 6, '#ffffff').rect(1, 7, 14, 1, '#cfc9be').rect(0, 9, 16, 1, '#8a2424').dust(0.03);
  p.each((x) => (x === 0 || x === 15 ? shade(p.get(x, 8), 0.75) : null));
};
const pumpkin = (face: boolean): Paint => (p) => {
  p.each((x, y) => shade('#e08a1e', 0.72 + Math.abs(Math.sin((x + 0.5) * 0.79)) * 0.36 + (p.r() - 0.5) * 0.06 - (y > 13 ? 0.12 : 0)));
  if (!face) return;
  const f = '#fff27a', d = '#7a3b06';
  for (const ox of [3, 10]) p.rect(ox, 5, 3, 3, d).rect(ox + 1, 5, 2, 2, f);
  p.rect(3, 10, 10, 3, d).rect(4, 10, 8, 2, f).set(6, 10, d).set(9, 11, d);
};
const farm = (wet: boolean): Paint => (p) => p.each((x, y) => shade(wet ? '#5a3a22' : DIRT, (y % 4 === 0 ? 0.62 : y % 4 === 1 ? 1.08 : 0.9) + (p.r() - 0.5) * 0.14 + p.blot(x, y, 4) * 0.08));
const snowSide: Paint = (p) => {
  p.grain(DIRT, 0.2);
  p.each((x, y) => (y < 3 + Math.floor(p.blot(x, 0, 2.3) * 3.4) ? shade('#f2f8fb', 0.95 + p.r() * 0.05) : null));
};
const grassSide = (c: string): Paint => (p) => {
  p.grain(DIRT, 0.2);
  p.each((x, y) => (y < 2 + Math.floor(p.blot(x, 0, 2) * 4 + p.r() * 0.8) ? shade(c, 0.78 + p.r() * 0.34) : null));
};

const PAINT: Record<string, Paint> = {
  stone, dirt: (p) => p.grain(DIRT, 0.24), cobble: (p) => cobble(p), mossy: (p) => cobble(p, true),
  grass_top: (p) => p.grain(GREENS[0], 0.2, 3), grass_top_1: (p) => p.grain(GREENS[1], 0.22, 3), grass_top_2: (p) => p.grain(GREENS[2], 0.18, 3),
  grass_side: grassSide(GREENS[0]), grass_side_1: grassSide(GREENS[1]), grass_side_2: grassSide(GREENS[2]),
  planks: planks('#b08a55'), birch_planks: planks('#d3c28c'), spruce_planks: planks('#7e5c37'),
  bedrock: (p) => p.each((x, y) => shade('#5a5a5a', 0.4 + Math.round((p.blot(x, y, 3) * 0.7 + p.r() * 0.3) * 4) * 0.27)),
  water: (p) => p.grain('#3a6fd8', 0.08), lava: (p) => p.grain('#e2641a', 0.2),
  sand: (p) => p.grain('#ddd09c', 0.09, 3), gravel: (p) => p.each((x, y) => {
    const v = p.blot(x, y, 2) * 0.6 + p.r() * 0.4;
    return v > 0.72 ? '#a09a96' : v > 0.5 ? '#857f7c' : v > 0.3 ? '#746b66' : '#5c5653';
  }),
  gold_ore: ore('#f6d338', '#fff6a8'), iron_ore: ore('#d8a887', '#f4d6c0'), coal_ore: ore('#2c2c2c', '#565656'), diamond_ore: ore('#4fe0da', '#d2fffb'),
  log: bark('#7a5c36', '#4d381f'), log_top: rings('#6b5030', '#b8945c'),
  spruce_log: bark('#4f3720', '#2e1f11'), spruce_top: rings('#45301b', '#8a683e'),
  birch_log: (p) => {
    p.grain('#dedbd2', 0.06, 5);
    for (let k = 0; k < 9; k++) {
      const x = Math.floor(p.r() * 15), y = Math.floor(p.r() * 16), w = 2 + Math.floor(p.r() * 4);
      for (let i = 0; i < w; i++) p.set((x + i) % 16, y, shade('#3b3833', 0.8 + p.r() * 0.6));
    }
  },
  birch_top: rings('#cfcabd', '#c9b482'),
  leaves: leaves('#4c8a2f'), birch_leaves: leaves('#6f9e42'), spruce_leaves: leaves('#3a6a45', 0.09),
  glass: (p) => {
    p.each((x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? (x === 0 || y === 0 ? '#eaf7fb' : '#9cc3cf') : null));
    for (const [x, y, n] of [[3, 6, 4], [4, 7, 3], [10, 13, 3], [9, 12, 4]]) for (let i = 0; i < n; i++) p.set(x + i, y - i, '#e4f6fc');
  },
  sandstone: (p) => {
    p.grain('#d9ca93', 0.06, 5);
    p.each((x, y) => (y === 0 || y === 15 ? '#b8a86f' : y === 4 || y === 10 ? shade('#c4b47c', 0.95 + p.r() * 0.1) : y === 1 ? '#e9dcab' : null));
  },
  sandstone_top: (p) => p.grain('#dccf9a', 0.05, 5),
  snow: (p) => p.grain('#f3f8fb', 0.035, 4), snow_side: snowSide,
  ice: (p) => {
    p.each((x, y) => shade('#8db8f5', 0.92 + p.blot(x, y, 5) * 0.16));
    p.line(2, 5, 7, 1, '#c3dcff').line(8, 13, 13, 8, '#c3dcff').line(4, 12, 6, 10, '#aecfff');
    for (let i = 3; i < p.d.length; i += 4) p.d[i] = 185;
  },
  cactus: (p) => {
    p.each((x) => shade('#4e8a33', x % 4 === 1 ? 0.72 : x % 4 === 3 ? 1.12 : 0.95));
    for (let y = 1; y < 16; y += 4) for (let x = 1 + ((y >> 2) % 2) * 2; x < 16; x += 4) p.set(x, y, '#e6e8c0');
  },
  cactus_top: (p) => p.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return shade('#5b9a3d', d > 6.6 ? 0.7 : d < 2.4 ? 1.25 : 0.95 + ((x + y) % 3 ? 0 : 0.08)); }),
  tall_grass: (p) => {
    for (let k = 0; k < 11; k++) {
      let x = 1 + k * 1.35;
      const h = 6 + Math.floor(p.r() * 8), lean = (p.r() - 0.5) * 0.5, c = shade('#66a340', 0.7 + p.r() * 0.5);
      for (let y = 15; y > 15 - h; y--) { p.set(x, y, c); x += lean; }
    }
  },
  dead_bush: (p) => {
    const c = '#8a6330';
    p.line(7, 15, 7, 9, c).line(7, 11, 3, 6, c).line(7, 10, 11, 5, c).line(8, 13, 12, 10, c).line(6, 13, 3, 11, c).line(5, 8, 5, 4, c).line(10, 6, 13, 6, shade(c, 0.8)).line(7, 9, 8, 4, shade(c, 0.85));
  },
  dandelion: flower('#f7d733', '#e0a31c'), poppy: flower('#d8322a', '#2b1512'),
  red_mushroom: mushroom('#c9302a', true), brown_mushroom: mushroom('#8f6a4c', false),
  torch: (p) => {
    p.rect(7, 8, 2, 8, '#8a6336').rect(8, 8, 1, 8, '#6c4b26').rect(7, 6, 2, 2, '#ffd84a').set(7, 6, '#fff8d0').set(8, 7, '#ff9a24');
  },
  table_top: (p) => {
    planks('#a9804a')(p);
    p.each((x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? '#5e4320' : x === 5 || x === 10 || y === 5 || y === 10 ? '#7a5a30' : null));
  },
  table_side: (p) => {
    planks('#b08a55')(p);
    p.rect(0, 0, 16, 3, '#7a5a30').rect(0, 0, 16, 1, '#c29a62').rect(0, 3, 2, 13, '#7a5a30').rect(14, 3, 2, 13, '#7a5a30');
    p.line(4, 12, 8, 6, '#6b4a26').rect(7, 5, 4, 2, '#c4c4c4').set(10, 7, '#8f8f8f').line(11, 13, 12, 8, '#c4c4c4').line(12, 13, 13, 9, '#8f8f8f');
  },
  furnace_top: furnace(0), furnace_side: furnace(0), furnace_front: furnace(1), furnace_lit: furnace(2),
  chest_top: chest('top'), chest_side: chest('side'), chest_front: chest('front'),
  wool: wool('#eef0f0'), red_wool: wool('#b23530'), yellow_wool: wool('#eec32e'),
  bricks: brick('#a65345', '#b9aba2'), stone_bricks: (p) => {
    brick('#858585', '#565656', 8, 16)(p);
    p.each((x, y) => (y % 8 === 0 && p.r() > 0.3 ? shade(p.get(x, y), 1.1) : null));
  },
  obsidian: (p) => p.each((x, y) => { const v = p.blot(x, y, 3) * 0.6 + p.r() * 0.4; return v > 0.68 ? '#4b3573' : v > 0.42 ? '#1e1530' : '#120c1d'; }),
  coal_block: (p) => p.grain('#232323', 0.4, 3), iron_block: metal('#dcdcdc'), gold_block: metal('#f6d23e'), diamond_block: metal('#66e3dc'),
  bookshelf: (p) => {
    planks('#b08a55')(p);
    const cs = ['#a33a2e', '#3a5fa3', '#4d8a3b', '#7c4a96', '#b8862e', '#8a8a8a'];
    for (const y of [1, 9]) {
      p.rect(0, y, 16, 6, '#3a2a14');
      for (let x = 0; x < 16; x += 2) {
        const c = cs[Math.floor(p.r() * cs.length)], h = 4 + Math.floor(p.r() * 3);
        p.rect(x, y + 6 - h, 2, h, c).rect(x + 1, y + 6 - h, 1, h, shade(c, 0.7)).set(x, y + 8 - h, '#ead9a0');
      }
    }
  },
  pumpkin_top: (p) => {
    p.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5), a = Math.atan2(y - 7.5, x - 7.5); return shade('#e08a1e', 0.86 + Math.abs(Math.sin(a * 4)) * 0.2 - (d > 7.6 ? 0.14 : 0)); });
    p.rect(6, 6, 3, 3, '#5e7a2a').set(7, 7, '#7d9c3b');
  },
  pumpkin_side: pumpkin(false), jack: pumpkin(true),
  tnt_side: (p) => {
    p.each((x, y) => shade('#cf3a2b', (x % 4 === 3 ? 0.7 : 1) + (y === 0 ? 0.1 : 0)));
    p.rect(0, 5, 16, 6, '#ece6da');
    p.art(['###.#..#.###', '.#..##.#..#.', '.#..#.##..#.', '.#..#..#..#.'], { '#': '#26221d' }, 2, 6);
  },
  tnt_top: (p) => { p.each((x, y) => ((x >> 2) + (y >> 2)) % 2 ? '#b83226' : '#d8483a'); p.rect(6, 6, 4, 4, '#ece6da').rect(7, 7, 2, 2, '#39332b'); },
  tnt_bottom: (p) => { p.each((x, y) => ((x >> 2) + (y >> 2)) % 2 ? '#a42b20' : '#c23b2e'); },
  farmland: farm(false), farmland_wet: farm(true),
  wheat0: crop(4, '#4fa03a', '#4fa03a'), wheat1: crop(8, '#5fa53a', '#7bb045'), wheat2: crop(12, '#8aa83e', '#a9b04a'), wheat3: crop(15, '#c2a242', '#e6c65a'),
  bed_foot: bed('foot'), bed_head: bed('head'), bed_side: bed('side'),
  door_bottom: door(false), door_top: door(true),
  ladder: (p) => {
    for (const x of [2, 12]) p.rect(x, 0, 2, 16, '#a27a44').rect(x + 1, 0, 1, 16, '#7a5a30');
    for (const y of [1, 5, 9, 13]) p.rect(1, y, 14, 2, '#b58c52').rect(1, y + 1, 14, 1, '#7f5f34');
  },
  crystal: (p) => {
    p.each((x, y) => shade('#5fd0e6', 0.72 + p.blot(x, y, 4) * 0.4));
    for (const [x, y] of [[2, 3], [9, 1], [5, 9], [12, 10], [8, 13]]) p.line(x, y, x + 2, y + 3, '#e8ffff').line(x + 1, y, x + 3, y + 3, '#a9f2ff').set(x + 1, y + 1, '#ffffff');
  },
  clay: (p) => p.grain('#9fa5b3', 0.06, 4),
  spawner: (p) => {
    p.each((x, y) => (x % 5 === 0 || y % 5 === 0 ? shade('#2c4550', 0.8 + p.r() * 0.5) : null));
  },
  sapling: sapling('#4c8a2f'), birch_sapling: sapling('#86b558'), spruce_sapling: sapling('#33603d'),
};

const CRACKS: [number, number, number, number][] = [[8, 8, 11, 4], [8, 8, 4, 10], [11, 4, 13, 1], [8, 8, 12, 12], [4, 10, 1, 9], [4, 10, 5, 15], [12, 12, 15, 11], [11, 4, 6, 1], [12, 12, 11, 15], [6, 1, 2, 3]];

export function paintTile(name: string): Px {
  const p = new Px(name);
  if (name.startsWith('crack')) {
    const n = +name.slice(5);
    CRACKS.slice(0, n + 1).forEach(([a, b, c, d]) => p.line(a, b, c, d, '#101010'));
    for (let i = 3; i < p.d.length; i += 4) if (p.d[i]) p.d[i] = 170;
    return p;
  }
  const f = PAINT[name];
  if (!f) throw new Error('그리는 법이 없는 그림: ' + name);
  f(p);
  return p;
}
export const paintAll = (): Px[] => TILES.map(paintTile);

/** 물과 용암: 64픽셀(4칸) 그림의 한 장면. t는 0..1로 순환한다 */
export function paintLiquid(p: Px, lava: boolean, t: number): void {
  const T = Math.PI * 2;
  const a: RGB = rgb(lava ? '#c93a08' : '#2b5fc4'), b: RGB = rgb(lava ? '#ffb52e' : '#5c93ee');
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    // 가장자리가 이어지도록 64의 약수 주기만 쓴다
    const X = (x / 64) * T, Y = (y / 64) * T, w = t * T;
    let v = Math.sin(X * 2 + Math.sin(Y * 3 + w) * 1.4 + w) + Math.sin(Y * 4 + Math.sin(X * 2 - w) * 1.6) + Math.sin((X + Y) * 3 - w) * 0.6;
    v = Math.round(((v + 2.6) / 5.2) * (lava ? 6 : 5)) / (lava ? 6 : 5);
    p.set(x, y, mix(a, b, lava ? v * v : v * 0.75), lava ? 255 : 176);
  }
}
