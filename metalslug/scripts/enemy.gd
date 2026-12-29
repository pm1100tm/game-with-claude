class_name Enemy
extends Node2D
## 적 공통: 체력, 피격 점멸, 처치. position은 발밑(드론은 중심) 기준.

signal defeated(enemy: Enemy)

const WAKE_DISTANCE := 280.0

var hp := 1
var score := 0
var body := Vector2(18, 50)
var player: Player
var visual: Node2D  ## 그림이 있는 적은 여기에 넣으면 피격 점멸을 함께 처리한다.
var flash_tint := Color(4, 4, 4)
var _flash := 0.0


func _init() -> void:
	add_to_group("enemies")


func hit_rect() -> Rect2:
	return Rect2(position - Vector2(body.x / 2.0, body.y), body)


func take_damage(amount: int) -> void:
	if hp <= 0:
		return
	hp -= amount
	_flash = 0.06
	if hp <= 0:
		_die()


func _die() -> void:
	defeated.emit(self)
	var fx := Fx.find(self)
	if fx:
		fx.explode(hit_rect().get_center(), 18.0)
		fx.hitstop(0.04)
	queue_free()


func awake() -> bool:
	return absf(player.position.x - position.x) < WAKE_DISTANCE


func _process(delta: float) -> void:
	_flash = maxf(_flash - delta, 0.0)
	if visual:
		visual.modulate = flash_tint if _flash > 0.0 else Color.WHITE
	queue_redraw()
