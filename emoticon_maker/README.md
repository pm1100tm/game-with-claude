# 콘티: 카카오톡 이모티콘 작업대

그림을 직접 그리거나 가져와 이모티콘 한 세트를 만들고, 카카오 규격 검사를 거쳐 제출용 ZIP으로 내보내는 로컬 웹 앱입니다.

## 실행 (Node 24 이상, Chrome 또는 Edge)

```bash
npm install
npm run dev                      # 개발: http://127.0.0.1:5173
npm run build && npm start       # 배포 빌드: http://127.0.0.1:8787
```

작업물은 모두 `data/conti.sqlite`에 있습니다. 백업은 서버를 끄고 이 파일을 복사하면 됩니다.

## 만드는 순서

1. **새 이모티콘**에서 유형을 고르면 규격 개수만큼 칸이 생깁니다.
2. 칸마다 표현을 정하고 그립니다. 다른 앱에서 그린 PNG도 한 번에 가져올 수 있습니다.
3. 자주 쓰는 얼굴이나 손은 **내 부품**에 저장해 다시 씁니다. 완성한 칸을 복사해 표정만 바꿔도 됩니다.
4. 움직이는 유형은 **움직임** 프리셋을 쓰거나 프레임을 직접 그립니다. 마지막 프레임이 썸네일입니다.
5. **검사와 내보내기**에서 고칠 곳을 확인하고 ZIP을 받아 [카카오 이모티콘 스튜디오](https://emoticonstudio.kakao.com)에 제출합니다.

## 꼭 알아둘 점

- 카카오는 **생성형 AI를 활용한 이모티콘의 입점을 제한**합니다. 그래서 AI 그림 기능과 기본 캐릭터 소재를 넣지 않았습니다.
- 카카오는 움직이는 파일을 **카카오 WebP Animator**로 만들도록 안내합니다. ZIP의 `프레임` 폴더를 그 도구에 넣으세요. ZIP 안의 WebP는 확인용입니다.
- 규격은 2026-12-24 공식 안내 기준입니다. 바뀌면 `src/shared/config/kakao-spec.ts`만 고치면 됩니다.

## 단축키

V 고르기, B 펜, E 지우개, G 채우기, U 도형, T 글자, `[` `]` 굵기, `,` `.` 프레임 이동, Space 재생,
⌘Z 실행 취소, ⌘C/⌘V 복사와 붙여넣기, ⌘D 복제, ⌘G 묶기. Windows에서는 ⌘ 대신 Ctrl.

## How to run

```shell
npm start
npm test           # 단위·API 테스트
npm run e2e        # 실제 Chrome으로 전체 흐름 확인
npm run typecheck
npm run lint:fsd   # FSD 의존 규칙 검사
```

설계는 [docs/design.md](docs/design.md)를 보세요.
