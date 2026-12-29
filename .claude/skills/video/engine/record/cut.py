#!/usr/bin/env python3
"""Read finished cuts from saved Premiere projects and say what a person changed. Needs no Premiere and no footage.

usage: cut.py list <project>                                              every cut with its length, to find the final one
       cut.py read <project> <sequence>                                   one cut as JSON
       cut.py compare <project or handoff.json> <sequence> <project> <sequence>      first cut, then final cut

A cut is what the viewer sees: nested sequences are opened, disabled clips are left out, and of two cameras the upper one counts.
It ends at the first gap of more than a second, because editors keep spare footage behind the finished part.
"""
import base64, ctypes, difflib, json, math, os, re, struct, sys
from collections import Counter

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "setup"))
from check import Project, TICKS, nfc  # noqa: E402

if sys.platform == "darwin":
    # Lets this process alone read a project that Drive keeps online only. It fetches that one small file and no footage.
    ctypes.CDLL(None).setiopolicy_np(3, 0, 2)

NEAR = 2 * 1001 / 60000 + 1e-6      # two frames
PICTURE = re.compile(r"\.(mov|mp4|m4v|mxf|avi|png|jpe?g|gif|psd|ai|webp|heic)$", re.I)
PLAIN = {"", "Motion", "모션", "Opacity", "불투명도", "Text", "텍스트", "Shape", "모양", "Group", "그룹"}
FONT = re.compile(r"^(TDTD|Gmarket)\S*$|^\S+-(Thin|Light|Regular|Medium|SemiBold|Bold|ExtraBold|Heavy|Black|Italic|BoldItalic)$")
spoken = lambda text: re.sub(r"[\W_]+", "", text).lower()
korean = lambda text: bool(re.search("[가-힣]", text))


def tail(path):
    """The part of a path that is the same on every computer: below the numbered folder of the job, else the name."""
    parts = nfc(path).replace("\\", "/").split("/")
    top = [i for i, x in enumerate(parts) if re.match(r"^\d\.(원본|자료|나레이션)$", x)]
    return "/".join(parts[top[-1]:] if top else parts[-1:])


def strings(data):
    """Texts in the binary of a caption. Each stands as its length, its bytes and a zero."""
    out, i = [], 0
    while i + 4 < len(data):
        n = struct.unpack_from("<I", data, i)[0]
        if 0 < n < 4000 and i + 4 + n < len(data) and data[i + 4 + n] == 0:
            try:
                text = data[i + 4:i + 4 + n].decode("utf-8")
            except UnicodeDecodeError:
                text = "\0"
            if all(c.isprintable() or c in "\r\n\t" for c in text):
                out.append(text)
                i += 4 + n
                continue
        i += 1
    return out


def words(found, layer):
    """(text, font). A caption made by changing a copy keeps the old text before the new one, so the last text holds.
    A caption in two styles has its parts apart, and then the name of the layer gives the whole."""
    if len(found) < 2:
        return None
    texts = [t for t in found[1:] if not FONT.match(t)]
    if not texts:
        return None
    whole = len(texts) > 1 and layer and all(t.strip() in layer for t in texts)
    return re.sub(r"\s+", " ", nfc(layer if whole else texts[-1])).strip(), found[0]


