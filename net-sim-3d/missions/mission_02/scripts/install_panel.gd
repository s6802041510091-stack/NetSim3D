class_name InstallPanel
extends CanvasLayer

## Installing the two cables (right side of the screen), in two places, as a
## real school does it: the Router is in the server room, the Switched Hub in
## the computer room's wall rack.
##   server room rack (mode "server"):
##     1. cable 1 into a Router port: WAN or LAN 1-4 (decision E, once)
##     2. cable 1 goes up into the cable tray, along to the computer room
##   computer room wall rack (mode "rack"):
##     3. the other end of cable 1 (down from the ceiling) into switch port 1
##     4. cable 2 into Switched Hub port 2
##     5. run cable 2 along the cable route to the teacher's PC
## and later, after plugging the PC, looking at the switch's port LEDs ("leds").
## Plugging is by hand (PlugBoard): for each step one RJ45 head waits in
## front of the rack; the player drags it into a port. Only the ports the
## step allows take it (any Router port for cable 1 - that is the decision;
## switch port 1, then 2). Q / E views: 1 the device close up, 2 the whole
## rack (look only); a head can be dragged only in the close-up. Steps 2 and
## 5 (running the cable) follow by themselves.
## The controller does the wiring when `step_done` fires.

signal step_done(step: String, value: String)
signal server_done
signal rack_done
signal leds_checked
signal leave_requested

const SERVER_STEPS := ["router", "uplink"]
const STEPS := ["router", "uplink", "switch1", "switch2", "route"]
## Steps that run by themselves after the one before.
const AUTO_STEPS := ["uplink", "route"]
const TITLES := {
	"router": "เสียบสายเส้นที่ 1 เข้า Router ในห้อง Server",
	"uplink": "เดินสายเส้นที่ 1 ตามรางสายไปห้องคอม",
	"switch1": "เสียบปลายอีกด้านเข้า Switched Hub พอร์ต 1",
	"switch2": "เสียบสายเส้นที่ 2 เข้า Switched Hub พอร์ต 2",
	"route": "เดินสายเส้นที่ 2 ไปยังคอมพิวเตอร์ครู",
}
const HELP := {
	"router": "สายเส้นที่ 1 (Router → Switched Hub) — ลากหัวสายไปเสียบพอร์ตของ Router ที่ถูกต้อง (เสียบได้ครั้งเดียว)\nกด Q / E เพื่อเปลี่ยนมุมมอง",
	"uplink": "กำลังเดินสายเส้นที่ 1 ขึ้นรางสายบนเพดาน จากห้อง Server ไปยัง Wall Rack ในห้องคอมพิวเตอร์",
	"switch1": "สายเส้นที่ 1 เดินมาจาก Router ในห้อง Server ตามรางสายแล้ว — ลากหัวอีกด้านไปเสียบพอร์ต 1 ของ Switched Hub 24 Port ตามใบงาน\nกด Q / E เพื่อเปลี่ยนมุมมอง",
	"switch2": "ลากหัวด้านหนึ่งของสายเส้นที่ 2 (Switched Hub → คอมพิวเตอร์ครู) ไปเสียบพอร์ต 2\nกด Q / E เพื่อเปลี่ยนมุมมอง",
	"route": "กำลังเดินสายเส้นที่ 2 ลงตามผนังและใต้โต๊ะครู ไปยังด้านหลังคอมพิวเตอร์ครู",
}
const ROUTER_PORTS := [["router_wan", "WAN"], ["router_lan1", "LAN 1"], ["router_lan2", "LAN 2"], ["router_lan3", "LAN 3"], ["router_lan4", "LAN 4"]]
const ROUTER_IDS := ["router_wan", "router_lan1", "router_lan2", "router_lan3", "router_lan4"]

