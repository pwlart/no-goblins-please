class_name Spear
extends Area2D
## A thrown spear: nearly straight flight (a pure function of its age), sticks in floor or wall, fades out, hits one enemy.
## It hurts what is in group "enemy" (take_hit(damage, ignites)) on the enemy layer.

signal hit_enemy(enemy: Node, damage: int, ignites: bool)
signal struck   # the spear bites into floor or wall

const DAMAGE := 1
const LENGTH := 170.0     # px, the sprite
const THICKNESS := 8.0

var origin := Vector2.ZERO
var v0 := Vector2.ZERO
var age := 0.0
var stuck := false
var stuck_left := Throws.SPEAR_STUCK_S
var angle := 0.0          # radians, along the flight direction
var fade := 1.0

static func launch(from: Vector2, facing: int) -> Spear:
	var s := Spear.new()
	s.origin = from
	s.position = from
	s.v0 = Throws.spear_velocity(facing)
	s.angle = s.v0.angle()
	return s

func _ready() -> void:
	collision_layer = 0
	collision_mask = Throws.ENEMY_LAYER
	monitorable = false
	var cs := CollisionShape2D.new()
	var rect := RectangleShape2D.new()
	rect.size = Vector2(LENGTH * 0.5, THICKNESS)
	cs.shape = rect
	add_child(cs)
	rotation = angle
	area_entered.connect(_touch)
	body_entered.connect(_touch)
	add_to_group(&"spear_flying")

func _physics_process(delta: float) -> void:
	if stuck:
		stuck_left -= delta
		fade = clampf(stuck_left / Throws.FADE_S, 0.0, 1.0)
		if stuck_left <= 0.0:
			queue_free()
		return
	age += delta
	var dir := Vector2.from_angle(angle)
	var half := dir * LENGTH * 0.5
	var next := Throws.ballistic(origin, v0, Throws.SPEAR_GRAVITY, age)
	var hit := Throws.terrain_hit(get_world_2d().direct_space_state, position + half, next + half)
	if not hit.is_empty():
		position = hit["position"] - half
		_stick()
		return
	var v := v0 + Vector2(0.0, Throws.SPEAR_GRAVITY * age)
	angle = v.angle()
	rotation = angle
	position = next
	if position.y > Floors.DEATH_Y or position.x < -400.0 or position.x > Floors.AREA_W + 400.0:
		queue_free()

func _stick() -> void:
	stuck = true
	remove_from_group(&"spear_flying")
	struck.emit()

func _touch(n: Node) -> void:
	if stuck:
		return
	var enemy := Throws.resolve(n, &"enemy")
	if enemy == null:
		return
	if enemy.has_method("take_hit"):
		enemy.call("take_hit", DAMAGE, false)
	hit_enemy.emit(enemy, DAMAGE, false)
	remove_from_group(&"spear_flying")
	queue_free()
