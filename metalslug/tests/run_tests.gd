extends SceneTree
## godot --headless --fixed-fps 60 --path . -s tests/run_tests.gd

var fails := 0
var game: Game


func _initialize() -> void:
	_run()


func check(title: String, ok: bool, detail = "") -> void:
	print("%s %s %s" % ["PASS" if ok else "FAIL", title, "" if ok else str(detail)])
	if not ok:
		fails += 1


func wait(seconds: float) -> void:
	for i in ceili(seconds * 60.0):
		await physics_frame


func press(action: String, on := true) -> void:
	if on:
		Input.action_press(action)
	else:
		Input.action_release(action)


func fresh(keep_enemies := false) -> void:
	GameInput.ensure_actions()
	for action in GameInput.KEYS:
		Input.action_release(action)
	if game:
		game.queue_free()
		await process_frame
	paused = false
	Engine.time_scale = 1.0
	game = load("res://scenes/game.tscn").instantiate()
	root.add_child(game)
	await physics_frame
	game.start_game()
	if not keep_enemies:
		for enemy in get_nodes_in_group("enemies"):
			if not enemy is Boss:
				enemy.free()
	await wait(0.2)


func put_enemy(enemy: Enemy, at: Vector2) -> Enemy:
	game.stage.add_enemy(enemy, at)
	enemy.set_physics_process(false)
	await physics_frame
	return enemy


func _run() -> void:
	await _combat()
	await _lives()
	await _grenades()
	await _enemies()
	await _boss()
	await _art()
	await _scenery()
	await _sound()
	await _shells()
	await _pause()
	await _playthrough()
	game.queue_free()
	await wait(0.2)
	print("fails=%d" % fails)
	quit(mini(fails, 1))


func _combat() -> void:
	await fresh()
	var soldier := await put_enemy(Soldier.new(), Vector2(160, Stage.GROUND_Y))
	for i in 2:
		Projectile.fire(game.stage, Vector2(120, 200), Vector2(420, 0), {"friendly": true})
		await wait(0.3)
	check("soldier survives 2 bullets", is_instance_valid(soldier) and soldier.hp == 1)
	Projectile.fire(game.stage, Vector2(120, 200), Vector2(420, 0), {"friendly": true})
	await wait(0.3)
	check("third bullet kills, score 100", not is_instance_valid(soldier) and game.score == 100, game.score)
	var near := await put_enemy(Boss.new(), Vector2(400, Stage.GROUND_Y))
	var hp: int = near.hp
	Projectile.explode_at(game.stage, Vector2(near.hit_rect().position.x - 38, 200), 40.0, 10, true)
	check("blast inside 40px deals 10", near.hp == hp - 10, near.hp)
	Projectile.explode_at(game.stage, Vector2(near.hit_rect().position.x - 43, 200), 40.0, 10, true)
	check("blast outside 40px deals 0", near.hp == hp - 10, near.hp)
	Projectile.explode_at(game.stage, game.player.position, 40.0, 10, true)
	check("own blast does not hurt player", game.player.alive)


func _lives() -> void:
	await fresh()
	game.player.position.x = 300
	game.player.take_hit()
	game.player.take_hit()
	check("double hit costs one life", game.lives == 2, game.lives)
	await wait(1.3)
	check("still down before 1.5s", not game.player.alive)
	await wait(0.4)
	check("revives in place", game.player.alive and absf(game.player.position.x - 300) < 1)
	game.player.take_hit()
	check("invincible after revive", game.lives == 2)
	await wait(2.1)
	game.player.take_hit()
	check("vulnerable after 2s", game.lives == 1, game.lives)
	await wait(4.0)
	game.player.take_hit()
	await wait(1.7)
	check("game over at 0 lives", game.state == Game.State.GAME_OVER and game.lives == 0)
	game.retry()
	await wait(0.1)
	check("retry from start", game.lives == 3 and game.player.grenades == 10 and absf(game.player.position.x - 60) < 2)
	check("retry respawns enemies", get_nodes_in_group("enemies").size() == 22, get_nodes_in_group("enemies").size())
	game.player.invincible_left = 99
	game.player.position.x = 1565
	await wait(0.1)
	check("mid checkpoint reached", game.checkpoint == 1560.0, game.checkpoint)
	game.retry()
	await wait(0.1)
	check("mid checkpoint skips passed enemies", get_nodes_in_group("enemies").size() == 11
		and absf(game.player.position.x - 1560) < 2, get_nodes_in_group("enemies").size())
	game.player.invincible_left = 99
	game.player.position.x = 2405
	await wait(0.1)
	check("checkpoint reached", game.checkpoint == 2400.0)
	game.start_game(Stage.CHECKPOINTS[-1])
	await wait(0.1)
	check("retry from checkpoint", absf(game.player.position.x - 2400) < 2 and get_nodes_in_group("enemies").size() == 1)


