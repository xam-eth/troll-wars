class_name FighterRig
extends Node2D
## Rig cutout bersama (PLAN-BATTLE-RIG gerbang 2): Skeleton2D/Bone2D +
## AnimationPlayer + AnimationTree, 9 animasi yang sama untuk semua karakter.
## Tulang diturunkan dari pivot rig.json; origin node = titik kaki di lantai,
## tinggi tampil 150px di kanvas 1080x1920. Menghadap kanan; set_facing(-1)
## membalik. weapon_mode "glow" (repulsor, muncul saat ranged/win) atau
## "shield" (perisai Captain, selalu di lengan dekat).

const PART_BONE := {
	"torso": "hips", "head": "head",
	"arm_far_upper": "arm_far_upper", "arm_far_fore": "arm_far_fore",
	"arm_near_upper": "arm_near_upper", "arm_near_fore": "arm_near_fore",
	"leg_far_thigh": "leg_far_thigh", "leg_far_shin": "leg_far_shin",
	"leg_near_thigh": "leg_near_thigh", "leg_near_shin": "leg_near_shin",
}
const BONE_PARENT := {
	"hips": "", "head": "hips",
	"arm_far_upper": "hips", "arm_far_fore": "arm_far_upper",
	"arm_near_upper": "hips", "arm_near_fore": "arm_near_upper",
	"leg_far_thigh": "hips", "leg_far_shin": "leg_far_thigh",
	"leg_near_thigh": "hips", "leg_near_shin": "leg_near_thigh",
}
const BONE_PIVOT_PART := {
	"hips": "torso", "head": "head",
	"arm_far_upper": "arm_far_upper", "arm_far_fore": "arm_far_fore",
	"arm_near_upper": "arm_near_upper", "arm_near_fore": "arm_near_fore",
	"leg_far_thigh": "leg_far_thigh", "leg_far_shin": "leg_far_shin",
	"leg_near_thigh": "leg_near_thigh", "leg_near_shin": "leg_near_shin",
}
const ANIMS := ["idle", "run", "attack_melee", "attack_ranged", "hit",
	"knockback", "ko", "win", "shield"]

var playback: AnimationNodeStateMachinePlayback
var skeleton: Skeleton2D
var weapon_sprite: Sprite2D
var bubble: Sprite2D
var weapon_mode := "glow"
var widen := 1.3
var facing := 1
var foot_offset := 54.0

