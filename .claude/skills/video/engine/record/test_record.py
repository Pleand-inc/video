#!/usr/bin/env python3
"""Test the comparison and the records on small made projects with known changes. Needs no Premiere.

usage: test_record.py       exit 0 when every answer is right
"""
import base64, contextlib, gzip, io, os, struct, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import record  # noqa: E402
from cut import Reader, compare, say  # noqa: E402

T = 254016000000
faults = []


def want(name, found, wanted):
    if found != wanted:
        faults.append(f"{name}: {found!r} instead of {wanted!r}")


class Made:
    """Writes the few elements of a Premiere project that the reader uses."""

    def __init__(self):
        self.xml, self.n, self.sequences = [], 0, {}

    def add(self, tag, inside, uid=False):
        self.n += 1
        self.xml.append(f'<{tag} {"ObjectUID" if uid else "ObjectID"}="{self.n}">{inside}</{tag}>')
        return self.n

    def param(self, name, value):
        return self.add("Param", f"<Name>{name}</Name><StartKeyframe>-1,{value},0</StartKeyframe>")

    def effect(self, name, params=(), layer=""):
        links = "".join(f'<Param ObjectRef="{p}"/>' for p in params)
        return self.add("Effect", f"<DisplayName>{name}</DisplayName><InstanceName>{layer}</InstanceName><Params>{links}</Params>")

    def caption(self, texts, layer, y=.65, shared=None):
        """texts: the font, then what the caption held before, then what it says. shared: write only the hash of an equal text."""
        data = b"".join(struct.pack("<I", len(t.encode())) + t.encode() + b"\0" for t in texts)
        body = f'<StartKeyframeValue BinaryHash="{shared or self.n}">{"" if shared else base64.b64encode(b"abcd" + data + b"0000").decode()}</StartKeyframeValue>'
        source = self.add("Param", f"<Name>Source Text</Name>{body}")
        return self.effect("Text", [source, self.param("Position", f"0.1:{y}")], layer)

    def clip(self, at, to, file="", start=0.0, speed=1.0, off=False, effects=(), gain=None, nested=None, adjust=False):
        if nested:
            source = self.add("SequenceSource", f'<Sequence ObjectURef="{self.sequences[nested]}"/>')
        else:
            source = self.add("MediaSource", f'<Media ObjectURef="{self.add("Media", f"<FilePath>{file}</FilePath>", True)}"/>')
        inside = f'<Source ObjectRef="{source}"/><InPoint>{round(start * T)}</InPoint><OutPoint>{round((start + (to - at) * speed) * T)}</OutPoint>'
        inside += f"<Gain>{gain}</Gain>" * (gain is not None) + "<AdjustmentLayer>true</AdjustmentLayer>" * adjust
        sub = self.add("SubClip", f'<Clip ObjectRef="{self.add("Clip", inside)}"/><Name>x</Name>')
        chain = self.add("Chain", "".join(f'<Component ObjectRef="{e}"/>' for e in effects))
        return self.add("Item", f'<ClipTrackItem><ComponentOwner><Components ObjectRef="{chain}"/></ComponentOwner><TrackItem><Start>{round(at * T)}</Start>'
                                f'<End>{round(to * T)}</End></TrackItem><SubClip ObjectRef="{sub}"/><IsMuted>{str(off).lower()}</IsMuted></ClipTrackItem>')

    def sequence(self, name, video, audio=()):
        groups = ""
        for tag, tracks in (("VideoTrackGroup", video), ("AudioTrackGroup", audio)):
            links = ""
            for track in tracks:
                items = "".join(f'<TrackItem ObjectRef="{i}"/>' for i in track)
                links += f'<Track ObjectURef="{self.add("Track", f"<ClipItems><TrackItems>{items}</TrackItems></ClipItems>", True)}"/>'
            groups += f'<TrackGroup><Second ObjectRef="{self.add(tag, f"<Tracks>{links}</Tracks>")}"/></TrackGroup>'
        self.sequences[name] = self.add("Sequence", f"<Name>{name}</Name>{groups}", True)

    def save(self, path):
        with gzip.open(path, "wb") as f:
            f.write(("<PremiereData>" + "".join(self.xml) + "</PremiereData>").encode())


MAC, WINDOWS = "/Users/a/26.01.02_[시험]국/1.원본/", "C:\\영상편집\\26.01.02_[시험]국\\1.원본\\"


