# 소총병 (2026-12-29, PixelLab 무료 체험, 총 8회)

- **base.png**: `create_image_pro_flash`, 64x64, seed=11, 5회. 주인공 east 그림을 style_image로 사용 (color_palette 제외)
  - Enemy infantry rifleman for a side-scrolling run-and-gun game, full body strict side view facing right, standing. Plain grey military uniform, round grey steel helmet covering the forehead, black gas mask with round lenses hiding the face, bright yellow armband and yellow stripe on the helmet, dark grey boots, black ammo belt. Holds a long dark bolt-action rifle horizontally with both hands at chest height, barrel pointing right. Same body proportions and height as the reference character. No scarf, no goggles on head, no insignia, no text.
- **raw/**: base를 96x96으로 여백을 넣어 `animate_image_pixminimax` 8프레임, 각 1회. frame_000은 입력 그림
  - walk: walking forward in place to the right, seamless looping walk cycle, legs alternating with clear steps, both hands keep holding the long rifle level at chest height pointing right
  - shoot: standing with feet planted, raises the long rifle to the shoulder and aims to the right, keeps the rifle fully level and unchanged in length, holds the aiming pose, then a slight recoil push backward, no muzzle flash, no smoke
  - death: gets hit, staggers and falls backward to the left, dropping the rifle, ends lying flat on his back on the ground, motionless, no blood, no impact effect, no particles

게임용은 `tools/clean_sprites.gd` 결과. 쓰러지기는 "no blood"에도 붉은 튀김이 나와 1번 프레임을 빼고, 방독면에 물든 붉은색을 어둡게 바꿨다.
