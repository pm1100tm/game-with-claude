extends SceneTree
## 실수도 하는 자동 플레이어로 난이도를 비교한다. 사람을 대신하지는 못하고, 조정 전후 비교에 쓴다.
## godot --headless --fixed-fps 60 --path . -s tests/balance_bot.gd

const RUNS := 12
const LIMIT := 600.0

var game: Game
var skill := 0.0
var result_time := 0.0
var _dodge := {}  ## 위협마다 피할지 한 번만 정한다.


func _initialize() -> void:
	for level: float in [0.5, 0.7, 0.9]:
		skill = level
		var times := []
		var boss_times := []
		var deaths := 0
		var overs := 0
		var cleared := 0
		for i in RUNS:
			seed(i + 1)
			var result := await _play()
			times.append(result.time)
			boss_times.append(result.boss_time)
			deaths += result.deaths
			overs += result.overs
			cleared += int(result.cleared)
		times.sort()
		boss_times.sort()
		print("회피 %d%%: 클리어 %d/%d, 시간 중앙값 %.0f초 (%.0f~%.0f), 보스전 %.0f초, 평균 쓰러짐 %.1f, 평균 게임오버 %.1f" % [
			level * 100, cleared, RUNS, times[RUNS / 2], times[0], times[-1], boss_times[RUNS / 2],
			deaths / float(RUNS), overs / float(RUNS)])
	game.queue_free()
	await process_frame
	quit()


func _play() -> Dictionary:
	GameInput.ensure_actions()
	if game:
		game.queue_free()
		await process_frame
	paused = false
	Engine.time_scale = 1.0
	_dodge.clear()
	game = load("res://scenes/game.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	game.start_game()
	var result := {"time": 0.0, "boss_time": 0.0, "deaths": 0, "overs": 0, "cleared": false}
	var lives := game.lives
	while result.time < LIMIT:
		await physics_frame
		result.time += 1.0 / 60.0
		result_time = result.time
		if game.stage.arena_locked:
			result.boss_time += 1.0 / 60.0
		if game.lives < lives:
			result.deaths += 1
		lives = game.lives
		if game.state == Game.State.GAME_OVER:
			result.overs += 1
			result.time += 3.0
			game.retry()
			lives = game.lives
		elif game.state == Game.State.CLEAR:
			result.cleared = true
			break
		_control()
	for action in GameInput.KEYS:
		Input.action_release(action)
	return result


func _hold(action: String, on: bool) -> void:
	if on:
		Input.action_press(action)
	else:
		Input.action_release(action)


func _avoids(threat: Variant) -> bool:
	if not _dodge.has(threat):
		_dodge[threat] = randf() < skill
	return _dodge[threat]


func _control() -> void:
	var player := game.player
	var x := player.position.x
	var move := 1
	var up := false
	var jump := false
	var grenade := false
	var nearest := INF
	for enemy: Enemy in get_nodes_in_group("enemies"):
		var gap := enemy.position.x - x
		if enemy is Drone:
			if absf(gap) < 14:
				up = true
			elif absf(gap) < 130 and nearest > 200:
				move = signi(int(gap))
			if enemy._warn > 0.0 and absf(gap) < 34 and _avoids("%d-%d" % [enemy.get_instance_id(), int(enemy._age / 3.0)]):
				move = -1 if gap > 0 else 1
				up = false
		elif not enemy is Boss and absf(gap) < 190:
			nearest = minf(nearest, absf(gap))
			if gap > 0:
				move = 0
			else:  # 지나친 소총병은 돌아서 쏜다.
				move = -1 if player.facing > 0 else 0
	if game.stage.arena_locked:
		var boss := game.stage.boss
		# 수류탄이 있으면 닿는 거리까지 다가가고, 돌진 예고에는 물러난다.
		var spot := Stage.ARENA_X + (225.0 if player.grenades > 0 else 130.0)
		if boss.attack == "charge" and _avoids("charge-%d" % int(result_time * 0.1)):
			spot = Stage.ARENA_X + 100.0
		move = 0 if absf(spot - x) < 6 else signi(int(spot - x))
		if move == 0 and player.facing < 0:
			move = 1
		grenade = x > Stage.ARENA_X + 205 and player.grenades > 0
		var key := "%s-%d" % [boss.attack, int(boss.get_instance_id()) + int(boss._next)]
		if boss.attack.is_empty():
			for attack in _dodge.keys():
				if attack is String and attack.begins_with("mortar"):
					_dodge.erase(attack)
		if boss.attack == "mortar" and not boss._marks.is_empty() and _avoids(key):
			for mark in boss._marks:
				if absf(mark - x) < 36:
					move = -1 if x > Stage.ARENA_X + 60 else 1
	for shot: Projectile in get_nodes_in_group("projectiles"):
		if shot.friendly:
			continue
		var gap := shot.position.x - x
		if shot.blast > 0.0:
			if absf(gap) < 36 and _avoids(shot.get_instance_id()):
				move = -1 if gap > 0 else 1
				up = false
		elif gap * shot.velocity.x < 0:
			var arrival := absf(gap) / absf(shot.velocity.x - player.velocity.x)
			if arrival < 0.38 and arrival > 0.2 and _avoids(shot.get_instance_id()):
				jump = true
	_hold("move_right", move > 0)
	_hold("move_left", move < 0)
	_hold("aim_up", up)
	_hold("jump", jump)
	_hold("grenade", grenade and Engine.get_physics_frames() % 40 == 0)
	_hold("shoot", true)
