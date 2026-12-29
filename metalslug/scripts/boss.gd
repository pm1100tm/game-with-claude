class_name Boss
extends Enemy
## 중전차. 공격마다 예고(warn) 뒤 실행하고, 주포, 박격포, 돌진을 차례로 쓴다.

signal wrecked

const MAX_HP := 460
const ATTACKS := ["cannon", "mortar", "charge"]
const WARN := {"cannon": 0.8, "mortar": 1.0, "charge": 0.8}
const SHELL_SPEED := 170.0
const MORTAR_BLAST := 26.0
const CHARGE_SPEED := 200.0
const RETURN_SPEED := 90.0
const DIR := "res://assets/characters/boss/"
const HULL_FOOT := Vector2(72, 95)  ## hull.png에서 발밑 중심
const CANNON_AT := Vector2(-57, -44)  ## 포신이 끼워지는 곳
const CANNON_LENGTH := 56.0
const CANNON_AIM := -0.26  ## 주포를 쏠 때 포신을 숙이는 각도
const MORTAR_AT := Vector2(12, -90)
const EXHAUST_AT := Vector2(58, -78)

var active := false
var attack := ""
var _home := 0.0
var _next := 0
var _wait := 1.5
var _warn := 0.0
var _charging := false
var _returning := false
var _marks: Array[float] = []
var _dying := 0.0
var _boom := 0.0
var _hull := Sprite2D.new()
var _cannon := Sprite2D.new()
var _recoil := 0.0
var _smoke := 0.0


func _init() -> void:
	super()
	hp = MAX_HP
	score = 5000
	body = Vector2(120, 78)
	flash_tint = Color(1.7, 1.6, 1.5)  # 몸집이 커서 약하게 번쩍인다.


func _ready() -> void:
	_home = position.x
	_hull.texture = SpriteLoader.with_normal(load(DIR + "hull.png"), DIR + "hull.png", true)
	_hull.centered = false
	_hull.offset = -HULL_FOOT
	_hull.show_behind_parent = true  # 예고 표시(_draw)가 그림 위에 보이게 한다.
	_cannon.texture = SpriteLoader.with_normal(load(DIR + "cannon.png"), DIR + "cannon.png", true)
	_cannon.centered = false
	_cannon.offset = Vector2(-57, -17)
	_cannon.position = CANNON_AT
	_hull.add_child(_cannon)
	visual = _hull
	add_child(_hull)


func interval() -> float:
	return 1.3 if hp <= MAX_HP / 2 else 2.0


## 플레이어가 다가갈 수 있는 오른쪽 한계 (포신 끝)
func front_x() -> float:
	return position.x + CANNON_AT.x - CANNON_LENGTH + 4.0


func muzzle() -> Vector2:
	return CANNON_AT + Vector2.LEFT.rotated(_cannon.rotation) * CANNON_LENGTH


func take_damage(amount: int) -> void:
	super(amount)
	if hp > 0:
		Sound.play(self, "hit")


func _die() -> void:
	remove_from_group("enemies")
	attack = ""
	_marks.clear()
	_dying = 2.4
	for projectile in get_tree().get_nodes_in_group("projectiles"):
		projectile.queue_free()
	player.invincible_left = 99.0
	defeated.emit(self)
	var fx := Fx.find(self)
	if fx:
		fx.hitstop(0.15)


func _physics_process(delta: float) -> void:
	_animate(delta)
	if _dying > 0.0:
		_explode_in_chain(delta)
		return
	if not active or hp <= 0:
		return
	if _charging:
		_charge(delta)
	elif _warn > 0.0:
		_warn -= delta
		if _warn <= 0.0:
			_execute()
	else:
		_wait -= delta
		if _wait <= 0.0 and player.alive:
			_start_attack()


func _start_attack() -> void:
	attack = ATTACKS[_next]
	_next = (_next + 1) % ATTACKS.size()
	_warn = WARN[attack]
	Sound.play(self, "engine" if attack == "charge" else "warn")
	if attack == "mortar":
		_marks.clear()
		for offset in [-70.0, 0.0, 70.0]:
			_marks.append(clampf(player.position.x + offset, Stage.ARENA_X + 20.0, front_x()))


