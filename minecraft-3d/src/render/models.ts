import * as Phaser from 'phaser';
import type { Mob, MobType } from '../entities/mobs';
import { Px, shade } from './pixels';
import { toCanvas } from './icons';

type Mesh = Phaser.GameObjects.Mesh3D;
type World3D = Phaser.GameObjects.World3D;
/** 0 오른쪽(+x), 1 왼쪽(-x), 2 위, 3 아래, 4 뒤(+z), 5 앞(-z). 생물은 앞을 본다 */
type Painter = (p: Px, face: number) => void;
interface Part {
  id: string; size: [number, number, number]; pivot: [number, number, number]; off?: [number, number, number];
  paint: Painter; role?: 'head' | 'leg' | 'arm' | 'wing' | 'wool' | 'spider';
  /** 다리가 움직이는 박자 */
  sign?: number; rot?: [number, number, number]; tail?: Part[];
}
const FRONT = 5;
const plain = (c: string, amp = 0.09): Painter => (p) => { p.grain(c, amp, 3); };
const face = (c: string, art: (p: Px) => void, amp = 0.08): Painter => (p, f) => { p.grain(c, amp, 3); if (f === FRONT) art(p); };
const patches = (c: string, d: string): Painter => (p) => { p.grain(c, 0.09, 3); p.each((x, y) => (p.blot(x, y, 5, 3) > 0.56 ? shade(d, 0.92 + p.r() * 0.1) : null)); };
const eyes = (p: Px, y: number, l: number, r: number, white = '#ffffff', dark = '#1a1a1a'): void => { p.set(l, y, white).set(l + 1, y, dark).set(r, y, dark).set(r + 1, y, white); };
const legs4 = (size: [number, number, number], x: number, z0: number, z1: number, paint: Painter): Part[] =>
  [[-x, z0, 1], [x, z0, -1], [-x, z1, -1], [x, z1, 1]].map(([px, pz, sign], i) => ({ id: 'leg' + i, size, pivot: [px, size[1], pz], off: [0, -size[1] / 2, 0], paint, role: 'leg', sign }) as Part);
const biped = (skin: string, shirt: string, pants: string, headArt: (p: Px) => void, limb: number, armSkin: boolean): Part[] => [
  { id: 'head', size: [8, 8, 8], pivot: [0, 24, 0], off: [0, 4, 0], paint: face(skin, headArt), role: 'head' },
  { id: 'body', size: [8, 12, 4], pivot: [0, 18, 0], paint: (p, f) => { plain(shirt)(p, f); if (f === FRONT && armSkin) p.rect(3, 0, 2, 2, skin); if (!armSkin && f !== 2 && f !== 3) for (let y = 1; y < 10; y += 2) p.rect(1, y, p.w - 2, 1, '#5d5d5d'); } },
  ...[-1, 1].map((s): Part => ({ id: 'arm' + s, size: [limb, 12, limb], pivot: [s * (4 + limb / 2), 22, 0], off: [0, -4, 0], role: 'arm', sign: s, paint: (p, f) => { plain(skin)(p, f); if (armSkin && f !== 3) p.rect(0, 0, p.w, f === 2 ? p.h : 4, shirt).dust(0.06); } })),
  ...[-1, 1].map((s): Part => ({ id: 'leg' + s, size: [limb, 12, limb], pivot: [s * 2, 12, 0], off: [0, -6, 0], role: 'leg', sign: s, paint: (p, f) => { plain(pants)(p, f); if (armSkin && f !== 2) p.rect(0, 10, p.w, 2, '#4a4a4a'); } })),
];

const SPIDER_LEGS: Part[] = [-1, 1].flatMap((s) => [0, 1, 2, 3].map((k): Part => ({
  id: `leg${s}${k}`, size: [13, 1.6, 1.6], pivot: [s * 3, 8, -3 + k * 2], off: [s * 6.5, 0, 0], paint: plain('#3d342c'), role: 'spider', sign: s * (k % 2 ? 1 : -1), rot: [0, s * (0.75 - k * 0.5), s * -0.52],
})));

