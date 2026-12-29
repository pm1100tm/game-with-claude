# 메탈 슬러그 스타일 런앤건 게임

이 폴더에서 작업할 때 Claude가 참고하는 문서. 2026-12-29 작성.

## 목표 (사용자 요구사항)

- 메탈 슬러그 같은 게임
- 2D 픽셀 기반이되 3D 느낌이 날 것
- 이펙트 필요
- 게임 배경음 필요

## 현재 상태

- **1단계(한 판 완성), 2단계(캐릭터 그림), 3단계(배경, 이펙트, 조명), 4단계(보스 그림, 음악, 효과음), 5단계(난이도 조정, 맥 실행 파일) 구현됨.** 1스테이지 데모 완성. 이후 범위는 사용자와 정한다. 1스테이지 데모 설계는 `docs/superpowers/specs/2026-12-29-stage1-demo-design.md` (2026-12-29 승인됨).
- **확정:** 엔진은 Godot 4.
- **확정:** 비용은 가능하면 무료로. 유료 툴은 사용자 승인 없이 쓰지 않는다. 아래 유료 툴 조사 내용은 참고용으로 남겨 둔다.
- **확정:** 그래픽은 AI 생성으로 마련한다 (2026-12-29 사용자 결정). 툴은 PixelLab 무료 한도를 쓴다. 주인공 시험을 마치고 진행하기로 했다.
- 2026-12-29 확인 기준 Blender, Aseprite, GarageBand 미설치. ffmpeg, node, python3, brew는 있음.
- 개발 환경: macOS, Apple Silicon (arm64)

### 미결정 사항

정해지면 이 목록에서 지우고 해당 섹션에 반영한다.

- [ ] 대상 플랫폼 (제안: PC, 맥/윈도우)
- [ ] 상업적 출시 여부. 음악과 에셋 라이선스 선택에 영향

## 게임 실행과 테스트

- 게임: `godot --path .` (방향키 이동과 위 조준, Z 점프, X 사격, C 수류탄, Esc 일시정지)
- 자동 테스트: `godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd` (마지막 줄 `fails=0`)
- 맥 앱: `godot --headless --path . --export-release macOS "build/Run and Gun.app"` (`build/`는 git 제외. 템플릿은 맥용만 설치됨. 아이콘은 `tools/make_icon.gd`)
- 난이도 비교: `godot --headless --fixed-fps 60 --path . -s tests/balance_bot.gd` (실수하는 자동 플레이어. 배치나 체력을 바꾸기 전후에 비교)
- `class_name`이나 그림을 추가한 뒤에는 `godot --headless --path . --import`를 먼저 실행한다.
- 구조: `game.gd`(진행, 목숨, 점수) → `stage.gd`(지형, 배치, 카메라) → `player.gd`, `enemy.gd`와 `soldier/drone/boss.gd`, `projectile.gd`(모든 피해), `fx.gd`(화면 효과), `hud.gd`
- 배경과 지형: `backdrop.gd`(하늘과 4겹 배경), `assets/scenery/`. 원본을 바꾸면 `tools/build_scenery.gd`를 다시 실행한다. 배경은 캐릭터보다 흐리게(haze) 유지해야 장애물로 오해하지 않는다.
- 소리: `sound.gd`가 `assets/audio/<이름>.wav`를 재생한다. `Sound.play(self, "이름")`. 소리는 `python3 tools/make_audio.py`로 다시 합성한다 (`sfx`를 붙이면 효과음만). 배경음도 WAV인 이유: 설치된 ffmpeg에 libvorbis가 없어 OGG의 반복 이음매를 보장할 수 없다.
- 포탄, 폭탄, 수류탄 그림: `tools/make_shells.gd`의 글자 그림을 고쳐 다시 실행한다 (`assets/shells/`).
- 조명: `glow.gd`. 그림 옆에 `이름_n.png`가 있으면 노멀맵으로 자동 적용된다. 캐릭터 프레임을 바꾸면 노멀맵도 다시 만든다 (`assets/normals_source/SOURCE.md`). OpenGL 방식이라 Y축을 뒤집지 않는다.

