extends Node2D
## Gerbang 3 PLAN-BATTLE-RIG: DUEL 5 JALUR penuh (Sean: "Battle sudah
## benar, lanjut 5v5"). 5 merah vs 5 biru petarung utama 150px berpasangan
## per jalur + 10 pendukung 100px = 20 karakter rig. Kristal kiri/kanan,
## perintah JOIN/SERANG/TAHAN, ronde Masuk 15 -> Duel 60 -> Balas Dendam 30
## -> Final Chaos Boss Doom 20 -> Hasil 10. Demo AI vs AI jalan sendiri;
## host: A/S tim merah, K/L tim biru, D demo, H panel host, R reset.
## Panel host TIDAK di layar siaran. Bridge WebSocket ws://127.0.0.1:8765
## (PC saja; web = demo AI, bridge nonaktif, LIVE beneran tetap di PC).
## Pemain asli dari bridge menggantikan nama contoh di slotnya dan TIDAK
## dikendalikan AI demo; gift/like penonton = prank visual TANPA damage.
## Bukti: -- --frames=/dir --shots=/dir (durasi fase dipercepat proporsional,
## timer HUD tetap menampilkan detik rencana) | --smoke (time_scale 20).
## --no-bridge mematikan bridge; --bridge=ws://... mengganti alamatnya.
## --smoke/--frames otomatis tanpa bridge kecuali --bridge= disebut eksplisit.

const LANE_Y := [600.0, 800.0, 1000.0, 1200.0, 1400.0]
const CRYSTAL_X := [105.0, 975.0]
const HOME_X := [405.0, 675.0]
const SUPPORT_X := [278.0, 802.0]
const FIGHTER_HP := 100
const CRYSTAL_HP := 2200
const BOSS_HP := 650
const RESPAWN_TIME := 5.0
const PHASES := [
	{"id": "masuk", "label": "MASUK ARENA", "dur": 15.0,
		"cta": "KOMEN \"JOIN\" BUAT IKUT MAIN!",
		"sub": "Kamu dapat karakter + lawan personal di jalurmu"},
	{"id": "duel", "label": "DUEL 5 JALUR", "dur": 60.0,
		"cta": "KOMEN \"SERANG\" BUAT MUKUL LAWANMU!",
		"sub": "atau \"TAHAN\" pasang perisai — kena perisai = serangan balik!"},
	{"id": "revenge", "label": "BALAS DENDAM", "dur": 30.0,
		"cta": "KOMEN \"SERANG\" — YANG TADI KO DAMAGE NAIK!",
		"sub": "KO-kan lawanmu, lalu hantam kristalnya!"},
	{"id": "chaos", "label": "FINAL CHAOS — BOSS DOOM", "dur": 20.0,
		"cta": "KOMEN \"SERANG\" — HAJAR BOSS DOOM!",
		"sub": "Tim yang meng-KO boss dapat hantaman kristal gratis!"},
	{"id": "hasil", "label": "HASIL", "dur": 10.0,
		"cta": "", "sub": ""},
]

# Roster 8 karakter rig. weapon/mode sesuai pipeline potong tiap karakter.
const CHARS := {
	"ironman": {"label": "Iron Man", "short": "IronMan", "dir": "res://assets/rig/ironman",
		"weapon": "weapon_repulsor", "mode": "glow", "widen": 1.3,
		"proj": Color(0.55, 0.9, 1), "kind": "repulsor"},
	"thor": {"label": "Thor", "short": "Thor", "dir": "res://assets/rig/thor",
		"weapon": "weapon_hammer", "mode": "shield", "widen": 1.15,
		"proj": Color(0.75, 0.85, 1), "kind": "petir palu"},
	"hulk": {"label": "Hulk", "short": "Hulk", "dir": "res://assets/rig/hulk",
		"weapon": "weapon_fist", "mode": "glow", "widen": 1.4,
		"proj": Color(0.55, 1, 0.45), "kind": "tinju gelombang"},
	"widow": {"label": "Black Widow", "short": "Widow", "dir": "res://assets/rig/widow",
		"weapon": "weapon_baton", "mode": "shield", "widen": 1.2,
		"proj": Color(1, 0.45, 0.4), "kind": "sengatan tongkat"},
	"captain": {"label": "Captain America", "short": "Captain", "dir": "res://assets/rig/captain",
		"weapon": "weapon_shield", "mode": "shield", "widen": 1.25,
		"proj": Color(0.6, 0.75, 1), "kind": "lempar perisai"},
	"spiderman": {"label": "Spider-Man", "short": "Spidey", "dir": "res://assets/rig/spiderman",
		"weapon": "weapon_web", "mode": "glow", "widen": 1.2,
		"proj": Color(1, 1, 1), "kind": "jaring"},
	"strange": {"label": "Doctor Strange", "short": "Strange", "dir": "res://assets/rig/strange",
		"weapon": "weapon_magic", "mode": "glow", "widen": 1.25,
		"proj": Color(1, 0.6, 0.2), "kind": "lingkaran sihir"},
	"panther": {"label": "Black Panther", "short": "Panther", "dir": "res://assets/rig/panther",
		"weapon": "weapon_claw", "mode": "shield", "widen": 1.2,
		"proj": Color(0.8, 0.6, 1), "kind": "cakar energi"},
}
# Pasangan jalur: [merah, biru]. Jalur 5 memakai ulang Iron Man/Captain
# (pemain boleh pilih karakter sama, username beda).
const LANES := [
	["ironman", "captain"], ["thor", "spiderman"], ["hulk", "strange"],
	["widow", "panther"], ["ironman", "captain"],
]
const SUPPORT_CHARS := [
	["thor", "spiderman"], ["hulk", "strange"], ["widow", "panther"],
	["ironman", "captain"], ["thor", "spiderman"],
]
const NAMES_RED := ["raka", "bimo", "sinta", "dewi", "fajar"]
const NAMES_BLUE := ["dimas", "yoga", "rina", "agus", "putri"]
const SUP_NAMES_RED := ["nara", "tara", "maya", "ila", "dodi"]
const SUP_NAMES_BLUE := ["gilang", "bayu", "lia", "rian", "sari"]

var fighters: Array = []  # 10 utama, indeks lane*2+team
var supports: Array = []  # 10 pendukung, indeks sama
var crystal_hp := [CRYSTAL_HP, CRYSTAL_HP]
var crystal_flash := [0.0, 0.0]
var clock := 0.0
var phase_idx := 0
var phase_left := 15.0
var phase_scale := 1.0  # <1 saat capture: fase dipercepat proporsional
var demo := true
var round_over := false
var winner := -1
var hitstop := 0.0
var shake_t := 0.0
var scheduled: Array = []
var projectiles: Array = []
var floaters: Array = []
var particles: Array = []  # {pos, vel, t, color, r}
var banner_label: Label
var banner_until := 0.0
var banner_last := -9.0
var hud_crystal_labels: Array = []
var timer_label: Label
var phase_label: Label
var cta_label: Label
var cta_sub: Label
var like_label: Label
var objective_label: Label
var like_count := 0
var host_panel: CanvasLayer
var result_panel: PanelContainer
var result_label: Label
var rng := RandomNumberGenerator.new()
var audio_pool: Array = []
var audio_idx := 0
var sfx_last := {}
var announce_last := -9.0
var boss_active := false
var boss_node: Node2D
var boss_label: Label
var boss_hp := BOSS_HP
var boss_flash := 0.0
var boss_next_blast := 0.0
var boss_dead := false
var chaos_next_gift := 0.0
var frames_dir := ""
var shots_dir := ""
var frame_count := 0
var shots_taken := {}
var fps_samples: Array = []
var smoke := false
# --- bridge (PC) / demo web ---
var is_web := false
var bridge_enabled := true
var bridge_explicit := false
var bridge_url := "ws://127.0.0.1:8765"
var bridge_ws: WebSocketPeer = null
var bridge_connected := false
var bridge_hello_sent := false
var bridge_backoff := 2.0
var bridge_next_try := 0.0  # detik real-time (Time), bukan clock ronde
var bridge_event_seq := 0
var tikfinity_status := ""
var bridge_status_label: Label

