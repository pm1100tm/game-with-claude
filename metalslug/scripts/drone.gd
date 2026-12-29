class_name Drone
extends Enemy

const SPEED := 60.0
const ROAM := 160.0  ## 처음 위치에서 벗어나는 최대 거리
const WARN_TIME := 0.6
const INTERVAL := 2.2
const DROP_RANGE := 20.0  ## 가만히 있으면 맞고, 움직이면 피할 수 있는 거리
const BOMB_BLAST := 24.0

var _sprite := Sprite2D.new()
var _home := 0.0
var _age := 0.0
var _warn := 0.0
var _wait := 0.8


func _init() -> void:
	super()
	hp = 2
	score = 150
	body = Vector2(30, 14)


func _ready() -> void:
	_home = position.x
	const ART := "res://assets/characters/drone/drone.png"
	_sprite.texture = SpriteLoader.with_normal(load(ART), ART, true)
	visual = _sprite
	add_child(_sprite)


func hit_rect() -> Rect2:
	return Rect2(position - body / 2.0, body)


func _physics_process(delta: float) -> void:
	_age += delta
	_sprite.position.y = roundf(sin(_age * 5.0) * 1.5)
	if not awake():
		return
	_wait -= delta
	if _warn > 0.0:
		_warn -= delta
		if _warn <= 0.0:
			_wait = INTERVAL
			Sound.play(self, "bomb_fall")
			Projectile.fire(get_parent(), position + Vector2(0, 10), Vector2.ZERO, {
				"gravity": 300.0, "blast": BOMB_BLAST, "size": Vector2(6, 10), "art": "drone_bomb"})
		return
	var target := player.position.x + sin(_age * 1.5) * 40.0
	position.x = move_toward(position.x, clampf(target, _home - ROAM, _home + ROAM), SPEED * delta)
	if _wait <= 0.0 and player.alive and absf(player.position.x - position.x) < DROP_RANGE:
		_warn = WARN_TIME


func _draw() -> void:
	if _warn > 0.0 and fmod(_warn, 0.15) > 0.07:
		draw_circle(Vector2(0, 10), 6, Color(1.0, 0.2, 0.15, 0.4))
		draw_circle(Vector2(0, 10), 3, Color("ff4030"))
