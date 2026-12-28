import { zip, type Zippable } from 'fflate';
import type { Project } from '@/shared/api';
import { KAKAO_LINKS, KAKAO_SPECS } from '@/shared/config';
import type { EncodedItem } from './encode';

const two = (n: number) => String(n).padStart(2, '0');
export const safeFileName = (name: string) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+|[. ]+$/g, '').trim() || '이모티콘';

function sheet(project: Project, encoded: EncodedItem[]) {
  const numberOf = (id: string) => encoded.find((e) => e.item.id === id)?.number;
  const covers = project.coverIds.map(numberOf).filter(Boolean).join(', ') || '(미정)';
  const animated = KAKAO_SPECS[project.type].animated;
  return [
    `이모티콘명: ${project.title}`, `시리즈명: ${project.series}`, `작가명: ${project.author}`, `유형: ${KAKAO_SPECS[project.type].name}`,
    `대표 이미지: ${covers}번`, `아이콘 원본: ${project.icon ? numberOf(project.icon.itemId) ?? '(미정)' : '(미정)'}번`,
    '', '[설명]', project.description, '', '[구성]',
    ...encoded.map((e) => `${two(e.number)}. ${e.item.label || '(이름 없음)'}${e.animated ? ` / 움직임 ${e.framePngs.length}프레임, 프레임별 시간(초): ${e.item.doc.frames.map((f) => f.ms / 1000).join(' ')}` : ''}`),
    ...(animated ? ['', '[WebP 안내]',
      '카카오는 WebP를 카카오 WebP Animator로 만들도록 안내합니다.',
      '"프레임" 폴더의 PNG를 번호순으로 넣고 위의 프레임별 시간을 입력해 저장한 파일을 제출하세요.',
      '"이모티콘" 폴더의 WebP는 움직임과 용량을 미리 확인하는 용도입니다.', KAKAO_LINKS.webpAnimator] : []),
    '', `제출: ${KAKAO_LINKS.studio}`,
  ].join('\n');
}

export function buildZip(project: Project, encoded: EncodedItem[], icon: Uint8Array | null): Promise<Blob> {
  const files: Zippable = { '제출정보.txt': new TextEncoder().encode(`\ufeff${sheet(project, encoded)}`) };
  for (const e of encoded) {
    if (e.frames.every((f) => f.empty)) continue;
    files[`이모티콘/${two(e.number)}.${e.extension}`] = e.file;
    if (e.animated) e.framePngs.forEach((png, i) => { files[`프레임/${two(e.number)}/${two(i + 1)}.png`] = png; });
  }
  if (icon && KAKAO_SPECS[project.type].separateIcon) files['아이콘.png'] = icon;
  // PNG와 WebP는 이미 압축돼 있어 묶기만 한다.
  return new Promise((resolve, reject) => zip(files, { level: 0 }, (error, data) =>
    (error ? reject(error) : resolve(new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/zip' })))));
}
