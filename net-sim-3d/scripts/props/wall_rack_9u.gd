class_name WallRack9U
extends StaticBody3D

## A 9U wall rack (600 W x 500 H x 450 D mm, mounted 1.5 m above the floor),
## built from simple boxes so it costs almost nothing on the Web. Two of them,
## as in a real school (`contents`):
##   SWITCH  behind the teacher's desk in the computer room: Switched Hub 24 Port
##   ROUTER  on the back wall of the server room: the ISP's ONU and the Router
## Cable 1 runs from a Router LAN port up into the cable tray and along the
## ceiling to switch port 1 (uplink()).
## What is inside follows the story (GameFlow.configure_level sets `stage`):
##   EMPTY     Level 1 — nothing installed yet (the player only plans the
##             devices); the ISP's ONU is already in the server room
##   INSTALLED Level 2 — Router / Switched Hub installed, only the ONU's line
##             in the Router's WAN port; the player plugs the rest (Mission 2)
##   CABLED    Level 3-6 — Router LAN 1 -> switch port 1, switch port 2 -> the
##             teacher's PC, links up
## Ports are named "router_wan", "router_lan1".."router_lan4" (ROUTER) and
## "switch_01".."switch_24" (SWITCH). port_position() / set_link() / plug()
## let a mission use them.
## Port openings and LEDs are two MultiMeshes, so the whole rack stays a handful
## of draw calls.

enum Stage { EMPTY, INSTALLED, CABLED }
enum Contents { SWITCH, ROUTER }

const SIZE := Vector3(0.60, 0.50, 0.45)
const SHEET := 0.012

## Front of the devices (local z), just in front of the 19" rails.
const FRONT_Z := 0.155
const PORT_SIZE := Vector3(0.0116, 0.0098, 0.004)
const LED_SIZE := Vector3(0.0032, 0.0022, 0.002)
const SWITCH_Y := 0.13
const SWITCH_PORT_PITCH := 0.0145
const SWITCH_PORTS_CENTER_X := 0.03
## Left edge of the name on the switch's face (the face is 0.44 m wide; port 1 is at x -0.05).
const SWITCH_LABEL_X := -0.205
const ROUTER_Y := -0.0425
const ROUTER_FRONT_Z := 0.12
## Cable channels: the gap between each front rail (x 0.2225-0.2425) and the
## side sheet (0.288), in front of the rails' line. Every cable runs up or
## down a channel and leaves through the entry slot above / below it, so no
## cable goes through a sheet, a rail or a device.
const CHANNEL_X := 0.265
const CHANNEL_Z := 0.17
## Entry slot in the top and bottom sheets: |x| and z ranges.
const SLOT_X := Vector2(0.246, 0.288)
const SLOT_Z := Vector2(0.13, 0.21)
## Height (rack space) where a cable meets the ceiling / goes below the rack.
const CEILING_Y := 1.5
const BELOW_Y := -0.34
## Where a cable goes down the wall under the rack (rack z; the wall is at -0.225).
const WALL_RUN_Z := -0.12
## The ISP's ONU on the shelf above the Router (server room rack).
const ONU_Y := 0.11
const ONU_PORT := Vector3(-0.15, ONU_Y - 0.004, ROUTER_FRONT_Z)

const LED_ON := Color(0.25, 1.0, 0.35)
const LED_OFF := Color(0.08, 0.1, 0.09)
const LED_POWER := Color(0.3, 0.75, 1.0)
const CABLE_INTERNET := Color(0.82, 0.83, 0.85)
const CABLE_PATCH := Color(0.16, 0.42, 0.85)
const CABLE_FIBER := Color(0.95, 0.78, 0.12)

@export var stage: Stage = Stage.EMPTY:
	set(value):
		stage = value
		if is_inside_tree():
			_build()
@export var contents: Contents = Contents.SWITCH:
	set(value):
		contents = value
		if is_inside_tree():
			_build()
## The teacher PC's network card: cabled to switch port 2 in the CABLED stage.
@export_node_path("Node3D") var teacher_port: NodePath

var _visual: Node3D
var _ports := {} # id -> local position of the opening (front face)
var _port_index := {} # id -> instance index in the port / LED multimeshes
var _links := {} # id -> true when its link LED is on
var _leds: MultiMesh
var _plugged := {} # id -> plug node
var _internet := true