func setup(asset_dir: String, weapon_name: String, mode: String, widen_x: float) -> void:
	weapon_mode = mode
	widen = widen_x
	var meta: Dictionary = JSON.parse_string(
		FileAccess.get_file_as_string(asset_dir + "/rig.json"))
	var hips_pivot: Array = meta["parts"]["torso"]["pivot_rig"]
	foot_offset = (300.0 - float(hips_pivot[1])) * 0.5
	skeleton = Skeleton2D.new()
	skeleton.name = "Skeleton2D"
	skeleton.position = Vector2(0, -foot_offset)
	add_child(skeleton)
	_apply_scale()
	var pivots := {}
	for bname in BONE_PIVOT_PART:
		var p: Array = meta["parts"][BONE_PIVOT_PART[bname]]["pivot_rig"]
		pivots[bname] = Vector2(p[0], p[1])
	var bones := {}
	for bname in BONE_PARENT:
		var bone := Bone2D.new()
		bone.name = bname
		var parent: String = BONE_PARENT[bname]
		bone.position = pivots[bname] - (pivots[parent] if parent != "" else pivots["hips"])
		if parent == "":
			bone.position = Vector2.ZERO
		bone.rest = Transform2D(0, bone.position)
		bones[bname] = bone
	for bname in BONE_PARENT:
		var parent: String = BONE_PARENT[bname]
		if parent == "":
			skeleton.add_child(bones[bname])
		else:
			bones[parent].add_child(bones[bname])
	for bname in bones:
		bones[bname].set_length(40.0)
	for part in PART_BONE:
		var info: Dictionary = meta["parts"][part]
		var spr := Sprite2D.new()
		spr.name = "spr_" + part
		spr.texture = load(asset_dir + "/" + info["file"])
		var size: Array = info["size"]
		var off: Array = info["offset_in_part"]
		spr.position = Vector2(size[0] / 2.0 - off[0], size[1] / 2.0 - off[1])
		spr.z_as_relative = false
		spr.z_index = int(info["z"])
		bones[PART_BONE[part]].add_child(spr)
	# Senjata di tulang lengan bawah dekat.
	var winfo: Dictionary = meta["parts"][weapon_name]
	weapon_sprite = Sprite2D.new()
	weapon_sprite.name = "weapon"
	weapon_sprite.texture = load(asset_dir + "/" + winfo["file"])
	if weapon_mode == "shield":
		var wp: Array = winfo["pivot_rig"]
		var fp: Array = meta["parts"]["arm_near_fore"]["pivot_rig"]
		var wsz: Array = winfo["size"]
		var woff: Array = winfo["offset_in_part"]
		weapon_sprite.position = Vector2(wp[0] - fp[0], wp[1] - fp[1]) \
			+ Vector2(wsz[0] / 2.0 - woff[0], wsz[1] / 2.0 - woff[1])
	else:
		weapon_sprite.position = Vector2(10, 60)
		weapon_sprite.scale = Vector2.ZERO
	weapon_sprite.z_as_relative = false
	weapon_sprite.z_index = 9
	bones["arm_near_fore"].add_child(weapon_sprite)
	# Gelembung perisai TAHAN + bintang KO (glow prosedural bersama).
	var glow: Texture2D = load("res://assets/rig/ironman/weapon_repulsor.png")
	bubble = Sprite2D.new()
	bubble.name = "shield_bubble"
	bubble.texture = glow
	bubble.position = Vector2(6, -70)
	bubble.scale = Vector2.ZERO
	bubble.modulate = Color(0.4, 0.9, 1, 0.55)
	bubble.z_as_relative = false
	bubble.z_index = 10
	bones["hips"].add_child(bubble)
	var stars := Node2D.new()
	stars.name = "ko_stars"
	stars.position = Vector2(0, -62)
	stars.scale = Vector2.ZERO
	stars.z_as_relative = false
	stars.z_index = 11
	bones["head"].add_child(stars)
	for i in 3:
		var st := Sprite2D.new()
		st.texture = glow
		st.modulate = Color(1, 0.9, 0.3)
		st.scale = Vector2(0.35, 0.35)
		st.position = Vector2(cos(i * TAU / 3.0) * 45, sin(i * TAU / 3.0) * 14)
		stars.add_child(st)
	_build_animations()

func _apply_scale() -> void:
	if skeleton:
		skeleton.scale = Vector2(0.5 * widen * facing, 0.5)

func set_facing(dir: int) -> void:
	facing = dir
	_apply_scale()

func play_anim(anim_name: String) -> void:
	if playback:
		playback.travel(anim_name)

func current_anim() -> String:
	return playback.get_current_node() if playback else ""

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
	var chain := []
	var cur := b
	while cur != "":
		chain.push_front(cur)
		cur = BONE_PARENT[cur]
	return "Skeleton2D/" + "/".join(chain)

func _build_animations() -> void:
	var lib := AnimationLibrary.new()
	var defs := _anim_defs()
	for anim_name in defs:
		var d: Dictionary = defs[anim_name]
		var anim := Animation.new()
		anim.length = d["len"]
		anim.loop_mode = Animation.LOOP_LINEAR if d.get("loop", false) else Animation.LOOP_NONE
		for bone in d.get("rot", {}):
			_rot(anim, _bone_path(bone), d["rot"][bone])
		if d.has("hips_pos"):
			_track(anim, _bone_path("hips") + ":position", d["hips_pos"])
		_track(anim, "Skeleton2D:modulate",
			d.get("flash", [[0.0, Color.WHITE], [d["len"], Color.WHITE]]))
		if weapon_mode == "glow":
			_track(anim, _bone_path("arm_near_fore") + "/weapon:scale",
				d.get("weapon", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		_track(anim, _bone_path("hips") + "/shield_bubble:scale",
			d.get("shield", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		_track(anim, _bone_path("head") + "/ko_stars:scale",
			d.get("stars", [[0.0, Vector2.ZERO], [d["len"], Vector2.ZERO]]))
		if d.has("stars_rot"):
			_track(anim, _bone_path("head") + "/ko_stars:rotation", d["stars_rot"])
		lib.add_animation(anim_name, anim)
	var player := AnimationPlayer.new()
	player.name = "AnimationPlayer"
	player.add_animation_library("", lib)
	add_child(player)
	var sm := AnimationNodeStateMachine.new()
	for anim_name in ANIMS:
		var node := AnimationNodeAnimation.new()
		node.animation = anim_name
		sm.add_node(anim_name, node)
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

