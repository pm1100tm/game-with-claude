class_name Backdrop
## 황혼 하늘과 서로 다른 속도로 움직이는 배경. 맨 앞 전경이 더 빨라 깊이가 생긴다.

const DIR := "res://assets/scenery/"
const LAYER_WIDTH := 800.0


static func build(parent: Node, ground_y: float) -> void:
	var tint := CanvasModulate.new()
	tint.color = Color(0.8, 0.77, 0.86)
	parent.add_child(tint)
	var sky := CanvasLayer.new()
	sky.layer = -10
	var canvas := Node2D.new()
	canvas.draw.connect(_draw_sky.bind(canvas))
	sky.add_child(canvas)
	parent.add_child(sky)
	_layer(parent, "skyline", 0.12, 172.0)
	_layer(parent, "street", 0.4, ground_y + 1.0)
	_layer(parent, "rubble", 0.7, ground_y + 1.0)
	_layer(parent, "foreground", 1.3, ground_y + 66.0).z_index = 20


static func _layer(parent: Node, file: String, speed: float, bottom: float) -> Parallax2D:
	var layer := Parallax2D.new()
	layer.scroll_scale = Vector2(speed, 1.0)
	layer.repeat_size = Vector2(LAYER_WIDTH, 0)
	layer.repeat_times = 3
	var sprite := Sprite2D.new()
	sprite.texture = load(DIR + file + ".png")
	sprite.centered = false
	sprite.position.y = bottom - sprite.texture.get_height()
	layer.add_child(sprite)
	parent.add_child(layer)
	return layer


static func _draw_sky(canvas: Node2D) -> void:
	var top := Color("71506f")
	var middle := Color("c77a72")
	var low := Color("f3ab7e")
	for i in 18:
		var t := i / 17.0
		var color := top.lerp(middle, t * 2.0) if t < 0.5 else middle.lerp(low, t * 2.0 - 1.0)
		canvas.draw_rect(Rect2(0, i * 10, 480, 10), color)
	canvas.draw_rect(Rect2(0, 180, 480, 90), low)
	canvas.draw_circle(Vector2(338, 78), 25, Color("f7c48c"))
	canvas.draw_circle(Vector2(338, 78), 21, Color("fff0c4"))
	for cloud in [[20, 34, 150, 4], [60, 39, 170, 3], [250, 52, 120, 3], [290, 84, 130, 3],
			[330, 28, 140, 4], [0, 66, 90, 3], [150, 74, 80, 2]]:
		canvas.draw_rect(Rect2(cloud[0], cloud[1], cloud[2], cloud[3]), Color(0.45, 0.28, 0.4, 0.45))