func _ready() -> void:
	collision_layer = 1
	collision_mask = 0
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = SIZE
	shape.shape = box
	add_child(shape)
	_build()


# ---------------------------------------------------------------- public API

## Every port id of the installed devices (empty in the EMPTY stage).
func port_ids() -> PackedStringArray:
	return PackedStringArray(_ports.keys())


func has_port(id: String) -> bool:
	return _ports.has(id)


## World position of port `id`'s opening.
func port_position(id: String) -> Vector3:
	return global_transform * (_ports.get(id, Vector3.ZERO) as Vector3)


## Port `id`'s opening in rack space.
func port_local(id: String) -> Vector3:
	return _ports.get(id, Vector3.ZERO)


## A marker at port `id` whose -Z points into the socket (for PlugBoard).
func port_socket(id: String) -> Node3D:
	var marker := get_node_or_null("Socket_" + id) as Node3D
	if marker == null and _ports.has(id):
		marker = Node3D.new()
		marker.name = "Socket_" + id
		marker.position = _ports[id]
		add_child(marker)
	return marker


## Camera pose in front of the ports `ids` (their middle on the left half of
## the screen, clear of a side panel), `distance` m from the front.
func close_view(ids: Array, distance := 0.2) -> Transform3D:
	var center := Vector3.ZERO
	for id in ids:
		center += port_local(id)
	center /= maxf(ids.size(), 1)
	var eye := global_transform * (center + Vector3(0.025, 0.015, distance))
	# Looking straight in past the ports' right side puts them left of centre.
	var target := global_transform * (center + Vector3(0.025, 0.0, 0.0))
	var basis := Basis.looking_at(target - eye, Vector3.UP)
	return Transform3D(basis, eye)


func is_link_on(id: String) -> bool:
	return bool(_links.get(id, false))


## Switches the link LED of port `id`.
func set_link(id: String, on: bool) -> void:
	if not _port_index.has(id):
		return
	_links[id] = on
	_leds.set_instance_color(_port_index[id], LED_ON if on else LED_OFF)


func is_plugged(id: String) -> bool:
	return _plugged.has(id)


## Shows an RJ45 plug with a coloured boot in port `id` (the cable itself is
## drawn by whoever plugs it). Returns false for an unknown or busy port.
func plug(id: String, boot_color: Color = CABLE_PATCH) -> bool:
	if not _ports.has(id) or _plugged.has(id):
		return false
	var at: Vector3 = _ports[id]
	var node := Node3D.new()
	node.name = "Plug_" + id
	node.position = at
	_visual.add_child(node)
	var clear := _material(Color(0.85, 0.9, 0.95, 0.55), 0.0, 0.2)
	clear.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_box_in(node, Vector3(0.0112, 0.0082, 0.012), Vector3(0, 0, 0.002), clear, "Head")
	_box_in(node, Vector3(0.0128, 0.0108, 0.02), Vector3(0, 0, 0.017), _material(boot_color, 0.0, 0.6), "Boot")
	_plugged[id] = node
	return true


func unplug(id: String) -> void:
	if _plugged.has(id):
		(_plugged[id] as Node).queue_free()
		_plugged.erase(id)


# ---------------------------------------------------------------- building

