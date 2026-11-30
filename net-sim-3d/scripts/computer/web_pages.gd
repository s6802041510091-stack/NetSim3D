extends RefCounted
## The well-known websites the Web Browser can open: the names DNS knows in
## DesktopOS.WEB_HOSTS (what tracert and nslookup show). Pages only, no
## services: Google's search is locked to a few ready-made searches (the
## player picks one, nothing is typed) whose results link to the other pages;
## sign-in, videos and the rest only look the part. Drawn for the lesson,
## not copied from the real sites. DesktopOS owns the network checks.

const INK := Color("202124")
const GREY := Color("5f6368")
const SNIPPET := Color("4d5156")
const LINK := Color("1a0dab")
const LINE := Color("dadce0")

## host (without "www.") -> the page.
const SITES := {"google.com": "google", "youtube.com": "youtube", "facebook.com": "facebook", "wikipedia.org": "wikipedia", "college.ac.th": "college"}
const TITLES := {"google": "Google", "youtube": "YouTube", "facebook": "Facebook – log in or sign up", "wikipedia": "Wikipedia"}

## The searches Google offers: [query, "About N results (s seconds)",
## [[site name, address, breadcrumb, title, snippet], ...]].
const SEARCHES := [
	["youtube", "About 9,870,000,000 results (0.42 seconds)", [
		["YouTube", "www.youtube.com", "https://www.youtube.com", "YouTube", "แหล่งรวมวิดีโอ เพลง และคลิปความรู้จากผู้สร้างทั่วโลก"],
		["Wikipedia", "www.wikipedia.org", "https://www.wikipedia.org › wiki › YouTube", "YouTube - Wikipedia", "YouTube เป็นเว็บไซต์แบ่งปันวิดีโอ ผู้ใช้อัปโหลดและรับชมวิดีโอได้ เปิดให้บริการตั้งแต่ปี 2005"]]],
	["facebook", "About 6,120,000,000 results (0.38 seconds)", [
		["Facebook", "www.facebook.com", "https://www.facebook.com", "Facebook - log in or sign up", "เข้าสู่ระบบ Facebook เพื่อติดต่อกับเพื่อน ครอบครัว และคนที่คุณรู้จัก"],
		["Wikipedia", "www.wikipedia.org", "https://www.wikipedia.org › wiki › Facebook", "Facebook - Wikipedia", "Facebook เป็นบริการเครือข่ายสังคมออนไลน์ ผู้ใช้สร้างโปรไฟล์ โพสต์ข้อความ รูปภาพ และวิดีโอได้"]]],
	["วิทยาลัยเทคนิคตัวอย่าง", "About 1,240,000 results (0.31 seconds)", [
		["วิทยาลัยเทคนิคตัวอย่าง", "www.college.ac.th", "https://www.college.ac.th", "วิทยาลัยเทคนิคตัวอย่าง - หน้าแรก", "ข่าวประชาสัมพันธ์ หลักสูตร ปวช. และ ปวส. และปฏิทินการศึกษาของวิทยาลัย"],
		["Facebook", "www.facebook.com", "https://www.facebook.com › college.ac.th", "วิทยาลัยเทคนิคตัวอย่าง | Facebook", "เพจข่าวสารและกิจกรรมของวิทยาลัยเทคนิคตัวอย่าง"]]],
	["tracert คืออะไร", "About 386,000 results (0.29 seconds)", [
		["Wikipedia", "www.wikipedia.org", "https://www.wikipedia.org › wiki › Traceroute", "traceroute - Wikipedia", "traceroute (บน Windows ใช้คำสั่ง tracert) แสดงเส้นทางที่ข้อมูลเดินทางผ่าน Router แต่ละตัว (hop) ไปจนถึงปลายทาง"],
		["YouTube", "www.youtube.com", "https://www.youtube.com › watch", "tracert คืออะไร ดูเส้นทางไปเว็บไซต์", "วิดีโอ · Network 101 TH · ใช้คำสั่ง tracert ดูว่าข้อมูลผ่าน Router ตัวใดบ้างก่อนถึงเว็บไซต์"]]],
	["nslookup คืออะไร", "About 241,000 results (0.27 seconds)", [
		["Wikipedia", "www.wikipedia.org", "https://www.wikipedia.org › wiki › Nslookup", "nslookup - Wikipedia", "nslookup เป็นคำสั่งสำหรับถาม DNS Server ว่าชื่อโดเมนหนึ่งมีหมายเลข IP อะไร"],
		["YouTube", "www.youtube.com", "https://www.youtube.com › watch", "nslookup ถาม DNS ยังไง", "วิดีโอ · IT Support ช่วยได้ · ทดลองใช้ nslookup ถามหมายเลข IP ของเว็บไซต์"]]],
]

