class_name ComputerStation
extends StaticBody3D

## One usable computer. Created at start-up by ComputerManager for every
## monitor screen in the map model. The player looks at the screen and presses
## E to sit down and use it.

## Computers live on physics layer 4 so they never block walking.
const COLLISION_LAYER := 8
const META_KEY := &"interactable"
const SCREEN_SIZE := Vector3(0.54, 0.31, 0.04)

var manager: Node
var screen: MeshInstance3D
var hostname := "PC"
var ip_address := "192.168.1.10"
var subnet_mask := "255.255.255.0"
var gateway := "192.168.1.1"
var dns_server := "8.8.8.8"
var mac_address := "00-1A-2B-00-00-01"
## Network card shown by ipconfig /all.
var nic_description := "Realtek PCIe GbE Family Controller"
## Missions can unplug a computer's LAN cable by setting this to false.
var network_connected := true
## Mission 4: the network card is dead, so Windows does not see it at all.
## ipconfig lists no adapter, Device Manager has no Network adapters entry and
## Network settings finds no card. A missing or broken driver would still
## list the card, with a warning. Set network_connected to false as well.
var nic_detected := true
## Mission 3: the cable is in (link up, ipconfig normal) but a bad crimp lets
## nothing through, so every ping from or to this computer times out.
var link_fault := false
## Programs installed on this computer (desktop icons). Set by ComputerManager.
var installed_apps := PackedStringArray()
## E-mails in this computer's Mail app (Mission 6): from, to, subject, body, time, read.
var mail: Array = []

## True while this computer shows a security warning (Mission 5 target):
## its screen shows a Windows Security warning in the room
## (SecurityWarningScreen) and the desktop pops up a warning.
var screen_alert := false

## The monitor model has no UVs, so the warning picture is mapped from the
## screen's own box (model space x/y) and pulses gently to draw the eye.
const WARNING_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D screen_tex : source_color, filter_linear;
uniform vec3 box_pos;
uniform vec3 box_size;
varying vec2 screen_uv;
void vertex() {
	vec2 p = (VERTEX.xy - box_pos.xy) / box_size.xy;
	screen_uv = vec2(p.x, 1.0 - p.y);
}
void fragment() {
	float pulse = 0.88 + 0.12 * (0.5 + 0.5 * sin(TIME * 3.0));
	ALBEDO = texture(screen_tex, screen_uv).rgb * pulse;
}
"""

var _screen_on_material: StandardMaterial3D
var _screen_alert_material: Material
var _warning_picture: SecurityWarningScreen

## ipconfig shows two kinds of numbers, as on a real Windows PC:
##   fixed     IPv4 / Subnet Mask / Default Gateway / DNS (set by the network
##             design and checked by the missions), the IPv6 prefix the ISP
##             gives the school (the same on every computer, below), the
##             Router's IPv6 link-local address and the MAC address
##   generated the part of each IPv6 address the computer makes up for itself
##             (interface ID, temporary address), the interface number after
##             "%" and the DHCPv6 IAID / DUID (ipv6_info(), random per
##             computer, the same for the whole session)
## The prefix is from the documentation range (RFC 3849), so it never points
## at a real network.
const IPV6_PREFIX := "2001:db8:5a1:10"
const IPV6_GATEWAY := "fe80::1"
var _ipv6 := {}


## The generated numbers of this computer (see IPV6_PREFIX): "global",
## "temporary", "link_local" addresses, "index" (the number after %),
## "iaid" and "duid".
func ipv6_info() -> Dictionary:
	if _ipv6.is_empty():
		var rng := RandomNumberGenerator.new()
		rng.randomize()
		var duid_time := PackedStringArray()
		for i in 4:
			duid_time.append("%02X" % rng.randi_range(0, 255))
		_ipv6 = {
			"global": IPV6_PREFIX + ":" + _interface_id(rng),
			"temporary": IPV6_PREFIX + ":" + _interface_id(rng),
			"link_local": "fe80::" + _interface_id(rng),
			"index": rng.randi_range(3, 24),
			"iaid": rng.randi_range(100000000, 999999999),
			"duid": "00-01-00-01-%s-%s" % ["-".join(duid_time), mac_address],
		}
	return _ipv6


## Four random groups of an IPv6 interface ID, written like Windows does
## (lower case, no leading zeros).
static func _interface_id(rng: RandomNumberGenerator) -> String:
	var groups := PackedStringArray()
	for i in 4:
		groups.append("%x" % rng.randi_range(0x1000 if i == 0 else 0, 0xffff))
	return ":".join(groups)


func setup(p_manager: Node, p_screen: MeshInstance3D) -> void:
	manager = p_manager
	screen = p_screen
	collision_layer = COLLISION_LAYER
	collision_mask = 0
	set_meta(META_KEY, self)
	global_transform = screen.global_transform.orthonormalized()
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = SCREEN_SIZE
	shape.shape = box
	shape.position = screen.get_aabb().get_center()
	add_child(shape)


func has_app(app_id: String) -> bool:
	return app_id in installed_apps


func get_prompt_text() -> String:
	return "กด E เพื่อใช้งานคอมพิวเตอร์ (%s)" % hostname


func use(player: Node) -> void:
	manager.open_computer(self, player)


## Camera pose that fills the view with this screen.
func get_view_transform(fov_degrees: float) -> Transform3D:
	var aabb := screen.get_aabb()
	var center := screen.global_transform * aabb.get_center()
	var normal := screen.global_basis.z.normalized() # The viewer side of the screen.
	var height := aabb.size.y * screen.global_basis.get_scale().y
	var distance := (height * 0.5) / tan(deg_to_rad(fov_degrees) * 0.5) * 1.05
	var eye := center + normal * distance
	return Transform3D(Basis.looking_at(center - eye, Vector3.UP), eye)


func set_screen_on(on: bool) -> void:
	if on:
		if _screen_on_material == null:
			_screen_on_material = StandardMaterial3D.new()
			_screen_on_material.albedo_color = Color(0.05, 0.25, 0.55)
			_screen_on_material.emission_enabled = true
			_screen_on_material.emission = Color(0.12, 0.45, 0.9)
			_screen_on_material.emission_energy_multiplier = 1.2
		screen.material_override = _screen_on_material
	else:
		screen.material_override = _alert_material() if screen_alert else null


## Turns the "security warning" screen on or off (Mission 5).
func set_screen_alert(on: bool) -> void:
	screen_alert = on
	if screen == null:
		return # Test benches use a computer without a 3D screen.
	if screen.material_override != _screen_on_material or _screen_on_material == null:
		screen.material_override = _alert_material() if on else null


func _alert_material() -> Material:
	if _screen_alert_material == null:
		_warning_picture = SecurityWarningScreen.new()
		_warning_picture.name = "WarningPicture"
		add_child(_warning_picture)
		var shader := Shader.new()
		shader.code = WARNING_SHADER
		var material := ShaderMaterial.new()
		material.shader = shader
		material.set_shader_parameter("screen_tex", _warning_picture.get_texture())
		var box := screen.get_aabb()
		material.set_shader_parameter("box_pos", box.position)
		material.set_shader_parameter("box_size", box.size)
		_screen_alert_material = material
	return _screen_alert_material


static func from_collider(collider: Object) -> ComputerStation:
	if collider != null and collider.has_meta(META_KEY):
		return collider.get_meta(META_KEY) as ComputerStation
	return null
