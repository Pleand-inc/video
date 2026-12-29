"""Captions in the look of the team's meta ad. TDTDCloudGo is not on this Mac, so the font name is changed; everything else stays."""
import base64, gzip, io, json, os, re, struct, zipfile
src=open("/private/tmp/claude-501/s/180990478285/scratchpad/s2/probe.py",encoding="utf-8").read().split("r=Reader(")[0]; exec(src)
D="/private/tmp/claude-501/s/180990478285/scratchpad/s2/"; r=Reader(D+"style.prproj"); u=lambda b,o:struct.unpack_from("<I",b,o)[0]
items={e.get("ObjectID"):e for e in r.p.root.iter("VideoClipTrackItem")}
def blob(i):
    for c in r.effects(items[i]):
        if c.findtext(".//DisplayName") in ("Text","텍스트"):
            v=r.value(c,("Source Text","소스 텍스트")).find("StartKeyframeValue"); return base64.b64decode(v.text or r.binary[v.get("BinaryHash")])
def swap(raw,old,new):
    ob=old.encode(); hits=[m.start()-4 for m in re.finditer(re.escape(ob),raw) if m.start()>=4 and u(raw,m.start()-4)==len(ob)]
    if len(hits)!=1: raise SystemExit(f"{old!r}: {len(hits)} hits")
    p=hits[0]; refs=[L for L in range(0,p,4) if L+u(raw,L)==p]
    if not 1<=len(refs)<=2: raise SystemExit(f"{old!r}: {len(refs)} refs")
    b=bytearray(raw); b+=b"\0"*(-len(b)%4); q=len(b); n=new.encode(); b+=struct.pack("<I",len(n))+n+b"\0"; b+=b"\0"*(-len(b)%4)
    for L in refs: struct.pack_into("<I",b,L,q-L)
    return bytes(b)
def bake(raw,text,out):
    b64=base64.b64encode(raw).decode(); h=os.urandom(12).hex(); hs="%s-%s-%s-%s-%s%08x"%(h[:8],h[8:12],h[12:16],h[16:20],h[20:24],len(raw))
    def patch(p):
        gz=p[:2]==b"\x1f\x8b"; x=(gzip.decompress(p) if gz else p).decode()
        new=f'<StartKeyframeValue Encoding="base64" BinaryHash="{hs}">{b64}</StartKeyframeValue>'
        x,n=re.subn(r'(<Name>Source Text</Name>(?:(?!</ArbVideoComponentParam>).)*?)<StartKeyframeValue Encoding="base64"[^>]*>[^<]*</StartKeyframeValue>',lambda m:m[1]+new,x,count=1,flags=re.S)
        if not n: x,n=re.subn(r'(<ArbVideoComponentParam (?:(?!</ArbVideoComponentParam>).)*?)<StartKeyframeValue Encoding="base64"[^>]*>[^<]*</StartKeyframeValue>',lambda m:m[1]+new,x,count=1,flags=re.S)
        if n!=1: raise SystemExit("no text in the base")
        x=x.replace("0,0,1920,1080","0,0,1080,1920"); return gzip.compress(x.encode()) if gz else x.encode()
    def rezip(d,f):
        zi=zipfile.ZipFile(io.BytesIO(d)); o=io.BytesIO()
        with zipfile.ZipFile(o,"w",zipfile.ZIP_DEFLATED) as z:
            for i in zi.infolist():
                y=f(i.filename,zi.read(i.filename))
                if y is not None: z.writestr(i.filename,y)
        return o.getvalue()
    def outer(n,d):
        if n=="definition.json":
            j=json.loads(d)
            for c in j.get("clientControls",[]):
                if c.get("type")==6:
                    for e in c["value"]["strDB"]: e["str"]=text
            def vert(o):
                if isinstance(o,dict):
                    if o.get("width")==1920 and o.get("height")==1080: o["width"],o["height"]=1080,1920
                    elif o.get("x")==1920 and o.get("y")==1080: o["x"],o["y"]=1080,1920
                    for v in o.values(): vert(v)
                elif isinstance(o,list): [vert(v) for v in o]
            vert(j); return json.dumps(j,ensure_ascii=False).encode()
        if n.endswith(".prgraphic"): return rezip(d,lambda a,b:patch(b) if a.endswith(".prproj") else b)
        return d
    open(out,"wb").write(rezip(open("/Users/pleand/coding/video/premiere-test/media/mogrt/s1.mogrt","rb").read(),outer))
KO=[(0,.90,"어제 저녁에","Last night"),(.90,2.35,"고등어 구워 먹었는데요","I grilled some mackerel"),(2.35,3.55,"오늘 회사 사람들이","Today, everyone at work"),(3.55,4.45,"다 알아요","knows about it"),
(4.45,5.38,"기름 튈까 봐","Scared of the splatter"),(5.38,7.05,"뚜껑을 방패처럼 들고","I held the lid like a shield"),(7.05,7.97,"여는 순간","The moment I lifted it"),(7.97,9.45,"온 집이 고등어","the whole house was mackerel"),
(9.45,11.10,"껍질은\r프라이팬이 먹고","The pan ate the skin"),(11.10,12.75,"냄새는 제 니트가 먹고","My sweater ate the smell"),(12.75,13.33,"저는","And me?"),(13.33,15.05,"지쳐서 못 먹었어요","Too tired to eat"),
(15.05,16.33,"그냥 생선 한 토막","I just wanted"),(16.33,17.62,"먹고 싶었던 건데","one piece of fish"),(17.75,18.78,"그래서 이번엔","So this time"),(18.78,19.75,"뚜껑 덮고","I put the lid on"),(19.75,21.30,"전자레인지에 넣었어요","and used the microwave"),
(21.30,22.75,"불 앞에 안 서 있어도","No standing at the stove"),(22.75,23.85,"노릇노릇","and still golden"),(23.85,24.66,"껍질도","And the skin?"),(24.66,26.10,"오늘은 제가 먹습니다","Today it's all mine"),(26.10,27.70,"클레버리\r전자레인지 그릴","CLEVERY Microwave Grill")]
if __name__=="__main__":
    os.makedirs(D+"mg",exist_ok=True); F=lambda s:round(s*60000/1001); P=[]
    ko=swap(blob("3754"),"TDTDCloudGo","GmarketSansBold"); en=blob("3765")
    for i,(a,b,k,e) in enumerate(KO):
        for lang,raw,old,t in (("ko",ko,"1. 자꾸 다침",k),("en",en,"Keeps getting hurt",e)):
            o=f"{D}mg/{i:02d}_{lang}.mogrt"; bake(swap(raw,old,t),t,o); P.append(dict(lang=lang,text=t,out=o,s=F(a),e=F(b)))
    json.dump(P,open(D+"mg/plan.json","w"),ensure_ascii=False,indent=0); print(len(P),"captions; end",P[-1]["e"])
