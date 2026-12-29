class_name Soldier
extends Enemy

const DIR := "res://assets/characters/soldier"
const SPEED := 40.0
const RANGE := 200.0
const AIM_TIME := 0.5
const INTERVAL := 2.0
const BULLET_SPEED := 120.0
const MUZZLE := Vector2(25, -32)

static var _art := {}  ## 소총병끼리 같은 그림을 나눠 쓴다.

var facing := -1
var _sprite := AnimatedSprite2D.new()
var _aim := 0.0
var _wait := 0.0


func _init() -> void:
	super()
	hp = 3
	score = 100
	body = Vector2(16, 45)


func _ready() -> void:
	if _art.is_empty():
		_art = SpriteLoader.load_character(DIR, true, SpriteLoader.SOLDIER)
	_dress(_sprite)
	_sprite.play("idle")
	visual = _sprite
	add_child(_sprite)


func _dress(sprite: AnimatedSprite2D) -> void:
	sprite.sprite_frames = _art.frames
	sprite.centered = false
	sprite.offset = Vector2(-48, -_art.foot)
	sprite.scale.x = facing


func _physics_process(delta: float) -> void:
	if not awake():
		return
	_wait -= delta
	if _aim > 0.0:
		_aim -= delta
		if _aim <= 0.0:
			_wait = INTERVAL - AIM_TIME
			_sprite.play("shoot")
			Sound.play(self, "enemy_shoot")
			Projectile.fire(get_parent(), position + Vector2(MUZZLE.x * facing, MUZZLE.y),
				Vector2(BULLET_SPEED * facing, 0))
		return
	var gap := player.position.x - position.x
	facing = 1 if gap > 0.0 else -1
	_sprite.scale.x = facing
	if absf(gap) > RANGE:
		position.x += SPEED * facing * delta
		_sprite.play("walk")
	elif _wait <= 0.0 and player.alive:
		_aim = AIM_TIME
		_sprite.play("aim")
	elif not (_sprite.animation == "shoot" and _sprite.is_playing()):
		_sprite.play("idle")


func _die() -> void:
	defeated.emit(self)
	Sound.play(self, "soldier_down")
	var fx := Fx.find(self)
	if fx:
		fx.hitstop(0.04)
	var corpse := AnimatedSprite2D.new()
	_dress(corpse)
	corpse.position = position
	get_parent().add_child(corpse)
	corpse.play("death")
	var tween := corpse.create_tween()
	tween.tween_interval(1.4)
	tween.tween_property(corpse, "modulate:a", 0.0, 0.4)
	tween.tween_callback(corpse.queue_free)
	queue_free()


func _draw() -> void:
	# 발사 직전 총구가 번쩍여 피할 때를 알려 준다.
	if _aim > 0.0 and _aim < 0.3 and fmod(_aim, 0.1) > 0.05:
		var at := Vector2(MUZZLE.x * facing, MUZZLE.y)
		draw_circle(at, 4, Color(1.0, 0.3, 0.2, 0.5))
		draw_circle(at, 2, Color("fff0c0"))
