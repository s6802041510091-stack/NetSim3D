class_name Mission04State
extends RefCounted

## What the player did in Mission 4 and the score (ภารกิจ/ด่าน_04/README.md,
## agreed 2026-11-12; the Command Prompt check first, advisor 2026-11-30):
##   correctness 30: the diagnosis — "replace the NIC" on the 1st choice 30,
##                   on the 2nd 15, later 0 (the player may choose again)
##   process 50:     6 decisions, the first answer counts (50 x right / 6):
##                   what ipconfig + Device Manager show (the card itself, not
##                   its driver), tool (LAN Cable Tester), tester verdict
##                   (cable OK), swap-test conclusion (cable + switch port
##                   OK), spare part (the NIC), ping target after the fix
##                   (the Default Gateway)
##   time 20:        measured for real

const TOOL_RIGHT := "cable_tester"
const PART_RIGHT := "nic"
const FIX_RIGHT := "replace_nic"
const VERDICT_RIGHT := "cable_ok"
const SWAP_RIGHT := "nic_suspect"
const DIAGNOSE_RIGHT := "nic_hardware"

## What the Command Prompt check shows (ipconfig lists no adapter, Device
## Manager has no Network adapters): id -> [text, hint when chosen wrong].
## Each hint says how that cause would look instead.
const DIAGNOSES := {
	"nic_hardware": ["Windows มองไม่เห็นการ์ดเลย น่าจะเสียที่ตัวการ์ด (ฮาร์ดแวร์)", ""],
	"nic_driver": ["การ์ดยังอยู่ แต่ Driver มีปัญหา ต้องติดตั้ง Driver ใหม่", "ถ้า Driver มีปัญหา Device Manager จะยังแสดงการ์ดเครือข่าย พร้อมเครื่องหมาย ! สีเหลือง แต่เครื่องนี้ไม่พบการ์ดเลย"],
	"cable": ["สาย LAN หลุดหรือเสีย เครื่องจึงไม่มีสัญญาณเครือข่าย", "ถ้าสาย LAN หลุด ipconfig จะยังแสดง Ethernet adapter และบอกว่า Media disconnected"],
	"ip_address": ["เครื่องไม่ได้รับ IP Address จาก Router ในเครือข่าย", "ถ้าเป็นเรื่อง IP Address ipconfig จะยังแสดง Ethernet adapter ของการ์ด แต่ไม่มี IP ที่ใช้งานได้"],
}

## Options of the analysis question: id -> [text, hint when chosen wrong].
const FIXES := {
	"new_cable": ["เปลี่ยนสาย LAN เส้นใหม่", "ผลจาก LAN Cable Tester บอกอะไรเกี่ยวกับสายเส้นนี้"],
	"restart_network": ["Restart Router และ Switched Hub", "ลองพิจารณาว่าคอมพิวเตอร์เครื่องอื่นได้รับผลกระทบด้วยหรือไม่"],
	"other_switch_port": ["ย้ายไปเสียบพอร์ตอื่นบน Switched Hub", "เมื่อนำสายเส้นเดิมไปต่อกับคอมพิวเตอร์อีกเครื่อง ผลเป็นอย่างไร"],
	"update_driver": ["ติดตั้ง Driver ของการ์ดเครือข่ายใหม่", "Device Manager ไม่พบการ์ดเครือข่ายเลย Windows จึงติดตั้ง Driver ให้อุปกรณ์ที่มองไม่เห็นไม่ได้"],
	"reinstall_windows": ["ติดตั้ง Windows ใหม่", "ลองพิจารณาก่อนว่าปัญหาเกิดในระดับซอฟต์แวร์ หรือระดับการเชื่อมต่อทางกายภาพ"],
	"replace_nic": ["ทดลองเปลี่ยน Network Interface Card (NIC) ด้วยอุปกรณ์สำรอง", ""],
}

## The Command Prompt check at her PC, before touching any hardware.
var checked_ipconfig := false
var checked_device_manager := false
## First answers (one each). "" = not answered yet.
var diagnose_first := ""
var tool_first := ""
var verdict_first := ""
var swap_first := ""
var part_first := ""
## Every analysis choice in order (the last one is the right one).
var fix_choices := PackedStringArray()
## The first ping after the fix: what the player typed, and whether it was
## the computer's Default Gateway.
var ping_target := ""
var ping_right := false
## Checks done after the fix.
var verified_ping := false
var verified_web := false


