#!/usr/bin/env python3
"""Build the Vesper sampler from MAM's portable DSP sources and render a fresh WAV bank."""
import argparse
import os
from pathlib import Path
import subprocess
import tempfile
import wave

PIN = "655647d867c974477fefe0acd4fb8b6dfd3614a1"
SOURCE = Path(__file__).with_name("sfx.cpp")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mam", type=Path, help="MAM checkout")
    parser.add_argument("output", type=Path, help="new directory for the lossless mono WAVs")
    args = parser.parse_args()
    mam, out = args.mam.resolve(), args.output.resolve()
    sources = ["instruments/kick/KickSynth.cpp", "instruments/clap/ClapSynth.cpp"]
    revision = subprocess.check_output(["git", "-C", mam, "rev-parse", "HEAD"], text=True).strip()
    if revision != PIN:
        parser.error(f"the reference bank uses MAM {PIN}")
    # Dirty source trees may contain unrelated work. Check only the DSP sources we compile.
    changed = subprocess.run(["git", "-C", mam, "diff", "--quiet", PIN, "--",
                              "src/instruments/kick/KickSynth.*", "src/instruments/clap/ClapSynth.*",
                              "src/core/Random.hpp"])
    if changed.returncode:
        parser.error("the reference MAM DSP sources have local changes")
    if out.exists():
        parser.error("choose a new output directory")
    with tempfile.TemporaryDirectory() as tmp:
        exe = Path(tmp) / ("vesper-sfx.exe" if os.name == "nt" else "vesper-sfx")
        subprocess.run([os.environ.get("CXX", "c++"), "-std=c++20", "-O2", "-I", mam / "src", SOURCE,
                        *(mam / "src" / s for s in sources), "-o", exe], check=True)
        ids = subprocess.check_output([exe, "--list"], text=True).splitlines()
        out.mkdir(parents=True)
        for name in ids:
            pcm = subprocess.check_output([exe, name])
            with wave.open(str(out / f"{name}.wav"), "wb") as w:
                w.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
                w.writeframes(pcm)
            print(f"{name:16s}  {len(pcm) // 2:6d} frames")


if __name__ == "__main__":
    main()
