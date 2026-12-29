extends SceneTree
## PixelLab 원본(*_source/raw)을 원본 크기 프레임(full/)으로 정리한다. 이어서 resize_characters.gd를 실행한다. 다시 실행해도 결과가 같다.
## godot --headless --path . -s tools/clean_sprites.gd

const DIR := "res://assets/characters/"
const MASK_DARK := Color("1d1d22")
const WAIST := 50  ## 상체와 하체를 나누는 높이 (84x84 캔버스)


func _init() -> void:
	_hero()
	_soldier()
	DirAccess.make_dir_recursive_absolute(DIR + "full/drone")
	_load_png("drone_source/candidate2.png").save_png(DIR + "full/drone/drone.png")
	quit()


func _hero() -> void:
	var aim := _load_all("hero_source/raw/aim_up", [2, 3, 4, 5, 6, 7])
	_save_all("full/hero/aim_up", aim)
	_save_all("full/hero/jump", _load_all("hero_source/raw/jump", [2, 3, 4, 5, 6, 7]))
	var throw_frames := _load_all("hero_source/raw/throw", [1, 3, 4, 5, 6])
	_erase(throw_frames[2], func(at: Vector2i, c: Color) -> bool:
		return at.x > 62 and c.g > c.r * 1.5)
	_save_all("full/hero/throw", throw_frames)
	var death := _load_all("hero_source/raw/death", range(8))
	for image in death:
		_erase(image, func(_at: Vector2i, c: Color) -> bool: return _is_splash(c))
	for i in 3:  # 몸 오른쪽에 흩어진 튀김 조각
		_erase(death[i], func(at: Vector2i, c: Color) -> bool: return at.x > 52 and _is_reddish(c))
	_save_all("full/hero/death", death)
	_save_all("full/hero/run_up", _join(aim[3], _load_all("full/hero/run", range(8))))
	_save_all("full/hero/jump_up", _join(aim[3], _load_all("full/hero/jump", range(6))))


func _soldier() -> void:
	_save_all("full/soldier/idle", _load_all("soldier_source/raw/walk", [0]))
	_save_all("full/soldier/walk", _load_all("soldier_source/raw/walk", range(1, 9)))
	_save_all("full/soldier/aim", _load_all("soldier_source/raw/shoot", [1, 2, 3, 4]))
	_save_all("full/soldier/shoot", _load_all("soldier_source/raw/shoot", [7, 6]))
	# 1번 프레임은 튀김이 몸을 덮어 쓸 수 없다.
	var death := _load_all("soldier_source/raw/death", range(2, 9))
	for image in death:
		_unsplash(image)
	_save_all("full/soldier/death", death)


func _is_splash(c: Color) -> bool:
	return c.a > 0.0 and c.r > 0.85 and c.g < 0.12 and c.b < 0.12


func _is_reddish(c: Color) -> bool:
	return c.a > 0.0 and c.r > 0.2 and c.g < c.r * 0.42 and c.b < c.r * 0.42


## 몸 안쪽의 붉은 픽셀은 방독면 색으로, 바깥쪽은 투명하게 바꾼다.
func _unsplash(image: Image) -> void:
	var source := image.duplicate() as Image
	for y in image.get_height():
		for x in image.get_width():
			if not _is_reddish(source.get_pixel(x, y)):
				continue
			var sides := 0
			for step in [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.UP, Vector2i.DOWN]:
				for i in range(1, 8):
					var at: Vector2i = Vector2i(x, y) + step * i
					if not Rect2i(Vector2i.ZERO, source.get_size()).has_point(at):
						break
					var c := source.get_pixelv(at)
					if c.a > 0.0 and not _is_reddish(c):
						sides += 1
						break
			image.set_pixel(x, y, MASK_DARK if sides >= 3 else Color(0, 0, 0, 0))


## 본체와 떨어진 10픽셀 미만의 조각을 지운다.
func _despeckle(image: Image) -> void:
	var seen := {}
	for y in image.get_height():
		for x in image.get_width():
			var start := Vector2i(x, y)
			if seen.has(start) or image.get_pixelv(start).a == 0.0:
				continue
			var piece: Array[Vector2i] = [start]
			seen[start] = true
			var next := 0
			while next < piece.size():
				for dy in range(-1, 2):
					for dx in range(-1, 2):
						var at := piece[next] + Vector2i(dx, dy)
						if Rect2i(Vector2i.ZERO, image.get_size()).has_point(at) \
								and not seen.has(at) and image.get_pixelv(at).a > 0.0:
							seen[at] = true
							piece.append(at)
				next += 1
			if piece.size() < 10:
				for at in piece:
					image.set_pixelv(at, Color(0, 0, 0, 0))


func _erase(image: Image, test: Callable) -> void:
	for y in image.get_height():
		for x in image.get_width():
			if test.call(Vector2i(x, y), image.get_pixel(x, y)):
				image.set_pixel(x, y, Color(0, 0, 0, 0))


## upper의 상체와 각 프레임의 하체를 합친다.
func _join(upper: Image, frames: Array) -> Array:
	return frames.map(func(frame: Image) -> Image:
		var out := frame.duplicate() as Image
		var top := Rect2i(0, 0, frame.get_width(), WAIST)
		out.fill_rect(top, Color(0, 0, 0, 0))
		out.blit_rect(upper, top, Vector2i.ZERO)
		# 원래 상체에서 허리 아래로 내려온 탄창과 스카프 끝을 지운다.
		out.fill_rect(Rect2i(53, WAIST, 31, 5), Color(0, 0, 0, 0))
		_erase(out, func(at: Vector2i, c: Color) -> bool:
			return at.y >= WAIST and at.x < 37 and at.y < WAIST + 10 and _is_reddish(c))
		return out)


func _load_all(dir: String, indices: Array) -> Array:
	return indices.map(func(i: int) -> Image:
		return _load_png("%s/frame_%03d.png" % [dir, i]))


func _load_png(path: String) -> Image:
	var image := Image.load_from_file(ProjectSettings.globalize_path(DIR + path))
	image.convert(Image.FORMAT_RGBA8)
	return image


func _save_all(dir: String, frames: Array) -> void:
	DirAccess.make_dir_recursive_absolute(DIR + dir)
	for i in frames.size():
		_despeckle(frames[i])
		frames[i].save_png(DIR + "%s/frame_%03d.png" % [dir, i])