const MODELS: Record<MobType, Part[]> = {
  pig: [
    { id: 'body', size: [10, 8, 16], pivot: [0, 10, 1], paint: plain('#eda6a0') },
    { id: 'head', size: [8, 8, 8], pivot: [0, 12, -7], off: [0, 0, -3], role: 'head', paint: face('#eda6a0', (p) => eyes(p, 3, 0, 6)),
      tail: [{ id: 'snout', size: [4, 3, 1], pivot: [0, 10.5, -14.4], paint: face('#df8a85', (p) => { p.set(0, 1, '#8a4540').set(3, 1, '#8a4540'); }) }] },
    ...legs4([4, 6, 4], 3, -5, 7, (p, f) => { plain('#e79b95')(p, f); if (f !== 2) p.rect(0, 5, 4, 1, '#9a605b'); }),
  ],
  cow: [
    { id: 'body', size: [12, 10, 18], pivot: [0, 17, 1], paint: patches('#4b3628', '#e8e5df') },
    { id: 'udder', size: [4, 1.5, 6], pivot: [0, 11.4, 6], paint: plain('#e5a8a0') },
    { id: 'head', size: [8, 8, 6], pivot: [0, 20, -8], off: [0, 0, -3], role: 'head', paint: face('#4b3628', (p) => { p.rect(3, 0, 2, 4, '#e8e5df').rect(1, 5, 6, 3, '#d9c4ae').set(2, 6, '#3a2a20').set(5, 6, '#3a2a20'); eyes(p, 3, 0, 6); }),
      tail: [-1, 1].map((s): Part => ({ id: 'horn' + s, size: [1, 3, 1], pivot: [s * 4.5, 24, -10], paint: plain('#d8d4c4') })) },
    ...legs4([4, 12, 4], 4, -6, 7, (p, f) => { plain('#443022')(p, f); if (f !== 2) p.rect(0, 10, 4, 2, '#2b2420'); }),
  ],
  sheep: [
    { id: 'body', size: [8, 7, 15], pivot: [0, 14, 1], paint: plain('#e0b8a4') },
    { id: 'wool', size: [11.5, 10, 17.5], pivot: [0, 14.8, 1], paint: plain('#f0f0ee', 0.07), role: 'wool' },
    { id: 'head', size: [6, 6, 8], pivot: [0, 18.5, -7], off: [0, 0, -3], role: 'head', paint: face('#dcb49f', (p) => { eyes(p, 2, 0, 4); p.rect(2, 4, 2, 1, '#b7867a'); }),
      tail: [{ id: 'cap', size: [7.2, 4.4, 5.6], pivot: [0, 20.6, -8.4], paint: plain('#f0f0ee', 0.07), role: 'wool' }] },
    ...legs4([3.6, 11, 3.6], 3, -4.5, 6, plain('#d8b09c')),
  ],
  chicken: [
    { id: 'body', size: [6, 6, 8], pivot: [0, 8, 0], paint: plain('#f2f2f0', 0.05) },
    { id: 'tailf', size: [3, 3, 2], pivot: [0, 10.6, 4.4], paint: plain('#e2e2de', 0.05) },
    { id: 'head', size: [4, 6, 3], pivot: [0, 11, -4], off: [0, 2, 0], role: 'head', paint: (p, f) => { plain('#f2f2f0', 0.05)(p, f); if (f < 2) p.set(1, 1, '#1a1a1a'); },
      tail: [{ id: 'beak', size: [3.4, 1.8, 2], pivot: [0, 13, -6.4], paint: plain('#e8a52c') }, { id: 'wattle', size: [1.6, 2, 1], pivot: [0, 11.2, -5.9], paint: plain('#c9302a') }, { id: 'comb', size: [1, 1.5, 3], pivot: [0, 16.6, -4], paint: plain('#c9302a') }] },
    ...[-1, 1].map((s): Part => ({ id: 'wing' + s, size: [1, 4, 6], pivot: [s * 3.4, 10.4, 0], off: [0, -2, 0], role: 'wing', sign: s, paint: plain('#e4e4e0', 0.05) })),
    ...[-1, 1].map((s): Part => ({ id: 'leg' + s, size: [1.2, 5, 1.2], pivot: [s * 1.6, 5, 0.4], off: [0, -2.5, 0], role: 'leg', sign: s, paint: plain('#e0a030') })),
  ],
  zombie: biped('#5d8f4a', '#2f8a86', '#3d3f8c', (p) => { p.rect(1, 3, 2, 2, '#16240f').rect(5, 3, 2, 2, '#16240f').rect(3, 5, 2, 1, '#48703a').rect(2, 6, 4, 1, '#2c4523'); }, 4, true),
  skeleton: biped('#cfcfcb', '#b9b9b4', '#cfcfcb', (p) => { p.rect(1, 3, 2, 2, '#2a2a2a').rect(5, 3, 2, 2, '#2a2a2a').rect(3, 5, 2, 1, '#555555').rect(1, 6, 6, 1, '#4a4a4a'); }, 2, false),
  creeper: [
    { id: 'head', size: [8, 8, 8], pivot: [0, 18, 0], off: [0, 4, 0], role: 'head', paint: (p, f) => {
      p.each((x, y) => shade(p.blot(x, y, 2) > 0.5 ? '#58b04c' : '#79c96b', 0.85 + p.r() * 0.25));
      if (f === FRONT) p.rect(1, 2, 2, 2, '#0c120a').rect(5, 2, 2, 2, '#0c120a').rect(3, 4, 2, 2, '#0c120a').rect(2, 5, 4, 2, '#0c120a').rect(3, 7, 2, 1, '#2c5a26');
    } },
    { id: 'body', size: [8, 12, 4], pivot: [0, 12, 0], paint: (p) => { p.each((x, y) => shade(p.blot(x, y, 2) > 0.5 ? '#4fa343' : '#6cbc5f', 0.85 + p.r() * 0.25)); } },
    ...legs4([4, 6, 4], 2, -3.4, 3.4, (p, f) => { plain('#4a983f', 0.2)(p, f); if (f !== 2) p.rect(0, 5, 4, 1, '#22311f'); }),
  ],
  spider: [
    { id: 'body', size: [10, 8, 12], pivot: [0, 9, 8], paint: (p, f) => { plain('#352d27', 0.16)(p, f); if (f === 2) p.rect(4, 3, 2, 5, '#6d1f1a').rect(3, 5, 4, 1, '#6d1f1a'); } },
    { id: 'neck', size: [6, 6, 6], pivot: [0, 8.6, 0], paint: plain('#40372f', 0.14) },
    { id: 'head', size: [8, 8, 8], pivot: [0, 8.6, -3], off: [0, 0, -4], role: 'head', paint: face('#3a3129', (p) => { p.rect(1, 3, 2, 2, '#c81e1e').rect(5, 3, 2, 2, '#c81e1e').set(3, 1, '#a01717').set(4, 1, '#a01717').set(0, 1, '#a01717').set(7, 1, '#a01717').set(1, 3, '#ff7a6a').set(5, 3, '#ff7a6a').rect(2, 6, 1, 2, '#1c1713').rect(5, 6, 1, 2, '#1c1713'); }) },
    ...SPIDER_LEGS,
  ],
};
/** 1인칭으로 보이는 팔. 긴 쪽이 앞뒤(z)이고 앞쪽 끝이 손 */
export const ARM: Part = { id: 'arm', size: [4, 4, 12], pivot: [0, 0, 0], paint: (p, f) => {
  plain('#d79c74', 0.05)(p, f);
  const cut = (x: number): boolean => (f === 0 ? x > 5 : f === 1 ? x > 5 : false);
  if (f < 2) p.each((x, y) => (cut(f === 0 ? x : 11 - x) ? null : shade('#3f7fb5', 0.92 + p.r() * 0.12)));
  if (f === 2 || f === 3) p.each((x, y) => (y > 5 ? shade('#3f7fb5', 0.92 + p.r() * 0.12) : null));
  if (f === 4) p.grain('#3f7fb5', 0.05, 3);
  const k = [0.72, 0.86, 1, 0.55, 0.7, 0.8][f];
  p.each((x, y) => shade(p.get(x, y), k));
} };
const each = (ps: Part[], f: (p: Part) => void): void => ps.forEach((p) => { f(p); if (p.tail) each(p.tail, f); });
/** 상자의 면별 그림 크기 */
const faceSize = ([w, h, d]: [number, number, number], f: number): [number, number] => {
  const r = (v: number): number => Math.max(1, Math.round(v));
  return f < 2 ? [r(d), r(h)] : f < 4 ? [r(w), r(d)] : [r(w), r(h)];
};

