#!/usr/bin/env python3
"""Test the plan of setup.mjs on the difficult footage of make_test_footage.py. Needs no Premiere.

usage: test_plan.py       exit 0 when the plan gives the known answers
"""
import json, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 60000 / 1001
run = lambda *command: json.loads(subprocess.run(command, check=True, capture_output=True, text=True).stdout)

with tempfile.TemporaryDirectory() as temp:
    job = os.path.join(temp, "26.01.02_plan")
    truth = run(sys.executable, "-I", os.path.join(HERE, "make_test_footage.py"), job)
    plan = run("node", os.path.join(HERE, "setup.mjs"), job, "--dry-run")

clips = {c["file"].removeprefix("1.원본/"): c for c in plan["clips"]}
faults = []
order = sorted((c for c in clips if clips[c]["track"] == 1), key=lambda c: clips[c]["start"])
if order != truth["order"]:
    faults.append(f"main clips in the order {order} instead of {truth['order']}")
for clip, place in truth["offsets"].items():
    if place is None:
        if not clips[clip].get("unsynced"):
            faults.append(f"{clip} was synced, though it matches nothing")
        continue
    main, seconds = place
    away = clips[clip]["start"] - clips[main]["start"] - seconds * FPS
    if clips[clip].get("unsynced") or abs(away) > 1:
        faults.append(f"{clip} lies {away:.1f} frames from its true place")
partners = {clip: place[0] for clip, place in truth["offsets"].items() if place}
span = lambda c: (clips[c]["start"], clips[c]["start"] + clips[c]["frames"])
for clip in partners:
    under = {c for c in clips if clips[c]["track"] == 1 and span(c)[0] < span(clip)[1] - 1 and span(clip)[0] < span(c)[1] - 1}
    if under != {partners[clip]}:
        faults.append(f"{clip} covers {sorted(under)} instead of {partners[clip]} alone")
turned = sorted(c for c in clips if clips[c].get("turn") == 90)
if turned != truth["turned"]:
    faults.append(f"turned by 90 degrees: {turned} instead of {truth['turned']}")
for clip, scale in truth["scales"].items():
    if clips[clip]["scale"] != scale:
        faults.append(f"{clip} has the scale {clips[clip]['scale']} instead of {scale}")
others = [f"{o['bin']} {o['file']}" for o in plan["others"]]
for key, found in (("others", others), ("skipped", [s["file"] for s in plan["skipped"]]), ("materials", plan["materials"])):
    if sorted(found) != sorted(truth[key]):
        faults.append(f"{key}: {sorted(found)} instead of {sorted(truth[key])}")
print("\n".join(["the plan is right"] if not faults else [f"{len(faults)} faults"] + ["  " + f for f in faults]))
sys.exit(bool(faults))
