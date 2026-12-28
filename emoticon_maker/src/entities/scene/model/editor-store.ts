import { create } from 'zustand';
import type { EmoticonDoc, EmoticonItem, Frame, SceneObject, ShapeObject, StrokeObject, TextObject } from '@/shared/api';
import { uid } from '@/shared/lib';
import { cloneObjects, createDoc, createFrame } from '../lib/factory';

export type Tool = 'select' | 'pen' | 'eraser' | 'fill' | 'shape' | 'text';
export type Backdrop = 'checker' | 'white' | 'chat' | 'dark';
type Update<T> = (value: T) => T;

const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;

interface EditorState {
  itemId: string | null;
  width: number;
  height: number;
  doc: EmoticonDoc;
  frameIndex: number;
  selection: string[];
  past: EmoticonDoc[];
  future: EmoticonDoc[];
  lastEdit: { key: string; at: number } | null;

  tool: Tool;
  brush: Pick<StrokeObject, 'size' | 'color' | 'pressure' | 'fill'>;
  eraserSize: number;
  fillColor: string;
  shapeStyle: Pick<ShapeObject, 'shape' | 'fill' | 'stroke' | 'strokeWidth'>;
  textStyle: Pick<TextObject, 'font' | 'size' | 'color' | 'outline' | 'outlineWidth'>;
  onionSkin: boolean;
  backdrop: Backdrop;
  clipboard: SceneObject[];
}

interface EditorActions {
  open(item: Pick<EmoticonItem, 'id' | 'width' | 'height' | 'doc'>): void;
  setStyle(patch: Partial<Pick<EditorState, 'tool' | 'brush' | 'eraserSize' | 'fillColor' | 'shapeStyle' | 'textStyle' | 'onionSkin' | 'backdrop'>>): void;
  /** 같은 key로 이어지는 수정은 실행 취소 한 번으로 묶인다. 'drag:'로 시작하면 시간 제한 없이 묶는다. */
  commit(update: Update<EmoticonDoc>, key?: string): void;
  editObjects(update: Update<SceneObject[]>, key?: string): void;
  editSelected(update: Update<SceneObject>, key?: string): void;
  add(objects: SceneObject[], select?: boolean): void;
  select(ids: string[]): void;
  removeSelected(): void;
  duplicateSelected(): void;
  reorderSelected(to: 'front' | 'forward' | 'backward' | 'back'): void;
  group(): void;
  ungroup(): void;
  copy(): void;
  paste(allFrames?: boolean): void;
  undo(): void;
  redo(): void;
  goToFrame(index: number): void;
  addFrame(mode: 'copy' | 'blank'): void;
  removeFrame(index: number): void;
  moveFrame(from: number, to: number): void;
  setFrameMs(index: number | 'all', ms: number): void;
  setFrames(frames: Frame[]): void;
  resize(width: number, height: number, doc: EmoticonDoc): void;
}