func _build() -> void:
	if _visual:
		_visual.queue_free()
	_ports.clear()
	_port_index.clear()
	_links.clear()
	_plugged.clear()
	_internet = true
	_visual = Node3D.new()
	_visual.name = "Visual"
	add_child(_visual)
	var steel := _material(Color(0.13, 0.14, 0.16), 0.45, 0.55)
	var rail := _material(Color(0.55, 0.57, 0.6), 0.6, 0.4)
	var glass := _material(Color(0.55, 0.65, 0.72, 0.28), 0.1, 0.05)
	glass.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	var half := SIZE * 0.5
	# Back, sides, top and bottom sheets (front is the glass door).
	_box(Vector3(SIZE.x, SIZE.y, SHEET), Vector3(0, 0, -half.z + SHEET * 0.5), steel, "Back")
	_box(Vector3(SHEET, SIZE.y, SIZE.z), Vector3(-half.x + SHEET * 0.5, 0, 0), steel, "SideLeft")
	_box(Vector3(SHEET, SIZE.y, SIZE.z), Vector3(half.x - SHEET * 0.5, 0, 0), steel, "SideRight")
	# Top and bottom sheets with a cable entry slot (brush grommet) in each
	# front corner, over the cable channels beside the rails (CHANNEL_X).
	var bristle := _material(Color(0.03, 0.03, 0.035), 0.0, 0.95)
	for end in [["Top", half.y - SHEET * 0.5], ["Bottom", -half.y + SHEET * 0.5]]:
		var y: float = end[1]
		_box(Vector3(SLOT_X.x * 2.0, SHEET, SIZE.z), Vector3(0, y, 0), steel, end[0])
		for side in [-1.0, 1.0]:
			var outer := half.x - SLOT_X.x
			var x: float = side * (SLOT_X.x + outer * 0.5)
			_box(Vector3(outer, SHEET, SLOT_Z.x + half.z), Vector3(x, y, (SLOT_Z.x - half.z) * 0.5), steel, end[0])
			_box(Vector3(outer, SHEET, half.z - SLOT_Z.y), Vector3(x, y, (SLOT_Z.y + half.z) * 0.5), steel, end[0])
			_box(Vector3(SLOT_X.y - SLOT_X.x, SHEET * 0.5, SLOT_Z.y - SLOT_Z.x), Vector3(side * (SLOT_X.x + SLOT_X.y) * 0.5, y, (SLOT_Z.x + SLOT_Z.y) * 0.5), bristle, "CableEntry")
	# 19-inch mounting rails, front pair.
	for x in [-0.2325, 0.2325]:
		_box(Vector3(0.02, SIZE.y - 0.04, 0.02), Vector3(x, 0, half.z - 0.08), rail, "Rail")
	# Vent slots on the sides.
	for i in 5:
		var y := -0.12 + i * 0.06
		for side in [-1.0, 1.0]:
			_box(Vector3(0.004, 0.012, 0.22), Vector3(side * (half.x + 0.001), y, 0), _material(Color(0.05, 0.05, 0.06), 0.2, 0.8), "Vent")
	# Glass front door with a steel frame and a handle.
	_box(Vector3(SIZE.x - 0.04, SIZE.y - 0.04, 0.005), Vector3(0, 0, half.z - 0.003), glass, "DoorGlass")
	for y in [-half.y + 0.012, half.y - 0.012]:
		_box(Vector3(SIZE.x, 0.024, 0.012), Vector3(0, y, half.z - 0.006), steel, "DoorFrame")
	for x in [-half.x + 0.012, half.x - 0.012]:
		_box(Vector3(0.024, SIZE.y, 0.012), Vector3(x, 0, half.z - 0.006), steel, "DoorFrame")
	_box(Vector3(0.015, 0.09, 0.02), Vector3(half.x - 0.05, 0, half.z + 0.01), rail, "Handle")
	if contents == Contents.ROUTER:
		# The ISP's ONU is there from the start (Level 1 plans what goes after it).
		_build_onu()
	if stage == Stage.EMPTY:
		return
	if contents == Contents.ROUTER:
		_build_router()
	else:
		_build_switch()
	_build_port_meshes()
	if contents == Contents.ROUTER:
		# The ONU's LAN port feeds the Router's WAN port (the Internet line).
		plug("router_wan", CABLE_INTERNET)
		_cable(_internet_line_points(), CABLE_INTERNET, "InternetLine")
		set_link("router_wan", true)
	if stage == Stage.CABLED:
		_build_installed_cables()


