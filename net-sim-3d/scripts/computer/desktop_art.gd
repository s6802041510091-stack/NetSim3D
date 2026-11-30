class_name DesktopArt
extends RefCounted

const WALLPAPER := preload("res://assets/ui/desktop/wallpaper-blue.png")
const SYSTEM_ICONS := preload("res://assets/ui/desktop/system-icons.png")
const NETPLAN := preload("res://assets/ui/desktop/netplan-edu.png")
static var _cache := {}

static func icon(id: String) -> Texture2D:
	if _cache.has(id):
		return _cache[id]
	var texture: Texture2D
	if id == "netplan_edu":
		texture = _atlas(NETPLAN, Rect2(249, 281, 765, 714))
	elif id in ["this_pc", "network", "cmd", "bin"]:
		var index: int = ["this_pc", "network", "cmd", "bin"].find(id)
		var regions := [Rect2(130, 155, 384, 357), Rect2(723, 154, 416, 336), Rect2(122, 780, 388, 312), Rect2(778, 750, 324, 367)]
		texture = _atlas(SYSTEM_ICONS, regions[index])
	else:
		var svg := _svg(id)
		var image := Image.new()
		image.load_svg_from_string(svg)
		texture = ImageTexture.create_from_image(image)
	_cache[id] = texture
	return texture

static func _atlas(texture: Texture2D, region: Rect2) -> AtlasTexture:
	# Pre-measured opaque bounds: no source edits or GPU pixel readback at runtime.
	var atlas := AtlasTexture.new()
	atlas.atlas = texture
	atlas.region = region
	atlas.filter_clip = true
	return atlas

