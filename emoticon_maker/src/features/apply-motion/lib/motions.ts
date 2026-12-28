import { createFrame, worldBox } from '@/entities/scene';
import type { Frame, SceneObject } from '@/shared/api';
import { about, centerOf, identity, multiply, rotate, scale, translate, type Box, type Mat } from '@/shared/lib';

interface Pose { m: Mat; opacity?: number }
export interface Motion {
  id: string;
  name: string;
  hint: string;
  frames: number;
  /** t는 0보다 크고 1 이하. t=1은 원래 자세라 썸네일(마지막 프레임)이 항상 온전하다. */
  pose?: (t: number, box: Box, strength: number) => Pose;
  /** 획의 점을 프레임마다 흔드는 정도 */
  boil?: number;
}

const TAU = Math.PI * 2;
const foot = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h });
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export const MOTIONS: Motion[] = [
  { id: 'bounce', name: '통통', hint: '발을 붙이고 튀어 오르기', frames: 10, pose: (t, b, s) => {
    const up = Math.sin(Math.PI * t);
    // 떠 있을 때는 길쭉하고, 땅에 닿기 직전과 직후에는 납작하다.
    const stretch = 0.12 * s * (up - 4 * up * (1 - up) * 0.9);
    return { m: multiply(translate(0, -b.h * 0.16 * s * up), about(foot(b), scale(1 - stretch * 0.6, 1 + stretch))) };
  } },
  { id: 'sway', name: '흔들흔들', hint: '좌우로 갸웃거리기', frames: 12, pose: (t, b, s) => ({ m: about(foot(b), rotate(0.16 * s * Math.sin(TAU * t))) }) },
  { id: 'shiver', name: '부들부들', hint: '화나거나 추울 때', frames: 6, pose: (t, b, s) => ({ m: t === 1 ? identity() : translate(b.w * 0.025 * s * (Math.round(t * 6) % 2 ? 1 : -1), 0) }) },
  { id: 'pulse', name: '두근두근', hint: '커졌다 작아지기', frames: 10, pose: (t, b, s) => ({ m: about(centerOf(b), scale(1 + 0.12 * s * Math.sin(Math.PI * t) ** 2)) }) },
  { id: 'float', name: '둥실', hint: '천천히 떠다니기', frames: 14, pose: (t, b, s) => ({ m: translate(0, -b.h * 0.07 * s * Math.sin(Math.PI * t) ** 2) }) },
  { id: 'spin', name: '빙글', hint: '한 바퀴 돌기', frames: 12, pose: (t, b) => ({ m: about(centerOf(b), rotate(TAU * t)) }) },
  { id: 'pop', name: '뿅 등장', hint: '작은 점에서 튀어나오기', frames: 8, pose: (t, b) => ({ m: about(centerOf(b), scale(Math.max(0.05, easeOutBack(t)))) }) },
  { id: 'slide', name: '쏙 등장', hint: '왼쪽에서 미끄러져 들어오기', frames: 8, pose: (t, b) => ({ m: translate(-(b.x + b.w) * (1 - easeOut(t)), 0) }) },
  { id: 'fade', name: '스르륵', hint: '서서히 나타나기', frames: 8, pose: (t) => ({ m: identity(), opacity: t }) },
  { id: 'boil', name: '손그림 떨림', hint: '펜으로 그린 선이 살아 움직이기', frames: 4, boil: 1 },
];

/** 같은 입력이면 항상 같은 값이 나오는 -1~1 난수 */
const noise = (a: number, b: number, c: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
};

/** 이웃한 점끼리 부드럽게 이어지는 흔들림을 준다. */
function boilStroke(o: SceneObject, frame: number, amount: number): SceneObject {
  if (o.kind !== 'stroke') return o;
  const wave = (i: number, axis: number) => {
    const k = i / 6, n = Math.floor(k), f = k - n;
    return noise(n, frame, axis) * (1 - f) + noise(n + 1, frame, axis) * f;
  };
  return { ...o, points: o.points.map(([x, y, p], i) => [x + wave(i, 1) * amount, y + wave(i, 2) * amount, p]) };
}

/** 한 장의 그림에서 움직이는 프레임들을 만든다. targets가 비면 전체가 움직인다. */
export function buildMotion(base: SceneObject[], targets: string[], motion: Motion, { count, strength, ms }: { count: number; strength: number; ms: number }): Frame[] {
  const moving = new Set(targets.length ? targets : base.map((o) => o.id));
  const box = worldBox(base.filter((o) => moving.has(o.id)));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count;
    const pose = motion.pose?.(t, box, strength);
    return createFrame(base.map((o) => {
      if (!moving.has(o.id)) return o;
      if (motion.boil) return i === count - 1 ? o : boilStroke(o, i, motion.boil * strength * 1.6);
      return pose ? { ...o, m: multiply(pose.m, o.m), opacity: o.opacity * (pose.opacity ?? 1) } : o;
    }), ms);
  });
}
