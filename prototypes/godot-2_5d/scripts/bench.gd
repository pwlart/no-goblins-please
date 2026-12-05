class_name Bench
extends RefCounted
## Frame-time statistics of a benchmark run.

## avg_ms, p95_ms (nearest rank: sorted, index ceil(0.95 * n) - 1), fps_avg (1000 / avg_ms) and frames.
static func stats(frame_ms: PackedFloat32Array) -> Dictionary:
	var n := frame_ms.size()
	if n == 0:
		return {"avg_ms": 0.0, "p95_ms": 0.0, "fps_avg": 0.0, "frames": 0}
	var sorted := frame_ms.duplicate()
	sorted.sort()
	var sum := 0.0
	for v in frame_ms:
		sum += v
	var avg := sum / n
	return {
		"avg_ms": avg,
		"p95_ms": sorted[int(ceil(0.95 * n)) - 1],
		"fps_avg": 1000.0 / avg if avg > 0.0 else 0.0,
		"frames": n,
	}

## Passes of the exported run (started with -- bench=1 or, on macOS, --args ++ bench=1): a 1920x1080 window, then fullscreen at the native resolution.
const EXPORT_MODES := ["windowed", "fullscreen"]

## With, then without volumetric fog; every pass runs both.
const FOG_RUNS := [true, false]

## Pass mode of benchmark run `run` (0-based) for the given list of passes.
static func mode_for(run: int, modes: Array) -> String:
	return modes[run / FOG_RUNS.size()]

## Fog setting of benchmark run `run`.
static func fog_for(run: int) -> bool:
	return FOG_RUNS[run % FOG_RUNS.size()]

## Number of runs for the given list of passes.
static func run_count(modes: Array) -> int:
	return modes.size() * FOG_RUNS.size()

## All runs of a benchmark: the pan passes, then one demo run (windowed, fog on, weather on).
static func total_runs(modes: Array) -> int:
	return run_count(modes) + 1

## "pan" for the camera pan runs, "demo" for the last run, where the scripted demo plays.
static func kind_for(run: int, modes: Array) -> String:
	return "demo" if run >= run_count(modes) else "pan"

## Window mode of run `run`: the demo runs in the 1920x1080 window.
static func mode_for_run(run: int, modes: Array) -> String:
	return "windowed" if kind_for(run, modes) == "demo" else mode_for(run, modes)

## Fog setting of run `run`: the demo runs with fog.
static func fog_for_run(run: int, modes: Array) -> bool:
	return true if kind_for(run, modes) == "demo" else fog_for(run)

## A tick counts as a frame only if the engine drew a new frame since the last tick.
static func frame_drawn(drawn_now: int, drawn_last: int) -> bool:
	return drawn_now > drawn_last

## One bench.txt line: render resolution (viewport pixels), fog, frame statistics, the display scale, the pass mode and the run kind (pan|demo).
## The GPU name contains spaces, so it comes after the fixed fields; valid=0 marks a run that lost focus, was minimized or could not draw.
static func line(render_px: Vector2i, fog: bool, s: Dictionary, display_scale: float, mode: String, gpu: String, valid: bool = true, run: String = "pan") -> String:
	return "%dx%d fog=%s avg_ms=%.2f p95_ms=%.2f fps_avg=%.1f frames=%d scale=%.2f mode=%s run=%s gpu=%s valid=%d" % [
		render_px.x, render_px.y, "on" if fog else "off",
		s["avg_ms"], s["p95_ms"], s["fps_avg"], s["frames"], display_scale, mode, run, gpu, 1 if valid else 0]

## Escape quits the app in every mode.
static func is_quit_key(keycode: Key) -> bool:
	return keycode == KEY_ESCAPE

## Result lines as shown on screen after the last run, with the quit hint underneath.
static func finished_text(result_lines: String) -> String:
	return result_lines + "\n\nPress Esc to quit"