def first(path):
    m = Made()
    v1 = [m.clip(0, 2, MAC + "A.MOV", 10), m.clip(2, 4, MAC + "B.MOV", 5), m.clip(4, 6, MAC + "C.MOV", 0), m.clip(6, 8, MAC + "D.MOV", 20), m.clip(8, 10, MAC + "E.MOV", 30)]
    v2 = [m.clip(4, 6, MAC + "항공샷/C.MOV", 7, off=True)]
    text = [m.clip(0, 2, "119", effects=[m.caption(["TDTDCloudGo", "국 끓이는 법"], "국 끓이는 법")]),
            m.clip(2, 4, "119", effects=[m.caption(["TDTDCloudGo", "물을 많이 넣어 주세요"], "물을 많이 넣어 주세요")]),
            m.clip(6, 8, "119", effects=[m.caption(["TDTDCloudGo", "지워질 자막"], "지워질 자막")])]
    m.sequence("02.국_2", [v1, v2, text], [[m.clip(0, 10, "/lib/효과음/pop.mp3", gain=.1)], [m.clip(0, 10, "/lib/브금/song.mp3", gain=.1)]])
    m.sequence("02.빈칸_2", [[m.clip(0, 2, MAC + "A.MOV"), m.clip(5, 6, MAC + "B.MOV"), m.clip(20, 30, MAC + "C.MOV")],
                            [m.clip(2, 5, "119", effects=[m.caption(["TDTDCloudGo", "만들 장면"], "만들 장면")])]])
    m.save(path)


def last(path):
    """E moved to the front, A shortened by half a second, B left out, C now from above, D faster in a nested sequence, F new."""
    m = Made()
    m.sequence("NEST", [[m.clip(0, 9, WINDOWS + "D.MOV", 18, speed=2)]])
    v1 = [m.clip(0, 2, WINDOWS + "E.mov", 30), m.clip(2, 3.5, WINDOWS + "A.mov", 10), m.clip(3.5, 5.5, WINDOWS + "C.mov", 0),
          m.clip(5.5, 6.5, nested="NEST", start=1), m.clip(6.5, 7.5, WINDOWS + "F.mov", 0), m.clip(7.5, 8.5, WINDOWS + "F.mov", 1), m.clip(30, 40, WINDOWS + "B.mov", 0)]
    v2 = [m.clip(3.5, 5.5, WINDOWS + "항공샷\\C.mov", 7), m.clip(0, 8, "111", adjust=True, effects=[m.effect("Lumetri Color")]), m.clip(0, 3, "C:\\x\\3.자료\\풍선.png")]
    moved = [m.effect("Motion", [m.param("Position", "0.5:0.4")])]
    old = m.caption(["TDTDCloudGo", "예전에 쓰던 아주 긴 자막 문구", "국 끓이는 법"], "Alright")
    text = [m.clip(0, 2, "119", effects=moved + [old]), m.clip(2, 3.5, "119", effects=[m.caption(["TDTDCloudGo", "물을 많이 넣어요"], "물을 많이 넣어요")]),
            m.clip(5, 6, "119", effects=[m.caption(["TDTDCloudGo", " 파", "마지막에"], "마지막에 파")]), m.clip(6.5, 7.5, "119", effects=[m.caption([], "Alright", shared=old - 3)])]
    m.sequence("02.국_3", [v1, v2, text], [[m.clip(1, 2, "C:\\효과음\\pop.mp3", gain=.2), m.clip(3, 4, "C:\\효과음\\ding.mp3")], [m.clip(0, 9, "C:\\브금\\song.mp3", gain=.05)]])
    m.save(path)


