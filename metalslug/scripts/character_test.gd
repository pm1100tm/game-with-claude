extends Node2D
## AI 생성 캐릭터의 품질을 실제 재생 속도와 배경 위에서 확인하는 화면.

const HERO_DIR := "res://assets/characters/hero"
const PLACEHOLDER_DIR := "res://assets/characters/placeholder"
const GROUND_Y := 226.0

var player := Player.new()


func _ready() -> void:
	GameInput.ensure_actions()
	Backdrop.build(self, GROUND_Y)
	_add_ground()

	var use_hero := SpriteLoader.has_all(HERO_DIR)
	player.position = Vector2(0, GROUND_Y)
	add_child(player)
	player.setup(HERO_DIR if use_hero else PLACEHOLDER_DIR)
	var camera := Camera2D.new()
	camera.position = Vector2(0, 135 - GROUND_Y)
	camera.limit_top = 0
	camera.limit_bottom = 270
	player.add_child(camera)

	var ui := CanvasLayer.new()
	var label := Label.new()
	label.position = Vector2(6, 4)
	label.add_theme_font_size_override("font_size", 8)
	label.text = "[%s]  Arrows: move  Z: jump  X: shoot  T: slow motion" % [
		"HERO" if use_hero else "PLACEHOLDER"]
	ui.add_child(label)
	add_child(ui)


func _process(_delta: float) -> void:
	if Input.is_action_just_pressed("slow_motion"):
		Engine.time_scale = 0.25 if Engine.time_scale == 1.0 else 1.0


func _add_ground() -> void:
	var body := StaticBody2D.new()
	body.position.y = GROUND_Y
	var collision := CollisionShape2D.new()
	collision.shape = WorldBoundaryShape2D.new()
	body.add_child(collision)
	body.draw.connect(func() -> void:
		body.draw_rect(Rect2(-5000, 0, 10000, 60), Color("3b2d2f"))
		for x in range(-5000, 5000, 32):
			body.draw_rect(Rect2(x, 0, 30, 4), Color("94704f")))
	add_child(body)
