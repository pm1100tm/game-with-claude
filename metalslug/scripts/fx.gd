class_name Fx
extends Node2D
## 폭발, 파편, 불꽃, 탄피, 화면 흔들림, 순간 정지

const DIR := "res://assets/effects/"
## 이름: [프레임 수, 초당 프레임, 그림에서 폭발 중심의 위치]
const CLIPS := {
	"explosion": [10, 20.0, Vector2(48, 48)],
	"ground-blast": [14, 16.0, Vector2(112, 172)],
	"impact": [5, 24.0, Vector2(32, 32)],
}
const BIG_RADIUS := 32.0  ## 이 이상이고 바닥 근처면 흙기둥이 솟는 큰 폭발을 쓴다.

static var _frames: SpriteFrames

var camera: Camera2D
var _bits: Array[Dictionary] = []  ## 파편, 불꽃, 탄피
var _puffs: Array[Dictionary] = []  ## 피어오르는 연기
var _shake := 0.0
var _stop_left := 0.0


## 화면 효과가 없는 장면(캐릭터 테스트)에서는 null.
static func find(node: Node) -> Fx:
	return node.get_tree().get_first_node_in_group("fx") as Fx


func _init() -> void:
	add_to_group("fx")
	z_index = 10


func _ready() -> void:
	if _frames == null:
		_frames = SpriteFrames.new()
		for clip in CLIPS:
			_frames.add_animation(clip)
			_frames.set_animation_loop(clip, false)
			_frames.set_animation_speed(clip, CLIPS[clip][1])
			for i in CLIPS[clip][0]:
				_frames.add_frame(clip, load(DIR + "%s/frame_%03d.png" % [clip, i]))


func explode(at: Vector2, radius: float) -> void:
	if radius >= BIG_RADIUS and at.y > Stage.GROUND_Y - 24.0:
		_play("ground-blast", Vector2(at.x, Stage.GROUND_Y))
		Sound.play(self, "explosion_big")
	else:
		_play("explosion", at)
		Sound.play(self, "explosion")
	_flash_light(at, radius / 14.0)
	for i in int(radius / 3.0):
		_add_bit(at, Vector2(randf_range(-130, 130), randf_range(-190, -40)),
			[Color("3a2a2c"), Color("6b4a3a"), Color("8d8078")].pick_random(), 2.0, randf_range(0.5, 1.0))


## 총알이 부딪힌 자리의 불꽃. direction은 총알이 날아온 방향의 반대.
func spark(at: Vector2, direction: Vector2) -> void:
	for i in 5:
		var angle := direction.angle() + randf_range(-0.9, 0.9)
		_add_bit(at, Vector2.from_angle(angle) * randf_range(50, 130),
			[Color("fff3b0"), Color("ffb84a")].pick_random(), 1.0, randf_range(0.08, 0.2))


func impact(at: Vector2) -> void:
	_play("impact", at)
	_flash_light(at, 1.4)


func puff(at: Vector2, color: Color, radius: float) -> void:
	_puffs.append({"at": at, "color": color, "radius": radius, "life": 0.9})


func casing(at: Vector2, facing: int) -> void:
	_add_bit(at, Vector2(-facing * randf_range(30, 70), randf_range(-120, -80)),
		Color("d9a441"), 2.0, 0.9)


func shake(amount: float) -> void:
	_shake = maxf(_shake, amount)


func hitstop(seconds: float) -> void:
	_stop_left = maxf(_stop_left, seconds)
	Engine.time_scale = 0.05


func _play(clip: String, at: Vector2) -> void:
	var sprite := AnimatedSprite2D.new()
	sprite.sprite_frames = _frames
	sprite.centered = false
	sprite.offset = -CLIPS[clip][2]
	sprite.position = at
	sprite.material = Glow.unshaded()
	sprite.animation_finished.connect(func() -> void:
		var tween := sprite.create_tween()
		tween.tween_property(sprite, "modulate:a", 0.0, 0.15)
		tween.tween_callback(sprite.queue_free))
	add_child(sprite)
	sprite.play(clip)


func _flash_light(at: Vector2, size: float) -> void:
	var light := Glow.make(Color(1.0, 0.66, 0.32))
	light.position = at
	light.texture_scale = size
	light.energy = 2.0
	add_child(light)
	var tween := light.create_tween()
	tween.tween_property(light, "energy", 0.0, 0.35)
	tween.tween_callback(light.queue_free)


func _add_bit(at: Vector2, velocity: Vector2, color: Color, size: float, life: float) -> void:
	_bits.append({"at": at, "velocity": velocity, "color": color, "size": size, "life": life})


func _exit_tree() -> void:
	Engine.time_scale = 1.0


func _process(delta: float) -> void:
	if _stop_left > 0.0:
		_stop_left -= delta / Engine.time_scale
		if _stop_left <= 0.0:
			Engine.time_scale = 1.0
	_shake = move_toward(_shake, 0.0, delta * 16.0)
	if camera:
		camera.offset = Vector2(randf_range(-_shake, _shake), randf_range(-_shake, _shake)).round()
	for bit in _bits:
		bit.life -= delta
		bit.velocity.y += 420.0 * delta
		bit.at += bit.velocity * delta
		if bit.at.y > Stage.GROUND_Y:
			bit.at.y = Stage.GROUND_Y
			bit.velocity *= Vector2(0.5, -0.35)
	_bits = _bits.filter(func(bit: Dictionary) -> bool: return bit.life > 0.0)
	for smoke in _puffs:
		smoke.life -= delta
		smoke.at += Vector2(8, -34) * delta
	_puffs = _puffs.filter(func(smoke: Dictionary) -> bool: return smoke.life > 0.0)
	queue_redraw()


func _draw() -> void:
	for smoke in _puffs:
		var color: Color = smoke.color
		color.a *= minf(smoke.life * 2.0, 1.0)
		draw_circle(smoke.at.round(), roundf(smoke.radius * (1.6 - smoke.life * 0.7)), color)
	for bit in _bits:
		draw_rect(Rect2(bit.at.round(), Vector2(bit.size, bit.size)), bit.color)
