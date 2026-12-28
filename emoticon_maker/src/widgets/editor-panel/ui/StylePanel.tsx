import { Copy, FlipHorizontal2, Group, Trash2, Ungroup } from 'lucide-react';
import { useState } from 'react';
import { useCurrentFrame, useEditor, worldBox } from '@/entities/scene';
import { removeBackground } from '@/features/import-images';
import { SHAPES, type SceneObject, type ShapeObject, type TextObject } from '@/shared/api';
import { FONTS } from '@/shared/config';
import { about, centerOf, cx, multiply, scale } from '@/shared/lib';
import { Button, ColorField, IconButton, Segmented, Slider, toastError } from '@/shared/ui';

const SHAPE_NAMES: Record<ShapeObject['shape'], string> = { ellipse: '동그라미', rect: '네모', triangle: '세모', star: '별', heart: '하트', bubble: '말풍선', line: '선' };

type TextStyle = Pick<TextObject, 'font' | 'size' | 'color' | 'outline' | 'outlineWidth'>;
function TextStyleFields({ value, onChange }: { value: TextStyle; onChange: (patch: Partial<TextStyle>) => void }) {
  return (
    <>
      <div role="group" aria-label="글꼴" className="grid grid-cols-2 gap-1.5">
        {FONTS.map((f) => (
          <button type="button" key={f.family} aria-pressed={value.font === f.family} onClick={() => onChange({ font: f.family })} style={{ fontFamily: f.family }}
            className={cx('h-9 cursor-pointer rounded-lg ring-1 ring-inset', value.font === f.family ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-table')}>{f.name}</button>
        ))}
      </div>
      <Slider label="글자 크기" value={value.size} min={12} max={200} onChange={(size) => onChange({ size })} />
      <ColorField label="글자 색" value={value.color} onChange={(color) => color && onChange({ color })} />
      <ColorField label="외곽선" value={value.outline} allowNone onChange={(outline) => onChange({ outline, outlineWidth: value.outlineWidth || 6 })} />
      {value.outline && <Slider label="외곽선 두께" value={value.outlineWidth} min={1} max={24} onChange={(outlineWidth) => onChange({ outlineWidth })} />}
    </>
  );
}
type ShapeStyle = Pick<ShapeObject, 'fill' | 'stroke' | 'strokeWidth'>;
function ShapeStyleFields({ value, onChange }: { value: ShapeStyle; onChange: (patch: Partial<ShapeStyle>) => void }) {
  return (
    <>
      <ColorField label="안쪽 색" value={value.fill} allowNone onChange={(fill) => onChange({ fill })} />
      <ColorField label="선 색" value={value.stroke} allowNone onChange={(stroke) => onChange({ stroke, strokeWidth: value.strokeWidth || 4 })} />
      {value.stroke && <Slider label="선 두께" value={value.strokeWidth} min={1} max={40} onChange={(strokeWidth) => onChange({ strokeWidth })} />}
    </>
  );
}

function SelectedFields({ object }: { object: SceneObject }) {
  const { editSelected, setStyle, textStyle } = useEditor.getState();
  const [busy, setBusy] = useState(false);
  const patch = (value: Partial<SceneObject>) => editSelected((o) => ({ ...o, ...value }) as SceneObject, `style:${Object.keys(value)}`);

  if (object.kind === 'text') {
    return (
      <>
        <textarea key={object.id} aria-label="글자 내용" value={object.text} rows={2} maxLength={200} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => patch({ text: e.target.value })}
          className="w-full resize-y rounded-lg px-3 py-2 ring-1 ring-inset ring-line" />
        <TextStyleFields value={object} onChange={(value) => { patch(value); setStyle({ textStyle: { ...textStyle, ...value } }); }} />
      </>
    );
  }
  if (object.kind === 'shape') return <ShapeStyleFields value={object} onChange={patch} />;
  if (object.kind === 'stroke') {
    return (
      <>
        <ColorField label="선 색" value={object.color} onChange={(color) => color && patch({ color })} />
        <ColorField label="안쪽 색" value={object.fill} allowNone onChange={(fill) => patch({ fill })} />
        <Slider label="굵기" value={object.size} min={1} max={80} onChange={(size) => patch({ size })} />
      </>
    );
  }
  if (object.isFill) return <p className="text-sm text-ink-soft">채운 색을 바꾸려면 채우기 도구로 다시 누르세요.</p>;
  return (
    <Button className="w-full" disabled={busy} onClick={() => {
      setBusy(true);
      removeBackground(object.assetId)
        .then((assetId) => useEditor.getState().editObjects((objects) => objects.map((o) => (o.id === object.id ? { ...o, assetId } as SceneObject : o))), toastError)
        .finally(() => setBusy(false));
    }}>{busy ? '배경 지우는 중' : '단색 배경 지우기'}</Button>
  );
}

function SelectionPanel({ objects }: { objects: SceneObject[] }) {
  const { editSelected, removeSelected, duplicateSelected, group, ungroup } = useEditor.getState();
  const flip = () => { const c = centerOf(worldBox(objects)); editSelected((o) => ({ ...o, m: multiply(about(c, scale(-1, 1)), o.m) })); };
  const grouped = objects.some((o) => o.groupId);
  return (
    <div className="space-y-4">
      <div className="-mx-1 flex">
        <IconButton label="복제 (⌘D)" onClick={duplicateSelected}><Copy size={17} /></IconButton>
        <IconButton label="좌우 뒤집기" onClick={flip}><FlipHorizontal2 size={17} /></IconButton>
        <IconButton label="묶기 (⌘G)" disabled={objects.length < 2} onClick={group}><Group size={17} /></IconButton>
        <IconButton label="묶음 풀기 (⇧⌘G)" disabled={!grouped} onClick={ungroup}><Ungroup size={17} /></IconButton>
        <IconButton label="삭제 (Delete)" onClick={removeSelected} className="ml-auto text-fix"><Trash2 size={17} /></IconButton>
      </div>
      {objects.length === 1 ? <SelectedFields object={objects[0]} /> : <p className="text-sm text-ink-soft">그림 {objects.length}개를 골랐습니다.</p>}
      <Slider label="불투명도" value={Math.round(objects[0].opacity * 100)} min={5} max={100} unit="%" onChange={(v) => editSelected((o) => ({ ...o, opacity: v / 100 }), 'opacity')} />
    </div>
  );
}

export function StylePanel() {
  const { tool, selection, brush, eraserSize, fillColor, shapeStyle, textStyle, setStyle } = useEditor();
  const frame = useCurrentFrame();
  const selected = frame.objects.filter((o) => selection.includes(o.id));
  if (tool === 'select') {
    return selected.length ? <SelectionPanel objects={selected} /> : <p className="text-sm text-ink-soft">그림을 눌러 고르세요. 빈 곳에서 끌면 여러 개를 고릅니다.</p>;
  }
  return (
    <div className="space-y-4">
      {tool === 'pen' && (
        <>
          <Segmented label="펜 종류" value={brush.pressure ? 'pen' : 'marker'} onChange={(v) => setStyle({ brush: { ...brush, pressure: v === 'pen' } })}
            options={[{ value: 'pen', label: '붓펜' }, { value: 'marker', label: '사인펜' }]} />
          <Slider label="굵기" value={brush.size} min={1} max={80} onChange={(size) => setStyle({ brush: { ...brush, size } })} />
          <ColorField label="선 색" value={brush.color} onChange={(color) => color && setStyle({ brush: { ...brush, color } })} />
          <ColorField label="그리면서 안쪽 채우기" value={brush.fill} allowNone onChange={(fill) => setStyle({ brush: { ...brush, fill } })} />
        </>
      )}
      {tool === 'eraser' && <Slider label="지우개 크기" value={eraserSize} min={2} max={120} onChange={(v) => setStyle({ eraserSize: v })} />}
      {tool === 'fill' && (
        <>
          <ColorField label="채울 색" value={fillColor} onChange={(c) => c && setStyle({ fillColor: c })} />
          <p className="text-xs text-ink-soft">선으로 막힌 곳을 누르면 색이 채워집니다.</p>
        </>
      )}
      {tool === 'shape' && (
        <>
          <div role="group" aria-label="도형" className="grid grid-cols-3 gap-1.5">
            {SHAPES.map((shape) => (
              <button type="button" key={shape} aria-pressed={shapeStyle.shape === shape} onClick={() => setStyle({ shapeStyle: { ...shapeStyle, shape } })}
                className={cx('h-9 cursor-pointer rounded-lg text-sm ring-1 ring-inset', shapeStyle.shape === shape ? 'bg-ink text-white ring-ink' : 'ring-line hover:bg-table')}>{SHAPE_NAMES[shape]}</button>
            ))}
          </div>
          <ShapeStyleFields value={shapeStyle} onChange={(v) => setStyle({ shapeStyle: { ...shapeStyle, ...v } })} />
        </>
      )}
      {tool === 'text' && (
        <>
          <p className="text-xs text-ink-soft">그림판을 누르면 글자가 들어갑니다. 글꼴은 모두 상업적 이용이 가능한 OFL 글꼴입니다.</p>
          <TextStyleFields value={textStyle} onChange={(v) => setStyle({ textStyle: { ...textStyle, ...v } })} />
        </>
      )}
    </div>
  );
}
