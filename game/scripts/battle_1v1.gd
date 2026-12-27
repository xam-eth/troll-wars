extends Node2D
## Gerbang 2 PLAN-BATTLE-RIG: battle 1v1 satu jalur (Duel 5 Jalur versi uji).
## Iron Man (merah, kiri) vs Captain America (biru, kanan), karakter 150px,
## kristal markas di tepi arena. SERANG dash+ pukul / proyektil, TAHAN =
## perisai, serangan kena perisai jadi serangan balik. KO -> respawn 5 dtk,
## pemenang duel menyerang kristal. Kristal hancur / timer habis = menang.
## Zona layar sesuai plan: HUD 0-300, banner 300-400, arena 400-1500,
## CTA 1500-1680, aman TikTok 1680-1920. Panel host TIDAK di layar siaran:
## tombol keyboard A/S (merah), K/L (biru), D demo, H panel host, R reset.
## Bukti: -- --frames=/dir --shots=/dir

const LANE_Y := 1100.0
const CRYSTAL_X := [120.0, 960.0]
const HOME_X := [380.0, 700.0]
const FIGHTER_HP := 100
const CRYSTAL_HP := 150
const ROUND_TIME := 90.0
const RESPAWN_TIME := 5.0

var fighters: Array = []
var crystal_hp := [CRYSTAL_HP, CRYSTAL_HP]
var crystal_flash := [0.0, 0.0]
var clock := 0.0
var timer_left := ROUND_TIME
var demo := true
var round_over := false
var winner := -1
var hitstop := 0.0
var shake_t := 0.0
var scheduled: Array = []  # {time, fn}
var projectiles: Array = []
var floaters: Array = []  # damage number {label, t}
var banner_label: Label
var banner_until := 0.0
var hud_crystal_labels: Array = []
var timer_label: Label
var cta_label: Label
var host_panel: CanvasLayer
var rng := RandomNumberGenerator.new()
var first_exchange_done := false
var audio_pool: Array = []
var audio_idx := 0
var frames_dir := ""
var shots_dir := ""
var frame_count := 0
var shots_taken := {}
var win_at := -1.0

func _ready() -> void:
	rng.seed = 27012026
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--frames="):
			frames_dir = a.trim_prefix("--frames=")
			Engine.max_fps = 12
		elif a.begins_with("--shots="):
			shots_dir = a.trim_prefix("--shots=")
		elif a == "--manual":
			demo = false
		elif a == "--smoke":
			Engine.time_scale = 20.0
	_build_hud()
	_build_fighters()
	_build_audio()
	_build_host_panel()
	_banner("DUEL DIMULAI! KO-kan lawanmu, hancurkan kristalnya!", Color(1, 0.9, 0.3))
	_schedule(1.0, func(): _ai_act(0))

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
	_make_label("PERANG PRANK AVENGERS — DUEL 1v1", Vector2(0, 24), 40, Color(1, 0.85, 0.4))
	timer_label = _make_label("1:30", Vector2(440, 84), 56, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER, 200)
	hud_crystal_labels.append(_make_label("", Vector2(30, 150), 38,
		Color(1, 0.55, 0.5), HORIZONTAL_ALIGNMENT_LEFT, 470))
	hud_crystal_labels.append(_make_label("", Vector2(580, 150), 38,
		Color(0.55, 0.75, 1), HORIZONTAL_ALIGNMENT_RIGHT, 470))
	_make_label("Hancurkan kristal lawan!", Vector2(0, 232), 40, Color(0.9, 0.95, 1))
	banner_label = _make_label("", Vector2(20, 312), 44, Color.WHITE,
		HORIZONTAL_ALIGNMENT_CENTER, 1040)
	cta_label = _make_label("KOMEN \"SERANG\" BUAT MUKUL LAWANMU!",
		Vector2(20, 1528), 46, Color(1, 0.92, 0.35), HORIZONTAL_ALIGNMENT_CENTER, 1040)
	_make_label("atau \"TAHAN\" pasang perisai — kena perisai = serangan balik!",
		Vector2(20, 1612), 30, Color(0.85, 0.92, 1), HORIZONTAL_ALIGNMENT_CENTER, 1040)

