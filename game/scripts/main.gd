extends Node2D
## TROLL WARS — Godot 4.4 match renderer (Phase 2-3).
##
## SINGLE SOURCE OF TRUTH: the Node bridge MatchEngine
## (bridge/src/match.js) owns state machine timing, registry, rivalry,
## scoring 30/30/25/15, voting, counter window and revenge rights.
## This script renders: arena, formation (max 24, 12/team),
## 12 prank visuals, gift tier effects, like meter, voting, leaderboard,
## result screen, and mirrors the phase timer HUD from MATCH_STATE.
## Protocol "1.0" ws://127.0.0.1:8765 (docs/11); payloads only gained fields.
##
## Speed: TW_SPEED env or --tw-speed=N (same value as bridge TW_SPEED for
## smoke tests; scales effect/banner durations here, phase timing is the
## bridge's). Bridge URL: TW_BRIDGE_URL env or --tw-url=ws://...
## Audio: diegetic SFX + non-diegetic music/announcer (docs/06 9.4),
## mute tombol/key M. Challenge: TEBAK KATA KILAT panel petunjuk.
## Smoke: --tw-smoke [--tw-screenshot=/abs/path.png] quits 0 after a full
## match reaches RESULT with 12+ players, 12 pranks, counter, revenge,
## votes, gift tiers 1-4 and Community Chaos; prints SMOKE_OK.

const PROTOCOL_VERSION := "1.0"
const CLIENT_VERSION := "0.2.0"
const CANVAS := Vector2(1080.0, 1920.0)
const ACK_TYPES := ["PLAYER_JOIN", "PLAYER_LEAVE", "TEAM_SELECT", "PRANK_TRIGGER",
	"COUNTER_TRIGGER", "REVENGE_TRIGGER", "GIFT_EFFECT", "COMMUNITY_CHAOS",
	"VOTE_CAST", "MATCH_STATE", "SCORE_UPDATE", "RESULT"]
const BACKOFF_SECONDS := [1.0, 2.0, 4.0, 8.0, 15.0]
const MAX_ACTIVE_EFFECTS := 12
const SPRITE_HEIGHT := 132.0
# Durations mirror config/pranks.json.
const PRANK_DURATIONS := {
	"GIANT_HEAD": 6.0, "TINY_BODY": 6.0, "CLOWN_TRANSFORM": 8.0,
	"SLIPPERY_FLOOR": 5.0, "TOMATO_RAIN": 5.0, "FOAM_EXPLOSION": 4.0,
	"STICKY_NET": 5.0, "WIND_BLAST": 3.0, "GRAVITY_FLIP": 5.0,
	"FUNNY_FACE": 5.0, "SILLY_DANCE": 6.0, "REVERSE_CONTROL": 6.0,
}
const PRANK_NAMES := {
	"GIANT_HEAD": "KEPALA RAKSASA", "TINY_BODY": "BADAN MINI",
	"CLOWN_TRANSFORM": "JADI BADUT", "SLIPPERY_FLOOR": "LANTAI LICIN",
	"TOMATO_RAIN": "HUJAN TOMAT", "FOAM_EXPLOSION": "LEDAKAN BUSA",
	"STICKY_NET": "JARING LENGKET", "WIND_BLAST": "HEMBUSAN ANGIN",
	"GRAVITY_FLIP": "GRAVITASI TERBALIK", "FUNNY_FACE": "MUKA LUCU",
	"SILLY_DANCE": "JOGET KONYOL", "REVERSE_CONTROL": "KONTROL TERBALIK",
}
# Fase = tujuan dalam bahasa bayi (keputusan Sean 27 Des 2026: HUD harus
# mengajarkan sendiri; satu instruksi utama besar per momen).
const PHASE_TITLES := {
	"BOOT": "BOOT", "CONNECTING": "MENGHUBUNGKAN...", "IDLE": "MENUNGGU MATCH",
	"CHALLENGE": "RONDE 1: TEBAK KATA", "JOIN": "MASUK ARENA",
	"MATCH": "RONDE 2: SERANG LAWANMU", "REVENGE": "RONDE 3: BALAS DENDAM",
	"FINAL_CHAOS": "FINAL: CHAOS", "RESULT": "HASIL",
	"RECONNECTING": "MENYAMBUNG ULANG...", "ERROR": "ERROR",
}
const PHASE_PROMPTS := {
	"CHALLENGE": "TEBAK KATANYA! KETIK JAWABAN DI KOMEN",
	"JOIN": "KOMEN \"JOIN\" BUAT MAIN!",
	"MATCH": "KOMEN \"TROLL\" BUAT SERANG LAWANMU!\nDukung jagoanmu: VOTE + nama pemain",
	"REVENGE": "KOMEN \"REVENGE\" BUAT BALAS!",
	"FINAL_CHAOS": "CHAOS! SPAM \"TROLL\" + TAP LIKE!",
	"RESULT": "PEMENANGNYA DI ATAS!",
	"IDLE": "Match mulai otomatis, siap-siap JOIN!",
}
const CHAR_NAMES := {
	"RED1": "Iron Man", "RED2": "Thor", "RED3": "Hulk", "RED4": "Black Widow",
	"BLUE1": "Captain America", "BLUE2": "Spider-Man",
	"BLUE3": "Doctor Strange", "BLUE4": "Black Panther",
}

enum State { BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR }

var state: State = State.BOOT
var peer: WebSocketPeer = null
var bridge_url := "ws://127.0.0.1:8765"
var speed := 1.0
var server_speed := 1.0 # authoritative, from MATCH_STATE payload
var hello_sent := false
var ever_connected := false
var reconnect_attempt := 0
var reconnect_timer := -1.0
var event_counter := 0
var applied_ids: Dictionary = {}
var players: Dictionary = {} # user_id -> entry dict (see _spawn_player)
var rivalry: Array = [] # [{red_user_id, blue_user_id, ...}]
var round_no := 0
var timer_left := 0.0 # real seconds, from MATCH_STATE seconds_left
var timer_total := 1.0
var elapsed := 0.0
var banner_timer := 0.0
var shake_time := 0.0
var effect_seq: Array = [] # [{user_id, prank}] oldest first, cap MAX_ACTIVE_EFFECTS
var team_scores := {"RED": 0.0, "BLUE": 0.0}
var queued_count := 0

# Smoke stats
var smoke_mode := false
var smoke_elapsed := 0.0
var smoke_timeout := 90.0
var screenshot_path := ""
var result_seen := false
var result_frames := 0
var stat_joins := 0
var stat_pranks: Dictionary = {}
var stat_gift_tiers: Dictionary = {}
var stat_counters := 0
var stat_revenges := 0
var stat_votes := 0
var stat_chaos := 0
var stat_challenge_correct := 0
var winner_name := ""

var world_root: Node2D
var players_root: Node2D
var fx_root: Node2D
var confetti: CPUParticles2D
var phase_label: Label
var prompt_label: Label
var timer_label: Label
var timer_bar_fg: ColorRect
var round_label: Label
var conn_label: Label
var banner_panel: ColorRect
var banner_label: Label
var red_score_label: Label
var blue_score_label: Label
var red_bar_fg: ColorRect
var blue_bar_fg: ColorRect
var leaderboard_label: Label
var vote_label: Label
var like_label: Label
var like_bar_fg: ColorRect
var result_panel: ColorRect
var result_title: Label
var result_winner: Label
var result_team: Label
var result_lines: Label
var challenge_panel: ColorRect
var challenge_label: Label
var mute_button: Button

# --- Audio diegetic + non-diegetic (docs/06 9.4, bridge/src/audio.js) ---
# Diegetic: SFX prank/kerumunan/gift/chaos dari assets/audio/*.wav hasil
# sintesis prosedural orisinal (tools/generate-audio.py). Non-diegetic:
# musik latar loop + announcer TTS Bahasa Indonesia (DisplayServer),
# fallback banner bila TTS tidak tersedia. Satu suara utama per momen:
# announcer/SFX besar men-duck musik, SFX sejenis kena cooldown.
var sfx_streams: Dictionary = {}
var sfx_players: Array = []
var music_player: AudioStreamPlayer
var music_current := ""
var muted := false
var sfx_last_at: Dictionary = {}
var announcer_voice := ""
var announcer_last_at := -99.0
var mock_last_at := -99.0
var mock_last_name := ""
var mock_last_name_at := -99.0
var last_countdown := 99
var prev_state_name := ""
const SFX_NAMES := ["sfx_crowd_cheer", "sfx_crowd_oooh", "sfx_gift_in",
	"sfx_chaos", "sfx_counter_sting", "sfx_revenge_sting", "sfx_join_pop",
	"sfx_vote_pop", "sfx_challenge_correct", "sfx_countdown_beep",
	"sfx_phase_sting", "jingle_winner"]
