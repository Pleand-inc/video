# Stage 1 cut list -> one FCP7 XML sequence with cuts, zooms, guide voice and sound effects.
import os
SLOW=os.environ.get('SLOW','<rate><timebase>30</timebase><ntsc>FALSE</ntsc></rate>')
import json,math,urllib.parse,subprocess,sys,glob,os
J=glob.glob("/Users/pleand/coding/video/jobs/26.12.18_*")[0]; G=glob.escape(J); d=json.load(open(glob.glob(G+"/3.*/1*.json")[0])); OUT=sys.argv[1]
FPS=60000/1001; R='<rate><timebase>60</timebase><ntsc>TRUE</ntsc></rate>'; seen={}; n=0
ROOT={x[:1]:J+"/"+x for x in os.listdir(J) if x[:1].isdigit()}
def file(p,still=None):
    k="f"+str(abs(hash(p))%10**9)
    if p in seen: return f'<file id="{seen[p][0]}"/>',seen[p][1]
    s=json.loads(subprocess.run(["/opt/homebrew/bin/ffprobe","-v","error","-show_entries","stream=codec_type,duration,width,height,channels,r_frame_rate,nb_frames","-of","json",p],capture_output=True,text=True).stdout)["streams"]
    v=[x for x in s if x["codec_type"]=="video"]; a=[x for x in s if x["codec_type"]=="audio"]; L=math.floor(float((v or a)[0]["duration"])*FPS); seen[p]=(k,L)
    slow=bool(v) and v[0]["r_frame_rate"]=="30/1"; FR=SLOW if slow else R; FL=int(v[0]["nb_frames"]) if slow else L
    vs=f'<video><samplecharacteristics>{FR}<width>{min(v[0]["width"],v[0]["height"])}</width><height>{max(v[0]["width"],v[0]["height"])}</height></samplecharacteristics></video>' if v else ''
    return f'<file id="{k}"><name>{os.path.basename(p)}</name><pathurl>file://localhost{urllib.parse.quote(p)}</pathurl>{FR}<duration>{FL}</duration><media>{vs}<audio><channelcount>{a[0]["channels"] if a else 1}</channelcount></audio></media></file>',L
par=lambda i,v,r='':f'<parameter authoringApp="PremierePro"><parameterid>{i}</parameterid><name>{i}</name>{r}<value>{v}</value></parameter>'
def motion(scale,h,v): return '<filter><effect><name>Basic Motion</name><effectid>basic</effectid><effectcategory>motion</effectcategory><effecttype>motion</effecttype><mediatype>video</mediatype>'+par('scale',round(scale,3),'<valuemin>0</valuemin><valuemax>1000</valuemax>')+par('rotation',0)+par('center',f'<horiz>{h:.6f}</horiz><vert>{v:.6f}</vert>')+'</effect></filter>'
level=lambda db:'<filter><effect><name>Audio Levels</name><effectid>audiolevels</effectid><effectcategory>audiolevels</effectcategory><effecttype>audiolevels</effecttype><mediatype>audio</mediatype>'+par('level',round(10**(db/20),5))+'</effect></filter>'

def clip(p,s,e,i,vfx="",afx="",v=None,a=None,von=True,aon=True):
    """v, a: track numbers from 1. Returns (video xml, audio xml), linked when both are given."""
    global n; n+=1; f,L=file(p); assert 0<=i and i+e-s<=L+1,(p,i,e-s,L); vid,aid=f"v{n}",f"a{n}"
    def one(id_,on,fx,track):
        return f'<clipitem id="{id_}"><name>{os.path.basename(p)}</name><enabled>{"TRUE" if on else "FALSE"}</enabled><duration>{L}</duration>{R}<start>{s}</start><end>{e}</end><in>{i}</in><out>{i+e-s}</out>{file(p)[0] if seen_out.get(p) else f}{fx}{track}{link}</clipitem>'
    link="".join(f'<link><linkclipref>{x}</linkclipref><mediatype>{m}</mediatype><trackindex>{t}</trackindex></link>' for x,m,t in((vid,"video",v),(aid,"audio",a))) if v and a else ""
    seen_out[p]=False; out=[None,None]
    if v: out[0]=one(vid,von,vfx,""); seen_out[p]=True
    if a: out[1]=one(aid,aon,afx,src)
    seen_out[p]=True
    return out