## 캐릭터 테스트 화면

- 실행: `godot --path . scenes/character_test.tscn` (방향키 이동, Z 점프, X 사격, T 슬로모션)
- 캐릭터 교체: `assets/characters/full/hero/{idle,run,shoot}/frame_000.png`부터 순서대로 넣는다. 세 동작이 모두 있으면 hero를, 아니면 placeholder를 표시한다.
- 그림은 **오른쪽을 보는 옆모습**, 투명 배경, 모든 프레임 같은 캔버스 크기. 발 위치는 idle 프레임에서 자동 계산한다.
- 원본과 생성 기록: `assets/characters/hero_source/` (SOURCE.md에 character_id와 프롬프트)
- 이동, 점프 중 사격은 몸 동작을 유지하고 `hero/flash.png`(총구 화염)만 겹친다. 위로 쏘며 달리거나 점프하는 그림(`run_up`, `jump_up`)은 상체와 하체를 합성한 것.
- **크기:** 주인공, 소총병, 드론은 원본의 80%로 줄여 쓴다 (2026-12-29 사용자 요청. 보스는 원본 크기). 원본 크기 그림은 `assets/characters/full/`에 있고, 그림을 바꾸면 여기에 넣은 뒤 `godot --headless --path . -s tools/resize_characters.gd`를 실행한다. `SCALE`을 바꾸면 `player.gd`, `soldier.gd`, `drone.gd`의 몸 크기와 총구 값도 함께 바꾼다.
- 총구 위치는 `scripts/player.gd`의 `MUZZLE`로 맞춘다.
- 임시 캐릭터 재생성: `godot --headless --path . -s tools/make_placeholder.gd`

## 툴

| 용도 | 추천 | 비용 | 설치 | 대안 |
|---|---|---|---|---|
| 게임 엔진 | Godot 4 (4.8) | 무료 | `brew install --cask godot` | Unity, Phaser(웹) |
| AI 그래픽 생성 | PixelLab | 무료 한도 있음, 유료 월 $12부터 | 웹, MCP, Aseprite 확장 | Retro Diffusion(사용량 과금) |
| 픽셀 아트 후보정 | Pixelorama | 무료 | `brew install --cask pixelorama` | LibreSprite(무료), Aseprite(약 $20, 1회 구매) |
| 3D 소스 | Blender | 무료 | `brew install --cask blender` | - |
| 노멀맵 생성 | Laigter | 무료 | https://azagaya.itch.io/laigter | Aseprite로 직접 그리기 |
| 맵 제작 | Godot TileMapLayer | 무료 | 엔진 내장 | LDtk, Tiled |
| 이펙트 | Godot 파티클, 셰이더 + Aseprite | 무료 | 엔진 내장 | - |
| 효과음 | jsfxr(웹), Audacity | 무료 | `brew install --cask audacity` | Freesound |
| 배경음 | GarageBand | 무료 | App Store | Suno(AI 생성), 무료 음원 |

## AI 그래픽 작업 방식

1. **기준 정하기:** 주인공 1장을 먼저 확정하고, 이후 모든 에셋의 스타일 기준으로 쓴다. 팔레트, 캐릭터 크기, 외곽선, 광원 방향을 고정한다.
2. **생성:** 캐릭터는 상체(조준, 사격)와 하체(이동, 점프)를 나눠 만든다. 조준 방향마다 전신을 새로 그리지 않아도 되어 생성량과 프레임 간 불일치가 준다.
3. **후보정:** 팔레트 통일, 배경 제거, 프레임별 발 위치 정렬, 프레임 간 흔들림 수정
4. **게임에서 확인:** 정지 이미지가 아니라 실제 재생 속도로 보고 합격 여부를 판단한다.

