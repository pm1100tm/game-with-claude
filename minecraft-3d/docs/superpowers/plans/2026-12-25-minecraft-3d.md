# 블록크래프트 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 브라우저에서 도는 1인칭 3D 블록 서바이벌 게임을 Phaser + TypeScript로 만든다.

**Architecture:** 순수 TypeScript 시뮬레이션(`data`, `world`, `entities`, `game`) 위에 Phaser World3D 렌더러(`render`)와 Phaser UI(`scenes`)를 얹는다. 시뮬레이션은 Phaser를 import하지 않으며, 소리와 입자는 `Hooks` 인터페이스로만 알린다. 월드 생성과 첫 메시는 Web Worker가 맡는다.

**Tech Stack:** Vite 8, TypeScript 7, Phaser 4.3(World3D), Vitest 5, Galmuri 글꼴

**Spec:** `docs/superpowers/specs/2026-12-25-minecraft-3d-design.md`

## Global Constraints
- 청크 16x16x128, 블록 id는 1~255, 아이템 id는 256 이상, 바다 높이 48
- `src/data`, `src/world`, `src/entities`, `src/game`은 `phaser`를 import하지 않는다
- 외부 그림·소리 파일 없음. 모두 코드로 생성
- UI 문구는 한국어
- git 저장소가 아니므로 커밋 단계는 없다

## Review Focus
1. 청크 경계에서 블록을 캐거나 횃불을 놓을 때: 옆 청크의 면과 빛도 바로 맞아야 한다 → Task 2
2. 아이템이 든 상자나 화로를 부술 때, 가득 찬 인벤토리로 창을 닫을 때: 아이템이 사라지면 안 된다 → Task 3, 4
3. 저장 직후 새로고침할 때: 블록, 상자 내용, 위치, 시간이 그대로여야 한다 → Task 4
4. 탭을 오래 떠났다가 돌아올 때: 큰 dt 때문에 바닥을 뚫고 떨어지면 안 된다 → Task 4
5. 아직 만들어지지 않은 청크로 빠르게 이동할 때: 허공으로 떨어지지 않고 기다려야 한다 → Task 4

---

### Task 1: 데이터 표
**Files:** `src/core/{const,rng,noise}.ts`, `src/data/{blocks,items,recipes}.ts`, `tests/data.test.ts`
**Produces:** `B`(블록 id 상수), `BLOCKS: BlockDef[]`, `I`(아이템 id 상수), `item(id): ItemDef`, `matchRecipe(grid, w): Stack|null`, `SMELT`, `FUEL`
- [ ] 테스트: 모든 제작법의 재료와 결과가 등록된 id다. 나무 곡괭이 모양은 3x3 어디에 놓아도, 좌우를 뒤집어도 인식된다. 나무 곡괭이로 철광석을 캐면 아무것도 안 나오고 돌 곡괭이면 나온다
- [ ] 구현 후 통과 확인

### Task 2: 월드 엔진
**Files:** `src/world/{chunk,world,light,shapes,generator,mesher,fluids,raycast,physics,jobs,worker}.ts`, `tests/world.test.ts`
**Produces:** `World.get/set/meta/light`, `generateChunk(seed,cx,cz)`, `initLight(chunk)`, `buildMesh(input): MeshOut`, `raycast(world,o,d,max): Hit|null`, `moveBox(world,e,dx,dy,dz)`, `Fluids.tick()`
- [ ] 테스트: 같은 시드는 같은 청크를 만든다. 나무가 청크 경계에서 잘리지 않는다
- [ ] 테스트: 횃불을 놓았다 지우면 모든 조명이 놓기 전과 똑같다(청크 경계 포함). 지붕을 덮었다 열어도 같다
- [ ] 테스트: 공중의 블록 하나는 6면, 붙은 둘은 10면
- [ ] 테스트: 물은 평지에서 7칸까지 퍼지고, 원천을 없애면 마른다. 용암 원천이 물에 닿으면 흑요석이 된다
- [ ] 테스트: 플레이어 상자는 벽을 통과하지 않고, 반블록은 걸어서 올라간다
- [ ] 구현 후 통과 확인

### Task 3: 인벤토리와 용기
**Files:** `src/game/{inventory,container,furnace}.ts`, `tests/inventory.test.ts`
**Produces:** `Inventory.add(stack): number`(못 넣은 개수), `Menu.click(slot, button, shift)`, `Menu.close(): Stack[]`(바닥에 떨굴 것), `Furnace.tick()`
- [ ] 테스트: 클릭·우클릭·시프트클릭 뒤 아이템 총수가 보존된다(무작위 5000회). 결과 칸을 시프트클릭하면 재료가 있는 만큼 만든다. 가득 찬 인벤토리로 닫으면 `close()`가 나머지를 돌려준다
- [ ] 구현 후 통과 확인

### Task 4: 한 판의 규칙
**Files:** `src/entities/{entity,player,mobs,drops,projectiles}.ts`, `src/game/{session,interact,spawner,explosion}.ts`, `src/save/{codec,db}.ts`, `tests/session.test.ts`
**Produces:** `Session.update(dt, input)`, `Session.serialize()/restore()`, `SaveDB`
- [ ] 테스트: 상자를 부수면 내용물이 모두 떨어진다. 저장→복원하면 블록·상자·플레이어·시간이 같다. `update(30)`을 해도 바닥 위에 있다. 불러오지 않은 청크 위에서는 떨어지지 않는다. 10칸 낙하는 7 피해를 준다. 크리퍼 폭발은 흑요석과 기반암을 부수지 않는다
- [ ] 구현 후 통과 확인

### Task 5: 3D 렌더러와 소리
**Files:** `src/render/{textures,icons,materials,chunks,sky,models,entities,hand,particles,renderer}.ts`, `src/audio/audio.ts`
**Produces:** `Renderer.render(session, dt)`, `buildIconAtlas(): HTMLCanvasElement`, `Sound.play(name, volume)`
- [ ] 구현 후 실제 Chrome에서 낮, 밤, 동굴, 물속 화면을 스크린샷으로 확인

### Task 6: Phaser 장면
**Files:** `src/main.ts`, `src/scenes/{boot,title,worlds,play,hud,menu,pause,settings,death}.ts`, `src/scenes/ui.ts`
- [ ] 구현 후 Chrome에서 새 월드 → 나무 캐기 → 작업대 → 곡괭이 → 저장 → 새로고침 → 이어하기를 실제 입력으로 확인

### Task 7: 마감
- [ ] 콘솔 오류 0, 프레임 시간 측정, 빌드 통과, README, 독립 코드 리뷰 반영
