# 1단계: 한 판 완성 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 현재 주인공과 임시 도형으로 시작 화면부터 보스 처치까지 플레이할 수 있게 한다.

**Architecture:** `Game`이 상태(시작, 진행, 일시정지, 게임 오버, 클리어)와 목숨, 수류탄, 점수를 갖는다. `Stage`가 지형과 적을 만들고, 플레이어와 적은 `Projectile`을 통해서만 서로 피해를 준다. 화면 반응은 `Fx`가 맡는다.

**Tech Stack:** Godot 4.8, GDScript, 외부 의존성 없음

**Spec:** `docs/superpowers/specs/2026-12-29-stage1-demo-design.md`

## Global Constraints

- 480×270, 정수배 확대. 스테이지 폭 3200, 바닥 y=226.
- 본 게임은 임포트 리소스를 쓴다 (`Image.load_from_file` 금지).
- 이 단계에서는 PixelLab 횟수를 쓰지 않는다.
- 커밋은 사용자가 요청할 때만 한다.

## Review Focus

- 같은 프레임에 두 번 맞음 → 목숨은 1만 줄어든다 (Task 2)
- 창을 벗어남(Cmd+Tab) → 자동 일시정지, 키가 눌린 채 남지 않는다 (Task 4)
- 보스가 죽은 뒤 남은 포탄 → 주인공이 죽지 않는다 (Task 3)
- 보스 위로 점프하거나 뒤로 넘어감 → 막힌다 (Task 3)
- 수류탄 0개에서 C → 아무 일도 없고 음수가 되지 않는다 (Task 2)

## 파일

| 파일 | 역할 |
|---|---|
| `scripts/game_input.gd` | 키 등록 `GameInput.ensure_actions()` |
| `scripts/backdrop.gd` | 배경 `Backdrop.build(parent)`, 테스트 화면과 공유 |
| `scripts/player.gd` | 이동, 조준, 사격, 수류탄, 쓰러짐, 부활 |
| `scripts/projectile.gd` | 총알, 수류탄, 포탄, 폭탄 |
| `scripts/enemy.gd` | 체력, 피격, 처치 공통 |
| `scripts/soldier.gd`, `drone.gd`, `boss.gd` | 적 행동 |
| `scripts/stage.gd` | 지형, 배치, 보급 상자 |
| `scripts/fx.gd` | 폭발, 흔들림, 순간 정지 |
| `scripts/hud.gd`, `scripts/game.gd`, `scenes/game.tscn` | 표시, 진행, 시작 장면 |
| `tests/run_tests.gd` | 자동 테스트 |

실행: `godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd` → 마지막 줄 `fails=0`

### Task 1: 전투 기반 (Projectile, Enemy, Fx)

**Produces:**
- `Projectile.fire(parent: Node, from: Vector2, velocity: Vector2, options := {}) -> Projectile`; options: `friendly: bool`, `damage: int`, `gravity: float`, `blast: float`, `size: Vector2`, `color: Color`
- `Enemy.take_damage(amount: int)`, `Enemy.hit_rect() -> Rect2`, `signal defeated(enemy)`, 그룹 `enemies`
- `Fx.explode(at: Vector2, radius: float)`, `Fx.shake(amount: float)`, `Fx.hitstop(seconds: float)`; 그룹 `fx`

- [x] 테스트: 소총병은 총알 2발에 살고 3발째 죽으며 점수 100. 수류탄은 40px 안의 적에게 10, 밖에는 0
- [x] 실패 확인 → 구현 → 통과 확인

### Task 2: 플레이어와 진행 규칙

**Produces:**
- `Player.setup(dir: String, imported := false)`, `take_hit()`, `revive()`, `signal died`, `signal grenade_thrown`, `grenades: int`, `min_x`, `max_x`, `alive`, `invincible_left`
- `Game.start_game(from_checkpoint := false)`, `Game.state`, `lives`, `score`, `checkpoint_reached`

- [x] 테스트: 피격 → 목숨 2, 1.5초 뒤 같은 자리에서 부활, 2초 무적. 동시 피격 2회 → 목숨 1만 감소. 3회 → GAME_OVER. 재도전 → 목숨 3, 수류탄 10, x=60 또는 체크포인트 x=2400. 수류탄 0개면 발사 안 됨. 상자는 +5
- [x] 실패 확인 → 구현 → 통과 확인

### Task 3: 적과 보스

- 소총병: 체력 3, 200px에서 정지, 0.5초 조준, 2초 간격
- 드론: 체력 2, 바닥에서 150px 위, 0.6초 경고 뒤 투하
- 보스: 체력 200, 주포(0.8초), 박격포(1초, 3곳), 돌진(0.8초, 중앙까지). 간격 2초, 체력 100 이하 1.3초
- 보스 처치 시 남은 투사체를 지우고 주인공을 무적으로 만든 뒤 연쇄 폭발, CLEAR, 점수 5000

- [x] 테스트: 위로 쏴서 드론 처치 150점. 보스 세 공격 발생, 간격 변화, 처치 후 CLEAR. 주인공이 보스를 넘어갈 수 없음
- [x] 실패 확인 → 구현 → 통과 확인

### Task 4: 화면과 전체 흐름

- [x] 테스트: Esc와 포커스 이탈 시 일시정지, 재개. 무적 봇이 시작부터 CLEAR까지 도달
- [x] 시작 장면을 `scenes/game.tscn`으로 변경, 캐릭터 테스트 화면은 `godot --path . scenes/character_test.tscn`으로 유지
- [x] 화면 캡처로 HUD, 적, 보스 확인, `CLAUDE.md` 갱신