func _ready() -> void:
	rng.seed = 27012026
	is_web = OS.has_feature("web")
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--frames="):
			frames_dir = a.trim_prefix("--frames=")
			Engine.max_fps = 12
			phase_scale = 0.16
		elif a.begins_with("--shots="):
			shots_dir = a.trim_prefix("--shots=")
		elif a == "--manual":
			demo = false
		elif a == "--smoke":
			smoke = true
			Engine.time_scale = 20.0
		elif a == "--no-bridge":
			bridge_enabled = false
		elif a.begins_with("--bridge="):
			bridge_url = a.trim_prefix("--bridge=")
			bridge_enabled = true
			bridge_explicit = true
	# Capture/smoke lama tetap deterministik tanpa bridge, kecuali alamat
	# bridge disebut eksplisit (buat bukti status koneksi).
	if (smoke or frames_dir != "") and not bridge_explicit:
		bridge_enabled = false
	if is_web:
		bridge_enabled = false
	_build_hud()
	boss_node = Node2D.new()
	boss_node.z_index = 14
	boss_node.scale = Vector2(0.84, 0.84)
	boss_node.visible = false
	add_child(boss_node)
	boss_node.draw.connect(_draw_boss_on.bind(boss_node))
	_build_fighters()
	_build_audio()
	_build_host_panel()
	_setup_bridge()
	_start_phase(0)
	_schedule(1.2, func(): _ai_team(0))

# ---------- pembangunan ----------

func _make_label(text: String, pos: Vector2, size: int, color := Color.WHITE,
		align := HORIZONTAL_ALIGNMENT_CENTER, width := 1080.0) -> Label:
	var l := Label.new()
	l.text = text
	l.position = pos
	l.size = Vector2(width, size * 1.5)
	l.horizontal_alignment = align
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 3)
	l.add_theme_constant_override("shadow_offset_y", 3)
	add_child(l)
	return l

func _build_hud() -> void:
	_make_label("PERANG PRANK AVENGERS — DUEL 5 JALUR", Vector2(0, 18), 38, Color(1, 0.85, 0.4))
	phase_label = _make_label("", Vector2(0, 70), 34, Color(0.9, 0.95, 1))
	timer_label = _make_label("0:15", Vector2(440, 108), 52, Color.WHITE,
		HORIZONTAL_ALIGNMENT_CENTER, 200)
	hud_crystal_labels.append(_make_label("", Vector2(30, 150), 36,
		Color(1, 0.55, 0.5), HORIZONTAL_ALIGNMENT_LEFT, 470))
	hud_crystal_labels.append(_make_label("", Vector2(580, 150), 36,
		Color(0.55, 0.75, 1), HORIZONTAL_ALIGNMENT_RIGHT, 470))
	objective_label = _make_label("KO lawanmu, hancurkan kristalnya!", Vector2(0, 238), 38, Color(0.9, 0.95, 1))
	like_label = _make_label("", Vector2(760, 70), 30, Color(1, 0.6, 0.75),
		HORIZONTAL_ALIGNMENT_RIGHT, 290)
	boss_label = _make_label("", Vector2(340, 224), 30, Color(0.65, 1, 0.7),
		HORIZONTAL_ALIGNMENT_CENTER, 400)
	boss_label.z_index = 15
	banner_label = _make_label("", Vector2(20, 318), 42, Color.WHITE,
		HORIZONTAL_ALIGNMENT_CENTER, 1040)
	cta_label = _make_label("", Vector2(20, 1524), 48, Color(1, 0.92, 0.35),
		HORIZONTAL_ALIGNMENT_CENTER, 1040)
	cta_sub = _make_label("", Vector2(20, 1610), 30, Color(0.85, 0.92, 1),
		HORIZONTAL_ALIGNMENT_CENTER, 1040)
	# Status bridge/TikFinity: label kecil di strip kosong bawah CTA,
	# tidak menimpa HUD arena. Di web ini penanda demo yang terbaca.
	bridge_status_label = _make_label("", Vector2(20, 1668), 24,
		Color(0.75, 0.85, 1), HORIZONTAL_ALIGNMENT_LEFT, 1040)
	bridge_status_label.z_index = 50
	# Panel hasil (leaderboard), sembunyi sampai fase HASIL.
	result_panel = PanelContainer.new()
	result_panel.position = Vector2(150, 560)
	result_panel.size = Vector2(780, 560)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.05, 0.05, 0.14, 0.92)
	sb.border_color = Color(1, 0.85, 0.4)
	sb.set_border_width_all(4)
	sb.set_corner_radius_all(24)
	result_panel.add_theme_stylebox_override("panel", sb)
	result_label = Label.new()
	result_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_label.add_theme_font_size_override("font_size", 35)
	result_label.add_theme_color_override("font_color", Color.WHITE)
	result_panel.add_child(result_label)
	result_panel.visible = false
	result_panel.z_index = 60
	add_child(result_panel)

func _make_fighter(char_key: String, user_name: String, team: int, lane: int,
		support: bool) -> Dictionary:
	var def: Dictionary = CHARS[char_key]
	var home_x: float = SUPPORT_X[team] if support else HOME_X[team]
	var home := Vector2(home_x, LANE_Y[lane] + (14.0 if support else 0.0))
	var wrap := Node2D.new()
	wrap.position = Vector2(CRYSTAL_X[team] + (1 if team == 0 else -1) * 175.0, home.y)
	wrap.z_index = lane * 2 + (0 if support else 1)
	add_child(wrap)
	var rig := FighterRig.new()
	if support:
		rig.scale = Vector2(0.667, 0.667)
	wrap.add_child(rig)
	rig.setup(def["dir"], def["weapon"], def["mode"], def["widen"])
	rig.set_facing(1 if team == 0 else -1)
	var name_label := Label.new()
	name_label.text = user_name
	name_label.position = Vector2(-155 if team == 0 else 15, -196) if not support \
		else Vector2(-110, -140)
	name_label.size = Vector2(140, 38) if not support else Vector2(220, 34)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.add_theme_font_size_override("font_size", 24 if support else 26)
	name_label.add_theme_color_override("font_color",
		Color(1, 0.62, 0.57) if team == 0 else Color(0.62, 0.8, 1))
	name_label.add_theme_color_override("font_shadow_color", Color.BLACK)
	name_label.add_theme_constant_override("shadow_offset_x", 2)
	name_label.add_theme_constant_override("shadow_offset_y", 2)
	wrap.add_child(name_label)
	var bar_fg: ColorRect = null
	if not support:
		var bar_bg := ColorRect.new()
		bar_bg.color = Color(0, 0, 0, 0.65)
		bar_bg.position = Vector2(-47, -156)
		bar_bg.size = Vector2(94, 15)
		wrap.add_child(bar_bg)
		bar_fg = ColorRect.new()
		bar_fg.color = Color(0.3, 0.95, 0.4)
		bar_fg.position = Vector2(-45, -154)
		bar_fg.size = Vector2(90, 11)
		wrap.add_child(bar_fg)
	return {
		"wrap": wrap, "rig": rig, "name": user_name, "char": def["label"],
		"char_key": char_key, "def": def, "team": team, "lane": lane,
		"support": support, "dir": 1 if team == 0 else -1, "home": home,
		"hp": FIGHTER_HP, "busy": false, "cooldown_until": 0.0,
		"shield_until": -1.0, "ko_until": -1.0, "attack_count": 0,
		"bar_fg": bar_fg, "move": null, "ai_next": rng.randf_range(0.6, 2.2),
		"name_label": name_label, "dmg_dealt": 0, "kos": 0, "was_ko": false,
		"buff": false, "real": false, "user_id": "",
	}

func _build_fighters() -> void:
	for lane in 5:
		for team in 2:
			var names: Array = NAMES_RED if team == 0 else NAMES_BLUE
			fighters.append(_make_fighter(LANES[lane][team], names[lane], team, lane, false))
	for lane in 5:
		for team in 2:
			var names: Array = SUP_NAMES_RED if team == 0 else SUP_NAMES_BLUE
			supports.append(_make_fighter(SUPPORT_CHARS[lane][team], names[lane],
				team, lane, true))

func _foe(f: Dictionary) -> Dictionary:
	return fighters[f["lane"] * 2 + (1 - f["team"])]

