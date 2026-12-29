class_name Hud
extends CanvasLayer

var _status := Label.new()
var _title := Label.new()
var _help := Label.new()
var _notice := Label.new()
var _shade := ColorRect.new()
var _boss_back := ColorRect.new()
var _boss_bar := ColorRect.new()


func _init() -> void:
	_shade.color = Color(0, 0, 0, 0.55)
	_shade.size = Vector2(480, 270)
	add_child(_shade)
	_place(_status, 4, 10)
	_status.position.x = 8
	_place(_title, 84, 32)
	_place(_help, 136, 12)
	_place(_notice, 52, 14)
	_notice.modulate.a = 0.0
	_boss_back.color = Color(0, 0, 0, 0.6)
	_boss_back.position = Vector2(118, 254)
	_boss_back.size = Vector2(244, 8)
	add_child(_boss_back)
	_boss_bar.color = Color("e0503c")
	_boss_bar.position = Vector2(120, 256)
	add_child(_boss_bar)


func update_status(lives: int, grenades: int, score: int, boss_ratio: float) -> void:
	_status.text = "LIFE %d    BOMB %d    SCORE %06d" % [lives, grenades, score]
	_boss_back.visible = boss_ratio > 0.0
	_boss_bar.visible = boss_ratio > 0.0
	_boss_bar.size = Vector2(240.0 * boss_ratio, 4)


func show_message(title: String, help := "") -> void:
	_shade.visible = title != ""
	_title.text = title
	_help.text = help


## 플레이를 멈추지 않고 잠깐 보여 주는 알림
func show_notice(text: String) -> void:
	_notice.text = text
	_notice.modulate.a = 1.0
	var tween := create_tween()
	tween.tween_interval(1.2)
	tween.tween_property(_notice, "modulate:a", 0.0, 0.4)


func _place(label: Label, y: float, font_size: int) -> void:
	label.position.y = y
	label.size.x = 480
	if label != _status:
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_constant_override("outline_size", 4)
	label.add_theme_color_override("font_outline_color", Color("1c1418"))
	add_child(label)
