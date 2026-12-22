# Give Mask2 components a shape and move each one inside the effect it was added after (stored just behind it: newest first), as Premiere stores masks.
# usage: maskfix.py <in.prproj> <out.prproj> <plan.json>   plan: [{"start": <clip start ticks>, "shape": "rect"|"ellipse", "box": [left, top, right, bottom]}]  (0-1 of the frame)
import gzip,re,base64,struct,sys,json,os
x=gzip.open(sys.argv[1]).read().decode('utf-8'); plan=json.load(open(sys.argv[3]))
o={m[2]:(m[1],m.start()) for m in re.finditer(r'\n\t<(\w+) ObjectID="(\d+)"',x)}; new={}
def get(i): t,s=o[i]; return new.get(i) or x[s:x.index('\n\t</'+t+'>',s)]
def path(shape,b):
    l,t,r,d=b; cx,cy,rx,ry=(l+r)/2,(t+d)/2,(r-l)/2,(d-t)/2; k=0.5523
    if shape=='rect': P=[(l,t)*3,(r,t)*3,(r,d)*3,(l,d)*3]
    else: P=[(cx,t,cx-k*rx,t,cx+k*rx,t),(r,cy,r,cy-k*ry,r,cy+k*ry),(cx,d,cx+k*rx,d,cx-k*rx,d),(l,cy,l,cy+k*ry,l,cy-k*ry)]
    return bytes.fromhex('02000000010000005679000000')+struct.pack('<II',2,len(P))+b''.join(struct.pack('<I6f',1,*p) for p in P)+b'\x01',cx,cy
want={str(p['start']):p for p in plan}; done=0
for m in re.finditer(r'\n\t<VideoClipTrackItem ObjectID="(\d+)"',x):
    q=get(m[1]); s=re.search(r'<Start>(\d+)</Start>',q); p=want.get(s[1] if s else '0'); c=re.search(r'<Components ObjectRef="(\d+)"',q)
    if not p or not c or o[c[1]][0]!='VideoComponentChain': continue
    ch=get(c[1]); L=re.findall(r'<Component Index="\d+" ObjectRef="(\d+)"/>',ch); mk=next((i for i in L if 'AE.ADBE AEMask2' in get(i)),None)
    if not mk or L.index(mk)+1>=len(L): continue
    host=L[L.index(mk)+1]; L.remove(mk)
    new[c[1]]=re.sub(r'(<Components Version="1">).*?(\s*</Components>)',lambda k:k[1]+''.join('\n\t\t\t\t<Component Index="%d" ObjectRef="%s"/>'%(n,i) for n,i in enumerate(L))+k[2],ch,flags=re.S)
    h=get(host); new[host]=h.replace('</Component>\n','</Component>\n\t\t<SubComponents Version="1">\n\t\t\t<SubComponent Index="0" ObjectRef="%s"/>\n\t\t</SubComponents>\n'%mk,1) if '<SubComponents' not in h else h
    raw,cx,cy=path(p['shape'],p['box']); hx=os.urandom(12).hex(); hs='%s-%s-%s-%s-%s%08x'%(hx[:8],hx[8:12],hx[12:16],hx[16:20],hx[20:24],len(raw)+12)
    for a,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',get(mk)):
        z=get(r); n=(re.search(r'<Name>([^<]*)',z) or [0,''])[1]
        if n=='Path': new[r]=re.sub(r'<StartKeyframeValue[^>]*?(?:/>|>[^<]*</StartKeyframeValue>)',lambda _:'<StartKeyframeValue Encoding="base64" BinaryHash="%s">%s</StartKeyframeValue>'%(hs,base64.b64encode(raw).decode()),z,count=1)
        elif n in('Position','Anchor Point'): new[r]=re.sub(r'(<StartKeyframe>[^,]*,)[^,]*',lambda k:k[1]+'%r:%r'%(cx,cy),z,count=1)
    done+=1
out=[]; pos=0
for i in sorted(new,key=lambda i:o[i][1]): t,s=o[i]; e=x.index('\n\t</'+t+'>',s); out+=[x[pos:s],new[i]]; pos=e
out.append(x[pos:]); f=gzip.open(sys.argv[2],'wb'); [f.write(k.encode('utf-8')) for k in out]; f.close(); print('masks placed',done,'of',len(plan))
