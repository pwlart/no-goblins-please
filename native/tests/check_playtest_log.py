"""Check an installed desktop playtest, its recorder and the offline report."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

REPORT = Path(__file__).resolve().parents[2] / "tools/playtest_report.py"


def execute(*args, cwd=None):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True, timeout=45)


def records(path):
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]


class PlaytestLog(unittest.TestCase):
    def ok(self, *args, cwd=None):
        result = execute(*args, cwd=cwd)
        self.assertEqual(result.returncode, 0, result.stderr)
        return result.stdout

    def test_opt_in_and_matching_engine_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            self.ok(ROOM, "--smoke-ladder", cwd=tmp)
            self.assertEqual(list(directory.iterdir()), [], "logging must default to off")
            path = directory / "session.jsonl"
            self.ok(ROOM, "--playtest-log", path, "--smoke-ladder", cwd=tmp)
            rows = records(path)
            header, end = rows[0], rows[-1]
            self.assertEqual([header["type"], header["schema"], header["tickRate"],
                              header["unitsPerPixel"]], ["session", 1, 60, 256])
            self.assertEqual([r["seq"] for r in rows], list(range(len(rows))))
            self.assertEqual(end["type"], "end")
            self.assertTrue(end["complete"])
            self.assertEqual([end[k] for k in ("attempted", "written", "dropped", "truncated")],
                             [len(rows) - 2, len(rows) - 2, 0, 0])
            runs = [r for r in rows if r["type"] == "run"]
            self.assertEqual([(r["level"], r["start"], r["seed"], r["jumpMode"]) for r in runs],
                             [("gate-ladder", None, 1, "fixed")])
            inputs = [r for r in rows if r["type"] == "input"]
            self.assertTrue(inputs)
            # Reconstruct the recorded bot's action bits independently from its physical key edges.
            bits = {"left": 1, "right": 2, "up": 4, "down": 8, "space": 16, "j": 32}
            held, latched, tick = 0, 0, 0
            for r in rows:
                if r["type"] == "input":
                    self.assertEqual((r["device"], r["tick"]), ("keyboard", tick))
                    bit, down = bits[r["binding"]], r["value"]
                    self.assertIn(down, (0, 1))
                    self.assertNotEqual(bool(held & bit), bool(down))
                    held = (held | bit) if down else (held & ~bit)
                    if down:
                        latched |= bit & (16 | 32)
                elif r["type"] == "frame":
                    self.assertEqual(r["actions"], held | latched)
                    latched = 0
                    tick = r["tick"]
            self.assertNotIn(str(directory).encode(), path.read_bytes())

            sample = REPLAYS / "gate-ladder-bot.json"
            trace = self.ok(REPLAY, "--trace", LEVELS / "gate-ladder.txt", sample)
            original = [json.loads(line) for line in trace.splitlines()]
            masks = [a for a, n in json.loads(sample.read_text())["inputs"] for _ in range(n)]
            frames = [r for r in rows if r["type"] == "frame"]
            self.assertEqual([r["actions"] for r in frames], masks)
            self.assertEqual(len(frames), len(original))
            for r, ref in zip(frames, original):
                self.assertEqual((r["run"], r["tick"]), (1, ref["tick"]))
                for key in ("x", "y", "grounded"):
                    self.assertEqual(r["hero"][key], ref["hero"][key])
                for name, fields, source in (
                    ("spears", ("x", "y", "stuck"), ref["spears"]),
                    ("enemies", ("x", "y", "dir", "riseTicks", "spawner"), ref["encounter"]["enemies"]),
                ):
                    self.assertEqual([[entity[k] for k in fields] for entity in r[name]],
                                     [[entity[k] for k in fields] for entity in source])
                self.assertEqual(r["events"], ref["events"])
                for key in ("score", "lives", "hitStop"):
                    self.assertEqual(r[key], ref["encounter"][key])
                self.assertEqual(r["hero"]["armour"], ref["encounter"]["armour"])
            self.assertTrue(frames[918]["hero"]["climbing"])
            self.assertFalse(frames[-1]["hero"]["climbing"])
            self.assertIn("Ladder top reached on tick 998", self.ok(sys.executable, REPORT, path))
            self.assertEqual(list(directory.iterdir()), [path])

    def test_existing_or_unwritable_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            saved = directory / "existing.jsonl"
            saved.write_bytes(b"keep this previous run")
            for path in (saved, directory):
                self.assertNotEqual(execute(ROOM, "--smoke-ladder", "--playtest-log", path).returncode, 0)
            self.assertEqual(saved.read_bytes(), b"keep this previous run")

    def test_report_handles_partial_and_invalid_runs(self):
        header = dict(type="session", schema=1, seq=0, revision="synthetic", tickRate=60, unitsPerPixel=256)
        run = dict(type="run", seq=1, run=1, level="gate-ladder")
        start = dict(type="frame", seq=2, run=1, tick=1, actions=4, score=0, lives=3,
                     hero=dict(x=131584, y=13000, climbing=True, grounded=False), mode="play", events=[])
        top = dict(start, seq=3, tick=2, hero=dict(x=131584, y=12800, climbing=False, grounded=True))
        end = dict(type="end", seq=4, attempted=3, written=3, dropped=0, truncated=0, complete=True)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "report.jsonl"

            def check(data, code):
                path.write_text("".join(json.dumps(r) + "\n" for r in data))
                result = execute(sys.executable, REPORT, path)
                self.assertEqual(result.returncode, code, result.stderr)
                return result.stdout

            self.assertIn("Capture complete", check([header, run, start, top, end], 0))
            self.assertIn("end record is missing", check([header, run, start], 1))
            self.assertIn("not observed", check([header, run, top, dict(end, written=2, dropped=1, complete=False)], 1))
            self.assertIn("not observed", check([header, run, start, dict(top, actions=16), end], 0))
            check([header, run, start, top, dict(end, attempted=199)], 2)
            check([header, run, run], 2)
            check([dict(header, schema=0)], 2)
            check([header, run, dict(start, hero={})], 2)
            path.write_bytes(b'{"type":')
            self.assertEqual(execute(sys.executable, REPORT, path).returncode, 2)

    def test_bounded_queue_and_snapshot(self):
        if not OVERFLOW:
            self.skipTest("optional developer stress helper was not supplied")
        with tempfile.TemporaryDirectory() as tmp:
            queue, snapshot = (Path(tmp) / n for n in ("queue.jsonl", "truncated.jsonl"))
            self.ok(OVERFLOW, queue, snapshot)
            for path in (queue, snapshot):
                rows = records(path)
                seq = [r["seq"] for r in rows]
                end = rows[-1]
                self.assertEqual(seq, sorted(set(seq)))
                self.assertEqual(end["written"], len(rows) - 2)
                self.assertEqual(end["written"] + end["dropped"], end["attempted"])
                self.assertEqual(seq[-1], end["attempted"] + 1)
                self.assertFalse(end["complete"])
                self.assertEqual(execute(sys.executable, REPORT, path).returncode, 1)
            self.assertGreater(records(queue)[-1]["dropped"], 0)
            rows = records(snapshot)
            self.assertNotIn(b"private-example", snapshot.read_bytes())
            self.assertEqual([(r["device"], r["binding"], r["value"]) for r in rows if r["type"] == "input"],
                             [("gamepad", "left-y", -1)])
            self.assertEqual([r["event"] for r in rows if r["type"] == "control"], ["pause"])
            self.assertEqual([r["start"] for r in rows if r["type"] == "run"],
                             [{"tx": 32, "ty": 9, "lives": 3}, None])
            self.assertEqual(rows[-1]["dropped"], 0)
            self.assertGreater(rows[-1]["truncated"], 0)
            last = rows[-2]
            self.assertEqual(len(last["enemies"]) + last["omitted"]["enemies"], 50)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("room", "replay", "levels", "replays"):
        parser.add_argument(name, type=Path)
    parser.add_argument("overflow", nargs="?", type=Path)
    args = parser.parse_args()
    ROOM, REPLAY, LEVELS, REPLAYS = (getattr(args, n).resolve() for n in ("room", "replay", "levels", "replays"))
    OVERFLOW = args.overflow.resolve() if args.overflow else None
    unittest.main(argv=[__file__])
