class_name SpriteLoader
## <dir>/<animation>/*.png 를 파일명 순으로 읽어 SpriteFrames를 만든다.
## imported=false: 원본 PNG를 바로 읽는다. 재실행만 하면 반영되지만 에디터 실행 전용.
## imported=true: Godot 임포트 리소스를 쓴다. 배포 빌드에서도 동작한다.

## 이름: [초당 프레임, 반복]
const HERO := {
	"idle": [6.0, true], "run": [12.0, true], "shoot": [14.0, false],
	"aim_up": [24.0, false], "run_up": [12.0, true], "jump": [1.0, false],
	"jump_up": [1.0, false], "throw": [16.0, false], "death": [12.0, false],
}
const HERO_REQUIRED := ["idle", "run", "shoot"]
const SOLDIER := {
	"idle": [1.0, true], "walk": [10.0, true], "aim": [12.0, false],
	"shoot": [10.0, false], "death": [12.0, false],
}


static func has_all(dir: String) -> bool:
	for anim in HERO_REQUIRED:
		if _pngs(dir.path_join(anim)).is_empty():
			return false
	return true


## 폴더가 없는 동작은 건너뛴다.
## 반환: {"frames": SpriteFrames, "foot": 캔버스 위쪽에서 발바닥까지의 픽셀 수}
static func load_character(dir: String, imported := false, animations := HERO) -> Dictionary:
	var frames := SpriteFrames.new()
	frames.remove_animation("default")
	var foot := 0
	for anim in animations:
		var paths := _pngs(dir.path_join(anim))
		if paths.is_empty():
			continue
		frames.add_animation(anim)
		frames.set_animation_speed(anim, animations[anim][0])
		frames.set_animation_loop(anim, animations[anim][1])
		for path in paths:
			var texture := load_texture(path, imported)
			if texture == null:
				continue
			frames.add_frame(anim, with_normal(texture, path, imported))
			if anim == "idle":
				foot = maxi(foot, texture.get_image().get_used_rect().end.y)
	return {"frames": frames, "foot": foot}


## 같은 이름의 "_n.png" 노멀맵이 있으면 함께 묶는다. 조명을 입체적으로 받는다.
static func with_normal(texture: Texture2D, path: String, imported := false) -> Texture2D:
	var normal_path := path.replace(".png", "_n.png")
	if not ResourceLoader.exists(normal_path):
		return texture
	var lit := CanvasTexture.new()
	lit.diffuse_texture = texture
	lit.normal_texture = load_texture(normal_path, imported)
	return lit


static func load_texture(path: String, imported := false) -> Texture2D:
	if imported:
		return load(path)
	var image := Image.load_from_file(ProjectSettings.globalize_path(path))
	if image == null:
		push_error("PNG를 읽을 수 없음: " + path)
		return null
	return ImageTexture.create_from_image(image)


static func _pngs(dir: String) -> Array:
	var result := []
	if not DirAccess.dir_exists_absolute(dir):
		return result
	for file in DirAccess.get_files_at(dir):
		# 배포 빌드에는 원본 대신 "이름.png.import"만 남는다.
		var path := dir.path_join(file.trim_suffix(".import"))
		if path.get_extension().to_lower() == "png" and not path.ends_with("_n.png") \
				and not path in result:
			result.append(path)
	result.sort()
	return result
