import * as Phaser from 'phaser';
import { chunkKey, clamp, CS, lerp, smooth } from '../core/const';
import { mulberry } from '../core/rng';
import { B, BLOCKS } from '../data/blocks';
import { I, ITEMS } from '../data/items';
import { BLOCK_TILES, tile, TILES } from '../data/tiles';
import type { Entity } from '../entities/entity';
import type { Mob } from '../entities/mobs';
import type { Arrow, Drop, Falling, Tnt } from '../entities/objects';
import type { Session } from '../game/session';
import type { Runner } from '../game/stream';
import type { Chunk } from '../world/chunk';
import { ATLAS_COLS, ATLAS_H, ATLAS_W, buildMesh, CELL, CURVE, padInput, PAD, pi, type Geo, type MeshOut } from '../world/mesher';
import { visualBoxes } from '../world/shapes';
import { buildIcons, flatIcon, ICON, ICON_COLS, ICON_SLOT, toCanvas } from './icons';
import { buildMobAtlas, MobView } from './models';
import { mix, Px, type RGB } from './pixels';
import { paintAll, paintLiquid } from './tiles';

type Mesh = Phaser.GameObjects.Mesh3D;
type World3D = Phaser.GameObjects.World3D;
type V3 = [number, number, number];
const hex = (c: RGB | V3): number => (clamp(c[0], 0, 255) << 16) | (clamp(c[1], 0, 255) << 8) | clamp(c[2], 0, 255);
const hex1 = (c: V3): number => hex([c[0] * 255, c[1] * 255, c[2] * 255]);

/** 그림판들을 한 번만 만들어 Phaser에 등록한다 */
export function buildTextures(tm: Phaser.Textures.TextureManager): void {
  if (tm.exists('atlas')) return;
  const tiles = paintAll();
  const c = document.createElement('canvas');
  c.width = ATLAS_W;
  c.height = ATLAS_H;
  const g = c.getContext('2d')!;
  tiles.forEach((p, i) => {
    const x = (i % ATLAS_COLS) * CELL, y = Math.floor(i / ATLAS_COLS) * CELL;
    // 투명한 픽셀에도 평균색이 있어야 멀리서 검게 번지지 않지만, 캔버스는 투명 픽셀의 색을 버린다.
    // Phaser가 알파를 미리 곱해 올리므로 여기서는 그대로 둔다. 여백은 가장자리 픽셀을 늘려 채운다
    const img = new ImageData(CELL, CELL);
    for (let b = 0; b < CELL; b++) for (let a = 0; a < CELL; a++) {
      const s = (clamp(b - PAD, 0, 15) * 16 + clamp(a - PAD, 0, 15)) * 4;
      img.data.set(p.d.subarray(s, s + 4), (b * CELL + a) * 4);
    }
    g.putImageData(img, x, y);
  });
  if (tiles.length > 127) throw new Error('그림판이 넘쳤습니다');
  g.fillStyle = '#fff';
  g.fillRect(480, 224, 32, 32);
  const t = tm.addCanvas('atlas', c)!;
  t.add('white', 0, 490, 234, 4, 4);
  TILES.forEach((_, i) => {
    const x = (i % ATLAS_COLS) * CELL + PAD, y = Math.floor(i / ATLAS_COLS) * CELL + PAD;
    t.add('t' + i, 0, x, y, 16, 16);
    for (let k = 0; k < 9; k++) t.add(`p${i}_${k}`, 0, x + 1 + (k % 3) * 5, y + 1 + Math.floor(k / 3) * 5, 4, 4);
  });

  const icons = tm.addCanvas('icons', buildIcons(tiles))!;
  for (const [id, i] of ICON_SLOT) icons.add('i' + id, 0, (i % ICON_COLS) * ICON, Math.floor(i / ICON_COLS) * ICON, ICON, ICON);
  buildMobAtlas(tm);

  for (const [key, lava] of [['water', false], ['lava', true]] as const) {
    const px = new Px(key, 64, 64);
    paintLiquid(px, lava, 0);
    tm.addCanvas(key, toCanvas(px));
  }
  const sun = new Px('sun', 32, 32).rect(6, 6, 20, 20, '#ffe9a0').rect(8, 8, 16, 16, '#fffbe0');
  tm.addCanvas('sun', toCanvas(sun));
  const moon = new Px('moon', 32, 32).rect(8, 8, 16, 16, '#dfe6f0').rect(10, 11, 4, 4, '#b9c4d6').rect(17, 17, 5, 3, '#b9c4d6').rect(18, 9, 3, 3, '#c6d0e0').rect(11, 19, 3, 3, '#c6d0e0');
  tm.addCanvas('moon', toCanvas(moon));
  const cloud = new Px('clouds', 128, 128);
  cloud.each((x, y) => (cloud.blot(x, y, 13) * 0.62 + cloud.blot(x, y, 5, 4) * 0.38 > 0.575 ? '#ffffff' : null));
  tm.addCanvas('clouds', toCanvas(cloud));
}

