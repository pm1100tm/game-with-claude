import { describe, expect, it } from 'vitest';
import { H, SEA, VOL } from '../src/core/const';
import { mulberry } from '../src/core/rng';
import { B, isLeaves, isLog } from '../src/data/blocks';
import { Chunk } from '../src/world/chunk';
import { Fluids } from '../src/world/fluids';
import { Generator } from '../src/world/generator';
import { initLight } from '../src/world/light';
import { buildMesh, padInput } from '../src/world/mesher';
import { boxFree, moveBox, type Body } from '../src/world/physics';
import { raycast } from '../src/world/raycast';
import { World } from '../src/world/world';

/** 높이 y까지 돌로 채운 평평한 월드 */
export function flat(r = 1, y = 10): World {
  const w = new World(1);
  for (let cx = -r; cx <= r; cx++) for (let cz = -r; cz <= r; cz++) {
    const c = new Chunk(cx, cz);
    c.blocks.fill(B.STONE, 0, (y + 1) << 8);
    c.top = y;
    initLight(c.blocks, c.light);
    w.add(c);
  }
  return w;
}
const lights = (w: World): string => [...w.chunks.values()].map((c) => c.light.join()).join('|');
/** 지금 블록 상태에서 처음부터 다시 계산한 빛 */
function relit(w: World): World {
  const n = new World(1);
  for (const c of w.chunks.values()) {
    const k = new Chunk(c.cx, c.cz, c.blocks.slice(), c.meta.slice());
    initLight(k.blocks, k.light);
    n.add(k);
  }
  return n;
}

describe('생성', () => {
  it('같은 시드는 같은 청크를 만든다', () => {
    const a = new Generator(42).chunk(3, -2), b = new Generator(42).chunk(3, -2), c = new Generator(43).chunk(3, -2);
    expect(a.blocks.join()).toBe(b.blocks.join());
    expect(a.blocks.join()).not.toBe(c.blocks.join());
  });
  it('나무가 청크 경계에서 잘리지 않는다: 모든 잎은 6칸 안에 원목이 있다', () => {
    const g = new Generator(7), w = new World(7);
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) {
      const o = g.chunk(x, z);
      w.chunks.set((x + 0x100000) * 0x200000 + (z + 0x100000), new Chunk(x, z, o.blocks, o.meta));
    }
    let leaves = 0, orphan = 0;
    for (let x = -36; x < 36; x++) for (let z = -36; z < 36; z++) for (let y = SEA; y < H - 10; y++) {
      if (!isLeaves(w.get(x, y, z))) continue;
      leaves++;
      let ok = false;
      for (let a = -2; a <= 2 && !ok; a++) for (let b = -2; b <= 2 && !ok; b++) for (let c = -3; c <= 3 && !ok; c++) ok = isLog(w.get(x + a, y + c, z + b));
      if (!ok) orphan++;
    }
    expect(leaves).toBeGreaterThan(50);
    expect(orphan).toBe(0);
  });
  it('광석이 깊이에 맞게 있고 바닥은 기반암이다', () => {
    const g = new Generator(99);
    const n: Record<number, number> = {};
    let diaMax = 0;
    for (let x = 0; x < 8; x++) for (let z = 0; z < 8; z++) {
      const { blocks } = g.chunk(x, z);
      for (let i = 0; i < 256; i++) expect(blocks[i]).toBe(B.BEDROCK);
      for (let i = 0; i < VOL; i++) {
        n[blocks[i]] = (n[blocks[i]] ?? 0) + 1;
        if (blocks[i] === B.DIAMOND_ORE) diaMax = Math.max(diaMax, i >> 8);
      }
    }
    expect(n[B.COAL_ORE]).toBeGreaterThan(n[B.IRON_ORE]);
    expect(n[B.IRON_ORE]).toBeGreaterThan(n[B.GOLD_ORE]);
    expect(n[B.GOLD_ORE]).toBeGreaterThan(n[B.DIAMOND_ORE]);
    expect(n[B.DIAMOND_ORE] / 64).toBeGreaterThan(1);
    expect(diaMax).toBeLessThan(24);
  });
});