export const useEditor = create<EditorState & EditorActions>()((set, get) => {
  /** 문서를 바꾼 뒤에도 프레임 번호와 선택이 유효하도록 맞춘다. */
  const settle = (doc: EmoticonDoc, frameIndex = get().frameIndex) => {
    const index = Math.min(frameIndex, doc.frames.length - 1);
    const ids = new Set(doc.frames[index].objects.map((o) => o.id));
    return { doc, frameIndex: index, selection: get().selection.filter((id) => ids.has(id)) };
  };
  const selected = () => {
    const { doc, frameIndex, selection } = get();
    return doc.frames[frameIndex].objects.filter((o) => selection.includes(o.id));
  };

  return {
    itemId: null, width: 360, height: 360, doc: createDoc(), frameIndex: 0, selection: [],
    past: [], future: [], lastEdit: null,
    tool: 'pen',
    brush: { size: 8, color: '#1d2b3a', pressure: true, fill: null },
    eraserSize: 20,
    fillColor: '#ffd84d',
    shapeStyle: { shape: 'ellipse', fill: '#ffffff', stroke: '#1d2b3a', strokeWidth: 6 },
    textStyle: { font: 'Jua', size: 56, color: '#1d2b3a', outline: '#ffffff', outlineWidth: 6 },
    onionSkin: true, backdrop: 'checker', clipboard: [],

    open: ({ id, width, height, doc }) => set({ itemId: id, width, height, doc, frameIndex: 0, selection: [], past: [], future: [], lastEdit: null }),
    setStyle: (patch) => set(patch),

    commit(update, key) {
      const { doc, past, lastEdit } = get();
      const next = update(doc);
      if (next === doc) return;
      const now = Date.now();
      const joined = key !== undefined && lastEdit?.key === key && (key.startsWith('drag:') || now - lastEdit.at < COALESCE_MS);
      set({
        ...settle(next),
        past: joined ? past : [...past, doc].slice(-HISTORY_LIMIT),
        future: [],
        lastEdit: key === undefined ? null : { key, at: now },
      });
    },
    editObjects(update, key) {
      const index = get().frameIndex;
      get().commit((doc) => ({ ...doc, frames: doc.frames.map((f, i) => (i === index ? { ...f, objects: update(f.objects) } : f)) }), key);
    },
    editSelected(update, key) {
      const ids = new Set(get().selection);
      if (ids.size) get().editObjects((objects) => objects.map((o) => (ids.has(o.id) ? update(o) : o)), key);
    },
    add(objects, select = false) {
      get().editObjects((current) => [...current, ...objects]);
      if (select) set({ selection: objects.map((o) => o.id), tool: 'select' });
    },
    select: (ids) => set({ selection: ids }),
    removeSelected() {
      const ids = new Set(get().selection);
      if (ids.size) get().editObjects((objects) => objects.filter((o) => !ids.has(o.id)));
    },
    duplicateSelected() {
      const copies = cloneObjects(selected(), 12);
      if (copies.length) get().add(copies, true);
    },
    reorderSelected(to) {
      const ids = new Set(get().selection);
      if (!ids.size) return;
      get().editObjects((objects) => {
        const picked = objects.filter((o) => ids.has(o.id));
        const rest = objects.filter((o) => !ids.has(o.id));
        if (to === 'front') return [...rest, ...picked];
        if (to === 'back') return [...picked, ...rest];
        const edge = to === 'forward' ? objects.findLastIndex((o) => ids.has(o.id)) : objects.findIndex((o) => ids.has(o.id));
        const below = objects.slice(0, edge).filter((o) => !ids.has(o.id)).length;
        const position = Math.max(0, Math.min(rest.length, to === 'forward' ? below + 1 : below - 1));
        return [...rest.slice(0, position), ...picked, ...rest.slice(position)];
      });
    },
    group() {
      const groupId = uid();
      if (get().selection.length > 1) get().editSelected((o) => ({ ...o, groupId }));
    },
    ungroup: () => get().editSelected(({ groupId: _, ...o }) => o),
    copy() {
      const objects = selected();
      if (objects.length) set({ clipboard: objects });
    },
    paste(allFrames = false) {
      const { clipboard } = get();
      if (!clipboard.length) return;
      if (allFrames) get().commit((doc) => ({ ...doc, frames: doc.frames.map((f) => ({ ...f, objects: [...f.objects, ...cloneObjects(clipboard)] })) }));
      else get().add(cloneObjects(clipboard, 12), true);
    },

    undo() {
      const { past, future, doc } = get();
      if (past.length) set({ ...settle(past[past.length - 1]), past: past.slice(0, -1), future: [doc, ...future], lastEdit: null });
    },
    redo() {
      const { past, future, doc } = get();
      if (future.length) set({ ...settle(future[0]), past: [...past, doc], future: future.slice(1), lastEdit: null });
    },

    goToFrame: (index) => set((s) => settle(s.doc, Math.max(0, index))),
    addFrame(mode) {
      const { frameIndex } = get();
      get().commit((doc) => {
        const source = doc.frames[frameIndex];
        const frame = createFrame(mode === 'copy' ? source.objects : [], source.ms);
        return { ...doc, frames: doc.frames.toSpliced(frameIndex + 1, 0, frame) };
      });
      get().goToFrame(frameIndex + 1);
    },
    removeFrame(index) {
      if (get().doc.frames.length > 1) get().commit((doc) => ({ ...doc, frames: doc.frames.toSpliced(index, 1) }));
    },
    moveFrame(from, to) {
      if (from === to) return;
      get().commit((doc) => {
        const frames = [...doc.frames];
        const [moved] = frames.splice(from, 1);
        frames.splice(to, 0, moved);
        return { ...doc, frames };
      });
      get().goToFrame(to);
    },
    setFrameMs: (index, ms) => get().commit(
      (doc) => ({ ...doc, frames: doc.frames.map((f, i) => (index === 'all' || i === index ? { ...f, ms } : f)) }), `ms:${index}`),
    setFrames(frames) {
      get().commit((doc) => ({ ...doc, frames }));
      get().goToFrame(0);
    },
    resize: (width, height, doc) => set({ ...settle(doc), width, height, past: [], future: [], lastEdit: null }),
  };
});

export const useCurrentFrame = () => useEditor((s) => s.doc.frames[s.frameIndex]);
