import json,glob,os,wave,numpy as np
from faster_whisper.vad import get_speech_timestamps, VadOptions
out={}
for p in sorted(glob.glob("fr/IMG_*/a.wav")):
    n=os.path.basename(os.path.dirname(p)); w=wave.open(p); sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
    h=80; m=len(x)//h; e=10*np.log10((x[:m*h].reshape(m,h)**2).mean(1)+1e-10); r=[]
    for t in get_speech_timestamps(x,VadOptions(threshold=0.5,min_silence_duration_ms=250,speech_pad_ms=0,min_speech_duration_ms=200)):
        a,b=t["start"]//h,t["end"]//h; lo=max(0,a-30); hi=min(m,b+40)
        floor=np.percentile(e[max(0,a-200):b+200],10); pk=np.percentile(e[a:b+1],95); th=max(floor+6,pk-30)
        i=a
        while i>lo and e[max(lo,i-6):i].max(initial=-200)>th: i-=1
        while i<b and e[i]<=th: i+=1
        j=min(b,m-1)
        while j<hi-1 and e[j+1:min(hi,j+7)].max(initial=-200)>th: j+=1
        while j>i and e[j]<=th: j-=1
        r.append((round(i*h/sr,3),round((j+1)*h/sr,3)))
    out[n]=r
json.dump(out,open("exact.json","w")); print({k:(len(v),round(sum(b-a for a,b in v),1)) for k,v in out.items()})