var step_index := 0
var mode := "server" # "server", "rack" or "leds"
## The computer room's wall rack (Switched Hub) and the server room rack (Router).
var rack: WallRack9U
var server_rack: WallRack9U
## Dragging the heads into the rack's ports.
var board: PlugBoard
## A rack opens on the whole-rack view (index in rack_views()); the head is
## dragged in the close-up (DRAG_VIEW).
const OVERVIEW_VIEW := 1
const DRAG_VIEW := 0
const CABLE_COLOR := Color(0.16, 0.42, 0.85)
## Seconds before a plugged cable is run on by itself (uplink, route).
const ROUTE_DELAY := 0.6
var router_port := ""
var _temp: Node3D
var _head: Node3D

var _title: Label
## The step panel on the right (foldable).
var side_panel: SidePanel
var _steps_box: VBoxContainer
var _action_box: VBoxContainer


func _ready() -> void:
	layer = 22
	visible = false
	# Narrow and foldable, so it covers less of the view (SidePanel).
	side_panel = SidePanel.new()
	side_panel.name = "InstallPanel"
	add_child(side_panel)
	var col := side_panel.body
	_title = side_panel.title
	_title.text = "ติดตั้งสาย LAN ที่ Wall Rack"
	col.add_child(HSeparator.new())
	_steps_box = VBoxContainer.new()
	_steps_box.add_theme_constant_override("separation", 2)
	col.add_child(_steps_box)
	col.add_child(HSeparator.new())
	_action_box = VBoxContainer.new()
	_action_box.add_theme_constant_override("separation", 10)
	_action_box.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_child(_action_box)
	var leave := GameUI.button("ออกจากตู้ (Esc)", false, 200)
	leave.name = "LeaveButton"
	leave.set_meta("sound", "back")
	leave.pressed.connect(func(): leave_requested.emit())
	col.add_child(leave)


func setup(wall_rack: WallRack9U, server_room_rack: WallRack9U) -> void:
	rack = wall_rack
	server_rack = server_room_rack
	board = PlugBoard.new()
	board.name = "RackPlugBoard"
	board.glow_size = Vector3(0.016, 0.013, 0.008)
	add_child(board)
	board.plugged.connect(_on_head_in)
	board.plug_moved.connect(func(_id: String): _rebuild_tail())
	board.all_plugged.connect(_on_head_done)


func open(new_mode: String) -> void:
	mode = new_mode
	visible = true
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	_refresh()
	if mode in ["server", "rack"]:
		_start_step(true)


func close() -> void:
	visible = false
	if board:
		board.end()
	_clear_head()


## The rack the player is working at.
func cabinet() -> WallRack9U:
	return server_rack if mode == "server" else rack


## Q / E views at the open rack: the device close up (the head of the current
## step can be dragged only there), then the whole rack (look only).
func rack_views() -> Array:
	var step := current_step()
	if mode == "server":
		return [
			{"name": "Router (WAN / LAN 1–4)", "xform": server_rack.close_view(ROUTER_IDS, 0.17), "drag": step == "router"},
			{"name": "ภาพรวมตู้ Rack ห้อง Server", "xform": server_rack.view_transform(), "drag": false},
		]
	var switches := []
	for i in 12:
		switches.append("switch_%02d" % (i + 1))
	return [
		{"name": "Switched Hub พอร์ต 1–12", "xform": rack.close_view(switches, 0.15), "drag": step in ["switch1", "switch2"]},
		{"name": "ภาพรวมตู้ Rack", "xform": rack.view_transform(), "drag": false},
	]


## The plane the head moves on: a little in front of its device's ports.
func _drag_z() -> float:
	return (WallRack9U.ROUTER_FRONT_Z if current_step() == "router" else WallRack9U.FRONT_Z) + 0.04


## Ports the current step's head may go into.
func allowed_ports() -> PackedStringArray:
	match current_step():
		"router":
			return PackedStringArray(ROUTER_IDS)
		"switch1":
			return PackedStringArray(["switch_01"])
		"switch2":
			return PackedStringArray(["switch_02"])
	return PackedStringArray()


