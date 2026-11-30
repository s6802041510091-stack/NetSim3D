class_name DesktopOS
extends CanvasLayer

## The simulated computer screen: a 2-second set-up (boot) screen, then a
## desktop with icons, windows, a taskbar and a Command Prompt that knows
## ipconfig, ping and hostname. Artwork is separate from the live desktop controls.

signal shutdown_requested
signal desktop_ready
## Emitted when a program window opens, e.g. ("netplan_edu", NetPlanEdu).
## The mission system connects here to follow the player's progress.
signal app_opened(app_id: String, app: Node)
## A Command Prompt line that was run (after the mission guard let it through).
signal command_run(line: String)
## A ping finished: what was typed, the address pinged and the replies (0-4).
signal ping_done(target: String, address: String, received: int)
## A tracert finished: what was typed, the address traced ("" when the name
## could not be resolved), whether it got there and the first hop's address.
signal trace_done(target: String, address: String, reached: bool, first_hop: String)
## An nslookup finished: the name asked and the IPv4 address answered ("" when none).
signal lookup_done(name: String, address: String)
## The simulated web browser loaded a page (Mission 4): ok = it opened.
signal page_opened(url: String, ok: bool)
## The Mail app showed a message (Mission 6): its index in station.mail.
signal mail_opened(index: int)

const BOOT_TIME := 2.0
## Mission 1 program (NetPlan EDU). Shown only on computers that have "netplan_edu" installed.
const NETPLAN_EDU_SCENE := "res://missions/mission_01/scenes/netplan_edu.tscn"
## Mission 5 program: Windows Security (simulated). Shown only on computers that have "windows_security".
const WINDOWS_SECURITY_SCENE := "res://missions/mission_05/scenes/windows_security.tscn"
## Mission 6 program: TeamViewer (simulated). Shown only on computers that have "teamviewer".
const TEAMVIEWER_SCENE := "res://missions/mission_06/scenes/teamviewer.tscn"
const OS_NAME := "NetSim OS"
const COLOR_TASKBAR := Color("d3e7fff2")
const COLOR_WINDOW := Color(0.96, 0.97, 0.98)
const COLOR_TITLE := Color(0.13, 0.33, 0.62)
const COLOR_TEXT := Color(0.1, 0.12, 0.16)

var manager: Node
var station: ComputerStation
var is_booting := false

var _root: Control
var _boot: Control
var _boot_bar: ProgressBar
var _boot_status: Label
var _desktop: Control
var _window_layer: Control
var _start_menu: PanelContainer
var _clock: Label
var _tray_network: Label
var _windows := {}
var _cmd_output: RichTextLabel
var _cmd_input: LineEdit
var _icons: VBoxContainer
var _app_menu_buttons := {}
var _taskbar_buttons := {}
var _search: LineEdit
var _menu_entries: Array[Button] = []
var _taskbar: PanelContainer
var _netplan_icon: Control
var _netplan: Control
var _winsec_icon: Control
var _winsec: Control
var _security_toast: PanelContainer
var _teamviewer_icon: Control
var _teamviewer: Control
var _browser_icon: Control
## Mission 6: the Mail app (an inbox on computers that have "mail").
var _mail_icon: Control
## Mission 5: the shortcut to the cracked game the student downloaded (the
## file is in Downloads); gone once Windows Security quarantines it.
var _crack_icon: Control
var _mail_toast: PanelContainer
var _mail_toast_label: Label
var _mail_toast_until := 0
var _mail_list: VBoxContainer
var _mail_pane: VBoxContainer
var _mail_selected := -1
## Address the browser opens first.
const HOME_URL := "www.college.ac.th"
const COLLEGE_BROWSER := preload("res://scripts/computer/college_browser.gd")
const WEB_PAGES := preload("res://scripts/computer/web_pages.gd")
## Command Prompt text: Cascadia Mono (OFL), the Windows Terminal font; Thai
## falls back to Sarabun (set in the font's import settings).
const CMD_FONT := preload("res://assets/fonts/CascadiaMono-Regular.woff2")
var _session := 0
var _tween: Tween
## Set by a mission to check actions first: func(action: String, args:
## PackedStringArray) -> String. "" lets the action run; any other text is
## shown instead (the action is blocked). Actions are Command Prompt commands
## (lower case) and "network_edit" (the edit button in Network Settings,
## shown only while a guard is set).
var command_guard: Callable
## Space on the right taken by a mission panel (px): new windows open in the
## rest of the screen so the panel does not cover them.
var reserved_right := 0.0


func _ready() -> void:
	layer = 10
	visible = false
	_build()


# ---------------------------------------------------------------- power

func power_on(target: ComputerStation) -> void:
	station = target
	_session += 1
	visible = true
	_close_all_windows()
	_start_menu.visible = false
	# Recommended belongs to this computer.
	_start_recent.clear()
	_refresh_recommended()
	_desktop.visible = false
	_boot.visible = true
	is_booting = true
	_boot_bar.value = 0.0
	_boot_status.text = "กำลังตั้งค่าระบบ (Set-up)..."
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	Sound.play("pc_boot")

	if _tween:
		_tween.kill()
	_root.modulate.a = 0.0
	_tween = create_tween()
	_tween.tween_property(_root, "modulate:a", 1.0, 0.2)
	_tween.parallel().tween_property(_boot_bar, "value", 100.0, BOOT_TIME)
	_tween.parallel().tween_callback(func(): _boot_status.text = "กำลังโหลดไดรเวอร์เครือข่าย...").set_delay(BOOT_TIME * 0.45)
	_tween.parallel().tween_callback(func(): _boot_status.text = "ยินดีต้อนรับ").set_delay(BOOT_TIME * 0.85)
	_tween.tween_callback(_show_desktop)


func power_off() -> void:
	if visible:
		Sound.play("pc_off")
	_session += 1
	if _tween:
		_tween.kill()
	is_booting = false
	_close_all_windows()
	_close_popup_menu()
	visible = false


func _show_desktop() -> void:
	is_booting = false
	_boot.visible = false
	_desktop.visible = true
	_update_clock()
	_tray_network.text = "LAN ✓" if station.network_connected else "LAN ✗"
	_netplan_icon.visible = station.has_app("netplan_edu")
	_winsec_icon.visible = station.has_app("windows_security")
	_teamviewer_icon.visible = station.has_app("teamviewer")
	_browser_icon.visible = station.has_app("browser")
	_mail_icon.visible = station.has_app("mail")
	_crack_icon.visible = _crack_on_disk()
	_mail_toast.visible = false
	_announce_unread_mail.call_deferred()
	for app_id: String in _app_menu_buttons:
		_app_menu_buttons[app_id].visible = station.has_app(app_id)
	for app_id: String in _taskbar_buttons:
		_taskbar_buttons[app_id].visible = app_id in ["this_pc", "cmd"] or station.has_app(app_id)
	_search.clear()
	_filter_menu("")
	# The security warning the teacher saw (Mission 5) pops up until the computer is fixed.
	_security_toast.visible = station.has_app("windows_security") and station.screen_alert
	desktop_ready.emit()


func _process(_delta: float) -> void:
	if visible and _desktop.visible:
		_update_clock()
		_update_taskbar()
		_crack_icon.visible = _crack_on_disk() # it goes the moment it is quarantined
		_tray_network.text = "LAN ✓" if station.network_connected else "LAN ✗"
		if _mail_toast.visible and Time.get_ticks_msec() > _mail_toast_until:
			_mail_toast.visible = false


func _update_clock() -> void:
	var t := Time.get_time_dict_from_system()
	var date := Time.get_date_dict_from_system()
	_clock.text = "%02d:%02d\n%02d/%02d/%04d" % [t.hour, t.minute, date.day, date.month, date.year]


func _unhandled_input(event: InputEvent) -> void:
	if not visible or is_booting:
		return
	if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_ESCAPE:
		get_viewport().set_input_as_handled()
		# NetPlan EDU first: Esc closes its pop-up, then the program itself.
		if _netplan != null and is_instance_valid(_netplan) and _netplan.call("handle_escape"):
			return
		if _winsec != null and is_instance_valid(_winsec) and _winsec.visible and _winsec.call("handle_escape"):
			return
		if _teamviewer != null and is_instance_valid(_teamviewer) and _teamviewer.visible and _teamviewer.call("handle_escape"):
			return
		if _start_menu.visible:
			_start_menu.visible = false
		else:
			request_shutdown()


# ---------------------------------------------------------------- building

func _build() -> void:
	_root = Control.new()
	_root.name = "Screen"
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_root)

	_build_boot()
	_build_desktop()


func _build_boot() -> void:
	_boot = ColorRect.new()
	_boot.color = Color(0.02, 0.03, 0.06)
	_boot.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_boot)

	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_CENTER)
	box.custom_minimum_size = Vector2(420, 0)
	box.position = Vector2(-210, -90)
	box.add_theme_constant_override("separation", 18)
	_boot.add_child(box)

	var logo := _label(OS_NAME, 54, Color(0.45, 0.75, 1.0))
	logo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(logo)

	_boot_bar = ProgressBar.new()
	_boot_bar.custom_minimum_size = Vector2(420, 10)
	_boot_bar.show_percentage = false
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color(1, 1, 1, 0.12)
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color(0.3, 0.65, 1.0)
	_boot_bar.add_theme_stylebox_override("background", bg)
	_boot_bar.add_theme_stylebox_override("fill", fill)
	box.add_child(_boot_bar)

	_boot_status = _label("", 18, Color(0.8, 0.85, 0.9))
	_boot_status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(_boot_status)


func _build_desktop() -> void:
	_desktop = Control.new()
	_desktop.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(_desktop)

	var wallpaper := TextureRect.new()
	wallpaper.texture = DesktopArt.WALLPAPER
	wallpaper.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	wallpaper.stretch_mode = TextureRect.STRETCH_SCALE
	wallpaper.set_anchors_preset(Control.PRESET_FULL_RECT)
	wallpaper.gui_input.connect(func(e): if e is InputEventMouseButton and e.pressed: _start_menu.visible = false)
	_desktop.add_child(wallpaper)

	var icons := VBoxContainer.new()
	icons.position = Vector2(4, 16)
	icons.add_theme_constant_override("separation", 14)
	_desktop.add_child(icons)
	_icons = icons
	icons.add_child(_desktop_icon("this_pc", "This PC", _open_this_pc))
	icons.add_child(_desktop_icon("network", "Network", _open_network))
	icons.add_child(_desktop_icon("cmd", "Command Prompt", _open_cmd))
	_netplan_icon = _desktop_icon("netplan_edu", "NetPlan EDU", open_netplan_edu)
	_netplan_icon.name = "NetPlanEduIcon"
	icons.add_child(_netplan_icon)
	_winsec_icon = _desktop_icon("windows_security", "Windows Security", open_windows_security)
	_winsec_icon.name = "WindowsSecurityIcon"
	icons.add_child(_winsec_icon)
	_teamviewer_icon = _desktop_icon("teamviewer", "TeamViewer", open_teamviewer)
	_teamviewer_icon.name = "TeamViewerIcon"
	icons.add_child(_teamviewer_icon)
	_browser_icon = _desktop_icon("browser", "Web Browser", open_browser)
	_browser_icon.name = "BrowserIcon"
	icons.add_child(_browser_icon)
	_mail_icon = _desktop_icon("mail", "Mail", open_mail)
	_mail_icon.name = "MailIcon"
	icons.add_child(_mail_icon)
	icons.add_child(_desktop_icon("bin", "Recycle Bin", _open_recycle_bin))
	# Windows hides known file extensions: the shortcut shows the name only,
	# with the shortcut arrow over its picture.
	_crack_icon = _desktop_icon("game_crack", "GTA7 real", _open_game_crack)
	_crack_icon.name = "GameCrackIcon"
	var arrow := _icon_view("shortcut", 16)
	arrow.position = Vector2(0, 30)
	(_crack_icon.get_child(0).get_child(0) as Control).add_child(arrow)
	_crack_icon.visible = false
	icons.add_child(_crack_icon)

	_window_layer = Control.new()
	_window_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	_window_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_desktop.add_child(_window_layer)

	_build_taskbar()
	_build_security_toast()
	_build_mail_toast()