## The ISP's fibre comes down from the ceiling into the ONU on the top shelf.
func _build_onu() -> void:
	var shelf := _material(Color(0.16, 0.17, 0.2), 0.4, 0.55)
	var body := _material(Color(0.92, 0.93, 0.94), 0.05, 0.5)
	_box(Vector3(0.465, 0.004, 0.3), Vector3(0, ONU_Y - 0.0175, 0.0), shelf, "OnuShelf")
	_box(Vector3(0.17, 0.03, 0.13), Vector3(-0.13, ONU_Y, ROUTER_FRONT_Z - 0.065), body, "OnuBody")
	var label := _label("ONU (ISP)", Vector3(-0.09, ONU_Y + 0.006, ROUTER_FRONT_Z + 0.001), 0.00018)
	label.modulate = Color(0.2, 0.22, 0.26)
	_box(PORT_SIZE, ONU_PORT + Vector3(0, 0, 0.0005), _material(Color(0.02, 0.02, 0.025), 0.0, 0.9), "OnuLanPort")
	_box(Vector3(0.004, 0.004, 0.002), Vector3(-0.19, ONU_Y + 0.006, ROUTER_FRONT_Z + 0.001), _led_material(LED_ON), "OnuPonLed")
	var fiber_in := Vector3(-0.2, ONU_Y + 0.004, ROUTER_FRONT_Z)
	# Out of the front, along the left channel and up through the top slot.
	_cable([fiber_in + Vector3(0, 0, 0.012), Vector3(fiber_in.x, fiber_in.y, CHANNEL_Z), Vector3(-CHANNEL_X, fiber_in.y + 0.01, CHANNEL_Z),
		Vector3(-CHANNEL_X, CEILING_Y, CHANNEL_Z)], CABLE_FIBER, "IspFiber")


## The Internet line: from the ONU's LAN port down into the Router's WAN port.
func _internet_line_points() -> Array:
	var wan: Vector3 = _ports["router_wan"]
	return [wan + Vector3(0, 0, 0.026), wan + Vector3(0, 0.004, 0.045), Vector3(-0.115, (wan.y + ONU_PORT.y) * 0.5, 0.18),
		ONU_PORT + Vector3(0, -0.004, 0.045), ONU_PORT + Vector3(0, 0, 0.026)]


func _build_switch() -> void:
	var body := _material(Color(0.2, 0.22, 0.26), 0.35, 0.5)
	var dark := _material(Color(0.1, 0.11, 0.13), 0.3, 0.6)
	var depth := 0.25
	_box(Vector3(0.44, 0.044, depth), Vector3(0, SWITCH_Y, FRONT_Z - depth * 0.5), body, "SwitchBody")
	_box(Vector3(0.482, 0.044, 0.003), Vector3(0, SWITCH_Y, FRONT_Z - 0.0015), dark, "SwitchFace")
	# Name and PWR start at the left of the face and end before port 1.
	var name_label := _label("Switched Hub 24 Port", Vector3(SWITCH_LABEL_X, SWITCH_Y + 0.009, FRONT_Z + 0.001), 0.00016)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	var pwr := _label("PWR", Vector3(SWITCH_LABEL_X, SWITCH_Y - 0.012, FRONT_Z + 0.001), 0.00014)
	pwr.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	for i in 24:
		var column := i / 2
		var top := i % 2 == 0 # odd-numbered ports (1, 3, 5 ...) on the top row
		var x := SWITCH_PORTS_CENTER_X + (column - 5.5) * SWITCH_PORT_PITCH
		var y := SWITCH_Y + (0.0072 if top else -0.0082)
		_ports["switch_%02d" % (i + 1)] = Vector3(x, y, FRONT_Z)
	_box(Vector3(0.006, 0.004, 0.002), Vector3(-0.17, SWITCH_Y - 0.012, FRONT_Z + 0.001), _led_material(LED_POWER), "SwitchPowerLed")


