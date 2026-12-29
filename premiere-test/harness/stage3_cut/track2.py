# Follows the plate by its ridge pattern: frame 135 is the reference, every other frame is matched to it.
import sys; sys.argv = ["heat.py", "none", "0", "0", "/dev/null"]
import numpy as np, json
from PIL import Image, ImageFilter
src = open("heat.py").read().split("K = lambda")[0]; exec(src)
w, h = 540, 960; F = [f.astype(np.float32).mean(2) for f in frames(0, N, w, h)]
hp = lambda a: a - np.asarray(Image.fromarray(a.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32)
H_ = [hp(a) for a in F]; Y, X = np.mgrid[0:h, 0:w]; ref = 135; c0 = np.array([211., 522.]); m = np.clip((1.05 - np.hypot(X - c0[0], Y - c0[1]) / 168) / .1, 0, 1)
A = np.conj(np.fft.rfft2(H_[ref] * m)); pos = {}; 
def find(i, near):
    c = np.fft.irfft2(np.fft.rfft2(H_[i]) * A, s=(h, w)); c = np.roll(c, (h // 2, w // 2), (0, 1)); a, b = int(h // 2 + near[1]), int(w // 2 + near[0]); r = 9; s = c[a-r:a+r+1, b-r:b+r+1]; j = np.unravel_index(s.argmax(), s.shape); return np.array([b - r + j[1] - w // 2, a - r + j[0] - h // 2], float), s.max()
for rng_ in (range(ref, N), range(ref, -1, -1)):
    d = np.zeros(2)
    for i in rng_: d, sc = find(i, d); pos[i] = (*d, sc)
p = np.array([pos[i] for i in range(N)]); print("score", (p[::20, 2] / p[ref, 2]).round(2), "shift", p[::20, :2].tolist())
k = np.hanning(7); k /= k.sum(); old = np.array(json.load(open("track.json"))); ry = np.convolve(np.pad(old[:, 3], 20, "edge"), np.hanning(43)[1:-1] / np.hanning(43).sum(), "valid"); ry = ry / ry[ref] * 336
s = [np.convolve(np.pad(p[:, q], 3, "edge"), k, "valid") for q in (0, 1)]
json.dump([[float((c0[0] + s[0][i]) * 2), float((c0[1] + s[1][i]) * 2), float(ry[i]), float(ry[i])] for i in range(N)], open("track2.json", "w"))