const QUADS = new Uint16Array(16383 * 6);
for (let q = 0; q < 16383; q++) QUADS.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);

interface ChunkView { x: number; z: number; parts: { mesh: Mesh; geo: string; cy: number }[] }
interface Bit { m: Phaser.GameObjects.Billboard3D; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; g: number; life: number; size: number; grow: number }

const BLOCK_LIGHT: V3 = [1, 0.86, 0.64];

/** 한 판을 World3D 두 개로 그린다. 하나는 하늘, 하나는 땅 */
export class View {
  readonly world: World3D;
  readonly sky: World3D;
  fov = 75;
  bobbing = true;
  cloudsOn = true;
  showHand = true;
  quality = 1;
  stats = { chunks: 0, quads: 0, calls: 0 };
  private chunks = new Map<number, ChunkView>();
  private inflight = 0;
  private arrived: { c: Chunk; rev: number; mesh: MeshOut }[] = [];
  private mobs = new Map<number, MobView>();
  private things = new Map<number, { e: Entity; m: Mesh }>();
  private items = new Map<number, Phaser.GameObjects.Geometry3D>();
  private bits: Bit[] = [];
  private ox = 0; private oz = 0;
  private geoN = 0;
  private t = 0;
  private liquidT = 0;
  private dome!: Mesh; private glow!: Mesh; private sun!: Mesh; private moon!: Mesh; private stars!: Mesh; private clouds!: Mesh;
  private outline: Mesh; private crack: Mesh;
  private hand: Mesh; private heldMesh: Mesh | null = null; private heldId = -1; private arm: Mesh;
  private equip = 0; private fovNow = 75; private sway = [0, 0];
  private skyCol: V3 = [1, 1, 1];
  private waterPx = new Px('water', 64, 64);
  private lavaPx = new Px('lava', 64, 64);
  private shake = 0;

  constructor(private scene: Phaser.Scene, private s: Session, private runner: Runner) {
    const { width, height } = scene.scale;
    buildTextures(scene.textures);
    this.sky = scene.add.world3D(0, 0, width, height).setOrigin(0);
    this.world = scene.add.world3D(0, 0, width, height).setOrigin(0);
    this.world.setBackgroundColor(0, 0);
    this.world.setCulling(CS);
    this.buildSky();
    this.outline = this.world.addMesh(0, 0, 0, this.edges()).setLighting(false).setTint(0x101010).setVisible(false);
    this.crack = this.world.addBox(0, 0, 0, 1, 1, 1, 'atlas', 't' + tile('crack0')).setLighting(false).setTransparent(true).setVisible(false);
    this.hand = this.world.addContainer(0, 0, 0);
    this.arm = this.world.addBox(0, 0, 0, 0.042, 0.042, 0.126, 'mobs', [0, 1, 2, 3, 4, 5].map((f) => `player.arm.${f}`) as unknown as string).setLighting(false);
    this.hand.add(this.arm);
    scene.events.once('shutdown', () => this.destroy());
  }
  destroy(): void {
    this.chunks.clear();
    this.mobs.clear();
    this.things.clear();
  }
  resize(w: number, h: number): void {
    for (const v of [this.sky, this.world]) v.resize(Math.round(w * this.quality), Math.round(h * this.quality)).setDisplaySize(w, h);
  }