func _execute() -> void:
	match attack:
		"cannon":
			var tip := position + muzzle()
			Projectile.fire(get_parent(), tip + Vector2(-6, 0),
				Vector2(-SHELL_SPEED, 0), {"size": Vector2(14, 10), "art": "cannon_shell", "trail": true})
			_recoil = 12.0
			_burst(tip)
			_finish()
		"mortar":
			_burst(position + MORTAR_AT)
			Sound.play(self, "bomb_fall")
			for x in _marks:
				Projectile.fire(get_parent(), Vector2(x, -10), Vector2(0, 400),
					{"blast": MORTAR_BLAST, "size": Vector2(6, 12), "art": "mortar_shell", "trail": true})
			_finish()
		"charge":
			_charging = true
			_returning = false


func _charge(delta: float) -> void:
	if _returning:
		position.x = move_toward(position.x, _home, RETURN_SPEED * delta)
		if position.x == _home:
			_charging = false
			_finish()
		return
	# 차체 앞쪽이 구간 중앙에 닿을 때까지 전진
	var target := Stage.ARENA_X + 240.0 + body.x / 2.0
	position.x = move_toward(position.x, target, CHARGE_SPEED * delta)
	if player.position.x >= front_x() - 4.0:
		player.take_hit()
	_returning = position.x == target


func _finish() -> void:
	attack = ""
	_wait = interval()


func _burst(at: Vector2) -> void:
	Sound.play(self, "cannon")
	var fx := Fx.find(self)
	if fx:
		fx.impact(at)
		fx.shake(2.5)


## 포신 조준과 반동, 엔진 떨림, 연기
func _animate(delta: float) -> void:
	_recoil = move_toward(_recoil, 0.0, delta * 40.0)
	var aim := CANNON_AIM if attack == "cannon" else (0.0 if _recoil == 0.0 else _cannon.rotation)
	if _dying > 0.0:
		aim = CANNON_AIM * 1.6
	_cannon.rotation = move_toward(_cannon.rotation, aim, delta * 0.6)
	_cannon.position = CANNON_AT + Vector2.RIGHT.rotated(_cannon.rotation) * roundf(_recoil)
	var rumbling := attack == "charge" or _dying > 0.0
	_hull.position.y = -1.0 if rumbling and fmod(_smoke, 0.1) > 0.05 else 0.0
	_smoke -= delta
	if _smoke > 0.0:
		return
	_smoke = 0.1
	var fx := Fx.find(self)
	if fx == null or not (active or _dying > 0.0):
		return
	if rumbling:
		fx.puff(position + EXHAUST_AT, Color(0.2, 0.18, 0.2, 0.7), 5.0)
	if _charging:
		fx.puff(position + Vector2(randf_range(-60, 60), -4), Color(0.6, 0.48, 0.42, 0.6), 4.0)
	if hp <= MAX_HP / 2:
		fx.puff(position + Vector2(24, -74), Color(0.13, 0.12, 0.14, 0.7), 6.0)


func _explode_in_chain(delta: float) -> void:
	_dying -= delta
	_boom -= delta
	if _boom <= 0.0:
		_boom = 0.18
		var rect := hit_rect()
		var fx := Fx.find(self)
		if fx:
			fx.explode(rect.position + rect.size * Vector2(randf(), randf()), randf_range(16, 34))
			fx.shake(4.0)
	if _dying <= 0.0:
		# 새까맣게 탄 잔해를 남긴다.
		visual = null
		_hull.modulate = Color(0.3, 0.27, 0.27)
		_hull.position.y = 0.0
		wrecked.emit()


func _draw() -> void:
	var blink := _warn > 0.0 and fmod(_warn, 0.16) > 0.08
	if attack == "cannon" and blink:
		draw_circle(muzzle(), 7, Color(1.0, 0.6, 0.3, 0.6))
		draw_circle(muzzle(), 4, Color("ffe080"))
	if attack == "mortar":
		for x in _marks:
			var at := x - position.x
			draw_rect(Rect2(at - MORTAR_BLAST, -3, MORTAR_BLAST * 2.0, 3),
				Color("ff4030") if blink else Color("903028"))