func _grenades() -> void:
	await fresh()
	press("grenade"); await wait(0.05); press("grenade", false)
	check("grenade is spent", game.player.grenades == 9, game.player.grenades)
	press("grenade"); await wait(0.05); press("grenade", false)
	check("grenade has 0.5s interval", game.player.grenades == 9, game.player.grenades)
	await wait(1.5)
	check("grenade exploded", get_nodes_in_group("projectiles").is_empty())
	game.player.grenades = 0
	press("grenade"); await wait(0.05); press("grenade", false)
	check("no grenade at 0", game.player.grenades == 0 and get_nodes_in_group("projectiles").is_empty())
	game.player.position.x = Stage.CRATES[0]
	await wait(0.1)
	check("crate gives 5", game.player.grenades == 5, game.player.grenades)


func _enemies() -> void:
	await fresh()
	var drone := await put_enemy(Drone.new(), Vector2(game.player.position.x, Stage.GROUND_Y - 150))
	press("aim_up"); press("shoot"); await wait(0.8)
	press("aim_up", false); press("shoot", false)
	check("shooting up kills drone, score 150", not is_instance_valid(drone) and game.score == 150, game.score)
	var soldier := Soldier.new()
	game.stage.add_enemy(soldier, Vector2(300, Stage.GROUND_Y))
	await wait(4.0)
	check("soldier stops near 200px", absf(soldier.position.x - game.player.position.x - 200) < 5, soldier.position.x)
	check("soldier bullet hits player", game.lives == 2, game.lives)
	await fresh()
	drone = Drone.new()
	game.stage.add_enemy(drone, Vector2(120, Stage.GROUND_Y - 150))
	await wait(5.0)
	check("drone bomb hits idle player", game.lives < 3, game.lives)


func _boss() -> void:
	await fresh(true)
	game.start_game(Stage.CHECKPOINTS[-1])
	await wait(0.1)
	var boss: Boss = get_nodes_in_group("enemies")[0]
	game.player.invincible_left = 999
	game.player.position.x = 2800
	await wait(0.2)
	check("arena locks", game.player.min_x >= Stage.ARENA_X and boss.active)
	var seen := {}
	for i in 60 * 16:
		await physics_frame
		seen[boss.attack] = true
	check("boss uses all 3 attacks", seen.has("cannon") and seen.has("mortar") and seen.has("charge"), seen.keys())
	check("calm interval 2.0", boss.interval() == 2.0)
	game.player.position = Vector2(3190, 40)
	await wait(0.1)
	check("player cannot pass boss", game.player.position.x < boss.position.x, game.player.position)
	boss.take_damage(Boss.MAX_HP / 2)
	check("angry interval 1.3", boss.interval() == 1.3)
	Projectile.fire(game.stage, game.player.position + Vector2(-60, -20), Vector2(60, 0))
	game.player.invincible_left = 0
	var score := game.score
	boss.take_damage(Boss.MAX_HP / 2)
	await wait(1.0)
	check("no death after boss is defeated", game.player.alive)
	await wait(3.0)
	check("clear, score 5000", game.state == Game.State.CLEAR and game.score == score + 5000, game.score)
	game.start_game(Stage.CHECKPOINTS[-1])
	game.stage.boss.take_damage(50)
	game.retry()
	check("boss damage stays after retry", game.stage.boss.hp == Boss.MAX_HP - 50)
	game.start_game()
	check("new game restores the boss", game.stage.boss.hp == Boss.MAX_HP)


func _art() -> void:
	await fresh()
	var player := game.player
	press("aim_up"); await wait(0.3)
	check("aim_up pose holds", player.sprite.animation == "aim_up" and player.sprite.frame == 5)
	press("move_right"); await wait(0.1)
	check("run_up while moving", player.sprite.animation == "run_up")
	press("jump"); await wait(0.1); press("jump", false)
	check("jump_up in air", player.sprite.animation == "jump_up")
	press("aim_up", false); await wait(0.1)
	check("jump in air", player.sprite.animation == "jump")
	press("move_right", false); await wait(1.0)
	press("grenade"); await wait(0.05); press("grenade", false)
	check("throw pose", player.sprite.animation == "throw")
	player.take_hit(); await wait(1.0)
	check("death pose stays down", player.sprite.animation == "death" and player.sprite.frame == 7)
	await wait(0.7)
	check("idle after revive", player.sprite.animation == "idle")
	var soldier := Soldier.new()
	game.stage.add_enemy(soldier, Vector2(330, Stage.GROUND_Y))
	await wait(0.2)
	check("soldier walks", soldier.visual.animation == "walk")
	soldier.take_damage(3); await wait(2.5)
	var sprites := game.stage.find_children("*", "AnimatedSprite2D", true, false)
	check("corpse is cleaned up", sprites.size() == 1, sprites.size())