func _build_fighters() -> void:
	var defs := [
		{"name": "raka", "char": "Iron Man", "dir": "res://assets/rig/ironman",
			"weapon": "weapon_repulsor", "mode": "glow", "widen": 1.3, "team": 0},
		{"name": "dimas", "char": "Captain America", "dir": "res://assets/rig/captain",
			"weapon": "weapon_shield", "mode": "shield", "widen": 1.25, "team": 1},
	]
	for d in defs:
		var team: int = d["team"]
		var wrap := Node2D.new()
		wrap.position = Vector2(HOME_X[team], LANE_Y)
		add_child(wrap)
		var rig := FighterRig.new()
		wrap.add_child(rig)
		rig.setup(d["dir"], d["weapon"], d["mode"], d["widen"])
		rig.set_facing(1 if team == 0 else -1)
		var name_label := Label.new()
		name_label.text = "%s · %s" % [d["name"], "IronMan" if team == 0 else "Captain"]
		name_label.position = Vector2(-150, -214)
		name_label.size = Vector2(300, 40)
		name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		name_label.add_theme_font_size_override("font_size", 29)
		name_label.add_theme_color_override("font_color",
			Color(1, 0.6, 0.55) if team == 0 else Color(0.6, 0.8, 1))
		name_label.add_theme_color_override("font_shadow_color", Color.BLACK)
		name_label.add_theme_constant_override("shadow_offset_x", 2)
		name_label.add_theme_constant_override("shadow_offset_y", 2)
		wrap.add_child(name_label)
		var bar_bg := ColorRect.new()
		bar_bg.color = Color(0, 0, 0, 0.65)
		bar_bg.position = Vector2(-52, -166)
		bar_bg.size = Vector2(104, 16)
		wrap.add_child(bar_bg)
		var bar_fg := ColorRect.new()
		bar_fg.color = Color(0.3, 0.95, 0.4)
		bar_fg.position = Vector2(-50, -164)
		bar_fg.size = Vector2(100, 12)
		wrap.add_child(bar_fg)
		fighters.append({
			"wrap": wrap, "rig": rig, "name": d["name"], "char": d["char"],
			"team": team, "dir": 1 if team == 0 else -1,
			"home": Vector2(HOME_X[team], LANE_Y), "hp": FIGHTER_HP,
			"busy": false, "cooldown_until": 0.0, "shield_until": -1.0,
			"ko_until": -1.0, "attack_count": 0, "bar_fg": bar_fg,
			"move": null, "ai_next": 1.0 + team * 0.8, "name_label": name_label,
		})

func _build_audio() -> void:
	for i in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		audio_pool.append(p)
	var music := AudioStreamPlayer.new()
	var stream: AudioStream = load("res://assets/audio/music_party_loop.wav")
	if stream is AudioStreamWAV:
		(stream as AudioStreamWAV).loop_mode = AudioStreamWAV.LOOP_FORWARD
		(stream as AudioStreamWAV).loop_end = 0
	music.stream = stream
	music.volume_db = -20.0
	add_child(music)
	if frames_dir == "":
		music.play()

func _sfx(file: String, vol := -6.0) -> void:
	if frames_dir != "":
		return
	var p: AudioStreamPlayer = audio_pool[audio_idx]
	audio_idx = (audio_idx + 1) % audio_pool.size()
	p.stream = load("res://assets/audio/" + file)
	p.volume_db = vol
	p.play()

func _announce(text: String) -> void:
	if frames_dir != "":
		return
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
		_attack(team)
	else:
		_tahan(team)

# ---------- gambar arena + kristal + bar kristal ----------

