class_name Floors
extends RefCounted
## Floor and wall line segments of the invisible 2D play space (play-plane pixels).

const DEATH_Y := 1180.0
const AREA_W := 3840.0

static func load_file(path: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("Cannot read " + path)
		return out
	var data = JSON.parse_string(f.get_as_text())
	if not data is Array:
		push_error("Bad floor file " + path)
		return out
	for e in data:
		out.append({
			"id": str(e["id"]),
			"a": Vector2(e["a"][0], e["a"][1]),
			"b": Vector2(e["b"][0], e["b"][1]),
			"one_way": bool(e.get("one_way", false)),
			"kind": str(e.get("kind", "floor")),
		})
	return out

## One StaticBody2D per segment; the body carries the segment id as meta "floor_id".
static func build(parent: Node2D, segs: Array[Dictionary]) -> void:
	for s in segs:
		var body := StaticBody2D.new()
		body.name = "Seg_" + s["id"]
		body.set_meta("floor_id", s["id"])
		body.set_meta("one_way", s["one_way"])
		var shape := SegmentShape2D.new()
		shape.a = s["a"]
		shape.b = s["b"]
		var cs := CollisionShape2D.new()
		cs.shape = shape
		cs.one_way_collision = s["one_way"]
		body.add_child(cs)
		parent.add_child(body)
