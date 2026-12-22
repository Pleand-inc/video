#!/usr/bin/env python3
"""Measure every sound effect of the shared library.

usage: measure.py <library folder> <measured.json> [seconds]

Reads one file at a time per worker into a temporary folder and deletes that copy.
Files already measured with the same size are skipped, so a stopped run can go on.
Never writes to the library.
"""
import ctypes, hashlib, json, math, os, re, statistics, subprocess, sys, tempfile, time, unicodedata
from concurrent.futures import ThreadPoolExecutor

FFMPEG = "/opt/homebrew/bin/ffmpeg"
KINDS = {".mp3", ".wav", ".m4a", ".mp4", ".aif", ".aiff"}
STEP = 0.01
METHOD = 2  # raise when the way of measuring changes; every file is then measured again
# Peaks are read at the rate of the sequence and in float: other formats cut off a peak above 0 dB.
AS_PLAYED = "aformat=sample_fmts=fltp,aresample=48000,aformat=sample_fmts=fltp,"
FLOOR = -120.0
LONG = 6.0  # a longer sound is used in sections, so its peak is kept for every half second


def allow_cloud_downloads():
    ctypes.CDLL(None).setiopolicy_np(3, 0, 2)


def run(*args):
    return subprocess.run([FFMPEG, "-hide_banner", "-nostdin", *args], capture_output=True, text=True, errors="replace")


def number(text):
    try:
        value = float(text)
    except ValueError:
        return FLOOR
    return value if math.isfinite(value) else FLOOR


def frames(path, chain, keys):
    out = run("-v", "error", "-i", path, "-vn", "-af", chain + ",ametadata=print:file=-", "-f", "null", "-").stdout
    return [[number(v) for v in re.findall(rf"{re.escape(k)}=(\S+)", out)] for k in keys]


def onsets(level, top):
    hits, last = [], -1.0
    for i, value in enumerate(level):
        before = min(level[max(0, i - 6):i] or [FLOOR])
        local = value >= max(level[i:i + 4])
        if value > top - 20 and value - before > 9 and local and i * STEP - last > 0.07:
            hits.append(round(i * STEP, 2))
            last = i * STEP
    return hits


def measure(path):
    whole = run("-i", path, "-vn", "-af", AS_PLAYED + "astats=measure_perchannel=none,ebur128", "-f", "null", "-").stderr
    peak = re.search(r"Peak level dB: (\S+)", whole)
    loud = re.findall(r"I:\s+(-?[\d.]+) LUFS", whole)
    channels = re.search(r"Audio:.*?(mono|stereo)", whole)
    mono = "aresample=48000,aformat=channel_layouts=mono,"
    (level,) = frames(path, mono + "asetnsamples=480,astats=metadata=1:reset=1", ["lavfi.astats.Overall.RMS_level"])
    if not peak or not level or max(level) <= FLOOR:
        raise ValueError("no audible sound")
    centroid, flat = frames(path, mono + "aspectralstats=win_size=2048:overlap=0.5:measure=centroid+flatness",
                            ["lavfi.aspectralstats.1.centroid", "lavfi.aspectralstats.1.flatness"])
    top = max(level)
    heard = [i for i, v in enumerate(level) if v > max(top - 40, -65)]
    first, last = heard[0], heard[-1]
    loudest = level.index(top)
    rise = next(i for i in range(first, loudest + 1) if level[i] >= top - 3)
    hop = 1024 / 48000
    inside = [i for i in range(len(centroid)) if first * STEP <= i * hop <= (last + 1) * STEP
              and level[min(len(level) - 1, int(i * hop / STEP))] > top - 30]
    tone = [centroid[i] for i in inside] or centroid
    third = max(1, len(tone) // 3)
    change = statistics.median(tone[-third:]) / max(1.0, statistics.median(tone[:third]))
    peak_db = number(peak[1])
    sections = {}
    if (last - first + 1) * STEP > LONG:
        (parts,) = frames(path, AS_PLAYED + "asetnsamples=24000,astats=metadata=1:reset=1", ["lavfi.astats.Overall.Peak_level"])
        sections["half_second_peaks_db"] = [round(v, 1) for v in parts]
    return {
        **sections,
        "length": round(len(level) * STEP, 2),
        "silence_before": round(first * STEP, 2),
        "heard_length": round((last - first + 1) * STEP, 2),
        "hit_at": round(rise * STEP, 2),
        "hits": onsets(level, top)[:12],
        "peak_db": round(peak_db, 1),
        "gain_for_peak_minus_18": round(-18 - peak_db, 1),
        "loudness_lufs": number(loud[-1]) if loud and number(loud[-1]) > -70 else None,
        "brightness_hz": round(statistics.median(tone)),
        "noisiness": round(statistics.median([flat[i] for i in inside] or flat), 3),
        "brightness_change": round(change, 2),
        "channels": channels[1] if channels else None,
    }


def one(library, relative):
    source = os.path.join(library, relative)
    with tempfile.TemporaryDirectory() as folder:
        copy = os.path.join(folder, "sound" + os.path.splitext(relative)[1].lower())
        with open(source, "rb") as a, open(copy, "wb") as b:
            data = a.read()
            b.write(data)
        row = {"method": METHOD, "bytes": len(data), "sha1": hashlib.sha1(data).hexdigest()}
        try:
            row.update(measure(copy))
        except Exception as error:
            row["error"] = str(error)[:160]
        return row


def main():
    library, target = sys.argv[1], sys.argv[2]
    limit = float(sys.argv[3]) if len(sys.argv) > 3 else 50
    allow_cloud_downloads()
    kept = json.load(open(target, encoding="utf-8")) if os.path.exists(target) else {}
    names = [os.path.relpath(os.path.join(r, f), library) for r, _, fs in os.walk(library) for f in fs
             if not f.startswith(".") and os.path.splitext(f)[1].lower() in KINDS]
    key = lambda n: unicodedata.normalize("NFC", n)
    todo = [n for n in names if kept.get(key(n), {}).get("bytes") != os.path.getsize(os.path.join(library, n))
            or "error" in kept.get(key(n), {})
            or kept[key(n)].get("method") != METHOD]
    todo.sort(key=lambda n: os.path.getsize(os.path.join(library, n)))
    begun = time.time()

    def work(name):
        if time.time() - begun > limit:
            return None
        allow_cloud_downloads()
        return key(name), one(library, name)

    with ThreadPoolExecutor(8) as pool:
        for result in pool.map(work, todo):
            if result:
                kept[result[0]] = result[1]
    present = {key(n) for n in names}
    for row in kept.values():
        if row.get("loudness_lufs") == -70:
            row["loudness_lufs"] = None  # shorter than the 0.4 s that the meter needs
    kept = {k: kept[k] for k in sorted(kept) if k in present}
    with open(target, "w", encoding="utf-8") as f:
        json.dump(kept, f, ensure_ascii=False, indent=1)
    bad = [k for k, v in kept.items() if "error" in v]
    print(f"{len(names)} files, {len(kept)} measured, {len(names) - len(kept)} left, {len(bad)} with errors, {time.time() - begun:.0f} s")
    for k in bad:
        print("  error:", k, kept[k]["error"])


main()
