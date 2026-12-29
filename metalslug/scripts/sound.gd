class_name Sound
extends Node
## 배경음과 효과음. assets/audio/<이름>.wav를 재생한다. 파일만 바꾸면 소리가 바뀐다.

const DIR := "res://assets/audio/"
const EFFECTS := ["shoot", "enemy_shoot", "cannon", "explosion", "explosion_big", "throw", "jump",
	"hit", "soldier_down", "hurt", "warn", "bomb_fall", "engine", "start", "clear", "game_over"]
const MUSIC_DB := -9.0
const EFFECT_DB := -4.0
const VARIED := ["shoot", "enemy_shoot", "explosion", "explosion_big", "hit"]  ## 매번 음높이를 조금 바꾼다.
const REPEAT_GAP := 40  ## 같은 소리가 겹쳐 커지지 않게 하는 최소 간격(ms)

var track := ""  ## 지금 나오는 배경음. 없으면 빈 문자열
var _music := AudioStreamPlayer.new()
var _players := {}
var _last := {}


## 소리가 없는 장면(캐릭터 테스트)에서는 아무 일도 하지 않는다.
static func play(node: Node, effect: String) -> void:
	var sound := node.get_tree().get_first_node_in_group("sound") as Sound
	if sound:
		sound.play_effect(effect)


func _init() -> void:
	add_to_group("sound")


func _ready() -> void:
	# 폭발이 겹쳐도 소리가 찌그러지지 않게 전체 음량을 제한한다.
	if AudioServer.get_bus_effect_count(0) == 0:
		var limiter := AudioEffectHardLimiter.new()
		limiter.ceiling_db = -1.0
		AudioServer.add_bus_effect(0, limiter)
	_music.volume_db = MUSIC_DB
	add_child(_music)
	for effect: String in EFFECTS:
		var player := AudioStreamPlayer.new()
		player.stream = load(DIR + effect + ".wav")
		player.volume_db = EFFECT_DB
		player.max_polyphony = 4
		add_child(player)
		_players[effect] = player


func play_effect(effect: String) -> void:
	var now := Time.get_ticks_msec()
	if now - _last.get(effect, -REPEAT_GAP) < REPEAT_GAP:
		return
	_last[effect] = now
	var player: AudioStreamPlayer = _players[effect]
	if effect in VARIED:
		player.pitch_scale = randf_range(0.93, 1.07)
	player.play()


func play_music(name: String) -> void:
	if name == track:
		return
	track = name
	_music.stop()
	if name.is_empty():
		return
	var stream: AudioStreamWAV = load(DIR + name + ".wav")
	stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
	stream.loop_begin = 0
	stream.loop_end = roundi(stream.get_length() * stream.mix_rate)
	_music.stream = stream
	_music.play()


func _exit_tree() -> void:
	for player: AudioStreamPlayer in find_children("*", "AudioStreamPlayer", true, false):
		player.stop()


func pause_music(paused: bool) -> void:
	_music.stream_paused = paused