## YouTube's home: [title, channel, views, thumbnail word, colour, length].
const VIDEOS := [
	["ใช้คำสั่ง ipconfig ดูค่า IP ใน 5 นาที", "IT Support ช่วยได้", "12K views • 3 days ago", "ipconfig", "1e3a5f", "5:12"],
	["tracert คืออะไร ดูเส้นทางไปเว็บไซต์", "Network 101 TH", "8.4K views • 1 week ago", "tracert", "234e3a", "7:48"],
	["เข้าหัวสาย LAN แบบ T568B ให้ถูกสี", "ช่างคอมมือใหม่", "56K views • 2 months ago", "RJ45", "5a3d1e", "11:03"],
	["เปลี่ยนการ์ดเครือข่าย (NIC) ด้วยตัวเอง", "IT Support ช่วยได้", "21K views • 5 months ago", "NIC", "3d2a5c", "9:27"],
	["Switch กับ Router ต่างกันอย่างไร", "Network 101 TH", "33K views • 1 month ago", "Router", "1f4f57", "6:35"],
	["nslookup ถาม DNS ยังไง", "IT Support ช่วยได้", "6.1K views • 2 weeks ago", "DNS", "4a1f2f", "4:58"],
	["จัดสายในตู้ Rack ให้เรียบร้อย", "ช่างคอมมือใหม่", "18K views • 3 months ago", "Rack", "2f3a4a", "13:40"],
	["ตั้งค่า Wi-Fi Access Point เบื้องต้น", "Network 101 TH", "27K views • 4 months ago", "Wi-Fi", "1b4d2e", "10:16"],
]


## The page for a host (without "www."), "" when the browser knows no site there.
static func site_of(host: String) -> String:
	var bare := host.trim_prefix("www.")
	return SITES.get(bare, "")


## Builds `site` into `page`; `path` is what follows the host ("search?q=…"),
## `go` opens another address (links, searches). Returns the window title.
static func build(page: VBoxContainer, site: String, path: String, go: Callable) -> String:
	match site:
		"google":
			if path.begins_with("search"):
				var query := path.get_slice("q=", 1).get_slice("&", 0).replace("+", " ").uri_decode()
				google_results(page, query, go)
				return "%s - Google Search" % query
			google_home(page, go)
		"youtube":
			youtube(page)
		"facebook":
			facebook(page)
		"wikipedia":
			wikipedia(page)
	return TITLES.get(site, site)


# ---------------------------------------------------------------- helpers

static func text(value: String, size: int = 14, color: Color = INK) -> Label:
	var l := Label.new()
	l.text = value
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func para(value: String, size: int = 14, color: Color = INK, width: float = 0.0) -> Label:
	var l := text(value, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = width
	if width <= 0.0:
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


static func style(color: Color, radius: int = 0, pad: int = 0, border: Color = Color.TRANSPARENT, border_width: int = 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.content_margin_left = pad
	s.content_margin_right = pad
	s.content_margin_top = pad
	s.content_margin_bottom = pad
	s.border_color = border
	s.set_border_width_all(border_width)
	return s


static func box(color: Color, radius: int = 0, pad: int = 0, border: Color = Color.TRANSPARENT, border_width: int = 0) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style(color, radius, pad, border, border_width))
	return p


## The page's background, filling the browser (footers stay at the bottom).
static func sheet(page: VBoxContainer, color: Color) -> VBoxContainer:
	var back := box(color)
	back.size_flags_vertical = Control.SIZE_EXPAND_FILL
	page.add_child(back)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 0)
	back.add_child(col)
	return col


static func gap(height: int, grow: bool = false) -> Control:
	var c := Control.new()
	c.custom_minimum_size.y = height
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if grow:
		c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	return c


