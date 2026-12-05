class_name Grade
extends RefCounted
## Scene colour grading of the figures: they are painted brighter and warmer than the painted layers, so their albedo
## is multiplied by a factor that follows the music crossfade (monastery at the left end, storm bridge at the right).
##
## Colour space: the figure shader multiplies ALBEDO, which is linear. Two modes of reading the sheet exist (switch farbe=a|b,
## key F2): A reads the sRGB sheet pixels as if they were linear (the old, lifted look), B decodes them to linear first
## (correct). Grade.apply and the shader maths work on whatever values they are given, in the colour space of the sheet
## values of the chosen mode (A: raw sheet values, B: decoded linear values); the factors differ per mode.

const MONASTERY := Color(0.62, 0.68, 0.92)   # mode A
const STORM := Color(0.54, 0.61, 0.90)       # mode A
const MONASTERY_B := Color(0.78, 0.86, 1.15)  # mode B
const STORM_B := Color(0.68, 0.77, 1.12)      # mode B

## true: mode B (sheet decoded from sRGB, default); false: mode A (the old look). Read by all figures.
static var srgb := true

static func mode_from_arg(v: String) -> bool:
	return v.to_lower() != "a"

static func toggle() -> void:
	srgb = not srgb

static func label() -> String:
	return "Farbe B" if srgb else "Farbe A"

## Albedo factor of mode A at a camera pan (play-plane pixels): linear mix weighted by the storm share of Music.mix.
static func factor(pan_px: float) -> Color:
	return factor_for(pan_px, false)

static func factor_for(pan_px: float, b: bool) -> Color:
	var w := Music.mix(pan_px).y
	return MONASTERY_B.lerp(STORM_B, w) if b else MONASTERY.lerp(STORM, w)

## The factor the figures use now (follows the switch).
static func figure_factor(pan_px: float) -> Color:
	return factor_for(pan_px, srgb)

## Saturation range over which the tint gives way to a plain darkening (a saturated red would turn purple otherwise).
const FLAT_FROM := 0.15
const FLAT_TO := 0.6

## Graded colour of a painted colour: neutral colours are tinted by the factor (per channel), saturated ones are only
## darkened by the factor's luminance so their hue stays. c is a colour in the working space of the mode (A: raw sheet
## value, B: linear), the result is in the same space. The shader below does the same maths per pixel.
static func apply(c: Color, pan_px: float, b := false) -> Color:
	var f := factor_for(pan_px, b)
	var hi := maxf(c.r, maxf(c.g, c.b))
	var lo := minf(c.r, minf(c.g, c.b))
	var k := smoothstep(FLAT_FROM, FLAT_TO, (hi - lo) / maxf(hi, 0.0001))
	var tinted := Color(c.r * f.r, c.g * f.g, c.b * f.b)
	var flat_f := f.get_luminance()
	var flat := Color(c.r * flat_f, c.g * flat_f, c.b * flat_f)
	return tinted.lerp(flat, k)

## The same maths for the figure shader (shared by hero and toad; the uniform `grade` is the factor).
const SHADER_FUNC := """
vec3 apply_grade(vec3 c, vec3 f) {
	float hi = max(c.r, max(c.g, c.b));
	float lo = min(c.r, min(c.g, c.b));
	float k = smoothstep(%s, %s, (hi - lo) / max(hi, 0.0001));
	float flat_f = dot(f, vec3(0.2126, 0.7152, 0.0722));
	return mix(c * f, c * flat_f, k);
}
""" % [FLAT_FROM, FLAT_TO]