func _build_taskbar() -> void:
	var bar := PanelContainer.new()
	bar.name = "Taskbar"
	_taskbar = bar
	bar.anchor_left = 0.0
	bar.anchor_right = 1.0
	bar.anchor_top = 1.0
	bar.anchor_bottom = 1.0
	bar.offset_top = -48.0
	var glass := _flat(COLOR_TASKBAR)
	glass.border_color = Color("eef7ff")
	glass.border_width_top = 1
	bar.add_theme_stylebox_override("panel", glass)
	_desktop.add_child(bar)
	var surface := Control.new()
	surface.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_child(surface)
	var hint := _label("Esc = ลุกจากเครื่อง", 12, COLOR_TEXT)
	hint.position = Vector2(12, 0)
	hint.size = Vector2(200, 38)
	hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	surface.add_child(hint)
	var centered := CenterContainer.new()
	centered.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	centered.mouse_filter = Control.MOUSE_FILTER_IGNORE
	surface.add_child(centered)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 7)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	centered.add_child(row)
	var start := _task_button("start", "เริ่ม", func(): _start_menu.visible = not _start_menu.visible)
	start.name = "TaskbarStart"
	row.add_child(start)
	var search := _task_button("search", "ค้นหาโปรแกรม", _open_search)
	search.name = "TaskbarSearch"
	search.text = "ค้นหา"
	search.custom_minimum_size.x = 126
	search.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT
	search.add_theme_stylebox_override("normal", _flat(Color("eff7ffcf"), 18))
	row.add_child(search)
	for item in [["this_pc", "folder", "This PC", _open_this_pc], ["cmd", "cmd", "Command Prompt", _open_cmd], ["netplan_edu", "netplan_edu", "NetPlan EDU", open_netplan_edu], ["windows_security", "windows_security", "Windows Security", open_windows_security], ["teamviewer", "teamviewer", "TeamViewer", open_teamviewer], ["browser", "browser", "Web Browser", open_browser], ["mail", "mail", "Mail", open_mail]]:
		var id: String = item[0]
		var button := _task_button(item[1], item[2], _taskbar_action.bind(id, item[3]))
		button.name = "Taskbar_" + id
		_taskbar_buttons[id] = button
		var line := ColorRect.new()
		line.name = "Running"
		line.color = Color("127ac5")
		line.mouse_filter = Control.MOUSE_FILTER_IGNORE
		line.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		line.offset_left = -7
		line.offset_right = 7
		line.offset_top = -3
		line.offset_bottom = 0
		line.hide()
		button.add_child(line)
		row.add_child(button)
	var tray := HBoxContainer.new()
	tray.set_anchors_and_offsets_preset(Control.PRESET_RIGHT_WIDE)
	tray.offset_left = -196
	tray.offset_right = -6
	tray.add_theme_constant_override("separation", 9)
	surface.add_child(tray)
	_tray_network = _label("LAN ✓", 12, COLOR_TEXT)
	_tray_network.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	tray.add_child(_tray_network)
	tray.add_child(_icon_view("volume", 20))
	tray.add_child(VSeparator.new())
	_clock = _label("00:00", 12, COLOR_TEXT)
	_clock.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_clock.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_clock.custom_minimum_size.x = 72
	tray.add_child(_clock)

	_build_start_menu()


# ---------------------------------------------------------------- Start menu

## The Start menu laid out as Windows 11's: the search box, the "Pinned"
## apps as tiles (All apps for the A–Z list), "Recommended" (what was opened
## from Start on this computer), and the user with the power button below.
const START_USER := "User"
const START_EMPTY := "To show your recent files and new apps, turn them on in Settings."
var _start_heading: Label
var _start_all_button: Button
var _start_pinned: GridContainer
var _start_all_apps: ScrollContainer
var _start_all_list: VBoxContainer
var _start_recommended: VBoxContainer
var _start_rec_list: Container
var _start_recent: Array[Button] = []


func _build_start_menu() -> void:
	_start_menu = PanelContainer.new()
	_start_menu.name = "StartMenu"
	_start_menu.anchor_left = 0.5
	_start_menu.anchor_right = 0.5
	_start_menu.anchor_top = 1.0
	_start_menu.anchor_bottom = 1.0
	_start_menu.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_start_menu.offset_left = -320.0
	_start_menu.offset_top = -560.0
	_start_menu.offset_right = 320.0
	_start_menu.offset_bottom = -58.0
	var style := _flat(Color("f3f5f9f7"), 10)
	style.border_color = Color(0, 0, 0, 0.12)
	style.set_border_width_all(1)
	style.shadow_color = Color("04102a55")
	style.shadow_size = 14
	style.content_margin_left = 0
	style.content_margin_right = 0
	style.content_margin_top = 0
	style.content_margin_bottom = 0
	_start_menu.add_theme_stylebox_override("panel", style)
	_start_menu.visible = false
	# Each time it opens it starts on Pinned, as Windows does.
	_start_menu.visibility_changed.connect(func():
		if not _start_menu.visible:
			_show_all_apps(false))
	_desktop.add_child(_start_menu)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	_start_menu.add_child(column)
	var body := MarginContainer.new()
	body.add_theme_constant_override("margin_left", 32)
	body.add_theme_constant_override("margin_right", 32)
	body.add_theme_constant_override("margin_top", 22)
	body.add_theme_constant_override("margin_bottom", 18)
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL # the footer stays at the bottom
	column.add_child(body)
	var main := VBoxContainer.new()
	main.add_theme_constant_override("separation", 14)
	body.add_child(main)

	# The search box: a white pill with the magnifier.
	var search_box := PanelContainer.new()
	var pill := _flat(Color.WHITE, 17)
	pill.border_color = Color(0, 0, 0, 0.1)
	pill.set_border_width_all(1)
	pill.border_width_bottom = 2
	pill.content_margin_left = 14
	pill.content_margin_right = 14
	pill.content_margin_top = 1
	pill.content_margin_bottom = 1
	search_box.add_theme_stylebox_override("panel", pill)
	main.add_child(search_box)
	var search_row := HBoxContainer.new()
	search_row.add_theme_constant_override("separation", 8)
	search_box.add_child(search_row)
	search_row.add_child(_icon_view("search", 16))
	_search = LineEdit.new()
	_search.name = "ProgramSearch"
	_search.placeholder_text = "Search for apps, settings, and documents"
	_search.custom_minimum_size.y = 34
	_search.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_search.add_theme_font_size_override("font_size", 14)
	_search.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	_search.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	_search.add_theme_color_override("font_color", COLOR_TEXT)
	_search.add_theme_color_override("font_placeholder_color", Color("6b7685"))
	_search.text_changed.connect(_filter_menu)
	search_row.add_child(_search)

	# "Pinned" and the All apps button on its right.
	var head := HBoxContainer.new()
	main.add_child(head)
	_start_heading = _label("Pinned", 15, COLOR_TEXT)
	_start_heading.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_start_heading.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	head.add_child(_start_heading)
	_start_all_button = _start_small_button("All apps  ›")
	_start_all_button.name = "AllAppsButton"
	_start_all_button.pressed.connect(func(): _show_all_apps(not _start_all_apps.visible))
	head.add_child(_start_all_button)

	_start_pinned = GridContainer.new()
	_start_pinned.name = "PinnedApps"
	_start_pinned.columns = 6
	_start_pinned.add_theme_constant_override("h_separation", 4)
	_start_pinned.add_theme_constant_override("v_separation", 6)
	_start_pinned.custom_minimum_size.y = 176
	main.add_child(_start_pinned)
	for item in [["this_pc", "This PC", _open_this_pc], ["network", "Network", _open_network], ["cmd", "Command Prompt", _open_cmd], ["dm_system", "Device Manager", open_device_manager]]:
		var tile := _start_tile(item[0], item[1], item[2])
		_menu_entries.append(tile)
		_start_pinned.add_child(tile)
	for item in [["netplan_edu", "NetPlan EDU", open_netplan_edu], ["windows_security", "Windows Security", open_windows_security], ["teamviewer", "TeamViewer", open_teamviewer], ["browser", "Web Browser", open_browser], ["mail", "Mail", open_mail]]:
		var tile := _start_tile(item[0], item[1], item[2])
		tile.set_meta("app_id", item[0])
		_app_menu_buttons[item[0]] = tile
		_menu_entries.append(tile)
		_start_pinned.add_child(tile)

	_start_all_apps = ScrollContainer.new()
	_start_all_apps.name = "AllApps"
	_start_all_apps.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_start_all_apps.custom_minimum_size.y = 300
	_start_all_apps.visible = false
	main.add_child(_start_all_apps)
	_start_all_list = VBoxContainer.new()
	_start_all_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_start_all_list.add_theme_constant_override("separation", 2)
	_start_all_apps.add_child(_start_all_list)

	_start_recommended = VBoxContainer.new()
	_start_recommended.name = "Recommended"
	_start_recommended.add_theme_constant_override("separation", 10)
	_start_recommended.custom_minimum_size.y = 110
	main.add_child(_start_recommended)
	_start_recommended.add_child(_label("Recommended", 15, COLOR_TEXT))
	_start_rec_list = GridContainer.new()
	(_start_rec_list as GridContainer).columns = 2
	_start_rec_list.add_theme_constant_override("h_separation", 8)
	_start_rec_list.add_theme_constant_override("v_separation", 4)
	_start_recommended.add_child(_start_rec_list)
	_refresh_recommended()

	# The user on the left, the power button on the right.
	var foot := PanelContainer.new()
	var foot_style := _flat(Color(0, 0, 0, 0.035))
	foot_style.border_color = Color(0, 0, 0, 0.08)
	foot_style.border_width_top = 1
	foot_style.corner_radius_bottom_left = 10
	foot_style.corner_radius_bottom_right = 10
	foot_style.content_margin_left = 44
	foot_style.content_margin_right = 44
	foot_style.content_margin_top = 10
	foot_style.content_margin_bottom = 10
	foot.add_theme_stylebox_override("panel", foot_style)
	column.add_child(foot)
	var foot_row := HBoxContainer.new()
	foot_row.add_theme_constant_override("separation", 10)
	foot.add_child(foot_row)
	foot_row.add_child(_icon_view("user", 30))
	var user := _label(START_USER, 14, COLOR_TEXT)
	user.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	user.size_flags_vertical = Control.SIZE_FILL
	user.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot_row.add_child(user)
	var power := _dm_tool("power", "Power", Callable())
	power.name = "PowerButton"
	power.disabled = false
	power.modulate.a = 1.0
	power.custom_minimum_size = Vector2(36, 36)
	power.add_theme_constant_override("icon_max_width", 20)
	power.pressed.connect(func(): _popup_menu(power, [["Sleep", null], ["Shut down", func():
		_start_menu.visible = false
		request_shutdown()], ["Restart", null]], "above"))
	foot_row.add_child(power)


## A pinned app: its icon, its name under it (wrapped), from the top.
func _start_tile(icon_id: String, text: String, action: Callable) -> Button:
	var b := Button.new()
	b.name = "Pinned_" + text.replace(" ", "_")
	b.tooltip_text = text
	b.custom_minimum_size = Vector2(90, 84)
	b.focus_mode = Control.FOCUS_NONE
	var looks := {"normal": Color(1, 1, 1, 0), "hover": Color(1, 1, 1, 0.75), "pressed": Color(1, 1, 1, 0.5)}
	for state: String in looks:
		var s := _flat(looks[state], 6)
		if state != "normal":
			s.border_color = Color(0, 0, 0, 0.06)
			s.set_border_width_all(1)
		b.add_theme_stylebox_override(state, s)
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	box.offset_top = 10
	box.offset_left = 2
	box.offset_right = -2
	box.add_theme_constant_override("separation", 6)
	b.add_child(box)
	var icon := _icon_view(icon_id, 34)
	icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(icon)
	var label := _label(text, 12, COLOR_TEXT)
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(label)
	b.set_meta("name", text)
	b.set_meta("icon", icon_id)
	b.set_meta("open", action)
	b.pressed.connect(_start_launch.bind(b))
	return b


func _start_small_button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 12)
	for state in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(state, COLOR_TEXT)
	var looks := {"normal": Color(1, 1, 1, 0.85), "hover": Color.WHITE, "pressed": Color(1, 1, 1, 0.6)}
	for state: String in looks:
		var s := _flat(looks[state], 4)
		s.border_color = Color(0, 0, 0, 0.1)
		s.set_border_width_all(1)
		s.content_margin_left = 10
		s.content_margin_right = 10
		s.content_margin_top = 3
		s.content_margin_bottom = 3
		b.add_theme_stylebox_override(state, s)
	return b


## Opens what a Start entry stands for and puts it first under Recommended.
func _start_launch(tile: Button) -> void:
	_start_menu.visible = false
	_start_recent.erase(tile)
	_start_recent.push_front(tile)
	if _start_recent.size() > 4:
		_start_recent.resize(4)
	_refresh_recommended()
	(tile.get_meta("open") as Callable).call()


func _refresh_recommended() -> void:
	for child in _start_rec_list.get_children():
		_start_rec_list.remove_child(child)
		child.queue_free()
	if _start_recent.is_empty():
		var empty := _label(START_EMPTY, 13, Color("5b6676"))
		empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		empty.custom_minimum_size.x = 560
		_start_rec_list.add_child(empty)
		return
	for tile in _start_recent:
		_start_rec_list.add_child(_start_row(tile, "Recently opened"))