describe('조명', () => {
  it('횃불을 놓았다 지우면 청크 경계에서도 처음과 똑같다', () => {
    const w = flat();
    const before = lights(w);
    w.set(0, 11, 0, B.TORCH);
    expect(w.light(0, 11, 0) & 15).toBe(14);
    expect(w.light(-1, 11, 0) & 15).toBe(13);
    expect(w.light(-5, 11, -3) & 15).toBe(6);
    w.set(0, 11, 0, B.AIR);
    expect(lights(w)).toBe(before);
  });
  it('지붕을 덮으면 어두워지고 걷으면 되돌아온다', () => {
    const w = flat();
    const before = lights(w);
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) w.set(x, 14, z, B.STONE);
    expect(w.light(0, 13, 0) >> 4).toBeLessThan(13);
    expect(w.light(0, 13, 0) >> 4).toBeGreaterThan(8);
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) w.set(x, 14, z, B.AIR);
    expect(lights(w)).toBe(before);
  });
  it('아무렇게나 400번 고쳐도 처음부터 계산한 빛과 같다', () => {
    const w = flat();
    const r = mulberry(5);
    const pick = [B.STONE, B.AIR, B.AIR, B.TORCH, B.LEAVES, B.WATER, B.CRYSTAL, B.GLASS, B.JACK];
    for (let i = 0; i < 400; i++) w.set(Math.floor(r() * 24) - 12, 6 + Math.floor(r() * 12), Math.floor(r() * 24) - 12, pick[Math.floor(r() * pick.length)]);
    expect(lights(w)).toBe(lights(relit(w)));
  });
});

