#!/usr/bin/env python3
"""Make a small work folder that holds the difficult cases of a real job, with known answers.

usage: make_test_footage.py <empty or new work folder>       prints the answers

- The main camera's numbers start again: IMG_9999 was shot first, then IMG_0001 and IMG_0002.
- The second camera, in the folder 항공샷, uses the same file names for other clips:
  IMG_0002 starts 3.35 s after the main IMG_9999, IMG_0001 starts 1.20 s before the main IMG_0002, IMG_9999 matches nothing.
  It is quieter and has its own noise.
- IMG_0001 was edited on the phone: its creation_time is that of the export, and only the phone's own field has the shooting time.
- 항공샷/IMG_9999 was shot from above with the phone lying, so it is wider than high.
- 주말촬영 holds a 4K clip of the main camera, stored on its side as a phone does, and its own 항공샷. 서브캠 holds a spare clip, 사진 a photo.
- 1.원본 also holds a photo, a sound file and a proxy, which setup must report and leave out.
- 4.나레이션 holds a recording and a text file.
- 3.자료 holds two pictures of the same name in different folders, a sound file, and a text file to report.
"""
import json, math, os, random, struct, subprocess, sys, tempfile, wave

FFMPEG, RATE = "/opt/homebrew/bin/ffmpeg", 48000
# name, sound, start in the sound, length, color, time of shooting
MAIN = [("IMG_9999", 1, 2.0, 14, "red", "10:00:00"), ("IMG_0001", 2, 2.0, 12, "green", "10:05:00"), ("IMG_0002", 3, 2.0, 10, "blue", "10:10:00")]
SECOND = [("IMG_0002", 1, 5.35, 8, "yellow", "10:00:03"), ("IMG_0001", 3, 0.80, 9, "white", "10:09:59"), ("IMG_9999", None, 0, 5, "gray", "10:20:00")]
TRUTH = {
    "order": ["IMG_9999.MOV", "IMG_0001.MOV", "IMG_0002.MOV", "주말촬영/IMG_0003.MOV"],
    "offsets": {"항공샷/IMG_0002.MOV": ["IMG_9999.MOV", 3.35], "항공샷/IMG_0001.MOV": ["IMG_0002.MOV", -1.20], "항공샷/IMG_9999.MOV": None,
                "주말촬영/항공샷/IMG_0100.MOV": None},
    "scales": {"IMG_9999.MOV": 100, "주말촬영/IMG_0003.MOV": 50, "항공샷/IMG_0002.MOV": 100, "항공샷/IMG_9999.MOV": 100},
    "turned": ["항공샷/IMG_9999.MOV"],
    "skipped": ["1.원본/photo.jpg", "1.원본/voice.wav", "1.원본/Proxies/IMG_9999_Proxy.mov", "3.자료/notes.txt", "4.나레이션/captions.txt"],
    "others": ["기타 1.원본/서브캠/IMG_7000.MOV", "기타 4.나레이션/line.m4a", "원본/사진 1.원본/사진/plate.jpg"],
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


def clip(target, sound, start, length, color, shot, volume, noise, size="1080x1920"):
    cmd = [FFMPEG, "-v", "error", "-n", "-nostdin", "-f", "lavfi", "-i", f"color={color}:s={size}:r=60000/1001",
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
    weekend, narration = os.path.join(root, "주말촬영"), os.path.join(sys.argv[1], "4.나레이션")
    for folder in (second, os.path.join(weekend, "항공샷"), os.path.join(root, "서브캠"), os.path.join(root, "사진"), os.path.join(root, "Proxies"), os.path.join(material, "old"), narration):
        os.makedirs(folder, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        sounds = {n: os.path.join(temp, f"{n}.wav") for n in (1, 2, 3)}
        for n, path in sounds.items():
            scene(path, n)
        for name, n, start, length, color, shot in MAIN:
            clip(os.path.join(root, name + ".MOV"), sounds[n], start, length, color, shot, 1, 0.002)
        main_clip, exported = os.path.join(root, "IMG_0001.MOV"), os.path.join(temp, "exported.mov")
        subprocess.run([FFMPEG, "-v", "error", "-n", "-nostdin", "-i", main_clip, "-c", "copy", "-movflags", "use_metadata_tags", "-metadata", "creation_time=2026-01-02T18:00:00Z",
                        "-metadata", "com.apple.quicktime.creationdate=2026-01-02T19:05:00+0900", exported], check=True)
        os.replace(exported, main_clip)
        for name, n, start, length, color, shot in SECOND:
            clip(os.path.join(second, name + ".MOV"), sounds.get(n), start, length, color, shot, 0.3, 0.01 if n else 0.05, "1080x1920" if n else "1920x1080")
        upright = os.path.join(temp, "upright.mov")
        clip(upright, None, 0, 3, "purple", "15:00:00", 1, 0.05, "3840x2160")
        subprocess.run([FFMPEG, "-v", "error", "-n", "-nostdin", "-display_rotation", "-90", "-i", upright, "-c", "copy", "-map_metadata", "0", "-metadata", "creation_time=2026-01-02T15:00:00Z", os.path.join(weekend, "IMG_0003.MOV")], check=True)
        clip(os.path.join(weekend, "항공샷", "IMG_0100.MOV"), None, 0, 2, "black", "15:10:00", 1, 0.05)
        clip(os.path.join(root, "서브캠", "IMG_7000.MOV"), None, 0, 2, "brown", "16:00:00", 1, 0.05)
        clip(os.path.join(root, "Proxies", "IMG_9999_Proxy.mov"), sounds[1], 2.0, 14, "red", "10:00:00", 1, 0.002, "540x960")
    make = lambda source, *target: subprocess.run([FFMPEG, "-v", "error", "-n", "-nostdin", "-f", "lavfi", "-i", source, *target], check=True)
    make("color=orange:s=320x240", "-frames:v", "1", os.path.join(root, "photo.jpg"))
    make("sine=440:d=1", os.path.join(root, "voice.wav"))
    make("color=red:s=100x100", "-frames:v", "1", os.path.join(material, "icon.png"))
    make("color=blue:s=200x200", "-frames:v", "1", os.path.join(material, "old", "icon.png"))
    make("sine=880:d=1", os.path.join(material, "ding.wav"))
    make("color=white:s=400x300", "-frames:v", "1", os.path.join(root, "사진", "plate.jpg"))
    make("sine=660:d=1", os.path.join(narration, "line.m4a"))
    with open(os.path.join(narration, "captions.txt"), "w") as f:
        f.write("a line\n")
    with open(os.path.join(material, "notes.txt"), "w") as f:
        f.write("a note\n")
    print(json.dumps(TRUTH, ensure_ascii=False))


main()
