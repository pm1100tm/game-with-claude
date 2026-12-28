import { describe, expect, it } from 'vitest';
import { DAY, SEA } from '../src/core/const';
import { B } from '../src/data/blocks';
import { I, TOOL } from '../src/data/items';
import type { Drop } from '../src/entities/objects';
import { NO_INPUT, type Input } from '../src/entities/player';
import { Session, type SessionOpts } from '../src/game/session';
import type { Runner } from '../src/game/stream';
import { decodeChunk, encodeChunk } from '../src/save/codec';
import { runJob } from '../src/world/jobs';

const now: Runner = { load: 0, run: (job, cb) => cb(runJob({ ...job, id: 0 } as never)) };
const make = (o: Partial<SessionOpts> = {}): Session => {
  const s = new Session({ seed: 11, mode: 'survival', difficulty: 1, runner: now, ...o });
  s.viewRadius = 2;
  for (let i = 0; i < 12; i++) s.update(0.05, NO_INPUT);
  return s;
};
const act = (o: Partial<Input>): Input => ({ ...NO_INPUT, ...o });
const run = (s: Session, sec: number, i: Input = NO_INPUT): void => { for (let t = 0; t < sec; t += 0.05) s.update(0.05, i); };
const total = (s: Session, id: number): number => s.player.inv.count([id]) + s.entities.filter((e): e is Drop => e.kind === 'drop').reduce((n, d) => n + (d.stack.id === id ? d.stack.count : 0), 0);
/** 플레이어를 돌 바닥이 있는 공중 방에 세운다 */
const arena = (s: Session, y = 100, floor: number = B.STONE): [number, number, number] => {
  const X = Math.floor(s.player.x), Z = Math.floor(s.player.z);
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) s.world.set(X + x, y, Z + z, floor);
  s.player.teleport(X + 0.5, y + 1, Z + 0.5);
  s.entities = [];
  return [X, y, Z];
};
const aim = (s: Session, x: number, y: number, z: number): void => {
  const p = s.player, dx = x - p.x, dy = y - p.eye, dz = z - p.z;
  p.yaw = Math.atan2(-dx, -dz);
  p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
};

