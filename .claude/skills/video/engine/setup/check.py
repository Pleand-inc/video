#!/usr/bin/env python3
"""Read a saved Premiere project and compare it with the editor's setup and with setup.json.

usage: check.py <work folder>       exit 0 when everything matches

It reads the file and not Premiere, so a tool that only claimed success is found out.
"""
import gzip, json, os, re, sys, unicodedata
import xml.etree.ElementTree as ET

TICKS = 254016000000
FRAME = TICKS * 1001 // 60000
FOLDERS = ["1.원본", "2.프로젝트", "3.자료", "4.나레이션", "5.썸네일", "6.완성본"]
BINS = ["원본", "프로젝트", "자료", "효과음", "BGM", "NEST", "기타"]
nfc = lambda s: unicodedata.normalize("NFC", s or "")


class Project:
    def __init__(self, path):
        with gzip.open(path) as f:
            self.root = ET.fromstring(f.read())
        self.by_id = {e.get("ObjectID") or e.get("ObjectUID"): e for e in self.root}

    def ref(self, e):
        return None if e is None else self.by_id.get(e.get("ObjectRef") or e.get("ObjectURef"))

    def tree(self):
        """Paths of all bins, and of all items with their bin, their name and their file."""
        bins, items = [], []

        def walk(node, path):
            for link in node.findall(".//Items/Item"):
                item = self.ref(link)
                # After a rename the item keeps its old name in the file, and Premiere writes the new one to the master clip.
                # The editor's own project shows the same for renamed sequences.
                master = self.ref(item.find("MasterClip"))
                name = nfc(master.findtext("Name") if master is not None else item.findtext(".//ProjectItem/Name"))
                if item.tag == "BinProjectItem":
                    bins.append(path + (name,))
                    walk(item, path + (name,))
                else:
                    items.append((path, name, self.file(master)))
        walk(next(e for e in self.root if e.tag == "RootProjectItem"), ())
        return bins, items

    def file(self, holder):
        """The media file behind a master clip or a clip in a sequence. Names are no proof: two cameras give the same ones."""
        clip = holder if holder is None else self.ref(holder.find("Clip") if holder.find("Clip") is not None else holder.find("Clips/Clip"))
        source = None if clip is None else self.ref(clip.find(".//Source"))
        media = None if source is None else self.ref(source.find(".//Media"))
        return None if media is None else nfc(media.findtext("FilePath"))

    def sequences(self):
        return {nfc(e.findtext("Name")): e for e in self.root if e.tag == "Sequence"}

    def picture(self, sequence):
        for link in sequence.findall(".//TrackGroup/Second"):
            group = self.ref(link)
            if group is not None and group.tag == "VideoTrackGroup":
                return group.findtext(".//FrameRect"), int(group.findtext(".//FrameRate"))

    def tone_mapped(self, sequence):
        for link in sequence.findall(".//TrackGroup/Second"):
            group = self.ref(link)
            if group is not None and group.tag == "VideoTrackGroup":
                return json.loads(group.findtext("ColorManagementSettings") or "{}").get("autoToneMapEnabled") is True

    def clips(self, sequence, kind):
        """(track, start frame, end frame, name, file) of every clip on the video or audio tracks."""
        out = []
        for link in sequence.findall(".//TrackGroup/Second"):
            group = self.ref(link)
            if group is None or group.tag != kind + "TrackGroup":
                continue
            for number, track in enumerate(group.findall(".//Tracks/Track"), 1):
                for x in self.ref(track).findall(".//ClipItems/TrackItems/TrackItem"):
                    item = self.ref(x)
                    sub = self.ref(item.find("./ClipTrackItem/SubClip"))
                    at = lambda tag: round(int(item.findtext(f"./ClipTrackItem/TrackItem/{tag}") or 0) / FRAME)
                    out.append((number, at("Start"), at("End"), nfc(sub.findtext("Name")) if sub is not None else "", self.file(sub) or ""))
        return sorted(out)


