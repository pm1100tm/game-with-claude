class_name Projectile
extends Node2D
## 총알, 수류탄, 포탄, 폭탄. friendly면 적을, 아니면 플레이어를 맞힌다.

var velocity := Vector2.ZERO
var friendly := false
var damage := 1
var gravity := 0.0
var blast := 0.0  ## 0보다 크면 닿을 때 이 반경으로 폭발
var size := Vector2(6, 4)
var color := Color("ff7a5c")
var art := ""  ## assets/shells의 그림 이름. 없으면 size 크기의 색 막대로 그린다.
var trail := false  ## 꽁무니에 불꽃과 연기를 남긴다.
var spin := false
var _sprite: Sprite2D
var _age := 0.0
var _smoke_at := Vector2.INF
var _life := 4.0


static func fire(parent: Node, from: Vector2, velocity: Vector2, options := {}) -> Projectile:
	var projectile := Projectile.new()
	projectile.position = from
	projectile.velocity = velocity
	for key in options:
		projectile.set(key, options[key])
	parent.add_child(projectile)
	return projectile


static func explode_at(parent: Node, at: Vector2, radius: float, damage: int, friendly: bool) -> void:
	var fx := Fx.find(parent)
	if fx:
		fx.explode(at, radius)
		fx.shake(radius / 10.0)
	if friendly:
		for enemy: Enemy in parent.get_tree().get_nodes_in_group("enemies"):
			if _distance(at, enemy.hit_rect()) <= radius:
				enemy.take_damage(damage)
	else:
		var player := parent.get_tree().get_first_node_in_group("player") as Player
		if player and _distance(at, player.hit_rect()) <= radius:
			player.take_hit()


static func _distance(point: Vector2, rect: Rect2) -> float:
	return point.distance_to(point.clamp(rect.position, rect.end))


func _init() -> void:
	add_to_group("projectiles")
	material = Glow.unshaded()


func _ready() -> void:
	if art.is_empty():
		return
	_sprite = Sprite2D.new()
	_sprite.texture = load("res://assets/shells/%s.png" % art)
	_sprite.use_parent_material = true
	add_child(_sprite)


func _physics_process(delta: float) -> void:
	velocity.y += gravity * delta
	position += velocity * delta
	_life -= delta
	var rect := Rect2(position - size / 2.0, size)
	if friendly:
		for enemy: Enemy in get_tree().get_nodes_in_group("enemies"):
			if enemy.hit_rect().intersects(rect):
				_hit(enemy)
				return
	else:
		var player := get_tree().get_first_node_in_group("player") as Player
		if player and player.alive and player.invincible_left <= 0.0 \
				and player.hit_rect().intersects(rect):
			_hit(player)
			return
	if position.y >= Stage.GROUND_Y:
		position.y = Stage.GROUND_Y
		_hit(null)
	elif _life <= 0.0:
		queue_free()


func _hit(target: Node) -> void:
	var fx := Fx.find(self)
	if fx and blast <= 0.0 and not target is Player:
		fx.spark(position, -velocity)
	set_physics_process(false)
	queue_free()
	if blast > 0.0:
		explode_at(get_parent(), position, blast, damage, friendly)
	elif target is Enemy:
		target.take_damage(damage)
	elif target is Player:
		target.take_hit()


func _process(delta: float) -> void:
	if _sprite == null:
		return
	_age += delta
	if spin:  # 픽셀이 뭉개지지 않게 90도씩 돌린다.
		_sprite.rotation = floorf(_age / 0.07) * PI / 2.0
	if trail:
		queue_redraw()
		_leave_smoke()


## 속도와 관계없이 3픽셀마다 연기를 남겨 자취가 끊기지 않게 한다.
func _leave_smoke() -> void:
	var fx := Fx.find(self)
	var tail := position + _tail() - velocity.normalized() * 9.0  # 불꽃을 가리지 않는 거리
	if _smoke_at == Vector2.INF:
		_smoke_at = tail
	while fx and _smoke_at.distance_to(tail) >= 3.0:
		_smoke_at = _smoke_at.move_toward(tail, 3.0)
		fx.puff(_smoke_at, Color(0.27, 0.22, 0.25, 0.28), randf_range(2.0, 3.5))


## 날아가는 방향의 반대쪽 끝
func _tail() -> Vector2:
	return -velocity.normalized() * (_sprite.texture.get_size() / 2.0)


func _draw() -> void:
	if _sprite == null:
		draw_rect(Rect2(-size / 2.0, size), color)
	elif trail:
		var back := -velocity.normalized()
		var flicker := 1.0 if fmod(_age, 0.08) < 0.04 else 0.0
		draw_circle(_tail() + back * 2.0, 4.0 + flicker, Color("e8602c"))
		draw_circle(_tail() + back * (5.0 + flicker), 2.0, Color("e8602c"))
		draw_circle(_tail() + back, 2.5, Color("ffe08a"))