class Reader:
    def __init__(self, path):
        self.p = Project(path)
        self.sequences = self.p.sequences()
        # Premiere writes equal texts once. The others carry only the hash of that one.
        self.binary = {e.get("BinaryHash"): e.text for e in self.p.root.iter("StartKeyframeValue") if e.get("BinaryHash") and (e.text or "").strip()}

    def effects(self, item):
        chain = self.p.ref(item.find("./ClipTrackItem/ComponentOwner/Components"))
        parts = [self.p.ref(c) for c in chain.findall(".//Component")] if chain is not None else []
        return [c for c in parts if c is not None]

    def value(self, effect, names):
        for q in map(self.p.ref, effect.findall(".//Param")):
            if q is not None and q.findtext("Name") in names:
                return q

    def number(self, effect, names, usual):
        q = self.value(effect, names)
        try:
            return float(q.findtext("StartKeyframe").split(",")[1].split(":")[-1])
        except (AttributeError, IndexError, ValueError):
            return usual

    def height(self, text, chain):
        """Where a caption stands from top to bottom, 0 to 1. Good only for telling how far it was moved: caption packs count from different zeros."""
        y = self.number(text, ("Position", "위치"), None)
        for names in (("Transform", "변형"), ("Motion", "모션")):
            for c in chain if y is not None else []:
                if c.findtext(".//DisplayName") in names:
                    size = self.number(c, ("Scale", "비율 조정", "Scale Height", "비율 조정 높이"), 100) / 100
                    y = self.number(c, ("Position", "위치"), .5) + (y - self.number(c, ("Anchor Point", "기준점"), .5)) * size
        return y

    def flat(self, sequence, kind, start=0.0, begin=0.0, end=1e9, rate=1.0, level=(), seen=()):
        """Every enabled clip with its place in the outermost sequence. begin and end cut a nested sequence, rate is its speed."""
        for track, item in self.p.items(sequence, kind):
            if item.findtext(".//IsMuted") == "true":
                continue
            sub = self.p.ref(item.find("./ClipTrackItem/SubClip"))
            clip = self.p.ref(sub.find("Clip")) if sub is not None else None
            if clip is None:
                continue
            at = lambda node, tag: int(node.findtext(f".//{tag}") or 0) / TICKS
            a, b, i, o = at(item, "TrackItem/Start"), at(item, "TrackItem/End"), at(clip, "InPoint"), at(clip, "OutPoint")
            if b <= begin or a >= end or b - a <= 0:
                continue
            speed = (o - i) / (b - a)
            i, o = i + max(0, begin - a) * speed, o - max(0, b - end) * speed
            a, b = max(a, begin), min(b, end)
            row = dict(at=start + (a - begin) / rate, to=start + (b - begin) / rate, level=level + (track,), speed=speed * rate,
                       item=item, clip=clip, file=self.p.file(sub) or "", name=nfc(sub.findtext("Name")))
            row["in"], row["out"] = i, o
            source = self.p.ref(clip.find(".//Source"))
            inner = self.p.ref(source.find(".//Sequence")) if source is not None else None
            if inner is None:
                yield row
            elif inner.get("ObjectUID") not in seen and speed > 0:
                yield from self.flat(inner, kind, row["at"], i, o, speed * rate, row["level"], seen + (inner.get("ObjectUID"),))

    def cut(self, name):
        sequence = self.sequences[nfc(name)]
        video, audio = list(self.flat(sequence, "Video")), list(self.flat(sequence, "Audio"))
        images = [r for r in video if PICTURE.search(r["file"])]
        titled = [r for r in video if any(c.findtext(".//DisplayName") in ("Text", "텍스트") for c in self.effects(r["item"]))]
        end = 0.0
        # Captions count too: a shot that is still to be made leaves its place empty under them.
        for r in sorted(images + titled, key=lambda r: r["at"]):
            if r["at"] > end + 1:
                break
            end = max(end, r["to"])
        inside = lambda rows: sorted((dict(r, to=min(r["to"], end)) for r in rows if r["at"] < end - NEAR), key=lambda r: (r["at"], r["level"]))
        images, layers = inside(images), Counter()
        shown = self.shown(images)
        captions = []
        for r in inside(video):
            chain = self.effects(r["item"])
            if r["clip"].findtext(".//AdjustmentLayer") == "true":
                layers.update(self.names(chain) or ["empty"])
            if any("Mister Horse" in (c.findtext(".//InstanceName") or "") for c in chain):
                continue        # the helper of a transition pack, not a caption
            for c in chain:
                if c.findtext(".//DisplayName") not in ("Text", "텍스트"):
                    continue
                source = self.value(c, ("Source Text", "소스 텍스트"))
                held = source.find("StartKeyframeValue") if source is not None else None
                raw = None if held is None else (held.text or "").strip() or self.binary.get(held.get("BinaryHash"))
                layer = nfc(c.findtext(".//InstanceName"))
                got = words(strings(base64.b64decode(raw)), layer) if raw else (layer, "?") if layer else None
                if got and got[0]:
                    captions.append(dict(at=r["at"], len=r["to"] - r["at"], text=got[0], font=got[1], y=self.height(c, chain)))
        sounds = []
        for r in inside(audio):
            gain = float(r["clip"].findtext(".//Gain") or 1)
            sounds.append(dict(at=r["at"], len=r["to"] - r["at"], file=tail(r["file"]), kind=self.kind(r), db=round(20 * math.log10(max(gain, 1e-5)), 1)))
        used = {id(r["item"]) for r in shown}
        other = [dict(at=r["at"], len=r["to"] - r["at"], file=tail(r["file"])) for r in images if id(r["item"]) not in used and "1.원본" not in tail(r["file"])]
        pictures = [dict(at=r["at"], len=r["to"] - r["at"], file=tail(r["file"]), speed=r["speed"], effects=self.names(self.effects(r["item"])),
                         **{"in": r["in"], "out": r["out"]}) for r in shown]
        return tidy(dict(sequence=nfc(name), seconds=end, blank=end - sum(p["len"] for p in pictures), pictures=pictures, captions=captions, sounds=sounds, laid_over=other, colour_layers=dict(layers)))

    def shown(self, images):
        """What fills the picture at each moment: the highest footage of the shoot, or the lowest other picture where there is none."""
        out, edges = [], sorted({round(t, 4) for r in images for t in (r["at"], r["to"])})
        for a, b in zip(edges, edges[1:]):
            here = [r for r in images if r["at"] <= a + 1e-3 and r["to"] >= b - 1e-3]
            if b - a < 1e-3 or not here:
                continue
            shoot = [r for r in here if "1.원본" in tail(r["file"])]
            r = max(shoot, key=lambda r: r["level"]) if shoot else min(here, key=lambda r: r["level"])
            piece = dict(r, at=a, to=b)
            piece["in"], piece["out"] = r["in"] + (a - r["at"]) * r["speed"], r["in"] + (b - r["at"]) * r["speed"]
            last = out[-1] if out else None
            # A cut through a clip that runs on is not seen, so it is no cut.
            if last and last["file"] == r["file"] and abs(last["to"] - a) < NEAR and abs(last["out"] - piece["in"]) < NEAR and abs(last["speed"] - r["speed"]) < .01:
                last["to"], last["out"] = b, piece["out"]
            else:
                out.append(piece)
        return out

    def names(self, chain):
        return sorted({c.findtext(".//DisplayName") or "" for c in chain} - PLAIN)

    def kind(self, r):
        path = nfc(r["file"]).replace("\\", "/")
        for pattern, kind in (("효과음", "effect"), ("브금|BGM", "music"), ("나레이션", "narration"), (r"1\.원본", "camera")):
            if re.search(pattern, path):
                return kind
        tag = next((e.text for e in r["item"].iter() if e.tag == "ESP.Tag"), "")
        return {"sfx": "effect", "music": "music"}.get(tag, "other")