func cmd_checked() -> bool:
	return checked_ipconfig and checked_device_manager


func note_diagnose(id: String) -> void:
	if diagnose_first == "":
		diagnose_first = id


func note_tool(id: String) -> void:
	if tool_first == "":
		tool_first = id


func note_verdict(id: String) -> void:
	if verdict_first == "":
		verdict_first = id


func note_swap(id: String) -> void:
	if swap_first == "":
		swap_first = id


func note_part(id: String) -> void:
	if part_first == "":
		part_first = id


## Returns true when `id` is the right fix.
func note_fix(id: String) -> bool:
	fix_choices.append(id)
	return id == FIX_RIGHT


func fix_found() -> bool:
	return FIX_RIGHT in fix_choices


## A finished ping after the fix. The first one decides the process point.
func note_ping(target: String, gateway: String, replies: int) -> void:
	if ping_target == "":
		ping_target = target.strip_edges()
		ping_right = ping_target == gateway
	if target.strip_edges() == gateway and replies > 0:
		verified_ping = true


func correctness_points() -> int:
	var index := fix_choices.find(FIX_RIGHT)
	match index:
		0:
			return 30
		1:
			return 15
	return 0


func decision_counts() -> Vector2i:
	var ok := 0
	ok += int(diagnose_first == DIAGNOSE_RIGHT)
	ok += int(tool_first == TOOL_RIGHT)
	ok += int(verdict_first == VERDICT_RIGHT)
	ok += int(swap_first == SWAP_RIGHT)
	ok += int(part_first == PART_RIGHT)
	ok += int(ping_right)
	return Vector2i(ok, 6)


func mission_score(elapsed_sec: float, time_full_sec: float, time_zero_sec: float) -> MissionScore:
	var counts := decision_counts()
	var score := MissionScore.compute(correctness_points(), counts.x, counts.y, elapsed_sec, time_full_sec, time_zero_sec)
	score.mistakes = mistakes()
	return score


## Short Thai lines for the summary's "จุดที่ผิดพลาด".
func mistakes() -> PackedStringArray:
	var out := PackedStringArray()
	if diagnose_first != "" and diagnose_first != DIAGNOSE_RIGHT:
		out.append("สรุปผลจาก ipconfig และ Device Manager ผิดในครั้งแรก (%s) — ipconfig ไม่แสดง Ethernet adapter และ Device Manager ไม่พบการ์ดเครือข่าย แปลว่า Windows มองไม่เห็นตัวการ์ด ปัญหาอยู่ที่ฮาร์ดแวร์ ไม่ใช่ Driver" % String(DIAGNOSES.get(diagnose_first, [diagnose_first])[0]))
	if tool_first != "" and tool_first != TOOL_RIGHT:
		out.append("เลือกเครื่องมือตรวจสายผิดในครั้งแรก — การตรวจว่าสาย LAN ส่งสัญญาณได้ครบต้องใช้ LAN Cable Tester")
	if verdict_first != "" and verdict_first != VERDICT_RIGHT:
		out.append("อ่านผล LAN Cable Tester ผิด — ไฟตัวแม่และตัวลูกติดตรงกันครบ 1–8 แปลว่าสายใช้งานได้")
	if swap_first != "" and swap_first != SWAP_RIGHT:
		out.append("สรุปผลการทดลองสลับสายผิด — เครื่องอื่นใช้สายเส้นเดิมได้ แปลว่าสายและพอร์ตปกติ ปัญหาอยู่ที่เครื่องครู")
	var wrong := PackedStringArray()
	for id in fix_choices:
		if id != FIX_RIGHT:
			wrong.append(String(FIXES[id][0]))
	if not wrong.is_empty():
		out.append("เลือกวิธีแก้ไขที่ไม่สอดคล้องกับหลักฐานก่อน: %s — หลักฐานชี้ว่าสายและพอร์ตปกติ ปัญหาอยู่ที่การ์ดเครือข่ายของเครื่องครู" % ", ".join(wrong))
	if part_first != "" and part_first != PART_RIGHT:
		out.append("หยิบอะไหล่ผิดในครั้งแรก — อุปกรณ์ที่ต้องเปลี่ยนคือ Network Interface Card (NIC)")
	if ping_target != "" and not ping_right:
		out.append("ทดสอบหลังแก้ไขด้วยการ ping \"%s\" — ควร ping ไปที่ Default Gateway ของเครื่อง" % ping_target)
	return out
