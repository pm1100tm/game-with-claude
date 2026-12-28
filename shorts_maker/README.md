# 쇼츠 메이커

15~30초 유튜브 쇼츠를 만드는, 내 컴퓨터에서만 도는 웹앱입니다. AI로 소재를 찾고 대본을 쓰거나, 직접 쓴 대본으로 시작할 수 있습니다.

## 실행

필요한 것: Node 24 이상, Google Chrome, ffmpeg(`brew install ffmpeg`).

```bash
npm install
npm run build
npm start
```

브라우저에서 http://127.0.0.1:3000 을 엽니다. 끌 때는 터미널에서 `Ctrl+C`를 누릅니다.

키가 하나도 없어도 직접 쓴 대본, 그래픽, 내 파일, 맥 내장 음성으로 **미리보기**를 만들 수 있습니다. **업로드용** 영상에는 Google 음성이 필요합니다.

## 키 넣기

```bash
cp .env.example .env.local
```

`.env.local`에 값을 넣고 프로그램을 다시 켭니다. 이 파일은 git에 올라가지 않습니다. 키를 채팅이나 메일로 보내지 마세요.

| 항목                             | 쓰는 곳                     | 받는 곳                                                                                    |
| -------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------ |
| `ANTHROPIC_API_KEY`              | 소재 찾기, 대본, 제목       | [Claude Console](https://platform.claude.com/). 조직 설정에서 웹 검색이 켜져 있어야 합니다 |
| `CLAUDE_MODEL`                   | 비워 두면 `claude-opus-5-6` |                                                                                            |
| `PEXELS_API_KEY`                 | 스톡 영상                   | [Pexels API](https://www.pexels.com/api/) (무료)                                           |
| `GOOGLE_CLOUD_PROJECT`           | 업로드용 음성               | Google Cloud 프로젝트 ID                                                                   |
| `GOOGLE_APPLICATION_CREDENTIALS` | 서비스 계정 파일을 쓸 때만  | 파일의 전체 경로                                                                           |

### Google 음성

1. [Google Cloud](https://console.cloud.google.com/)에서 프로젝트를 만들고 결제를 연결한 뒤 Cloud Text-to-Speech API를 켭니다.
2. [gcloud CLI](https://cloud.google.com/sdk/docs/install)를 설치하고 로그인합니다.

   ```bash
   gcloud auth application-default login
   gcloud auth application-default set-quota-project 프로젝트ID
   ```

서비스 계정 파일을 쓰거나 위 두 번째 명령을 건너뛰었다면 `.env.local`의 `GOOGLE_CLOUD_PROJECT`에 프로젝트 ID를 넣습니다. 설정이 덜 끝나면 첫 화면에 이유가 나오고, 그동안 미리보기는 맥 음성으로 계속 만들 수 있습니다.

### 연결 확인

```bash
npm run smoke
```

서비스마다 작은 요청을 한 번 보냅니다. Claude와 Google은 아주 적은 요금이 들 수 있습니다. 하나만 볼 때는 `npm run smoke -- pexels`처럼 씁니다.

## 비용

- **Claude** `claude-opus-5-6`: 100만 토큰당 입력 $4, 출력 $20, 웹 검색 1,000회당 $10. 쇼츠마다 쓴 예상 금액을 완성 화면에 보여줍니다.
- **Google Chirp 3 HD**: 매달 100만 자까지 무료, 그 뒤 100만 자당 $30([가격표](https://cloud.google.com/text-to-speech/pricing)). 같은 문장은 저장해 둔 음성을 다시 씁니다.
- **Pexels**: 무료. 시간당 200회, 월 20,000회까지 요청할 수 있습니다.

## 약관에서 확인한 것 (2026-12-24)

아래는 공식 문서를 읽고 정리한 것이며 법률 자문이 아닙니다.

- **정치 영상과 Pexels**: [Pexels 약관](https://www.pexels.com/terms-of-service/) 5조는 정당이나 정치적 견해와 관련된 "political context"의 사용을 금지합니다. 뉴스·해설은 괜찮다는 예외도 없습니다. 그래서 정치 카테고리에서는 스톡 영상을 쓰지 않습니다. 다른 카테고리에서 정치를 다룰 때도 그래픽이나 내 파일을 쓰세요.
- **Pexels 일반**: 상업적 이용이 가능하고 [라이선스](https://www.pexels.com/license/)상 출처 표기는 의무가 아닙니다. 알아볼 수 있는 사람을 나쁘게 보이게 하거나, 사람·상표가 무언가를 추천하는 것처럼 쓰면 안 됩니다. API 안내는 가능하면 제작자를 표기하라고 하므로 설명란에 자동으로 넣습니다.
- **맥 내장 음성**: [현재 macOS 약관](https://www.apple.com/legal/sla/docs/macOSGoldenGate.pdf)은 시스템 음성을 개인적·비상업적 용도로만 허용하고 공개 게시를 금지합니다. 그래서 워터마크가 있는 미리보기에만 씁니다. 미리보기를 올리지 마세요.
- **Google 음성**: [서비스 약관](https://cloud.google.com/terms/service-terms)은 생성물을 고객의 데이터로 보고 Google이 소유권을 주장하지 않는다고 합니다. 상업적 이용을 허락한다고 따로 적은 문장은 찾지 못했습니다(금지 문장도 없었습니다). [금지된 사용 정책](https://policies.google.com/terms/generative-ai/use-policy)에 따라 사람을 속이려고 실존 인물을 흉내 내거나, 사람이 만든 것이라고 속이면 안 됩니다. 이 정책은 2027년 1월 5일에 바뀔 예정입니다.
- **유튜브 AI 표시**: [도움말](https://support.google.com/youtube/answer/14328491)은 실제처럼 보이는 AI 생성·변형 내용을 표시하라고 합니다. AI로 쓴 대본과 자막은 표시 대상이 아니지만, 일반 AI 내레이션은 어느 쪽인지 적혀 있지 않습니다. 업로드 화면의 질문을 읽고 판단하세요. 표시해도 노출이나 수익 자격에는 영향이 없다고 합니다.
- **유튜브 수익 창출**: [정책](https://support.google.com/youtube/answer/1311392)은 틀에 맞춰 대량으로 찍어 낸 듯한 콘텐츠의 수익 창출을 허용하지 않습니다. AI 대본을 그대로 쓰지 말고 자기 관점과 설명을 더하세요. 영상마다 자막 스타일이 달라지는 것만으로는 충분하지 않습니다.

## 알아 둘 점

- AI가 쓴 대본이 틀릴 수 있습니다. 출처를 열어 확인해야 업로드용을 만들 수 있습니다(유머 제외).
- 맥 음성과 Google 음성은 길이가 달라, 미리보기에서 맞던 대본이 업로드용에서 넘치거나 모자랄 수 있습니다.
- 유튜브에 직접 올리는 기능, 배경 음악, 예약 게시는 없습니다.
- 아이폰 HDR 영상은 색이 조금 다르게 보일 수 있습니다. 촬영할 때 HDR을 끄면 피할 수 있습니다.
- 프로젝트, 올린 파일, 완성 영상은 모두 `data/` 폴더에 있습니다. 이 폴더를 지우면 되돌릴 수 없습니다.
- 저장 공간을 아끼려고 미리보기는 쇼츠마다 최근 3개만 남기고, 더는 쓰지 않는 올린 파일과 스톡 영상은 자동으로 지웁니다. 업로드용 영상은 프로젝트를 지울 때만 지웁니다.

## 개발

```bash
npm run dev        # 개발 서버
npm test           # 자동 테스트
npm run typecheck
npm run build && npm run e2e   # 키 없이 화면에서 쇼츠 한 편을 끝까지 만들어 보는 시험
```

글꼴은 [Pretendard](https://github.com/orioncactus/pretendard)(OFL-1.1)입니다.
