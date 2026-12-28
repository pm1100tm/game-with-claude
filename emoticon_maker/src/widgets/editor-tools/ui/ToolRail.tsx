import { Eraser, MousePointer2, PaintBucket, Pencil, Shapes, Type } from 'lucide-react';
import { useEditor, type Tool } from '@/entities/scene';
import { IconButton } from '@/shared/ui';

export const TOOLS: { id: Tool; name: string; code: string; key: string; Icon: typeof Pencil }[] = [
  { id: 'select', name: '고르기', code: 'KeyV', key: 'V', Icon: MousePointer2 },
  { id: 'pen', name: '펜', code: 'KeyB', key: 'B', Icon: Pencil },
  { id: 'eraser', name: '지우개', code: 'KeyE', key: 'E', Icon: Eraser },
  { id: 'fill', name: '채우기', code: 'KeyG', key: 'G', Icon: PaintBucket },
  { id: 'shape', name: '도형', code: 'KeyU', key: 'U', Icon: Shapes },
  { id: 'text', name: '글자', code: 'KeyT', key: 'T', Icon: Type },
];

export function ToolRail() {
  const tool = useEditor((s) => s.tool);
  const setStyle = useEditor((s) => s.setStyle);
  return (
    <div role="toolbar" aria-label="그리기 도구" className="flex gap-1 bg-paper p-2 lg:flex-col">
      {TOOLS.map(({ id, name, key, Icon }) => (
        <IconButton key={id} label={`${name} (${key})`} active={tool === id} onClick={() => setStyle({ tool: id })} className="size-11"><Icon size={20} /></IconButton>
      ))}
    </div>
  );
}