const MOCK_LINES := [
	"Waduh, %s kena %s! Avatarnya langsung kacau!",
	"Aduh %s, %s itu nempel banget di avatar kamu!",
	"%s pasrah kena %s, penonton ngakak!",
	"Baru juga santai, %s sudah kena %s!",
]


## Procedural prank overlays drawn over a player sprite (no extra assets).
class FxDrawer:
	extends Node2D
	var mode := ""
	var t := 0.0

	func _process(delta: float) -> void:
		t += delta
		if mode != "":
			queue_redraw()

	func _draw() -> void:
		match mode:
			"CLOWN_TRANSFORM":
				var wig := [Color(0.95, 0.25, 0.25), Color(1, 0.8, 0.2), Color(0.3, 0.6, 1),
					Color(0.4, 0.9, 0.4), Color(0.95, 0.4, 0.9)]
				for i in range(7):
					var a := PI * (0.08 + 0.14 * i)
					draw_circle(Vector2(cos(a) * -34.0, -62.0 - sin(a) * 22.0), 15.0, wig[i % wig.size()])
				draw_circle(Vector2(0, -42), 11.0, Color(0.92, 0.12, 0.12)) # nose
				draw_colored_polygon(PackedVector2Array([Vector2(0, -8), Vector2(-26, -18), Vector2(-26, 2)]), Color(0.9, 0.2, 0.5))
				draw_colored_polygon(PackedVector2Array([Vector2(0, -8), Vector2(26, -18), Vector2(26, 2)]), Color(0.9, 0.2, 0.5))
			"TOMATO_RAIN":
				var splats := [Vector2(-12, -48), Vector2(14, -38), Vector2(0, -20), Vector2(-18, 6), Vector2(16, 22)]
				for s in splats:
					draw_circle(s, 13.0, Color(0.85, 0.16, 0.12, 0.92))
					draw_circle(s + Vector2(8, 6), 7.0, Color(0.85, 0.16, 0.12, 0.85))
					draw_line(s + Vector2(0, 10), s + Vector2(0, 26), Color(0.85, 0.16, 0.12, 0.8), 4.0)
				for i in range(5): # falling tomatoes
					var x := -44.0 + i * 22.0
					var y := -170.0 + fmod(t * 260.0 + i * 47.0, 190.0)
					draw_circle(Vector2(x, y), 9.0, Color(0.9, 0.2, 0.15))
					draw_circle(Vector2(x, y - 8), 4.0, Color(0.3, 0.7, 0.3))
			"FOAM_EXPLOSION":
				var foam := [Color(1, 1, 1, 0.95), Color(0.85, 0.95, 1, 0.95), Color(0.75, 0.9, 1, 0.9)]
				for i in range(18):
					var a := i * 2.39996 # golden angle scatter
					var r := 10.0 + fmod(i * 13.0, 40.0)
					var pos := Vector2(cos(a) * r * 0.8, -14.0 + sin(a) * r * 1.15)
					var rad := 10.0 + 4.0 * sin(t * 5.0 + i)
					draw_circle(pos, rad, foam[i % foam.size()])
			"STICKY_NET":
				var net := Color(0.95, 0.95, 0.9, 0.9)
				for i in range(-4, 5):
					draw_line(Vector2(i * 16 - 30, -92), Vector2(i * 16 + 30, 78), net, 2.5)
					draw_line(Vector2(i * 16 + 30, -92), Vector2(i * 16 - 30, 78), net, 2.5)
				draw_rect(Rect2(-58, -94, 116, 174), Color(0.9, 0.85, 0.6), false, 4.0)
			"FUNNY_FACE":
				draw_circle(Vector2(-14, -50), 11.0, Color.WHITE)
				draw_circle(Vector2(14, -50), 11.0, Color.WHITE)
				var look := Vector2(sin(t * 7.0) * 5.0, cos(t * 9.0) * 4.0)
				draw_circle(Vector2(-14, -50) + look, 5.0, Color(0.1, 0.1, 0.1))
				draw_circle(Vector2(14, -50) + look, 5.0, Color(0.1, 0.1, 0.1))
				draw_line(Vector2(-26, -66), Vector2(-4, -60), Color(0.15, 0.1, 0.05), 5.0)
				draw_line(Vector2(26, -66), Vector2(4, -60), Color(0.15, 0.1, 0.05), 5.0)
				draw_rect(Rect2(-9, -30, 18, 26), Color(0.98, 0.45, 0.6)) # tongue
				draw_line(Vector2(0, -30), Vector2(0, -6), Color(0.85, 0.3, 0.45), 3.0)
			"SLIPPERY_FLOOR":
				draw_set_transform(Vector2(0, 74), 0.0, Vector2(1.0, 0.32))
				draw_circle(Vector2.ZERO, 58.0, Color(0.55, 0.85, 1, 0.55))
				draw_circle(Vector2(-18, 0), 30.0, Color(0.8, 0.95, 1, 0.6))
				draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			"WIND_BLAST":
				for i in range(6):
					var y := -70.0 + i * 24.0
					var x := -90.0 + fmod(t * 420.0 + i * 60.0, 180.0)
					draw_line(Vector2(x, y), Vector2(x + 46, y), Color(0.85, 0.95, 1, 0.85), 5.0)
			"REVERSE_CONTROL":
				var c := Color(0.75, 0.45, 1)
				draw_line(Vector2(-38, -96), Vector2(38, -96), c, 6.0)
				draw_colored_polygon(PackedVector2Array([Vector2(-52, -96), Vector2(-34, -106), Vector2(-34, -86)]), c)
				draw_colored_polygon(PackedVector2Array([Vector2(52, -96), Vector2(34, -106), Vector2(34, -86)]), c)
			"SILLY_DANCE":
				for i in range(3):
					var pos := Vector2(-46.0 + i * 46.0, -104.0 + sin(t * 6.0 + i * 2.1) * 12.0)
					draw_circle(pos, 8.0, Color(1, 0.85, 0.3))
					draw_line(pos + Vector2(7, -2), pos + Vector2(7, -26), Color(1, 0.85, 0.3), 4.0)
					draw_line(pos + Vector2(7, -26), pos + Vector2(20, -20), Color(1, 0.85, 0.3), 4.0)
			"GRAVITY_FLIP":
				for i in range(3):
					var x := -36.0 + i * 36.0
					var y := 96.0 - fmod(t * 160.0 + i * 40.0, 60.0)
					draw_line(Vector2(x, y), Vector2(x, y - 26), Color(0.7, 0.9, 1, 0.9), 5.0)
					draw_colored_polygon(PackedVector2Array([Vector2(x, y - 40), Vector2(x - 9, y - 24), Vector2(x + 9, y - 24)]), Color(0.7, 0.9, 1, 0.9))


func _ready() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg == "--tw-smoke":
			smoke_mode = true
		elif arg.begins_with("--tw-screenshot="):
			screenshot_path = arg.trim_prefix("--tw-screenshot=")
		elif arg.begins_with("--tw-speed="):
			speed = maxf(0.1, arg.trim_prefix("--tw-speed=").to_float())
		elif arg.begins_with("--tw-url="):
			bridge_url = arg.trim_prefix("--tw-url=")
		elif arg.begins_with("--tw-smoke-timeout="):
			smoke_timeout = maxf(5.0, arg.trim_prefix("--tw-smoke-timeout=").to_float())
	if OS.has_environment("TW_SPEED"):
		speed = maxf(0.1, OS.get_environment("TW_SPEED").to_float())
	if OS.has_environment("TW_BRIDGE_URL"):
		bridge_url = OS.get_environment("TW_BRIDGE_URL")
	print("TW_BOOT speed=", speed, " url=", bridge_url, " smoke=", smoke_mode)
	_build_scene()
	_build_audio()
	_set_state(State.CONNECTING)
	_connect_to_bridge()