func _build_router() -> void:
	var shelf := _material(Color(0.16, 0.17, 0.2), 0.4, 0.55)
	var body := _material(Color(0.12, 0.12, 0.14), 0.2, 0.45)
	_box(Vector3(0.465, 0.004, 0.3), Vector3(0, ROUTER_Y - 0.0195, 0.0), shelf, "RouterShelf")
	# No antennas: the room's Router has no Wi-Fi (Level 1, point 1).
	_box(Vector3(0.24, 0.035, 0.16), Vector3(0, ROUTER_Y, ROUTER_FRONT_Z - 0.08), body, "RouterBody")
	_label("Router",Vector3(0.075, ROUTER_Y + 0.008, ROUTER_FRONT_Z + 0.001), 0.0002)
	_ports["router_wan"] = Vector3(-0.08, ROUTER_Y - 0.003, ROUTER_FRONT_Z)
	_label("WAN", Vector3(-0.08, ROUTER_Y + 0.0115, ROUTER_FRONT_Z + 0.001), 0.0001)
	_label("LAN", Vector3(-0.0165, ROUTER_Y + 0.0115, ROUTER_FRONT_Z + 0.001), 0.0001)
	# Blue frame marks the WAN (Internet) port, like real routers.
	_box(Vector3(0.0146, 0.0128, 0.002), Vector3(-0.08, ROUTER_Y - 0.003, ROUTER_FRONT_Z + 0.0002), _material(Color(0.15, 0.4, 0.9), 0.0, 0.5), "WanFrame")
	for i in 4:
		var x := -0.045 + i * 0.019
		_ports["router_lan%d" % (i + 1)] = Vector3(x, ROUTER_Y - 0.003, ROUTER_FRONT_Z)
		_label(str(i + 1), Vector3(x, ROUTER_Y - 0.0125, ROUTER_FRONT_Z + 0.001), 0.0001)
	_box(Vector3(0.004, 0.004, 0.002), Vector3(0.11, ROUTER_Y + 0.008, ROUTER_FRONT_Z + 0.001), _led_material(LED_POWER), "RouterPowerLed")


## One multimesh for all port openings and one for their link LEDs.
func _build_port_meshes() -> void:
	var ids := _ports.keys()
	var holes := MultiMesh.new()
	holes.transform_format = MultiMesh.TRANSFORM_3D
	var hole_mesh := BoxMesh.new()
	hole_mesh.size = PORT_SIZE
	holes.mesh = hole_mesh
	holes.instance_count = ids.size()
	_leds = MultiMesh.new()
	_leds.transform_format = MultiMesh.TRANSFORM_3D
	_leds.use_colors = true
	var led_mesh := BoxMesh.new()
	led_mesh.size = LED_SIZE
	_leds.mesh = led_mesh
	_leds.instance_count = ids.size()
	for i in ids.size():
		var id: String = ids[i]
		var at: Vector3 = _ports[id]
		_port_index[id] = i
		holes.set_instance_transform(i, Transform3D(Basis.IDENTITY, at + Vector3(0, 0, 0.0005)))
		# LED above the port, or below it on the switch's bottom row.
		var below := id.begins_with("switch_") and int(id.substr(7)) % 2 == 0
		_leds.set_instance_transform(i, Transform3D(Basis.IDENTITY, at + Vector3(0.003, -0.0072 if below else 0.0072, 0.001)))
		_leds.set_instance_color(i, LED_OFF)
	var hole_node := MultiMeshInstance3D.new()
	hole_node.name = "PortOpenings"
	hole_node.multimesh = holes
	hole_node.material_override = _material(Color(0.02, 0.02, 0.025), 0.0, 0.9)
	_visual.add_child(hole_node)
	var led_node := MultiMeshInstance3D.new()
	led_node.name = "LinkLeds"
	led_node.multimesh = _leds
	var led_material := StandardMaterial3D.new()
	led_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	led_material.vertex_color_use_as_albedo = true
	led_node.material_override = led_material
	_visual.add_child(led_node)


## Level 3-6: Router LAN 1 up to the ceiling (server room); in the computer
## room switch port 1 from the ceiling, switch port 2 down the wall to the
## teacher's PC.
func _build_installed_cables() -> void:
	if contents == Contents.ROUTER:
		uplink("router_lan1")
		set_link("router_lan1", true)
		return
	uplink("switch_01")
	var pc: Node3D = null if teacher_port.is_empty() else get_node_or_null(teacher_port) as Node3D
	drop_to_pc("switch_02", pc, true)
	for id in ["switch_01", "switch_02"]:
		set_link(id, true)
	if pc and pc.has_method("set_link"):
		pc.call("set_link", true)