describe('한 판', () => {
  it('땅 위에서 시작하고 그대로 서 있다', () => {
    for (const seed of [1, 2, 3, 77, 1234]) {
      const s = make({ seed });
      expect(s.ready).toBe(true);
      const y = s.player.y;
      run(s, 2);
      expect(s.player.y).toBeCloseTo(y, 1);
      expect(y).toBeGreaterThan(SEA);
      expect(s.player.health).toBe(20);
    }
  });
  it('탭을 오래 떠났다 와도 바닥을 뚫지 않는다', () => {
    const s = make();
    const y = s.player.y;
    s.update(30, NO_INPUT);
    s.update(500, act({ fwd: 1 }));
    expect(s.player.y).toBeGreaterThan(y - 3);
  });
  it('청크가 아직 없으면 떨어지지 않고 기다린다', () => {
    const lazy: Runner = { load: 0, run: () => {} };
    const s = new Session({ seed: 11, mode: 'survival', difficulty: 1, runner: lazy });
    const y = s.player.y;
    run(s, 3);
    expect(s.ready).toBe(false);
    expect(s.player.y).toBe(y);
  });
  it('10칸을 떨어지면 7을 다친다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.player.teleport(x + 0.5, y + 11, z + 0.5);
    run(s, 0.95);
    expect(s.player.y).toBeCloseTo(y + 1, 2);
    expect(s.player.health).toBe(13);
  });
  it('나무를 캐고 줍고, 돌은 맨손으로 안 나온다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.world.set(x + 2, y + 1, z, B.LOG);
    aim(s, x + 2.1, y + 1.5, z + 0.5);
    run(s, 3.3, act({ attack: true }));
    expect(s.world.get(x + 2, y + 1, z)).toBe(B.AIR);
    s.player.teleport(x + 2.5, y + 1, z + 0.5);
    run(s, 1.5);
    expect(s.player.inv.count([B.LOG])).toBe(1);
    expect(s.goals.has('log')).toBe(true);
    s.world.set(x, y + 1, z, B.STONE);
    aim(s, x + 0.9, y + 1.5, z + 0.5);
    run(s, 9, act({ attack: true }));
    expect(s.world.get(x, y + 1, z)).toBe(B.AIR);
    expect(total(s, B.COBBLE)).toBe(0);
  });
  it('블록을 놓고, 자기 몸과 겹치는 자리에는 못 놓는다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.player.inv.slots[0] = { id: B.PLANKS, count: 5 };
    aim(s, x + 2.5, y + 1, z + 0.5);
    s.update(0.05, act({ use: true, useHit: true }));
    expect(s.world.get(x + 2, y + 1, z)).toBe(B.PLANKS);
    s.player.pitch = -Math.PI / 2;
    s.update(0.05, act({ use: true, useHit: true }));
    expect(s.world.get(x, y + 1, z)).toBe(B.AIR);
    expect(s.player.inv.slots[0]!.count).toBe(4);
  });
  it('상자를 부수면 내용물이 모두 나온다. 창이 열려 있어도 복제되지 않는다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.world.set(x + 3, y + 1, z, B.CHEST, 1);
    const c = s.chestAt(x + 3, y + 1, z);
    c.slots[0] = { id: I.DIAMOND, count: 12 };
    c.slots[26] = { id: B.OBSIDIAN, count: 64 };
    s.breakBlock(x + 3, y + 1, z, 0, true);
    expect([total(s, I.DIAMOND), total(s, B.OBSIDIAN), total(s, B.CHEST)]).toEqual([12, 64, 1]);
    expect(c.slots.every((k) => !k)).toBe(true);
    expect(s.hasTile(c)).toBe(false);
  });
  it('폭발은 흑요석과 기반암을 남기고, 상자 안의 것을 쏟는다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.world.set(x + 1, y + 1, z, B.OBSIDIAN);
    s.world.set(x - 1, y + 1, z, B.CHEST, 1);
    s.chestAt(x - 1, y + 1, z).slots[3] = { id: I.GOLD, count: 9 };
    s.player.teleport(x + 0.5, y + 1, z + 4.5);
    s.explode(x + 0.5, y + 1.5, z + 0.5, 3);
    expect(s.world.get(x + 1, y + 1, z)).toBe(B.OBSIDIAN);
    expect(s.world.get(x, y, z)).toBe(B.AIR);
    expect(s.world.get(x - 1, y + 1, z)).toBe(B.AIR);
    expect(total(s, I.GOLD)).toBe(9);
    expect(s.player.health).toBeLessThan(20);
  });
  it('받침이 사라지면 횃불은 떨어지고 모래는 내려앉는다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.world.set(x + 3, y + 1, z, B.TORCH);
    s.world.set(x + 3, y, z, B.AIR);
    s.world.set(x - 3, y + 5, z, B.SAND);
    run(s, 2);
    expect(s.world.get(x + 3, y + 1, z)).toBe(B.AIR);
    expect(s.world.get(x - 3, y + 1, z)).toBe(B.SAND);
  });
  it('문은 두 칸이 함께 사라지고 하나만 나온다. 침대도 그렇다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    for (const [id, place] of [[B.DOOR, y + 2], [B.BED, y + 1]]) {
      s.player.inv.slots[0] = { id, count: 1 };
      aim(s, x + 2.5, y + 1, z + 0.5);
      s.update(0.05, act({ use: true, useHit: true }));
      expect(s.player.inv.slots[0]).toBeNull();
      const b = id === B.BED ? x + 3 : x + 2;
      expect(s.world.get(b, place, z)).toBe(id);
      s.breakBlock(b, place, z, 0, true);
      run(s, 0.3);
      expect(s.world.get(x + 2, y + 1, z)).toBe(B.AIR);
      expect(s.world.get(b, place, z)).toBe(B.AIR);
      expect(total(s, id)).toBe(1);
      s.entities = [];
      s.player.inv.empty();
    }
  });
  it('저장하고 불러오면 블록·상자·화로·플레이어·시간·동물이 그대로다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.world.set(x + 3, y + 1, z, B.CHEST, 1);
    s.chestAt(x + 3, y + 1, z).slots[5] = { id: I.DIAMOND, count: 7 };
    s.world.set(x + 3, y + 1, z + 2, B.FURNACE, 1);
    s.furnaceAt(x + 3, y + 1, z + 2).slots = [{ id: B.IRON_ORE, count: 5 }, { id: I.COAL, count: 2 }, null];
    s.player.inv.slots[4] = { id: TOOL.iron.pickaxe, count: 1, dmg: 17 };
    s.player.food = 13;
    s.time = 3.3 * DAY;
    s.spawnMob('sheep', x + 1.5, y + 1, z + 1.5).sheared = true;
    s.toss({ id: I.BONE, count: 3 });
    run(s, 1);
    const save = JSON.parse(JSON.stringify(s.serialize()));
    const chunks = s.stream.changes();
    expect(chunks.size).toBeGreaterThan(0);
    const t = make({ save, chunks: new Map(chunks) });
    expect(t.world.get(x + 3, y + 1, z)).toBe(B.CHEST);
    expect(t.world.get(x - 6, y, z - 6)).toBe(B.STONE);
    expect(t.chestAt(x + 3, y + 1, z).slots[5]).toEqual({ id: I.DIAMOND, count: 7 });
    expect(t.furnaceAt(x + 3, y + 1, z + 2).lit).toBe(true);
    expect(t.player.inv.slots[4]).toEqual({ id: TOOL.iron.pickaxe, count: 1, dmg: 17 });
    expect(t.player.food).toBe(13);
    expect(Math.abs(t.player.x - s.player.x) + Math.abs(t.player.y - s.player.y)).toBeLessThan(0.05);
    expect(t.time).toBeGreaterThan(3.3 * DAY);
    expect(t.mobs.some((m) => m.type === 'sheep' && m.sheared)).toBe(true);
    expect(total(t, I.BONE)).toBe(3);
    expect(s.stream.changes().size).toBe(0);
  });
  it('청크를 줄였다 풀면 똑같다', () => {
    const g = make().gen.chunk(4, 4);
    const e = encodeChunk(g.blocks, g.meta), d = decodeChunk(e);
    expect(d.blocks.join()).toBe(g.blocks.join());
    expect(d.meta.join()).toBe(g.meta.join());
    expect(e.length).toBeLessThan(20000);
    expect(() => decodeChunk(e.slice(0, 50))).toThrow();
  });
});