## One line of a list (Recommended, All apps): icon, name, optional note.
func _start_row(tile: Button, note: String) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(272, 44 if note != "" else 36)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	b.add_theme_stylebox_override("hover", _flat(Color(1, 1, 1, 0.75), 6))
	b.add_theme_stylebox_override("pressed", _flat(Color(1, 1, 1, 0.5), 6))
	b.pressed.connect(_start_launch.bind(tile))
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = 10
	row.add_theme_constant_override("separation", 12)
	b.add_child(row)
	row.add_child(_icon_view(String(tile.get_meta("icon")), 26 if note != "" else 22))
	var words := VBoxContainer.new()
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.alignment = BoxContainer.ALIGNMENT_CENTER
	words.add_theme_constant_override("separation", -2)
	row.add_child(words)
	words.add_child(_label(String(tile.get_meta("name")), 13, COLOR_TEXT))
	if note != "":
		words.add_child(_label(note, 11, Color("5b6676")))
	return b


## Switches between Pinned (with Recommended) and the A–Z list of every app
## on this computer, grouped under its first letter as in Windows.
func _show_all_apps(on: bool) -> void:
	if _start_all_apps == null:
		return
	_start_all_apps.visible = on
	_start_pinned.visible = not on
	_start_recommended.visible = not on and _search.text.strip_edges() == ""
	_start_heading.text = "All apps" if on else "Pinned"
	_start_all_button.text = "‹  Back" if on else "All apps  ›"
	if on:
		for child in _start_all_list.get_children():
			_start_all_list.remove_child(child)
			child.queue_free()
		var tiles: Array[Button] = []
		for tile in _menu_entries:
			var id := str(tile.get_meta("app_id", ""))
			if id == "" or (station != null and station.has_app(id)):
				tiles.append(tile)
		tiles.sort_custom(func(a: Button, b: Button): return String(a.get_meta("name")).to_lower() < String(b.get_meta("name")).to_lower())
		var letter := ""
		for tile in tiles:
			var first := String(tile.get_meta("name")).substr(0, 1).to_upper()
			if first != letter:
				letter = first
				var mark := _label(letter, 13, Color("0067c0"))
				mark.custom_minimum_size = Vector2(0, 26)
				mark.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
				_start_all_list.add_child(mark)
			_start_all_list.add_child(_start_row(tile, ""))
	call_deferred("_fit_start_menu")

func _desktop_icon(id: String, title: String, action: Callable) -> Control:
	var button := Button.new()
	button.flat = true
	button.custom_minimum_size = Vector2(106, 82)
	button.tooltip_text = title
	button.name = id + "Icon"
	button.add_theme_stylebox_override("hover", _flat(Color("ffffff22"), 6))
	button.add_theme_stylebox_override("pressed", _flat(Color("ffffff38"), 6))
	button.pressed.connect(action)
	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_FULL_RECT)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	button.add_child(box)
	var tile := _icon_view(id, 46)
	tile.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(tile)
	var caption := _label(title, 13, Color.WHITE)
	caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	caption.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.6))
	caption.add_theme_constant_override("outline_size", 3)
	box.add_child(caption)
	return button

func _icon_view(id: String, pixels: int) -> TextureRect:
	var icon := TextureRect.new()
	icon.texture = DesktopArt.icon(id)
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	icon.custom_minimum_size = Vector2(pixels, pixels)
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return icon

func _task_button(id: String, title: String, action: Callable) -> Button:
	var button := Button.new()
	button.custom_minimum_size = Vector2(36, 38)
	button.icon = DesktopArt.icon(id)
	button.expand_icon = true
	button.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	button.add_theme_constant_override("icon_max_width", 26)
	button.add_theme_color_override("font_color", COLOR_TEXT)
	button.add_theme_color_override("font_hover_color", COLOR_TEXT)
	button.add_theme_stylebox_override("normal", _flat(Color.TRANSPARENT, 6))
	button.add_theme_stylebox_override("hover", _flat(Color("ffffff70"), 6))
	button.add_theme_stylebox_override("pressed", _flat(Color("a8d7ff70"), 6))
	button.tooltip_text = title
	button.pressed.connect(action)
	return button

func _open_search() -> void:
	_start_menu.show()
	_search.grab_focus()

func _filter_menu(query: String) -> void:
	var wanted := query.strip_edges().to_lower()
	for entry in _menu_entries:
		var id := str(entry.get_meta("app_id", ""))
		var installed := id == "" or (station != null and station.has_app(id))
		# An empty search shows everything: in Godot 4.7 "abc".contains("") is
		# false, which left the Start menu empty until something was typed
		# (found by validate_desktop_apps.gd, 2026-11-18).
		entry.visible = installed and (wanted == "" or GameLocale.text(String(entry.get_meta("name", entry.text))).to_lower().contains(wanted))
	# Searching shows the matching apps only (no All apps list, no Recommended).
	if _start_all_apps and _start_all_apps.visible and wanted != "":
		_show_all_apps(false)
	if _start_recommended:
		_start_recommended.visible = wanted == "" and not _start_all_apps.visible
		_start_heading.text = "Best match" if wanted != "" else ("All apps" if _start_all_apps.visible else "Pinned")
		_start_all_button.visible = wanted == ""
	call_deferred("_fit_start_menu")

## The menu keeps its full height (as Windows does) while a search hides tiles.
var _start_height := 200.0

func _fit_start_menu() -> void:
	_start_height = maxf(_start_height, _start_menu.get_combined_minimum_size().y)
	_start_menu.offset_top = -58.0 - _start_height

func _taskbar_action(id: String, action: Callable) -> void:
	_start_menu.hide()
	if _windows.has(id):
		var window: Control = _windows[id]
		if window.visible and window.get_index() == window.get_parent().get_child_count() - 1:
			window.hide()
			return
	action.call()

func _update_taskbar() -> void:
	for id: String in _taskbar_buttons:
		_taskbar_buttons[id].get_node("Running").visible = _windows.has(id)


func _label(text: String, size: int, color: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _flat(color: Color, radius: int = 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.content_margin_left = 6
	s.content_margin_right = 6
	s.content_margin_top = 4
	s.content_margin_bottom = 4
	return s


# ---------------------------------------------------------------- windows

func _open_window(id: String, title: String, size: Vector2, build_content: Callable, maximized: bool = false) -> PanelContainer:
	if _windows.has(id):
		var existing: PanelContainer = _windows[id]
		existing.show()
		existing.move_to_front()
		return existing

	var window := PanelContainer.new()
	window.name = id
	var style := _flat(COLOR_WINDOW, 6)
	style.border_color = Color(0, 0, 0, 0.35)
	style.set_border_width_all(1)
	style.content_margin_left = 0
	style.content_margin_right = 0
	style.content_margin_top = 0
	style.content_margin_bottom = 0
	window.add_theme_stylebox_override("panel", style)
	var view := _root.get_viewport_rect().size
	view.x -= reserved_right
	if maximized:
		# Fill the desktop above the taskbar.
		size = Vector2(view.x - 16.0, view.y - 48.0 - 16.0)
		window.position = Vector2(8, 8)
	else:
		var offset := _windows.size() * 28.0
		# Clear of the desktop icons when there is room; a wide window covers
		# them rather than going under a mission panel on the right.
		var x := minf(maxf(140.0, (view.x - size.x) * 0.5 + offset), view.x - size.x - 8.0)
		window.position = Vector2(maxf(8.0, x), maxf(20.0, (view.y - size.y) * 0.4 + offset))
	window.custom_minimum_size = size
	Sound.play("window_open")
	_window_layer.add_child(window)
	_windows[id] = window
	window.gui_input.connect(func(e): if e is InputEventMouseButton and e.pressed: window.move_to_front())

	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 0)
	window.add_child(column)

	var title_bar := PanelContainer.new()
	var title_style := _flat(COLOR_TITLE)
	title_style.corner_radius_top_left = 6
	title_style.corner_radius_top_right = 6
	title_bar.add_theme_stylebox_override("panel", title_style)
	title_bar.mouse_filter = Control.MOUSE_FILTER_STOP
	title_bar.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.pressed:
			window.move_to_front()
		elif e is InputEventMouseMotion and (e.button_mask & MOUSE_BUTTON_MASK_LEFT):
			window.position += e.relative)
	column.add_child(title_bar)
	var title_row := HBoxContainer.new()
	title_bar.add_child(title_row)
	var title_label := _label(title, 16, Color.WHITE)
	title_label.name = "WindowTitle"
	title_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	title_row.add_child(title_label)
	var close := Button.new()
	close.text = " ✕ "
	close.flat = true
	close.add_theme_color_override("font_color", Color.WHITE)
	close.set_meta("sound", "") # _close_window plays it
	close.pressed.connect(func(): _close_window(id))
	title_row.add_child(close)

	var body := MarginContainer.new()
	body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	for side in ["left", "right", "top", "bottom"]:
		body.add_theme_constant_override("margin_" + side, 8 if maximized else 14)
	column.add_child(body)
	build_content.call(body)
	return window


func _close_window(id: String, quiet: bool = false) -> void:
	if _windows.has(id) and not quiet:
		Sound.play("window_close")
	if _windows.has(id):
		_windows[id].queue_free()
		_windows.erase(id)
	if id == "netplan_edu":
		_netplan = null
	if id == "windows_security":
		_winsec = null
	if id == "mail":
		_mail_list = null
		_mail_pane = null
	if id == "teamviewer":
		_teamviewer = null
	if id == "device_manager":
		_close_popup_menu()
		_dm_selected = null
	if id == "cmd":
		_cmd_output = null
		_cmd_input = null


func _close_all_windows() -> void:
	for id in _windows.keys():
		_close_window(id, true)


func _info_rows(parent: Control, rows: Array) -> void:
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 24)
	grid.add_theme_constant_override("v_separation", 8)
	parent.add_child(grid)
	for row in rows:
		grid.add_child(_label(row[0], 16, Color(0.35, 0.4, 0.48)))
		grid.add_child(_label(row[1], 16, COLOR_TEXT))


func _open_this_pc() -> void:
	_open_window("this_pc", "This PC", Vector2(460, 260), func(body):
		_info_rows(body, [
			["ชื่อเครื่อง", station.hostname],
			["ระบบปฏิบัติการ", OS_NAME + " 1.0"],
			["ซีพียู", "Intel Core i5-12400 2.5 GHz"],
			["หน่วยความจำ (RAM)", "8 GB"],
			["ไดรฟ์ C:", "ว่าง 182 GB จาก 237 GB"],
		]))


func _open_network() -> void:
	_open_window("network", "Network Settings — Ethernet", Vector2(480, 320), func(body):
		var ok := station.network_connected
		var status := "เชื่อมต่อแล้ว (1.0 Gbps)" if ok else "ไม่ได้เสียบสาย LAN"
		if not station.nic_detected:
			status = "ไม่พบการ์ดเครือข่าย (Network adapter)"
		_info_rows(body, [
			["สถานะ", status],
			["IPv4 Address", station.ip_address if ok else "-"],
			["Subnet Mask", station.subnet_mask if ok else "-"],
			["Default Gateway", station.gateway if ok else "-"],
			["DNS Server", station.dns_server if ok else "-"],
			["MAC Address", station.mac_address if station.nic_detected else "-"],
		])
		if command_guard.is_valid():
			# Mission 3: an edit button that the mission refuses (and scores).
			var grid: Control = body.get_child(0)
			body.remove_child(grid)
			var column := VBoxContainer.new()
			column.add_theme_constant_override("separation", 10)
			body.add_child(column)
			column.add_child(grid)
			var edit := Button.new()
			edit.name = "EditIpButton"
			edit.text = "แก้ไขการตั้งค่า IP..."
			column.add_child(edit)
			var notice := _label("", 14, Color(0.7, 0.15, 0.1))
			notice.name = "EditIpNotice"
			notice.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			column.add_child(notice)
			edit.pressed.connect(func(): notice.text = String(command_guard.call("network_edit", PackedStringArray()))))


# ---------------------------------------------------------------- Device Manager

