class_name GameInput

const KEYS := {
	"move_left": KEY_LEFT, "move_right": KEY_RIGHT, "aim_up": KEY_UP,
	"jump": KEY_Z, "shoot": KEY_X, "grenade": KEY_C,
	"start": KEY_ENTER, "pause": KEY_ESCAPE, "slow_motion": KEY_T,
}


static func ensure_actions() -> void:
	for action in KEYS:
		if InputMap.has_action(action):
			continue
		InputMap.add_action(action)
		var event := InputEventKey.new()
		event.physical_keycode = KEYS[action]
		InputMap.action_add_event(action, event)


static func release_all() -> void:
	for action in KEYS:
		Input.action_release(action)