func _build_scene() -> void:
	world_root = Node2D.new()
	add_child(world_root)
	var bg := ColorRect.new()
	bg.color = Color(0.04, 0.04, 0.09)
	bg.size = CANVAS
	world_root.add_child(bg)
	var arena_tex: Texture2D = load("res://assets/arena.jpg")
	if arena_tex != null:
		var arena := Sprite2D.new()
		arena.texture = arena_tex
		var tex_size := arena_tex.get_size()
		arena.scale = Vector2.ONE * maxf(CANVAS.x / tex_size.x, CANVAS.y / tex_size.y)
		arena.position = CANVAS * 0.5
		world_root.add_child(arena)
		var shade := ColorRect.new()
		shade.color = Color(0.02, 0.02, 0.08, 0.38)
		shade.size = CANVAS
		world_root.add_child(shade)
	else:
		push_warning("arena.jpg failed to load; plain background")
	# Center divider RED | BLUE
	var divider := ColorRect.new()
	divider.color = Color(1, 1, 1, 0.35)
	divider.position = Vector2(CANVAS.x * 0.5 - 2, 540)
	divider.size = Vector2(4, 940)
	world_root.add_child(divider)
	players_root = Node2D.new()
	world_root.add_child(players_root)
	fx_root = Node2D.new()
	world_root.add_child(fx_root)
	confetti = _make_confetti()
	fx_root.add_child(confetti)

	var ui := CanvasLayer.new()
	add_child(ui)
	var title := _make_label("PERANG PRANK AVENGERS", 58, Color(1.0, 0.85, 0.2))
	title.position = Vector2(0, 18)
	title.size = Vector2(CANVAS.x, 96)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(title)
	round_label = _make_label("", 34, Color.WHITE)
	round_label.position = Vector2(36, 140)
	round_label.size = Vector2(300, 48)
	ui.add_child(round_label)
	conn_label = _make_label("CONNECTING", 30, Color(0.7, 0.9, 1))
	conn_label.position = Vector2(CANVAS.x - 336, 140)
	conn_label.size = Vector2(300, 44)
	conn_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	ui.add_child(conn_label)
	var subtitle := _make_label("Troll lawanmu, jangan sampai kena balik!", 36, Color(1.0, 0.92, 0.6))
	subtitle.position = Vector2(0, 92)
	subtitle.size = Vector2(CANVAS.x, 48)
	subtitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(subtitle)
	phase_label = _make_label("BOOT", 46, Color.WHITE)
	phase_label.position = Vector2(0, 140)
	phase_label.size = Vector2(CANVAS.x, 58)
	phase_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(phase_label)
	var prompt_bg := ColorRect.new()
	prompt_bg.color = Color(0.62, 0.05, 0.16, 0.92)
	prompt_bg.position = Vector2(30, 200)
	prompt_bg.size = Vector2(CANVAS.x - 60, 118)
	ui.add_child(prompt_bg)
	prompt_label = _make_label("", 50, Color.WHITE)
	prompt_label.position = Vector2(40, 206)
	prompt_label.size = Vector2(CANVAS.x - 80, 108)
	prompt_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	prompt_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	ui.add_child(prompt_label)
	timer_label = _make_label("", 64, Color(1, 0.9, 0.4))
	timer_label.position = Vector2(0, 322)
	timer_label.size = Vector2(CANVAS.x, 78)
	timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(timer_label)
	var timer_bg := ColorRect.new()
	timer_bg.color = Color(0, 0, 0, 0.55)
	timer_bg.position = Vector2(140, 404)
	timer_bg.size = Vector2(CANVAS.x - 280, 20)
	ui.add_child(timer_bg)
	timer_bar_fg = ColorRect.new()
	timer_bar_fg.color = Color(1, 0.8, 0.25)
	timer_bar_fg.position = timer_bg.position
	timer_bar_fg.size = Vector2(0, 20)
	ui.add_child(timer_bar_fg)

	# Team score bars
	red_score_label = _make_label("RED 0.0", 40, Color(1, 0.5, 0.5))
	red_score_label.position = Vector2(40, 432)
	red_score_label.size = Vector2(460, 52)
	ui.add_child(red_score_label)
	blue_score_label = _make_label("BLUE 0.0", 40, Color(0.5, 0.75, 1))
	blue_score_label.position = Vector2(580, 432)
	blue_score_label.size = Vector2(460, 52)
	blue_score_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	ui.add_child(blue_score_label)
	var red_bg := ColorRect.new()
	red_bg.color = Color(0, 0, 0, 0.55)
	red_bg.position = Vector2(40, 488)
	red_bg.size = Vector2(460, 24)
	ui.add_child(red_bg)
	red_bar_fg = ColorRect.new()
	red_bar_fg.color = Color(0.9, 0.22, 0.2)
	red_bar_fg.position = red_bg.position
	red_bar_fg.size = Vector2(0, 24)
	ui.add_child(red_bar_fg)
	var blue_bg := ColorRect.new()
	blue_bg.color = Color(0, 0, 0, 0.55)
	blue_bg.position = Vector2(580, 488)
	blue_bg.size = Vector2(460, 24)
	ui.add_child(blue_bg)
	blue_bar_fg = ColorRect.new()
	blue_bar_fg.color = Color(0.12, 0.53, 0.9)
	blue_bar_fg.position = blue_bg.position
	blue_bar_fg.size = Vector2(0, 24)
	ui.add_child(blue_bar_fg)

	banner_panel = ColorRect.new()
	banner_panel.color = Color(0, 0, 0, 0.75)
	banner_panel.position = Vector2(40, 528)
	banner_panel.size = Vector2(CANVAS.x - 80, 84)
	banner_panel.visible = false
	ui.add_child(banner_panel)
	banner_label = _make_label("", 42, Color.WHITE)
	banner_label.position = Vector2(60, 542)
	banner_label.size = Vector2(CANVAS.x - 120, 60)
	banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_label.clip_text = true
	banner_label.visible = false
	ui.add_child(banner_label)

	# Leaderboard + voting panels
	var lb_panel := ColorRect.new()
	lb_panel.color = Color(0, 0, 0, 0.62)
	lb_panel.position = Vector2(36, 1488)
	lb_panel.size = Vector2(512, 252)
	ui.add_child(lb_panel)
	leaderboard_label = _make_label("LEADERBOARD\n-", 29, Color.WHITE)
	leaderboard_label.position = Vector2(56, 1500)
	leaderboard_label.size = Vector2(476, 232)
	ui.add_child(leaderboard_label)
	var vote_panel := ColorRect.new()
	vote_panel.color = Color(0, 0, 0, 0.62)
	vote_panel.position = Vector2(572, 1488)
	vote_panel.size = Vector2(472, 252)
	ui.add_child(vote_panel)
	vote_label = _make_label("VOTING\nKetik VOTE <nama>", 29, Color(1, 0.9, 0.6))
	vote_label.position = Vector2(592, 1500)
	vote_label.size = Vector2(436, 232)
	ui.add_child(vote_label)

	like_label = _make_label("LIKE 0 / 500 -> COMMUNITY CHAOS", 36, Color(1.0, 0.55, 0.75))
	like_label.position = Vector2(60, 1756)
	like_label.size = Vector2(CANVAS.x - 120, 48)
	like_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(like_label)
	var like_bg := ColorRect.new()
	like_bg.color = Color(0, 0, 0, 0.6)
	like_bg.position = Vector2(90, 1812)
	like_bg.size = Vector2(CANVAS.x - 180, 34)
	ui.add_child(like_bg)
	like_bar_fg = ColorRect.new()
	like_bar_fg.color = Color(1.0, 0.35, 0.6)
	like_bar_fg.position = like_bg.position
	like_bar_fg.size = Vector2(0, 34)
	ui.add_child(like_bar_fg)
	var weights := _make_label("Skor: Challenge 30% - Voting 30% - Counter 25% - Activity 15% - Gift = prank, bukan poin",
		25, Color(0.85, 0.85, 0.9))
	weights.position = Vector2(20, 1862)
	weights.size = Vector2(CANVAS.x - 40, 40)
	weights.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(weights)

	challenge_panel = ColorRect.new()
	challenge_panel.color = Color(0.1, 0.05, 0.3, 0.88)
	challenge_panel.position = Vector2(40, 528)
	challenge_panel.size = Vector2(CANVAS.x - 80, 96)
	challenge_panel.visible = false
	ui.add_child(challenge_panel)
	challenge_label = _make_label("", 36, Color(1, 0.95, 0.6))
	challenge_label.position = Vector2(60, 536)
	challenge_label.size = Vector2(CANVAS.x - 120, 84)
	challenge_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	challenge_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	challenge_label.visible = false
	ui.add_child(challenge_label)
	mute_button = Button.new()
	mute_button.text = "🔊"
	mute_button.position = Vector2(CANVAS.x - 116, 630)
	mute_button.size = Vector2(84, 60)
	mute_button.add_theme_font_size_override("font_size", 34)
	mute_button.pressed.connect(_toggle_mute)
	ui.add_child(mute_button)

	_build_result_overlay(ui)