static func row(parent: Node, separation: int = 8, center: bool = false) -> HBoxContainer:
	var r := HBoxContainer.new()
	r.add_theme_constant_override("separation", separation)
	if center:
		r.alignment = BoxContainer.ALIGNMENT_CENTER
	parent.add_child(r)
	return r


static func pad(parent: Node, left: int, top: int, right: int, bottom: int) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", left)
	m.add_theme_constant_override("margin_top", top)
	m.add_theme_constant_override("margin_right", right)
	m.add_theme_constant_override("margin_bottom", bottom)
	parent.add_child(m)
	return m


static func button(caption: String, size: int, color: Color, bg: Color, radius: int, border: Color = Color.TRANSPARENT, h_pad: int = 14) -> Button:
	var b := Button.new()
	b.text = caption
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.add_theme_font_size_override("font_size", size)
	for state in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(state, color)
	for state in ["normal", "hover", "pressed"]:
		var s := style(bg if state == "normal" else bg.darkened(0.06) if bg.a > 0.0 else Color(0, 0, 0, 0.05), radius, 0, border, 1 if border.a > 0.0 else 0)
		s.content_margin_left = h_pad
		s.content_margin_right = h_pad
		s.content_margin_top = 6
		s.content_margin_bottom = 6
		b.add_theme_stylebox_override(state, s)
	return b


static func icon(id: String, pixels: int) -> TextureRect:
	var t := TextureRect.new()
	t.texture = DesktopArt.icon(id)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(pixels, pixels)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


## An icon kept at its size in the middle of a box.
static func centered_icon(id: String, pixels: int) -> CenterContainer:
	var c := CenterContainer.new()
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.add_child(icon(id, pixels))
	return c


## A round badge with a letter (site icons, channel pictures).
static func badge(letter: String, color: Color, pixels: int) -> PanelContainer:
	var b := box(color, int(pixels / 2.0))
	b.custom_minimum_size = Vector2(pixels, pixels)
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var l := text(letter, int(pixels * 0.5), Color.WHITE)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	b.add_child(l)
	return b


# ---------------------------------------------------------------- Google

## "Google" in its four colours, in the game's own font.
static func google_word(parent: Node, size: int) -> HBoxContainer:
	var r := row(parent, 0, true)
	for part in [["G", "4285f4"], ["o", "ea4335"], ["o", "fbbc05"], ["g", "4285f4"], ["l", "34a853"], ["e", "ea4335"]]:
		r.add_child(text(part[0], size, Color(part[1])))
	return r


## The search box. It cannot be typed in: a click drops the ready-made
## searches under it, and picking one searches for it.
static func google_box(query: String, width: float, go: Callable) -> PanelContainer:
	var frame := box(Color.WHITE, 22, 0, LINE, 1)
	frame.name = "GoogleSearchBox"
	frame.custom_minimum_size.x = width
	frame.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 0)
	frame.add_child(col)
	var field := Button.new()
	field.name = "GoogleSearchField"
	field.focus_mode = Control.FOCUS_NONE
	field.mouse_default_cursor_shape = Control.CURSOR_IBEAM
	field.custom_minimum_size.y = 44
	for state in ["normal", "hover", "pressed"]:
		field.add_theme_stylebox_override(state, StyleBoxEmpty.new())
	col.add_child(field)
	var inside := row(field, 12)
	inside.mouse_filter = Control.MOUSE_FILTER_IGNORE
	inside.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	inside.offset_left = 16
	inside.offset_right = -16
	inside.add_child(icon("search", 18))
	var shown := text(query if query != "" else "Search Google or type a URL", 15, INK if query != "" else Color("9aa0a6"))
	shown.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	shown.size_flags_vertical = Control.SIZE_FILL
	shown.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inside.add_child(shown)
	if query != "":
		inside.add_child(text("✕", 15, GREY))
	var list := VBoxContainer.new()
	list.name = "GoogleSuggestions"
	list.add_theme_constant_override("separation", 0)
	list.visible = false
	col.add_child(list)
	var line := ColorRect.new()
	line.color = Color("e8eaed")
	line.custom_minimum_size = Vector2(0, 1)
	var line_pad := pad(list, 14, 0, 14, 6)
	line_pad.add_child(line)
	for search: Array in SEARCHES:
		var q := String(search[0])
		var pick := Button.new()
		pick.name = "Suggest_" + q.replace(" ", "_")
		pick.focus_mode = Control.FOCUS_NONE
		pick.custom_minimum_size.y = 34
		pick.add_theme_stylebox_override("normal", StyleBoxEmpty.new())
		pick.add_theme_stylebox_override("hover", style(Color("f1f3f4")))
		pick.add_theme_stylebox_override("pressed", style(Color("e8eaed")))
		var r := row(pick, 14)
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		r.offset_left = 18
		r.add_child(icon("search", 15))
		var word := text(q, 15, INK)
		word.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		word.size_flags_vertical = Control.SIZE_FILL
		r.add_child(word)
		pick.pressed.connect(func(): go.call("www.google.com/search?q=" + q.replace(" ", "+")))
		list.add_child(pick)
	list.add_child(gap(8))
	var toggle := func():
		list.visible = not list.visible
		var s := frame.get_theme_stylebox("panel") as StyleBoxFlat
		s.shadow_color = Color(0, 0, 0, 0.18) if list.visible else Color.TRANSPARENT
		s.shadow_size = 6 if list.visible else 0
		s.border_color = Color.TRANSPARENT if list.visible else LINE
	field.pressed.connect(toggle)
	frame.set_meta("toggle", toggle)
	return frame


