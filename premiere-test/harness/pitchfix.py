# Turn on "Maintain Audio Pitch" for every speed-changed audio clip in a saved project, the way the team's projects have it.
# usage: pitchfix.py <in.prproj> <out.prproj>
import gzip,re,sys
x=gzip.open(sys.argv[1]).read().decode('utf-8'); n=0
def fix(m):
    global n
    b=m[0]; s=re.search(r'<PlaybackSpeed>([^<]*)<',b)
    if not s or float(s[1])==1 or '<MaintainAudioPitch>' in b: return b
    v=re.sub(r'(<ClipID>[^<]*</ClipID>)(\s*)',r'\1\2<MaintainAudioPitch>true</MaintainAudioPitch>\2',b,count=1)
    if '<AudioTimeScalerSettings>' not in v: v=re.sub(r'(\s*)</AudioClip>$',r'\1\t<AudioTimeScalerSettings>{"m":0,"mp":true,"p":0,"t":0,"v":1}</AudioTimeScalerSettings>\1</AudioClip>',v)
    else: v=v.replace('"mp":false','"mp":true')
    n+=v!=b; return v
y=re.sub(r'<AudioClip ObjectID=.*?</AudioClip>',fix,x,flags=re.S)
with gzip.open(sys.argv[2],'wb') as f: f.write(y.encode('utf-8'))
print('clips fixed',n)
