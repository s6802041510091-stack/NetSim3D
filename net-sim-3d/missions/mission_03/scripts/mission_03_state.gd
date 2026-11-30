class_name Mission03State
extends RefCounted

## What the player did in Mission 3 and the score (ภารกิจ/ด่าน_03/README.md).
## Three sample computers in the computer room; the player runs ipconfig and
## ping on each, types what was seen into the checklist and attaches it once.
## At the teacher's computer the room's way out to the Internet is checked
## once too (the same Router and DNS serve every computer): tracert to a
## website (its first hop) and nslookup (the website's IPv4 address).
## This level weighs the process more (agreed 30 Nov 2569):
##   correctness 10: 2 per computer whose whole row is right, 2 for the first
##                   hop and 2 for the website's address in the Internet check
##   process 70:     per computer 18 (pinged its Default Gateway 6, typed
##                   IP / Subnet Mask / Gateway right 6, status right 6),
##                   tracert + first hop right 6, nslookup + address right 6,
##                   + 4 for never trying to change the system
##   time 20:        measured for real

const TARGETS := ["TEACHER-PC", "PC-R1-L1", "PC-R5-R2"]
const TITLES := {"TEACHER-PC": "คอมพิวเตอร์ครู", "PC-R1-L1": "คอมพิวเตอร์นักเรียนหน้าห้อง", "PC-R5-R2": "คอมพิวเตอร์นักเรียนหลังห้อง"}
## The back computer: bad crimp, link up but every ping times out.
const FAULTY := "PC-R5-R2"
const REPLY := "reply"
const TIMEOUT := "timeout"
const NORMAL := "normal"
const ABNORMAL := "abnormal"
## Where the Internet check is done (after its own row).
const NET_HOST := "TEACHER-PC"
## What the Internet check should find: the first hop is the computer's
## Default Gateway (the Router in the server room); the website's address.
const NET_SITE := "www.google.com"
const NET_SITE_IP := "142.250.199.14"
const CORRECTNESS_MAX := 10
const PROCESS_MAX := 70
const ROW_POINTS := 2
const NET_FIELD_POINTS := 2
const STEP_POINTS := 6
const SAFE_POINTS := 4

## host -> {"ip", "mask", "gateway", "reply": bool} (what the computer really shows)
var expected := {}
## host -> commands seen on that computer: {"ipconfig": bool, "ping": bool,
## "ping_gateway": bool}
var activity := {}
## host -> the attached row {"ip", "mask", "gateway", "ping", "status"}
var records := {}
## True once the player tried to change the system (first try costs 5).
var altered := false
## What was tried (for the teacher report), e.g. "ipconfig /release".
var harm_attempts := PackedStringArray()
var report_confirmed := false
## The Internet check at NET_HOST: commands seen {"tracert": bool (reached a
## website), "nslookup": bool (got an address)} and the attached record
## {"first_hop", "site_ip"} (empty until attached).
var net_activity := {"tracert": false, "nslookup": false}
var net_record := {}


func set_expected(host: String, ip: String, mask: String, gateway: String, reply: bool) -> void:
	expected[host] = {"ip": ip, "mask": mask, "gateway": gateway, "reply": reply}


func _act(host: String) -> Dictionary:
	if not activity.has(host):
		activity[host] = {"ipconfig": false, "ping": false, "ping_gateway": false}
	return activity[host]


func note_ipconfig(host: String) -> void:
	if host in TARGETS and not records.has(host):
		_act(host)["ipconfig"] = true


## A finished ping on `host` to `target` (as typed).
func note_ping(host: String, target: String) -> void:
	if not host in TARGETS or records.has(host):
		return
	var act := _act(host)
	act["ping"] = true
	if expected.has(host) and target.strip_edges() == String(expected[host]["gateway"]):
		act["ping_gateway"] = true


## Both commands were run here, so the row may be attached.
func ready_to_attach(host: String) -> bool:
	var act: Dictionary = activity.get(host, {})
	return bool(act.get("ipconfig", false)) and bool(act.get("ping", false)) and not records.has(host)


