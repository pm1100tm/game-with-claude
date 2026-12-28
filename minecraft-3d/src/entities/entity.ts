import type { Session } from '../game/session';
import type { Body } from '../world/physics';

let next = 1;
export abstract class Entity implements Body {
  readonly id = next++;
  abstract readonly kind: 'mob' | 'drop' | 'arrow' | 'thrown' | 'tnt' | 'falling';
  vx = 0; vy = 0; vz = 0;
  yaw = 0;
  age = 0;
  ground = false;
  wall = false;
  dead = false;
  constructor(public x: number, public y: number, public z: number, public w: number, public h: number) {}
  abstract update(s: Session, dt: number): void;
}

/** yaw 0은 북쪽(-z), 커질수록 왼쪽(반시계)으로 돈다. pitch는 위가 + */
export const lookVec = (yaw: number, pitch: number): [number, number, number] => {
  const c = Math.cos(pitch);
  return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
};
/** 방향 번호: 0 북, 1 동, 2 남, 3 서 */
export const dirOf = (dx: number, dz: number): number => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz < 0 ? 0 : 2);
export const yawTo = (dx: number, dz: number): number => Math.atan2(-dx, -dz);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