## The device list of every computer, grouped as in Windows' Device Manager:
## [category, icon, [[device, manufacturer, location, (copies)], ...]].
## "Network adapters" is added from the station (its card, or nothing when
## Windows cannot see the card: Mission 4). Generic names, no real models.
const DEVICE_TREE := [
	["Audio inputs and outputs", "dm_audio", [
		["Microphone (High Definition Audio Device)", "Microsoft", "High Definition Audio Device"],
		["Speakers (High Definition Audio Device)", "Microsoft", "High Definition Audio Device"]]],
	["Computer", "dm_computer", [["ACPI x64-based PC", "(Standard computers)", "Unknown"]]],
	["Disk drives", "dm_disk", [["NVMe SSD 256GB", "(Standard disk drives)", "Bus Number 0, Target Id 0, LUN 0"]]],
	["Display adapters", "dm_display", [["Intel(R) UHD Graphics 730", "Intel Corporation", "PCI bus 0, device 2, function 0"]]],
	["Firmware", "dm_firmware", [["System Firmware", "(Standard system devices)", "Unknown"]]],
	["Human Interface Devices", "dm_hid", [["USB Input Device", "(Standard system devices)", "Port_#0003.Hub_#0001"]]],
	["Keyboards", "dm_keyboard", [["HID Keyboard Device", "(Standard keyboards)", "on USB Input Device"]]],
	["Mice and other pointing devices", "dm_mouse", [["HID-compliant mouse", "Microsoft", "on USB Input Device"]]],
	["Monitors", "dm_monitor", [["Generic PnP Monitor", "(Standard monitor types)", "on Intel(R) UHD Graphics 730"]]],
	["Print queues", "dm_printer", [["Microsoft Print to PDF", "Microsoft", "Unknown"]]],
	# One row per logical processor, as Windows lists them (6 cores, 12 threads).
	["Processors", "dm_cpu", [["12th Gen Intel(R) Core(TM) i5-12400", "Intel", "Unknown", 12]]],
	["Security devices", "dm_security", [["Trusted Platform Module 2.0", "(Standard)", "Unknown"]]],
	["Software devices", "dm_software", [["Microsoft Radio Device Enumeration Bus", "Microsoft", "Unknown"]]],
	["Sound, video and game controllers", "dm_sound", [["High Definition Audio Device", "Microsoft", "Internal High Definition Audio Bus"]]],
	["Storage controllers", "dm_storage", [["Standard NVM Express Controller", "Standard NVM Express Controller", "PCI bus 1, device 0, function 0"]]],
	["System devices", "dm_system", [
		["High precision event timer", "(Standard system devices)", "Unknown"],
		["PCI Express Root Port", "(Standard system devices)", "PCI bus 0, device 28, function 0"],
		["System timer", "(Standard system devices)", "Unknown"]]],
	["Universal Serial Bus controllers", "dm_usb", [
		["USB Root Hub (USB 3.0)", "(Standard USB HUBs)", "Unknown"],
		["USB xHCI Compliant Host Controller", "Generic USB xHCI Host Controller", "PCI bus 0, device 20, function 0"]]],
]
const DEVICE_OK := "This device is working properly."
const DM_HOVER := Color("e5f3ff")
const DM_SELECTED := Color("cce8ff")
const DM_SELECTED_BORDER := Color("99d1ff")
const DM_LINE := Color("dadada")
const DM_GREY := Color(0.36, 0.38, 0.42)

var _dm_list: VBoxContainer
var _dm_selected: Button
var _popup_layer: Control


## The categories shown on `station`, in Windows' alphabetical order.
func device_tree() -> Array:
	var tree := DEVICE_TREE.duplicate(true)
	if station.nic_detected:
		var maker := station.nic_description.get_slice(" ", 0)
		tree.append(["Network adapters", "dm_network", [[station.nic_description, maker, "PCI bus 2, device 0, function 0"]]])
	tree.sort_custom(func(a: Array, b: Array): return String(a[0]) < String(b[0]))
	return tree


## Opens Device Manager (devmgmt.msc in the Command Prompt, or the Start
## menu), laid out as Windows does: menu bar, toolbar, the device tree under
## the computer's name, a status bar. Click a category to unfold it; double-
## click a device (or select it and press Properties) to see its Properties.
func open_device_manager() -> void:
	var window := _open_window("device_manager", "Device Manager", Vector2(560, 500), func(body: MarginContainer):
		for side in ["left", "right", "top", "bottom"]:
			body.add_theme_constant_override("margin_" + side, 0)
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation", 0)
		body.add_child(column)

		var menus := HBoxContainer.new()
		menus.add_theme_constant_override("separation", 0)
		column.add_child(_dm_strip(menus, Color.WHITE, 2))
		var file := _dm_menu_button("File")
		file.pressed.connect(func(): _popup_menu(file, [["Exit", func(): _close_window("device_manager")]]))
		menus.add_child(file)
		var action := _dm_menu_button("Action")
		action.pressed.connect(func(): _popup_menu(action, _dm_action_items()))
		menus.add_child(action)
		var view := _dm_menu_button("View")
		view.pressed.connect(func(): _popup_menu(view, [["✓  Devices by type", Callable()], ["     Devices by connection", null], ["     Resources by type", null], ["-"], ["     Show hidden devices", null]]))
		menus.add_child(view)
		var help := _dm_menu_button("Help")
		help.pressed.connect(func(): _popup_menu(help, [["Help Topics", null], ["About Microsoft Management Console...", null]]))
		menus.add_child(help)

		var tools := HBoxContainer.new()
		tools.add_theme_constant_override("separation", 1)
		column.add_child(_dm_strip(tools, Color.WHITE, 3))
		tools.add_child(_dm_tool("dm_back", "Back", Callable()))
		tools.add_child(_dm_tool("dm_forward", "Forward", Callable()))
		tools.add_child(_dm_tool_gap())
		tools.add_child(_dm_tool("dm_console", "Show/Hide Console Tree", Callable()))
		tools.add_child(_dm_tool("dm_props", "Properties", _dm_open_selected))
		tools.add_child(_dm_tool("dm_help", "Help", Callable()))
		tools.add_child(_dm_tool_gap())
		tools.add_child(_dm_tool("dm_scan", "Scan for hardware changes", _dm_scan))
		tools.add_child(_dm_tool_gap())
		tools.add_child(_dm_tool("dm_update", "Update Driver Software...", Callable()))
		tools.add_child(_dm_tool("dm_disable", "Disable device", Callable()))
		tools.add_child(_dm_tool("dm_uninstall", "Uninstall device", Callable()))

		var scroll := ScrollContainer.new()
		scroll.name = "DeviceScroll"
		scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		var pane := _flat(Color.WHITE)
		pane.border_color = DM_LINE
		pane.border_width_top = 1
		pane.border_width_bottom = 1
		pane.content_margin_left = 2
		pane.content_margin_right = 2
		pane.content_margin_top = 3
		pane.content_margin_bottom = 3
		scroll.add_theme_stylebox_override("panel", pane)
		column.add_child(scroll)
		_dm_list = VBoxContainer.new()
		_dm_list.name = "DeviceTree"
		_dm_list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_dm_list.add_theme_constant_override("separation", 0)
		scroll.add_child(_dm_list)

		var status := PanelContainer.new()
		status.custom_minimum_size.y = 22
		var status_style := _flat(Color("f0f0f0"))
		status_style.corner_radius_bottom_left = 6
		status_style.corner_radius_bottom_right = 6
		status.add_theme_stylebox_override("panel", status_style)
		column.add_child(status)
		_dm_fill()
	)
	app_opened.emit("device_manager", window)


## (Re)builds the tree: the computer unfolded, every category folded.
func _dm_fill() -> void:
	for child in _dm_list.get_children():
		_dm_list.remove_child(child)
		child.queue_free()
	_dm_selected = null
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 0)
	var root_chevron := _icon_view("dm_chev_down", 11)
	var root := _dm_row(station.hostname, "dm_root", 0, root_chevron)
	root.name = "DeviceRoot"
	root.pressed.connect(func():
		_dm_select(root)
		all.visible = not all.visible
		root_chevron.texture = DesktopArt.icon("dm_chev_down" if all.visible else "dm_chev_right"))
	_dm_list.add_child(root)
	_dm_list.add_child(all)
	for category: Array in device_tree():
		var children := VBoxContainer.new()
		children.add_theme_constant_override("separation", 0)
		children.visible = false
		var chevron := _icon_view("dm_chev_right", 11)
		var row := _dm_row(String(category[0]), String(category[1]), 1, chevron)
		row.name = "Category_" + String(category[0]).replace(" ", "_").replace(",", "")
		row.pressed.connect(func():
			_dm_select(row)
			children.visible = not children.visible
			chevron.texture = DesktopArt.icon("dm_chev_down" if children.visible else "dm_chev_right"))
		all.add_child(row)
		all.add_child(children)
		for device: Array in category[2]:
			var info := {"name": device[0], "type": category[0], "icon": category[1], "maker": device[1], "location": device[2]}
			for _i in (int(device[3]) if device.size() > 3 else 1):
				var item := _dm_row(String(device[0]), String(category[1]), 2, null)
				item.set_meta("device", info)
				item.pressed.connect(_dm_select.bind(item))
				item.gui_input.connect(func(e: InputEvent):
					if e is InputEventMouseButton and e.pressed and e.double_click and e.button_index == MOUSE_BUTTON_LEFT:
						open_device_properties(info)
					elif e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_RIGHT:
						_dm_select(item)
						_popup_menu(item, _dm_action_items(), item.get_local_mouse_position()))
				children.add_child(item)


## One line of the tree: indented by `level`, a chevron (categories), an icon
## and the text. Devices leave the chevron's room empty, as in Windows.
func _dm_row(text: String, icon_id: String, level: int, chevron: TextureRect) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 24)
	b.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	b.add_theme_stylebox_override("hover", _dm_row_style(false))
	b.add_theme_stylebox_override("pressed", _dm_row_style(true))
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	row.offset_left = 4 + level * 20
	row.add_theme_constant_override("separation", 5)
	b.add_child(row)
	var lead: Control = chevron if chevron else Control.new()
	lead.custom_minimum_size = Vector2(11, 0)
	lead.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(lead)
	row.add_child(_icon_view(icon_id, 18))
	var label := _label(text, 14, COLOR_TEXT)
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.size_flags_vertical = Control.SIZE_FILL
	row.add_child(label)
	return b


func _dm_row_style(selected: bool) -> StyleBoxFlat:
	var s := _flat(DM_SELECTED if selected else DM_HOVER)
	s.border_color = DM_SELECTED_BORDER if selected else DM_HOVER
	s.set_border_width_all(1)
	return s


func _dm_select(b: Button) -> void:
	if is_instance_valid(_dm_selected):
		_dm_selected.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
		_dm_selected.add_theme_stylebox_override("hover", _dm_row_style(false))
	_dm_selected = b
	b.add_theme_stylebox_override("normal", _dm_row_style(true))
	b.add_theme_stylebox_override("hover", _dm_row_style(true))


func _dm_open_selected() -> void:
	if is_instance_valid(_dm_selected) and _dm_selected.has_meta("device"):
		open_device_properties(_dm_selected.get_meta("device"))


## Scan for hardware changes: looks again and finds the same devices (a dead
## card stays missing).
func _dm_scan() -> void:
	_dm_fill()


## The Action menu (and a device's right-click menu). Only what the lesson
## needs works; the rest is greyed as on a computer the student may not change.
func _dm_action_items() -> Array:
	var device := is_instance_valid(_dm_selected) and _dm_selected.has_meta("device")
	return [["Update driver", null], ["Disable device", null], ["Uninstall device", null], ["-"],
		["Scan for hardware changes", _dm_scan], ["-"],
		["Properties", _dm_open_selected if device else null]]


func _dm_strip(content: Control, color: Color, pad: int) -> PanelContainer:
	var strip := PanelContainer.new()
	var s := _flat(color)
	s.content_margin_left = 4
	s.content_margin_right = 4
	s.content_margin_top = pad
	s.content_margin_bottom = pad
	strip.add_theme_stylebox_override("panel", s)
	strip.add_child(content)
	return strip


func _dm_menu_button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 14)
	b.add_theme_color_override("font_color", COLOR_TEXT)
	b.add_theme_color_override("font_hover_color", COLOR_TEXT)
	b.add_theme_color_override("font_pressed_color", COLOR_TEXT)
	var empty := _flat(Color(0, 0, 0, 0))
	empty.content_margin_left = 9
	empty.content_margin_right = 9
	empty.content_margin_top = 2
	empty.content_margin_bottom = 2
	b.add_theme_stylebox_override("normal", empty)
	var hover := empty.duplicate() as StyleBoxFlat
	hover.bg_color = DM_HOVER
	b.add_theme_stylebox_override("hover", hover)
	b.add_theme_stylebox_override("pressed", hover)
	b.add_theme_stylebox_override("disabled", empty)
	return b


## A light dialog button as in Windows; `primary` (OK) gets the blue edge.
func _dm_dialog_button(text: String, primary: bool = false) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 13)
	for state in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(state, COLOR_TEXT)
	b.add_theme_color_override("font_disabled_color", Color(0.62, 0.64, 0.67))
	var looks := {"normal": Color("fdfdfd"), "hover": Color("e0eef9"), "pressed": Color("cce4f7"), "disabled": Color("f5f5f5")}
	for state: String in looks:
		var s := _flat(looks[state], 4)
		s.border_color = Color("0067c0") if primary and state != "disabled" else Color("c4c4c4")
		s.set_border_width_all(1)
		s.content_margin_left = 10
		s.content_margin_right = 10
		b.add_theme_stylebox_override(state, s)
	return b


## A toolbar button; an empty `action` draws it greyed, as Windows does for
## what cannot be used right now.
func _dm_tool(icon_id: String, tip: String, action: Callable) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.tooltip_text = tip
	b.icon = DesktopArt.icon(icon_id)
	b.expand_icon = true
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.add_theme_constant_override("icon_max_width", 18)
	b.custom_minimum_size = Vector2(28, 26)
	b.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
	b.add_theme_stylebox_override("disabled", StyleBoxEmpty.new())
	b.add_theme_stylebox_override("hover", _dm_row_style(false))
	b.add_theme_stylebox_override("pressed", _dm_row_style(true))
	if action.is_valid():
		b.pressed.connect(action)
	else:
		b.disabled = true
		b.modulate.a = 0.35
	return b