def tidy(x):
    if isinstance(x, float):
        return round(x, 3)
    if isinstance(x, dict):
        return {k: tidy(v) for k, v in x.items()}
    return [tidy(v) for v in x] if isinstance(x, list) else x


def climb(numbers):
    """Positions of a longest rising run: what stayed in order."""
    best = []
    for i, n in enumerate(numbers):
        before = max((b for b in best if numbers[b[-1]] < n), key=len, default=[])
        best.append(before + [i])
    return set(max(best, key=len, default=[]))


def compare(first, last):
    """What the person did to the first cut. kept is the share of its picture time that is still in the final cut."""
    same = lambda a, b: a["file"].lower() == b["file"].lower()
    span = lambda a: (min(a["in"], a["out"]), max(a["in"], a["out"]))

    def shared(a, b):
        return max(0.0, min(span(a)[1], span(b)[1]) - max(span(a)[0], span(b)[0])) if same(a, b) else 0.0

    A, B = first["pictures"], last["pictures"]
    pairs, free_a, free_b = [], set(range(len(A))), set(range(len(B)))
    still = lambda a: a["speed"] == 0 or span(a)[1] - span(a)[0] < 1e-3
    scores = sorted(((shared(a, b) if not (still(a) or still(b)) else (0.1 if same(a, b) and still(a) and still(b) else 0), -abs(i - j), i, j)
                     for i, a in enumerate(A) for j, b in enumerate(B)), reverse=True)
    for score, _, i, j in scores:
        if score > NEAR and i in free_a and j in free_b:
            pairs.append((i, j))
            free_a.discard(i)
            free_b.discard(j)
    pairs.sort()
    kept = 0.0
    for a in A:
        lo, hi = span(a)
        parts, reach, total = sorted((max(lo, span(b)[0]), min(hi, span(b)[1])) for b in B if shared(a, b) > 0), lo, 0.0
        for x, y in parts:
            total += max(0.0, y - max(x, reach))
            reach = max(reach, y)
        kept += a["len"] * (total / (hi - lo) if hi - lo > 1e-3 else any(same(a, b) for b in B))
    order = climb([j for _, j in pairs])
    out = dict(first=first["sequence"], last=last["sequence"], seconds=[first["seconds"], last["seconds"]], blank=[first["blank"], last["blank"]], cuts=[len(A), len(B)],
               kept=kept / max(1e-6, sum(a["len"] for a in A)), untouched=0, trimmed=[], speed=[], effects=[], moved=[], removed=[], added=[], split=0)
    for n, (i, j) in enumerate(pairs):
        a, b = A[i], B[j]
        where = dict(at=[a["at"], b["at"]], file=a["file"])
        rate = max(.01, abs(a["speed"]))
        head, foot = (span(b)[0] - span(a)[0]) / rate, (span(b)[1] - span(a)[1]) / rate
        quick = abs(a["speed"] - b["speed"]) > .02
        if abs(head) > NEAR or abs(foot) > NEAR:
            out["trimmed"].append(dict(where, starts=head, ends=foot))
        if quick:
            out["speed"].append(dict(where, speed=[a["speed"], b["speed"]]))
        if a["effects"] != b["effects"]:
            out["effects"].append(dict(where, effects=[a["effects"], b["effects"]]))
        if n not in order:
            out["moved"].append(where)
        out["untouched"] += not (abs(head) > NEAR or abs(foot) > NEAR or quick) and n in order
    out["removed"] = [dict(at=A[i]["at"], len=A[i]["len"], file=A[i]["file"]) for i in sorted(free_a) if not any(shared(A[i], b) > NEAR for b in B)]
    for j in sorted(free_b):
        if any(shared(a, B[j]) > NEAR for a in A):
            out["split"] += 1
        else:
            out["added"].append(dict(at=B[j]["at"], len=B[j]["len"], file=B[j]["file"]))
    out["captions"] = {"korean": captions(first, last, True), "other": captions(first, last, False)}
    out["sounds"] = {kind: sounds(first, last, kind) for kind in ("camera", "narration", "effect", "music", "other")}
    named = lambda cut: Counter(x["file"].split("/")[-1] for x in cut["laid_over"])
    out["laid_over"] = dict(added=sorted((named(last) - named(first)).elements()), removed=sorted((named(first) - named(last)).elements()))
    out["colour_layers"] = [first["colour_layers"], last["colour_layers"]]
    return tidy(out)


