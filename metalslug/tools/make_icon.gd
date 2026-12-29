extends SceneTree
## 앱 아이콘: 황혼 하늘과 해 앞의 주인공. godot --headless --path . -s tools/make_icon.gd


func _init() -> void:
	var icon := Image.create_empty(64, 64, false, Image.FORMAT_RGBA8)
	for y in range(3, 61):
		for x in range(3, 61):
			# 모서리를 둥글린 네모
			var corner := Vector2(maxf(absf(x - 31.5) - 17.5, 0), maxf(absf(y - 31.5) - 17.5, 0))
			if corner.length() > 11.5:
				continue
			var color := Color("71506f").lerp(Color("f3ab7e"), floorf(y / 6.0) / 9.0)
			if Vector2(x - 42, y - 22).length() < 13:
				color = Color("fff0c4")
			icon.set_pixel(x, y, color)
	var hero := Image.load_from_file(ProjectSettings.globalize_path(
		"res://assets/characters/full/hero/idle/frame_000.png"))
	hero.convert(Image.FORMAT_RGBA8)
	var body := hero.get_region(Rect2i(20, 12, 46, 46))
	for y in body.get_height():
		for x in body.get_width():
			var at := Vector2i(x + 9, y + 15)
			if body.get_pixel(x, y).a > 0.5 and icon.get_pixelv(at).a > 0.0:
				icon.set_pixelv(at, body.get_pixel(x, y))
	icon.resize(1024, 1024, Image.INTERPOLATE_NEAREST)
	icon.save_png("res://assets/icon.png")
	quit()
