import { create } from 'zustand';
import { cx } from '../lib';

interface Toast { id: number; text: string; tone: 'info' | 'error' }
const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }));
let nextId = 0;

export function toast(text: string, tone: Toast['tone'] = 'info') {
  const id = ++nextId;
  useToasts.setState(({ list }) => ({ list: [...list.filter((t) => t.text !== text), { id, text, tone }].slice(-3) }));
  setTimeout(() => useToasts.setState(({ list }) => ({ list: list.filter((t) => t.id !== id) })), tone === 'error' ? 6000 : 3200);
}
export const toastError = (error: unknown) => toast(error instanceof Error ? error.message : String(error), 'error');

export function Toaster() {
  const list = useToasts((s) => s.list);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 top-16 z-50 flex flex-col items-center gap-2">
      {list.map((t) => (
        <p key={t.id} className={cx('max-w-md rounded-lg px-4 py-2.5 text-sm font-medium text-white', t.tone === 'error' ? 'bg-fix' : 'bg-ink')}>{t.text}</p>
      ))}
    </div>
  );
}
