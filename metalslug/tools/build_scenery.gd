extends SceneTree
## PixelLab 원본(assets/*_source)을 게임용 배경, 소품, 이펙트로 가공한다.
## godot --headless --path . -s tools/build_scenery.gd

const SRC := "res://assets/scenery_source/"
const OUT := "res://assets/scenery/"
const HAZE := Color("dca28c")


func _init() -> void:
	_skyline()
	_street()
	_rubble()
	_props()
	_effects()
	quit()


## 먼 도시: 하늘, 해, 구름을 지우고 건물만 남긴다. 창문 구멍으로 하늘이 비친다.
func _skyline() -> void:
	var image := _load(SRC + "far.png").get_region(Rect2i(0, 18, 400, 120))
	_erase(image, func(_at: Vector2i, c: Color) -> bool: return c.r > 0.78)
	_save(_mirrored(image, 0.25), OUT + "skyline.png")


## 중간 거리: 위쪽에서 이어진 하늘색만 지운다.
func _street() -> void:
	var image := _load(SRC + "mid2.png")
	var sky := image.get_pixel(200, 8)
	var queue: Array[Vector2i] = []
	for x in image.get_width():
		for y in 4:  # 위쪽 테두리
			image.set_pixel(x, y, sky)
		queue.append(Vector2i(x, 0))
	var seen := {}
	while not queue.is_empty():
		var at: Vector2i = queue.pop_back()
		if seen.has(at) or not Rect2i(Vector2i.ZERO, image.get_size()).has_point(at):
			continue
		var c := image.get_pixelv(at)
		if absf(c.r - sky.r) + absf(c.g - sky.g) + absf(c.b - sky.b) > 0.2:
			continue
		seen[at] = true
		for step in [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.UP, Vector2i.DOWN]:
			queue.append(at + step)
	for at in seen:
		image.set_pixelv(at, Color(0, 0, 0, 0))
	_save(_mirrored(image.get_region(Rect2i(0, 0, 400, 152)), 0.38), OUT + "street.png")


## 가까운 잔해: 바닥 띠를 잘라 낸다. 전경용으로 어두운 실루엣도 만든다.
func _rubble() -> void:
	var image := _mirrored(_load(SRC + "near.png").get_region(Rect2i(0, 0, 400, 54)), 0.42)
	_save(image, OUT + "rubble.png")
	var dark := image.duplicate() as Image
	for y in dark.get_height():
		for x in dark.get_width():
			if dark.get_pixel(x, y).a > 0.0:
				dark.set_pixel(x, y, Color("1b1319"))
	_save(dark, OUT + "foreground.png")


func _props() -> void:
	var props := _load(SRC + "props.png")
	var left := props.get_region(Rect2i(0, 0, 62, 48))
	_save(left.get_region(left.get_used_rect()), OUT + "crate.png")
	var right := props.get_region(Rect2i(62, 0, 98, 48))
	_save(right.get_region(right.get_used_rect()), OUT + "girder.png")
	var tiles := _load(SRC + "tiles.png")
	var ground := Image.create_empty(32, 64, false, Image.FORMAT_RGBA8)
	ground.blit_rect(tiles, Rect2i(96, 16, 32, 11), Vector2i(0, 0))
	ground.blit_rect(tiles, Rect2i(64, 32, 32, 32), Vector2i(0, 11))
	ground.blit_rect(tiles, Rect2i(64, 32, 32, 21), Vector2i(0, 43))
	_save(ground, OUT + "ground.png")


## 이펙트 시트에서 비어 있는 뒤쪽 프레임을 빼고 가로 한 줄로 만든다.
func _effects() -> void:
	for spec in [["explosion", 96, 96, 10], ["ground-blast", 224, 216, 24], ["impact", 64, 64, 5]]:
		var sheet := _load("res://assets/effects_source/%s.png" % spec[0])
		var size := Vector2i(spec[1], spec[2])
		var columns := sheet.get_width() / size.x
		for i in spec[3]:
			var frame := sheet.get_region(Rect2i(Vector2i(i % columns, i / columns) * size, size))
			_save(frame, "res://assets/effects/%s/frame_%03d.png" % [spec[0], i])


## 좌우를 뒤집어 이어 붙이면 양 끝이 항상 맞는다. haze만큼 하늘색을 섞어 거리감을 낸다.
func _mirrored(image: Image, haze: float) -> Image:
	for y in image.get_height():
		for x in image.get_width():
			var c := image.get_pixel(x, y)
			if c.a > 0.0:
				image.set_pixel(x, y, Color(c.lerp(HAZE, haze), 1.0))
	var flipped := image.duplicate() as Image
	flipped.flip_x()
	var out := Image.create_empty(image.get_width() * 2, image.get_height(), false, Image.FORMAT_RGBA8)
	out.blit_rect(image, Rect2i(Vector2i.ZERO, image.get_size()), Vector2i.ZERO)
	out.blit_rect(flipped, Rect2i(Vector2i.ZERO, image.get_size()), Vector2i(image.get_width(), 0))
	return out


func _erase(image: Image, test: Callable) -> void:
	for y in image.get_height():
		for x in image.get_width():
			if test.call(Vector2i(x, y), image.get_pixel(x, y)):
				image.set_pixel(x, y, Color(0, 0, 0, 0))


func _load(path: String) -> Image:
	var image := Image.load_from_file(ProjectSettings.globalize_path(path))
	image.convert(Image.FORMAT_RGBA8)
	return image


func _save(image: Image, path: String) -> void:
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	image.save_png(path)
	if not "frame_" in path:
		print(path, " ", image.get_size())
