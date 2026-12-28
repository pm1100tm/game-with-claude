import { describe, expect, it } from 'vitest';
import { B } from '../src/data/blocks';
import { I } from '../src/data/items';
import type { Drop } from '../src/entities/objects';
import { NO_INPUT, type Input } from '../src/entities/player';
import { openGoal } from '../src/game/goals';
import { Session, type SessionOpts } from '../src/game/session';
import type { Runner } from '../src/game/stream';
import { runJob } from '../src/world/jobs';

const now: Runner = { load: 0, run: (job, cb) => cb(runJob({ ...job, id: 0 } as never)) };
const make = (o: Partial<SessionOpts> = {}): Session => {
  const s = new Session({ seed: 11, mode: 'survival', difficulty: 1, runner: now, ...o });
  s.viewRadius = 2;
  for (let i = 0; i < 12; i++) s.update(0.05, NO_INPUT);
  return s;
};
const run = (s: Session, sec: number, i: Input = NO_INPUT): void => { for (let t = 0; t < sec; t += 0.05) s.update(0.05, i); };
const again = (s: Session): Session => {
  const save = JSON.parse(JSON.stringify(s.serialize()));
  return make({ save, chunks: new Map(s.stream.changes()) });
};
const count = (s: Session, id: number): number => s.entities.filter((e): e is Drop => e.kind === 'drop').reduce((n, d) => n + (d.stack.id === id ? d.stack.count : 0), 0);
/** (x,y,z)를 바닥 가운데로 하는, 안쪽 높이가 tall인 돌 방 */
const room = (s: Session, x: number, y: number, z: number, tall: number, r = 3): void => {
  for (let a = -r - 1; a <= r + 1; a++) for (let c = -r - 1; c <= r + 1; c++) for (let b = 0; b <= tall + 1; b++)
    s.world.set(x + a, y + b, z + c, b === 0 || b === tall + 1 || Math.abs(a) > r || Math.abs(c) > r ? B.STONE : B.AIR);
};
const bed = (s: Session, x: number, y: number, z: number): void => {
  s.world.set(x, y, z, B.BED, 0);
  s.world.set(x, y, z - 1, B.BED, 4);
  s.bed = [x, y, z];
};
const die = (s: Session): void => {
  s.player.hurtT = 0;
  s.player.hurt(s, 999, 'fall');
  expect(s.player.dead).toBe(true);
  s.entities = [];
  s.respawn();
  s.difficulty = 0;
  s.player.food = 10;
};

describe('다시 일어나는 자리', () => {
  it('높이가 두 칸뿐인 방의 침대에서도 멀쩡히 일어난다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    room(s, x, 90, z, 2);
    bed(s, x, 91, z);
    s.difficulty = 1;
    die(s);
    run(s, 8);
    expect(s.player.health).toBe(20);
    expect(Math.hypot(s.player.x - x, s.player.y - 91, s.player.z - z)).toBeLessThan(4);
  });
  it('침대 둘레가 모두 막혔으면 처음 자리에서 일어난다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -4; c <= 3; c++) s.world.set(x + a, 90 + b, z + c, B.STONE);
    bed(s, x, 90, z);
    die(s);
    run(s, 4);
    expect(s.player.health).toBe(20);
    expect(s.player.dead).toBe(false);
  });
  it('처음 자리를 깊게 파 놓았어도 떨어져 죽지 않는다', () => {
    const s = make();
    const [x, y, z] = s.spawn.map(Math.floor);
    for (let b = 1; b < 28; b++) s.world.set(x, y - b, z, B.AIR);
    die(s);
    run(s, 6);
    expect(s.player.health).toBe(20);
    expect(s.player.y).toBeGreaterThan(y - 4);
  });
  it('처음 자리를 돌로 덮었어도 갇히지 않는다', () => {
    const s = make();
    const [x, y, z] = s.spawn.map(Math.floor);
    for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) for (let b = 0; b < 3; b++) s.world.set(x + a, y + b, z + c, B.COBBLE);
    die(s);
    run(s, 6);
    expect(s.player.health).toBe(20);
    expect(s.player.y).toBeGreaterThanOrEqual(y + 3);
  });
  it('일어나는 자리의 땅이 아직 없으면 생길 때까지 기다린다', () => {
    const s = make();
    const [x, , z] = s.spawn.map(Math.floor);
    s.player.teleport(x + 900.5, 100, z + 0.5);
    run(s, 1);
    expect(s.world.loaded(x, z)).toBe(false);
    die(s);
    run(s, 6);
    expect(Math.hypot(s.player.x - x, s.player.z - z)).toBeLessThan(20);
    expect([s.ready, s.player.health]).toEqual([true, 20]);
  });
});

