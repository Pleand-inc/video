#!/usr/bin/env python3
"""Make a small work folder that holds the difficult cases of a real job, with known answers.

usage: make_test_footage.py <empty or new work folder>       prints the answers

- The main camera's numbers start again: IMG_9999 was shot first, then IMG_0001 and IMG_0002.
- The second camera, in the folder 항공샷, uses the same file names for other clips:
  IMG_0002 starts 3.35 s after the main IMG_9999, IMG_0001 starts 1.20 s before the main IMG_0002, IMG_9999 matches nothing.
  It is quieter and has its own noise.
- 1.원본 also holds a photo, a sound file and a clip two folders down, which setup must report and leave out.
- 3.자료 holds two pictures of the same name in different folders, a sound file, and a text file to report.
"""
import json, math, os, random, struct, subprocess, sys, tempfile, wave

FFMPEG, RATE = "/opt/homebrew/bin/ffmpeg", 48000
# name, sound, start in the sound, length, color, time of shooting
MAIN = [("IMG_9999", 1, 2.0, 14, "red", "10:00:00"), ("IMG_0001", 2, 2.0, 12, "green", "10:05:00"), ("IMG_0002", 3, 2.0, 10, "blue", "10:10:00")]
SECOND = [("IMG_0002", 1, 5.35, 8, "yellow", "10:00:03"), ("IMG_0001", 3, 0.80, 9, "white", "10:09:59"), ("IMG_9999", None, 0, 5, "gray", "10:20:00")]
TRUTH = {
    "order": ["IMG_9999.MOV", "IMG_0001.MOV", "IMG_0002.MOV"],
    "offsets": {"항공샷/IMG_0002.MOV": ["IMG_9999.MOV", 3.35], "항공샷/IMG_0001.MOV": ["IMG_0002.MOV", -1.20], "항공샷/IMG_9999.MOV": None},
    "skipped": ["1.원본/photo.jpg", "1.원본/voice.wav", "1.원본/항공샷/more/IMG_0100.MOV", "3.자료/notes.txt"],
    "materials": ["3.자료/icon.png", "3.자료/old/icon.png", "3.자료/ding.wav"],
}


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


def clip(target, sound, start, length, color, shot, volume, noise):
    cmd = [FFMPEG, "-v", "error", "-n", "-nostdin", "-f", "lavfi", "-i", f"color={color}:s=1080x1920:r=60000/1001",
           "-f", "lavfi", "-i", f"anoisesrc=a={noise}:r={RATE}"]
    mix = "[1:a]anull[a]"
    if sound:
        cmd += ["-ss", str(start), "-i", sound]
        mix = f"[2:a]volume={volume}[x];[x][1:a]amix=2:normalize=0[a]"
    cmd += ["-t", str(length), "-filter_complex", mix, "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", str(RATE), "-ac", "2", "-metadata", f"creation_time=2026-01-02T{shot}Z", target]
    subprocess.run(cmd, check=True)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    root = os.path.join(sys.argv[1], "1.원본")
    if os.path.isdir(root) and any(f.endswith(".MOV") for f in os.listdir(root)):
        sys.exit(f"there is footage already: {root}")
    second, material = os.path.join(root, "항공샷"), os.path.join(sys.argv[1], "3.자료")
    for folder in (os.path.join(second, "more"), os.path.join(material, "old")):
        os.makedirs(folder, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        sounds = {n: os.path.join(temp, f"{n}.wav") for n in (1, 2, 3)}
        for n, path in sounds.items():
            scene(path, n)
        for name, n, start, length, color, shot in MAIN:
            clip(os.path.join(root, name + ".MOV"), sounds[n], start, length, color, shot, 1, 0.002)
        for name, n, start, length, color, shot in SECOND:
            clip(os.path.join(second, name + ".MOV"), sounds.get(n), start, length, color, shot, 0.3, 0.01 if n else 0.05)
        clip(os.path.join(second, "more", "IMG_0100.MOV"), None, 0, 2, "black", "11:00:00", 1, 0.05)
    make = lambda source, *target: subprocess.run([FFMPEG, "-v", "error", "-n", "-nostdin", "-f", "lavfi", "-i", source, *target], check=True)
    make("color=orange:s=320x240", "-frames:v", "1", os.path.join(root, "photo.jpg"))
    make("sine=440:d=1", os.path.join(root, "voice.wav"))
    make("color=red:s=100x100", "-frames:v", "1", os.path.join(material, "icon.png"))
    make("color=blue:s=200x200", "-frames:v", "1", os.path.join(material, "old", "icon.png"))
    make("sine=880:d=1", os.path.join(material, "ding.wav"))
    with open(os.path.join(material, "notes.txt"), "w") as f:
        f.write("a note\n")
    print(json.dumps(TRUTH, ensure_ascii=False))


main()