## The head of this step waiting in front of its rack (rack space).
func _home() -> Vector3:
	match current_step():
		"router":
			# Right of LAN 4, level with the ports (the Internet line comes into WAN from the left).
			var lan4 := server_rack.port_local("router_lan4")
			return Vector3(lan4.x + 0.018, lan4.y, _drag_z())
		"switch1":
			# Cable 1 comes down from the ceiling: its head waits above port 1.
			return Vector3(rack.port_local("switch_01").x + 0.012, WallRack9U.SWITCH_Y + 0.032, _drag_z())
		_:
			return Vector3(rack.port_local("switch_02").x + 0.025, WallRack9U.SWITCH_Y - 0.038, _drag_z())


## True when this step is plugged by hand at the rack that is open.
func _step_here() -> bool:
	var step := current_step()
	return (mode == "server" and step == "router") or (mode == "rack" and step in ["switch1", "switch2"])


## `at_overview`: the rack just opened (whole-rack view); otherwise the camera
## glides to the close-up where the new head waits.
func _start_step(at_overview: bool) -> void:
	if cabinet() == null or not visible or not _step_here():
		return
	_clear_head()
	var at := cabinet()
	_temp = Node3D.new()
	_temp.name = "InstallTemp"
	at.add_child(_temp)
	_head = PlugBoard.make_head(CABLE_COLOR)
	_head.name = "Head"
	_head.position = _home()
	_temp.add_child(_head)
	var sockets := {}
	for id in allowed_ports():
		sockets[id] = at.port_socket(id)
	board.drag_plane = Plane(at.global_basis.z.normalized(), at.global_transform * Vector3(0, 0, _drag_z()))
	board.hint = "ลากหัว RJ45 ไปเสียบที่พอร์ต" + ("ของ Router" if current_step() == "router" else " %d ของ Switched Hub" % (1 if current_step() == "switch1" else 2))
	board.begin(get_viewport().get_camera_3d(), rack_views(), {"head": _head}, sockets, PackedStringArray(), OVERVIEW_VIEW if at_overview else DRAG_VIEW)
	_rebuild_tail()


## The cable behind the waiting head: from the coil below the rack (cable 1
## at the Router, cable 2), or down from the ceiling (cable 1's other end,
## run over from the server room).
func _rebuild_tail() -> void:
	if _temp == null or _head == null:
		return
	var old := _temp.get_node_or_null("Tail")
	if old:
		old.free()
	# Like the installed cables (WallRack9U.CHANNEL_X): along a cable channel
	# beside the rails and through the entry slot, never through the rack.
	var h := _head.transform
	var back := h * Vector3(0, 0, 0.033)
	var lane := WallRack9U.SLOT_Z.y - 0.005
	var x := WallRack9U.CHANNEL_X
	var points := []
	match current_step():
		"router":
			# From the coil under the rack, up the right channel.
			points = [back, back + Vector3(0, -0.012, 0.0), Vector3(x, back.y - 0.03, lane), Vector3(x, -0.6, lane)]
		"switch1":
			# Down from the ceiling tray, along the left channel.
			points = [back, back + Vector3(0, 0.02, 0.0), Vector3(-x, back.y + 0.03, lane), Vector3(-x, 0.6, lane)]
		_:
			points = [back, back + Vector3(0, -0.02, 0.0), Vector3(x, back.y - 0.03, lane), Vector3(x, -0.6, lane)]
	_temp.add_child(CableBuilder.build(points, CABLE_COLOR, "Tail", 0.003))


func _clear_head() -> void:
	if _temp:
		_temp.queue_free()
	_temp = null
	_head = null


## The Internet line pops out the moment a head is pushed into WAN.
func _on_head_in(_plug: String, socket: String) -> void:
	if socket == "router_wan" and server_rack.is_internet_connected():
		server_rack.disconnect_internet()