describe('생물', () => {
  it('좀비는 쫓아와 때리고, 낮에는 탄다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.time = DAY * 0.75;
    s.spawnMob('zombie', x + 5.5, y + 1, z + 0.5);
    run(s, 5);
    expect(s.player.health).toBeLessThan(20);
    s.entities = [];
    s.time = DAY * 0.25;
    const m = s.spawnMob('zombie', x + 5.5, y + 1, z + 0.5);
    s.mode = 'creative';
    run(s, 14);
    expect(m.dead).toBe(true);
  });
  it('크리퍼는 가까이서 터진다', () => {
    const s = make();
    const [x, y, z] = arena(s);
    s.time = DAY * 0.75;
    const c = s.spawnMob('creeper', x + 3.5, y + 1, z + 0.5);
    run(s, 4);
    expect(s.player.health).toBeLessThan(20);
    expect(c.dead).toBe(true);
    expect(s.mobs).not.toContain(c);
  });
  it('밝은 방에는 몬스터가 생기지 않고, 밤 들판에는 생긴다', () => {
    const s = make();
    s.viewRadius = 4;
    run(s, 2);
    s.time = DAY * 0.7;
    s.player.health = 20;
    run(s, 40);
    expect(s.mobs.some((m) => m.def.hostile) || s.player.dead).toBe(true);
    const p = make({ difficulty: 0 });
    p.time = DAY * 0.7;
    run(p, 30);
    expect(p.mobs.some((m) => m.def.hostile)).toBe(false);
  });
  it('동물 둘에게 먹이를 주면 새끼가 생긴다', () => {
    const s = make();
    const [x, y, z] = arena(s, 100, B.GRASS);
    const a = s.spawnMob('cow', x + 2.5, y + 1, z + 0.5), b = s.spawnMob('cow', x + 4.5, y + 1, z + 0.5);
    expect(a.feed(s) && b.feed(s)).toBe(true);
    run(s, 12);
    expect(s.mobs.filter((m) => m.type === 'cow' && m.baby > 0).length).toBe(1);
  });
  it('죽으면 가진 것을 떨어뜨리고, 부활하면 멀쩡하다', () => {
    const s = make();
    arena(s);
    s.player.inv.add({ id: I.DIAMOND, count: 5 });
    s.player.hurt(s, 50, 'fall');
    expect(s.player.dead).toBe(true);
    expect(s.player.inv.count([I.DIAMOND])).toBe(0);
    expect(total(s, I.DIAMOND)).toBe(5);
    s.respawn();
    expect([s.player.dead, s.player.health]).toEqual([false, 20]);
  });
  it('농사: 밭을 갈고 심으면 자란다', () => {
    const s = make();
    const [x, y, z] = arena(s, 100, B.DIRT);
    s.player.inv.slots[0] = { id: TOOL.wood.hoe, count: 1 };
    s.player.inv.slots[1] = { id: I.SEEDS, count: 3 };
    aim(s, x + 2.5, y + 1, z + 0.5);
    s.update(0.05, act({ use: true, useHit: true }));
    expect(s.world.get(x + 2, y, z)).toBe(B.FARMLAND);
    s.player.inv.sel = 1;
    s.update(0.05, act({ use: true, useHit: true }));
    expect(s.world.get(x + 2, y + 1, z)).toBe(B.WHEAT);
    s.player.inv.slots[2] = { id: I.BONE_MEAL, count: 9 };
    s.player.inv.sel = 2;
    for (let i = 0; i < 5; i++) s.fertilize(x + 2, y + 1, z);
    expect(s.world.meta(x + 2, y + 1, z)).toBe(7);
    s.breakBlock(x + 2, y + 1, z, 0, true);
    expect(total(s, I.WHEAT)).toBe(1);
  });
});
