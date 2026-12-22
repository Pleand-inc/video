import gzip,re,base64,struct,sys
def load(p): return gzip.open(p).read().decode('utf-8','replace')
def objs(x): return {m[2]:(m[1],m.start()) for m in re.finditer(r'\n\t<(\w+) ObjectID="(\d+)"',x)}
def get(x,o,i): t,s=o[i]; return x[s:x.index('\n\t</'+t+'>',s)]
x=load(sys.argv[1]); o=objs(x)
mo=next(get(x,o,i) for i in o if o[i][0]=='VideoFilterComponent' and '<SubComponents' in get(x,o,i)[:6000]); i=mo.index('</Params>'); print(re.sub(r'\n\t+',' ',mo[i:i+700]))
sub=re.search(r'<SubComponent Index="0" ObjectRef="(\d+)"',mo)[1]; mk=get(x,o,sub)
for a,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',mk):
    q=get(x,o,r)
    if 'Arb' in o[r][0]:
        v=re.search(r'Value[^>]*>([^<]*)<',q); d=base64.b64decode(v[1]) if v else b''; print('param',a,re.search(r'<Name>([^<]*)',q)[1] if '<Name>' in q else '-','len',len(d),d[:13].hex(),re.sub(r'\n\t+',' ',re.sub(r'>[A-Za-z0-9+/=]{60,}','>B64',q))[:420])
        if len(d)==134: b=d[13:]; n=struct.unpack_from('<I',b,4)[0]; print('  points',n,[[round(f,4) for f in struct.unpack_from('<6f',b,12+28*k)] for k in range(n)],'closed',b[-1])
    elif a in('0','1','2','3','4','5'): pass
print('mask scalars',[(a,re.search(r'<Name>([^<]*)',get(x,o,r)) and re.search(r'<Name>([^<]*)',get(x,o,r))[1],(re.search(r'<StartKeyframe>[^,]*,([^,]*)',get(x,o,r)) or [0,'-'])[1]) for a,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',mk)])
del x; y=load('../project/CTL.prproj'); p=objs(y); m2=next((i for i in p if p[i][0]=='VideoFilterComponent' and 'AEMask2' in get(y,p,i)),None); print('ours mask',m2)
if m2:
    q=get(y,p,m2); j=q.index('</Params>'); print(re.sub(r'\n\t+',' ',q[j:j+420])); 
    for a,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',q):
        if 'Arb' in p[r][0]: z=get(y,p,r); v=re.search(r'Value[^>]*>([^<]*)<',z); print('  ours',a,re.search(r'<Name>([^<]*)',z)[1],'len',len(base64.b64decode(v[1])) if v and v[1].strip() else v and v[0][:90])
    c=[k for k in p if p[k][0]=='VideoComponentChain' and f'ObjectRef="{m2}"' in get(y,p,k)][0]; print(re.sub(r'\n\t+',' ',get(y,p,c))[:900])