describe('메시', () => {
  const empty = (): World => {
    const w = flat(1, 0);
    for (const c of w.chunks.values()) { c.blocks.fill(B.AIR); initLight(c.blocks, c.light); }
    return w;
  };
  it('공중의 블록 하나는 6면, 붙은 둘은 10면', () => {
    const w = empty();
    w.set(5, 20, 5, B.STONE);
    expect(buildMesh(padInput(w, 0, 0)).solid.quads).toBe(6);
    w.set(6, 20, 5, B.STONE);
    expect(buildMesh(padInput(w, 0, 0)).solid.quads).toBe(10);
  });
  it('청크 경계에서 이웃 블록이 면을 가리고, 이웃이 바뀌면 다시 그리게 한다', () => {
    const w = empty();
    w.set(15, 20, 5, B.STONE);
    w.set(16, 20, 5, B.STONE);
    expect(buildMesh(padInput(w, 0, 0)).solid.quads).toBe(5);
    for (const c of w.chunks.values()) c.dirty = false;
    w.set(16, 20, 5, B.AIR);
    expect(w.chunk(0, 0)!.dirty).toBe(true);
    expect(buildMesh(padInput(w, 0, 0)).solid.quads).toBe(6);
  });
  it('모든 면은 바깥에서 볼 때 반시계 방향이다', () => {
    const w = empty();
    w.set(5, 20, 5, B.STONE);
    const { pos, cy } = buildMesh(padInput(w, 0, 0)).solid;
    const mid0 = [-2.5, 20.5 - cy, -2.5];
    for (let q = 0; q < 6; q++) {
      const p = (k: number): number[] => [0, 1, 2].map((a) => pos[(q * 4 + k) * 3 + a]);
      const [a, b, c] = [p(0), p(1), p(2)];
      const u = b.map((v, i) => v - a[i]), v = c.map((k, i) => k - a[i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const mid = a.map((k, i) => (k + c[i]) / 2 - mid0[i]);
      expect(n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2]).toBeGreaterThan(0);
    }
  });
});

describe('액체', () => {
  const run = (w: World): Fluids => {
    const f = new Fluids(w);
    w.onChange = (x, y, z) => f.wake(x, y, z);
    return f;
  };
  it('물은 평지에서 7칸 퍼지고 원천을 없애면 마른다', () => {
    const w = flat();
    const f = run(w);
    w.set(0, 11, 0, B.WATER);
    for (let i = 0; i < 200; i++) f.tick();
    expect(w.get(7, 11, 0)).toBe(B.WATER);
    expect(w.get(8, 11, 0)).toBe(B.AIR);
    expect(w.get(4, 11, 3)).toBe(B.WATER);
    w.set(0, 11, 0, B.AIR);
    for (let i = 0; i < 600; i++) f.tick();
    for (let x = -8; x <= 8; x++) for (let z = -8; z <= 8; z++) expect(w.get(x, 11, z)).toBe(B.AIR);
    expect(f.pending).toBe(0);
  });
  it('물은 구멍으로 떨어지고, 원천 둘 사이는 원천이 된다', () => {
    const w = flat();
    const f = run(w);
    for (let y = 8; y <= 10; y++) w.set(2, y, 0, B.AIR);
    w.set(0, 11, 0, B.WATER);
    for (let i = 0; i < 200; i++) f.tick();
    expect(w.get(2, 8, 0)).toBe(B.WATER);
    w.set(-8, 11, -8, B.WATER);
    w.set(-10, 11, -8, B.WATER);
    for (let i = 0; i < 60; i++) f.tick();
    expect(w.meta(-9, 11, -8)).toBe(0);
    expect(w.get(-9, 11, -8)).toBe(B.WATER);
  });
  it('용암 원천은 물을 만나 흑요석이 된다', () => {
    const w = flat();
    const f = run(w);
    w.set(3, 11, 0, B.LAVA);
    w.set(0, 11, 0, B.WATER);
    for (let i = 0; i < 60; i++) f.tick();
    expect(w.get(3, 11, 0)).toBe(B.OBSIDIAN);
  });
});

describe('물리', () => {
  const body = (x: number, y: number, z: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, w: 0.6, h: 1.8, ground: false, wall: false });
  it('벽을 뚫지 않고 반블록은 걸어 올라간다', () => {
    const w = flat();
    w.set(3, 11, 0, B.STONE);
    w.set(3, 12, 0, B.STONE);
    const b = body(0.5, 11, 0.5);
    for (let i = 0; i < 60; i++) moveBox(w, b, 0.1, -0.05, 0, 0.6);
    expect(b.x).toBeCloseTo(2.7, 3);
    expect(b.y).toBeCloseTo(11, 3);
    w.set(-2, 11, 0, B.PLANK_SLAB, 0);
    for (let i = 0; i < 48; i++) moveBox(w, b, -0.1, -0.05, 0, 0.6);
    expect(b.y).toBeCloseTo(11.5, 3);
    expect(b.wall).toBe(false);
  });
  it('불러오지 않은 청크는 벽으로 본다', () => {
    const w = flat(0);
    const b = body(15, 11, 8);
    for (let i = 0; i < 60; i++) moveBox(w, b, 0.2, -0.05, 0, 0.6);
    expect(b.x).toBeLessThan(16);
    expect(boxFree(w, 8, 11, 8, 0.6, 1.8)).toBe(true);
    expect(boxFree(w, 8, 10.5, 8, 0.6, 1.8)).toBe(false);
  });
  it('시선은 가장 가까운 블록의 면을 맞힌다', () => {
    const w = flat();
    w.set(4, 12, 0, B.STONE);
    const h = raycast(w, 0.5, 12.5, 0.5, 1, 0, 0, 6)!;
    expect([h.x, h.y, h.z, h.nx]).toEqual([4, 12, 0, -1]);
    expect(raycast(w, 0.5, 12.5, 0.5, 1, 0, 0, 3)).toBeNull();
    const d = raycast(w, 0.5, 12.5, 0.5, 0, -1, 0, 6)!;
    expect([d.y, d.ny]).toEqual([10, 1]);
    w.set(2, 12, 0, B.PLANK_SLAB, 0);
    expect(raycast(w, 0.5, 12.7, 0.5, 1, 0, 0, 6)!.x).toBe(4);
  });
});

it('청크 하나를 만드는 시간', () => {
  const g = new Generator(5);
  g.chunk(0, 0);
  const t = performance.now();
  const w = new World(5);
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) {
    const o = g.chunk(x, z), l = new Uint8Array(VOL);
    initLight(o.blocks, l);
    w.add(new Chunk(x, z, o.blocks, o.meta, l, o.biome));
  }
  const a = performance.now();
  let q = 0;
  for (let x = 1; x < 5; x++) for (let z = 1; z < 5; z++) q += buildMesh(padInput(w, x, z)).solid.quads;
  const b = performance.now();
  console.log(`생성+조명 ${((a - t) / 36).toFixed(1)}ms, 메시 ${((b - a) / 16).toFixed(1)}ms, 면 ${(q / 16).toFixed(0)}개/청크`);
});