func _dm_tool_gap() -> Control:
	var gap := ColorRect.new()
	gap.color = DM_LINE
	gap.custom_minimum_size = Vector2(1, 20)
	gap.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var box := MarginContainer.new()
	box.add_theme_constant_override("margin_left", 4)
	box.add_theme_constant_override("margin_right", 4)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(gap)
	return box


## A drop-down menu under `anchor` (or at `at` inside it, or just above it
## when `at` is "above"): items are [text, Callable] (a null or empty Callable
## is greyed) or ["-"] for a line. Any click outside closes it. Used by Device
## Manager and the Start menu's power button.
func _popup_menu(anchor: Control, items: Array, at = null) -> void:
	_close_popup_menu()
	var layer := Control.new()
	layer.name = "PopupMenu"
	layer.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.mouse_filter = Control.MOUSE_FILTER_STOP
	layer.gui_input.connect(func(e: InputEvent):
		if e is InputEventMouseButton and e.pressed:
			_close_popup_menu())
	# On top of the windows and the Start menu.
	_desktop.add_child(layer)
	_popup_layer = layer
	var menu := PanelContainer.new()
	var s := _flat(Color("f9f9f9"), 4)
	s.border_color = Color("cccccc")
	s.set_border_width_all(1)
	s.shadow_color = Color(0, 0, 0, 0.18)
	s.shadow_size = 6
	s.content_margin_top = 4
	s.content_margin_bottom = 4
	s.content_margin_left = 4
	s.content_margin_right = 4
	menu.add_theme_stylebox_override("panel", s)
	layer.add_child(menu)
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 0)
	menu.add_child(list)
	for item: Array in items:
		if item[0] == "-":
			var line := ColorRect.new()
			line.color = Color("d6d6d6")
			line.custom_minimum_size = Vector2(0, 1)
			var gap := MarginContainer.new()
			gap.add_theme_constant_override("margin_top", 3)
			gap.add_theme_constant_override("margin_bottom", 3)
			gap.add_child(line)
			list.add_child(gap)
			continue
		var b := _dm_menu_button(String(item[0]))
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(210, 26)
		var action = item[1]
		if action is Callable and action.is_valid():
			b.pressed.connect(func():
				_close_popup_menu()
				action.call())
		elif action is Callable:
			b.pressed.connect(_close_popup_menu) # the ticked view: already on
		else:
			b.disabled = true
			b.add_theme_color_override("font_disabled_color", Color(0.6, 0.62, 0.65))
		list.add_child(b)
	menu.reset_size()
	var below := Vector2(0, anchor.size.y)
	if at is Vector2:
		below = at
	elif at == "above":
		below = Vector2(anchor.size.x - menu.get_combined_minimum_size().x, -menu.get_combined_minimum_size().y - 6)
	menu.position = anchor.global_position + below - layer.global_position
	# Keep it on the screen, above the taskbar.
	var room := layer.size - menu.get_combined_minimum_size() - Vector2(4, 52)
	menu.position = Vector2(minf(menu.position.x, room.x), minf(menu.position.y, room.y))


func _close_popup_menu() -> void:
	if is_instance_valid(_popup_layer):
		_popup_layer.queue_free()
	_popup_layer = null


## The Properties dialog of one device: the General tab (type, manufacturer,
## location, "Device status") as in Windows, plus Driver, Details and Events.
func open_device_properties(info: Dictionary) -> void:
	_close_window("device_properties", true)
	var title := "%s Properties" % info.name
	var window := _open_window("device_properties", title, Vector2(480, 500), func(body: MarginContainer):
		body.add_theme_constant_override("margin_top", 10)
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation", 0)
		body.add_child(column)
		var tabs := HBoxContainer.new()
		tabs.add_theme_constant_override("separation", 0)
		column.add_child(tabs)
		var sheet := PanelContainer.new()
		sheet.size_flags_vertical = Control.SIZE_EXPAND_FILL
		var sheet_style := _flat(Color.WHITE)
		sheet_style.border_color = DM_LINE
		sheet_style.set_border_width_all(1)
		sheet_style.content_margin_left = 12
		sheet_style.content_margin_right = 12
		sheet_style.content_margin_top = 12
		sheet_style.content_margin_bottom = 12
		sheet.add_theme_stylebox_override("panel", sheet_style)
		column.add_child(sheet)
		var pages := {
			"General": _dm_general_page(info),
			"Driver": _dm_driver_page(info),
			"Details": _dm_details_page(info),
			"Events": _dm_events_page(info),
		}
		var buttons := {}
		for tab: String in pages:
			sheet.add_child(pages[tab])
			var b := Button.new()
			b.name = "Tab_" + tab
			b.text = tab
			b.focus_mode = Control.FOCUS_NONE
			b.add_theme_font_size_override("font_size", 14)
			b.add_theme_color_override("font_color", COLOR_TEXT)
			b.add_theme_color_override("font_hover_color", COLOR_TEXT)
			b.add_theme_color_override("font_pressed_color", COLOR_TEXT)
			buttons[tab] = b
			tabs.add_child(b)
			b.pressed.connect(func():
				for other: String in pages:
					pages[other].visible = other == tab
					buttons[other].add_theme_stylebox_override("normal", _dm_tab_style(other == tab))
					buttons[other].add_theme_stylebox_override("hover", _dm_tab_style(other == tab, true))
					buttons[other].add_theme_stylebox_override("pressed", _dm_tab_style(true)))
		buttons["General"].pressed.emit()

		var row := HBoxContainer.new()
		row.alignment = BoxContainer.ALIGNMENT_END
		row.add_theme_constant_override("separation", 8)
		var gap := MarginContainer.new()
		gap.add_theme_constant_override("margin_top", 10)
		gap.add_child(row)
		column.add_child(gap)
		for text in ["OK", "Cancel"]:
			var b := _dm_dialog_button(text, text == "OK")
			b.custom_minimum_size = Vector2(84, 30)
			b.pressed.connect(_close_window.bind("device_properties"))
			row.add_child(b)
	)
	# A long device name must not stretch the dialog: cut the title instead.
	for label in window.find_children("*", "Label", true, false):
		if label.text == title:
			label.clip_text = true
			label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			label.custom_minimum_size.x = 1
			break
	# Near the top: the Driver tab is the tallest page.
	window.position.y = minf(window.position.y, 24.0)
	app_opened.emit("device_properties", window)


func _dm_tab_style(active: bool, hover: bool = false) -> StyleBoxFlat:
	var s := _flat(Color.WHITE if active else (DM_HOVER if hover else Color("f0f0f0")))
	s.border_color = DM_LINE
	s.border_width_left = 1
	s.border_width_right = 1
	s.border_width_top = 1
	s.content_margin_left = 12
	s.content_margin_right = 12
	s.content_margin_top = 5 if active else 3
	s.content_margin_bottom = 5 if active else 3
	return s


## The device's icon and name at the top of every tab, then a line.
func _dm_page_head(info: Dictionary) -> VBoxContainer:
	var page := VBoxContainer.new()
	page.add_theme_constant_override("separation", 8)
	page.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 14)
	page.add_child(head)
	head.add_child(_icon_view(String(info.icon), 32))
	var name_label := _label(String(info.name), 15, COLOR_TEXT)
	name_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	name_label.size_flags_vertical = Control.SIZE_FILL
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	head.add_child(name_label)
	var line := ColorRect.new()
	line.color = DM_LINE
	line.custom_minimum_size = Vector2(0, 1)
	page.add_child(line)
	return page


func _dm_grid(page: Control, rows: Array) -> void:
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 6)
	page.add_child(grid)
	for pair: Array in rows:
		grid.add_child(_label(String(pair[0]), 14, DM_GREY))
		var value := _label(String(pair[1]), 14, COLOR_TEXT)
		value.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		value.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		grid.add_child(value)


## A white box with a thin border, as Windows' read-only text fields.
func _dm_box(text: String, height: int) -> PanelContainer:
	var box := PanelContainer.new()
	box.custom_minimum_size.y = height
	var s := _flat(Color.WHITE)
	s.border_color = Color("bdbdbd")
	s.set_border_width_all(1)
	s.content_margin_left = 8
	s.content_margin_top = 6
	box.add_theme_stylebox_override("panel", s)
	var label := _label(text, 14, COLOR_TEXT)
	label.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(label)
	return box


func _dm_general_page(info: Dictionary) -> Control:
	var page := _dm_page_head(info)
	page.name = "GeneralPage"
	_dm_grid(page, [["Device type:", info.type], ["Manufacturer:", info.maker], ["Location:", info.location]])
	var status := VBoxContainer.new()
	status.add_theme_constant_override("separation", 6)
	status.add_child(_label("Device status", 14, COLOR_TEXT))
	var box := _dm_box(DEVICE_OK, 120)
	box.name = "DeviceStatus"
	status.add_child(box)
	page.add_child(status)
	return page


## Who made the driver: the vendor's own for the graphics and network cards,
## Windows' built-in one for the rest.
func _dm_driver(info: Dictionary) -> Array:
	if info.maker == "Intel Corporation":
		return ["Intel Corporation", "6/13/2023", "31.0.101.4502", "Microsoft Windows Hardware Compatibility Publisher"]
	if info.type == "Network adapters":
		return [info.maker, "8/15/2023", "10.68.815.2023", "Microsoft Windows Hardware Compatibility Publisher"]
	return ["Microsoft", "6/21/2006", "10.0.22621.1", "Microsoft Windows"]


func _dm_driver_page(info: Dictionary) -> Control:
	var page := _dm_page_head(info)
	page.name = "DriverPage"
	var driver := _dm_driver(info)
	_dm_grid(page, [["Driver Provider:", driver[0]], ["Driver Date:", driver[1]], ["Driver Version:", driver[2]], ["Digital Signer:", driver[3]]])
	var note := _label("", 13, DM_GREY)
	note.text = "The best drivers for your device are already installed."
	note.visible = false
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var actions := GridContainer.new()
	actions.columns = 2
	actions.add_theme_constant_override("h_separation", 12)
	actions.add_theme_constant_override("v_separation", 5)
	page.add_child(actions)
	for entry in [["Driver Details", "View details about the installed driver files."],
			["Update Driver", "Update the driver for this device."],
			["Roll Back Driver", "If the device fails after updating the driver, roll back to the previously installed driver."],
			["Disable Device", "Disable the device."],
			["Uninstall Device", "Uninstall the device from the system (Advanced)."]]:
		var b := _dm_dialog_button(entry[0])
		b.custom_minimum_size = Vector2(130, 26)
		b.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		if entry[0] == "Update Driver":
			b.pressed.connect(func(): note.visible = true)
		else:
			b.disabled = true
		actions.add_child(b)
		var text := _label(entry[1], 12, COLOR_TEXT)
		text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		actions.add_child(text)
	page.add_child(note)
	return page


func _dm_details_page(info: Dictionary) -> Control:
	var page := _dm_page_head(info)
	page.name = "DetailsPage"
	page.add_child(_label("Property", 14, COLOR_TEXT))
	page.add_child(_dm_box("Device description   ▾", 30))
	page.add_child(_label("Value", 14, COLOR_TEXT))
	page.add_child(_dm_box(String(info.name), 150))
	return page


func _dm_events_page(info: Dictionary) -> Control:
	var page := _dm_page_head(info)
	page.name = "EventsPage"
	page.add_child(_label("Device events", 14, COLOR_TEXT))
	page.add_child(_dm_box("Device configured\nDevice started", 90))
	page.add_child(_label("Information", 14, COLOR_TEXT))
	page.add_child(_dm_box("Device %s was started." % info.name, 80))
	return page


func _build_security_toast() -> void:
	_security_toast = PanelContainer.new()
	_security_toast.name = "SecurityToast"
	_security_toast.anchor_left = 1.0
	_security_toast.anchor_right = 1.0
	_security_toast.anchor_top = 1.0
	_security_toast.anchor_bottom = 1.0
	_security_toast.offset_left = -376.0
	_security_toast.offset_right = -12.0
	_security_toast.offset_top = -48.0 - 12.0 - 150.0
	_security_toast.offset_bottom = -48.0 - 12.0
	# A Windows 11 notification (Mission 5 program is in English like the real one).
	var style := _flat(Color(0.93, 0.93, 0.93, 0.98), 8)
	style.border_color = Color(0.78, 0.78, 0.78)
	style.set_border_width_all(1)
	style.shadow_color = Color(0, 0, 0, 0.22)
	style.shadow_size = 12
	style.content_margin_left = 16
	style.content_margin_right = 10
	style.content_margin_top = 10
	style.content_margin_bottom = 14
	_security_toast.add_theme_stylebox_override("panel", style)
	_security_toast.visible = false
	_desktop.add_child(_security_toast)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 4)
	_security_toast.add_child(column)
	var head := HBoxContainer.new()
	head.add_theme_constant_override("separation", 8)
	column.add_child(head)
	var logo := Control.new()
	logo.custom_minimum_size = Vector2(16, 16)
	logo.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	logo.draw.connect(func():
		var c := logo.size * 0.5
		logo.draw_colored_polygon(PackedVector2Array([c + Vector2(0, -8), c + Vector2(6.5, -5), c + Vector2(6, 2), c + Vector2(0, 8), c + Vector2(-6, 2), c + Vector2(-6.5, -5)]), Color(0.0, 0.37, 0.72)))
	head.add_child(logo)
	var title := _label("Windows Security", 13, Color(0.2, 0.2, 0.2))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var dismiss := Button.new()
	dismiss.text = " x "
	dismiss.flat = true
	dismiss.add_theme_color_override("font_color", Color(0.3, 0.3, 0.3))
	dismiss.pressed.connect(func(): _security_toast.visible = false)
	head.add_child(dismiss)
	column.add_child(_label("Actions recommended", 16, Color(0.08, 0.08, 0.08)))
	var body := _label("Windows Security found items on this device that need your attention.", 14, Color(0.3, 0.3, 0.3))
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	column.add_child(body)
	var open := Button.new()
	open.name = "OpenSecurityButton"
	open.text = "Open Windows Security"
	open.add_theme_color_override("font_color", Color(0.1, 0.1, 0.1))
	open.add_theme_stylebox_override("normal", _flat(Color(0.98, 0.98, 0.98), 4))
	open.add_theme_stylebox_override("hover", _flat(Color(1, 1, 1), 4))
	open.pressed.connect(func():
		_security_toast.visible = false
		open_windows_security())
	column.add_child(open)


