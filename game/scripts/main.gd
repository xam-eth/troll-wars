extends Node2D
## TROLL WARS skeleton (Tahap 2): arena + bridge handshake + event banners.
## Connects to the Node bridge at ws://127.0.0.1:8765, protocol_version "1.0"
## (docs/11). States here: BOOT/CONNECTING/IDLE/RECONNECTING/ERROR; match
## phases (CHALLENGE/JOIN/MATCH/...) arrive in later phases (docs/27).
## Smoke test: run with user arg --tw-smoke (after `--`); quits 0 once the
## simulator's 6 JOINs + 4 gift tiers have been applied, 1 on timeout.

const BRIDGE_URL := "ws://127.0.0.1:8765"
const PROTOCOL_VERSION := "1.0"
const CLIENT_VERSION := "0.1.0"
const CANVAS := Vector2(1080.0, 1920.0)
const ACK_TYPES := ["PLAYER_JOIN", "PLAYER_LEAVE", "TEAM_SELECT", "PRANK_TRIGGER",
	"COUNTER_TRIGGER", "REVENGE_TRIGGER", "GIFT_EFFECT", "COMMUNITY_CHAOS", "VOTE_CAST"]
const BACKOFF_SECONDS := [1.0, 2.0, 4.0, 8.0, 15.0]

enum State { BOOT, CONNECTING, IDLE, RECONNECTING, ERROR }

var state: State = State.BOOT
var peer: WebSocketPeer = null
var hello_sent := false
var ever_connected := false
var reconnect_attempt := 0
var reconnect_timer := -1.0
var event_counter := 0
var applied_ids: Dictionary = {}
var players: Dictionary = {} # user_id -> {sprite, label, team, username}
var join_count := 0
var gift_count := 0
var banner_timer := 0.0
var smoke_mode := false
var smoke_elapsed := 0.0
var screenshot_path := ""
var screenshot_frames := 0

var state_label: Label
var banner_panel: ColorRect
var banner_label: Label
var like_label: Label
var like_bar_fg: ColorRect
var players_root: Node2D


func _ready() -> void:
	smoke_mode = OS.get_cmdline_user_args().has("--tw-smoke")
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--tw-screenshot="):
			screenshot_path = arg.trim_prefix("--tw-screenshot=")
	_build_scene()
	_set_state(State.CONNECTING)
	_connect_to_bridge()


func _build_scene() -> void:
	var bg := ColorRect.new()
	bg.color = Color(0.04, 0.04, 0.09)
	bg.size = CANVAS
	add_child(bg)

	var arena_tex: Texture2D = load("res://assets/arena.jpg")
	if arena_tex != null:
		var arena := Sprite2D.new()
		arena.texture = arena_tex
		var tex_size := arena_tex.get_size()
		var cover := maxf(CANVAS.x / tex_size.x, CANVAS.y / tex_size.y)
		arena.scale = Vector2.ONE * cover
		arena.position = CANVAS * 0.5
		add_child(arena)
	else:
		push_warning("arena.jpg failed to load; plain background")

	players_root = Node2D.new()
	add_child(players_root)

	var ui := CanvasLayer.new()
	add_child(ui)

	var title := _make_label("TROLL WARS", 92, Color(1.0, 0.85, 0.2))
	title.position = Vector2(0, 36)
	title.size = Vector2(CANVAS.x, 120)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(title)

	state_label = _make_label("BOOT", 40, Color.WHITE)
	state_label.position = Vector2(0, 160)
	state_label.size = Vector2(CANVAS.x, 56)
	state_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(state_label)

	banner_panel = ColorRect.new()
	banner_panel.color = Color(0, 0, 0, 0.72)
	banner_panel.position = Vector2(40, 240)
	banner_panel.size = Vector2(CANVAS.x - 80, 110)
	banner_panel.visible = false
	ui.add_child(banner_panel)

	banner_label = _make_label("", 44, Color.WHITE)
	banner_label.position = Vector2(60, 258)
	banner_label.size = Vector2(CANVAS.x - 120, 76)
	banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	banner_label.visible = false
	ui.add_child(banner_label)

	like_label = _make_label("LIKE 0 / 500", 38, Color(1.0, 0.55, 0.75))
	like_label.position = Vector2(60, 1760)
	like_label.size = Vector2(CANVAS.x - 120, 50)
	like_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ui.add_child(like_label)

	var like_bar_bg := ColorRect.new()
	like_bar_bg.color = Color(0, 0, 0, 0.6)
	like_bar_bg.position = Vector2(90, 1820)
	like_bar_bg.size = Vector2(CANVAS.x - 180, 34)
	ui.add_child(like_bar_bg)

	like_bar_fg = ColorRect.new()
	like_bar_fg.color = Color(1.0, 0.35, 0.6)
	like_bar_fg.position = like_bar_bg.position
	like_bar_fg.size = Vector2(0, 34)
	ui.add_child(like_bar_fg)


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
	if state_label != null:
		state_label.text = state_name
	print("TW_STATE ", state_name)