  // ---------- 하늘 ----------
  private buildSky(): void {
    // 안개는 180부터 시작하므로 그보다 안쪽에 두면 구름만 안개에 묻힌다
    const w = this.sky, R = 170;
    // 지평선에서 밝고 위로 갈수록 0이 되는 반구. 하늘색 위에 더한다
    const dome = (weight: (el: number, az: number) => number): Phaser.GameObjects.Geometry3D => {
      const v: number[] = [], ix: number[] = [], col: number[] = [], N = 32, el = [-90, -12, 0, 4, 9, 16, 26, 40, 62, 90];
      for (const e of el) for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, r = (e / 180) * Math.PI;
        v.push(Math.cos(a) * Math.cos(r) * R, Math.sin(r) * R, Math.sin(a) * Math.cos(r) * R);
        const k = Math.round(clamp(weight(e, a), 0, 1) * 255);
        col.push((k << 16) | (k << 8) | k);
      }
      for (let j = 0; j < el.length - 1; j++) for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + N + 1;
        ix.push(a, b, a + 1, a + 1, b, b + 1);
      }
      return w.createGeometry('dome' + this.geoN++, v, undefined, ix, undefined, col);
    };
    this.dome = w.addMesh(0, 0, 0, dome((e) => (e <= 0 ? 1 : Math.exp(-e / 17))));
    this.glow = w.addMesh(0, 0, 0, dome((e, a) => Math.max(0, Math.cos(a)) ** 2.5 * (e < 0 ? Math.exp(e / 6) : Math.exp(-e / 11))));
    const r = mulberry(5), sv: number[] = [], six: number[] = [], sc: number[] = [];
    for (let k = 0; k < 420; k++) {
      const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z), d = [q * Math.cos(a), q * Math.sin(a), z];
      const u = [-d[1], d[0], 0], ul = Math.hypot(u[0], u[1]) || 1, U = [u[0] / ul, u[1] / ul, 0];
      const V = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]], sz = 0.2 + r() * 0.42, b = 120 + Math.floor(r() * 135), o = sv.length / 3;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        sv.push(...[0, 1, 2].map((n) => d[n] * 165 + (U[n] * i + V[n] * j) * sz));
        sc.push((b << 16) | (b << 8) | Math.min(255, b + 20));
      }
      six.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    this.stars = w.addMesh(0, 0, 0, w.createGeometry('stars', sv, undefined, six, undefined, sc));
    this.sun = w.addQuad(0, 0, 0, 46, 46, 'sun');
    this.moon = w.addQuad(0, 0, 0, 34, 34, 'moon');
    this.clouds = w.addPlane(0, 80, 0, 1200, 1200, 'clouds').setTextureRepeat(1.17).setTransparent(true);
    for (const m of [this.dome, this.glow, this.stars, this.sun, this.moon]) m.setLighting(false).setDoubleSided(true).setTransparent(true).setBlendMode('ADD');
    this.clouds.setLighting(false).setDoubleSided(true);
  }
  private updateSky(px: number, py: number, pz: number, wet: number): void {
    const a = this.s.day * Math.PI * 2, el = Math.sin(a);
    const day = smooth(-0.16, 0.22, el), dusk = Math.exp(-((el / 0.2) ** 2));
    const top = mix(mix('#04060f', '#6ea2f2', day), '#54598f', dusk * 0.45);
    const hor = mix(mix('#0c1226', '#bdd8f8', day), '#d98f63', dusk * 0.6);
    this.skyCol = [lerp(0.17, 1, day), lerp(0.21, 1, day) - dusk * 0.1 * day, lerp(0.37, 1, day) - dusk * 0.22 * day];
    const far = this.s.viewRadius * CS;
    let fog = hor, near = far * 0.5, end = far * 0.94;
    if (wet === B.WATER) { fog = mix('#050d24', '#1f4fa0', 0.25 + day * 0.75); near = 0; end = 26; }
    else if (wet === B.LAVA) { fog = [190, 60, 10]; near = 0; end = 3; }
    this.world.setFog(hex(fog), near, end);
    const clear = wet !== B.WATER && wet !== B.LAVA;
    this.sky.setBackgroundColor(hex(clear ? top : fog));
    for (const m of [this.dome, this.glow, this.stars, this.sun, this.moon]) m.setVisible(clear);
    this.clouds.setVisible(clear && this.cloudsOn);
    if (clear) {
      this.dome.setTint(hex([hor[0] - top[0], hor[1] - top[1], hor[2] - top[2]]));
      const east = Math.cos(a) > 0;
      this.glow.setRotation(0, east ? 0 : Math.PI, 0).setTint(hex([230 * dusk, 96 * dusk, 28 * dusk]));
      const night = 1 - smooth(-0.2, 0.1, el);
      this.stars.setRotation(0, 0, a).setTint(hex([255 * night, 255 * night, 255 * night])).setVisible(night > 0.02);
      this.sun.setPosition(Math.cos(a) * 160, el * 160, 0).lookAt(0, 0, 0).setVisible(el > -0.25);
      this.moon.setPosition(-Math.cos(a) * 160, -el * 160, 0).lookAt(0, 0, 0).setVisible(el < 0.25);
      const c = lerp(26, 255, day);
      this.clouds.setPosition(0, 108 - py, 0).setTint(hex([c, c - dusk * 30 * day, c + 22 * (1 - day) - dusk * 55 * day])).setAlpha(0.78);
      const W = 1200 / 1.17;
      this.clouds.setTextureScroll((px + this.t * 1.4) / W, pz / W);
      this.sky.setFog(hex(hor), 180, 560);
    }
    // 밝기 = 환경광(블록빛) + 태양색(하늘빛 - 블록빛) * r. mesher.ts의 설명 참고
    const d = this.skyCol.map((v, i) => v - BLOCK_LIGHT[i]) as V3;
    const sign = d[0] + d[1] + d[2] >= 0 ? 1 : -1, m = Math.max(...d.map((v) => v * sign), 0.004);
    this.world.setAmbientColor(hex1(BLOCK_LIGHT)).setDirectionalLight(0, -1, 0, hex1(d.map((v) => Math.max(0, (v * sign) / m)) as V3), sign * m);
  }
  /** 이 자리의 빛 색. 셰이더와 같은 식 */
  lightAt(x: number, y: number, z: number): V3 {
    const l = this.s.world.light(Math.floor(x), Math.floor(y), Math.floor(z));
    const s = CURVE[(l >> 4) * 17], b = CURVE[(l & 15) * 17], k = Math.max(0, s - b);
    return [0, 1, 2].map((i) => clamp(b * BLOCK_LIGHT[i] + k * this.skyCol[i], 0.03, 1)) as V3;
  }

  // ---------- 청크 ----------
  private put(c: Chunk, out: MeshOut): void {
    const k = chunkKey(c.cx, c.cz);
    this.drop(k);
    const v: ChunkView = { x: c.cx * CS + 8, z: c.cz * CS + 8, parts: [] };
    const add = (g: Geo, tex: string, clearish: boolean): void => {
      for (let q = 0; q < g.quads; q += 16383) {
        const n = Math.min(16383, g.quads - q), a = q * 4, b = (q + n) * 4, key = 'c' + this.geoN++;
        const geo = this.world.createGeometry(key, g.pos.subarray(a * 3, b * 3) as never, g.uv.subarray(a * 2, b * 2) as never, QUADS.subarray(0, n * 6) as never, g.nor.subarray(a * 3, b * 3) as never, g.col.subarray(a, b) as never);
        const m = this.world.addMesh(v.x - this.ox, g.cy, v.z - this.oz, geo, tex, '__BASE');
        if (clearish) m.setTransparent(true).setDoubleSided(true);
        v.parts.push({ mesh: m, geo: key, cy: g.cy });
        this.stats.quads += n;
      }
    };
    add(out.solid, 'atlas', false);
    add(out.lava, 'lava', false);
    add(out.glass, 'atlas', true);
    add(out.water, 'water', true);
    this.chunks.set(k, v);
    c.meshed = true;
  }
  private drop(k: number): void {
    const v = this.chunks.get(k);
    if (!v) return;
    for (const p of v.parts) {
      p.mesh.destroy();
      const g = (this.world as unknown as { geometries: unknown }).geometries as Record<string, Phaser.GameObjects.Geometry3D>;
      this.stats.quads -= g[p.geo].indexCount / 6;
      g[p.geo].destroy();
      delete g[p.geo];
    }
    this.chunks.delete(k);
  }
  private updateChunks(px: number, pz: number): void {
    const w = this.s.world, R = this.s.viewRadius, cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4;
    const start = performance.now();
    for (const k of [...this.chunks.keys()]) if (!w.chunks.has(k)) this.drop(k);
    const dirty: [number, Chunk][] = [];
    for (const c of w.chunks.values()) {
      if (!c.dirty) continue;
      const d = (c.cx - cx) ** 2 + (c.cz - cz) ** 2;
      if (d <= (R + 0.5) ** 2 && w.surrounded(c.cx, c.cz)) dirty.push([d, c]);
    }
    dirty.sort((a, b) => a[0] - b[0]);
    let sync = 0;
    for (const [d, c] of dirty) {
      // 눈앞에서 고친 청크는 그 자리에서 바로 다시 그린다
      if (c.meshed && d <= 2 && (sync === 0 || performance.now() - start < 7)) {
        sync++;
        c.dirty = false;
        c.rev++;
        this.put(c, buildMesh(padInput(w, c.cx, c.cz)));
      } else if (this.inflight < 8) {
        c.dirty = false;
        const rev = ++c.rev;
        this.inflight++;
        this.runner.run({ type: 'mesh', input: padInput(w, c.cx, c.cz) }, (r) => {
          this.inflight--;
          if (r.type === 'mesh') this.arrived.push({ c, rev, mesh: r.mesh });
        }, true);
      } else break;
      if (performance.now() - start > 9) break;
    }
    while (this.arrived.length && performance.now() - start < 10) {
      const a = this.arrived.shift()!;
      if (a.c.rev === a.rev && w.chunk(a.c.cx, a.c.cz) === a.c) this.put(a.c, a.mesh);
    }
    this.stats.chunks = this.chunks.size;
  }
  /** 발밑과 바로 옆 청크가 화면에 나왔는가 */
  near(px: number, pz: number): boolean {
    const cx = Math.floor(px) >> 4, cz = Math.floor(pz) >> 4;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!this.chunks.has(chunkKey(cx + i, cz + j))) return false;
    return true;
  }
  /** 좌표가 커지면 32비트 소수의 정밀도가 떨어져 화면이 떨린다. 가끔 원점을 옮긴다 */
  private rebase(px: number, pz: number): void {
    if (Math.abs(px - this.ox) < 1024 && Math.abs(pz - this.oz) < 1024) return;
    this.ox = Math.round(px / 16) * 16;
    this.oz = Math.round(pz / 16) * 16;
    for (const v of this.chunks.values()) for (const p of v.parts) p.mesh.setPosition(v.x - this.ox, p.cy, v.z - this.oz);
  }

  // ---------- 물건 모양 ----------
  /** 아이템 하나의 입체 모양. 가운데가 원점, 크기는 약 1칸 */
  private geometry(id: number): Phaser.GameObjects.Geometry3D {
    const old = this.items.get(id);
    if (old) return old;
    const flat = flatIcon(id);
    let g: Phaser.GameObjects.Geometry3D;
    if (!flat) {
      const n = pi(16, 128, 16) + 1;
      const inp = { cx: 0, cz: 0, top: 1, blocks: new Uint8Array(n), meta: new Uint8Array(n), light: new Uint8Array(n).fill(0xf0), biome: new Uint8Array(256) };
      inp.blocks[pi(0, 1, 0)] = id;
      inp.meta[pi(0, 1, 0)] = BLOCKS[id].facing ? 2 : 0;
      const out = buildMesh(inp), o = out.solid.quads ? out.solid : out.glass;
      const pos = o.pos.map((v, i) => v + (i % 3 === 1 ? o.cy - 1.5 : 7.5));
      g = this.world.createGeometry('item' + id, pos as never, o.uv as never, QUADS.subarray(0, o.quads * 6) as never, o.nor as never, o.col as never);
    } else g = this.world.createGeometry('item' + id, ...this.extrude(flat));
    this.items.set(id, g);
    return g;
  }
  /** 16x16 그림을 1픽셀 두께로 세운다 */
  private extrude(p: Px): [number[], undefined, number[], number[], number[]] {
    const v: number[] = [], ix: number[] = [], no: number[] = [], co: number[] = [];
    const quad = (pts: number[][], c: RGB, k: number): void => {
      const o = v.length / 3, h = hex([c[0] * k, c[1] * k, c[2] * k]);
      for (const [x, y, z] of pts) { v.push(x / 16 - 0.5, 0.5 - y / 16, (z - 0.5) / 16); no.push(0, 1, 0); co.push(h); }
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!p.alpha(x, y)) continue;
      const c = p.get(x, y);
      quad([[x, y, 1], [x, y + 1, 1], [x + 1, y + 1, 1], [x + 1, y, 1]], c, 1);
      quad([[x + 1, y, 0], [x + 1, y + 1, 0], [x, y + 1, 0], [x, y, 0]], c, 0.82);
      if (!p.alpha(x, y - 1)) quad([[x, y, 0], [x, y, 1], [x + 1, y, 1], [x + 1, y, 0]], c, 1.05);
      if (!p.alpha(x, y + 1)) quad([[x, y + 1, 1], [x, y + 1, 0], [x + 1, y + 1, 0], [x + 1, y + 1, 1]], c, 0.6);
      if (!p.alpha(x - 1, y)) quad([[x, y, 0], [x, y + 1, 0], [x, y + 1, 1], [x, y, 1]], c, 0.75);
      if (!p.alpha(x + 1, y)) quad([[x + 1, y, 1], [x + 1, y + 1, 1], [x + 1, y + 1, 0], [x + 1, y, 0]], c, 0.75);
    }
    return [v, undefined, ix, no, co];
  }
  private itemMesh(id: number): Mesh { return this.world.addMesh(0, 0, 0, this.geometry(id), flatIcon(id) ? '__WHITE' : 'atlas', flatIcon(id) ? undefined : '__BASE').setLighting(false); }
  private edges(): Phaser.GameObjects.Geometry3D {
    const v: number[] = [], ix: number[] = [], t = 0.006;
    const bar = (a: V3, b: V3): void => {
      const o = v.length / 3;
      for (const x of [a[0] - t, b[0] + t]) for (const y of [a[1] - t, b[1] + t]) for (const z of [a[2] - t, b[2] + t]) v.push(x, y, z);
      for (const f of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) ix.push(o + f[0], o + f[1], o + f[2], o + f[0], o + f[2], o + f[3]);
    };
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) {
      bar([-0.5, a, b], [0.5, a, b]);
      bar([a, -0.5, b], [a, 0.5, b]);
      bar([a, b, -0.5], [a, b, 0.5]);
    }
    return this.world.createGeometry('edges', v, undefined, ix);
  }

  // ---------- 생물과 물건 ----------
  private updateEntities(dt: number): void {
    const seen = new Set<number>();
    const p = this.s.player, far = Math.min(this.s.viewRadius * CS, 72);
    for (const e of this.s.entities) {
      if (e.dead || Math.abs(e.x - p.x) > far || Math.abs(e.z - p.z) > far) continue;
      seen.add(e.id);
      const light = this.lightAt(e.x, e.y + e.h / 2, e.z);
      if (e.kind === 'mob') {
        let v = this.mobs.get(e.id);
        if (!v) this.mobs.set(e.id, (v = new MobView(this.world, e as Mob)));
        v.update(this.ox, this.oz, light, this.t);
        if ((e as Mob).onFire > 0 && Math.random() < dt * 14) this.burst(-4, e.x, e.y + Math.random() * e.h, e.z, 1);
        continue;
      }
      let v = this.things.get(e.id);
      if (!v) this.things.set(e.id, (v = { e, m: this.thing(e) }));
      const m = v.m;
      let y = e.y + e.h / 2;
      if (e.kind === 'drop') {
        y = e.y + 0.24 + Math.sin(e.age * 2.4 + e.id) * 0.05;
        m.setRotation(0, e.age * 1.4 + e.yaw, 0);
      } else if (e.kind === 'arrow') m.setRotation((e as Arrow).pitch, e.yaw, 0);
      else if (e.kind === 'thrown') m.setRotation(0, p.yaw, 0);
      else if (e.kind === 'tnt') {
        const k = Math.floor(e.age * 5) % 2 === 0;
        if (k) light.fill(1);
        m.setScale(1 + Math.max(0, e.age - (e as Tnt).fuse + 0.3) * 0.6);
        if (Math.random() < dt * 10) this.burst(-2, e.x, e.y + 1.1, e.z, 1);
      }
      m.setPosition(e.x - this.ox, y, e.z - this.oz).setTint(hex1(light));
    }
    for (const [id, v] of this.mobs) if (!seen.has(id)) { v.destroy(); this.mobs.delete(id); }
    for (const [id, v] of this.things) if (!seen.has(id)) { v.m.destroy(); this.things.delete(id); }
  }
  private thing(e: Entity): Mesh {
    switch (e.kind) {
      case 'drop': {
        const id = (e as Drop).stack.id;
        return this.itemMesh(id).setScale(flatIcon(id) ? 0.44 : 0.27);
      }
      case 'falling': return this.itemMesh((e as Falling).block);
      case 'tnt': return this.itemMesh(B.TNT);
      case 'thrown': return this.itemMesh((e as Arrow).item).setScale(0.35);
      default: return this.world.addBox(0, 0, 0, 0.05, 0.05, 0.7, 'atlas', 't' + tile('spruce_planks')).setLighting(false);
    }
  }

  // ---------- 입자 ----------
  burst(id: number, x: number, y: number, z: number, n: number): void {
    const p = this.s.player;
    if (Math.hypot(x - p.x, z - p.z) > 40) return;
    for (let k = 0; k < n; k++) {
      let b = this.bits.find((q) => q.t >= q.life);
      if (!b) {
        if (this.bits.length >= 260) return;
        const m = this.world.addBillboard(0, 0, 0, 'atlas', 'white').setOrigin(0.5, 0.5).setUpright(false).setLighting(false) as Phaser.GameObjects.Billboard3D;
        this.bits.push((b = { m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, g: 0, life: 0, size: 0, grow: 0 }));
      }
      const R = Math.random, j = (s: number): number => (R() - 0.5) * s;
      const wide = id >= 0 && n > 12 ? 0.9 : 0.15;
      Object.assign(b, { x: x + j(wide), y: y + j(wide), z: z + j(wide), vx: j(3), vy: R() * 3, vz: j(3), t: 0, g: 14, life: 0.4 + R() * 0.6, size: 0.07 + R() * 0.07, grow: 0 });
      let tint = 0xffffff, frame = 'white';
      if (id >= 0) {
        frame = `p${BLOCK_TILES[id * 4 + 2]}_${Math.floor(R() * 9)}`;
        tint = hex1(this.lightAt(x, y, z).map((v) => v * 0.9) as V3);
      } else if (id === -1) { tint = 0xe8323c; Object.assign(b, { g: -1, vx: j(1), vz: j(1), vy: 0.8, x: x + j(0.8), z: z + j(0.8), size: 0.11, life: 0.9 }); }
      else if (id === -2) { const c = 150 + R() * 90; tint = hex([c, c, c]); Object.assign(b, { g: -1.5, vx: j(0.8), vy: 0.5, vz: j(0.8), x: x + j(0.6), y: y + j(0.6), z: z + j(0.6), size: 0.12, grow: 0.12, life: 0.8 }); }
      else if (id === -3) { const c = 120 + R() * 135; tint = R() < 0.3 ? 0xffb347 : hex([c, c, c]); Object.assign(b, { g: -0.5, vx: j(12), vy: j(9) + 1, vz: j(12), size: 0.3 + R() * 0.4, grow: 0.6, life: 0.7 + R() * 0.6 }); }
      else { tint = R() < 0.5 ? 0xffd45a : 0xff8a2a; Object.assign(b, { g: -2, vx: j(1), vy: 0.6, vz: j(1), size: 0.09, grow: -0.08, life: 0.6 }); }
      b.m.setFrame(frame).setTint(tint).setVisible(true);
    }
    if (id === -3) this.shake = Math.max(this.shake, clamp(1.4 - Math.hypot(x - p.x, y - p.y, z - p.z) / 18, 0, 1));
  }
  private updateBits(dt: number): void {
    const w = this.s.world;
    for (const b of this.bits) {
      if (b.t >= b.life) continue;
      b.t += dt;
      if (b.t >= b.life) { b.m.setVisible(false); continue; }
      b.vy -= b.g * dt;
      const ny = b.y + b.vy * dt;
      if (b.g > 0 && BLOCKS[w.get(Math.floor(b.x), Math.floor(ny - 0.04), Math.floor(b.z))].solid) { b.vy = 0; b.vx *= 0.8; b.vz *= 0.8; } else b.y = ny;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      const s = Math.max(0.01, b.size + b.grow * b.t);
      b.m.setPosition(b.x - this.ox, b.y, b.z - this.oz).setSize(s, s);
    }
  }

  // ---------- 손 ----------
  private updateHand(dt: number, light: V3, cam: V3, yaw: number, pitch: number): void {
    const s = this.s, p = s.player, it = s.interact, id = p.inv.heldId;
    if (id !== this.heldId) {
      this.equip = Math.max(0, this.equip - dt * 9);
      if (this.equip === 0 || this.heldId === -1) {
        this.heldMesh?.destroy();
        this.heldMesh = id ? this.itemMesh(id) : null;
        if (this.heldMesh) this.hand.add(this.heldMesh);
        this.heldId = id;
      }
    } else this.equip = Math.min(1, this.equip + dt * 7);
    this.hand.setVisible(!p.dead && this.showHand);
    this.hand.setPosition(...cam).setRotation(pitch, yaw, 0);
    const sw = it.swing > 0 ? 1 - it.swing : 0, arc = Math.sin(sw * Math.PI), dip = Math.sin(Math.sqrt(sw) * Math.PI);
    const bx = Math.sin(p.bob) * 0.008 * p.bobAmt, by = -Math.abs(Math.cos(p.bob)) * 0.008 * p.bobAmt;
    const down = (1 - this.equip) * -0.14 + by;
    const k = 1.55; // 벽에 파묻히지 않게 눈 가까이에 작게 둔다
    const at = (m: Mesh, x: number, y: number, z: number, rx: number, ry: number, rz: number, sc: number): void => {
      m.setPosition((x + bx - this.sway[0]) / k, (y + down + this.sway[1]) / k, z / k).setRotation(rx, ry, rz).setScale(sc / k);
    };
    const c = hex1(light);
    this.arm.setVisible(!id && !p.dead).setTint(c);
    if (!id) at(this.arm, 0.15 - dip * 0.08, -0.115 + arc * 0.035, -0.2 - arc * 0.05, 0.62 + dip * 0.35, 0.42 + arc * 0.45, -0.12, 1);
    const h = this.heldMesh;
    if (!h) return;
    h.setTint(c);
    const eat = it.eating > 0 ? Math.min(1, it.eating * 5) : 0, bob = eat ? Math.sin(this.t * 26) * 0.008 : 0;
    if (flatIcon(this.heldId)) {
      const tool = !!ITEMS[this.heldId].tool || this.heldId === I.STICK, d = it.draw;
      at(h, lerp(0.155 - dip * 0.09, 0.02, eat) - d * 0.06, lerp(-0.085 - arc * 0.05, -0.07, eat) + bob + d * 0.015, lerp(-0.225 - arc * 0.03, -0.17, eat) + d * 0.02,
        -dip * 1.0 + (d ? Math.sin(this.t * 40) * 0.01 * d : 0), (tool ? -1.32 : -1.05) + eat * 0.9 + arc * 0.4, (tool ? 0.12 : 0) + d * 0.3, 0.155);
    } else at(h, lerp(0.16 - dip * 0.08, 0.02, eat), -0.125 - arc * 0.04 + bob, -0.235 - arc * 0.04, -dip * 0.7, 0.72 + arc * 0.4, 0, 0.1);
  }

  // ---------- 프레임 ----------
  update(dt: number, dYaw: number, dPitch: number): void {
    const s = this.s, p = s.player;
    this.t += dt;
    this.rebase(p.x, p.z);
    this.updateChunks(p.x, p.z);
    if ((this.liquidT += dt) > 0.14) {
      this.liquidT = 0;
      for (const [key, px, lava, len] of [['water', this.waterPx, false, 5], ['lava', this.lavaPx, true, 9]] as const) {
        paintLiquid(px, lava, (this.t / len) % 1);
        const tex = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture;
        tex.getContext().putImageData(px.image(), 0, 0);
        tex.refresh();
      }
    }
    const b = this.bobbing ? p.bobAmt : 0;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sh = this.shake * 0.06, hurt = p.hurtT > 0.2 ? (p.hurtT - 0.2) * 0.3 : 0;
    const roll = Math.sin(p.bob) * 0.0035 * b + hurt * (Math.cos(p.hurtDir) >= 0 ? 1 : -1) * 0.6 + (p.dead ? 0.6 : 0);
    const yaw = p.yaw + (Math.random() - 0.5) * sh, pitch = p.pitch + Math.abs(Math.cos(p.bob)) * 0.004 * b + (Math.random() - 0.5) * sh;
    const side = Math.sin(p.bob) * 0.045 * b;
    const cam: V3 = [p.x - this.ox + Math.cos(yaw) * side, p.eye - Math.abs(Math.cos(p.bob)) * 0.05 * b - (p.dead ? 1.1 : 0), p.z - this.oz - Math.sin(yaw) * side];
    const want = this.fov * (p.sprinting ? 1.1 : 1) * (1 - s.interact.draw * 0.14) * (p.headIn === B.WATER ? 0.92 : 1);
    this.fovNow += (want - this.fovNow) * Math.min(1, dt * 9);
    const aspect = this.world.width / this.world.height;
    // 세로 시야각 기준. 세로로 긴 창에서는 가로가 너무 좁아지지 않게 넓힌다
    const fov = aspect < 1 ? Math.min(110, this.fovNow / aspect ** 0.5) : this.fovNow;
    this.world.camera.setPosition(...cam).setRotation(pitch, yaw, roll).setPerspective(fov, 0.03, Math.max(260, s.viewRadius * CS * 1.6));
    this.sky.camera.setRotation(pitch, yaw, roll).setPerspective(fov, 1, 1200);
    this.updateSky(p.x, p.y, p.z, p.headIn);
    this.sway[0] += (clamp(dYaw * -0.35, -0.03, 0.03) - this.sway[0]) * Math.min(1, dt * 12);
    this.sway[1] += (clamp(dPitch * -0.35, -0.03, 0.03) - this.sway[1]) * Math.min(1, dt * 12);
    this.updateHand(dt, this.lightAt(p.x, p.eye, p.z), cam, yaw, pitch);
    this.updateTarget();
    this.updateEntities(dt);
    this.updateBits(dt);
    this.stats.calls = this.world.drawCalls + this.sky.drawCalls;
  }
  private updateTarget(): void {
    const it = this.s.interact, t = it.target, p = this.s.player;
    const show = !!t && !it.mob && !p.dead && t.id !== B.WATER && t.id !== B.LAVA;
    this.outline.setVisible(show);
    const m = it.mining;
    this.crack.setVisible(show && !!m && m.p > 0);
    if (!show) return;
    const lo = [16, 16, 16], hi = [0, 0, 0];
    for (const b of visualBoxes(t.id, t.meta)) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], b[i]); hi[i] = Math.max(hi[i], b[i + 3]); }
    const sz = lo.map((v, i) => (hi[i] - v) / 16), mid = lo.map((v, i) => (hi[i] + v) / 32);
    const X = t.x + mid[0] - this.ox, Y = t.y + mid[1], Z = t.z + mid[2] - this.oz;
    this.outline.setPosition(X, Y, Z).setSize(sz[0] + 0.004, sz[1] + 0.004, sz[2] + 0.004);
    if (m) this.crack.setPosition(X, Y, Z).setSize(sz[0] + 0.006, sz[1] + 0.006, sz[2] + 0.006).setFrame('t' + (tile('crack0') + Math.min(9, Math.floor(m.p * 10))));
  }
}