func _draw() -> void:
	# Latar bersih: gradasi langit gelap + siluet kota jauh + lantai jalur.
	for i in 24:
		var t := i / 24.0
		draw_rect(Rect2(0, t * 1500, 1080, 1500 / 24 + 1),
			Color(0.05 + 0.05 * t, 0.06 + 0.04 * t, 0.16 + 0.10 * t))
	var city := Color(0.08, 0.09, 0.20)
	var heights := [260, 380, 300, 460, 340, 420, 280, 400, 320, 440, 300, 360]
	for i in heights.size():
		draw_rect(Rect2(i * 92 - 10, LANE_Y - heights[i], 84, heights[i]), city)
	# Tribun penonton + sorot lampu + emblem tengah: arena terasa stadion,
	# bukan ruang kosong (latar bersih, bukan arena party lama yang ramai).
	for row in 5:
		for i in 36:
			var cx := 30.0 + i * 29.0 + (row % 2) * 14.0
			var cy := 470.0 + row * 44.0
			var cc: Color = [Color(0.85, 0.4, 0.4, 0.5), Color(0.4, 0.55, 0.9, 0.5),
				Color(0.9, 0.85, 0.6, 0.45)][(i + row) % 3]
			draw_circle(Vector2(cx, cy), 9, cc)
	draw_colored_polygon(PackedVector2Array([Vector2(60, 400), Vector2(240, 400),
		Vector2(560, LANE_Y), Vector2(240, LANE_Y)]), Color(1, 0.95, 0.7, 0.05))
	draw_colored_polygon(PackedVector2Array([Vector2(1020, 400), Vector2(840, 400),
		Vector2(520, LANE_Y), Vector2(840, LANE_Y)]), Color(0.8, 0.9, 1, 0.05))
	draw_circle(Vector2(540, 820), 190, Color(1, 1, 1, 0.04))
	draw_arc(Vector2(540, 820), 190, 0, TAU, 64, Color(1, 0.85, 0.4, 0.22), 6)
	draw_arc(Vector2(540, 820), 150, 0, TAU, 64, Color(1, 1, 1, 0.10), 4)
	draw_rect(Rect2(0, LANE_Y, 1080, 400), Color(0.13, 0.12, 0.24))
	for i in 9:
		draw_line(Vector2(540 + (i - 4) * 60, LANE_Y + 8),
			Vector2(540 + (i - 4) * 190, LANE_Y + 390), Color(1, 1, 1, 0.05), 3)
	draw_rect(Rect2(0, LANE_Y - 8, 1080, 16), Color(0.20, 0.20, 0.36))
	draw_rect(Rect2(0, LANE_Y, 1080, 6), Color(0.55, 0.6, 0.9))
	draw_circle(Vector2(540, LANE_Y + 130), 120, Color(1, 1, 1, 0.05))
	draw_arc(Vector2(540, LANE_Y + 130), 120, 0, TAU, 48, Color(1, 1, 1, 0.18), 4)
	# Pad markas merah / biru.
	draw_rect(Rect2(20, LANE_Y + 2, 220, 26), Color(0.75, 0.15, 0.15, 0.8))
	draw_rect(Rect2(840, LANE_Y + 2, 220, 26), Color(0.15, 0.35, 0.85, 0.8))
	for team in 2:
		_draw_crystal(team)
		_draw_crystal_bar(team)

func _draw_crystal(team: int) -> void:
	var cx: float = CRYSTAL_X[team] + (randf_range(-5, 5) if shake_t > 0 else 0.0)
	var base := LANE_Y
	var col := Color(1, 0.25, 0.25) if team == 0 else Color(0.3, 0.55, 1)
	if crystal_flash[team] > 0:
		col = col.lerp(Color.WHITE, 0.75)
	var frac := float(crystal_hp[team]) / CRYSTAL_HP
	var h := 260.0 * (0.35 + 0.65 * frac) if crystal_hp[team] > 0 else 40.0
	# alas batu
	draw_colored_polygon(PackedVector2Array([
		Vector2(cx - 95, base), Vector2(cx - 70, base - 46),
		Vector2(cx + 70, base - 46), Vector2(cx + 95, base)]), Color(0.22, 0.22, 0.34))
	if crystal_hp[team] <= 0:
		return
	var pts := PackedVector2Array([
		Vector2(cx, base - 46 - h), Vector2(cx + 62, base - 46 - h * 0.55),
		Vector2(cx + 40, base - 46), Vector2(cx - 40, base - 46),
		Vector2(cx - 62, base - 46 - h * 0.55)])
	draw_circle(Vector2(cx, base - 46 - h * 0.5), 95, Color(col, 0.16))
	draw_colored_polygon(pts, col)
	draw_colored_polygon(PackedVector2Array([pts[0], pts[1], pts[2],
		Vector2(cx, base - 46)]), col.lightened(0.28))
	draw_colored_polygon(PackedVector2Array([pts[0], Vector2(cx, base - 46),
		pts[3], pts[4]]), col.darkened(0.22))
	draw_polyline(PackedVector2Array([pts[0], Vector2(cx, base - 46)]),
		Color(1, 1, 1, 0.55), 5)
	draw_polyline(pts + PackedVector2Array([pts[0]]), Color(1, 1, 1, 0.8), 4)
	# retak makin banyak saat HP turun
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
	draw_rect(Rect2(x, 202, w, 26), Color(0, 0, 0, 0.65))
	var col := Color(0.95, 0.25, 0.25) if team == 0 else Color(0.3, 0.55, 1)
	if team == 0:
		draw_rect(Rect2(x + 3, 205, (w - 6) * frac, 20), col)
	else:
		draw_rect(Rect2(x + 3 + (w - 6) * (1 - frac), 205, (w - 6) * frac, 20), col)

