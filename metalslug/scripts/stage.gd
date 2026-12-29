class_name Stage
extends Node2D
## 지형, 적 배치, 보급 상자, 카메라

signal enemy_defeated(enemy: Enemy)

const GROUND_Y := 226.0
const WIDTH := 3200.0
const START_X := 60.0
const CHECKPOINTS := [1560.0, 2400.0]
const ARENA_X := 2720.0
const ARENA_TRIGGER_X := 2770.0
const BOSS_X := 3125.0
const DRONE_Y := GROUND_Y - 150.0
const SOLDIERS := [440, 620, 665, 850, 1090, 1330, 1375, 1760, 1950, 1995, 2190, 2290, 2335]
const DRONES := [960, 1170, 1230, 1450, 1860, 2070, 2130, 2310]
const PLATFORMS := [1700, 1880, 2100]  ## 왼쪽 끝 x, 폭 80, 바닥에서 56 위
const CRATES := [1580, 2460]
const CRATE_GRENADES := 5
const HERO_DIR := "res://assets/characters/hero"

var player := Player.new()
var boss: Boss
var camera := Camera2D.new()
var arena_locked := false
var _crates: Array[Sprite2D] = []


## start_x보다 뒤에 있는 적은 이미 지나온 것으로 보고 만들지 않는다.
func setup(start_x := START_X) -> void:
	Backdrop.build(self, GROUND_Y)
	_add_terrain()
	for x in CRATES:
		_add_crate(x)
	player.position = Vector2(start_x, GROUND_Y)
	player.min_x = 10.0
	player.max_x = WIDTH - 10.0
	for x in SOLDIERS:
		if x > start_x:
			add_enemy(Soldier.new(), Vector2(x, GROUND_Y))
	for x in DRONES:
		if x > start_x:
			add_enemy(Drone.new(), Vector2(x, DRONE_Y))
	boss = Boss.new()
	add_enemy(boss, Vector2(BOSS_X, GROUND_Y))
	add_child(player)
	player.setup(HERO_DIR, true)
	camera.position = Vector2(_camera_target(), 135)
	add_child(camera)
	var fx := Fx.new()
	fx.camera = camera
	add_child(fx)


func add_enemy(enemy: Enemy, at: Vector2) -> void:
	enemy.position = at
	enemy.player = player
	enemy.defeated.connect(func(who: Enemy) -> void: enemy_defeated.emit(who))
	add_child(enemy)


func _physics_process(delta: float) -> void:
	if not arena_locked and is_instance_valid(boss) and player.position.x >= ARENA_TRIGGER_X:
		arena_locked = true
		boss.active = true
		player.min_x = ARENA_X + 10.0
	if is_instance_valid(boss) and boss.hp > 0:
		player.max_x = boss.front_x()
	camera.position.x = move_toward(camera.position.x, _camera_target(), 260.0 * delta)
	for crate in _crates.duplicate():
		var box := Rect2(crate.position + crate.offset, crate.texture.get_size())
		if box.intersects(player.hit_rect()) and player.alive:
			player.grenades += CRATE_GRENADES
			_crates.erase(crate)
			crate.queue_free()


func _camera_target() -> float:
	if arena_locked:
		return ARENA_X + 240.0
	return clampf(player.position.x + 50.0, 240.0, WIDTH - 240.0)


func _add_crate(x: float) -> void:
	var crate := Sprite2D.new()
	crate.texture = load("res://assets/scenery/crate.png")
	crate.centered = false
	crate.offset = Vector2(-22, 2 - crate.texture.get_height())
	crate.position = Vector2(x, GROUND_Y)
	add_child(crate)
	_crates.append(crate)


func _add_terrain() -> void:
	var ground := StaticBody2D.new()
	ground.position.y = GROUND_Y
	var plane := CollisionShape2D.new()
	plane.shape = WorldBoundaryShape2D.new()
	ground.add_child(plane)
	# 길의 윗면이 살짝 보이도록 발밑보다 3픽셀 위에서 시작한다.
	var tile: Texture2D = load("res://assets/scenery/ground.png")
	ground.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	ground.draw.connect(func() -> void:
		ground.draw_texture_rect(tile, Rect2(-128, -3, WIDTH + 256, tile.get_height()), true))
	add_child(ground)
	for x in PLATFORMS:
		var platform := StaticBody2D.new()
		platform.position = Vector2(x + 40, GROUND_Y - 52)
		var shape := CollisionShape2D.new()
		var rect := RectangleShape2D.new()
		rect.size = Vector2(80, 8)
		shape.shape = rect
		shape.one_way_collision = true
		platform.add_child(shape)
		var girder := Sprite2D.new()
		girder.texture = load("res://assets/scenery/girder.png")
		girder.position.y = girder.texture.get_height() / 2.0 - 5.0
		platform.add_child(girder)
		add_child(platform)
