#!/usr/bin/env python3
"""Offer sounds for one moment of an edit, with the numbers needed to place them.

usage: pick.py --moment reveal,caption [--kind impact,drum] [--at 12.40] [--longest 1.5]
               [--used "a.mp3" --used "b.mp3"] [--align hit|start] [--count 6] [--fps 59.94]
       pick.py --words

--at is the time in the sequence, in seconds, of the picture change that the sound belongs to.
The tool ranks by meaning and offers several. The choice stays with the editor of the plan.
A long sound is offered as a section of --longest seconds (3 if not given), or from --section START.
Each offer has a peak of -18 dB, for a section the peak of that section. Nothing here says how many sounds a video should have.
"""
import argparse, json, os, sys
from fractions import Fraction

HERE = os.path.dirname(os.path.abspath(__file__))
CATALOG = os.path.join(HERE, "..", "..", "knowledge", "sounds", "catalog.json")


def rate(text):
    value = float(text)
    near = round(value)
    return Fraction(near * 1000, 1001) if abs(value - near * 1000 / 1001) < 0.01 and value != near else Fraction(value).limit_denominator(1001)


def words(text):
    return [w.strip() for w in (text or "").split(",") if w.strip()]


def section(sound, length, start):
    """Cut a long sound down and take the gain from the part that is left."""
    begin = sound["hit_at"] if start is None else start
    end = min(sound["sound_ends"], begin + length)
    if not sound["sound_starts"] <= begin < end:
        sys.exit(f"{sound['path']}: no sound at {begin} s; it runs from {sound['sound_starts']} to {sound['sound_ends']} s")
    peaks = sound["half_second_peaks_db"][int(begin / 0.5):int((end - 1e-6) / 0.5) + 1]
    return {**sound, "sound_starts": begin, "sound_ends": end, "hit_at": begin,
            "gain_for_peak_minus_18": round(-18 - max(peaks), 1)}


def place(sound, at, align, fps):
    anchor = sound["hit_at"] if align == "hit" else sound["sound_starts"]
    begin, end = sound["sound_starts"], sound["sound_ends"]
    start = at - (anchor - begin)
    if start < 0:
        begin, start = begin - start, 0.0
    frame = lambda s: round(s * fps)
    return {"sequence_start_frame": frame(start), "source_in_s": round(begin, 3), "source_out_s": round(end, 3),
            "frames": max(1, frame(end - begin)), "hit_frame": frame(at)}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--moment"); p.add_argument("--kind"); p.add_argument("--at", type=float)
    p.add_argument("--longest", type=float); p.add_argument("--used", action="append", default=[])
    p.add_argument("--align", choices=["hit", "start"], default="hit")
    p.add_argument("--count", type=int, default=6); p.add_argument("--fps", default="59.94")
    p.add_argument("--words", action="store_true")
    p.add_argument("--file"); p.add_argument("--section", type=float)
    a = p.parse_args()
    with open(CATALOG, encoding="utf-8") as f:
        sounds = [s for s in json.load(f) if s["usable"] and not s["same_as"]]
    known = {"moment": sorted({m for s in sounds for m in s["moments"]}), "kind": sorted({s["kind"] for s in sounds})}
    if a.words:
        print(json.dumps(known, ensure_ascii=False)); return
    moments, kinds = words(a.moment), words(a.kind)
    unknown = [w for w in moments if w not in known["moment"]] + [w for w in kinds if w not in known["kind"]]
    if a.file and not any(s["path"] == a.file for s in sounds):
        sys.exit(f"not in the catalog, or a copy or test file: {a.file}")
    if unknown or not (moments or kinds or a.file):
        sys.exit(f"unknown or missing words: {unknown}. Run pick.py --words for the list.")
    ranked = []
    for s in sounds:
        if a.file and s["path"] != a.file or kinds and s["kind"] not in kinds:
            continue
        if a.longest and s["heard_length"] > a.longest and not s["needs_a_section"]:
            continue
        hits = [m for m in moments if m in s["moments"]]
        if moments and not hits:
            continue
        score = sum(3 - 0.5 * s["moments"].index(m) for m in hits) - 2 * (s["path"] in a.used) \
            - (s["basis"] == "guess") - 0.5 * s["needs_a_section"]
        ranked.append((-score, s["heard_length"], s["path"], s, hits))
    ranked.sort(key=lambda r: r[:3])
    offers = []
    for _, _, _, s, hits in ranked[:a.count]:
        if s["needs_a_section"]:
            s = section(s, a.longest or 3.0, a.section if a.file else None)
        offer = {"path": s["path"], "what": s["what"], "kind": s["kind"], "fits": hits, "heard_length": s["heard_length"],
                 "gain_db": s["gain_for_peak_minus_18"], "used_before": s["path"] in a.used}
        if s["basis"] == "guess":
            offer["note"] = "the name leaves doubt; let a person listen"
        if s["needs_a_section"]:
            offer["note"] = "a section of a long sound; another start can be set with --file and --section"
        if a.at is not None:
            offer["place"] = place(s, a.at, a.align, rate(a.fps))
        offers.append(offer)
    print(json.dumps({"offered": len(offers), "matching": len(ranked), "sounds": offers}, ensure_ascii=False, indent=1))


main()