static func google_home(page: VBoxContainer, go: Callable) -> void:
	var col := sheet(page, Color.WHITE)
	var top := pad(col, 0, 12, 20, 0)
	var links := row(top, 16)
	links.alignment = BoxContainer.ALIGNMENT_END
	for word in ["Gmail", "Images"]:
		var l := text(word, 13, INK)
		l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		links.add_child(l)
	links.add_child(icon("apps_grid", 22))
	links.add_child(button("Sign in", 14, Color.WHITE, Color("1a73e8"), 4, Color.TRANSPARENT, 22))
	col.add_child(gap(64))
	google_word(col, 64)
	col.add_child(gap(26))
	var search := google_box("", 560, go)
	var center := row(col, 0, true)
	center.add_child(search)
	col.add_child(gap(28))
	var buttons := row(col, 12, true)
	var go_search := button("Google Search", 14, INK, Color("f8f9fa"), 4, Color("f8f9fa"), 16)
	go_search.pressed.connect(search.get_meta("toggle"))
	buttons.add_child(go_search)
	buttons.add_child(button("I'm Feeling Lucky", 14, INK, Color("f8f9fa"), 4, Color("f8f9fa"), 16))
	col.add_child(gap(26))
	var offered := row(col, 6, true)
	offered.add_child(text("Google offered in:", 13, SNIPPET))
	offered.add_child(text("ไทย", 13, Color("1a0dab")))
	col.add_child(gap(30, true))
	google_footer(col)


static func google_footer(col: VBoxContainer) -> void:
	var foot := box(Color("f2f2f2"))
	col.add_child(foot)
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 0)
	foot.add_child(lines)
	pad(lines, 30, 12, 30, 12).add_child(text("Thailand", 15, GREY))
	var rule := ColorRect.new()
	rule.color = LINE
	rule.custom_minimum_size.y = 1
	lines.add_child(rule)
	var links := row(pad(lines, 30, 12, 30, 12), 26)
	for word in ["About", "Advertising", "Business", "How Search works"]:
		links.add_child(text(word, 14, GREY))
	var fill := Control.new()
	fill.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	links.add_child(fill)
	for word in ["Privacy", "Terms", "Settings"]:
		links.add_child(text(word, 14, GREY))