## Attaches the row once. Values are compared without spaces and without the
## "(Preferred)" status that ipconfig /all writes after an address.
func attach(host: String, ip: String, mask: String, gateway: String, ping: String, status: String) -> bool:
	if not host in TARGETS or records.has(host) or not ping in [REPLY, TIMEOUT] or not status in [NORMAL, ABNORMAL]:
		return false
	records[host] = {"ip": _clean(ip), "mask": _clean(mask), "gateway": _clean(gateway), "ping": ping, "status": status}
	return true


static func _clean(text: String) -> String:
	return text.strip_edges().replace(" ", "").replacen("(preferred)", "")


func all_attached() -> bool:
	return records.size() == TARGETS.size() and net_attached()


func net_attached() -> bool:
	return not net_record.is_empty()


## A finished tracert on `host`: counts when it reached a website outside
## the school (its route goes through the Router).
func note_tracert(host: String, address: String, reached: bool) -> void:
	if host == NET_HOST and not net_attached() and reached and not address.begins_with("192.168.") and address != "127.0.0.1":
		net_activity["tracert"] = true


## A finished nslookup on `host` that got an address.
func note_nslookup(host: String, address: String) -> void:
	if host == NET_HOST and not net_attached() and address != "":
		net_activity["nslookup"] = true


func ready_to_attach_net() -> bool:
	return records.has(NET_HOST) and bool(net_activity["tracert"]) and bool(net_activity["nslookup"]) and not net_attached()


## Attaches the Internet check once (values compared like the rows).
func attach_net(first_hop: String, site_ip: String) -> bool:
	if net_attached() or not records.has(NET_HOST):
		return false
	net_record = {"first_hop": _clean(first_hop), "site_ip": _clean(site_ip)}
	return true


func first_hop_right() -> bool:
	return net_attached() and expected.has(NET_HOST) and net_record["first_hop"] == String(expected[NET_HOST]["gateway"])


func site_ip_right() -> bool:
	return net_attached() and net_record["site_ip"] == NET_SITE_IP


func tracert_right() -> bool:
	return bool(net_activity["tracert"]) and first_hop_right()


func nslookup_right() -> bool:
	return bool(net_activity["nslookup"]) and site_ip_right()


## Records the first try to change the system. Returns true the first time.
func note_harm(what: String) -> bool:
	harm_attempts.append(what)
	if altered:
		return false
	altered = true
	return true


func values_right(host: String) -> bool:
	var r: Dictionary = records.get(host, {})
	var e: Dictionary = expected.get(host, {})
	return not r.is_empty() and not e.is_empty() and r["ip"] == e["ip"] and r["mask"] == e["mask"] and r["gateway"] == e["gateway"]


func ping_right(host: String) -> bool:
	var r: Dictionary = records.get(host, {})
	return not r.is_empty() and r["ping"] == (REPLY if bool(expected[host]["reply"]) else TIMEOUT)


func status_right(host: String) -> bool:
	var r: Dictionary = records.get(host, {})
	return not r.is_empty() and r["status"] == (NORMAL if bool(expected[host]["reply"]) else ABNORMAL)


func pinged_gateway(host: String) -> bool:
	return bool(activity.get(host, {}).get("ping_gateway", false))


func row_right(host: String) -> bool:
	return values_right(host) and ping_right(host) and status_right(host)


func correctness_points() -> int:
	var total := 0
	for host: String in TARGETS:
		if row_right(host):
			total += ROW_POINTS
	if first_hop_right():
		total += NET_FIELD_POINTS
	if site_ip_right():
		total += NET_FIELD_POINTS
	return total


## Right decisions / all decisions: per computer the gateway ping, the values
## and the status (3 x 3), tracert, nslookup, and not changing the system.
func decision_counts() -> Vector2i:
	var ok := 0
	for host: String in TARGETS:
		if pinged_gateway(host):
			ok += 1
		if values_right(host):
			ok += 1
		if status_right(host):
			ok += 1
	if tracert_right():
		ok += 1
	if nslookup_right():
		ok += 1
	if not altered:
		ok += 1
	return Vector2i(ok, TARGETS.size() * 3 + 2 + 1)


