# Make a .mogrt caption that carries the team's own text style (font, size, colour, stroke, shadow) with new text.
# usage: bake_style.py <style.prproj> <base.mogrt> <plan.json>   plan: [{"style": "<clip ObjectID>", "text": "...", "out": "x.mogrt"}, ...]
import base64,gzip,io,os,re,struct,sys,zipfile
import xml.etree.ElementTree as ET
import json
sp,base,plan=sys.argv[1:4]
X=gzip.open(sp).read().decode('utf-8','replace'); store={m[1]:m[2] for m in re.finditer(r'Encoding="base64" BinaryHash="([^"]+)">([^<]+)<',X)}
root=ET.fromstring(X); objs={(e.get('ObjectID') or e.get('ObjectUID')):e for e in root}
u=lambda b,o:struct.unpack_from('<I',b,o)[0]
def strings(b):
    r=[]
    for i in range(0,len(b)-8,4):
        n=u(b,i)
        if 1<=n<=400 and i+4+n<len(b) and b[i+4+n]==0:
            try: s=b[i+4:i+4+n].decode('utf-8')
            except UnicodeDecodeError: continue
            if s.isprintable() or '\r' in s or '\n' in s: r.append((i,s))
    return r
def retext(raw,new):
    c=[(i,s) for i,s in strings(raw) if re.search('[가-힣]',s)]
    if len(c)!=1: raise SystemExit('text runs=%d %r'%(len(c),c))
    p=c[0][0]; refs=[L for L in range(0,p,4) if L+u(raw,L)==p]
    if not 1<=len(refs)<=2: raise SystemExit('refs=%d'%len(refs))
    nb=new.encode(); buf=bytearray(raw)
    while len(buf)%4: buf.append(0)
    q=len(buf); buf+=struct.pack('<I',len(nb))+nb+b'\0'
    while len(buf)%4: buf.append(0)
    for L in refs: struct.pack_into('<I',buf,L,q-L)
    return bytes(buf),c[0][1]
def bake(cid,text,out):
    clip=next(t for t in root.iter('VideoClipTrackItem') if t.get('ObjectID')==cid)
    chain=objs[clip.find('./ClipTrackItem/ComponentOwner/Components').get('ObjectRef')]; blob=pos=None
    for c in chain.iter('Component'):
        k=objs.get(c.get('ObjectRef'))
        if k is None: continue
        for p in k.iter('Param'):
            q=objs.get(p.get('ObjectRef'))
            if q is None: continue
            s=q.find('StartKeyframeValue')
            if s is not None and q.findtext('Name')=='Source Text': blob=base64.b64decode(s.text or store[s.get('BinaryHash')])
            elif blob and q.findtext('Name')=='Position' and pos is None: pos=q.findtext('StartKeyframe').split(',')[1]
    raw,old=(blob,text) if len(sys.argv)>4 and sys.argv[4]=='--keep' else retext(blob,text); b64=base64.b64encode(raw).decode(); h=os.urandom(12).hex(); hsh='%s-%s-%s-%s-%s%08x'%(h[:8],h[8:12],h[12:16],h[16:20],h[20:24],len(raw))
    def patch(proj):
        gz=proj[:2]==b'\x1f\x8b'; x=(gzip.decompress(proj) if gz else proj).decode('utf-8')
        x,n=re.subn(r'(<Name>Source Text</Name>(?:(?!</ArbVideoComponentParam>).)*?)<StartKeyframeValue Encoding="base64"[^>]*>[^<]*</StartKeyframeValue>',lambda m:m[1]+'<StartKeyframeValue Encoding="base64" BinaryHash="%s">%s</StartKeyframeValue>'%(hsh,b64),x,count=1,flags=re.S)
        if n==0: x,n=re.subn(r'(<ArbVideoComponentParam (?:(?!</ArbVideoComponentParam>).)*?)<StartKeyframeValue Encoding="base64"[^>]*>[^<]*</StartKeyframeValue>',lambda m:m[1]+'<StartKeyframeValue Encoding="base64" BinaryHash="%s">%s</StartKeyframeValue>'%(hsh,b64),x,count=1,flags=re.S)
        if n!=1: raise SystemExit('text param not found')
        x=x.replace('0,0,1920,1080','0,0,1080,1920')  # vertical template, so Premiere does not shrink it
        if pos:
            a,b=pos.split(':')
            x,k=re.subn(r'(<Name>Position</Name>.*?<StartKeyframe>[^,<]*,)([^,:<]*)([,:])([^,<]*),',lambda m:m[1]+a+m[3]+b+',',x,count=1,flags=re.S) if '<Name>Position</Name>' in x else (x,0)
        return gzip.compress(x.encode()) if gz else x.encode()
    def rezip(data,fn):
        zi=zipfile.ZipFile(io.BytesIO(data)); o=io.BytesIO()
        with zipfile.ZipFile(o,'w',zipfile.ZIP_DEFLATED) as zo:
            for i in zi.infolist(): zo.writestr(i.filename,fn(i.filename,zi.read(i.filename)))
        return o.getvalue()
    def outer(n,d):
        if n=='definition.json':  # Premiere applies the text stored here on import, so it must match the baked text
            import json
            j=json.loads(d); k=0
            for c in j.get('clientControls',[]):
                v=c.get('value')
                if c.get('type')==6 and isinstance(v,dict) and 'strDB' in v:
                    for e in v['strDB']: e['str']=text; k+=1
            def vert(o):
                if isinstance(o,dict):
                    ks=[a for a in o if a.lower() in('width','height','x','y')]
                    if o.get('width')==1920 and o.get('height')==1080: o['width'],o['height']=1080,1920
                    elif o.get('x')==1920 and o.get('y')==1080: o['x'],o['y']=1080,1920
                    for v in o.values(): vert(v)
                elif isinstance(o,list): [vert(v) for v in o]
            vert(j); return json.dumps(j,ensure_ascii=False).encode('utf-8')
        if n.endswith('.prgraphic'): return rezip(d,lambda a,b:patch(b) if a.endswith('.prproj') else b)
        return d
    open(out,'wb').write(rezip(open(base,'rb').read(),outer)); print('baked',repr(text))
for t in json.load(open(plan,encoding='utf-8')): bake(t['style'],t['text'],t['out'])