seen_out={}; src='<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack>'
fr=lambda t:round(t*FPS)
def path(c):
    return ROOT["1"]+"/항공샷/IMG_0023.MOV" if c=="0023" else glob.glob(glob.escape(ROOT["1"])+f"/IMG_{c}.*")[0]
big={"2911"}
def fit(c,z=1,dx=0,dy=0): k=2 if c in big else 1; return motion(100*z/k,dx/(1080*k),dy/(1920*k))
seqs=[]; expect={}; later=[]; ODD={"2911","0023"}
c1=d["cuts"]
for q,c in enumerate(c1):   # these clips lie on a grid of two frames
    if c["clip"] in ODD and (c["e"]-c["s"])%2: c["e"]-=1; c1[q+1]["s"]-=1; c1[q+1]["src"]-=1/FPS
def put(name,c,s0,e0,i,v,a,scale=100,dx=0,dy=0,von=True,aon=True): later.append(dict(seq=name,clip=c,s=s0,e=e0,i=i,v=v,a=a,scale=scale,dx=dx,dy=dy,von=von,aon=aon))
def seq(name,V,A,N):
    fmt=f'<format><samplecharacteristics>{R}<width>1080</width><height>1920</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format>'
    af='<numOutputChannels>2</numOutputChannels><format><samplecharacteristics><depth>16</depth><samplerate>48000</samplerate></samplecharacteristics></format>'
    t=lambda x:"".join(f"<track>{''.join(k)}</track>" for k in x)
    seqs.append(f'<sequence id="q{len(seqs)}"><name>{name}</name><duration>{N}</duration>{R}<media><video>{fmt}{t(V)}</video><audio>{af}{t(A)}</audio></media></sequence>')
# --- first cut of stage 1: V1 footage, V2 free for the colour layer, V3 captions, V4 product name; A1 voice, A2 effects, A3 original sound (disabled)
V=[[],[],[],[]]; A=[[],[],[]]; ex=[]
for c in d["cuts"]:
    z=c["z"]; W,H=1080*z,1920*z; x=min(max(c["cx"]*W-540,0),W-1080); y=min(max(c["cy"]*H-960,0),H-1920); p=path(c["clip"])
    if c["clip"] in ODD: put("1단계 콜아웃_1",c["clip"],c["s"],c["e"],fr(c["src"]),1,3,100*z/2,(W-1080)/2-x,(H-1920)/2-y,True,False); continue
    o=clip(p,c["s"],c["e"],fr(c["src"]),fit(c["clip"],z,(W-1080)/2-x,(H-1920)/2-y),"",1,3,True,False); V[0].append(o[0]); A[2].append(o[1]); ex.append([os.path.basename(p),1,c["s"],c["e"],fr(c["src"])])
D={"1":3.35,"2":3.01,"3":2.58,"4":2.38,"5":.95,"6":2.04}
for k,s0 in d["vo"].items(): A[0].append(clip(ROOT["4"]+f"/임시음성/1단계_임시음성_{k}.wav",s0,s0+fr(D[k]+.08),0,"",level(-1),None,1)[1])
F2=ROOT["2"]+"/효과음/"; sf=d["sfx"]; ding=[s for s in sf if s["f"]=="ding.mp3"][0]["at"]
for q in sf:
    b=q["at"]; f,e={"knock.mp3":("knock.wav",b+26),"hum.mp3":("microwave_hum.wav",ding),"ding.mp3":("microwave_ding.wav",b+180)}[q["f"]]
    A[1].append(clip(F2+f,b,e,0,"","",None,2)[1])