/** 모든 생물의 면을 그림판 한 장에 모은다 */
export function buildMobAtlas(textures: Phaser.Textures.TextureManager): void {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  const frames: [string, number, number, number, number][] = [];
  let x = 0, y = 0, row = 0;
  for (const [type, parts] of Object.entries({ ...MODELS, player: [ARM] })) each(parts, (p) => {
    for (let f = 0; f < 6; f++) {
      const [w, h] = faceSize(p.size, f);
      const px = new Px(`${type}.${p.id}.${f}`, w, h);
      p.paint(px, f);
      if (x + w + 2 > 512) { x = 0; y += row + 2; row = 0; }
      // 가장자리를 1픽셀 늘려 옆 그림이 비치지 않게 한다
      const t = toCanvas(px);
      g.drawImage(t, x, y, w + 2, h + 2);
      g.drawImage(t, x + 1, y + 1);
      frames.push([`${type}.${p.id}.${f}`, x + 1, y + 1, w, h]);
      x += w + 2;
      row = Math.max(row, h);
    }
  });
  if (y + row > 256) throw new Error('생물 그림판이 넘쳤습니다');
  const t = textures.addCanvas('mobs', c)!;
  for (const [n, a, b, w, h] of frames) t.add(n, 0, a, b, w, h);
}