describe('저장', () => {
  it('퍼지던 물은 저장하고 불러와도 계속 퍼진다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    room(s, x, 90, z, 3, 6);
    s.world.set(x, 91, z, B.WATER);
    run(s, 0.4);
    const wet = (w: Session): number => { let n = 0; for (let a = -6; a <= 6; a++) for (let c = -6; c <= 6; c++) if (w.world.get(x + a, 91, z + c) === B.WATER) n++; return n; };
    const before = wet(s), t = again(s);
    run(t, 6);
    expect(before).toBeLessThan(20);
    expect(wet(t)).toBeGreaterThan(80);
  });
  it('떨어지던 모래와 불붙은 TNT도 저장된다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    room(s, x, 90, z, 12, 5);
    for (let k = 0; k < 4; k++) s.world.set(x + k, 101, z + 3, B.SAND);
    run(s, 0.3);
    const sand = (w: Session): number => { let n = 0; for (let k = 0; k < 4; k++) for (let y = 91; y < 103; y++) if (w.world.get(x + k, y, z + 3) === B.SAND) n++; return n; };
    expect(sand(s)).toBe(0);
    const t = again(s);
    run(t, 3);
    expect(sand(t) + count(t, B.SAND)).toBe(4);
  });
});

describe('예전 저장', () => {
  it('액체와 떨어지는 블록이 적혀 있지 않은 저장도 열린다', () => {
    const s = make();
    s.player.inv.add({ id: I.DIAMOND, count: 5 });
    const save = JSON.parse(JSON.stringify(s.serialize()));
    delete save.fluids;
    delete save.loose;
    const t = make({ save, chunks: new Map(s.stream.changes()) });
    run(t, 1);
    expect([t.ready, t.player.inv.count([I.DIAMOND])]).toEqual([true, 5]);
  });
});

describe('그 밖에 검토에서 나온 것', () => {
  it('폭발로 침대나 문이 둘로 늘지 않는다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    s.mode = 'creative';
    for (let k = 0; k < 60; k++) {
      room(s, x, 90, z, 5, 5);
      s.entities = [];
      s.world.set(x + 1, 91, z, B.BED, 0);
      s.world.set(x + 1, 91, z - 1, B.BED, 4);
      s.world.set(x - 1, 91, z, B.DOOR, 0);
      s.world.set(x - 1, 92, z, B.DOOR, 8);
      s.explode(x + 0.5, 91.5, z + 0.5, 3);
      run(s, 0.1);
      expect(count(s, B.BED)).toBeLessThanOrEqual(1);
      expect(count(s, B.DOOR)).toBeLessThanOrEqual(1);
    }
  });
  it('밟고 있던 밭이 흙이 돼도 땅에 박히지 않는다', () => {
    const s = make();
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    room(s, x, 90, z, 12, 5);
    for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) s.world.set(x + a, 90, z + c, B.FARMLAND, 1);
    s.player.teleport(x + 0.5, 96, z + 0.5);
    run(s, 2);
    expect(s.world.get(x, 90, z)).toBe(B.DIRT);
    expect(s.player.y).toBeGreaterThan(90.99);
  });
  it('평화로움에서는 몬스터 목표를 건너뛴다', () => {
    const done = new Set(['log', 'table', 'wpick', 'cobble', 'spick', 'torch', 'furnace', 'iron', 'bed', 'ipick']);
    expect(openGoal(done, 1)?.id).toBe('kill');
    expect(openGoal(done, 0)?.id).toBe('diamond');
  });
  it('물을 들고 있는 아이템으로 고르지 않는다', () => {
    const s = make({ mode: 'creative' });
    const [x, z] = [Math.floor(s.player.x), Math.floor(s.player.z)];
    room(s, x, 90, z, 5, 5);
    s.world.set(x, 91, z - 2, B.WATER);
    s.player.teleport(x + 0.5, 91, z + 0.5);
    s.player.inv.slots[0] = { id: I.BUCKET, count: 1 };
    s.player.yaw = 0;
    s.player.pitch = Math.atan2(-1.4, 2);
    s.update(0.05, { ...NO_INPUT, pick: true });
    expect(s.interact.target?.id).toBe(B.WATER);
    expect(s.player.inv.slots.some((k) => k?.id === B.WATER)).toBe(false);
  });
});
