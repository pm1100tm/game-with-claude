/** 2D 아핀 행렬. DOMMatrix와 같은 [a, b, c, d, e, f] 순서. */
export type Mat = [number, number, number, number, number, number];
export interface Point { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

export const identity = (): Mat => [1, 0, 0, 1, 0, 0];
export const translate = (x: number, y: number): Mat => [1, 0, 0, 1, x, y];
export const scale = (x: number, y = x): Mat => [x, 0, 0, y, 0, 0];
export const rotate = (rad: number): Mat => [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0];

/** 오른쪽 행렬이 먼저 적용된다. */
export const multiply = (...ms: Mat[]): Mat => ms.reduce((p, q) => [
  p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
  p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3],
  p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5],
]);
export const invert = ([a, b, c, d, e, f]: Mat): Mat => {
  const det = a * d - b * c || 1e-9;
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
};
export const apply = ([a, b, c, d, e, f]: Mat, { x, y }: Point): Point => ({ x: a * x + c * y + e, y: b * x + d * y + f });
/** 한 점을 고정한 채 변환한다. */
export const about = (p: Point, m: Mat): Mat => multiply(translate(p.x, p.y), m, translate(-p.x, -p.y));

export const rotationOf = (m: Mat) => Math.atan2(m[1], m[0]);
/** 넓이 기준 평균 배율 */
export const scaleOf = (m: Mat) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

export const corners = ({ x, y, w, h }: Box): Point[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
export const centerOf = ({ x, y, w, h }: Box): Point => ({ x: x + w / 2, y: y + h / 2 });
export const boxOf = (points: Point[], pad = 0): Box => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  return points.length ? { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 } : { x: 0, y: 0, w: 0, h: 0 };
};
export const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
