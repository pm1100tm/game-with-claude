# Run & Gun (가제)

메탈 슬러그에서 영감을 받은 2D 픽셀 런앤건 게임입니다. Godot 4로 만들었고, 시작 화면부터 보스 처치까지 플레이할 수 있는 1스테이지 데모가 완성되어 있습니다.

## 게임 설명

해 질 녘의 폐허가 된 도시를 혼자 돌파합니다. 총과 수류탄으로 소총병과 정찰 드론을 물리치며 나아가, 마지막에 기다리는 중전차를 부수면 클리어입니다.

- **입체감 있는 2D:** 여러 겹의 배경이 다른 속도로 움직이고, 총구 화염과 폭발의 빛이 캐릭터를 입체적으로 비춥니다.
- **타격감:** 폭발, 파편, 연기, 탄피, 화면 흔들림이 있습니다.
- **보스전:** 중전차가 주포, 박격포, 돌진을 번갈아 씁니다. 공격마다 예고가 있어 보고 피할 수 있습니다.
- **소리:** 스테이지와 보스 배경음, 효과음 16개가 들어 있습니다.

## 스크린샷

| 1스테이지 | 보스전 |
|---|---|
| ![폭발 너머로 소총병과 싸우는 화면](docs/images/stage1.png) | ![중전차 보스와 싸우는 화면](docs/images/boss.png) |

## 실행 방법

Godot 4.8이 필요합니다. 지금까지 macOS(Apple Silicon)에서만 확인했습니다.

```bash
brew install --cask godot        # Godot이 없을 때
cd metalslug
godot --headless --path . --import   # 처음 한 번
godot --path .
```

## 조작

| 키 | 동작 |
|---|---|
| `←` `→` | 이동 |
| `↑` | 위로 조준 |
| `Z` | 점프 |
| `X` | 사격 (누르고 있으면 연사) |
| `C` | 수류탄 |
| `Enter` | 시작, 재도전 |
| `Esc` | 일시정지 |

## 맥 앱 만들기

```bash
mkdir -p build
godot --headless --path . --export-release macOS "build/Run and Gun.app"
```

Godot 4.8 맥용 내보내기 템플릿이 필요합니다. Apple 인증을 받지 않은 앱이라, 다른 맥에서 처음 열 때 보안 경고가 나옵니다.

## 게임 규칙

폐허가 된 도시를 지나 마지막에 기다리는 중전차를 부수면 클리어입니다.

- 한 번 맞으면 쓰러지고, 목숨은 3개입니다. 그 자리에서 부활하며 2초간 무적입니다.
- 총알은 무제한, 수류탄은 10개로 시작합니다. 초록색 보급 상자에서 5개를 얻습니다.
- 체크포인트가 중간과 보스 직전에 있어, 게임 오버가 되면 마지막 체크포인트에서 다시 시작합니다. 보스에게 준 피해는 재도전해도 남습니다.

| 적 | 체력 | 점수 | 특징 |
|---|---|---|---|
| 소총병 | 3 | 100 | 총을 어깨에 올려 조준하고 총구가 번쩍인 뒤 발사 |
| 정찰 드론 | 2 | 150 | 머리 위에서 폭탄 투하. 위로 쏴서 격추 |
| 중전차 (보스) | 460 | 5000 | 주포, 박격포, 돌진. 체력이 절반이 되면 공격이 빨라짐 |

## 진행 상황

- [x] 1단계: 임시 도형으로 한 판 완성
- [x] 2단계: 주인공 추가 동작, 소총병과 드론 그림
- [x] 3단계: 배경, 폭발 이펙트, 조명
- [x] 4단계: 보스 그림, 배경음, 효과음
- [x] 5단계: 난이도 조정, 맥 실행 파일

## TODO

- [ ] 새 무기나 구출할 인질 같은 놀거리 추가
- [ ] 2스테이지와 새로운 적
- [ ] 게임 이름 정하기 (지금은 임시로 "Run & Gun")
- [ ] 윈도우용 실행 파일

## 개발

```bash
# 자동 테스트. 마지막 줄이 fails=0이면 통과
godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd

# 캐릭터 그림과 동작만 확인하는 화면 (T: 슬로모션)
godot --path . scenes/character_test.tscn
```

| 위치 | 내용 |
|---|---|
| `scenes/` | 게임 장면, 캐릭터 테스트 장면 |
| `scripts/` | 게임 코드. 속도, 체력 같은 수치는 각 파일 위쪽에 있음 |
| `assets/characters/` | 캐릭터 그림과 생성 기록 |
| `assets/shells/` | 포탄, 폭탄, 수류탄 (직접 그림) |
| `assets/audio/` | 배경음 2곡과 효과음 |
| `assets/scenery/`, `assets/effects/` | 배경, 지형, 폭발 그림 (생성 기록은 `*_source/`) |
| `tests/` | 자동 테스트 |
| `docs/superpowers/` | [설계 문서](docs/superpowers/specs/2026-12-29-stage1-demo-design.md), [1단계 계획](docs/superpowers/plans/2026-12-29-stage1-milestone1.md) |
| `CLAUDE.md` | 툴 조사 결과와 작업 규칙 |

## 그래픽과 저작권

- 캐릭터 그림은 AI 도구 [PixelLab](https://www.pixellab.ai/)으로 생성했습니다. 프롬프트와 수정 내용은 [주인공](assets/characters/hero_source/SOURCE.md), [소총병](assets/characters/soldier_source/SOURCE.md), [드론](assets/characters/drone_source/SOURCE.md) 기록에 있습니다.
- 배경, 폭발, 노멀맵도 PixelLab으로 만들었습니다: [배경](assets/scenery_source/SOURCE.md), [이펙트](assets/effects_source/SOURCE.md), [노멀맵](assets/normals_source/SOURCE.md), [보스](assets/characters/boss_source/SOURCE.md) 기록
- 배경음과 효과음은 `tools/make_audio.py`로 직접 합성했습니다. 외부 음원은 쓰지 않았습니다.
- 메탈 슬러그의 그림, 음악, 캐릭터는 사용하지 않습니다. 원작 및 SNK와 관련 없는 개인 프로젝트입니다.
