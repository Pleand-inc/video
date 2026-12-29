import glob, os, subprocess, unicodedata, re, shutil
nf = lambda s: unicodedata.normalize("NFC", s); S = "/private/tmp/claude-501/s/330925258719/scratchpad/s3/sfx/"; O = "/Users/pleand/coding/video/jobs/26.12.18_[메타광고]생선/2.프로젝트/효과음/"
r = glob.glob(os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*"))[0]
for part in ("공유 드라이브", "클레버리_콘텐츠작업", "효과음"): r = next(e.path for e in os.scandir(r) if nf(e.name) == part)
def real(rel):
    p = r
    for x in rel.split("/"): p = next(e.path for e in os.scandir(p) if nf(e.name) == nf(x))
    return p
import time, ctypes; print("policy", ctypes.CDLL(None).setiopolicy_np(3, 0, 2))
def fetch(p, c):
    for k in range(14):
        try: d = open(p, "rb").read(); break
        except OSError as e:
            if e.errno != 11 or k == 13: raise
            time.sleep(1.5)
    open(c, "wb").write(d)
L = [("s3_underline", "MP_종이에 연필로 밑줄 긋기 .mp3", .01, .28), ("s3_flick", "휙/MP_휙 넘기는 소리.mp3", .15, .5), ("s3_sulky", "예능/MP_시무룩 힝구 (뽀용).mp3", 0, .32), ("s3_match", "불/MP_성냥에 불붙은 치익 소리.mp3", .02, 1.15), ("s3_dudung", "MP_두-둥.mp3", .02, .52), ("s3_crunch", "MP_아그작 과자 먹는 소리.mp3", .14, .65), ("s3_doong", "예능/MP_어이없어 하는 소리(도오옹).mp3", 0, 1.09)]
for n, rel, a, b in L:
    c = S + n + os.path.splitext(rel)[1]; fetch(real(rel), c)
    pk = lambda f, *x: float(re.search(r"max_volume: (\S+)", subprocess.run(["ffmpeg", "-hide_banner", *x, "-i", f, "-af", "volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr)[1])
    cut = ["-ss", str(a), "-t", str(b - a)]; g = -18 - pk(c, *cut); o = O + n + ".wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *cut, "-i", c, "-af", f"volume={g}dB,aresample=48000", "-ac", "2", "-c:a", "pcm_s24le", o], check=True); os.remove(c); print(n, "peak", pk(o), "s", subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", o], capture_output=True, text=True).stdout.strip())