static func google_results(page: VBoxContainer, query: String, go: Callable) -> void:
	var col := sheet(page, Color.WHITE)
	var head := row(pad(col, 28, 20, 28, 8), 34)
	var logo := Button.new()
	logo.focus_mode = Control.FOCUS_NONE
	logo.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	for state in ["normal", "hover", "pressed"]:
		logo.add_theme_stylebox_override(state, StyleBoxEmpty.new())
	logo.custom_minimum_size = Vector2(96, 44)
	logo.pressed.connect(func(): go.call("www.google.com"))
	var word := google_word(logo, 28)
	word.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	word.mouse_filter = Control.MOUSE_FILTER_IGNORE
	head.add_child(logo)
	var search := google_box(query, 600, go)
	search.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	head.add_child(search)
	var tabs := row(pad(col, 158, 4, 28, 0), 26)
	for tab in ["All", "Images", "Videos", "News", "More"]:
		var t := VBoxContainer.new()
		t.add_theme_constant_override("separation", 8)
		tabs.add_child(t)
		t.add_child(text(tab, 14, Color("1a73e8") if tab == "All" else GREY))
		var mark := ColorRect.new()
		mark.color = Color("1a73e8") if tab == "All" else Color.TRANSPARENT
		mark.custom_minimum_size.y = 3
		t.add_child(mark)
	var rule := ColorRect.new()
	rule.color = Color("ebebeb")
	rule.custom_minimum_size.y = 1
	col.add_child(rule)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 26)
	pad(col, 158, 16, 28, 28).add_child(body)
	var found: Array = []
	for search_item: Array in SEARCHES:
		if String(search_item[0]) == query:
			found = search_item
	if found.is_empty():
		body.add_child(para("Your search - %s - did not match any documents." % query, 15, INK, 600))
	else:
		body.add_child(text(String(found[1]), 13, Color("70757a")))
		for hit: Array in found[2]:
			body.add_child(google_hit(hit, go))
	col.add_child(gap(20, true))
	google_footer(col)


## One result: the site's badge, name and breadcrumb, the blue title (a link
## to the page in this browser) and the snippet.
static func google_hit(hit: Array, go: Callable) -> VBoxContainer:
	var item := VBoxContainer.new()
	item.add_theme_constant_override("separation", 4)
	var site := row(item, 10)
	var colors := {"YouTube": "ff0033", "Facebook": "0866ff", "Wikipedia": "54595d"}
	site.add_child(badge(String(hit[0]).substr(0, 1), Color(colors.get(hit[0], "1f3b70")), 26))
	var names := VBoxContainer.new()
	names.add_theme_constant_override("separation", -2)
	site.add_child(names)
	names.add_child(text(String(hit[0]), 14, INK))
	names.add_child(text(String(hit[2]), 12, SNIPPET))
	var title := button(String(hit[3]), 19, LINK, Color.TRANSPARENT, 0, Color.TRANSPARENT, 0)
	title.name = "Result_" + String(hit[1]).replace(".", "_")
	title.alignment = HORIZONTAL_ALIGNMENT_LEFT
	title.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	title.add_theme_color_override("font_hover_color", LINK.lightened(0.15))
	var address := String(hit[1])
	title.pressed.connect(func(): go.call(address))
	item.add_child(title)
	item.add_child(para(String(hit[4]), 14, SNIPPET, 600))
	return item


# ---------------------------------------------------------------- YouTube

static func youtube(page: VBoxContainer) -> void:
	var col := sheet(page, Color.WHITE)
	var bar := row(pad(col, 18, 10, 18, 6), 14)
	var menu := text("≡", 24, INK)
	menu.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	bar.add_child(menu)
	var brand := row(bar, 4)
	brand.add_child(icon("yt_logo", 30))
	var name := text("YouTube", 20, INK)
	name.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	brand.add_child(name)
	brand.add_child(text("TH", 9, GREY))
	var left := Control.new()
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bar.add_child(left)
	var search := row(bar, 0)
	var field := box(Color.WHITE, 20, 0, Color("c6c6c6"), 1)
	field.custom_minimum_size = Vector2(420, 38)
	search.add_child(field)
	var hint := text("Search", 15, Color("888888"))
	hint.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	pad(field, 16, 0, 16, 0).add_child(hint)
	var lens := box(Color("f8f8f8"), 20, 0, Color("d3d3d3"), 1)
	lens.custom_minimum_size = Vector2(62, 38)
	lens.add_child(centered_icon("search", 18))
	search.add_child(lens)
	var right := Control.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bar.add_child(right)
	var dots := text("⋮", 20, INK)
	dots.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	bar.add_child(dots)
	var sign_in := button("Sign in", 14, Color("065fd4"), Color.WHITE, 18, Color("d3d3d3"), 14)
	sign_in.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	bar.add_child(sign_in)
	var chips := row(pad(col, 24, 8, 24, 12), 10)
	for chip in ["All", "Computer networks", "Music", "Live", "Gaming", "News", "Recently uploaded"]:
		var on: bool = chip == "All"
		chips.add_child(button(chip, 13, Color.WHITE if on else INK, Color("0f0f0f") if on else Color("f2f2f2"), 8, Color.TRANSPARENT, 12))
	var grid := GridContainer.new()
	grid.name = "VideoGrid"
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 16)
	grid.add_theme_constant_override("v_separation", 22)
	pad(col, 24, 4, 24, 24).add_child(grid)
	for video: Array in VIDEOS:
		grid.add_child(youtube_card(video))


