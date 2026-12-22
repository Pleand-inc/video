# List every native text graphic in a .prproj: sequence, start ticks, text.
import base64,gzip,re,sys,json,collections
import xml.etree.ElementTree as ET
xml=gzip.open(sys.argv[1]).read().decode(); store={}
for m in re.finditer(r'<[\w.]+ Encoding="base64" BinaryHash="([0-9a-f-]+)">([^<]+)</',xml): store.setdefault(m[1],m[2])
root=ET.fromstring(xml); objs={(e.get('ObjectID') or e.get('ObjectUID')):e for e in root}
def strings(b):
    out=[]
    for i in range(0,len(b)-4,1):
        n=int.from_bytes(b[i:i+4],'little')
        if 3<=n<=300 and i+4+n<len(b) and b[i+4+n]==0:
            try: s=b[i+4:i+4+n].decode('utf-8')
            except UnicodeDecodeError: continue
            if re.search('[가-힣]',s): out.append(s)
    return out
def texts(ref):
    seen,st,out=set(),[ref],[]
    while st:
        o=st.pop()
        if o in seen or o not in objs: continue
        seen.add(o); e=objs[o]
        if e.tag.endswith('TrackItem') or e.tag in('Sequence','VideoClipTrack'): continue
        s=e.find('StartKeyframeValue')
        if s is not None and s.get('Encoding')=='base64':
            d=s.text or store.get(s.get('BinaryHash') or '','')
            if d: out+=strings(base64.b64decode(d))
        st+=[x.get('ObjectRef') or x.get('ObjectURef') for x in e.iter() if x.get('ObjectRef') or x.get('ObjectURef')]
    return out
rows=[]
for e in root.iter('VideoClipTrackItem'):
    c=e.find('./ClipTrackItem/ComponentOwner/Components'); s=e.find('./ClipTrackItem/TrackItem/Start')
    if c is None: continue
    t=texts(c.get('ObjectRef'))
    if t: rows.append({'id':e.get('ObjectID'),'start':s.text.strip() if s is not None else '0','texts':t})
json.dump(rows,open(sys.argv[2],'w'),ensure_ascii=False,indent=0); print(len(rows),'text clips'); [print(round(int(r['start'])/254016000000,2),r['start'],r['texts'][:3]) for r in rows[:int(sys.argv[3])]]
