import { useEffect } from 'react';
import { useEditor } from '@/entities/scene';
import { clamp, multiply, translate } from '@/shared/lib';
import { TOOLS } from './ToolRail';

const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.matches('textarea, select, input:not([type=range]):not([type=checkbox]):not([type=color])'));

/** 한글 입력 상태에서도 동작하도록 글자가 아닌 키 위치(code)로 판단한다. */
export function useShortcuts({ togglePlay, enabled }: { togglePlay: () => void; enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('dialog[open]')) return;
      const s = useEditor.getState();
      const run = (action: () => void) => { e.preventDefault(); action(); };
      if (e.metaKey || e.ctrlKey) {
        switch (e.code) {
          case 'KeyZ': return run(e.shiftKey ? s.redo : s.undo);
          case 'KeyY': return run(s.redo);
          case 'KeyC': return s.selection.length ? run(s.copy) : undefined;
          case 'KeyV': return s.clipboard.length ? run(() => s.paste()) : undefined;
          case 'KeyD': return run(s.duplicateSelected);
          case 'KeyG': return run(e.shiftKey ? s.ungroup : s.group);
          case 'KeyA': return run(() => { s.setStyle({ tool: 'select' }); s.select(s.doc.frames[s.frameIndex].objects.map((o) => o.id)); });
        }
        return;
      }
      if (e.altKey) return;
      const tool = TOOLS.find((t) => t.code === e.code);
      if (tool) return run(() => s.setStyle({ tool: tool.id }));
      const step = e.shiftKey ? 10 : 1;
      const nudge = (x: number, y: number) => { if (s.selection.length) run(() => s.editSelected((o) => ({ ...o, m: multiply(translate(x, y), o.m) }), 'nudge')); };
      const resize = (k: number) => run(() => (s.tool === 'eraser'
        ? s.setStyle({ eraserSize: clamp(s.eraserSize + k, 2, 120) }) : s.setStyle({ brush: { ...s.brush, size: clamp(s.brush.size + k, 1, 80) } })));
      switch (e.code) {
        case 'Delete': case 'Backspace': return run(s.removeSelected);
        case 'Escape': return s.select([]);
        case 'ArrowLeft': return nudge(-step, 0);
        case 'ArrowRight': return nudge(step, 0);
        case 'ArrowUp': return nudge(0, -step);
        case 'ArrowDown': return nudge(0, step);
        case 'BracketLeft': return resize(-2);
        case 'BracketRight': return resize(2);
        case 'Comma': return run(() => s.goToFrame(s.frameIndex - 1));
        case 'Period': return run(() => s.goToFrame(s.frameIndex + 1));
        case 'Space': if (!(e.target instanceof HTMLButtonElement)) run(togglePlay);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, enabled]);
}
