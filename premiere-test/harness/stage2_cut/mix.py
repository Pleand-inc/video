import json, subprocess, sys, os, numpy as np
S="/private/tmp/claude-501/s/180990478285/scratchpad/s2/"; J="/Users/pleand/coding/video/jobs/_test/26.12.18_[메타광고]생선/"; SR=48000
m=json.loads(subprocess.run(["node","-e",f'import("{S}plan2.mjs").then(m=>console.log(JSON.stringify(m)))'],capture_output=True,text=True).stdout); PAN=float(sys.argv[1]) if len(sys.argv)>1 else 0
def load(p,a=0,d=None):
    c=["ffmpeg","-v","error","-ss",str(a),*(["-t",str(d)] if d else []),"-i",p,"-vn","-ac","1","-ar",str(SR),"-f","f32le","-"]; return np.frombuffer(subprocess.run(c,capture_output=True,stdin=subprocess.DEVNULL).stdout,np.float32)
N=int(26.05*SR); lay={k:np.zeros(N,np.float32) for k in("voice","sfx","music","pan")}
def put(k,x,at,g=0): i=int(at*SR); x=x[:N-i]; lay[k][i:i+len(x)]+=x*10**(g/20)
for n,a in m["VO"]: put("voice",load(f"{J}4.나레이션/임시음성/임시2_{n}.wav"),a)
for n,a in m["X"]: put("sfx",load(f"{J}2.프로젝트/효과음/p2_{n}.wav"),a)
for n,a,b in m["M"]: put("music",load(f"{J}2.프로젝트/BGM/{n}",0,b-a),a)
for c in m["C"]:
    if c[0] in m["SOUND"]: put("pan",load(f"{J}1.원본/IMG_{c[0]}.MOV",c[1],c[3]-c[2]),c[2],PAN)
db=lambda x:round(20*np.log10(np.sqrt((x**2).mean())+1e-6),1)
print("line      voice  music  pan   sfx   voice over the rest")
for n,a in m["VO"]:
    L=len(load(f"{J}4.나레이션/임시음성/임시2_{n}.wav")); s=slice(int(a*SR),int(a*SR)+L); r=lay["music"][s]+lay["pan"][s]+lay["sfx"][s]
    print(f"{n:5}{a:6}",*(f"{db(lay[k][s]):6}" for k in("voice","music","pan","sfx")),f"{db(lay['voice'][s])-db(r):6.1f}")
mix=sum(lay.values()); print("peak",round(20*np.log10(abs(mix).max()),1)); os.makedirs(S+"mix/all",exist_ok=True)
subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-ar","16000","-c:a","pcm_s16le",S+"mix/all/a.wav"],input=mix.tobytes())
print(subprocess.run(["ffmpeg","-hide_banner","-f","f32le","-ar",str(SR),"-ac","1","-i","-","-af","ebur128","-f","null","-"],input=mix.tobytes(),capture_output=True).stderr.decode().split("Summary")[1][:160])
i=int(abs(mix).argmax()); print("loudest at",round(i/SR,2),{k:round(float(lay[k][i]),2) for k in lay}); print("over -1 dB:",sorted({round(j/SR,1) for j in np.where(abs(mix)>.89)[0]}))