## Cable 1 between the two rooms: from port `id` along the inside of the rack
## (right side in the server room, the ONU's fibre is on the left; left side
## in the computer room, cable 2 goes down on the right) and out of the top to
## the cable tray on the ceiling. Plugs the port if it is free.
func uplink(id: String, color: Color = CABLE_PATCH) -> void:
	if not _ports.has(id):
		return
	plug(id, color)
	var p: Vector3 = _ports[id]
	var side := CHANNEL_X if contents == Contents.ROUTER else -CHANNEL_X
	var cable_name := "Uplink_" + id
	var old := _visual.get_node_or_null(cable_name)
	if old:
		old.free()
	# Under the Router's other ports (keeps them in sight); over the switch,
	# port 1 is the end of the row.
	var dip := -0.035 if contents == Contents.ROUTER else 0.03
	var lane := lane_z(p)
	_cable([p + Vector3(0, 0, 0.026), Vector3(p.x, p.y + signf(dip) * 0.008, lane), Vector3(side, p.y + dip, lane),
		Vector3(side, CEILING_Y, lane)], color, cable_name)


## How far forward a cable from port opening `p` runs (rack z): clear of the
## plug's boot and of the rails, inside the entry slot.
static func lane_z(p: Vector3) -> float:
	return maxf(CHANNEL_Z, p.z + 0.035)


func has_uplink(id: String) -> bool:
	return _visual.get_node_or_null("Uplink_" + id) != null


## A cable from a switch port down the wall, along the floor and up behind the
## teacher's PC; plugged into its network card when `plug_pc`, otherwise the
## end lies on the desk behind the PC.
func drop_to_pc(switch_id: String, pc: Node3D, plug_pc: bool, color: Color = CABLE_PATCH) -> void:
	if not _ports.has(switch_id):
		return
	plug(switch_id, color)
	var p: Vector3 = _ports[switch_id]
	# Down the right channel, out of the bottom slot, back to the wall.
	var lane := lane_z(p)
	var points := [p + Vector3(0, 0, 0.026), Vector3(p.x, p.y - 0.01, lane), Vector3(CHANNEL_X, SWITCH_Y - 0.04, lane),
		Vector3(CHANNEL_X, BELOW_Y, lane), Vector3(CHANNEL_X, BELOW_Y - 0.08, WALL_RUN_Z), Vector3(CHANNEL_X, -1.0, WALL_RUN_Z)]
	if pc:
		var route := teacher_pc_route(pc)
		if not plug_pc:
			# Stop on the desk behind the PC, short of the socket.
			route = route.slice(0, 4)
			route.append(route[3] + Vector3(0, 0, -0.08))
		elif pc.has_method("plug"):
			pc.call("plug", color)
		for point in route:
			points.append(to_local(point))
	var old := _visual.get_node_or_null("CableToTeacherPC")
	if old:
		old.free()
	_cable(points, color, "CableToTeacherPC")


## The player plugged into WAN: the Internet line is pulled out of it and
## hangs loose from the ONU in front of the rack (no Internet any more).
func disconnect_internet() -> void:
	if not _internet:
		return
	_internet = false
	unplug("router_wan")
	set_link("router_wan", false)
	var line := _visual.get_node_or_null("InternetLine")
	if line:
		line.free()
	# Hangs in front of the Router and lies on the bottom sheet.
	_cable([ONU_PORT + Vector3(0, 0, 0.026), ONU_PORT + Vector3(0, -0.006, 0.05), Vector3(-0.17, -0.1, 0.19),
		Vector3(-0.15, -half_inner_y(), 0.19), Vector3(-0.1, -half_inner_y(), 0.17)], CABLE_INTERNET, "InternetLine")


## Height of the inside of the top sheet (rack space; the bottom is the negative).
static func half_inner_y() -> float:
	return SIZE.y * 0.5 - SHEET - 0.004


## False once the Internet line was pulled out of WAN (disconnect_internet);
## a rack without a Router has no Internet line.
func is_internet_connected() -> bool:
	return _internet and contents == Contents.ROUTER


## The glass door is hidden while the player works inside the rack.
func set_door_open(open: bool) -> void:
	for part in ["DoorGlass", "DoorFrame", "Handle"]:
		for node in _visual.get_children():
			if node.name.begins_with(part):
				(node as Node3D).visible = not open


## Camera pose in front of the open rack, the devices on the left part of the
## screen (a panel covers the right).
func view_transform() -> Transform3D:
	var eye := global_transform * Vector3(0.11, 0.03, 0.46)
	var target := global_transform * Vector3(0.11, 0.03, 0.0)
	return Transform3D(Basis.looking_at(target - eye, Vector3.UP), eye)


