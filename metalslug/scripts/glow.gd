class_name Glow
## 총구 화염과 폭발이 쓰는 둥근 빛

static var _texture: GradientTexture2D


static func make(color: Color) -> PointLight2D:
	if _texture == null:
		var gradient := Gradient.new()
		gradient.set_color(0, Color.WHITE)
		gradient.set_color(1, Color(1, 1, 1, 0))
		_texture = GradientTexture2D.new()
		_texture.gradient = gradient
		_texture.fill = GradientTexture2D.FILL_RADIAL
		_texture.fill_from = Vector2(0.5, 0.5)
		_texture.fill_to = Vector2(1.0, 0.5)
		_texture.width = 128
		_texture.height = 128
	var light := PointLight2D.new()
	light.texture = _texture
	light.color = color
	light.energy = 0.0
	light.height = 24.0  # 노멀맵 음영이 옆에서 비추는 느낌이 나는 높이
	return light


## 스스로 빛나는 것(불꽃, 총알)은 화면 색조와 조명의 영향을 받지 않게 한다.
static func unshaded() -> CanvasItemMaterial:
	var material := CanvasItemMaterial.new()
	material.light_mode = CanvasItemMaterial.LIGHT_MODE_UNSHADED
	return material