func _connect_to_bridge() -> void:
	peer = WebSocketPeer.new()
	hello_sent = false
	var err := peer.connect_to_url(BRIDGE_URL)
	if err != OK:
		push_warning("connect_to_url failed: %s" % err)
		_schedule_reconnect()


func _schedule_reconnect() -> void:
	if state == State.ERROR:
		return
	_set_state(State.RECONNECTING if ever_connected else State.CONNECTING)
	var idx := mini(reconnect_attempt, BACKOFF_SECONDS.size() - 1)
	reconnect_timer = BACKOFF_SECONDS[idx] + randf() * 0.5
	reconnect_attempt += 1


func _process(delta: float) -> void:
	if banner_timer > 0.0:
		banner_timer -= delta
		if banner_timer <= 0.0:
			banner_panel.visible = false
			banner_label.visible = false

	if smoke_mode:
		smoke_elapsed += delta
		if join_count >= 6 and gift_count >= 4 and state == State.IDLE:
			print("TW_SMOKE_OK state=IDLE joins=%d gifts=%d players=%d" % [join_count, gift_count, players.size()])
			get_tree().quit(0)
			return
		if smoke_elapsed > 20.0:
			print("TW_SMOKE_FAIL state=%s joins=%d gifts=%d" % [State.keys()[state], join_count, gift_count])
			get_tree().quit(1)
			return

	if screenshot_path != "" and join_count >= 6 and gift_count >= 4:
		screenshot_frames += 1
		if screenshot_frames == 30:
			var image := get_viewport().get_texture().get_image()
			var err := image.save_png(screenshot_path)
			print("TW_SCREENSHOT path=%s err=%d size=%s" % [screenshot_path, err, str(image.get_size())])
			get_tree().quit(0 if err == OK else 1)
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
					"client": "godot",
					"client_version": CLIENT_VERSION,
					"capabilities": ["prank", "scoring", "result"],
				})
			while peer.get_available_packet_count() > 0:
				_handle_text(peer.get_packet().get_string_from_utf8())
		WebSocketPeer.STATE_CLOSED:
			if reconnect_timer < 0.0 and state != State.ERROR:
				print("TW_BRIDGE_CLOSED code=%d reason=%s" % [peer.get_close_code(), peer.get_close_reason()])
				_schedule_reconnect()
		_:
			pass # CONNECTING / CLOSING: keep polling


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
			_set_state(State.IDLE)
			_show_banner("Terhubung ke bridge (%s)" % str(payload.get("tikfinity_status", "?")))
		"PING":
			_send_message("PONG", {
				"in_reply_to": event_id,
				"client_time": Time.get_datetime_string_from_system(true) + "Z",
			})
		"MATCH_STATE":
			_show_banner("State: %s" % str(payload.get("state", "?")))
		"PLAYER_JOIN":
			_on_player_join(payload)
		"PLAYER_LEAVE":
			_on_player_leave(payload)
		"TEAM_SELECT":
			_on_team_select(payload)
		"PRANK_TRIGGER", "COUNTER_TRIGGER", "REVENGE_TRIGGER":
			_show_banner("%s: %s!" % [event_type, str(payload.get("prank_id", ""))])
			_pulse_player(str(payload.get("target_user_id", "")))
		"GIFT_EFFECT":
			gift_count += 1
			_show_banner("GIFT tier %d dari %s: %s" % [
				int(payload.get("tier", 0)),
				str(payload.get("source_username", "?")),
				str(payload.get("prank_id", "")),
			])
			_pulse_player(str(payload.get("target_user_id", "")))
		"LIKE_METER":
			_on_like_meter(payload)
		"COMMUNITY_CHAOS":
			_show_banner("COMMUNITY CHAOS! %s" % str(payload.get("prank_id", "")))
		"VOTE_CAST":
			_show_banner("Vote masuk!")
		"SYSTEM_NOTICE":
			_show_banner(str(payload.get("message", payload.get("notice", ""))))
		"ERROR":
			push_warning("bridge ERROR %s: %s" % [str(payload.get("code", "")), str(payload.get("message", ""))])
			if str(payload.get("code", "")) == "UNSUPPORTED_PROTOCOL_VERSION":
				_set_state(State.ERROR) # do not reconnect blindly (docs/11 4)
		_:
			push_warning("unknown event_type from bridge: %s" % event_type)

	if event_id != "":
		applied_ids[event_id] = true
		if ACK_TYPES.has(event_type):
			_send_message("ACK", {"in_reply_to": event_id, "status": "applied"})


