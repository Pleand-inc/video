# heat.py track | heat.py render A B out.mov | heat.py test f1 f2 ..     Adds heat light to the real plate of IMG_2918, nothing else is touched.
import numpy as np, subprocess, sys, json, os
from PIL import Image, ImageFilter
SRC = "/Users/pleand/coding/video/jobs/26.12.18_[메타광고]생선/1.원본/IMG_2918.MOV"; T0, N, W, H = 80.88, 204, 1080, 1920; R = "60000/1001"
def frames(a, n, w=W, h=H):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{T0 + a * 1001 / 60000:.5f}", "-i", SRC, "-frames:v", str(n), "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    for _ in range(n):
        b = p.stdout.read(w * h * 3)
        if len(b) < w * h * 3: break
        yield np.frombuffer(b, np.uint8).reshape(h, w, 3)
    p.stdout.close(); p.wait()
def track():
    out = []
    for f in frames(0, N, W // 4, H // 4):
        L = f.astype(float).mean(2); dark = L < 92; pts = []
        for x in range(20, 215, 3):
            r = np.flatnonzero(dark[100:400, x]) + 100
            if len(r) > 60: pts += [(x, r[0]), (x, r[-1])]
        P = np.array(pts, float); keep = np.ones(len(P), bool)
        for _ in range(6):
            q = P[keep]; X, Y = (q[:, 0] - 135) / 100, (q[:, 1] - 245) / 100; c, *_ = np.linalg.lstsq(np.c_[X*X, Y*Y, X, Y], np.ones(len(q)), rcond=None)
            cx, cy = -c[2] / 2 / c[0], -c[3] / 2 / c[1]; g = 1 + c[0] * cx**2 + c[1] * cy**2; rx, ry = (g / c[0]) ** .5, (g / c[1]) ** .5
            d = np.hypot(((P[:, 0] - 135) / 100 - cx) / rx, ((P[:, 1] - 245) / 100 - cy) / ry) - 1; keep = abs(d) < max(.02, 1.6 * np.median(abs(d)))
        out.append([(cx * 100 + 135) * 4, (cy * 100 + 245) * 4, rx * 400, ry * 400])
    t = np.array(out); k = np.hanning(11); k /= k.sum(); s = np.stack([np.convolve(np.pad(t[:, i], 5, "edge"), k, "valid") for i in range(4)], 1)
    json.dump(s.tolist(), open("track.json", "w")); print(len(s), np.round(s[::25]).tolist(), "raw jitter", np.abs(t - s).max(0).round(1))
rng = np.random.default_rng(5); NOI = sum(np.asarray(Image.fromarray((rng.random((n, n)) * 255).astype(np.uint8)).resize((512, 512), Image.BICUBIC), float) / 255 * w for n, w in ((7, .5), (18, .3), (50, .2)))
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); ease = lambda x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, x)))
def blur(a, r, s=4):
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).resize((W // s, H // s), Image.BILINEAR).filter(ImageFilter.GaussianBlur(r / s)).resize((W, H), Image.BICUBIC); return np.asarray(im, np.float32) / 255
def heat(rgb, tr, k, i):
    if k <= 0: return rgb
    cx, cy, rx, ry = tr; px, py, pr, pq = cx, cy, rx, ry; u, v = (xx - px) / pr, (yy - py) / pq; d = np.sqrt(u*u + v*v)
    f = (rgb.astype(np.float32) / 255) ** 2.2; L = f.mean(2) ** (1 / 2.2); loc = L - blur(L, 26)                       # the relief of the ridges comes from the picture itself
    n = NOI[np.clip(((v + 1.3) * 190).astype(int), 0, 511), np.clip(((u + 1.3) * 190).astype(int), 0, 511)]
    edge = np.clip((1.03 - d) / .16, 0, 1); edge = edge * edge * (3 - 2 * edge)
    grow = np.clip((1.9 * k - d * .75 + (n - .5) * .7), 0, 1)                                                          # it spreads from the middle, unevenly
    e = edge * grow * (.55 + .75 * n) * np.clip(.62 + 5.5 * loc, .12, 1.7) * (1 + .035 * np.sin(i * .31 + 6 * n))
    e = np.clip(e, 0, 1.6)[..., None]; col = np.concatenate([1.0 * e, .20 * e ** 1.75, .018 * e ** 3], 2) * .95
    halo = blur(np.clip(e[..., 0], 0, 1), 60, 8)[..., None] * np.array([.20, .040, .006], np.float32) * (1 - edge[..., None] * .5)
    return (np.clip(f * (1 - .25 * np.clip(e, 0, 1)) + col + halo * (.35 + 2.2 * f), 0, 1) ** (1 / 2.2) * 255 + rng.random((H, W, 1)) - .5).clip(0, 255).astype(np.uint8)
K = lambda i: ease((i - 74) / 92)
if sys.argv[1] == "track": track()
elif sys.argv[1] == "test":
    tr = json.load(open("track2.json")); o = []
    for i in map(int, sys.argv[2:]): o.append(Image.fromarray(heat(next(frames(i, 1)), tr[i], K(i), i)).resize((540, 960)))
    s = Image.new("RGB", (540 * len(o), 960)); [s.paste(x, (540 * j, 0)) for j, x in enumerate(o)]; s.save("test.jpg", quality=92)
else:
    a, b = int(sys.argv[2]), int(sys.argv[3]); tr = json.load(open("track2.json"))
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", R, "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "prores_ks", "-profile:v", "3", "-pix_fmt", "yuv422p10le", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-vendor", "apl0", sys.argv[4]], stdin=subprocess.PIPE)
    for i, f in zip(range(a, b), frames(a, b - a)): p.stdin.write(heat(f, tr[i], K(i), i).tobytes())
    p.stdin.close(); p.wait()
