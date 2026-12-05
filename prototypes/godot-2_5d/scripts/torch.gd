class_name Torch
extends Node3D
## A thrown torch: the shared TorchVisual placed from TorchPath, so the throw depends only on t.

var visual: TorchVisual
var t := 0.0

func _ready() -> void:
	visual = TorchVisual.new()
	add_child(visual)
	set_time(t)

func set_time(time: float) -> void:
	t = time
	if visual == null:
		return
	var p := TorchPath.pose(t)
	visual.place(p.pos, p.angle, t, 0.0)