## Switch the computer off (Start -> ปิดเครื่อง, or Esc on the desktop).
## An open program may refuse, e.g. TeamViewer during a Remote Session (Mission 6).
func request_shutdown() -> void:
	if _teamviewer != null and is_instance_valid(_teamviewer) and _teamviewer.call("block_shutdown"):
		if not _teamviewer.visible:
			_teamviewer.visible = true # Bring it back from minimised so the message is seen.
		_teamviewer.move_to_front()
		return
	shutdown_requested.emit()


## Opens TeamViewer (Mission 6) full screen above the taskbar. Returns the program
## node (a TeamViewerSim). Loaded by path so the desktop still works without the mission files.
func open_teamviewer() -> Control:
	if station == null or not station.has_app("teamviewer"):
		return null
	if _teamviewer != null and is_instance_valid(_teamviewer):
		_teamviewer.visible = true # It may be minimised.
		_teamviewer.move_to_front()
		return _teamviewer
	var scene := load(TEAMVIEWER_SCENE) as PackedScene
	if scene == null:
		push_error("DesktopOS: cannot load " + TEAMVIEWER_SCENE)
		return null
	var app := scene.instantiate() as Control
	app.name = "TeamViewer"
	app.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	app.offset_bottom = -48.0 # Keep the taskbar visible.
	_window_layer.add_child(app)
	# Below the mission tab (top right): its close button and End Session
	# must stay clickable (Mission 6 needs both).
	app.offset_top = 76.0
	_windows["teamviewer"] = app
	_teamviewer = app
	app.connect("close_requested", func(): _close_window("teamviewer"))
	app.connect("minimize_requested", func(): app.visible = false)
	app_opened.emit("teamviewer", app)
	return app


## A simple web browser (Mission 4: test the Internet after the repair).
## Installed only where a mission asks for it ("browser" in installed_apps).
func open_browser() -> Control:
	if station == null or not station.has_app("browser"):
		return null
	var existed := _windows.has("browser")
	var available := _root.get_viewport_rect().size - Vector2(reserved_right, 48)
	var browser_size := Vector2(minf(1040, available.x - 32), minf(600, available.y - 32))
	var window := _open_window("browser", "Web Browser — วิทยาลัยเทคนิคตัวอย่าง", browser_size, func(body):
		for side in ["left", "right", "top", "bottom"]:
			body.add_theme_constant_override("margin_" + side, 0)
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation", 0)
		body.add_child(column)
		var toolbar := PanelContainer.new()
		toolbar.add_theme_stylebox_override("panel", _flat(Color("e8eff9"), 0))
		column.add_child(toolbar)
		var bar := HBoxContainer.new()
		bar.add_theme_constant_override("separation", 8)
		toolbar.add_child(bar)
		var home := COLLEGE_BROWSER.button("⌂", false)
		home.tooltip_text = "หน้าแรกวิทยาลัย"
		bar.add_child(home)
		var reload := COLLEGE_BROWSER.button("↻", false)
		reload.tooltip_text = "โหลดหน้าเว็บอีกครั้ง"
		bar.add_child(reload)
		var address := LineEdit.new()
		address.name = "Address"
		address.text = HOME_URL
		address.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		address.custom_minimum_size.y = 36
		address.add_theme_color_override("font_color", COLOR_TEXT)
		address.add_theme_color_override("caret_color", COLOR_TITLE)
		address.add_theme_stylebox_override("normal", _flat(Color.WHITE, 18))
		address.add_theme_stylebox_override("focus", _flat(Color("f6f9ff"), 18))
		bar.add_child(address)
		var go := COLLEGE_BROWSER.button("ไป", true)
		bar.add_child(go)
		var scroll := ScrollContainer.new()
		scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
		scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		column.add_child(scroll)
		var page := VBoxContainer.new()
		page.name = "Page"
		page.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		page.size_flags_vertical = Control.SIZE_EXPAND_FILL
		page.add_theme_constant_override("separation", 0)
		scroll.add_child(page)
		# Links and searches inside a page open here, shown in the address bar.
		page.set_meta("go", func(url: String):
			address.text = url
			_load_page(page, url))
		home.pressed.connect(func():
			address.text = HOME_URL
			_load_page(page, HOME_URL))
		reload.pressed.connect(func(): _load_page(page, address.text))
		address.text_submitted.connect(func(url: String): _load_page(page, url))
		go.pressed.connect(func(): _load_page(page, address.text)))
	if not existed:
		window.position = Vector2(maxf(8, (available.x - browser_size.x) * 0.5), 16)
		_load_page(window.find_child("Page", true, false), HOME_URL)
	window.move_to_front()
	return window


## Shows the page, or the "no Internet" page when this computer has no link.
## The address is found as DNS would (WEB_HOSTS, also by its IPv4 address);
## a single word is searched on Google, as a browser's address bar does; an
## unknown name or address gets the browser's "can't be reached" page.
func _load_page(page: Control, url: String) -> void:
	if page == null:
		return
	for child in page.get_children():
		page.remove_child(child)
		child.queue_free()
	var ok := station.network_connected and not station.link_fault
	var scroll := page.get_parent() as ScrollContainer
	if scroll:
		scroll.scroll_vertical = 0
	var clean := url.strip_edges()
	var go: Callable = page.get_meta("go", Callable())
	var title := "วิทยาลัยเทคนิคตัวอย่าง"
	if ok:
		var parts := split_url(clean)
		var host: String = parts[0]
		if host != "" and not host.contains(".") and not host.is_valid_ip_address() and go.is_valid():
			go.call("www.google.com/search?q=" + clean.replace(" ", "+"))
			return
		var site: String = WEB_PAGES.site_of(host_for_ip(host) if host.is_valid_ip_address() else host)
		if host == "" or site == "college":
			COLLEGE_BROWSER.build(page, clean)
		elif site != "":
			title = WEB_PAGES.build(page, site, parts[1], go)
		else:
			WEB_PAGES.unreachable(page, host, func(): _load_page(page, clean))
			title = host
			ok = false
	else:
		page.add_child(_label("ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้", 24, COLOR_TEXT))
		page.add_child(_label("ตรวจสอบสายเครือข่าย, โมเด็ม และเราเตอร์", 16, Color(0.35, 0.4, 0.48)))
		page.add_child(_label("ERR_INTERNET_DISCONNECTED", 13, Color(0.45, 0.48, 0.55)))
	var window: Control = _windows.get("browser")
	if window:
		var title_label := window.find_child("WindowTitle", true, false) as Label
		if title_label:
			title_label.text = "Web Browser — " + title
	page_opened.emit(clean, ok)


## "https://www.google.com/search?q=x" -> ["www.google.com", "search?q=x"].
static func split_url(url: String) -> Array:
	var rest := url.strip_edges()
	for scheme in ["https://", "http://"]:
		if rest.to_lower().begins_with(scheme):
			rest = rest.substr(scheme.length())
	var cut := rest.length()
	for mark in ["/", "?"]:
		var at := rest.find(mark)
		if at >= 0:
			cut = mini(cut, at)
	var host := rest.substr(0, cut).to_lower().trim_suffix(".")
	return [host, rest.substr(cut).trim_prefix("/")]


## The website at an IPv4 address (as typed in the address bar), "" if none.
static func host_for_ip(ip: String) -> String:
	for name: String in WEB_HOSTS:
		if WEB_HOSTS[name][0] == ip:
			return name
	return ""


## Delivers an e-mail to `target` (Mission 6). `mail`: from, to, subject, body.
## A Windows 11 style notification pops up when that computer's desktop is
## on screen; otherwise when it is next switched on.
func deliver_mail(target: ComputerStation, mail: Dictionary) -> void:
	var entry := mail.duplicate()
	entry["read"] = false
	var t := Time.get_time_dict_from_system()
	entry["time"] = "%02d:%02d" % [t.hour, t.minute]
	target.mail.append(entry)
	if visible and _desktop.visible and station == target:
		Sound.play("popup_open")
		_show_mail_toast(entry)
		_refresh_mail()


## The Mail app: the inbox on the left, the newest message open on the right.
## The message text can be selected and copied (Ctrl+C).
func open_mail() -> Control:
	if station == null or not station.has_app("mail"):
		return null
	_mail_toast.visible = false
	var window := _open_window("mail", "Mail — %s" % station.hostname, Vector2(780, 440), func(body: MarginContainer):
		var split := HBoxContainer.new()
		split.add_theme_constant_override("separation", 14)
		body.add_child(split)
		var list_panel := PanelContainer.new()
		list_panel.custom_minimum_size = Vector2(260, 0)
		list_panel.add_theme_stylebox_override("panel", _flat(Color(0.93, 0.95, 0.98), 4))
		split.add_child(list_panel)
		_mail_list = VBoxContainer.new()
		_mail_list.name = "MailList"
		_mail_list.add_theme_constant_override("separation", 2)
		list_panel.add_child(_mail_list)
		_mail_pane = VBoxContainer.new()
		_mail_pane.name = "MailPane"
		_mail_pane.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_mail_pane.add_theme_constant_override("separation", 6)
		split.add_child(_mail_pane))
	if _mail_selected < 0 or _mail_selected >= station.mail.size() or _has_unread():
		_mail_selected = station.mail.size() - 1
	_refresh_mail()
	if _mail_selected >= 0:
		_select_mail(_mail_selected)
	app_opened.emit("mail", window)
	return window


func _has_unread() -> bool:
	for m in station.mail:
		if not m["read"]:
			return true
	return false


func _select_mail(index: int) -> void:
	if station == null or index < 0 or index >= station.mail.size():
		return
	_mail_selected = index
	station.mail[index]["read"] = true
	_refresh_mail()
	mail_opened.emit(index)


func _refresh_mail() -> void:
	if _mail_list == null or not is_instance_valid(_mail_list):
		return
	for child in _mail_list.get_children():
		_mail_list.remove_child(child)
		child.queue_free()
	for child in _mail_pane.get_children():
		_mail_pane.remove_child(child)
		child.queue_free()
	if station.mail.is_empty():
		_mail_list.add_child(_label("  Inbox is empty", 14, Color(0.4, 0.44, 0.5)))
		return
	for i in range(station.mail.size() - 1, -1, -1):
		var m: Dictionary = station.mail[i]
		var b := Button.new()
		b.name = "Mail%d" % i
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.text = "%s  %s\n%s" % ["●" if not m["read"] else " ", m["from"], m["subject"]]
		b.custom_minimum_size = Vector2(0, 56)
		b.add_theme_font_size_override("font_size", 13)
		b.add_theme_color_override("font_color", COLOR_TEXT)
		b.add_theme_stylebox_override("normal", _flat(Color("cfe4ff") if i == _mail_selected else Color.TRANSPARENT, 4))
		b.add_theme_stylebox_override("hover", _flat(Color("e3efff"), 4))
		b.pressed.connect(_select_mail.bind(i))
		_mail_list.add_child(b)
	if _mail_selected < 0:
		return
	var sel: Dictionary = station.mail[_mail_selected]
	_mail_pane.add_child(_label(sel["subject"], 20, COLOR_TEXT))
	_mail_pane.add_child(_label("From: %s     %s" % [sel["from"], sel["time"]], 13, Color(0.35, 0.4, 0.48)))
	_mail_pane.add_child(_label("To: %s" % sel["to"], 13, Color(0.35, 0.4, 0.48)))
	_mail_pane.add_child(HSeparator.new())
	var text := RichTextLabel.new()
	text.name = "MailBody"
	text.text = sel["body"]
	text.fit_content = true
	text.selection_enabled = true
	text.context_menu_enabled = true
	text.size_flags_vertical = Control.SIZE_EXPAND_FILL
	text.add_theme_font_size_override("normal_font_size", 17)
	text.add_theme_color_override("default_color", COLOR_TEXT)
	text.add_theme_color_override("selection_color", Color("9cc8ff"))
	_mail_pane.add_child(text)


