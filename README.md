# game-with-claude

Claude와 함께 만든 게임과 도구 모음입니다. 폴더마다 독립된 프로젝트이며, 자세한 사용법은 각 폴더의 README에 있습니다.

| 폴더 | 이름 | 한 줄 소개 | 기술 |
|---|---|---|---|
| [metalslug](#metalslug) | Run & Gun (가제) | 2D 픽셀 런앤건 게임 | Godot 4 |
| [game_apt_manager](#game_apt_manager) | 관리소장 키우기 | 아파트 관리인 성장 전략 RPG | Electron |
| [minecraft-3d](#minecraft-3d) | 블록나라 | 1인칭 3D 블록 서바이벌 게임 | Phaser 4, TypeScript |
| [wonderboy](#wonderboy) | 도끼소년 토리 | 횡스크롤 점프 액션 게임 | HTML 파일 하나 |
| [emoticon_maker](#emoticon_maker) | 콘티 | 카카오톡 이모티콘 제작 도구 | React, Hono, SQLite |
| [shorts_maker](#shorts_maker) | 쇼츠 메이커 | 유튜브 쇼츠 제작 도구 | Next.js, ffmpeg |
| [excels](#excels) | 모눈 | 설치 없이 쓰는 스프레드시트 | JavaScript |

## 게임

### metalslug

**Run & Gun (가제)**: 메탈 슬러그에서 영감을 받은 런앤건 게임의 1스테이지 데모입니다. 폐허가 된 도시에서 소총병과 드론을 물리치고, 마지막에 기다리는 중전차를 부수면 클리어입니다.

| 1스테이지 | 보스전 |
|---|---|
| ![폭발 너머로 소총병과 싸우는 화면](metalslug/docs/images/stage1.png) | ![중전차 보스와 싸우는 화면](metalslug/docs/images/boss.png) |

```bash
cd metalslug                         # Godot 4.8 필요
godot --headless --path . --import   # 처음 한 번
godot --path .
```

[자세히 보기](metalslug/README.md)

### game_apt_manager

**관리소장 키우기**: 19세대 빌라에서 시작해 9,500세대 대단지까지 올라가는 2D 도트 RPG입니다. 단지를 돌며 민원을 처리하고, 미니게임과 주민과의 대화 배틀을 풀고, 자격증을 따서 더 큰 단지로 이직합니다. 단지는 모두 6개입니다.

| 단지 관리 | 대화 배틀 |
|---|---|
| ![아파트 단지에서 민원을 처리하는 화면](docs/images/apt-play.png) | ![화난 주민과 대화하는 화면](docs/images/apt-battle.png) |

```bash
cd game_apt_manager
npm install
npm start
```

[자세히 보기](game_apt_manager/README.md)

### minecraft-3d

**블록나라**: 브라우저에서 하는 1인칭 3D 블록 게임입니다. 나무와 돌을 캐서 도구를 만들고, 밤에 나오는 몬스터를 피해 살아남습니다. 서바이벌과 크리에이티브 모드가 있으며, 월드는 브라우저에 자동 저장됩니다.

| 첫 화면 | 플레이 |
|---|---|
| ![블록나라 첫 화면](docs/images/minecraft-title.png) | ![풀밭과 숲을 바라보는 1인칭 화면](docs/images/minecraft-play.png) |

```bash
cd minecraft-3d
npm install
npm run dev      # 나오는 주소를 브라우저로 열기
```

[자세히 보기](minecraft-3d/README.md)

### wonderboy

**도끼소년 토리**: 1980년대 오락실 게임풍의 횡스크롤 액션 게임입니다. 줄어드는 체력을 과일로 채우며 달리고, 돌도끼를 던지고, 스케이트보드를 탑니다. 정글부터 어둠의 성까지 8개 지역 24라운드에 보스가 8명 있고, 난이도는 5단계입니다. 키보드, 게임패드, 터치를 지원합니다.

| 첫 화면 | 플레이 |
|---|---|
| ![도끼소년 토리 첫 화면](docs/images/wonderboy-title.png) | ![정글을 달리는 토리](docs/images/wonderboy-play.png) |

`wonderboy/index.html`을 브라우저로 열면 바로 시작합니다.

| 키 | 동작 |
|---|---|
| `←` `→` | 이동 |
| `Z` 또는 `Space` | 점프 |
| `X` | 도끼 던지기, 누르고 있으면 달리기 |
| `P` | 일시정지 |

## 도구

### emoticon_maker

**콘티**: 카카오톡 이모티콘 한 세트를 만드는 로컬 웹 앱입니다. 직접 그리거나 그림을 가져와 움직임을 주고, 채팅방에서 어떻게 보이는지 미리 본 뒤, 카카오 규격 검사를 거쳐 제출용 ZIP으로 내보냅니다.

| 편집 | 채팅방 미리보기 |
|---|---|
| ![이모티콘에 움직임을 주는 편집 화면](docs/images/emoticon-editor.png) | ![다크모드 채팅방 미리보기](docs/images/emoticon-chat.png) |

```bash
cd emoticon_maker      # Node 24 이상, Chrome 또는 Edge 필요
npm install
npm run dev            # http://127.0.0.1:5173
```

[자세히 보기](emoticon_maker/README.md)

### shorts_maker

**쇼츠 메이커**: 15~30초 유튜브 쇼츠를 만드는 로컬 웹 앱입니다. AI로 소재를 찾아 대본을 쓰거나 직접 쓴 대본으로 시작해, 장면을 꾸미고 음성과 자막을 입혀 영상으로 만듭니다. API 키가 없어도 맥에서는 미리보기 영상까지 만들 수 있습니다.

| 장면 꾸미기 | 영상 만들기 |
|---|---|
| ![장면과 자막을 편집하는 화면](docs/images/shorts-edit.png) | ![완성한 미리보기 영상 화면](docs/images/shorts-export.png) |

```bash
cd shorts_maker        # Node 24 이상, Chrome, ffmpeg 필요
npm install
npm run build
npm start              # http://127.0.0.1:3000
```

API 키 설정과 비용은 [자세히 보기](shorts_maker/README.md)에서 확인하세요.

### excels

**모눈**: 인터넷 연결 없이 브라우저에서 쓰는 스프레드시트입니다. 수식, 차트, 필터, 엑셀 단축키를 지원하고 `.xlsx`와 `.csv` 파일을 열 수 있습니다. 작업 내용은 브라우저에 자동 저장됩니다.

![매출 표와 막대 차트가 있는 스프레드시트](docs/images/excels.png)

`excels/index.html`을 브라우저로 열면 됩니다.

[자세히 보기](excels/README.md)
