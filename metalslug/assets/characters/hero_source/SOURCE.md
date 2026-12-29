# 주인공 기준 이미지 (2026-12-29 사용자 확정)

- 툴: PixelLab MCP `create_character_pro_flash`, 무료 체험(trial), 6회 사용
- 날짜: 2026-12-29
- character_id: `323df365-09eb-4048-94dc-d605aee73e92`
- 설정: 64x64, view=side, n_directions=2, seed=7
- 프롬프트: Tough cartoon mercenary soldier for a run-and-gun platformer, stocky heroic build with slightly large head and big boots. Olive green combat fatigues, tan tactical vest with pouches, bright red scarf around the neck, brass goggles pushed up on short messy dark brown hair, brown leather gloves and boots. Holds a compact dark steel assault rifle with both hands at chest height, barrel pointing forward in the facing direction. Hand-drawn 16-bit arcade pixel art, rich volumetric shading, light from the upper left, dark selective outline, crisp readable silhouette.

## 애니메이션

`animate_character`, mode=pixminimax, directions=[east], keep_first_frame=false, 동작당 1회 사용. 캔버스 84x84.

- **run** (8프레임, 수정 없음): running fast in place to the right in side view, seamless looping run cycle, legs taking big alternating strides with knees lifting high, body bobbing slightly, both hands keep holding the rifle steady at chest height pointing right, red scarf fluttering behind
- **idle** (8프레임, 수정 없음): standing idle with feet planted, calm breathing, chest and shoulders gently rise and fall by a pixel or two, rifle held steady at chest height, scarf tail sways slightly, seamless loop returning to the starting pose
- **shoot** (4프레임, 수정함): standing still with feet planted, firing the rifle horizontally to the right in side view: bright yellow muzzle flash at the barrel tip on the first frames, gun and shoulders kick back sharply with recoil, then settle back to the starting pose
  - 원본은 `shoot_raw/`. 3, 4번째 프레임은 총이 찌그러지고 몸이 밀려서, 3번째를 idle 첫 프레임으로 바꾸고 4번째는 뺐다.
  - `hero/flash.png`는 원본 첫 프레임에서 총구 화염만 잘라낸 것.

### 2단계 추가 동작 (2026-12-29, 각 1회)

원본은 `raw/`, 게임용은 `tools/clean_sprites.gd`로 정리한 결과. `run_up`, `jump_up`은 생성하지 않고 aim_up 상체와 run, jump 하체를 합친 것.

- **aim_up**: side view facing right, feet planted, quickly raises the rifle from chest height until the barrel points straight up at the sky above the head, looks up, and holds that aiming pose steady with both hands, no firing, no muzzle flash
- **jump**: side view facing right, jumping in place: crouches slightly, springs up, knees tucked in the air at the peak, then legs extend downward while falling, both hands keep holding the rifle at chest height pointing right, red scarf flies upward while falling
- **throw**: side view facing right, feet planted, throws a small green hand grenade overhand to the right: one arm swings back behind the head then whips forward and releases, the other hand keeps holding the rifle, then returns to the starting pose (궤적 잔상 제거)
- **death**: side view facing right, gets hit from the front, recoils, drops the rifle, falls backward to the left and ends lying flat on his back on the ground, motionless, no blood (붉은 튀김 제거)