## World points from the bottom of the rack, down the wall, along the floor
## under the teacher's desk and up behind the PC to its network port.
func teacher_pc_route(pc: Node3D) -> Array:
	var bottom := global_transform * Vector3(CHANNEL_X, -1.0, WALL_RUN_Z)
	var port: Vector3 = pc.call("cable_start") if pc.has_method("cable_start") else pc.global_position
	var floor_y := 0.03
	var desk_edge_z := port.z + 0.19 # just past the back edge of the desk
	return [Vector3(bottom.x, floor_y, bottom.z), Vector3(port.x, floor_y, bottom.z),
		Vector3(port.x, floor_y, desk_edge_z), Vector3(port.x, 0.77, desk_edge_z),
		Vector3(port.x, port.y - 0.01, port.z + 0.04), port]


## A cable through `points` (rack-local).
func _cable(points: Array, color: Color, cable_name: String) -> void:
	var cable := CableBuilder.build(points, color, cable_name)
	cable.add_to_group(&"rack_cable")
	cable.set_meta("points", points) # tests check the route clears the rack
	_visual.add_child(cable)


## Rack-space boxes a cable must not pass through: sheets (outside the entry
## slots), rails and the installed devices. [center, size] pairs.
func solid_boxes() -> Array:
	var half := SIZE * 0.5
	var out := [
		[Vector3(0, 0, -half.z + SHEET * 0.5), Vector3(SIZE.x, SIZE.y, SHEET)],
		[Vector3(-half.x + SHEET * 0.5, 0, 0), Vector3(SHEET, SIZE.y, SIZE.z)],
		[Vector3(half.x - SHEET * 0.5, 0, 0), Vector3(SHEET, SIZE.y, SIZE.z)],
	]
	for y in [half.y - SHEET * 0.5, -half.y + SHEET * 0.5]:
		out.append([Vector3(0, y, 0), Vector3(SLOT_X.x * 2.0, SHEET, SIZE.z)])
		for side in [-1.0, 1.0]:
			var outer := half.x - SLOT_X.x
			var x: float = side * (SLOT_X.x + outer * 0.5)
			out.append([Vector3(x, y, (SLOT_Z.x - half.z) * 0.5), Vector3(outer, SHEET, SLOT_Z.x + half.z)])
			out.append([Vector3(x, y, (SLOT_Z.y + half.z) * 0.5), Vector3(outer, SHEET, half.z - SLOT_Z.y)])
	for x in [-0.2325, 0.2325]:
		out.append([Vector3(x, 0, half.z - 0.08), Vector3(0.02, SIZE.y - 0.04, 0.02)])
	if stage == Stage.EMPTY:
		return out
	if contents == Contents.ROUTER:
		out.append([Vector3(0, ROUTER_Y, ROUTER_FRONT_Z - 0.08), Vector3(0.24, 0.035, 0.16)])
		out.append([Vector3(-0.13, ONU_Y, ROUTER_FRONT_Z - 0.065), Vector3(0.17, 0.03, 0.13)])
	else:
		out.append([Vector3(0, SWITCH_Y, FRONT_Z - 0.125), Vector3(0.44, 0.044, 0.25)])
	return out


func _label(text: String, position: Vector3, pixel: float) -> Label3D:
	var label := Label3D.new()
	label.text = text
	label.pixel_size = pixel
	label.font_size = 64
	label.outline_size = 0
	label.modulate = Color(0.85, 0.88, 0.92)
	label.position = position
	label.double_sided = false
	_visual.add_child(label)
	return label


func _box(size: Vector3, position: Vector3, material: Material, part_name: String) -> void:
	_box_in(_visual, size, position, material, part_name)


func _box_in(parent: Node, size: Vector3, position: Vector3, material: Material, part_name: String) -> void:
	var mesh := MeshInstance3D.new()
	mesh.name = part_name
	var box := BoxMesh.new()
	box.size = size
	mesh.mesh = box
	mesh.material_override = material
	mesh.position = position
	parent.add_child(mesh)


static func _led_material(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = color
	return m


static func _material(color: Color, metallic: float, roughness: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.metallic = metallic
	m.roughness = roughness
	return m