static func youtube_card(video: Array) -> VBoxContainer:
	var card := VBoxContainer.new()
	card.add_theme_constant_override("separation", 10)
	card.custom_minimum_size.x = 220
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var thumb := box(Color(String(video[4])), 10)
	thumb.custom_minimum_size = Vector2(220, 124)
	card.add_child(thumb)
	var word := text(String(video[3]), 26, Color.WHITE)
	word.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	word.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	thumb.add_child(word)
	var length := box(Color(0, 0, 0, 0.8), 4, 0)
	length.size_flags_horizontal = Control.SIZE_SHRINK_END
	length.size_flags_vertical = Control.SIZE_SHRINK_END
	pad(length, 5, 1, 5, 1).add_child(text(String(video[5]), 11, Color.WHITE))
	var corner := pad(thumb, 0, 0, 8, 8)
	corner.add_child(length)
	var info := row(card, 10)
	info.add_child(badge(String(video[1]).substr(0, 1), Color(String(video[4])).lightened(0.25), 34))
	info.get_child(0).size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	var words := VBoxContainer.new()
	words.add_theme_constant_override("separation", 2)
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.add_child(words)
	words.add_child(para(String(video[0]), 14, INK))
	words.add_child(text(String(video[1]), 12, GREY))
	words.add_child(text(String(video[2]), 12, GREY))
	return card


# ---------------------------------------------------------------- Facebook

static func facebook(page: VBoxContainer) -> void:
	var col := sheet(page, Color("f0f2f5"))
	col.add_child(gap(56))
	var main := row(col, 64, true)
	var pitch := VBoxContainer.new()
	pitch.add_theme_constant_override("separation", 4)
	pitch.custom_minimum_size.x = 400
	pitch.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	main.add_child(pitch)
	pitch.add_child(text("facebook", 56, Color("0866ff")))
	pitch.add_child(para("Facebook helps you keep in touch with your friends and family.", 24, Color("1c1e21"), 400))
	var side := VBoxContainer.new()
	side.add_theme_constant_override("separation", 22)
	main.add_child(side)
	var card := box(Color.WHITE, 8, 16)
	var card_style := card.get_theme_stylebox("panel") as StyleBoxFlat
	card_style.shadow_color = Color(0, 0, 0, 0.12)
	card_style.shadow_size = 8
	card.custom_minimum_size.x = 396
	side.add_child(card)
	var form := VBoxContainer.new()
	form.add_theme_constant_override("separation", 12)
	card.add_child(form)
	# Look only: nothing can be typed (and no password is ever asked for).
	for hint in ["Email address or phone number", "Password"]:
		var field := LineEdit.new()
		field.placeholder_text = hint
		field.editable = false
		field.focus_mode = Control.FOCUS_NONE
		field.mouse_default_cursor_shape = Control.CURSOR_ARROW
		field.custom_minimum_size.y = 50
		field.add_theme_font_size_override("font_size", 17)
		field.add_theme_color_override("font_placeholder_color", Color("8a8d91"))
		field.add_theme_stylebox_override("read_only", style(Color.WHITE, 6, 14, Color("dddfe2"), 1))
		form.add_child(field)
	var log_in := button("Log in", 20, Color.WHITE, Color("0866ff"), 6)
	log_in.custom_minimum_size.y = 48
	form.add_child(log_in)
	var forgot := text("Forgotten password?", 14, Color("0866ff"))
	forgot.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	form.add_child(forgot)
	var rule := ColorRect.new()
	rule.color = Color("dadde1")
	rule.custom_minimum_size.y = 1
	form.add_child(rule)
	var create := button("Create new account", 17, Color.WHITE, Color("42b72a"), 6, Color.TRANSPARENT, 16)
	create.custom_minimum_size.y = 48
	create.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	form.add_child(create)
	var page_note := text("Create a Page for a celebrity, brand or business.", 14, Color("1c1e21"))
	page_note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	side.add_child(page_note)
	col.add_child(gap(40, true))
	var foot := box(Color.WHITE)
	col.add_child(foot)
	var lines := VBoxContainer.new()
	lines.add_theme_constant_override("separation", 8)
	pad(foot, 120, 16, 120, 18).add_child(lines)
	var languages := row(lines, 12)
	for language in ["English (UK)", "ไทย", "日本語", "中文(简体)", "Español", "Français (France)", "Deutsch"]:
		languages.add_child(text(language, 12, Color("8a8d91")))
	lines.add_child(text("Meta © 2026", 12, Color("8a8d91")))