def captions(first, last, language):
    A, B = ([c for c in cut["captions"] if korean(c["text"]) == language] for cut in (first, last))
    out, moves = dict(count=[len(A), len(B)], same=0, reworded=[], removed=[], added=[]), []
    x, y = [spoken(c["text"]) for c in A], [spoken(c["text"]) for c in B]
    for what, a, b, c, d in difflib.SequenceMatcher(None, x, y, autojunk=False).get_opcodes():
        if what == "equal":
            out["same"] += b - a
            for i, j in zip(range(a, b), range(c, d)):
                if A[i]["y"] is not None and B[j]["y"] is not None:
                    moves.append(B[j]["y"] - A[i]["y"])
                if A[i]["text"] != B[j]["text"]:
                    out["reworded"].append([A[i]["text"], B[j]["text"]])
            continue
        rest = list(range(c, d))
        for i in range(a, b):
            alike = max(rest, key=lambda j: difflib.SequenceMatcher(None, x[i], y[j]).ratio(), default=None)
            if alike is not None and difflib.SequenceMatcher(None, x[i], y[alike]).ratio() >= .5:
                out["reworded"].append([A[i]["text"], B[alike]["text"]])
                rest.remove(alike)
            else:
                out["removed"].append(A[i]["text"])
        out["added"] += [B[j]["text"] for j in rest]
    middle = lambda rows, key: sorted(r[key] for r in rows if r[key] is not None)
    mid = lambda v: v[len(v) // 2] if v else None
    out["font"] = [Counter(c["font"] for c in rows).most_common(2) for rows in (A, B)]
    out["lower_by"] = mid(sorted(moves))
    out["seconds"] = [mid(middle(rows, "len")) for rows in (A, B)]
    return out


def sounds(first, last, kind):
    A, B = ([dict(s, file=s["file"].split("/")[-1]) for s in cut["sounds"] if s["kind"] == kind] for cut in (first, last))
    mid = lambda rows: sorted(r["db"] for r in rows)[len(rows) // 2] if rows else None
    out = dict(count=[len(A), len(B)], db=[mid(A), mid(B)])
    if kind != "camera":
        a, b = Counter(s["file"] for s in A), Counter(s["file"] for s in B)
        out.update(removed=sorted((a - b).elements()), added=sorted((b - a).elements()))
    return out


def say(d):
    """The comparison as lines to read. Times are seconds, first cut -> final cut."""
    pair = lambda v, f="{}": " -> ".join("none" if x is None else f.format(x) for x in v)
    some = lambda rows, f, n=12: "; ".join(map(f, rows[:n])) + (f"; and {len(rows) - n} more" if len(rows) > n else "")
    names = lambda rows: some([k + (f" x{n}" if n > 1 else "") for k, n in Counter(rows).items()], str)
    out = [f"{d['first']} -> {d['last']}", f"length: {pair(d['seconds'], '{:.1f}')} s", f"cuts: {pair(d['cuts'])}",
           f"kept: {d['kept']:.0%} of the picture time of the first cut",
           *([f"without a picture: {pair(d['blank'], '{:.1f}')} s"] if max(d["blank"]) > .2 else []),
           f"left as they were: {d['untouched']} cuts; split: {d['split']}"]
    for key, f in (("removed", lambda r: f"{r['at']:.1f} s, {r['len']:.1f} s of {r['file']}"), ("added", lambda r: f"{r['at']:.1f} s, {r['len']:.1f} s of {r['file']}"),
                   ("moved", lambda r: f"{pair(r['at'], '{:.1f}')} s {r['file']}"),
                   ("trimmed", lambda r: f"{pair(r['at'], '{:.1f}')} s: start {r['starts']:+.2f}, end {r['ends']:+.2f}"),
                   ("speed", lambda r: f"{pair(r['at'], '{:.1f}')} s: {pair(r['speed'], '{:.2f}x')}"),
                   ("effects", lambda r: f"{pair(r['at'], '{:.1f}')} s: {' -> '.join('+'.join(e) or 'none' for e in r['effects'])}")):
        if d[key]:
            out.append(f"{key} ({len(d[key])}): {some(d[key], f)}")
    for language, c in d["captions"].items():
        if any(c["count"]):
            out.append(f"{language} captions: {pair(c['count'])}, same {c['same']}, each {pair(c['seconds'], '{:.1f}')} s, "
                       f"font {' -> '.join(f[0][0] if f else 'none' for f in c['font'])}")
            if abs(c["lower_by"] or 0) > .01:
                out.append(f"  moved {'down' if c['lower_by'] > 0 else 'up'} by {abs(c['lower_by']):.0%} of the picture")
            for key, f in (("reworded", lambda r: f'"{r[0]}" -> "{r[1]}"'), ("removed", '"{}"'.format), ("added", '"{}"'.format)):
                if c[key]:
                    out.append(f"  {key} ({len(c[key])}): {some(c[key], f)}")
    for kind, s in d["sounds"].items():
        if any(s["count"]):
            out.append(f"{kind} sounds: {pair(s['count'])}, middle gain {pair(s['db'], '{:+.0f}')} dB")
            for key in ("removed", "added"):
                if s.get(key):
                    out.append(f"  {key} ({len(s[key])}): {names(s[key])}")
    for key in ("removed", "added"):
        if d["laid_over"][key]:
            out.append(f"laid over the picture, {key}: {names(d['laid_over'][key])}")
    if any(d["colour_layers"]):
        out.append("adjustment layers: " + " -> ".join(", ".join(f"{k} {n}" for k, n in c.items()) or "none" for c in d["colour_layers"]))
    return "\n".join(out)


def load(path, sequence):
    if path.endswith(".json"):
        if not os.path.isfile(path):
            sys.exit(f"no file {path}")
        with open(path, encoding="utf-8") as f:
            cuts = {k: v["cut"] for k, v in json.load(f).items()}
    else:
        reader = Reader(path)
        if nfc(sequence) in reader.sequences:
            return reader.cut(sequence)
        cuts = reader.sequences
    if nfc(sequence) not in cuts:
        sys.exit(f"no sequence {sequence} in {path}. It has: {', '.join(cuts)}")
    return cuts[nfc(sequence)]


def main():
    command, rest = (sys.argv[1:2] or [""])[0], sys.argv[2:]
    if command == "list" and len(rest) == 1:
        reader = Reader(rest[0])
        for name in reader.sequences:
            c = reader.cut(name)
            print(f"{name}: {c['seconds']:.1f} s, {len(c['pictures'])} cuts, {len(c['captions'])} captions, {sum(s['kind'] == 'effect' for s in c['sounds'])} effect sounds")
    elif command == "read" and len(rest) == 2:
        print(json.dumps(load(*rest), ensure_ascii=False, indent=1))
    elif command == "compare" and len(rest) == 4:
        print(say(compare(load(*rest[:2]), load(*rest[2:]))))
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