func _build_audio() -> void:
	for prank_id in PRANK_DURATIONS.keys():
		_load_sfx("sfx_prank_" + str(prank_id).to_lower())
	for sfx_name in SFX_NAMES:
		_load_sfx(sfx_name)
	for i in range(10): # pool SFX, satu suara utama per momen dijaga cooldown
		var player := AudioStreamPlayer.new()
		add_child(player)
		sfx_players.append(player)
	music_player = AudioStreamPlayer.new()
	music_player.volume_db = -16.0
	add_child(music_player)
	# Announcer TTS Bahasa Indonesia bila tersedia; headless/smoke = banner.
	if not smoke_mode:
		var voices := DisplayServer.tts_get_voices_for_language("id")
		if voices.size() > 0:
			announcer_voice = voices[0]
	print("TW_AUDIO sfx=", sfx_streams.size(), " tts_id=", announcer_voice != "")


func _load_sfx(sfx_name: String) -> void:
	var path := "res://assets/audio/" + sfx_name + ".wav"
	if ResourceLoader.exists(path):
		sfx_streams[sfx_name] = load(path)
	else:
		push_warning("audio missing: " + path)


func _play_sfx(sfx_name: String, volume_db: float = -4.0, duck: bool = false) -> void:
	if muted or not sfx_streams.has(sfx_name):
		return
	if elapsed - float(sfx_last_at.get(sfx_name, -99.0)) < 0.35:
		return # cooldown SFX sejenis, anti tumpuk
	sfx_last_at[sfx_name] = elapsed
	for player_v in sfx_players:
		var player: AudioStreamPlayer = player_v
		if not player.playing:
			player.stream = sfx_streams[sfx_name]
			player.volume_db = volume_db
			player.pitch_scale = randf_range(0.96, 1.05)
			player.play()
			break
	if duck:
		_duck_music(1.4)


func _duck_music(seconds: float) -> void:
	if music_player == null or not music_player.playing:
		return
	var tween := create_tween()
	tween.tween_property(music_player, "volume_db", -30.0, 0.12)
	tween.tween_interval(seconds)
	tween.tween_property(music_player, "volume_db", -16.0, 0.5)


func _set_music(track: String) -> void:
	if music_current == track or music_player == null:
		return
	music_current = track
	var path := "res://assets/audio/" + track + ".wav"
	if not ResourceLoader.exists(path):
		push_warning("music missing: " + path)
		return
	var stream: AudioStream = load(path).duplicate()
	if stream is AudioStreamWAV:
		var wav := stream as AudioStreamWAV
		wav.loop_mode = AudioStreamWAV.LOOP_FORWARD
		wav.loop_begin = 0
		wav.loop_end = int(wav.get_length() * wav.mix_rate)
	music_player.stream = stream
	music_player.volume_db = -16.0
	if not muted:
		music_player.play()


func _announce(text: String, priority: int = 0) -> void:
	# Announcer non-diegetic santai; rate-limit agar tidak bertumpuk.
	# Prioritas 2 (fase/pemenang) selalu lewat, 0 (ejekan) paling mudah drop.
	if muted or text == "":
		return
	var gap := 0.8 if priority >= 2 else (2.5 if priority == 1 else 6.0)
	if elapsed - announcer_last_at < gap:
		return
	announcer_last_at = elapsed
	_duck_music(2.2)
	if announcer_voice != "" and not smoke_mode:
		if DisplayServer.tts_is_speaking() and priority < 2:
			return
		DisplayServer.tts_speak(text, announcer_voice, 80, 1.05, 1.08)
	# Tanpa TTS: banner yang sudah tampil adalah fallback-nya.


func _toggle_mute() -> void:
	muted = not muted
	AudioServer.set_bus_mute(0, muted)
	if mute_button != null:
		mute_button.text = "🔇" if muted else "🔊"
	if muted:
		DisplayServer.tts_stop()
	elif music_player != null and not music_player.playing and music_current != "":
		music_player.play()
	print("TW_MUTE ", muted)


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if (event as InputEventKey).keycode == KEY_M:
			_toggle_mute()


func _update_challenge_panel(challenge: Dictionary) -> void:
	if challenge.is_empty() or bool(challenge.get("finished", false)):
		challenge_panel.visible = false
		challenge_label.visible = false
		return
	var scrambled := str(challenge.get("scrambled", ""))
	var spaced := " ".join(scrambled.split(""))
	challenge_label.text = "TEBAK KATA %d/%d: %s\nHuruf: %s — ketik jawabannya!" % [
		int(challenge.get("index", 1)), int(challenge.get("total", 3)),
		str(challenge.get("clue", "")), spaced]
	if banner_timer <= 0.0:
		challenge_panel.visible = true
		challenge_label.visible = true


func _build_result_overlay(ui: CanvasLayer) -> void:
	result_panel = ColorRect.new()
	result_panel.color = Color(0.03, 0.03, 0.1, 0.92)
	result_panel.position = Vector2(80, 430)
	result_panel.size = Vector2(CANVAS.x - 160, 1000)
	result_panel.visible = false
	ui.add_child(result_panel)
	result_title = _make_label("HASIL RONDE", 54, Color(1, 0.85, 0.2))
	result_title.position = Vector2(100, 462)
	result_title.size = Vector2(CANVAS.x - 200, 70)
	result_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_title.visible = false
	ui.add_child(result_title)
	result_winner = _make_label("", 72, Color.WHITE)
	result_winner.position = Vector2(100, 540)
	result_winner.size = Vector2(CANVAS.x - 200, 92)
	result_winner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_winner.clip_text = true
	result_winner.visible = false
	ui.add_child(result_winner)
	result_team = _make_label("", 44, Color.WHITE)
	result_team.position = Vector2(100, 642)
	result_team.size = Vector2(CANVAS.x - 200, 58)
	result_team.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	result_team.visible = false
	ui.add_child(result_team)
	result_lines = _make_label("", 33, Color(0.92, 0.92, 0.96))
	result_lines.position = Vector2(150, 722)
	result_lines.size = Vector2(CANVAS.x - 300, 680)
	result_lines.visible = false
	ui.add_child(result_lines)


func _make_confetti() -> CPUParticles2D:
	var p := CPUParticles2D.new()
	p.position = Vector2(CANVAS.x * 0.5, -30)
	p.amount = 260
	p.lifetime = 2.8
	p.one_shot = true
	p.explosiveness = 0.92
	p.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
	p.emission_rect_extents = Vector2(520, 12)
	p.direction = Vector2(0, 1)
	p.spread = 28.0
	p.gravity = Vector2(0, 620)
	p.initial_velocity_min = 260.0
	p.initial_velocity_max = 560.0
	p.angular_velocity_min = -540.0
	p.angular_velocity_max = 540.0
	p.scale_amount_min = 5.0
	p.scale_amount_max = 10.0
	var grad := Gradient.new()
	grad.set_color(0, Color(1, 0.85, 0.2))
	grad.add_point(0.35, Color(0.95, 0.3, 0.35))
	grad.add_point(0.65, Color(0.3, 0.65, 1))
	grad.set_color(1, Color(0.45, 0.95, 0.5))
	p.color_ramp = grad
	p.emitting = false
	return p