# ---------------------------------------------------------------- Wikipedia

static func wikipedia(page: VBoxContainer) -> void:
	var col := sheet(page, Color.WHITE)
	col.add_child(gap(34))
	var globe := icon("wiki_globe", 120)
	globe.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(globe)
	col.add_child(gap(10))
	var title := text("WIKIPEDIA", 34, INK)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(title)
	var motto := text("The Free Encyclopedia", 16, Color("54595d"))
	motto.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(motto)
	col.add_child(gap(22))
	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 46)
	grid.add_theme_constant_override("v_separation", 16)
	var center := row(col, 0, true)
	center.add_child(grid)
	for language in [["English", "6,900,000+ articles"], ["日本語", "1,450,000+ articles"], ["Русский", "2,000,000+ articles"], ["Deutsch", "2,980,000+ articles"],
			["Español", "2,000,000+ articles"], ["Français", "2,650,000+ articles"], ["中文", "1,460,000+ articles"], ["ไทย", "170,000+ articles"]]:
		var cell := VBoxContainer.new()
		cell.add_theme_constant_override("separation", 0)
		grid.add_child(cell)
		cell.add_child(text(language[0], 18, Color("3366cc")))
		cell.add_child(text(language[1], 12, Color("54595d")))
	col.add_child(gap(28))
	var search := row(col, 0, true)
	var field := box(Color.WHITE, 2, 0, Color("a2a9b1"), 1)
	field.custom_minimum_size = Vector2(420, 40)
	search.add_child(field)
	var choose := box(Color("f8f9fa"), 2, 0, Color("a2a9b1"), 1)
	choose.custom_minimum_size = Vector2(60, 40)
	var lang := text("EN ▾", 13, INK)
	lang.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lang.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	choose.add_child(lang)
	search.add_child(choose)
	var go := box(Color("3366cc"), 2)
	go.custom_minimum_size = Vector2(48, 40)
	go.add_child(centered_icon("search_white", 18))
	search.add_child(go)
	col.add_child(gap(30, true))
	var note := para("Wikipedia is a free online encyclopedia, written together by volunteers and run by the Wikimedia Foundation, a non-profit organisation.", 13, Color("54595d"), 620)
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	row(pad(col, 0, 0, 0, 24), 0, true).add_child(note)


# ---------------------------------------------------------------- errors

## What a browser shows when the name has no address (DNS) or nothing
## answers at that address. `again` reloads.
static func unreachable(page: VBoxContainer, host: String, again: Callable) -> void:
	var col := sheet(page, Color.WHITE)
	var body := VBoxContainer.new()
	body.add_theme_constant_override("separation", 14)
	pad(col, 110, 70, 110, 30).add_child(body)
	var sad := icon("page_error", 64)
	sad.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	body.add_child(sad)
	body.add_child(text("This site can't be reached", 26, INK))
	var by_ip := host.is_valid_ip_address()
	body.add_child(para(("%s took too long to respond." if by_ip else "Check if there is a typo in %s.") % host, 15, SNIPPET, 560))
	var tips := VBoxContainer.new()
	tips.add_theme_constant_override("separation", 4)
	body.add_child(tips)
	tips.add_child(text("Try:", 15, SNIPPET))
	for tip in ["Checking the connection", "Checking the proxy, firewall, and DNS configuration", "Running Windows Network Diagnostics"]:
		tips.add_child(text("   •  " + tip, 15, SNIPPET))
	body.add_child(text("ERR_CONNECTION_TIMED_OUT" if by_ip else "DNS_PROBE_FINISHED_NXDOMAIN", 12, Color("70757a")))
	var reload := button("Reload", 14, Color.WHITE, Color("1a73e8"), 4, Color.TRANSPARENT, 18)
	reload.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	reload.pressed.connect(again)
	body.add_child(reload)
