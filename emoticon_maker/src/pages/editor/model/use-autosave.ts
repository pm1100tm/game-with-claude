import { useCallback, useEffect, useRef, useState } from 'react';
import { useUpdateItem, type ItemPatch } from '@/entities/project';
import { useEditor } from '@/entities/scene';

const DELAY = 600;
const RETRY = 4000;

/** 그림이 바뀌면 잠시 뒤 저장하고, 화면을 떠날 때는 바로 저장한다. */
export function useAutosave(projectId: string) {
  const { mutate } = useUpdateItem(projectId);
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const waiting = useRef<ItemPatch | null>(null);
  const inFlight = useRef(0);
  const timer = useRef(0);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const patch = waiting.current;
    if (!patch) return;
    waiting.current = null;
    inFlight.current++;
    mutate(patch, {
      onSuccess: () => { if (!waiting.current) setStatus('saved'); },
      onError: () => {
        // 그사이 새로 그린 것이 없으면 같은 내용을 다시 저장해 본다.
        waiting.current ??= patch;
        setStatus('error');
        timer.current = window.setTimeout(flush, RETRY);
      },
      onSettled: () => { inFlight.current--; },
    });
  }, [mutate]);

  useEffect(() => {
    const unsubscribe = useEditor.subscribe((now, before) => {
      if (!now.itemId || now.itemId !== before.itemId || (now.doc === before.doc && now.width === before.width && now.height === before.height)) return;
      waiting.current = { id: now.itemId, doc: now.doc, width: now.width, height: now.height };
      setStatus('saving');
      clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, DELAY);
    });
    const onLeave = (e: BeforeUnloadEvent) => {
      flush();
      if (inFlight.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', onLeave);
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', onLeave);
      flush();
    };
  }, [flush]);

  return { status, flush };
}
