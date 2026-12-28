/** 서버와 클라이언트가 함께 쓰는 데이터 계약 */
import { z } from 'zod';
import { EMOTICON_TYPES, FRAME_MS } from '../config/kakao-spec.ts';

const num = z.number().finite();
const id = z.string().min(1).max(80);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const matrix = z.tuple([num, num, num, num, num, num]);
const point = z.tuple([num, num, num]);

const erasure = z.object({ points: z.array(point).max(5000), size: num.positive() });

const base = {
  id,
  /** 로컬 좌표 → 캔버스 좌표 아핀 행렬 [a,b,c,d,e,f] */
  m: matrix,
  opacity: num.min(0).max(1),
  groupId: id.optional(),
  hidden: z.boolean().optional(),
  erasures: z.array(erasure).max(500).optional(),
};

export const strokeSchema = z.object({
  ...base,
  kind: z.literal('stroke'),
  points: z.array(point).min(1).max(5000),
  size: num.positive().max(200),
  color,
  /** 필압 반영 여부 */
  pressure: z.boolean(),
  fill: color.nullable(),
});
export const SHAPES = ['ellipse', 'rect', 'triangle', 'star', 'heart', 'bubble', 'line'] as const;
export const shapeSchema = z.object({
  ...base,
  kind: z.literal('shape'),
  shape: z.enum(SHAPES),
  w: num.positive(),
  h: num.nonnegative(),
  fill: color.nullable(),
  stroke: color.nullable(),
  strokeWidth: num.min(0).max(100),
});
export const textSchema = z.object({
  ...base,
  kind: z.literal('text'),
  text: z.string().max(200),
  font: z.string().max(60),
  size: num.positive().max(400),
  color,
  outline: color.nullable(),
  outlineWidth: num.min(0).max(60),
});
export const imageSchema = z.object({
  ...base,
  kind: z.literal('image'),
  assetId: id,
  w: num.positive(),
  h: num.positive(),
  /** 채우기 도구가 만든 면 */
  isFill: z.boolean().optional(),
});
export const objectSchema = z.discriminatedUnion('kind', [strokeSchema, shapeSchema, textSchema, imageSchema]);

export const frameSchema = z.object({
  id,
  ms: num.min(FRAME_MS.min).max(FRAME_MS.max),
  objects: z.array(objectSchema).max(1000),
});
export const docSchema = z.object({
  version: z.literal(1),
  /** 그림 전체를 감싸는 스티커 테두리 */
  outline: z.object({ color, width: num.min(1).max(30) }).nullable(),
  frames: z.array(frameSchema).min(1).max(24),
});

export type Matrix = z.infer<typeof matrix>;
export type StrokePoint = z.infer<typeof point>;
export type StrokeObject = z.infer<typeof strokeSchema>;
export type ShapeObject = z.infer<typeof shapeSchema>;
export type TextObject = z.infer<typeof textSchema>;
export type ImageObject = z.infer<typeof imageSchema>;
export type SceneObject = z.infer<typeof objectSchema>;
export type Frame = z.infer<typeof frameSchema>;
export type EmoticonDoc = z.infer<typeof docSchema>;

export const iconSchema = z.object({
  itemId: id,
  /** 1이면 그림 전체, 클수록 확대 */
  zoom: num.min(0.5).max(6),
  /** 중심 이동(-1~1, 그림 크기 비율) */
  dx: num.min(-1).max(1),
  dy: num.min(-1).max(1),
});
export type IconConfig = z.infer<typeof iconSchema>;

export const createProjectSchema = z.object({ type: z.enum(EMOTICON_TYPES), title: z.string().trim().min(1).max(60) });
export const updateProjectSchema = z.object({
  title: z.string().trim().min(1).max(60),
  series: z.string().max(60),
  author: z.string().max(40),
  description: z.string().max(1000),
  icon: iconSchema.nullable(),
  coverIds: z.array(id).max(4),
}).partial();
export const updateItemSchema = z.object({
  label: z.string().max(40),
  width: z.number().int().min(16).max(1080),
  height: z.number().int().min(16).max(1080),
  doc: docSchema,
}).partial();
export const reorderSchema = z.object({ ids: z.array(id).max(100) });
export const createPartSchema = z.object({ name: z.string().trim().min(1).max(40), objects: z.array(objectSchema).min(1).max(1000) });

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type CreatePartInput = z.infer<typeof createPartSchema>;

export interface EmoticonItem {
  id: string;
  projectId: string;
  position: number;
  label: string;
  width: number;
  height: number;
  doc: EmoticonDoc;
  updatedAt: number;
}
export interface Project {
  id: string;
  type: CreateProjectInput['type'];
  title: string;
  series: string;
  author: string;
  description: string;
  icon: IconConfig | null;
  coverIds: string[];
  createdAt: number;
  updatedAt: number;
}
export interface ProjectDetail extends Project {
  items: EmoticonItem[];
}
export interface ProjectSummary extends Project {
  drawnCount: number;
  totalCount: number;
  /** 목록에서 보여 줄 그림(최대 4개) */
  samples: Pick<EmoticonItem, 'id' | 'width' | 'height' | 'doc'>[];
}
export interface Part {
  id: string;
  name: string;
  objects: SceneObject[];
  createdAt: number;
}
