import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  { ignores: ['**/*.test.ts'] },
  // 한 화면에서만 쓰는 기능도 책임 단위로 나눠 둔다.
  { rules: { 'fsd/insignificant-slice': 'off' } },
]);
