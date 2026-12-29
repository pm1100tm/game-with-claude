extends SceneTree
## 임시 캐릭터 PNG 생성: godot --headless --path . -s tools/make_placeholder.gd

const OUT := "res://assets/characters/placeholder"


func _init() -> void:
	for spec in [["idle", 4], ["run", 8], ["shoot", 3]]:
		var dir: String = OUT.path_join(spec[0])
		DirAccess.make_dir_recursive_absolute(dir)
		for i in spec[1]:
			_frame(spec[0], i, spec[1]).save_png(dir.path_join("frame_%03d.png" % i))
	quit()


func _frame(anim: String, i: int, count: int) -> Image:
	var image := Image.create_empty(64, 64, false, Image.FORMAT_RGBA8)
	var phase := TAU * i / count
	var swing := roundi(sin(phase) * 7) if anim == "run" else 0
	var bob := roundi(absf(cos(phase)) * 2) if anim == "run" else (i / 2 if anim == "idle" else 0)
	var recoil := 2 - i if anim == "shoot" else 0
	_leg(image, -swing, maxi(0, roundi(-cos(phase) * 4)) if anim == "run" else 0, Color("3a4a38"))
	_leg(image, swing, maxi(0, roundi(cos(phase) * 4)) if anim == "run" else 0, Color("52684a"))
	image.fill_rect(Rect2i(25, 27 + bob, 14, 16), Color("b5503c"))
	image.fill_rect(Rect2i(25, 27 + bob, 4, 16), Color("7d3434"))
	image.fill_rect(Rect2i(27, 16 + bob, 11, 11), Color("e6b088"))
	image.fill_rect(Rect2i(26, 14 + bob, 12, 5), Color("d8c25a"))
	image.fill_rect(Rect2i(35, 21 + bob, 2, 2), Color("2a2024"))
	image.fill_rect(Rect2i(33 - recoil, 34 + bob, 18, 4), Color("2f3540"))
	image.fill_rect(Rect2i(33 - recoil, 36 + bob, 6, 4), Color("e6b088"))
	if anim == "shoot" and i == 0:
		image.fill_rect(Rect2i(51, 33, 7, 5), Color("ffe27a"))
	return image


func _leg(image: Image, swing: int, lift: int, color: Color) -> void:
	for y in 17:
		image.fill_rect(Rect2i(29 + roundi(swing * y / 16.0), 43 + y - lift, 6, 1), color)
	image.fill_rect(Rect2i(29 + swing, 57 - lift, 8, 3), Color("2a2024"))
