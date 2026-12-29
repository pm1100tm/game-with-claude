extends SceneTree
## 포탄, 폭탄, 수류탄 그림을 직접 찍어 assets/shells/에 저장한다.
## godot --headless --path . -s tools/make_shells.gd

const COLORS := {
	"K": "17131a", "D": "3a3f4a", "M": "626a77", "L": "9aa2ad", "W": "dfe3e8",  # 외곽선, 강철
	"Y": "f0c040", "y": "a87420", "R": "d8482e", "r": "7c241e",  # 띠, 탄두
	"B": "d09a48", "b": "85552a", "G": "6f8a4a", "g": "3f5230", "l": "a9c274",  # 황동, 국방색
}
const ART := {
	"cannon_shell": [  # 왼쪽으로 날아간다
		".....KKKKKKKKKKKKK..",
		"...KKrMLLLLYYLLLBBK.",
		".KKRRrLWWWWYYWWWBBBK",
		"KRRRRrLLLLLYYLLLBBBK",
		"KRRRRrMMMMMYYMMMBBBK",
		"KrrRRrMMMMMyyMMMbbbK",
		".KKrrrDDDDDyyDDDbbbK",
		"...KKrDDDDDyyDDDbbK.",
		".....KKKKKKKKKKKKK..",
	],
	"mortar_shell": [  # 아래로 떨어진다
		"KK...K...KK",
		"KDK.KMK.KDK",
		"KMDKKMKKDMK",
		"KMMDLMDDMDK",
		".KMDLMDDMK.",
		"..KKLMDKK..",
		"...KLMDK...",
		"..KLLMDDK..",
		".KLWLMMDDK.",
		".KLWLMMDDK.",
		".KYYYYyyyK.",
		".KYYYYyyyK.",
		".KLWLMMDDK.",
		".KLLLMMDDK.",
		".KRRRRrrrK.",
		"..KRRRrrK..",
		"..KRRRrrK..",
		"...KRrrK...",
		"....KKK....",
	],
	"drone_bomb": [
		"KK..K..KK",
		"KGKKGKKgK",
		"KGGKGKggK",
		".KGGGggK.",
		"..KKGKK..",
		".KGlGggK.",
		"KGllGGggK",
		"KGllGGggK",
		"KYYYYyyyK",
		"KGllGGggK",
		"KGlGGgggK",
		".KGGGggK.",
		".KRRRrrK.",
		"..KRrrK..",
		"...KKK...",
	],
	"grenade": [
		"..KKKK..",
		"..KLDKK.",
		".KKMKKYK",
		".KGGgKYK",
		"KGlKGgKK",
		"KllGGKgK",
		"KKGKGggK",
		"KGGGKggK",
		".KGgggK.",
		"..KKKK..",
	],
}


func _init() -> void:
	DirAccess.make_dir_recursive_absolute("res://assets/shells")
	for title: String in ART:
		var rows: Array = ART[title]
		var width: int = rows[0].length()
		var image := Image.create_empty(width, rows.size(), false, Image.FORMAT_RGBA8)
		for y in rows.size():
			assert(rows[y].length() == width, "%s %d" % [title, y])
			for x in width:
				if rows[y][x] != ".":
					image.set_pixel(x, y, Color(COLORS[rows[y][x]]))
		image.save_png("res://assets/shells/%s.png" % title)
	quit()