# ---------- logika battle ----------

func _schedule(delay: float, fn: Callable) -> void:
	scheduled.append({"time": clock + delay, "fn": fn})

func _banner(text: String, color := Color.WHITE) -> void:
	banner_label.text = text
	banner_label.add_theme_color_override("font_color", color)
	banner_until = clock + 2.6
	print("EVENT t=%.1f %s" % [clock, text])

func _is_ko(f: Dictionary) -> bool:
	return f["ko_until"] > clock

func _shield_active(f: Dictionary) -> bool:
	return f["shield_until"] > clock

func _attack(team: int) -> void:
	if round_over:
		return
	var f: Dictionary = fighters[team]
	var foe: Dictionary = fighters[1 - team]
	if f["busy"] or _is_ko(f) or clock < f["cooldown_until"]:
		return
	f["busy"] = true
	f["attack_count"] += 1
	var melee: bool = f["attack_count"] % 2 == 1
	var target_crystal := _is_ko(foe)
	# Gerbang demo: serangan pertama merah dijawab TAHAN biru (counter terbaca).
	if demo and not first_exchange_done and team == 0:
		first_exchange_done = true
		_schedule(0.25, func(): _tahan(1))
	if melee:
		var dest_x: float
		if target_crystal:
			dest_x = CRYSTAL_X[1 - team] - f["dir"] * 120.0
		else:
			dest_x = foe["wrap"].position.x - f["dir"] * 92.0
		f["rig"].play_anim("run")
		_move_to(f, Vector2(dest_x, LANE_Y), 0.38, func():
			f["rig"].play_anim("attack_melee")
			_sfx("sfx_prank_wind_blast.wav", -10)
			_schedule(0.28, func():
				_land_hit(team, target_crystal, rng.randi_range(24, 30), "pukulan")
				_schedule(0.3, func(): _return_home(f))))
	else:
		f["rig"].play_anim("attack_ranged")
		_schedule(0.25, func():
			_spawn_projectile(team, target_crystal)
			_schedule(0.45, func(): _finish_action(f)))

func _tahan(team: int) -> void:
	if round_over:
		return
	var f: Dictionary = fighters[team]
	if f["busy"] or _is_ko(f) or clock < f["cooldown_until"]:
		return
	f["shield_until"] = clock + 2.0
	f["rig"].play_anim("shield")
	_banner("%s (%s) PASANG PERISAI!" % [f["name"], f["char"]],
		Color(0.6, 0.9, 1))
	_sfx("sfx_counter_sting.wav", -12)
	_schedule(2.0, func():
		if not _is_ko(f) and not f["busy"] and not round_over:
			f["rig"].play_anim("idle"))

func _land_hit(team: int, target_crystal: bool, dmg: int, kind: String) -> void:
	if round_over:
		return
	var f: Dictionary = fighters[team]
	var foe: Dictionary = fighters[1 - team]
	if _is_ko(f):
		return  # proyektil/pukulan yang sudah KO tidak mendarat
	if target_crystal or _is_ko(foe):
		_damage_crystal(1 - team, 50, f)
		return
	if _shield_active(foe):
		# Serangan kena perisai -> serangan balik.
		foe["shield_until"] = -1.0
		_banner("KENA PERISAI! %s SERANGAN BALIK ke %s!" % [foe["name"], f["name"]],
			Color(0.6, 0.9, 1))
		_sfx("sfx_counter_sting.wav", -4)
		_shot("tahan_counter")
		foe["rig"].play_anim("attack_melee")
		f["rig"].play_anim("knockback")
		_apply_damage(f, 18, foe, "serangan balik")
		hitstop = 0.08
		return
	_apply_damage(foe, dmg, f, kind)
	hitstop = 0.07
	if dmg >= 28:
		shake_t = 0.18
	_shot("melee_hit")