- 시험 결과: PixelLab `animate_character`의 `mode=pixminimax`가 8프레임 이하 동작당 1회로 가장 싸고 일관성도 좋았다. 사격처럼 반동이 있는 동작은 총이 변형되므로 프레임별로 확인한다.
- 쓰러지는 동작은 "no blood"라고 써도 붉은 튀김이 나온다. 원본은 `*_source/raw/`에 두고 `tools/clean_sprites.gd`로 정리한다. `*_source/`에는 `.gdignore`가 있어 게임에 포함되지 않는다.
- 가장 큰 위험은 프레임 간 캐릭터 일관성이다. 본격 생산 전에 달리기와 사격 동작으로 먼저 검증한다.
- 탱크, 보스 등 기계류는 AI 애니메이션보다 부품을 나눠 Godot에서 움직이거나 Blender로 렌더링하는 방식을 우선 검토한다.
- 프롬프트에 "Metal Slug", SNK, 원작 캐릭터 이름을 넣지 않고, 원작 스프라이트를 참조 이미지로 쓰지 않는다.
- 에셋마다 생성 툴, 날짜, 프롬프트, 당시 요금제를 기록한다.
- PixelLab MCP 연결 (API 키 필요, 키는 커밋 금지):
  `claude mcp add pixellab https://api.pixellab.ai/mcp -t http -H "Authorization: Bearer YOUR_KEY"`

## 3D 느낌을 내는 방법

1. **다층 배경:** `Parallax2D`로 배경을 4~6겹 나눠 다른 속도로 스크롤. 비용 대비 효과가 가장 크므로 먼저 적용한다.
2. **노멀맵과 2D 조명:** `CanvasTexture`에 원본과 노멀맵을 넣고 `PointLight2D`로 비춘다. 총구 화염과 폭발에 순간 조명을 붙인다.
3. **3D를 픽셀로 변환:** 탱크, 보스, 헬기처럼 회전하는 기계류는 Blender 모델을 저해상도로 렌더링하고 Aseprite에서 다듬는다.

## 이펙트

- 폭발: 프레임 애니메이션 + 파편, 연기 파티클 + 순간 조명
- 타격감: 화면 흔들림, 히트스톱, 피격 시 흰색 점멸(셰이더)

## Godot 설정 (엔진 확정 시 적용할 제안값)

- 내부 해상도 480×270 (정수배 확대: 4배 = 1920×1080)
- Stretch mode `viewport`, scale mode `integer`
- 기본 텍스처 필터 `Nearest` (픽셀이 흐려지는 것 방지)
- 배경음은 OGG, 짧은 효과음은 WAV

## 첫 데모 범위

설계 문서를 따른다: `docs/superpowers/specs/2026-12-29-stage1-demo-design.md`

## 주의사항

- **저작권:** 메탈 슬러그의 원본 스프라이트, 음악, 이름, 캐릭터를 쓰지 않는다. 스타일만 참고한다.
- **Steam 출시 시:** 게임에 보이는 AI 생성 에셋은 공개 신고 대상이다 (2026년 1월 개정 기준).
- **PixelLab:** 약관(2026-10-30 개정)상 생성물은 상업적 사용이 가능하고 무료/유료 구분은 없다. 단, 생성물로 다른 AI 모델을 학습시킬 수 없고, Open RAIL-M 라이선스 준수 조건은 원문을 확인하지 못했다.
- **PixelLab 무료 한도:** 2026-12-29 계정에서 직접 확인. 체험 40회 + 소진 후 매일 5회(최대 20회 적립), MCP 사용 가능, 동시 작업 1개. 음악과 효과음 생성은 tier 2부터라 무료로는 불가. 생성 전에 `get_balance`로 잔여 횟수를 확인한다.
- **Suno:** 무료 플랜 곡은 상업적 사용 불가. 이후 유료 전환해도 소급 적용이 보장되지 않는다. 게임 사용 조건은 확인하지 못했으므로 쓰기 전에 현행 약관을 확인한다.
- **외부 에셋:** Freesound 등은 음원마다 라이선스가 다르다. 에셋을 추가할 때 출처와 라이선스를 기록한다.
- **Laigter:** Godot용으로 내보낼 때 노멀맵의 Y축을 뒤집는다.
- 가격과 버전은 작성일 기준이므로 구매나 설치 전에 다시 확인한다.
