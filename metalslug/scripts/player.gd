class_name Player
extends CharacterBody2D

signal died
signal down_finished

const SPEED := 110.0
const JUMP_VELOCITY := -340.0
const GRAVITY := 800.0
const COYOTE_TIME := 0.08  ## 발판에서 떨어진 직후에도 점프를 받아 주는 시간
const JUMP_BUFFER := 0.1  ## 착지 직전에 누른 점프를 기억하는 시간
const BULLET_SPEED := 420.0
const FIRE_INTERVAL := 0.14
const FLASH_TIME := 0.06
const MUZZLE := Vector2(16, -24)
const MUZZLE_UP := Vector2(10, -46)
const GRENADE_VELOCITY := Vector2(150, -220)
const GRENADE_BLAST := 40.0
const GRENADE_DAMAGE := 10
const GRENADE_INTERVAL := 0.5
const START_GRENADES := 10
const DOWN_TIME := 1.5
const INVINCIBLE_TIME := 2.0
const BODY := Vector2(14, 45)

var facing := 1
var alive := true
var invincible_left := 0.0
var grenades := START_GRENADES
var min_x := -INF
var max_x := INF
var sprite := AnimatedSprite2D.new()
var muzzle_light := Glow.make(Color(1.0, 0.75, 0.35))
## 이동, 점프 중 사격할 때 몸 동작 위에 겹치는 총구 화염 (<캐릭터>/flash.png, 없으면 생략)
var flash := Sprite2D.new()
var _cooldown := 0.0
var _grenade_cooldown := 0.0
var _flash_left := 0.0
var _down_left := 0.0
var _coyote := 0.0
var _jump_buffer := 0.0


func _init() -> void:
	add_to_group("player")


func setup(character_dir: String, imported := false) -> void:
	var data := SpriteLoader.load_character(character_dir, imported)
	sprite.sprite_frames = data.frames
	var size: Vector2 = data.frames.get_frame_texture("idle", 0).get_size()
	sprite.centered = false
	sprite.offset = Vector2(-floorf(size.x / 2.0), -data.foot)
	add_child(sprite)
	sprite.play("idle")

	var flash_path := character_dir.path_join("flash.png")
	if ResourceLoader.exists(flash_path):
		flash.texture = SpriteLoader.load_texture(flash_path, imported)
		flash.region_enabled = true
		flash.region_rect = Rect2(flash.texture.get_image().get_used_rect())
	flash.visible = false
	flash.material = Glow.unshaded()
	sprite.add_child(flash)

	var shape := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = BODY
	shape.shape = rect
	shape.position.y = -BODY.y / 2.0
	add_child(shape)

	add_child(muzzle_light)


func hit_rect() -> Rect2:
	return Rect2(position - Vector2(BODY.x / 2.0, BODY.y), BODY)


func take_hit() -> void:
	if not alive or invincible_left > 0.0:
		return
	alive = false
	_down_left = DOWN_TIME
	velocity = Vector2(0, -140)
	flash.visible = false
	sprite.modulate.a = 1.0
	_play("death", "idle")
	Sound.play(self, "hurt")
	var fx := Fx.find(self)
	if fx:
		fx.impact(hit_rect().get_center())
		fx.shake(3.0)
	died.emit()


func revive() -> void:
	alive = true
	invincible_left = INVINCIBLE_TIME
	velocity = Vector2.ZERO
	sprite.play("idle")


func _physics_process(delta: float) -> void:
	velocity.y += GRAVITY * delta
	muzzle_light.energy = move_toward(muzzle_light.energy, 0.0, delta * 20.0)
	if alive:
		_control(delta)
	else:
		velocity.x = 0.0
	move_and_slide()
	position.x = clampf(position.x, min_x, max_x)
	if not alive and _down_left > 0.0:
		_down_left -= delta
		if _down_left <= 0.0:
			down_finished.emit()