export class MobView {
  readonly root: Mesh;
  private boxes: Mesh[] = [];
  private joints: { p: Part; m: Mesh }[] = [];
  private wool: Mesh[] = [];
  private tint = -1;

  constructor(world: World3D, readonly mob: Mob) {
    this.root = world.addContainer(0, 0, 0);
    const build = (parts: Part[], parent: Mesh, base: [number, number, number]): void => {
      for (const p of parts) {
        const j = world.addContainer((p.pivot[0] - base[0]) / 16, (p.pivot[1] - base[1]) / 16, (p.pivot[2] - base[2]) / 16);
        const o = p.off ?? [0, 0, 0];
        const b = world.addBox(o[0] / 16, o[1] / 16, o[2] / 16, p.size[0] / 16, p.size[1] / 16, p.size[2] / 16, 'mobs', [0, 1, 2, 3, 4, 5].map((f) => `${mob.type}.${p.id}.${f}`) as unknown as string);
        b.setLighting(false);
        j.add(b);
        parent.add(j);
        this.boxes.push(b);
        this.joints.push({ p, m: j });
        if (p.role === 'wool') this.wool.push(b);
        if (p.rot) j.setRotation(...p.rot);
        if (p.tail) build(p.tail, j, p.pivot);
      }
    };
    build(MODELS[mob.type], this.root, [0, 0, 0]);
  }

  update(ox: number, oz: number, light: [number, number, number], t: number): void {
    const m = this.mob, sw = Math.sin(m.phase) * m.stride;
    this.root.setPosition(m.x - ox, m.y, m.z - oz).setRotation(0, m.yaw, 0);
    const puff = m.fuse > 0 ? 1 + m.fuse * 0.12 + Math.sin(m.fuse * 40) * 0.03 : 1;
    this.root.setScale(m.scale * puff, m.scale * (puff > 1 ? 1 + m.fuse * 0.05 : 1), m.scale * puff);
    for (const { p, m: j } of this.joints) switch (p.role) {
      case 'head': j.setRotation(m.headPitch, m.headYaw, 0); break;
      case 'leg': j.setRotation(sw * p.sign! * 0.75, 0, 0); break;
      case 'arm':
        if (m.type === 'zombie') j.setRotation(1.45 - Math.sin(m.swing * Math.PI) * 0.9 + Math.sin(t * 1.7 + p.sign!) * 0.05, 0, 0);
        else j.setRotation(m.swing > 0.2 ? 1.5 : -sw * p.sign! * 0.6, m.swing > 0.2 ? p.sign! * 0.35 : 0, 0);
        break;
      case 'wing': j.setRotation(0, 0, p.sign! * (m.ground ? 0 : 0.9 + Math.sin(t * 30) * 0.7)); break;
      case 'spider': j.setRotation(0, p.rot![1] + sw * p.sign! * 0.35, p.rot![2]); break;
    }
    for (const w of this.wool) w.setVisible(!m.sheared);
    let [r, g, b] = light;
    if (m.hurtT > 0.1) { r = Math.min(1, r + 0.45); g *= 0.45; b *= 0.45; }
    else if (m.fuse > 0 && Math.sin(m.fuse * 26) > 0) { r = g = b = 1; }
    else if (m.onFire > 0) { r = 1; g = Math.max(g, 0.62); b *= 0.6; }
    const c = ((r * 255) << 16) | ((g * 255) << 8) | (b * 255);
    if (c !== this.tint) {
      this.tint = c;
      for (const x of this.boxes) x.setTint(c);
    }
  }
  destroy(): void { this.root.destroy(); }
}
