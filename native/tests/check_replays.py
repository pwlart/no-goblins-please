"""Exercise the native replay CLI using the browser prototype's input format."""

import argparse
import json
import subprocess
import tempfile
import unittest
from pathlib import Path


FIXTURES = Path(__file__).resolve().parents[2] / "prototypes/first-level/replays"
MAX_SAFE_INTEGER = (1 << 53) - 1


class ReplayCLI(unittest.TestCase):
    def run_cli(self, path, *flags):
        return subprocess.run(
            [self.executable, *flags, path],
            capture_output=True, text=True, timeout=15, check=False,
        )

    def check_summary(self, path, replay, ticks):
        result = self.run_cli(path)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertLess(len(result.stdout), 4096, "summary should stay compact for a long replay")
        self.assertIn(replay["level"], result.stdout)
        self.assertRegex(result.stdout, rf"\b{ticks} ticks?\b")
        self.assertRegex(result.stdout, rf"\bseed {replay['seed']}\b")
        self.assertIn(replay["options"]["jumpMode"], result.stdout)
        if "start" in replay:
            start = replay["start"]
            self.assertIn(f"({start['tx']}, {start['ty']})", result.stdout)
            self.assertRegex(result.stdout, rf"\blives {start['lives']}\b")
        else:
            self.assertNotIn("start (", result.stdout)

    def check_frames(self, path, expected):
        result = self.run_cli(path, "--frames")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.splitlines(), [str(action) for action in expected])

    def test_browser_fixtures(self):
        recordings = sorted(self.fixtures.glob("*.json"))
        self.assertTrue(recordings, "expected stored browser recordings")
        for path in recordings:
            with self.subTest(fixture=path.name):
                replay = json.loads(path.read_text(encoding="utf-8"))
                expected = [bits for bits, count in replay["inputs"] for _ in range(count)]
                self.check_summary(path, replay, len(expected))
                self.check_frames(path, expected)

    def test_air_start_and_empty_frames(self):
        replay = {
            "version": 1, "level": "test-room", "seed": 9,
            "options": {"jumpMode": "air"},
            "start": {"tx": 4, "ty": 2, "lives": 2}, "inputs": [],
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "air replay.json"
            for runs, expected in [
                ([], []), ([[0, 1], [64, 2], [127, 1]], [0, 64, 64, 127]),
                ([[128, 1], [255, 2]], [128, 255, 255]),  # Swap alone and every action together.
            ]:
                with self.subTest(runs=runs):
                    replay["inputs"] = runs
                    path.write_text(json.dumps(replay), encoding="utf-8")
                    self.check_frames(path, expected)
                    self.check_summary(path, replay, len(expected))

    def test_running_jump_trace(self):
        level = FIXTURES.parent / "levels/test-room.txt"
        recording = self.fixtures / "running-jump-throw.json"
        result = self.run_cli(recording, "--trace", level)
        self.assertEqual(result.returncode, 0, result.stderr)
        frames = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual(len(frames), 48)
        events = [(frame["tick"], event) for frame in frames for event in frame["events"]]
        self.assertEqual(events, [(3, "jump"), (3, "throw"), (31, "spearStick"), (38, "land")])
        self.check_rejected(self.fixtures / "full-run.json", "--trace", level)

    def test_verbose_diagnostics_leave_results_unchanged(self):
        recording = self.fixtures / "running-jump-throw.json"
        level = FIXTURES.parent / "levels/test-room.txt"
        for mode, flags in [("summary", ()), ("frames", ("--frames",)), ("trace", ("--trace", level))]:
            with self.subTest(mode=mode):
                quiet = self.run_cli(recording, *flags)
                self.assertEqual(quiet.returncode, 0, quiet.stderr)
                self.assertEqual(quiet.stderr, "")
                if mode == "summary":
                    self.assertEqual(quiet.stdout, "test-room | 48 ticks | seed 1 | jump fixed\n")
                for verbose in ["-v", "--verbose"]:
                    with self.subTest(verbose=verbose):
                        result = self.run_cli(recording, verbose, *flags)
                        self.assertEqual(result.returncode, 0, result.stderr)
                        self.assertEqual(result.stdout, quiet.stdout)
                        self.assertRegex(result.stderr, r"^\[ngp-replay\] \[info\] \S")
                        self.assertNotIn("\x1b", result.stderr)

    def test_cli_help(self):
        result = self.run_cli("--help")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stderr, "")
        for option in ["--frames", "--trace", "--verbose"]:
            self.assertIn(option, result.stdout)
        self.assertNotIn("\x1b", result.stdout)

    def test_cli_error_codes_and_diagnostics(self):
        recording = self.fixtures / "running-jump-throw.json"
        level = FIXTURES.parent / "levels/test-room.txt"
        for path, flags, code in [
            (recording, ("--unknown",), 2),
            (recording, ("--frames", "--trace", level), 2),
            (self.fixtures / "missing-file.json", (), 1),
        ]:
            with self.subTest(path=path, flags=flags):
                result = self.run_cli(path, *flags)
                self.assertEqual(result.returncode, code)
                self.assertEqual(result.stdout, "")
                self.assertRegex(result.stderr, r"^\[ngp-replay\] \[error\] \S")
                self.assertNotIn("\x1b", result.stderr)

    def test_trace_reports_first_tick_after_falling_out_of_empty_room(self):
        # No encounter means no respawn in the replay-only room. Up and Down are legal in mid-air.
        replay = {"version": 1, "level": "pit", "seed": 1,
                  "options": {"jumpMode": "fixed"}, "inputs": [[4, 1], [8, 1], [0, 30]]}
        with tempfile.TemporaryDirectory() as tmp:
            level = Path(tmp) / "pit.txt"
            level.write_text("name: Empty pit\n---\n#...#\n#.P.#\n#...#\n", encoding="utf-8")
            path = Path(tmp) / "fall.json"
            path.write_text(json.dumps(replay), encoding="utf-8")
            result = self.run_cli(path, "--trace", level)
        self.assertEqual(result.returncode, 1)
        frames = [json.loads(line) for line in result.stdout.splitlines()]
        self.assertEqual([frame["tick"] for frame in frames], list(range(1, 21)))
        self.assertEqual(frames[-1]["events"], ["death"])
        self.assertTrue(result.stderr.startswith("[ngp-replay] [error] pit | tick 21 | "))

    def test_numeric_limits_in_summary(self):
        replay = {
            "version": 1, "level": "test-room", "seed": -MAX_SAFE_INTEGER,
            "options": {"jumpMode": "fixed"},
            "start": {"tx": -(1 << 31), "ty": (1 << 31) - 1, "lives": 3},
            "inputs": [[16, MAX_SAFE_INTEGER - 1], [0, 1]],
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "limits.json"
            path.write_text(json.dumps(replay), encoding="utf-8")
            self.check_summary(path, replay, MAX_SAFE_INTEGER)
            for label, change in [
                ("seed above exact range", {"seed": MAX_SAFE_INTEGER + 1}),
                ("seed below exact range", {"seed": -MAX_SAFE_INTEGER - 1}),
                ("start outside int32", {"start": {"tx": 1 << 31, "ty": 2, "lives": 3}}),
                ("single count too large", {"inputs": [[0, MAX_SAFE_INTEGER + 1]]}),
                ("total too large", {"inputs": [[0, MAX_SAFE_INTEGER], [0, 1]]}),
            ]:
                with self.subTest(case=label):
                    path.write_text(json.dumps({**replay, **change}), encoding="utf-8")
                    self.check_rejected(path)

    def check_rejected(self, path, *flags):
        result = self.run_cli(path, *flags)
        self.assertGreater(result.returncode, 0)
        self.assertTrue(result.stderr.strip(), "expected an error message")
        self.assertEqual(result.stdout, "", "invalid input produced partial output")

    def test_invalid_inputs(self):
        valid = {
            "version": 1, "level": "test-room", "seed": 1,
            "options": {"jumpMode": "fixed"}, "inputs": [[16, 1]],
        }
        invalid = {
            "invalid JSON": "{",
            "array at root": "[]",
            "missing inputs": json.dumps({k: v for k, v in valid.items() if k != "inputs"}),
        }
        for label, change in [
            ("unsupported version", {"version": 2}),
            ("unknown mode", {"options": {"jumpMode": "float"}}),
            ("partial start", {"start": {"tx": 1, "ty": 2}}),
            ("non-array inputs", {"inputs": "16"}),
            ("short pair", {"inputs": [[16]]}),
            ("long pair", {"inputs": [[16, 1, 0]]}),
            ("zero count", {"inputs": [[16, 0]]}),
            ("negative count", {"inputs": [[16, -1]]}),
            ("fractional count", {"inputs": [[16, 1.5]]}),
            ("unknown action bit", {"inputs": [[256, 1]]}),
            ("invalid action after valid run", {"inputs": [[16, 3], [256, 2]]}),
        ]:
            invalid[label] = json.dumps({**valid, **change})
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bad.json"
            for label, text in invalid.items():
                path.write_text(text, encoding="utf-8")
                for flags in [(), ("--frames",)]:
                    with self.subTest(case=label, flags=flags):
                        self.check_rejected(path, *flags)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("executable", type=Path)
    parser.add_argument("fixtures", type=Path, nargs="?", default=FIXTURES)
    args = parser.parse_args()
    ReplayCLI.executable = args.executable.resolve()
    ReplayCLI.fixtures = args.fixtures.resolve()
    if not ReplayCLI.executable.is_file():
        parser.exit(1, f"Native replay CLI missing: {ReplayCLI.executable}\n")
    unittest.main(argv=[__file__])