func _apply_damage(victim: Dictionary, dmg: int, attacker: Dictionary, kind: String) -> void:
	victim["hp"] = maxi(0, victim["hp"] - dmg)
	_update_hp_bar(victim)
	_floater(victim["wrap"].position + Vector2(0, -185), "-%d" % dmg,
		Color(1, 0.85, 0.3) if dmg < 28 else Color(1, 0.4, 0.3), 52 if dmg < 28 else 64)
	_banner("%s (%s) %s %s: -%d!" % [attacker["name"], attacker["char"], kind,
		victim["name"], dmg])
	_sfx("sfx_prank_giant_head.wav", -8)
	if victim["hp"] <= 0:
		_ko(victim, attacker)
	elif dmg >= 28:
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
	victim["rig"].play_anim("ko")
	_banner("KO! %s tumbang! %s bebas serang kristal!" % [victim["name"], attacker["name"]],
		Color(1, 0.5, 0.4))
	_sfx("sfx_crowd_oooh.wav", -4)
	_announce("KO! %s tumbang!" % victim["name"])
	shake_t = 0.25
	_shot("ko")
	_schedule(RESPAWN_TIME, func():
		if round_over:
			return
		victim["hp"] = FIGHTER_HP
		_update_hp_bar(victim)
		victim["wrap"].position = Vector2(CRYSTAL_X[victim["team"]] + victim["dir"] * 150.0, LANE_Y)
		victim["rig"].play_anim("run")
		_banner("%s bangkit lagi!" % victim["name"], Color(0.7, 1, 0.7))
		_move_to(victim, victim["home"], 0.7, func():
			victim["rig"].play_anim("idle")))

func _damage_crystal(team: int, dmg: int, attacker: Dictionary) -> void:
	if round_over:
		return
	crystal_hp[team] = maxi(0, crystal_hp[team] - dmg)
	crystal_flash[team] = 0.25
	shake_t = 0.22
	hitstop = 0.06
	_floater(Vector2(CRYSTAL_X[team], LANE_Y - 330), "-%d" % dmg, Color(1, 0.45, 0.4), 64)
	_banner("%s menghantam KRISTAL %s: -%d!" % [attacker["name"],
		"MERAH" if team == 0 else "BIRU", dmg], Color(1, 0.6, 0.5))
	_sfx("sfx_chaos.wav", -6)
	_shot("crystal_hit")
	if crystal_hp[team] <= 0:
		_end_round(1 - team, "Kristal %s HANCUR!" % ("MERAH" if team == 0 else "BIRU"))

func _spawn_projectile(team: int, target_crystal: bool) -> void:
	var f: Dictionary = fighters[team]
	var foe: Dictionary = fighters[1 - team]
	var spr := Sprite2D.new()
	if team == 0:
		spr.texture = load("res://assets/rig/ironman/weapon_repulsor.png")
		spr.scale = Vector2(0.55, 0.55)
		_sfx("sfx_prank_wind_blast.wav", -8)
	else:
		spr.texture = load("res://assets/rig/captain/weapon_shield.png")
		spr.scale = Vector2(0.85, 0.85)
		f["rig"].weapon_sprite.visible = false
		_sfx("sfx_prank_wind_blast.wav", -8)
	spr.z_index = 30
	var from: Vector2 = f["wrap"].position + Vector2(f["dir"] * 55, -105)
	var to: Vector2
	if target_crystal or _is_ko(foe):
		to = Vector2(CRYSTAL_X[1 - team], LANE_Y - 150)
	else:
		to = foe["wrap"].position + Vector2(0, -95)
	spr.position = from
	add_child(spr)
	projectiles.append({"spr": spr, "from": from, "to": to, "t": 0.0, "dur": 0.38,
		"team": team, "target_crystal": target_crystal})

