import type { EmoticonItem, Project } from '@/shared/api';
import { ICON_SPEC, KAKAO_SPECS, type EmoticonSpec } from '@/shared/config';
import { formatKB } from '@/shared/lib';

/** proposal: 처음 제안할 때, final: 승인 후 완성본 */
export type Stage = 'proposal' | 'final';
/** fix: 규격 위반이라 반드시 고쳐야 함, check: 심사 전에 확인 권장 */
export interface Issue { level: 'fix' | 'check'; message: string; itemId?: string; number?: number }

export interface PixelFacts { empty: boolean; opaqueCorners: boolean; touchesEdge: boolean; hash: number }

export function readPixels({ data, width, height }: ImageData): PixelFacts {
  const alpha = (x: number, y: number) => data[(y * width + x) * 4 + 3];
  let empty = true, touchesEdge = false, hash = 2166136261;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] <= 8) continue;
      empty = false;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) touchesEdge = true;
      hash = Math.imul(hash ^ (i + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7), 16777619);
    }
  }
  const last = [width - 1, height - 1];
  const opaqueCorners = [alpha(0, 0), alpha(last[0], 0), alpha(0, last[1]), alpha(last[0], last[1])].every((a) => a > 200);
  return { empty, opaqueCorners, touchesEdge, hash };
}

export interface EncodedFacts {
  item: Pick<EmoticonItem, 'id' | 'label' | 'doc'>;
  number: number;
  animated: boolean;
  bytes: number;
  /** 용량을 맞추려고 색 수를 줄였는지 */
  reduced: boolean;
  frames: PixelFacts[];
}

function inspectItem(e: EncodedFacts, spec: EmoticonSpec, stage: Stage): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Issue['level'], message: string) => issues.push({ level, message, itemId: e.item.id, number: e.number });
  const { doc } = e.item;
  const last = e.frames[e.frames.length - 1];

  if (e.frames.every((f) => f.empty)) { add('fix', '아직 비어 있습니다.'); return issues; }
  if (last.empty) add('fix', '마지막 프레임이 비어 있습니다. 썸네일로 쓰이므로 그림이 있어야 합니다.');
  if (e.bytes > spec.maxBytes) add('fix', `용량이 ${formatKB(e.bytes)}입니다. ${formatKB(spec.maxBytes)} 이하로 줄이려면 ${e.animated ? '프레임을 지우거나 ' : ''}그림을 단순하게 바꾸세요.`);
  if (doc.frames.length > spec.maxFrames) add('fix', `프레임이 ${doc.frames.length}개입니다. ${spec.maxFrames}개까지만 쓸 수 있습니다.`);
  if (e.frames.some((f) => f.opaqueCorners)) add('fix', '배경이 투명하지 않습니다.');
  if (spec.animated && stage === 'final' && !e.animated) add('fix', '완성본은 모두 움직여야 합니다. 프레임을 추가하세요.');
  if (e.frames.some((f) => f.touchesEdge && !f.opaqueCorners)) add('check', '그림이 캔버스 끝에 닿아 잘려 보일 수 있습니다.');
  if (!doc.outline && doc.frames.some((f) => f.objects.some((o) => o.kind === 'text' && !o.hidden && !o.outline && o.text.trim()))) {
    add('check', '외곽선 없는 글자가 있습니다. 어두운 배경에서 안 보일 수 있습니다.');
  }
  if (e.reduced) add('check', '용량을 맞추려고 색 수를 줄였습니다. 내보낸 그림을 확인하세요.');
  return issues;
}

export function inspectProject(project: Pick<Project, 'type' | 'author' | 'series' | 'description' | 'icon' | 'coverIds'>, encoded: EncodedFacts[], iconBytes: number | null, stage: Stage): Issue[] {
  const spec = KAKAO_SPECS[project.type];
  const issues = encoded.flatMap((e) => inspectItem(e, spec, stage));

  const animated = encoded.filter((e) => e.animated).length;
  if (spec.animated && stage === 'proposal' && animated < spec.minAnimatedForProposal) {
    issues.push({ level: 'fix', message: `움직이는 그림이 ${animated}개입니다. 제안하려면 ${spec.minAnimatedForProposal}개 이상 필요합니다.` });
  }
  const seen = new Map<string, number>();
  for (const e of encoded) {
    if (e.frames.every((f) => f.empty)) continue;
    const key = e.frames.map((f) => f.hash).join();
    const twin = seen.get(key);
    if (twin) issues.push({ level: 'check', message: `${twin}번과 똑같은 그림입니다.`, itemId: e.item.id, number: e.number });
    else seen.set(key, e.number);
  }
  if (iconBytes === null) issues.push({ level: 'fix', message: '아이콘을 고르지 않았습니다.' });
  else if (spec.separateIcon && iconBytes > ICON_SPEC.maxBytes) issues.push({ level: 'fix', message: `아이콘 용량이 ${formatKB(iconBytes)}입니다. ${formatKB(ICON_SPEC.maxBytes)} 이하여야 합니다.` });
  if (project.coverIds.length < spec.coverCount) issues.push({ level: 'check', message: `대표 이미지를 ${spec.coverCount}개 골라 두세요. 지금은 ${project.coverIds.length}개입니다.` });
  const blanks = [!project.author.trim() && '작가명', !project.series.trim() && '시리즈명', !project.description.trim() && '설명'].filter(Boolean);
  if (blanks.length) issues.push({ level: 'check', message: `제안서에 쓸 ${blanks.join(', ')}이 비어 있습니다.` });
  return issues;
}
