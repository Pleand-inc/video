#!/usr/bin/env python3
"""Make a project that holds 07.쇼츠폼: the safe-area guides of three channels, one per track, without the blue background.

usage: guide.py <new project>        prints the id of the sequence, for import_sequences

The guides come from the Social Media template that is installed with Premiere. The template itself is only read.
"""
import glob, gzip, re, sys

TEMPLATES = "/Applications/Adobe Premiere Pro */Adobe Premiere Pro *.app/Contents/Resources/TemplateProjects/en_US/Social Media Template Project.prproj"
CHANNELS = [("YouTube Shorts vertical", "youtube"), ("Tiktok vertical", "tiktok"), ("Instagram Reel vertical", "instagram")]
NAME = "07.쇼츠폼"
CAPTIONS = "d8143ffe-eec4-4d2a-a909-d5f7bf094dc5"   # the media type of caption tracks
FRAME = 254016000000 * 1001 // 60000
LENGTH = 3596 * FRAME               # the last whole frame before 60 s, the length of the longest guides
BACKGROUND, GUIDE = 0, 1            # places of the two layers in every sequence of the template


class Template:
    def __init__(self, path):
        with gzip.open(path) as f:
            self.text = f.read().decode("utf-8")

    def block(self, key):
        found = re.findall(rf'^\t<(\w+) Object(?:U?ID)="{re.escape(key)}".*?^\t</\1>', self.text, re.S | re.M)
        if len(found) != 1:
            sys.exit(f"the template is built differently: {len(found)} objects {key}")
        return re.search(rf'^\t<(\w+) Object(?:U?ID)="{re.escape(key)}".*?^\t</\1>', self.text, re.S | re.M)[0]

    def change(self, key, *edits):
        """Replace a pattern in one object. Each pattern must be there."""
        old = new = self.block(key)
        for pattern, value in edits:
            new, count = re.subn(pattern, value, new)
            if not count:
                sys.exit(f"the template is built differently: no {pattern} in {key}")
        self.text = self.text.replace(old, new)

    def link(self, key, tag):
        found = re.search(rf'<{tag} (?:Index="0" )?Object(?:U?Ref)="([^"]+)"', self.block(key))
        return found[1] if found else sys.exit(f"the template is built differently: no {tag} in {key}")

    def sequence(self, start):
        for key, body in re.findall(r'^\t<Sequence ObjectUID="([^"]+)"(.*?)^\t</Sequence>', self.text, re.S | re.M):
            if re.search(rf"^\t\t<Name>{re.escape(start)}", body, re.M):
                group = re.search(r'<Second ObjectRef="(\d+)"', body)[1]
                return key, group, re.findall(r'<Track Index="\d+" ObjectURef="([^"]+)"', self.block(group))
        sys.exit(f"no sequence {start} in the template")

    def place(self, group, track, index, number=None):
        """Put a track at a place of a track group."""
        self.change(group, (rf'(<Track Index="{index}" ObjectURef=")[^"]+', rf"\g<1>{track}"))
        block = self.block(track)
        new = re.sub(r"[ \t]*<Index>\d+</Index>\r?\n", "", block)
        if index:
            new = re.sub(r"([ \t]*)(<MediaType>[^<]*</MediaType>\r?\n)", rf"\1\2\1<Index>{index}</Index>\n", new)
        if number:
            new = re.sub(r"<ID>\d+</ID>", f"<ID>{number}</ID>", new)
        self.text = self.text.replace(block, new)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    found = sorted(glob.glob(TEMPLATES))
    if not found:
        sys.exit("Premiere's Social Media template is not installed")
    t = Template(found[-1])
    parts = [t.sequence(start) for start, _ in CHANNELS]
    target, group, own = parts[0]
    if len(own) != 3 or any(len(p[2]) < 2 for p in parts):
        sys.exit("the template is built differently: other tracks than expected")
    # Tracks change places, so that no track belongs to two sequences.
    for number, ((_, name), (_, other, tracks)) in enumerate(zip(CHANNELS, parts)):
        guide = tracks[GUIDE]
        t.place(group, guide, number, number + 1)
        if number:
            t.place(other, own[BACKGROUND] if number == 1 else own[2], GUIDE)
        item = t.link(guide, "TrackItem")
        sub = t.link(item, "SubClip")
        clip = t.link(sub, "Clip")
        begin = int(re.search(r"<InPoint>(\d+)<", t.block(clip))[1])
        t.change(item, (r"<End>\d+</End>", f"<End>{LENGTH}</End>"))
        t.change(clip, (r"<OutPoint>\d+</OutPoint>", f"<OutPoint>{begin + LENGTH}</OutPoint>"))
        t.change(sub, (r"<Name>[^<]*</Name>", f"<Name>{name}</Name>"))
    t.change(group, (r"<FrameRate>\d+</FrameRate>", f"<FrameRate>{FRAME}</FrameRate>"), (r"<NextTrackID>\d+</NextTrackID>", "<NextTrackID>4</NextTrackID>"))
    # The sample caption tracks would bring a bin "Caption styles" into the editor's project.
    captions = re.search(rf'<First>{CAPTIONS}</First>\s*<Second ObjectRef="(\d+)"', t.block(target))
    if captions:
        t.change(captions[1], (r"(?s)[ \t]*<Tracks .*?</Tracks>\r?\n", ""))
    # Premiere shows the name of the master clip in the bin, not the name of the sequence.
    old = re.search(r"(?m)^\t\t<Name>([^<]*)</Name>", t.block(target))[1]
    t.text = t.text.replace(f">{old}<", f">{NAME}<")
    t.change(target, (r"(?m)^\t\t<Name>[^<]*</Name>", f"\t\t<Name>{NAME}</Name>"),
             (r"(<MZ.Sequence.VideoTimeDisplayFormat>)\d+", r"\g<1>107"))
    with gzip.open(sys.argv[1], "xb") as f:
        f.write(t.text.encode("utf-8"))
    print(target)


main()