func _scenery() -> void:
	await fresh()
	var player := game.player
	var art := SpriteLoader.load_character("res://assets/characters/hero", true)
	var unlit := 0
	for anim: String in art.frames.get_animation_names():
		for i in art.frames.get_frame_count(anim):
			if not art.frames.get_frame_texture(anim, i) is CanvasTexture:
				unlit += 1
	check("every hero frame has a normal map", unlit == 0, unlit)
	var left: float = Stage.PLATFORMS[0]
	for x: float in [left + 4, left + 76]:
		player.position = Vector2(x, 120); await wait(1.0)
		check("platform holds at x+%d" % (x - left), player.position.y < Stage.GROUND_Y - 40, player.position.y)
	var fx := Fx.find(player)
	var before := fx.get_child_count()
	Projectile.explode_at(game.stage, Vector2(300, Stage.GROUND_Y), 40.0, 1, true)
	await physics_frame
	var lights := fx.find_children("*", "PointLight2D", true, false)
	check("explosion shows art and light", fx.get_child_count() == before + 2 and lights.size() == 1)
	await wait(2.0)
	check("explosion cleans up", fx.get_child_count() == before and fx._bits.is_empty(),
		[fx.get_child_count(), fx._bits.size()])
	Projectile.fire(game.stage, Vector2(300, 200), Vector2(0, 420), {"friendly": true})
	await wait(0.1)
	check("bullet sparks on the ground", not fx._bits.is_empty())


func _sound() -> void:
	await fresh()
	var sound: Sound = get_first_node_in_group("sound")
	check("stage music plays", sound.track == "music_stage" and sound._music.playing, sound.track)
	var stream: AudioStreamWAV = sound._music.stream
	check("music loops", stream.loop_mode == AudioStreamWAV.LOOP_FORWARD
		and absf(stream.loop_end / float(stream.mix_rate) - stream.get_length()) < 0.001)
	game.toggle_pause()
	check("music pauses", sound._music.stream_paused)
	game.toggle_pause()
	check("music resumes", not sound._music.stream_paused)
	game.player.invincible_left = 99.0
	game.player.position.x = 2800
	await wait(0.2)
	check("boss music plays", sound.track == "music_boss", sound.track)
	var boss := game.stage.boss
	check("player stops at the cannon tip", boss.front_x() <= boss.position.x + boss.muzzle().x + 6.0)
	boss.take_damage(Boss.MAX_HP)
	await wait(0.2)
	check("music stops after the boss", sound.track == "")
	await wait(4.0)
	check("wreck stays", boss.visible and game.state == Game.State.CLEAR)
	game.start_game(); await wait(0.1)
	check("music restarts", sound.track == "music_stage")


func _shells() -> void:
	await fresh()
	game.player.invincible_left = 99.0
	for title in ["cannon_shell", "mortar_shell", "drone_bomb", "grenade"]:
		var shell := Projectile.fire(game.stage, Vector2(300, 60), Vector2(0, 10), {"art": title, "trail": true})
		await wait(0.1)
		check("%s has art" % title, shell._sprite != null and shell._sprite.texture != null)
		shell.queue_free()


func _pause() -> void:
	await fresh()
	press("move_right"); await wait(0.2)
	game.notification(Node.NOTIFICATION_APPLICATION_FOCUS_OUT)
	var x := game.player.position.x
	await wait(0.3)
	check("focus loss pauses", paused and game.player.position.x == x)
	check("focus loss releases keys", not Input.is_action_pressed("move_right"))
	game.toggle_pause(); await wait(0.1)
	check("resume", not paused)


func _playthrough() -> void:
	await fresh(true)
	var seconds := 0.0
	while game.state == Game.State.PLAYING and seconds < 240.0:
		var player := game.player
		player.invincible_left = 9.0
		var overhead := false
		var ahead := false
		for enemy: Enemy in get_nodes_in_group("enemies"):
			var gap := enemy.position - player.position
			if enemy is Drone and absf(gap.x) < 14:
				overhead = true
			if not enemy is Drone and gap.x > 0 and gap.x < 190:
				ahead = true
		press("aim_up", overhead)
		press("move_right", not overhead and not ahead)
		press("shoot")
		await wait(0.05)
		seconds += 0.05
	check("bot clears the stage", game.state == Game.State.CLEAR, "state %s x %s" % [game.state, game.player.position.x])
	print("bot time %.0fs, score %d" % [seconds, game.score])