def check(folder):
    faults, project_folder = [], os.path.join(folder, "2.프로젝트")
    say = lambda ok, text: ok or faults.append(text)
    there = {nfc(n) for n in os.listdir(folder)}
    say(set(FOLDERS) <= there, f"folders missing: {sorted(set(FOLDERS) - there)}")
    with open(os.path.join(project_folder, "setup.json"), encoding="utf-8") as f:
        plan = json.load(f)
    old = {"topics", "clips", "materials", "skipped"} - set(plan)
    if old:
        return [f"setup.json lacks {sorted(old)}: an earlier version of setup made this project, so it cannot be checked by the present rules"]
    full = lambda file: nfc(os.path.join(os.path.abspath(folder), file))
    name = re.sub(r"^\d{2,4}\.\d{1,2}\.\d{1,2}[_ ]*", "", nfc(os.path.basename(os.path.abspath(folder))))
    files = {nfc(n) for n in os.listdir(project_folder) if n.endswith(".prproj")}
    if f"{name}_1.prproj" not in files:
        return [f"no project {name}_1.prproj, found {sorted(files)}"]
    say(files == {f"{name}_1.prproj"}, f"other projects beside it: {sorted(files)}")
    p = Project(os.path.join(project_folder, next(n for n in os.listdir(project_folder) if nfc(n) == f"{name}_1.prproj")))

    bins, items = p.tree()
    top = [b[0] for b in bins if len(b) == 1]
    say(sorted(top) == sorted(BINS), f"bins at the top: {top}")
    loose = [n for path, n, _ in items if not path]
    say(not loose, f"items outside every bin: {loose}")

    fixed = ["01.원본", f"02.{name}_1", "03.버리는컷", "04.인서트", "05.인트로", "06.자료", "07.쇼츠폼"]
    topics = [nfc(t) for t in plan["topics"]]
    fixed += [] if topics else [f"02.{name}_2"]
    in_bin = sorted(n for path, n, _ in items if path == ("프로젝트",))
    say(in_bin == sorted(fixed), f"in the bin 프로젝트: {in_bin}")
    say((("프로젝트", "장면 정리") in bins) == bool(topics), "the bin 장면 정리 belongs only to a job with several topics")
    cuts = sorted(n for path, n, _ in items if path == ("프로젝트", "장면 정리"))
    say(cuts == sorted(topics), f"in the bin 장면 정리: {cuts}")

    found = p.sequences()
    for n in fixed + topics:
        if n in found:
            rect, rate = p.picture(found[n])
            say(rect == "0,0,1080,1920" and rate == FRAME, f"{n}: picture {rect}, {TICKS / rate:.3f} frames per second")
            say(p.tone_mapped(found[n]), f"{n}: automatic tone mapping is off, so HDR clips turn white")
        else:
            faults.append(f"no sequence {n}")

    guides = p.clips(found["07.쇼츠폼"], "Video") if "07.쇼츠폼" in found else []
    say([(g[0], g[3]) for g in guides] == [(1, "youtube"), (2, "tiktok"), (3, "instagram")], f"07.쇼츠폼 holds {guides}")

    clips, materials = [full(c["file"]) for c in plan["clips"]], [full(m) for m in plan["materials"]]
    for top, files in (("원본", clips), ("자료", materials)):
        inside = sorted(file or n for path, n, file in items if path[:1] == (top,))
        say(inside == sorted(files), f"files in the bin {top} differ: {sorted(set(inside) ^ set(files)) or 'one is there twice'}")
    known = set(clips) | set(materials) | {full(s["file"]) for s in plan["skipped"]}
    for top in ("1.원본", "3.자료"):
        for where, folders, names in os.walk(os.path.join(folder, top)):
            folders[:] = [d for d in folders if not d.startswith(".")]
            for n in names:
                say(n.startswith(".") or full(os.path.relpath(os.path.join(where, n), folder)) in known, f"added after setup and not in the project: {os.path.join(where, n)}")
    want = sorted((c["track"], c["start"], c["start"] + c["frames"], full(c["file"])) for c in plan["clips"])
    for n in ("01.원본", f"02.{name}_1"):
        for kind in ("Video", "Audio"):
            got = p.clips(found[n], kind) if n in found else []
            say(len(got) == len(want), f"{n}: {len(got)} {kind.lower()} clips instead of {len(want)}")
            for w, g in zip(want, got):
                # The end may differ by a frame, since the length of a file is rarely a whole number of frames.
                say(w[0] == g[0] and w[1] == g[1] and abs(w[2] - g[2]) <= 1 and w[3] == g[4], f"{n}: {kind.lower()} clip {g} instead of {w}")
    return faults


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    faults = check(sys.argv[1])
    print("\n".join(["the setup matches"] if not faults else [f"{len(faults)} faults"] + ["  " + f for f in faults]))
    sys.exit(bool(faults))


main()
