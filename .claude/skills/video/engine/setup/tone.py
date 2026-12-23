#!/usr/bin/env python3
"""Give every sequence of a closed project the colour settings of the editor's sequences.

usage: tone.py <project>

Sequences made from an XML file come without automatic tone mapping, and HDR clips of the second camera then turn white.
All 20 sequences of the editor's project hold the values below. Use it only on a project the harness has just made.
"""
import gzip, os, re, sys

SETTINGS = [
    ("ColorManagementSettings", '{"autoToneMapEnabled":true,"enableLogColorManagement":2,"graphicsWhiteLuminance":203,"lutInterpolationMethod":1}'),
    ("AutoInputGamutCompressionEnabled", "true"),
    ("ToneMappingDesaturation", "0.5"),
    ("IsGraphicsWhiteSameAsProject", "false"),
    ("IsColorAwareEffectsEnabledSameAsProject", "false"),
]
OUTPUT = '{"baseColorProfile":{"colorProfileData":"AQAAAGQAAAA=","colorProfileName":"BT.709,8-bit,Display-Referred"},"baseProfileType":1,"colorSpaceMetadata":{"peakLuminance":100}}'
line = lambda tag, value: f"\t\t<{tag}>{value}</{tag}>\n"


def change(match):
    block = match[0]
    for tag in [t for t, _ in SETTINGS] + ["EnablePT", "OutputColorSpace"]:
        block = re.sub(rf"[ \t]*<{tag}>[^<]*</{tag}>\r?\n?", "", block)
    frame = re.search(r"[ \t]*<FrameRect>[^<]*</FrameRect>\r?\n?", block)
    if not frame:
        sys.exit("a sequence without a picture size: nothing was changed")
    return block[:frame.start()] + "".join(line(*s) for s in SETTINGS) + frame[0] + line("OutputColorSpace", OUTPUT) + block[frame.end():]


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    with gzip.open(sys.argv[1]) as f:
        text = f.read().decode("utf-8")
    text, count = re.subn(r"<VideoTrackGroup ObjectID=.*?</VideoTrackGroup>", change, text, flags=re.S)
    if not count:
        sys.exit("no sequence found: nothing was changed")
    temp = sys.argv[1] + ".part"
    with gzip.open(temp, "wb") as f:
        f.write(text.encode("utf-8"))
    os.replace(temp, sys.argv[1])
    print(f"colour settings given to {count} sequences")


main()