static func _svg(id: String) -> String:
	var paths := ""
	match id:
		"start": paths = '<path fill="#078be4" d="M5 5h24v24H5zm30 0h24v24H35zM5 35h24v24H5zm30 0h24v24H35z"/>'
		"folder": paths = '<path fill="#e5a116" d="M4 12h23l6 7h27v36H4z"/><path fill="#ffcf45" d="M4 22h56v33H4z"/><path fill="#f1b623" d="M4 38h56v17H4z"/><path fill="#2799d9" d="M19 40h25v15H19z"/>'
		"search": paths = '<circle cx="27" cy="26" r="16" fill="none" stroke="#20364c" stroke-width="4"/><path d="m39 39 15 15" stroke="#20364c" stroke-width="5" stroke-linecap="round"/>'
		"ethernet": paths = '<g fill="none" stroke="#20364c" stroke-width="4" stroke-linejoin="round"><rect x="9" y="8" width="46" height="32" rx="3"/><path d="M32 40v9m-12 5h24M3 50h9m-4-4v8"/></g>'
		"volume": paths = '<path d="M7 25h11l15-12v38L18 39H7z" fill="#20364c"/><path d="M41 22q13 10 0 20m8-29q23 19 0 38" fill="none" stroke="#20364c" stroke-width="4" stroke-linecap="round"/>'
		"windows_security": paths = '<path d="M32 4 56 14v18c0 14-16 24-24 29C24 56 8 46 8 32V14z" fill="#168be4"/><path d="M32 10v45c12-8 18-15 18-23V18z" fill="#0a59a9"/><path d="m21 32 8 8 16-18" stroke="white" stroke-width="5" fill="none" stroke-linecap="round"/>'
		"teamviewer": paths = '<rect x="4" y="4" width="56" height="56" rx="12" fill="#087cdb"/><circle cx="32" cy="32" r="22" fill="white"/><path d="m12 32 12-10v7h16v-7l12 10-12 10v-7H24v7z" fill="#087cdb"/>'
		"mail": paths = '<rect x="6" y="14" width="52" height="38" rx="5" fill="#0f6cbd"/><path d="m8 18 24 18 24-18" fill="none" stroke="white" stroke-width="4" stroke-linejoin="round"/>'
		"browser": paths = '<circle cx="32" cy="32" r="26" fill="#1a8ae6"/><g fill="none" stroke="white" stroke-width="3"><circle cx="32" cy="32" r="22"/><ellipse cx="32" cy="32" rx="10" ry="22"/><path d="M10 32h44M14 21h36M14 43h36"/></g>'
		# Mission 5's cracked game (made up, no real game's art) and the
		# shortcut arrow drawn over a desktop shortcut.
		"game_crack": paths = '<rect x="4" y="4" width="56" height="56" rx="12" fill="#5b2a86"/><path d="M15 26c0-5 4-8 8-8h18c4 0 8 3 8 8l3 13c1 5-5 8-8 4l-5-6H25l-5 6c-3 4-9 1-8-4z" fill="white"/><path d="M23 25v9m-4.5-4.5h9" stroke="#5b2a86" stroke-width="3.2" stroke-linecap="round"/><circle cx="40" cy="27" r="2.6" fill="#e0457b"/><circle cx="45" cy="32" r="2.6" fill="#e0457b"/>'
		"shortcut": paths = '<rect x="3" y="3" width="58" height="58" rx="6" fill="white" stroke="#6b7480" stroke-width="4"/><path d="M16 48c0-15 10-24 26-24v-9l13 14-13 14v-9c-12 0-20 4-26 14z" fill="#1a73e8"/>'
		# Device Manager: tree chevrons, one icon per device category, the
		# toolbar. Drawn in the spirit of Windows' icons, not copied from them.
		"dm_chev_right": paths = '<path d="M24 12l20 20-20 20" fill="none" stroke="#4a4a4a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
		"dm_chev_down": paths = '<path d="M12 24l20 20 20-20" fill="none" stroke="#4a4a4a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
		"dm_root": paths = '<rect x="4" y="8" width="56" height="38" rx="3" fill="#2f3b48"/><rect x="8" y="12" width="48" height="30" fill="#3c9be8"/><path d="M8 34 24 22l10 8 8-6 14 10v8H8z" fill="#7cc4f5"/><path d="M26 46h12v7H26z" fill="#5f6b7a"/><rect x="16" y="53" width="32" height="5" rx="2" fill="#5f6b7a"/>'
		"dm_audio": paths = '<path d="M6 24h12l16-12v40L18 40H6z" fill="#5f6b7a"/><path d="M42 22q8 10 0 20M49 15q15 17 0 34" fill="none" stroke="#2b8be6" stroke-width="5" stroke-linecap="round"/>'
		"dm_computer": paths = '<rect x="16" y="4" width="32" height="56" rx="3" fill="#6b7685"/><rect x="21" y="10" width="22" height="5" fill="#cfd6de"/><rect x="21" y="19" width="22" height="5" fill="#cfd6de"/><circle cx="32" cy="48" r="4" fill="#4fd06a"/>'
		"dm_disk": paths = '<rect x="4" y="16" width="56" height="32" rx="4" fill="#9aa5b1"/><rect x="4" y="34" width="56" height="14" rx="4" fill="#5f6b7a"/><circle cx="50" cy="41" r="3" fill="#4fd06a"/><path d="M10 41h26" stroke="#3a4654" stroke-width="3"/>'
		"dm_display": paths = '<rect x="4" y="6" width="50" height="34" rx="3" fill="#2f3b48"/><rect x="8" y="10" width="42" height="26" fill="#3c9be8"/><path d="M22 40h14v6H22z" fill="#2f3b48"/><rect x="30" y="32" width="30" height="26" rx="2" fill="#2e9d4f"/><rect x="36" y="38" width="12" height="12" fill="#1d2329"/><path d="M34 58v4m6-4v4m6-4v4m6-4v4" stroke="#d4a72c" stroke-width="3"/>'
		"dm_monitor": paths = '<rect x="4" y="8" width="56" height="38" rx="3" fill="#2f3b48"/><rect x="8" y="12" width="48" height="30" fill="#3c9be8"/><path d="M26 46h12v7H26z" fill="#5f6b7a"/><rect x="16" y="53" width="32" height="5" rx="2" fill="#5f6b7a"/>'
		"dm_firmware": paths = '<rect x="10" y="12" width="44" height="40" rx="3" fill="#2f3b48"/><path d="M18 24h28M18 32h20M18 40h24" stroke="#4fd06a" stroke-width="4"/><path d="M18 6v6m10-6v6m10-6v6m10-6v6M18 52v6m10-6v6m10-6v6m10-6v6" stroke="#9aa5b1" stroke-width="3"/>'
		"dm_hid": paths = '<rect x="2" y="26" width="40" height="24" rx="3" fill="#6b7685"/><path d="M8 33h4m5 0h4m5 0h4m5 0h2M8 41h28" stroke="#e3e7eb" stroke-width="3"/><rect x="44" y="16" width="18" height="32" rx="9" fill="#9aa5b1"/><path d="M53 16v12" stroke="#5f6b7a" stroke-width="3"/>'
		"dm_keyboard": paths = '<rect x="2" y="16" width="60" height="32" rx="4" fill="#6b7685"/><path d="M9 24h4m5 0h4m5 0h4m5 0h4m5 0h4m5 0h4M9 32h4m5 0h4m5 0h4m5 0h4m5 0h4m5 0h4M16 40h32" stroke="#e3e7eb" stroke-width="4"/>'
		"dm_mouse": paths = '<rect x="16" y="6" width="32" height="52" rx="16" fill="#9aa5b1"/><path d="M32 6v20M16 26h32" stroke="#5f6b7a" stroke-width="3"/><rect x="29" y="12" width="6" height="9" rx="3" fill="#5f6b7a"/>'
		"dm_printer": paths = '<rect x="16" y="4" width="32" height="20" fill="white" stroke="#6b7685" stroke-width="3"/><rect x="4" y="22" width="56" height="26" rx="4" fill="#6b7685"/><rect x="16" y="38" width="32" height="22" fill="white" stroke="#6b7685" stroke-width="3"/><circle cx="51" cy="30" r="3" fill="#4fd06a"/>'
		"dm_cpu": paths = '<path d="M22 6v8m10-8v8m10-8v8M22 50v8m10-8v8m10-8v8M6 22h8m-8 10h8m-8 10h8m36-20h8m-8 10h8m-8 10h8" stroke="#c9a23a" stroke-width="4"/><rect x="14" y="14" width="36" height="36" rx="3" fill="#2f3b48"/><rect x="22" y="22" width="20" height="20" rx="2" fill="#9aa5b1"/>'
		"dm_security": paths = '<path d="M32 4 54 12v18c0 14-12 24-22 30C22 54 10 44 10 30V12z" fill="#6b7685"/><circle cx="32" cy="26" r="8" fill="#f2c94c"/><path d="M29 32h6v16h-6zm6 6h5v4h-5z" fill="#f2c94c"/>'
		"dm_software": paths = '<rect x="8" y="10" width="48" height="44" rx="5" fill="#2b8be6"/><circle cx="32" cy="32" r="9" fill="none" stroke="white" stroke-width="5"/><path d="M32 16v6m0 20v6M16 32h6m20 0h6M21 21l4 4m14 14 4 4m0-22-4 4M25 39l-4 4" stroke="white" stroke-width="5" stroke-linecap="round"/>'
		"dm_sound": paths = '<path d="M4 26h9l12-9v30l-12-9H4z" fill="#5f6b7a"/><path d="M38 46V16l20-6v30" fill="none" stroke="#2b8be6" stroke-width="5"/><circle cx="33" cy="47" r="7" fill="#2b8be6"/><circle cx="53" cy="41" r="7" fill="#2b8be6"/>'
		"dm_storage": paths = '<rect x="4" y="12" width="48" height="28" rx="4" fill="#9aa5b1"/><rect x="4" y="28" width="48" height="12" rx="4" fill="#5f6b7a"/><rect x="30" y="34" width="30" height="24" rx="2" fill="#2e9d4f"/><rect x="38" y="40" width="12" height="12" fill="#1d2329"/>'
		"dm_system": paths = '<rect x="2" y="10" width="42" height="30" rx="3" fill="#2f3b48"/><rect x="6" y="14" width="34" height="22" fill="#3c9be8"/><rect x="10" y="44" width="26" height="5" rx="2" fill="#5f6b7a"/><rect x="46" y="8" width="16" height="48" rx="2" fill="#6b7685"/><path d="M50 16h8m-8 6h8" stroke="#cfd6de" stroke-width="3"/>'
		"dm_usb": paths = '<g stroke="#2f3b48" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M32 10v42M32 42 18 32v-8M32 36l14-10v-6"/></g><path d="M25 12l7-9 7 9z" fill="#2f3b48"/><circle cx="32" cy="55" r="6" fill="#2f3b48"/><circle cx="18" cy="21" r="5" fill="#2f3b48"/><rect x="42" y="12" width="9" height="8" fill="#2f3b48"/>'
		"dm_network": paths = '<rect x="2" y="14" width="46" height="32" rx="2" fill="#2e9d4f"/><rect x="48" y="10" width="10" height="44" fill="#9aa5b1"/><rect x="50" y="22" width="12" height="12" rx="1" fill="#2f3b48"/><rect x="10" y="22" width="14" height="14" fill="#1d2329"/><path d="M8 46v8m6-8v8m6-8v8m6-8v8m6-8v8m6-8v8" stroke="#d4a72c" stroke-width="3"/><path d="M30 24h12m-12 6h12" stroke="#a8e0b8" stroke-width="2"/>'
		"dm_back": paths = '<path d="M6 32 30 10v13h28v18H30v13z" fill="#2b8be6"/>'
		"dm_forward": paths = '<path d="M58 32 34 10v13H6v18h28v13z" fill="#2b8be6"/>'
		"dm_console": paths = '<rect x="6" y="10" width="52" height="44" fill="white" stroke="#5f6b7a" stroke-width="4"/><rect x="6" y="10" width="18" height="44" fill="#d6e6f5" stroke="#5f6b7a" stroke-width="4"/>'
		"dm_props": paths = '<rect x="12" y="6" width="40" height="52" rx="2" fill="white" stroke="#5f6b7a" stroke-width="4"/><path d="M20 20h24M20 30h24M20 40h16" stroke="#2b8be6" stroke-width="5"/>'
		"dm_help": paths = '<circle cx="32" cy="32" r="27" fill="#2b8be6"/><path d="M23 25q0-11 9-11 9 0 9 9 0 6-9 10v6" fill="none" stroke="white" stroke-width="6" stroke-linecap="round"/><circle cx="32" cy="48" r="4" fill="white"/>'
		"dm_scan": paths = '<rect x="2" y="6" width="46" height="32" rx="3" fill="#2f3b48"/><rect x="6" y="10" width="38" height="24" fill="#3c9be8"/><rect x="14" y="42" width="22" height="5" rx="2" fill="#5f6b7a"/><circle cx="42" cy="38" r="11" fill="white" stroke="#2f3b48" stroke-width="5"/><path d="m50 46 10 10" stroke="#2f3b48" stroke-width="6" stroke-linecap="round"/>'
		"dm_update": paths = '<rect x="4" y="22" width="40" height="30" rx="2" fill="#6b7685"/><path d="M8 52v6m6-6v6m6-6v6m6-6v6m6-6v6" stroke="#d4a72c" stroke-width="3"/><path d="M48 4 34 20h9v18h10V20h9z" fill="#2e9d4f"/>'
		"dm_disable": paths = '<rect x="4" y="12" width="40" height="30" rx="2" fill="#6b7685"/><circle cx="46" cy="46" r="15" fill="#5f6b7a" stroke="white" stroke-width="3"/><path d="m39 42 7 8 7-8" stroke="white" stroke-width="5" fill="none" stroke-linecap="round"/>'
		"dm_uninstall": paths = '<rect x="4" y="12" width="40" height="30" rx="2" fill="#6b7685"/><circle cx="46" cy="46" r="15" fill="#d13438"/><path d="m39 39 14 14m0-14-14 14" stroke="white" stroke-width="5" stroke-linecap="round"/>'
		# Start menu: the account picture and the power button.
		"user": paths = '<circle cx="32" cy="32" r="30" fill="#cfd9e5"/><circle cx="32" cy="25" r="11" fill="#5f6f82"/><path d="M13 52c4-10 11-14 19-14s15 4 19 14a30 30 0 0 1-38 0z" fill="#5f6f82"/>'
		"power": paths = '<path d="M32 8v22" stroke="#20364c" stroke-width="5" stroke-linecap="round"/><path d="M19 16a20 20 0 1 0 26 0" fill="none" stroke="#20364c" stroke-width="5" stroke-linecap="round"/>'
		# Web pages (web_pages.gd): an apps grid, a red play button, a grey
		# puzzle globe, a white magnifier and the "can't be reached" page.
		"apps_grid": paths = '<g fill="#5f6368"><circle cx="14" cy="14" r="5"/><circle cx="32" cy="14" r="5"/><circle cx="50" cy="14" r="5"/><circle cx="14" cy="32" r="5"/><circle cx="32" cy="32" r="5"/><circle cx="50" cy="32" r="5"/><circle cx="14" cy="50" r="5"/><circle cx="32" cy="50" r="5"/><circle cx="50" cy="50" r="5"/></g>'
		"yt_logo": paths = '<rect x="2" y="14" width="60" height="38" rx="11" fill="#ff0033"/><path d="M26 23v20l17-10z" fill="white"/>'
		"wiki_globe": paths = '<circle cx="32" cy="32" r="28" fill="#eaecf0" stroke="#72777d" stroke-width="2"/><g fill="none" stroke="#72777d" stroke-width="1.6"><ellipse cx="32" cy="32" rx="12" ry="28"/><path d="M4 32h56M8 18h48M8 46h48M32 4v56"/></g><path d="M32 4a28 28 0 0 1 20 8L40 22 32 18z" fill="#c8ccd1"/><path d="M8 46l10-8 8 6-6 12A28 28 0 0 1 8 46z" fill="#c8ccd1"/>'
		"search_white": paths = '<circle cx="27" cy="26" r="15" fill="none" stroke="white" stroke-width="5"/><path d="m38 38 15 15" stroke="white" stroke-width="6" stroke-linecap="round"/>'
		"page_error": paths = '<path d="M14 4h26l12 12v44H14z" fill="#f1f3f4" stroke="#5f6368" stroke-width="3"/><path d="M40 4v12h12" fill="none" stroke="#5f6368" stroke-width="3"/><circle cx="26" cy="32" r="3" fill="#5f6368"/><circle cx="40" cy="32" r="3" fill="#5f6368"/><path d="M24 48q9-8 18 0" fill="none" stroke="#5f6368" stroke-width="3" stroke-linecap="round"/>'
		_: paths = '<circle cx="32" cy="32" r="24" fill="#237db1"/>'
	return '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">' + paths + '</svg>'
