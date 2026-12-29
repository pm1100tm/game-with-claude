extends SceneTree
## 캐릭터 프레임을 노멀맵 생성용 가로 띠로 묶거나(pack), 받은 노멀맵을 프레임별로 되돌린다(unpack).
## godot --headless --path . -s tools/normal_strips.gd -- pack|unpack
## 띠는 assets/normals_source/<이름>.png, 노멀맵은 <이름>_n.png. 결과는 frame_000_n.png로 저장한다.

const DIR := "res://assets/characters/full/"  ## unpack 뒤에는 resize_characters.gd를 실행한다.
const SRC := "res://assets/normals_source/"
const STRIPS := {  # 폭 2048 이하 (84픽셀 24프레임, 96픽셀 21프레임)
	"hero_a": ["hero/idle", "hero/run", "hero/run_up"],
	"hero_b": ["hero/shoot", "hero/aim_up", "hero/jump", "hero/jump_up"],
	"hero_c": ["hero/throw", "hero/death"],
	"soldier_a": ["soldier/idle", "soldier/walk", "soldier/aim", "soldier/shoot"],
	"soldier_b": ["soldier/death"],
}


func _init() -> void:
	var unpack := "unpack" in OS.get_cmdline_user_args()
	DirAccess.make_dir_recursive_absolute(SRC)
	for strip in STRIPS:
		var paths := []
		for dir in STRIPS[strip]:
			for file in DirAccess.get_files_at(DIR + dir):
				if file.ends_with(".png") and not file.ends_with("_n.png"):
					paths.append(DIR + dir + "/" + file)
		var size := _load(paths[0]).get_size()
		var sheet: Image
		if unpack:
			sheet = _load(SRC + strip + "_n.png")
		else:
			sheet = Image.create_empty(size.x * paths.size(), size.y, false, Image.FORMAT_RGBA8)
		for i in paths.size():
			var cell := Rect2i(size.x * i, 0, size.x, size.y)
			if unpack:
				sheet.get_region(cell).save_png(paths[i].replace(".png", "_n.png"))
			else:
				sheet.blit_rect(_load(paths[i]), Rect2i(Vector2i.ZERO, size), cell.position)
		if not unpack:
			sheet.save_png(SRC + strip + ".png")
		print(strip, " frames=", paths.size(), " ", sheet.get_size())
	quit()


func _load(path: String) -> Image:
	var image := Image.load_from_file(ProjectSettings.globalize_path(path))
	image.convert(Image.FORMAT_RGBA8)
	return image
