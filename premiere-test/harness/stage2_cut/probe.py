import sys; sys.path.insert(0,"/Users/pleand/coding/video/.claude/skills/video/engine/record"); sys.argv=["x"]
import base64
import importlib.util
sp=importlib.util.spec_from_file_location("cut","/Users/pleand/coding/video/.claude/skills/video/engine/record/cut.py")
src=open(sp.origin,encoding="utf-8").read().split('\nif __name__')[0]; src=src.replace("os.path.abspath(__file__)",repr(sp.origin)); exec(compile(src,"cut","exec"))
r=Reader("/private/tmp/claude-501/s/180990478285/scratchpad/s2/style.prproj")
for name in ("02.아직도이렇게고기_3","연기 소재_1"):
    s=r.sequences[nfc(name)]
    for row in r.flat(s,"Video"):
        for c in r.effects(row["item"]):
            if c.findtext(".//DisplayName") not in ("Text","텍스트"): continue
            q=r.value(c,("Source Text","소스 텍스트")); v=q.find("StartKeyframeValue"); raw=base64.b64decode(v.text or r.binary[v.get("BinaryHash")])
            print(name[:4],round(row["at"],2),row["level"],row["item"].get("ObjectID"),len(raw),strings(raw))
