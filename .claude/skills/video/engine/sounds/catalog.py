#!/usr/bin/env python3
"""Join described.txt (what a sound is) and measured.json (how it sounds) into catalog.json.

usage: catalog.py [knowledge folder]

Fails when a file is measured but not described, or described but not measured.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "..", "knowledge", "sounds")
LONG = 6.0


def described():
    rows = {}
    with open(os.path.join(FOLDER, "described.txt"), encoding="utf-8") as f:
        for line in f:
            if line.startswith("# path") or not line.strip():
                continue
            path, kind, moments, what, basis = line.rstrip("\n").rsplit(" | ", 4)
            rows[path] = {"kind": kind, "moments": moments.split(", "), "what": what, "basis": basis}
    return rows


def main():
    words = described()
    with open(os.path.join(FOLDER, "measured.json"), encoding="utf-8") as f:
        values = json.load(f)
    missing = sorted(set(values) - set(words)), sorted(set(words) - set(values))
    broken = [p for p, v in values.items() if "error" in v]
    if any(missing) or broken:
        sys.exit(f"not described: {missing[0]}\nnot measured: {missing[1]}\nnot readable: {broken}")
    first, out = {}, []
    for path in sorted(words):
        v = values[path]
        twin = first.setdefault(v["sha1"], path)
        out.append({
            "path": path, **words[path],
            "usable": words[path]["kind"] != "test",
            "same_as": twin if twin != path else None,
            "needs_a_section": v["heard_length"] > LONG,
            "sound_starts": v["silence_before"],
            "sound_ends": round(min(v["length"], v["silence_before"] + v["heard_length"]), 2),
            **{k: v[k] for k in ("length", "heard_length", "hit_at", "hits", "peak_db", "gain_for_peak_minus_18",
                                 "loudness_lufs", "brightness_hz", "noisiness", "brightness_change", "channels")},
            **({"half_second_peaks_db": v["half_second_peaks_db"]} if "half_second_peaks_db" in v else {}),
        })
    with open(os.path.join(FOLDER, "catalog.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f"{len(out)} sounds, {sum(r['usable'] and not r['same_as'] for r in out)} to choose from, "
          f"{sum(bool(r['same_as']) for r in out)} exact copies, {sum(r['needs_a_section'] for r in out)} long, "
          f"{sum(r['basis'] == 'guess' for r in out)} with a doubtful name")


main()
