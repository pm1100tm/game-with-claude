class_name Game
extends Node
## 진행 상태, 목숨, 점수, 체크포인트

enum State { TITLE, PLAYING, PAUSED, GAME_OVER, CLEAR }

const START_LIVES := 3
const HELP := "← → 이동   ↑ 위로 조준   Z 점프   X 사격   C 수류탄"

var state := State.TITLE
var lives := START_LIVES
var score := 0
var checkpoint := Stage.START_X  ## 재도전할 때 시작하는 곳
var stage: Stage
var player: Player
var _checkpoint_score := 0
var _hud := Hud.new()
var _sound := Sound.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	GameInput.ensure_actions()
	add_child(_hud)
	add_child(_sound)
	_build_stage(checkpoint)
	_set_state(State.TITLE)


func start_game(from_x := Stage.START_X) -> void:
	lives = START_LIVES
	score = _checkpoint_score if from_x > Stage.START_X else 0
	checkpoint = from_x
	_build_stage(from_x)
	_sound.play_music("")
	_sound.play_effect("start")
	_set_state(State.PLAYING)


## 보스에게 준 피해는 재도전해도 남는다. 보스전에서 막혀 포기하지 않게 하기 위해서다.
func retry() -> void:
	var boss_hp := stage.boss.hp
	start_game(checkpoint)
	stage.boss.hp = boss_hp


func toggle_pause() -> void:
	if state == State.PLAYING:
		_set_state(State.PAUSED)
	elif state == State.PAUSED:
		_set_state(State.PLAYING)


func _build_stage(from_x: float) -> void:
	if stage:
		remove_child(stage)
		stage.queue_free()
	stage = Stage.new()
	stage.process_mode = Node.PROCESS_MODE_PAUSABLE
	add_child(stage)
	stage.setup(from_x)
	player = stage.player
	player.died.connect(func() -> void: lives -= 1)
	player.down_finished.connect(_on_down_finished)
	stage.enemy_defeated.connect(func(enemy: Enemy) -> void: score += enemy.score)
	stage.boss.wrecked.connect(func() -> void: _set_state(State.CLEAR))


func _on_down_finished() -> void:
	# 보스와 함께 쓰러졌다면 클리어를 우선한다.
	if lives > 0 or stage.boss.hp <= 0:
		player.revive()
		if stage.boss.hp <= 0:
			player.invincible_left = 99.0
	else:
		_set_state(State.GAME_OVER)


func _set_state(next: State) -> void:
	state = next
	get_tree().paused = state != State.PLAYING
	_sound.pause_music(state == State.PAUSED)
	match state:
		State.TITLE:
			_hud.show_message("RUN & GUN", HELP + "\n\nEnter 시작")
		State.PLAYING:
			_hud.show_message("")
		State.PAUSED:
			_hud.show_message("일시정지", HELP + "\n\nEsc 계속하기")
		State.GAME_OVER:
			_sound.play_music("")
			_sound.play_effect("game_over")
			_hud.show_message("GAME OVER", "Enter " + (
				"체크포인트에서 재도전" if checkpoint > Stage.START_X else "처음부터 재도전"))
		State.CLEAR:
			_sound.play_effect("clear")
			_hud.show_message("MISSION CLEAR", "점수 %d\n\nEnter 다시 하기" % score)


func _process(_delta: float) -> void:
	if Input.is_action_just_pressed("pause"):
		toggle_pause()
	if Input.is_action_just_pressed("start"):
		match state:
			State.TITLE, State.CLEAR:
				start_game()
			State.GAME_OVER:
				retry()
	if state == State.PLAYING:
		for x: float in Stage.CHECKPOINTS:
			if x > checkpoint and player.position.x >= x:
				checkpoint = x
				_checkpoint_score = score
				_hud.show_notice("CHECKPOINT")
	if state == State.PLAYING:
		_sound.play_music(_music())
	var boss_ratio := 0.0
	if stage.arena_locked:
		boss_ratio = maxf(float(stage.boss.hp) / Boss.MAX_HP, 0.0)
	_hud.update_status(lives, player.grenades, score, boss_ratio)


## 보스를 쓰러뜨린 뒤에는 폭발 소리만 남긴다.
func _music() -> String:
	if stage.boss.hp <= 0:
		return ""
	return "music_boss" if stage.arena_locked else "music_stage"


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and state == State.PLAYING:
		GameInput.release_all()
		_set_state(State.PAUSED)


func _exit_tree() -> void:
	get_tree().paused = false