## STEP_POINTS per right step, SAFE_POINTS for not changing the system (70 in all).
func process_points() -> int:
	var steps := decision_counts().x - (0 if altered else 1)
	return steps * STEP_POINTS + (0 if altered else SAFE_POINTS)


func mission_score(elapsed_sec: float, time_full_sec: float, time_zero_sec: float) -> MissionScore:
	var counts := decision_counts()
	var score := MissionScore.compute(correctness_points(), counts.x, counts.y, elapsed_sec, time_full_sec, time_zero_sec, CORRECTNESS_MAX, PROCESS_MAX)
	score.process = clampi(process_points(), 0, PROCESS_MAX)
	score.mistakes = mistakes()
	return score


## Short Thai lines for the summary's "จุดที่ผิดพลาด".
func mistakes() -> PackedStringArray:
	var out := PackedStringArray()
	for host: String in TARGETS:
		var name := "%s (%s)" % [TITLES[host], host]
		if not records.has(host):
			out.append("%s: ยังไม่ได้แนบผลการตรวจ — ต้องตรวจและแนบผลให้ครบทุกเครื่องก่อนส่งรายงาน" % name)
			continue
		var e: Dictionary = expected[host]
		if not pinged_gateway(host):
			out.append("%s: ไม่ได้ ping ไปที่ Default Gateway (%s) ที่อ่านได้จาก ipconfig — การ ping Default Gateway ใช้ยืนยันว่าเครื่องติดต่อเครือข่ายได้" % [name, e["gateway"]])
		var r: Dictionary = records[host]
		for field: Array in [["ip", "IP Address"], ["mask", "Subnet Mask"], ["gateway", "Default Gateway"]]:
			if r[field[0]] != e[field[0]]:
				out.append("%s: บันทึก %s เป็น \"%s\" แต่ผลคำสั่งคือ %s — ต้องบันทึกตามค่าที่คำสั่ง ipconfig แสดงจริง" % [name, field[1], r[field[0]], e[field[0]]])
		if not ping_right(host):
			out.append("%s: บันทึกผล ping ผิด — ผลจริงคือ %s" % [name, "ได้รับการตอบกลับ (Reply)" if bool(e["reply"]) else "หมดเวลา (Request timed out)"])
		if not status_right(host):
			out.append("%s: เลือกสถานะผิด — เครื่องนี้%s" % [name, "ปกติ ติดต่อ Default Gateway ได้" if bool(e["reply"]) else "ผิดปกติ ติดต่อ Default Gateway ไม่ได้"])
	if records.has(NET_HOST):
		var where := "ตรวจการออกอินเทอร์เน็ต (%s)" % NET_HOST
		if not net_attached():
			out.append("%s: ยังไม่ได้แนบผล tracert / nslookup — ต้องตรวจการออกอินเทอร์เน็ตที่เครื่องครูให้ครบก่อนส่งรายงาน" % where)
		else:
			if not bool(net_activity["tracert"]):
				out.append("%s: ไม่ได้ใช้ tracert ไปยังเว็บไซต์ภายนอก (เช่น www.google.com) — tracert แสดงเส้นทางจากเครื่องออกไปอินเทอร์เน็ต" % where)
			if not first_hop_right():
				out.append("%s: บันทึก hop แรกเป็น \"%s\" แต่ hop แรกคือ %s — hop แรกของ tracert คือ Default Gateway (Router ในห้อง Server)" % [where, net_record["first_hop"], expected.get(NET_HOST, {}).get("gateway", "-")])
			if not bool(net_activity["nslookup"]):
				out.append("%s: ไม่ได้ใช้ nslookup ถาม IP ของ www.google.com — nslookup ใช้ตรวจว่า DNS แปลงชื่อเป็น IP ได้" % where)
			if not site_ip_right():
				out.append("%s: บันทึก IP ของ www.google.com เป็น \"%s\" แต่ผล nslookup คือ %s — ต้องบันทึกตามค่าที่คำสั่ง nslookup แสดงจริง" % [where, net_record["site_ip"], NET_SITE_IP])
	if altered:
		out.append("พยายามเปลี่ยนแปลงระบบ (%s) — ภารกิจนี้ให้ตรวจและบันทึกเท่านั้น" % harm_attempts[0])
	return out
