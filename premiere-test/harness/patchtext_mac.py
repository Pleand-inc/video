# Premiere 기본 텍스트(Graphic) 클립의 글자를 클립별로 바꾼다. 스타일(폰트·배경·색)은 건드리지 않는다.
# 사용: python patchtext2.py <in.prproj> <out.prproj> <plan.json>
#   plan.json: [{"start": "<클립 시작 ticks>", "old": "지금 들어 있는 글자", "new": "바꿀 글자"}, ...]  (UTF-8)
#   start는 ExtendScript의 trackItem.start.ticks 값. 같은 글자를 가진 클립이 여럿이어도 시작 시간으로 구분한다.
# 원리: Source Text 블록(FlatBuffer) 끝에 새 문자열을 덧붙이고, 기존 문자열을 가리키던 오프셋 하나만 새 위치로 바꾼다.
import base64, gzip, json, os, re, struct, sys
import xml.etree.ElementTree as ET

src, dst, plan_path = sys.argv[1:4]
plan = json.load(open(plan_path, encoding="utf-8"))
xml = gzip.open(src).read().decode("utf-8")

# Premiere는 내용이 같은 블록을 한 번만 저장하고 나머지는 BinaryHash만 남긴다(예: 자른 클립들).
# 클립별로 따로 고칠 수 있도록, 비어 있는 Source Text 블록에 먼저 내용을 채워 넣는다.
_store = {}
for _m in re.finditer(r'<[\w.]+ Encoding="base64" BinaryHash="([0-9a-f-]+)">([^<]+)</', xml):
    _store.setdefault(_m.group(1), _m.group(2))


def _fill(m):
    data = _store.get(m.group(1))
    if data is None:
        return m.group(0)
    return '<StartKeyframeValue Encoding="base64" BinaryHash="%s">%s</StartKeyframeValue>' % (m.group(1), data)


xml, _filled = re.subn(r'<StartKeyframeValue Encoding="base64" BinaryHash="([0-9a-f-]+)"/>', _fill, xml)
print("materialized shared blocks:", _filled)
root = ET.fromstring(xml)
objs = {}
for el in root:
    oid = el.get("ObjectID") or el.get("ObjectUID")
    if oid:
        objs[oid] = el


def u32(b, off):
    return struct.unpack_from("<I", b, off)[0]


def patch_blob(raw, old, new):
    ob = old.encode("utf-8")
    hits = [m.start() for m in re.finditer(re.escape(ob), raw)]
    hits = [h for h in hits if h >= 4 and u32(raw, h - 4) == len(ob)]
    if len(hits) != 1:
        raise SystemExit("string hits=%d for %r" % (len(hits), old))
    p = hits[0] - 4
    refs = [L for L in range(0, p, 4) if L + u32(raw, L) == p]
    if not 1 <= len(refs) <= 2:  # some templates share one string between two fields; repoint every reference
        raise SystemExit("refs=%d for %r" % (len(refs), old))
    nb = new.encode("utf-8")
    buf = bytearray(raw)
    while len(buf) % 4:
        buf.append(0)
    newp = len(buf)
    buf += struct.pack("<I", len(nb)) + nb + b"\x00"
    while len(buf) % 4:
        buf.append(0)
    for L in refs:
        struct.pack_into("<I", buf, L, newp - L)
    return bytes(buf)


def reach(start_ref):
    """objects reachable from a clip's component chain: [(object id, element, parent id)]"""
    seen, order, stack = set(), [], [(start_ref, None)]
    while stack:
        oid, parent = stack.pop()
        if oid in seen or oid not in objs:
            continue
        seen.add(oid)
        el = objs[oid]
        if el.tag.endswith("TrackItem") or el.tag in ("Sequence", "VideoClipTrack", "AudioClipTrack"):
            continue
        order.append((oid, el, parent))
        for sub in el.iter():
            r = sub.get("ObjectRef") or sub.get("ObjectURef")
            if r:
                stack.append((r, oid))
    return order


def set_in_object(text, oid, pattern, replacement):
    """replace the first match of pattern after the opening tag of object oid"""
    m = re.search(r'<[\w.]+ ObjectID="%s"[ >]' % re.escape(oid), text)
    if not m:
        raise SystemExit("object %s not found in text" % oid)
    m2 = re.compile(pattern, re.S).search(text, m.end())
    if not m2:
        return text, False
    return text[:m2.start()] + replacement(m2) + text[m2.end():], True


done = 0
for job in plan:
    start, old, new = str(job["start"]), job["old"], job["new"]
    found = []
    for el in root.iter("VideoClipTrackItem"):
        st = el.find("./ClipTrackItem/TrackItem/Start")
        comp = el.find("./ClipTrackItem/ComponentOwner/Components")
        st_text = st.text.strip() if st is not None else "0"  # 시작 0인 클립은 Start 요소가 없다
        if comp is None or st_text != start:
            continue
        for oid, obj, parent in reach(comp.get("ObjectRef")):
            skv = obj.find("StartKeyframeValue")
            if skv is None or skv.get("Encoding") != "base64" or not skv.text:
                continue
            raw = base64.b64decode(skv.text)
            if old.encode("utf-8") in raw:
                found.append((oid, parent, raw))
    if len(found) != 1:
        raise SystemExit("clip at %s with %r: matches=%d" % (start, old, len(found)))
    oid, parent, raw = found[0]
    newraw = patch_blob(raw, old, new)
    newb64 = base64.b64encode(newraw).decode("ascii")
    # 내용이 달라졌으니 다른 블록과 겹치지 않는 새 식별값을 준다(끝 8자리는 길이).
    h = os.urandom(12).hex()
    newhash = "%s-%s-%s-%s-%s%08x" % (h[0:8], h[8:12], h[12:16], h[16:20], h[20:24], len(newraw))
    xml, ok = set_in_object(xml, oid, r'<StartKeyframeValue Encoding="base64"[^>]*>[^<]+</StartKeyframeValue>',
                            lambda m: '<StartKeyframeValue Encoding="base64" BinaryHash="%s">%s</StartKeyframeValue>' % (newhash, newb64))
    if not ok:
        raise SystemExit("blob element not found for object " + oid)
    if parent:  # layer name shown in the Properties layer list
        xml, _ = set_in_object(xml, parent, r"<InstanceName>[^<]*</InstanceName>",
                               lambda m: "<InstanceName>%s</InstanceName>" % new.replace("&", "&amp;").replace("<", "&lt;"))
    done += 1
    print("ok", start, repr(old), "->", repr(new))

with gzip.open(dst, "wb") as fh:
    fh.write(xml.encode("utf-8"))
print("patched", done, "of", len(plan), "->", dst)