func _control(delta: float) -> void:
	invincible_left = maxf(invincible_left - delta, 0.0)
	# 부활 무적만 깜빡인다. 보스 처치 뒤의 긴 무적은 깜빡이지 않는다.
	var blink := invincible_left <= INVINCIBLE_TIME and fmod(invincible_left, 0.2) > 0.1
	sprite.modulate.a = 0.35 if blink else 1.0

	var direction := Input.get_axis("move_left", "move_right")
	velocity.x = direction * SPEED
	_coyote = COYOTE_TIME if is_on_floor() else _coyote - delta
	_jump_buffer = JUMP_BUFFER if Input.is_action_just_pressed("jump") else _jump_buffer - delta
	if _coyote > 0.0 and _jump_buffer > 0.0:
		velocity.y = JUMP_VELOCITY
		Sound.play(self, "jump")
		_coyote = 0.0
		_jump_buffer = 0.0
	if direction != 0.0:
		facing = 1 if direction > 0.0 else -1
	sprite.scale.x = facing

	var up := Input.is_action_pressed("aim_up")
	_flash_left -= delta
	flash.visible = _flash_left > 0.0
	_cooldown -= delta
	_grenade_cooldown -= delta
	if Input.is_action_pressed("shoot") and _cooldown <= 0.0:
		_shoot(up, is_on_floor() and direction == 0.0)
	if Input.is_action_just_pressed("grenade") and grenades > 0 and _grenade_cooldown <= 0.0:
		grenades -= 1
		_grenade_cooldown = GRENADE_INTERVAL
		Sound.play(self, "throw")
		Projectile.fire(get_parent(), position + Vector2(6 * facing, -35),
			Vector2(GRENADE_VELOCITY.x * facing, GRENADE_VELOCITY.y), {
				"friendly": true, "damage": GRENADE_DAMAGE, "blast": GRENADE_BLAST,
				"gravity": 600.0, "size": Vector2(6, 6), "art": "grenade", "spin": true})
		if is_on_floor() and direction == 0.0 and not up:
			_play("throw", "idle")
			sprite.frame = 0
	_animate(direction, up)


func _animate(direction: float, up: bool) -> void:
	if not is_on_floor():
		# 시간이 아니라 상승, 하강 속도에 맞춰 프레임을 고른다.
		_play("jump_up" if up else "jump", "run")
		sprite.pause()
		var last := sprite.sprite_frames.get_frame_count(sprite.animation) - 1
		var progress := inverse_lerp(JUMP_VELOCITY, -JUMP_VELOCITY, velocity.y)
		sprite.frame = clampi(roundi(progress * last), 0, last)
	elif direction != 0.0:
		_play("run_up" if up else "run", "run")
	elif up:
		if sprite.animation != "aim_up":
			_play("aim_up", "idle")
	elif not (sprite.animation in ["shoot", "throw"] and sprite.is_playing()):
		sprite.play("idle")


## 그림이 없는 캐릭터(임시 캐릭터)는 fallback 동작으로 대신한다.
func _play(anim: String, fallback: String) -> void:
	sprite.play(anim if sprite.sprite_frames.has_animation(anim) else fallback)


func _shoot(up: bool, standing: bool) -> void:
	_cooldown = FIRE_INTERVAL
	Sound.play(self, "shoot")
	if standing and not up:
		sprite.play("shoot")
		sprite.frame = 0
	else:
		_flash_left = FLASH_TIME
		flash.visible = true
		flash.rotation = -PI / 2.0 if up else 0.0
		flash.position = MUZZLE_UP + Vector2(0, -5) if up else MUZZLE + Vector2(5, 0)
	var muzzle := MUZZLE_UP if up else MUZZLE
	muzzle_light.position = Vector2(muzzle.x * facing, muzzle.y)
	muzzle_light.energy = 1.8
	Projectile.fire(get_parent(), position + muzzle_light.position,
		Vector2(0, -BULLET_SPEED) if up else Vector2(BULLET_SPEED * facing, 0), {
			"friendly": true, "color": Color(1.0, 0.9, 0.45), "_life": 1.0,
			"size": Vector2(2, 8) if up else Vector2(8, 2)})
	var fx := Fx.find(self)
	if fx:
		fx.casing(position + Vector2(5 * facing, -27), facing)