func _on_player_join(payload: Dictionary) -> void:
	var user_id := str(payload.get("user_id", ""))
	var username := str(payload.get("username", user_id))
	var team := str(payload.get("team", "RED"))
	if user_id == "" or players.has(user_id):
		return
	join_count += 1
	var variant := (players.size() % 4) + 1
	var tex_path := "res://assets/chars/%s%d.png" % [team.to_lower(), variant]
	var sprite := Sprite2D.new()
	var tex: Texture2D = load(tex_path)
	if tex != null:
		sprite.texture = tex
		var target_height := 250.0
		var s := target_height / tex.get_size().y
		sprite.scale = Vector2.ONE * s
		sprite.set_meta("base_scale", sprite.scale)
	players_root.add_child(sprite)

	var label := _make_label(username, 26, Color(1.0, 0.45, 0.45) if team == "RED" else Color(0.45, 0.7, 1.0))
	label.size = Vector2(168, 38)
	label.clip_text = true
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	players_root.add_child(label)

	players[user_id] = {"sprite": sprite, "label": label, "team": team, "username": username}
	_layout_players()
	_show_banner("%s masuk tim %s!" % [username, team])


func _on_player_leave(payload: Dictionary) -> void:
	var user_id := str(payload.get("user_id", ""))
	if players.has(user_id):
		players[user_id]["sprite"].queue_free()
		players[user_id]["label"].queue_free()
		players.erase(user_id)
		_layout_players()


func _on_team_select(payload: Dictionary) -> void:
	var user_id := str(payload.get("user_id", ""))
	if players.has(user_id):
		players[user_id]["team"] = str(payload.get("team", "RED"))
		_layout_players()


func _layout_players() -> void:
	# 3 columns x 4 rows per side = 12 per team (canonical max).
	var counters := {"RED": 0, "BLUE": 0}
	for user_id in players:
		var entry: Dictionary = players[user_id]
		var team: String = entry["team"]
		var slot: int = counters.get(team, 0)
		counters[team] = slot + 1
		var col := slot % 3
		var row := slot / 3
		var x := (150.0 + col * 170.0) if team == "RED" else (590.0 + col * 170.0)
		var y := 620.0 + row * 300.0
		entry["sprite"].position = Vector2(x, y)
		entry["label"].position = Vector2(x - 84.0, y + 128.0)


func _pulse_player(user_id: String) -> void:
	if user_id == "" or not players.has(user_id):
		return
	var sprite: Sprite2D = players[user_id]["sprite"]
	if not sprite.has_meta("base_scale"):
		return
	var base: Vector2 = sprite.get_meta("base_scale")
	var tween := create_tween()
	tween.tween_property(sprite, "scale", base * 1.3, 0.15)
	tween.tween_property(sprite, "scale", base, 0.35)


func _on_like_meter(payload: Dictionary) -> void:
	var current := int(payload.get("current", 0))
	var target := maxi(1, int(payload.get("target", 500)))
	like_label.text = "LIKE %d / %d" % [current, target]
	like_bar_fg.size.x = (CANVAS.x - 180.0) * clampf(float(current) / float(target), 0.0, 1.0)


func _show_banner(text: String) -> void:
	if text == "":
		return
	banner_label.text = text
	banner_panel.visible = true
	banner_label.visible = true
	banner_timer = 3.5
