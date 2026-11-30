extends SceneTree

## The Web Browser's websites (scripts/computer/web_pages.gd): addresses are
## found as DNS finds them (DesktopOS.WEB_HOSTS, the names tracert and
## nslookup know), Google's search is picked from a list (nothing typed), its
## results open the other pages, and unknown names or no network show the
## browser's error pages.
##   godot --headless --path net-sim-3d -s res://tools/validate_web_pages.gd

var _failed := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, what: String) -> void:
	print(("  ok   " if ok else "  FAIL ") + what)
	if not ok:
		_failed += 1


func _texts(node: Node) -> String:
	var out := ""
	if node is Label or node is Button:
		out += String(node.text) + "\n"
	for child in node.get_children():
		out += _texts(child)
	return out


func _run() -> void:
	var station := ComputerStation.new()
	station.hostname = "STAFF-PC-01"
	station.installed_apps.append("browser")
	root.add_child(station)
	var desktop := DesktopOS.new()
	root.add_child(desktop)
	desktop.station = station
	desktop.show()
	desktop._show_desktop()
	var opened := []
	desktop.page_opened.connect(func(url: String, ok: bool): opened.append([url, ok]))
	var window := desktop.open_browser()
	var page: Control = window.find_child("Page", true, false)
	var address: LineEdit = window.find_child("Address", true, false)
	var title: Label = window.find_child("WindowTitle", true, false)
	var go: Callable = page.get_meta("go")
	await process_frame
	_check(title.text.ends_with("วิทยาลัยเทคนิคตัวอย่าง") and _texts(page).contains("วิทยาลัยเทคนิคตัวอย่าง"), "home: the college site")

	go.call("https://www.google.com")
	await process_frame
	_check(title.text == "Web Browser — Google" and page.find_child("GoogleSearchBox", true, false) != null, "Google home")
	var suggestions: Control = page.find_child("GoogleSuggestions", true, false)
	_check(not suggestions.visible, "the search list is closed at first")
	(page.find_child("GoogleSearchField", true, false) as Button).pressed.emit()
	_check(suggestions.visible and suggestions.find_children("Suggest_*", "Button", true, false).size() == WebPagesCheck.searches(), "a click on the box lists the ready-made searches")
	(page.find_child("Suggest_tracert_คืออะไร", true, false) as Button).pressed.emit()
	await process_frame
	_check(address.text == "www.google.com/search?q=tracert+คืออะไร" and title.text.contains("Google Search"), "picking one searches: " + address.text)
	_check(_texts(page).contains("traceroute - Wikipedia") and page.find_child("Result_www_youtube_com", true, false) != null, "fixed results with links")
	(page.find_child("Result_www_youtube_com", true, false) as Button).pressed.emit()
	await process_frame
	_check(address.text == "www.youtube.com" and title.text == "Web Browser — YouTube" and page.find_child("VideoGrid", true, false) != null, "a result opens YouTube")

	go.call("facebook.com")
	await process_frame
	var fields := page.find_children("*", "LineEdit", true, false)
	_check(title.text.contains("Facebook") and fields.size() == 2 and not (fields[0] as LineEdit).editable and not (fields[1] as LineEdit).editable, "Facebook: the sign-in form is look only")
	go.call("http://wikipedia.org/")
	await process_frame
	_check(title.text == "Web Browser — Wikipedia", "Wikipedia (scheme and slash ignored)")
	go.call("142.250.199.14")
	await process_frame
	_check(title.text == "Web Browser — Google", "Google's IPv4 address (as nslookup shows it) opens Google")
	go.call("youtube")
	await process_frame
	_check(address.text == "www.google.com/search?q=youtube" and _texts(page).contains("YouTube"), "one word is searched on Google")
	opened.clear()
	go.call("www.notreal.test")
	await process_frame
	_check(_texts(page).contains("DNS_PROBE_FINISHED_NXDOMAIN") and opened.back() == ["www.notreal.test", false], "unknown name: can't be reached (DNS)")
	go.call("203.0.113.99")
	await process_frame
	_check(_texts(page).contains("ERR_CONNECTION_TIMED_OUT"), "unknown address: timed out")

	station.network_connected = false
	go.call("www.google.com")
	await process_frame
	_check(_texts(page).contains("ERR_INTERNET_DISCONNECTED") and opened.back() == ["www.google.com", false], "no network: no website at all")

	if _failed == 0:
		print("WEB_PAGES_VALID")
	quit(1 if _failed > 0 else 0)


class WebPagesCheck:
	static func searches() -> int:
		return preload("res://scripts/computer/web_pages.gd").SEARCHES.size()