func _build_audio() -> void:
	for i in 6:
		var p := AudioStreamPlayer.new()
		add_child(p)
		audio_pool.append(p)
	var music := AudioStreamPlayer.new()
	music.name = "Music"
	var stream: AudioStream = load("res://assets/audio/music_party_loop.wav")
	if stream is AudioStreamWAV:
		(stream as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD
		(stream as AudioStreamWAV).loop_end = 0
	music.stream = stream
	music.volume_db = -22.0
	add_child(music)
	if frames_dir == "":
		music.play()

func _sfx(file: String, vol := -10.0) -> void:
	# Polyphony dibatasi: maks 4 bunyi bersamaan, file sama maks 1x/0,25 dtk,
	# supaya 5 duel tidak jadi noise memekakkan.
	if frames_dir != "":
		return
	if clock - float(sfx_last.get(file, -9.0)) < 0.25:
		return
	var playing := 0
	for p in audio_pool:
		if (p as AudioStreamPlayer).playing:
			playing += 1
	if playing >= 4:
		return
	sfx_last[file] = clock
	var p: AudioStreamPlayer = audio_pool[audio_idx]
	audio_idx = (audio_idx + 1) % audio_pool.size()
	p.stream = load("res://assets/audio/" + file)
	p.volume_db = vol
	p.play()

func _announce(text: String) -> void:
	if frames_dir != "" or clock - announce_last < 2.5:
		return
	announce_last = clock
	var voices := DisplayServer.tts_get_voices_for_language("id")
	if voices.size() > 0:
		DisplayServer.tts_speak(text, voices[0], 55)

func _build_host_panel() -> void:
	host_panel = CanvasLayer.new()
	host_panel.visible = false
	add_child(host_panel)
	var defs := [["SERANG merah (A)", 0, "attack"], ["TAHAN merah (S)", 0, "tahan"],
		["SERANG biru (K)", 1, "attack"], ["TAHAN biru (L)", 1, "tahan"],
		["DEMO on/off (D)", -1, "demo"], ["RESET (R)", -1, "reset"]]
	for i in defs.size():
		var b := Button.new()
		b.text = defs[i][0]
		b.position = Vector2(40 + (i % 3) * 350, 1700 + (i / 3) * 100)
		b.size = Vector2(330, 84)
		b.add_theme_font_size_override("font_size", 32)
		var team: int = defs[i][1]
		var act: String = defs[i][2]
		b.pressed.connect(func(): _host_action(team, act))
		host_panel.add_child(b)

func _host_action(team: int, act: String) -> void:
	if act == "demo":
		demo = not demo
	elif act == "reset":
		_reset_round()
	elif act == "attack":
		_team_attack(team)
	else:
		_team_tahan(team)

# Perintah tim dari host/komen: satu petarung utama siap + pendukungnya.
func _team_attack(team: int) -> void:
	var ready: Array = _ready_list(fighters, team)
	if ready.size() > 0:
		_attack(ready[rng.randi() % ready.size()])
	var sup_ready: Array = _ready_list(supports, team)
	if sup_ready.size() > 0:
		_attack(sup_ready[rng.randi() % sup_ready.size()])

func _team_tahan(team: int) -> void:
	var ready: Array = _ready_list(fighters, team)
	if ready.size() > 0:
		_tahan(ready[rng.randi() % ready.size()])

func _ready_list(pool: Array, team: int) -> Array:
	var out: Array = []
	for f in pool:
		# Pemain asli hanya bergerak dari perintahnya sendiri, bukan AI/host.
		if f["team"] == team and not f["real"] and not f["busy"] \
				and not _is_ko(f) and clock >= f["cooldown_until"]:
			out.append(f)
	return out

func _alive_list(team: int) -> Array:
	var out: Array = []
	for f in fighters:
		if (team < 0 or f["team"] == team) and not _is_ko(f):
			out.append(f)
	return out

# ---------- gambar arena, kristal, boss ----------

func _draw() -> void:
	for i in 24:
		var t := i / 24.0
		draw_rect(Rect2(0, t * 1500, 1080, 1500 / 24 + 1),
			Color(0.05 + 0.05 * t, 0.06 + 0.04 * t, 0.16 + 0.10 * t))
	var city := Color(0.08, 0.09, 0.20)
	var heights := [260, 380, 300, 460, 340, 420, 280, 400, 320, 440, 300, 360]
	for i in heights.size():
		draw_rect(Rect2(i * 92 - 10, 1500 - heights[i], 84, heights[i]), city)
	# Tribun penonton tipis di atas arena.
	for row in 1:
		for i in 36:
			var cx := 30.0 + i * 29.0 + (row % 2) * 14.0
			var cy := 418.0 + row * 34.0
			var cc: Color = [Color(0.85, 0.4, 0.4, 0.4), Color(0.4, 0.55, 0.9, 0.4),
				Color(0.9, 0.85, 0.6, 0.35)][(i + row) % 3]
			draw_circle(Vector2(cx, cy), 8, cc)
	draw_colored_polygon(PackedVector2Array([Vector2(60, 400), Vector2(240, 400),
		Vector2(620, 1500), Vector2(240, 1500)]), Color(1, 0.95, 0.7, 0.04))
	draw_colored_polygon(PackedVector2Array([Vector2(1020, 400), Vector2(840, 400),
		Vector2(460, 1500), Vector2(840, 1500)]), Color(0.8, 0.9, 1, 0.04))
	# Lantai + 5 jalur.
	draw_rect(Rect2(0, 520, 1080, 980), Color(0.12, 0.11, 0.23))
	for lane in 5:
		var y: float = LANE_Y[lane]
		var band := Color(1, 1, 1, 0.045) if lane % 2 == 0 else Color(0, 0, 0, 0.10)
		draw_rect(Rect2(0, y - 96, 1080, 192), band)
		draw_rect(Rect2(0, y - 4, 1080, 8), Color(0.22, 0.22, 0.40))
		draw_rect(Rect2(0, y, 1080, 5), Color(0.55, 0.6, 0.9, 0.8))
		draw_rect(Rect2(8, y + 2, 200, 20), Color(0.75, 0.15, 0.15, 0.55))
		draw_rect(Rect2(872, y + 2, 200, 20), Color(0.15, 0.35, 0.85, 0.55))
		draw_circle(Vector2(540, y + 52), 44, Color(1, 1, 1, 0.04))
		draw_arc(Vector2(540, y + 52), 44, 0, TAU, 36, Color(1, 0.85, 0.4, 0.16), 3)
	for team in 2:
		_draw_crystal(team)
		_draw_crystal_bar(team)
	if boss_active and not boss_dead:
		var bfrac := clampf(float(boss_hp) / BOSS_HP, 0, 1)
		draw_rect(Rect2(340, 262, 400, 20), Color(0, 0, 0, 0.7))
		draw_rect(Rect2(343, 265, 394 * bfrac, 14), Color(0.45, 0.95, 0.5))
	for p in particles:
		draw_circle(p["pos"], p["r"], Color(p["color"], clampf(1.0 - p["t"], 0, 1)))

func _draw_crystal(team: int) -> void:
	var cx: float = CRYSTAL_X[team] + (randf_range(-5, 5) if shake_t > 0 else 0.0)
	var base := 1000.0
	var col := Color(1, 0.25, 0.25) if team == 0 else Color(0.3, 0.55, 1)
	if crystal_flash[team] > 0:
		col = col.lerp(Color.WHITE, 0.75)
	var frac := float(crystal_hp[team]) / CRYSTAL_HP
	var h := 270.0 * (0.35 + 0.65 * frac) if crystal_hp[team] > 0 else 50.0
	draw_colored_polygon(PackedVector2Array([
		Vector2(cx - 95, base), Vector2(cx - 70, base - 46),
		Vector2(cx + 70, base - 46), Vector2(cx + 95, base)]), Color(0.22, 0.22, 0.34))
	if crystal_hp[team] <= 0:
		return
	var pts := PackedVector2Array([
		Vector2(cx, base - 46 - h), Vector2(cx + 62, base - 46 - h * 0.55),
		Vector2(cx + 40, base - 46), Vector2(cx - 40, base - 46),
		Vector2(cx - 62, base - 46 - h * 0.55)])
	draw_circle(Vector2(cx, base - 46 - h * 0.5), 105, Color(col, 0.15))
	draw_colored_polygon(pts, col)
	draw_colored_polygon(PackedVector2Array([pts[0], pts[1], pts[2],
		Vector2(cx, base - 46)]), col.lightened(0.28))
	draw_colored_polygon(PackedVector2Array([pts[0], Vector2(cx, base - 46),
		pts[3], pts[4]]), col.darkened(0.22))
	draw_polyline(PackedVector2Array([pts[0], Vector2(cx, base - 46)]),
		Color(1, 1, 1, 0.55), 5)
	draw_polyline(pts + PackedVector2Array([pts[0]]), Color(1, 1, 1, 0.8), 4)
	if frac < 0.66:
		draw_line(Vector2(cx - 30, base - 46 - h * 0.8), Vector2(cx + 6, base - 46 - h * 0.5),
			Color(0, 0, 0, 0.6), 4)
	if frac < 0.33:
		draw_line(Vector2(cx + 34, base - 46 - h * 0.7), Vector2(cx - 8, base - 46 - h * 0.3),
			Color(0, 0, 0, 0.6), 4)

func _draw_crystal_bar(team: int) -> void:
	var x := 30.0 if team == 0 else 610.0
	var w := 440.0
	var frac := clampf(float(crystal_hp[team]) / CRYSTAL_HP, 0, 1)
	draw_rect(Rect2(x, 198, w, 26), Color(0, 0, 0, 0.65))
	var col := Color(0.95, 0.25, 0.25) if team == 0 else Color(0.3, 0.55, 1)
	if team == 0:
		draw_rect(Rect2(x + 3, 201, (w - 6) * frac, 20), col)
	else:
		draw_rect(Rect2(x + 3 + (w - 6) * (1 - frac), 201, (w - 6) * frac, 20), col)

func _boss_pos() -> Vector2:
	return Vector2(540, 845 + sin(clock * 1.7) * 14.0)

func _draw_boss_on(ci: CanvasItem) -> void:
	# Boss Doom besar melayang di tengah: jubah hijau, topeng besi, mata menyala.
	var c := Vector2.ZERO
	var flash := boss_flash > 0
	var robe := Color(0.12, 0.38, 0.22) if not flash else Color(0.8, 1, 0.85)
	var dark := Color(0.07, 0.22, 0.13) if not flash else Color(0.6, 0.9, 0.7)
	ci.draw_circle(c + Vector2(0, -60), 190, Color(0.4, 1, 0.55, 0.10))
	# jubah
	ci.draw_colored_polygon(PackedVector2Array([
		c + Vector2(-95, -150), c + Vector2(95, -150), c + Vector2(150, 190),
		c + Vector2(70, 150), c + Vector2(0, 205), c + Vector2(-70, 150),
		c + Vector2(-150, 190)]), robe)
	ci.draw_colored_polygon(PackedVector2Array([
		c + Vector2(0, -150), c + Vector2(95, -150), c + Vector2(150, 190),
		c + Vector2(70, 150), c + Vector2(0, 205)]), dark)
	# lengan terangkat + bola energi
	var bob := sin(clock * 3.0) * 10.0
	ci.draw_line(c + Vector2(-70, -110), c + Vector2(-175, -190 + bob), robe, 44)
	ci.draw_line(c + Vector2(70, -110), c + Vector2(175, -190 - bob), robe, 44)
	ci.draw_circle(c + Vector2(-185, -205 + bob), 34, Color(0.55, 1, 0.6, 0.85))
	ci.draw_circle(c + Vector2(185, -205 - bob), 34, Color(0.55, 1, 0.6, 0.85))
	ci.draw_circle(c + Vector2(-185, -205 + bob), 18, Color(0.9, 1, 0.9))
	ci.draw_circle(c + Vector2(185, -205 - bob), 18, Color(0.9, 1, 0.9))
	# tudung + topeng
	ci.draw_circle(c + Vector2(0, -185), 78, dark)
	ci.draw_colored_polygon(PackedVector2Array([
		c + Vector2(-52, -240), c + Vector2(52, -240), c + Vector2(44, -140),
		c + Vector2(0, -118), c + Vector2(-44, -140)]),
		Color(0.72, 0.75, 0.8) if not flash else Color.WHITE)
	ci.draw_circle(c + Vector2(-24, -205), 10, Color(0.5, 1, 0.55))
	ci.draw_circle(c + Vector2(24, -205), 10, Color(0.5, 1, 0.55))
	ci.draw_rect(Rect2(c + Vector2(-26, -158), Vector2(52, 10)), Color(0.25, 0.27, 0.3))
	# rantai emas + sabuk Doom
	for i in 7:
		ci.draw_circle(c + Vector2(-72 + i * 24, -88 - abs(i - 3) * 7), 9,
			Color(0.9, 0.72, 0.25))
	ci.draw_rect(Rect2(c + Vector2(-78, 38), Vector2(156, 20)), Color(0.35, 0.25, 0.12))
	ci.draw_rect(Rect2(c + Vector2(-24, 34), Vector2(48, 28)), Color(0.9, 0.72, 0.25))

# ---------- fase + logika battle ----------

func _schedule(delay: float, fn: Callable) -> void:
	scheduled.append({"time": clock + delay, "fn": fn})

func _banner(text: String, color := Color.WHITE, force := false) -> void:
	if not force and clock - banner_last < 0.9:
		return
	banner_last = clock
	banner_label.text = text
	banner_label.add_theme_color_override("font_color", color)
	banner_until = clock + 2.6
	print("EVENT t=%.1f %s" % [clock, text])

func _phase_id() -> String:
	return PHASES[phase_idx]["id"]

func _start_phase(idx: int) -> void:
	phase_idx = idx
	var ph: Dictionary = PHASES[idx]
	phase_left = ph["dur"] * phase_scale
	phase_label.text = ph["label"]
	cta_label.text = ph["cta"]
	cta_sub.text = ph["sub"]
	_shot("fase_" + ph["id"])
	match ph["id"]:
		"masuk":
			_banner("5 JALUR! KO lawanmu, hancurkan kristalnya!", Color(1, 0.9, 0.3), true)
			_announce("Duel lima jalur dimulai!")
			for f in fighters + supports:
				f["rig"].play_anim("run")
				var ff: Dictionary = f
				_move_to(ff, ff["home"], 2.2 * phase_scale + 0.8, func():
					ff["rig"].play_anim("idle"))
		"duel":
			_banner("DUEL! Serang lawan personalmu!", Color(1, 0.9, 0.3), true)
			_announce("Duel dimulai!")
			_sfx("sfx_phase_sting.wav", -6)
		"revenge":
			var names: Array = []
			for f in fighters:
				if f["was_ko"]:
					f["buff"] = true
					names.append(f["name"])
			_banner("BALAS DENDAM! %s damage naik!" %
				(", ".join(names) if names.size() > 0 else "Semua"), Color(1, 0.6, 0.4), true)
			_announce("Fase balas dendam!")
			_sfx("sfx_revenge_sting.wav", -6)
		"chaos":
			boss_active = true
			boss_hp = BOSS_HP
			boss_dead = false
			boss_next_blast = clock + 2.0
			chaos_next_gift = clock + 1.5
			_banner("BOSS DOOM TURUN! Hajar boss-nya!", Color(0.6, 1, 0.65), true)
			_announce("Boss Doom turun!")
			_sfx("sfx_chaos.wav", -4)
			shake_t = 0.3
			var music := get_node_or_null("Music") as AudioStreamPlayer
			if music and frames_dir == "":
				music.stream = load("res://assets/audio/music_chaos_loop.wav")
				music.play()
		"hasil":
			_finish_round()

func _finish_round() -> void:
	if round_over:
		return
	round_over = true
	boss_active = false
	if crystal_hp[0] == crystal_hp[1]:
		var dmg := [0, 0]
		for f in fighters:
			dmg[f["team"]] += f["dmg_dealt"]
		winner = 0 if dmg[0] >= dmg[1] else 1
	else:
		winner = 0 if crystal_hp[0] > crystal_hp[1] else 1
	var wname := "MERAH" if winner == 0 else "BIRU"
	_banner("TIM %s MENANG!" % wname, Color(1, 0.9, 0.3), true)
	cta_label.text = "TIM %s MENANG!" % wname
	cta_sub.text = "Kristal merah %d — kristal biru %d" % [crystal_hp[0], crystal_hp[1]]
	for f in fighters:
		if f["team"] == winner and not _is_ko(f):
			f["busy"] = false
			f["rig"].play_anim("win")
		elif f["team"] != winner and not _is_ko(f):
			f["rig"].play_anim("ko")
	# Leaderboard personal: KO lalu damage.
	var ranked: Array = fighters.duplicate()
	ranked.sort_custom(func(a, b):
		return a["kos"] * 1000 + a["dmg_dealt"] > b["kos"] * 1000 + b["dmg_dealt"])
	var lines := ["TIM %s MENANG!" % wname, ""]
	for i in mini(5, ranked.size()):
		var f: Dictionary = ranked[i]
		lines.append("%d. %s (%s) — %d KO, %d damage" %
			[i + 1, f["name"], f["def"]["short"], f["kos"], f["dmg_dealt"]])
	result_label.text = "\n".join(lines)
	result_panel.visible = true
	_sfx("jingle_winner.wav", -4)
	_sfx("sfx_crowd_cheer.wav", -6)
	_announce("Tim %s menang!" % wname)
	_shot("fase_hasil_panel")
	if demo and frames_dir == "" and not smoke:
		_schedule(PHASES[phase_idx]["dur"] * phase_scale, func(): _reset_round())

func _is_ko(f: Dictionary) -> bool:
	return f["ko_until"] > clock

func _shield_active(f: Dictionary) -> bool:
	return f["shield_until"] > clock

func _can_fight() -> bool:
	return _phase_id() in ["duel", "revenge", "chaos"] and not round_over

func _attack(f: Dictionary) -> void:
	if not _can_fight() or f["busy"] or _is_ko(f) or clock < f["cooldown_until"]:
		return
	f["busy"] = true
	f["attack_count"] += 1
	var foe := _foe(f)
	var to_boss: bool = _phase_id() == "chaos" and boss_active and not boss_dead \
		and not f["support"]
	var target_crystal: bool = not to_boss and _is_ko(foe)
	var melee: bool = f["attack_count"] % 2 == 1 and not f["support"]
	if melee:
		var dest: Vector2
		if to_boss:
			dest = Vector2(540 - f["dir"] * 190.0, LANE_Y[f["lane"]])
		elif target_crystal:
			dest = Vector2(CRYSTAL_X[1 - f["team"]] - f["dir"] * 125.0, LANE_Y[f["lane"]])
		else:
			dest = Vector2(foe["wrap"].position.x - f["dir"] * 92.0, LANE_Y[f["lane"]])
		f["rig"].play_anim("run")
		_move_to(f, dest, 0.34, func():
			if _is_ko(f):
				f["busy"] = false
				return
			f["rig"].play_anim("attack_melee")
			_sfx("sfx_prank_wind_blast.wav", -14)
			_schedule(0.26, func():
				_land_hit(f, to_boss, target_crystal,
					rng.randi_range(22, 28), "memukul")
				_schedule(0.28, func(): _return_home(f))))
	else:
		f["rig"].play_anim("attack_ranged")
		_schedule(0.24, func():
			_spawn_projectile(f, to_boss, target_crystal)
			_schedule(0.4, func(): _finish_action(f)))

func _tahan(f: Dictionary, force_banner := false) -> void:
	if not _can_fight() or f["busy"] or _is_ko(f) or clock < f["cooldown_until"]:
		return
	f["shield_until"] = clock + 2.0
	f["cooldown_until"] = clock + 2.6
	f["rig"].play_anim("shield")
	_banner("%s (%s) PASANG PERISAI!" % [f["name"], f["char"]],
		Color(0.6, 0.9, 1), force_banner)
	_sfx("sfx_counter_sting.wav", -14)
	_schedule(2.0, func():
		if not _is_ko(f) and not f["busy"] and not round_over:
			f["rig"].play_anim("idle"))

func _land_hit(f: Dictionary, to_boss: bool, target_crystal: bool,
		dmg: int, kind: String) -> void:
	if round_over or _is_ko(f):
		return
	if f["buff"]:
		dmg = int(dmg * 1.4)
	if to_boss and boss_active and not boss_dead:
		_damage_boss(f, dmg)
		return
	var foe := _foe(f)
	if target_crystal or _is_ko(foe):
		_damage_crystal(1 - f["team"], 26 if f["support"] else 42, f)
		return
	if _shield_active(foe) and not f["support"]:
		foe["shield_until"] = -1.0
		_banner("KENA PERISAI! %s SERANGAN BALIK ke %s!" % [foe["name"], f["name"]],
			Color(0.6, 0.9, 1), true)
		_sfx("sfx_counter_sting.wav", -8)
		_shot("tahan_counter")
		foe["rig"].play_anim("attack_melee")
		f["rig"].play_anim("knockback")
		_apply_damage(f, 16, foe, "serangan balik")
		return
	_apply_damage(foe, dmg, f, kind)

func _apply_damage(victim: Dictionary, dmg: int, attacker: Dictionary, kind: String) -> void:
	victim["hp"] = maxi(0, victim["hp"] - dmg)
	attacker["dmg_dealt"] += dmg
	_update_hp_bar(victim)
	_floater(victim["wrap"].position + Vector2(0, -180), "-%d" % dmg,
		Color(1, 0.85, 0.3) if dmg < 26 else Color(1, 0.4, 0.3),
		42 if dmg < 26 else 54)
	_banner("%s (%s) %s %s: -%d!" % [attacker["name"], attacker["char"], kind,
		victim["name"], dmg])
	_sfx("sfx_prank_giant_head.wav", -14)
	if victim["hp"] <= 0:
		_ko(victim, attacker)
	elif dmg >= 26:
		victim["rig"].play_anim("knockback")
		_schedule(0.45, func():
			if not _is_ko(victim) and not victim["busy"]:
				victim["rig"].play_anim("idle"))
	else:
		victim["rig"].play_anim("hit")
		_schedule(0.3, func():
			if not _is_ko(victim) and not victim["busy"]:
				victim["rig"].play_anim("idle"))

func _ko(victim: Dictionary, attacker: Dictionary) -> void:
	victim["ko_until"] = clock + RESPAWN_TIME
	victim["busy"] = false
	victim["shield_until"] = -1.0
	victim["was_ko"] = true
	attacker["kos"] += 1
	victim["rig"].play_anim("ko")
	_banner("KO! %s (%s) tumbang oleh %s!" %
		[victim["name"], victim["char"], attacker["name"]], Color(1, 0.5, 0.4), true)
	_sfx("sfx_crowd_oooh.wav", -8)
	_announce("KO! %s tumbang!" % victim["name"])
	shake_t = 0.22
	hitstop = 0.05
	_shot("ko")
	_schedule(RESPAWN_TIME, func():
		if round_over or _phase_id() == "hasil":
			return
		victim["hp"] = FIGHTER_HP
		_update_hp_bar(victim)
		victim["wrap"].position = Vector2(
			CRYSTAL_X[victim["team"]] + victim["dir"] * 175.0, LANE_Y[victim["lane"]])
		victim["rig"].play_anim("run")
		_banner("%s bangkit lagi!" % victim["name"], Color(0.7, 1, 0.7))
		_move_to(victim, victim["home"], 0.7, func():
			victim["rig"].play_anim("idle")))

func _damage_crystal(team: int, dmg: int, attacker: Dictionary) -> void:
	if round_over:
		return
	crystal_hp[team] = maxi(0, crystal_hp[team] - dmg)
	crystal_flash[team] = 0.25
	attacker["dmg_dealt"] += dmg
	shake_t = 0.2
	hitstop = 0.04
	_floater(Vector2(CRYSTAL_X[team], 600), "-%d" % dmg, Color(1, 0.45, 0.4), 56)
	_banner("%s menghantam KRISTAL %s: -%d!" % [attacker["name"],
		"MERAH" if team == 0 else "BIRU", dmg], Color(1, 0.6, 0.5), true)
	_sfx("sfx_chaos.wav", -10)
	_spawn_particles(Vector2(CRYSTAL_X[team], 760),
		Color(1, 0.4, 0.4) if team == 0 else Color(0.4, 0.6, 1), 14)
	_shot("crystal_hit")
	if crystal_hp[team] <= 0:
		_banner("KRISTAL %s HANCUR!" % ("MERAH" if team == 0 else "BIRU"),
			Color(1, 0.9, 0.3), true)
		_start_phase(4)

func _damage_boss(f: Dictionary, dmg: int) -> void:
	boss_hp = maxi(0, boss_hp - dmg)
	boss_flash = 0.18
	f["dmg_dealt"] += dmg
	_floater(_boss_pos() + Vector2(rng.randf_range(-90, 90), -300),
		"-%d" % dmg, Color(0.65, 1, 0.7), 48)
	_banner("%s (%s) menghajar BOSS DOOM: -%d!" % [f["name"], f["char"], dmg],
		Color(0.65, 1, 0.7))
	_sfx("sfx_prank_giant_head.wav", -12)
	if boss_hp <= 0 and not boss_dead:
		boss_dead = true
		boss_active = false
		shake_t = 0.35
		hitstop = 0.08
		_spawn_particles(_boss_pos() + Vector2(0, -80), Color(0.55, 1, 0.6), 42)
		_banner("BOSS DOOM KO oleh %s! Kristal lawan kena hantaman gratis!" %
			f["name"], Color(0.65, 1, 0.7), true)
		_announce("Boss Doom KO!")
		_sfx("sfx_crowd_cheer.wav", -6)
		_shot("boss_ko")
		_schedule(0.6, func(): _damage_crystal(1 - f["team"], 80, f))

func _boss_blast() -> void:
	# Boss menyerang dua pihak: satu petarung acak tiap tim kena ledakan.
	for team in 2:
		var alive: Array = _alive_list(team)
		if alive.is_empty():
			continue
		var victim: Dictionary = alive[rng.randi() % alive.size()]
		_spawn_particles(victim["wrap"].position + Vector2(0, -90),
			Color(0.55, 1, 0.6), 12)
		_apply_damage(victim, 14, {"name": "BOSS DOOM", "char": "Doom",
			"dmg_dealt": 0, "kos": 0}, "ledakan boss")
	_banner("BOSS DOOM menyerang dua tim!", Color(0.65, 1, 0.7), true)
	_sfx("sfx_chaos.wav", -8)
	shake_t = 0.18

func _chaos_gift() -> void:
	# Demo saja: saat bridge tersambung, gift/like asli yang berlaku
	# (prank visual tanpa damage, lihat _handle_bridge_gift).
	if bridge_connected:
		return
	# Visual gift/like chaos: hujan tomat/busa prank, damage kecil ber-cap.
	like_count += rng.randi_range(60, 140)
	var alive: Array = _alive_list(-1)
	if alive.is_empty():
		return
	var victim: Dictionary = alive[rng.randi() % alive.size()]
	_spawn_particles(victim["wrap"].position + Vector2(0, -170),
		Color(1, 0.35, 0.3), 16)
	_banner("GIFT! Hujan tomat ke %s!" % victim["name"], Color(1, 0.7, 0.5))
	_sfx("sfx_prank_tomato_rain.wav", -12)
	_apply_damage(victim, 6, {"name": "gift penonton", "char": "prank",
		"dmg_dealt": 0, "kos": 0}, "hujan tomat")

func _spawn_projectile(f: Dictionary, to_boss: bool, target_crystal: bool) -> void:
	var foe := _foe(f)
	var spr := Sprite2D.new()
	var weapon_path: String = f["def"]["dir"] + "/" + f["def"]["weapon"] + ".png"
	if ResourceLoader.exists(weapon_path):
		spr.texture = load(weapon_path)
	else:
		spr.texture = load("res://assets/rig/ironman/weapon_repulsor.png")
	spr.modulate = f["def"]["proj"]
	spr.scale = Vector2(0.5, 0.5) if not f["support"] else Vector2(0.34, 0.34)
	spr.z_index = 30
	if f["def"]["mode"] == "shield":
		f["rig"].weapon_sprite.visible = false
	_sfx("sfx_prank_wind_blast.wav", -14)
	var from: Vector2 = f["wrap"].position + Vector2(f["dir"] * 52,
		-72 if f["support"] else -105)
	var to: Vector2
	if to_boss:
		to = _boss_pos() + Vector2(0, -110)
	elif target_crystal or _is_ko(foe):
		to = Vector2(CRYSTAL_X[1 - f["team"]], 800)
	else:
		to = foe["wrap"].position + Vector2(0, -95)
	spr.position = from
	add_child(spr)
	projectiles.append({"spr": spr, "from": from, "to": to, "t": 0.0,
		"dur": 0.36, "fighter": f, "to_boss": to_boss,
		"target_crystal": target_crystal})

func _move_to(f: Dictionary, dest: Vector2, dur: float, on_done: Callable) -> void:
	f["move"] = {"from": f["wrap"].position, "to": dest, "t": 0.0, "dur": dur,
		"on_done": on_done}

func _return_home(f: Dictionary) -> void:
	if _is_ko(f):
		f["busy"] = false
		return
	f["rig"].play_anim("run")
	_move_to(f, f["home"], 0.4, func(): _finish_action(f))

func _finish_action(f: Dictionary) -> void:
	f["busy"] = false
	f["cooldown_until"] = clock + (1.6 if f["support"] else 0.9)
	if not _is_ko(f) and not round_over:
		f["rig"].play_anim("idle")

func _update_hp_bar(f: Dictionary) -> void:
	if f["bar_fg"] == null:
		return
	var frac := float(f["hp"]) / FIGHTER_HP
	f["bar_fg"].size.x = 90.0 * frac
	f["bar_fg"].color = Color(0.3, 0.95, 0.4) if frac > 0.5 else \
		(Color(1, 0.85, 0.3) if frac > 0.25 else Color(1, 0.3, 0.25))

func _floater(pos: Vector2, text: String, color: Color, size: int) -> void:
	if floaters.size() > 14:
		var old: Dictionary = floaters.pop_front()
		old["label"].queue_free()
	var l := Label.new()
	l.text = text
	l.position = pos + Vector2(-70 + randf_range(-36, 36), -30)
	l.size = Vector2(140, 64)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_shadow_color", Color.BLACK)
	l.add_theme_constant_override("shadow_offset_x", 3)
	l.add_theme_constant_override("shadow_offset_y", 3)
	l.z_index = 40
	add_child(l)
	floaters.append({"label": l, "t": 0.0})

func _spawn_particles(pos: Vector2, color: Color, count: int) -> void:
	for i in count:
		particles.append({"pos": pos, "t": 0.0, "color": color,
			"r": rng.randf_range(5, 13),
			"vel": Vector2(rng.randf_range(-190, 190), rng.randf_range(-260, 40))})

func _ai_team(team: int) -> void:
	if demo and _can_fight():
		_team_attack(team)

func _ai_fighter(f: Dictionary) -> void:
	if not demo or not _can_fight() or f["real"]:
		return
	if f["busy"] or _is_ko(f) or clock < f["cooldown_until"]:
		return
	var foe := _foe(f)
	if not f["support"] and foe["busy"] and rng.randf() < 0.32 \
			and not _shield_active(f) and _phase_id() != "chaos":
		_tahan(f)
	else:
		_attack(f)

func _reset_round() -> void:
	clock = 0.0
	round_over = false
	winner = -1
	boss_active = false
	boss_dead = false
	if not bridge_connected:
		like_count = 0
	crystal_hp = [CRYSTAL_HP, CRYSTAL_HP]
	scheduled.clear()
	result_panel.visible = false
	for p in projectiles:
		p["spr"].queue_free()
	projectiles.clear()
	for f in fighters + supports:
		f["hp"] = FIGHTER_HP
		f["busy"] = false
		f["ko_until"] = -1.0
		f["shield_until"] = -1.0
		f["cooldown_until"] = 0.0
		f["attack_count"] = 0
		f["move"] = null
		f["dmg_dealt"] = 0
		f["kos"] = 0
		f["was_ko"] = false
		f["buff"] = false
		f["wrap"].position = Vector2(
			CRYSTAL_X[f["team"]] + f["dir"] * 175.0, f["home"].y)
		f["rig"].weapon_sprite.visible = true
		f["rig"].play_anim("idle")
		_update_hp_bar(f)
	var music := get_node_or_null("Music") as AudioStreamPlayer
	if music and frames_dir == "":
		music.stream = load("res://assets/audio/music_party_loop.wav")
		music.play()
	_start_phase(0)

# ---------- bridge WebSocket (PC) / status demo web ----------

func _bridge_now() -> float:
	return Time.get_ticks_msec() / 1000.0

func _setup_bridge() -> void:
	if is_web:
		_update_bridge_status()
		return
	if not bridge_enabled:
		_update_bridge_status()
		return
	_bridge_connect()

func _update_bridge_status() -> void:
	if bridge_status_label == null:
		return
	if is_web:
		bridge_status_label.text = "DEMO WEB — bridge nonaktif, LIVE di PC"
		return
	if not bridge_enabled:
		bridge_status_label.text = "Bridge: nonaktif — demo AI"
		return
	var tik := ""
	if tikfinity_status != "":
		tik = " • TikFinity: " + tikfinity_status
	if bridge_connected:
		bridge_status_label.text = "Bridge: tersambung" + tik
	elif bridge_ws != null:
		bridge_status_label.text = "Bridge: menyambung..." + tik
	else:
		bridge_status_label.text = "Bridge: putus, menyambung ulang..." + tik

func _bridge_connect() -> void:
	bridge_ws = WebSocketPeer.new()
	bridge_hello_sent = false
	var err := bridge_ws.connect_to_url(bridge_url)
	if err != OK:
		bridge_ws = null
		_bridge_schedule_reconnect()
		return
	_update_bridge_status()

func _bridge_schedule_reconnect() -> void:
	bridge_connected = false
	bridge_hello_sent = false
	bridge_next_try = _bridge_now() + bridge_backoff
	bridge_backoff = minf(bridge_backoff * 2.0, 10.0)
	_update_bridge_status()

func _poll_bridge() -> void:
	if is_web or not bridge_enabled:
		return
	if bridge_ws == null:
		if bridge_next_try > 0.0 and _bridge_now() >= bridge_next_try:
			bridge_next_try = 0.0
			_bridge_connect()
		return
	bridge_ws.poll()
	match bridge_ws.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not bridge_hello_sent:
				bridge_hello_sent = true
				bridge_connected = true
				bridge_backoff = 2.0
				_send_bridge_envelope("HELLO",
					{"client": "godot", "client_version": "battle-5lane"})
				_update_bridge_status()
				print("BRIDGE tersambung ", bridge_url)
			while bridge_ws != null \
					and bridge_ws.get_available_packet_count() > 0:
				var pkt := bridge_ws.get_packet()
				_handle_bridge_message(pkt.get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			print("BRIDGE putus code=", bridge_ws.get_close_code(),
				" reason=", bridge_ws.get_close_reason())
			bridge_ws = null
			_bridge_schedule_reconnect()
		_:
			pass

func _send_bridge_envelope(event_type: String, payload: Dictionary,
		event_id := "") -> void:
	if bridge_ws == null \
			or bridge_ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return
	bridge_event_seq += 1
	var eid := event_id
	if eid == "":
		eid = "godot-%d-%d" % [Time.get_ticks_msec(), bridge_event_seq]
	var envelope := {
		"protocol_version": "1.0",
		"event_id": eid,
		"event_type": event_type,
		"timestamp": Time.get_datetime_string_from_system(true) + "Z",
		"payload": payload,
	}
	bridge_ws.send_text(JSON.stringify(envelope))

func _p_str(p: Dictionary, key: String) -> String:
	var v: Variant = p.get(key, "")
	return "" if v == null else str(v)

func _p_int(p: Dictionary, key: String, fallback: int) -> int:
	var v: Variant = p.get(key, null)
	if v == null:
		return fallback
	if typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT:
		return int(v)
	if typeof(v) == TYPE_STRING and (v as String).is_valid_int():
		return int(v)
	return fallback

func _parse_team(p: Dictionary) -> int:
	# 0 merah, 1 biru, -1 tidak disebut/tidak dikenal.
	var v: Variant = p.get("team", null)
	if typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT:
		return clampi(int(v), 0, 1)
	match str(v).strip_edges().to_upper():
		"RED", "MERAH", "0":
			return 0
		"BLUE", "BIRU", "1":
			return 1
	return -1

func _status_text(v: Variant) -> String:
	if v == null:
		return ""
	if typeof(v) == TYPE_DICTIONARY:
		var d: Dictionary = v
		for key in ["state", "status", "connection", "connected"]:
			if d.has(key):
				return str(d[key])
		return ""
	return str(v)

func _apply_tikfinity_status(p: Dictionary) -> void:
	if p.has("tikfinity_status"):
		var s := _status_text(p["tikfinity_status"])
		if s != "":
			tikfinity_status = s
			_update_bridge_status()

func _handle_bridge_message(text: String) -> void:
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	var envelope: Dictionary = parsed
	var event_type := _p_str(envelope, "event_type").to_upper()
	var payload: Dictionary = {}
	if typeof(envelope.get("payload", null)) == TYPE_DICTIONARY:
		payload = envelope["payload"]
	match event_type:
		"WELCOME", "MATCH_STATE":
			_apply_tikfinity_status(payload)
			_apply_battle_players_snapshot(payload)
			_update_bridge_status()
		"BATTLE_PLAYER_JOIN":
			if _apply_battle_player(payload):
				_banner("%s masuk jalur %d!" % [
					_p_str(payload, "username"),
					clampi(_p_int(payload, "lane", 0), 0, 4) + 1],
					Color(1, 0.9, 0.3), true)
			_sfx("sfx_join_pop.wav", -10)
		"BATTLE_COMMAND":
			_handle_bridge_command(payload)
		"BATTLE_GIFT":
			_handle_bridge_gift(payload)
		"BATTLE_LIKE":
			_handle_bridge_like(payload)
		"SYSTEM_NOTICE":
			_apply_tikfinity_status(payload)
			var msg := _p_str(payload, "message")
			if msg != "":
				_banner(msg, Color(0.85, 0.92, 1), true)
		"PING":
			_send_bridge_envelope("PONG", {}, _p_str(envelope, "event_id"))
		_:
			pass

func _apply_battle_players_snapshot(payload: Dictionary) -> void:
	var players: Variant = payload.get("battle_players", null)
	if typeof(players) != TYPE_ARRAY and typeof(payload.get("state", null)) == TYPE_DICTIONARY:
		players = (payload["state"] as Dictionary).get("battle_players", null)
	if typeof(players) != TYPE_ARRAY:
		return
	for entry in players:
		if typeof(entry) == TYPE_DICTIONARY:
			_apply_battle_player(entry)

func _slot_fighter(team: int, lane: int, slot: String) -> Dictionary:
	var pool: Array = supports if slot.to_lower() == "support" else fighters
	return pool[clampi(lane, 0, 4) * 2 + clampi(team, 0, 1)]

func _apply_battle_player(p: Dictionary) -> bool:
	# True bila slot berubah (pemain baru / ganti orang / ganti nama).
	var team := _parse_team(p)
	var username := _p_str(p, "username").strip_edges()
	if team < 0 or username == "":
		return false
	var lane := clampi(_p_int(p, "lane", 0), 0, 4)
	var f := _slot_fighter(team, lane, _p_str(p, "slot"))
	var user_id := _p_str(p, "user_id")
	var changed: bool = not f["real"] or f["name"] != username \
		or (user_id != "" and f["user_id"] != user_id)
	f["name"] = username
	if user_id != "":
		f["user_id"] = user_id
	f["real"] = true
	var shown := username
	var max_len := 18 if f["support"] else 14
	if shown.length() > max_len:
		shown = shown.left(max_len - 1) + "…"
	(f["name_label"] as Label).text = "★" + shown
	(f["name_label"] as Label).add_theme_color_override(
		"font_color", Color(1, 0.9, 0.35))
	return changed

func _find_real_fighter(p: Dictionary) -> Dictionary:
	var user_id := _p_str(p, "user_id")
	if user_id != "":
		for f in fighters + supports:
			if f["real"] and f["user_id"] == user_id:
				return f
	var team := _parse_team(p)
	if team >= 0:
		return _slot_fighter(team, _p_int(p, "lane", 0), _p_str(p, "slot"))
	return {}

func _handle_bridge_command(p: Dictionary) -> void:
	var f := _find_real_fighter(p)
	if f.is_empty():
		return
	# Perintah datang sebelum JOIN tercatat: tandai slotnya sekalian.
	if not f["real"] and _p_str(p, "username") != "":
		_apply_battle_player(p)
	var command := _p_str(p, "command").strip_edges().to_upper()
	if _phase_id() == "masuk":
		_banner("%s siap di jalur %d! Komen SERANG pas duel mulai ya" % [
			f["name"], int(f["lane"]) + 1], Color(1, 0.9, 0.3), true)
		return
	if not _can_fight():
		_banner("%s, tunggu ronde berikutnya ya" % f["name"],
			Color(0.85, 0.92, 1))
		return
	# _attack/_tahan sendiri yang menghormati busy/cooldown/KO.
	match command:
		"SERANG":
			_attack(f)
		"TAHAN":
			_tahan(f, true)

func _prank_burst(center: Vector2, effect: String, tier: int) -> void:
	# Prank visual saja. Fungsi ini TIDAK menyentuh HP/KO/kristal.
	var count := 18 + clampi(tier, 1, 4) * 8
	match effect:
		"foam":
			_spawn_particles(center, Color(0.95, 0.98, 1), count)
			_spawn_particles(center, Color(0.65, 0.85, 1), count / 2)
			_floater(center + Vector2(0, -70), "BUSA!", Color(0.85, 0.95, 1), 46)
		"sticky_net":
			_spawn_particles(center, Color(0.9, 0.9, 0.85), count)
			_spawn_particles(center, Color(0.6, 0.65, 0.6), count / 2)
			_floater(center + Vector2(0, -70), "JARING LENGKET!",
				Color(0.95, 0.95, 0.8), 40)
		"chaos":
			for c in [Color(1, 0.35, 0.3), Color(1, 0.85, 0.3),
					Color(0.5, 0.9, 1), Color(0.7, 1, 0.5)]:
				_spawn_particles(center, c, count / 2)
			_floater(center + Vector2(0, -70), "CHAOS!", Color(1, 0.7, 0.4), 50)
		_:  # tomato_rain + efek tak dikenal
			for i in 5:
				_spawn_particles(center + Vector2(rng.randf_range(-95, 95),
					rng.randf_range(-150, -60)), Color(1, 0.35, 0.3), count / 3)
			_floater(center + Vector2(0, -70), "TOMAT!", Color(1, 0.55, 0.45), 46)

func _handle_bridge_gift(p: Dictionary) -> void:
	# Gift = intervensi komedi, bukan kemenangan: tanpa damage/KO/score.
	var effect := _p_str(p, "effect").strip_edges().to_lower()
	if effect == "":
		effect = "tomato_rain"
	var tier := clampi(_p_int(p, "tier", 1), 1, 4)
	var sender_team := _parse_team(p)
	var lane := _p_int(p, "lane", -1)
	var target: Dictionary
	if sender_team >= 0 and lane >= 0:
		target = fighters[clampi(lane, 0, 4) * 2 + (1 - sender_team)]
	elif sender_team >= 0:
		target = fighters[rng.randi() % 5 * 2 + (1 - sender_team)]
	else:
		target = fighters[rng.randi() % fighters.size()]
	_prank_burst((target["wrap"] as Node2D).position + Vector2(0, -110),
		effect, tier)
	if tier >= 4:
		shake_t = maxf(shake_t, 0.25)
	var gift_label := _p_str(p, "gift_label")
	if gift_label == "":
		gift_label = effect.replace("_", " ")
	var username := _p_str(p, "username")
	var extra := " (gift baru!)" if bool(p.get("unknown_gift", false)) else ""
	_banner("GIFT %s dari %s%s — prank ke %s, tanpa damage!" % [
		gift_label, username if username != "" else "penonton", extra,
		target["name"]], Color(1, 0.75, 0.5), true)
	match effect:
		"foam":
			_sfx("sfx_prank_foam_explosion.wav", -10)
		"sticky_net":
			_sfx("sfx_prank_sticky_net.wav", -10)
		"chaos":
			_sfx("sfx_chaos.wav", -10)
		_:
			_sfx("sfx_prank_tomato_rain.wav", -10)

func _handle_bridge_like(p: Dictionary) -> void:
	if p.has("total"):
		like_count = maxi(0, _p_int(p, "total", like_count))
	elif p.has("count"):
		like_count += maxi(0, _p_int(p, "count", 0))
	if bool(p.get("chaos", false)):
		# Hujan tomat semua jalur, tetap tanpa damage.
		for lane in 5:
			_prank_burst(Vector2(540, LANE_Y[lane] - 110), "tomato_rain", 2)
		_banner("LIKE CHAOS! Hujan tomat semua jalur!",
			Color(1, 0.7, 0.6), true)
		_sfx("sfx_prank_tomato_rain.wav", -10)

# ---------- loop ----------

func _process(delta: float) -> void:
	_poll_bridge()
	fps_samples.append(Engine.get_frames_per_second())
	if hitstop > 0:
		hitstop -= delta
		_capture_frame()
		return
	clock += delta
	if not round_over or _phase_id() == "hasil":
		phase_left -= delta
		if phase_left <= 0 and phase_idx < PHASES.size() - 1:
			_start_phase(phase_idx + 1)
	var due := scheduled.filter(func(s): return s["time"] <= clock)
	scheduled = scheduled.filter(func(s): return s["time"] > clock)
	for s in due:
		s["fn"].call()
	for f in fighters + supports:
		if f["move"] != null:
			var m: Dictionary = f["move"]
			m["t"] += delta
			var t: float = clampf(m["t"] / m["dur"], 0, 1)
			f["wrap"].position = m["from"].lerp(m["to"], t * t * (3 - 2 * t))
			if t >= 1.0:
				f["move"] = null
				m["on_done"].call()
		# Label nama tidak keluar layar / tidak menabrak kristal.
		var base_lx := -110.0 if f["support"] else (-155.0 if f["team"] == 0 else 15.0)
		f["name_label"].position.x = clampf(base_lx,
			-f["wrap"].position.x + 8.0,
			1080.0 - f["wrap"].position.x - f["name_label"].size.x - 8.0)
		var target_scale := Vector2(4.2, 5.2) if _shield_active(f) else Vector2.ZERO
		f["rig"].bubble.scale = f["rig"].bubble.scale.lerp(target_scale, delta * 14)
	for p in projectiles.duplicate():
		p["t"] += delta
		var t: float = clampf(p["t"] / p["dur"], 0, 1)
		p["spr"].position = p["from"].lerp(p["to"], t)
		p["spr"].rotation += delta * 13.0
		if t >= 1.0:
			projectiles.erase(p)
			p["spr"].queue_free()
			var f: Dictionary = p["fighter"]
			if f["def"]["mode"] == "shield":
				f["rig"].weapon_sprite.visible = true
			_land_hit(f, p["to_boss"], p["target_crystal"],
				rng.randi_range(8, 12) if f["support"] else rng.randi_range(15, 20),
				f["def"]["kind"])
	for fl in floaters.duplicate():
		fl["t"] += delta
		fl["label"].position.y -= delta * 85
		fl["label"].modulate.a = clampf(1.15 - fl["t"], 0, 1)
		if fl["t"] > 1.05:
			floaters.erase(fl)
			fl["label"].queue_free()
	for p in particles.duplicate():
		p["t"] += delta * 1.4
		p["vel"].y += 520.0 * delta
		p["pos"] += p["vel"] * delta
		if p["t"] > 1.0:
			particles.erase(p)
	if demo and _can_fight():
		for f in fighters + supports:
			if clock >= f["ai_next"]:
				f["ai_next"] = clock + (rng.randf_range(2.6, 4.2) if f["support"]
					else rng.randf_range(1.7, 2.9))
				_ai_fighter(f)
	if _phase_id() == "chaos" and boss_active and not boss_dead:
		if clock >= boss_next_blast:
			boss_next_blast = clock + 3.2
			_boss_blast()
		if clock >= chaos_next_gift:
			chaos_next_gift = clock + 2.6
			_chaos_gift()
		if not bridge_connected:
			like_count += int(delta * 22)
	# HUD
	var shown_left: float = maxf(0.0, phase_left / phase_scale)
	timer_label.text = "%d:%02d" % [int(shown_left) / 60, int(shown_left) % 60]
	hud_crystal_labels[0].text = "KRISTAL MERAH %d" % crystal_hp[0]
	hud_crystal_labels[1].text = "%d KRISTAL BIRU" % crystal_hp[1]
	like_label.text = "♥ %d" % like_count if like_count > 0 else ""
	if clock > banner_until and banner_label.text != "":
		banner_label.text = ""
	for team in 2:
		crystal_flash[team] = maxf(0, crystal_flash[team] - delta)
	boss_flash = maxf(0, boss_flash - delta)
	boss_node.visible = boss_active and not boss_dead
	if boss_node.visible:
		boss_node.position = _boss_pos()
		boss_node.queue_redraw()
		boss_label.text = "BOSS DOOM %d" % boss_hp
		objective_label.visible = false
	else:
		boss_label.text = ""
		objective_label.visible = true
	shake_t = maxf(0, shake_t - delta)
	queue_redraw()
	_capture_frame()
	if _phase_id() == "hasil" and phase_left < PHASES[4]["dur"] * phase_scale - 2.2:
		_report_and_quit()
	if clock > 220.0:
		_report_and_quit()

func _report_and_quit() -> void:
	if frames_dir == "" and not smoke:
		return
	var avg := 0.0
	for s in fps_samples:
		avg += s
	avg = avg / maxf(1.0, fps_samples.size())
	print("BATTLE5_DONE winner=%d crystal=%s boss_hp=%d frames=%d avg_fps=%.1f" %
		[winner, crystal_hp, boss_hp, frame_count, avg])
	get_tree().quit()

func _capture_frame() -> void:
	if frames_dir == "":
		return
	frame_count += 1
	var img := get_viewport().get_texture().get_image()
	img.resize(540, 960)
	img.save_png("%s/frame_%04d.png" % [frames_dir, frame_count])

func _shot(name: String) -> void:
	if shots_dir == "" or shots_taken.has(name):
		return
	shots_taken[name] = true
	await get_tree().process_frame
	await get_tree().process_frame
	await get_tree().create_timer(0.9).timeout
	var img := get_viewport().get_texture().get_image()
	img.save_png("%s/%s.png" % [shots_dir, name])
	print("SHOT ", name)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match (event as InputEventKey).keycode:
			KEY_A: demo = false; _team_attack(0)
			KEY_S: demo = false; _team_tahan(0)
			KEY_K: demo = false; _team_attack(1)
			KEY_L: demo = false; _team_tahan(1)
			KEY_D: demo = not demo
			KEY_H: host_panel.visible = not host_panel.visible
			KEY_R: _reset_round()
