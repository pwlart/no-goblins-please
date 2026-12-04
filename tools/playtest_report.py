"""Summarise an optional No Goblins Please playtest log without sending it anywhere."""
import argparse
import json
import re
import sys
from pathlib import Path


def integer(row, key):
    value = row[key]
    if type(value) is not int or value < 0:
        raise ValueError(f"invalid {key}")
    return value


def boolean(row, key):
    value = row[key]
    if type(value) is not bool:
        raise ValueError(f"invalid {key}")
    return value


def weapon(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", value):
        raise ValueError("invalid weapon name")
    return value


class Run:
    def __init__(self, number, level=None):
        self.number, self.level = number, level
        self.frames = self.inputs = self.deaths = self.breaks = 0
        self.tick = self.score = self.lives = self.top = None
        self.previous_y = self.position = self.first_hit = self.first_death = None
        self.inventory = self.knives_pickup = None
        self.swaps = 0

    def frame(self, row):
        tick, actions = integer(row, "tick"), integer(row, "actions")
        if actions > 255 or (self.tick is not None and tick <= self.tick):
            raise ValueError("invalid tick or action mask")
        hero = row["hero"]
        climbing, grounded = boolean(hero, "climbing"), boolean(hero, "grounded")
        x, y = hero["x"], hero["y"]
        if (not all(type(v) is int and -(1 << 31) <= v < (1 << 31) for v in (x, y))
                or not isinstance(row["events"], list)):
            raise ValueError("invalid hero or events")
        # A continuous upward climb that stands on the top surface. Jumping off
        # and letting go part-way up must not count as reaching the top.
        if (self.level in ("gate-ladder", "gate-knives") and self.top is None and self.previous_y is not None
                and self.tick == tick - 1 and not climbing and grounded and y <= self.previous_y
                and actions & (4 | 8 | 16) == 4 and row["mode"] == "play"):
            self.top = tick
        slots = row.get("inventory")
        if "inventory" in row:
            if not isinstance(slots, dict):
                raise ValueError("invalid weapon slots")
            slots = (weapon(slots["active"]), None if slots["spare"] is None else weapon(slots["spare"]))
            if self.inventory and self.tick == tick - 1:
                if ("pickup" in row["events"] and self.knives_pickup is None
                        and "knives" not in self.inventory and slots[0] == "knives"):
                    self.knives_pickup = tick
                if "swap" in row["events"] and slots == self.inventory[::-1] and slots != self.inventory:
                    self.swaps += 1
        self.inventory = slots
        self.previous_y = y if climbing else None
        self.frames += 1
        self.tick, self.score, self.lives = tick, integer(row, "score"), row["lives"]
        if type(self.lives) is not int:
            raise ValueError("invalid lives")
        self.position = (x / 256, y / 256)
        if "armourBreak" in row["events"] and self.first_hit is None:
            self.first_hit = tick
        if "death" in row["events"] and self.first_death is None:
            self.first_death = tick
        self.deaths += row["events"].count("death")
        self.breaks += row["events"].count("armourBreak")

    def show(self):
        title = json.dumps(self.level, ensure_ascii=True) if self.level else "unknown room"
        tail = (f" at ({self.position[0]:g}, {self.position[1]:g}) px, score {self.score}, lives {self.lives}"
                if self.frames else "")
        print(f"Run {self.number} · {title} · {self.frames} frames, {self.inputs} inputs, "
              f"last tick {self.tick if self.tick is not None else 'unobserved'}{tail}")
        if self.level in ("gate-ladder", "gate-knives"):
            print(f"  Ladder top reached on tick {self.top}." if self.top is not None else
                  "  Ladder top was not observed.")
        if self.level == "gate-knives" or self.inventory is not None:
            if self.knives_pickup is not None:
                print(f"  Knives picked up on tick {self.knives_pickup}.")
            if self.inventory is not None:
                active, spare = self.inventory
                print(f"  Last inventory has active {active}, spare {spare or 'empty'}. "
                      f"{self.swaps} weapon swap{'s' if self.swaps != 1 else ''} observed.")
            else:
                print("  Inventory was not recorded on the last observed tick.")
        if self.breaks:
            print(f"  Armour breaks {self.breaks}, first on tick {self.first_hit}.")
        if self.deaths:
            print(f"  Deaths {self.deaths}, first on tick {self.first_death}.")


def report(stream):
    run, previous, count, end = None, -1, 0, None
    tick_gaps = False
    while True:
        line = stream.readline(1024 * 1024 + 1)
        if not line:
            break
        if len(line) > 1024 * 1024:
            raise ValueError("record exceeds the size limit")
        row = json.loads(line.decode("utf-8"))
        if not isinstance(row, dict):
            raise ValueError("expected an object per line")
        kind, seq = row["type"], integer(row, "seq")
        if end is not None or seq <= previous:
            raise ValueError("duplicate or out-of-order record")
        if previous == -1:
            if kind != "session" or seq != 0 or integer(row, "schema") != 1:
                raise ValueError("expected a schema 1 session header")
            if (integer(row, "unitsPerPixel") != 256 or integer(row, "tickRate") != 60
                    or not isinstance(row["revision"], str)):
                raise ValueError("invalid units, timing or build revision")
            print("Build " + json.dumps(row["revision"], ensure_ascii=True))
        elif kind == "end":
            end = row
        elif kind in ("run", "frame", "input", "control"):
            count += 1
            n = integer(row, "run")
            if n < 1:
                raise ValueError("invalid run number")
            if run is None or n != run.number:
                if run:
                    if n < run.number:
                        raise ValueError("out-of-order run")
                    run.show()
                run = Run(n)
            if seq > previous + 1:
                run.previous_y = run.inventory = None
            if kind == "run":
                if run.level is not None or run.frames:
                    raise ValueError("duplicate run header")
                run.level = row["level"]
                if not isinstance(run.level, str):
                    raise ValueError("invalid level")
            elif kind == "frame":
                tick = integer(row, "tick")
                if tick != (run.tick or 0) + 1 or run.level is None:
                    tick_gaps = True
                run.frame(row)
            elif kind == "input":
                run.inputs += 1
        else:
            raise ValueError("unknown record type")
        previous = seq
    if run:
        run.show()
    if end is None:
        print("Incomplete capture. The end record is missing.")
        return 1
    attempted, written = integer(end, "attempted"), integer(end, "written")
    dropped, truncated = integer(end, "dropped"), integer(end, "truncated")
    if previous != attempted + 1 or written != count or written + dropped != attempted:
        raise ValueError("end counts do not match the records")
    if not boolean(end, "complete") or dropped or truncated or tick_gaps:
        print(f"Incomplete capture. Dropped records {dropped}, truncated snapshots {truncated}.")
        return 1
    print("Capture complete.")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log", type=Path)
    args = parser.parse_args()
    try:
        with args.log.open("rb") as stream:
            return report(stream)
    except (OSError, ValueError, UnicodeError, KeyError, TypeError, RecursionError) as error:
        print(f"Cannot read playtest log ({type(error).__name__}). Check the file and schema.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
