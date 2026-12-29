# 배경, 지형, 소품 생성 기록

- 툴: PixelLab MCP, 무료 체험(trial), 2026-12-29
- 가공: `godot --headless --path . -s tools/build_scenery.gd` → `assets/scenery/`, `assets/effects/`
- 하늘과 해는 `scripts/backdrop.gd`에서 코드로 그린다. 전경은 near.png의 실루엣이다.

| 파일 | 도구 / seed | 작업 ID | 횟수 | 프롬프트 |
|---|---|---|---|---|
| far.png | pixflux 400×160 / 31 | 0d69709e-a018-4999-8fe5-ada6ce17e2f9 | 1 | distant ruined city skyline at sunset, side-scrolling game parallax background layer, row of broken skyscrapers and collapsed towers of different heights filling the full width, hazy dusty orange and mauve tones, low contrast atmospheric haze, tiny dark windows, flat bottom, empty sky above, no characters, no text |
| mid.png (미사용, mid2의 바탕) | pixflux 400×160 / 32 | e205fd8c-9e0f-4a52-8390-d74ceeac7d48 | 1 | row of bombed-out apartment buildings and shattered brick storefronts at dusk, side-scrolling game parallax middle layer filling the full width, broken windows, exposed floors, bent steel beams, hanging cables, warm sunset light from the left, dusty brown and muted rose tones, flat bottom, empty sky above, no characters, no text |
| mid2.png | pixflux, init=mid.png 강도 70 / 41 | 9180d065-605f-4a3a-847e-9c97b3e0e443 | 1 | destroyed war-torn street, ruined bombed apartment buildings with collapsed roofs, jagged broken walls, huge shell holes showing dark interiors, shattered windows, missing upper floors, exposed steel rebar, rubble heaps on the sidewalk, torn awnings, soot stains, abandoned, dusk light, muted dusty brick tones |
| near.png | pixflux 400×80 / 33 | f9c41cac-86eb-439c-9bdc-6a29b15ef8bc | 1 | low pile of war rubble in a long horizontal strip, side-scrolling game parallax near layer filling the full width, broken concrete slabs, bricks, sandbags, a wrecked rusty car, bent street lamp, barbed wire, dusk lighting from the left, dusty tan and warm brown tones, flat bottom, empty above, no characters, no text |
| tiles.png | sidescroller tileset 32px / 51 | 7b6c41c5-7bad-416e-8e0f-616cf202f090 | 1 | lower: packed dark brown earth with buried broken bricks and concrete chunks, dusk tones / transition: cracked dusty asphalt road surface with small rubble, warm tan highlights |
| props.png | pixflux 160×48 / 61 | 224d65e3-4872-49c5-812d-bb5979ea2ebe | 1 | two separate game props side by side with a wide empty gap between them: on the left a small olive green wooden military supply crate with metal corners and a white star, on the right a long flat rusty steel girder platform beam, strict side view, pixel art, dark outline, lit from upper left |