seq("1단계 콜아웃_1",V,A,d["frames"]); expect["1단계 콜아웃_1"]=ex
# --- 02: speech only, from the first frame of speech to 3 frames after the last, both cameras
X=json.load(open(sys.argv[2])); plan=json.load(open(glob.glob(glob.escape(J)+"/2.*/setup.json")[0])); second=[c for c in plan["clips"] if c["track"]==2][0]
order=[c for c in plan["clips"] if c["track"]==1]; V=[[],[],[]]; A=[[],[],[]]; t=0; ex=[]; total=0
for c in order:
    m=os.path.basename(c["file"]).split(".")[0]; segs=json.load(open(sys.argv[3]+f"/{m}.json"))["segs"] if os.path.exists(sys.argv[3]+f"/{m}.json") else []
    for a,b in X.get(m,[]):
        if m in("IMG_2911","IMG_2916","IMG_2917","IMG_2933") or not any(g["s"]<b+.15 and g["e"]>a-.15 for g in segs): continue
        i=math.floor(a*FPS); o=min(math.ceil(b*FPS)+3,c["frames"])
        if ex and ex[-1][0]==os.path.basename(c["file"]) and i<ex[-1][5]: i=ex[-1][5]
        if o<=i: continue
        k=m[4:]; r=clip(path(k),t,t+o-i,i,fit(k),"",1,1); V[0].append(r[0]); A[0].append(r[1]); ex.append([os.path.basename(c["file"]),1,t,t+o-i,i,o])
        at=c["start"]+i-second["start"]
        if at>=0 and at+o-i<=second["frames"]: put(plan["speech"],"0023",t,t+(o-i)//2*2,at,2,2,100,0,0,False,True)
        t+=o-i
NAME=plan["speech"]; seq(NAME,V,A,t); expect[NAME]=ex
# --- 03 to 05
def reel(name,rows):
    V=[[],[],[]]; A=[[],[],[]]; t=0; ex=[]
    for c,a,b in rows:
        L=fr(b)-fr(a)
        if c in ODD: L=L//2*2; put(name,c,t,t+L,fr(a),1,1,50); t+=L; continue
        r=clip(path(c),t,t+L,fr(a),fit(c),"",1,1); V[0].append(r[0]); A[0].append(r[1]); ex.append([os.path.basename(path(c)),1,t,t+L,fr(a)]); t+=L
    seq(name,V,A,t); expect[name]=ex
reel("03.버리는컷",[("2912",31.5,34.5),("2912",37,41),("2912",55,58),("2912",78,81),("2912",84.5,88),("2912",100,103),("2912",106,109),("2911",1,5),("2911",11,15),("2911",20,24),("2911",36,38.5),("2911",50.5,53),("2944",18,22),("2944",25,29),("2945",18,24),("2913",41,45),("2920",148,152),("2920",160,168)])
reel("04.인서트",[("2913",28,36),("2918",80,83.5),("2919",17,24),("2919",41,47),("2919",80,90),("2917",0,3),("2917",885,889),("2920",117,122),("2930",29,33),("2930",37,43),("2936",26,28.5)])
reel("05.인트로",[("2912",22.6,28),("2912",66,69),("2912",111,115),("2944",30,33),("2930",20,24),("2913",13,20),("2919",79,85),("2917",864,871),("2917",915,922),("2920",113,118)])
open(OUT,"w").write('<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE xmeml><xmeml version="4">'+"".join(seqs)+"</xmeml>")
json.dump(later,open(OUT+".later.json","w"),ensure_ascii=False); json.dump(expect,open(OUT+".expect.json","w"),ensure_ascii=False)
for k,v in expect.items(): print(k,len(v),"clips",round(max(x[3] for x in v)/FPS,1),"s")
