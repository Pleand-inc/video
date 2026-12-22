#!/usr/bin/env python3
"""Make a small work folder with two cameras whose true offsets are known.

usage: make_test_footage.py <empty or new work folder>

Main camera: IMG_1001, IMG_1002, IMG_1003. Second camera, in the folder 항공샷:
  IMG_0006 starts 3.35 s after IMG_1001, IMG_0007 starts 1.20 s before IMG_1003, IMG_0008 matches nothing.
The second camera is quieter and has its own noise.
"""
import json, math, os, random, struct, subprocess, sys, tempfile, wave

FFMPEG, RATE = "/opt/homebrew/bin/ffmpeg", 48000
MAIN = [("IMG_1001", 1, 2.0, 14, "red"), ("IMG_1002", 2, 2.0, 12, "green"), ("IMG_1003", 3, 2.0, 10, "blue")]
SECOND = [("IMG_0006", 1, 5.35, 8, "yellow"), ("IMG_0007", 3, 0.80, 9, "white"), ("IMG_0008", None, 0, 5, "gray")]
TRUTH = {"IMG_0006.MOV": ["IMG_1001.MOV", 3.35], "IMG_0007.MOV": ["IMG_1003.MOV", -1.20], "IMG_0008.MOV": None}


def scene(path, seed):
    """Bursts of tone and noise with uneven gaps, like syllables."""
    r, out = random.Random(seed * 77), []
    while len(out) < RATE * 24:
        n, f, a = int(RATE * r.uniform(.06, .35)), r.uniform(120, 420), r.uniform(.15, .7)
        out += [a * (.6 * math.sin(2 * math.pi * f * k / RATE) + .4 * r.uniform(-1, 1)) * math.sin(math.pi * k / n) for k in range(n)]
        out += [0] * int(RATE * r.uniform(.03, .4))
    with wave.open(path, "wb") as w:
        w.setparams((1, 2, RATE, 0, "NONE", ""))
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, x)) * 30000)) for x in out))


def clip(target, sound, start, length, color, volume, noise):
    cmd = [FFMPEG, "-v", "error", "-n", "-nostdin", "-f", "lavfi", "-i", f"color={color}:s=1080x1920:r=60000/1001",
           "-f", "lavfi", "-i", f"anoisesrc=a={noise}:r={RATE}"]
    mix = "[1:a]anull[a]"
    if sound:
        cmd += ["-ss", str(start), "-i", sound]
        mix = f"[2:a]volume={volume}[x];[x][1:a]amix=2:normalize=0[a]"
    cmd += ["-t", str(length), "-filter_complex", mix, "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", str(RATE), "-ac", "2", target]
    subprocess.run(cmd, check=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = os.path.join(sys.argv[1], "1.원본")
    if os.path.isdir(root) and any(f.endswith(".MOV") for f in os.listdir(root)):
        sys.exit(f"there is footage already: {root}")
    os.makedirs(os.path.join(root, "항공샷"), exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        sounds = {n: os.path.join(temp, f"{n}.wav") for n in (1, 2, 3)}
        for n, path in sounds.items():
            scene(path, n)
        for name, n, start, length, color in MAIN:
            clip(os.path.join(root, name + ".MOV"), sounds[n], start, length, color, 1, 0.002)
        for name, n, start, length, color in SECOND:
            clip(os.path.join(root, "항공샷", name + ".MOV"), sounds.get(n), start, length, color, 0.3, 0.01 if n else 0.05)
    print(json.dumps(TRUTH))


main()
