import gzip,re,base64,struct,collections,sys
x=gzip.open(sys.argv[1]).read().decode('utf-8','replace')
o={m[2]:(m[1],m.start()) for m in re.finditer(r'\n\t<(\w+) ObjectID="(\d+)"',x)}
def get(i): t,s=o[i]; e=x.index('</'+t+'>',s); return t,x[s:e]
masks=[m[1] for m in re.finditer(r'<VideoFilterComponent ObjectID="(\d+)"',x) if 'AEMask2' in get(m[1])[1]]
print('masks',len(masks)); b=get(masks[0])[1]; print(b[b.index('</Params>'):][:500])
for i,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',b)[:40]:
    t,q=get(r); n=re.search(r'<Name>([^<]*)',q); print(i,t,n and n[1],re.search(r'<StartKeyframe(?:Value)?[^>]*>([^<]{0,60})',q)[1] if '<StartKeyframe' in q else '-',end=' | ')
print()
par=collections.Counter()
for k in masks:
    for m in re.finditer(r'ObjectRef="%s"'%k,x):
        s=x.rfind('\n\t<',0,m.start()); h=x[s:s+80]; e=x[max(s,m.start()-160):m.start()+30]; d=re.search(r'<DisplayName>([^<]*)',x[s:s+6000]); par[(re.search(r'<(\w+)',h)[1],d and d[1],re.sub(r'\s+',' ',e)[-90:-22])]+=1
print(par.most_common(8))
c=collections.Counter()
for k in masks:
    for i,r in re.findall(r'<Param Index="(\d+)" ObjectRef="(\d+)"',get(k)[1])[:60]:
        q=get(r)[1]; n=re.search(r'<Name>([^<]*)',q); v=re.search(r'Value[^>]*Encoding="base64"[^>]*>([^<]+)<',q)
        if n and n[1]=='Path' and v:
            d=base64.b64decode(v[1]); c[len(d)]+=1
            if c[len(d)]==1: print('PATH',len(d),d[:16].hex(),[round(f,3) for f in struct.unpack('<%df'%(len(d)//4),d[:len(d)//4*4])][:44])
print(c)
