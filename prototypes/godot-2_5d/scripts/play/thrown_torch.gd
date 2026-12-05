class_name ThrownTorch
extends CharacterBody2D
## A thrown torch: a small ball with velocity and gravity. It turns in flight, lands on a floor, burns, fades out.
## Hurts what is in group "enemy" during the whole flight (take_hit(damage, ignites)) and lights what is in group
## "ignitable" (ignite()), also while it burns. Drawing is ThrowsView's job; position is the stem centre.

signal hit_enemy(enemy: Node, damage: int, ignites: bool)
signal touched_down   # lands on a floor and starts to burn

const DAMAGE := 2
const RADIUS := 8.0       # the stem centre rests this high above a floor (as TorchPath.LAND)
const SENSE_RADIUS := 16.0
const REST_DEG := 70.0    # resting angle of the stem, the flame stays upright (TorchPath: 790 deg = 70 deg)
const SETTLE_S := 0.3
const BOUNCE_PX := 9.0    # visual hop while the angle settles (as TorchPath.BOUNCE)
const WALL_KEEP := -0.1   # share of the horizontal speed kept (and reversed) when a wall stops the flight

static var _landed_count := 0

var facing := 1
var origin := Vector2.ZERO   # where it left the hand
var angle := 0.0           # stem angle drawn, radians clockwise on screen (mirrored by facing)
var landed := false
var burning := false       # landed and not put out
var burn_left := Throws.TORCH_BURN_S
var landed_seq := 0        # 1, 2, ... in landing order
var fade := 1.0
var _settle_t := 0.0
var _settle_from := 0.0
var _hit: Array[Node] = []
var _lit: Array[Node] = []
var _crackle: AudioStreamPlayer

## hero: the thrower, ignored by the collision.
static func launch(from: Vector2, face: int, hero: CollisionObject2D) -> ThrownTorch:
	var t := ThrownTorch.new()
	t.facing = face
	t.position = from
	t.origin = from
	t.velocity = Throws.torch_velocity(face)
	if hero != null:
		t.add_collision_exception_with(hero)
	return t

func _ready() -> void:
	collision_layer = 0
	collision_mask = Throws.TERRAIN_LAYER
	var cs := CollisionShape2D.new()
	var ball := CircleShape2D.new()
	ball.radius = RADIUS
	cs.shape = ball
	add_child(cs)
	var sense := Area2D.new()
	sense.collision_layer = 0
	sense.collision_mask = Throws.ENEMY_LAYER | Throws.IGNITABLE_LAYER
	sense.monitorable = false
	var ss := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = SENSE_RADIUS
	ss.shape = circle
	sense.add_child(ss)
	sense.area_entered.connect(_touch)
	sense.body_entered.connect(_touch)
	add_child(sense)

func _physics_process(delta: float) -> void:
	if landed:
		_burn(delta)
		return
	velocity.y += Throws.torch_gravity() * delta
	angle += deg_to_rad(Throws.TORCH_SPIN_DEG_S) * facing * delta
	var col := move_and_collide(velocity * delta)
	if col != null:
		var n := col.get_normal()
		if n.y < -0.7:
			_land()
		elif absf(n.x) > 0.7:
			velocity.x *= WALL_KEEP
		else:
			velocity.y = 0.0
	if position.y > Floors.DEATH_Y:
		queue_free()

func _land() -> void:
	landed = true
	burning = true
	velocity = Vector2.ZERO
	_settle_from = angle
	_landed_count += 1
	landed_seq = _landed_count
	add_to_group(&"burning_torch")
	_crackle = Sfx.loop(self, "torch_crackle", 0.0)
	touched_down.emit()
	var alive: Array[ThrownTorch] = []
	for n in get_tree().get_nodes_in_group(&"burning_torch"):
		var t := n as ThrownTorch
		if t.burning:
			alive.append(t)
	alive.sort_custom(func(a: ThrownTorch, b: ThrownTorch) -> bool: return a.landed_seq < b.landed_seq)
	while alive.size() > Throws.TORCH_MAX_BURNING:
		alive.pop_front().extinguish()

## Puts the torch out: it fades over FADE_S and is removed.
func extinguish() -> void:
	burning = false
	burn_left = minf(burn_left, Throws.FADE_S)

func _burn(delta: float) -> void:
	_settle_t += delta
	var u := clampf(_settle_t / SETTLE_S, 0.0, 1.0)
	var target := deg_to_rad(REST_DEG) * facing
	var from := wrapf(_settle_from, -PI, PI)
	angle = from + wrapf(target - from, -PI, PI) * (u * u * (3.0 - 2.0 * u)) + deg_to_rad(TorchPath.WOBBLE_DEG) * facing * sin(u * PI)
	burn_left -= delta
	if burning and burn_left <= Throws.FADE_S:
		burning = false
	fade = clampf(burn_left / Throws.FADE_S, 0.0, 1.0)
	_crackle.volume_linear = Sfx.CRACKLE_GAIN * fade * _crackle_distance_gain()
	if burn_left <= 0.0:
		queue_free()

func _crackle_distance_gain() -> float:
	var world := get_parent() as PlayWorld
	return Sfx.gain_for(world.screen_offset(position)) if world != null else 1.0

## Stem centre as drawn: the landed torch hops a little while it settles.
func draw_position() -> Vector2:
	if not landed:
		return position
	var u := clampf(_settle_t / SETTLE_S, 0.0, 1.0)
	return position - Vector2(0.0, BOUNCE_PX * 4.0 * u * (1.0 - u))

func _touch(n: Node) -> void:
	var target := Throws.resolve(n, &"ignitable")
	if target != null and not target in _lit:
		_lit.append(target)
		if target.has_method("ignite"):
			target.call("ignite")
	if landed:
		return
	var enemy := Throws.resolve(n, &"enemy")
	if enemy != null and not enemy in _hit:
		_hit.append(enemy)
		if enemy.has_method("take_hit"):
			enemy.call("take_hit", DAMAGE, true)
		hit_enemy.emit(enemy, DAMAGE, true)