## The head is in (and a second has passed): the rack draws the real plug.
## A step that runs by itself (the cable to the next place) follows.
func _on_head_done() -> void:
	var port: String = board.connected.keys()[0] if not board.connected.is_empty() else ""
	board.end(true)
	_clear_head()
	if current_step() == "router":
		router_port = port
		_finish_step(port)
	else:
		_finish_step("")
	var step := current_step()
	if step in AUTO_STEPS:
		await get_tree().create_timer(ROUTE_DELAY).timeout
		if current_step() == step:
			_finish_step("")
	else:
		_start_step(false)


func server_finished() -> bool:
	return step_index >= SERVER_STEPS.size()


func rack_finished() -> bool:
	return step_index >= STEPS.size()


func current_step() -> String:
	return "" if rack_finished() else STEPS[step_index]


## Pushes the waiting head into `port_id` (what a drop on it does; tests).
func plug_head(port_id: String) -> bool:
	return board != null and board.active and board.plug_into("head", port_id)


func confirm_leds() -> void:
	if mode != "leds":
		return
	Sound.play("confirm")
	leds_checked.emit()


func _finish_step(value: String) -> void:
	var step := current_step()
	Sound.play("click" if step in AUTO_STEPS else "crimp")
	step_done.emit(step, value)
	step_index += 1
	_refresh()
	if step == SERVER_STEPS[-1]:
		server_done.emit()
	if rack_finished():
		rack_done.emit()


func _refresh() -> void:
	for child in _steps_box.get_children():
		child.queue_free()
	for child in _action_box.get_children():
		child.queue_free()
	if mode == "leds":
		_title.text = "ตรวจไฟสถานะพอร์ต"
		_steps_box.add_child(GameUI.label("ดูไฟ Link ของพอร์ตที่ใช้งาน", 15, GameUI.ACCENT, true))
		var help := GameUI.label("สังเกตไฟสถานะ (Link) ของ Switched Hub พอร์ต 1 (สายจาก Router ในห้อง Server) และพอร์ต 2 (สายไปคอมพิวเตอร์ครู) ไฟเขียวติดแสดงว่ามีการเชื่อมต่อ", 16, GameUI.INK)
		help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_action_box.add_child(help)
		var ok := GameUI.button("ตรวจแล้ว", true, 240)
		ok.name = "LedsCheckedButton"
		ok.set_meta("sound", "")
		ok.pressed.connect(confirm_leds)
		_action_box.add_child(ok)
		return
	_title.text = "ติดตั้งสาย LAN ที่ตู้ Rack ห้อง Server" if mode == "server" else "ติดตั้งสาย LAN ที่ Wall Rack"
	for i in STEPS.size():
		var color := GameUI.OK if i < step_index else (GameUI.ACCENT if i == step_index else GameUI.INK_SOFT)
		_steps_box.add_child(GameUI.label(("%d. " % (i + 1)) + TITLES[STEPS[i]] + ("  (เสร็จ)" if i < step_index else ""), 15, color, i == step_index))
	var step := current_step()
	var done_text := ""
	if step == "":
		done_text = "ติดตั้งที่ตู้เรียบร้อยแล้ว ต่อไปไปเสียบสายที่คอมพิวเตอร์ครู"
	elif mode == "server" and server_finished():
		done_text = "เสียบสายเข้า Router แล้ว ต่อไปไปเสียบปลายอีกด้านที่ Switched Hub ใน Wall Rack ห้องคอมพิวเตอร์"
	if done_text != "":
		var done := GameUI.label(done_text, 16, GameUI.OK, true)
		done.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_action_box.add_child(done)
		return
	var help := GameUI.label(HELP[step], 16, GameUI.INK)
	help.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_action_box.add_child(help)


func _unhandled_input(event: InputEvent) -> void:
	if visible and event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_ESCAPE:
		get_viewport().set_input_as_handled()
		leave_requested.emit()
