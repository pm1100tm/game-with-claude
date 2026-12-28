import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../lib';

/** 작화지 위쪽의 페그 구멍 */
export function PegHoles({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx('flex items-center justify-center gap-14', className)}>
      <i className="h-3 w-9 rounded-full bg-table shadow-[inset_0_1px_2px_rgb(29_43_58/0.35)]" />
      <i className="size-4 rounded-full bg-table shadow-[inset_0_1px_2px_rgb(29_43_58/0.35)]" />
      <i className="h-3 w-9 rounded-full bg-table shadow-[inset_0_1px_2px_rgb(29_43_58/0.35)]" />
    </div>
  );
}

export function Dialog({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-paper p-0 text-ink backdrop:bg-ink/45">
      <div className="p-6">
        <h2 className="mb-4 text-xl font-bold">{title}</h2>
        {open && children}
      </div>
    </dialog>
  );
}

export function StatusScreen({ children }: { children: ReactNode }) {
  return <div className="grid min-h-[50vh] place-content-center justify-items-center gap-4 p-8 text-center text-ink-soft">{children}</div>;
}