func _move_to(f: Dictionary, dest: Vector2, dur: float, on_done: Callable) -> void:
	f["move"] = {"from": f["wrap"].position, "to": dest, "t": 0.0, "dur": dur,
		"on_done": on_done}

func _return_home(f: Dictionary) -> void:
	if _is_ko(f):
		f["busy"] = false
		return
	f["rig"].play_anim("run")
	_move_to(f, f["home"], 0.42, func(): _finish_action(f))

func _finish_action(f: Dictionary) -> void:
	f["busy"] = false
	f["cooldown_until"] = clock + 0.8
	if not _is_ko(f) and not round_over:
		f["rig"].play_anim("idle")

func _update_hp_bar(f: Dictionary) -> void:
	var frac := float(f["hp"]) / FIGHTER_HP
	f["bar_fg"].size.x = 100.0 * frac
	f["bar_fg"].color = Color(0.3, 0.95, 0.4) if frac > 0.5 else \
		(Color(1, 0.85, 0.3) if frac > 0.25 else Color(1, 0.3, 0.25))

func _floater(pos: Vector2, text: String, color: Color, size: int) -> void:
	var l := Label.new()
	l.text = text
	l.position = pos + Vector2(-70, -30)
	l.size = Vector2(140, 70)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_shadow_color", Color.BLACK)
	l.add_theme_constant_override("shadow_offset_x", 3)
	l.add_theme_constant_override("shadow_offset_y", 3)
	l.z_index = 40
	add_child(l)
	floaters.append({"label": l, "t": 0.0})

func _ai_act(team: int) -> void:
	if not demo or round_over:
		return
	var f: Dictionary = fighters[team]
	var foe: Dictionary = fighters[1 - team]
	if not f["busy"] and not _is_ko(f) and clock >= f["cooldown_until"]:
		if _is_ko(foe):
			_attack(team)  # serang kristal
		elif foe["busy"] and rng.randf() < 0.4 and not _shield_active(f):
			_tahan(team)
		else:
			_attack(team)

func _end_round(win_team: int, reason: String) -> void:
	if round_over:
		return
	round_over = true
	winner = win_team
	win_at = clock
	var w: Dictionary = fighters[win_team]
	var l: Dictionary = fighters[1 - win_team]
	w["busy"] = false
	w["rig"].play_anim("win")
	if not _is_ko(l):
		l["rig"].play_anim("ko")
	_banner("%s %s MENANG!" % [reason, w["name"]], Color(1, 0.9, 0.3))
	cta_label.text = "%s MENANG!" % w["name"].to_upper()
	_sfx("jingle_winner.wav", -4)
	_sfx("sfx_crowd_cheer.wav", -6)
	_announce("%s menang!" % w["name"])
	shake_t = 0.3
	_shot("win")
	if demo and frames_dir == "":
		_schedule(5.0, func(): _reset_round())

func _reset_round() -> void:
	clock = 0.0
	timer_left = ROUND_TIME
	round_over = false
	winner = -1
	win_at = -1.0
	first_exchange_done = false
	crystal_hp = [CRYSTAL_HP, CRYSTAL_HP]
	scheduled.clear()
	for p in projectiles:
		p["spr"].queue_free()
	projectiles.clear()
	for i in fighters.size():
		var f: Dictionary = fighters[i]
		f["hp"] = FIGHTER_HP
		f["busy"] = false
		f["ko_until"] = -1.0
		f["shield_until"] = -1.0
		f["cooldown_until"] = 0.0
		f["attack_count"] = 0
		f["move"] = null
		f["wrap"].position = f["home"]
		f["rig"].weapon_sprite.visible = true
		f["rig"].play_anim("idle")
		_update_hp_bar(f)
	cta_label.text = "KOMEN \"SERANG\" BUAT MUKUL LAWANMU!"
	_banner("DUEL DIMULAI! KO-kan lawanmu, hancurkan kristalnya!", Color(1, 0.9, 0.3))
	_schedule(1.0, func(): _ai_act(0))

# ---------- loop ----------

