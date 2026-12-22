# Compare Premiere's frame with source frames around each hypothesis; report the closest source frame.
import json,subprocess,glob,sys
from concurrent.futures import ThreadPoolExecutor
ROOT='/Users/pleand/coding/video/premiere-test/'; D=[d for d in glob.glob(ROOT+'project/*/26.12.18*')][0]; W,H=54,96
def gray(args): return subprocess.run(['ffmpeg','-v','error']+args+['-vf',f'scale={W}:{H},format=gray','-f','rawvideo','-'],capture_output=True).stdout
src={}
def load(n): src[n]=gray(['-i',f'{D}/{n}'])
P=json.load(open(ROOT+'media/xml/pick.json'))
with ThreadPoolExecutor(3) as ex: list(ex.map(load,sorted({c['n'] for c in P})))
ok=0; bad=[]
for c in P:
    g=gray(['-i',f"{ROOT}exports/frames/ct/{c['i']}.png"]); S=src[c['n']]; N=len(S)//(W*H)
    d=[sum(abs(a-b) for a,b in zip(g[::7],S[k*W*H:(k+1)*W*H:7])) if abs(k-c["x"])<=110 else 10**9 for k in range(N)]; best=min(range(N),key=d.__getitem__); near=min(d[max(0,c['x']-1):c['x']+2] or [10**9])
    good=abs(best-c['x'])<=1 or near<=d[best]*1.15+40; ok+=good
    if not good: bad.append((c['i'],c['n'],'x%.2f'%c['sp'],'planned',c['x'],'shown',best,'in*speed',round(c['a']*c['sp']+(c['m']-c['s'])*c['sp'])))
print('right scene',ok,'/',len(P)); [print(' ',b) for b in bad[:12]]