func _announce_unread_mail() -> void:
	if station == null or not station.has_app("mail"):
		return
	for i in range(station.mail.size() - 1, -1, -1):
		if not station.mail[i]["read"]:
			_show_mail_toast(station.mail[i])
			return


func _build_mail_toast() -> void:
	_mail_toast = PanelContainer.new()
	_mail_toast.name = "MailToast"
	_mail_toast.anchor_left = 1.0
	_mail_toast.anchor_right = 1.0
	_mail_toast.anchor_top = 1.0
	_mail_toast.anchor_bottom = 1.0
	_mail_toast.offset_left = -376.0
	_mail_toast.offset_right = -12.0
	_mail_toast.offset_top = -48.0 - 12.0 - 120.0
	_mail_toast.offset_bottom = -48.0 - 12.0
	var style := _flat(Color(0.93, 0.93, 0.93, 0.98), 8)
	style.border_color = Color(0.78, 0.78, 0.78)
	style.set_border_width_all(1)
	style.shadow_color = Color(0, 0, 0, 0.22)
	style.shadow_size = 12
	style.content_margin_left = 16
	style.content_margin_right = 10
	style.content_margin_top = 10
	style.content_margin_bottom = 12
	_mail_toast.add_theme_stylebox_override("panel", style)
	_mail_toast.visible = false
	_desktop.add_child(_mail_toast)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 4)
	_mail_toast.add_child(column)
	var head := HBoxContainer.new()
	column.add_child(head)
	var icon := _icon_view("mail", 18)
	head.add_child(icon)
	var title := _label("Mail", 13, Color(0.2, 0.2, 0.2))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var dismiss := Button.new()
	dismiss.text = " x "
	dismiss.flat = true
	dismiss.add_theme_color_override("font_color", Color(0.3, 0.3, 0.3))
	dismiss.pressed.connect(func(): _mail_toast.visible = false)
	head.add_child(dismiss)
	_mail_toast_label = _label("", 14, Color(0.1, 0.1, 0.1))
	_mail_toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	column.add_child(_mail_toast_label)
	var open := Button.new()
	open.name = "OpenMailButton"
	open.text = "Open"
	open.add_theme_color_override("font_color", Color(0.1, 0.1, 0.1))
	open.add_theme_stylebox_override("normal", _flat(Color(0.98, 0.98, 0.98), 4))
	open.add_theme_stylebox_override("hover", _flat(Color(1, 1, 1), 4))
	open.pressed.connect(func(): open_mail())
	column.add_child(open)


func _show_mail_toast(mail: Dictionary) -> void:
	_mail_toast_label.text = "%s\n%s" % [mail["from"], mail["subject"]]
	_mail_toast.visible = true
	_mail_toast.move_to_front()
	_mail_toast_until = Time.get_ticks_msec() + 10000


## Opens Windows Security (Mission 5) full screen above the taskbar. Returns the
## program node (a WindowsSecurity). Loaded by path so the desktop still works
## without the mission files.
func open_windows_security() -> Control:
	if station == null or not station.has_app("windows_security"):
		return null
	if _winsec != null and is_instance_valid(_winsec):
		_winsec.visible = true # It may be minimised.
		_winsec.move_to_front()
		return _winsec
	var scene := load(WINDOWS_SECURITY_SCENE) as PackedScene
	if scene == null:
		push_error("DesktopOS: cannot load " + WINDOWS_SECURITY_SCENE)
		return null
	var app := scene.instantiate() as Control
	app.name = "WindowsSecurity"
	app.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	app.offset_bottom = -48.0 # Keep the taskbar visible.
	_window_layer.add_child(app)
	_windows["windows_security"] = app
	_winsec = app
	_security_toast.visible = false
	var target := station
	app.connect("close_requested", func(): _close_window("windows_security"))
	app.connect("minimize_requested", func(): app.visible = false)
	app.connect("computer_exit_requested", func(): shutdown_requested.emit())
	app.connect("protected_reached", func(): target.set_screen_alert(false))
	app_opened.emit("windows_security", app)
	return app


## Opens NetPlan EDU (Mission 1) full screen above the taskbar. Returns the program
## node (a NetPlanEdu). Loaded by path so the desktop still works without the mission files.
func open_netplan_edu() -> Control:
	if station == null or not station.has_app("netplan_edu"):
		return null
	if _netplan != null and is_instance_valid(_netplan):
		_netplan.visible = true # It may be minimised.
		_netplan.move_to_front()
		return _netplan
	var scene := load(NETPLAN_EDU_SCENE) as PackedScene
	if scene == null:
		push_error("DesktopOS: cannot load " + NETPLAN_EDU_SCENE)
		return null
	var app := scene.instantiate() as Control
	app.name = "NetPlanEdu"
	app.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	app.offset_bottom = -48.0 # Keep the taskbar visible.
	_window_layer.add_child(app)
	_windows["netplan_edu"] = app
	_netplan = app
	app.connect("close_requested", func(): _close_window("netplan_edu"))
	app.connect("minimize_requested", func(): app.visible = false)
	app.connect("computer_exit_requested", func(): shutdown_requested.emit())
	app_opened.emit("netplan_edu", app)
	return app


## The cracked game is still on this (Mission 5) computer: not quarantined yet.
func _crack_on_disk() -> bool:
	var progress := WindowsSecurity.shared_state
	return station != null and station.has_app("windows_security") and progress != null and not progress.threat_quarantined


## Opening the game: Microsoft Defender SmartScreen stops it (no "Run anyway"
## on the school's managed PC). Nothing here counts in the mission.
func _open_game_crack() -> void:
	if not _crack_on_disk():
		return
	var data := load(WindowsSecurity.DATA_PATH) as Mission05Data
	var window := _open_window("smartscreen", "Microsoft Defender SmartScreen", Vector2(560, 300), func(body):
		var panel := PanelContainer.new()
		panel.name = "SmartScreenPanel"
		var blue := _flat(Color("0063b1"))
		blue.content_margin_left = 28
		blue.content_margin_right = 28
		blue.content_margin_top = 22
		blue.content_margin_bottom = 20
		panel.add_theme_stylebox_override("panel", blue)
		panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
		body.add_child(panel)
		var col := VBoxContainer.new()
		col.add_theme_constant_override("separation", 12)
		panel.add_child(col)
		col.add_child(_label("Windows protected your PC", 26, Color.WHITE))
		var text := _label("Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.", 15, Color.WHITE)
		text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		text.custom_minimum_size = Vector2(500, 0)
		col.add_child(text)
		col.add_child(_label("App:          %s\nPublisher:  Unknown publisher" % data.threat_file, 15, Color.WHITE))
		var row := HBoxContainer.new()
		row.alignment = BoxContainer.ALIGNMENT_END
		row.size_flags_vertical = Control.SIZE_EXPAND_FILL
		col.add_child(row)
		var dont := Button.new()
		dont.name = "DontRunButton"
		dont.text = "Don't run"
		dont.custom_minimum_size = Vector2(120, 34)
		dont.size_flags_vertical = Control.SIZE_SHRINK_END
		dont.pressed.connect(func(): _close_window("smartscreen"))
		row.add_child(dont))
	window.move_to_front()


func _open_recycle_bin() -> void:
	_open_window("bin", "Recycle Bin", Vector2(360, 140), func(body):
		body.add_child(_label("ถังขยะว่างเปล่า", 16, COLOR_TEXT)))


# ---------------------------------------------------------------- command prompt

## Columns the console keeps on one line: the longest ipconfig /all row
## (a full IPv6 address with "(Preferred)") is 85.
const CMD_COLUMNS := 86


