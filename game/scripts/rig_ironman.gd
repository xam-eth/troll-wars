extends Node2D
## Gerbang 1 PLAN-BATTLE-RIG: rig cutout Iron Man (Skeleton2D/Bone2D +
## AnimationPlayer + AnimationTree), 11 potongan, tampil 150px di 1080x1920.
## Scene uji saja — bukan battle, bukan layar siaran.
## Tombol 1-9 ganti animasi, Space berikutnya, otomatis berganti tiap 2 dtk.
## Mode bukti: -- --shot=run:0.2 --out=/path.png  |  -- --frames=/dir

const PARTS := {
	"torso": "hips", "head": "head",
	"arm_far_upper": "arm_far_upper", "arm_far_fore": "arm_far_fore",
	"arm_near_upper": "arm_near_upper", "arm_near_fore": "arm_near_fore",
	"leg_far_thigh": "leg_far_thigh", "leg_far_shin": "leg_far_shin",
	"leg_near_thigh": "leg_near_thigh", "leg_near_shin": "leg_near_shin",
}
# tulang: [induk, posisi relatif terhadap induk (ruang rig 300px)]
const BONES := {
	"hips": ["", Vector2(0, 0)],
	"head": ["hips", Vector2(0, -104)],
	"arm_far_upper": ["hips", Vector2(25, -41)],
	"arm_far_fore": ["arm_far_upper", Vector2(7, 23)],
	"arm_near_upper": ["hips", Vector2(-16, -93)],
	"arm_near_fore": ["arm_near_upper", Vector2(-5, 47)],
	"leg_far_thigh": ["hips", Vector2(20, 4)],
	"leg_far_shin": ["leg_far_thigh", Vector2(-2, 36)],
	"leg_near_thigh": ["hips", Vector2(0, 0)],
	"leg_near_shin": ["leg_near_thigh", Vector2(-2, 41)],
}
const ANIMS := ["idle", "run", "attack_melee", "attack_ranged", "hit",
	"knockback", "ko", "win", "shield"]

var playback: AnimationNodeStateMachinePlayback
var label: Label
var idx := 0
var timer := 0.0
var auto := true
var shot := ""
var shot_time := 0.0
var out_path := ""
var frames_dir := ""
var frame_count := 0

func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--shot="):
			var p := a.trim_prefix("--shot=").split(":")
			shot = p[0]; shot_time = float(p[1]) if p.size() > 1 else 0.0
			auto = false
		elif a.begins_with("--out="):
			out_path = a.trim_prefix("--out=")
		elif a.begins_with("--frames="):
			frames_dir = a.trim_prefix("--frames="); auto = false
	_build_background()
	_build_rig()
	_build_dummy()
	label = Label.new()
	label.position = Vector2(40, 60)
	label.add_theme_font_size_override("font_size", 64)
	label.add_theme_color_override("font_shadow_color", Color.BLACK)
	label.add_theme_constant_override("shadow_offset_x", 3)
	label.add_theme_constant_override("shadow_offset_y", 3)
	add_child(label)
	var help := Label.new()
	help.text = "UJI RIG — tombol 1-9 / Space ganti animasi"
	help.position = Vector2(40, 150)
	help.add_theme_font_size_override("font_size", 36)
	add_child(help)
	if shot != "":
		_play(shot)
	elif frames_dir != "":
		_play("idle")
	else:
		_play("idle")