func _make_label(text: String, font_size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = text
	var settings := LabelSettings.new()
	settings.font_size = font_size
	settings.font_color = color
	settings.outline_size = 8
	settings.outline_color = Color(0, 0, 0, 0.9)
	label.label_settings = settings
	return label


func _set_state(new_state: State) -> void:
	state = new_state
	var state_name: String = State.keys()[new_state]
	if phase_label != null:
		phase_label.text = str(PHASE_TITLES.get(state_name, state_name))
		prompt_label.text = str(PHASE_PROMPTS.get(state_name, ""))
		conn_label.text = state_name
	print("TW_STATE ", state_name, " round=", round_no)


func _connect_to_bridge() -> void:
	peer = WebSocketPeer.new()
	hello_sent = false
	if peer.connect_to_url(bridge_url) != OK:
		_schedule_reconnect()


func _schedule_reconnect() -> void:
	if state == State.ERROR:
		return
	_set_state(State.RECONNECTING if ever_connected else State.CONNECTING)
	var idx := mini(reconnect_attempt, BACKOFF_SECONDS.size() - 1)
	reconnect_timer = BACKOFF_SECONDS[idx] + randf() * 0.5
	reconnect_attempt += 1


func _process(delta: float) -> void:
	elapsed += delta
	if banner_timer > 0.0:
		banner_timer -= delta
		if banner_timer <= 0.0:
			banner_panel.visible = false
			banner_label.visible = false
			if state == State.CHALLENGE and challenge_label.text != "":
				challenge_panel.visible = true
				challenge_label.visible = true
	# Countdown non-diegetic 3-2-1 (beep), hanya kecepatan normal.
	if server_speed <= 3.0 and timer_left > 0.0:
		var match_left := timer_left * server_speed
		var ceil_left := int(ceil(match_left))
		if ceil_left <= 3 and ceil_left >= 1 and ceil_left != last_countdown:
			last_countdown = ceil_left
			_play_sfx("sfx_countdown_beep", -8.0)
	if shake_time > 0.0:
		shake_time -= delta
		var amp := 16.0 * clampf(shake_time, 0.0, 1.0)
		world_root.position = Vector2(randf_range(-amp, amp), randf_range(-amp, amp))
	elif world_root.position != Vector2.ZERO:
		world_root.position = Vector2.ZERO
	# Phase timer mirror (paused while reconnecting: bridge clock is truth,
	# snapshot on reconnect resyncs seconds_left).
	if timer_left > 0.0 and state != State.RECONNECTING and state != State.CONNECTING:
		timer_left = maxf(0.0, timer_left - delta)
	_update_timer_hud()
	_animate_players()
	if _check_smoke(delta):
		return
	if reconnect_timer >= 0.0:
		reconnect_timer -= delta
		if reconnect_timer < 0.0:
			_connect_to_bridge()
	if peer == null:
		return
	peer.poll() # wajib tiap frame (docs/08 section 6)
	match peer.get_ready_state():
		WebSocketPeer.STATE_OPEN:
			if not hello_sent:
				hello_sent = true
				_send_message("HELLO", {
					"client": "godot", "client_version": CLIENT_VERSION,
					"capabilities": ["prank", "scoring", "result", "voting", "counter", "revenge"],
				})
			while peer.get_available_packet_count() > 0:
				_handle_text(peer.get_packet().get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			if reconnect_timer < 0.0 and state != State.ERROR:
				print("TW_BRIDGE_CLOSED code=%d reason=%s" % [peer.get_close_code(), peer.get_close_reason()])
				_schedule_reconnect()
		_:
			pass


func _update_timer_hud() -> void:
	if timer_label == null:
		return
	if timer_total > 0.01 and state in [State.CHALLENGE, State.JOIN, State.MATCH,
			State.REVENGE, State.FINAL_CHAOS, State.RESULT]:
		timer_label.text = "⏱ %d detik" % int(ceil(timer_left * server_speed))
		timer_label.label_settings.font_color = Color(1, 0.35, 0.3) if timer_left * server_speed <= 5.0 else Color(1, 0.9, 0.4)
		timer_bar_fg.size.x = (CANVAS.x - 280.0) * clampf(timer_left / timer_total, 0.0, 1.0)
	else:
		timer_label.text = ""
		timer_bar_fg.size.x = 0.0


func _check_smoke(delta: float) -> bool:
	if not smoke_mode and screenshot_path == "":
		return false
	smoke_elapsed += delta
	if result_seen:
		result_frames += 1
		if result_frames >= 3: # let result overlay + confetti render (low-FPS safe)
			if screenshot_path != "":
				# Headless dummy rendering returns a null image; guard so the
				# smoke verdict still prints. Use Xvfb/windowed for real pixels.
				var image := get_viewport().get_texture().get_image()
				if image == null:
					print("TW_SCREENSHOT_FAILED reason=headless_dummy_rendering path=%s" % screenshot_path)
				else:
					var err := image.save_png(screenshot_path)
					print("TW_SCREENSHOT path=%s err=%d size=%s" % [screenshot_path, err, str(image.get_size())])
			if smoke_mode:
				var ok := (players.size() >= 12 and stat_pranks.size() >= 12 and
					stat_gift_tiers.size() >= 4 and stat_counters >= 1 and
					stat_revenges >= 1 and stat_votes >= 5 and stat_chaos >= 1 and
					stat_challenge_correct >= 3 and winner_name != "")
				var summary := "players=%d pranks=%d gift_tiers=%d counters=%d revenges=%d votes=%d chaos=%d challenge=%d winner=%s" % [
					players.size(), stat_pranks.size(), stat_gift_tiers.size(),
					stat_counters, stat_revenges, stat_votes, stat_chaos,
					stat_challenge_correct, winner_name]
				print(("SMOKE_OK " if ok else "SMOKE_FAIL ") + summary)
				print("TW_SMOKE_" + ("OK " if ok else "FAIL ") + summary)
				get_tree().quit(0 if ok else 1)
			else:
				get_tree().quit(0)
			return true
	if smoke_mode and smoke_elapsed > smoke_timeout:
		print("SMOKE_FAIL timeout state=%s players=%d pranks=%d gifts=%d" % [
			State.keys()[state], players.size(), stat_pranks.size(), stat_gift_tiers.size()])
		get_tree().quit(1)
		return true
	return false


func _send_message(event_type: String, payload: Dictionary) -> bool:
	if peer == null or peer.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return false
	event_counter += 1
	var message := {
		"protocol_version": PROTOCOL_VERSION,
		"event_id": "evt_godot_%d_%d" % [Time.get_ticks_msec(), event_counter],
		"event_type": event_type,
		"timestamp": Time.get_datetime_string_from_system(true) + "Z",
		"payload": payload,
	}
	return peer.send_text(JSON.stringify(message)) == OK


func _handle_text(text: String) -> void:
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		push_warning("bridge sent non-object JSON; ignored")
		return
	var msg: Dictionary = parsed
	if str(msg.get("protocol_version", "")) != PROTOCOL_VERSION:
		push_warning("bridge protocol_version mismatch; ignored")
		return
	var event_type := str(msg.get("event_type", ""))
	var event_id := str(msg.get("event_id", ""))
	var payload: Dictionary = msg.get("payload", {}) if typeof(msg.get("payload")) == TYPE_DICTIONARY else {}
	print("TW_EVENT ", event_type)
	if event_id != "" and applied_ids.has(event_id) and ACK_TYPES.has(event_type):
		_send_message("ACK", {"in_reply_to": event_id, "status": "duplicate"})
		return
	match event_type:
		"WELCOME":
			ever_connected = true
			reconnect_attempt = 0
			if state in [State.CONNECTING, State.RECONNECTING, State.BOOT]:
				_set_state(State.IDLE)
			_show_banner("Terhubung ke bridge (%s)" % str(payload.get("tikfinity_status", "?")))
		"PING":
			_send_message("PONG", {"in_reply_to": event_id,
				"client_time": Time.get_datetime_string_from_system(true) + "Z"})
		"MATCH_STATE":
			_on_match_state(payload)
		"PLAYER_JOIN":
			_on_player_join(payload)
		"PLAYER_LEAVE":
			_remove_player(str(payload.get("user_id", "")))
		"TEAM_SELECT":
			_on_team_select(payload)
		"PRANK_TRIGGER":
			_on_prank(payload, "troll")
		"COUNTER_TRIGGER":
			stat_counters += 1
			var src := str(payload.get("source_user_id", ""))
			if players.has(src):
				players[src]["counter_until"] = 0.0
			_on_prank(payload, "counter")
		"REVENGE_TRIGGER":
			stat_revenges += 1
			_on_prank(payload, "revenge")
		"GIFT_EFFECT":
			_on_gift(payload)
		"LIKE_METER":
			_on_like_meter(payload)
		"COMMUNITY_CHAOS":
			stat_chaos += 1
			_show_banner("COMMUNITY CHAOS! Semua kena busa!")
			_play_sfx("sfx_chaos", -3.0, true)
			_play_sfx("sfx_crowd_cheer", -7.0)
			_announce("Community chaos! Semua kena prank sekaligus!", 2)
			confetti.restart()
			shake_time = maxf(shake_time, 0.5)
			for uid in payload.get("target_user_ids", []):
				_apply_prank(str(uid), str(payload.get("prank_id", "FOAM_EXPLOSION")))
		"VOTE_CAST":
			stat_votes += 1
			_on_vote(payload)
		"SCORE_UPDATE":
			_on_score_update(payload)
		"RESULT":
			_on_result(payload)
		"SYSTEM_NOTICE":
			_on_notice(payload)
		"ERROR":
			push_warning("bridge ERROR %s: %s" % [str(payload.get("code", "")), str(payload.get("message", ""))])
			if str(payload.get("code", "")) == "UNSUPPORTED_PROTOCOL_VERSION":
				_set_state(State.ERROR)
		_:
			push_warning("unknown event_type from bridge: %s" % event_type)
	if event_id != "":
		applied_ids[event_id] = true
		if ACK_TYPES.has(event_type):
			_send_message("ACK", {"in_reply_to": event_id, "status": "applied"})


func _on_match_state(payload: Dictionary) -> void:
	var state_name := str(payload.get("state", ""))
	var new_round := int(payload.get("round", round_no))
	var round_changed := new_round != round_no and round_no != 0
	round_no = new_round
	round_label.text = "RONDE %d" % round_no if round_no > 0 else ""
	var payload_speed := float(payload.get("speed", speed))
	server_speed = maxf(0.1, payload_speed)
	timer_left = float(payload.get("seconds_left", 0.0))
	timer_total = maxf(0.01, float(payload.get("phase_duration_seconds", 0.0)) / maxf(0.1, payload_speed))
	# Sync roster from snapshot (reconnect / round reset safe).
	var snapshot_players: Array = payload.get("players", [])
	if not snapshot_players.is_empty():
		var seen := {}
		queued_count = 0
		for entry_v in snapshot_players:
			var entry: Dictionary = entry_v
			var uid := str(entry.get("user_id", ""))
			if bool(entry.get("active", false)):
				seen[uid] = true
				if not players.has(uid):
					_spawn_player(uid, str(entry.get("username", uid)),
						str(entry.get("team", "RED")), int(entry.get("slot", 0)))
				else:
					players[uid]["slot"] = int(entry.get("slot", 0))
					if str(entry.get("team", "")) != "" and players[uid]["team"] != str(entry.get("team")):
						_set_player_team(uid, str(entry.get("team")))
				players[uid]["revenge_ready"] = bool(entry.get("revenge_ready", false))
				players[uid]["votes"] = int(entry.get("votes", 0))
			else:
				queued_count += 1
		for uid in players.keys():
			if not seen.has(uid):
				_remove_player(uid)
	rivalry = payload.get("rivalry", rivalry)
	_layout_players()
	_update_team_scores(payload.get("team_scores", {}))
	if payload.has("like"):
		var like: Dictionary = payload["like"]
		_on_like_meter({"current": int(like.get("current", 0)), "target": int(like.get("target", 500))})
	if payload.has("challenge") and typeof(payload["challenge"]) == TYPE_DICTIONARY:
		_update_challenge_panel(payload["challenge"])
	if state_name != prev_state_name:
		prev_state_name = state_name
		last_countdown = 99
		_on_phase_audio(state_name)
	if State.keys().has(state_name):
		_set_state(State[state_name])
	if state_name == "CHALLENGE":
		_hide_result()
		_clear_all_effects()
		if round_changed:
			_show_banner("RONDE %d DIMULAI!" % round_no)
			if not smoke_mode and screenshot_path == "":
				result_seen = false # smoke/screenshot latch first RESULT
				result_frames = 0
	elif state_name == "MATCH":
		_show_banner("TROLL BATTLE! Rival terkunci!")
	elif state_name == "RESULT":
		_clear_all_effects()


func _on_phase_audio(state_name: String) -> void:
	_set_music("music_chaos_loop" if state_name == "FINAL_CHAOS" else "music_party_loop")
	match state_name:
		"CHALLENGE":
			_play_sfx("sfx_phase_sting", -6.0, true)
			_announce("Ronde baru! Tebak kata kilat, ketik jawaban petunjuk di komen!", 2)
		"JOIN":
			_play_sfx("sfx_phase_sting", -6.0)
			_announce("Komen JOIN buat masuk arena!", 1)
		"MATCH":
			_play_sfx("sfx_crowd_cheer", -6.0, true)
			_announce("Serang lawanmu! Komen TROLL buat nge-prank dia!", 2)
		"REVENGE":
			_play_sfx("sfx_revenge_sting", -5.0, true)
			_announce("Balas dendam! Yang kena prank, komen REVENGE sekarang!", 2)
		"FINAL_CHAOS":
			_play_sfx("sfx_chaos", -4.0, true)
			_announce("Final chaos! Spam TROLL dan tap like!", 2)
		"RESULT":
			pass # jingle + announcer pemenang di _on_result


func _on_player_join(payload: Dictionary) -> void:
	var uid := str(payload.get("user_id", ""))
	if uid == "":
		return
	if not bool(payload.get("active", true)):
		queued_count += 1
		_show_banner("%s antre ronde berikut (%d antre)" % [str(payload.get("username", uid)), queued_count])
		return
	stat_joins += 1
	_play_sfx("sfx_join_pop", -12.0)
	if players.has(uid):
		players[uid]["slot"] = int(payload.get("slot", players[uid]["slot"]))
		_layout_players()
		return
	_spawn_player(uid, str(payload.get("username", uid)), str(payload.get("team", "RED")),
		int(payload.get("slot", 0)))
	_layout_players()
	_show_banner("%s masuk tim %s!" % [str(payload.get("username", uid)), str(payload.get("team", "RED"))])


func _spawn_player(uid: String, username: String, team: String, slot: int) -> void:
	var root := Node2D.new()
	players_root.add_child(root)
	var sprite := Sprite2D.new()
	root.add_child(sprite)
	var head := Sprite2D.new()
	head.visible = false
	root.add_child(head)
	var fx := FxDrawer.new()
	root.add_child(fx)
	var name_color := Color(1.0, 0.55, 0.55) if team == "RED" else Color(0.55, 0.78, 1.0)
	var name_label := _make_label("[%d] %s" % [slot + 1, username], 30, name_color)
	name_label.position = Vector2(-115, 68)
	name_label.size = Vector2(230, 38)
	name_label.clip_text = true
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(name_label)
	var score_label := _make_label("", 30, Color(1, 0.9, 0.45))
	score_label.position = Vector2(-115, 102)
	score_label.size = Vector2(230, 34)
	score_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(score_label)
	var badge := _make_label("", 30, Color(1, 0.4, 0.3))
	badge.position = Vector2(-130, -138)
	badge.size = Vector2(260, 42)
	badge.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(badge)
	players[uid] = {
		"root": root, "sprite": sprite, "head": head, "fx": fx,
		"name_label": name_label, "score_label": score_label, "badge": badge,
		"team": team, "username": username, "slot": slot,
		"base_pos": Vector2(CANVAS.x * 0.5, 700), "base_scale": 1.0,
		"effects": {}, "counter_until": 0.0, "revenge_ready": false,
		"votes": 0, "score": 0.0,
	}
	_load_player_texture(uid)


func _load_player_texture(uid: String) -> void:
	var entry: Dictionary = players[uid]
	var variant := (int(entry["slot"]) % 4) + 1
	var tex: Texture2D = load("res://assets/chars-avengers/%s%d.png" % [str(entry["team"]).to_lower(), variant])
	if tex == null:
		push_warning("char texture missing for %s" % uid)
		return
	var sprite: Sprite2D = entry["sprite"]
	sprite.texture = tex
	var s := SPRITE_HEIGHT / tex.get_size().y
	entry["base_scale"] = s
	sprite.scale = Vector2.ONE * s
	# Head crop for GIANT_HEAD: top 40% of the sprite, scaled up on apply.
	var atlas := AtlasTexture.new()
	atlas.atlas = tex
	atlas.region = Rect2(0, 0, tex.get_size().x, tex.get_size().y * 0.4)
	var head: Sprite2D = entry["head"]
	head.texture = atlas
	head.scale = Vector2.ONE * s


func _set_player_team(uid: String, team: String) -> void:
	if not players.has(uid):
		return
	players[uid]["team"] = team
	players[uid]["name_label"].label_settings.font_color = \
		Color(1.0, 0.55, 0.55) if team == "RED" else Color(0.55, 0.78, 1.0)
	_load_player_texture(uid)


func _on_team_select(payload: Dictionary) -> void:
	var uid := str(payload.get("user_id", ""))
	if players.has(uid):
		players[uid]["slot"] = int(payload.get("slot", players[uid]["slot"]))
		_set_player_team(uid, str(payload.get("team", "RED")))
		_layout_players()


func _remove_player(uid: String) -> void:
	if players.has(uid):
		players[uid]["root"].queue_free()
		players.erase(uid)
		_layout_players()


func _layout_players() -> void:
	# Formation: 2 columns x 6 rows per team = 12/team, 24 max.
	var counters := {"RED": 0, "BLUE": 0}
	var ordered := players.keys()
	ordered.sort_custom(func(a: String, b: String) -> bool:
		return int(players[a]["slot"]) < int(players[b]["slot"]))
	for uid in ordered:
		var entry: Dictionary = players[uid]
		var team: String = entry["team"]
		var slot: int = counters.get(team, 0)
		counters[team] = slot + 1
		var col := slot % 2
		var row := slot / 2
		var x := (175.0 + col * 230.0) if team == "RED" else (675.0 + col * 230.0)
		entry["base_pos"] = Vector2(x, 606.0 + row * 152.0)
		entry["root"].position = entry["base_pos"]


func _prank_label(prank_id: String) -> String:
	return str(PRANK_NAMES.get(prank_id, prank_id))


func _char_name(uid: String) -> String:
	if not players.has(uid):
		return "?"
	var entry: Dictionary = players[uid]
	var key := str(entry["team"]) + str((int(entry["slot"]) % 4) + 1)
	return str(CHAR_NAMES.get(key, "?"))


func _on_prank(payload: Dictionary, kind: String) -> void:
	var prank_id := str(payload.get("prank_id", ""))
	var src := str(payload.get("source_user_id", ""))
	var target := str(payload.get("target_user_id", ""))
	var src_name := str(payload.get("source_username", src))
	var target_name := str(payload.get("target_username", target))
	if kind == "troll":
		stat_pranks[prank_id] = true
		_show_banner("%s (%s) → %s (%s): %s!" % [src_name, _char_name(src), target_name, _char_name(target), _prank_label(prank_id)])
	elif kind == "counter":
		_show_banner("%s COUNTER! %s kena %s!" % [src_name, target_name, _prank_label(prank_id)])
	else:
		_show_banner("REVENGE! %s (%s) → %s (%s): %s!" % [src_name, _char_name(src), target_name, _char_name(target), _prank_label(prank_id)])
		if players.has(src):
			players[src]["revenge_ready"] = false
	_play_sfx("sfx_prank_" + prank_id.to_lower(), -5.0, kind != "troll")
	if kind == "counter":
		_play_sfx("sfx_counter_sting", -5.0, true)
		_play_sfx("sfx_crowd_oooh", -9.0)
		_announce("%s counter berhasil! Balik kena deh!" % src_name, 1)
	elif kind == "revenge":
		_play_sfx("sfx_revenge_sting", -5.0, true)
		_play_sfx("sfx_crowd_oooh", -9.0)
		_announce("Revenge! %s membalas ke %s!" % [src_name, target_name], 1)
	elif elapsed - mock_last_at >= 7.0 and not (target_name == mock_last_name and elapsed - mock_last_name_at < 25.0):
		# Anti-abuse (docs/22): jangan mengejek avatar orang yang sama
		# berulang; nama sama kena jeda 25 dtk (config/anti_abuse.json).
		mock_last_at = elapsed
		mock_last_name = target_name
		mock_last_name_at = elapsed
		_announce(MOCK_LINES[randi() % MOCK_LINES.size()] % [target_name, _prank_label(prank_id).to_lower()], 0)
	_apply_prank(target, prank_id)
	if payload.has("counter_window_real_seconds") and players.has(target):
		players[target]["counter_until"] = elapsed + float(payload["counter_window_real_seconds"])
		players[target]["revenge_ready"] = true
	if kind == "troll":
		# Petunjuk kontekstual: korban punya jendela counter sekarang.
		_show_banner("%s KENA PRANK! KOMEN \"COUNTER\" CEPAT!" % target_name)


func _on_gift(payload: Dictionary) -> void:
	var tier := int(payload.get("tier", 0))
	var prank_id := str(payload.get("prank_id", ""))
	stat_gift_tiers[tier] = true
	var targets: Array = payload.get("target_user_ids", [])
	if targets.is_empty() and str(payload.get("target_user_id", "")) != "":
		targets = [payload["target_user_id"]]
	for uid in targets:
		_apply_prank(str(uid), prank_id)
	if targets.size() == 1 and payload.has("counter_window_real_seconds") and players.has(str(targets[0])):
		players[str(targets[0])]["counter_until"] = elapsed + float(payload["counter_window_real_seconds"])
		players[str(targets[0])]["revenge_ready"] = true
	var src_name := str(payload.get("source_username", "?"))
	_play_sfx("sfx_gift_in", -5.0, tier >= 3)
	if tier >= 3:
		_play_sfx("sfx_chaos", -5.0, true)
		_play_sfx("sfx_crowd_cheer", -8.0)
	_announce("Gift tier %d dari %s! %s meluncur!" % [tier, src_name, _prank_label(prank_id).to_lower()], 1)
	match tier:
		1:
			_show_banner("GIFT T1 %s: %s ke %s!" % [src_name, _prank_label(prank_id), str(payload.get("target_username", ""))])
		2:
			_show_banner("GIFT T2 %s: transformasi %s!" % [src_name, _prank_label(prank_id)])
		3:
			_show_banner("GIFT T3 %s: SABOTASE tim %s!" % [src_name, str(payload.get("target_team", ""))])
			shake_time = maxf(shake_time, 0.35)
		4:
			_show_banner("GIFT T4 %s: ULTIMATE CHAOS!!!" % src_name)
			confetti.restart()
			shake_time = maxf(shake_time, 0.9)


func _apply_prank(uid: String, prank_id: String) -> void:
	if uid == "" or not players.has(uid) or not PRANK_DURATIONS.has(prank_id):
		return
	# Cap concurrent effects (canonical max 12): evict oldest.
	var active := 0
	for other in players.values():
		active += other["effects"].size()
	while active >= MAX_ACTIVE_EFFECTS and not effect_seq.is_empty():
		var oldest: Dictionary = effect_seq.pop_front()
		if players.has(oldest["user_id"]):
			players[oldest["user_id"]]["effects"].erase(oldest["prank"])
			active -= 1
		else:
			break
	var duration := float(PRANK_DURATIONS[prank_id]) / clampf(maxf(speed, server_speed), 1.0, 4.0)
	players[uid]["effects"][prank_id] = elapsed + duration
	effect_seq.append({"user_id": uid, "prank": prank_id})


func _clear_all_effects() -> void:
	for entry in players.values():
		entry["effects"].clear()
		entry["counter_until"] = 0.0
	effect_seq.clear()


func _on_vote(payload: Dictionary) -> void:
	_play_sfx("sfx_vote_pop", -14.0)
	var target := str(payload.get("target_user_id", ""))
	if players.has(target):
		players[target]["votes"] = int(payload.get("target_votes", players[target]["votes"] + 1))
		_float_text(players[target]["base_pos"] + Vector2(0, -120),
			"+1 VOTE (%d)" % int(payload.get("target_votes", 0)), Color(1, 0.9, 0.45))
	_update_vote_panel(int(payload.get("total_votes", 0)))


func _update_vote_panel(total_votes: int = -1) -> void:
	var entries := []
	var sum := 0
	for uid in players:
		sum += int(players[uid]["votes"])
		if int(players[uid]["votes"]) > 0:
			entries.append(players[uid])
	entries.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return int(a["votes"]) > int(b["votes"]))
	var lines := ["VOTING (%d suara)" % (total_votes if total_votes >= 0 else sum)]
	if entries.is_empty():
		lines.append("Ketik VOTE <nama>")
	for i in range(mini(3, entries.size())):
		lines.append("%d. %s - %d" % [i + 1, entries[i]["username"], int(entries[i]["votes"])])
	vote_label.text = "\n".join(lines)


func _on_score_update(payload: Dictionary) -> void:
	var entries: Array = payload.get("entries", [])
	var lines := ["LEADERBOARD"]
	for i in range(mini(5, entries.size())):
		var e: Dictionary = entries[i]
		lines.append("%d. %s (%s) %.1f" % [int(e.get("rank", i + 1)),
			str(e.get("username", "")), str(e.get("team", "")), float(e.get("total", 0.0))])
	leaderboard_label.text = "\n".join(lines)
	for e_v in entries:
		var e: Dictionary = e_v
		var uid := str(e.get("user_id", ""))
		if players.has(uid):
			players[uid]["score"] = float(e.get("total", 0.0))
			players[uid]["votes"] = int(e.get("votes", 0))
			players[uid]["revenge_ready"] = bool(e.get("revenge_ready", false))
			var is_leader := int(e.get("rank", 99)) == 1 and float(e.get("total", 0.0)) > 0.0
			players[uid]["score_label"].text = ("👑 %.1f" if is_leader else "%.1f") % float(e.get("total", 0.0))
	_update_team_scores(payload.get("team_scores", {}))
	_update_vote_panel()


func _update_team_scores(scores: Dictionary) -> void:
	if scores.is_empty():
		return
	team_scores["RED"] = float(scores.get("RED", team_scores["RED"]))
	team_scores["BLUE"] = float(scores.get("BLUE", team_scores["BLUE"]))
	red_score_label.text = "RED %.1f" % team_scores["RED"]
	blue_score_label.text = "BLUE %.1f" % team_scores["BLUE"]
	red_bar_fg.size.x = 460.0 * clampf(team_scores["RED"] / 60.0, 0.0, 1.0)
	blue_bar_fg.size.x = 460.0 * clampf(team_scores["BLUE"] / 60.0, 0.0, 1.0)


func _on_result(payload: Dictionary) -> void:
	if result_seen and (smoke_mode or screenshot_path != ""):
		return # latched first RESULT for smoke/screenshot
	winner_name = str(payload.get("winner_username", ""))
	result_seen = true
	result_frames = 0
	print("TW_RESULT winner=", winner_name, " team=", str(payload.get("winning_team", "")))
	result_title.text = "HASIL RONDE %d" % int(payload.get("round", round_no))
	result_winner.text = ("JUARA: " + winner_name) if winner_name != "" else "TIDAK ADA JUARA"
	var win_team := str(payload.get("winning_team", ""))
	result_team.text = ("TIM %s MENANG!" % win_team) if win_team != "" else ""
	result_team.label_settings.font_color = Color(1, 0.5, 0.5) if win_team == "RED" else Color(0.5, 0.75, 1)
	var lines := []
	var entries: Array = payload.get("entries", [])
	for i in range(mini(10, entries.size())):
		var e: Dictionary = entries[i]
		var c: Dictionary = e.get("components", {})
		lines.append("%d. %s (%s)  %.1f   [C%.0f V%.0f K%.0f A%.0f]" % [
			int(e.get("rank", i + 1)), str(e.get("username", "")), str(e.get("team", "")),
			float(e.get("total", 0.0)), float(c.get("challenge", 0.0)),
			float(c.get("voting", 0.0)), float(c.get("counter", 0.0)),
			float(c.get("activity", 0.0))])
	result_lines.text = "\n".join(lines)
	result_panel.visible = true
	result_title.visible = true
	result_winner.visible = true
	result_team.visible = true
	result_lines.visible = true
	confetti.restart()
	_play_sfx("jingle_winner", -4.0, true)
	_play_sfx("sfx_crowd_cheer", -6.0)
	_announce("Juara ronde ini %s! Selamat, avatar kamu paling jahil!" % winner_name, 2)
	_show_banner("JUARA: %s!" % winner_name)


func _hide_result() -> void:
	result_panel.visible = false
	result_title.visible = false
	result_winner.visible = false
	result_team.visible = false
	result_lines.visible = false


func _on_notice(payload: Dictionary) -> void:
	var notice := str(payload.get("notice", ""))
	var message := str(payload.get("message", ""))
	match notice:
		"challenge_question":
			if typeof(payload.get("challenge")) == TYPE_DICTIONARY:
				_update_challenge_panel(payload["challenge"])
			_play_sfx("sfx_phase_sting", -9.0)
			if message != "":
				_announce(message, 1)
		"challenge_correct":
			stat_challenge_correct += 1
			_play_sfx("sfx_challenge_correct", -5.0, true)
			var uid := str(payload.get("user_id", ""))
			if players.has(uid):
				_float_text(players[uid]["base_pos"] + Vector2(0, -110),
					"+%d" % int(payload.get("points", 0)), Color(0.6, 1, 0.6))
			if message != "":
				_show_banner(message)
				_announce(message, 1)
		"challenge_winners", "challenge_timeout":
			if message != "":
				_show_banner(message)
				_announce(message, 2 if notice == "challenge_winners" else 1)
		"player_joined", "rivalry_paired":
			pass # PLAYER_JOIN / MATCH banner already covers it
		"counter_success":
			pass # COUNTER_TRIGGER banner covers it
		_:
			if message != "":
				_show_banner(message)


func _on_like_meter(payload: Dictionary) -> void:
	var current := int(payload.get("current", 0))
	var target := maxi(1, int(payload.get("target", 500)))
	like_label.text = "LIKE %d / %d -> COMMUNITY CHAOS" % [current, target]
	like_bar_fg.size.x = (CANVAS.x - 180.0) * clampf(float(current) / float(target), 0.0, 1.0)


func _show_banner(text: String) -> void:
	if text == "":
		return
	challenge_panel.visible = false
	challenge_label.visible = false
	banner_label.text = text
	banner_panel.visible = true
	banner_label.visible = true
	banner_timer = 3.2 / clampf(speed, 1.0, 3.0)


func _float_text(pos: Vector2, text: String, color: Color) -> void:
	var label := _make_label(text, 34, color)
	label.position = pos + Vector2(-90, 0)
	label.size = Vector2(180, 46)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	fx_root.add_child(label)
	var tween := create_tween()
	tween.set_parallel(true)
	tween.tween_property(label, "position:y", label.position.y - 70.0, 1.0)
	tween.tween_property(label, "modulate:a", 0.0, 1.0)
	tween.chain().tween_callback(label.queue_free)


func _animate_players() -> void:
	var drawer_priority := ["FOAM_EXPLOSION", "STICKY_NET", "CLOWN_TRANSFORM",
		"TOMATO_RAIN", "FUNNY_FACE", "SLIPPERY_FLOOR", "WIND_BLAST",
		"REVERSE_CONTROL", "SILLY_DANCE", "GRAVITY_FLIP"]
	for uid in players:
		var entry: Dictionary = players[uid]
		var effects: Dictionary = entry["effects"]
		for prank in effects.keys():
			if elapsed >= float(effects[prank]):
				effects.erase(prank)
		var sprite: Sprite2D = entry["sprite"]
		var head: Sprite2D = entry["head"]
		var fx: FxDrawer = entry["fx"]
		var s0 := float(entry["base_scale"])
		var offset := Vector2.ZERO
		var rotation := 0.0
		var scale_factor := 1.0
		var mirror := 1.0
		var dir := -1.0 if entry["team"] == "RED" else 1.0 # toward own edge
		head.visible = false
		if effects.has("TINY_BODY"):
			scale_factor = 0.45
		if effects.has("GIANT_HEAD"):
			head.visible = true
			head.scale = Vector2.ONE * s0 * 2.35
			head.position = Vector2(0, -86)
		if effects.has("SLIPPERY_FLOOR"):
			rotation += sin(elapsed * 10.0) * 0.38
			offset.x += sin(elapsed * 6.0) * 30.0
		if effects.has("WIND_BLAST"):
			var frac := clampf((float(effects["WIND_BLAST"]) - elapsed) /
				(float(PRANK_DURATIONS["WIND_BLAST"]) / clampf(maxf(speed, server_speed), 1.0, 4.0)), 0.0, 1.0)
			offset.x += dir * 78.0 * frac
			rotation += dir * 0.32 * frac
		if effects.has("GRAVITY_FLIP"):
			rotation += PI
			offset.y += -46.0 + sin(elapsed * 4.0) * 10.0
		if effects.has("SILLY_DANCE"):
			offset.y += -absf(sin(elapsed * 8.0)) * 28.0
			rotation += sin(elapsed * 8.0) * 0.26
		if effects.has("REVERSE_CONTROL"):
			mirror = -1.0
			offset.x += -dir * 26.0 * sin(elapsed * 5.0)
		if effects.has("STICKY_NET"):
			offset.x += sin(elapsed * 42.0) * 3.0
		sprite.scale = Vector2(s0 * scale_factor * mirror, s0 * scale_factor)
		sprite.rotation = rotation
		entry["root"].position = entry["base_pos"] + offset
		fx.mode = ""
		for prank in drawer_priority:
			if effects.has(prank):
				fx.mode = prank
				break
		# Badge: counter window first, then revenge readiness.
		var badge: Label = entry["badge"]
		if float(entry["counter_until"]) > elapsed:
			badge.text = "COUNTER! %.1f" % ((float(entry["counter_until"]) - elapsed) * server_speed)
			badge.label_settings.font_color = Color(1, 0.35, 0.25)
			badge.label_settings.font_size = 34
			var pulse := 1.0 + 0.12 * sin(elapsed * 14.0)
			badge.scale = Vector2.ONE * pulse
		elif bool(entry["revenge_ready"]) and state == State.REVENGE:
			badge.text = "REVENGE!"
			badge.label_settings.font_color = Color(1, 0.62, 0.2)
			badge.label_settings.font_size = 32
			badge.scale = Vector2.ONE
		elif bool(entry["revenge_ready"]):
			badge.text = "revenge ready"
			badge.label_settings.font_color = Color(1, 0.75, 0.45, 0.85)
			badge.label_settings.font_size = 24
			badge.scale = Vector2.ONE
		else:
			badge.text = ""
