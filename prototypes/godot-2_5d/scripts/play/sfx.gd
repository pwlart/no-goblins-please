class_name Sfx
extends RefCounted
## Sound effects of the painted world: rendered by tools/render_sfx.sh from audio/sfx-src into audio/sfx/<name>.ogg.
## One-shots play on a voice node that is added to a parent and frees itself; the two loops (torch_crackle, rain) get their own
## looping player from loop(). There is no autoload: callers pass the node the voice should hang on.

const NAMES := ["step", "jump", "land", "spear_throw", "spear_hit", "spear_stick", "torch_throw", "torch_land", "torch_crackle",
	"hero_hurt", "hero_die", "toad_wake", "wing", "toad_dive", "toad_hit", "toad_die", "candle_step", "candle_ignite",
	"candle_die", "thunder_1", "thunder_2", "rain", "bowl_ignite"]
const LOOPS := ["torch_crackle", "rain"]
const DIR := "res://audio/sfx/"
const MAX_VOICES := 24
const FULL_PX := 960.0       # a source within this distance of the screen centre is heard at full volume
const FAR_PX := 2400.0       # from here on only FAR_GAIN is left
const FAR_GAIN := 0.15
const PITCH_JITTER := {&"step": 0.06, &"candle_step": 0.05, &"wing": 0.05, &"spear_hit": 0.04}
const THUNDER_CLOSE := 0.85  # strike strength (0.6..1.0) from which the thunder is the close, cracking one
const RAIN_GAIN := 0.45      # rain loop volume at storm weight 1
const CRACKLE_GAIN := 0.5    # one burning torch, before its distance and fade

## Set by tests: records every name handed to play() in trace.
static var trace_on := false
static var trace: Array[String] = []
## Set by the benchmark: no voice plays and loops stay silent.
static var muted := false
static var _streams := {}

static func path(name: String) -> String:
	return DIR + name + ".ogg"

## The stream of a sound, loaded once; the loops are looped.
static func stream(name: String) -> AudioStreamOggVorbis:
	if not _streams.has(name):
		var s := (load(path(name)) as AudioStreamOggVorbis).duplicate() as AudioStreamOggVorbis
		s.loop = name in LOOPS
		_streams[name] = s
	return _streams[name]

## Volume share for a source at px, its offset from the screen centre in play-plane pixels (Vector2.INF: no position, full).
static func gain_for(px: Vector2) -> float:
	if not px.is_finite():
		return 1.0
	var d := px.length()
	if d <= FULL_PX:
		return 1.0
	return lerpf(1.0, FAR_GAIN, clampf((d - FULL_PX) / (FAR_PX - FULL_PX), 0.0, 1.0))

## Plays a one-shot on a voice under parent; gain scales it further (thunder weight). Does nothing past MAX_VOICES.
static func play(parent: Node, name: String, px: Vector2 = Vector2.INF, gain: float = 1.0) -> void:
	if trace_on:
		trace.append(name)
	if muted or parent == null or not parent.is_inside_tree():
		return
	if parent.get_tree().get_nodes_in_group(&"sfx_voice").size() >= MAX_VOICES:
		return
	var p := AudioStreamPlayer.new()
	p.stream = stream(name)
	p.volume_linear = gain_for(px) * gain
	var jitter: float = PITCH_JITTER.get(StringName(name), 0.0)
	if jitter > 0.0:
		p.pitch_scale = 1.0 + randf_range(-jitter, jitter)
	p.add_to_group(&"sfx_voice")
	p.finished.connect(p.queue_free)
	parent.add_child(p)
	p.play()

## A looping player under parent (torch_crackle, rain), already playing; the caller sets volume_linear over time.
static func loop(parent: Node, name: String, volume: float) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.stream = stream(name)
	p.volume_linear = volume
	parent.add_child(p)
	if not muted:
		p.play()
	return p

static func thunder_name(strength: float) -> String:
	return "thunder_2" if strength >= THUNDER_CLOSE else "thunder_1"

## Lightning.thunder handler: the sound of the strike, as loud as the storm is present at the camera.
static func on_thunder(parent: Node, strength: float, weight: float) -> void:
	play(parent, thunder_name(strength), Vector2.INF, weight)

## Rain loop volume for a storm weight.
static func rain_gain(weight: float) -> float:
	return RAIN_GAIN * clampf(weight, 0.0, 1.0)

## Sound a toad state starts with ("" = none); the wing beat is its own cue.
static func toad_cue(state: StringName) -> String:
	return {&"wake": "toad_wake", &"dive": "toad_dive", &"hurt": "toad_hit", &"dead": "toad_die"}.get(state, "")

static func candle_cue(state: StringName) -> String:
	return {&"burning": "candle_ignite", &"dead": "candle_die"}.get(state, "")