def run(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            sys.argv = ["record.py", *args]
            record.main()
        except SystemExit as stop:
            if stop.code:
                return "stopped: " + str(stop.code)
    return out.getvalue()


with tempfile.TemporaryDirectory() as temp:
    job, root = os.path.join(temp, "jobs", "26.01.02_[시험]국", "2.프로젝트"), os.path.join(temp, "experience")
    os.makedirs(job)
    a, b = os.path.join(job, "[시험]국_1.prproj"), os.path.join(temp, "final.prproj")
    first(a), last(b)
    d = compare(Reader(a).cut("02.국_2"), Reader(b).cut("02.국_3"))
    want("length", d["seconds"], [10.0, 8.5])
    want("number of cuts", d["cuts"], [5, 5])
    want("kept", d["kept"], .55)                     # A 1.5 s, D 2 s, E 2 s of 10 s; the main camera of C gave way to the one from above
    want("untouched", d["untouched"], 0)
    want("removed", [r["file"] for r in d["removed"]], ["1.원본/B.MOV", "1.원본/C.MOV"])
    want("added", [r["file"] for r in d["added"]], ["1.원본/항공샷/C.mov", "1.원본/F.mov"])
    want("trimmed", [(r["file"], r["starts"], r["ends"]) for r in d["trimmed"]], [("1.원본/A.MOV", 0.0, -.5)])
    want("speed", [r["speed"] for r in d["speed"]], [[1.0, 2.0]])
    want("moved", [r["file"] for r in d["moved"]], ["1.원본/E.MOV"])
    k = d["captions"]["korean"]
    want("captions kept", k["same"], 1)
    want("captions reworded", k["reworded"], [["물을 많이 넣어 주세요", "물을 많이 넣어요"]])
    want("captions removed", k["removed"], ["지워질 자막"])
    want("captions added", k["added"], ["마지막에 파", "국 끓이는 법"])
    want("captions moved", k["lower_by"], -.1)
    want("effect sounds", (d["sounds"]["effect"]["added"], d["sounds"]["effect"]["removed"]), (["ding.mp3"], []))
    want("music gain", d["sounds"]["music"]["db"], [-20.0, -26.0])
    want("laid over", d["laid_over"], dict(added=["풍선.png"], removed=[]))
    want("colour layer", d["colour_layers"], [{}, {"Lumetri Color": 1}])
    same = compare(Reader(a).cut("02.국_2"), Reader(a).cut("02.국_2"))
    want("the same cut twice", (same["kept"], same["untouched"], same["removed"], same["added"]), (1.0, 5, [], []))
    empty = Reader(a).cut("02.빈칸_2")
    want("a place left open", (empty["seconds"], empty["blank"]), (6.0, 3.0))
    want("lines to read", "kept: 55%" in say(d), True)

    records = ("--records", root)
    want("wrong category", run("handoff", a, "soup", "02.국_2", *records)[:8], "stopped:")
    want("a project that is not there", run("handoff", os.path.join(root, "no.prproj"), "recipe", "02.국_2", *records)[:19], "stopped: no project")
    record.write(os.path.join(root, "broken.prproj"), "no project")
    want("a broken project", "is no whole Premiere project" in run("handoff", os.path.join(root, "broken.prproj"), "recipe", "02.국_2", *records), True)
    want("handoff", run("handoff", a, "recipe", "02.국_2", *records)[:29], "handed over: 26.01.02_국, 10.0")
    want("a second handoff", run("handoff", a, "recipe", "02.국_2", *records)[:8], "stopped:")
    want("a handoff again", run("handoff", a, "recipe", "02.국_2", "--again", "--trial", "the pot is seen before the face", *records)[:11], "handed over")
    want("the trial stays without a new one", [run("handoff", a, "recipe", "02.국_2", "--again", *records)[:11], "tried: the pot is seen before the face" in run("trials", *records)], ["handed over", True])
    want("results need a key", run("results", "26.01.02_국", "12000", *records)[:8], "stopped:")
    want("results of an unknown video", run("results", "26.09.09_국", "views=1", *records)[:8], "stopped:")
    want("pending", run("pending", *records).startswith("26.01.02_국: recipe"), True)
    want("a retrospective without records", run("retrospective", *records)[:8], "stopped:")
    want("wrong final sequence", run("finish", "26.01.02_국", b, "02.국_9", *records)[:8], "stopped:")
    want("finish", "kept: 55%" in run("finish", "26.01.02_국", b, "02.국_3", *records), True)
    want("nothing pending", run("pending", *records), "")
    want("a handoff after the end", run("handoff", a, "recipe", "02.국_2", "--again", *records)[:8], "stopped:")
    path = os.path.join(root, "videos", "26.01.02_국.md")
    text = record.read(path)
    want("sections of the record", [h in text for h in ("state: finished", "kept: 0.55", "# Trial\n\nthe pot is seen", "# Why", "# Points", "# Results")], [True] * 6)
    points_at = text.index("# Results")
    record.write(path, text[:points_at] + '- `shorter-captions` (taste): "짧게" (user)\n\n' + text[points_at:])
    for n in (3, 4):
        record.write(os.path.join(root, "videos", f"26.01.0{n}_국.md"), text.replace("26.01.02", f"26.01.0{n}")[:points_at] + "- `shorter-captions` (fault): again\n- `once`: only here\n\n# Results\n")
    want("results", run("results", "26.01.02_국", "views=12000", "note=organic, 7 days", *records).split("\n")[1][14:], "views=12000, note=organic, 7 days")
    run("results", "26.01.02_국", "views=30000", "days=14", *records)
    want("results stay in their section", record.read(path).rstrip().split("\n")[-2:], [l for l in record.read(path).split("\n") if "views=" in l])
    want("results of an old record without the section", ["views=5" in run("results", "26.01.03_국", "views=5", *records), record.read(path.replace("02_국", "03_국")).count("# Results")], [True, 1])
    want("trials", [w in run("trials", "recipe", *records) for w in ("26.01.02_국 (recipe, finished, kept 0.55)", "earned", "views=30000, days=14", "nothing yet")], [True] * 4)
    want("trials of another category", run("trials", "story", *records), "no records\n")
    want("points", run("points", *records).startswith("- `shorter-captions`: often in recipe, 3 videos (recipe 3), fault and taste"), True)
    want("a point without a kind", "`once`: seen, 2 videos (recipe 2), unsorted" in run("points", *records), True)
    want("points of another category", run("points", "story", *records), "no open points\n")
    retro = run("retrospective", *records)
    want("retrospective", ["read: 26.01.04_국" in retro, "## Trials and what they earned" in retro, "views=30000" in retro], [True] * 3)
    file = os.path.join(root, "retrospectives", os.listdir(os.path.join(root, "retrospectives"))[0])
    want("an undecided point stays open", "shorter-captions" in run("points", *records), True)
    record.write(file, record.read(file) + "- `shorter-captions` -> changed: recipe.md\n")
    want("a settled point is closed, another stays", ["shorter-captions" in run("points", *records), "once" in run("points", *records)], [False, True])

print("\n".join(["the records are right"] if not faults else [f"{len(faults)} faults"] + ["  " + f for f in faults]))
sys.exit(bool(faults))