func _process(delta: float) -> void:
	if hitstop > 0:
		hitstop -= delta
		_capture_frame()
		return
	clock += delta
	if not round_over:
		timer_left -= delta
		if timer_left <= 0:
			timer_left = 0
			if crystal_hp[0] == crystal_hp[1]:
				_end_round(0 if fighters[0]["hp"] >= fighters[1]["hp"] else 1,
					"Waktu habis!")
			else:
				_end_round(0 if crystal_hp[0] > crystal_hp[1] else 1, "Waktu habis!")
	# jadwal
	var due := scheduled.filter(func(s): return s["time"] <= clock)
	scheduled = scheduled.filter(func(s): return s["time"] > clock)
	for s in due:
		s["fn"].call()
	# gerakan dash / pulang
	for f in fighters:
		if f["move"] != null:
			var m: Dictionary = f["move"]
			m["t"] += delta
			var t: float = clampf(m["t"] / m["dur"], 0, 1)
			f["wrap"].position = m["from"].lerp(m["to"], t * t * (3 - 2 * t))
			if t >= 1.0:
				f["move"] = null
				m["on_done"].call()
		f["name_label"].position.x = clampf(-150.0,
			-f["wrap"].position.x + 8.0, 1080.0 - f["wrap"].position.x - 308.0)
		# gelembung perisai mengikuti status TAHAN
		var target_scale := Vector2(4.2, 5.2) if _shield_active(f) else Vector2.ZERO
		f["rig"].bubble.scale = f["rig"].bubble.scale.lerp(target_scale, delta * 14)
	# proyektil
	for p in projectiles.duplicate():
		p["t"] += delta
		var t: float = clampf(p["t"] / p["dur"], 0, 1)
		p["spr"].position = p["from"].lerp(p["to"], t)
		p["spr"].rotation += delta * 14.0
		if t >= 1.0:
			projectiles.erase(p)
			p["spr"].queue_free()
			if p["team"] == 1:
				fighters[1]["rig"].weapon_sprite.visible = true
			_land_hit(p["team"], p["target_crystal"], rng.randi_range(16, 22),
				"repulsor" if p["team"] == 0 else "lempar perisai")
	# damage number melayang
	for fl in floaters.duplicate():
		fl["t"] += delta
		fl["label"].position.y -= delta * 90
		fl["label"].modulate.a = clampf(1.2 - fl["t"], 0, 1)
		if fl["t"] > 1.1:
			floaters.erase(fl)
			fl["label"].queue_free()
	# AI demo
	if demo and not round_over:
		for team in 2:
			var f: Dictionary = fighters[team]
			if clock >= f["ai_next"]:
				f["ai_next"] = clock + rng.randf_range(1.25, 1.75)
				_ai_act(team)
	# HUD
	timer_label.text = "%d:%02d" % [int(timer_left) / 60, int(timer_left) % 60]
	hud_crystal_labels[0].text = "KRISTAL MERAH %d" % crystal_hp[0]
	hud_crystal_labels[1].text = "%d KRISTAL BIRU" % crystal_hp[1]
	if clock > banner_until and banner_label.text != "":
		banner_label.text = ""
	for team in 2:
		crystal_flash[team] = maxf(0, crystal_flash[team] - delta)
	shake_t = maxf(0, shake_t - delta)
	queue_redraw()
	_capture_frame()
	if (frames_dir != "" or Engine.time_scale > 1.0) and ((win_at > 0 and clock > win_at + 2.0) or clock > 75.0):
		print("CAPTURE_DONE frames=%d winner=%d crystal=%s" % [frame_count, winner, crystal_hp])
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
	# ambil sesudah frame ini tergambar
	await get_tree().process_frame
	await get_tree().process_frame
	var img := get_viewport().get_texture().get_image()
	img.save_png("%s/%s.png" % [shots_dir, name])
	print("SHOT ", name)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match (event as InputEventKey).keycode:
			KEY_A: demo = false; _attack(0)
			KEY_S: demo = false; _tahan(0)
			KEY_K: demo = false; _attack(1)
			KEY_L: demo = false; _tahan(1)
			KEY_D: demo = not demo
			KEY_H: host_panel.visible = not host_panel.visible
			KEY_R: _reset_round()
