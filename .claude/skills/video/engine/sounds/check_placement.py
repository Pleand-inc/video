#!/usr/bin/env python3
"""Place every usable sound as pick.py says, render it, and measure where it hits and how loud it peaks.

usage: check_placement.py <library folder> [part/of] [seconds] [frames off] [skip the first N]      for example 1/3 50

Passes when the peak is -18 dB within 0.5 dB (1 dB for a section of a long sound, whose peaks are kept per half second) and, within 2 frames of the picture change, the sound
is as loud as its loudest moment within 4 dB. A sound with several equal hits may land on any of them.
"frames off" places every sound wrongly on purpose, to see that the check notices.
A section of a long sound starts on the picture change, so only its peak is checked.
"""
import ctypes, json, os, re, shutil, subprocess, sys, tempfile, time, unicodedata
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
FFMPEG = "/opt/homebrew/bin/ffmpeg"
FPS = 60000 / 1001
AT = 10.0
OFF = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0


def check(library, names, row):
    out = subprocess.run([sys.executable, "-I", os.path.join(HERE, "pick.py"), "--file", row["path"], "--at", str(AT)],
                         capture_output=True, text=True)
    if out.returncode:
        return row["path"], None, None, out.stderr.strip()
    offer = json.loads(out.stdout)["sounds"][0]
    p = offer["place"]
    ctypes.CDLL(None).setiopolicy_np(3, 0, 2)
    with tempfile.TemporaryDirectory() as folder:
        copy = os.path.join(folder, "sound" + os.path.splitext(row["path"])[1].lower())
        with open(os.path.join(library, names[row["path"]]), "rb") as a, open(copy, "wb") as b:
            shutil.copyfileobj(a, b)
        delay = round((p["sequence_start_frame"] + OFF) / FPS * 48000)
        chain = (f"aformat=sample_fmts=fltp,aresample=48000,aformat=sample_fmts=fltp,atrim={p['source_in_s']}:{p['source_out_s']},asetpts=PTS-STARTPTS,volume={offer['gain_db']}dB,"
                 f"adelay={delay}S:all=1,asetnsamples=480,astats=metadata=1:reset=1,ametadata=print:file=-")
        text = subprocess.run([FFMPEG, "-v", "error", "-nostdin", "-t", str(p["source_out_s"] + 0.2), "-i", copy, "-vn", "-af", chain, "-f", "null", "-"],
                              capture_output=True, text=True).stdout
    read = lambda key: [float(v) if v not in ("-inf", "nan", "inf") else -120.0
                        for v in re.findall(rf"Overall\.{key}=(\S+)", text)]
    peaks, level = read("Peak_level"), read("RMS_level")
    top = max(level)
    near = level[round((AT - 2 / FPS) / 0.01):round((AT + 2 / FPS) / 0.01) + 1]
    below = None if row["needs_a_section"] else round(top - max(near or [-120.0]), 1)
    return row["path"], round(max(peaks), 1), below, None


def main():
    library = sys.argv[1]
    part, of = map(int, (sys.argv[2] if len(sys.argv) > 2 else "1/1").split("/"))
    limit = float(sys.argv[3]) if len(sys.argv) > 3 else 50
    with open(os.path.join(HERE, "..", "..", "knowledge", "sounds", "catalog.json"), encoding="utf-8") as f:
        rows = [r for r in json.load(f) if r["usable"] and not r["same_as"]][int(sys.argv[5]) if len(sys.argv) > 5 else 0:][part - 1::of]
    names = {unicodedata.normalize("NFC", os.path.relpath(os.path.join(r, f), library)): os.path.relpath(os.path.join(r, f), library)
             for r, _, fs in os.walk(library) for f in fs}
    begun = time.time()
    with ThreadPoolExecutor(3) as pool:
        done = [r for r in pool.map(lambda r: check(library, names, r) if time.time() - begun < limit else None, rows) if r]
    bad = [r for r in done if r[3] or abs(r[1] + 18) > (1.0 if r[2] is None else 0.5) or r[2] is not None and r[2] > 4]
    print(f"part {part}/{of}: {len(rows)} sounds, {len(done)} checked, {len(done) - len(bad)} passed, {time.time() - begun:.0f} s")
    for path, peak, below, error in bad if not OFF else []:
        print("  failed:", path, "| peak", peak, "| below its loudest", below, "|", error or "")


main()
