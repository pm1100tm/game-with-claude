extends SceneTree
## 원본 크기 캐릭터(assets/characters/full)를 SCALE배로 줄여 게임용 폴더에 저장한다.
## godot --headless --path . -s tools/resize_characters.gd
## 원본 픽셀의 색만 골라 쓰므로 흐려지지 않는다. 캔버스 크기와 발 위치는 그대로다.

const SCALE := 0.8
const DIR := "res://assets/characters/"
const FEET := {"hero": Vector2(42, 72), "soldier": Vector2(48, 90)}  ## 줄이는 기준점(발밑 중심)
const OUTLINE_BONUS := 0.35  ## 어두운 외곽선이 끊기지 않게 더 쳐 주는 비율


func _init() -> void:
	for character: String in FEET:
		for dir in DirAccess.get_directories_at(DIR + "full/" + character):
			var path := "%s/%s/" % [character, dir]
			for file in DirAccess.get_files_at(DIR + "full/" + path):
				if file.ends_with(".png") and not file.ends_with("_n.png"):
					_resize(path + file, FEET[character])
	_resize("hero/flash.png", FEET.hero)
	_resize("drone/drone.png", Vector2(24, 16))
	quit()


## 노멀맵은 그림과 같은 원본 픽셀에서 가져와 어긋나지 않게 한다.
func _resize(path: String, foot: Vector2) -> void:
	var source := _load(DIR + "full/" + path)
	var normal_path := path.replace(".png", "_n.png")
	var normal: Image
	if FileAccess.file_exists(DIR + "full/" + normal_path):
		normal = _load(DIR + "full/" + normal_path)
	var picks := pick(source, foot, OUTLINE_BONUS)
	_build(source, picks).save_png(DIR + path)
	if normal:
		_build(normal, picks).save_png(DIR + normal_path)


## 결과 픽셀마다 어느 원본 픽셀을 쓸지 정한다. 빈 곳은 넣지 않는다.
static func pick(source: Image, foot: Vector2, bonus: float) -> Dictionary:
	var picks := {}
	var bounds := Rect2i(Vector2i.ZERO, source.get_size())
	for y in bounds.size.y:
		for x in bounds.size.x:
			var area := Rect2((Vector2(x, y) - foot) / SCALE + foot, Vector2.ONE / SCALE)
			var best := 0.0
			var filled := 0.0
			var choice := Vector2i.ZERO
			for sy in range(floori(area.position.y), ceili(area.end.y)):
				for sx in range(floori(area.position.x), ceili(area.end.x)):
					var at := Vector2i(sx, sy)
					if not bounds.has_point(at):
						continue
					var color := source.get_pixelv(at)
					if color.a < 0.5:
						continue
					var share := area.intersection(Rect2(at, Vector2.ONE)).get_area() * SCALE * SCALE
					filled += share
					var weight := share + (bonus if color.get_luminance() < 0.13 else 0.0) * share
					if weight > best:
						best = weight
						choice = at
			if filled >= 0.5:
				picks[Vector2i(x, y)] = choice
	return picks


static func _build(source: Image, picks: Dictionary) -> Image:
	var out := Image.create_empty(source.get_width(), source.get_height(), false, Image.FORMAT_RGBA8)
	for at: Vector2i in picks:
		out.set_pixelv(at, source.get_pixelv(picks[at]))
	return out


func _load(path: String) -> Image:
	var image := Image.load_from_file(ProjectSettings.globalize_path(path))
	image.convert(Image.FORMAT_RGBA8)
	return image
