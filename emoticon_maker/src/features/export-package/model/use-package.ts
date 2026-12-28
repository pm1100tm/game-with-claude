import { useEffect, useMemo, useState } from 'react';
import type { ProjectDetail } from '@/shared/api';
import { KAKAO_SPECS } from '@/shared/config';
import { encodeIcon, encodeItem, type EncodedItem } from '../lib/encode';
import { inspectProject, type Stage } from '../lib/inspect';

interface Result { encoded: EncodedItem[]; icon: Uint8Array | null }
type State = { status: 'working'; done: number } | { status: 'error'; message: string } | { status: 'ready'; result: Result };

/** 모든 칸을 실제 제출 파일로 만들어 보고 규격과 비교한다. */
export function usePackage(project: ProjectDetail, stage: Stage) {
  const [state, setState] = useState<State>({ status: 'working', done: 0 });
  useEffect(() => {
    let alive = true;
    void (async () => {
      setState({ status: 'working', done: 0 });
      try {
        const encoded: EncodedItem[] = [];
        for (const [i, item] of project.items.entries()) {
          encoded.push(await encodeItem(item, i + 1, KAKAO_SPECS[project.type]));
          if (!alive) return;
          setState({ status: 'working', done: i + 1 });
        }
        const source = project.icon && project.items.find((i) => i.id === project.icon!.itemId);
        const icon = source ? await encodeIcon(source, project.icon!) : null;
        if (alive) setState({ status: 'ready', result: { encoded, icon } });
      } catch (error) {
        if (alive) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      }
    })();
    return () => { alive = false; };
  }, [project]);

  const issues = useMemo(
    () => (state.status === 'ready' ? inspectProject(project, state.result.encoded, state.result.icon?.length ?? null, stage) : []),
    [project, stage, state]);
  return { state, issues };
}