func _build_background() -> void:
	var bg := TextureRect.new()
	bg.texture = load("res://assets/arena.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.size = Vector2(1080, 1920)
	bg.modulate = Color(0.42, 0.42, 0.58)
	add_child(bg)
	var floor_line := ColorRect.new()
	floor_line.color = Color(1, 1, 1, 0.35)
	floor_line.position = Vector2(60, 1000)
	floor_line.size = Vector2(960, 4)
	add_child(floor_line)

func _build_dummy() -> void:
	# Lawan dummy siluet untuk membaca skala (bukan karakter final).
	var s := Sprite2D.new()
	s.texture = load("res://assets/chars-avengers/blue1.png")
	var h := s.texture.get_height()
	s.scale = Vector2(-150.0 / h, 150.0 / h)
	s.modulate = Color(0.25, 0.3, 0.55, 0.9)
	s.position = Vector2(680, 1000 - 75)
	add_child(s)
	var l := Label.new()
	l.text = "dummy"
	l.position = Vector2(630, 1015)
	l.add_theme_font_size_override("font_size", 32)
	add_child(l)

func _build_rig() -> void:
	var meta: Dictionary = JSON.parse_string(
		FileAccess.get_file_as_string("res://assets/rig/ironman/rig.json"))
	var skel := Skeleton2D.new()
	skel.name = "Skeleton2D"
	skel.position = Vector2(400, 1000 - 54)  # kaki di y=1000, tinggi tampil 150px
	skel.scale = Vector2(0.65, 0.5)  # lebar 1.3x: profil samping terlalu kurus
	add_child(skel)
	var bones := {}
	for bname in BONES:
		var bone := Bone2D.new()
		bone.name = bname
		bone.position = BONES[bname][1]
		bone.rest = Transform2D(0, bone.position)
		bones[bname] = bone
	for bname in BONES:
		var parent: String = BONES[bname][0]
		if parent == "":
			skel.add_child(bones[bname])
		else:
			bones[parent].add_child(bones[bname])
	for bname in bones:
		bones[bname].set_length(40.0)
	for part in PARTS:
		var info: Dictionary = meta["parts"][part]
		var spr := Sprite2D.new()
		spr.name = "spr_" + part
		spr.texture = load("res://assets/rig/ironman/" + info["file"])
		var size: Array = info["size"]
		var off: Array = info["offset_in_part"]
		spr.position = Vector2(size[0] / 2.0 - off[0], size[1] / 2.0 - off[1])
		spr.z_as_relative = false
		spr.z_index = int(info["z"])
		bones[PARTS[part]].add_child(spr)
	# Senjata repulsor di tangan dekat + gelembung perisai + bintang KO.
	var weapon := Sprite2D.new()
	weapon.name = "weapon"
	weapon.texture = load("res://assets/rig/ironman/weapon_repulsor.png")
	weapon.position = Vector2(10, 60)
	weapon.scale = Vector2.ZERO
	weapon.z_as_relative = false
	weapon.z_index = 9
	bones["arm_near_fore"].add_child(weapon)
	var shield := Sprite2D.new()
	shield.name = "shield_bubble"
	shield.texture = weapon.texture
	shield.position = Vector2(6, -70)
	shield.scale = Vector2.ZERO
	shield.modulate = Color(0.4, 0.9, 1, 0.55)
	shield.z_as_relative = false
	shield.z_index = 10
	bones["hips"].add_child(shield)
	var stars := Node2D.new()
	stars.name = "ko_stars"
	stars.position = Vector2(0, -62)
	stars.scale = Vector2.ZERO
	stars.z_as_relative = false
	stars.z_index = 11
	bones["head"].add_child(stars)
	for i in 3:
		var st := Sprite2D.new()
		st.texture = weapon.texture
		st.modulate = Color(1, 0.9, 0.3)
		st.scale = Vector2(0.35, 0.35)
		st.position = Vector2(cos(i * TAU / 3.0) * 45, sin(i * TAU / 3.0) * 14)
		stars.add_child(st)
	_build_animations(skel)

func _track(anim: Animation, path: String, keys: Array) -> void:
	var t := anim.add_track(Animation.TYPE_VALUE)
	anim.track_set_path(t, NodePath(path))
	anim.track_set_interpolation_type(t, Animation.INTERPOLATION_CUBIC)
	for k in keys:
		anim.track_insert_key(t, k[0], k[1])

func _rot(anim: Animation, bone_path: String, keys_deg: Array) -> void:
	var keys := []
	for k in keys_deg:
		keys.append([k[0], deg_to_rad(k[1])])
	_track(anim, bone_path + ":rotation", keys)

func _bone_path(b: String) -> String:
	# path dari root scene (AnimationPlayer root_node = scene ini)
	var chain := []
	var cur := b
	while cur != "":
		chain.push_front(cur)
		cur = BONES[cur][0]
	return "Skeleton2D/" + "/".join(chain)

func _build_animations(_skel: Skeleton2D) -> void:
	var lib := AnimationLibrary.new()
	var defs := _anim_defs()
	for name in defs:
		var d: Dictionary = defs[name]
		var anim := Animation.new()
		anim.length = d["len"]
		anim.loop_mode = Animation.LOOP_LINEAR if d.get("loop", false) else Animation.LOOP_NONE
		for bone in d.get("rot", {}):
			_rot(anim, _bone_path(bone), d["rot"][bone])
		if d.has("hips_pos"):
			_track(anim, _bone_path("hips") + ":position", d["hips_pos"])
		_track(anim, "Skeleton2D:modulate",
			d.get("flash", [[0.0, Color.WHITE], [d["len"], Color.WHITE]]))
		_track(anim, _bone_path("arm_near_fore") + "/weapon:scale",
			d.get("weapon", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		_track(anim, _bone_path("hips") + "/shield_bubble:scale",
			d.get("shield", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		_track(anim, _bone_path("head") + "/ko_stars:scale",
			d.get("stars", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		if d.has("stars_rot"):
			_track(anim, _bone_path("head") + "/ko_stars:rotation", d["stars_rot"])
		lib.add_animation(name, anim)
	var player := AnimationPlayer.new()
	player.name = "AnimationPlayer"
	player.add_animation_library("", lib)
	add_child(player)
	var sm := AnimationNodeStateMachine.new()
	for name in ANIMS:
		var node := AnimationNodeAnimation.new()
		node.animation = name
		sm.add_node(name, node)
	for a in ANIMS:
		for b in ANIMS:
			if a != b:
				var tr := AnimationNodeStateMachineTransition.new()
				tr.xfade_time = 0.08
				sm.add_transition(a, b, tr)
	var start_tr := AnimationNodeStateMachineTransition.new()
	start_tr.advance_mode = AnimationNodeStateMachineTransition.ADVANCE_MODE_AUTO
	sm.add_transition("Start", "idle", start_tr)
	var tree := AnimationTree.new()
	tree.name = "AnimationTree"
	tree.tree_root = sm
	tree.anim_player = NodePath("../AnimationPlayer")
	add_child(tree)
	tree.active = true
	playback = tree.get("parameters/playback")

func _anim_defs() -> Dictionary:
	# rotasi tulang dalam derajat; positif = searah jarum jam (menghadap kanan,
	# lengan/kaki berayun ke depan = negatif untuk anggota yang menggantung).
	return {
		"idle": {"len": 1.2, "loop": true, "rot": {
			"hips": [[0, 0], [0.6, 1.5], [1.2, 0]],
			"head": [[0, 0], [0.6, -2], [1.2, 0]],
			"arm_near_upper": [[0, 0], [0.6, -4], [1.2, 0]],
			"arm_far_upper": [[0, 0], [0.6, 3], [1.2, 0]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.6, Vector2(0, -4)], [1.2, Vector2(0, 0)]]},
		"run": {"len": 0.45, "loop": true, "rot": {
			"hips": [[0, 6], [0.45, 6]],
			"head": [[0, -4], [0.45, -4]],
			"leg_near_thigh": [[0, -38], [0.11, 0], [0.22, 34], [0.34, 0], [0.45, -38]],
			"leg_near_shin": [[0, 18], [0.11, 55], [0.22, 10], [0.34, 30], [0.45, 18]],
			"leg_far_thigh": [[0, 34], [0.11, 0], [0.22, -38], [0.34, 0], [0.45, 34]],
			"leg_far_shin": [[0, 10], [0.11, 30], [0.22, 18], [0.34, 55], [0.45, 10]],
			"arm_near_upper": [[0, 32], [0.22, -34], [0.45, 32]],
			"arm_near_fore": [[0, -38], [0.22, -62], [0.45, -38]],
			"arm_far_upper": [[0, -34], [0.22, 32], [0.45, -34]],
			"arm_far_fore": [[0, -62], [0.22, -38], [0.45, -62]]},
			"hips_pos": [[0, Vector2(0, -6)], [0.11, Vector2(0, 2)], [0.22, Vector2(0, -6)],
				[0.34, Vector2(0, 2)], [0.45, Vector2(0, -6)]]},
		"attack_melee": {"len": 0.5, "rot": {
			"hips": [[0, 0], [0.15, -8], [0.28, 14], [0.5, 0]],
			"arm_near_upper": [[0, 0], [0.15, 55], [0.28, -95], [0.4, -80], [0.5, 0]],
			"arm_near_fore": [[0, 0], [0.15, -70], [0.28, -6], [0.5, 0]],
			"arm_far_upper": [[0, 0], [0.28, 40], [0.5, 0]],
			"head": [[0, 0], [0.15, 6], [0.28, -8], [0.5, 0]],
			"leg_near_thigh": [[0, 0], [0.28, -22], [0.5, 0]],
			"leg_far_thigh": [[0, 0], [0.28, 18], [0.5, 0]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.15, Vector2(-8, 0)], [0.28, Vector2(26, -4)], [0.5, Vector2(0, 0)]]},
		"attack_ranged": {"len": 0.5, "rot": {
			"hips": [[0, 0], [0.15, -6], [0.25, 8], [0.5, 0]],
			"arm_near_upper": [[0, 0], [0.15, -88], [0.38, -88], [0.5, 0]],
			"arm_near_fore": [[0, 0], [0.15, -4], [0.38, -4], [0.5, 0]],
			"arm_far_upper": [[0, 0], [0.25, 34], [0.5, 0]],
			"head": [[0, 0], [0.25, -4], [0.5, 0]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.25, Vector2(-10, 0)], [0.5, Vector2(0, 0)]],
			"weapon": [[0, Vector2.ZERO], [0.14, Vector2.ZERO], [0.2, Vector2(1.6, 1.6)],
				[0.3, Vector2(1.1, 1.1)], [0.42, Vector2.ZERO], [0.5, Vector2.ZERO]]},
		"hit": {"len": 0.25, "rot": {
			"hips": [[0, 0], [0.08, -13], [0.25, 0]],
			"head": [[0, 0], [0.08, -18], [0.25, 0]],
			"arm_near_upper": [[0, 0], [0.08, 38], [0.25, 0]],
			"arm_far_upper": [[0, 0], [0.08, 30], [0.25, 0]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.08, Vector2(-16, -2)], [0.25, Vector2(0, 0)]],
			"flash": [[0, Color(2.2, 2.2, 2.2)], [0.12, Color.WHITE], [0.25, Color.WHITE]]},
		"knockback": {"len": 0.4, "rot": {
			"hips": [[0, 0], [0.15, -32], [0.4, -10]],
			"head": [[0, 0], [0.15, -24], [0.4, -8]],
			"arm_near_upper": [[0, 0], [0.15, 85], [0.4, 30]],
			"arm_far_upper": [[0, 0], [0.15, 70], [0.4, 25]],
			"leg_near_thigh": [[0, 0], [0.15, -42], [0.4, -12]],
			"leg_far_thigh": [[0, 0], [0.15, 26], [0.4, 8]],
			"leg_near_shin": [[0, 0], [0.15, 48], [0.4, 14]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.15, Vector2(-72, -52)], [0.3, Vector2(-96, -18)], [0.4, Vector2(-100, 0)]],
			"flash": [[0, Color(2.2, 2.2, 2.2)], [0.15, Color.WHITE], [0.4, Color.WHITE]]},
		"ko": {"len": 1.2, "rot": {
			"hips": [[0, 0], [0.3, -78], [0.45, -84], [0.9, -84], [1.2, 0]],
			"head": [[0, 0], [0.3, -16], [0.9, -16], [1.2, 0]],
			"arm_near_upper": [[0, 0], [0.3, 96], [0.9, 96], [1.2, 0]],
			"arm_far_upper": [[0, 0], [0.3, 80], [0.9, 80], [1.2, 0]],
			"leg_near_thigh": [[0, 0], [0.3, -14], [0.9, -14], [1.2, 0]],
			"leg_near_shin": [[0, 0], [0.3, 22], [0.9, 22], [1.2, 0]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.3, Vector2(-58, 26)], [0.9, Vector2(-58, 26)], [1.2, Vector2(0, 0)]],
			"stars": [[0, Vector2.ZERO], [0.3, Vector2.ZERO], [0.45, Vector2.ONE],
				[0.9, Vector2.ONE], [1.05, Vector2.ZERO], [1.2, Vector2.ZERO]],
			"stars_rot": [[0, 0.0], [1.2, TAU * 1.5]]},
		"win": {"len": 1.0, "loop": true, "rot": {
			"hips": [[0, 0], [0.5, -3], [1.0, 0]],
			"head": [[0, -8], [0.5, -13], [1.0, -8]],
			"arm_near_upper": [[0, -168], [0.5, -178], [1.0, -168]],
			"arm_near_fore": [[0, -10], [0.5, -4], [1.0, -10]],
			"arm_far_upper": [[0, 24], [0.5, 32], [1.0, 24]]},
			"hips_pos": [[0, Vector2(0, 0)], [0.25, Vector2(0, -20)], [0.5, Vector2(0, 0)],
				[0.75, Vector2(0, -20)], [1.0, Vector2(0, 0)]],
			"weapon": [[0, Vector2(0.9, 0.9)], [0.5, Vector2(1.3, 1.3)], [1.0, Vector2(0.9, 0.9)]]},
		"shield": {"len": 0.6, "rot": {
			"hips": [[0, 0], [0.15, -7], [0.45, -7], [0.6, 0]],
			"arm_near_upper": [[0, 0], [0.15, -72], [0.45, -72], [0.6, 0]],
			"arm_near_fore": [[0, 0], [0.15, -78], [0.45, -78], [0.6, 0]],
			"arm_far_upper": [[0, 0], [0.15, -55], [0.45, -55], [0.6, 0]],
			"head": [[0, 0], [0.15, 9], [0.45, 9], [0.6, 0]],
			"leg_near_thigh": [[0, 0], [0.15, -18], [0.45, -18], [0.6, 0]],
			"leg_far_thigh": [[0, 0], [0.15, 16], [0.45, 16], [0.6, 0]]},
			"shield": [[0, Vector2.ZERO], [0.15, Vector2(4.2, 5.2)], [0.45, Vector2(4.2, 5.2)],
				[0.6, Vector2.ZERO]]},
	}

func _play(name: String) -> void:
	idx = ANIMS.find(name)
	playback.travel(name)
	label.text = "IRON MAN - " + name.to_upper()
	timer = 0.0

func _process(delta: float) -> void:
	if shot != "":
		frame_count += 1
		if frame_count == 2:
			var player := get_node("AnimationPlayer") as AnimationPlayer
			(get_node("AnimationTree") as AnimationTree).active = false
			player.play(shot)
			player.seek(shot_time, true)
			player.pause()
		elif frame_count >= 5:
			_capture(out_path)
			get_tree().quit()
		return
	if frames_dir != "":
		# Rekam satu siklus semua animasi, 12 fps, untuk GIF bukti.
		frame_count += 1
		var seq := [["idle", 1.2], ["run", 0.9], ["attack_melee", 0.5],
			["attack_ranged", 0.5], ["hit", 0.25], ["knockback", 0.4],
			["ko", 1.2], ["win", 1.0], ["shield", 0.6]]
		var total := 0.0
		for s in seq: total += s[1]
		var t := frame_count / 12.0
		if t >= total:
			get_tree().quit()
			return
		var acc := 0.0
		for s in seq:
			if t < acc + s[1]:
				if playback.get_current_node() != s[0]:
					_play(s[0])
				break
			acc += s[1]
		_capture("%s/frame_%04d.png" % [frames_dir, frame_count])
		return
	if auto:
		timer += delta
		if timer >= 2.0:
			_play(ANIMS[(idx + 1) % ANIMS.size()])

func _capture(path: String) -> void:
	var img := get_viewport().get_texture().get_image()
	img.save_png(path)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		var k := (event as InputEventKey).keycode
		if k >= KEY_1 and k <= KEY_9:
			auto = false
			_play(ANIMS[k - KEY_1])
		elif k == KEY_SPACE:
			auto = false
			_play(ANIMS[(idx + 1) % ANIMS.size()])