## The console font size that fits CMD_COLUMNS in `width` px (15 when it
## fits, never under 12), so ipconfig keeps its columns.
static func cmd_font_size(width: float) -> int:
	for font_size in range(15, 11, -1):
		if CMD_FONT.get_string_size("0", HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x * CMD_COLUMNS <= width:
			return font_size
	return 12


func _open_cmd() -> void:
	var existed := _windows.has("cmd")
	# As wide as the desktop allows (left of a mission panel), so ipconfig keeps
	# its columns.
	var room := _root.get_viewport_rect().size.x - reserved_right - 16.0
	var width := clampf(room, 640.0, 860.0)
	var window := _open_window("cmd", "Command Prompt", Vector2(width, 380), func(body):
		var column := VBoxContainer.new()
		body.add_child(column)
		var console_style := _flat(Color(0.05, 0.05, 0.07), 2)
		_cmd_output = RichTextLabel.new()
		_cmd_output.size_flags_vertical = Control.SIZE_EXPAND_FILL
		_cmd_output.custom_minimum_size = Vector2(width - 40.0, 270)
		_cmd_output.scroll_following = true
		_cmd_output.selection_enabled = true
		_cmd_output.add_theme_stylebox_override("normal", console_style)
		_cmd_output.add_theme_color_override("default_color", Color(0.85, 0.9, 0.85))
		_cmd_output.add_theme_font_size_override("normal_font_size", cmd_font_size(width - 64.0))
		# Bundled console font: a SystemFont found nothing in the browser build.
		_cmd_output.add_theme_font_override("normal_font", CMD_FONT)
		column.add_child(_cmd_output)
		_cmd_input = LineEdit.new()
		_cmd_input.add_theme_font_override("font", CMD_FONT)
		_cmd_input.add_theme_font_size_override("font_size", 15)
		_cmd_input.add_theme_color_override("font_color", Color(0.85, 0.9, 0.85))
		_cmd_input.add_theme_color_override("caret_color", Color(0.85, 0.9, 0.85))
		_cmd_input.add_theme_color_override("font_placeholder_color", Color(0.55, 0.6, 0.55))
		var input_style := _flat(Color(0.05, 0.05, 0.07), 2)
		input_style.content_margin_left = 8
		input_style.content_margin_top = 6
		input_style.content_margin_bottom = 6
		for state in ["normal", "focus"]:
			_cmd_input.add_theme_stylebox_override(state, input_style)
		_cmd_input.placeholder_text = "พิมพ์คำสั่ง เช่น ipconfig, ping <IP address>, help"
		_cmd_input.text_submitted.connect(_on_cmd_submitted)
		column.add_child(_cmd_input))
	if not existed:
		_cmd_print("%s [Version 1.0]\nพิมพ์ help เพื่อดูคำสั่งทั้งหมด\n" % OS_NAME)
	window.move_to_front()
	_cmd_input.grab_focus()


func _cmd_print(text: String) -> void:
	if _cmd_output:
		_cmd_output.add_text(text + "\n")


func _on_cmd_submitted(line: String) -> void:
	_cmd_input.clear()
	_cmd_print("C:\\Users\\%s> %s" % [station.hostname, line])
	run_command(line)


## Runs one Command Prompt line. Public so tests and missions can drive it.
func run_command(line: String) -> void:
	var parts := line.strip_edges().split(" ", false)
	if parts.is_empty():
		return
	var command := parts[0].to_lower()
	var args := parts.slice(1)
	if command_guard.is_valid():
		var refusal := String(command_guard.call(command, args))
		if refusal != "":
			_cmd_print(refusal + "\n")
			return
	command_run.emit(line.strip_edges())
	match command:
		"help":
			_cmd_print("คำสั่งที่ใช้ได้:\n  ipconfig [/all]   ดูการตั้งค่า IP\n  ping <IP|ชื่อเครื่อง>  ทดสอบการเชื่อมต่อ\n  tracert <ชื่อเว็บ|IP>  ดูเส้นทางไปยังปลายทาง\n  nslookup <ชื่อเว็บ>   ถามหมายเลข IP จาก DNS\n  devmgmt.msc       เปิด Device Manager ดูอุปกรณ์ในเครื่อง\n  hostname          ดูชื่อเครื่อง\n  cls               ล้างหน้าจอ\n  exit              ปิดหน้าต่าง\n")
		"devmgmt.msc", "devmgmt":
			open_device_manager()
		"ipconfig":
			_cmd_ipconfig(args.size() > 0 and args[0].to_lower() == "/all")
		"hostname":
			_cmd_print(station.hostname + "\n")
		"cls":
			_cmd_output.clear()
		"exit":
			_close_window("cmd")
		"ping":
			if args.is_empty():
				_cmd_print("วิธีใช้: ping <IP address หรือ ชื่อเครื่อง>\n")
			else:
				_cmd_ping(args[0])
		"tracert":
			# Options such as -d come before the target, as on Windows.
			var trace_target := ""
			for arg: String in args:
				if not arg.begins_with("-") and not arg.begins_with("/"):
					trace_target = arg
			if trace_target == "":
				_cmd_print("วิธีใช้: tracert <ชื่อเว็บไซต์ หรือ IP address>\n")
			else:
				_cmd_tracert(trace_target)
		"nslookup":
			if args.is_empty():
				_cmd_print("วิธีใช้: nslookup <ชื่อเว็บไซต์>\n")
			else:
				_cmd_nslookup(args[0])
		_:
			_cmd_print("'%s' is not recognized as an internal or external command.\n" % parts[0])


## ipconfig in the real Windows layout (labels dotted to one column, a second
## value on its own line under the first). Fixed and generated numbers:
## ComputerStation.IPV6_PREFIX.
func _cmd_ipconfig(all: bool) -> void:
	var lines := PackedStringArray(["", "%s IP Configuration" % OS_NAME, ""])
	if all:
		lines.append_array([
			_ipconfig_row("Host Name", station.hostname),
			_ipconfig_row("Primary Dns Suffix ", ""),
			_ipconfig_row("Node Type", "Hybrid"),
			_ipconfig_row("IP Routing Enabled", "No"),
			_ipconfig_row("WINS Proxy Enabled", "No"),
		])
	if not station.nic_detected:
		# No network card that Windows can see: ipconfig lists no adapter at
		# all, only its heading (Mission 4). An unplugged cable would still
		# list "Ethernet adapter Ethernet:" with "Media disconnected".
		_cmd_print("\n".join(lines) + "\n")
		return
	lines.append_array(["", "Ethernet adapter Ethernet:", ""])
	var v6 := station.ipv6_info()
	var zone := "%" + str(v6["index"])
	var preferred := "(Preferred)" if all else ""
	if not station.network_connected:
		lines.append(_ipconfig_row("Media State", "Media disconnected"))
		lines.append(_ipconfig_row("Connection-specific DNS Suffix ", ""))
		if all:
			lines.append_array([
				_ipconfig_row("Description", station.nic_description),
				_ipconfig_row("Physical Address", station.mac_address),
				_ipconfig_row("DHCP Enabled", "No"),
				_ipconfig_row("Autoconfiguration Enabled", "Yes"),
			])
	else:
		lines.append(_ipconfig_row("Connection-specific DNS Suffix ", ""))
		if all:
			lines.append_array([
				_ipconfig_row("Description", station.nic_description),
				_ipconfig_row("Physical Address", station.mac_address),
				_ipconfig_row("DHCP Enabled", "No"),
				_ipconfig_row("Autoconfiguration Enabled", "Yes"),
			])
		lines.append_array([
			_ipconfig_row("IPv6 Address", String(v6["global"]) + preferred),
			_ipconfig_row("Temporary IPv6 Address", String(v6["temporary"]) + preferred),
			_ipconfig_row("Link-local IPv6 Address", String(v6["link_local"]) + zone + preferred),
			_ipconfig_row("IPv4 Address", station.ip_address + preferred),
			_ipconfig_row("Subnet Mask", station.subnet_mask),
			_ipconfig_row("Default Gateway", ComputerStation.IPV6_GATEWAY + zone),
			IPCONFIG_INDENT + station.gateway,
		])
		if all:
			lines.append_array([
				_ipconfig_row("DHCPv6 IAID", str(v6["iaid"])),
				_ipconfig_row("DHCPv6 Client DUID", String(v6["duid"])),
				_ipconfig_row("DNS Servers", station.dns_server),
				_ipconfig_row("NetBIOS over Tcpip", "Enabled"),
			])
	_cmd_print("\n".join(lines) + "\n")


## Where values start in ipconfig (Windows: 3 spaces, 33 of label and dots, " : ").
const IPCONFIG_INDENT := "                                       "


## "   IPv4 Address. . . . . . . . . . . : value", dotted like Windows: the
## label, then ". " pairs on the even columns up to the colon. A label ending
## in a space ("Connection-specific DNS Suffix ") keeps it, as Windows does.
static func _ipconfig_row(label: String, value: String) -> String:
	var text := label
	while text.length() < 33:
		text += " " if text.length() % 2 == 1 else "."
	return ("   %s : %s" % [text.substr(0, 33), value]).strip_edges(false, true)


func _cmd_ping(target: String) -> void:
	var session := _session
	var address := target
	var reachable := false
	var shown := "" # "name [address]" in the Pinging line, for a website
	var host: ComputerStation = manager.find_host(target) if manager else null
	if target == "127.0.0.1" or target.to_lower() == "localhost":
		address = "127.0.0.1"
		reachable = true
	elif host != null:
		address = host.ip_address
		reachable = station.network_connected and host.network_connected and not host.link_fault
	elif target == station.gateway or target == "8.8.8.8" or target == station.dns_server:
		reachable = station.network_connected
	elif WEB_HOSTS.has(target.to_lower()):
		# A website's name needs DNS first, as on Windows.
		if not _link_ok():
			_cmd_print("Ping request could not find host %s. Please check the name and try again.\n" % target)
			return
		var lower := target.to_lower()
		address = WEB_HOSTS[lower][0]
		shown = "%s [%s]" % [web_name(lower), address]
		reachable = true
	elif not target.is_valid_ip_address():
		_cmd_print("Ping request could not find host %s. Please check the name and try again.\n" % target)
		return

	if not station.network_connected and address != "127.0.0.1":
		_cmd_print("\nPinging %s with 32 bytes of data:\nPING: transmit failed. General failure.\n" % address)
		return

	if station.link_fault and address != "127.0.0.1":
		reachable = false
	_cmd_print("\nPinging %s with 32 bytes of data:" % (shown if shown != "" else address))
	var received := 0
	var times: Array[int] = []
	for i in 4:
		await get_tree().create_timer(0.45).timeout
		if session != _session or _cmd_output == null:
			return
		if reachable:
			received += 1
			var ms := 1 if address.begins_with("192.168.") or address == "127.0.0.1" else randi_range(18, 32)
			times.append(ms)
			_cmd_print("Reply from %s: bytes=32 time=%dms TTL=%d" % [address, ms, 128 if address.begins_with("192.168.") or address == "127.0.0.1" else 117])
		else:
			_cmd_print("Request timed out.")
	# Same statistics block as Windows' ping.
	var stats := "\nPing statistics for %s:\n    Packets: Sent = 4, Received = %d, Lost = %d (%d%% loss)," % [address, received, 4 - received, (4 - received) * 25]
	if not times.is_empty():
		var total := 0
		for t in times:
			total += t
		stats += "\nApproximate round trip times in milli-seconds:\n    Minimum = %dms, Maximum = %dms, Average = %dms" % [times.min(), times.max(), roundi(float(total) / times.size())]
	_cmd_print(stats + "\n")
	ping_done.emit(target, address, received)


# ---------------------------------------------------------------- tracert / nslookup
## The Internet as these two commands see it (fixed numbers, like the IPv4
## settings): websites DNS knows, the DNS server's own name and the path past
## the school's Router: the ISP's carrier-grade NAT (100.64.0.0/10), its core
## (10.x) and transit hops from the documentation ranges (RFC 5737), so none
## of them is a real network.
## name -> [IPv4, IPv6 ("" = none), canonical name when the name is an alias
## ("" = itself)], so a player trying other well-known sites gets an answer
## laid out as Windows prints it. www.college.ac.th is the browser's home page
## (made up, so its address is from the documentation range 192.0.2.0/24).
const WEB_HOSTS := {
	"www.google.com": ["142.250.199.14", "2404:6800:4001:80d::2004", ""],
	"google.com": ["142.250.199.14", "2404:6800:4001:80d::200e", ""],
	"www.youtube.com": ["142.250.199.46", "2404:6800:4001:808::200e", "youtube-ui.l.google.com"],
	"youtube.com": ["142.250.199.46", "2404:6800:4001:808::200e", ""],
	"www.facebook.com": ["157.240.7.35", "2a03:2880:f10c:83:face:b00c:0:25de", "star-mini.c10r.facebook.com"],
	"facebook.com": ["157.240.7.35", "2a03:2880:f10c:83:face:b00c:0:25de", ""],
	"www.wikipedia.org": ["103.102.166.224", "2001:df2:e500:ed1a::1", "dyna.wikimedia.org"],
	"wikipedia.org": ["103.102.166.224", "2001:df2:e500:ed1a::1", ""],
	"www.college.ac.th": ["192.0.2.80", "", ""],
	"college.ac.th": ["192.0.2.80", "", ""],
}
const DNS_NAMES := {"8.8.8.8": "dns.google"}
const ISP_HOPS := ["100.64.0.1", "10.120.8.1", "203.0.113.17", "203.0.113.42", "198.51.100.9"]
## Seconds between tracert lines (Windows waits for three probes per hop).
const TRACE_HOP_TIME := 0.35


## The name DNS answers with: the canonical name of an alias, else `lower`.
static func web_name(lower: String) -> String:
	var canonical := String(WEB_HOSTS[lower][2])
	return canonical if canonical != "" else lower


## True when this computer can reach past its own cable (DNS, the Internet).
func _link_ok() -> bool:
	return station.network_connected and not station.link_fault


## The hops from this computer to `address`: one for the local network
## (192.168.1.x), else the school's Router, the ISP and the destination.
func trace_hops(address: String) -> PackedStringArray:
	if address == station.ip_address or address == "127.0.0.1":
		return PackedStringArray([address])
	var prefix := station.ip_address.substr(0, station.ip_address.rfind(".") + 1)
	if address.begins_with(prefix):
		return PackedStringArray([address])
	var hops := PackedStringArray([station.gateway])
	hops.append_array(ISP_HOPS)
	hops.append(address)
	return hops


## "  2     3 ms     2 ms     3 ms  100.64.0.1", columns as on Windows.
static func trace_row(hop: int, times: Array, address: String) -> String:
	var row := "%3d" % hop
	for t: int in times:
		row += "%6s ms" % ("<1" if t < 1 else str(t)) if t >= 0 else "     *   "
	return row + ("  Request timed out." if times[0] < 0 else "  " + address)


func _cmd_tracert(target: String) -> void:
	var session := _session
	var lower := target.to_lower()
	var host: ComputerStation = manager.find_host(target) if manager else null
	var address := ""
	var name := ""
	if target.is_valid_ip_address():
		address = target
	elif host != null:
		address = host.ip_address
		name = host.hostname
	elif WEB_HOSTS.has(lower):
		address = WEB_HOSTS[lower][0]
		name = web_name(lower)
	# A name needs DNS (or the local network) to become an address.
	if address == "" or (name != "" and not _link_ok()):
		_cmd_print("Unable to resolve target system name %s.\n" % target)
		trace_done.emit(target, "", false, "")
		return
	_cmd_print("\nTracing route to %s\nover a maximum of 30 hops:\n" % ("%s [%s]" % [name, address] if name != "" else address))
	if not station.network_connected:
		_cmd_print("  1  Transmit error: code 1231.\n\nTrace complete.\n")
		trace_done.emit(target, address, false, "")
		return
	var hops := trace_hops(address)
	var reachable := not station.link_fault and (host == null or (host.network_connected and not host.link_fault))
	if not reachable:
		# Nothing answers: every hop times out up to the limit, quickly here.
		for hop in 30:
			await get_tree().create_timer(0.06).timeout
			if session != _session or _cmd_output == null:
				return
			_cmd_print(trace_row(hop + 1, [-1, -1, -1], ""))
		_cmd_print("\nTrace complete.\n")
		trace_done.emit(target, address, false, "")
		return
	for i in hops.size():
		await get_tree().create_timer(TRACE_HOP_TIME).timeout
		if session != _session or _cmd_output == null:
			return
		var base := 0 if i == 0 else 2 + i * 2
		var times := []
		for probe in 3:
			times.append(0 if i == 0 else base + randi_range(-1, 1))
		_cmd_print(trace_row(i + 1, times, hops[i]))
	_cmd_print("\nTrace complete.\n")
	trace_done.emit(target, address, true, hops[0])


func _cmd_nslookup(target: String) -> void:
	var session := _session
	var lower := target.to_lower()
	var server := station.dns_server
	await get_tree().create_timer(0.4).timeout
	if session != _session or _cmd_output == null:
		return
	if not _link_ok():
		_cmd_print("DNS request timed out.\n    timeout was 2 seconds.\nServer:  UnKnown\nAddress:  %s\n\nDNS request timed out.\n    timeout was 2 seconds.\n*** Request to UnKnown timed-out\n" % server)
		lookup_done.emit(target, "")
		return
	var server_name: String = DNS_NAMES.get(server, "UnKnown")
	var out := "Server:  %s\nAddress:  %s\n\n" % [server_name, server]
	var answer := ""
	if WEB_HOSTS.has(lower):
		var site: Array = WEB_HOSTS[lower]
		answer = site[0]
		out += "Non-authoritative answer:\nName:    %s\n" % web_name(lower)
		if site[1] != "":
			out += "Addresses:  %s\n          %s\n" % [site[1], answer]
		else:
			out += "Address:  %s\n" % answer
		if site[2] != "":
			out += "Aliases:  %s\n" % lower
	elif DNS_NAMES.has(target):
		out += "Name:    %s\nAddress:  %s\n" % [DNS_NAMES[target], target]
	else:
		out += "*** %s can't find %s: Non-existent domain\n" % [server_name, target]
	_cmd_print(out)
	lookup_done.emit(target, answer)
