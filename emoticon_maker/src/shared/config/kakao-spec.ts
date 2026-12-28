/**
 * 카카오 이모티콘 유형별 제작 규격.
 * 출처: https://emoticonstudio.kakao.com/guide (2026-12-24 확인)
 */
export const EMOTICON_TYPES = ['still', 'animated', 'big', 'still-mini', 'animated-mini'] as const;
export type EmoticonType = (typeof EMOTICON_TYPES)[number];

export interface CanvasSize {
  label: string;
  width: number;
  height: number;
}

export interface EmoticonSpec {
  type: EmoticonType;
  name: string;
  count: number;
  sizes: CanvasSize[];
  /** 이미지 1개 최대 용량(byte) */
  maxBytes: number;
  animated: boolean;
  maxFrames: number;
  /** 제안할 때 움직여야 하는 최소 개수 */
  minAnimatedForProposal: number;
  /** 용량 확인용 인코딩 품질. 카카오 WebP Animator 기본값(90, 미니는 100)에 맞춘다. 1은 무손실로 바뀌어 0.99를 쓴다. */
  webpQuality: number;
  /** 별도 아이콘 파일 제출 여부. 미니는 이미지 중 하나를 고르기만 한다. */
  separateIcon: boolean;
  /** 이모티콘샵 대표 이미지 개수 */
  coverCount: number;
}

const KB = 1024;
const square = (n: number, label = '정사각형'): CanvasSize => ({ label, width: n, height: n });

export const KAKAO_SPECS: Record<EmoticonType, EmoticonSpec> = {
  still: {
    type: 'still', name: '멈춰있는 이모티콘', count: 32, sizes: [square(360)], maxBytes: 150 * KB,
    animated: false, maxFrames: 1, minAnimatedForProposal: 0, webpQuality: 0.9, separateIcon: true, coverCount: 1,
  },
  animated: {
    type: 'animated', name: '움직이는 이모티콘', count: 24, sizes: [square(360)], maxBytes: 650 * KB,
    animated: true, maxFrames: 24, minAnimatedForProposal: 3, webpQuality: 0.9, separateIcon: true, coverCount: 1,
  },
  big: {
    type: 'big', name: '큰 이모티콘', count: 16,
    sizes: [square(540), { label: '세로형', width: 300, height: 540 }, { label: '가로형', width: 540, height: 300 }],
    maxBytes: 1024 * KB,
    animated: true, maxFrames: 24, minAnimatedForProposal: 3, webpQuality: 0.9, separateIcon: true, coverCount: 1,
  },
  'still-mini': {
    type: 'still-mini', name: '멈춰있는 미니 이모티콘', count: 42, sizes: [square(180)], maxBytes: 100 * KB,
    animated: false, maxFrames: 1, minAnimatedForProposal: 0, webpQuality: 0.9, separateIcon: false, coverCount: 4,
  },
  'animated-mini': {
    type: 'animated-mini', name: '움직이는 미니 이모티콘', count: 35, sizes: [square(180)], maxBytes: 500 * KB,
    animated: true, maxFrames: 18, minAnimatedForProposal: 3, webpQuality: 0.99, separateIcon: false, coverCount: 4,
  },
};

export const ICON_SPEC = { size: 78, maxBytes: 16 * KB };
export const FRAME_MS = { min: 50, max: 2000, default: 100 };
export const LOOP_COUNT = 4;

export const KAKAO_LINKS = {
  studio: 'https://emoticonstudio.kakao.com',
  guide: 'https://emoticonstudio.kakao.com/guide',
  rules: 'https://emoticonstudio.kakao.com/guideline',
  webpAnimator: 'https://emoticonstudio.kakao.com/guide/docs/webp-animator',
};
